import { createRng } from '../../core/rng';
import type { App } from '../../game/app';
import { COURT, TUNING } from '../../match/constants';
import { createMatch } from '../../match/engine';
import { flightPos, buildFlight } from '../../match/shot';
import type { MatchState, MPlayer, ShotFlight } from '../../match/types';
import { Renderer } from '../../render/renderer';
import { VENUES } from '../../tour/crews';
import { BALLS_PER_RACK, RACKS, RACK_SPOTS, contestMax, isMoneyBall, newContest, stepContest, type ContestState } from '../../tour/contest';
import { crewTeam, myTeam } from '../../tour/tour';
import { artImage } from '../art';
import { mountTouchControls, isTouchDevice } from '../../input/touch';

export interface ContestHooks {
  canvas: HTMLCanvasElement;
  done: () => void;
  setContest: (c: ContestRunner | null) => void;
}

/** Concours de tirs : même rendu que les matchs, un seul tireur, 60 secondes. */
export class ContestRunner {
  readonly c: ContestState;
  auto = false;
  private renderer: Renderer;
  private match: MatchState;
  private shooter: MPlayer;
  private rng = createRng(Date.now() >>> 0);
  private raf = 0;
  private last = 0;
  private hud: HTMLElement;
  private flight: ShotFlight | null = null;
  private destroyTouch: (() => void) | null = null;

  constructor(
    private app: App,
    canvas: HTMLCanvasElement,
    private hooks: ContestHooks,
  ) {
    const team = myTeam(app.tour);
    this.match = createMatch({ teams: [team, crewTeam(VENUES[7]!, 1)], humanTeam: 0, target: 99, winBy2: false, seed: 7, assist: false });
    const best = team.players.reduce((a, p) => (p.ratings.long > a.ratings.long ? p : a));
    this.shooter = this.match.players.find((p) => p.def.id === best.id) ?? this.match.players[0]!;
    this.match.controlled = this.shooter.idx;
    this.match.phase = 'live';
    this.c = newContest(best.ratings);
    this.renderer = new Renderer(canvas);
    this.renderer.setVenue(VENUES[7]!, artImage('sommet'));
    this.hud = document.createElement('div');
    this.hud.className = 'hud hud--contest';
    this.hud.dataset.testid = 'contest-hud';
    app.root.innerHTML = '';
    app.root.appendChild(this.hud);
    document.body.dataset.screen = 'contest';
    if (isTouchDevice()) {
      const t = mountTouchControls(app.root, app.input, app.settings.leftHanded);
      this.destroyTouch = t.destroy;
    }
    app.input.reset();
    app.sound.stopMusic();
    app.sound.startMusic(true);
  }

