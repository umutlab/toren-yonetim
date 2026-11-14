/**
 * Sahne ses motoru (Web Audio).
 *   öğe sesi ─► öğe kazancı ─┐
 *   fon müziği ─► fon kazancı ─┴─► ana kazanç (ses seviyesi · sessiz) ─► hoparlör
 */
export class AudioEngine {
  readonly ctx = new AudioContext();
  readonly master = this.ctx.createGain();
  private sources = new WeakMap<HTMLMediaElement, GainNode>();

  constructor() {
    // Son aşamada sınırlayıcı: otomatik kazanç + elle ayar tepe yapsa da hoparlör cızırdamaz
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    this.master.connect(limiter).connect(this.ctx.destination);
  }

  get suspended() { return this.ctx.state !== 'running'; }

  /** Bir medya elemanını motora bağlar; her eleman yalnız bir kez bağlanabilir. */
  connect(el: HTMLMediaElement): GainNode {
    const existing = this.sources.get(el);
    if (existing) return existing;
    const src = this.ctx.createMediaElementSource(el);
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(this.master);
    this.sources.set(el, g);
    return g;
  }

  ramp(g: GainNode, to: number, ms: number) {
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(Math.max(0, to), t + Math.max(0.02, ms / 1000));
  }

  setMaster(level: number, muted: boolean) {
    this.ramp(this.master, muted ? 0 : level, 120);
  }
}
