import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './ui/styles.css';
import { App } from './game/app';
import type { MatchRunner } from './game/matchRunner';
import { ContestRunner } from './ui/screens/contest';
import { showCrew } from './ui/screens/crew';
import { playTourMatch, showQuick } from './ui/screens/matchday';
import { registerTitle, showTitle } from './ui/screens/title';
import { registerTour, showTour } from './ui/screens/tour';
import { toast } from './ui/dom';
import { initNatif } from './native/natif';
import { BOUTONS_RETOUR, type ActionRetour, type EtatRetour } from './native/retour';

const app = new App(document.getElementById('ui')!);
const canvas = document.getElementById('game') as HTMLCanvasElement;
let runner: MatchRunner | null = null;
let contest: ContestRunner | null = null;

const matchHooks = { canvas, setRunner: (r: MatchRunner | null) => (runner = r) };

function openContest(): void {
  contest = new ContestRunner(app, canvas, { canvas, done: () => showTitle(app), setContest: (c) => (contest = c) });
  contest.start();
}

registerTitle(app, {
  play: (id) => (id ? playTourMatch(app, matchHooks, id, () => showTitle(app), true) : showTour(app)),
  tour: () => showTour(app),
  quick: () => showQuick(app, matchHooks),
  contest: openContest,
  crew: () => showCrew(app, () => showTitle(app)),
});
registerTour(app, { play: (id) => playTourMatch(app, matchHooks, id) });
// « Mon crew » : son bouton « Retour » ramène à l'écran d'où on l'a ouvert (tournée ou titre).
app.on('go-crew', () => {
  const from = document.body.dataset.screen;
  showCrew(app, () => (from === 'tour' ? showTour(app) : showTitle(app)));
});

window.addEventListener('pointerdown', () => app.sound.unlock(), { once: true });
window.addEventListener('keydown', () => app.sound.unlock(), { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    runner?.setPaused(true);
    app.sound.stopMusic();
    app.persist();
  }
});

/** Bouton « retour » de l'écran affiché, s'il en a un. */
const boutonRetour = (): HTMLElement | null => {
  for (const t of BOUTONS_RETOUR) {
    const el = app.root.querySelector<HTMLElement>(`[data-testid=${t}]`);
    if (el && !(el as HTMLButtonElement).disabled) return el;
  }
  return null;
};

initNatif({
  etatRetour: (): EtatRetour => ({
    ecran: document.body.dataset.screen ?? 'title',
    pause: runner?.isPaused ?? false,
    fini: runner?.state.phase === 'over',
    bouton: !!boutonRetour(),
  }),
  retour: (a: Exclude<ActionRetour, 'quitter'>) => {
    if (a === 'pause' || a === 'reprendre') runner?.setPaused(a === 'pause');
    else if (a === 'abandon') {
      contest?.destroy();
      contest = null;
      showTitle(app);
    } else if (a === 'bouton') boutonRetour()?.click();
    else if (a === 'titre') showTitle(app);
  },
  veille: (active: boolean) => {
    app.sound.suspend(active);
    if (!active) return;
    runner?.setPaused(true);
    app.persist();
  },
});

showTitle(app);
if (app.bootNotice) toast(app.bootNotice, 'mauvaise');
document.getElementById('loader')?.classList.add('done');

/** Accroches pour le parcours automatisé (bot e2e). */
declare global {
  interface Window {
    __kevdunk: unknown;
  }
}
window.__kevdunk = {
  screen: () => document.body.dataset.screen,
  tour: () => app.tour,
  match: () => (runner ? { phase: runner.state.phase, score: runner.state.score, possession: runner.state.possession, controlled: runner.state.controlled, me: { ...runner.state.players[runner.state.controlled]!.pos }, needsClear: runner.state.needsClear, fps: runner.fps } : null),
  setAuto: (on: boolean, speed = 1) => {
    if (runner) {
      runner.auto = on;
      runner.timeScale = speed;
    }
    if (contest) contest.auto = on;
  },
  simulateRest: () => runner?.simulateRest(),
  /** Filet : nature du dernier panier (swish, panier, dunk) et nombre de swishs. */
  filet: () => (runner ? { dernier: runner.renderer.dernierPanier, swishs: runner.renderer.swishs } : null),
  /** Réalisation du match (cadre, ralenti, public) pour le parcours automatisé. */
  view: () => (runner ? { ...runner.renderer.view, timeScale: runner.renderer.director.timeScale, cheer: runner.renderer.director.cheer } : null),
  moment: (kind: 'dunk' | 'contre' | 'victoire' | 'panier2') => {
    if (!runner) return;
    const h = runner.renderer.toScreen(0, 1.2, 3.05);
    const v = runner.renderer.view;
    runner.renderer.director.moment(kind, (h.x - v.ox) / v.zoom, (h.y - v.oy) / v.zoom);
  },
  contest: () => (contest ? { score: contest.c.score, phase: contest.c.phase, shots: contest.c.shots.length } : null),
  giveRespect: (n: number) => {
    app.tour.respect += n;
    app.persist();
  },
  storageKeys: () => Object.keys(localStorage),
  /** Avancée du premier geste guidé (0, 1 ou 2), gardée dans la sauvegarde. */
  guide: () => app.save.guide,
};
