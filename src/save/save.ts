import { VENUES, playerById } from '../tour/crews';
import { GUIDE_DONE, type GuideStage } from '../match/guide';
import { newTour, type TourState } from '../tour/tour';

/**
 * Sauvegarde versionnée : l'enveloppe { v, sum, data } porte une somme de
 * contrôle ; la version précédente est gardée en copie de secours et
 * restaurée automatiquement si l'enveloppe principale est corrompue.
 */
export const SAVE_VERSION = 3;
const KEY = 'kevdunk.save';
const BAK = 'kevdunk.save.bak';
const SETTINGS_KEY = 'kevdunk.settings';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  /** Fenêtre de tir élargie et passes guidées. */
  assist: boolean;
  vibration: boolean;
  /** Joystick à droite, boutons à gauche. */
  leftHanded: boolean;
  quality: 'auto' | 'basse' | 'haute';
  showFps: boolean;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  playTime: number;
  tour: TourState;
  /** Premier geste guidé : 0 = rien fait, 1 = déplacement appris, 2 = premier tir fait (fini). */
  guide: GuideStage;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function memoryStorage(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

/** localStorage si disponible, sinon mémoire (navigation privée). */
export function browserStorage(): KV {
  try {
    const ls = globalThis.localStorage;
    const probe = '__kevdunk_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryStorage();
  }
}

export const defaultSettings = (): Settings => ({ master: 0.8, music: 0.45, sfx: 0.85, assist: true, vibration: true, leftHanded: false, quality: 'auto', showFps: false });

export function checksum(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

type Migration = (d: Record<string, unknown>) => Record<string, unknown>;

/** Migrations successives, indexées par version de départ. */
export const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2 : « rep » devient « respect », ajout des succès et du record du concours.
  1: (d) => {
    const tour = { ...(d.tour as Record<string, unknown>) };
    if (typeof tour.respect !== 'number') tour.respect = typeof tour.rep === 'number' ? tour.rep : 0;
    delete tour.rep;
    tour.achievements ??= [];
    tour.contestBest ??= 0;
    return { ...d, version: 2, tour };
  },
  // v2 → v3 : avancée du premier geste guidé ; qui a déjà joué un match n'a plus besoin de la main.
  2: (d) => {
    const stats = (d.tour as { stats?: { matches?: number } } | undefined)?.stats;
    return { ...d, version: 3, guide: (stats?.matches ?? 0) > 0 ? GUIDE_DONE : 0 };
  },
};

const guideOf = (g: unknown): GuideStage => (g === 0 || g === 1 || g === 2 ? g : GUIDE_DONE);

export function migrate(raw: Record<string, unknown>): SaveData {
  let d = raw;
  let v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new Error(`Sauvegarde d'une version plus récente (${v})`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante depuis la version ${v}`);
    d = m(d);
    v = d.version as number;
  }
  return { ...(d as unknown as SaveData), tour: repair(d.tour), guide: guideOf(d.guide) };
}

/**
 * Valide et répare la tournée : joueurs inconnus retirés, titulaires
 * complétés, toits manquants recréés. Lève une erreur si c'est irrécupérable.
 */
export function repair(raw: unknown): TourState {
  if (!raw || typeof raw !== 'object') throw new Error('Tournée absente');
  const t = { ...newTour(), ...(raw as Partial<TourState>) };
  if (!Array.isArray(t.roster)) throw new Error('Effectif corrompu');
  t.roster = t.roster.filter((o) => o && typeof o.id === 'string' && playerById(o.id)).map((o) => ({ id: o.id, upgrades: { ...(o.upgrades ?? {}) } }));
  if (t.roster.length < 3) throw new Error('Effectif incomplet');
  t.lineup = (Array.isArray(t.lineup) ? t.lineup : []).filter((id) => t.roster.some((o) => o.id === id));
  for (const o of t.roster) if (t.lineup.length < 3 && !t.lineup.includes(o.id)) t.lineup.push(o.id);
  t.lineup = t.lineup.slice(0, 3);
  const fresh = newTour();
  t.venues = { ...fresh.venues, ...(t.venues ?? {}) };
  for (const v of VENUES) {
    const p = t.venues[v.id];
    if (!p || !Array.isArray(p.stars) || p.stars.length !== 3) t.venues[v.id] = fresh.venues[v.id]!;
  }
  t.stats = { ...fresh.stats, ...(t.stats ?? {}) };
  t.respect = Number.isFinite(t.respect) ? Math.max(0, Math.floor(t.respect)) : 0;
  t.season = Number.isFinite(t.season) && t.season >= 1 ? Math.floor(t.season) : 1;
  if (!Array.isArray(t.achievements)) t.achievements = [];
  return t;
}

export function encode(data: SaveData): string {
  const json = JSON.stringify(data);
  return JSON.stringify({ v: data.version, sum: checksum(json), data: json });
}

export function decode(text: string): SaveData {
  const env = JSON.parse(text) as { v: number; sum: string; data: string };
  if (typeof env.data !== 'string' || checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  return migrate(JSON.parse(env.data) as Record<string, unknown>);
}

export function newSave(): SaveData {
  const now = Date.now();
  return { version: SAVE_VERSION, createdAt: now, updatedAt: now, playTime: 0, tour: newTour(), guide: 0 };
}

export class SaveStore {
  constructor(private kv: KV) {}

  write(data: SaveData): boolean {
    data.updatedAt = Date.now();
    const text = encode(data);
    try {
      const prev = this.kv.getItem(KEY);
      if (prev) this.kv.setItem(BAK, prev);
      this.kv.setItem(KEY, text);
      return true;
    } catch {
      return false;
    }
  }

  read(): { data: SaveData | null; restored: boolean; error?: string } {
    const main = this.kv.getItem(KEY);
    if (!main) return { data: null, restored: false };
    try {
      return { data: decode(main), restored: false };
    } catch (e) {
      const bak = this.kv.getItem(BAK);
      if (bak) {
        try {
          const data = decode(bak);
          this.kv.setItem(KEY, bak);
          return { data, restored: true };
        } catch {
          /* la copie de secours est aussi illisible */
        }
      }
      return { data: null, restored: false, error: (e as Error).message };
    }
  }

  clear(): void {
    this.kv.removeItem(KEY);
    this.kv.removeItem(BAK);
  }

  exportText(): string | null {
    return this.kv.getItem(KEY);
  }

  importText(text: string): { ok: boolean; error?: string } {
    try {
      return { ok: this.write(decode(text.trim())) };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  loadSettings(): Settings {
    try {
      const raw = this.kv.getItem(SETTINGS_KEY);
      return raw ? { ...defaultSettings(), ...(JSON.parse(raw) as Partial<Settings>) } : defaultSettings();
    } catch {
      return defaultSettings();
    }
  }

  saveSettings(s: Settings): void {
    try {
      this.kv.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* stockage plein : réglages gardés en mémoire */
    }
  }
}
