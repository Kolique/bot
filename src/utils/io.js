// Utilitaires fichiers/chemins + petit logger coloré.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(fileURLToPath(import.meta.url), '../../..');
export const DATA_DIR = path.join(ROOT, 'data');
export const AUDITS_DIR = path.join(ROOT, 'audits');

export function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

export function readJSON(p, fallback = undefined) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    if (fallback !== undefined) return fallback;
    throw e;
  }
}

export function writeJSON(p, data) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
  return p;
}

export function writeText(p, text) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, text, 'utf8');
  return p;
}

export function exists(p) {
  return fs.existsSync(p);
}

// ----- logger minimal -----
const C = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

export const log = {
  step: (n, msg) => console.log(`${C.bold}${C.cyan}▶ Étape ${n}${C.reset} ${msg}`),
  info: (msg) => console.log(`  ${msg}`),
  ok: (msg) => console.log(`  ${C.green}✓${C.reset} ${msg}`),
  warn: (msg) => console.log(`  ${C.yellow}⚠${C.reset} ${msg}`),
  err: (msg) => console.log(`  ${C.red}✗${C.reset} ${msg}`),
  dim: (msg) => console.log(`  ${C.dim}${msg}${C.reset}`),
  title: (msg) => console.log(`\n${C.bold}${msg}${C.reset}`),
};

/** Slug lisible pour nommer les dossiers d'audit à partir d'une URL. */
export function slugFromUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '-');
  } catch {
    return String(url).replace(/[^a-z0-9.-]/gi, '-').slice(0, 40);
  }
}

/** Date au format YYYY-MM-DD à partir d'un ISO fourni (pas de Date.now caché). */
export function dateStamp(iso) {
  return (iso || new Date().toISOString()).slice(0, 10);
}
