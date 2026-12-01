import type { InputHub } from './input';

/**
 * Commandes tactiles : joystick dynamique (apparaît sous le pouce) et
 * boutons TIR (maintenir puis relâcher), PASSE, TURBO, CHANGER.
 * Les libellés s'adaptent à l'attaque ou à la défense.
 */
export interface TouchControls {
  setMode(offense: boolean): void;
  destroy(): void;
}

export function mountTouchControls(root: HTMLElement, hub: InputHub, leftHanded: boolean): TouchControls {
  const el = document.createElement('div');
  el.className = `touch${leftHanded ? ' touch--gaucher' : ''}`;
  el.dataset.testid = 'touch';
  el.innerHTML = `
    <div class="touch__ghost" data-testid="touch-ghost"><span>DÉPLACER</span></div>
    <div class="touch__stick-zone"><div class="touch__stick"><div class="touch__knob"></div></div></div>
    <div class="touch__buttons">
      <button class="tb tb--tir" data-b="shoot" data-testid="tb-shoot"><span>TIR</span></button>
      <button class="tb tb--passe" data-b="pass" data-testid="tb-pass"><span>PASSE</span></button>
      <button class="tb tb--turbo" data-b="turbo" data-testid="tb-turbo"><span>TURBO</span></button>
      <button class="tb tb--swap" data-b="swap" data-testid="tb-swap"><span>CHANGER</span></button>
    </div>`;
  root.appendChild(el);
  const zone = el.querySelector<HTMLElement>('.touch__stick-zone')!;
  const stick = el.querySelector<HTMLElement>('.touch__stick')!;
  const knob = el.querySelector<HTMLElement>('.touch__knob')!;
  let stickId: number | null = null;
  let cx = 0;
  let cy = 0;
  const R = 54;

  const setStick = (x: number, y: number): void => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const k = d > R ? R / d : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const m = Math.min(1, d / R);
    hub.touch.mx = d > 6 ? (dx / d) * m : 0;
    hub.touch.my = d > 6 ? (dy / d) * m : 0;
  };
  const ghost = el.querySelector<HTMLElement>('.touch__ghost')!;
  zone.addEventListener('pointerdown', (e) => {
    ghost.classList.add('off');
    stickId = e.pointerId;
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {
      /* pointeur synthétique */
    }
    const r = zone.getBoundingClientRect();
    cx = e.clientX;
    cy = e.clientY;
    stick.style.left = `${cx - r.left}px`;
    stick.style.top = `${cy - r.top}px`;
    stick.classList.add('on');
    setStick(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) setStick(e.clientX, e.clientY);
  });
  const endStick = (e: PointerEvent): void => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    stick.classList.remove('on');
    knob.style.transform = '';
    hub.touch.mx = 0;
    hub.touch.my = 0;
  };
  zone.addEventListener('pointerup', endStick);
  zone.addEventListener('pointercancel', endStick);

  for (const b of el.querySelectorAll<HTMLButtonElement>('.tb')) {
    const key = b.dataset.b as 'shoot' | 'pass' | 'turbo' | 'swap';
    const on = (e: PointerEvent): void => {
      e.preventDefault();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* pointeur synthétique */
      }
      hub.touch[key] = true;
      b.classList.add('down');
      if (navigator.vibrate && document.body.dataset.vibration !== 'off') navigator.vibrate(8);
    };
    const off = (): void => {
      hub.touch[key] = false;
      b.classList.remove('down');
    };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const label = (sel: string, text: string): void => {
    const span = el.querySelector<HTMLElement>(`${sel} span`);
    if (span && span.textContent !== text) span.textContent = text;
  };
  return {
    setMode(offense: boolean) {
      label('.tb--tir', offense ? 'TIR' : 'CONTRE');
      label('.tb--passe', offense ? 'PASSE' : 'VOL');
      el.classList.toggle('touch--defense', !offense);
    },
    destroy: () => el.remove(),
  };
}

export const isTouchDevice = (): boolean => typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
