import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import type { MatchConfig, MatchState, TeamDef } from '../../match/types';
import { VENUES, playerById, venueById, type Venue } from '../../tour/crews';
import { summarize } from '../../tour/summary';
import { MAX_ROSTER, applyResult, crewTeam, isUnlocked, matchConfig, myTeam, overall, progressOf, recruit, type MatchSummary, type Reward } from '../../tour/tour';
import { venueBg } from '../art';
import { avatar } from '../avatar';
import { esc, toast } from '../dom';
import { showTour, showVenue, star } from './tour';
import { nextLine, sheet, verdictHead } from './verdict';
import { nextReward } from '../../tour/praise';
import { showTitle } from './title';

export interface MatchHooks {
  canvas: HTMLCanvasElement;
  setRunner: (r: MatchRunner | null) => void;
}

let seedCounter = (Date.now() & 0xffff) >>> 0;
const nextSeed = (): number => (seedCounter = (seedCounter * 1103515245 + 12345) >>> 0);

function teamBlock(t: TeamDef): string {
  return `<div class="vs__team" style="--c:${t.colors.primary}">
    <h2>${esc(t.name)}</h2>
    <div class="vs__players">${t.players.map((p) => `<div class="vs__p"><img src="${avatar(p, t.colors, 128)}" alt=""/><b>${esc(p.nick)}</b><span>${overall(p.ratings)}</span></div>`).join('')}</div>
  </div>`;
}

/**
 * Le tout premier match part sans écran d'avant-match : le joueur arrive sur le terrain en un toucher
 * depuis l'accueil. Ensuite, l'écran VS présente l'adversaire avant le coup d'envoi.
 */
export const skipIntro = (matchesPlayed: number, fromTitle: boolean): boolean => fromTitle && matchesPlayed === 0;

/** Écran d'avant-match (sauf au tout premier match, voir `skipIntro`) puis lancement. */
function intro(app: App, hooks: MatchHooks, cfg: MatchConfig, venue: Venue, onEnd: (s: MatchState) => void, back: () => void, direct = false): void {
  const tipoff = (): void => {
    const runner = new MatchRunner(app, hooks.canvas, cfg, venue, {
      onEnd: (s) => {
        hooks.setRunner(null);
        onEnd(s);
      },
      onQuit: () => {
        hooks.setRunner(null);
        back();
      },
    });
    hooks.setRunner(runner);
    runner.start();
  };
  if (direct) {
    tipoff();
    return;
  }
  app.show(
    'intro',
    () => `
    <div class="screen screen--intro" style="${venueBg(venue)};--neon:${venue.neon}">
      <div class="intro__place">${esc(venue.name)} · premier à ${cfg.target}</div>
      <div class="vs">${teamBlock(cfg.teams[0])}<div class="vs__x">VS</div>${teamBlock(cfg.teams[1])}</div>
      <div class="row center">
        <button class="btn btn--ghost" data-act="intro-back" data-testid="intro-back">Retour</button>
        <button class="btn btn--main btn--big" data-act="tipoff" data-testid="tipoff">Check !</button>
      </div>
    </div>`,
  );
  app.on('intro-back', () => back());
  app.on('tipoff', tipoff);
}

/**
 * Match de tournée ; `back` : où revient « Retour » avant le coup d'envoi (fiche du toit par défaut).
 * `fromTitle` : lancé par le gros bouton « Jouer » de l'accueil.
 */
export function playTourMatch(app: App, hooks: MatchHooks, venueId: string, back?: () => void, fromTitle = false): void {
  const v = venueById(venueId);
  if (!v) return;
  const cfg = matchConfig(app.tour, v, nextSeed(), app.settings.assist);
  intro(app, hooks, cfg, v, (s) => {
    const sum = summarize(s, 0);
    const reward = applyResult(app.tour, v.id, sum);
    app.persist();
    showResult(app, hooks, v, s, sum, reward);
  }, back ?? (() => showVenue(app, v.id)), skipIntro(app.tour.stats.matches, fromTitle));
}

