import { describe, expect, it } from 'vitest';
import { createMatch, simulateToEnd } from '../src/match/engine';
import { RATING_KEYS } from '../src/match/types';
import { SaveStore, memoryStorage, newSave } from '../src/save/save';
import { unlockAchievements } from '../src/tour/achievements';
import { VENUES } from '../src/tour/crews';
import { summarize } from '../src/tour/summary';
import { applyResult, effectiveRatings, isUnlocked, matchConfig, overall, ownedDef, recruit, setLineup, startNewSeason, totalStars, train, trainCost, type TourState } from '../src/tour/tour';

/** Dépense le respect sur la caractéristique la plus faible des titulaires. */
function spend(t: TourState): void {
  for (let guard = 0; guard < 200; guard++) {
    let best: { id: string; k: (typeof RATING_KEYS)[number]; v: number } | null = null;
    for (const id of t.lineup) {
      const o = t.roster.find((x) => x.id === id)!;
      const r = effectiveRatings(o);
      for (const k of RATING_KEYS) if (r[k] < 10 && (!best || r[k] < best.v)) best = { id, k, v: r[k] };
    }
    if (!best || t.respect < trainCost(best.v) || !train(t, best.id, best.k)) return;
  }
}

/** Titulaires = les trois meilleurs joueurs de l'effectif. */
function bestLineup(t: TourState): void {
  const sorted = [...t.roster].sort((a, b) => overall(ownedDef(b).ratings) - overall(ownedDef(a).ratings));
  setLineup(t, sorted.slice(0, 3).map((o) => o.id));
}

describe('parcours complet simulé', () => {
  it('du premier toit à la couronne, puis une deuxième saison, avec sauvegarde à chaque match', () => {
    const store = new SaveStore(memoryStorage());
    const save = newSave();
    const t = save.tour;
    let seed = 1;
    let matches = 0;
    for (const v of VENUES) {
      let won = false;
      for (let attempt = 0; attempt < 40 && !won; attempt++) {
        expect(isUnlocked(t, VENUES.indexOf(v))).toBe(true);
        const s = createMatch(matchConfig(t, v, seed++, false));
        s.autopilot = true;
        simulateToEnd(s);
        expect(s.phase).toBe('over');
        const sum = summarize(s, 0);
        const r = applyResult(t, v.id, sum);
        matches++;
        won = sum.won;
        if (r.canRecruit) {
          const pick = [...v.roster].sort((a, b) => overall(b.ratings) - overall(a.ratings))[0]!;
          const weakest = [...t.roster].sort((a, b) => overall(ownedDef(a).ratings) - overall(ownedDef(b).ratings))[0]!;
          recruit(t, v.id, pick.id, t.roster.length >= 6 ? weakest.id : undefined);
        }
        bestLineup(t);
        spend(t);
        unlockAchievements(t);
        expect(store.write(save)).toBe(true);
        expect(store.read().data?.tour.stats.matches).toBe(t.stats.matches);
      }
      expect(won, `bloqué au toit ${v.name}`).toBe(true);
    }
    expect(t.crowns).toBe(1);
    expect(t.achievements).toContain('couronne');
    expect(totalStars(t)).toBeGreaterThanOrEqual(8);
    expect(startNewSeason(t)).toBe(true);
    expect(t.season).toBe(2);
    const reread = store.read().data!;
    expect(reread.tour.crowns).toBe(1);
    expect(matches).toBeGreaterThanOrEqual(8);
  }, 120_000);
});
