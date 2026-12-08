/**
 * Procedural Web Audio API sound effects & ambient fire-temple rumble.
 * Zero external audio files required.
 */
const DRUM_PATTERN = [1.0, 0, 0.5, 0.38, 0.92, 0, 0.55, 0.4];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.ambientStarted = false;
    this.ambientGain = null;
    this._drumTimer = null;
    this._drumNext = 0;
    this._drumBeat = 0;
    this._drumIntensity = 0;
    this._battleTimer = null;
    this._battleNext = 0;
    this._battleBeat = 0;
    this._battleIntensity = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;

      // Mild compressor prevents clipping during intense multi-enemy parries
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;

      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(1.5);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.ambientStarted) {
      this._startAmbient();
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _ready() {
    if (!this.ctx || this.muted) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx.state === 'running';
  }

  _startAmbient() {
    if (!this.ctx) return;
    this.ambientStarted = true;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 135;

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.06;

      src.connect(filter);
      filter.connect(this.ambientGain);
      this.ambientGain.connect(this.master);
      src.start();
    } catch {
      // Ignore if audio context isn't ready yet
    }
  }

  _noiseBurst({ duration = 0.2, filterType = 'bandpass', startFreq = 900, endFreq = 300, q = 1.6, gain = 0.25, delay = 0 }) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  _tone({ type = 'triangle', startFreq = 220, endFreq = 110, duration = 0.18, gain = 0.25, delay = 0, attack = 0.006 }) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playSwing(comboStep = 1, isHeavy = false) {
    if (!this._ready()) return;
    if (isHeavy) {
      this._noiseBurst({ duration: 0.34, startFreq: 680, endFreq: 180, q: 1.2, gain: 0.36 });
      this._tone({ type: 'sawtooth', startFreq: 175, endFreq: 72, duration: 0.28, gain: 0.14 });
      return;
    }
    const base = 760 + comboStep * 160;
    this._noiseBurst({ duration: 0.17, startFreq: base, endFreq: 260, q: 1.8, gain: 0.26 });
    this._tone({ type: 'sine', startFreq: 380 + comboStep * 55, endFreq: 190, duration: 0.11, gain: 0.09 });
  }

  playHeavySlam() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 130, endFreq: 34, duration: 0.36, gain: 0.55 });
    this._tone({ type: 'triangle', startFreq: 220, endFreq: 55, duration: 0.24, gain: 0.3 });
    this._noiseBurst({ duration: 0.28, filterType: 'lowpass', startFreq: 1600, endFreq: 160, q: 0.9, gain: 0.4 });
  }

  playHit(isHeavy = false) {
    if (!this._ready()) return;
    this._tone({
      type: 'triangle',
      startFreq: isHeavy ? 150 : 185,
      endFreq: isHeavy ? 44 : 62,
      duration: isHeavy ? 0.22 : 0.13,
      gain: isHeavy ? 0.48 : 0.32
    });
    this._noiseBurst({
      duration: isHeavy ? 0.16 : 0.09,
      filterType: 'bandpass',
      startFreq: isHeavy ? 1400 : 1900,
      endFreq: 420,
      q: 1.3,
      gain: isHeavy ? 0.3 : 0.2
    });
  }

  playShieldRaise() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 260, endFreq: 420, duration: 0.08, gain: 0.12 });
    this._noiseBurst({ duration: 0.05, filterType: 'bandpass', startFreq: 1600, endFreq: 900, q: 1.8, gain: 0.1 });
  }

  playShieldBlock() {
    if (!this._ready()) return;
    // Metallic clang on bronze/iron shield
    this._tone({ type: 'square', startFreq: 310, endFreq: 190, duration: 0.18, gain: 0.16 });
    this._tone({ type: 'triangle', startFreq: 690, endFreq: 430, duration: 0.22, gain: 0.22 });
    this._noiseBurst({ duration: 0.12, filterType: 'highpass', startFreq: 2200, endFreq: 900, q: 1.5, gain: 0.22 });
  }

  playParry() {
    if (!this._ready()) return;
    // Golden resonant parry chime + sharp snap
    this._noiseBurst({ duration: 0.08, filterType: 'highpass', startFreq: 3000, endFreq: 1400, q: 2, gain: 0.28 });
    this._tone({ type: 'sine', startFreq: 740, endFreq: 730, duration: 0.52, gain: 0.32, attack: 0.004 });
    this._tone({ type: 'triangle', startFreq: 1110, endFreq: 1095, duration: 0.48, gain: 0.22, attack: 0.004 });
    this._tone({ type: 'sine', startFreq: 1480, endFreq: 1470, duration: 0.42, gain: 0.18, attack: 0.004 });
    this._tone({ type: 'sine', startFreq: 2220, endFreq: 2180, duration: 0.32, gain: 0.11, delay: 0.015 });
  }

  playGuardBreak() {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', startFreq: 260, endFreq: 65, duration: 0.36, gain: 0.26 });
    this._tone({ type: 'sine', startFreq: 980, endFreq: 520, duration: 0.32, gain: 0.22 });
    this._noiseBurst({ duration: 0.26, filterType: 'bandpass', startFreq: 2600, endFreq: 480, q: 1.2, gain: 0.36 });
  }

  playAxeThrow() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.24, startFreq: 1100, endFreq: 360, q: 2.4, gain: 0.28 });
    this._tone({ type: 'sine', startFreq: 520, endFreq: 290, duration: 0.2, gain: 0.16 });
  }

  playAxeStick() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 145, endFreq: 55, duration: 0.15, gain: 0.36 });
    this._noiseBurst({ duration: 0.09, filterType: 'lowpass', startFreq: 1200, endFreq: 240, q: 1.0, gain: 0.24 });
  }

  playAxeRecall() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.34, startFreq: 280, endFreq: 1500, q: 2.2, gain: 0.26 });
    this._tone({ type: 'sine', startFreq: 240, endFreq: 660, duration: 0.3, gain: 0.18 });
  }

  playAxeCatch() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 160, endFreq: 52, duration: 0.16, gain: 0.44 });
    this._tone({ type: 'triangle', startFreq: 880, endFreq: 620, duration: 0.24, gain: 0.16, delay: 0.02 });
    this._noiseBurst({ duration: 0.08, startFreq: 1800, endFreq: 500, q: 1.4, gain: 0.2 });
  }

  playDodge() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.16, filterType: 'bandpass', startFreq: 550, endFreq: 1400, q: 1.3, gain: 0.22 });
  }

  playPlayerHurt() {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', startFreq: 140, endFreq: 48, duration: 0.24, gain: 0.32 });
    this._noiseBurst({ duration: 0.15, filterType: 'lowpass', startFreq: 900, endFreq: 180, q: 1.1, gain: 0.28 });
  }

  playRageActivate() {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', startFreq: 95, endFreq: 185, duration: 0.55, gain: 0.24 });
    this._tone({ type: 'sine', startFreq: 120, endFreq: 45, duration: 0.65, gain: 0.42 });
    this._noiseBurst({ duration: 0.5, filterType: 'bandpass', startFreq: 400, endFreq: 1600, q: 1.0, gain: 0.32 });
  }

  playEnemyDeath() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 190, endFreq: 50, duration: 0.26, gain: 0.22 });
    this._noiseBurst({ duration: 0.24, filterType: 'bandpass', startFreq: 1200, endFreq: 260, q: 1.1, gain: 0.22 });
  }

  playWaveBanner() {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', startFreq: 110, endFreq: 108, duration: 0.65, gain: 0.15, attack: 0.05 });
    this._tone({ type: 'triangle', startFreq: 165, endFreq: 162, duration: 0.72, gain: 0.18, attack: 0.06 });
  }

  playRunicSlam() {
    if (!this._ready()) return;
    // Frost-fire eruption: sub-bass slam + surging flame noise + crystalline rune chord
    this._tone({ type: 'sine', startFreq: 140, endFreq: 32, duration: 0.48, gain: 0.58 });
    this._tone({ type: 'triangle', startFreq: 520, endFreq: 210, duration: 0.36, gain: 0.24 });
    this._tone({ type: 'sine', startFreq: 980, endFreq: 740, duration: 0.42, gain: 0.16, delay: 0.03 });
    this._noiseBurst({ duration: 0.44, filterType: 'bandpass', startFreq: 1400, endFreq: 220, q: 0.9, gain: 0.42 });
  }

  playBossRedWarning() {
    if (!this._ready()) return;
    // Distinct urgent double-pulse warning for unblockable slam
    this._tone({ type: 'sawtooth', startFreq: 240, endFreq: 170, duration: 0.18, gain: 0.2 });
    this._tone({ type: 'sawtooth', startFreq: 300, endFreq: 195, duration: 0.24, gain: 0.22, delay: 0.16 });
  }

  playBossProjectile() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.28, filterType: 'bandpass', startFreq: 1600, endFreq: 420, q: 1.5, gain: 0.28 });
    this._tone({ type: 'sawtooth', startFreq: 340, endFreq: 120, duration: 0.26, gain: 0.16 });
  }

  playBossInterrupt() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 880, endFreq: 1320, duration: 0.34, gain: 0.26 });
    this._tone({ type: 'triangle', startFreq: 210, endFreq: 68, duration: 0.3, gain: 0.35 });
    this._noiseBurst({ duration: 0.22, filterType: 'highpass', startFreq: 2400, endFreq: 900, q: 1.3, gain: 0.3 });
  }

  playBossStagger() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 98, endFreq: 32, duration: 0.48, gain: 0.5 });
    this._tone({ type: 'triangle', startFreq: 440, endFreq: 290, duration: 0.45, gain: 0.2 });
  }

  playBossVictory() {
    if (!this._ready()) return;
    // Deep percussion boom + heroic brass fifths + crystalline triumph chime
    this._tone({ type: 'sine', startFreq: 110, endFreq: 36, duration: 0.7, gain: 0.55 });
    this._noiseBurst({ duration: 0.45, filterType: 'lowpass', startFreq: 900, endFreq: 140, q: 0.8, gain: 0.36 });

    // Brass fanfare notes (D3 -> A3 -> D4 -> F#4 / A4)
    this._tone({ type: 'sawtooth', startFreq: 146.8, endFreq: 146.8, duration: 0.45, gain: 0.14, delay: 0.05, attack: 0.04 });
    this._tone({ type: 'sawtooth', startFreq: 220.0, endFreq: 220.0, duration: 0.55, gain: 0.15, delay: 0.22, attack: 0.04 });
    this._tone({ type: 'sawtooth', startFreq: 293.7, endFreq: 293.7, duration: 1.05, gain: 0.18, delay: 0.42, attack: 0.05 });
    this._tone({ type: 'triangle', startFreq: 440.0, endFreq: 440.0, duration: 1.1, gain: 0.22, delay: 0.44, attack: 0.05 });
    this._tone({ type: 'sine', startFreq: 880.0, endFreq: 880.0, duration: 1.25, gain: 0.16, delay: 0.48, attack: 0.02 });
    this._tone({ type: 'sine', startFreq: 1174.7, endFreq: 1174.7, duration: 1.2, gain: 0.12, delay: 0.58, attack: 0.02 });
  }

  // ---- Phase 3 ----

  /** Deep rhythmic war-drum pulse for the Boss fight. Tempo rises as the Boss weakens. */
  setBossDrums(on, intensity = 0) {
    this._drumIntensity = Math.max(0, Math.min(1, intensity));
    if (on && !this._drumTimer) {
      this._drumNext = 0;
      this._drumBeat = 0;
      this._drumTimer = setInterval(() => this._scheduleDrums(), 90);
    } else if (!on && this._drumTimer) {
      clearInterval(this._drumTimer);
      this._drumTimer = null;
    }
  }

  _scheduleDrums() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this._drumNext < now) this._drumNext = now + 0.05;
    const eighth = 60 / (74 + 34 * this._drumIntensity) / 2;
    while (this._drumNext < now + 0.28) {
      const vel = DRUM_PATTERN[this._drumBeat % DRUM_PATTERN.length];
      if (vel > 0) this._drumHit(vel, this._drumNext - now);
      this._drumNext += eighth;
      this._drumBeat++;
    }
  }

  _drumHit(vel, delay) {
    if (!this._ready()) return;
    if (vel >= 0.8) {
      this._tone({ type: 'sine', startFreq: 92, endFreq: 38, duration: 0.34, gain: 0.46 * vel, delay });
      this._noiseBurst({ duration: 0.16, filterType: 'lowpass', startFreq: 240, endFreq: 90, q: 0.8, gain: 0.16 * vel, delay });
    } else {
      this._tone({ type: 'sine', startFreq: 150, endFreq: 84, duration: 0.22, gain: 0.26 * vel, delay });
      this._noiseBurst({ duration: 0.09, filterType: 'bandpass', startFreq: 420, endFreq: 200, q: 1.0, gain: 0.07 * vel, delay });
    }
  }

  playLockOn() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 520, endFreq: 880, duration: 0.09, gain: 0.16 });
    this._tone({ type: 'sine', startFreq: 1040, endFreq: 1040, duration: 0.12, gain: 0.08, delay: 0.04 });
  }

  playLockOff() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 520, endFreq: 300, duration: 0.1, gain: 0.12 });
  }

  playExecutePrompt() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 1568, endFreq: 1568, duration: 0.14, gain: 0.12 });
    this._tone({ type: 'sine', startFreq: 2093, endFreq: 2093, duration: 0.16, gain: 0.07, delay: 0.05 });
  }

  playFinisher() {
    if (!this._ready()) return;
    // Heavy overhead cleave: sub-bass boom + rending noise + fire-frost shimmer
    this._tone({ type: 'sine', startFreq: 96, endFreq: 26, duration: 0.7, gain: 0.66 });
    this._tone({ type: 'sawtooth', startFreq: 260, endFreq: 70, duration: 0.42, gain: 0.26 });
    this._noiseBurst({ duration: 0.42, filterType: 'bandpass', startFreq: 2800, endFreq: 260, q: 0.9, gain: 0.46 });
    this._tone({ type: 'sine', startFreq: 1320, endFreq: 1980, duration: 0.5, gain: 0.14, delay: 0.04 });
    this._tone({ type: 'triangle', startFreq: 880, endFreq: 1320, duration: 0.5, gain: 0.12, delay: 0.08 });
  }

  playEmberPickup() {
    if (!this._ready()) return;
    const f = 1300 + Math.random() * 520;
    this._tone({ type: 'sine', startFreq: f, endFreq: f * 1.15, duration: 0.1, gain: 0.07 });
  }

  playHealOrb() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 520, endFreq: 780, duration: 0.22, gain: 0.18 });
    this._tone({ type: 'sine', startFreq: 780, endFreq: 1170, duration: 0.26, gain: 0.13, delay: 0.08 });
  }

  playUpgrade() {
    if (!this._ready()) return;
    // Anvil strike + warm ring
    this._tone({ type: 'square', startFreq: 330, endFreq: 300, duration: 0.2, gain: 0.14 });
    this._tone({ type: 'triangle', startFreq: 990, endFreq: 940, duration: 0.5, gain: 0.2 });
    this._tone({ type: 'sine', startFreq: 1485, endFreq: 1470, duration: 0.45, gain: 0.1, delay: 0.03 });
    this._noiseBurst({ duration: 0.1, filterType: 'highpass', startFreq: 2600, endFreq: 1200, q: 1.4, gain: 0.2 });
  }

  playWeaponSwitch(toBlades = true) {
    if (!this._ready()) return;
    if (toBlades) {
      // Twin Blades chain rattle + fiery ignition whoosh
      this._noiseBurst({ duration: 0.22, filterType: 'bandpass', startFreq: 2400, endFreq: 750, q: 1.5, gain: 0.28 });
      this._tone({ type: 'sawtooth', startFreq: 220, endFreq: 560, duration: 0.18, gain: 0.18 });
      this._tone({ type: 'triangle', startFreq: 1180, endFreq: 1640, duration: 0.14, gain: 0.12, delay: 0.03 });
    } else {
      // Frost Leviathan Axe heavy metallic draw + crystalline chime
      this._tone({ type: 'triangle', startFreq: 180, endFreq: 95, duration: 0.16, gain: 0.28 });
      this._tone({ type: 'sine', startFreq: 1320, endFreq: 1760, duration: 0.24, gain: 0.16, delay: 0.02 });
      this._noiseBurst({ duration: 0.12, filterType: 'highpass', startFreq: 2800, endFreq: 1400, q: 1.8, gain: 0.18 });
    }
  }

  playBladeSwing(step = 1, isHeavy = false) {
    if (!this._ready()) return;
    const pitch = 1 + step * 0.1;
    // Fast fiery chain-whip & dual blade slice
    this._noiseBurst({
      duration: isHeavy ? 0.3 : 0.16,
      filterType: 'bandpass',
      startFreq: (isHeavy ? 1800 : 2200) * pitch,
      endFreq: 480,
      q: 1.6,
      gain: isHeavy ? 0.34 : 0.24
    });
    this._tone({
      type: 'sawtooth',
      startFreq: (isHeavy ? 340 : 460) * pitch,
      endFreq: 140,
      duration: isHeavy ? 0.22 : 0.12,
      gain: 0.15
    });
  }

  playChainLaunch() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.18, filterType: 'highpass', startFreq: 3200, endFreq: 1100, q: 2.0, gain: 0.28 });
    this._tone({ type: 'sawtooth', startFreq: 380, endFreq: 920, duration: 0.16, gain: 0.18 });
  }

  playChainPull() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 620, endFreq: 140, duration: 0.22, gain: 0.32 });
    this._noiseBurst({ duration: 0.2, filterType: 'bandpass', startFreq: 1900, endFreq: 500, q: 1.4, gain: 0.26 });
  }

  playSummonHowl() {
    if (!this._ready()) return;
    // Spectral Frost-Fire Direwolf howl + ethereal chord
    this._tone({ type: 'sine', startFreq: 260, endFreq: 540, duration: 0.35, gain: 0.26, attack: 0.04 });
    this._tone({ type: 'triangle', startFreq: 540, endFreq: 310, duration: 0.58, gain: 0.24, delay: 0.26 });
    this._tone({ type: 'sine', startFreq: 880, endFreq: 1320, duration: 0.52, gain: 0.14, delay: 0.06 });
    this._noiseBurst({ duration: 0.32, filterType: 'bandpass', startFreq: 1400, endFreq: 420, q: 1.6, gain: 0.2 });
  }

  playLightningChain() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.14, filterType: 'highpass', startFreq: 3600, endFreq: 1400, q: 2.2, gain: 0.3 });
    this._tone({ type: 'sawtooth', startFreq: 1200, endFreq: 280, duration: 0.12, gain: 0.16 });
  }

  playUrnSmash() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.16, filterType: 'bandpass', startFreq: 2800, endFreq: 680, q: 1.3, gain: 0.34 });
    this._tone({ type: 'triangle', startFreq: 520, endFreq: 190, duration: 0.12, gain: 0.22 });
    this._tone({ type: 'sine', startFreq: 1620, endFreq: 1980, duration: 0.14, gain: 0.12, delay: 0.05 });
  }

  playAchievement() {
    if (!this._ready()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._tone({ type: 'triangle', startFreq: f, endFreq: f, duration: 0.38, gain: 0.2, delay: idx * 0.08 });
    });
  }

  playRifleShot() {
    if (!this._ready()) return;
    // Crisp high-velocity Spirit Crossbow / Arcane Rifle snap
    this._noiseBurst({ duration: 0.085, filterType: 'bandpass', startFreq: 2600, endFreq: 720, q: 1.8, gain: 0.28 });
    this._tone({ type: 'triangle', startFreq: 420, endFreq: 130, duration: 0.09, gain: 0.22 });
    this._tone({ type: 'sine', startFreq: 1180, endFreq: 520, duration: 0.06, gain: 0.1 });
  }

  playHitMarker(isHeadshot = false) {
    if (!this._ready()) return;
    if (isHeadshot) {
      // Crisp metallic headshot ding!
      this._tone({ type: 'sine', startFreq: 1580, endFreq: 1920, duration: 0.14, gain: 0.28 });
      this._tone({ type: 'triangle', startFreq: 2450, endFreq: 2100, duration: 0.12, gain: 0.18, delay: 0.02 });
    } else {
      // Tactical Free Fire / PUBG hit-marker tick
      this._tone({ type: 'triangle', startFreq: 1120, endFreq: 680, duration: 0.055, gain: 0.2 });
    }
  }

  playReload() {
    if (!this._ready()) return;
    // Magazine click-clack
    this._tone({ type: 'square', startFreq: 380, endFreq: 240, duration: 0.07, gain: 0.12 });
    this._tone({ type: 'triangle', startFreq: 760, endFreq: 980, duration: 0.09, gain: 0.16, delay: 0.14 });
  }

  playPantherPounce() {
    if (!this._ready()) return;
    // Spectral panther roar + cyan runic dash surge
    this._tone({ type: 'sawtooth', startFreq: 280, endFreq: 95, duration: 0.44, gain: 0.28, attack: 0.01 });
    this._tone({ type: 'triangle', startFreq: 620, endFreq: 1180, duration: 0.36, gain: 0.22, delay: 0.04 });
    this._noiseBurst({ duration: 0.38, filterType: 'bandpass', startFreq: 1800, endFreq: 420, q: 1.4, gain: 0.34 });
  }

  playKillStreak(tier = 2) {
    if (!this._ready()) return;
    const base = 440 * Math.pow(1.06, Math.min(6, tier));
    this._tone({ type: 'triangle', startFreq: base, endFreq: base * 1.25, duration: 0.28, gain: 0.2 });
    this._tone({ type: 'sine', startFreq: base * 1.5, endFreq: base * 1.5, duration: 0.34, gain: 0.16, delay: 0.06 });
  }

  playFootstep(isSprint = false) {
    if (!this._ready()) return;
    const pitch = 0.9 + Math.random() * 0.22;
    this._tone({
      type: 'sine',
      startFreq: (isSprint ? 105 : 85) * pitch,
      endFreq: 42,
      duration: 0.055,
      gain: isSprint ? 0.09 : 0.055
    });
    this._noiseBurst({
      duration: 0.048,
      filterType: 'bandpass',
      startFreq: (isSprint ? 1350 : 950) * pitch,
      endFreq: 380,
      q: 1.5,
      gain: isSprint ? 0.065 : 0.04
    });
  }

  playBladeClang() {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', startFreq: 1180, endFreq: 860, duration: 0.16, gain: 0.18 });
    this._tone({ type: 'sine', startFreq: 1840, endFreq: 1520, duration: 0.19, gain: 0.14, delay: 0.01 });
    this._noiseBurst({ duration: 0.07, filterType: 'highpass', startFreq: 2800, endFreq: 1200, q: 1.8, gain: 0.16 });
  }

  playExplosion() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 115, endFreq: 26, duration: 0.65, gain: 0.62 });
    this._tone({ type: 'sawtooth', startFreq: 165, endFreq: 38, duration: 0.45, gain: 0.28 });
    this._noiseBurst({ duration: 0.62, filterType: 'lowpass', startFreq: 1400, endFreq: 95, q: 0.8, gain: 0.52 });
  }

  playAirDropChime() {
    if (!this._ready()) return;
    const notes = [587.33, 880, 1174.66, 1760];
    notes.forEach((f, idx) => {
      this._tone({ type: 'sine', startFreq: f, endFreq: f * 1.01, duration: 0.55, gain: 0.18, delay: idx * 0.07, attack: 0.02 });
    });
  }

  playPerfectDodge() {
    if (!this._ready()) return;
    this._tone({ type: 'sine', startFreq: 520, endFreq: 1240, duration: 0.24, gain: 0.26 });
    this._tone({ type: 'triangle', startFreq: 1040, endFreq: 1560, duration: 0.26, gain: 0.18, delay: 0.03 });
    this._noiseBurst({ duration: 0.18, filterType: 'highpass', startFreq: 2200, endFreq: 750, q: 1.5, gain: 0.2 });
  }

  playLaunchPad() {
    if (!this._ready()) return;
    this._noiseBurst({ duration: 0.38, filterType: 'bandpass', startFreq: 420, endFreq: 2400, q: 1.4, gain: 0.32 });
    this._tone({ type: 'sine', startFreq: 280, endFreq: 960, duration: 0.34, gain: 0.26 });
    this._tone({ type: 'triangle', startFreq: 560, endFreq: 1420, duration: 0.32, gain: 0.16, delay: 0.04 });
  }

  playWarCry() {
    if (!this._ready()) return;
    // Heroic War Horn + Panther Dual Roar + Golden Chime
    this._tone({ type: 'sawtooth', startFreq: 164.8, endFreq: 246.9, duration: 0.62, gain: 0.24, attack: 0.04 });
    this._tone({ type: 'triangle', startFreq: 329.6, endFreq: 493.9, duration: 0.58, gain: 0.22, delay: 0.03 });
    this._tone({ type: 'sine', startFreq: 659.2, endFreq: 987.8, duration: 0.52, gain: 0.16, delay: 0.08 });
    this._noiseBurst({ duration: 0.45, filterType: 'bandpass', startFreq: 1100, endFreq: 420, q: 1.1, gain: 0.26, delay: 0.05 });
  }

  playGodSlayer() {
    if (!this._ready()) return;
    // Deep thunderous shockwave + twin lightning strike + heroic brass fifth
    this._tone({ type: 'sine', startFreq: 98, endFreq: 24, duration: 0.85, gain: 0.7 });
    this._tone({ type: 'sawtooth', startFreq: 220, endFreq: 440, duration: 0.55, gain: 0.28, delay: 0.02 });
    this._tone({ type: 'triangle', startFreq: 880, endFreq: 1320, duration: 0.5, gain: 0.22, delay: 0.05 });
    this._noiseBurst({ duration: 0.68, filterType: 'bandpass', startFreq: 2600, endFreq: 220, q: 0.85, gain: 0.48 });
  }

  /** Adaptive background combat pulse: activates when >= 2 nearby enemies engage. */
  setBattleIntensity(nearbyCount = 0, active = true) {
    const target = !active || nearbyCount < 2 ? 0 : Math.min(1, (nearbyCount - 1) / 4);
    this._battleIntensity = target;
    if (target > 0 && !this._battleTimer) {
      this._battleNext = 0;
      this._battleBeat = 0;
      this._battleTimer = setInterval(() => this._scheduleBattlePulse(), 110);
    } else if (target <= 0 && this._battleTimer) {
      clearInterval(this._battleTimer);
      this._battleTimer = null;
    }
  }

  _scheduleBattlePulse() {
    if (!this.ctx || this.ctx.state !== 'running' || this._battleIntensity <= 0) return;
    const now = this.ctx.currentTime;
    if (this._battleNext < now) this._battleNext = now + 0.04;
    const stepDur = 60 / (108 + this._battleIntensity * 28) / 2;
    while (this._battleNext < now + 0.28) {
      const beat = this._battleBeat % 8;
      const delay = this._battleNext - now;
      const level = this._battleIntensity;
      if (beat === 0 || beat === 4) {
        this._tone({ type: 'sine', startFreq: 74, endFreq: 38, duration: 0.2, gain: 0.13 * level, delay });
      } else if (beat === 2 || beat === 6) {
        this._noiseBurst({ duration: 0.06, filterType: 'bandpass', startFreq: 680, endFreq: 240, q: 1.2, gain: 0.05 * level, delay });
      }
      if (level > 0.45 && (beat === 3 || beat === 7)) {
        this._tone({ type: 'triangle', startFreq: 148, endFreq: 96, duration: 0.14, gain: 0.07 * level, delay });
      }
      this._battleNext += stepDur;
      this._battleBeat++;
    }
  }
}