function showResult(app: App, hooks: MatchHooks, v: Venue, s: MatchState, sum: MatchSummary, r: Reward): void {
  app.sound.startMusic();
  const mvp = playerById(sum.mvp);
  const prog = progressOf(app.tour, v.id);
  const stars = v.challenges
    .map((c, i) => `<li class="${prog.stars[i] ? 'done' : ''}">${star(prog.stars[i])}${esc(c.label)}${r.newStars.includes(i) ? ' <span class="chip chip--gold">Nouveau !</span>' : ''}</li>`)
    .join('');
  const main = sum.won ? (r.canRecruit ? 'to-recruit' : 'result-continue') : 'result-rematch';
  const cls = (act: string): string => (act === main ? 'btn btn--main' : 'btn btn--ghost');
  app.show(
    'result',
    () => `
    <div class="screen screen--page screen--result ${sum.won ? 'won' : 'lost'}">
      ${verdictHead(s, sum, `${v.name} · contre ${v.crew}`, r.crowned)}
      ${
        sum.won
          ? `<section class="panel enter" style="--i:4">
          <div class="reward"><b class="orange">+${r.respect}</b> respect</div>
          <ul class="goals">${stars}</ul>
          ${mvp ? `<div class="mvp"><img src="${avatar(mvp, s.cfg.teams[0].colors, 96)}" alt=""/><div><span class="muted small">Joueur du match</span><b>${esc(mvp.nick)}</b></div></div>` : ''}
        </section>`
          : `<div class="reward reward--small enter" style="--i:4"><b class="orange">+${r.respect}</b> respect quand même</div>`
      }
      ${nextLine(nextReward(v, sum, r, prog), 5)}
      <div class="row center result__actions enter" style="--i:4">
        ${r.canRecruit ? `<button class="${cls('to-recruit')}" data-act="to-recruit" data-testid="to-recruit">Recruter chez ${esc(v.crew)}</button>` : ''}
        ${sum.won ? '' : `<button class="${cls('result-rematch')}" data-act="result-rematch" data-testid="result-rematch">Revanche</button>`}
        <button class="${cls('result-continue')}" data-act="result-continue" data-testid="result-continue">Continuer</button>
        ${sum.won ? `<button class="btn btn--ghost" data-act="result-rematch" data-testid="result-rematch">Rejouer</button>` : ''}
      </div>
      ${sheet(s, 5)}
    </div>`,
  );
  app.on('result-continue', () => showTour(app));
  app.on('result-rematch', () => playTourMatch(app, hooks, v.id));
  app.on('to-recruit', () => showRecruit(app, v));
}

export function showRecruit(app: App, v: Venue): void {
  const t = app.tour;
  const full = t.roster.length >= MAX_ROSTER;
  const crew = crewTeam(v, 1);
  const pick = app.ui.recruitPick as string | undefined;
  app.show(
    'recruit',
    () => `
    <div class="screen screen--page">
      <header class="page__head"><h1 class="h1">Recrutement</h1></header>
      <p>Battu, ${esc(v.crew)} te laisse choisir un joueur. ${full ? 'Ton effectif est plein : choisis aussi qui libérer.' : ''}</p>
      <div class="crew-row">
        ${crew.players
          .map((p) => {
            const owned = t.roster.some((o) => o.id === p.id);
            return `<button class="pcard pcard--pick ${pick === p.id ? 'sel' : ''}" data-act="recruit-pick" data-id="${p.id}" data-testid="recruit-${p.id}" ${owned ? 'disabled' : ''}><img src="${avatar(p, crew.colors)}" alt=""/><b>${esc(p.nick)}</b><span class="muted small">${esc(p.name)}</span><span class="ovr">${overall(p.ratings)}</span></button>`;
          })
          .join('')}
      </div>
      ${
        full && pick
          ? `<h2 class="h3">Libérer</h2><div class="crew-row">${t.roster
              .map((o) => {
                const d = playerById(o.id)!;
                return `<button class="pcard pcard--small" data-act="recruit-release" data-id="${o.id}" data-testid="release-${o.id}"><b>${esc(d.nick)}</b></button>`;
              })
              .join('')}</div>`
          : ''
      }
      <div class="row center">
        <button class="btn btn--ghost" data-act="recruit-skip" data-testid="recruit-skip">Plus tard</button>
        ${!full ? `<button class="btn btn--main" data-act="recruit-confirm" data-testid="recruit-confirm" ${pick ? '' : 'disabled'}>Signer</button>` : ''}
      </div>
    </div>`,
  );
  const done = (release?: string): void => {
    const id = app.ui.recruitPick as string;
    if (recruit(t, v.id, id, release)) {
      app.ui.recruitPick = undefined;
      app.persist();
      toast(`${playerById(id)?.nick ?? id} rejoint ton crew !`, 'bonne');
      showTour(app);
    } else app.sound.error();
  };
  app.on('recruit-pick', (el) => {
    app.ui.recruitPick = el.dataset.id;
    showRecruit(app, v);
  });
  app.on('recruit-confirm', () => done());
  app.on('recruit-release', (el) => done(el.dataset.id));
  app.on('recruit-skip', () => {
    app.ui.recruitPick = undefined;
    showTour(app);
  });
}

