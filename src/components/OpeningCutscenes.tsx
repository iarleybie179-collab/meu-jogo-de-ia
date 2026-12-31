import React, { useCallback, useEffect, useRef, useState } from 'react';

interface OpeningCutscenesProps {
  muted: boolean;
  onFadeStart: () => void;
  onFinish: () => void;
}

type CutsceneStep = 'story' | 'mountVideo' | 'fadeOut';

interface StorySlide {
  src: string;
  alt: string;
  caption: string;
  durationMs: number;
  zoomFrom: number;
  zoomTo: number;
  panX: string;
}

const STORY_SLIDES: StorySlide[] = [
  {
    src: '/assets/aistudio/file_000000006d98820ebffbbbaea9e92b75_118b2f7a.png',
    alt: 'Salão do Trono do Reino de Oregon',
    caption: 'Há quinze anos, o Reino de Oregon brilhava em paz sob a guarda da Coroa.',
    durationMs: 4200,
    zoomFrom: 1.0,
    zoomTo: 1.06,
    panX: '0%',
  },
  {
    src: '/assets/aistudio/file_00000000ae50820ea2135163ff7b0c24_4c31f247.png',
    alt: 'Castelo de Oregon em chamas sob a lua vermelha',
    caption: 'Na noite da traição, Lord Daimom tomou o trono e mergulhou o castelo em chamas.',
    durationMs: 4400,
    zoomFrom: 1.06,
    zoomTo: 1.0,
    panX: '-1.5%',
  },
  {
    src: '/assets/aistudio/file_000000000fb4820ebf45abdd1063dafd_6a1695e4.png',
    alt: 'Ruínas em chamas com a bandeira de Oregon',
    caption: 'O príncipe Draven sobreviveu ao exílio. Hoje, parte rumo ao Reino Místico da Folha.',
    durationMs: 4400,
    zoomFrom: 1.0,
    zoomTo: 1.07,
    panX: '1.5%',
  },
];

const MOUNT_VIDEO_SRC = '/assets/aistudio/Chamando_cavalo_final_46c490a9.mp4';

