import { describe, expect, it } from 'vitest';
import { MIGRATIONS, SAVE_VERSION, SaveStore, checksum, decode, defaultSettings, encode, memoryStorage, migrate, newSave, repair } from '../src/save/save';
import { applyResult } from '../src/tour/tour';

describe('sauvegarde', () => {
  it('aller-retour encode/decode identique', () => {
    const s = newSave();
    s.tour.respect = 321;
    const back = decode(encode(s));
    expect(back.tour.respect).toBe(321);
    expect(back.version).toBe(SAVE_VERSION);
  });
  it('une somme de contrôle fausse est refusée', () => {
    const text = encode(newSave());
    const env = JSON.parse(text);
    env.data = env.data.replace('"respect":120', '"respect":99999');
    expect(() => decode(JSON.stringify(env))).toThrow(/contrôle/);
  });
  it('la copie de secours est restaurée si la principale est corrompue', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const s = newSave();
    s.tour.respect = 100;
    store.write(s);
    s.tour.respect = 200;
    store.write(s);
    kv.setItem('kevdunk.save', '{cassé');
    const r = store.read();
    expect(r.restored).toBe(true);
    expect(r.data?.tour.respect).toBe(100);
  });
  it('sans copie lisible : erreur signalée, pas de plantage', () => {
    const kv = memoryStorage();
    kv.setItem('kevdunk.save', 'n’importe quoi');
    const r = new SaveStore(kv).read();
    expect(r.data).toBeNull();
    expect(r.error).toBeTruthy();
  });
  it('migration v1 → v2 : « rep » devient « respect », champs ajoutés', () => {
    const v1 = { version: 1, createdAt: 1, updatedAt: 1, playTime: 5, tour: { ...newSave().tour, rep: 77, respect: undefined, achievements: undefined, contestBest: undefined } };
    expect(MIGRATIONS[1]!(JSON.parse(JSON.stringify(v1))).version).toBe(2);
    const out = migrate(JSON.parse(JSON.stringify(v1)));
    expect(out.version).toBe(SAVE_VERSION);
    expect(out.tour.respect).toBe(77);
    expect(out.tour.achievements).toEqual([]);
    expect(out.tour.contestBest).toBe(0);
    expect('rep' in out.tour).toBe(false);
  });
  it('une sauvegarde d’une version future est refusée', () => {
    expect(() => migrate({ ...newSave(), version: SAVE_VERSION + 1 } as unknown as Record<string, unknown>)).toThrow(/récente/);
  });
  it('la réparation retire les joueurs inconnus et complète les titulaires', () => {
    const t = newSave().tour;
    const broken = { ...t, roster: [...t.roster, { id: 'fantome', upgrades: {} }], lineup: ['fantome', 'kev'], venues: { garage: { wins: 'x' } } };
    const fixed = repair(broken);
    expect(fixed.roster.some((o) => o.id === 'fantome')).toBe(false);
    expect(fixed.lineup).toHaveLength(3);
    expect(fixed.venues['laverie']).toBeTruthy();
    expect(() => repair({ roster: [] })).toThrow();
    expect(() => repair(null)).toThrow();
  });
  it('export puis import entre appareils', () => {
    const a = new SaveStore(memoryStorage());
    const s = newSave();
    applyResult(s.tour, 'garage', { won: true, my: 11, opp: 3, team: { pts: 11, fga: 1, fgm: 1, reb: 0, ast: 0, stl: 0, blk: 0, dunks: 0, longMade: 0, perfect: 0 }, mvp: 'kev' });
    a.write(s);
    const b = new SaveStore(memoryStorage());
    expect(b.importText(a.exportText()!).ok).toBe(true);
    expect(b.read().data?.tour.venues['garage']?.wins).toBe(1);
    expect(b.importText('pas une sauvegarde').ok).toBe(false);
  });
  it('réglages : valeurs par défaut et fusion', () => {
    const kv = memoryStorage();
    const st = new SaveStore(kv);
    expect(st.loadSettings()).toEqual(defaultSettings());
    st.saveSettings({ ...defaultSettings(), music: 0.1 });
    expect(st.loadSettings().music).toBe(0.1);
    kv.setItem('kevdunk.settings', '{');
    expect(st.loadSettings()).toEqual(defaultSettings());
  });
  it('checksum stable', () => {
    expect(checksum('abc')).toBe(checksum('abc'));
    expect(checksum('abc')).not.toBe(checksum('abd'));
  });
});
