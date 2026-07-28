// Étape 5 — Consolidation des verdicts (code + IA + humain) et calcul du taux
// de conformité selon la formule officielle RGAA :
//   taux = critères conformes / critères applicables × 100
// Règle d'honnêteté : un critère « non déterminé » (ND) n'est JAMAIS compté conforme.
import { allCriteria, getCriterion, VERDICT, SOURCE } from '../referentiel/index.js';

const ORDER = { [VERDICT.NC]: 3, [VERDICT.ND]: 2, [VERDICT.C]: 1, [VERDICT.NA]: 0 };

/**
 * Applique les verdicts IA et les réponses humaines par-dessus les verdicts
 * automatiques, puis agrège chaque critère au niveau de l'audit.
 */
export function consolidate(project) {
  const findings = project.findings();
  if (!findings) throw new Error("Aucun résultat de tests : lancez d'abord l'étape 2.");
  const reponses = project.reponsesHumaines().reponses || {};
  const criteria = allCriteria();

  const perCriterion = {};
  for (const crit of criteria) {
    perCriterion[crit.id] = {
      id: crit.id,
      topic: crit.topic,
      topicName: crit.topicName,
      title: crit.title,
      pages: [], // { pageId, status, source, note }
    };
  }

  for (const page of findings.pages) {
    for (const [critId, entry] of Object.entries(page.criteria)) {
      let status = entry.status;
      let source = entry.source;
      let note = entry.note || null;

      // Overlay verdict IA (écrit par l'étape 3 dans entry.ai) — UNIQUEMENT si la
      // confiance atteint le seuil. En dessous, le critère reste ND (revue humaine).
      if (entry.ai && entry.ai.verdict && !entry.ai.needsHumanReview) {
        status = entry.ai.verdict;
        source = SOURCE.AI;
        note = entry.ai.justification || note;
      }
      // Overlay réponse humaine (prioritaire — c'est la validation qui signe).
      // On accepte une réponse spécifique à la page OU une réponse « portée site ».
      const rkey = `${page.pageId}::${critId}`;
      const skey = `site::${critId}`;
      // Une réponse « portée site » ne s'applique pas aux pages où le critère
      // est non applicable ; une réponse spécifique à la page prime toujours.
      const rep = (reponses[rkey] && reponses[rkey].verdict) ? reponses[rkey]
        : (reponses[skey] && reponses[skey].verdict && status !== VERDICT.NA) ? reponses[skey] : null;
      if (rep) {
        status = rep.verdict;
        source = SOURCE.HUMAN;
        note = rep.note || note;
      }
      perCriterion[critId].pages.push({ pageId: page.pageId, status, source, note });
    }
  }

  // Agrégation au niveau audit.
  const consolidated = {};
  const counts = { C: 0, NC: 0, NA: 0, ND: 0 };
  const sourcesUsed = { auto: 0, ia: 0, humain: 0 };
  for (const crit of criteria) {
    const pc = perCriterion[crit.id];
    const applicablePages = pc.pages.filter((p) => p.status !== VERDICT.NA);
    let status;
    if (pc.pages.length === 0) {
      status = VERDICT.ND; // jamais évalué
    } else if (applicablePages.length === 0) {
      status = VERDICT.NA;
    } else if (applicablePages.some((p) => p.status === VERDICT.NC)) {
      status = VERDICT.NC;
    } else if (applicablePages.some((p) => p.status === VERDICT.ND)) {
      status = VERDICT.ND; // au moins une page non tranchée => non déterminé (jamais « conforme »)
    } else {
      status = VERDICT.C;
    }
    const sources = [...new Set(applicablePages.map((p) => p.source))].filter((s) => s && s !== SOURCE.NONE);
    counts[status] += 1;
    for (const s of sources) if (sourcesUsed[s] !== undefined) sourcesUsed[s] += 1;

    consolidated[crit.id] = {
      id: crit.id,
      topic: crit.topic,
      topicName: crit.topicName,
      title: crit.title,
      status,
      sources,
      pages: pc.pages,
      pagesNC: pc.pages.filter((p) => p.status === VERDICT.NC).map((p) => p.pageId),
    };
  }

  // Taux de conformité officiel (ND traité comme applicable non conforme => pas de taux gonflé).
  const applicables = counts.C + counts.NC + counts.ND;
  const taux = applicables > 0 ? Math.round((counts.C / applicables) * 1000) / 10 : 0;
  const complet = counts.ND === 0;

  // Détail par thématique.
  const parThematique = {};
  for (const crit of criteria) {
    const t = crit.topic;
    if (!parThematique[t]) parThematique[t] = { topic: t, nom: crit.topicName, C: 0, NC: 0, NA: 0, ND: 0 };
    parThematique[t][consolidated[crit.id].status] += 1;
  }
  for (const t of Object.values(parThematique)) {
    const app = t.C + t.NC + t.ND;
    t.taux = app > 0 ? Math.round((t.C / app) * 1000) / 10 : null;
  }

  const result = {
    consolidatedAt: new Date().toISOString(),
    referentiel: 'RGAA 4.1.2',
    tauxConformite: taux,
    complet,
    counts,
    applicables,
    sourcesUsed,
    parThematique: Object.values(parThematique).sort((a, b) => a.topic - b.topic),
    criteres: consolidated,
    avertissement: complet
      ? null
      : `Audit incomplet : ${counts.ND} critère(s) non déterminé(s) restent à vérifier (revue humaine et/ou IA). ` +
        'Le taux affiché est provisoire et volontairement non gonflé (les ND ne sont pas comptés conformes).',
  };
  project.saveConsolidation(result);
  project.markStep('5-consolidation', { taux, complet, at: result.consolidatedAt });
  return result;
}
