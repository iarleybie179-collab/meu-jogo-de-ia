import React, { useEffect, useRef, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import { preloadCharacterSpriteKit } from '../game/pixelHeroOverlay';
import { CharacterId } from '../game/types';
import { DravenSceneRenderer, imageUvToScreenPx } from './DravenSceneRenderer';

const DRAVEN_BG_URL =
  '/assets/aistudio/file_00000000dfa0820ea573f97d1db1807c_42defa79.png';
const MENU_COVER_URL = '/assets/aistudio/menu_cover_clean.jpg';

const CHECKPOINT_PAUSE_MS = 1050;

type LoadingStage = 'STAGE_1' | 'PAUSE_40' | 'STAGE_2' | 'PAUSE_75' | 'STAGE_3' | 'DONE';

interface DravenLoadingScreenProps {
  engineReady: boolean;
  compact?: boolean;
  onComplete: () => void;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  kind: 'crimson' | 'gold' | 'mist';
}

interface SwordEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  wobbleFreq: number;
  wobbleAmp: number;
  phase: number;
  hot: boolean;
}

function loadImageAsset(src: string, timeoutMs = 4500): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };
    img.src = src;
  });
}

function waitNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * Draws a dynamic, upward-rippling organic fire silhouette using scrolling waves
 * so flames visibly lick, twist, and leap upward around the vertical sword.
 */
function drawRipplingFireLayer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  topY: number,
  maxHalfWidth: number,
  t: number,
  speed: number,
  phaseOffset: number,
  ampScale: number,
  stops: [string, string, string, string]
) {
  const steps = 22;
  const tipOffset =
    Math.sin(t * speed * 0.9 + phaseOffset) * 11 * ampScale +
    Math.cos(t * speed * 1.4 + phaseOffset) * 6 * ampScale;
  const tipBob = Math.sin(t * speed * 1.15 + phaseOffset) * 7 * ampScale;
  const actualTopY = topY + tipBob;

  const leftPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps; // 0 = bottom near blade tip, 1 = top above pommel
    const y = bottomY - frac * (bottomY - actualTopY);

    // Taper smoothly near bottom tip and top flame tip, wider around blade & crossguard
    const envelope = Math.sin(Math.pow(frac, 0.72) * Math.PI) * (1 - frac * 0.25);
    const baseW = maxHalfWidth * (0.28 + envelope * 0.92);

    // Upward-traveling wave (+ t * speed shifts ripples UPWARD as y decreases)
    const wavePhase = frac * 9.5 + t * speed + phaseOffset;
    const rippleL =
      (Math.sin(wavePhase) * 6.5 + Math.cos(wavePhase * 1.73 - t * 3.1) * 3.8) *
      ampScale *
      (0.35 + frac * 0.85);
    const rippleR =
      (Math.sin(wavePhase + 2.1) * 6.5 + Math.cos(wavePhase * 1.61 - t * 2.7) * 3.8) *
      ampScale *
      (0.35 + frac * 0.85);

    const drift = tipOffset * Math.pow(frac, 1.35);
    leftPts.push([cx - baseW + rippleL + drift, y]);
    rightPts.push([cx + baseW + rippleR + drift, y]);
  }

  const grad = ctx.createLinearGradient(cx, bottomY, cx + tipOffset, actualTopY);
  grad.addColorStop(0, stops[0]);
  grad.addColorStop(0.35, stops[1]);
  grad.addColorStop(0.75, stops[2]);
  grad.addColorStop(1, stops[3]);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, bottomY + 3 * ampScale);
  for (let i = 0; i < leftPts.length; i++) {
    ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  }
  ctx.lineTo(cx + tipOffset, actualTopY - 4 * ampScale);
  for (let i = rightPts.length - 1; i >= 0; i--) {
    ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  }
  ctx.closePath();
  ctx.fill();
}

