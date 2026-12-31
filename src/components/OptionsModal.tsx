import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Flame,
  Gauge,
  Maximize,
  Minimize,
  Music,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  FpsLimitOption,
  GameSettings,
  GraphicsQualityPreset,
  ParticleQuality,
  QUALITY_PRESETS,
  RenderDistance,
  ShadowQuality,
  VfxQuality,
} from '../game/settings';
import { PerfMetrics } from './PerfOverlay';

type OptionsTab = 'performance' | 'graphics' | 'audio' | 'interface';
type FocusArea = 'tabs' | 'row' | 'footer';
type FooterTarget = 'reset' | 'back';

interface OptionsModalProps {
  settings: GameSettings;
  perfMetrics: PerfMetrics;
  compact?: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const TAB_ORDER: OptionsTab[] = ['performance', 'graphics', 'audio', 'interface'];

const QUALITY_OPTIONS: Array<{ id: Exclude<GraphicsQualityPreset, 'custom'>; label: string }> = [
  { id: 'low', label: 'Baixa' },
  { id: 'medium', label: 'Média' },
  { id: 'high', label: 'Alta' },
  { id: 'ultra', label: 'Ultra' },
];

const FPS_OPTIONS: Array<{ id: FpsLimitOption; label: string }> = [
  { id: 30, label: '30' },
  { id: 60, label: '60' },
  { id: 90, label: '90' },
  { id: 120, label: '120' },
  { id: 0, label: 'Sem Limite' },
];

const SHADOW_OPTIONS: Array<{ id: ShadowQuality; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Baixa' },
  { id: 'medium', label: 'Média' },
  { id: 'high', label: 'Alta' },
  { id: 'ultra', label: 'Ultra' },
];

const VFX_OPTIONS: Array<{ id: VfxQuality; label: string }> = [
  { id: 'low', label: 'Baixa' },
  { id: 'medium', label: 'Média' },
  { id: 'high', label: 'Alta' },
  { id: 'ultra', label: 'Ultra' },
];

const DISTANCE_OPTIONS: Array<{ id: RenderDistance; label: string }> = [
  { id: 'near', label: 'Curta' },
  { id: 'medium', label: 'Média' },
  { id: 'far', label: 'Longa' },
  { id: 'max', label: 'Máxima' },
];

const PARTICLE_OPTIONS: Array<{ id: ParticleQuality; label: string }> = [
  { id: 'low', label: 'Baixa' },
  { id: 'medium', label: 'Média' },
  { id: 'high', label: 'Alta' },
  { id: 'ultra', label: 'Ultra' },
];

const TAB_ROW_COUNTS: Record<OptionsTab, number> = {
  performance: 5,
  graphics: 5,
  audio: 6,
  interface: 6,
};

function clampVal(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export const OptionsModal: React.FC<OptionsModalProps> = ({
  settings,
  perfMetrics,
  compact = false,
  onUpdateSettings,
  onResetDefaults,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<OptionsTab>('performance');
  const [focusArea, setFocusArea] = useState<FocusArea>('row');
  const [focusedRow, setFocusedRow] = useState<number>(0);
  const [footerTarget, setFooterTarget] = useState<FooterTarget>('back');

  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const lastTouchAtRef = useRef<number>(0);

  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled
    );

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('fullscreenchange', onFsChange);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (focusArea === 'row') {
      const el = rowRefs.current[focusedRow];
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusArea, focusedRow, activeTab]);

  const triggerClose = useCallback(() => {
    if (closing) return;
    soundEngine.unlock();
    soundEngine.playUiBack();
    setClosing(true);
    setVisible(false);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [closing, onClose]);

  const handleToggleFullscreen = useCallback(async () => {
    soundEngine.unlock();
    if (!fullscreenSupported) {
      soundEngine.playUiAdjust();
      setFullscreenError('Tela cheia indisponível neste navegador.');
      return;
    }
    setFullscreenError(null);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        soundEngine.playUiToggle(true);
      } else {
        await document.exitFullscreen();
        soundEngine.playUiToggle(false);
      }
    } catch {
      soundEngine.playUiAdjust();
      setFullscreenError('Bloqueado pela política da janela atual.');
    }
  }, [fullscreenSupported]);

  const applyPreset = useCallback(
    (preset: Exclude<GraphicsQualityPreset, 'custom'>) => {
      soundEngine.unlock();
      soundEngine.playUiAdjust();
      onUpdateSettings({
        graphicsQuality: preset,
        ...QUALITY_PRESETS[preset],
      });
    },
    [onUpdateSettings]
  );

  const handleGraphicsPatch = useCallback(
    (patch: Partial<GameSettings>) => {
      soundEngine.unlock();
      soundEngine.playUiAdjust();
      onUpdateSettings({
        ...patch,
        graphicsQuality: 'custom',
      });
    },
    [onUpdateSettings]
  );