  start(): void {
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

  private tick(dt: number): void {
    this.renderer.resize();
    const c = this.c;
    let shoot = this.app.input.read().shoot;
    if (this.auto) shoot = c.meter < 0 || c.meter < TUNING.meterSweet;
    const shot = stepContest(c, shoot, dt, this.rng);
    const p = this.shooter;
    const spot = RACK_SPOTS[Math.min(c.rack, RACKS - 1)]!;
    if (c.phase === 'move') {
      p.pos.x += (spot.x - p.pos.x) * Math.min(1, dt * 4);
      p.pos.y += (spot.y - p.pos.y) * Math.min(1, dt * 4);
    } else if (c.phase !== 'done') {
      p.pos = { ...spot };
    }
    p.facing = Math.atan2(COURT.hoop.y - p.pos.y, COURT.hoop.x - p.pos.x);
    p.meter = c.meter;
    p.action = c.meter >= 0 ? 'windup' : 'idle';
    p.z = c.meter >= 0 ? Math.sin(Math.min(1, c.meter) * Math.PI * 0.5) * 0.45 : Math.max(0, p.z - dt * 2);
    if (shot) {
      this.flight = buildFlight(p, 'long', shot.make, shot.perfect, 0, false, this.rng.chance(0.5) ? 1 : -1);
      this.flight.dur = 0.7;
      this.app.sound.bounce();
      if (shot.perfect) this.renderer.onEvent(this.match, { type: 'perfect', team: 0, player: p.idx });
    }
    const ball = this.match.ball;
    if (this.flight) {
      this.flight.t += dt;
      const fp = flightPos(this.flight, this.flight.t);
      ball.pos = { x: fp.x, y: fp.y };
      ball.z = fp.z;
      ball.state = { kind: 'loose', vel: { x: 0, y: 0 }, vz: 0, lastTeam: 0, age: 0 };
      if (this.flight.t >= this.flight.dur) {
        if (this.flight.make) {
          this.app.sound.swish();
          this.renderer.onEvent(this.match, { type: 'score', team: 0, player: p.idx, value: c.shots[c.shots.length - 1]?.value ?? 1 });
        } else this.app.sound.rim();
        this.flight = null;
      }
    } else {
      ball.state = { kind: 'held', holder: p.idx };
      ball.pos = { x: p.pos.x, y: p.pos.y + 0.05 };
      ball.z = p.def.look.height + 0.25 + p.z;
    }
    this.renderer.render(this.match, dt, [p.idx]);
    this.updateHud();
    if (c.phase === 'done' && !this.flight) {
      this.finish();
    }
  }

  private lastKey = '';
  private updateHud(): void {
    const c = this.c;
    const key = `${c.score}|${Math.ceil(c.time)}|${c.shots.length}|${c.phase}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const racks = Array.from({ length: RACKS }, (_, r) =>
      `<div class="rack">${Array.from({ length: BALLS_PER_RACK }, (_, b) => {
        const s = c.shots.find((x) => x.rack === r && x.ball === b);
        return `<i class="${isMoneyBall(b) ? 'gold' : ''} ${s ? (s.make ? 'in' : 'out') : ''}"></i>`;
      }).join('')}</div>`,
    ).join('');
    this.hud.innerHTML = `
      <div class="hud__board hud__board--contest"><div class="hud__mid"><span class="hud__target">Concours</span><span class="hud__score" data-testid="contest-score">${c.score}</span></div><div class="hud__mid"><span class="hud__target">Temps</span><span class="hud__clock ${c.time < 10 ? 'alerte' : ''}">${Math.ceil(c.time)}</span></div></div>
      <div class="racks">${racks}</div>
      <div class="hud__banner ${c.phase === 'ready' ? 'on' : ''}">${c.phase === 'ready' ? 'PRÊT ?' : ''}</div>
      <div class="hud__help">${isTouchDevice() ? 'Maintenez TIR, relâchez dans la zone bleue.' : 'Maintenez K ou Espace, relâchez dans la zone bleue. Ballon doré = 2 points.'}</div>`;
  }

  private finish(): void {
    this.destroy();
    const best = Math.max(this.app.tour.contestBest, this.c.score);
    const record = this.c.score > this.app.tour.contestBest;
    this.app.tour.contestBest = best;
    this.app.tour.respect += Math.floor(this.c.score / 2);
    this.app.persist();
    this.hooks.setContest(null);
    this.app.show(
      'contest-result',
      () => `<div class="screen screen--page screen--result won">
        <div class="result__head"><div class="result__verdict">${record ? 'NOUVEAU RECORD' : 'TEMPS ÉCOULÉ'}</div><div class="result__score" data-testid="contest-final">${this.c.score} / ${contestMax()}</div>
        <div class="muted">Record : ${best} · ${this.c.shots.filter((s) => s.make).length} paniers sur ${this.c.shots.length} · +${Math.floor(this.c.score / 2)} respect</div></div>
        <div class="row center"><button class="btn btn--main" data-act="go-contest" data-testid="contest-again">Rejouer</button><button class="btn btn--ghost" data-act="go-title" data-testid="contest-menu">Menu</button></div>
      </div>`,
    );
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.destroyTouch?.();
    this.hud.remove();
    this.app.sound.stopMusic();
  }
}
