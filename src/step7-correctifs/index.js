// Option « audit + correctifs » : génération par IA des corrections de code
// pour chaque non-conformité relevée. C'est une étape SÉPARÉE de l'audit
// complet (offre commerciale distincte) : elle ne modifie aucun verdict, elle
// produit un livrable technique supplémentaire (correctifs-techniques.html).
import path from 'node:path';
import { log, writeText } from '../utils/io.js';
import { suggestFix, aiMode, estimateCostUSD } from '../step3-ia/client.js';
import { resolveModel } from '../config.js';
import { collectNonConformites, htmlShell, escapeHtml, remediationFor } from '../step6-livrables/commun.js';

const MAX_FIXES_PAR_CRITERE = 3;

export async function generateCorrectifs(project) {
  const mode = aiMode();
  if (mode === 'absent') {
    throw new Error("Clé API requise pour générer les correctifs (⚙️ Paramètres), ou COCKPIT_AI_MOCK=1 pour une simulation.");
  }
  const conso = project.consolidation();
  if (!conso) throw new Error("Aucune consolidation : terminez d'abord l'audit (étape 5).");
  const findings = project.findings();
  const ncs = collectNonConformites(conso, findings);
  if (!ncs.length) {
    log.ok('Aucune non-conformité : rien à corriger.');
    return { fixes: 0, cout: { appels: 0, input: 0, output: 0, usd: 0 } };
  }

  log.info(`Mode : ${mode}${mode === 'mock' ? ' (simulation)' : ` — modèle ${resolveModel()}`} — ${ncs.length} critère(s) non conforme(s)`);
  const cout = { appels: 0, input: 0, output: 0, usd: 0 };
  const sections = [];
  let fixes = 0;

  for (const nc of ncs) {
    const avecCode = (nc.evidence || []).filter((e) => e.html && e.html.trim()).slice(0, MAX_FIXES_PAR_CRITERE);
    const blocs = [];
    for (const ev of avecCode) {
      try {
        const fix = await suggestFix({
          critId: nc.id,
          critTitle: nc.title,
          snippet: ev.html,
          failureSummary: ev.failureSummary || ev.help || '',
          remediation: nc.remediation,
        });
        cout.appels += 1;
        cout.input += fix.usage.input;
        cout.output += fix.usage.output;
        cout.usd += estimateCostUSD(fix.model, fix.usage.input, fix.usage.output);
        fixes += 1;
        blocs.push({ page: ev.pageId, selector: ev.selector, avant: ev.html, apres: fix.code_corrige, explication: fix.explication });
        if (cout.appels % 5 === 0)
          log.dim(`… ${cout.appels} correctifs générés — ~${cout.usd.toFixed(2)} $`);
      } catch (e) {
        log.warn(`${nc.id} : correctif impossible (${e.message.split('\n')[0]})`);
      }
    }
    sections.push({ nc, blocs });
  }

  const out = writeText(
    path.join(project.dir, 'livrables', 'correctifs-techniques.html'),
    renderCorrectifs(project.meta(), conso, sections)
  );
  cout.usd = Math.round(cout.usd * 10000) / 10000;
  log.ok(`${fixes} correctif(s) générés — ${cout.appels} appel(s) IA · ~${cout.usd.toFixed(2)} $${mode === 'mock' ? ' (simulation : 0 $)' : ''}`);
  project.markStep('7-correctifs', { fixes, cout, mode, at: new Date().toISOString() });
  return { fixes, cout, rapport: out };
}

function renderCorrectifs(meta, conso, sections) {
  const body = `<h1>Correctifs techniques d'accessibilité</h1>
<p><strong>Site :</strong> ${escapeHtml(meta.url)} · <strong>Taux au moment de l'audit :</strong> ${conso.tauxConformite} %</p>
<p>Ce document accompagne le rapport d'audit (prestation « audit + correction »). Pour chaque
non-conformité disposant d'un extrait de code identifié, il propose une correction prête à
appliquer, générée avec assistance IA puis <strong>à valider par le développeur</strong> : les
libellés entre crochets <code>[…]</code> doivent être remplacés par le contenu réel.</p>
${sections.map(({ nc, blocs }) => `
<h2>Critère ${escapeHtml(nc.id)} — ${escapeHtml(nc.title)}</h2>
<p><strong>Recommandation :</strong> ${escapeHtml(nc.remediation || remediationFor(nc.id))}</p>
${blocs.length ? blocs.map((b) => `
  <p><strong>Page ${escapeHtml(b.page || '')}</strong>${b.selector ? ` — <code>${escapeHtml(b.selector)}</code>` : ''}</p>
  <p style="margin:.2rem 0 .1rem;color:#e11d48"><strong>Avant :</strong></p>
  <pre>${escapeHtml(b.avant)}</pre>
  <p style="margin:.4rem 0 .1rem;color:#16a34a"><strong>Après :</strong></p>
  <pre>${escapeHtml(b.apres)}</pre>
  <p><em>${escapeHtml(b.explication)}</em></p>
`).join('') : `<p><em>Pas d'extrait de code exploitable pour ce critère (constat issu de la revue humaine ou IA) —
appliquer la recommandation ci-dessus sur les pages concernées : ${escapeHtml((nc.pagesNC || []).join(', '))}.</em></p>`}
`).join('')}`;
  return htmlShell({ title: 'Correctifs techniques', meta, body });
}
