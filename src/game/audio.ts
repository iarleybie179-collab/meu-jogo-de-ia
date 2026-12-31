const MENU_THEME_URLS = [
  '/assets/audio/dynasty_theme.ogg',
  '/assets/audio/dynasty_theme.mp3',
];
const EXPECTED_LOOP_SEC = (24 * 4 * 60) / 62;

const MENU_MUSIC_CEILING = 0.34;

type UiSfxKey =
  | 'nav0'
  | 'nav1'
  | 'nav2'
  | 'confirm'
  | 'open'
  | 'back'
  | 'toggleOn'
  | 'toggleOff'
  | 'adjust';

const UI_SFX_FILES: Record<UiSfxKey, string> = {
  nav0: 'ui_nav_0',
  nav1: 'ui_nav_1',
  nav2: 'ui_nav_2',
  confirm: 'ui_confirm',
  open: 'ui_open',
  back: 'ui_back',
  toggleOn: 'ui_toggle_on',
  toggleOff: 'ui_toggle_off',
  adjust: 'ui_adjust',
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private uiSfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private masterVolume = 0.9;
  private sfxEnabled = true;
  private sfxVolume = 1.0;
  private musicEnabled = true;
  private musicVolume = 0.55;
  private stepAccum = 0;
  private lastHoverAt = 0;
  private lastChangeAt = 0;
  private lastNavAt = 0;
  private lastActionAt = 0;
  private navIndex = 0;
  private duckTimer: number | null = null;

  private uiBuffers: Partial<Record<UiSfxKey, AudioBuffer>> = {};
  private uiPreloadStarted = false;
  private activeNavVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private activeActionVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  private musicBuffer: AudioBuffer | null = null;
  private musicLoadPromise: Promise<AudioBuffer | null> | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private menuMusicWanted = false;
  private pendingFadeInSec = 2.0;
  private stopTimer: number | null = null;
  private unlockCleanup: (() => void) | null = null;

  private getOrCreateGraph(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.uiSfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0, this.ctx.currentTime);

      // Transparent master limiter prevents distortion and clipping when SFX & music sum
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.setValueAtTime(-3.0, this.ctx.currentTime);
      this.limiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.limiter.ratio.setValueAtTime(10, this.ctx.currentTime);
      this.limiter.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.limiter.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.sfxGain.connect(this.masterGain);
      this.uiSfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);
      this.syncGains();
      this.preloadUiBuffers();
    }
    return this.ctx;
  }

  private preloadUiBuffers() {
    if (this.uiPreloadStarted) return;
    const ctx = this.ctx;
    if (!ctx) return;
    this.uiPreloadStarted = true;

    (Object.keys(UI_SFX_FILES) as UiSfxKey[]).forEach((key) => {
      const baseName = UI_SFX_FILES[key];
      void (async () => {
        for (const ext of ['ogg', 'mp3'] as const) {
          try {
            const res = await fetch(`/assets/audio/${baseName}.${ext}`);
            if (!res.ok) continue;
            const raw = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(raw);
            this.uiBuffers[key] = decoded;
            return;
          } catch {
            // Try next codec fallback
          }
        }
      })();
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.getOrCreateGraph();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private getOutputNode(): AudioNode | null {
    if (this.muted || !this.sfxEnabled) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.sfxGain ?? ctx.destination;
  }

  private getEffectiveMusicVolume(): number {
    return this.musicVolume * MENU_MUSIC_CEILING;
  }

  private syncGains() {
    if (!this.ctx || !this.masterGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.015);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.012);
    if (this.uiSfxGain) {
      this.uiSfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.01);
    }
    if (this.musicGain && this.musicSource && this.musicEnabled && !this.muted) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicVolume(), now, 0.04);
    }
  }

  /** Briefly ducks menu music slightly underneath decisive UI SFX so buttons stay crystal-clear */
  private duckMusicBriefly(factor = 0.54, holdMs = 240) {
    if (!this.ctx || !this.musicGain || !this.musicSource || !this.musicEnabled || this.muted) return;
    const base = this.getEffectiveMusicVolume();
    if (base <= 0.001) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(base * factor, now, 0.014);

    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
    }
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      if (!this.ctx || !this.musicGain || !this.musicSource || !this.musicEnabled || this.muted) return;
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicVolume(), this.ctx.currentTime, 0.16);
    }, holdMs);
  }

  private fadeOutVoice(
    voice: { source: AudioBufferSourceNode; gain: GainNode } | null,
    now: number,
    fadeSec = 0.014
  ) {
    if (!voice) return;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      voice.source.stop(now + fadeSec + 0.008);
    } catch {
      // Voice already ended
    }
  }

  private playUiBuffer(
    key: UiSfxKey,
    gainLevel = 0.96,
    channel: 'nav' | 'action' | 'adjust' = 'action'
  ) {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.uiSfxGain ?? this.sfxGain ?? ctx.destination;
    const buffer = this.uiBuffers[key];
    if (!buffer) return;

    const now = ctx.currentTime + 0.001;
    if (channel === 'nav') {
      this.fadeOutVoice(this.activeNavVoice, now, 0.012);
    } else if (channel === 'action') {
      this.fadeOutVoice(this.activeNavVoice, now, 0.01);
      this.fadeOutVoice(this.activeActionVoice, now, 0.016);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, now);

    src.connect(gain);
    gain.connect(out);
    src.start(now);

    const voice = { source: src, gain };
    if (channel === 'nav') {
      this.activeNavVoice = voice;
      src.onended = () => {
        if (this.activeNavVoice === voice) this.activeNavVoice = null;
      };
    } else if (channel === 'action') {
      this.activeActionVoice = voice;
      src.onended = () => {
        if (this.activeActionVoice === voice) this.activeActionVoice = null;
      };
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.syncGains();
    if (!muted && this.menuMusicWanted && this.musicEnabled) {
      void this.tryStartOrResumeMenuMusic(1.0);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
    this.syncGains();
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.fadeOutActiveMusicSource(0.35);
    } else if (this.menuMusicWanted && !this.muted) {
      void this.tryStartOrResumeMenuMusic(1.2);
    }
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.musicGain && this.musicSource && this.musicEnabled && !this.muted) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicVolume(), now, 0.035);
    }
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume()
        .then(() => {
          if (this.menuMusicWanted && this.musicEnabled && !this.muted && !this.musicSource) {
            void this.tryStartOrResumeMenuMusic(this.pendingFadeInSec);
          }
        })
        .catch(() => {});
    }
  }

  public preloadMenuMusic(): Promise<AudioBuffer | null> {
    if (this.musicBuffer) return Promise.resolve(this.musicBuffer);
    if (this.musicLoadPromise) return this.musicLoadPromise;

    const ctx = this.getOrCreateGraph();
    if (!ctx) return Promise.resolve(null);

    this.musicLoadPromise = (async () => {
      for (const url of MENU_THEME_URLS) {
        try {
          const response = await fetch(url);
          if (!response.ok) continue;
          const raw = await response.arrayBuffer();
          const decoded = await ctx.decodeAudioData(raw);
          this.musicBuffer = decoded;
          return decoded;
        } catch {
          // Try next codec fallback (e.g., MP3 for Safari if OGG fails)
        }
      }
      this.musicLoadPromise = null;
      return null;
    })();

    return this.musicLoadPromise;
  }

  public startMenuMusic(fadeInSec = 2.0) {
    this.menuMusicWanted = true;
    this.pendingFadeInSec = fadeInSec;
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.muted || !this.musicEnabled) return;
    void this.tryStartOrResumeMenuMusic(fadeInSec);
  }

  public stopMenuMusic(fadeOutSec = 0.75) {
    this.menuMusicWanted = false;
    this.clearUnlockListeners();
    this.fadeOutActiveMusicSource(fadeOutSec);
  }

  private fadeOutActiveMusicSource(fadeOutSec: number) {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    const source = this.musicSource;
    const ctx = this.ctx;
    const gain = this.musicGain;
    if (!source || !ctx || !gain) return;

    const now = ctx.currentTime;
    const fade = Math.max(0.05, fadeOutSec);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.linearRampToValueAtTime(0.0001, now + fade);

    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = null;
      if (this.menuMusicWanted && this.musicEnabled && !this.muted) return;
      if (this.musicSource === source) {
        try {
          source.stop();
        } catch {
          // Already stopped
        }
        try {
          source.disconnect();
        } catch {
          // Already disconnected
        }
        this.musicSource = null;
      }
    }, Math.ceil(fade * 1000) + 60);
  }

  private clearUnlockListeners() {
    if (this.unlockCleanup) {
      this.unlockCleanup();
      this.unlockCleanup = null;
    }
  }

  private bindUnlockListeners() {
    if (this.unlockCleanup || typeof window === 'undefined') return;
    const onGesture = () => {
      this.clearUnlockListeners();
      if (!this.menuMusicWanted || !this.musicEnabled || this.muted) return;
      const ctx = this.getOrCreateGraph();
      if (!ctx) return;
      ctx.resume()
        .then(() => {
          if (this.menuMusicWanted && this.musicEnabled && !this.muted) {
            void this.tryStartOrResumeMenuMusic(this.pendingFadeInSec);
          }
        })
        .catch(() => {});
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchstart', 'keydown'];
    events.forEach((ev) => window.addEventListener(ev, onGesture, { passive: true }));
    this.unlockCleanup = () => {
      events.forEach((ev) => window.removeEventListener(ev, onGesture));
    };
  }

  private async tryStartOrResumeMenuMusic(fadeInSec: number) {
    const ctx = this.getOrCreateGraph();
    if (!ctx || !this.musicGain) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Autoplay policy blocked resume before user interaction
      }
    }

    const buffer = await this.preloadMenuMusic();
    if (!buffer || !this.menuMusicWanted || !this.musicEnabled || this.muted) return;

    if (ctx.state !== 'running') {
      this.bindUnlockListeners();
      return;
    }

    this.clearUnlockListeners();
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    const now = ctx.currentTime;
    const fade = Math.max(0.2, fadeInSec);
    const targetVol = this.getEffectiveMusicVolume();

    if (this.musicSource) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
      this.musicGain.gain.linearRampToValueAtTime(targetVol, now + fade);
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    // Trim encoder delay/padding seamlessly if a fallback MP3 codec was decoded
    if (buffer.duration - EXPECTED_LOOP_SEC > 0.015) {
      const excess = buffer.duration - EXPECTED_LOOP_SEC;
      const trimStart = Math.min(0.03, excess * 0.45);
      source.loopStart = trimStart;
      source.loopEnd = Math.min(buffer.duration, trimStart + EXPECTED_LOOP_SEC);
    }

    source.connect(this.musicGain);
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(0.0001, now);
    this.musicGain.gain.linearRampToValueAtTime(targetVol, now + fade);
    source.start(now, source.loopStart || 0);
    this.musicSource = source;
  }

  /** Refined dark-oak & wrought-iron navigation foley (3 natural variations) */
  public playUiNav() {
    const perfNow = performance.now();
    if (perfNow - this.lastNavAt < 55) return;
    this.lastNavAt = perfNow;

    const keys: UiSfxKey[] = ['nav0', 'nav1', 'nav2'];
    const key = keys[this.navIndex % keys.length];
    this.navIndex = (this.navIndex + 1) % keys.length;
    this.playUiBuffer(key, 0.92, 'nav');
  }

  /** Weighty dark-steel & stone seal impact with atmospheric resonance */
  public playUiConfirm() {
    const perfNow = performance.now();
    if (perfNow - this.lastActionAt < 75) return;
    this.lastActionAt = perfNow;

    this.duckMusicBriefly(0.54, 280);
    this.playUiBuffer('confirm', 1.0, 'action');
  }

  /** Heavy dark-iron clasp & sanctuary breath when opening Options or Credits */
  public playUiOpenPanel() {
    const perfNow = performance.now();
    if (perfNow - this.lastActionAt < 75) return;
    this.lastActionAt = perfNow;

    this.duckMusicBriefly(0.56, 260);
    this.playUiBuffer('open', 0.96, 'action');
  }

  /** Calm wood-and-stone return foley for Voltar / Escape */
  public playUiBack() {
    this.playUiClose();
  }

  /** Crisp mechanical brass/wood dial tick for sliders & selectors */
  public playUiAdjust() {
    this.playUiChange();
  }

  public playUiSelect(kind: 'options' | 'tab' | 'confirm' = 'confirm') {
    if (kind === 'options') {
      this.playUiOpenPanel();
      return;
    }
    if (kind === 'tab') {
      this.playUiNav();
      return;
    }
    this.playUiConfirm();
  }

  /** Distinct organic clasp engagement / release for toggles */
  public playUiToggle(enabled: boolean) {
    const perfNow = performance.now();
    if (perfNow - this.lastActionAt < 65) return;
    this.lastActionAt = perfNow;

    this.playUiBuffer(enabled ? 'toggleOn' : 'toggleOff', 0.94, 'action');
  }

  public playUiChange() {
    const perfNow = performance.now();
    if (perfNow - this.lastChangeAt < 52) return;
    this.lastChangeAt = perfNow;

    this.playUiBuffer('adjust', 0.86, 'adjust');
  }

  public playUiClose() {
    const perfNow = performance.now();
    if (perfNow - this.lastActionAt < 75) return;
    this.lastActionAt = perfNow;

    this.duckMusicBriefly(0.65, 190);
    this.playUiBuffer('back', 0.94, 'action');
  }

  public playUiHover() {
    const perfNow = performance.now();
    if (perfNow - this.lastHoverAt < 95) return;
    this.lastHoverAt = perfNow;

    if (this.muted || !this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    this.playUiBuffer('adjust', 0.38, 'nav');
  }

  public playUiClick(confirm = false) {
    if (confirm) {
      this.playUiConfirm();
    } else {
      this.playUiBack();
    }
  }

  public playIntroPulse(kind: 'energy' | 'impact') {
    try {
      const ctx = this.ensureContext();
      const out = this.getOutputNode();
      if (!ctx || !out || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      if (kind === 'energy') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.65);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.9);
      } else {
        // Low cinematic sub-thump + soft crystalline overtone
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(125, now);
        sub.frequency.exponentialRampToValueAtTime(42, now + 0.45);

        const subGain = ctx.createGain();
        subGain.gain.setValueAtTime(0.18, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

        sub.connect(subGain);
        subGain.connect(out);
        sub.start(now);
        sub.stop(now + 0.55);

        const shimmer = ctx.createOscillator();
        shimmer.type = 'triangle';
        shimmer.frequency.setValueAtTime(523.25, now);
        shimmer.frequency.exponentialRampToValueAtTime(783.99, now + 0.5);

        const shimmerGain = ctx.createGain();
        shimmerGain.gain.setValueAtTime(0.055, now);
        shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

        shimmer.connect(shimmerGain);
        shimmerGain.connect(out);
        shimmer.start(now);
        shimmer.stop(now + 0.62);
      }
    } catch {
      // Ignore autoplay restrictions
    }
  }

  public playSlash(comboStep: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Filtered noise whoosh
    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = 650 + comboStep * 180;
    filter.frequency.setValueAtTime(baseFreq * 1.4, now);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.13);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    noise.start(now);

    // Subtle steel ring
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 + comboStep * 90, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.1);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.06, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(oscGain);
    oscGain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playHit(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(heavy ? 185 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.16 : 0.1));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.18 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.11));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(heavy ? 950 : 1200, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playParry() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    [880, 1320].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.25);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.getOutputNode() ?? ctx.destination);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.29);
    });
  }

  public playDash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.17);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    noise.start(now);
  }

  public playJump(isDouble = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDouble ? 240 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(isDouble ? 480 : 320, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playStep(dt: number) {
    this.stepAccum += dt;
    if (this.stepAccum < 0.23) return;
    this.stepAccum = 0;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.045);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playChest() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33]; // D minor-major gothic arpeggio
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + i * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.35);

      osc.connect(gain);
      gain.connect(this.getOutputNode() ?? ctx.destination);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.36);
    });
  }

  public playHeal() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.28);
      osc.connect(gain);
      gain.connect(this.getOutputNode() ?? ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.3);
    });
  }

  public playCrescent() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playHurt() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain);
    gain.connect(this.getOutputNode() ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export const soundEngine = new SoundEngine();
