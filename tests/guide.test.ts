import { describe, expect, it } from 'vitest';
import { createMatch, stepMatch } from '../src/match/engine';
import { GUIDE_DONE, guideAdvance, guideStep, guideText, HAND_PATH } from '../src/match/guide';
import type { MatchConfig, MatchEvent, MatchState } from '../src/match/types';
import { MIGRATIONS, decode, encode, migrate, newSave } from '../src/save/save';
import { input, team } from './helpers';

/** Graine paire : le joueur (équipe 0) a la balle au coup d'envoi ; impaire : il défend. */
const cfg = (seed: number, over: Partial<MatchConfig> = {}): MatchConfig => ({ teams: [team('A', 6), team('B', 6)], humanTeam: 0, target: 11, winBy2: false, seed, assist: true, ...over });

function live(seed: number, over: Partial<MatchConfig> = {}): MatchState {
  const s = createMatch(cfg(seed, over));
  for (let i = 0; i < 300 && s.phase !== 'live'; i++) stepMatch(s, input());
  return s;
}

describe('premier geste guidé : quoi désigner', () => {
  it('rien pendant le check, puis « bouger » dès que le jeu démarre, en attaque comme en défense', () => {
    const s = createMatch(cfg(4));
    expect(s.phase).toBe('check');
    expect(guideStep(s, 0)).toBeNull();
    expect(guideStep(live(4), 0)).toBe('bouger');
    expect(guideStep(live(5), 0)).toBe('bouger');
  });
  it('après le déplacement, la main revient seulement quand le joueur tient la balle : « tirer »', () => {
    const attack = live(4);
    expect(attack.possession).toBe(0);
    expect(guideStep(attack, 1)).toBe('tirer');
    const defense = live(5);
    expect(defense.possession).toBe(1);
    expect(guideStep(defense, 1)).toBeNull();
    attack.needsClear = true;
    expect(guideStep(attack, 1)).toBeNull();
  });
  it('jamais une fois fini, ni en démonstration (IA contre IA, pilote automatique)', () => {
    expect(guideStep(live(4), GUIDE_DONE)).toBeNull();
    expect(guideStep(live(4, { humanTeam: null }), 0)).toBeNull();
    const auto = live(4);
    auto.autopilot = true;
    expect(guideStep(auto, 0)).toBeNull();
  });
});

describe('premier geste guidé : avancée', () => {
  it('un vrai déplacement valide « bouger », une pichenette non', () => {
    const s = live(5);
    expect(guideAdvance(s, 0, input({ moveX: 0.1 }), [])).toBe(0);
    expect(guideAdvance(s, 0, input({ moveX: 0.6, moveY: -0.4 }), [])).toBe(1);
    expect(guideAdvance(s, 1, input({ moveX: 1 }), [])).toBe(1);
  });
  it('le premier tir du joueur termine le guidage, celui d’un adversaire non', () => {
    const s = live(4);
    let events: MatchEvent[] = [];
    for (let i = 0; i < 30 && !events.some((e) => e.type === 'shot'); i++) {
      stepMatch(s, input({ shoot: true }));
      events = s.events.splice(0);
    }
    expect(events.some((e) => e.type === 'shot' && e.player === s.controlled)).toBe(true);
    expect(guideAdvance(s, 1, input(), events)).toBe(GUIDE_DONE);
    expect(guideAdvance(s, 0, input(), events)).toBe(GUIDE_DONE);
    expect(guideAdvance(s, 1, input(), [{ type: 'shot', team: 1, player: 3 }])).toBe(1);
    expect(guideAdvance(s, GUIDE_DONE, input({ moveX: 1 }), events)).toBe(GUIDE_DONE);
  });
  it('consignes en français, au doigt et au clavier ; main dessinée dans sa boîte', () => {
    expect(guideText('bouger', true)).toBe('Glissez le pouce pour bouger');
    expect(guideText('tirer', false)).toContain('K');
    expect(HAND_PATH.startsWith('M')).toBe(true);
  });
});

describe('sauvegarde du guidage', () => {
  it('nouvelle partie : guidage à faire ; gardé à l’aller-retour', () => {
    const s = newSave();
    expect(s.guide).toBe(0);
    s.guide = 1;
    expect(decode(encode(s)).guide).toBe(1);
  });
  it('migration v2 → v3 : qui a déjà joué ne revoit pas la main, un nouveau joueur si', () => {
    const v2 = { version: 2, createdAt: 1, updatedAt: 1, playTime: 5, tour: newSave().tour } as Record<string, unknown>;
    expect(MIGRATIONS[2]!(v2).guide).toBe(0);
    const played = { ...v2, tour: { ...newSave().tour, stats: { ...newSave().tour.stats, matches: 3 } } };
    const out = migrate(JSON.parse(JSON.stringify(played)));
    expect(out.version).toBe(3);
    expect(out.guide).toBe(GUIDE_DONE);
  });
  it('une valeur abîmée ne remontre pas la main', () => {
    const s = { ...newSave(), guide: 'n’importe quoi' } as unknown as Record<string, unknown>;
    expect(migrate(s).guide).toBe(GUIDE_DONE);
  });
});
