// Configuration globale de l'outil, éditable depuis l'interface graphique.
// Stockée dans config.json à la racine (jamais commité — contient la clé API).
// Les variables d'environnement restent prioritaires (pour les scripts/CI).
import path from 'node:path';
import { ROOT, readJSON, writeJSON } from './utils/io.js';

const CONFIG_PATH = path.join(ROOT, 'config.json');

export const MODELES = [
  { id: 'claude-sonnet-5', label: 'Sonnet 5 — recommandé (~0,50 $/audit)' },
  { id: 'claude-haiku-4-5', label: 'Haiku 4.5 — économique (~0,16 $/audit)' },
  { id: 'claude-opus-5', label: 'Opus 5 — maximum (~0,80 $/audit)' },
];

const DEFAULTS = {
  apiKey: '',
  model: 'claude-sonnet-5',
  threshold: 0.9,
  maxPages: 40,
  auditeur: { nom: '', organisme: '', email: '', telephone: '' },
  facturation: {
    raisonSociale: '',
    adresse: '',
    siret: '',
    tvaMode: 'franchise', // 'franchise' (micro-entreprise, TVA non applicable) | 'assujetti'
    tvaNumero: '',
    iban: '',
    delaiPaiement: 30,
  },
};

export function loadConfig() {
  const saved = readJSON(CONFIG_PATH, {});
  return {
    ...DEFAULTS,
    ...saved,
    auditeur: { ...DEFAULTS.auditeur, ...(saved.auditeur || {}) },
    facturation: { ...DEFAULTS.facturation, ...(saved.facturation || {}) },
  };
}

/** Fusionne et sauvegarde une mise à jour partielle. */
export function saveConfig(partial) {
  const cur = loadConfig();
  const next = { ...cur };
  if (typeof partial.model === 'string' && partial.model) next.model = partial.model;
  if (partial.threshold !== undefined) {
    const t = parseFloat(partial.threshold);
    if (!Number.isNaN(t) && t >= 0.5 && t <= 1) next.threshold = t;
  }
  if (partial.maxPages !== undefined) {
    const m = parseInt(partial.maxPages, 10);
    if (!Number.isNaN(m) && m >= 3 && m <= 500) next.maxPages = m;
  }
  if (partial.auditeur && typeof partial.auditeur === 'object') {
    next.auditeur = { ...cur.auditeur };
    for (const k of ['nom', 'organisme', 'email', 'telephone'])
      if (typeof partial.auditeur[k] === 'string') next.auditeur[k] = partial.auditeur[k].trim();
  }
  if (partial.facturation && typeof partial.facturation === 'object') {
    next.facturation = { ...cur.facturation };
    for (const k of ['raisonSociale', 'adresse', 'siret', 'tvaMode', 'tvaNumero', 'iban'])
      if (typeof partial.facturation[k] === 'string') next.facturation[k] = partial.facturation[k].trim();
    if (partial.facturation.delaiPaiement !== undefined) {
      const d = parseInt(partial.facturation.delaiPaiement, 10);
      if (!Number.isNaN(d) && d >= 0 && d <= 120) next.facturation.delaiPaiement = d;
    }
    if (!['franchise', 'assujetti'].includes(next.facturation.tvaMode)) next.facturation.tvaMode = 'franchise';
  }
  // Clé API : chaîne non vide = nouvelle clé ; '__CLEAR__' = effacer ; sinon inchangée.
  if (typeof partial.apiKey === 'string') {
    if (partial.apiKey === '__CLEAR__') next.apiKey = '';
    else if (partial.apiKey.trim()) next.apiKey = partial.apiKey.trim();
  }
  writeJSON(CONFIG_PATH, next);
  return next;
}

/** Version sûre pour l'interface : la clé n'est jamais renvoyée en clair. */
export function maskedConfig() {
  const c = loadConfig();
  const envKey = !!process.env.ANTHROPIC_API_KEY;
  return {
    model: c.model,
    threshold: c.threshold,
    maxPages: c.maxPages,
    auditeur: c.auditeur,
    facturation: c.facturation,
    hasKey: !!c.apiKey || envKey,
    keyHint: c.apiKey
      ? '…' + c.apiKey.slice(-4)
      : envKey
        ? "variable d'environnement"
        : '',
    modeles: MODELES,
  };
}

// ---- résolveurs utilisés par le moteur (env > config > défaut) ----
export function resolveApiKey() {
  return process.env.ANTHROPIC_API_KEY || (loadConfig().apiKey || '').trim();
}
export function resolveModel() {
  return process.env.COCKPIT_AI_MODEL || loadConfig().model;
}
export function resolveThreshold() {
  const env = parseFloat(process.env.COCKPIT_AI_THRESHOLD || '');
  if (!Number.isNaN(env)) return env;
  return loadConfig().threshold;
}
export function resolveAuditeur() {
  return loadConfig().auditeur;
}
