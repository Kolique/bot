// Étape 3 — Client du jugement par IA (Claude vision).
// Utilise l'API Claude en vision : capture de l'élément + extrait de code + question
// de pertinence, réponse structurée (JSON via tool-use) avec niveau de confiance.
//
// Sans ANTHROPIC_API_KEY, l'étape est ignorée proprement (les critères concernés
// restent « non déterminés » et basculent vers la revue humaine — jamais conformes
// par défaut). Un mode mock (COCKPIT_AI_MOCK=1) permet de tester le flux hors-ligne.
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.COCKPIT_AI_MODEL || 'claude-sonnet-5';

const VERDICT_TOOL = {
  name: 'verdict_rgaa',
  description: 'Rendre un verdict de conformité RGAA pour l\'élément analysé.',
  input_schema: {
    type: 'object',
    properties: {
      verdict: {
        type: 'string',
        enum: ['C', 'NC', 'NA'],
        description: 'C = conforme, NC = non conforme, NA = non applicable au regard du critère.',
      },
      confiance: {
        type: 'number',
        description: 'Niveau de confiance entre 0 et 1.',
      },
      justification: {
        type: 'string',
        description: 'Explication courte (1-2 phrases) en français justifiant le verdict.',
      },
    },
    required: ['verdict', 'confiance', 'justification'],
  },
};

export function aiAvailable() {
  return !!process.env.ANTHROPIC_API_KEY || process.env.COCKPIT_AI_MOCK === '1';
}

export function aiMode() {
  if (process.env.COCKPIT_AI_MOCK === '1') return 'mock';
  if (process.env.ANTHROPIC_API_KEY) return 'live';
  return 'absent';
}

let _client = null;
function client() {
  if (!_client) _client = new Anthropic();
  return _client;
}

/** Jugement mock déterministe (pour tests hors-ligne). */
function mockJudge({ critId, question, snippet }) {
  const s = (snippet || '').toLowerCase();
  // Heuristiques simples et déterministes.
  let verdict = 'C';
  let confiance = 0.95;
  let justification = 'Élément jugé pertinent (simulation).';
  if (/en savoir plus|cliquez ici|lire la suite|détails|\bici\b/.test(s)) {
    verdict = 'NC';
    confiance = 0.92;
    justification = 'Intitulé de lien peu explicite hors contexte (simulation).';
  } else if (/alt=""/.test(s)) {
    verdict = 'C';
    confiance = 0.6; // décoratif douteux -> revue humaine
    justification = 'Image marquée décorative : pertinence à confirmer (simulation).';
  } else if (/placeholder=/.test(s) && !/aria-label|<label/.test(s)) {
    verdict = 'NC';
    confiance = 0.88; // sous le seuil -> revue humaine
    justification = 'Étiquette probablement absente (placeholder seul) (simulation).';
  } else if (/alt="[^"]{1,3}"/.test(s)) {
    verdict = 'NC';
    confiance = 0.7;
    justification = 'Alternative textuelle très courte, pertinence douteuse (simulation).';
  }
  return { verdict, confiance, justification, model: 'mock' };
}

/**
 * Juge un élément (image/lien/champ…) au regard d'un critère.
 * @param {{critId, critTitle, question, snippet, imagePath}} task
 */
export async function judge(task) {
  if (aiMode() === 'mock') return mockJudge(task);

  const content = [];
  if (task.imagePath && fs.existsSync(task.imagePath)) {
    const b64 = fs.readFileSync(task.imagePath).toString('base64');
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: b64 },
    });
  }
  content.push({
    type: 'text',
    text:
      `Tu es auditeur expert RGAA 4.1.2. Analyse l'élément ci-dessous au regard du critère ${task.critId} : « ${task.critTitle} ».\n\n` +
      `Question de pertinence : ${task.question}\n\n` +
      `Extrait de code HTML de l'élément :\n\`\`\`html\n${task.snippet}\n\`\`\`\n\n` +
      (task.context ? `Contexte : ${task.context}\n\n` : '') +
      `Rends un verdict via l'outil verdict_rgaa. Sois strict : en cas de doute, verdict NC ou confiance basse. ` +
      `La capture d'écran (si fournie) montre l'élément surligné en rouge.`,
  });

  const resp = await client().messages.create({
    model: MODEL,
    max_tokens: 500,
    tools: [VERDICT_TOOL],
    tool_choice: { type: 'tool', name: 'verdict_rgaa' },
    messages: [{ role: 'user', content }],
  });
  const toolUse = resp.content.find((b) => b.type === 'tool_use');
  if (!toolUse) throw new Error('Réponse IA sans verdict structuré.');
  const out = toolUse.input;
  return {
    verdict: out.verdict,
    confiance: typeof out.confiance === 'number' ? out.confiance : 0.5,
    justification: out.justification || '',
    model: MODEL,
  };
}
