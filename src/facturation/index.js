// Facturation locale : devis et factures de l'auditeur.
// Stockage dans facturation.json à la racine (gitignoré — données commerciales).
// Numérotation continue par type et par année (DEV-2026-001, FA-2026-001).
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, readJSON, writeJSON } from '../utils/io.js';
import { loadConfig } from '../config.js';

const STORE_PATH = path.join(ROOT, 'facturation.json');

// Pré-réglages : les offres commerciales de l'auditeur.
export const PRESTATIONS = [
  { code: 'flash', designation: "Pré-audit flash d'accessibilité RGAA (diagnostic rapide + synthèse)", pu: 490 },
  { code: 'complet', designation: "Audit complet d'accessibilité RGAA 4.1.2 (106 critères, rapport opposable, déclaration, plan d'actions)", pu: 3500 },
  { code: 'correction', designation: "Correction des non-conformités d'accessibilité (forfait selon devis)", pu: 0 },
  { code: 'monitoring', designation: "Abonnement monitoring accessibilité (re-scans mensuels + alertes) — 1 mois", pu: 149 },
];

export const STATUTS = {
  devis: ['brouillon', 'envoyé', 'accepté', 'refusé'],
  facture: ['émise', 'payée', 'annulée'],
};

function loadStore() {
  return readJSON(STORE_PATH, { seq: {}, docs: [] });
}
function saveStore(s) {
  writeJSON(STORE_PATH, s);
}

export function listDocs() {
  const s = loadStore();
  return s.docs.slice().sort((a, b) => (b.numero || '').localeCompare(a.numero || ''));
}

export function getDoc(id) {
  return loadStore().docs.find((d) => d.id === id) || null;
}

function nextNumero(store, type, dateISO) {
  const year = (dateISO || new Date().toISOString()).slice(0, 4);
  const prefix = type === 'devis' ? 'DEV' : 'FA';
  const key = `${prefix}-${year}`;
  store.seq[key] = (store.seq[key] || 0) + 1;
  return `${prefix}-${year}-${String(store.seq[key]).padStart(3, '0')}`;
}

function sanitizeLignes(lignes) {
  return (Array.isArray(lignes) ? lignes : [])
    .map((l) => ({
      designation: String(l.designation || '').slice(0, 500),
      qte: Math.max(0, parseFloat(l.qte) || 0),
      pu: Math.max(0, parseFloat(l.pu) || 0),
    }))
    .filter((l) => l.designation);
}

export function totals(doc) {
  const ht = doc.lignes.reduce((s, l) => s + l.qte * l.pu, 0);
  const tva = ht * ((doc.tvaTaux || 0) / 100);
  return { ht, tva, ttc: ht + tva };
}

/** Crée ou met à jour un document. Le numéro est attribué à la création, jamais modifié. */
export function saveDoc(input) {
  const store = loadStore();
  const conf = loadConfig().facturation || {};
  const now = new Date().toISOString();
  let doc = input.id ? store.docs.find((d) => d.id === input.id) : null;

  if (!doc) {
    const type = input.type === 'facture' ? 'facture' : 'devis';
    doc = {
      id: 'doc_' + crypto.randomBytes(6).toString('hex'),
      type,
      numero: nextNumero(store, type, now),
      date: now.slice(0, 10),
      statut: type === 'devis' ? 'brouillon' : 'émise',
      createdAt: now,
    };
    store.docs.push(doc);
  }
  // Champs éditables
  doc.client = {
    nom: String(input.client?.nom || doc.client?.nom || '').slice(0, 200),
    adresse: String(input.client?.adresse || doc.client?.adresse || '').slice(0, 600),
    email: String(input.client?.email || doc.client?.email || '').slice(0, 200),
  };
  if (input.lignes) doc.lignes = sanitizeLignes(input.lignes);
  if (!doc.lignes) doc.lignes = [];
  doc.tvaTaux = input.tvaTaux !== undefined
    ? Math.max(0, parseFloat(input.tvaTaux) || 0)
    : doc.tvaTaux !== undefined ? doc.tvaTaux : (conf.tvaMode === 'assujetti' ? 20 : 0);
  if (input.objet !== undefined) doc.objet = String(input.objet).slice(0, 300);
  if (input.notes !== undefined) doc.notes = String(input.notes).slice(0, 1000);
  if (input.auditSlug !== undefined) doc.auditSlug = input.auditSlug || null;
  doc.updatedAt = now;

  saveStore(store);
  return doc;
}

