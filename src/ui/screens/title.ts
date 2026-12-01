import type { App } from '../../game/app';
import { ACHIEVEMENTS } from '../../tour/achievements';
import { VENUES } from '../../tour/crews';
import { nextVenue, totalStars } from '../../tour/tour';
import { artUrl, venueThumb } from '../art';
import { esc, fmtTime, toast } from '../dom';

export interface TitleHooks {
  /** Gros bouton « Jouer » : le prochain toit à défier, ou la tournée si tout est battu. */
  play: (venueId: string | null) => void;
  tour: () => void;
  quick: () => void;
  contest: () => void;
  crew: () => void;
}

function titleBg(): string {
  const url = artUrl('titre') ?? venueThumb(VENUES[0]!);
  return `background-image:radial-gradient(ellipse at 50% 45%, rgba(20,18,26,.15), rgba(20,18,26,.75) 75%),url('${url}')`;
}

export function showTitle(app: App): void {
  app.sound.startMusic();
  const t = app.tour;
  const next = nextVenue(t);
  const n = next ? VENUES.indexOf(next) + 1 : 0;
  const sub = next ? `Toit ${n} · ${next.name}` : `Saison ${t.season} · la Tournée`;
  app.show(
    'title',
    () => `
    <div class="screen screen--title" style="${titleBg()}">
      <div class="title__skyline" aria-hidden="true"></div>
      <header class="title__top">
        <button class="btn btn--ghost btn--small" data-act="go-achievements" data-testid="go-achievements">Succès ${t.achievements.length}/${ACHIEVEMENTS.length}</button>
        <button class="btn btn--ghost btn--small" data-act="go-options" data-testid="go-options">Options</button>
      </header>
      <div class="title__logo">
        <div class="title__kicker">Streetball 3 contre 3</div>
        <h1 class="logo">TOITS<br/><span>BRÛLANTS</span></h1>
        <div class="title__tag">Huit toits. Huit crews. Une seule couronne.</div>
      </div>
      <footer class="title__foot">
        <span class="chip">Saison ${t.season}</span>
        <span class="chip chip--gold">${t.respect} respect</span>
        <span class="chip">${totalStars(t)}/${VENUES.length * 3} ★</span>
        <span class="chip">${t.crowns} couronne${t.crowns > 1 ? 's' : ''}</span>
      </footer>
      <div class="title__play">
        <button class="btn btn--main btn--big btn--play" data-act="play-next" data-testid="play-next"><span>Jouer</span><small>${esc(sub)}</small></button>
      </div>
      <nav class="title__menu" aria-label="Autres modes">
        <button class="btn btn--ghost" data-act="go-tour" data-testid="go-tour">La Tournée</button>
        <button class="btn btn--ghost" data-act="go-quick" data-testid="go-quick">Match rapide</button>
        <button class="btn btn--ghost" data-act="go-contest" data-testid="go-contest">Concours</button>
        <button class="btn btn--ghost" data-act="go-crew" data-testid="go-crew">Mon crew</button>
      </nav>
    </div>`,
  );
}

export function registerTitle(app: App, hooks: TitleHooks): void {
  app.on('play-next', () => hooks.play(nextVenue(app.tour)?.id ?? null));
  app.on('go-tour', () => hooks.tour());
  app.on('go-quick', () => hooks.quick());
  app.on('go-contest', () => hooks.contest());
  app.on('go-crew', () => hooks.crew());
  app.on('go-title', () => showTitle(app));
  app.on('go-achievements', () => showAchievements(app));
  app.on('go-options', () => showOptions(app));
  app.on('opt-range', (el) => {
    const k = el.dataset.k as 'master' | 'music' | 'sfx';
    app.settings[k] = Number((el as HTMLInputElement).value) / 100;
    app.saveSettings();
  });
  app.on('opt-toggle', (el) => {
    const k = el.dataset.k as 'assist' | 'vibration' | 'leftHanded' | 'showFps';
    app.settings[k] = !app.settings[k];
    app.saveSettings();
    app.refresh();
  });
  app.on('opt-quality', (el) => {
    app.settings.quality = el.dataset.v as 'auto' | 'basse' | 'haute';
    app.saveSettings();
    app.refresh();
  });
  app.on('opt-export', async () => {
    const text = app.store.exportText();
    if (!text) return toast('Aucune sauvegarde à exporter');
    try {
      await navigator.clipboard.writeText(text);
      toast('Sauvegarde copiée dans le presse-papiers', 'bonne');
    } catch {
      const area = app.root.querySelector<HTMLTextAreaElement>('[data-testid=save-text]');
      if (area) area.value = text;
      toast('Copiez le texte affiché');
    }
  });
  app.on('opt-import', () => {
    const area = app.root.querySelector<HTMLTextAreaElement>('[data-testid=save-text]');
    const res = app.store.importText(area?.value ?? '');
    if (!res.ok) return toast(`Import refusé : ${res.error ?? 'stockage plein'}`, 'mauvaise');
    const r = app.store.read();
    if (r.data) app.save = r.data;
    toast('Sauvegarde importée', 'bonne');
    showTitle(app);
  });
  app.on('opt-reset', (el) => {
    if (el.dataset.confirm !== '1') {
      el.dataset.confirm = '1';
      el.textContent = 'Confirmer : tout effacer';
      return;
    }
    app.resetTour();
    toast('Nouvelle tournée commencée');
    showTitle(app);
  });
}

