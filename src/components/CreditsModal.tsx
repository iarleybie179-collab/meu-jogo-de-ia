import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, FastForward } from 'lucide-react';
import { soundEngine } from '../game/audio';

interface CreditsModalProps {
  compact?: boolean;
  onClose: () => void;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  kind: 'gold' | 'ember' | 'blue';
}

interface CreditEntry {
  title: string;
  description: string;
  highlightName?: string;
  subdetail?: string;
}

const CREDIT_ENTRIES: CreditEntry[] = [
  {
    title: 'Criado Por',
    description: 'Criador e idealizador do projeto.',
  },
  {
    title: 'Direção Criativa',
    description: 'Conceito, história, ideias e direção do jogo.',
  },
  {
    title: 'Desenvolvimento',
    description: 'Desenvolvido por:',
    highlightName: 'Iarley da Silva bié',
    subdetail: 'Com auxílio de inteligência artificial.',
  },
  {
    title: 'Arte e Design',
    description: 'Personagens, cenários, interface e identidade visual.',
  },
  {
    title: 'Trilha Sonora',
    description: 'Composição musical original criada com auxílio de inteligência artificial.',
  },
  {
    title: 'Tecnologias e Ferramentas',
    description:
      'React · TypeScript · Vite · Tailwind CSS · Three.js · Lucide Icons · HTML5 Canvas 2D · Web Audio API',
    subdetail: 'Renderização interativa em tempo real e síntese de áudio.',
  },
  {
    title: 'Agradecimentos',
    description: 'A todos que apoiam o desenvolvimento independente de DYNASTY OF SHADOWS.',
  },
];

