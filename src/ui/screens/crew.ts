import type { App } from '../../game/app';
import { RATING_KEYS, type RatingKey } from '../../match/types';
import { PLAYER_COLORS, playerById } from '../../tour/crews';
import { MAX_RATING, MAX_ROSTER, effectiveRatings, overall, ownedDef, setLineup, train, trainCost } from '../../tour/tour';
import { avatar } from '../avatar';
import { esc, toast } from '../dom';

export const RATING_LABELS: Record<RatingKey, string> = {
  speed: 'Vitesse',
  shot: 'Tir (1 pt)',
  long: 'Tir lointain (2 pts)',
  dunk: 'Dunk',
  defense: 'Défense',
  handle: 'Dribble',
  pass: 'Passe',
  rebound: 'Rebond',
};

export function showCrew(app: App, back: () => void): void {
  app.sound.startMusic();
  const t = app.tour;
  const sel = (app.ui.crewSel as string | undefined) ?? t.lineup[0] ?? t.roster[0]!.id;
  const owned = t.roster.find((o) => o.id === sel) ?? t.roster[0]!;
  const def = ownedDef(owned);
  const r = effectiveRatings(owned);
  const base = playerById(owned.id)!;
  app.show(
    'crew',
    () => `
    <div class="screen screen--page">
      <header class="page__head">
        <button class="btn btn--ghost btn--small" data-act="crew-back" data-testid="back">Retour</button>
        <div><h1 class="h1">Mon crew</h1><div class="muted">${t.roster.length}/${MAX_ROSTER} joueurs · <b class="orange" data-testid="respect">${t.respect}</b> respect</div></div>
      </header>
      <p class="muted small">Touchez un joueur pour le voir et l’entraîner. Les trois titulaires (★) jouent les matchs.</p>
      <div class="roster">
        ${t.roster
          .map((o) => {
            const d = ownedDef(o);
            const starter = t.lineup.includes(o.id);
            return `<div class="rcard ${o.id === sel ? 'sel' : ''}">
              <button class="rcard__main" data-act="crew-sel" data-id="${o.id}" data-testid="crew-${o.id}"><img src="${avatar(d, PLAYER_COLORS, 112)}" alt=""/><b>${esc(d.nick)}</b><span class="ovr">${overall(d.ratings)}</span></button>
              <button class="rcard__star ${starter ? 'on' : ''}" data-act="crew-starter" data-id="${o.id}" data-testid="starter-${o.id}" aria-label="Titulaire">★</button>
            </div>`;
          })
          .join('')}
      </div>
      <section class="panel player-sheet">
        <div class="player-sheet__id"><img src="${avatar(def, PLAYER_COLORS, 160)}" alt=""/><div><h2 class="h2">${esc(def.nick)}</h2><div class="muted">${esc(def.name)} · n°${def.number} · ${def.look.height.toFixed(2).replace('.', ',')} m</div><div class="ovr ovr--big">${overall(r)}</div></div></div>
        <div class="bars">
          ${RATING_KEYS.map((k) => {
            const v = r[k];
            const up = v - base.ratings[k];
            const cost = trainCost(v);
            const can = v < MAX_RATING && t.respect >= cost;
            return `<div class="bar"><span class="bar__label">${RATING_LABELS[k]}</span><span class="bar__track"><span class="bar__fill" style="width:${v * 10}%"></span>${up > 0 ? `<span class="bar__up" style="left:${(v - up) * 10}%;width:${up * 10}%"></span>` : ''}</span><span class="bar__val">${v}</span>
              <button class="btn btn--small ${can ? '' : 'btn--ghost'}" data-act="crew-train" data-k="${k}" data-testid="train-${k}" ${v >= MAX_RATING ? 'disabled' : ''}>${v >= MAX_RATING ? 'Max' : `+1 · ${cost}`}</button></div>`;
          }).join('')}
        </div>
      </section>
    </div>`,
  );
  app.on('crew-back', () => back());
  app.on('crew-sel', (el) => {
    app.ui.crewSel = el.dataset.id;
    app.refresh();
    showCrew(app, back);
  });
  app.on('crew-train', (el) => {
    const k = el.dataset.k as RatingKey;
    if (train(t, owned.id, k)) {
      app.sound.confirm();
      app.persist();
      showCrew(app, back);
    } else {
      app.sound.error();
      toast('Pas assez de respect : gagnez des matchs et des étoiles.');
    }
  });
  app.on('crew-starter', (el) => {
    const id = el.dataset.id ?? '';
    let lineup = t.lineup.slice();
    if (lineup.includes(id)) {
      toast('Choisissez le remplaçant : touchez l’étoile d’un joueur sur le banc.');
      app.ui.swapOut = id;
      return;
    }
    const out = (app.ui.swapOut as string | undefined) ?? lineup[lineup.length - 1]!;
    lineup = lineup.map((x) => (x === out ? id : x));
    if (setLineup(t, lineup)) {
      app.ui.swapOut = undefined;
      app.persist();
      showCrew(app, back);
    }
  });
}
