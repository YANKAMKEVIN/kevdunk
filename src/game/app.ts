import { Sound } from '../audio/audio';
import { InputHub } from '../input/input';
import { SaveStore, browserStorage, newSave, type SaveData, type Settings } from '../save/save';
import type { TourState } from '../tour/tour';
import { unlockAchievements } from '../tour/achievements';
import { setScreen, toast } from '../ui/dom';

export type Action = (el: HTMLElement, ev: Event) => void;

/**
 * Cœur de l'application : sauvegarde, réglages, routage des écrans et
 * délégation des actions de l'interface (attributs data-act).
 */
export class App {
  readonly store = new SaveStore(browserStorage());
  readonly sound = new Sound();
  readonly input = new InputHub();
  readonly root: HTMLElement;
  settings: Settings;
  save: SaveData;
  ui: Record<string, unknown> = {};
  private actions = new Map<string, Action>();
  private sessionStart = Date.now();
  private current: (() => void) | null = null;
  /** Message affiché au démarrage (sauvegarde restaurée, etc.). */
  bootNotice: string | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.settings = this.store.loadSettings();
    this.sound.setVolumes(this.settings.master, this.settings.music, this.settings.sfx);
    document.body.dataset.vibration = this.settings.vibration ? 'on' : 'off';
    const r = this.store.read();
    if (r.data) {
      this.save = r.data;
      if (r.restored) this.bootNotice = 'Sauvegarde endommagée : copie de secours restaurée.';
    } else {
      this.save = newSave();
      if (r.error) this.bootNotice = `Sauvegarde illisible (${r.error}) : nouvelle tournée.`;
    }
    root.addEventListener('click', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el || (el as HTMLButtonElement).disabled) return;
      this.sound.unlock();
      const fn = this.actions.get(el.dataset.act!);
      if (fn) {
        this.sound.click();
        fn(el, ev);
      }
    });
    root.addEventListener('input', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-input]');
      if (el) this.actions.get(el.dataset.input!)?.(el, ev);
    });
    root.addEventListener('change', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-change]');
      if (el) this.actions.get(el.dataset.change!)?.(el, ev);
    });
  }

  on(name: string, fn: Action): void {
    this.actions.set(name, fn);
  }

  show(screen: string, render: () => string): void {
    this.current = () => {
      const scroll = this.root.querySelector<HTMLElement>('.screen')?.scrollTop ?? 0;
      this.root.innerHTML = render();
      setScreen(screen);
      const el = this.root.querySelector<HTMLElement>('.screen');
      if (el) el.scrollTop = scroll;
    };
    const same = document.body.dataset.screen === screen;
    const scroll = same ? (this.root.querySelector<HTMLElement>('.screen')?.scrollTop ?? 0) : 0;
    this.root.innerHTML = render();
    setScreen(screen);
    const el = this.root.querySelector<HTMLElement>('.screen');
    if (el && same) {
      el.style.animation = 'none';
      el.scrollTop = scroll;
    }
  }

  refresh(): void {
    this.current?.();
  }

  get tour(): TourState {
    return this.save.tour;
  }

  /** Enregistre la partie (et débloque les succès atteints). */
  persist(): void {
    for (const a of unlockAchievements(this.tour)) toast(`Succès : ${a.name}`, 'bonne');
    const now = Date.now();
    this.save.playTime += Math.round((now - this.sessionStart) / 1000);
    this.sessionStart = now;
    if (!this.store.write(this.save)) toast('Sauvegarde impossible : stockage plein', 'mauvaise');
  }

  resetTour(): void {
    this.save = newSave();
    this.store.clear();
    this.persist();
  }

  saveSettings(): void {
    this.store.saveSettings(this.settings);
    this.sound.setVolumes(this.settings.master, this.settings.music, this.settings.sfx);
    document.body.dataset.vibration = this.settings.vibration ? 'on' : 'off';
  }
}
