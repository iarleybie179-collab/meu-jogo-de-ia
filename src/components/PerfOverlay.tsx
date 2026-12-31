import React from 'react';
import { FpsLimitOption, GraphicsQualityPreset } from '../game/settings';

export interface PerfMetrics {
  fps: number;
  frameMs: number;
  detectedHz: number;
}

interface PerfOverlayProps {
  metrics: PerfMetrics;
  showFps: boolean;
  showPerfInfo: boolean;
  graphicsQuality: GraphicsQualityPreset;
  fpsLimit: FpsLimitOption;
  powerSaver: boolean;
  compact?: boolean;
  dockRight?: boolean;
}

const QUALITY_LABELS: Record<GraphicsQualityPreset, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  ultra: 'Ultra',
  custom: 'Custom',
};

export const PerfOverlay: React.FC<PerfOverlayProps> = ({
  metrics,
  showFps,
  showPerfInfo,
  graphicsQuality,
  fpsLimit,
  powerSaver,
  compact = false,
  dockRight = false,
}) => {
  if (!showFps && !showPerfInfo) return null;

  const fpsColor =
    metrics.fps >= 50
      ? 'text-[#f3e4c4]'
      : metrics.fps >= 30
        ? 'text-amber-300'
        : 'text-red-400';

  const activeCap = powerSaver
    ? fpsLimit > 0
      ? Math.min(fpsLimit, 30)
      : 30
    : fpsLimit;

  return (
    <aside
      aria-label="Indicador de desempenho"
      className={`pointer-events-none absolute z-40 select-none border border-[#49586e]/80 bg-[#070a10]/82 shadow-[0_6px_18px_rgba(0,0,0,0.75)] backdrop-blur-[2px] ${
        dockRight
          ? compact
            ? 'top-2.5 right-14'
            : 'top-4 right-16 sm:top-5 sm:right-18'
          : 'top-2.5 left-2.5'
      } ${
        compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
      }`}
    >
      <div className="font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-300">
        {(showFps || showPerfInfo) && (
          <span className={`font-semibold ${fpsColor}`}>
            {metrics.fps} FPS
          </span>
        )}
        {showPerfInfo && (
          <>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>{metrics.frameMs.toFixed(1)} ms</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400">Tela ~{metrics.detectedHz} Hz</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-[#c89b44]">{QUALITY_LABELS[graphicsQuality]}</span>
            {activeCap > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">
                  {powerSaver ? `Eco ${activeCap}` : `Lim ${activeCap}`}
                </span>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
