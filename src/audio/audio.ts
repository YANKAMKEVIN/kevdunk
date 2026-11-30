/**
 * Sons synthétisés (Web Audio), aucun fichier : rebond du ballon, filet,
 * arceau, foule, buzzer et une boucle boom-bap pour les menus et les matchs.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private crowd: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private lastBounce = 0;
  vol = { master: 0.8, music: 0.45, sfx: 0.85 };

  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.sfxBus = c.createGain();
    this.musicBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  /** Coupe le son quand l'appli passe derrière (true), le rend au retour (false). */
  suspend(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.vol = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.master || !this.sfxBus || !this.musicBus) return;
    this.master.gain.value = this.vol.master;
    this.sfxBus.gain.value = this.vol.sfx;
    this.musicBus.gain.value = this.vol.music * 0.55;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, bus: GainNode | null = this.sfxBus): void {
    const c = this.ctx;
    if (!c || !bus) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noiseHit(dur: number, vol: number, freq: number, q = 1, delay = 0, type: BiquadFilterType = 'bandpass', bus: GainNode | null = this.sfxBus, at?: number): void {
    const c = this.ctx;
    if (!c || !this.noise || !bus) return;
    const t = at ?? c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  bounce(): void {
    if (!this.ctx || this.ctx.currentTime - this.lastBounce < 0.12) return;
    this.lastBounce = this.ctx.currentTime;
    this.tone(95, 0.12, 'sine', 0.55, -40);
    this.noiseHit(0.05, 0.25, 900, 1.2);
  }
  swish(): void {
    this.noiseHit(0.35, 0.5, 4200, 0.7, 0, 'highpass');
    this.noiseHit(0.25, 0.25, 2200, 1.5, 0.05);
  }
  rim(): void {
    this.tone(620, 0.45, 'triangle', 0.25, -30);
    this.tone(1240, 0.3, 'sine', 0.1, -40);
    this.noiseHit(0.1, 0.3, 1800, 2);
  }
  dunk(): void {
    this.tone(70, 0.4, 'sine', 0.8, -30);
    this.noiseHit(0.5, 0.7, 500, 0.6);
    this.tone(420, 0.6, 'triangle', 0.22, -120, 0.02);
  }
  pass(): void {
    this.noiseHit(0.08, 0.2, 1500, 0.8);
  }
  catch(): void {
    this.tone(140, 0.07, 'sine', 0.4, -40);
  }
  block(): void {
    this.tone(90, 0.2, 'square', 0.25, -40);
    this.noiseHit(0.25, 0.5, 700, 0.8);
  }
  steal(): void {
    this.tone(880, 0.1, 'square', 0.08, 300);
    this.noiseHit(0.12, 0.25, 2500, 1);
  }
  perfect(): void {
    this.tone(1318, 0.18, 'triangle', 0.14);
    this.tone(1760, 0.22, 'triangle', 0.12, 0, 0.06);
  }
  fire(): void {
    this.noiseHit(0.9, 0.6, 600, 0.3, 0, 'lowpass');
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.07, 0, i * 0.07));
  }
  buzzer(): void {
    this.tone(180, 0.8, 'sawtooth', 0.22);
    this.tone(184, 0.8, 'square', 0.12);
  }
  cheer(big: boolean): void {
    this.noiseHit(big ? 2.4 : 1.2, big ? 0.9 : 0.5, 900, 0.4);
    this.noiseHit(big ? 1.8 : 0.9, big ? 0.5 : 0.3, 1800, 0.6, 0.05);
  }
  click(): void {
    this.tone(660, 0.05, 'square', 0.06);
  }
  confirm(): void {
    this.tone(660, 0.08, 'triangle', 0.15);
    this.tone(990, 0.12, 'triangle', 0.15, 0, 0.07);
  }
  error(): void {
    this.tone(200, 0.18, 'square', 0.08, -60);
  }

  startCrowd(): void {
    const c = this.ctx;
    if (!c || !this.noise || !this.sfxBus || this.crowd) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    filter.Q.value = 0.4;
    const gain = c.createGain();
    gain.gain.value = 0.04;
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start();
    this.crowd = { src, gain, filter };
  }

  crowdIntensity(v: number): void {
    if (!this.crowd || !this.ctx) return;
    this.crowd.gain.gain.setTargetAtTime(0.04 * (1 + v * 3), this.ctx.currentTime, 0.4);
  }

  stopCrowd(): void {
    if (!this.crowd) return;
    try {
      this.crowd.src.stop();
    } catch {
      /* déjà arrêté */
    }
    this.crowd = null;
  }

  /** Boucle boom-bap : grosse caisse, caisse claire, charleston, basse et nappe. */
  startMusic(intense = false): void {
    const c = this.ctx;
    if (!c || !this.musicBus || this.musicTimer !== null) return;
    const bus = this.musicBus;
    const bpm = intense ? 96 : 88;
    const sixteenth = 60 / bpm / 4;
    const kick = [0, 7, 10];
    const snare = [4, 12];
    const bassLine = [33, 33, 36, 31];
    const chords = [
      [57, 60, 64, 67],
      [57, 60, 64, 67],
      [60, 64, 67, 71],
      [55, 59, 62, 65],
    ];
    const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);
    let step = 0;
    let next = c.currentTime + 0.1;
    const tick = (): void => {
      while (next < c.currentTime + 0.35) {
        const pos = step % 16;
        const bar = Math.floor(step / 16) % 4;
        const t = next;
        if (kick.includes(pos)) {
          const o = c.createOscillator();
          const g = c.createGain();
          o.frequency.setValueAtTime(120, t);
          o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
          g.gain.setValueAtTime(0.9, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
          o.connect(g).connect(bus);
          o.start(t);
          o.stop(t + 0.3);
        }
        if (snare.includes(pos)) this.noiseHit(0.18, 0.45, 1800, 0.7, 0, 'bandpass', bus, t);
        if (pos % 2 === 0) this.noiseHit(0.04, pos % 4 === 2 ? 0.16 : 0.08, 8000, 1, 0, 'highpass', bus, t);
        if (pos === 0 || pos === 6 || pos === 10) {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.value = midi(bassLine[bar]! + (pos === 10 ? 7 : 0));
          g.gain.setValueAtTime(0.3, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + sixteenth * 5);
          o.connect(g).connect(bus);
          o.start(t);
          o.stop(t + sixteenth * 6);
        }
        if (pos === 0) {
          for (const n of chords[bar]!) {
            const o = c.createOscillator();
            const g = c.createGain();
            o.type = 'sine';
            o.frequency.value = midi(n);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.035, t + 0.15);
            g.gain.exponentialRampToValueAtTime(0.0001, t + sixteenth * 15);
            o.connect(g).connect(bus);
            o.start(t);
            o.stop(t + sixteenth * 16);
          }
        }
        next += sixteenth;
        step++;
      }
    };
    tick();
    this.musicTimer = window.setInterval(tick, 120);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
