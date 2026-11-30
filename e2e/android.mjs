/**
 * Parcours complet de l'appli Android de KEVDUNK sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, menus au
 * doigt, vrai match au doigt (joystick tactile, bouton Tir), bouton retour (menus, présentation,
 * pause, reprise, titre), arrière-plan (match en pause, tournée sauvegardée), paysage, cadence
 * d'images, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { back, check, diag, finish, front, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const ecran = (page) => page.evaluate(() => document.body.dataset.screen);
const enPause = (page) => page.evaluate(() => document.querySelector('[data-testid=pausebox]')?.hidden === false);
const match = (page) => page.evaluate(() => window.__kevdunk.match());

/** Bouton retour, puis attente de l'écran attendu. */
async function retourVers(page, attendu, libelle) {
  await back();
  if (await until(page, libelle, (e) => document.body.dataset.screen === e, 8000, attendu)) check(true, libelle);
  else await diag(libelle);
}

/** Remet l'appli au premier plan et le match en marche (l'écran d'accueil d'Android repasse
 * parfois devant l'appli sur l'émulateur, ce qui met le match en pause). */
async function enJeu(page) {
  await front();
  if (!(await enPause(page))) return;
  await tapOn(page, '[data-testid=resume]');
  await page.waitForFunction(() => document.querySelector('[data-testid=pausebox]')?.hidden !== false, null, { timeout: 5000 }).catch(() => {});
}

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => !!window.__kevdunk && document.body.dataset.screen === 'title' && !!document.querySelector('[data-testid=go-tour]'), 60000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['400 20px "Bebas Neue"', '600 20px Barlow', '800 20px "Barlow Condensed"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Bebas Neue', 'Barlow', 'Barlow Condensed'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVDUNK natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Menus au doigt ; le bouton retour fait comme leur bouton « Retour ».
  await tapOn(page, '[data-testid=go-crew]');
  await until(page, 'crew au toucher', () => document.body.dataset.screen === 'crew');
  await retourVers(page, 'title', 'retour depuis le crew : titre');
  await tapOn(page, '[data-testid=go-quick]');
  await until(page, 'match rapide au toucher', () => document.body.dataset.screen === 'quick');
  await retourVers(page, 'title', 'retour depuis le match rapide : titre');

  // La tournée : terrain, présentation du match ; le retour remonte d'un cran.
  await tapOn(page, '[data-testid=go-tour]');
  await until(page, 'tournée au toucher', () => document.body.dataset.screen === 'tour');
  await tapOn(page, '[data-testid=venue-garage]');
  await until(page, 'premier terrain', () => document.body.dataset.screen === 'venue');
  await shot('2-terrain');
  await retourVers(page, 'tour', 'retour depuis le terrain : tournée');
  await retourVers(page, 'title', 'retour depuis la tournée : titre');
  await tapOn(page, '[data-testid=go-tour]');
  await until(page, 'tournée', () => !!document.querySelector('[data-testid=venue-garage]'));
  await tapOn(page, '[data-testid=venue-garage]');
  await until(page, 'terrain', () => !!document.querySelector('[data-testid=play-venue]'));
  await tapOn(page, '[data-testid=play-venue]');
  await until(page, 'présentation du match', () => document.body.dataset.screen === 'intro');
  await retourVers(page, 'venue', 'retour sur la présentation du match : terrain');
  await tapOn(page, '[data-testid=play-venue]');
  await until(page, 'présentation du match', () => !!document.querySelector('[data-testid=tipoff]'));
  await tapOn(page, '[data-testid=tipoff]');
  if (!(await until(page, 'le match commence', () => window.__kevdunk.match()?.phase === 'live', 30000))) throw new Error("le match n'a pas commencé");

  // Joystick tactile : un vrai glissement du pouce déplace le joueur contrôlé ; le bouton Tir répond.
  let bouge = false;
  for (let k = 0; k < 4 && !bouge; k++) {
    await enJeu(page);
    const p0 = (await match(page)).me;
    const z = await page.evaluate(() => { const b = document.querySelector('.touch__stick-zone').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const a = await screenPoint(page, z.x, z.y);
    const b = await screenPoint(page, z.x + 50, z.y - 50);
    await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 1500`);
    const p1 = (await match(page)).me;
    bouge = Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.5;
  }
  check(bouge, 'joystick tactile : le joueur se déplace au doigt');
  await enJeu(page);
  check(await tapOn(page, '[data-testid=tb-shoot]', { holdMs: 500 }), 'bouton Tir sous le doigt');
  await shot('3-match');

  await enJeu(page);
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en match : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour en plein match : pause ; une deuxième fois : reprise.
  await enJeu(page);
  await back();
  if (await until(page, 'retour en plein match', () => document.querySelector('[data-testid=pausebox]')?.hidden === false, 8000)) check((await ecran(page)) === 'match', "retour en plein match : pause (l'appli ne se ferme pas)");
  else await diag('retour en plein match');
  await shot('4-pause');
  await back();
  if (await until(page, 'retour en pause', () => document.querySelector('[data-testid=pausebox]')?.hidden === true, 8000)) check(true, 'retour en pause : le match reprend');
  else await diag('retour en pause');

  // Arrière-plan (bouton accueil) : match en pause, tournée sauvegardée.
  await enJeu(page);
  await page.evaluate(() => localStorage.removeItem('kevdunk.save'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => !!localStorage.getItem('kevdunk.save'));
  const pause = await enPause(page);
  if (!check(sauve && pause, `après un passage en arrière-plan : match en pause et tournée sauvegardée (sauvegarde : ${sauve})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale), en pause.
  if (!pause) await back();
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const c = document.querySelector('#game').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, canvas: c.width >= innerWidth - 1 && c.height >= innerHeight - 1, reprendre: inside('[data-testid=resume]'), abandonner: inside('[data-testid=quit-match]') };
  });
  check(land.landscape && !land.overflow && land.canvas && land.reprendre && land.abandonner, `paysage : match plein écran et menu de pause entier (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // Abandon au doigt, puis le retour remonte jusqu'au titre et quitte l'appli.
  await tapOn(page, '[data-testid=quit-match]');
  await until(page, 'abandon : terrain', () => document.body.dataset.screen === 'venue', 10000);
  await retourVers(page, 'tour', 'retour depuis le terrain : tournée');
  await retourVers(page, 'title', 'retour depuis la tournée : titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (e) {
  error = e;
  if (/closed/.test(String(e))) {
    await diag('page de la WebView fermée').catch(() => {});
    console.log((await sh('logcat -d -v time').catch(() => '')).split('\n').filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM/i.test(l)).slice(-40).map((l) => '      | ' + l.trim()).join('\n'));
  }
}
await finish(error);
