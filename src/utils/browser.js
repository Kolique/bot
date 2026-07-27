// Lancement centralisé de Chromium via Playwright.
// L'environnement fournit un Chromium pré-installé dont la version ne correspond
// pas toujours au build attendu par Playwright : on pointe donc explicitement
// dessus via CHROMIUM_PATH (ou le chemin par défaut de l'image), sinon on laisse
// Playwright résoudre le binaire lui-même.
import fs from 'node:fs';
import { chromium } from 'playwright';

function resolveExecutablePath() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/opt/pw-browsers/chromium',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      /* ignore */
    }
  }
  return undefined; // laisse Playwright résoudre
}

function resolveProxy() {
  const server = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (!server) return undefined;
  // Ne pas proxifier localhost (sites de test locaux) + hôtes no_proxy.
  const bypass = ['localhost', '127.0.0.1', '::1', '*.local'].join(',');
  return { server, bypass };
}

export async function launchBrowser({ headless = true } = {}) {
  const executablePath = resolveExecutablePath();
  const proxy = resolveProxy();
  return chromium.launch({
    headless,
    executablePath,
    proxy,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
}

/**
 * Ouvre une page configurée pour l'audit (langue fr, viewport desktop réaliste),
 * navigue vers l'URL et attend la stabilisation du réseau.
 */
export async function openPage(browser, url, { viewport } = {}) {
  const context = await browser.newContext({
    viewport: viewport || { width: 1280, height: 900 },
    locale: 'fr-FR',
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Chrome/124.0.0.0 Safari/537.36 CockpitRGAA/0.1 (audit accessibilite)',
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  // Laisse le JS de premier rendu s'exécuter puis attend le réseau calme.
  await page.waitForTimeout(1200);
  try {
    await page.waitForLoadState('networkidle', { timeout: 8000 });
  } catch {
    /* certaines pages ne se calment jamais (analytics) : on continue */
  }
  return { context, page };
}
