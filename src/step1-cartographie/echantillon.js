// Étape 1b — Regroupement des pages par gabarit + proposition d'échantillon
// conforme à la méthode d'audit DINUM :
//   - pages obligatoires (accueil, contact, mentions légales, accessibilité,
//     plan du site, aide, authentification…)
//   - au moins une page par gabarit (structure de page distincte)
//   - les parcours clés (ex. tunnel de commande e-commerce)

const OBLIGATOIRES = [
  'accueil', 'contact', 'mentions-legales', 'accessibilite',
  'plan-du-site', 'aide', 'authentification',
];
const PARCOURS = ['produit', 'panier', 'commande'];

const LABELS = {
  accueil: "Page d'accueil",
  contact: 'Contact',
  'mentions-legales': 'Mentions légales',
  accessibilite: "Déclaration d'accessibilité",
  'plan-du-site': 'Plan du site',
  aide: 'Aide / FAQ',
  authentification: 'Authentification / compte',
  recherche: 'Résultats de recherche',
  produit: 'Fiche produit',
  panier: 'Panier',
  commande: 'Tunnel de commande',
};

/** Clé de gabarit : structure de page (indépendante de l'URL). */
function templateKey(page) {
  const skel = (page.skeleton || '').split(' > ').slice(0, 12).join('>');
  return `${page.landmarks}#${page.headings}#${skel}`;
}

function groupByTemplate(pages) {
  const map = new Map();
  for (const p of pages) {
    const key = templateKey(p);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  }
  const groups = [];
  let g = 0;
  for (const [key, ps] of map) {
    g += 1;
    // nom du gabarit : type dominant sinon titre du représentant
    const types = ps.map((p) => p.type).filter(Boolean);
    const dominant = types.sort(
      (a, b) => types.filter((t) => t === b).length - types.filter((t) => t === a).length
    )[0];
    groups.push({
      id: `gabarit-${String(g).padStart(2, '0')}`,
      key,
      nom: dominant ? LABELS[dominant] || dominant : `Gabarit ${g} (${ps[0].title || ps[0].url})`,
      pages: ps.map((p) => p.id),
      representant: ps[0].id,
      taille: ps.length,
    });
  }
  // gabarits les plus fréquents d'abord
  groups.sort((a, b) => b.taille - a.taille);
  return groups;
}

export function proposeEchantillon(sitemap) {
  const pages = sitemap.pages;
  const byId = Object.fromEntries(pages.map((p) => [p.id, p]));
  const groups = groupByTemplate(pages);

  const sample = [];
  const chosen = new Set();
  const add = (pageId, raison, gabaritId) => {
    if (!pageId || chosen.has(pageId)) return;
    chosen.add(pageId);
    const p = byId[pageId];
    sample.push({
      pageId,
      url: p.url,
      title: p.title,
      type: p.type || null,
      gabarit: gabaritId || null,
      raison,
      inclus: true,
    });
  };

  const gabaritOf = (pageId) => (groups.find((g) => g.pages.includes(pageId)) || {}).id || null;

  // 1) Pages obligatoires : première page trouvée de chaque type
  const foundTypes = {};
  for (const p of pages) if (p.type && !foundTypes[p.type]) foundTypes[p.type] = p.id;
  const manquantes = [];
  for (const t of OBLIGATOIRES) {
    if (foundTypes[t]) add(foundTypes[t], `Page obligatoire : ${LABELS[t]}`, gabaritOf(foundTypes[t]));
    else manquantes.push(t);
  }

  // 2) Parcours clés (tunnel de commande e-commerce)
  for (const t of PARCOURS) {
    if (foundTypes[t]) add(foundTypes[t], `Parcours clé : ${LABELS[t]}`, gabaritOf(foundTypes[t]));
  }

  // 3) Au moins une page par gabarit non encore couvert
  for (const g of groups) {
    const already = g.pages.some((id) => chosen.has(id));
    if (!already) add(g.representant, `Représentant du gabarit « ${g.nom} »`, g.id);
  }

  return {
    generatedAt: sitemap.crawledAt || null,
    origin: sitemap.origin,
    stats: {
      pagesExplorees: pages.length,
      gabarits: groups.length,
      tailleEchantillon: sample.length,
      obligatoiresManquantes: manquantes.map((t) => LABELS[t] || t),
    },
    groups: groups.map((g) => ({ id: g.id, nom: g.nom, taille: g.taille, representant: g.representant, pages: g.pages })),
    sample,
    note:
      "Échantillon proposé selon la méthode DINUM. Vous pouvez l'ajuster : passez « inclus » à false pour retirer une page, " +
      'ou ajoutez des entrées { pageId, url, title, raison, inclus:true }. Les pages obligatoires manquantes doivent, ' +
      "si elles existent sur le site, être ajoutées manuellement (l'exploration ne les a pas atteintes).",
  };
}
