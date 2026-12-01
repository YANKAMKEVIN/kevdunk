import { clamp } from '../core/vec';
import { RATING_KEYS, type MatchConfig, type PlayerDef, type PlayerStats, type RatingKey, type Ratings, type TeamDef } from '../match/types';
import { PLAYER_COLORS, STARTERS, VENUES, playerById, venueById, type Challenge, type Venue } from './crews';

export const MAX_ROSTER = 6;
export const MAX_RATING = 10;

export interface OwnedPlayer {
  id: string;
  /** Points gagnés à l'entraînement, par caractéristique. */
  upgrades: Partial<Record<RatingKey, number>>;
}

export interface VenueProgress {
  wins: number;
  losses: number;
  stars: [boolean, boolean, boolean];
  bestMargin: number;
  recruited: boolean;
}

export interface CareerStats {
  matches: number;
  wins: number;
  points: number;
  dunks: number;
  longs: number;
  perfect: number;
  blocks: number;
  steals: number;
}

export interface TourState {
  season: number;
  respect: number;
  roster: OwnedPlayer[];
  lineup: string[];
  venues: Record<string, VenueProgress>;
  crowns: number;
  stats: CareerStats;
  achievements: string[];
  contestBest: number;
}

export interface MatchSummary {
  won: boolean;
  my: number;
  opp: number;
  team: PlayerStats;
  /** Joueur du match côté joueur (id). */
  mvp: string;
}

export interface Reward {
  respect: number;
  newStars: number[];
  firstWin: boolean;
  canRecruit: boolean;
  crowned: boolean;
}

const freshVenue = (): VenueProgress => ({ wins: 0, losses: 0, stars: [false, false, false], bestMargin: 0, recruited: false });

export function newTour(): TourState {
  return {
    season: 1,
    respect: 120,
    roster: STARTERS.map((p) => ({ id: p.id, upgrades: {} })),
    lineup: STARTERS.map((p) => p.id),
    venues: Object.fromEntries(VENUES.map((v) => [v.id, freshVenue()])),
    crowns: 0,
    stats: { matches: 0, wins: 0, points: 0, dunks: 0, longs: 0, perfect: 0, blocks: 0, steals: 0 },
    achievements: [],
    contestBest: 0,
  };
}

export const progressOf = (t: TourState, id: string): VenueProgress => (t.venues[id] ??= freshVenue());

export function isUnlocked(t: TourState, index: number): boolean {
  if (index <= 0) return true;
  const prev = VENUES[index - 1];
  return !!prev && progressOf(t, prev.id).wins > 0;
}

/** Prochain toit à défier depuis l'accueil : le premier ouvert et pas encore battu (null si tout est battu). */
export function nextVenue(t: TourState): Venue | null {
  const i = VENUES.findIndex((v, k) => isUnlocked(t, k) && progressOf(t, v.id).wins === 0);
  return i >= 0 ? VENUES[i]! : null;
}

export function effectiveRatings(o: OwnedPlayer): Ratings {
  const base = playerById(o.id)?.ratings;
  if (!base) throw new Error(`joueur inconnu : ${o.id}`);
  const out = { ...base };
  for (const k of RATING_KEYS) out[k] = clamp(base[k] + (o.upgrades[k] ?? 0), 1, MAX_RATING);
  return out;
}

export function ownedDef(o: OwnedPlayer): PlayerDef {
  const base = playerById(o.id);
  if (!base) throw new Error(`joueur inconnu : ${o.id}`);
  return { ...base, ratings: effectiveRatings(o) };
}

export const overall = (r: Ratings): number => Math.round((RATING_KEYS.reduce((a, k) => a + r[k], 0) / RATING_KEYS.length) * 10) / 10;

export function myTeam(t: TourState): TeamDef {
  const players = t.lineup.map((id) => t.roster.find((o) => o.id === id)).filter((o): o is OwnedPlayer => !!o).map(ownedDef);
  return { id: 'joueur', name: 'Les Toits Brûlants', colors: PLAYER_COLORS, players, ai: 8 };
}

/** Crew adverse : plus fort à chaque nouvelle saison. */
export function crewTeam(v: Venue, season: number): TeamDef {
  const bonus = (season - 1) * 1.2;
  const players = v.roster.map((p) => {
    const ratings = { ...p.ratings };
    for (const k of RATING_KEYS) ratings[k] = clamp(Math.round(p.ratings[k] + bonus), 1, MAX_RATING);
    return { ...p, ratings };
  });
  return { id: v.id, name: v.crew, colors: v.colors, players, ai: clamp(v.level + (season - 1), 1, 10) };
}

export function matchConfig(t: TourState, v: Venue, seed: number, assist: boolean): MatchConfig {
  return { teams: [myTeam(t), crewTeam(v, t.season)], humanTeam: 0, target: v.target, winBy2: v.target >= 21, seed, assist };
}