export const CreditsModal: React.FC<CreditsModalProps> = ({
  compact = false,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<'rolling' | 'finale'>('rolling');
  const phaseRef = useRef<'rolling' | 'finale'>('rolling');
  phaseRef.current = phase;

  const [finaleVisible, setFinaleVisible] = useState(false);
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const lastTouchAtRef = useRef<number>(0);

  const triggerClose = useCallback(() => {
    if (closing) return;
    soundEngine.unlock();
    soundEngine.playUiBack();
    setClosing(true);
    setVisible(false);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 240);
  }, [closing, onClose]);

  const triggerFinale = useCallback((playSound = false) => {
    if (phaseRef.current === 'finale') return;
    if (playSound) {
      soundEngine.unlock();
      soundEngine.playUiConfirm();
    }
    phaseRef.current = 'finale';
    setPhase('finale');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setFinaleVisible(true));
    });
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => {
      cancelAnimationFrame(raf);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Keyboard navigation: Escape always returns to Main Menu; Enter/Space skips roll or returns from finale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        triggerClose();
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (phaseRef.current === 'rolling') {
          triggerFinale(true);
        } else {
          triggerClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [triggerClose, triggerFinale]);

  // Continuous cinematic vertical credits crawl + ambient floating particles & embers
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const track = trackRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = stage.clientWidth || 1280;
    let height = stage.clientHeight || 720;
    let trackHeight = track?.scrollHeight || 1100;

    // Start credits right at the bottom edge of the stage
    let offsetY = height;
    if (track) {
      track.style.transform = `translate3d(0, ${offsetY}px, 0)`;
    }

    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, stage.clientWidth || window.innerWidth);
      const nextH = Math.max(1, stage.clientHeight || window.innerHeight);
      if (nextW !== width || nextH !== height) {
        width = nextW;
        height = nextH;
      }
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (track) {
        trackHeight = track.scrollHeight || trackHeight;
      }
    };
    measure();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(stage);
    if (track) observer?.observe(track);

    const particleCount = compact ? 42 : 70;
    const embers: Ember[] = Array.from({ length: particleCount }, (_, i) => {
      const r = Math.random();
      const kind: Ember['kind'] =
        r < 0.54 ? 'gold' : r < 0.84 ? 'ember' : 'blue';
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: -(10 + Math.random() * 20),
        size: 1.1 + (i % 3) * 0.75 + Math.random() * 0.9,
        alpha: 0.28 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        kind,
      };
    });

    // Brisk yet comfortable continuous reading speed (px/sec)
    const speedPxPerSec = compact ? 48 : 58;

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      // 1) Draw floating embers, golden glints & arcane blue particles
      ctx.clearRect(0, 0, width, height);
      for (const p of embers) {
        p.x += (p.vx + Math.sin(elapsed * 1.15 + p.phase) * 7) * dt;
        p.y += p.vy * dt;
        if (p.y < -12) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 10;
        if (p.x > width + 12) p.x = -10;

        const twinkle = 0.42 + 0.58 * Math.sin(elapsed * 2.7 + p.phase);
        const a = p.alpha * twinkle;

        ctx.save();
        if (p.kind === 'gold') {
          ctx.fillStyle = `rgba(243, 212, 138, ${a})`;
          ctx.shadowColor = 'rgba(212, 168, 79, 0.85)';
          ctx.shadowBlur = p.size * 4;
        } else if (p.kind === 'ember') {
          ctx.fillStyle = `rgba(249, 115, 22, ${a * 0.88})`;
          ctx.shadowColor = 'rgba(220, 38, 38, 0.78)';
          ctx.shadowBlur = p.size * 3.5;
        } else {
          ctx.fillStyle = `rgba(125, 211, 252, ${a * 0.82})`;
          ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
          ctx.shadowBlur = p.size * 4.5;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2) Continuous, uninterrupted vertical credits roll
      if (phaseRef.current === 'rolling' && track) {
        offsetY -= speedPxPerSec * dt;
        track.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;

        if (offsetY <= -(trackHeight + 28)) {
          triggerFinale(false);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [compact, triggerFinale]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      onTouchStart={() => {
        lastTouchAtRef.current = performance.now();
      }}
      className={`rpg-drawer-backdrop absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#04060c]/92 backdrop-blur-[3px] select-none ${
        visible && !closing ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Subtle Dark Cathedral Vignette & Soft Center Reading Illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 50% at 50% 50%, rgba(200,155,68,0.11) 0%, rgba(56,189,248,0.06) 46%, rgba(3,5,10,0.9) 100%)',
        }}
      />

      {/* Ambient Embers, Golden Sparkles & Blue Motes */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top Navigation Bar: PULAR & VOLTAR (never blocks or interrupts the roll on accidental touches elsewhere) */}
      <header
        className={`relative z-20 flex shrink-0 items-center justify-between border-b border-[#243044]/70 bg-[#050810]/70 ${
          compact ? 'px-4 py-2' : 'px-6 py-3 sm:px-10'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rotate-45 bg-[#c89b44] shadow-[0_0_8px_rgba(200,155,68,0.85)]"
          />
          <span
            className={`font-display font-semibold tracking-[0.22em] text-[#e8c67a] uppercase ${
              compact ? 'text-[11px]' : 'text-xs'
            }`}
          >
            Créditos
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {phase === 'rolling' && (
            <button
              type="button"
              onMouseEnter={() => {
                if (performance.now() - lastTouchAtRef.current < 700) return;
                soundEngine.playUiHover();
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  lastTouchAtRef.current = performance.now();
                  soundEngine.unlock();
                }
              }}
              onClick={() => triggerFinale(true)}
              className={`flex cursor-pointer items-center gap-1.5 border border-[#43526b] bg-[#0e1522]/90 font-display font-semibold tracking-[0.14em] text-slate-200 uppercase transition-colors hover:border-[#c89b44] hover:text-[#f3e4c4] focus:outline-none ${
                compact ? 'min-h-[34px] px-3 text-[10.5px]' : 'min-h-[38px] px-4 text-xs'
              }`}
            >
              <FastForward className="h-3.5 w-3.5 shrink-0 text-[#e8c67a]" />
              <span>Pular</span>
            </button>
          )}

          <button
            type="button"
            onMouseEnter={() => {
              if (performance.now() - lastTouchAtRef.current < 700) return;
              soundEngine.playUiHover();
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== 'mouse') {
                lastTouchAtRef.current = performance.now();
                soundEngine.unlock();
              }
            }}
            onClick={triggerClose}
            className={`relative flex cursor-pointer items-center gap-2 overflow-hidden border border-[#38bdf8] bg-gradient-to-b from-[#153152] to-[#0b1a2e] font-display font-semibold tracking-[0.16em] text-[#e0f2fe] uppercase transition-all duration-150 focus:outline-none ${
              compact ? 'min-h-[34px] px-3.5 text-[10.5px]' : 'min-h-[38px] px-4.5 text-xs'
            }`}
          >
            <span
              aria-hidden="true"
              className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/80"
            />
            <ArrowLeft className="relative z-10 h-3.5 w-3.5 shrink-0 text-[#7dd3fc]" />
            <span className="relative z-10">Voltar</span>
          </button>
        </div>
      </header>

      {/* Main Credits Viewport Stage (Masked top & bottom fade; immune to accidental touch pause) */}
      <div
        ref={stageRef}
        className="pointer-events-none relative z-10 flex-1 overflow-hidden"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)',
        }}
      >
        {/* Continuous Rolling Track */}
        {phase === 'rolling' && (
          <div
            ref={trackRef}
            className="absolute inset-x-0 top-0 mx-auto flex w-full max-w-2xl flex-col items-center px-6 text-center will-change-transform"
          >
            {/* Opening Title Crest */}
            <div className={compact ? 'mb-10' : 'mb-14'}>
              <h1
                id="credits-modal-title"
                className={`font-display font-bold tracking-[0.18em] text-[#f3e4c4] uppercase [text-shadow:0_0_24px_rgba(200,155,68,0.5),0_2px_10px_rgba(0,0,0,0.98)] ${
                  compact ? 'text-2xl' : 'text-3xl sm:text-5xl'
                }`}
              >
                Dynasty of Shadows
              </h1>
              <p
                className={`mt-3 tracking-[0.14em] text-[#bae6fd]/90 [text-shadow:0_0_12px_rgba(56,189,248,0.45)] ${
                  compact ? 'text-sm' : 'text-base sm:text-lg'
                }`}
              >
                Uma jornada pelas sombras.
              </p>

              <div className="mx-auto mt-5 flex w-52 items-center justify-center gap-3">
                <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#c89b44]/80" />
                <span className="h-2.5 w-2.5 rotate-45 border border-[#7dd3fc] bg-[#38bdf8]/75 shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
                <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#c89b44]/80" />
              </div>
            </div>

            {/* Rolling Credit Blocks */}
            <div className={`flex w-full flex-col items-center ${compact ? 'space-y-9' : 'space-y-12'}`}>
              {CREDIT_ENTRIES.map((entry) => (
                <section
                  key={entry.title}
                  className={`flex max-w-xl flex-col items-center ${
                    entry.highlightName
                      ? 'border border-[#c89b44]/35 bg-gradient-to-b from-[#131d2f]/55 via-[#0b111d]/45 to-transparent px-6 py-4 shadow-[0_0_28px_rgba(56,189,248,0.12)]'
                      : ''
                  }`}
                >
                  <h2
                    className={`font-display font-bold tracking-[0.2em] text-[#e8c67a] uppercase [text-shadow:0_0_16px_rgba(200,155,68,0.4),0_2px_8px_rgba(0,0,0,0.98)] ${
                      compact ? 'text-base' : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {entry.title}
                  </h2>
                  {entry.highlightName ? (
                    <p
                      className={`mt-2.5 leading-relaxed text-slate-200/95 [text-shadow:0_2px_8px_rgba(0,0,0,0.98)] ${
                        compact ? 'text-sm' : 'text-base sm:text-lg'
                      }`}
                    >
                      {entry.description}{' '}
                      <span className="font-display font-bold tracking-[0.06em] text-[#f3e4c4] [text-shadow:0_0_16px_rgba(200,155,68,0.55),0_0_10px_rgba(56,189,248,0.35)]">
                        {entry.highlightName}
                      </span>
                    </p>
                  ) : (
                    <p
                      className={`mt-2 leading-relaxed text-slate-100/95 [text-shadow:0_2px_8px_rgba(0,0,0,0.98)] ${
                        compact ? 'text-sm' : 'text-base sm:text-lg'
                      }`}
                    >
                      {entry.description}
                    </p>
                  )}
                  {entry.subdetail && (
                    <p
                      className={`mt-1.5 text-[#7dd3fc]/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.98)] ${
                        compact ? 'text-xs' : 'text-sm'
                      }`}
                    >
                      {entry.subdetail}
                    </p>
                  )}
                  {!entry.highlightName && (
                    <div className="mt-5 h-px w-28 bg-gradient-to-r from-transparent via-[#38bdf8]/45 to-transparent" />
                  )}
                </section>
              ))}
            </div>
          </div>
        )}

        {/* Cinematic Finale: Centered Title + "OBRIGADO POR JOGAR" + Return Action */}
        {phase === 'finale' && (
          <div
            className={`pointer-events-auto absolute inset-0 flex flex-col items-center justify-center px-6 text-center transition-all duration-700 ${
              finaleVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            }`}
          >
            <h1
              id="credits-modal-title"
              className={`font-display font-bold tracking-[0.2em] text-[#f3e4c4] uppercase [text-shadow:0_0_26px_rgba(200,155,68,0.55),0_2px_12px_rgba(0,0,0,0.98)] ${
                compact ? 'text-2xl' : 'text-3xl sm:text-5xl'
              }`}
            >
              Dynasty of Shadows
            </h1>

            <div className="my-5 flex w-56 items-center justify-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#c89b44]/85" />
              <span className="h-2.5 w-2.5 rotate-45 border border-[#7dd3fc] bg-[#38bdf8]/80 shadow-[0_0_12px_rgba(56,189,248,0.95)]" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#c89b44]/85" />
            </div>

            <p
              className={`font-display font-semibold tracking-[0.26em] text-[#bae6fd] uppercase [text-shadow:0_0_16px_rgba(56,189,248,0.65),0_2px_8px_rgba(0,0,0,0.98)] ${
                compact ? 'text-base' : 'text-xl sm:text-2xl'
              }`}
            >
              Obrigado por jogar
            </p>

            <button
              type="button"
              onMouseEnter={() => {
                if (performance.now() - lastTouchAtRef.current < 700) return;
                soundEngine.playUiHover();
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  lastTouchAtRef.current = performance.now();
                  soundEngine.unlock();
                }
              }}
              onClick={triggerClose}
              className={`relative mt-8 flex cursor-pointer items-center gap-2.5 overflow-hidden border border-[#38bdf8] bg-gradient-to-b from-[#16365c] to-[#0b1b30] font-display font-semibold tracking-[0.18em] text-[#e0f2fe] uppercase transition-transform duration-150 hover:scale-[1.02] focus:outline-none ${
                compact ? 'min-h-[38px] px-5 text-xs' : 'min-h-[44px] px-7 text-sm'
              }`}
            >
              <span
                aria-hidden="true"
                className="dc-selected-aura pointer-events-none absolute inset-0 border border-[#7dd3fc]/85"
              />
              <ArrowLeft className="relative z-10 h-4 w-4 shrink-0 text-[#7dd3fc]" />
              <span className="relative z-10">Voltar ao Menu Principal</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