const toggle = (label: string, k: string, on: boolean): string =>
  `<button class="opt-toggle ${on ? 'on' : ''}" data-act="opt-toggle" data-k="${k}" data-testid="opt-${k}"><span>${label}</span><i>${on ? 'Oui' : 'Non'}</i></button>`;

export function showOptions(app: App): void {
  const s = app.settings;
  const range = (label: string, k: 'master' | 'music' | 'sfx'): string =>
    `<label class="opt-range"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-input="opt-range" data-k="${k}"/></label>`;
  app.show(
    'options',
    () => `
    <div class="screen screen--page">
      <header class="page__head"><button class="btn btn--ghost btn--small" data-act="go-title" data-testid="back">Retour</button><h1 class="h1">Options</h1></header>
      <div class="cols">
        <section class="panel">
          <h2 class="h3">Son</h2>
          ${range('Volume général', 'master')}${range('Musique', 'music')}${range('Effets', 'sfx')}
        </section>
        <section class="panel">
          <h2 class="h3">Jeu</h2>
          ${toggle('Assistance (zone parfaite élargie)', 'assist', s.assist)}
          ${toggle('Vibrations', 'vibration', s.vibration)}
          ${toggle('Commandes gaucher', 'leftHanded', s.leftHanded)}
          ${toggle('Afficher les images/s', 'showFps', s.showFps)}
          <div class="row"><span class="muted">Qualité</span>${(['auto', 'basse', 'haute'] as const).map((q) => `<button class="btn btn--small ${s.quality === q ? '' : 'btn--ghost'}" data-act="opt-quality" data-v="${q}">${q}</button>`).join('')}</div>
        </section>
        <section class="panel">
          <h2 class="h3">Sauvegarde</h2>
          <p class="muted small">Temps de jeu : ${fmtTime(app.save.playTime)} · version ${app.save.version}</p>
          <div class="row"><button class="btn btn--small" data-act="opt-export">Exporter</button><button class="btn btn--small btn--ghost" data-act="opt-import">Importer</button></div>
          <textarea class="save-text" data-testid="save-text" placeholder="Collez ici une sauvegarde exportée"></textarea>
          <button class="btn btn--small btn--danger" data-act="opt-reset" data-testid="opt-reset">Effacer la tournée</button>
        </section>
        <section class="panel">
          <h2 class="h3">Commandes</h2>
          <p class="small">Clavier : ZQSD ou flèches pour bouger, <b>K</b> ou <b>Espace</b> pour tirer (maintenir, relâcher dans la zone bleue) ou contrer, <b>J</b> pour passer ou voler, <b>Maj</b> pour le turbo, <b>L</b> pour changer de défenseur, <b>Échap</b> pour la pause.</p>
          <p class="small">Tactile : joystick sous le pouce gauche, boutons à droite. Manette : stick, A tir, X passe, gâchettes turbo, Y changer.</p>
          <p class="small muted">Règle de la rue : après un rebond défensif ou une interception, sortez la balle derrière l’arc avant de marquer. Un panier derrière l’arc vaut 2 points, les autres 1.</p>
        </section>
      </div>
    </div>`,
  );
}

export function showAchievements(app: App): void {
  const got = new Set(app.tour.achievements);
  app.show(
    'achievements',
    () => `
    <div class="screen screen--page">
      <header class="page__head"><button class="btn btn--ghost btn--small" data-act="go-title" data-testid="back">Retour</button><h1 class="h1">Succès</h1></header>
      <div class="grid-ach">
        ${ACHIEVEMENTS.map((a) => `<div class="ach ${got.has(a.id) ? 'ach--on' : ''}"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>`).join('')}
      </div>
    </div>`,
  );
}