/** Match rapide : n'importe quel crew déjà rencontré, sans enjeu. */
export function showQuick(app: App, hooks: MatchHooks): void {
  app.sound.startMusic();
  const t = app.tour;
  const target = (app.ui.quickTarget as number | undefined) ?? 11;
  app.show(
    'quick',
    () => `
    <div class="screen screen--page">
      <header class="page__head"><button class="btn btn--ghost btn--small" data-act="go-title" data-testid="back">Retour</button><h1 class="h1">Match rapide</h1></header>
      <div class="row"><span class="muted">Score à atteindre</span>${[7, 11, 15, 21].map((n) => `<button class="btn btn--small ${n === target ? '' : 'btn--ghost'}" data-act="quick-target" data-n="${n}" data-testid="quick-target-${n}">${n}</button>`).join('')}</div>
      <div class="venues">
        ${VENUES.map((v, i) => {
          const open = isUnlocked(t, i) || i < 2;
          return `<button class="venue venue--small ${open ? '' : 'venue--locked'}" data-act="${open ? 'quick-play' : 'locked'}" data-id="${v.id}" data-testid="quick-${v.id}" style="${venueBg(v)};--neon:${v.neon}"><span class="venue__name">${esc(v.crew)}</span><span class="venue__crew">${esc(v.name)}</span></button>`;
        }).join('')}
      </div>
    </div>`,
  );
  app.on('quick-target', (el) => {
    app.ui.quickTarget = Number(el.dataset.n);
    showQuick(app, hooks);
  });
  app.on('quick-play', (el) => {
    const v = venueById(el.dataset.id ?? '');
    if (!v) return;
    const cfg: MatchConfig = { teams: [myTeam(t), crewTeam(v, t.season)], humanTeam: 0, target, winBy2: target >= 21, seed: nextSeed(), assist: app.settings.assist };
    intro(app, hooks, cfg, v, (s) => {
      const sum = summarize(s, 0);
      app.show(
        'result',
        () => `<div class="screen screen--page screen--result ${sum.won ? 'won' : 'lost'}">
          ${verdictHead(s, sum, `Match rapide · ${v.name}`)}
          ${nextLine(sum.won ? 'Choisis un autre crew, ou monte la barre à 21 points.' : `Revanche en un toucher : ${v.crew} t’attend.`, 5)}
          <div class="row center result__actions enter" style="--i:4"><button class="btn btn--main" data-act="go-quick" data-testid="result-continue">Continuer</button><button class="btn btn--ghost" data-act="go-title">Menu</button></div>
          ${sheet(s, 5)}
        </div>`,
      );
    }, () => showQuick(app, hooks));
  });
}

export { showTitle };
