// Étape 5 (livrable) — Grille d'audit au format tableur (.xlsx) + export .csv.
import path from 'node:path';
import ExcelJS from 'exceljs';
import { allCriteria, VERDICT } from '../referentiel/index.js';
import { writeText, ensureDir } from '../utils/io.js';

const STATUT_LABEL = {
  [VERDICT.C]: 'Conforme',
  [VERDICT.NC]: 'Non conforme',
  [VERDICT.NA]: 'Non applicable',
  [VERDICT.ND]: 'Non déterminé',
};
const STATUT_COLOR = {
  [VERDICT.C]: 'FFC6EFCE',
  [VERDICT.NC]: 'FFFFC7CE',
  [VERDICT.NA]: 'FFEDEDED',
  [VERDICT.ND]: 'FFFFEB9C',
};

export async function exportGrille(project) {
  const conso = project.consolidation();
  if (!conso) throw new Error("Aucune consolidation : lancez d'abord l'étape 5.");
  const meta = project.meta();
  const criteria = allCriteria();
  const outDir = ensureDir(path.join(project.dir, 'livrables'));

  const wb = new ExcelJS.Workbook();
  wb.creator = meta.auditor?.nom || 'Cockpit RGAA';
  wb.created = new Date();

  // --- Feuille synthèse ---
  const s = wb.addWorksheet('Synthèse');
  s.columns = [{ width: 32 }, { width: 18 }];
  s.addRow(['Audit RGAA 4.1.2 — Synthèse']).font = { bold: true, size: 14 };
  s.addRow([]);
  s.addRow(['Site audité', meta.url]);
  s.addRow(['Référentiel', conso.referentiel]);
  s.addRow(['Taux de conformité', `${conso.tauxConformite} %`]);
  s.addRow(['Audit complet', conso.complet ? 'Oui' : 'Non (critères non déterminés restants)']);
  s.addRow(['Critères conformes', conso.counts.C]);
  s.addRow(['Critères non conformes', conso.counts.NC]);
  s.addRow(['Critères non applicables', conso.counts.NA]);
  s.addRow(['Critères non déterminés', conso.counts.ND]);
  s.addRow([]);
  s.addRow(['Détail par thématique']).font = { bold: true };
  s.addRow(['Thématique', 'Conforme', 'Non conforme', 'Non applicable', 'Non déterminé', 'Taux']);
  for (const t of conso.parThematique) {
    s.addRow([`${t.topic}. ${t.nom}`, t.C, t.NC, t.NA, t.ND, t.taux === null ? '—' : `${t.taux} %`]);
  }

  // --- Feuille grille détaillée (avec commentaires de l'auditeur) ---
  const g = wb.addWorksheet("Grille d'audit");
  g.columns = [
    { header: 'Thématique', key: 'them', width: 22 },
    { header: 'Critère', key: 'id', width: 9 },
    { header: 'Intitulé', key: 'titre', width: 60 },
    { header: 'Statut', key: 'statut', width: 16 },
    { header: 'Évalué par', key: 'sources', width: 18 },
    { header: 'Pages non conformes', key: 'pagesNC', width: 20 },
    { header: 'Commentaires', key: 'comm', width: 55 },
  ];
  g.getRow(1).font = { bold: true };
  g.views = [{ state: 'frozen', ySplit: 1 }];
  const rows = [];
  for (const crit of criteria) {
    const c = conso.criteres[crit.id];
    const commentaires = (c.pages || [])
      .filter((p) => p.note)
      .map((p) => `${p.pageId} : ${p.note}`)
      .join('\n');
    const row = g.addRow({
      them: `${crit.topic}. ${crit.topicName}`,
      id: crit.id,
      titre: crit.title,
      statut: STATUT_LABEL[c.status],
      sources: (c.sources || []).join(', ') || '—',
      pagesNC: (c.pagesNC || []).join(', ') || '',
      comm: commentaires,
    });
    row.getCell('statut').fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: STATUT_COLOR[c.status] },
    };
    row.getCell('titre').alignment = { wrapText: true, vertical: 'top' };
    row.getCell('comm').alignment = { wrapText: true, vertical: 'top' };
    rows.push([crit.topic + '. ' + crit.topicName, crit.id, crit.title, STATUT_LABEL[c.status], (c.sources || []).join(' ') || '-', (c.pagesNC || []).join(' '), commentaires.replace(/\n/g, ' | ')]);
  }

  // --- Feuille « Détail par page » : les 106 critères évalués page par page ---
  const findings = project.findings();
  const pages = findings ? findings.pages : [];
  const d = wb.addWorksheet('Détail par page');
  d.columns = [
    { header: 'Critère', key: 'id', width: 9 },
    { header: 'Intitulé', key: 'titre', width: 55 },
    ...pages.map((p) => ({ header: p.pageId, key: p.pageId, width: 8 })),
  ];
  d.getRow(1).font = { bold: true };
  d.views = [{ state: 'frozen', xSplit: 2, ySplit: 2 }];
  // Ligne 2 : titres des pages (pour savoir à quoi correspond p001…)
  const titleRow = d.addRow({
    id: '',
    titre: 'Page auditée →',
    ...Object.fromEntries(pages.map((p) => [p.pageId, (p.title || p.url).slice(0, 30)])),
  });
  titleRow.font = { italic: true, size: 8 };
  for (const crit of criteria) {
    const c = conso.criteres[crit.id];
    const byPage = Object.fromEntries((c.pages || []).map((p) => [p.pageId, p.status]));
    const row = d.addRow({
      id: crit.id,
      titre: crit.title,
      ...Object.fromEntries(pages.map((p) => [p.pageId, byPage[p.pageId] || ''])),
    });
    row.getCell('titre').alignment = { wrapText: true, vertical: 'top' };
    for (const p of pages) {
      const cell = row.getCell(p.pageId);
      if (byPage[p.pageId])
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUT_COLOR[byPage[p.pageId]] } };
      cell.alignment = { horizontal: 'center' };
    }
  }

  const xlsxPath = path.join(outDir, 'grille-audit-rgaa.xlsx');
  await wb.xlsx.writeFile(xlsxPath);

  // CSV (compatibilité tableur universelle)
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [
    ['Thematique', 'Critere', 'Intitule', 'Statut', 'Evalue par', 'Pages non conformes', 'Commentaires'].map(esc).join(';'),
    ...rows.map((r) => r.map(esc).join(';')),
  ].join('\n');
  const csvPath = path.join(outDir, 'grille-audit-rgaa.csv');
  writeText(csvPath, '﻿' + csv); // BOM pour Excel

  return { xlsx: xlsxPath, csv: csvPath };
}
