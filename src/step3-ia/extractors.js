// Étape 3 — Extraction des éléments candidats à juger par l'IA, par critère.
// Chaque élément reçoit un identifiant temporaire (data-cockpit-id) qui sert
// ensuite de sélecteur pour la capture d'écran.

// Critères pour lesquels on sait extraire des éléments à juger.
// scope 'element' : un jugement par élément ; scope 'page' : un jugement global.
export const EXTRACTORS = {
  '1.1': { scope: 'element', kind: 'image-info' },
  '1.3': { scope: 'element', kind: 'image-info' },
  '1.2': { scope: 'element', kind: 'image-deco' },
  '2.1': { scope: 'element', kind: 'iframe' },
  '2.2': { scope: 'element', kind: 'iframe' },
  '5.4': { scope: 'element', kind: 'caption' },
  '5.5': { scope: 'element', kind: 'caption' },
  '6.1': { scope: 'element', kind: 'link' },
  '8.6': { scope: 'page', kind: 'title' },
  '9.1': { scope: 'page', kind: 'headings' },
  '11.1': { scope: 'element', kind: 'field' },
  '11.2': { scope: 'element', kind: 'field' },
  '11.7': { scope: 'element', kind: 'legend' },
  '11.9': { scope: 'element', kind: 'button' },
};

const KIND_SELECTOR = {
  'image-info': 'img[alt]:not([alt=""]), [role="img"][aria-label]',
  'image-deco': 'img[alt=""], img[role="presentation"], img[aria-hidden="true"]',
  iframe: 'iframe[title], frame[title]',
  caption: 'table > caption',
  link: 'a[href]',
  field: 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea',
  legend: 'fieldset > legend',
  button: 'button, input[type="submit"], input[type="button"], [role="button"]',
};

/**
 * Extrait les éléments/données candidats d'une page pour un critère donné.
 * Retourne { scope, items } (element) ou { scope, data } (page).
 */
export async function extractCandidates(page, critId, { limit = 12 } = {}) {
  const ex = EXTRACTORS[critId];
  if (!ex) return null;

  if (ex.scope === 'page') {
    const data = await page.evaluate((kind) => {
      if (kind === 'title') return { title: (document.title || '').trim() };
      if (kind === 'headings') {
        return {
          headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({
            niveau: parseInt(h.tagName.substring(1), 10),
            texte: (h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100),
          })),
        };
      }
      return {};
    }, ex.kind);
    return { scope: 'page', kind: ex.kind, data };
  }

  const selector = KIND_SELECTOR[ex.kind];
  const items = await page.evaluate(
    ({ selector, kind, limit }) => {
      const genericRe = /^(en savoir plus|cliquez ici|lire la suite|voir|détails|ici|plus|>>?|lien)$/i;
      const out = [];
      const els = [...document.querySelectorAll(selector)];
      let i = 0;
      // Pour les liens : prioriser les intitulés génériques/douteux.
      const ordered = kind === 'link'
        ? els.sort((a, b) => {
            const ta = (a.textContent || '').trim();
            const tb = (b.textContent || '').trim();
            return (genericRe.test(tb) || tb.length < 4 ? 1 : 0) - (genericRe.test(ta) || ta.length < 4 ? 1 : 0);
          })
        : els;
      for (const el of ordered) {
        if (out.length >= limit) break;
        i += 1;
        const id = `cockpit-ai-${kind}-${i}`;
        el.setAttribute('data-cockpit-id', id);
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        out.push({
          id,
          snippet: (el.outerHTML || '').slice(0, 500),
          text,
        });
      }
      return out;
    },
    { selector, kind: ex.kind, limit }
  );
  return { scope: 'element', kind: ex.kind, items };
}
