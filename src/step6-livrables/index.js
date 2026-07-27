// Étape 6 — Génération des livrables finaux (français) :
//   - rapport d'audit complet (HTML)
//   - déclaration d'accessibilité pré-remplie au format réglementaire français (HTML)
//   - plan d'action priorisé (HTML)
//   - e-mail de restitution client (texte)
import path from 'node:path';
import { ensureDir, writeText } from '../utils/io.js';
import { getTopics, VERDICT } from '../referentiel/index.js';
import { htmlShell, escapeHtml, collectNonConformites, niveauConformite } from './commun.js';

const STATUT = { C: 'Conforme', NC: 'Non conforme', NA: 'Non applicable', ND: 'Non déterminé' };

function badge(sev) {
  const cls = { Bloquant: 'b-bloquant', Majeur: 'b-majeur', Moyen: 'b-moyen', Mineur: 'b-mineur' }[sev] || 'b-mineur';
  return `<span class="badge ${cls}">${escapeHtml(sev)}</span>`;
}

function methodologieHtml() {
  return `<h2>1. Méthodologie</h2>
<p>Cet audit a été réalisé selon le <strong>Référentiel Général d'Amélioration de l'Accessibilité (RGAA 4.1.2)</strong>
et sa méthodologie de contrôle (méthode d'échantillonnage DINUM). Il combine trois modes de vérification, distingués
tout au long du rapport&nbsp;:</p>
<ul>
  <li><strong>Tests automatiques par code</strong> (axe-core) pour les critères automatisables&nbsp;;</li>
  <li><strong>Jugements assistés par IA</strong> (Claude, vision) pour certains critères de pertinence, chaque verdict
      étant accompagné d'un niveau de confiance&nbsp;; tout verdict incertain a été renvoyé à la revue humaine&nbsp;;</li>
  <li><strong>Vérifications humaines</strong> (navigation clavier, lecteur d'écran, zoom, revue éditoriale) pour les
      critères exigeant un jugement humain.</li>
</ul>
<p>Conformément à la règle d'honnêteté de la démarche, <strong>aucun critère non vérifié n'est présenté comme conforme</strong>
et le taux affiché n'est pas gonflé.</p>`;
}

function echantillonHtml(project) {
  const ech = project.echantillon();
  if (!ech) return '';
  const rows = ech.sample.filter((s) => s.inclus).map((s) =>
    `<tr><td>${escapeHtml(s.title || '')}</td><td class="mono">${escapeHtml(s.url)}</td><td>${escapeHtml(s.raison || '')}</td></tr>`
  ).join('');
  return `<h2>2. Périmètre et échantillon</h2>
<p>${ech.sample.filter((s) => s.inclus).length} page(s) auditée(s), sélectionnées selon la méthode DINUM
(pages obligatoires, au moins une page par gabarit, parcours clés).</p>
<table><thead><tr><th>Page</th><th>URL</th><th>Motif de sélection</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function syntheseHtml(conso) {
  const parThem = conso.parThematique.map((t) =>
    `<tr><td>${t.topic}. ${escapeHtml(t.nom)}</td><td>${t.C}</td><td>${t.NC}</td><td>${t.NA}</td><td>${t.ND}</td><td>${t.taux === null ? '—' : t.taux + ' %'}</td></tr>`
  ).join('');
  return `<h2>3. Synthèse des résultats</h2>
<p class="taux">${conso.tauxConformite} %</p>
<p>Taux de conformité RGAA (critères conformes / critères applicables)${conso.complet ? '' : ' — <strong>provisoire</strong>, l\'audit comporte encore des critères non déterminés'}.</p>
<table><thead><tr><th>Indicateur</th><th>Nombre</th></tr></thead><tbody>
<tr><td>Critères conformes</td><td>${conso.counts.C}</td></tr>
<tr><td>Critères non conformes</td><td>${conso.counts.NC}</td></tr>
<tr><td>Critères non applicables</td><td>${conso.counts.NA}</td></tr>
<tr><td>Critères non déterminés (à vérifier)</td><td>${conso.counts.ND}</td></tr>
</tbody></table>
<h3>Détail par thématique</h3>
<table><thead><tr><th>Thématique</th><th>C</th><th>NC</th><th>NA</th><th>ND</th><th>Taux</th></tr></thead><tbody>${parThem}</tbody></table>
<h3>Origine des vérifications</h3>
<p>Critères vérifiés par&nbsp;: tests automatiques (${conso.sourcesUsed.auto}), IA (${conso.sourcesUsed.ia}), humain (${conso.sourcesUsed.humain}).</p>`;
}

function nonConformitesHtml(ncs) {
  if (!ncs.length) return '<h2>4. Non-conformités</h2><p>Aucune non-conformité relevée.</p>';
  const items = ncs.map((nc) => {
    const preuves = nc.evidence.slice(0, 3).map((e) =>
      `<li>Page <span class="mono">${escapeHtml(e.pageId)}</span> — ${escapeHtml(e.help || '')}` +
      (e.selector ? `<br>Sélecteur : <code>${escapeHtml(e.selector)}</code>` : '') +
      (e.html ? `<pre>${escapeHtml(e.html)}</pre>` : '') +
      (e.screenshot ? `<br><img src="${escapeHtml(e.screenshot)}" alt="Capture localisant le défaut" style="max-width:360px;border:1px solid #ccc">` : '') +
      (e.helpUrl ? `<br><a href="${escapeHtml(e.helpUrl)}">Référence technique</a>` : '') +
      `</li>`
    ).join('');
    const notes = nc.notes.slice(0, 3).map((n) => `<li>${escapeHtml(n.source || '')} : ${escapeHtml(n.texte)}</li>`).join('');
    return `<div style="margin:1.5rem 0;padding-bottom:1rem;border-bottom:1px solid #eee">
      <h3>Critère ${escapeHtml(nc.id)} — ${escapeHtml(nc.title)} ${badge(nc.severite)}</h3>
      <p><strong>Thématique :</strong> ${nc.topic}. ${escapeHtml(nc.topicName)} · <strong>Pages concernées :</strong> ${escapeHtml((nc.pagesNC || []).join(', ') || '—')}</p>
      <p><strong>Recommandation :</strong> ${escapeHtml(nc.remediation)}</p>
      ${preuves ? `<p><strong>Preuves :</strong></p><ul>${preuves}</ul>` : ''}
      ${notes ? `<p><strong>Observations :</strong></p><ul>${notes}</ul>` : ''}
    </div>`;
  }).join('');
  return `<h2>4. Non-conformités priorisées par sévérité</h2>
<p>${ncs.length} critère(s) non conforme(s), classé(s) du plus au moins critique.</p>${items}`;
}

function genRapport(project, conso, findings) {
  const meta = project.meta();
  const ncs = collectNonConformites(conso, findings);
  const body = `<h1>Rapport d'audit d'accessibilité RGAA 4.1.2</h1>
<p><strong>Site audité :</strong> ${escapeHtml(meta.url)}<br>
<strong>Date :</strong> ${escapeHtml((meta.createdAt || '').slice(0, 10))}<br>
<strong>État de conformité :</strong> ${niveauConformite(conso.tauxConformite)} (${conso.tauxConformite} %)</p>
${conso.complet ? '' : `<div class="ia"><strong>Audit incomplet.</strong> ${escapeHtml(conso.avertissement || '')}</div>`}
${methodologieHtml()}
${echantillonHtml(project)}
${syntheseHtml(conso)}
${nonConformitesHtml(ncs)}
<h2>5. Annexe</h2>
<p>La grille d'audit détaillée des 106 critères est fournie au format tableur (<span class="mono">grille-audit-rgaa.xlsx</span>).</p>`;
  return htmlShell({ title: "Rapport d'audit RGAA", meta, body });
}

