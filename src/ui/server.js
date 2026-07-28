// Interface graphique locale du Cockpit RGAA.
// Un petit serveur HTTP (node:http, aucune dépendance) sert un tableau de bord
// en français qui pilote les 6 étapes du pipeline sans ligne de commande.
// Tout reste local : le serveur n'écoute que sur 127.0.0.1.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { AuditProject } from '../audit/project.js';
import { AUDITS_DIR, exists, log } from '../utils/io.js';
import { crawlSite } from '../step1-cartographie/crawler.js';
import { proposeEchantillon } from '../step1-cartographie/echantillon.js';
import { runAutomatedTests } from '../step2-auto/index.js';
import { runAiJudgments } from '../step3-ia/index.js';
import { generateCockpit } from '../step4-cockpit/index.js';
import { consolidate } from '../step5-consolidation/index.js';
import { exportGrille } from '../step5-consolidation/grille.js';
import { generateDeliverables } from '../step6-livrables/index.js';
import { exportPdf } from '../step6-livrables/pdf.js';
import { generateCorrectifs } from '../step7-correctifs/index.js';
import { compareAudits, comparableAudits } from '../compare/index.js';
import { loadConfig, saveConfig, maskedConfig } from '../config.js';
import {
  listDocs, getDoc, saveDoc, setStatut, deleteDoc, convertToFacture,
  renderDocHtml, totals, PRESTATIONS, STATUTS,
} from '../facturation/index.js';
import { renderDashboard } from './page.js';

const ANSI_RE = /\x1b\[[0-9;]*m/g;

// ---- état en mémoire (un seul job à la fois : outil mono-utilisateur) ----
let currentSlug = null; // audit actif
let job = null; // { name, state: 'running'|'done'|'error', log: [], error }

function project() {
  const p = AuditProject.open(currentSlug || undefined);
  if (p) currentSlug = p.meta().slug;
  return p;
}

/** Exécute une étape en tâche de fond en capturant les logs console. */
function startJob(name, fn) {
  if (job && job.state === 'running') {
    const err = new Error('Une étape est déjà en cours. Attendez la fin.');
    err.status = 409;
    throw err;
  }
  job = { name, state: 'running', log: [], startedAt: new Date().toISOString() };
  const orig = console.log;
  console.log = (...a) => {
    job.log.push(a.join(' ').replace(ANSI_RE, ''));
    if (job.log.length > 400) job.log.shift();
    orig(...a);
  };
  Promise.resolve()
    .then(fn)
    .then(() => {
      job.state = 'done';
    })
    .catch((e) => {
      job.state = 'error';
      job.error = e.message;
      job.log.push('ERREUR : ' + e.message);
    })
    .finally(() => {
      console.log = orig;
    });
}

// ---- helpers HTTP ----
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 10 * 1024 * 1024) reject(new Error('Corps trop volumineux.'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('JSON invalide.'));
      }
    });
    req.on('error', reject);
  });
}

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pdf': 'application/pdf',
};

