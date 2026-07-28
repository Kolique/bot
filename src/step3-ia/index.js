// Étape 3 — Jugements par IA (Claude vision) sur les critères de pertinence.
// Pour chaque page et chaque critère « IA » non tranché par le code :
//   extrait les éléments -> capture -> interroge Claude -> agrège un verdict.
// Tout verdict dont la confiance < seuil (~0,9) est renvoyé vers la revue humaine.
import path from 'node:path';
import { launchBrowser, openPage } from '../utils/browser.js';
import { log } from '../utils/io.js';
import { getCriterion, VERDICT } from '../referentiel/index.js';
import { captureHighlighted, captureFull } from '../step2-auto/screenshot.js';
import { extractCandidates, EXTRACTORS } from './extractors.js';
import { judge, aiMode, estimateCostUSD } from './client.js';
import { resolveThreshold, resolveModel } from '../config.js';

/** Compteur de coût en direct : cumule appels + tokens + USD sur l'étape. */
function makeCostTracker() {
  const cout = { appels: 0, input: 0, output: 0, usd: 0 };
  return {
    cout,
    track(res) {
      cout.appels += 1;
      if (res.usage) {
        cout.input += res.usage.input;
        cout.output += res.usage.output;
        cout.usd += estimateCostUSD(res.model, res.usage.input, res.usage.output);
      }
      if (cout.appels % 10 === 0) {
        log.dim(
          `… ${cout.appels} appels IA — ${(cout.input + cout.output).toLocaleString('fr-FR')} tokens — ~${cout.usd.toFixed(2)} $`
        );
      }
      return res;
    },
  };
}

function pageSnippet(kind, data) {
  if (kind === 'title') return `<title>${data.title || '(vide)'}</title>`;
  if (kind === 'headings')
    return data.headings.map((h) => `h${h.niveau}: ${h.texte}`).join('\n') || '(aucun titre)';
  return JSON.stringify(data);
}

export async function runAiJudgments(project) {
  const mode = aiMode();
  const THRESHOLD = resolveThreshold();
  if (mode === 'absent') {
    log.warn('Aucune clé API (paramètres de l\'interface ou ANTHROPIC_API_KEY) : étape IA ignorée. Les critères concernés restent « non déterminés » et passeront en revue humaine (aucun ne sera compté conforme).');
    return { skipped: true };
  }
  log.info(`Mode IA : ${mode}${mode === 'mock' ? ' (simulation déterministe)' : ` — modèle ${resolveModel()}`} — seuil de confiance ${THRESHOLD}`);

  const findings = project.findings();
  if (!findings) throw new Error("Aucun résultat de tests : lancez d'abord l'étape 2.");
  const browser = await launchBrowser();
  const tracker = makeCostTracker();
  let judged = 0;
  let routedHuman = 0;

  try {
    for (const page of findings.pages) {
      // Critères IA à traiter sur cette page.
      const targets = Object.entries(page.criteria).filter(
        ([id, e]) => e.needs && e.needs.ai && e.status === VERDICT.ND && EXTRACTORS[id]
      );
      if (!targets.length) continue;

      let ctx;
      const pageDir = project.pageDir(page.pageId);
      try {
        const opened = await openPage(browser, page.url);
        ctx = opened.context;
        const p = opened.page;
        await captureFull(p, path.join(pageDir, 'full.png'));

        for (const [critId, entry] of targets) {
          const crit = getCriterion(critId);
          const cand = await extractCandidates(p, critId);
          if (!cand) continue;

          if (cand.scope === 'page') {
            const snippet = pageSnippet(cand.kind, cand.data);
            const res = tracker.track(await judge({
              critId, critTitle: crit.title, question: crit.meta.aiQuestion,
              snippet, imagePath: path.join(pageDir, 'full.png'),
            }));
            const conf = res.confiance;
            entry.ai = {
              verdict: res.verdict, confidence: conf, justification: res.justification,
              model: res.model, needsHumanReview: conf < THRESHOLD,
              elements: [{ snippet, verdict: res.verdict, confiance: conf, justification: res.justification }],
            };
            judged += 1;
          } else {
            if (!cand.items.length) {
              // Rien à juger automatiquement : on confie à l'humain.
              entry.needs.human = true;
              continue;
            }
            const elements = [];
            for (const it of cand.items) {
              const fname = `ia-${critId.replace('.', '-')}-${it.id}.png`;
              const shot = await captureHighlighted(p, `[data-cockpit-id="${it.id}"]`, path.join(pageDir, fname));
              const res = tracker.track(await judge({
                critId, critTitle: crit.title, question: crit.meta.aiQuestion,
                snippet: it.snippet, context: it.text ? `Texte visible : « ${it.text} »` : null,
                imagePath: shot ? shot.path : null,
              }));
              elements.push({
                selector: shot ? shot.selector : `[data-cockpit-id="${it.id}"]`,
                text: it.text, snippet: it.snippet,
                verdict: res.verdict, confiance: res.confiance, justification: res.justification,
                screenshot: shot ? path.relative(project.dir, shot.path) : null,
              });
            }
            // Agrégation : NC si au moins un élément NC ; confiance = min.
            const anyNC = elements.some((e) => e.verdict === VERDICT.NC);
            const minConf = Math.min(...elements.map((e) => e.confiance));
            const verdict = anyNC ? VERDICT.NC : VERDICT.C;
            const needsHumanReview = minConf < THRESHOLD;
            entry.ai = {
              verdict, confidence: minConf,
              justification: anyNC
                ? elements.filter((e) => e.verdict === VERDICT.NC).map((e) => e.justification)[0]
                : 'Tous les éléments jugés pertinents.',
              model: elements.length ? 'ia' : 'mock', needsHumanReview, elements,
            };
            judged += 1;
          }

          if (entry.ai && entry.ai.needsHumanReview) {
            entry.needs.human = true; // revue humaine (passe ia-review)
            routedHuman += 1;
          }
        }
        log.ok(`${page.pageId} : ${targets.length} critère(s) IA traité(s)`);
      } catch (e) {
        log.err(`${page.pageId} : ${e.message.split('\n')[0]}`);
      } finally {
        if (ctx) await ctx.close().catch(() => {});
      }
    }
  } finally {
    await browser.close();
  }

  project.saveFindings(findings);
  const cout = {
    ...tracker.cout,
    usd: Math.round(tracker.cout.usd * 10000) / 10000,
  };
  log.ok(
    `Coût IA de l'étape : ${cout.appels} appel(s) · ${(cout.input + cout.output).toLocaleString('fr-FR')} tokens · ~${cout.usd.toFixed(2)} $` +
      (mode === 'mock' ? ' (simulation : 0 $)' : '')
  );
  project.markStep('3-ia', { mode, judged, routedHuman, cout, at: new Date().toISOString() });
  return { mode, judged, routedHuman, cout };
}