export function setStatut(id, statut) {
  const store = loadStore();
  const doc = store.docs.find((d) => d.id === id);
  if (!doc) return null;
  if (!STATUTS[doc.type].includes(statut)) throw new Error('Statut invalide pour ce type.');
  doc.statut = statut;
  doc.updatedAt = new Date().toISOString();
  saveStore(store);
  return doc;
}

export function deleteDoc(id) {
  const store = loadStore();
  const i = store.docs.findIndex((d) => d.id === id);
  if (i === -1) return false;
  store.docs.splice(i, 1);
  saveStore(store);
  return true;
}

/** Convertit un devis accepté en facture (nouveau document, numérotation facture). */
export function convertToFacture(id) {
  const devis = getDoc(id);
  if (!devis || devis.type !== 'devis') throw new Error('Devis introuvable.');
  const store = loadStore();
  const now = new Date().toISOString();
  const facture = {
    id: 'doc_' + crypto.randomBytes(6).toString('hex'),
    type: 'facture',
    numero: nextNumero(store, 'facture', now),
    date: now.slice(0, 10),
    statut: 'émise',
    client: { ...devis.client },
    lignes: devis.lignes.map((l) => ({ ...l })),
    tvaTaux: devis.tvaTaux,
    objet: devis.objet || '',
    notes: devis.notes || '',
    auditSlug: devis.auditSlug || null,
    fromDevis: devis.numero,
    createdAt: now,
    updatedAt: now,
  };
  store.docs.push(facture);
  // le devis converti passe « accepté » s'il ne l'était pas
  const d = store.docs.find((x) => x.id === id);
  if (d && d.statut !== 'accepté') d.statut = 'accepté';
  saveStore(store);
  return facture;
}