/** Sert un fichier d'un dossier d'audit, avec garde anti-traversée. */
function serveAuditFile(res, urlPath) {
  const rel = decodeURIComponent(urlPath.replace(/^\/audit\//, ''));
  const full = path.normalize(path.join(AUDITS_DIR, rel));
  if (!full.startsWith(AUDITS_DIR + path.sep) || !exists(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404);
    return res.end('Introuvable');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
}

// ---- construction de l'état renvoyé au tableau de bord ----
function stateSnapshot() {
  const p = project();
  const conf = maskedConfig();
  const state = {
    aiKey: conf.hasKey,
    config: conf,
    job: job ? { name: job.name, state: job.state, log: job.log.slice(-60), error: job.error || null } : null,
    audit: null,
  };
  if (!p) return state;
  const meta = p.meta();
  const ech = p.echantillon();
  const conso = p.consolidation();
  const livDir = path.join(p.dir, 'livrables');
  const cockpitTasks = (() => {
    try {
      const h = fs.readFileSync(p.file('cockpit.html'), 'utf8');
      const m = h.match(/"totalTasks":(\d+)/);
      return m ? parseInt(m[1], 10) : null;
    } catch {
      return null;
    }
  })();
  state.audit = {
    slug: meta.slug,
    url: meta.url,
    client: meta.client || { entite: '', contactEmail: '' },
    etapes: meta.etapes || {},
    sample: ech ? ech.sample : null,
    sampleStats: ech ? ech.stats : null,
    findings: exists(p.file('findings.json')),
    cockpit: exists(p.file('cockpit.html')),
    cockpitTasks,
    reponses: Object.keys((p.reponsesHumaines().reponses) || {}).length,
    conso: conso
      ? { taux: conso.tauxConformite, complet: conso.complet, counts: conso.counts }
      : null,
    livrables: exists(livDir) ? fs.readdirSync(livDir).sort() : [],
    // Seuls les audits ANTÉRIEURS peuvent servir de référence au contre-audit.
    comparables: conso
      ? comparableAudits(p).filter((c) => String(c.createdAt) < String(meta.createdAt))
      : [],
  };
  return state;
}

function listAudits() {
  if (!exists(AUDITS_DIR)) return [];
  return fs
    .readdirSync(AUDITS_DIR)
    .filter((d) => exists(path.join(AUDITS_DIR, d, 'audit.json')))
    .map((d) => {
      const m = JSON.parse(fs.readFileSync(path.join(AUDITS_DIR, d, 'audit.json'), 'utf8'));
      return { slug: d, url: m.url, createdAt: m.createdAt };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// ---- routage ----
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = `${req.method} ${url.pathname}`;

  try {
    if (route === 'GET /') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderDashboard());
    }
    if (url.pathname.startsWith('/audit/')) return serveAuditFile(res, url.pathname);

    if (route === 'GET /api/state') return json(res, 200, stateSnapshot());
    if (route === 'GET /api/audits') return json(res, 200, { audits: listAudits() });

    if (route === 'GET /api/config') return json(res, 200, maskedConfig());
    if (route === 'POST /api/config') {
      const body = await readBody(req);
      saveConfig(body);
      return json(res, 200, maskedConfig());
    }

    // ---------- Facturation (devis / factures) ----------
    if (route === 'GET /api/factu') {
      const docs = listDocs().map((d) => ({ ...d, totaux: totals(d) }));
      return json(res, 200, { docs, prestations: PRESTATIONS, statuts: STATUTS });
    }
    if (route === 'POST /api/factu/save') {
      const doc = saveDoc(await readBody(req));
      return json(res, 200, { ok: true, doc });
    }
    if (route === 'POST /api/factu/statut') {
      const { id, statut } = await readBody(req);
      const doc = setStatut(id, statut);
      if (!doc) return json(res, 404, { error: 'Document introuvable.' });
      return json(res, 200, { ok: true, doc });
    }
    if (route === 'POST /api/factu/convert') {
      const { id } = await readBody(req);
      const facture = convertToFacture(id);
      return json(res, 200, { ok: true, facture });
    }
    if (route === 'POST /api/factu/delete') {
      const { id } = await readBody(req);
      if (!deleteDoc(id)) return json(res, 404, { error: 'Document introuvable.' });
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && url.pathname.startsWith('/factu/')) {
      const id = decodeURIComponent(url.pathname.replace('/factu/', '')).replace(/\.html$/, '');
      const doc = getDoc(id);
      if (!doc) {
        res.writeHead(404);
        return res.end('Document introuvable');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderDocHtml(doc));
    }

    // Infos de l'entité auditée (le client) — utilisées par les documents légaux.
    if (route === 'POST /api/client') {
      const body = await readBody(req);
      const p = project();
      if (!p) return json(res, 404, { error: 'Aucun audit.' });
      const meta = p.meta();
      meta.client = {
        ...(meta.client || {}),
        entite: typeof body.entite === 'string' ? body.entite.trim() : (meta.client || {}).entite || '',
        contactEmail: typeof body.contactEmail === 'string' ? body.contactEmail.trim() : (meta.client || {}).contactEmail || '',
      };
      p.writeMeta(meta);
      // Regénère les livrables si la consolidation existe déjà.
      let regen = false;
      if (p.consolidation()) {
        generateDeliverables(p);
        regen = true;
      }
      return json(res, 200, { ok: true, livrablesRegeneres: regen });
    }

    if (route === 'POST /api/select') {
      const { slug } = await readBody(req);
      if (!exists(path.join(AUDITS_DIR, slug, 'audit.json')))
        return json(res, 404, { error: 'Audit introuvable.' });
      currentSlug = slug;
      return json(res, 200, { ok: true });
    }

    if (route === 'POST /api/init') {
      const { url: siteUrl, max } = await readBody(req);
      if (!/^https?:\/\//.test(siteUrl || ''))
        return json(res, 400, { error: 'URL invalide : elle doit commencer par http(s)://' });
      const nowISO = new Date().toISOString();
      const proj = AuditProject.create(siteUrl, { nowISO });
      currentSlug = proj.meta().slug;
      startJob('Étape 1 — Cartographie & échantillon', async () => {
        console.log(`Exploration de ${siteUrl}…`);
        const sitemap = await crawlSite(siteUrl, { maxPages: parseInt(max, 10) || loadConfig().maxPages || 40, nowISO });
        proj.saveSitemap(sitemap);
        const ech = proposeEchantillon(sitemap);
        proj.saveEchantillon(ech);
        proj.markStep('1-cartographie', { pages: sitemap.pages.length, echantillon: ech.sample.length, at: nowISO });
        console.log(`${sitemap.pages.length} page(s) explorée(s), ${ech.sample.length} dans l'échantillon.`);
      });
      return json(res, 202, { ok: true, slug: currentSlug });
    }

    if (route === 'POST /api/echantillon') {
      const { includes } = await readBody(req);
      const p = project();
      if (!p) return json(res, 404, { error: 'Aucun audit.' });
      const ech = p.echantillon();
      if (!ech) return json(res, 400, { error: "Pas d'échantillon : lancez l'étape 1." });
      for (const s of ech.sample)
        if (includes && Object.prototype.hasOwnProperty.call(includes, s.pageId))
          s.inclus = !!includes[s.pageId];
      p.saveEchantillon(ech);
      return json(res, 200, { ok: true });
    }

    if (route === 'POST /api/step') {
      const { step, mock, refSlug } = await readBody(req);
      const p = project();
      if (!p) return json(res, 404, { error: "Aucun audit : commencez par l'étape 1." });

      const steps = {
        scan: ['Étape 2 — Tests automatiques', async () => runAutomatedTests(p)],
        ia: ['Étape 3 — Jugements IA', async () => {
          const prev = process.env.COCKPIT_AI_MOCK;
          if (mock) process.env.COCKPIT_AI_MOCK = '1';
          try {
            const r = await runAiJudgments(p);
            if (r && r.skipped) console.log('Étape IA sautée (pas de clé API) : ces critères passeront en revue humaine.');
          } finally {
            if (mock) {
              if (prev === undefined) delete process.env.COCKPIT_AI_MOCK;
              else process.env.COCKPIT_AI_MOCK = prev;
            }
          }
        }],
        cockpit: ['Étape 4 — Génération du cockpit humain', async () => {
          const r = generateCockpit(p);
          console.log(`${r.tasks} vérification(s) humaine(s), ~${r.estimationMinutes} min estimées.`);
        }],
        consolidate: ['Étape 5 — Consolidation & taux', async () => {
          const c = consolidate(p);
          await exportGrille(p);
          console.log(`Taux : ${c.tauxConformite} %${c.complet ? '' : ' (provisoire)'} — C:${c.counts.C} NC:${c.counts.NC} NA:${c.counts.NA} ND:${c.counts.ND}`);
        }],
        livrables: ['Étape 6 — Livrables finaux', async () => {
          generateDeliverables(p);
          console.log('Rapport, déclaration, plan d\'action et e-mail générés.');
        }],
        correctifs: ['Option — Correctifs de code (IA)', async () => {
          const prev = process.env.COCKPIT_AI_MOCK;
          if (mock) process.env.COCKPIT_AI_MOCK = '1';
          try {
            const r = await generateCorrectifs(p);
            console.log(`${r.fixes} correctif(s) — voir livrables/correctifs-techniques.html`);
          } finally {
            if (mock) {
              if (prev === undefined) delete process.env.COCKPIT_AI_MOCK;
              else process.env.COCKPIT_AI_MOCK = prev;
            }
          }
        }],
        pdf: ['Export PDF des livrables', async () => {
          const files = await exportPdf(p);
          console.log(`${files.length} PDF générés dans livrables/.`);
        }],
        compare: ['Contre-audit — rapport d\'évolution', async () => {
          if (!refSlug) throw new Error('Audit de référence manquant.');
          const { evolution } = compareAudits(p, refSlug);
          const s = evolution.delta > 0 ? '+' : '';
          console.log(`Taux : ${evolution.reference.taux} % → ${evolution.courant.taux} % (${s}${evolution.delta} pt)`);
          console.log(`Corrigées : ${evolution.corriges.length} · Restantes : ${evolution.restants.length} · Nouvelles : ${evolution.nouveaux.length}${evolution.regressions.length ? ` (dont ${evolution.regressions.length} régression(s))` : ''}`);
          console.log('Rapport : livrables/rapport-evolution.html');
        }],
        chain: ['Étapes 2 → 6 enchaînées', async () => {
          const prev = process.env.COCKPIT_AI_MOCK;
          if (mock) process.env.COCKPIT_AI_MOCK = '1';
          try {
            console.log('— Étape 2 : tests automatiques —');
            await runAutomatedTests(p);
            console.log('— Étape 3 : jugements IA —');
            const r = await runAiJudgments(p);
            if (r && r.skipped) console.log('(IA sautée : pas de clé — revue humaine élargie)');
            console.log('— Étape 4 : cockpit humain —');
            const g = generateCockpit(p);
            console.log(`${g.tasks} vérification(s) humaine(s) à traiter.`);
            console.log('— Étape 5 : consolidation —');
            const c = consolidate(p);
            await exportGrille(p);
            console.log(`Taux provisoire : ${c.tauxConformite} %`);
            console.log('— Étape 6 : livrables —');
            generateDeliverables(p);
            console.log('Terminé. Ouvrez le cockpit pour la revue humaine, puis réimportez vos réponses.');
          } finally {
            if (mock) {
              if (prev === undefined) delete process.env.COCKPIT_AI_MOCK;
              else process.env.COCKPIT_AI_MOCK = prev;
            }
          }
        }],
      };
      const def = steps[step];
      if (!def) return json(res, 400, { error: `Étape inconnue : ${step}` });
      startJob(def[0], def[1]);
      return json(res, 202, { ok: true });
    }

    if (route === 'POST /api/import') {
      const body = await readBody(req);
      const p = project();
      if (!p) return json(res, 404, { error: 'Aucun audit.' });
      const reponses = body.reponses || body;
      if (!reponses || typeof reponses !== 'object' || Array.isArray(reponses))
        return json(res, 400, { error: 'Format inattendu : fichier exporté du cockpit requis.' });
      p.saveReponsesHumaines({ importedAt: new Date().toISOString(), reponses });
      startJob('Réponses humaines + reconsolidation', async () => {
        console.log(`${Object.keys(reponses).length} réponse(s) humaine(s) réintégrée(s).`);
        const c = consolidate(p);
        await exportGrille(p);
        generateDeliverables(p);
        console.log(`Nouveau taux : ${c.tauxConformite} %${c.complet ? ' (définitif)' : ' (provisoire)'} — livrables regénérés.`);
      });
      return json(res, 202, { ok: true });
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Introuvable');
  } catch (e) {
    json(res, e.status || 500, { error: e.message });
  }
}

/** Ouvre le navigateur par défaut (meilleur effort, silencieux si impossible). */
function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  try {
    spawn(cmd, [url], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' }).unref();
  } catch {
    /* pas de bureau : l'utilisateur ouvrira l'URL lui-même */
  }
}

export function startUi({ port = 4321, open = true } = {}) {
  const server = http.createServer(handle);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${port}`;
      log.title('Cockpit RGAA — interface graphique');
      log.ok(`Tableau de bord : ${url}`);
      log.info('Laissez cette fenêtre ouverte pendant vos audits. Ctrl+C pour quitter.');
      if (open) openBrowser(url);
      resolve({ server, url });
    });
  });
}
