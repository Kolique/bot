// Éléments partagés des livrables : sévérités, recommandations, coquille HTML.
import { getCriterion, VERDICT } from '../referentiel/index.js';

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Recommandations de correction par critère (français). Fallback générique sinon.
const REMEDIATION = {
  '1.1': "Ajouter un attribut alt pertinent décrivant l'information portée par l'image (ou alt=\"\" si l'image est purement décorative).",
  '1.2': "S'assurer que les images décoratives sont ignorées des technologies d'assistance (alt=\"\", role=\"presentation\" ou aria-hidden).",
  '1.3': "Réécrire l'alternative textuelle pour qu'elle transmette la même information que l'image.",
  '2.1': "Ajouter un attribut title pertinent à chaque cadre (iframe).",
  '2.2': "Donner à chaque cadre un titre distinct décrivant son contenu.",
  '3.1': "Ne pas véhiculer l'information par la seule couleur : ajouter un libellé, un motif ou une icône.",
  '3.2': "Augmenter le contraste texte/fond pour atteindre au moins 4,5:1 (3:1 pour les grands textes).",
  '3.3': "Porter le contraste des composants d'interface et éléments graphiques à au moins 3:1.",
  '5.6': "Déclarer les en-têtes de colonnes/lignes avec des balises th.",
  '5.7': "Associer chaque cellule à ses en-têtes via scope, ou headers/id pour les tableaux complexes.",
  '6.1': "Rendre l'intitulé de lien explicite hors contexte (éviter « en savoir plus », « cliquez ici »).",
  '6.2': "Donner un intitulé accessible à chaque lien (texte, aria-label ou alternative de l'image contenue).",
  '7.1': "Corriger les rôles/propriétés WAI-ARIA pour exposer correctement nom, rôle, état et valeur des composants.",
  '7.3': "Rendre chaque fonctionnalité pilotée par script utilisable au clavier.",
  '8.1': "Déclarer un doctype valide (<!DOCTYPE html>).",
  '8.2': "Corriger le code source pour qu'il soit valide (pas d'identifiants dupliqués, balisage bien formé).",
  '8.3': "Déclarer la langue principale de la page via l'attribut lang sur l'élément html.",
  '8.4': "Utiliser un code de langue valide (ex. lang=\"fr\").",
  '8.5': "Renseigner un titre de page pertinent dans l'élément title.",
  '8.6': "Rendre le titre de page pertinent : décrire le sujet ou l'objet de la page.",
  '9.1': "Structurer le contenu avec une hiérarchie de titres (h1..h6) sans saut de niveau injustifié.",
  '10.7': "Rendre la prise de focus clavier visible sur tous les éléments interactifs.",
  '11.1': "Associer une étiquette à chaque champ de formulaire (label for/id, aria-label ou aria-labelledby).",
  '11.2': "Rédiger des étiquettes de champ claires et pertinentes.",
  '11.9': "Donner un intitulé explicite à chaque bouton (décrivant l'action).",
  '12.6': "Baliser les zones de la page avec des régions/landmarks (header, nav, main, footer).",
  '12.7': "Ajouter un lien d'évitement fonctionnel vers le contenu principal.",
  '13.1': "Rendre toute limite de temps contrôlable par l'utilisateur.",
  '13.8': "Permettre de mettre en pause/arrêter/masquer tout contenu en mouvement ou clignotant.",
};

export function remediationFor(critId) {
  if (REMEDIATION[critId]) return REMEDIATION[critId];
  const c = getCriterion(critId);
  return `Corriger la page pour satisfaire le critère RGAA ${critId} : ${c ? c.title : ''}`;
}

// Sévérité à partir de l'impact axe le plus élevé parmi les preuves.
const IMPACT_RANK = { critical: 4, serious: 3, moderate: 2, minor: 1 };
export function severityFor(evidence) {
  let max = 0;
  for (const e of evidence || []) max = Math.max(max, IMPACT_RANK[e.impact] || 0);
  if (max >= 4) return { niveau: 'Bloquant', ordre: 1 };
  if (max === 3) return { niveau: 'Majeur', ordre: 2 };
  if (max === 2) return { niveau: 'Moyen', ordre: 3 };
  if (max === 1) return { niveau: 'Mineur', ordre: 4 };
  return { niveau: 'Majeur', ordre: 2 }; // NC humaine/IA sans impact axe : prudence
}

