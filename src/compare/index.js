// Contre-audit : compare deux audits du même site (un audit de référence et un
// audit plus récent) et produit un rapport d'évolution. C'est la brique du
// suivi de correction et du monitoring par abonnement.
import fs from 'node:fs';
import path from 'node:path';
import { AUDITS_DIR, exists, readJSON, writeText } from '../utils/io.js';
import { allCriteria, VERDICT } from '../referentiel/index.js';
import { htmlShell, escapeHtml } from '../step6-livrables/commun.js';
import { AuditProject } from '../audit/project.js';

/** Liste les audits consolidés portant sur la même origine que `project`. */
export function comparableAudits(project) {
  const meta = project.meta();
  let origin;
  try { origin = new URL(meta.url).origin; } catch { return []; }
  if (!exists(AUDITS_DIR)) return [];
  return fs.readdirSync(AUDITS_DIR)
    .filter((d) => exists(path.join(AUDITS_DIR, d, 'consolidation.json')))
    .map((d) => {
      const m = readJSON(path.join(AUDITS_DIR, d, 'audit.json'), {});
      const c = readJSON(path.join(AUDITS_DIR, d, 'consolidation.json'), {});
      return { slug: d, url: m.url, createdAt: m.createdAt, taux: c.tauxConformite, complet: c.complet };
    })
    .filter((a) => {
      if (a.slug === meta.slug) return false;
      try { return new URL(a.url).origin === origin; } catch { return false; }
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/**
 * Compare l'audit `project` (récent) à l'audit `refSlug` (référence).
 * Retourne les données d'évolution et écrit livrables/rapport-evolution.html.
 */
export function compareAudits(project, refSlug) {
  const ref = AuditProject.open(refSlug);
  if (!ref) throw new Error(`Audit de référence introuvable : ${refSlug}`);
  const consoNew = project.consolidation();
  const consoRef = ref.consolidation();
  if (!consoNew || !consoRef)
    throw new Error('Les deux audits doivent être consolidés (étape 5) avant comparaison.');
  const metaNew = project.meta();
  const metaRef = ref.meta();

  const corriges = []; // NC -> C ou NA
  const restants = []; // NC -> NC
  const nouveaux = []; // (C/NA/ND) -> NC
  const regressions = []; // C -> NC (sous-ensemble de nouveaux, signalé à part)
  const aVerifier = []; // ND dans le nouvel audit

  for (const crit of allCriteria()) {
    const avant = (consoRef.criteres[crit.id] || {}).status || VERDICT.ND;
    const apres = (consoNew.criteres[crit.id] || {}).status || VERDICT.ND;
    const item = { id: crit.id, title: crit.title, topic: crit.topicName, avant, apres };
    if (avant === VERDICT.NC && (apres === VERDICT.C || apres === VERDICT.NA)) corriges.push(item);
    else if (avant === VERDICT.NC && apres === VERDICT.NC) restants.push(item);
    else if (avant !== VERDICT.NC && apres === VERDICT.NC) {
      nouveaux.push(item);
      if (avant === VERDICT.C) regressions.push(item);
    }
    if (apres === VERDICT.ND) aVerifier.push(item);
  }

  const evolution = {
    reference: { slug: metaRef.slug, date: (metaRef.createdAt || '').slice(0, 10), taux: consoRef.tauxConformite, complet: consoRef.complet },
    courant: { slug: metaNew.slug, date: (metaNew.createdAt || '').slice(0, 10), taux: consoNew.tauxConformite, complet: consoNew.complet },
    delta: Math.round((consoNew.tauxConformite - consoRef.tauxConformite) * 10) / 10,
    corriges, restants, nouveaux, regressions,
    nbAVerifier: aVerifier.length,
  };

  const out = writeText(
    path.join(project.dir, 'livrables', 'rapport-evolution.html'),
    renderEvolution(metaNew, evolution)
  );
  project.markStep('comparaison', {
    ref: refSlug, delta: evolution.delta,
    corriges: corriges.length, restants: restants.length, nouveaux: nouveaux.length,
    at: new Date().toISOString(),
  });
  return { evolution, rapport: out };
}

function liste(items, vide) {
  if (!items.length) return `<p>${escapeHtml(vide)}</p>`;
  return `<table><thead><tr><th>Critère</th><th>Intitulé</th><th>Avant</th><th>Après</th></tr></thead><tbody>` +
    items.map((i) =>
      `<tr><td>${escapeHtml(i.id)}</td><td>${escapeHtml(i.title)}</td><td>${escapeHtml(i.avant)}</td><td>${escapeHtml(i.apres)}</td></tr>`
    ).join('') + '</tbody></table>';
}

function renderEvolution(meta, ev) {
  const sens = ev.delta > 0 ? '▲' : ev.delta < 0 ? '▼' : '=';
  const couleur = ev.delta > 0 ? '#16a34a' : ev.delta < 0 ? '#e11d48' : '#6b7280';
  const body = `<h1>Rapport d'évolution de l'accessibilité</h1>
<p><strong>Site :</strong> ${escapeHtml(meta.url)}</p>
<p><strong>Audit de référence :</strong> ${escapeHtml(ev.reference.date)} (taux ${ev.reference.taux} %${ev.reference.complet ? '' : ', provisoire'})<br>
<strong>Audit courant :</strong> ${escapeHtml(ev.courant.date)} (taux ${ev.courant.taux} %${ev.courant.complet ? '' : ', provisoire'})</p>
<p class="taux" style="color:${couleur}">${sens} ${ev.delta > 0 ? '+' : ''}${ev.delta} point(s)</p>
${ev.courant.complet && ev.reference.complet ? '' : `<div class="ia"><strong>Attention :</strong> au moins un des deux audits est incomplet (critères non déterminés restants${ev.nbAVerifier ? ` — ${ev.nbAVerifier} à vérifier dans l'audit courant` : ''}). L'évolution affichée est provisoire.</div>`}

<h2>1. Non-conformités corrigées (${ev.corriges.length}) 🎉</h2>
${liste(ev.corriges, 'Aucune correction constatée depuis l’audit de référence.')}

<h2>2. Non-conformités restantes (${ev.restants.length})</h2>
${liste(ev.restants, 'Aucune non-conformité restante. Bravo !')}

<h2>3. Nouvelles non-conformités (${ev.nouveaux.length})${ev.regressions.length ? ` — dont ${ev.regressions.length} régression(s) ⚠️` : ''}</h2>
${liste(ev.nouveaux, 'Aucune nouvelle non-conformité.')}
${ev.regressions.length ? `<p><strong>Régressions</strong> (critères conformes lors de l'audit de référence, redevenus non conformes) : ${ev.regressions.map((r) => escapeHtml(r.id)).join(', ')}. À traiter en priorité : ce sont des acquis perdus.</p>` : ''}

<h2>4. Recommandation</h2>
<p>${ev.delta > 0
    ? 'La démarche de mise en conformité progresse. Poursuivre le plan d’actions et corriger les non-conformités restantes, en commençant par les plus sévères.'
    : ev.delta < 0
      ? 'Le niveau d’accessibilité s’est dégradé depuis l’audit de référence. Identifier les changements récents du site (mises en production, refontes, nouveaux contenus) à l’origine des régressions et les corriger rapidement.'
      : 'Le niveau d’accessibilité est stable. Poursuivre le plan d’actions pour corriger les non-conformités restantes.'}</p>`;
  return htmlShell({ title: "Rapport d'évolution", meta, body });
}
