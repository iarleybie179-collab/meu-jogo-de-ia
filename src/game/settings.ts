import { CharacterId } from './types';

export type GraphicsQualityPreset = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type VfxQuality = 'low' | 'medium' | 'high' | 'ultra';
export type RenderDistance = 'near' | 'medium' | 'far' | 'max';
export type ParticleQuality = 'low' | 'medium' | 'high' | 'ultra';
export type FpsLimitOption = 0 | 30 | 60 | 90 | 120;

export interface GraphicsConfig {
  shadowQuality: ShadowQuality;
  vfxQuality: VfxQuality;
  renderDistance: RenderDistance;
  particleQuality: ParticleQuality;
  vfxIntensity: number;
  powerSaver: boolean;
}

export interface GameSettings {
  selectedSkin: CharacterId;
  // Audio
  muted: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  // Performance
  showFps: boolean;
  showPerfInfo: boolean;
  graphicsQuality: GraphicsQualityPreset;
  fpsLimit: FpsLimitOption;
  powerSaver: boolean;
  // Graphics
  shadowQuality: ShadowQuality;
  vfxQuality: VfxQuality;
  renderDistance: RenderDistance;
  particleQuality: ParticleQuality;
  vfxIntensity: number;
  // Interface
  uiScale: number;
  showTouch: boolean;
  touchScale: number;
  touchOpacity: number;
  showHints: boolean;
}

const STORAGE_KEY = 'dynasty_of_shadows_settings_v1';

const VALID_SKINS: CharacterId[] = ['spartan', 'crow', 'mushroom', 'knight'];
const VALID_QUALITY: GraphicsQualityPreset[] = ['low', 'medium', 'high', 'ultra', 'custom'];
const VALID_SHADOWS: ShadowQuality[] = ['off', 'low', 'medium', 'high', 'ultra'];
const VALID_VFX: VfxQuality[] = ['low', 'medium', 'high', 'ultra'];
const VALID_DISTANCE: RenderDistance[] = ['near', 'medium', 'far', 'max'];
const VALID_PARTICLES: ParticleQuality[] = ['low', 'medium', 'high', 'ultra'];
const VALID_FPS_LIMITS: FpsLimitOption[] = [0, 30, 60, 90, 120];

export const QUALITY_PRESETS: Record<
  Exclude<GraphicsQualityPreset, 'custom'>,
  Omit<GraphicsConfig, 'powerSaver'>
> = {
  low: {
    shadowQuality: 'off',
    vfxQuality: 'low',
    renderDistance: 'near',
    particleQuality: 'low',
    vfxIntensity: 0.45,
  },
  medium: {
    shadowQuality: 'low',
    vfxQuality: 'medium',
    renderDistance: 'medium',
    particleQuality: 'medium',
    vfxIntensity: 0.75,
  },
  high: {
    shadowQuality: 'high',
    vfxQuality: 'high',
    renderDistance: 'far',
    particleQuality: 'high',
    vfxIntensity: 1.0,
  },
  ultra: {
    shadowQuality: 'ultra',
    vfxQuality: 'ultra',
    renderDistance: 'max',
    particleQuality: 'ultra',
    vfxIntensity: 1.25,
  },
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export function getDefaultSettings(): GameSettings {
  return {
    selectedSkin: 'spartan',
    muted: false,
    masterVolume: 0.9,
    musicEnabled: true,
    musicVolume: 0.55,
    sfxEnabled: true,
    sfxVolume: 1.0,
    showFps: false,
    showPerfInfo: false,
    graphicsQuality: 'high',
    fpsLimit: 0,
    powerSaver: false,
    shadowQuality: 'high',
    vfxQuality: 'high',
    renderDistance: 'far',
    particleQuality: 'high',
    vfxIntensity: 1.0,
    uiScale: 1.0,
    showTouch: detectTouchDevice(),
    touchScale: 1,
    touchOpacity: 0.85,
    showHints: true,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getGraphicsConfig(settings: GameSettings): GraphicsConfig {
  return {
    shadowQuality: settings.shadowQuality,
    vfxQuality: settings.vfxQuality,
    renderDistance: settings.renderDistance,
    particleQuality: settings.particleQuality,
    vfxIntensity: settings.vfxIntensity,
    powerSaver: settings.powerSaver,
  };
}

export function loadSettings(): GameSettings {
  const defaults = getDefaultSettings();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      selectedSkin:
        parsed.selectedSkin && VALID_SKINS.includes(parsed.selectedSkin)
          ? parsed.selectedSkin
          : defaults.selectedSkin,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? clamp(parsed.masterVolume, 0, 1)
          : defaults.masterVolume,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : defaults.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? clamp(parsed.musicVolume, 0, 1)
          : defaults.musicVolume,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : defaults.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clamp(parsed.sfxVolume, 0, 1)
          : defaults.sfxVolume,
      showFps: typeof parsed.showFps === 'boolean' ? parsed.showFps : defaults.showFps,
      showPerfInfo:
        typeof parsed.showPerfInfo === 'boolean'
          ? parsed.showPerfInfo
          : defaults.showPerfInfo,
      graphicsQuality:
        parsed.graphicsQuality && VALID_QUALITY.includes(parsed.graphicsQuality)
          ? parsed.graphicsQuality
          : defaults.graphicsQuality,
      fpsLimit:
        typeof parsed.fpsLimit === 'number' &&
        VALID_FPS_LIMITS.includes(parsed.fpsLimit as FpsLimitOption)
          ? (parsed.fpsLimit as FpsLimitOption)
          : defaults.fpsLimit,
      powerSaver:
        typeof parsed.powerSaver === 'boolean'
          ? parsed.powerSaver
          : defaults.powerSaver,
      shadowQuality:
        parsed.shadowQuality && VALID_SHADOWS.includes(parsed.shadowQuality)
          ? parsed.shadowQuality
          : defaults.shadowQuality,
      vfxQuality:
        parsed.vfxQuality && VALID_VFX.includes(parsed.vfxQuality)
          ? parsed.vfxQuality
          : defaults.vfxQuality,
      renderDistance:
        parsed.renderDistance && VALID_DISTANCE.includes(parsed.renderDistance)
          ? parsed.renderDistance
          : defaults.renderDistance,
      particleQuality:
        parsed.particleQuality && VALID_PARTICLES.includes(parsed.particleQuality)
          ? parsed.particleQuality
          : defaults.particleQuality,
      vfxIntensity:
        typeof parsed.vfxIntensity === 'number'
          ? clamp(parsed.vfxIntensity, 0.25, 1.5)
          : defaults.vfxIntensity,
      uiScale:
        typeof parsed.uiScale === 'number'
          ? clamp(parsed.uiScale, 0.85, 1.15)
          : defaults.uiScale,
      showTouch:
        typeof parsed.showTouch === 'boolean' ? parsed.showTouch : defaults.showTouch,
      touchScale:
        typeof parsed.touchScale === 'number'
          ? clamp(parsed.touchScale, 0.8, 1.3)
          : defaults.touchScale,
      touchOpacity:
        typeof parsed.touchOpacity === 'number'
          ? clamp(parsed.touchOpacity, 0.4, 1)
          : defaults.touchOpacity,
      showHints:
        typeof parsed.showHints === 'boolean' ? parsed.showHints : defaults.showHints,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
