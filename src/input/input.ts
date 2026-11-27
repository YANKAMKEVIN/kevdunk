import type { Input } from '../match/types';

export interface PadState {
  mx: number;
  my: number;
  shoot: boolean;
  pass: boolean;
  turbo: boolean;
  swap: boolean;
}

const emptyPad = (): PadState => ({ mx: 0, my: 0, shoot: false, pass: false, turbo: false, swap: false });

/**
 * Fusionne clavier, manette et tactile en une entrée de match. Les boutons
 * passe et changement sont convertis en fronts montants (un appui = une action).
 */
export class InputHub {
  private keys = new Set<string>();
  touch: PadState = emptyPad();
  private pressed: string[] = [];
  private prevPass = false;
  private prevSwap = false;
  lastDevice: 'clavier' | 'manette' | 'tactile' = 'clavier';

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.push(e.code);
      this.lastDevice = 'clavier';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && document.body.dataset.screen === 'match') e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
  }

  consumePressed(): string[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  private k(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  /** État brut des commandes (boutons maintenus). */
  pad(): PadState {
    const out = emptyPad();
    if (this.k('ArrowLeft', 'KeyA', 'KeyQ')) out.mx -= 1;
    if (this.k('ArrowRight', 'KeyD')) out.mx += 1;
    if (this.k('ArrowUp', 'KeyW', 'KeyZ')) out.my -= 1;
    if (this.k('ArrowDown', 'KeyS')) out.my += 1;
    out.shoot = this.k('KeyK', 'Space');
    out.pass = this.k('KeyJ', 'KeyE');
    out.turbo = this.k('ShiftLeft', 'ShiftRight');
    out.swap = this.k('KeyL', 'Tab');
    const pad = readGamepad();
    if (pad) {
      if (Math.hypot(pad.mx, pad.my) > 0.2 || pad.shoot || pad.pass) this.lastDevice = 'manette';
      merge(out, pad);
    }
    if (Math.hypot(this.touch.mx, this.touch.my) > 0 || this.touch.shoot || this.touch.pass) this.lastDevice = 'tactile';
    merge(out, this.touch);
    const m = Math.hypot(out.mx, out.my);
    if (m > 1) {
      out.mx /= m;
      out.my /= m;
    }
    return out;
  }

  /** Entrée du moteur pour cette image. */
  read(): Input {
    const p = this.pad();
    const input: Input = { moveX: p.mx, moveY: p.my, turbo: p.turbo, shoot: p.shoot, pass: p.pass && !this.prevPass, swap: p.swap && !this.prevSwap };
    this.prevPass = p.pass;
    this.prevSwap = p.swap;
    return input;
  }

  reset(): void {
    this.keys.clear();
    this.touch = emptyPad();
    this.prevPass = false;
    this.prevSwap = false;
  }
}

function merge(a: PadState, b: PadState): void {
  if (Math.hypot(b.mx, b.my) > Math.hypot(a.mx, a.my)) {
    a.mx = b.mx;
    a.my = b.my;
  }
  a.shoot ||= b.shoot;
  a.pass ||= b.pass;
  a.turbo ||= b.turbo;
  a.swap ||= b.swap;
}

/** Première manette : A tir/contre, X passe/vol, gâchettes turbo, Y changement. */
export function readGamepad(): PadState | null {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of pads) {
    if (!g) continue;
    const ax = (i: number): number => {
      const v = g.axes[i] ?? 0;
      return Math.abs(v) < 0.18 ? 0 : v;
    };
    const b = (i: number): boolean => !!g.buttons[i]?.pressed;
    let mx = ax(0);
    let my = ax(1);
    if (b(14)) mx = -1;
    if (b(15)) mx = 1;
    if (b(12)) my = -1;
    if (b(13)) my = 1;
    return { mx, my, shoot: b(0), pass: b(2) || b(1), turbo: b(5) || b(7) || b(4) || b(6), swap: b(3) };
  }
  return null;
}