export function challengeMet(c: Challenge, s: MatchSummary): boolean {
  if (!s.won && c.kind !== 'perfect' && c.kind !== 'longs' && c.kind !== 'dunks' && c.kind !== 'blocks' && c.kind !== 'steals') return false;
  switch (c.kind) {
    case 'win':
      return s.won;
    case 'margin':
      return s.won && s.my - s.opp >= c.value;
    case 'shutout':
      return s.won && s.opp <= c.value;
    case 'longs':
      return s.won && s.team.longMade >= c.value;
    case 'dunks':
      return s.won && s.team.dunks >= c.value;
    case 'blocks':
      return s.won && s.team.blk >= c.value;
    case 'steals':
      return s.won && s.team.stl >= c.value;
    case 'perfect':
      return s.won && s.team.perfect >= c.value;
  }
}

export const winRespect = (v: Venue, season: number): number => 60 + v.level * 15 + (season - 1) * 30;
export const STAR_RESPECT = 30;

/** Applique le résultat d'un match de tournée et renvoie les gains. */
export function applyResult(t: TourState, venueId: string, s: MatchSummary): Reward {
  const v = venueById(venueId);
  if (!v) throw new Error(`toit inconnu : ${venueId}`);
  const prog = progressOf(t, venueId);
  const firstWin = s.won && prog.wins === 0;
  let respect = s.won ? winRespect(v, t.season) : 30 + s.my * 3;
  if (s.won && !firstWin) respect = Math.round(respect * 0.5);
  const newStars: number[] = [];
  v.challenges.forEach((c, i) => {
    if (!prog.stars[i] && challengeMet(c, s)) {
      prog.stars[i] = true;
      newStars.push(i);
      respect += STAR_RESPECT;
    }
  });
  if (s.won) {
    prog.wins++;
    prog.bestMargin = Math.max(prog.bestMargin, s.my - s.opp);
  } else prog.losses++;
  const crowned = s.won && venueId === 'sommet' && firstWin;
  if (crowned) {
    t.crowns++;
    respect += 150;
  }
  t.respect += respect;
  const st = t.stats;
  st.matches++;
  if (s.won) st.wins++;
  st.points += s.my;
  st.dunks += s.team.dunks;
  st.longs += s.team.longMade;
  st.perfect += s.team.perfect;
  st.blocks += s.team.blk;
  st.steals += s.team.stl;
  return { respect, newStars, firstWin, canRecruit: s.won && !prog.recruited, crowned };
}

/** Coût d'entraînement pour passer une caractéristique de `value` à `value + 1`. */
export const trainCost = (value: number): number => Math.round(10 + value * value * 1.2);

export function train(t: TourState, playerId: string, key: RatingKey): boolean {
  const o = t.roster.find((p) => p.id === playerId);
  if (!o) return false;
  const cur = effectiveRatings(o)[key];
  if (cur >= MAX_RATING) return false;
  const cost = trainCost(cur);
  if (t.respect < cost) return false;
  t.respect -= cost;
  o.upgrades[key] = (o.upgrades[key] ?? 0) + 1;
  return true;
}

/** Recrute un joueur du crew battu. `release` libère une place si l'effectif est plein. */
export function recruit(t: TourState, venueId: string, playerId: string, release?: string): boolean {
  const v = venueById(venueId);
  const prog = progressOf(t, venueId);
  if (!v || prog.wins === 0 || prog.recruited) return false;
  if (!v.roster.some((p) => p.id === playerId) || t.roster.some((o) => o.id === playerId)) return false;
  if (t.roster.length >= MAX_ROSTER) {
    if (!release || !t.roster.some((o) => o.id === release)) return false;
    t.roster = t.roster.filter((o) => o.id !== release);
    t.lineup = t.lineup.filter((id) => id !== release);
  }
  t.roster.push({ id: playerId, upgrades: {} });
  if (t.lineup.length < 3) t.lineup.push(playerId);
  prog.recruited = true;
  return true;
}

/** Choisit les trois titulaires. */
export function setLineup(t: TourState, ids: readonly string[]): boolean {
  const unique = [...new Set(ids)];
  if (unique.length !== 3 || !unique.every((id) => t.roster.some((o) => o.id === id))) return false;
  t.lineup = unique;
  return true;
}

export const canStartNewSeason = (t: TourState): boolean => progressOf(t, 'sommet').wins > 0;

/** Nouvelle saison : crews plus forts, progression des toits remise à zéro. */
export function startNewSeason(t: TourState): boolean {
  if (!canStartNewSeason(t)) return false;
  t.season++;
  t.venues = Object.fromEntries(VENUES.map((v) => [v.id, freshVenue()]));
  return true;
}

export function totalStars(t: TourState): number {
  return Object.values(t.venues).reduce((a, p) => a + p.stars.filter(Boolean).length, 0);
}

/** Additionne les statistiques des joueurs d'une équipe. */
export function sumStats(list: readonly PlayerStats[]): PlayerStats {
  const out: PlayerStats = { pts: 0, fga: 0, fgm: 0, reb: 0, ast: 0, stl: 0, blk: 0, dunks: 0, longMade: 0, perfect: 0 };
  for (const s of list) for (const k of Object.keys(out) as (keyof PlayerStats)[]) out[k] += s[k];
  return out;
}
