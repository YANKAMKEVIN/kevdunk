import type { V2 } from '../core/vec';

/** Caractéristiques d'un joueur, de 1 à 10. */
export interface Ratings {
  speed: number;
  /** Tir à mi-distance et en course (paniers à 1 point). */
  shot: number;
  /** Tir lointain, au-delà de l'arc (paniers à 2 points). */
  long: number;
  dunk: number;
  defense: number;
  handle: number;
  pass: number;
  rebound: number;
}

export type RatingKey = keyof Ratings;
export const RATING_KEYS: readonly RatingKey[] = ['speed', 'shot', 'long', 'dunk', 'defense', 'handle', 'pass', 'rebound'];

export type HairStyle = 'ras' | 'tresses' | 'afro' | 'chignon' | 'crete' | 'boucles' | 'chauve' | 'queue';

export interface Look {
  skin: string;
  hair: HairStyle;
  hairColor: string;
  /** Taille en mètres (1,70 – 2,10). */
  height: number;
  headband: boolean;
  /** Couleur des chaussures. */
  shoes: string;
}

export interface PlayerDef {
  id: string;
  name: string;
  nick: string;
  number: number;
  ratings: Ratings;
  look: Look;
}

export interface TeamColors {
  primary: string;
  secondary: string;
  accent: string;
}

export interface TeamDef {
  id: string;
  name: string;
  colors: TeamColors;
  players: readonly PlayerDef[];
  /** Niveau de l'IA (1 – 10) : réactivité, timing des tirs, agressivité. */
  ai: number;
}

export type Side = 0 | 1;

export type Action = 'idle' | 'run' | 'windup' | 'dunk' | 'jump' | 'steal' | 'stunned' | 'celebrate' | 'sulk';

export interface PlayerStats {
  pts: number;
  fga: number;
  fgm: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  dunks: number;
  longMade: number;
  perfect: number;
}

export interface MPlayer {
  idx: number;
  team: Side;
  def: PlayerDef;
  pos: V2;
  vel: V2;
  z: number;
  vz: number;
  facing: number;
  action: Action;
  actionT: number;
  /** Jauge de tir en cours (0 → 1), -1 si aucun tir armé. */
  meter: number;
  turbo: number;
  stealCd: number;
  streak: number;
  fireT: number;
  stats: PlayerStats;
}

export type ShotKind = 'dunk' | 'layup' | 'jumper' | 'long';

export interface ShotFlight {
  shooter: number;
  kind: ShotKind;
  value: 1 | 2;
  make: boolean;
  perfect: boolean;
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
  arc: number;
  t: number;
  dur: number;
  prob: number;
  /** Le tireur n'était pas sorti de l'arc : le panier ne compte pas. */
  illegal: boolean;
}

export type BallState =
  | { kind: 'held'; holder: number }
  | { kind: 'pass'; from: number; to: number; t: number; dur: number; start: V2; end: V2; tested: number[] }
  | { kind: 'shot'; flight: ShotFlight }
  | { kind: 'loose'; vel: V2; vz: number; lastTeam: Side; age: number }
  | { kind: 'net'; t: number };

export interface Ball {
  pos: V2;
  z: number;
  state: BallState;
  /** Phase du dribble, pour l'animation. */
  bounce: number;
}

export type Phase = 'check' | 'live' | 'scored' | 'over';

export type EventType =
  | 'score'
  | 'miss'
  | 'rim'
  | 'block'
  | 'steal'
  | 'pass'
  | 'catch'
  | 'rebound'
  | 'fire'
  | 'turnover'
  | 'check'
  | 'shot'
  | 'dunk'
  | 'perfect'
  | 'clear'
  | 'buzzer'
  | 'over'
  | 'bounce';

export interface MatchEvent {
  type: EventType;
  team?: Side;
  player?: number;
  value?: number;
  text?: string;
}

export interface MatchConfig {
  teams: readonly [TeamDef, TeamDef];
  /** Équipe dirigée par le joueur humain, ou null (IA contre IA). */
  humanTeam: Side | null;
  target: number;
  winBy2: boolean;
  seed: number;
  /** Assistance : fenêtre parfaite élargie, passes guidées. */
  assist: boolean;
}

export interface Input {
  moveX: number;
  moveY: number;
  turbo: boolean;
  /** Bouton tir/contre maintenu. */
  shoot: boolean;
  /** Front montant du bouton passe/vol. */
  pass: boolean;
  /** Front montant du bouton changement de joueur. */
  swap: boolean;
}

export const NO_INPUT: Input = { moveX: 0, moveY: 0, turbo: false, shoot: false, pass: false, swap: false };

export interface MatchState {
  cfg: MatchConfig;
  players: MPlayer[];
  ball: Ball;
  score: [number, number];
  possession: Side;
  needsClear: boolean;
  shotClock: number;
  clock: number;
  phase: Phase;
  phaseT: number;
  /** Joueur contrôlé par l'humain (index), -1 si aucun. */
  controlled: number;
  events: MatchEvent[];
  rngState: number;
  /** Dernière passe : pour créditer les passes décisives. */
  lastPass: { from: number; to: number; time: number } | null;
  /** Panier en or : prochain panier gagnant après le temps limite. */
  suddenDeath: boolean;
  winner: Side | null;
  /** Mémoire de l'IA par joueur. */
  brains: Brain[];
  prevShoot: boolean;
  tick: number;
  /** Plus grand écart (pour les objectifs). */
  maxLead: [number, number];
  /** Pilote automatique : l'IA joue aussi pour l'humain (démo, tests). */
  autopilot: boolean;
}

export interface Brain {
  decideT: number;
  target: V2;
  turbo: boolean;
  wantShoot: boolean;
  passTo: number;
  wantSteal: boolean;
  wantJump: boolean;
  holdT: number;
  releaseAt: number;
  spot: number;
  cutT: number;
}
