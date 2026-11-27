import type { MatchState, Side } from '../match/types';
import { sumStats, type MatchSummary } from './tour';

/** Résumé d'un match terminé, du point de vue de l'équipe `side`. */
export function summarize(s: MatchState, side: Side): MatchSummary {
  const mine = s.players.filter((p) => p.team === side);
  const team = sumStats(mine.map((p) => p.stats));
  const score = (p: (typeof mine)[number]): number => p.stats.pts * 2 + p.stats.reb + p.stats.ast * 1.5 + p.stats.stl * 2 + p.stats.blk * 2;
  const mvp = mine.reduce((a, p) => (score(p) > score(a) ? p : a), mine[0]!);
  return { won: s.winner === side, my: s.score[side], opp: s.score[1 - side]!, team, mvp: mvp.def.id };
}
