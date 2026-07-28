// Gestion d'un « projet d'audit » sur disque.
// Un audit = un dossier audits/<slug>-<date>/ contenant tout son état.
import path from 'node:path';
import fs from 'node:fs';
import { AUDITS_DIR, ensureDir, readJSON, writeJSON, exists, slugFromUrl, dateStamp } from '../utils/io.js';
import { resolveAuditeur } from '../config.js';

export class AuditProject {
  constructor(dir) {
    this.dir = dir;
  }

  static create(url, { nowISO, auditor } = {}) {
    const date = dateStamp(nowISO);
    const slug = `${slugFromUrl(url)}-${date}`;
    const dir = path.join(AUDITS_DIR, slug);
    ensureDir(dir);
    const p = new AuditProject(dir);
    if (!exists(p.file('audit.json'))) {
      const conf = resolveAuditeur();
      p.writeMeta({
        url,
        slug,
        createdAt: nowISO || null,
        auditor: auditor || {
          nom: conf.nom || 'À COMPLÉTER',
          organisme: conf.organisme || 'À COMPLÉTER',
          email: conf.email || 'À COMPLÉTER',
          telephone: conf.telephone || '',
        },
        // Entité auditée (le client) — utilisée par la déclaration, le schéma
        // pluriannuel et le plan d'actions. Éditable depuis l'interface.
        client: { entite: '', contactEmail: '', urlSite: url },
        referentiel: 'RGAA 4.1.2',
        etapes: {},
      });
    }
    return p;
  }

  /** Ouvre le projet le plus récent, ou celui correspondant au slug/dir fourni. */
  static open(target) {
    if (target && exists(path.join(target, 'audit.json'))) return new AuditProject(target);
    if (target && exists(path.join(AUDITS_DIR, target, 'audit.json')))
      return new AuditProject(path.join(AUDITS_DIR, target));
    // sinon : le plus récent
    if (!exists(AUDITS_DIR)) return null;
    const dirs = fs
      .readdirSync(AUDITS_DIR)
      .map((d) => path.join(AUDITS_DIR, d))
      .filter((d) => exists(path.join(d, 'audit.json')));
    if (!dirs.length) return null;
    dirs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return new AuditProject(dirs[0]);
  }

  file(name) {
    return path.join(this.dir, name);
  }
  pageDir(pageId) {
    return ensureDir(path.join(this.dir, 'pages', pageId));
  }

  // ---- meta ----
  meta() {
    return readJSON(this.file('audit.json'));
  }
  writeMeta(m) {
    writeJSON(this.file('audit.json'), m);
  }
  markStep(step, info) {
    const m = this.meta();
    m.etapes[step] = { ...(m.etapes[step] || {}), ...info };
    this.writeMeta(m);
  }

  // ---- artefacts (lecture/écriture typées) ----
  saveSitemap(d) { return writeJSON(this.file('sitemap.json'), d); }
  sitemap() { return readJSON(this.file('sitemap.json'), null); }

  saveEchantillon(d) { return writeJSON(this.file('echantillon.json'), d); }
  echantillon() { return readJSON(this.file('echantillon.json'), null); }

  saveFindings(d) { return writeJSON(this.file('findings.json'), d); }
  findings() { return readJSON(this.file('findings.json'), null); }

  saveReponsesHumaines(d) { return writeJSON(this.file('reponses-humaines.json'), d); }
  reponsesHumaines() { return readJSON(this.file('reponses-humaines.json'), { reponses: {} }); }

  saveConsolidation(d) { return writeJSON(this.file('consolidation.json'), d); }
  consolidation() { return readJSON(this.file('consolidation.json'), null); }
}
