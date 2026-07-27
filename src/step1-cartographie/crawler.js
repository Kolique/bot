// Étape 1a — Exploration du site (crawl same-origin, en largeur).
// Pour chaque page on collecte : URL finale, statut, titre, liens internes,
// une signature de gabarit (structure DOM) et un type détecté (page obligatoire).
import { launchBrowser, openPage } from '../utils/browser.js';
import { log } from '../utils/io.js';

// Motifs d'URL/de texte des pages « obligatoires » de la méthode DINUM.
const PAGE_TYPES = [
  { type: 'accueil', url: /^\/?$/, texte: /accueil|home/i, obligatoire: true },
  { type: 'contact', url: /contact/i, texte: /contact/i, obligatoire: true },
  { type: 'mentions-legales', url: /mentions?-?l[ée]gales?|legal/i, texte: /mentions? l[ée]gales?/i, obligatoire: true },
  { type: 'accessibilite', url: /accessibilit/i, texte: /accessibilit/i, obligatoire: true },
  { type: 'plan-du-site', url: /plan-?du-?site|sitemap|plan/i, texte: /plan du site/i, obligatoire: true },
  { type: 'aide', url: /\b(aide|faq|help|support)\b/i, texte: /\b(aide|faq|support)\b/i, obligatoire: true },
  { type: 'authentification', url: /(connexion|login|signin|se-connecter|compte|mon-compte|inscription|register)/i, texte: /(connexion|se connecter|s.identifier|mon compte|inscription)/i, obligatoire: true },
  { type: 'recherche', url: /(recherche|search|resultats)/i, texte: /recherche/i, obligatoire: false },
  // Parcours e-commerce (tunnel de commande)
  { type: 'produit', url: /(produit|product|article|\/p\/|item)/i, texte: null, obligatoire: false },
  { type: 'panier', url: /(panier|cart|basket)/i, texte: /panier/i, obligatoire: false },
  { type: 'commande', url: /(commande|checkout|paiement|payment|tunnel|livraison)/i, texte: /(commander|passer commande|paiement|valider)/i, obligatoire: false },
];

function detectTypeFromUrl(pathname) {
  for (const pt of PAGE_TYPES) {
    if (pt.url && pt.url.test(pathname)) return pt.type;
  }
  return null;
}

/** Normalise une URL pour dédoublonnage (retire hash, trailing slash, tri des query). */
function normalizeUrl(raw, base) {
  try {
    const u = new URL(raw, base);
    u.hash = '';
    // retire les paramètres de tracking courants
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref)/i.test(k)) u.searchParams.delete(k);
    }
    let s = u.toString();
    if (u.pathname !== '/' && s.endsWith('/')) s = s.slice(0, -1);
    return s;
  } catch {
    return null;
  }
}

/** Extrait données + liens + signature d'une page (exécuté dans le navigateur). */
async function extractPage(page) {
  return page.evaluate(() => {
    const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
    // Signature de gabarit : squelette structurel de haut niveau.
    const structural = [];
    const scan = (el, depth) => {
      if (!el || depth > 2) return;
      for (const child of el.children) {
        const tag = child.tagName.toLowerCase();
        if (['script', 'style', 'noscript', 'svg', 'template'].includes(tag)) continue;
        const cls = (child.className && typeof child.className === 'string')
          ? child.className.trim().split(/\s+/)[0] : '';
        const role = child.getAttribute && child.getAttribute('role');
        structural.push(`${tag}${role ? '[' + role + ']' : ''}${cls ? '.' + cls : ''}`);
        if (['div', 'main', 'section', 'header', 'footer', 'nav', 'article', 'aside', 'body'].includes(tag))
          scan(child, depth + 1);
      }
    };
    scan(document.body, 0);
    const landmarks = ['header', 'nav', 'main', 'footer', 'aside', 'form', 'section', 'article']
      .map((t) => `${t}:${document.querySelectorAll(t).length}`)
      .join('|');
    const headings = [...document.querySelectorAll('h1,h2,h3')]
      .slice(0, 8)
      .map((h) => h.tagName.toLowerCase());

    const links = [...document.querySelectorAll('a[href]')].map((a) => ({
      href: a.getAttribute('href'),
      text: clean(a.textContent).slice(0, 60),
    }));

    return {
      title: clean(document.title),
      h1: clean((document.querySelector('h1') || {}).textContent),
      lang: document.documentElement.getAttribute('lang') || '',
      skeleton: structural.slice(0, 40).join(' > '),
      landmarks,
      headings: headings.join(''),
      links,
      counts: {
        images: document.querySelectorAll('img, [role="img"], svg').length,
        forms: document.querySelectorAll('form').length,
        tables: document.querySelectorAll('table').length,
        videos: document.querySelectorAll('video, audio').length,
        iframes: document.querySelectorAll('iframe').length,
      },
    };
  });
}

export async function crawlSite(startUrl, { maxPages = 40, nowISO } = {}) {
  const origin = new URL(startUrl).origin;
  const browser = await launchBrowser();
  const queue = [normalizeUrl(startUrl, startUrl)];
  const seen = new Set(queue);
  const pages = [];
  let idx = 0;

  try {
    while (queue.length && pages.length < maxPages) {
      const url = queue.shift();
      idx += 1;
      let ctx;
      try {
        const opened = await openPage(browser, url);
        ctx = opened.context;
        const p = opened.page;
        const status = p.url();
        const data = await extractPage(p);
        const pathname = new URL(p.url()).pathname;
        const linkAnchorType = (() => {
          for (const pt of PAGE_TYPES) {
            if (pt.texte && pt.texte.test(data.title)) return pt.type;
          }
          return null;
        })();
        const pageId = `p${String(pages.length + 1).padStart(3, '0')}`;
        pages.push({
          id: pageId,
          url: p.url(),
          requestedUrl: url,
          title: data.title,
          h1: data.h1,
          lang: data.lang,
          type: detectTypeFromUrl(pathname) || linkAnchorType,
          skeleton: data.skeleton,
          landmarks: data.landmarks,
          headings: data.headings,
          counts: data.counts,
        });
        log.dim(`[${pages.length}/${maxPages}] ${p.url()}${data.title ? ' — ' + data.title.slice(0, 50) : ''}`);

        // Enfile les liens internes non vus.
        for (const l of data.links) {
          const n = normalizeUrl(l.href, p.url());
          if (!n) continue;
          if (!n.startsWith(origin)) continue;
          if (/\.(pdf|zip|jpe?g|png|gif|svg|webp|mp4|mp3|docx?|xlsx?|pptx?|css|js|woff2?)($|\?)/i.test(n)) continue;
          if (!seen.has(n)) {
            seen.add(n);
            queue.push(n);
          }
        }
      } catch (e) {
        log.warn(`Échec ${url} : ${e.message.split('\n')[0]}`);
      } finally {
        if (ctx) await ctx.close().catch(() => {});
      }
    }
  } finally {
    await browser.close();
  }

  return {
    origin,
    startUrl,
    crawledAt: nowISO || null,
    maxPages,
    discovered: seen.size,
    pages,
  };
}