  const handleReset = useCallback(() => {
    soundEngine.unlock();
    onResetDefaults();
    soundEngine.playUiConfirm();
  }, [onResetDefaults]);

  const focusRow = useCallback((rowIdx: number, playNav = true) => {
    if (playNav && (focusArea !== 'row' || focusedRow !== rowIdx)) {
      soundEngine.unlock();
      soundEngine.playUiNav();
    }
    setFocusArea('row');
    setFocusedRow(rowIdx);
  }, [focusArea, focusedRow]);

  const switchTab = useCallback(
    (nextTab: OptionsTab, keepTabFocus = false) => {
      if (nextTab !== activeTab) {
        soundEngine.unlock();
        soundEngine.playUiNav();
        setActiveTab(nextTab);
        setFocusedRow(0);
      }
      if (keepTabFocus) {
        setFocusArea('tabs');
      }
    },
    [activeTab]
  );

  const maxSupportedHz = perfMetrics.detectedHz;
  const hasRestrictedFps = maxSupportedHz < 85 || maxSupportedHz < 115;

  const cycleOption = <T,>(
    list: Array<{ id: T; disabled?: boolean }>,
    current: T,
    dir: 1 | -1
  ): T => {
    const enabled = list.filter((o) => !o.disabled);
    if (enabled.length === 0) return current;
    const idx = enabled.findIndex((o) => o.id === current);
    const baseIdx = idx === -1 ? 0 : idx;
    const nextIdx = (baseIdx + dir + enabled.length) % enabled.length;
    return enabled[nextIdx].id;
  };

