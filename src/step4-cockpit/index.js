// Étape 4 — Génération du « cockpit humain » : un fichier HTML local interactif
// qui présente à l'auditeur TOUT ce qu'il reste à faire, organisé en passes, avec
// preuves, instructions, verdicts, notes, explication pédagogique, progression et
// export des réponses (JSON) réintégrable par le moteur.
import path from 'node:path';
import { getCriterion, explainCriterion, VERDICT } from '../referentiel/index.js';
import { writeText } from '../utils/io.js';
import { renderCockpitHtml } from './template.js';

// Passes du cockpit (les 4 demandées + un regroupement « manuel » pour ne rien cacher).
const PASSES = [
  { key: 'clavier', label: 'A · Navigation clavier', icon: '⌨️',
    help: "Débranchez la souris. Parcourez la page uniquement au clavier (Tab, Maj+Tab, Entrée, Espace, flèches, Échap)." },
  { key: 'lecteur-ecran', label: 'B · Lecteur d\'écran', icon: '🔊',
    help: "Activez un lecteur d'écran (NVDA, VoiceOver, Orca) et vérifiez la restitution vocale des éléments." },
  { key: 'zoom', label: 'C · Affichage / zoom 200 %', icon: '🔍',
    help: "Zoomez à 200 % (voire 400 % / 320px de large) et testez l'espacement du texte. Vérifiez l'absence de perte d'information." },
  { key: 'ia-review', label: 'D · Revue des verdicts IA douteux', icon: '🤖',
    help: "L'IA a proposé un verdict avec une confiance insuffisante. Confirmez, corrigez ou complétez." },
  { key: 'manuel', label: 'E · Vérifications manuelles complémentaires', icon: '📋',
    help: "Vérifications qui ne relèvent d'aucune des passes précédentes (multimédia, documents, structure éditoriale…)." },
];
const PASS_MINUTES = { clavier: 2, 'lecteur-ecran': 2.5, zoom: 2, 'ia-review': 1, manuel: 1.5 };

/** Construit la liste des tâches humaines à partir des résultats. */
function buildTasks(findings) {
  const tasks = [];
  const siteDone = new Map(); // critId -> index de la tâche site déjà créée
  for (const page of findings.pages) {
    for (const [critId, entry] of Object.entries(page.criteria)) {
      const crit = getCriterion(critId);
      // La machine a tranché via IA avec une confiance suffisante : rien à faire.
      const aiResolved = entry.ai && entry.ai.verdict && !entry.ai.needsHumanReview;
      if (aiResolved) continue;
      const aiDraft = entry.ai && entry.ai.needsHumanReview ? entry.ai : null;
      // Tout critère encore « non déterminé » (ou verdict IA douteux) doit être
      // présenté à l'humain : aucun ND ne doit rester invisible.
      const isHumanTask = aiDraft || entry.status === VERDICT.ND;
      if (!isHumanTask) continue;

      // Critère « portée site » : une seule carte, couvrant toutes les pages.
      if (crit.meta.scope === 'site' && !aiDraft) {
        if (siteDone.has(critId)) {
          tasks[siteDone.get(critId)].pagesCouvertes.push(page.pageId);
          continue;
        }
        siteDone.set(critId, tasks.length);
        tasks.push({
          id: `site::${critId}`,
          pageId: 'site',
          url: page.url,
          pageTitle: 'Ensemble du site',
          scope: 'site',
          pagesCouvertes: [page.pageId],
          critId,
          critTitle: crit.title,
          topic: crit.topic,
          topicName: crit.topicName,
          pass: crit.meta.pass || 'manuel',
          instruction: crit.meta.task || crit.tests.map((t) => t.text).join(' '),
          evidence: [],
          ai: null,
          note: null,
        });
        continue;
      }

      // Passe : revue IA si brouillon IA douteux, sinon passe métier du critère.
      const pass = aiDraft ? 'ia-review' : (crit.meta.pass === 'ia-review' ? 'ia-review' : crit.meta.pass || 'manuel');
      const evidence = (entry.auto && entry.auto.violations ? entry.auto.violations : []).map((v) => ({
        screenshot: v.screenshot, selector: v.selector, help: v.help, impact: v.impact,
      }));
      const aiElements = aiDraft && aiDraft.elements
        ? aiDraft.elements.map((e) => ({ screenshot: e.screenshot, text: e.text, verdict: e.verdict, confiance: e.confiance, justification: e.justification }))
        : [];

      tasks.push({
        id: `${page.pageId}::${critId}`,
        pageId: page.pageId,
        url: page.url,
        pageTitle: page.title || page.url,
        critId,
        critTitle: crit.title,
        topic: crit.topic,
        topicName: crit.topicName,
        pass,
        instruction: crit.meta.task || crit.meta.aiQuestion || crit.tests.map((t) => t.text).join(' '),
        evidence,
        ai: aiDraft ? { verdict: aiDraft.verdict, confidence: aiDraft.confidence, justification: aiDraft.justification, elements: aiElements } : null,
        note: entry.note || null,
      });
    }
  }
  return tasks;
}

export function generateCockpit(project) {
  const findings = project.findings();
  if (!findings) throw new Error("Aucun résultat de tests : lancez d'abord l'étape 2.");
  const meta = project.meta();
  const conso = project.consolidation();
  const tasks = buildTasks(findings);

  // Explications pédagogiques des critères présents.
  const explanations = {};
  for (const t of tasks) if (!explanations[t.critId]) explanations[t.critId] = explainCriterion(t.critId);

  // Estimation de temps par passe.
  const passStats = {};
  for (const p of PASSES) passStats[p.key] = { count: 0, minutes: 0 };
  for (const t of tasks) {
    if (!passStats[t.pass]) passStats[t.pass] = { count: 0, minutes: 0 };
    passStats[t.pass].count += 1;
    passStats[t.pass].minutes += PASS_MINUTES[t.pass] || 1.5;
  }

  const data = {
    meta: {
      url: meta.url,
      slug: meta.slug,
      date: (meta.createdAt || '').slice(0, 10),
      auditor: meta.auditor,
      referentiel: meta.referentiel,
    },
    conso: conso
      ? { taux: conso.tauxConformite, complet: conso.complet, counts: conso.counts }
      : null,
    passes: PASSES,
    passStats,
    tasks,
    explanations,
    totalTasks: tasks.length,
    estimationMinutes: Math.round(Object.values(passStats).reduce((a, b) => a + b.minutes, 0)),
  };

  const html = renderCockpitHtml(data);
  const out = project.file('cockpit.html');
  writeText(out, html);
  project.markStep('4-cockpit', { tasks: tasks.length, at: new Date().toISOString() });
  return { path: out, tasks: tasks.length, estimationMinutes: data.estimationMinutes };
}
