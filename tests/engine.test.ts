import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/match/constants';
import { createMatch, simulateToEnd, stepMatch } from '../src/match/engine';
import { scoreBasket, changePossession } from '../src/match/actions';
import type { MatchConfig, MatchState } from '../src/match/types';
import { input, team } from './helpers';

const cfg = (over: Partial<MatchConfig> = {}): MatchConfig => ({ teams: [team('A', 6), team('B', 6)], humanTeam: null, target: 11, winBy2: false, seed: 5, assist: false, ...over });

function untilLive(s: MatchState): void {
  for (let i = 0; i < 200 && s.phase !== 'live'; i++) stepMatch(s, input());
}

describe('mise en place', () => {
  it('trois joueurs par équipe, ballon au meneur au check', () => {
    const s = createMatch(cfg());
    expect(s.players).toHaveLength(6);
    expect(s.phase).toBe('check');
    expect(s.ball.state.kind).toBe('held');
    const holder = s.players[(s.ball.state as { holder: number }).holder]!;
    expect(holder.team).toBe(s.possession);
  });
  it('refuse une équipe incomplète', () => {
    const bad = { ...team('X', 5), players: team('X', 5).players.slice(0, 2) };
    expect(() => createMatch(cfg({ teams: [bad, team('B', 5)] }))).toThrow();
  });
  it('le check dure puis le jeu démarre', () => {
    const s = createMatch(cfg());
    untilLive(s);
    expect(s.phase).toBe('live');
    expect(s.events.some((e) => e.type === 'check')).toBe(true);
  });
});

describe('matchs complets IA contre IA', () => {
  it('est déterministe pour une même graine', () => {
    const a = simulateToEnd(createMatch(cfg({ seed: 99 })));
    const b = simulateToEnd(createMatch(cfg({ seed: 99 })));
    expect(a.score).toEqual(b.score);
    expect(a.clock).toBe(b.clock);
  });
  it.each([1, 2, 3, 4, 5, 6])('graine %i : le match se termine avec un vainqueur au score cible', (seed) => {
    const s = simulateToEnd(createMatch(cfg({ seed, target: 15 })));
    expect(s.phase).toBe('over');
    expect(s.winner).not.toBeNull();
    const w = s.winner!;
    expect(s.score[w]).toBeGreaterThan(s.score[1 - w]!);
    if (!s.suddenDeath) expect(s.score[w]).toBeGreaterThanOrEqual(15);
    const pts = s.players.filter((p) => p.team === w).reduce((a, p) => a + p.stats.pts, 0);
    expect(pts).toBe(s.score[w]);
  });
  it('un crew bien plus fort gagne nettement plus souvent', () => {
    let strong = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = simulateToEnd(createMatch(cfg({ seed, teams: [team('F', 8), team('W', 3)] })));
      if (s.winner === 0) strong++;
    }
    expect(strong).toBeGreaterThanOrEqual(10);
  });
  it('les matchs produisent toute la palette d’actions', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const s = createMatch(cfg({ seed, target: 21, winBy2: true }));
      for (let i = 0; i < 60 * 60 * 10 && s.phase !== 'over'; i++) {
        stepMatch(s, input());
        for (const e of s.events) seen.add(e.type);
        s.events.length = 0;
      }
    }
    for (const t of ['score', 'rim', 'rebound', 'pass', 'catch', 'block', 'steal', 'dunk', 'perfect', 'clear', 'over']) expect(seen, t).toContain(t);
  });
});