export const DravenLoadingScreen: React.FC<DravenLoadingScreenProps> = ({
  engineReady,
  compact = false,
  onComplete,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backFlameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontFlameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const swordGlowRef = useRef<HTMLDivElement | null>(null);
  const swordSvgRef = useRef<SVGSVGElement | null>(null);
  const moltenCoreRef = useRef<SVGPolygonElement | null>(null);
  const barFillRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLParagraphElement | null>(null);

  const [displayPct, setDisplayPct] = useState(0);
  const [completed, setCompleted] = useState(false);

  const realProgressRef = useRef(0);
  const engineReadyRef = useRef(engineReady);
  engineReadyRef.current = engineReady;

  const loadingStageRef = useRef<LoadingStage>('STAGE_1');
  const stage1AckRef = useRef<(() => void) | null>(null);
  const stage2AckRef = useRef<(() => void) | null>(null);
  const stage1DoneAt40Ref = useRef(false);
  const stage2DoneAt75Ref = useRef(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // 3-Stage Real Asset & Initialization Loader (0 -> 40% [pause] -> 75% [pause] -> 100%)
  useEffect(() => {
    let cancelled = false;

    const setRealProgress = (value: number) => {
      if (!cancelled) {
        realProgressRef.current = Math.max(realProgressRef.current, Math.min(100, value));
      }
    };

    const waitStageCheckpoint = (targetPct: 40 | 75): Promise<void> =>
      new Promise((resolve) => {
        if (cancelled) {
          resolve();
          return;
        }
        if (targetPct === 40) {
          if (stage1DoneAt40Ref.current) {
            resolve();
          } else {
            stage1AckRef.current = resolve;
          }
        } else {
          if (stage2DoneAt75Ref.current) {
            resolve();
          } else {
            stage2AckRef.current = resolve;
          }
        }
      });

    const runRealLoader = async () => {
      // === STAGE 1 (0% -> 40%): Splash art, typography fonts, cover/intro art & hero portraits ===
      loadingStageRef.current = 'STAGE_1';
      await loadImageAsset(DRAVEN_BG_URL);
      setRealProgress(10);

      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready.then(() => undefined),
          new Promise<void>((r) => window.setTimeout(r, 2500)),
        ]);
      }
      setRealProgress(20);

      await loadImageAsset(MENU_COVER_URL);
      setRealProgress(30);

      const portraitUrls = CHARACTERS.map((c) => c.portraitUrl).filter(
        (u): u is string => Boolean(u)
      );
      await Promise.all(portraitUrls.map((url) => loadImageAsset(url)));
      setRealProgress(40);

      // Pause cleanly at 40% until visual bar & sword freeze complete Stage 1 checkpoint
      await waitStageCheckpoint(40);
      if (cancelled) return;

      // === STAGE 2 (40% -> 75%): Bake procedural hero sprite kits ===
      loadingStageRef.current = 'STAGE_2';
      const heroIds: CharacterId[] = ['spartan', 'crow', 'mushroom', 'knight'];
      const perHero = 35 / heroIds.length;
      for (let i = 0; i < heroIds.length; i++) {
        if (cancelled) return;
        await waitNextFrame();
        preloadCharacterSpriteKit(heroIds[i]);
        setRealProgress(40 + perHero * (i + 1));
      }
      setRealProgress(75);

      // Pause cleanly at 75% until visual bar & sword freeze complete Stage 2 checkpoint
      await waitStageCheckpoint(75);
      if (cancelled) return;

      // === STAGE 3 (75% -> 100%): Verify GameEngine & Three.js pipeline readiness ===
      loadingStageRef.current = 'STAGE_3';
      const started = performance.now();
      while (!cancelled && !engineReadyRef.current && performance.now() - started < 4000) {
        await waitNextFrame();
      }
      setRealProgress(88);
      await waitNextFrame();
      await waitNextFrame();
      setRealProgress(100);
    };

    runRealLoader();
    return () => {
      cancelled = true;
      stage1AckRef.current?.();
      stage2AckRef.current?.();
      stage1AckRef.current = null;
      stage2AckRef.current = null;
    };
  }, []);

  // 60fps animation loop: roaring rippling red-orange flames, sparks & sword animation synced to loading stages
  useEffect(() => {
    const root = rootRef.current;
    const bgCanvas = bgCanvasRef.current;
    const backFlame = backFlameCanvasRef.current;
    const frontFlame = frontFlameCanvasRef.current;
    if (!root || !bgCanvas || !backFlame || !frontFlame) return;

    const bgCtx = bgCanvas.getContext('2d');
    const bCtx = backFlame.getContext('2d');
    const fCtx = frontFlame.getContext('2d');
    if (!bgCtx || !bCtx || !fCtx) return;

    const sceneCanvas = sceneCanvasRef.current;
    const sceneRenderer = sceneCanvas
      ? new DravenSceneRenderer(sceneCanvas, DRAVEN_BG_URL)
      : null;

    let width = root.clientWidth || 1280;
    let height = root.clientHeight || 720;

    const syncCanvasSize = (
      canvas: HTMLCanvasElement,
      ctx: CanvasRenderingContext2D | null,
      fallbackW: number,
      fallbackH: number
    ) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, canvas.clientWidth || fallbackW);
      const ch = Math.max(1, canvas.clientHeight || fallbackH);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { cw, ch };
    };

    const resize = () => {
      const bg = syncCanvasSize(
        bgCanvas,
        bgCtx,
        root.clientWidth || window.innerWidth,
        root.clientHeight || window.innerHeight
      );
      width = bg.cw;
      height = bg.ch;
      if (sceneCanvas) {
        syncCanvasSize(sceneCanvas, null, width, height);
      }
      syncCanvasSize(backFlame, bCtx, 164, 200);
      syncCanvasSize(frontFlame, fCtx, 164, 200);
    };
    resize();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(root);
    window.addEventListener('resize', resize);

    const skyClouds = Array.from({ length: 7 }, (_, i) => ({
      x: (i / 7) * width,
      y: height * (0.06 + (i % 4) * 0.085),
      vx: 6.5 + (i % 3) * 3.2,
      rx: 150 + (i % 3) * 55,
      ry: 28 + (i % 2) * 14,
      alpha: 0.14 + (i % 3) * 0.04,
      crimsonTint: i % 2 === 0,
    }));

    const valleyMist = Array.from({ length: 8 }, (_, i) => ({
      x: (i / 8) * width,
      y: height * (0.48 + (i % 4) * 0.095),
      vx: 10 + (i % 3) * 4.5,
      rx: 165 + (i % 3) * 60,
      ry: 24 + (i % 2) * 10,
      alpha: 0.065 + (i % 3) * 0.025,
    }));

    const particles: AmbientParticle[] = [
      ...Array.from({ length: 24 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 10,
        vy: -(7 + Math.random() * 14),
        size: 1.2 + Math.random() * 1.9,
        alpha: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        kind: 'crimson' as const,
      })),
      ...Array.from({ length: 12 }, () => ({
        x: width * (0.7 + Math.random() * 0.28),
        y: height * (0.6 + Math.random() * 0.36),
        vx: (Math.random() - 0.5) * 9,
        vy: -(6 + Math.random() * 11),
        size: 1.0 + Math.random() * 1.6,
        alpha: 0.22 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        kind: 'gold' as const,
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        x: (i / 6) * width,
        y: height * (0.58 + (i % 3) * 0.12),
        vx: 7 + Math.random() * 8,
        vy: 0,
        size: 140 + Math.random() * 110,
        alpha: 0.03 + Math.random() * 0.03,
        phase: Math.random() * Math.PI * 2,
        kind: 'mist' as const,
      })),
    ];

    const swordEmbers: SwordEmber[] = Array.from({ length: 38 }, (_, i) => ({
      x: (Math.random() - 0.5) * 38,
      y: 22 + Math.random() * 140,
      vx: (Math.random() - 0.5) * 26,
      vy: -(65 + Math.random() * 85),
      size: 1.3 + Math.random() * 2.4,
      life: Math.random(),
      maxLife: 0.42 + Math.random() * 0.55,
      wobbleFreq: 7 + Math.random() * 8,
      wobbleAmp: 12 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      hot: i % 3 === 0,
    }));

    let rafId = 0;
    const mountWallTime = performance.now();
    let lastNow = mountWallTime;
    let sceneAnimTime = 0;
    let swordAnimTime = 0;
    let shownProgress = 0;
    let lastRoundedPct = -1;
    let markedCompleted = false;
    let checkpoint40At: number | null = null;
    let checkpoint75At: number | null = null;
    let doneWallAt: number | null = null;
    let notifiedDone = false;

    const frame = (now: number) => {
      const rawDt = Math.max(0.001, (now - lastNow) / 1000);
      const dt = Math.min(0.05, rawDt);
      const barDt = Math.min(0.25, rawDt);
      lastNow = now;

      const target = realProgressRef.current;

      // Advance displayed bar smoothly toward real loaded target (never exceeding target)
      if (shownProgress < target) {
        const speedPerSec = 26;
        shownProgress = Math.min(target, shownProgress + speedPerSec * barDt);
        if (target - shownProgress < 0.15) {
          shownProgress = target;
        }
      }

      // Stage 1 Checkpoint Pause at 40%
      if (target >= 40 && shownProgress >= 40 && !stage1DoneAt40Ref.current) {
        loadingStageRef.current = 'PAUSE_40';
        if (checkpoint40At === null) {
          checkpoint40At = now;
        } else if (now - checkpoint40At >= CHECKPOINT_PAUSE_MS) {
          stage1DoneAt40Ref.current = true;
          loadingStageRef.current = 'STAGE_2';
          const ack = stage1AckRef.current;
          stage1AckRef.current = null;
          ack?.();
        }
      }

      // Stage 2 Checkpoint Pause at 75%
      if (target >= 75 && shownProgress >= 75 && !stage2DoneAt75Ref.current) {
        loadingStageRef.current = 'PAUSE_75';
        if (checkpoint75At === null) {
          checkpoint75At = now;
        } else if (now - checkpoint75At >= CHECKPOINT_PAUSE_MS) {
          stage2DoneAt75Ref.current = true;
          loadingStageRef.current = 'STAGE_3';
          const ack = stage2AckRef.current;
          stage2AckRef.current = null;
          ack?.();
        }
      }

      const rounded = Math.min(100, Math.floor(shownProgress));
      if (rounded !== lastRoundedPct) {
        lastRoundedPct = rounded;
        setDisplayPct(rounded);
      }

      if (barFillRef.current) {
        barFillRef.current.style.width = `${shownProgress.toFixed(2)}%`;
      }

      // Immediately transition smoothly to Main Menu once 100% & all resources are loaded
      if (target >= 100 && shownProgress >= 99.9 && !markedCompleted) {
        markedCompleted = true;
        loadingStageRef.current = 'DONE';
        setCompleted(true);
        doneWallAt = now;
      }

      // Controller 1: Draven & scenery clock runs continuously independent of progress pauses.
      sceneAnimTime += dt;

      // Controller 2: Bottom-right loading indicator sword freezes immediately at 40%, 75% & 100%,
      // resuming strictly from its exact frozen frame when the bar advances again.
      const isSwordFireActive =
        loadingStageRef.current === 'STAGE_1' ||
        loadingStageRef.current === 'STAGE_2' ||
        loadingStageRef.current === 'STAGE_3';

      if (isSwordFireActive) {
        swordAnimTime += dt;
      }

      if (doneWallAt !== null) {
        const sinceDone = (now - doneWallAt) / 1000;
        const fadeOut = Math.max(0, 1 - sinceDone / 0.45);
        root.style.opacity = fadeOut.toFixed(3);
        if (sinceDone >= 0.45 && !notifiedDone) {
          notifiedDone = true;
          onCompleteRef.current();
          return;
        }
      }

      const t = swordAnimTime;
      const st = sceneAnimTime;

      // Pulsing crimson-orange aura + animated levitating/breathing sword (frozen at 40% & 75% pauses)
      const flickerPulse =
        0.66 + 0.2 * Math.sin(t * 9.5) + 0.14 * Math.sin(t * 19.3);
      if (swordGlowRef.current) {
        swordGlowRef.current.style.opacity = Math.min(1, flickerPulse).toFixed(3);
      }
      if (swordSvgRef.current) {
        const bobY = Math.sin(t * 5.2) * 3.8;
        const tiltDeg = Math.sin(t * 3.4) * 2.0;
        const breathScale = 1 + Math.sin(t * 9.4) * 0.025;
        const glowPx = 10 + flickerPulse * 13;
        swordSvgRef.current.style.transform = `translate3d(0, ${bobY.toFixed(2)}px, 0) rotate(${tiltDeg.toFixed(2)}deg) scale(${breathScale.toFixed(4)})`;
        swordSvgRef.current.style.filter = `drop-shadow(0 0 ${glowPx.toFixed(1)}px rgba(239, 68, 68, 0.98))`;
      }
      if (moltenCoreRef.current) {
        moltenCoreRef.current.style.opacity = (0.76 + 0.24 * Math.sin(t * 13.5)).toFixed(3);
      }
      if (labelRef.current) {
        labelRef.current.style.opacity = (
          markedCompleted ? 1 : 0.86 + 0.14 * Math.sin(t * 3.1)
        ).toFixed(3);
      }

      // --- Render Roaring Rippling Fire Synchronized with Loading Stage ---
      const fw = backFlame.clientWidth || 164;
      const fh = backFlame.clientHeight || 200;
      const sc = fh / 200;
      const cx = fw * 0.5;
      const flameBottomY = fh * 0.88;
      const flameTopY = fh * 0.09;

      bCtx.clearRect(0, 0, fw, fh);
      fCtx.clearRect(0, 0, fw, fh);

      bCtx.save();
      // Ambient fiery glow bed
      const bedGrad = bCtx.createRadialGradient(
        cx,
        fh * 0.56,
        5 * sc,
        cx,
        fh * 0.54,
        74 * sc
      );
      bedGrad.addColorStop(0, 'rgba(249, 115, 22, 0.58)');
      bedGrad.addColorStop(0.4, 'rgba(220, 38, 38, 0.42)');
      bedGrad.addColorStop(0.72, 'rgba(127, 29, 29, 0.14)');
      bedGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bCtx.fillStyle = bedGrad;
      bCtx.fillRect(0, 0, fw, fh);

      bCtx.globalCompositeOperation = 'lighter';

      // Layer 1: Wide roaring crimson outer fire silhouette rippling upward
      drawRipplingFireLayer(
        bCtx,
        cx,
        flameBottomY,
        flameTopY,
        29 * sc,
        t,
        9.2,
        0.0,
        sc,
        [
          'rgba(153, 27, 27, 0.78)',
          'rgba(220, 38, 38, 0.72)',
          'rgba(239, 68, 68, 0.36)',
          'rgba(220, 38, 38, 0)',
        ]
      );

      // Layer 2: Secondary counter-phase crimson-orange roaring fire layer
      drawRipplingFireLayer(
        bCtx,
        cx,
        flameBottomY - 4 * sc,
        flameTopY + 10 * sc,
        24 * sc,
        t,
        11.8,
        2.3,
        sc * 0.95,
        [
          'rgba(234, 88, 12, 0.8)',
          'rgba(249, 115, 22, 0.68)',
          'rgba(239, 68, 68, 0.32)',
          'rgba(249, 115, 22, 0)',
        ]
      );

      // Layer 3: Intense golden-orange inner fire licking tightly around the blade
      drawRipplingFireLayer(
        bCtx,
        cx,
        flameBottomY - 8 * sc,
        flameTopY + 26 * sc,
        15 * sc,
        t,
        14.2,
        4.4,
        sc * 0.8,
        [
          'rgba(254, 240, 138, 0.85)',
          'rgba(251, 146, 60, 0.72)',
          'rgba(239, 68, 68, 0.25)',
          'rgba(251, 146, 60, 0)',
        ]
      );
      bCtx.restore();

      // Foreground layer: licking fiery wisps on blade edges + fast rising glowing sparks
      fCtx.save();
      fCtx.globalCompositeOperation = 'lighter';

      drawRipplingFireLayer(
        fCtx,
        cx - 12 * sc,
        flameBottomY - 18 * sc,
        flameTopY + 46 * sc,
        7 * sc,
        t,
        13.5,
        1.1,
        sc * 0.6,
        [
          'rgba(251, 146, 60, 0.42)',
          'rgba(239, 68, 68, 0.3)',
          'rgba(220, 38, 38, 0.12)',
          'rgba(220, 38, 38, 0)',
        ]
      );
      drawRipplingFireLayer(
        fCtx,
        cx + 12 * sc,
        flameBottomY - 22 * sc,
        flameTopY + 42 * sc,
        7 * sc,
        t,
        14.1,
        3.7,
        sc * 0.6,
        [
          'rgba(251, 146, 60, 0.42)',
          'rgba(239, 68, 68, 0.3)',
          'rgba(220, 38, 38, 0.12)',
          'rgba(220, 38, 38, 0)',
        ]
      );

      // Fast rising glowing embers & spark streaks on bottom-right sword (frozen at 40% & 75% pauses)
      for (let i = 0; i < swordEmbers.length; i++) {
        const e = swordEmbers[i];
        if (isSwordFireActive) {
          e.life += dt;
          e.x += (e.vx + Math.sin(t * e.wobbleFreq + e.phase) * e.wobbleAmp) * dt;
          e.y += e.vy * dt;
          if (e.life >= e.maxLife || e.y < 6) {
            e.life = 0;
            e.x = (Math.random() - 0.5) * 34;
            e.y = 148 + Math.random() * 28;
            e.vx = (Math.random() - 0.5) * 26;
            e.vy = -(65 + Math.random() * 85);
          }
        }
        const progress = e.life / e.maxLife;
        const alpha = Math.sin(progress * Math.PI) * 0.96;
        if (alpha <= 0.03) continue;

        const ex = cx + e.x * sc;
        const ey = e.y * sc;
        const er = e.size * sc;

        // Soft glowing spark trail
        fCtx.globalAlpha = alpha * 0.48;
        fCtx.strokeStyle = e.hot ? '#fde047' : '#f97316';
        fCtx.lineWidth = er * 1.1;
        fCtx.lineCap = 'round';
        fCtx.beginPath();
        fCtx.moveTo(ex, ey);
        fCtx.lineTo(ex - e.vx * 0.05 * sc, ey - e.vy * 0.07 * sc);
        fCtx.stroke();

        // Bright ember core
        fCtx.globalAlpha = alpha;
        fCtx.fillStyle = e.hot ? '#fef9c3' : i % 2 === 0 ? '#fb923c' : '#ef4444';
        fCtx.beginPath();
        fCtx.arc(ex, ey, er * 0.78, 0, Math.PI * 2);
        fCtx.fill();
      }
      fCtx.restore();

      // Render Draven + Cloth Physics + Resting Blade Flames & Clean Backdrop using continuous `sceneAnimTime` (`st`)
      sceneRenderer?.render(st, dt, width, height);

      const sceneTelemetry = sceneRenderer?.getTelemetry();
      const windGust = sceneTelemetry?.windGust ?? 1.0;
      const crimsonPulse = sceneTelemetry?.crimsonPulse ?? 0;

      // --- Draw Continuous Clouds, Valley Mist, Moon/Torch Glows & Environmental Embers ---
      bgCtx.clearRect(0, 0, width, height);

      // 1) Stationary Red Moon subtle atmospheric crimson halo
      const moonPos = imageUvToScreenPx(0.692, 0.155, width, height);
      const moonPulse = 0.16 + 0.06 * Math.sin(st * 1.45) + crimsonPulse * 0.03;
      const moonRad = Math.min(width, height) * 0.25;
      const moonGrad = bgCtx.createRadialGradient(
        moonPos.x,
        moonPos.y,
        moonRad * 0.22,
        moonPos.x,
        moonPos.y,
        moonRad
      );
      moonGrad.addColorStop(0, `rgba(220, 38, 38, ${moonPulse.toFixed(3)})`);
      moonGrad.addColorStop(0.55, `rgba(153, 27, 27, ${(moonPulse * 0.45).toFixed(3)})`);
      moonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bgCtx.fillStyle = moonGrad;
      bgCtx.beginPath();
      bgCtx.arc(moonPos.x, moonPos.y, moonRad, 0, Math.PI * 2);
      bgCtx.fill();

      // 2) Slow drifting dark clouds in the upper sky (continuous)
      for (let i = 0; i < skyClouds.length; i++) {
        const c = skyClouds[i];
        c.x += c.vx * (0.85 + 0.3 * windGust) * dt;
        if (c.x - c.rx > width) c.x = -c.rx;
        const grad = bgCtx.createRadialGradient(c.x, c.y, 4, c.x, c.y, c.rx);
        const rCol = c.crimsonTint ? 28 : 14;
        const gCol = c.crimsonTint ? 12 : 16;
        const bCol = c.crimsonTint ? 20 : 28;
        grad.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${c.alpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(8, 6, 12, 0)');
        bgCtx.fillStyle = grad;
        bgCtx.beginPath();
        bgCtx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
        bgCtx.fill();
      }

      // 3) Smooth mist drifting between castle arches & ruins (continuous, clear of Draven)
      for (let i = 0; i < valleyMist.length; i++) {
        const m = valleyMist[i];
        m.x += m.vx * (0.75 + 0.45 * windGust) * dt;
        if (m.x - m.rx > width) m.x = width * 0.34 - m.rx;
        const dravenClearance = Math.max(0, Math.min(1, (m.x - width * 0.34) / (width * 0.16)));
        if (dravenClearance <= 0.01) continue;
        const a = m.alpha * dravenClearance;
        const grad = bgCtx.createRadialGradient(m.x, m.y, 6, m.x, m.y, m.rx);
        grad.addColorStop(0, `rgba(115, 130, 165, ${a})`);
        grad.addColorStop(0.6, `rgba(60, 48, 74, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(10, 8, 16, 0)');
        bgCtx.fillStyle = grad;
        bgCtx.beginPath();
        bgCtx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2);
        bgCtx.fill();
      }

      // 4) Flickering warm torch & castle illumination points (continuous)
      const torchPoints = [
        { u: 0.025, v: 0.445, r: 0.11, spd: 9.5, ph: 0.3 }, // left brazier
        { u: 0.735, v: 0.355, r: 0.055, spd: 7.2, ph: 1.8 }, // main castle keep
        { u: 0.77, v: 0.405, r: 0.05, spd: 8.4, ph: 3.1 }, // eastern tower
        { u: 0.655, v: 0.44, r: 0.045, spd: 6.7, ph: 4.5 }, // western arch spire
      ];
      bgCtx.save();
      bgCtx.globalCompositeOperation = 'lighter';
      for (const tp of torchPoints) {
        const pos = imageUvToScreenPx(tp.u, tp.v, width, height);
        const flick = 0.14 + 0.09 * Math.sin(st * tp.spd + tp.ph) * Math.cos(st * (tp.spd * 0.61) + tp.ph);
        const rad = Math.min(width, height) * tp.r;
        const grad = bgCtx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, rad);
        grad.addColorStop(0, `rgba(251, 146, 60, ${flick})`);
        grad.addColorStop(0.5, `rgba(220, 38, 38, ${flick * 0.45})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bgCtx.fillStyle = grad;
        bgCtx.beginPath();
        bgCtx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
        bgCtx.fill();
      }
      bgCtx.restore();

      // 5) Floating crimson embers & ambient dust motes (continuous independent animation)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += dt * 1.4;
        if (p.kind === 'mist') {
          p.x += p.vx * (0.75 + 0.45 * windGust) * dt;
          if (p.x - p.size > width) p.x = -p.size;
        } else {
          const gustPush = Math.max(0, windGust - 1) * 18;
          p.x += (p.vx + gustPush + Math.sin(p.phase) * 5) * dt;
          p.y += p.vy * dt;
          if (p.kind === 'crimson') {
            if (p.y < -10) {
              p.y = height + 8;
              p.x = Math.random() * width;
            }
            if (p.x < -10) p.x = width + 8;
            if (p.x > width + 10) p.x = -8;
          } else {
            if (p.y < height * 0.55) {
              p.y = height * (0.82 + Math.random() * 0.16);
              p.x = width * (0.7 + Math.random() * 0.28);
            }
          }
        }

        if (p.kind === 'mist') {
          const grad = bgCtx.createRadialGradient(p.x, p.y, 8, p.x, p.y, p.size);
          grad.addColorStop(0, `rgba(120, 20, 32, ${p.alpha})`);
          grad.addColorStop(1, 'rgba(12, 8, 14, 0)');
          bgCtx.globalAlpha = 1;
          bgCtx.fillStyle = grad;
          bgCtx.beginPath();
          bgCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          bgCtx.fill();
          continue;
        }

        const flicker = 0.6 + 0.4 * Math.sin(p.phase * 2.1);
        bgCtx.globalAlpha = Math.min(1, p.alpha * flicker);
        bgCtx.fillStyle = p.kind === 'gold' ? '#f5d076' : '#ef4444';
        bgCtx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      bgCtx.globalAlpha = 1;

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      sceneRenderer?.dispose();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-label={completed ? 'Carregamento concluído' : `Carregando ${displayPct}%`}
      className="absolute inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#050408] select-none"
    >
      {/* 16:9 Draven & Dark Castle Backdrop (Original Artwork + WebGL Idle/Cape/Scenery Animation) */}
      <div className="pointer-events-none relative h-full w-full">
        <img
          src={DRAVEN_BG_URL}
          alt="Draven diante do castelo gótico sob a lua vermelha"
          className="h-full w-full object-cover object-left"
        />

        {/* Animated WebGL Scene Layer (Draven breathing, cape/banner wind, brazier, window flicker & subtle parallax) */}
        <canvas
          ref={sceneCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Subtle atmospheric perimeter vignette without obscuring Draven or the castle */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 88% at 45% 48%, transparent 56%, rgba(5,4,8,0.48) 88%, rgba(5,4,8,0.82) 100%)',
          }}
        />

        {/* Localized bottom-right cliff shadow blend concealing only the static reference corner UI */}
        <div
          className="absolute right-0 bottom-0 h-[42%] w-[48%]"
          style={{
            background:
              'radial-gradient(ellipse 90% 88% at 86% 88%, rgba(6,5,10,0.995) 48%, rgba(6,5,10,0.92) 68%, rgba(6,5,10,0.45) 84%, transparent 100%)',
          }}
        />
      </div>

      {/* Discrete Environmental Particles (crimson embers, golden motes, faint valley mist) */}
      <canvas
        ref={bgCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* MANDATORY BOTTOM-RIGHT LOADING BAR & VERTICAL FLAMING SWORD (MATCHING REFERENCE) */}
      <div
        className={`pointer-events-none absolute z-10 flex items-center ${
          compact
            ? 'right-3 bottom-2.5'
            : 'right-5 bottom-4 sm:right-8 sm:bottom-6'
        }`}
      >
        {/* Left/Center Progress Label + Ornate Crimson/Gold Bar + Percentage */}
        <div
          className={`relative z-10 flex flex-col items-center ${
            compact ? '-mr-7 w-[178px]' : '-mr-9 w-[215px] sm:-mr-10 sm:w-[252px]'
          }`}
        >
          <p
            ref={labelRef}
            className={`font-display text-center font-semibold tracking-[0.18em] text-[#f0d494] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
              compact ? 'mb-1 text-[10px]' : 'mb-1.5 text-xs sm:text-[13px]'
            }`}
          >
            {completed ? 'CARREGAMENTO CONCLUÍDO' : 'CARREGANDO...'}
          </p>

          {/* Ornate Gothic Progress Bar with Left Spearhead Cap */}
          <div className="relative flex w-full items-center">
            <svg
              viewBox="0 0 24 20"
              aria-hidden="true"
              className={`-mr-1 shrink-0 drop-shadow-[0_0_6px_rgba(220,38,38,0.65)] ${
                compact ? 'h-3.5 w-4' : 'h-4 w-5'
              }`}
            >
              <polygon
                points="1,10 13,3 23,10 13,17"
                fill="#1f1619"
                stroke="#b89044"
                strokeWidth="1.4"
              />
              <polygon points="6,10 13,6.5 19,10 13,13.5" fill="#991b1b" />
            </svg>

            <div
              className={`relative flex-1 border border-[#a47d33] bg-[#08050a] p-[2px] shadow-[0_0_16px_rgba(0,0,0,0.95),inset_0_1px_2px_rgba(0,0,0,0.9)] ${
                compact ? 'h-2.5' : 'h-3.5'
              }`}
            >
              <div className="relative h-full w-full overflow-hidden bg-[#120a0d]">
                <div
                  ref={barFillRef}
                  className="relative h-full bg-gradient-to-r from-[#580c14] via-[#b91c1c] to-[#ef4444]"
                  style={{ width: '0%' }}
                >
                  <div className="absolute inset-y-0 right-0 w-2 bg-gradient-to-r from-orange-500/40 to-[#fef08a] shadow-[0_0_10px_rgba(251,146,60,0.95)]" />
                  <div className="absolute inset-x-0 top-0 h-[1px] bg-white/25" />
                </div>
              </div>
            </div>
          </div>

          <div
            className={`font-mono-tabular font-semibold tracking-[0.16em] text-[#e5c989] drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] ${
              compact ? 'mt-1 text-[10px]' : 'mt-1.5 text-xs'
            }`}
          >
            {displayPct}%
          </div>
        </div>

        {/* Vertical Flaming Sword Anchored at Right End of Bar (Faithful to Reference) */}
        <div
          className={`relative z-20 flex shrink-0 items-center justify-center ${
            compact
              ? 'h-[116px] w-[94px]'
              : 'h-[150px] w-[122px] sm:h-[172px] sm:w-[140px]'
          }`}
        >
          {/* Intense Pulsing Red-Orange Fire Halo (smooth falloff without hard oval border) */}
          <div
            ref={swordGlowRef}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6"
            style={{
              background:
                'radial-gradient(ellipse 52% 60% at 50% 54%, rgba(249,115,22,0.52) 0%, rgba(220,38,38,0.34) 36%, rgba(127,29,29,0.12) 60%, transparent 78%)',
            }}
          />

          {/* Back Roaring Crimson & Orange Fire Canvas (oversized so flame tips never clip) */}
          <canvas
            ref={backFlameCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)]"
          />

          {/* Vertical Dark-Fantasy Gothic Broadsword (Pommel/Grip/Guard at Top, Point Down — Reference Silhouette) */}
          <svg
            ref={swordSvgRef}
            viewBox="0 0 90 150"
            className="relative z-10 h-[82%] w-auto will-change-transform drop-shadow-[0_0_10px_rgba(239,68,68,0.95)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="refBladeSteelL" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ea580c" />
                <stop offset="22%" stopColor="#475569" />
                <stop offset="78%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
              <linearGradient id="refBladeSteelR" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f97316" />
                <stop offset="22%" stopColor="#334155" />
                <stop offset="80%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
              <linearGradient id="refBladeMoltenCore" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="45%" stopColor="#fb923c" />
                <stop offset="85%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#fef3c7" />
              </linearGradient>
              <linearGradient id="refCrossguardMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#d4af66" />
                <stop offset="45%" stopColor="#6b5134" />
                <stop offset="100%" stopColor="#261816" />
              </linearGradient>
              <linearGradient id="refGripMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9a7b4f" />
                <stop offset="50%" stopColor="#2c1d18" />
                <stop offset="100%" stopColor="#7c2d12" />
              </linearGradient>
            </defs>

            {/* Top Faceted Gothic Pommel */}
            <polygon
              points="45,8 51.5,14 48.5,22 41.5,22 38.5,14"
              fill="url(#refCrossguardMetal)"
              stroke="#1a0d0b"
              strokeWidth="1.1"
            />
            <polygon points="45,10.5 48.5,14 45,18.5 41.5,14" fill="#dc2626" opacity="0.85" />

            {/* Vertical Ribbed Grip (Cabo) */}
            <rect
              x="41.2"
              y="21.5"
              width="7.6"
              height="22"
              rx="1"
              fill="url(#refGripMetal)"
              stroke="#1a0d0b"
              strokeWidth="1"
            />
            <line x1="41.4" y1="26" x2="48.6" y2="27.5" stroke="#d4af66" strokeWidth="1" opacity="0.7" />
            <line x1="41.4" y1="31" x2="48.6" y2="32.5" stroke="#d4af66" strokeWidth="1" opacity="0.7" />
            <line x1="41.4" y1="36" x2="48.6" y2="37.5" stroke="#d4af66" strokeWidth="1" opacity="0.7" />
            <line x1="41.4" y1="40.5" x2="48.6" y2="42" stroke="#d4af66" strokeWidth="1" opacity="0.7" />

            {/* Ornate Horned Gothic Crossguard (Guarda) */}
            <path
              d="M45 42
                 L53 43.5
                 Q64 42 73 33
                 Q71 42 66 47.5
                 L72 51
                 Q60 51.5 52 53.5
                 L45 60
                 L38 53.5
                 Q30 51.5 18 51
                 L24 47.5
                 Q19 42 17 33
                 Q26 42 37 43.5 Z"
              fill="url(#refCrossguardMetal)"
              stroke="#140907"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Fiery Rim Highlight on Crossguard */}
            <path
              d="M20 36 Q28 43 38 44.5 L45 43.5 L52 44.5 Q62 43 70 36"
              fill="none"
              stroke="#fb923c"
              strokeWidth="1"
              opacity="0.85"
            />
            {/* Glowing Crimson/Amber Core Gem at Crossguard Center */}
            <polygon
              points="45,44.5 49.2,49.5 45,55 40.8,49.5"
              fill="#ef4444"
              stroke="#fef08a"
              strokeWidth="0.75"
            />

            {/* Long Sharp Double-Edged Blade (Lâmina) Pointing Down */}
            <polygon
              points="37.5,54 45,59 45,142 39,122"
              fill="url(#refBladeSteelL)"
              stroke="#12080a"
              strokeWidth="0.9"
            />
            <polygon
              points="52.5,54 45,59 45,142 51,122"
              fill="url(#refBladeSteelR)"
              stroke="#12080a"
              strokeWidth="0.9"
            />

            {/* Glowing Fiery Blade Edge Highlights */}
            <polyline
              points="37.8,55 39.2,122 45,142"
              fill="none"
              stroke="#fdba74"
              strokeWidth="1.25"
              opacity="0.9"
            />
            <polyline
              points="52.2,55 50.8,122 45,142"
              fill="none"
              stroke="#f97316"
              strokeWidth="1.25"
              opacity="0.9"
            />

            {/* Central Incandescent Molten Ridge / Fuller */}
            <polygon
              ref={moltenCoreRef}
              points="45,59 47.2,63 46.2,122 45,138 43.8,122 42.8,63"
              fill="url(#refBladeMoltenCore)"
              opacity="0.95"
            />
          </svg>

          {/* Foreground Translucent Flame Wisps & Bright Rising Spark Streaks */}
          <canvas
            ref={frontFlameCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 z-20 h-[calc(100%+24px)] w-[calc(100%+24px)]"
          />
        </div>
      </div>
    </div>
  );
};
