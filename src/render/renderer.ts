import { COURT } from '../match/constants';
import { DUREE, etatFilet, natureDuPanier } from './filet';
import type { Secousse } from './filet';
import type { MatchEvent, MatchState, MPlayer } from '../match/types';
import type { Venue } from '../tour/crews';
import { TRAINEE_POINTS } from './pose';
import { drawBackboard, drawBall, drawBallTrail, drawMeter, drawPlayer, drawRimBack, drawRimFront, drawShadow } from './actors';
import { drawStaticScene } from './court';
import { Fx } from './fx';
import { makeCamera, project, type Camera } from './projection';
import { Director, baseZoom, crowdJump } from './director';
import { drawRoofCrowd } from './crowd';

type Drawable = { y: number; draw: () => void };

/**
 * Rendu du match : décor statique pré-rendu (caméra fixe), puis acteurs triés
 * par profondeur, effets et jauge. Résolution adaptée à l'appareil.
 */
export class Renderer {
  readonly fx = new Fx();
  readonly director = new Director();
  cam: Camera;
  private ctx: CanvasRenderingContext2D;
  private layer: HTMLCanvasElement;
  private layerKey = '';
  private dpr = 1;
  private time = 0;
  /** Réaction en cours du filet et de l'arceau, et depuis quand. */
  private secousse: Secousse = 'aucune';
  private secousseT = 0;
  private toucheArceau = false;
  private dunkEnCours = false;
  /** Nature du dernier panier et nombre de swishs (pour le parcours automatisé). */
  dernierPanier: Secousse = 'aucune';
  swishs = 0;
  private sillage: { x: number; y: number; z: number }[] = [];
  private venue: Venue | null = null;
  private painting: HTMLImageElement | null = null;
  quality: 'basse' | 'haute' = 'haute';

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D indisponible');
    this.ctx = ctx;
    this.layer = document.createElement('canvas');
    this.cam = makeCamera(1, 1);
  }

  setVenue(v: Venue, painting: HTMLImageElement | null): void {
    this.venue = v;
    this.painting = painting;
    this.layerKey = '';
    this.fx.clear();
  }

  /** Ajuste la taille du canvas ; renvoie vrai si elle a changé. */
  resize(): boolean {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const maxDpr = this.quality === 'basse' ? 1 : 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    if (this.canvas.width === pw && this.canvas.height === ph) return false;
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.cam = makeCamera(w, h);
    this.layerKey = '';
    return true;
  }

  private ensureLayer(): void {
    if (!this.venue) return;
    const key = `${this.venue.id}:${this.canvas.width}x${this.canvas.height}:${this.painting?.complete ? 1 : 0}`;
    if (key === this.layerKey) return;
    // Décor rendu un peu plus fin que l'écran : il reste net quand la réalisation zoome.
    const ls = this.quality === 'basse' ? 1 : Math.min(1.4, baseZoom(this.cam.width, this.cam.height) + 0.1);
    this.layer.width = Math.round(this.canvas.width * ls);
    this.layer.height = Math.round(this.canvas.height * ls);
    const g = this.layer.getContext('2d');
    if (!g) return;
    g.setTransform(this.dpr * ls, 0, 0, this.dpr * ls, 0, 0);
    drawStaticScene(g, this.cam, this.venue, this.painting);
    this.layerKey = key;
  }

  /** Transforme les événements du moteur en effets visuels. */
  onEvent(s: MatchState, e: MatchEvent): void {
    const p = e.player !== undefined ? (s.players[e.player] as MPlayer) : null;
    const hx = COURT.hoop.x;
    const hy = COURT.hoop.y;
    switch (e.type) {
      case 'score': {
        const nature = natureDuPanier(this.toucheArceau, this.dunkEnCours);
        this.secouer(nature);
        this.dernierPanier = nature;
        this.toucheArceau = false;
        this.dunkEnCours = false;
        if (nature === 'swish') {
          this.swishs++;
          this.fx.text(hx, hy + 0.4, COURT.rimHeight + 1.8, 'SWISH !', '#f4e9d8', true);
        }
        const hoop = project(this.cam, hx, hy, COURT.rimHeight);
        const won = s.score[e.team ?? 0] >= s.cfg.target;
        if (won) this.director.moment('victoire', hoop.x, hoop.y);
        else if (e.value === 2) this.director.moment('panier2', hoop.x, hoop.y);
        else this.director.applause(0.55);
        const team = s.cfg.teams[e.team ?? 0];
        this.fx.burst(hx, hy, COURT.rimHeight - 0.3, this.quality === 'basse' ? 14 : 34, [team.colors.primary, team.colors.accent, '#ffd166'], 3.5);
        this.fx.text(hx, hy + 0.4, COURT.rimHeight + 0.6, `+${e.value ?? 1}`, e.value === 2 ? '#ff2e88' : '#ffd166', true);
        break;
      }
      case 'dunk': {
        this.dunkEnCours = true;
        if (p) this.fx.text(p.pos.x, p.pos.y, p.def.look.height + 1.2, 'DUNK !', '#ff6b1a', true);
        const hoop = project(this.cam, hx, hy, COURT.rimHeight);
        this.director.moment('dunk', hoop.x, hoop.y + hoop.s * 0.6);
        this.fx.ring(hx, hy, 0.05, '#ff6b1a');
        this.fx.burst(hx, hy, COURT.rimHeight, this.quality === 'basse' ? 18 : 40, ['#ff6b1a', '#ffd166', '#f4e9d8'], 5);
        break;
      }
      case 'shot':
        this.toucheArceau = false;
        this.dunkEnCours = false;
        break;
      case 'rim':
        this.toucheArceau = true;
        this.secouer('arceau');
        this.fx.burst(hx, hy, COURT.rimHeight, 8, ['#ffd166', '#f4e9d8'], 2.5);
        break;
      case 'block':
        this.dunkEnCours = false;
        if (p) {
          this.fx.text(p.pos.x, p.pos.y, p.def.look.height + 1, 'CONTRE !', '#29d3ff', true);
          this.fx.burst(s.ball.pos.x, s.ball.pos.y, s.ball.z, 16, ['#29d3ff', '#f4e9d8'], 4);
          this.fx.shake = 0.5;
          const q = project(this.cam, s.ball.pos.x, s.ball.pos.y, s.ball.z);
          this.director.moment('contre', q.x, q.y);
        }
        break;
      case 'steal':
        this.dunkEnCours = false;
        if (p) this.fx.text(p.pos.x, p.pos.y, p.def.look.height + 0.9, 'INTERCEPTION', '#29d3ff');
        break;
      case 'perfect':
        if (p) this.fx.text(p.pos.x, p.pos.y, p.def.look.height + 1.1, 'PARFAIT', '#29d3ff');
        break;
      case 'fire':
        if (p) {
          this.fx.text(p.pos.x, p.pos.y, p.def.look.height + 1.4, 'EN FEU !', '#ff6b1a', true);
          this.fx.flash = 0.6;
        }
        break;
      case 'turnover':
        this.dunkEnCours = false;
        this.fx.text(0, 7, 2.5, (e.text ?? 'Perte de balle').toUpperCase(), '#ff2e88', true);
        break;
      case 'over':
        this.fx.burst(0, 6, 3, this.quality === 'basse' ? 30 : 90, ['#ff6b1a', '#ff2e88', '#29d3ff', '#ffd166'], 6, 5);
        break;
      default:
        break;
    }
  }

  /** Lance une réaction du filet ; un tir raté ne remplace pas un panier en cours. */
  private secouer(kind: Secousse): void {
    if (kind === 'arceau' && this.secousse !== 'arceau' && this.secousseT < DUREE[this.secousse]) return;
    this.secousse = kind;
    this.secousseT = 0;
  }

  render(s: MatchState, dt: number, only?: readonly number[]): void {
    const shown = only ? s.players.filter((p) => only.includes(p.idx)) : s.players;
    this.time += dt;
    this.secousseT += dt;
    this.fx.update(dt);
    this.ensureLayer();
    const g = this.ctx;
    const c = this.cam;
    // Réalisation : on suit la balle, coup de zoom sur les temps forts.
    const b = project(c, s.ball.pos.x, s.ball.pos.y, s.ball.z);
    this.director.update(dt, b.x, b.y);
    const view = this.director.view(c.width, c.height);
    this.view = view;
    const shake = this.fx.shake > 0 ? this.fx.shake * 6 : 0;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    const d = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#14121a';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(view.zoom, 0, 0, view.zoom, (view.ox + sx) * d, (view.oy + sy) * d);
    g.drawImage(this.layer, 0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(d * view.zoom, 0, 0, d * view.zoom, (view.ox + sx) * d, (view.oy + sy) * d);
    drawRoofCrowd(g, c, this.venue?.neon ?? '#29d3ff', this.venue?.id ?? '', (i) => crowdJump(this.director.cheer, i, this.time));
    const neon = this.venue?.neon ?? '#29d3ff';
    // Ombres d'abord.
    for (const p of shown) drawShadow(g, c, p.pos.x, p.pos.y, p.z, 0.42);
    drawShadow(g, c, s.ball.pos.x, s.ball.pos.y, s.ball.z, 0.16);
    const items: Drawable[] = [];
    items.push({ y: 0.9, draw: () => drawBackboard(g, c, this.venue?.colors.primary ?? '#ff6b1a') });
    const filet = etatFilet(this.secousse, this.secousseT);
    items.push({ y: COURT.hoop.y - 0.01, draw: () => drawRimBack(g, c, filet, this.time) });
    items.push({ y: COURT.hoop.y + 0.01, draw: () => drawRimFront(g, c, filet, this.time) });
    const holder = s.ball.state.kind === 'held' ? s.ball.state.holder : -1;
    for (const p of shown) {
      const team = s.cfg.teams[p.team];
      items.push({
        y: p.pos.y,
        draw: () =>
          drawPlayer(g, c, p, { colors: team.colors, controlled: p.idx === s.controlled && s.phase !== 'over', humanTeam: s.cfg.humanTeam === s.possession, holder: holder === p.idx, defending: p.team !== s.possession && s.phase === 'live', time: this.time, neon }),
      });
      if (p.fireT > 0 && Math.random() < (this.quality === 'basse' ? 0.2 : 0.6)) this.fx.flame(p.pos.x, p.pos.y, p.z + 0.3);
    }
    const nearHoop = Math.hypot(s.ball.pos.x - COURT.hoop.x, s.ball.pos.y - COURT.hoop.y) < 0.5 && s.ball.z > 2 && s.ball.z < 3.4;
    const ballY = s.ball.state.kind === 'net' || nearHoop ? COURT.hoop.y : s.ball.pos.y + 0.02;
    // Sillage du ballon en tir et en passe.
    const kind = s.ball.state.kind;
    if (kind === 'shot' || kind === 'pass') {
      this.sillage.push({ x: s.ball.pos.x, y: s.ball.pos.y, z: s.ball.z });
      if (this.sillage.length > TRAINEE_POINTS) this.sillage.shift();
    } else this.sillage.length = 0;
    const feu = s.players.some((q) => q.fireT > 0 && q.team === s.possession);
    if (this.quality !== 'basse') items.push({ y: ballY - 0.001, draw: () => drawBallTrail(g, c, this.sillage, kind, feu) });
    items.push({ y: ballY, draw: () => drawBall(g, c, s.ball.pos.x, s.ball.pos.y, s.ball.z, this.time * 8) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    for (const p of shown) if (p.idx === s.controlled || p.meter >= 0) drawMeter(g, c, p, s.cfg.assist && s.cfg.humanTeam === p.team);
    this.fx.draw(g, c);
    // Voiles plein écran : hors du cadre de la réalisation.
    g.setTransform(d, 0, 0, d, 0, 0);
    if (this.director.slowing) {
      g.fillStyle = 'rgba(20,18,26,0.18)';
      g.fillRect(0, 0, c.width, c.height);
    }
    if (this.fx.flash > 0) {
      g.fillStyle = `rgba(255,107,26,${this.fx.flash * 0.25})`;
      g.fillRect(0, 0, c.width, c.height);
    }
    // Vignettage léger.
    if (this.quality === 'haute') {
      const v = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = v;
      g.fillRect(0, 0, c.width, c.height);
    }
  }

  /** Cadre courant de la réalisation. */
  view = { zoom: 1, ox: 0, oy: 0 };

  /** Point écran d'un point du terrain (tests, interface), cadre de la réalisation compris. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    const p = project(this.cam, x, y, z);
    return { x: p.x * this.view.zoom + this.view.ox, y: p.y * this.view.zoom + this.view.oy };
  }
}
