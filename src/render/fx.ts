import { project, type Camera } from './projection';

/** Particules en coordonnées monde (étincelles, confettis, flammes). */
interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: string;
  size: number;
  gravity: number;
}

interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  big: boolean;
}

export class Fx {
  private parts: Particle[] = [];
  private texts: FloatText[] = [];
  shake = 0;
  flash = 0;
  /** Plafond de particules, abaissé en qualité basse. */
  maxParticles = 420;

  burst(x: number, y: number, z: number, n: number, colors: readonly string[], speed = 4, gravity = 9): void {
    for (let i = 0; i < n && this.parts.length < this.maxParticles; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.6,
        vz: up * sp + 1,
        life: 0,
        max: 0.6 + Math.random() * 0.7,
        color: colors[i % colors.length] ?? '#fff',
        size: 0.04 + Math.random() * 0.06,
        gravity,
      });
    }
  }

  flame(x: number, y: number, z: number): void {
    if (this.parts.length >= this.maxParticles) return;
    this.parts.push({ x: x + (Math.random() - 0.5) * 0.5, y, z: z + Math.random() * 1.6, vx: 0, vy: 0, vz: 1.4 + Math.random(), life: 0, max: 0.45, color: Math.random() < 0.5 ? '#ff6b1a' : '#ffd166', size: 0.06, gravity: -1 });
  }

  /** Onde de choc au sol (dunk) : un anneau qui s'élargit et s'efface en 0,6 s. */
  ring(x: number, y: number, z: number, color: string): void {
    this.rings.push({ x, y, z, color, life: 0 });
  }
  private rings: { x: number; y: number; z: number; color: string; life: number }[] = [];

  text(x: number, y: number, z: number, text: string, color: string, big = false): void {
    this.texts.push({ x, y, z, text, color, life: 0, big });
  }

  update(dt: number): void {
    for (const p of this.parts) {
      p.life += dt;
      p.vz -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const t of this.texts) {
      t.life += dt;
      t.z += dt * 0.8;
    }
    this.texts = this.texts.filter((t) => t.life < 1.3);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter((r) => r.life < 0.6);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.flash = Math.max(0, this.flash - dt * 3);
  }

  draw(g: CanvasRenderingContext2D, c: Camera): void {
    for (const r of this.rings) {
      const k = r.life / 0.6;
      const rad = 0.6 + 4.2 * (1 - (1 - k) * (1 - k));
      g.strokeStyle = r.color;
      g.globalAlpha = 0.85 * (1 - k);
      g.lineWidth = Math.max(2, project(c, r.x, r.y, 0).s * 0.14 * (1 - k) + 1);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const q = project(c, r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad * 0.9, r.z);
        if (i === 0) g.moveTo(q.x, q.y);
        else g.lineTo(q.x, q.y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    for (const p of this.parts) {
      const s = project(c, p.x, p.y, p.z);
      g.globalAlpha = 1 - p.life / p.max;
      g.fillStyle = p.color;
      const r = Math.max(1.2, p.size * s.s);
      g.fillRect(s.x - r / 2, s.y - r / 2, r, r);
    }
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const t of this.texts) {
      const s = project(c, t.x, t.y, t.z);
      const k = Math.min(1, t.life * 6);
      const size = Math.max(16, s.s * (t.big ? 0.95 : 0.6)) * (0.6 + 0.4 * k);
      g.globalAlpha = Math.min(1, (1.3 - t.life) * 2.5);
      g.font = `${Math.round(size)}px "Bebas Neue", Impact, sans-serif`;
      g.lineWidth = Math.max(3, size * 0.14);
      g.strokeStyle = '#14121a';
      g.strokeText(t.text, s.x, s.y);
      g.fillStyle = t.color;
      g.fillText(t.text, s.x, s.y);
    }
    g.globalAlpha = 1;
  }

  clear(): void {
    this.parts = [];
    this.texts = [];
    this.rings = [];
    this.shake = 0;
    this.flash = 0;
  }

  get count(): number {
    return this.parts.length;
  }
}
