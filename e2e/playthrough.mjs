/**
 * Parcours complet dans le vrai navigateur : le bot ouvre la tournée, joue des
 * matchs (commandes clavier puis IA accélérée), recrute, entraîne son crew,
 * passe le concours de tirs, vérifie la sauvegarde après rechargement, puis
 * rejoue sur téléphone avec les commandes tactiles.
 * Usage : npm run build && npm run e2e   (BASE_URL pour viser un autre serveur)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const PORT = 4181;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;
const log = (...a) => console.log('[e2e]', ...a);
const fail = (msg) => {
  throw new Error(msg);
};

async function startServer() {
  if (process.env.BASE_URL) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      /* attente */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  fail('serveur de prévisualisation injoignable');
}

const errors = [];
function watch(page) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
}
const screen = (page) => page.evaluate(() => document.body.dataset.screen);
const waitScreen = (page, name, timeout = 60000) => page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
const click = (page, id) => page.locator(`[data-testid=${id}]`).first().click();
const shot = async (page, name) => {
  await page.waitForTimeout(320);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};
const tour = (page) => page.evaluate(() => window.__kevdunk.tour());

async function playVenue(page, id, label, { manual = false, pause = false } = {}) {
  if ((await screen(page)) !== 'tour') {
    await click(page, 'go-tour');
    await waitScreen(page, 'tour');
  }
  await click(page, `venue-${id}`);
  await waitScreen(page, 'venue');
  await click(page, 'play-venue');
  await waitScreen(page, 'intro');
  await shot(page, `${label}_intro`);
  await click(page, 'tipoff');
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=hud]');
  await page.waitForFunction(() => window.__kevdunk.match()?.phase === 'live', null, { timeout: 10000 });
  if (manual) {
    // Le bot prend les commandes : déplacement, turbo, tir armé puis relâché.
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(500);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyK');
    await page.waitForTimeout(300);
    await shot(page, `${label}_jauge`);
    await page.keyboard.up('KeyK');
    await page.waitForTimeout(900);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(600);
  }
  const m = await page.evaluate(() => window.__kevdunk.match());
  if (!m) fail(`${label} : pas de match en cours`);
  if (pause) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-testid=pausebox]:not([hidden])');
    await shot(page, `${label}_pause`);
    await click(page, 'sim-rest');
  } else {
    await page.evaluate(() => window.__kevdunk.setAuto(true, 1));
    await page.waitForTimeout(1800);
    await shot(page, `${label}_match`);
    if (label === '10_garage_0') {
      // Le filet réagit au premier panier : sa nature est reconnue (swish, panier ou dunk).
      await page.waitForFunction(() => window.__kevdunk.filet()?.dernier !== 'aucune', null, { timeout: 60000 });
      const f = await page.evaluate(() => window.__kevdunk.filet());
      if (!['swish', 'panier', 'dunk'].includes(f.dernier)) fail(`filet : nature inconnue ${f.dernier}`);
      log(`filet : premier panier « ${f.dernier} », ${f.swishs} swish(s)`);
    }
    await page.evaluate(() => window.__kevdunk.setAuto(true, 30));
  }
  await waitScreen(page, 'result', 180000);
  const verdict = await page.locator('[data-testid=verdict]').textContent();
  const score = await page.locator('[data-testid=final-score]').textContent();
  log(`${label} : ${verdict} ${score}`);
  await shot(page, `${label}_resultat`);
  return verdict.includes('VICTOIRE') || verdict.includes('ROI');
}

async function desktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await page.waitForTimeout(400);
  await shot(page, '01_titre');

  await click(page, 'go-options');
  await waitScreen(page, 'options');
  await click(page, 'opt-assist');
  await shot(page, '02_options');
  await click(page, 'back');
  await waitScreen(page, 'title');

  await click(page, 'go-tour');
  await waitScreen(page, 'tour');
  await shot(page, '03_tournee');

  // Le Garage jusqu'à la victoire (le premier match à la main).
  let won = false;
  for (let i = 0; i < 8 && !won; i++) {
    won = await playVenue(page, 'garage', `10_garage_${i}`, { manual: i === 0 });
    if (!won) {
      await click(page, 'result-continue');
      await waitScreen(page, 'tour');
    }
  }
  if (!won) fail('impossible de battre le premier crew');
  await click(page, 'to-recruit');
  await waitScreen(page, 'recruit');
  await click(page, 'recruit-clef');
  await shot(page, '11_recrutement');
  await click(page, 'recruit-confirm');
  await waitScreen(page, 'tour');
  let t = await tour(page);
  if (t.roster.length !== 4) fail(`recrutement non enregistré (${t.roster.length})`);
  if (t.venues.garage.wins < 1) fail('victoire non enregistrée');

  // Deuxième toit, via la pause et « simuler la fin ».
  await playVenue(page, 'laverie', '12_laverie', { pause: true });
  await click(page, 'result-continue');
  await waitScreen(page, 'tour');

  // Entraînement et titulaires.
  await page.evaluate(() => window.__kevdunk.giveRespect(2000));
  await click(page, 'go-crew-2');
  await waitScreen(page, 'crew');
  const before = await page.evaluate(() => window.__kevdunk.tour().respect);
  await click(page, 'train-shot');
  await click(page, 'train-long');
  const after = await page.evaluate(() => window.__kevdunk.tour().respect);
  if (!(after < before)) fail('l’entraînement n’a rien coûté');
  await click(page, 'starter-clef');
  await shot(page, '13_crew');
  t = await tour(page);
  if (!t.lineup.includes('clef')) fail('changement de titulaire non pris en compte');
  await click(page, 'back');

  // Concours de tirs.
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await click(page, 'go-contest');
  await waitScreen(page, 'contest');
  await page.evaluate(() => window.__kevdunk.setAuto(true));
  await page.waitForTimeout(2500);
  await shot(page, '20_concours');
  await waitScreen(page, 'contest-result', 90000);
  const cs = await page.locator('[data-testid=contest-final]').textContent();
  log(`concours : ${cs}`);
  await shot(page, '21_concours_resultat');
  await click(page, 'contest-menu');
  await waitScreen(page, 'title');

  // Match rapide.
  await click(page, 'go-quick');
  await waitScreen(page, 'quick');
  await click(page, 'quick-target-7');
  await click(page, 'quick-laverie');
  await waitScreen(page, 'intro');
  await click(page, 'tipoff');
  await waitScreen(page, 'match');
  await page.evaluate(() => window.__kevdunk.setAuto(true, 30));
  await waitScreen(page, 'result', 120000);
  log('match rapide :', await page.locator('[data-testid=final-score]').textContent());

  // Sauvegarde : rechargement complet.
  const saved = await tour(page);
  await page.reload();
  await waitScreen(page, 'title');
  const reloaded = await tour(page);
  if (reloaded.stats.matches !== saved.stats.matches || reloaded.roster.length !== saved.roster.length) fail('sauvegarde perdue au rechargement');
  if (reloaded.contestBest <= 0 && !cs.startsWith('0')) fail('record du concours non sauvegardé');
  const keys = await page.evaluate(() => window.__kevdunk.storageKeys());
  if (!keys.includes('kevdunk.save') || !keys.includes('kevdunk.save.bak')) fail(`clés de sauvegarde manquantes : ${keys}`);
  log(`sauvegarde OK : ${reloaded.stats.matches} matchs, ${reloaded.respect} respect`);
  await ctx.close();
}

