// Étape 2 — Tests automatiques par code, page par page.
// Produit, pour chaque page de l'échantillon et chaque critère RGAA :
//   applicabilité, verdict automatique (C/NC/ND/NA), source, et preuves (captures).
import path from 'node:path';
import { launchBrowser, openPage } from '../utils/browser.js';
import { log } from '../utils/io.js';
import { allCriteria, getCriterion, VERDICT, SOURCE } from '../referentiel/index.js';
import { criteriaForAxeRule, rulesForCriterion } from '../referentiel/mapping-axe.js';
import { runAxe, domProbe } from './axe-runner.js';
import { validateHtml } from './w3c.js';
import { captureHighlighted, captureFull } from './screenshot.js';

const MAX_CAPTURES_PER_CRIT = 3;
const MAX_CAPTURES_PER_PAGE = 24;

/** Applicabilité d'un critère sur une page, à partir des sondes DOM. */
function isApplicable(crit, probe) {
  const topic = crit.topic;
  // Cas particuliers (applicabilité fine)
  if (crit.id === '8.1') return true; // doctype toujours attendu
  if (crit.id === '13.3' || crit.id === '13.4') return probe.documentLinks > 0;
  if (crit.id === '13.2') return probe.blankLinks > 0;
  if (crit.id === '9.4') return probe.quotes > 0;
  const count = probe.applicabilityCounts[String(topic)];
  if (count === undefined) return true; // pas de sonde => toujours applicable
  return count > 0;
}

/** Vérifications techniques ponctuelles (critères sans règle axe dédiée). */
function customAutoCheck(crit, probe, extra) {
  switch (crit.id) {
    case '8.1':
      return probe.doctype.present
        ? { status: VERDICT.C }
        : { status: VERDICT.NC, message: 'Aucun doctype déclaré.' };
    case '8.2': {
      // Validation locale (html-validate) des tests officiels du critère :
      // balisage bien fermé/imbriqué, attributs non dupliqués, IDs uniques.
      const w3c = extra && extra.w3c;
      if (!w3c || w3c.errors === null) return null; // validateur indisponible => ND
      if (w3c.errors.length === 0) {
        // Sur DOM sérialisé (repli), une absence d'erreur ne prouve pas la
        // validité du source : le navigateur a pu réparer le balisage => ND.
        if (w3c.sourceSerialise)
          return { status: VERDICT.ND, message: 'Source brut inaccessible : validation partielle (DOM sérialisé) sans erreur — à confirmer.' };
        return { status: VERDICT.C, message: 'Code source validé (html-validate : imbrication, attributs, identifiants).' };
      }
      const detail = w3c.errors.slice(0, 5).map((e) => `l.${e.line} ${e.message}`).join(' · ');
      return {
        status: VERDICT.NC,
        message: `${w3c.errors.length} erreur(s) de validité du code source. Ex. : ${detail}`,
        evidence: w3c.errors.slice(0, 10).map((e) => ({
          ruleId: 'html-validate:' + e.ruleId,
          impact: 'moderate',
          help: e.message,
          selector: e.selector || `ligne ${e.line}, colonne ${e.column}`,
          html: '',
          failureSummary: `Ligne ${e.line} : ${e.message}`,
          screenshot: null,
        })),
      };
    }
    case '13.1':
      return probe.metaRefresh
        ? { status: VERDICT.ND, message: 'Rafraîchissement/redirection automatique détecté (meta refresh) — à vérifier.' }
        : null;
    default:
      return null;
  }
}

