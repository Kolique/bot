// Chargement + fusion du référentiel RGAA 4.1 :
//   data/rgaa-officiel/criteres.json  (libellés + tests officiels DINUM)
// + src/referentiel/meta.js           (routage machine / IA / humain)
// = objet critère unifié utilisé par tout le pipeline.
import path from 'node:path';
import { DATA_DIR, readJSON } from '../utils/io.js';
import { metaFor, TOPIC_APPLICABILITY } from './meta.js';

const OFFICIEL_DIR = path.join(DATA_DIR, 'rgaa-officiel');

// Verdicts possibles d'un critère (sur une page ou consolidé).
export const VERDICT = {
  C: 'C', // Conforme
  NC: 'NC', // Non conforme
  NA: 'NA', // Non applicable
  ND: 'ND', // Non déterminé (à vérifier — JAMAIS compté comme conforme)
};

// Origine d'un verdict, pour l'honnêteté du reporting.
export const SOURCE = {
  AUTO: 'auto', // test par code (axe/DOM)
  AI: 'ia', // jugement IA vision
  HUMAN: 'humain', // validation humaine
  NONE: 'aucune',
};

let _cache = null;

/** Nettoie les liens markdown de glossaire d'un libellé, en gardant le texte lisible. */
function cleanLabel(str) {
  if (!str) return '';
  return String(str).replace(/\[([^\]]+)\]\(#[^)]+\)/g, '$1');
}

/** Extrait les ancres de glossaire référencées dans un libellé. */
function glossaryAnchors(str) {
  const anchors = [];
  const re = /\[[^\]]+\]\(#([^)]+)\)/g;
  let m;
  while ((m = re.exec(String(str || '')))) anchors.push(m[1]);
  return anchors;
}

function loadRaw() {
  const criteres = readJSON(path.join(OFFICIEL_DIR, 'criteres.json'));
  let glossaire = {};
  try {
    glossaire = readJSON(path.join(OFFICIEL_DIR, 'glossaire.json'));
  } catch {
    /* glossaire optionnel */
  }
  return { criteres, glossaire };
}

function build() {
  if (_cache) return _cache;
  const { criteres, glossaire } = loadRaw();

  // Index du glossaire : { slug -> { title, body } }
  const glossaryIndex = {};
  const entries = glossaire.glossary || glossaire.entries || [];
  for (const e of Array.isArray(entries) ? entries : []) {
    const slug =
      e.slug ||
      (e.title || e.name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    glossaryIndex[slug] = {
      title: cleanLabel(e.title || e.name || slug),
      body: cleanLabel(
        Array.isArray(e.body) ? e.body.join('\n') : e.body || e.description || ''
      ),
    };
  }

  const topics = [];
  const byId = {};
  for (const t of criteres.topics) {
    const topicNum = t.number;
    const topicEntry = {
      number: topicNum,
      name: t.topic,
      applicability: TOPIC_APPLICABILITY[topicNum] || null,
      criteria: [],
    };
    for (const c of t.criteria) {
      const cr = c.criterium;
      const id = `${topicNum}.${cr.number}`;
      // Aplatit les tests : { "1": [ ... ], "2": [ ... ] } -> [{num, text}]
      const tests = [];
      for (const [tnum, arr] of Object.entries(cr.tests || {})) {
        const items = Array.isArray(arr) ? arr : [arr];
        tests.push({
          id: `${id}.${tnum}`,
          text: cleanLabel(items.map((x) => (typeof x === 'string' ? x : '')).join(' ')),
        });
      }
      const meta = metaFor(id);
      const criterion = {
        id,
        topic: topicNum,
        topicName: t.topic,
        number: cr.number,
        title: cleanLabel(cr.title),
        titleRaw: cr.title,
        glossary: [...new Set(glossaryAnchors(cr.title))],
        tests,
        references: cr.references || [],
        meta,
      };
      topicEntry.criteria.push(criterion);
      byId[id] = criterion;
    }
    topics.push(topicEntry);
  }

  _cache = { topics, byId, glossaryIndex, all: Object.values(byId) };
  return _cache;
}

export function getReferentiel() {
  return build();
}
export function getCriterion(id) {
  return build().byId[id] || null;
}
export function allCriteria() {
  return build().all;
}
export function getTopics() {
  return build().topics;
}
export function glossaryEntry(slug) {
  return build().glossaryIndex[slug] || null;
}

/** Explication pédagogique d'un critère (pour le bouton « Explique-moi » du cockpit). */
export function explainCriterion(id) {
  const c = getCriterion(id);
  if (!c) return null;
  const glossary = c.glossary
    .map((slug) => glossaryEntry(slug))
    .filter(Boolean)
    .slice(0, 4);
  return {
    id: c.id,
    topicName: c.topicName,
    title: c.title,
    tests: c.tests.map((t) => ({ id: t.id, text: t.text })),
    glossary,
    meta: c.meta,
  };
}
