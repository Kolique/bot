// Étape 2b — Captures d'écran avec l'élément fautif localisé (surligné).
import fs from 'node:fs';

/**
 * Capture un élément (désigné par un sélecteur axe) avec une marge et un cadre
 * de surbrillance rouge, pour servir de preuve visuelle localisée.
 * Retourne { path, selector, bbox } ou null si l'élément est introuvable.
 */
export async function captureHighlighted(page, selector, outPath, { padding = 16 } = {}) {
  const sel = Array.isArray(selector) ? selector[selector.length - 1] : selector;
  let loc;
  try {
    loc = page.locator(sel).first();
    await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
  } catch {
    return null;
  }
  let box;
  try {
    box = await loc.boundingBox();
  } catch {
    box = null;
  }
  if (!box || box.width < 1 || box.height < 1) return null;

  // Dessine un cadre de surbrillance temporaire.
  const marker = await page.evaluate(
    ({ s }) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const d = document.createElement('div');
      d.setAttribute('data-cockpit-highlight', '1');
      Object.assign(d.style, {
        position: 'fixed',
        left: r.left - 3 + 'px',
        top: r.top - 3 + 'px',
        width: r.width + 6 + 'px',
        height: r.height + 6 + 'px',
        border: '3px solid #e11d48',
        boxShadow: '0 0 0 3px rgba(225,29,72,0.25)',
        borderRadius: '3px',
        pointerEvents: 'none',
        zIndex: '2147483647',
      });
      document.body.appendChild(d);
      return true;
    },
    { s: sel }
  );

  const vp = page.viewportSize() || { width: 1280, height: 900 };
  const clip = {
    x: Math.max(0, box.x - padding),
    y: Math.max(0, box.y - padding),
    width: Math.min(vp.width, box.width + padding * 2),
    height: Math.min(vp.height, box.height + padding * 2),
  };
  // Garde le clip dans le viewport.
  clip.width = Math.min(clip.width, vp.width - clip.x);
  clip.height = Math.min(clip.height, vp.height - clip.y);

  try {
    await page.screenshot({ path: outPath, clip });
  } catch {
    // fallback : capture de l'élément seul
    try {
      await loc.screenshot({ path: outPath });
    } catch {
      if (marker) await clearMarkers(page);
      return null;
    }
  }
  if (marker) await clearMarkers(page);
  return { path: outPath, selector: sel, bbox: box };
}

async function clearMarkers(page) {
  await page
    .evaluate(() => {
      document.querySelectorAll('[data-cockpit-highlight]').forEach((n) => n.remove());
    })
    .catch(() => {});
}

/** Capture pleine page (fallback / vue d'ensemble). */
export async function captureFull(page, outPath) {
  try {
    await page.screenshot({ path: outPath, fullPage: false });
    return fs.existsSync(outPath) ? outPath : null;
  } catch {
    return null;
  }
}
