/**
 * Grille du top 10 mobile, mesurée dans le vrai navigateur, téléphone debout :
 * un seul gros bouton d'action sous le pouce, au plus 2 touchers avant de jouer,
 * main fantôme jusqu'au premier geste (fait en moins de 10 s) qui ne revient plus,
 * cibles d'au moins 44 px, textes à 4,5:1, fin de match en file avec la suite en dernier.
 * Usage : npm run build && node e2e/grille.mjs   (BASE_URL pour viser un autre serveur)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const PORT = 4182;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;
const log = (...a) => console.log('[grille]', ...a);
const problems = [];
const check = (ok, msg) => {
  log(`${ok ? 'ok ' : 'NON'} ${msg}`);
  if (!ok) problems.push(msg);
};

async function startServer() {
  if (process.env.BASE_URL) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      if (/Toits Brûlants/.test(await (await fetch(BASE)).text())) return;
    } catch {
      /* attente */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('serveur de prévisualisation injoignable');
}

const waitScreen = (page, name, timeout = 30000) => page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
/** Attend la fin des animations d'entrée (les boucles infinies, comme la main, ne comptent pas). */
const settle = (page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 20000 });

/** Cibles trop petites et textes trop pâles de l'écran affiché (alpha et opacité composés). */
const audit = (page) =>
  page.evaluate(() => {
    const W = window;
    const parse = (s) => {
      const m = s.match(/[\d.]+/g) ?? ['0', '0', '0', '0'];
      return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
    };
    const lum = (c) => {
      const f = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const shown = (e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= W.innerHeight || getComputedStyle(e).visibility === 'hidden') return false;
      for (let x = e; x; x = x.parentElement) if (getComputedStyle(x).opacity === '0') return false;
      return true;
    };
    const small = [];
    for (const b of document.querySelectorAll('#ui button, #ui summary, #ui input')) {
      if (!shown(b)) continue;
      const r = b.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) small.push(`${(b.textContent || b.dataset.testid || '').trim().slice(0, 20)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    const pale = [];
    const walker = document.createTreeWalker(document.getElementById('ui'), W.NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent.trim() || !shown(el)) continue;
      seen.add(el);
      const layers = [];
      let op = 1;
      for (let x = el; x; x = x.parentElement) {
        op *= +getComputedStyle(x).opacity;
        const c = parse(getComputedStyle(x).backgroundColor);
        if (c[3] > 0 && layers.length < 99) layers.push(c);
      }
      let bg = [20, 18, 26];
      for (const l of layers.reverse()) bg = bg.map((v, i) => v * (1 - l[3]) + l[i] * l[3]);
      const c = parse(getComputedStyle(el).color);
      const a = c[3] * op;
      const fg = [0, 1, 2].map((i) => c[i] * a + bg[i] * (1 - a));
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) pale.push(`« ${n.textContent.trim().slice(0, 24)} » ${ratio.toFixed(2)}:1`);
    }
    return { small, pale };
  });

/** Temps passé par le test à mesurer et photographier : retiré du chrono du joueur. */
let overhead = 0;
async function screenOk(page, label) {
  const t = Date.now();
  const a = await audit(page);
  overhead += Date.now() - t;
  check(a.small.length === 0, `${label} : toutes les cibles font au moins 44 px ${a.small.length ? a.small.join(', ') : ''}`);
  check(a.pale.length === 0, `${label} : tous les textes tiennent 4,5:1 ${a.pale.length ? a.pale.join(', ') : ''}`);
}

/** Glisser au doigt (vrais événements tactiles, via CDP). */
async function swipe(cdp, pts) {
  const [x0, y0] = pts[0];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (const [x, y] of pts.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await new Promise((r) => setTimeout(r, 60));
  }
  await new Promise((r) => setTimeout(r, 250));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function accueil(page, label) {
  const h = page.viewportSize().height;
  const b = await page.locator('[data-testid=play-next]').boundingBox();
  const centre = (b.y + b.height / 2) / h;
  check(b.width >= 240 && b.height >= 52, `${label} : bouton « Jouer » ${Math.round(b.width)} × ${Math.round(b.height)} px (au moins 240 × 52)`);
  check(centre >= 0.72 && centre <= 0.79, `${label} : bouton « Jouer » centré à ${(centre * 100).toFixed(1)} % de la hauteur (entre 72 et 79 %)`);
  check((await page.locator('#ui .btn--main').count()) === 1, `${label} : une seule couleur d'action, un seul bouton plein`);
}

async function main() {
  await startServer();
  const exe = ['/opt/pw-browsers/chromium'].find((p) => existsSync(p));
  const browser = await chromium.launch(exe && !process.env.CI ? { executablePath: exe } : {});
  const errors = [];
  try {
    const pixel = { ...devices['Pixel 7'] };
    delete pixel.defaultBrowserType;
    const ctx = await browser.newContext({ ...pixel, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await ctx.newCDPSession(page);
    const t0 = Date.now();
    await page.goto(BASE);
    await waitScreen(page, 'title');
    await settle(page);
    await accueil(page, 'accueil Pixel 7');
    await screenOk(page, 'accueil');
    const tShot0 = Date.now();
    await page.screenshot({ path: `${OUT}/grille-1-accueil.png` });
    overhead += Date.now() - tShot0;

    // Nouveau joueur : « Jouer » puis « Check ! », et le match est lancé.
    let taps = 0;
    await page.locator('[data-testid=play-next]').tap();
    taps++;
    await waitScreen(page, 'intro');
    await settle(page);
    await screenOk(page, 'avant-match');
    await page.locator('[data-testid=tipoff]').tap();
    taps++;
    await waitScreen(page, 'match');
    check(taps <= 2, `${taps} touchers entre l'accueil et le terrain (2 au plus)`);

    // Main fantôme sur le joystick, terrain assombri, touchers qui passent à travers.
    const hand = page.locator('[data-testid=guide-hand]');
    await hand.waitFor({ state: 'visible', timeout: 10000 });
    check((await page.evaluate(() => document.body.dataset.guide)) === 'bouger', 'la main montre d’abord où bouger');
    check((await hand.evaluate((e) => getComputedStyle(e.closest('.guide')).pointerEvents)) === 'none', 'la main ne prend aucun toucher');
    check((await page.locator('.tb--passe').evaluate((e) => getComputedStyle(e).filter)) !== 'none', 'les autres commandes sont assombries (filtre)');
    await screenOk(page, 'match guidé');
    const tShot = Date.now();
    await page.screenshot({ path: `${OUT}/grille-2-main.png` });
    overhead += Date.now() - tShot;
    const hb = await hand.boundingBox();
    const [hx, hy] = [hb.x + hb.width / 2, hb.y + hb.height / 2];
    const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className ?? '', [hx, hy]);
    check(/touch__stick-zone/.test(under), `sous la main, le toucher arrive au joystick (${under})`);
    await swipe(cdp, [
      [hx, hy],
      [hx + 25, hy - 15],
      [hx + 55, hy - 30],
    ]);
    const firstGesture = Date.now() - t0 - overhead;
    check(firstGesture < 10000, `premier geste en ${(firstGesture / 1000).toFixed(1)} s (moins de 10 s, hors ${overhead} ms de mesures du test)`);
    await page.waitForFunction(() => document.body.dataset.guide !== 'bouger', null, { timeout: 3000 }).catch(() => {});
    check((await page.evaluate(() => document.body.dataset.guide)) !== 'bouger', 'la main du joystick disparaît après le premier geste');
    check((await page.evaluate(() => window.__kevdunk.guide())) >= 1, 'premier geste retenu dans la sauvegarde');

    // Fin de match : en file toutes les 0,3 s, la suite en dernier.
    await page.evaluate(() => window.__kevdunk.simulateRest());
    await waitScreen(page, 'result');
    const order = await page.evaluate(() =>
      [...document.querySelectorAll('.screen--result .enter')].map((e) => ({ id: e.dataset.testid ?? e.className, d: parseFloat(getComputedStyle(e).animationDelay) })),
    );
    const last = Math.max(...order.map((o) => o.d));
    check(order.find((o) => o.id === 'result-next')?.d === last && last >= 1.2, `la prochaine récompense arrive en dernier (${last} s)`);
    check(new Set(order.map((o) => o.d)).size >= 4, 'les éléments arrivent en file (au moins 4 temps)');
    await settle(page);
    check(!!(await page.locator('[data-testid=result-title]').textContent())?.trim(), 'un grand titre de fin de match');
    check(!!(await page.locator('[data-testid=result-line]').textContent())?.trim(), 'une phrase nomme la performance ou la raison de l’échec');
    await screenOk(page, 'fin de match');
    await page.screenshot({ path: `${OUT}/grille-3-fin.png` });

    // Au retour, la main du joystick ne revient pas.
    await page.reload();
    await waitScreen(page, 'title');
    await settle(page);
    await page.locator('[data-testid=play-next]').tap();
    await waitScreen(page, 'intro');
    await settle(page);
    await page.locator('[data-testid=tipoff]').tap();
    await page.waitForFunction(() => window.__kevdunk.match()?.phase === 'live', null, { timeout: 10000 });
    await page.waitForTimeout(500);
    check((await page.evaluate(() => document.body.dataset.guide)) !== 'bouger', 'au match suivant, la main du joystick ne revient pas');
    await ctx.close();

    // Petit téléphone 360 × 640 : même accueil.
    const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p2 = await small.newPage();
    await p2.goto(BASE);
    await waitScreen(p2, 'title');
    await settle(p2);
    await accueil(p2, 'accueil 360 × 640');
    await screenOk(p2, 'accueil 360 × 640');
    await p2.screenshot({ path: `${OUT}/grille-4-petit.png` });
    await small.close();

    // Mouvements réduits : plus aucun délai de file.
    const calm = await browser.newContext({ ...pixel, reducedMotion: 'reduce' });
    const p3 = await calm.newPage();
    await p3.goto(BASE);
    await waitScreen(p3, 'title');
    await p3.locator('[data-testid=play-next]').tap();
    await waitScreen(p3, 'intro');
    await p3.locator('[data-testid=tipoff]').tap();
    await p3.waitForFunction(() => window.__kevdunk.match()?.phase === 'live', null, { timeout: 10000 });
    await p3.evaluate(() => window.__kevdunk.simulateRest());
    await waitScreen(p3, 'result');
    const delays = await p3.evaluate(() => [...document.querySelectorAll('.enter')].map((e) => getComputedStyle(e).animationDelay));
    check(delays.every((d) => d === '0s'), 'mouvements réduits : la fin de match s’affiche d’un coup');
    await calm.close();
  } finally {
    await browser.close();
    server?.kill();
  }
  check(errors.length === 0, `aucune erreur dans la page ${errors.join(' | ')}`);
  if (problems.length) throw new Error(`grille : ${problems.length} point(s) sous la barre\n- ${problems.join('\n- ')}`);
  log('grille tenue');
}

main().catch((e) => {
  console.error(e);
  server?.kill();
  process.exit(1);
});
