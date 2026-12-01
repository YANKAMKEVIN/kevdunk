import { HAND_PATH, guideText, type GuideStep } from '../match/guide';

/**
 * Main fantôme du premier geste : voile sombre sur le terrain, cible éclairée
 * (joystick ou bouton Tir), le reste des commandes assombri par un filtre.
 * Rien ici ne prend de toucher (pointer-events: none) : on touche « à travers ».
 * Le DOM n'est écrit que quand l'étape change.
 */
export class GuideOverlay {
  private veil: HTMLElement;
  private hand: HTMLElement;
  private step: GuideStep = null;
  private onResize = (): void => this.place();

  constructor(
    private root: HTMLElement,
    private touch: boolean,
  ) {
    this.veil = document.createElement('div');
    this.veil.className = 'guide__veil';
    this.veil.hidden = true;
    this.hand = document.createElement('div');
    this.hand.className = 'guide';
    this.hand.dataset.testid = 'guide';
    this.hand.hidden = true;
    this.hand.innerHTML = `${touch ? `<svg class="guide__hand" data-testid="guide-hand" viewBox="0 0 64 64" aria-hidden="true"><path d="${HAND_PATH}"/></svg>` : ''}<p class="guide__text" data-testid="guide-text" role="status"></p>`;
    root.prepend(this.veil);
    root.appendChild(this.hand);
    window.addEventListener('resize', this.onResize);
  }

  get current(): GuideStep {
    return this.step;
  }

  set(step: GuideStep): void {
    if (step === this.step) return;
    this.step = step;
    this.veil.hidden = this.hand.hidden = step === null;
    if (step) {
      document.body.dataset.guide = step;
      this.hand.dataset.step = step;
      this.hand.querySelector('p')!.textContent = guideText(step, this.touch);
      this.place();
    } else delete document.body.dataset.guide;
  }

  /** Pose la main sur sa cible : le joystick fantôme ou le bouton Tir. */
  private place(): void {
    const svg = this.hand.querySelector<SVGElement>('.guide__hand');
    if (!this.step || !svg) return;
    const target = this.root.querySelector<HTMLElement>(this.step === 'bouger' ? '[data-testid=touch-ghost]' : '[data-testid=tb-shoot]');
    if (!target) return;
    const r = target.getBoundingClientRect();
    // Le bout de l'index (29, 7 dans la boîte de 64) se pose au centre de la cible.
    svg.style.left = `${Math.round(r.left + r.width / 2 - 29)}px`;
    svg.style.top = `${Math.round(r.top + r.height / 2 - 7)}px`;
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    delete document.body.dataset.guide;
    this.veil.remove();
    this.hand.remove();
  }
}