async function mobile(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await shot(page, '30_mobile_titre');
  await page.locator('[data-testid=go-tour]').tap();
  await waitScreen(page, 'tour');
  await shot(page, '31_mobile_tournee');
  await page.locator('[data-testid=venue-garage]').tap();
  await page.locator('[data-testid=play-venue]').tap();
  await waitScreen(page, 'intro');
  await page.locator('[data-testid=tipoff]').tap();
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=touch]');
  await page.waitForFunction(() => window.__kevdunk.match()?.phase === 'live', null, { timeout: 10000 });
  // Réalisation : en portrait, la caméra cadre serré ; la main fantôme montre où déplacer.
  const v0 = await page.evaluate(() => window.__kevdunk.view());
  if (!(v0.zoom > 1.2)) fail(`cadre portrait trop large : zoom ${v0.zoom}`);
  if (!(await page.locator('[data-testid=touch-ghost]').isVisible())) fail('joystick fantôme absent au coup d’envoi');
  await page.evaluate(() => window.__kevdunk.moment('dunk'));
  await page.waitForTimeout(120);
  const v1 = await page.evaluate(() => window.__kevdunk.view());
  if (!(v1.timeScale < 1 && v1.zoom > v0.zoom)) fail(`pas de ralenti ni de zoom sur un dunk : ${JSON.stringify(v1)}`);
  log(`réalisation : zoom ${v0.zoom.toFixed(2)} → ${v1.zoom.toFixed(2)}, ralenti ×${v1.timeScale.toFixed(2)}`);
  // Joystick : un vrai toucher fait disparaître le fantôme.
  const z = await page.locator('.touch__stick-zone').boundingBox();
  await page.mouse.move(z.x + z.width * 0.3, z.y + z.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(z.x + z.width * 0.45, z.y + z.height * 0.5, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  if (await page.locator('[data-testid=touch-ghost]').isVisible()) {
    const op = await page.locator('[data-testid=touch-ghost]').evaluate((e) => getComputedStyle(e).opacity);
    if (Number(op) > 0.05) fail('le joystick fantôme reste affiché après le premier toucher');
  }
  // Bouton TIR maintenu puis relâché, via de vrais événements pointeur.
  const b = await page.locator('[data-testid=tb-shoot]').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await shot(page, '32_mobile_match');
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__kevdunk.setAuto(true, 1));
  await page.waitForTimeout(1500);
  const fps = (await page.evaluate(() => window.__kevdunk.match())).fps;
  log(`mobile : ${fps.toFixed(0)} images/s`);
  await shot(page, '33_mobile_action');
  await page.evaluate(() => window.__kevdunk.setAuto(true, 30));
  await waitScreen(page, 'result', 120000);
  await shot(page, '34_mobile_resultat');
  // Paysage.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('[data-testid=result-continue]').tap();
  await waitScreen(page, 'tour');
  await page.locator('[data-testid=back]').tap();
  await waitScreen(page, 'title');
  await shot(page, '35_mobile_paysage');
  await ctx.close();
}

async function main() {
  await startServer();
  const exe = ['/opt/pw-browsers/chromium'].find((p) => existsSync(p));
  const browser = await chromium.launch(exe && !process.env.CI ? { executablePath: exe } : {});
  try {
    await desktop(browser);
    await mobile(browser);
  } finally {
    await browser.close();
    server?.kill();
  }
  const real = errors.filter((e) => !/AudioContext|autoplay/i.test(e));
  if (real.length) fail(`erreurs dans la console :\n${real.join('\n')}`);
  log('parcours complet OK');
}

main().catch((e) => {
  console.error(e);
  server?.kill();
  process.exit(1);
});