export async function runAutomatedTests(project, { onlyPageIds } = {}) {
  const meta = project.meta();
  const ech = project.echantillon();
  if (!ech) throw new Error("Échantillon absent : lancez d'abord l'étape 1 puis validez l'échantillon.");
  const pagesToScan = ech.sample.filter((s) => s.inclus && (!onlyPageIds || onlyPageIds.includes(s.pageId)));
  if (!pagesToScan.length) throw new Error('Aucune page incluse dans l\'échantillon.');

  const criteria = allCriteria();
  const browser = await launchBrowser();
  const findingsPages = [];

  try {
    for (const s of pagesToScan) {
      log.info(`Scan ${s.pageId} — ${s.url}`);
      let ctx;
      const pageDir = project.pageDir(s.pageId);
      try {
        const opened = await openPage(browser, s.url);
        ctx = opened.context;
        const page = opened.page;

        const [axe, probe] = await Promise.all([runAxe(page), domProbe(page)]);
        // Validation 8.2 sur le code source BRUT (re-téléchargé avec les cookies
        // de la page) : le DOM sérialisé est déjà « réparé » par le navigateur
        // et masquerait les balises mal fermées ou attributs dupliqués.
        const rawHtml = await page
          .evaluate(async () => {
            try {
              const r = await fetch(location.href, { credentials: 'include', cache: 'no-store' });
              return r.ok ? await r.text() : null;
            } catch {
              return null;
            }
          })
          .catch(() => null);
        const w3c = await validateHtml(rawHtml || (await page.content()));
        if (!rawHtml) w3c.sourceSerialise = true; // repli : DOM sérialisé (détection partielle)
        await captureFull(page, path.join(pageDir, 'full.png'));

        // Preuves positives : règles axe réellement évaluées avec succès,
        // et règles sans aucun élément à évaluer sur cette page.
        const passedRules = new Set(axe.passes.map((r) => r.id));
        const inapplicableRules = new Set(axe.inapplicable);

        // Regroupe violations/incomplets par critère RGAA.
        const violByCrit = {};
        const incByCrit = {};
        const pushInto = (obj, ids, item) => {
          for (const id of ids) {
            if (!obj[id]) obj[id] = [];
            obj[id].push(item);
          }
        };
        for (const v of axe.violations) pushInto(violByCrit, criteriaForAxeRule(v.id), v);
        for (const v of axe.incomplete) pushInto(incByCrit, criteriaForAxeRule(v.id), v);

        // Captures des éléments fautifs (preuves), avec quotas.
        let captureCount = 0;
        const evidenceCache = {}; // critId -> [evidence]
        for (const [critId, viols] of Object.entries(violByCrit)) {
          const evidence = [];
          let perCrit = 0;
          for (const v of viols) {
            for (const node of v.nodes) {
              if (perCrit >= MAX_CAPTURES_PER_CRIT || captureCount >= MAX_CAPTURES_PER_PAGE) break;
              const fname = `${critId.replace('.', '-')}-${perCrit + 1}.png`;
              const shot = await captureHighlighted(page, node.target, path.join(pageDir, fname));
              evidence.push({
                ruleId: v.id,
                impact: v.impact,
                help: v.help,
                helpUrl: v.helpUrl,
                selector: (shot && shot.selector) || (Array.isArray(node.target) ? node.target.join(' ') : node.target),
                html: node.html,
                failureSummary: node.failureSummary,
                screenshot: shot ? path.relative(project.dir, shot.path) : null,
              });
              perCrit += 1;
              if (shot) captureCount += 1;
            }
          }
          evidenceCache[critId] = evidence;
        }

        // Verdict automatique par critère.
        const critResults = {};
        for (const crit of criteria) {
          const m = crit.meta;
          const applicable = isApplicable(crit, probe);
          const entry = {
            applicable,
            status: VERDICT.ND,
            source: SOURCE.NONE,
            auto: { violations: evidenceCache[crit.id] || [], incomplete: (incByCrit[crit.id] || []).map((v) => ({ ruleId: v.id, help: v.help })) },
            needs: { ai: false, human: false, pass: m.pass },
            note: null,
          };

          if (!applicable) {
            entry.status = VERDICT.NA;
            entry.source = SOURCE.AUTO;
            critResults[crit.id] = entry;
            continue;
          }

          const custom = customAutoCheck(crit, probe, { w3c });
          const hasViol = (violByCrit[crit.id] || []).length > 0;
          const hasIncomplete = (incByCrit[crit.id] || []).length > 0;

          if (hasViol || (custom && custom.status === VERDICT.NC)) {
            entry.status = VERDICT.NC;
            entry.source = SOURCE.AUTO;
            // Ne reporter la note/preuve du contrôle spécifique que s'il est
            // lui-même NC (sinon elle contredirait le verdict, ex. axe NC
            // pendant que html-validate ne voit rien).
            if (custom && custom.status === VERDICT.NC) {
              entry.note = custom.message || null;
              if (custom.evidence) entry.auto.violations.push(...custom.evidence);
            }
          } else if (custom) {
            entry.status = custom.status;
            entry.source = custom.status === VERDICT.ND ? SOURCE.NONE : SOURCE.AUTO;
            entry.note = custom.message || null;
          } else if (m.autoConform && !hasIncomplete && m.auto) {
            // Critère purement technique. Règle d'honnêteté : on ne conclut
            // « conforme » que si axe a RÉELLEMENT évalué des éléments (preuve
            // positive). Si aucune règle n'avait d'élément à tester => non
            // applicable. Sinon (règle non exécutée) => non déterminé.
            const rules = rulesForCriterion(crit.id);
            const evaluated = rules.some((r) => passedRules.has(r));
            const nothingToTest = rules.length > 0 && rules.every((r) => inapplicableRules.has(r));
            if (evaluated) {
              entry.status = VERDICT.C;
              entry.source = SOURCE.AUTO;
            } else if (nothingToTest) {
              entry.status = VERDICT.NA;
              entry.source = SOURCE.AUTO;
              entry.note = 'Aucun élément concerné sur cette page (constat automatique).';
            } else {
              entry.status = VERDICT.ND;
              entry.source = SOURCE.NONE;
            }
          } else {
            // Non tranché par le code : à confier à l'IA et/ou à l'humain.
            entry.status = VERDICT.ND;
            entry.source = SOURCE.NONE;
            if (hasIncomplete) entry.note = 'Résultat automatique incertain (à vérifier).';
          }

          // Routage aval (même si NC auto, on peut vouloir une confirmation humaine ;
          // mais pour rester simple et honnête, un NC/C auto est retenu tel quel et
          // seul un ND déclenche IA/humain).
          if (entry.status === VERDICT.ND) {
            entry.needs.ai = m.ai;
            entry.needs.human = m.human || !m.ai; // si pas d'IA prévue, l'humain tranche
          }
          critResults[crit.id] = entry;
        }

        findingsPages.push({
          pageId: s.pageId,
          url: s.url,
          title: s.title || probe.title,
          type: s.type || null,
          gabarit: s.gabarit || null,
          screenshotFull: path.relative(project.dir, path.join(pageDir, 'full.png')),
          probe,
          axeSummary: {
            violations: axe.violations.length,
            incomplete: axe.incomplete.length,
            passes: axe.passes.length,
          },
          criteria: critResults,
        });
        log.ok(`${s.pageId} : ${axe.violations.length} violation(s) axe, ${captureCount} capture(s)`);
      } catch (e) {
        log.err(`${s.pageId} : ${e.message.split('\n')[0]}`);
      } finally {
        if (ctx) await ctx.close().catch(() => {});
      }
    }
  } finally {
    await browser.close();
  }

  const findings = { scannedAt: meta.createdAt || null, referentiel: 'RGAA 4.1.2', pages: findingsPages };
  project.saveFindings(findings);
  project.markStep('2-tests-auto', { pages: findingsPages.length, at: new Date().toISOString() });
  return findings;
}