  // Full keyboard navigation (ArrowUp/Down/Left/Right/Enter/Escape) with blue highlight tracking
  const adjustOrActivateFocusedRow = useCallback(
    (action: 'enter' | 'left' | 'right') => {
      const dir: 1 | -1 = action === 'left' ? -1 : 1;

      if (activeTab === 'performance') {
        if (focusedRow === 0) {
          const next = !settings.showFps;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ showFps: next });
        } else if (focusedRow === 1) {
          const next = !settings.showPerfInfo;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ showPerfInfo: next });
        } else if (focusedRow === 2) {
          const cur =
            settings.graphicsQuality === 'custom' ? 'high' : settings.graphicsQuality;
          const nextPreset = cycleOption(QUALITY_OPTIONS, cur, dir);
          applyPreset(nextPreset);
        } else if (focusedRow === 3) {
          const fpsOpts = FPS_OPTIONS.map((o) => ({
            ...o,
            disabled: o.id !== 0 && o.id > maxSupportedHz + 8,
          }));
          const nextFps = cycleOption(fpsOpts, settings.fpsLimit, dir);
          soundEngine.playUiAdjust();
          onUpdateSettings({ fpsLimit: nextFps });
        } else if (focusedRow === 4) {
          const next = !settings.powerSaver;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ powerSaver: next });
        }
        return;
      }

      if (activeTab === 'graphics') {
        if (focusedRow === 0) {
          handleGraphicsPatch({
            shadowQuality: cycleOption(SHADOW_OPTIONS, settings.shadowQuality, dir),
          });
        } else if (focusedRow === 1) {
          handleGraphicsPatch({
            vfxQuality: cycleOption(VFX_OPTIONS, settings.vfxQuality, dir),
          });
        } else if (focusedRow === 2) {
          handleGraphicsPatch({
            renderDistance: cycleOption(DISTANCE_OPTIONS, settings.renderDistance, dir),
          });
        } else if (focusedRow === 3) {
          handleGraphicsPatch({
            particleQuality: cycleOption(PARTICLE_OPTIONS, settings.particleQuality, dir),
          });
        } else if (focusedRow === 4 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.vfxIntensity * 100) + dir * 5, 25, 150);
          soundEngine.playUiAdjust();
          onUpdateSettings({ vfxIntensity: nextPct / 100, graphicsQuality: 'custom' });
        }
        return;
      }

      if (activeTab === 'audio') {
        if (focusedRow === 0) {
          const nextMuted = !settings.muted;
          if (!nextMuted) soundEngine.setMuted(false);
          onUpdateSettings({ muted: nextMuted });
          if (!nextMuted) soundEngine.playUiToggle(true);
        } else if (focusedRow === 1 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.masterVolume * 100) + dir * 5, 0, 100);
          const nextVol = nextPct / 100;
          soundEngine.setMasterVolume(nextVol);
          soundEngine.playUiAdjust();
          onUpdateSettings({ masterVolume: nextVol });
        } else if (focusedRow === 2) {
          const next = !settings.musicEnabled;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ musicEnabled: next });
        } else if (focusedRow === 3 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.musicVolume * 100) + dir * 5, 0, 100);
          soundEngine.playUiAdjust();
          onUpdateSettings({ musicVolume: nextPct / 100 });
        } else if (focusedRow === 4) {
          const next = !settings.sfxEnabled;
          if (next) {
            onUpdateSettings({ sfxEnabled: true });
            soundEngine.setSfxEnabled(true);
            soundEngine.playUiToggle(true);
          } else {
            soundEngine.playUiToggle(false);
            onUpdateSettings({ sfxEnabled: false });
          }
        } else if (focusedRow === 5 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.sfxVolume * 100) + dir * 5, 0, 100);
          const nextVol = nextPct / 100;
          soundEngine.setSfxVolume(nextVol);
          soundEngine.playUiAdjust();
          onUpdateSettings({ sfxVolume: nextVol });
        }
        return;
      }

      if (activeTab === 'interface') {
        if (focusedRow === 0 && action === 'enter') {
          void handleToggleFullscreen();
        } else if (focusedRow === 1 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.uiScale * 100) + dir * 5, 85, 115);
          soundEngine.playUiAdjust();
          onUpdateSettings({ uiScale: nextPct / 100 });
        } else if (focusedRow === 2) {
          const next = !settings.showTouch;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ showTouch: next });
        } else if (focusedRow === 3 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.touchScale * 100) + dir * 5, 80, 130);
          soundEngine.playUiAdjust();
          onUpdateSettings({ touchScale: nextPct / 100 });
        } else if (focusedRow === 4 && action !== 'enter') {
          const nextPct = clampVal(Math.round(settings.touchOpacity * 100) + dir * 5, 40, 100);
          soundEngine.playUiAdjust();
          onUpdateSettings({ touchOpacity: nextPct / 100 });
        } else if (focusedRow === 5) {
          const next = !settings.showHints;
          soundEngine.playUiToggle(next);
          onUpdateSettings({ showHints: next });
        }
      }
    },
    [
      activeTab,
      applyPreset,
      focusedRow,
      handleGraphicsPatch,
      handleToggleFullscreen,
      maxSupportedHz,
      onUpdateSettings,
      settings,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        triggerClose();
        return;
      }

      const rowCount = TAB_ROW_COUNTS[activeTab];

      if (e.code === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        soundEngine.playUiNav();
        if (focusArea === 'footer') {
          setFocusArea('row');
          setFocusedRow(rowCount - 1);
        } else if (focusArea === 'row') {
          if (focusedRow > 0) {
            setFocusedRow(focusedRow - 1);
          } else {
            setFocusArea('tabs');
          }
        } else {
          setFocusArea('footer');
          setFooterTarget('back');
        }
        return;
      }

      if (e.code === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        soundEngine.playUiNav();
        if (focusArea === 'tabs') {
          setFocusArea('row');
          setFocusedRow(0);
        } else if (focusArea === 'row') {
          if (focusedRow < rowCount - 1) {
            setFocusedRow(focusedRow + 1);
          } else {
            setFocusArea('footer');
            setFooterTarget('back');
          }
        } else {
          setFocusArea('tabs');
        }
        return;
      }

      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        if (focusArea === 'tabs') {
          const curIdx = TAB_ORDER.indexOf(activeTab);
          const nextTab = TAB_ORDER[(curIdx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
          switchTab(nextTab, true);
        } else if (focusArea === 'footer') {
          soundEngine.playUiNav();
          setFooterTarget((prev) => (prev === 'back' ? 'reset' : 'back'));
        } else {
          adjustOrActivateFocusedRow('left');
        }
        return;
      }

      if (e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        if (focusArea === 'tabs') {
          const curIdx = TAB_ORDER.indexOf(activeTab);
          const nextTab = TAB_ORDER[(curIdx + 1) % TAB_ORDER.length];
          switchTab(nextTab, true);
        } else if (focusArea === 'footer') {
          soundEngine.playUiNav();
          setFooterTarget((prev) => (prev === 'back' ? 'reset' : 'back'));
        } else {
          adjustOrActivateFocusedRow('right');
        }
        return;
      }

      if (e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        if (focusArea === 'tabs') {
          soundEngine.playUiNav();
          setFocusArea('row');
          setFocusedRow(0);
        } else if (focusArea === 'footer') {
          if (footerTarget === 'back') {
            triggerClose();
          } else {
            handleReset();
          }
        } else {
          adjustOrActivateFocusedRow('enter');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeTab,
    adjustOrActivateFocusedRow,
    focusArea,
    focusedRow,
    footerTarget,
    handleReset,
    switchTab,
    triggerClose,
  ]);

  const masterPct = Math.round(settings.masterVolume * 100);
  const musicPct = Math.round(settings.musicVolume * 100);
  const sfxPct = Math.round(settings.sfxVolume * 100);
  const vfxPct = Math.round(settings.vfxIntensity * 100);
  const uiScalePct = Math.round(settings.uiScale * 100);
  const touchScalePct = Math.round(settings.touchScale * 100);
  const touchOpacityPct = Math.round(settings.touchOpacity * 100);

  const tabs: Array<{ id: OptionsTab; label: string; Icon: React.FC<{ className?: string }> }> = [
    { id: 'performance', label: 'Desempenho', Icon: Gauge },
    { id: 'graphics', label: 'Gráficos', Icon: Flame },
    { id: 'audio', label: 'Áudio', Icon: Music },
    { id: 'interface', label: 'Interface', Icon: Shield },
  ];

  // Wraps any setting row with the exclusive Dead Cells-inspired pulsing blue selection state
  const wrapRow = (rowIdx: number, content: React.ReactNode) => {
    const isFocused = focusArea === 'row' && focusedRow === rowIdx;
    return (
      <div
        ref={(el) => {
          rowRefs.current[rowIdx] = el;
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') {
            lastTouchAtRef.current = performance.now();
            soundEngine.unlock();
            const onInteractive = Boolean(
              (e.target as HTMLElement | null)?.closest('button, input, label')
            );
            focusRow(rowIdx, !onInteractive);
          } else {
            focusRow(rowIdx, true);
          }
        }}
        onMouseEnter={() => {
          if (performance.now() - lastTouchAtRef.current < 700) return;
          focusRow(rowIdx, true);
        }}
        className={`relative overflow-hidden border transition-all duration-150 ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } ${
          isFocused
            ? 'dc-selected-enter border-[#38bdf8] bg-gradient-to-r from-[#0e2340]/92 via-[#0c1a30]/92 to-[#091220]/90'
            : 'border-[#1d2636] bg-[#0a0e16]/75'
        }`}
      >
        {isFocused && (
          <>
            <span
              aria-hidden="true"
              className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-[#bae6fd] via-[#38bdf8] to-[#0284c7] shadow-[0_0_10px_rgba(56,189,248,0.9)]"
            />
            <span
              aria-hidden="true"
              className="dc-selected-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#7dd3fc]/20 to-transparent"
            />
          </>
        )}
        <div className="relative z-10">{content}</div>
      </div>
    );
  };

  const renderToggleRow = (
    rowIdx: number,
    title: string,
    subtitle: string | undefined,
    enabled: boolean,
    onToggle: () => void,
    onText = 'Ativado',
    offText = 'Desativado',
    disabled = false
  ) => {
    const isFocused = focusArea === 'row' && focusedRow === rowIdx;
    return wrapRow(
      rowIdx,
      <div className={`flex items-center justify-between gap-2.5 ${disabled ? 'opacity-50' : ''}`}>
        <div className="min-w-0">
          <div
            className={`font-medium leading-tight transition-colors ${
              compact ? 'text-xs' : 'text-[13px]'
            } ${
              isFocused
                ? 'text-[#e0f2fe] drop-shadow-[0_0_8px_rgba(56,189,248,0.55)]'
                : 'text-slate-200'
            }`}
          >
            {title}
          </div>
          {subtitle && !compact && (
            <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{subtitle}</div>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            soundEngine.unlock();
            focusRow(rowIdx, false);
            onToggle();
          }}
          className={`flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border px-2.5 font-semibold tracking-wider uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
            compact ? 'min-h-[32px] min-w-[92px] text-[10px]' : 'min-h-[36px] min-w-[106px] text-[11px]'
          } ${
            enabled
              ? 'border-[#38bdf8]/85 bg-gradient-to-b from-[#133052] to-[#0b1b30] text-[#e0f2fe] shadow-[0_0_10px_rgba(56,189,248,0.28)]'
              : 'border-[#334056] bg-[#0e141f] text-slate-400'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rotate-45 border transition-colors ${
              enabled
                ? 'border-[#bae6fd] bg-[#38bdf8] shadow-[0_0_6px_rgba(56,189,248,0.85)]'
                : 'border-slate-500 bg-transparent'
            }`}
          />
          <span>{enabled ? onText : offText}</span>
        </button>
      </div>
    );
  };

  const renderSegmented = <T extends string | number>(
    rowIdx: number,
    label: string,
    subtitle: string | undefined,
    options: Array<{ id: T; label: string; disabled?: boolean; title?: string }>,
    activeValue: T,
    onSelect: (val: T) => void,
    gridClass?: string
  ) => {
    const isFocused = focusArea === 'row' && focusedRow === rowIdx;
    return wrapRow(
      rowIdx,
      <div className="space-y-1.5">
        <div>
          <div
            className={`font-medium leading-tight transition-colors ${
              compact ? 'text-xs' : 'text-[13px]'
            } ${
              isFocused
                ? 'text-[#e0f2fe] drop-shadow-[0_0_8px_rgba(56,189,248,0.55)]'
                : 'text-slate-200'
            }`}
          >
            {label}
          </div>
          {subtitle && !compact && (
            <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{subtitle}</div>
          )}
        </div>
        <div className={gridClass ?? 'grid grid-flow-col auto-cols-fr gap-1'}>
          {options.map((opt) => {
            const isActive = opt.id === activeValue;
            const isDisabled = Boolean(opt.disabled);
            return (
              <button
                key={String(opt.id)}
                type="button"
                disabled={isDisabled}
                title={opt.title}
                onClick={() => {
                  soundEngine.unlock();
                  focusRow(rowIdx, false);
                  onSelect(opt.id);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1 border font-semibold tracking-wider uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
                  compact ? 'min-h-[30px] px-1 text-[9.5px]' : 'min-h-[36px] px-1.5 text-[10.5px]'
                } ${
                  isDisabled
                    ? 'cursor-not-allowed border-[#232b38] bg-[#0b0f16] text-slate-600'
                    : isActive
                      ? 'border-[#38bdf8]/90 bg-gradient-to-b from-[#16365c] via-[#102642] to-[#0a182b] text-[#e0f2fe] shadow-[0_0_10px_rgba(56,189,248,0.28)]'
                      : 'border-[#2f3b4f] bg-[#0d131d] text-slate-400 hover:border-[#4c6282] hover:text-slate-200'
                }`}
              >
                {isActive && <Check className="h-3 w-3 shrink-0 text-[#7dd3fc]" />}
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSlider = (
    rowIdx: number,
    id: string,
    label: string,
    valuePct: number,
    min: number,
    max: number,
    step: number,
    onChangeVal: (val: number) => void,
    dimmed = false,
    onReleaseSound?: () => void
  ) => {
    const isFocused = focusArea === 'row' && focusedRow === rowIdx;
    return wrapRow(
      rowIdx,
      <div className={`space-y-1.5 ${dimmed ? 'opacity-45' : ''}`}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <label
            htmlFor={id}
            className={`font-medium transition-colors ${
              isFocused
                ? 'text-[#e0f2fe] drop-shadow-[0_0_8px_rgba(56,189,248,0.55)]'
                : 'text-slate-200'
            }`}
          >
            {label}
          </label>
          <span
            className={`font-mono-tabular font-semibold ${
              isFocused ? 'text-[#7dd3fc]' : 'text-[#e8c67a]'
            }`}
          >
            {valuePct}%
          </span>
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={valuePct}
          onChange={(e) => {
            soundEngine.unlock();
            focusRow(rowIdx, false);
            onChangeVal(Number(e.target.value) / 100);
            soundEngine.playUiAdjust();
          }}
          onPointerUp={onReleaseSound}
          onKeyUp={onReleaseSound}
          className="rpg-slider w-full cursor-pointer"
        />
      </div>
    );
  };

  const isResetFocused = focusArea === 'footer' && footerTarget === 'reset';
  const isBackFocused = focusArea === 'footer' && footerTarget === 'back';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="options-modal-title"
      onTouchStart={() => {
        lastTouchAtRef.current = performance.now();
      }}
      className={`rpg-drawer-backdrop absolute inset-0 z-30 flex items-stretch justify-start overflow-hidden bg-gradient-to-r from-[#03050a]/78 via-[#04070e]/24 to-transparent ${
        compact ? 'p-2.5' : 'p-4 sm:p-5'
      } ${visible && !closing ? 'opacity-100' : 'opacity-0'}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) triggerClose();
      }}
    >
      <div
        className={`rpg-drawer-panel relative flex min-h-0 max-h-full flex-col border border-[#52627b] bg-gradient-to-b from-[#0d121c]/96 via-[#090d15]/96 to-[#070a10]/96 shadow-[14px_0_44px_rgba(0,0,0,0.88)] ${
          compact
            ? 'w-[46%] min-w-[285px] max-w-[365px]'
            : 'w-[40%] min-w-[330px] max-w-[435px]'
        } ${visible && !closing ? 'translate-x-0 opacity-100' : '-translate-x-8 opacity-0'}`}
        style={{
          transformOrigin: 'left center',
        }}
      >
        {/* Engraved Inner Frame & Corner Filigree */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[5px] border border-[#c89b44]/22"
        />
        <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-[#c89b44]" />
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-[#c89b44]" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#38bdf8]" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#38bdf8]" />

        {/* Header */}
        <header
          className={`relative z-10 flex items-center justify-between border-b border-[#273245] bg-gradient-to-r from-[#0e1b2d]/80 via-[#101622]/60 to-transparent ${
            compact ? 'px-3.5 py-2' : 'px-4 py-3'
          }`}
        >
          <div className="min-w-0">
            <h2
              id="options-modal-title"
              className={`font-display font-bold tracking-[0.15em] text-[#f3e4c4] uppercase ${
                compact ? 'text-sm' : 'text-lg'
              }`}
            >
              Opções do Reino
            </h2>
            {!compact && (
              <p className="mt-0.5 text-[11px] text-slate-400">
                Setas ou toque para navegar · Esc volta ao menu
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={triggerClose}
            aria-label="Voltar ao menu principal"
            className={`flex shrink-0 cursor-pointer items-center justify-center border border-[#425068] bg-[#121925] text-slate-300 transition-colors hover:border-[#38bdf8] hover:text-[#e0f2fe] focus:outline-none ${
              compact ? 'h-8 w-8' : 'h-9 w-9'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Category Tabs */}
        <nav
          aria-label="Categorias de opções"
          className={`relative z-10 grid grid-cols-4 gap-1 border-b border-[#232d3f] bg-[#080c13]/90 ${
            compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2'
          }`}
        >
          {tabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            const isTabBlueFocused = focusArea === 'tabs' && active;
            return (
              <button
                key={id}
                type="button"
                onPointerDown={(e) => {
                  if (e.pointerType !== 'mouse') {
                    lastTouchAtRef.current = performance.now();
                    soundEngine.unlock();
                  }
                }}
                onClick={() => switchTab(id, true)}
                className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden border px-1 font-semibold uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
                  compact ? 'min-h-[36px] py-1 text-[9px] tracking-wide' : 'min-h-[44px] py-1.5 text-[10px] tracking-wider'
                } ${
                  isTabBlueFocused
                    ? 'dc-selected-enter border-[#38bdf8] bg-gradient-to-b from-[#16375e] via-[#102542] to-[#0a1628] text-[#e0f2fe]'
                    : active
                      ? 'border-[#38bdf8]/65 bg-gradient-to-b from-[#132947] via-[#0e1e34] to-[#0a1322] text-[#bae6fd]'
                      : 'border-[#273245] bg-[#0e141f] text-slate-400 hover:border-[#4c5b75] hover:text-slate-200'
                }`}
              >
                {isTabBlueFocused && (
                  <span
                    aria-hidden="true"
                    className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/75"
                  />
                )}
                <Icon
                  className={`relative z-10 h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-[#7dd3fc]' : 'text-slate-400'
                  }`}
                />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div className={`rpg-scroll relative z-10 flex-1 space-y-2 overflow-y-auto ${compact ? 'px-2.5 py-2' : 'px-3.5 py-3'}`}>
          {activeTab === 'performance' && (
            <>
              {/* Live Telemetry Preview */}
              <div className="flex items-center justify-between gap-2 border border-[#2b374b] bg-[#090d14] px-2.5 py-1.5">
                <div className="text-[11px] text-slate-300">Desempenho</div>
                <div className="font-mono-tabular flex items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-[#7dd3fc]">{perfMetrics.fps} FPS</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-300">{perfMetrics.frameMs.toFixed(1)} ms</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-400">~{perfMetrics.detectedHz} Hz</span>
                </div>
              </div>

              {renderToggleRow(
                0,
                'Mostrar FPS',
                'Indicador discreto de FPS reais no topo esquerdo',
                settings.showFps,
                () => {
                  const next = !settings.showFps;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ showFps: next });
                }
              )}

              {renderToggleRow(
                1,
                'Informações de Desempenho',
                'Mostra tempo de quadro (ms), Hz e perfil ativo',
                settings.showPerfInfo,
                () => {
                  const next = !settings.showPerfInfo;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ showPerfInfo: next });
                },
                'Visíveis',
                'Ocultas'
              )}

              {renderSegmented(
                2,
                'Qualidade Gráfica',
                settings.graphicsQuality === 'custom'
                  ? 'Ajuste atual: Personalizado'
                  : 'Aplica sombras, partículas e efeitos em conjunto',
                QUALITY_OPTIONS,
                settings.graphicsQuality,
                (preset) => {
                  if (preset !== 'custom') applyPreset(preset);
                }
              )}

              {renderSegmented(
                3,
                'Limite de FPS',
                hasRestrictedFps
                  ? `Tela em ~${maxSupportedHz} Hz — limites acima ficam indisponíveis`
                  : 'Cadência máxima de renderização',
                FPS_OPTIONS.map((o) => {
                  const unsupported = o.id !== 0 && o.id > maxSupportedHz + 8;
                  return {
                    ...o,
                    disabled: unsupported,
                    title: unsupported
                      ? `Não suportado pela taxa atual da tela (~${maxSupportedHz} Hz)`
                      : undefined,
                  };
                }),
                settings.fpsLimit,
                (val) => {
                  soundEngine.playUiAdjust();
                  onUpdateSettings({ fpsLimit: val });
                },
                'grid grid-cols-[1fr_1fr_1fr_1fr_1.65fr] gap-1'
              )}

              {renderToggleRow(
                4,
                'Modo de Economia',
                'Limita a 30 FPS e reduz carga gráfica',
                settings.powerSaver,
                () => {
                  const next = !settings.powerSaver;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ powerSaver: next });
                }
              )}
            </>
          )}

          {activeTab === 'graphics' && (
            <>
              {renderSegmented(
                0,
                'Qualidade das Sombras',
                'Sombras de contato e vinheta sombria',
                SHADOW_OPTIONS,
                settings.shadowQuality,
                (val) => handleGraphicsPatch({ shadowQuality: val })
              )}

              {renderSegmented(
                1,
                'Qualidade dos Efeitos Visuais',
                'Halos de luz, névoa rasteira e rastros',
                VFX_OPTIONS,
                settings.vfxQuality,
                (val) => handleGraphicsPatch({ vfxQuality: val })
              )}

              {renderSegmented(
                2,
                'Distância de Renderização',
                'Alcance de planos distantes e recorte',
                DISTANCE_OPTIONS,
                settings.renderDistance,
                (val) => handleGraphicsPatch({ renderDistance: val })
              )}

              {renderSegmented(
                3,
                'Qualidade das Partículas',
                'Brasas, cinzas flutuantes, esporos e faíscas',
                PARTICLE_OPTIONS,
                settings.particleQuality,
                (val) => handleGraphicsPatch({ particleQuality: val })
              )}

              {renderSlider(
                4,
                'opt-vfx-intensity',
                'Intensidade dos Efeitos Visuais',
                vfxPct,
                25,
                150,
                5,
                (val) => {
                  onUpdateSettings({
                    vfxIntensity: val,
                    graphicsQuality: 'custom',
                  });
                }
              )}
            </>
          )}

          {activeTab === 'audio' && (
            <>
              {renderToggleRow(
                0,
                'Áudio Geral do Jogo',
                'Silencia ou restaura todo o som',
                !settings.muted,
                () => {
                  const nextMuted = !settings.muted;
                  if (!nextMuted) soundEngine.setMuted(false);
                  onUpdateSettings({ muted: nextMuted });
                  if (!nextMuted) soundEngine.playUiToggle(true);
                },
                'Ativado',
                'Mudo'
              )}

              {renderSlider(
                1,
                'opt-master-vol',
                'Volume Geral',
                masterPct,
                0,
                100,
                5,
                (val) => {
                  soundEngine.setMasterVolume(val);
                  onUpdateSettings({ masterVolume: val });
                },
                settings.muted
              )}

              {renderToggleRow(
                2,
                'Música do Menu',
                'Trilha sonora original do menu principal',
                settings.musicEnabled,
                () => {
                  const next = !settings.musicEnabled;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ musicEnabled: next });
                },
                'Ativada',
                'Desativada'
              )}

              {renderSlider(
                3,
                'opt-music-vol',
                'Volume da Música',
                musicPct,
                0,
                100,
                5,
                (val) => {
                  soundEngine.setMusicVolume(val);
                  onUpdateSettings({ musicVolume: val });
                },
                settings.muted || !settings.musicEnabled
              )}

              {renderToggleRow(
                4,
                'Efeitos Sonoros',
                'Sons de botões, lâminas, impactos e baús',
                settings.sfxEnabled,
                () => {
                  const next = !settings.sfxEnabled;
                  if (next) {
                    onUpdateSettings({ sfxEnabled: true });
                    soundEngine.setSfxEnabled(true);
                    soundEngine.playUiToggle(true);
                  } else {
                    soundEngine.playUiToggle(false);
                    onUpdateSettings({ sfxEnabled: false });
                  }
                },
                'Ativados',
                'Desativados'
              )}

              {renderSlider(
                5,
                'opt-sfx-vol',
                'Volume dos Efeitos',
                sfxPct,
                0,
                100,
                5,
                (val) => {
                  soundEngine.setSfxVolume(val);
                  onUpdateSettings({ sfxVolume: val });
                },
                settings.muted || !settings.sfxEnabled
              )}
            </>
          )}

          {activeTab === 'interface' && (
            <>
              {wrapRow(
                0,
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div
                        className={`font-medium leading-tight ${
                          compact ? 'text-xs' : 'text-[13px]'
                        } ${
                          focusArea === 'row' && focusedRow === 0
                            ? 'text-[#e0f2fe] drop-shadow-[0_0_8px_rgba(56,189,248,0.55)]'
                            : 'text-slate-200'
                        }`}
                      >
                        Modo Tela Cheia
                      </div>
                      {!compact && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {fullscreenSupported
                            ? 'Exibição em tela inteira quando suportado'
                            : 'Não disponível neste navegador'}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!fullscreenSupported}
                      onClick={handleToggleFullscreen}
                      className={`flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border px-2.5 font-semibold tracking-wider uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
                        compact ? 'min-h-[32px] min-w-[92px] text-[10px]' : 'min-h-[36px] min-w-[106px] text-[11px]'
                      } ${
                        !fullscreenSupported
                          ? 'cursor-not-allowed border-[#242c3b] bg-[#0b0f16] text-slate-500'
                          : isFullscreen
                            ? 'border-[#38bdf8]/85 bg-gradient-to-b from-[#133052] to-[#0b1b30] text-[#e0f2fe]'
                            : 'border-[#39465c] bg-[#101621] text-slate-300 hover:border-[#38bdf8] hover:text-[#e0f2fe]'
                      }`}
                    >
                      {isFullscreen ? (
                        <Minimize className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {!fullscreenSupported
                          ? 'Indisp.'
                          : isFullscreen
                            ? 'Sair'
                            : 'Ativar'}
                      </span>
                    </button>
                  </div>
                  {fullscreenError && (
                    <p className="text-[11px] text-amber-300/90">{fullscreenError}</p>
                  )}
                </div>
              )}

              {renderSlider(
                1,
                'opt-ui-scale',
                'Escala da Interface',
                uiScalePct,
                85,
                115,
                5,
                (val) => onUpdateSettings({ uiScale: val })
              )}

              {renderToggleRow(
                2,
                'Controles Touch',
                'Exibe botões virtuais na partida',
                settings.showTouch,
                () => {
                  const next = !settings.showTouch;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ showTouch: next });
                },
                'Ativados',
                'Ocultos'
              )}

              {renderSlider(
                3,
                'opt-touch-scale',
                'Tamanho Touch',
                touchScalePct,
                80,
                130,
                5,
                (val) => onUpdateSettings({ touchScale: val }),
                !settings.showTouch
              )}

              {renderSlider(
                4,
                'opt-touch-opacity',
                'Opacidade Touch',
                touchOpacityPct,
                40,
                100,
                5,
                (val) => onUpdateSettings({ touchOpacity: val }),
                !settings.showTouch
              )}

              {renderToggleRow(
                5,
                'Dicas na Tela',
                'Mostra atalhos de ações no jogo',
                settings.showHints,
                () => {
                  const next = !settings.showHints;
                  soundEngine.playUiToggle(next);
                  onUpdateSettings({ showHints: next });
                },
                'Visíveis',
                'Ocultas'
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <footer
          className={`relative z-10 flex items-center justify-between gap-2 border-t border-[#273245] bg-[#070a10]/95 ${
            compact ? 'px-3 py-2' : 'px-4 py-3'
          }`}
        >
          <button
            type="button"
            onMouseEnter={() => {
              if (performance.now() - lastTouchAtRef.current < 700) return;
              if (focusArea !== 'footer' || footerTarget !== 'reset') {
                soundEngine.playUiNav();
              }
              setFocusArea('footer');
              setFooterTarget('reset');
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== 'mouse') {
                lastTouchAtRef.current = performance.now();
                soundEngine.unlock();
              }
              setFocusArea('footer');
              setFooterTarget('reset');
            }}
            onClick={handleReset}
            className={`relative flex cursor-pointer items-center gap-1.5 overflow-hidden border font-semibold tracking-wider uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
              compact ? 'min-h-[34px] px-2.5 text-[10px]' : 'min-h-[40px] px-3.5 text-[11px]'
            } ${
              isResetFocused
                ? 'dc-selected-enter border-[#38bdf8] bg-gradient-to-b from-[#153152] to-[#0b1a2e] text-[#e0f2fe]'
                : 'border-[#3a475d] bg-[#101621] text-slate-300'
            }`}
          >
            {isResetFocused && (
              <span
                aria-hidden="true"
                className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/75"
              />
            )}
            <RotateCcw className="relative z-10 h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">Redefinir Padrões</span>
          </button>

          <button
            type="button"
            onMouseEnter={() => {
              if (performance.now() - lastTouchAtRef.current < 700) return;
              if (focusArea !== 'footer' || footerTarget !== 'back') {
                soundEngine.playUiNav();
              }
              setFocusArea('footer');
              setFooterTarget('back');
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== 'mouse') {
                lastTouchAtRef.current = performance.now();
                soundEngine.unlock();
              }
              setFocusArea('footer');
              setFooterTarget('back');
            }}
            onClick={triggerClose}
            className={`relative flex cursor-pointer items-center gap-1.5 overflow-hidden border font-semibold tracking-[0.12em] uppercase whitespace-nowrap transition-all duration-150 focus:outline-none ${
              compact ? 'min-h-[34px] px-3.5 text-[10px]' : 'min-h-[40px] px-4.5 text-[11px]'
            } ${
              isBackFocused
                ? 'dc-selected-enter border-[#38bdf8] bg-gradient-to-b from-[#16365c] to-[#0c1e34] text-[#e0f2fe]'
                : 'border-[#3d4d66] bg-[#101723] text-slate-200'
            }`}
          >
            {isBackFocused && (
              <span
                aria-hidden="true"
                className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/75"
              />
            )}
            <ArrowLeft className="relative z-10 h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">Voltar</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
