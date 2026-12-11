import { COURT, TUNING } from '../match/constants';
import { createMatch, simulateToEnd, stepMatch } from '../match/engine';
import { NO_INPUT, type Input, type MatchConfig, type MatchEvent, type MatchState, type MPlayer } from '../match/types';
import { mountTouchControls, isTouchDevice, type TouchControls } from '../input/touch';
import { guideAdvance, guideStep } from '../match/guide';
import { Renderer } from '../render/renderer';
import type { Venue } from '../tour/crews';
import { artImage } from '../ui/art';
import { esc } from '../ui/dom';
import { GuideOverlay } from '../ui/guide';
import { nomCourt, scoreAffiche, trajetPanier, VOL_MS } from '../ui/panier';
import type { App } from './app';

export interface RunnerHooks {
  onEnd: (s: MatchState) => void;
  onQuit: () => void;
}

/**
 * Boucle d'un match : pas fixe de 1/60 s, rendu à chaque image, sons et
 * effets pilotés par les événements du moteur, HUD et pause en DOM.
 */
export class MatchRunner {
  readonly state: MatchState;
  readonly renderer: Renderer;
  auto = false;
  timeScale = 1;
  private paused = false;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private endT = -1;
  private hud: HTMLElement;
  private touch: TouchControls | null = null;
  private guide: GuideOverlay;
  private fpsT = 0;
  private frames = 0;
  fps = 60;
  private keyHandler = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') this.setPaused(!this.paused);
  };

  constructor(
    private app: App,
    canvas: HTMLCanvasElement,
    cfg: MatchConfig,
    venue: Venue,
    private hooks: RunnerHooks,
  ) {
    this.state = createMatch(cfg);
    this.renderer = new Renderer(canvas);
    const q = app.settings.quality;
    this.renderer.quality = q === 'basse' || (q === 'auto' && isTouchDevice() && window.devicePixelRatio > 2) ? 'basse' : 'haute';
    this.renderer.fx.maxParticles = this.renderer.quality === 'basse' ? 160 : 420;
    this.renderer.setVenue(venue, artImage(venue.id));
    this.hud = document.createElement('div');
    this.hud.className = 'hud';
    this.hud.dataset.testid = 'hud';
    this.hud.innerHTML = this.hudHtml();
    app.root.innerHTML = '';
    app.root.appendChild(this.hud);
    document.body.dataset.screen = 'match';
    this.hud.querySelector('[data-testid=pause]')?.addEventListener('click', () => this.setPaused(true));
    if (isTouchDevice()) {
      this.touch = mountTouchControls(app.root, app.input, app.settings.leftHanded);
    }
    this.guide = new GuideOverlay(app.root, !!this.touch);
    window.addEventListener('keydown', this.keyHandler);
    app.input.reset();
    app.sound.stopMusic();
    app.sound.startCrowd();
    app.sound.startMusic(true);
  }

  private hudHtml(): string {
    const [a, b] = this.state.cfg.teams;
    return `
      <div class="hud__board">
        <div class="hud__team" style="--c:${a.colors.primary}"><span class="hud__name"><span class="hud__nom-long">${esc(a.name)}</span><span class="hud__nom-court">${esc(nomCourt(a.name))}</span></span><span class="hud__score" data-testid="score-0">0</span></div>
        <div class="hud__mid"><span class="hud__target">${this.state.cfg.target} pts</span><span class="hud__clock" data-testid="shot-clock">14</span></div>
        <div class="hud__team hud__team--r" style="--c:${b.colors.primary}"><span class="hud__score" data-testid="score-1">0</span><span class="hud__name"><span class="hud__nom-long">${esc(b.name)}</span><span class="hud__nom-court">${esc(nomCourt(b.name))}</span></span></div>
      </div>
      <div class="hud__banner" data-testid="banner"></div>
      <div class="hud__turbo"><div class="hud__turbo-fill"></div><span>TURBO</span></div>
      <button class="hud__pause" data-testid="pause" aria-label="Pause">II</button>
      <div class="hud__rotate">Tourne le téléphone pour un terrain plus grand</div>
      <div class="hud__help">${isTouchDevice() ? '' : 'ZQSD / flèches : bouger · K/Espace : tir (relâcher dans la zone bleue) / contre · J : passe / vol · Maj : turbo · L : changer · Échap : pause'}</div>
      <div class="hud__pausebox" data-testid="pausebox" hidden>
        <h2>Pause</h2>
        <button class="btn btn--main" data-testid="resume">Reprendre</button>
        <button class="btn" data-testid="sim-rest">Simuler la fin</button>
        <button class="btn btn--ghost" data-testid="quit-match">Abandonner</button>
      </div>`;
  }

  start(): void {
    const box = this.hud.querySelector<HTMLElement>('[data-testid=pausebox]')!;
    box.querySelector('[data-testid=resume]')!.addEventListener('click', () => this.setPaused(false));
    box.querySelector('[data-testid=sim-rest]')!.addEventListener('click', () => {
      this.setPaused(false);
      this.simulateRest();
    });
    box.querySelector('[data-testid=quit-match]')!.addEventListener('click', () => {
      this.destroy();
      this.hooks.onQuit();
    });
    this.renderer.resize();
    this.last = performance.now();
    const frame = (now: number): void => {
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(frame);
  }

  get isPaused(): boolean { return this.paused; }

  setPaused(p: boolean): void {
    if (this.state.phase === 'over') return;
    this.paused = p;
    const box = this.hud.querySelector<HTMLElement>('[data-testid=pausebox]');
    if (box) box.hidden = !p;
    if (p) this.guide.set(null);
    this.app.input.reset();
  }

  /** Termine le match instantanément, IA aux commandes des deux côtés. */
  simulateRest(): void {
    this.state.autopilot = true;
    simulateToEnd(this.state);
    this.endT = 0.5;
  }

  private tick(dt: number): void {
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.fps = this.frames / this.fpsT;
      this.frames = 0;
      this.fpsT = 0;
    }
    this.renderer.resize();
    const s = this.state;
    if (!this.paused) {
      s.autopilot = this.auto;
      const dir = this.renderer.director;
      dir.calm = this.auto || this.timeScale > 1 || this.reduced;
      this.acc += dt * this.timeScale * dir.timeScale;
      let first = true;
      let steps = 0;
      const input = this.auto ? NO_INPUT : this.app.input.read();
      while (this.acc >= TUNING.dt && steps < 40) {
        stepMatch(s, first ? input : { ...input, pass: false, swap: false });
        first = false;
        this.acc -= TUNING.dt;
        steps++;
      }
      const events = s.events.splice(0);
      for (const e of events) this.onEvent(e);
      this.updateGuide(input, events);
      if (s.phase === 'over') {
        if (this.endT < 0) this.endT = 2.4;
        this.endT -= dt * Math.max(1, this.timeScale / 4);
        if (this.endT <= 0) {
          this.destroy();
          this.hooks.onEnd(s);
          return;
        }
      }
    }
    this.renderer.render(s, this.paused ? 0 : dt);
    this.updateHud();
  }

  private onEvent(e: MatchEvent): void {
    const s = this.state;
    const snd = this.app.sound;
    this.renderer.onEvent(s, e);
    const mine = e.team === s.cfg.humanTeam;
    switch (e.type) {
      case 'bounce':
        snd.bounce();
        break;
      case 'score':
        this.envolerPoints(e.team ?? 0, e.value ?? 1);
        snd.swish();
        snd.cheer(e.value === 2);
        // Un swish (sans toucher l'arceau) se sent : deux petits coups, comme le filet qui claque.
        if (mine) this.vibrate(this.renderer.dernierPanier === 'swish' ? [18, 40, 28] : 25);
        break;
      case 'dunk':
        snd.dunk();
        this.renderer.fx.shake = 0.8;
        if (mine) this.vibrate(45);
        break;
      case 'rim':
        snd.rim();
        break;
      case 'block':
        snd.block();
        snd.cheer(false);
        if (mine) this.vibrate(30);
        break;
      case 'steal':
        snd.steal();
        break;
      case 'pass':
        snd.pass();
        break;
      case 'catch':
        snd.catch();
        break;
      case 'perfect':
        snd.perfect();
        break;
      case 'fire':
        snd.fire();
        break;
      case 'buzzer':
        snd.buzzer();
        break;
      case 'over':
        snd.buzzer();
        snd.cheer(true);
        if (e.team === s.cfg.humanTeam) this.vibrate([40, 70, 40, 70, 90]);
        break;
      default:
        break;
    }
  }

  /** Premier geste guidé : avance d'une étape au premier déplacement, puis au premier tir (gardé dans la sauvegarde). */
  private updateGuide(input: Input, events: readonly MatchEvent[]): void {
    const save = this.app.save;
    const stage = guideAdvance(this.state, save.guide, input, events);
    if (stage !== save.guide) {
      save.guide = stage;
      this.app.persist();
    }
    this.guide.set(guideStep(this.state, save.guide));
  }

  private readonly reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  private vibrate(ms: number | number[]): void {
    if (this.app.settings.vibration && navigator.vibrate) navigator.vibrate(ms);
  }

  /** Points en vol vers chaque côté du tableau. */
  private enVol: [number, number] = [0, 0];

  /** Les points s'envolent du cercle jusqu'au score de l'équipe, qui bondit à leur arrivée. */
  private envolerPoints(team: number, value: number): void {
    const t = team === 1 ? 1 : 0;
    const cible = this.hud.querySelector<HTMLElement>(`[data-testid=score-${t}]`);
    if (!cible || this.auto || this.timeScale > 1 || this.reduced || typeof Element.prototype.animate !== 'function') {
      if (cible && !this.auto) this.marquer(t);
      return;
    }
    const de = this.renderer.toScreen(COURT.hoop.x, COURT.hoop.y, COURT.rimHeight);
    const r = cible.getBoundingClientRect();
    const vers = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const jeton = document.createElement('div');
    jeton.className = 'panier-vol';
    jeton.dataset.testid = 'panier-vol';
    jeton.textContent = `+${value}`;
    jeton.style.setProperty('--c', this.state.cfg.teams[t].colors.primary);
    this.hud.appendChild(jeton);
    this.enVol[t] += value;
    this.lastHud = '';
    const images: Keyframe[] = [];
    for (let i = 0; i <= 10; i++) {
      const p = trajetPanier(de, vers, i / 10);
      images.push({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${p.echelle})`, opacity: i === 10 ? 0.6 : 1 });
    }
    const fin = (): void => {
      jeton.remove();
      this.enVol[t] = Math.max(0, this.enVol[t] - value);
      this.lastHud = '';
      this.marquer(t);
    };
    jeton.animate(images, { duration: VOL_MS, easing: 'linear', fill: 'forwards' }).finished.then(fin, fin);
  }

  /** Le chiffre bondit et le côté de l'équipe s'allume. */
  private marquer(t: 0 | 1): void {
    const team = this.hud.querySelectorAll<HTMLElement>('.hud__team')[t];
    if (!team) return;
    team.classList.remove('marque');
    void team.offsetWidth;
    team.classList.add('marque');
    this.vibrate(12);
  }

  private lastHud = '';
  private updateHud(): void {
    const s = this.state;
    const ctrl = s.controlled >= 0 ? (s.players[s.controlled] as MPlayer) : null;
    const human = s.cfg.humanTeam;
    const offense = human !== null && s.possession === human;
    let banner = '';
    if (s.phase === 'over') banner = s.winner === human ? 'VICTOIRE !' : human === null ? 'FIN DU MATCH' : 'DÉFAITE';
    else if (s.phase === 'check') banner = offense ? 'À TOI' : 'DÉFENSE';
    else if (s.suddenDeath) banner = 'PANIER EN OR';
    else if (s.needsClear && offense) banner = 'SORS LA BALLE DERRIÈRE L’ARC';
    const vu = [scoreAffiche(s.score[0], this.enVol[0]), scoreAffiche(s.score[1], this.enVol[1])];
    const key = `${vu[0]}|${vu[1]}|${Math.ceil(s.shotClock)}|${banner}|${ctrl ? Math.round(ctrl.turbo * 20) : 0}|${this.paused}|${ctrl?.fireT ? 1 : 0}`;
    this.app.sound.crowdIntensity(Math.abs(s.score[0] - s.score[1]) < 3 ? 0.6 : 0.2);
    this.touch?.setMode(offense || human === null);
    if (key === this.lastHud) return;
    this.lastHud = key;
    this.hud.querySelector('[data-testid=score-0]')!.textContent = String(vu[0]);
    this.hud.querySelector('[data-testid=score-1]')!.textContent = String(vu[1]);
    const clock = this.hud.querySelector<HTMLElement>('[data-testid=shot-clock]')!;
    clock.textContent = String(Math.max(0, Math.ceil(s.shotClock)));
    clock.classList.toggle('alerte', s.shotClock < 4);
    const b = this.hud.querySelector<HTMLElement>('[data-testid=banner]')!;
    b.textContent = banner;
    b.classList.toggle('on', banner !== '');
    b.classList.toggle('feu', !!ctrl?.fireT);
    const fill = this.hud.querySelector<HTMLElement>('.hud__turbo-fill')!;
    fill.style.transform = `scaleX(${ctrl ? ctrl.turbo : 0})`;
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.keyHandler);
    this.touch?.destroy();
    this.guide.destroy();
    this.hud.remove();
    this.app.sound.stopCrowd();
    this.app.sound.stopMusic();
  }
}
