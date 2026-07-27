// Étape 2a — Exécution d'axe-core sur une page + sondes DOM complémentaires.
import { AxeBuilder } from '@axe-core/playwright';
import { TOPIC_APPLICABILITY } from '../referentiel/meta.js';

/** Lance axe-core (WCAG 2.1 A/AA + best-practices) et normalise le résultat. */
export async function runAxe(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze();
  const norm = (arr) =>
    (arr || []).map((r) => ({
      id: r.id,
      impact: r.impact || null,
      help: r.help,
      description: r.description,
      helpUrl: r.helpUrl,
      nodes: (r.nodes || []).map((n) => ({
        target: n.target,
        html: (n.html || '').slice(0, 400),
        failureSummary: (n.failureSummary || '').slice(0, 400),
      })),
    }));
  return {
    violations: norm(results.violations),
    passes: norm(results.passes),
    incomplete: norm(results.incomplete),
    inapplicable: (results.inapplicable || []).map((r) => r.id),
  };
}

/**
 * Sondes DOM : applicabilité par thématique + vérifications techniques ponctuelles
 * (doctype pour le critère 8.1, présence d'éléments, etc.).
 */
export async function domProbe(page) {
  const selectors = {};
  for (const [topic, sel] of Object.entries(TOPIC_APPLICABILITY)) {
    if (sel) selectors[topic] = sel;
  }
  return page.evaluate((sels) => {
    const counts = {};
    for (const [topic, sel] of Object.entries(sels)) {
      try {
        counts[topic] = document.querySelectorAll(sel).length;
      } catch {
        counts[topic] = 1; // en cas de sélecteur invalide, on considère applicable
      }
    }
    const dt = document.doctype;
    return {
      applicabilityCounts: counts,
      doctype: {
        present: !!dt,
        name: dt ? dt.name : null,
        isHtml5: !!dt && dt.name === 'html' && !dt.publicId && !dt.systemId,
      },
      lang: document.documentElement.getAttribute('lang') || '',
      title: (document.title || '').trim(),
      hasSkipLink: !!document.querySelector(
        'a[href^="#"]:not([href="#"])'
      ),
      langChanges: document.querySelectorAll('[lang]').length - (document.documentElement.getAttribute('lang') ? 1 : 0),
      metaRefresh: !!document.querySelector('meta[http-equiv="refresh" i]'),
      documentLinks: document.querySelectorAll(
        'a[href$=".pdf" i], a[href$=".doc" i], a[href$=".docx" i], a[href$=".xls" i], a[href$=".xlsx" i], a[href$=".ppt" i], a[href$=".pptx" i], a[href$=".odt" i]'
      ).length,
      blankLinks: document.querySelectorAll('a[target="_blank"]').length,
      quotes: document.querySelectorAll('blockquote, q').length,
    };
  }, selectors);
}
