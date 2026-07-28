// Export PDF des livrables : imprime chaque document HTML du dossier
// livrables/ en PDF A4 via Chromium (aucun service externe).
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from '../utils/browser.js';
import { log } from '../utils/io.js';

export async function exportPdf(project) {
  const dir = path.join(project.dir, 'livrables');
  if (!fs.existsSync(dir)) throw new Error("Aucun livrable : lancez d'abord l'étape 6.");
  const htmlFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
  if (!htmlFiles.length) throw new Error('Aucun document HTML à convertir.');

  const browser = await launchBrowser();
  const out = [];
  try {
    const page = await browser.newPage();
    for (const f of htmlFiles) {
      const src = path.join(dir, f);
      const dest = path.join(dir, f.replace(/\.html$/, '.pdf'));
      await page.goto('file://' + src, { waitUntil: 'networkidle' });
      await page.pdf({
        path: dest,
        format: 'A4',
        printBackground: true,
        margin: { top: '18mm', bottom: '18mm', left: '15mm', right: '15mm' },
      });
      out.push(dest);
      log.ok(`PDF : ${path.basename(dest)}`);
    }
  } finally {
    await browser.close();
  }
  project.markStep('pdf', { fichiers: out.length, at: new Date().toISOString() });
  return out;
}
