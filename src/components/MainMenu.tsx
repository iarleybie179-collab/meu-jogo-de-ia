import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { getCharacterDef } from '../game/characters';
import { CharacterId } from '../game/types';

import { MainMenuSceneRenderer } from './MainMenuSceneRenderer';

const COVER_IMAGE_URL = '/assets/aistudio/menu_cover_clean.jpg';

interface MainMenuProps {
  selectedSkin: CharacterId;
  muted: boolean;
  compact?: boolean;
  hideNav?: boolean;
  isLoading?: boolean;
  fpsLimit?: number;
  powerSaver?: boolean;
  onToggleMute: () => void;
  onStartGame: () => void;
  onOpenShop: () => void;
  onOpenOptions: () => void;
  onOpenCredits: () => void;
}

type MenuActionId = 'start' | 'shop' | 'options' | 'credits';

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedSkin,
  muted,
  compact = false,
  hideNav = false,
  isLoading = false,
  fpsLimit = 0,
  powerSaver = false,
  onToggleMute,
  onStartGame,
  onOpenShop,
  onOpenOptions,
  onOpenCredits,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fpsCapRef = useRef<number>(0);
  const dprCapRef = useRef<number>(2);
  fpsCapRef.current = powerSaver ? (fpsLimit > 0 ? Math.min(fpsLimit, 30) : 30) : fpsLimit;
  dprCapRef.current = powerSaver ? 1 : 2;
  const activeChar = getCharacterDef(selectedSkin);

  // Exclusive single selected option index (Dead Cells-inspired left menu navigation)
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const selectedIndexRef = useRef<number>(0);
  selectedIndexRef.current = selectedIndex;
  const lastTouchAtRef = useRef<number>(0);

  // Continuous cinematic Main Menu animation (mist, candles, lantern, statue light, title glow, wind branches & parallax)
  useEffect(() => {
    const canvas = sceneCanvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;

    const renderer = new MainMenuSceneRenderer(canvas, COVER_IMAGE_URL);

    let width = root.clientWidth || 1280;
    let height = root.clientHeight || 720;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, dprCapRef.current);
      width = Math.max(1, root.clientWidth || window.innerWidth);
      height = Math.max(1, root.clientHeight || window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    };
    resize();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(root);
    window.addEventListener('resize', resize);

    let rafId = 0;
    let last = performance.now();
    let elapsedSec = 0;

    const tick = (now: number) => {
      const cap = fpsCapRef.current;
      const sinceLast = now - last;
      if (cap > 0 && sinceLast < 1000 / cap - 1.5) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, sinceLast / 1000));
      last = now;
      elapsedSec += dt;

      renderer.render(elapsedSec, dt, width, height);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      renderer.dispose();
    };
  }, []);

  const activateItem = useCallback(
    (id: MenuActionId) => {
      soundEngine.unlock();
      if (id === 'start') {
        soundEngine.playUiConfirm();
        onStartGame();
      } else if (id === 'shop') {
        soundEngine.playUiConfirm();
        onOpenShop();
      } else if (id === 'options') {
        soundEngine.playUiOpenPanel();
        onOpenOptions();
      } else {
        soundEngine.playUiOpenPanel();
        onOpenCredits();
      }
    },
    [onStartGame, onOpenShop, onOpenOptions, onOpenCredits]
  );

  const menuItems = useMemo<Array<{ id: MenuActionId; label: string }>>(
    () => [
      { id: 'start', label: 'JOGAR' },
      { id: 'shop', label: 'Loja' },
      { id: 'options', label: 'Opções' },
      { id: 'credits', label: 'Créditos' },
    ],
    []
  );

  const selectIndex = useCallback((nextIndex: number, playSound = true) => {
    const count = 4;
    const wrapped = ((nextIndex % count) + count) % count;
    if (wrapped !== selectedIndexRef.current) {
      selectedIndexRef.current = wrapped;
      setSelectedIndex(wrapped);
      if (playSound) {
        soundEngine.unlock();
        soundEngine.playUiNav();
      }
    }
  }, []);

  // Keyboard Navigation: ArrowUp / ArrowDown / Enter / Space (only when MainMenu is active & unobstructed)
  useEffect(() => {
    if (hideNav || isLoading) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        e.stopPropagation();
        selectIndex(selectedIndexRef.current - 1, true);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        e.stopPropagation();
        selectIndex(selectedIndexRef.current + 1, true);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        const item = menuItems[selectedIndexRef.current];
        if (item) activateItem(item.id);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hideNav, isLoading, menuItems, selectIndex, activateItem]);

  return (
    <div
      ref={rootRef}
      onTouchStart={() => {
        lastTouchAtRef.current = performance.now();
      }}
      className="absolute inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#06090f] select-none"
    >
      {/* Full-Bleed Horizontal Cover Art Layer + Live Cinematic Scene Canvas */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={COVER_IMAGE_URL}
          alt="Dynasty of Shadows"
          className="h-full w-full object-cover object-center"
        />
        <canvas
          ref={sceneCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {/* Subtle edge vignette without obscuring the central sanctuary */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 84% 80% at 50% 44%, transparent 44%, rgba(4,6,11,0.5) 82%, rgba(4,6,11,0.86) 100%)',
          }}
        />
        {/* Soft ambient vignette behind the upper-left text options */}
        <div
          className={`absolute inset-y-0 left-0 w-[52%] transition-opacity duration-200 ${
            hideNav ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'radial-gradient(ellipse 68% 52% at 18% 38%, rgba(4,7,12,0.82) 18%, rgba(4,7,12,0.44) 55%, transparent 100%)',
          }}
        />
      </div>

      {/* Top Bar: Quiet Audio Mute Button */}
      <header className={`relative z-10 flex w-full items-center justify-end ${compact ? 'p-2.5' : 'p-4 sm:p-5'}`}>
        <button
          type="button"
          onClick={() => {
            soundEngine.unlock();
            onToggleMute();
          }}
          aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
          className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[#49586e]/80 bg-[#0b1018]/85 text-slate-200 shadow-lg transition-colors hover:border-[#38bdf8] hover:text-white"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </header>

      {/* Upper-Left Boxless Vertical Navigation (Dead Cells-inspired flow + Dark Medieval Typography) */}
      <nav
        aria-label="Menu Principal"
        aria-hidden={hideNav}
        className={`absolute z-10 flex w-full flex-col items-start transition-all duration-200 ${
          hideNav ? 'pointer-events-none -translate-x-3 opacity-0' : 'translate-x-0 opacity-100'
        } ${
          compact
            ? 'top-[25%] left-5 max-w-[235px]'
            : 'top-[28.5%] left-7 max-w-[300px] sm:left-12 sm:max-w-[330px]'
        }`}
      >
        <p
          className={`text-left tracking-wide text-slate-300/80 [text-shadow:0_2px_6px_rgba(0,0,0,0.98)] ${
            compact ? 'mb-2 text-[10px]' : 'mb-3 text-xs'
          }`}
        >
          Skin ativa:{' '}
          <span className="font-display font-semibold text-[#e8c67a]">
            {activeChar.name}
          </span>
          {' · '}
          <span className="text-slate-400">{activeChar.title}</span>
        </p>

        <div className={`flex w-full flex-col ${compact ? 'gap-2' : 'gap-3'}`}>
          {menuItems.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                onMouseEnter={() => {
                  if (performance.now() - lastTouchAtRef.current < 700) return;
                  selectIndex(idx, true);
                }}
                onPointerDown={(e) => {
                  if (e.pointerType !== 'mouse') {
                    lastTouchAtRef.current = performance.now();
                    soundEngine.unlock();
                    selectIndex(idx, false);
                  } else {
                    selectIndex(idx, true);
                  }
                }}
                onFocus={() => selectIndex(idx, false)}
                onClick={() => {
                  selectIndex(idx, false);
                  activateItem(item.id);
                }}
                className={`group relative flex w-full cursor-pointer items-center justify-start border-0 bg-transparent px-0 text-left font-display font-semibold tracking-[0.16em] uppercase transition-all duration-200 focus:outline-none ${
                  compact
                    ? 'min-h-[30px] py-0.5 text-[12.5px]'
                    : 'min-h-[40px] py-1 text-base sm:text-[18px]'
                }`}
              >
                {/* Diffuse Boxless Pulsing Blue Glow Aura (rendered ONLY on the active option) */}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="dc-text-aura pointer-events-none absolute -inset-x-4 -inset-y-1.5 blur-[6px]"
                    style={{
                      background:
                        'radial-gradient(ellipse 72% 78% at 32% 50%, rgba(56,189,248,0.42) 0%, rgba(14,165,233,0.18) 52%, transparent 82%)',
                    }}
                  />
                )}

                {/* Subtle Glowing Sapphire Diamond Marker */}
                <span
                  aria-hidden="true"
                  className={`relative z-10 mr-3 h-2 w-2 shrink-0 rotate-45 transition-all duration-200 ${
                    isSelected
                      ? 'scale-115 bg-[#7dd3fc] shadow-[0_0_10px_rgba(56,189,248,1),0_0_20px_rgba(14,165,233,0.85)]'
                      : 'scale-90 bg-slate-400/35 shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                  }`}
                />

                {/* Option Text Directly Over the Scene */}
                <span
                  className={`relative z-10 transition-all duration-200 ${
                    isSelected
                      ? 'dc-selected-enter translate-x-1.5 text-[#e0f2fe] [text-shadow:0_0_14px_rgba(56,189,248,0.9),0_0_28px_rgba(14,165,233,0.55),0_2px_6px_rgba(0,0,0,0.98)]'
                      : 'text-slate-300/70 [text-shadow:0_2px_6px_rgba(0,0,0,0.98)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
