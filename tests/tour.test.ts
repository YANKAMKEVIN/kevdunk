import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, unlockAchievements } from '../src/tour/achievements';
import { ALL_PLAYERS, STARTERS, VENUES, venueById } from '../src/tour/crews';
import { MAX_ROSTER, winRespect, applyResult, canStartNewSeason, challengeMet, crewTeam, effectiveRatings, isUnlocked, matchConfig, myTeam, newTour, recruit, setLineup, startNewSeason, totalStars, train, trainCost, type MatchSummary } from '../src/tour/tour';

const win = (my: number, opp: number, over: Partial<MatchSummary['team']> = {}): MatchSummary => ({
  won: my > opp,
  my,
  opp,
  team: { pts: my, fga: 20, fgm: 10, reb: 5, ast: 3, stl: 0, blk: 0, dunks: 0, longMade: 0, perfect: 0, ...over },
  mvp: 'kev',
});

const winRespectOf = (id: string): number => winRespect(venueById(id)!, 1);

describe('données', () => {
  it('8 toits, 3 joueurs par crew, identifiants uniques, caractéristiques valides', () => {
    expect(VENUES).toHaveLength(8);
    const ids = ALL_PLAYERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of VENUES) {
      expect(v.roster).toHaveLength(3);
      expect(v.challenges).toHaveLength(3);
      expect(v.challenges[0]!.kind).toBe('win');
    }
    for (const p of ALL_PLAYERS) {
      for (const r of Object.values(p.ratings)) {
        expect(r).toBeGreaterThanOrEqual(1);
        expect(r).toBeLessThanOrEqual(10);
      }
    }
  });
  it('la difficulté des crews monte toit après toit', () => {
    for (let i = 1; i < VENUES.length; i++) expect(VENUES[i]!.level).toBeGreaterThan(VENUES[i - 1]!.level);
  });
});

describe('tournée', () => {
  it('commence avec 3 joueurs, seul le premier toit ouvert', () => {
    const t = newTour();
    expect(t.roster.map((o) => o.id)).toEqual(STARTERS.map((p) => p.id));
    expect(isUnlocked(t, 0)).toBe(true);
    expect(isUnlocked(t, 1)).toBe(false);
    expect(myTeam(t).players).toHaveLength(3);
  });
  it('une victoire ouvre le toit suivant et rapporte du respect et des étoiles', () => {
    const t = newTour();
    const before = t.respect;
    const r = applyResult(t, 'garage', win(11, 5, { dunks: 2 }));
    expect(r.firstWin).toBe(true);
    expect(r.newStars.sort()).toEqual([0, 1, 2]);
    expect(t.respect).toBe(before + r.respect);
    expect(isUnlocked(t, 1)).toBe(true);
    expect(totalStars(t)).toBe(3);
    const again = applyResult(t, 'garage', win(11, 9));
    expect(again.newStars).toEqual([]);
    expect(again.respect).toBeLessThan(r.respect);
  });
  it('une défaite rapporte peu et n’ouvre rien', () => {
    const t = newTour();
    const r = applyResult(t, 'garage', win(4, 11));
    expect(r.respect).toBeLessThan(winRespectOf('garage'));
    expect(isUnlocked(t, 1)).toBe(false);
    expect(t.venues['garage']!.losses).toBe(1);
  });
  it('les objectifs exigent la victoire', () => {
    const c = VENUES[0]!.challenges[2]!;
    expect(challengeMet(c, win(11, 3, { dunks: 3 }))).toBe(true);
    expect(challengeMet(c, win(3, 11, { dunks: 3 }))).toBe(false);
  });
  it('entraîner coûte du respect et augmente la caractéristique, plafonnée à 10', () => {
    const t = newTour();
    t.respect = 10000;
    const before = effectiveRatings(t.roster[0]!).shot;
    expect(train(t, 'kev', 'shot')).toBe(true);
    expect(effectiveRatings(t.roster[0]!).shot).toBe(before + 1);
    expect(t.respect).toBe(10000 - trainCost(before));
    for (let i = 0; i < 20; i++) train(t, 'kev', 'shot');
    expect(effectiveRatings(t.roster[0]!).shot).toBe(10);
    expect(train(t, 'kev', 'shot')).toBe(false);
    t.respect = 0;
    expect(train(t, 'kev', 'long')).toBe(false);
    expect(trainCost(8)).toBeGreaterThan(trainCost(4));
  });
  it('recrutement : seulement après une victoire, une fois par toit, libération si effectif plein', () => {
    const t = newTour();
    expect(recruit(t, 'garage', 'clef')).toBe(false);
    applyResult(t, 'garage', win(11, 2));
    expect(recruit(t, 'garage', 'pneu')).toBe(true);
    expect(recruit(t, 'garage', 'jante')).toBe(false);
    expect(t.roster).toHaveLength(4);
    for (const v of ['laverie', 'marche']) {
      applyResult(t, v, win(11, 2));
      expect(recruit(t, v, venueById(v)!.roster[0]!.id)).toBe(true);
    }
    expect(t.roster).toHaveLength(MAX_ROSTER);
    applyResult(t, 'chateau', win(15, 2));
    expect(recruit(t, 'chateau', 'vanne')).toBe(false);
    expect(recruit(t, 'chateau', 'vanne', 'lina')).toBe(true);
    expect(t.roster.some((o) => o.id === 'lina')).toBe(false);
    expect(t.lineup).not.toContain('lina');
  });
  it('choix des titulaires', () => {
    const t = newTour();
    expect(setLineup(t, ['kev', 'kev', 'lina'])).toBe(false);
    expect(setLineup(t, ['kev', 'lina', 'inconnu'])).toBe(false);
    expect(setLineup(t, ['bastos', 'kev', 'lina'])).toBe(true);
    expect(t.lineup[0]).toBe('bastos');
  });
  it('la couronne ouvre une nouvelle saison avec des crews plus forts', () => {
    const t = newTour();
    expect(canStartNewSeason(t)).toBe(false);
    const r = applyResult(t, 'sommet', win(21, 10));
    expect(r.crowned).toBe(true);
    expect(t.crowns).toBe(1);
    const lvl1 = crewTeam(VENUES[0]!, 1);
    expect(startNewSeason(t)).toBe(true);
    expect(t.season).toBe(2);
    expect(isUnlocked(t, 1)).toBe(false);
    const lvl2 = crewTeam(VENUES[0]!, 2);
    expect(lvl2.ai).toBeGreaterThan(lvl1.ai);
    expect(lvl2.players[0]!.ratings.shot).toBeGreaterThan(lvl1.players[0]!.ratings.shot);
  });
  it('configuration de match : humain en équipe 0, 2 d’écart à 21', () => {
    const t = newTour();
    const c = matchConfig(t, VENUES[7]!, 3, true);
    expect(c.humanTeam).toBe(0);
    expect(c.target).toBe(21);
    expect(c.winBy2).toBe(true);
    expect(matchConfig(t, VENUES[0]!, 3, true).winBy2).toBe(false);
  });
});

describe('succès', () => {
  it('se débloquent une seule fois', () => {
    const t = newTour();
    expect(unlockAchievements(t)).toEqual([]);
    applyResult(t, 'garage', win(11, 2));
    expect(unlockAchievements(t).map((a) => a.id)).toContain('premier');
    expect(unlockAchievements(t)).toEqual([]);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(12);
  });
});