export const OpeningCutscenes: React.FC<OpeningCutscenesProps> = ({
  muted,
  onFadeStart,
  onFinish,
}) => {
  const [step, setStep] = useState<CutsceneStep>('story');
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [fadeOpacity, setFadeOpacity] = useState<number>(0);
  const [gameplayRevealed, setGameplayRevealed] = useState<boolean>(false);
  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1260,
    h: typeof window !== 'undefined' ? window.innerHeight : 540,
  }));

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const stepRef = useRef<CutsceneStep>(step);
  stepRef.current = step;
  const finishStartedRef = useRef<boolean>(false);

  useEffect(() => {
    const syncVp = () => {
      const w = Math.max(1, Math.round(window.visualViewport?.width ?? window.innerWidth));
      const h = Math.max(1, Math.round(window.visualViewport?.height ?? window.innerHeight));
      setVp({ w, h });
    };
    syncVp();
    window.addEventListener('resize', syncVp);
    window.addEventListener('orientationchange', syncVp);
    window.visualViewport?.addEventListener('resize', syncVp);
    return () => {
      window.removeEventListener('resize', syncVp);
      window.removeEventListener('orientationchange', syncVp);
      window.visualViewport?.removeEventListener('resize', syncVp);
    };
  }, []);

  const stopStoryAudio = useCallback(() => {
    const ac = audioCtxRef.current;
    audioCtxRef.current = null;
    gainRef.current = null;
    if (ac) {
      ac.close().catch(() => {});
    }
  }, []);

  // Ambient low medieval drone during the Story cutscene
  useEffect(() => {
    if (step !== 'story') {
      stopStoryAudio();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ac = new AudioCtx();
      const master = ac.createGain();
      master.gain.value = muted ? 0 : 0.16;
      master.connect(ac.destination);

      const freqs = [73.42, 110.0, 146.83]; // D2, A2, D3 dark medieval fifth
      freqs.forEach((f, idx) => {
        const osc = ac.createOscillator();
        const filter = ac.createBiquadFilter();
        const voiceGain = ac.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        voiceGain.gain.value = idx === 0 ? 0.38 : 0.24;
        osc.connect(filter);
        filter.connect(voiceGain);
        voiceGain.connect(master);
        osc.start();
      });

      audioCtxRef.current = ac;
      gainRef.current = master;
      if (ac.state === 'suspended') {
        ac.resume().catch(() => {});
      }
    } catch {
      // Ignore if AudioContext unavailable
    }

    return () => {
      stopStoryAudio();
    };
  }, [step, stopStoryAudio]);

  useEffect(() => {
    if (gainRef.current && audioCtxRef.current) {
      gainRef.current.gain.setTargetAtTime(
        muted ? 0 : 0.16,
        audioCtxRef.current.currentTime,
        0.06
      );
    }
  }, [muted]);

  // Advance Story slides automatically -> Mount Video
  useEffect(() => {
    if (step !== 'story') return;
    const current = STORY_SLIDES[slideIndex];
    if (!current) {
      setStep('mountVideo');
      return;
    }
    const timer = window.setTimeout(() => {
      if (slideIndex + 1 < STORY_SLIDES.length) {
        setSlideIndex((prev) => prev + 1);
      } else {
        setStep('mountVideo');
      }
    }, current.durationMs);
    return () => window.clearTimeout(timer);
  }, [step, slideIndex]);

  // Trigger full uncropped mount video playback when entering mountVideo
  useEffect(() => {
    if (step !== 'mountVideo') return;
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = 0;
    video.muted = muted;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback if browser policy blocks unmuted playback
        video.muted = true;
        video.play().catch(() => {});
      });
    }
  }, [step, muted]);

  const startFadeToGameplay = useCallback(() => {
    if (finishStartedRef.current) return;
    finishStartedRef.current = true;
    stopStoryAudio();
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore
      }
    }
    setStep('fadeOut');
    setFadeOpacity(1);

    window.setTimeout(() => {
      setGameplayRevealed(true);
      onFadeStart();
      window.setTimeout(() => {
        setFadeOpacity(0);
        window.setTimeout(() => {
          onFinish();
        }, 440);
      }, 100);
    }, 440);
  }, [onFadeStart, onFinish, stopStoryAudio]);

  const handleSkip = useCallback(() => {
    if (stepRef.current === 'story') {
      stopStoryAudio();
      setStep('mountVideo');
    } else if (stepRef.current === 'mountVideo') {
      startFadeToGameplay();
    }
  }, [startFadeToGameplay, stopStoryAudio]);

  const activeSlide = STORY_SLIDES[slideIndex] || STORY_SLIDES[0];

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center overflow-hidden select-none ${
        gameplayRevealed ? 'pointer-events-none bg-transparent' : 'bg-black'
      }`}
      aria-label="Abertura da História"
    >
      {/* 16:9 Stage (no gameplay controls, only PULAR in the corner) */}
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${
          gameplayRevealed ? 'bg-transparent' : 'bg-black'
        }`}
      >
        {step === 'story' && (
          <div className="relative h-full w-full overflow-hidden bg-black">
            {STORY_SLIDES.map((slide, idx) => {
              const active = idx === slideIndex;
              return (
                <div
                  key={slide.src}
                  className={`absolute inset-0 transition-opacity duration-700 ${
                    active ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <img
                    src={slide.src}
                    alt={slide.alt}
                    className="h-full w-full object-cover object-center transition-transform duration-[4400ms] ease-out"
                    style={{
                      transform: active
                        ? `scale(${slide.zoomTo}) translateX(${slide.panX})`
                        : `scale(${slide.zoomFrom})`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(4,6,10,0.45) 0%, rgba(4,6,10,0.08) 38%, rgba(4,6,10,0.18) 68%, rgba(4,6,10,0.86) 100%)',
                    }}
                  />
                </div>
              );
            })}

            {/* Story Subtitle */}
            <div className="pointer-events-none absolute inset-x-0 bottom-7 z-10 flex justify-center px-16">
              <p className="max-w-3xl text-center font-display text-sm font-medium tracking-wide text-slate-100 [text-shadow:0_2px_10px_rgba(0,0,0,0.98)] sm:text-lg">
                {activeSlide.caption}
              </p>
            </div>
          </div>
        )}

        {!gameplayRevealed && (step === 'mountVideo' || step === 'fadeOut') && (() => {
          const baseW = 1680;
          const baseH = 720;
          const scale = Math.max(vp.w / baseW, vp.h / baseH);
          const scaledW = baseW * scale;
          const scaledH = baseH * scale;
          const left = Math.min(0, Math.max(vp.w - scaledW, (vp.w - scaledW) * 0.5));
          const top = Math.min(0, Math.max(vp.h - scaledH, (vp.h - scaledH) * 0.5));
          return (
            <video
              ref={videoRef}
              src={MOUNT_VIDEO_SRC}
              playsInline
              autoPlay
              muted={muted}
              preload="auto"
              onEnded={startFadeToGameplay}
              onError={startFadeToGameplay}
              className="pointer-events-none fixed max-w-none max-h-none bg-transparent"
              style={{
                left: `${left.toFixed(2)}px`,
                top: `${top.toFixed(2)}px`,
                width: `${scaledW.toFixed(2)}px`,
                height: `${scaledH.toFixed(2)}px`,
                maxWidth: 'none',
                maxHeight: 'none',
                minWidth: 0,
                minHeight: 0,
                transform: 'none',
                imageRendering: 'auto',
              }}
            />
          );
        })()}

        {/* Single corner PULAR button (no other controls during cutscenes) */}
        {step !== 'fadeOut' && (
          <button
            type="button"
            id="btn-pular-cutscene"
            onClick={handleSkip}
            onTouchEnd={(e) => {
              e.preventDefault();
              handleSkip();
            }}
            className="absolute right-5 bottom-5 z-20 min-h-[44px] min-w-[96px] cursor-pointer rounded-xl border border-slate-200/35 bg-slate-950/60 px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-slate-100 uppercase backdrop-blur-sm transition active:scale-95"
          >
            PULAR
          </button>
        )}

        {/* Fade overlay between mount video and controllable horseback gameplay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 bg-black transition-opacity duration-400"
          style={{ opacity: fadeOpacity }}
        />
      </div>
    </div>
  );
};