function genDeclaration(project, conso) {
  const meta = project.meta();
  const niveau = niveauConformite(conso.tauxConformite);
  const ncsTop = Object.values(conso.criteres).filter((c) => c.status === VERDICT.NC).slice(0, 20)
    .map((c) => `<li>Critère ${escapeHtml(c.id)} — ${escapeHtml(c.title)}</li>`).join('');
  const ech = project.echantillon();
  const pages = ech ? ech.sample.filter((s) => s.inclus).map((s) => `<li class="mono">${escapeHtml(s.url)}</li>`).join('') : '';
  const body = `<h1>Déclaration d'accessibilité</h1>
<p><strong>${escapeHtml(meta.auditor?.organisme || '[NOM DE L\'ENTITÉ]')}</strong> s'engage à rendre son site internet accessible
conformément à l'article 47 de la loi n° 2005-102 du 11 février 2005.</p>
<p>Cette déclaration d'accessibilité s'applique à&nbsp;: <strong>${escapeHtml(meta.url)}</strong>.</p>

<h2>État de conformité</h2>
<p>Ce site est <strong>${niveau}</strong> avec le référentiel RGAA 4.1.2. ${conso.complet ? '' : '(Résultat provisoire : audit en cours de finalisation.)'}</p>

<h2>Résultats des tests</h2>
<p>L'audit de conformité réalisé révèle que <strong>${conso.tauxConformite} %</strong> des critères applicables du RGAA 4.1.2 sont respectés.</p>

<h2>Contenus non accessibles</h2>
<p>Les non-conformités suivantes ont été relevées&nbsp;:</p>
<ul>${ncsTop || '<li>—</li>'}</ul>

<h2>Établissement de cette déclaration</h2>
<p>Cette déclaration a été établie le ${escapeHtml((meta.createdAt || '').slice(0, 10))}.</p>
<p><strong>Technologies utilisées pour la réalisation du site :</strong> HTML, CSS, JavaScript.</p>
<p><strong>Environnement de test / outils :</strong> audit assisté par IA (axe-core, Claude vision) et vérifications humaines (navigateur, lecteur d'écran, clavier, zoom).</p>
<p><strong>Pages du site ayant fait l'objet de la vérification de conformité :</strong></p>
<ul>${pages || '<li>—</li>'}</ul>

<h2>Retour d'information et contact</h2>
<p>Si vous n'arrivez pas à accéder à un contenu ou à un service, vous pouvez contacter le responsable du site pour être orienté vers une alternative accessible ou obtenir le contenu sous une autre forme.</p>
<p>Contact : [ADRESSE E-MAIL / FORMULAIRE DE CONTACT DE L'ENTITÉ].</p>

<h2>Voies de recours</h2>
<p>Si vous constatez un défaut d'accessibilité vous empêchant d'accéder à un contenu ou à une fonctionnalité du site, que vous nous le signalez et que vous ne parvenez pas à obtenir une réponse, vous êtes en droit de faire parvenir vos doléances ou une demande de saisine au Défenseur des droits (formulaire en ligne, permanences, ou courrier gratuit&nbsp;: Défenseur des droits, Libre réponse 71120, 75342 Paris CEDEX 07).</p>`;
  return htmlShell({ title: "Déclaration d'accessibilité", meta, body });
}

