import { COURT, TUNING } from './constants';
import type { Brain, MPlayer, MatchConfig, MatchState, PlayerStats, Side } from './types';

export const emptyStats = (): PlayerStats => ({ pts: 0, fga: 0, fgm: 0, reb: 0, ast: 0, stl: 0, blk: 0, dunks: 0, longMade: 0, perfect: 0 });

const newBrain = (): Brain => ({
  decideT: 0,
  target: { x: 0, y: 6 },
  turbo: false,
  wantShoot: false,
  passTo: -1,
  wantSteal: false,
  wantJump: false,
  holdT: 0,
  releaseAt: TUNING.meterSweet,
  spot: -1,
  cutT: 0,
});

/** Emplacements offensifs au moment du check : meneur, aile, corner/poste. */
const OFFENSE_SPOTS = [
  { x: 0, y: COURT.checkPoint.y },
  { x: -4.6, y: 6.4 },
  { x: 5.4, y: 2.4 },
];

export function createMatch(cfg: MatchConfig): MatchState {
  const players: MPlayer[] = [];
  for (const team of [0, 1] as const) {
    cfg.teams[team].players.slice(0, 3).forEach((def) => {
      players.push({
        idx: players.length,
        team,
        def,
        pos: { x: 0, y: 7 },
        vel: { x: 0, y: 0 },
        z: 0,
        vz: 0,
        facing: -Math.PI / 2,
        action: 'idle',
        actionT: 0,
        meter: -1,
        turbo: 1,
        stealCd: 0,
        streak: 0,
        fireT: 0,
        stats: emptyStats(),
      });
    });
  }
  if (players.length !== 6) throw new Error('il faut 3 joueurs par équipe');
  const s: MatchState = {
    cfg,
    players,
    ball: { pos: { x: 0, y: COURT.checkPoint.y }, z: 1, state: { kind: 'held', holder: 0 }, bounce: 0 },
    score: [0, 0],
    possession: 0,
    needsClear: false,
    shotClock: TUNING.shotClock,
    clock: 0,
    phase: 'check',
    phaseT: TUNING.checkPause,
    controlled: cfg.humanTeam === null ? -1 : cfg.humanTeam * 3,
    events: [],
    rngState: cfg.seed >>> 0 || 1,
    lastPass: null,
    suddenDeath: false,
    winner: null,
    brains: players.map(newBrain),
    prevShoot: false,
    tick: 0,
    maxLead: [0, 0],
    autopilot: false,
  };
  setupCheck(s, (cfg.seed & 1) as Side, true);
  return s;
}

export const teamPlayers = (s: MatchState, team: Side): MPlayer[] => s.players.filter((p) => p.team === team);

/** Remise en jeu : l'équipe `team` récupère la balle en haut de la raquette. */
export function setupCheck(s: MatchState, team: Side, teleport: boolean): void {
  s.possession = team;
  s.needsClear = false;
  s.shotClock = TUNING.shotClock;
  s.phase = 'check';
  s.phaseT = TUNING.checkPause;
  s.lastPass = null;
  const off = teamPlayers(s, team);
  const def = teamPlayers(s, (1 - team) as Side);
  off.forEach((p, i) => {
    const spot = OFFENSE_SPOTS[i] as { x: number; y: number };
    const b = s.brains[p.idx] as Brain;
    b.target = { ...spot };
    b.spot = -1;
    if (teleport) p.pos = { ...spot };
  });
  def.forEach((p, i) => {
    const spot = OFFENSE_SPOTS[i] as { x: number; y: number };
    const tx = spot.x * 0.82;
    const ty = spot.y - 1.3;
    (s.brains[p.idx] as Brain).target = { x: tx, y: ty };
    if (teleport) p.pos = { x: tx, y: ty };
  });
  for (const p of s.players) {
    p.action = 'idle';
    p.meter = -1;
    p.z = 0;
    p.vz = 0;
    p.vel = { x: 0, y: 0 };
  }
  const handler = off[0] as MPlayer;
  s.ball.state = { kind: 'held', holder: handler.idx };
  if (s.cfg.humanTeam !== null) {
    s.controlled = s.cfg.humanTeam === team ? handler.idx : (def[0] as MPlayer).idx;
  }
}