describe('règles', () => {
  it('il faut 2 points d’écart à 21 quand la règle est active', () => {
    const s = createMatch(cfg({ target: 21, winBy2: true }));
    s.score = [20, 20];
    scoreBasket(s, 0, 1);
    expect(s.phase).not.toBe('over');
    s.phase = 'live';
    scoreBasket(s, 0, 1);
    expect(s.phase).toBe('over');
    expect(s.winner).toBe(0);
  });
  it('trois paniers d’affilée : le joueur passe en feu', () => {
    const s = createMatch(cfg({ target: 50 }));
    for (let i = 0; i < 3; i++) {
      s.phase = 'live';
      scoreBasket(s, 1, 1);
    }
    expect(s.players[1]!.fireT).toBeGreaterThan(0);
    expect(s.events.some((e) => e.type === 'fire')).toBe(true);
  });
  it('une passe suivie d’un panier crédite une passe décisive', () => {
    const s = createMatch(cfg({ target: 50 }));
    s.lastPass = { from: 0, to: 1, time: s.clock };
    scoreBasket(s, 1, 2);
    expect(s.players[0]!.stats.ast).toBe(1);
    expect(s.players[1]!.stats.longMade).toBe(1);
  });
  it('après une récupération défensive, il faut sortir la balle', () => {
    const s = createMatch(cfg());
    untilLive(s);
    const def = s.players.find((p) => p.team !== s.possession)!;
    def.pos = { x: 0, y: 3 };
    changePossession(s, def, true);
    expect(s.possession).toBe(def.team);
    expect(s.needsClear).toBe(true);
  });
  it('un panier sans être sorti ne compte pas et rend la balle', () => {
    const s = createMatch(cfg({ humanTeam: 0, seed: 11 }));
    untilLive(s);
    const me = s.players[0]!;
    changePossession(s, me, true);
    me.pos = { x: 0, y: 4.5 };
    s.needsClear = true;
    for (const o of s.players) if (o.team === 1) o.pos = { x: 6, y: 12 };
    s.ball.state = { kind: 'shot', flight: { shooter: 0, kind: 'jumper', value: 1, make: true, perfect: false, start: { x: 0, y: 4.5, z: 2.2 }, end: { x: 0, y: 1.2, z: 3.05 }, arc: 1, t: 0, dur: 0.1, prob: 1, illegal: true } };
    for (let i = 0; i < 10; i++) stepMatch(s, input());
    expect(s.score[0]).toBe(0);
    expect(s.possession).toBe(1);
    expect(s.events.some((e) => e.type === 'turnover')).toBe(true);
  });
  it('les 14 secondes écoulées provoquent une perte de balle', () => {
    const s = createMatch(cfg({ humanTeam: 0 }));
    untilLive(s);
    const team0 = s.possession;
    s.shotClock = 0.01;
    const holder = s.players[(s.ball.state as { holder: number }).holder]!;
    s.controlled = holder.idx;
    stepMatch(s, input());
    expect(s.possession).not.toBe(team0);
    expect(s.events.some((e) => e.type === 'buzzer')).toBe(true);
  });
  it('au-delà du temps limite, le prochain panier gagne', () => {
    const s = createMatch(cfg({ target: 99 }));
    untilLive(s);
    s.clock = TUNING.maxMatchSeconds + 1;
    stepMatch(s, input());
    expect(s.suddenDeath).toBe(true);
    simulateToEnd(s);
    expect(s.phase).toBe('over');
  });
});

describe('commandes humaines', () => {
  function humanWithBall(): MatchState {
    const s = createMatch(cfg({ humanTeam: 0, seed: 4 }));
    untilLive(s);
    changePossession(s, s.players[0]!, false);
    s.possession = 0;
    s.needsClear = false;
    s.players[0]!.pos = { x: 0, y: 7.5 };
    for (const o of s.players) if (o.team === 1) o.pos = { x: -6, y: 13 };
    return s;
  }
  it('maintenir le tir arme la jauge, relâcher au bon moment donne un tir parfait', () => {
    const s = humanWithBall();
    const me = s.players[0]!;
    stepMatch(s, input({ shoot: true }));
    expect(me.action).toBe('windup');
    const frames = Math.round((TUNING.meterSweet * TUNING.meterTime) / TUNING.dt) - 1;
    for (let i = 0; i < frames; i++) stepMatch(s, input({ shoot: true }));
    stepMatch(s, input({ shoot: false }));
    expect(s.ball.state.kind === 'shot' || s.events.some((e) => e.type === 'block')).toBe(true);
    expect(s.events.some((e) => e.type === 'perfect')).toBe(true);
  });
  it('le bouton passe envoie le ballon au coéquipier visé', () => {
    const s = humanWithBall();
    stepMatch(s, input({ pass: true, moveX: -1 }));
    expect(s.ball.state.kind).toBe('pass');
    expect(s.players[0]!.stats.ast).toBe(0);
  });
  it('en défense, le bouton changer prend le défenseur le plus proche du ballon', () => {
    const s = createMatch(cfg({ humanTeam: 0, seed: 1 }));
    untilLive(s);
    if (s.possession === 0) {
      changePossession(s, s.players[3]!, true);
    }
    const before = s.controlled;
    stepMatch(s, input({ swap: true }));
    expect(s.controlled).not.toBe(before);
    expect(s.players[s.controlled]!.team).toBe(0);
  });
  it('le turbo accélère puis se vide', () => {
    const s = humanWithBall();
    const me = s.players[0]!;
    for (let i = 0; i < 60; i++) stepMatch(s, input({ moveX: 1, turbo: true }));
    expect(me.turbo).toBeLessThan(0.8);
    expect(Math.abs(me.vel.x)).toBeGreaterThan(TUNING.baseSpeed);
  });
  it('le pilote automatique joue à la place de l’humain', () => {
    const s = createMatch(cfg({ humanTeam: 0, seed: 8 }));
    s.autopilot = true;
    simulateToEnd(s);
    expect(s.phase).toBe('over');
  });
});
