import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import type { MatchConfig, MatchState, TeamDef } from '../../match/types';
import { VENUES, playerById, venueById, type Venue } from '../../tour/crews';
import { summarize } from '../../tour/summary';
import { MAX_ROSTER, applyResult, crewTeam, isUnlocked, matchConfig, myTeam, overall, progressOf, recruit, type MatchSummary, type Reward } from '../../tour/tour';
import { venueBg } from '../art';
import { avatar } from '../avatar';
import { esc, toast } from '../dom';
import { showTour, showVenue } from './tour';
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

/** Écran d'avant-match puis lancement. */
function intro(app: App, hooks: MatchHooks, cfg: MatchConfig, venue: Venue, onEnd: (s: MatchState) => void, back: () => void): void {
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
  app.on('tipoff', () => {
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
  });
}

export function playTourMatch(app: App, hooks: MatchHooks, venueId: string): void {
  const v = venueById(venueId);
  if (!v) return;
  const cfg = matchConfig(app.tour, v, nextSeed(), app.settings.assist);
  intro(app, hooks, cfg, v, (s) => {
    const sum = summarize(s, 0);
    const reward = applyResult(app.tour, v.id, sum);
    app.persist();
    showResult(app, hooks, v, s, sum, reward);
  }, () => showVenue(app, v.id));
}

function statTable(s: MatchState): string {
  const rows = s.players
    .map((p) => `<tr class="${p.team === 0 ? 'mine' : ''}"><td>${esc(p.def.nick)}</td><td>${p.stats.pts}</td><td>${p.stats.fgm}/${p.stats.fga}</td><td>${p.stats.reb}</td><td>${p.stats.ast}</td><td>${p.stats.stl}</td><td>${p.stats.blk}</td></tr>`)
    .join('');
  return `<table class="stats"><thead><tr><th></th><th>Pts</th><th>Tirs</th><th>Reb</th><th>PD</th><th>Int</th><th>Ctr</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function showResult(app: App, hooks: MatchHooks, v: Venue, s: MatchState, sum: MatchSummary, r: Reward): void {
  app.sound.startMusic();
  const mvp = playerById(sum.mvp);
  app.show(
    'result',
    () => `
    <div class="screen screen--page screen--result ${sum.won ? 'won' : 'lost'}">
      <div class="result__head">
        <div class="result__verdict" data-testid="verdict">${sum.won ? (r.crowned ? 'ROI DES TOITS !' : 'VICTOIRE') : 'DÉFAITE'}</div>
        <div class="result__score" data-testid="final-score">${sum.my} – ${sum.opp}</div>
        <div class="muted">${esc(v.name)} · contre ${esc(v.crew)}</div>
      </div>
      <div class="cols">
        <section class="panel">
          <h2 class="h3">Gains</h2>
          <div class="reward"><b class="orange">+${r.respect}</b> respect</div>
          <ul class="goals">${v.challenges.map((c, i) => `<li class="${progressOf(app.tour, v.id).stars[i] ? 'done' : ''}"><i class="star ${progressOf(app.tour, v.id).stars[i] ? 'on' : ''}">★</i>${esc(c.label)}${r.newStars.includes(i) ? ' <span class="chip chip--orange">Nouveau !</span>' : ''}</li>`).join('')}</ul>
          ${mvp ? `<div class="mvp"><img src="${avatar(mvp, s.cfg.teams[0].colors, 96)}" alt=""/><div><span class="muted small">Joueur du match</span><b>${esc(mvp.nick)}</b></div></div>` : ''}
          ${r.firstWin && VENUES[VENUES.indexOf(v) + 1] ? `<p class="small">Nouveau toit débloqué : <b>${esc(VENUES[VENUES.indexOf(v) + 1]!.name)}</b>.</p>` : ''}
        </section>
        <section class="panel"><h2 class="h3">Feuille de match</h2>${statTable(s)}</section>
      </div>
      <div class="row center">
        ${r.canRecruit ? `<button class="btn btn--main" data-act="to-recruit" data-testid="to-recruit">Recruter chez ${esc(v.crew)}</button>` : ''}
        <button class="btn ${r.canRecruit ? 'btn--ghost' : 'btn--main'}" data-act="result-continue" data-testid="result-continue">Continuer</button>
        <button class="btn btn--ghost" data-act="result-rematch" data-testid="result-rematch">Rejouer</button>
      </div>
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
      <p>Battu, ${esc(v.crew)} vous laisse choisir un joueur. ${full ? 'Votre effectif est plein : choisissez aussi qui libérer.' : ''}</p>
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
      toast(`${playerById(id)?.nick ?? id} rejoint votre crew !`, 'bonne');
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
          <div class="result__head"><div class="result__verdict" data-testid="verdict">${sum.won ? 'VICTOIRE' : 'DÉFAITE'}</div><div class="result__score" data-testid="final-score">${sum.my} – ${sum.opp}</div><div class="muted">Match rapide · ${esc(v.name)}</div></div>
          <section class="panel">${statTable(s)}</section>
          <div class="row center"><button class="btn btn--main" data-act="go-quick" data-testid="result-continue">Continuer</button><button class="btn btn--ghost" data-act="go-title">Menu</button></div>
        </div>`,
      );
    }, () => showQuick(app, hooks));
  });
}

export { showTitle };