function genPlanAction(project, conso, findings) {
  const meta = project.meta();
  const ncs = collectNonConformites(conso, findings);
  const rows = ncs.map((nc, i) =>
    `<tr><td>${i + 1}</td><td>${badge(nc.severite)}</td><td>${escapeHtml(nc.id)}</td>
     <td>${escapeHtml(nc.title)}</td><td>${escapeHtml(nc.remediation)}</td>
     <td>${escapeHtml((nc.pagesNC || []).join(', '))}</td><td>À planifier</td></tr>`
  ).join('');
  const body = `<h1>Plan d'action de mise en conformité</h1>
<p><strong>Site :</strong> ${escapeHtml(meta.url)} · <strong>Taux actuel :</strong> ${conso.tauxConformite} %</p>
<p>Actions classées par ordre de priorité (sévérité décroissante). La colonne « Échéance » est à compléter avec le client.</p>
<table><thead><tr><th>#</th><th>Sévérité</th><th>Critère</th><th>Problème</th><th>Action corrective</th><th>Pages</th><th>Échéance</th></tr></thead>
<tbody>${rows || '<tr><td colspan="7">Aucune action requise.</td></tr>'}</tbody></table>`;
  return htmlShell({ title: "Plan d'action RGAA", meta, body });
}

function genEmail(project, conso, findings) {
  const meta = project.meta();
  const ncs = collectNonConformites(conso, findings);
  const nbBloquants = ncs.filter((n) => n.severite === 'Bloquant' || n.severite === 'Majeur').length;
  const top = ncs.slice(0, 5).map((n) => `  • [${n.severite}] Critère ${n.id} — ${n.title}`).join('\n');
  return `Objet : Restitution de votre audit d'accessibilité RGAA — ${meta.url}

Bonjour,

Veuillez trouver ci-joint les livrables de l'audit d'accessibilité numérique de votre site ${meta.url}, réalisé selon le référentiel RGAA 4.1.2.

RÉSULTAT PRINCIPAL
Taux de conformité : ${conso.tauxConformite} %${conso.complet ? '' : ' (provisoire)'} — votre site est ${niveauConformite(conso.tauxConformite)}.
Critères conformes : ${conso.counts.C} · non conformes : ${conso.counts.NC} · non applicables : ${conso.counts.NA}${conso.counts.ND ? ' · à vérifier : ' + conso.counts.ND : ''}.

POINTS D'ATTENTION PRIORITAIRES (${nbBloquants} non-conformité(s) majeure(s) ou bloquante(s))
${top || '  • Aucune non-conformité majeure.'}

LIVRABLES JOINTS
  1. Rapport d'audit complet (rapport-audit.html)
  2. Déclaration d'accessibilité pré-remplie (declaration-accessibilite.html)
  3. Plan d'action priorisé (plan-action.html)
  4. Grille d'audit détaillée des 106 critères (grille-audit-rgaa.xlsx)

Cet audit a été assisté par des outils automatisés et par intelligence artificielle, puis vérifié, validé et signé par moi-même en tant qu'auditeur. Il constitue une base opposable pour votre mise en conformité.

Je reste à votre disposition pour vous présenter ces résultats et, si vous le souhaitez, prendre en charge les corrections.

Bien cordialement,
${meta.auditor?.nom || '[VOTRE NOM]'}
${meta.auditor?.organisme || ''}
${meta.auditor?.email || ''}
`;
}

export function generateDeliverables(project) {
  const conso = project.consolidation();
  if (!conso) throw new Error("Aucune consolidation : lancez d'abord l'étape 5 (cockpit consolidate).");
  const findings = project.findings();
  const outDir = ensureDir(path.join(project.dir, 'livrables'));

  const files = {};
  files.rapport = writeText(path.join(outDir, 'rapport-audit.html'), genRapport(project, conso, findings));
  files.declaration = writeText(path.join(outDir, 'declaration-accessibilite.html'), genDeclaration(project, conso));
  files.plan = writeText(path.join(outDir, 'plan-action.html'), genPlanAction(project, conso, findings));
  files.email = writeText(path.join(outDir, 'email-restitution.txt'), genEmail(project, conso, findings));

  project.markStep('6-livrables', { at: new Date().toISOString() });
  return files;
}
