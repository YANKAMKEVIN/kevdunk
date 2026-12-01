import type { App } from '../../game/app';
import { VENUES, venueById } from '../../tour/crews';
import { canStartNewSeason, crewTeam, isUnlocked, overall, progressOf, startNewSeason, totalStars } from '../../tour/tour';
import { venueBg } from '../art';
import { avatar } from '../avatar';
import { esc, toast } from '../dom';

export interface TourHooks {
  play: (venueId: string) => void;
}

/** Étoile gagnée (pleine) ou à gagner (creuse) : la forme dit l'état, pas seulement la couleur. */
export const star = (on: boolean | undefined): string => (on ? '<i class="star on" aria-label="étoile gagnée">★</i>' : '<i class="star" aria-label="étoile à gagner">☆</i>');
const stars = (got: readonly boolean[]): string => got.map(star).join('');


export function showTour(app: App): void {
  app.sound.startMusic();
  const t = app.tour;
  app.show(
    'tour',
    () => `
    <div class="screen screen--page">
      <header class="page__head">
        <button class="btn btn--ghost btn--small" data-act="go-title" data-testid="back">Retour</button>
        <div><h1 class="h1">La Tournée des toits</h1><div class="muted">Saison ${t.season} · ${totalStars(t)}/${VENUES.length * 3} ★ · <b class="orange">${t.respect}</b> respect</div></div>
        <span class="spacer"></span>
        <button class="btn btn--small" data-act="go-crew" data-testid="go-crew-2">Mon crew</button>
      </header>
      ${canStartNewSeason(t) ? `<div class="panel panel--gold row"><div class="grow"><b>La Couronne est tombée.</b> Une nouvelle saison attend : crews plus forts, gains plus gros.</div><button class="btn" data-act="new-season" data-testid="new-season">Saison ${t.season + 1}</button></div>` : ''}
      <div class="venues">
        ${VENUES.map((v, i) => {
          const open = isUnlocked(t, i);
          const p = progressOf(t, v.id);
          return `<button class="venue ${open ? '' : 'venue--locked'} ${p.wins ? 'venue--won' : ''}" data-act="${open ? 'open-venue' : 'locked'}" data-id="${v.id}" data-testid="venue-${v.id}" style="${venueBg(v)};--neon:${v.neon}">
            <span class="venue__num">${String(i + 1).padStart(2, '0')}</span>
            <span class="venue__name">${esc(v.name)}</span>
            <span class="venue__crew">${open ? esc(v.crew) : 'Verrouillé'}</span>
            <span class="venue__stars">${stars(p.stars)}</span>
            <span class="venue__target">${v.target} pts</span>
          </button>`;
        }).join('')}
      </div>
    </div>`,
  );
}

export function showVenue(app: App, id: string): void {
  const v = venueById(id);
  if (!v) return showTour(app);
  const t = app.tour;
  const p = progressOf(t, id);
  const crew = crewTeam(v, t.season);
  app.show(
    'venue',
    () => `
    <div class="screen screen--venue" style="${venueBg(v)};--neon:${v.neon}">
      <header class="page__head"><button class="btn btn--ghost btn--small" data-act="go-tour" data-testid="back">Tournée</button></header>
      <div class="venue-detail">
        <div class="venue-detail__head">
          <div class="muted">${esc(v.place)}</div>
          <h1 class="h1">${esc(v.name)}</h1>
          <p>${esc(v.blurb)}</p>
        </div>
        <section class="panel">
          <h2 class="h3">${esc(v.crew)} <span class="muted small">niveau ${crew.ai}</span></h2>
          <div class="crew-row">
            ${crew.players.map((pl) => `<div class="pcard"><img src="${avatar(pl, crew.colors)}" alt=""/><b>${esc(pl.nick)}</b><span class="muted small">${esc(pl.name)}</span><span class="ovr">${overall(pl.ratings)}</span></div>`).join('')}
          </div>
        </section>
        <section class="panel">
          <h2 class="h3">Objectifs · premier à ${v.target}${v.target >= 21 ? ' (2 d’écart)' : ''}</h2>
          <ul class="goals">${v.challenges.map((c, i) => `<li class="${p.stars[i] ? 'done' : ''}">${star(p.stars[i])}${esc(c.label)}</li>`).join('')}</ul>
          <div class="muted small">Victoires ${p.wins} · défaites ${p.losses}${p.bestMargin ? ` · meilleur écart +${p.bestMargin}` : ''}</div>
        </section>
        <button class="btn btn--main btn--big" data-act="play-venue" data-id="${v.id}" data-testid="play-venue">Défier ${esc(v.crew)}</button>
      </div>
    </div>`,
  );
}

export function registerTour(app: App, hooks: TourHooks): void {
  app.on('open-venue', (el) => showVenue(app, el.dataset.id ?? ''));
  app.on('locked', () => {
    app.sound.error();
    toast('Battez le crew du toit précédent pour débloquer celui-ci.');
  });
  app.on('play-venue', (el) => hooks.play(el.dataset.id ?? ''));
  app.on('new-season', () => {
    if (startNewSeason(app.tour)) {
      app.persist();
      toast(`Saison ${app.tour.season} : les crews ont progressé.`, 'bonne');
      showTour(app);
    }
  });
}