// Niveau de conformité réglementaire à partir du taux.
export function niveauConformite(taux) {
  if (taux >= 100) return 'totalement conforme';
  if (taux >= 50) return 'partiellement conforme';
  return 'non conforme';
}

/**
 * Rassemble les non-conformités consolidées avec leurs preuves (issues des
 * findings), pour alimenter rapport et plan d'action.
 */
export function collectNonConformites(consolidation, findings) {
  const findByPage = Object.fromEntries(findings.pages.map((p) => [p.pageId, p]));
  const list = [];
  for (const c of Object.values(consolidation.criteres)) {
    if (c.status !== VERDICT.NC) continue;
    const evidence = [];
    const notes = [];
    for (const pg of c.pages) {
      if (pg.status !== VERDICT.NC) continue;
      const page = findByPage[pg.pageId];
      const entry = page && page.criteria[c.id];
      if (entry && entry.auto && entry.auto.violations) {
        for (const v of entry.auto.violations)
          evidence.push({ pageId: pg.pageId, url: page.url, ...v });
      }
      if (entry && entry.ai && entry.ai.verdict === VERDICT.NC && entry.ai.justification)
        notes.push({ pageId: pg.pageId, source: 'IA', texte: entry.ai.justification });
      if (pg.note) notes.push({ pageId: pg.pageId, source: pg.source, texte: pg.note });
    }
    const sev = severityFor(evidence);
    list.push({
      id: c.id, topic: c.topic, topicName: c.topicName, title: c.title,
      sources: c.sources, pagesNC: c.pagesNC, evidence, notes,
      severite: sev.niveau, ordre: sev.ordre,
      remediation: remediationFor(c.id),
    });
  }
  list.sort((a, b) => a.ordre - b.ordre || a.topic - b.topic || a.id.localeCompare(b.id));
  return list;
}

export function htmlShell({ title, meta, body }) {
  const d = meta.date || (meta.createdAt || '').slice(0, 10) || '';
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body{font-family:Georgia,'Times New Roman',serif;color:#1f2421;max-width:820px;margin:0 auto;padding:2.5rem 1.5rem;line-height:1.55}
h1,h2,h3{font-family:Arial,Helvetica,sans-serif;color:#2b5c3f}
h1{border-bottom:3px solid #2b5c3f;padding-bottom:.4rem}
h2{margin-top:2rem;border-bottom:1px solid #dcdfdc;padding-bottom:.2rem}
table{border-collapse:collapse;width:100%;margin:1rem 0;font-family:Arial,sans-serif;font-size:.92rem}
th,td{border:1px solid #cfd4cf;padding:.5rem;text-align:left;vertical-align:top}
th{background:#eef4f0}
code,pre{font-family:'SFMono-Regular',Consolas,monospace;font-size:.85rem;background:#f4f6f4}
pre{padding:.6rem;border-radius:4px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.badge{display:inline-block;border-radius:4px;padding:.05rem .5rem;font-size:.8rem;font-family:Arial,sans-serif}
.b-bloquant{background:#7f1d1d;color:#fff}.b-majeur{background:#e11d48;color:#fff}
.b-moyen{background:#d97706;color:#fff}.b-mineur{background:#6b7280;color:#fff}
.ia{background:#fff7ed;border-left:4px solid #d97706;padding:.6rem 1rem;margin:1rem 0}
.sign{margin-top:3rem;border-top:1px solid #dcdfdc;padding-top:1rem;font-family:Arial,sans-serif;font-size:.9rem;color:#333}
.taux{font-size:2rem;color:#2b5c3f;font-weight:bold}
.mono{font-family:monospace}
@media print{body{max-width:none}}
</style></head><body>
${body}
<div class="sign">
  <p><strong>Audit assisté par intelligence artificielle, validé et signé par un auditeur humain.</strong></p>
  <p>Les tests automatisables ont été exécutés par code (axe-core), certains jugements de pertinence assistés par IA (Claude), et l'ensemble a été vérifié et validé par l'auditeur signataire. Aucun critère non vérifié n'est présenté comme conforme.</p>
  <p>Auditeur : <strong>${escapeHtml(meta.auditor?.nom || '—')}</strong>${meta.auditor?.organisme ? ' — ' + escapeHtml(meta.auditor.organisme) : ''}<br>
  Contact : ${escapeHtml(meta.auditor?.email || '—')}<br>
  Référentiel : ${escapeHtml(meta.referentiel || 'RGAA 4.1.2')} · Date : ${escapeHtml(d)}</p>
  <p>Signature : ____________________________</p>
</div>
</body></html>`;
}