// ---------- rendu HTML imprimable ----------
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function eur(n) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}
function frDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function addDays(iso, days) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function renderDocHtml(doc) {
  const conf = loadConfig();
  const em = conf.facturation || {};
  const aud = conf.auditeur || {};
  const t = totals(doc);
  const estDevis = doc.type === 'devis';
  const titre = estDevis ? 'DEVIS' : 'FACTURE';
  const delai = parseInt(em.delaiPaiement, 10) || 30;
  const echeance = addDays(doc.date, delai);
  const validite = addDays(doc.date, 30);
  const franchise = doc.tvaTaux === 0;

  const lignes = doc.lignes.map((l) => `<tr>
    <td>${esc(l.designation)}</td>
    <td class="num">${l.qte.toLocaleString('fr-FR')}</td>
    <td class="num">${eur(l.pu)}</td>
    <td class="num">${eur(l.qte * l.pu)}</td>
  </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)} ${esc(doc.numero)}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#1f2421;max-width:800px;margin:0 auto;padding:2.5rem 1.5rem;line-height:1.45;font-size:.95rem}
.head{display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.5rem}
h1{color:#2b5c3f;font-size:1.6rem;margin:0 0 .2rem}
.numero{font-size:1.05rem;color:#444}
.bloc{border:1px solid #dcdfdc;border-radius:8px;padding:.8rem 1rem;min-width:260px}
.bloc h3{margin:0 0 .3rem;font-size:.8rem;text-transform:uppercase;color:#2b5c3f;letter-spacing:.05em}
table{border-collapse:collapse;width:100%;margin:1.2rem 0}
th,td{border:1px solid #cfd4cf;padding:.55rem .6rem;text-align:left;vertical-align:top}
th{background:#eef4f0}
td.num,th.num{text-align:right;white-space:nowrap}
.totaux{margin-left:auto;width:290px}
.totaux td{border:none;padding:.25rem .6rem}
.totaux tr.ttc td{font-weight:bold;font-size:1.1rem;border-top:2px solid #2b5c3f;color:#2b5c3f}
.mentions{font-size:.78rem;color:#555;margin-top:2rem;border-top:1px solid #dcdfdc;padding-top:.8rem}
.sign{margin-top:2.2rem;display:flex;justify-content:space-between;gap:2rem;flex-wrap:wrap}
.sign .case{border:1px dashed #aaa;border-radius:6px;padding:.7rem 1rem;min-width:280px;min-height:110px;font-size:.85rem;color:#555}
.objet{background:#f4f6f4;border-radius:6px;padding:.5rem .9rem;margin:.8rem 0}
@media print{body{padding:0}.noprint{display:none}}
</style></head><body>
<div class="head">
  <div>
    <h1>${esc(titre)}</h1>
    <div class="numero"><strong>N° ${esc(doc.numero)}</strong><br>
    Date : ${frDate(doc.date)}<br>
    ${estDevis ? `Validité : ${frDate(validite)}` : `Échéance : ${frDate(echeance)}`}
    ${doc.fromDevis ? `<br>Réf. devis : ${esc(doc.fromDevis)}` : ''}</div>
  </div>
  <div class="bloc">
    <h3>Émetteur</h3>
    <strong>${esc(em.raisonSociale || aud.organisme || '[À CONFIGURER — onglet Facturation]')}</strong><br>
    ${esc(em.adresse || '[Adresse]').replace(/\n/g, '<br>')}<br>
    SIRET : ${esc(em.siret || '[SIRET]')}<br>
    ${em.tvaNumero ? 'TVA : ' + esc(em.tvaNumero) + '<br>' : ''}
    ${esc(aud.email || '')}${aud.telephone ? ' · ' + esc(aud.telephone) : ''}
  </div>
  <div class="bloc">
    <h3>Client</h3>
    <strong>${esc(doc.client.nom || '[Client]')}</strong><br>
    ${esc(doc.client.adresse || '').replace(/\n/g, '<br>')}<br>
    ${esc(doc.client.email || '')}
  </div>
</div>

${doc.objet ? `<div class="objet"><strong>Objet :</strong> ${esc(doc.objet)}</div>` : ''}

<table>
  <thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">PU HT</th><th class="num">Total HT</th></tr></thead>
  <tbody>${lignes || '<tr><td colspan="4">—</td></tr>'}</tbody>
</table>

<table class="totaux">
  <tr><td>Total HT</td><td class="num">${eur(t.ht)}</td></tr>
  <tr><td>TVA ${franchise ? '' : '(' + doc.tvaTaux + ' %)'}</td><td class="num">${franchise ? 'non applicable' : eur(t.tva)}</td></tr>
  <tr class="ttc"><td>Total ${franchise ? '' : 'TTC'}</td><td class="num">${eur(t.ttc)}</td></tr>
</table>

${doc.notes ? `<p>${esc(doc.notes).replace(/\n/g, '<br>')}</p>` : ''}

${estDevis ? `<div class="sign">
  <div class="case">Bon pour accord<br>Date, nom et signature du client :</div>
  <div class="case">L'émetteur :<br>${esc(aud.nom || '')}</div>
</div>` : ''}

<div class="mentions">
${franchise ? '<p>TVA non applicable, art. 293 B du CGI.</p>' : ''}
${estDevis
    ? `<p>Devis gratuit, valable 30 jours à compter de sa date d'émission. Toute prestation commence après réception du devis signé avec la mention « Bon pour accord »${em.acompte ? ' et le versement de l’acompte convenu' : ''}.</p>`
    : `<p>Paiement à ${delai} jours, soit au plus tard le ${frDate(echeance)}${em.iban ? ' — virement sur le compte IBAN ' + esc(em.iban) : ''}.
Pénalités de retard : 3 fois le taux d'intérêt légal. Indemnité forfaitaire pour frais de recouvrement en cas de retard : 40 €.
Pas d'escompte pour paiement anticipé.</p>`}
</div>
<p class="noprint" style="text-align:center;margin-top:2rem"><button onclick="window.print()" style="padding:.6rem 1.4rem;font-size:1rem;cursor:pointer">🖨️ Imprimer / PDF</button></p>
</body></html>`;
}
