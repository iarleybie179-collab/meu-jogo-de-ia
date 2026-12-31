// Continuous Atmospheric Scene, Seamless Cloth Physics & Cohesive Draven Animator.
// Keeps Draven in his exact original pose, armor, face, and sword position while driving
// smooth chest breathing, seamless wind-rippled cape & banner cloth, resting blade flames,
// and reactive dark-fantasy scenery completely independent of loading bar pauses.

export interface DravenStageTelemetry {
  windGust: number;
  crimsonPulse: number;
}

interface CutoutSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  worldPivotU: number;
  worldPivotV: number;
}

interface BladeEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hot: boolean;
  phase: number;
}

type Poly = Array<[number, number]>;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes exact screen-space pixel position matching CSS `object-cover object-left`
 * so overlays (moon halo, torches, ambient particles) align 1:1 with the rendered scene.
 */
export function imageUvToScreenPx(
  u: number,
  v: number,
  canvasW: number,
  canvasH: number,
  imgW = 1672,
  imgH = 941
): { x: number; y: number } {
  const cAspect = canvasW / Math.max(1, canvasH);
  const iAspect = imgW / Math.max(1, imgH);
  if (cAspect > iAspect) {
    const drawH = canvasW / iAspect;
    const offsetY = (canvasH - drawH) * 0.5;
    return { x: u * canvasW, y: offsetY + v * drawH };
  } else {
    const drawW = canvasH * iAspect;
    return { x: u * drawW, y: v * canvasH };
  }
}

function getCoverTransform(
  canvasW: number,
  canvasH: number,
  imgW: number,
  imgH: number
): { drawX: number; drawY: number; drawW: number; drawH: number } {
  const cAspect = canvasW / Math.max(1, canvasH);
  const iAspect = imgW / Math.max(1, imgH);
  if (cAspect > iAspect) {
    const drawW = canvasW;
    const drawH = canvasW / iAspect;
    return { drawX: 0, drawY: (canvasH - drawH) * 0.5, drawW, drawH };
  } else {
    const drawW = canvasH * iAspect;
    const drawH = canvasH;
    return { drawX: 0, drawY: 0, drawW, drawH };
  }
}

function createPolygonMaskCanvas(
  w: number,
  h: number,
  polyUv: Poly,
  featherPx: number,
  excludePolys?: Poly[]
): HTMLCanvasElement {
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const ctx = mask.getContext('2d');
  if (!ctx) return mask;

  ctx.save();
  if (featherPx > 0) {
    ctx.filter = `blur(${featherPx}px)`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  polyUv.forEach(([u, v], idx) => {
    const x = u * w;
    const y = v * h;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();

  if (excludePolys && excludePolys.length > 0) {
    ctx.globalCompositeOperation = 'destination-out';
    for (const ex of excludePolys) {
      ctx.beginPath();
      ex.forEach(([u, v], idx) => {
        const x = u * w;
        const y = v * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  return mask;
}

function extractMaskedCutout(
  sourceCanvas: HTMLCanvasElement,
  polyUv: Poly,
  pivotUv: [number, number],
  featherPx: number,
  options?: {
    excludePolys?: Poly[];
    redFabricOnly?: boolean;
    excludeBrightSky?: boolean;
    padPx?: number;
  }
): CutoutSprite {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const pad = options?.padPx ?? Math.ceil(featherPx * 2 + 8);

  let minU = 1;
  let minV = 1;
  let maxU = 0;
  let maxV = 0;
  for (const [u, v] of polyUv) {
    if (u < minU) minU = u;
    if (v < minV) minV = v;
    if (u > maxU) maxU = u;
    if (v > maxV) maxV = v;
  }

  const srcX = Math.max(0, Math.floor(minU * sw) - pad);
  const srcY = Math.max(0, Math.floor(minV * sh) - pad);
  const endX = Math.min(sw, Math.ceil(maxU * sw) + pad);
  const endY = Math.min(sh, Math.ceil(maxV * sh) + pad);
  const cw = Math.max(2, endX - srcX);
  const ch = Math.max(2, endY - srcY);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    return {
      canvas: out,
      width: cw,
      height: ch,
      pivotX: pivotUv[0] * sw - srcX,
      pivotY: pivotUv[1] * sh - srcY,
      worldPivotU: pivotUv[0],
      worldPivotV: pivotUv[1],
    };
  }

  const mask = document.createElement('canvas');
  mask.width = cw;
  mask.height = ch;
  const mCtx = mask.getContext('2d');
  if (mCtx) {
    mCtx.save();
    if (featherPx > 0) {
      mCtx.filter = `blur(${featherPx}px)`;
    }
    mCtx.fillStyle = '#ffffff';
    mCtx.beginPath();
    polyUv.forEach(([u, v], idx) => {
      const x = u * sw - srcX;
      const y = v * sh - srcY;
      if (idx === 0) mCtx.moveTo(x, y);
      else mCtx.lineTo(x, y);
    });
    mCtx.closePath();
    mCtx.fill();

    if (options?.excludePolys) {
      mCtx.globalCompositeOperation = 'destination-out';
      for (const ex of options.excludePolys) {
        mCtx.beginPath();
        ex.forEach(([u, v], idx) => {
          const x = u * sw - srcX;
          const y = v * sh - srcY;
          if (idx === 0) mCtx.moveTo(x, y);
          else mCtx.lineTo(x, y);
        });
        mCtx.closePath();
        mCtx.fill();
      }
    }
    mCtx.restore();
  }

  oCtx.drawImage(sourceCanvas, srcX, srcY, cw, ch, 0, 0, cw, ch);
  oCtx.globalCompositeOperation = 'destination-in';
  oCtx.drawImage(mask, 0, 0);
  oCtx.globalCompositeOperation = 'source-over';

  if (options?.redFabricOnly || options?.excludeBrightSky) {
    const imgData = oCtx.getImageData(0, 0, cw, ch);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (options.redFabricOnly) {
        const redDom = r - Math.max(g, b);
        const fabricAlpha = smoothstep(8, 32, redDom);
        const darkCrimsonFold =
          r > g + 5 && r > b + 5 && r + g + b < 115 ? 0.65 : 0;
        const keep = Math.max(fabricAlpha, darkCrimsonFold);
        data[i + 3] = Math.round(a * keep);
      } else if (options.excludeBrightSky) {
        const coolSky = b > r + 10 && g >= r && b > 48;
        if (coolSky) {
          const skyFade = 1 - smoothstep(48, 82, b);
          data[i + 3] = Math.round(a * skyFade);
        }
      }
    }
    oCtx.putImageData(imgData, 0, 0);
  }

  return {
    canvas: out,
    width: cw,
    height: ch,
    pivotX: pivotUv[0] * sw - srcX,
    pivotY: pivotUv[1] * sh - srcY,
    worldPivotU: pivotUv[0],
    worldPivotV: pivotUv[1],
  };
}

/**
 * Reconstructs clean background ONLY behind the billowing outer cape wings and hanging banner,
 * leaving Draven's entire body, face, armor, legs, and sword 100% intact and razor-sharp.
 */
function buildCleanBackdrop(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const clean = document.createElement('canvas');
  clean.width = w;
  clean.height = h;
  const ctx = clean.getContext('2d');
  if (!ctx) return srcCanvas;

  ctx.drawImage(srcCanvas, 0, 0);

  const patchRegion = (
    targetPoly: Poly,
    sampleOffsetsUv: Array<{ du: number; dv: number; weight: number }>,
    featherPx: number,
    darkenFactor = 1
  ) => {
    const patch = document.createElement('canvas');
    patch.width = w;
    patch.height = h;
    const pCtx = patch.getContext('2d');
    if (!pCtx) return;

    for (const sample of sampleOffsetsUv) {
      pCtx.globalAlpha = sample.weight;
      pCtx.drawImage(srcCanvas, sample.du * w, sample.dv * h);
    }
    pCtx.globalAlpha = 1;

    if (darkenFactor < 0.999) {
      pCtx.globalCompositeOperation = 'source-atop';
      pCtx.fillStyle = `rgba(6, 5, 11, ${1 - darkenFactor})`;
      pCtx.fillRect(0, 0, w, h);
    }

    const mask = createPolygonMaskCanvas(w, h, targetPoly, featherPx);
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.drawImage(mask, 0, 0);

    ctx.drawImage(patch, 0, 0);
  };

  // 1) Behind hanging left banner (u: 0.064..0.156, v: 0.125..0.520)
  patchRegion(
    [
      [0.068, 0.125],
      [0.156, 0.155],
      [0.152, 0.525],
      [0.064, 0.515],
    ],
    [
      { du: 0.088, dv: 0.0, weight: 0.55 },
      { du: -0.055, dv: -0.04, weight: 0.55 },
    ],
    10,
    0.85
  );

  // 2) Behind outer left cape wing sky (stops cleanly before Draven's back armor at u=0.276)
  patchRegion(
    [
      [0.068, 0.345],
      [0.274, 0.345],
      [0.274, 0.600],
      [0.066, 0.585],
    ],
    [
      { du: 0.0, dv: -0.22, weight: 0.65 },
      { du: -0.07, dv: -0.14, weight: 0.45 },
    ],
    12,
    0.72
  );

  // 3) Behind outer left cape wing stone steps (stops cleanly before Draven's legs/sword)
  patchRegion(
    [
      [0.082, 0.575],
      [0.272, 0.595],
      [0.270, 0.720],
      [0.078, 0.705],
    ],
    [
      { du: -0.055, dv: 0.04, weight: 0.65 },
      { du: 0.03, dv: 0.095, weight: 0.55 },
    ],
    10,
    0.76
  );

  // 4) Behind outer right trailing cape tail (stops cleanly right of Draven's body at u=0.376)
  patchRegion(
    [
      [0.378, 0.490],
      [0.578, 0.545],
      [0.575, 0.785],
      [0.376, 0.755],
    ],
    [
      { du: 0.06, dv: -0.095, weight: 0.62 },
      { du: 0.14, dv: -0.035, weight: 0.48 },
    ],
    12,
    0.76
  );

  return clean;
}

export class DravenSceneRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private ready = false;
  private imgW = 1672;
  private imgH = 941;

  private cleanBackdrop: HTMLCanvasElement | null = null;
  private bannerSprite: CutoutSprite | null = null;
  private leftCapeSprite: CutoutSprite | null = null;
  private rightCapeSprite: CutoutSprite | null = null;
  private dravenUpperBreathSprite: CutoutSprite | null = null;
  private dravenBodySprite: CutoutSprite | null = null;

  private bladeEmbers: BladeEmber[] = [];

  // Smooth monotonically integrated cloth phases (never jump or run backwards when wind speed varies)
  private capePhase = 0;
  private bannerPhase = 0;

  private telemetry: DravenStageTelemetry = {
    windGust: 1.0,
    crimsonPulse: 0,
  };

  constructor(canvas: HTMLCanvasElement, imageUrl: string) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });

    for (let i = 0; i < 36; i++) {
      this.bladeEmbers.push({
        x: 0,
        y: 0,
        vx: (Math.random() - 0.5) * 24,
        vy: -(42 + Math.random() * 68),
        size: 1.1 + Math.random() * 2.0,
        life: Math.random(),
        maxLife: 0.48 + Math.random() * 0.62,
        hot: i % 3 === 0,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const img = new Image();
    img.onload = () => {
      this.imgW = img.naturalWidth || 1672;
      this.imgH = img.naturalHeight || 941;
      this.buildLayers(img);
      this.ready = true;
    };
    img.src = imageUrl;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getTelemetry(): DravenStageTelemetry {
    return this.telemetry;
  }

  private buildLayers(img: HTMLImageElement): void {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = this.imgW;
    srcCanvas.height = this.imgH;
    const sCtx = srcCanvas.getContext('2d');
    if (!sCtx) return;
    sCtx.drawImage(img, 0, 0, this.imgW, this.imgH);

    // 1. Clean backdrop behind banner and outer cape wings
    this.cleanBackdrop = buildCleanBackdrop(srcCanvas);

    // 2. Hanging crimson banner (top bar pinned at u=0.110, v=0.125)
    this.bannerSprite = extractMaskedCutout(
      srcCanvas,
      [
        [0.068, 0.115],
        [0.154, 0.148],
        [0.146, 0.520],
        [0.062, 0.505],
      ],
      [0.110, 0.125],
      4,
      { excludeBrightSky: true }
    );

    // 3. Left & Right red tattered cape wings (pinned solidly behind shoulder cowl & back waist)
    this.leftCapeSprite = extractMaskedCutout(
      srcCanvas,
      [
        [0.068, 0.345],
        [0.296, 0.340],
        [0.298, 0.640],
        [0.245, 0.715],
        [0.066, 0.680],
      ],
      [0.294, 0.380],
      3.5,
      { redFabricOnly: true }
    );

    this.rightCapeSprite = extractMaskedCutout(
      srcCanvas,
      [
        [0.352, 0.455],
        [0.576, 0.545],
        [0.572, 0.780],
        [0.362, 0.740],
      ],
      [0.364, 0.488],
      3.5,
      { redFabricOnly: true }
    );

    // 4. Cohesive full Draven silhouette (keeps armor, legs, boots & sword sharp in front of cape tails)
    this.dravenBodySprite = extractMaskedCutout(
      srcCanvas,
      [
        [0.268, 0.258],
        [0.376, 0.258],
        [0.396, 0.525],
        [0.398, 0.836],
        [0.268, 0.836],
      ],
      [0.330, 0.545],
      2.5
    );

    // 5. Softly-feathered interior chestplate & shoulder breathing overlay (strictly below chin & above hilt)
    // Gives calm natural chest/shoulder breathing without ghosting the hair/head edge or touching the sword.
    this.dravenUpperBreathSprite = extractMaskedCutout(
      srcCanvas,
      [
        [0.285, 0.356],
        [0.372, 0.356],
        [0.380, 0.498],
        [0.282, 0.498],
      ],
      [0.328, 0.495],
      10.0
    );
  }

  /**
   * Draws a continuous, edge-connected curved cloth ribbon using sheared micro-strips
   * so neighboring slices meet seamlessly with zero tearing, steps, or detachment at the pin.
   */
  private drawSeamlessClothMesh(
    ctx: CanvasRenderingContext2D,
    sprite: CutoutSprite,
    anchorX: number,
    anchorY: number,
    scaleX: number,
    scaleY: number,
    phase: number,
    amp: number,
    horizontalFlow: boolean
  ): void {
    const sw = sprite.width;
    const sh = sprite.height;
    const strips = 48;

    ctx.save();
    ctx.translate(anchorX, anchorY);

    if (horizontalFlow) {
      const sliceW = sw / strips;
      const evalWaveY = (sxLocal: number) => {
        const distFrac = clamp01(Math.abs((sxLocal - sprite.pivotX) / Math.max(1, sw)));
        const env = Math.pow(distFrac, 1.45);
        const w1 = Math.sin(phase - distFrac * 6.0);
        const w2 = Math.cos(phase * 1.42 - distFrac * 9.5);
        return (w1 * 6.2 + w2 * 2.8) * amp * env;
      };

      for (let i = 0; i < strips; i++) {
        const sx0 = i * sliceW;
        const sx1 = sx0 + sliceW;
        const srcW = Math.min(sw - sx0, sliceW + 0.8);
        const y0 = evalWaveY(sx0);
        const y1 = evalWaveY(sx1);
        const dx0 = (sx0 - sprite.pivotX) * scaleX;
        const dx1 = (sx1 - sprite.pivotX) * scaleX;
        const dy0 = -sprite.pivotY * scaleY + y0;
        const slope = (y1 - y0) / Math.max(0.5, dx1 - dx0);

        ctx.save();
        ctx.transform(1, slope, 0, 1, dx0, dy0);
        ctx.drawImage(
          sprite.canvas,
          sx0,
          0,
          srcW,
          sh,
          0,
          0,
          srcW * scaleX,
          sh * scaleY
        );
        ctx.restore();
      }
    } else {
      // Vertical hanging banner pinned rigidly at top wooden rod
      const sliceH = sh / strips;
      const evalWaveX = (syLocal: number) => {
        const dropFrac = clamp01((syLocal - sprite.pivotY) / Math.max(1, sh));
        const env = Math.pow(dropFrac, 1.35);
        const w1 = Math.sin(phase - dropFrac * 5.6);
        const w2 = Math.cos(phase * 1.48 - dropFrac * 9.1);
        return (w1 * 5.5 + w2 * 2.4) * amp * env;
      };

      for (let i = 0; i < strips; i++) {
        const sy0 = i * sliceH;
        const sy1 = sy0 + sliceH;
        const srcH = Math.min(sh - sy0, sliceH + 0.8);
        const x0 = evalWaveX(sy0);
        const x1 = evalWaveX(sy1);
        const dx0 = -sprite.pivotX * scaleX + x0;
        const dy0 = (sy0 - sprite.pivotY) * scaleY;
        const dy1 = (sy1 - sprite.pivotY) * scaleY;
        const slopeX = (x1 - x0) / Math.max(0.5, dy1 - dy0);

        ctx.save();
        ctx.transform(1, 0, slopeX, 1, dx0, dy0);
        ctx.drawImage(
          sprite.canvas,
          0,
          sy0,
          sw,
          srcH,
          0,
          0,
          sw * scaleX,
          srcH * scaleY
        );
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawRestingSwordFlames(
    ctx: CanvasRenderingContext2D,
    guardX: number,
    guardY: number,
    tipX: number,
    tipY: number,
    t: number,
    dt: number,
    windGust: number,
    intensity: number,
    scale: number
  ): void {
    const dx = tipX - guardX;
    const dy = tipY - guardY;
    const bladeLen = Math.max(10, Math.hypot(dx, dy));
    const dirX = dx / bladeLen;
    const dirY = dy / bladeLen;
    const perpX = -dirY;
    const perpY = dirX;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const midX = (guardX + tipX) * 0.5;
    const midY = (guardY + tipY) * 0.5;

    // Subtle warm crimson-orange halo hugging Draven's resting blade
    const haloRad = bladeLen * 0.68;
    const haloGrad = ctx.createRadialGradient(midX, midY, bladeLen * 0.08, midX, midY, haloRad);
    haloGrad.addColorStop(0, `rgba(249, 115, 22, ${(0.26 * intensity).toFixed(3)})`);
    haloGrad.addColorStop(0.5, `rgba(220, 38, 38, ${(0.18 * intensity).toFixed(3)})`);
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(midX, midY, haloRad, 0, Math.PI * 2);
    ctx.fill();

    const drawBladeFlameLayer = (
      halfWidth: number,
      speed: number,
      phase: number,
      colors: [string, string, string]
    ) => {
      const steps = 16;
      const leftPts: Array<[number, number]> = [];
      const rightPts: Array<[number, number]> = [];
      const riseBiasX = windGust * 5.0 * scale;
      const riseBiasY = -16 * scale * intensity;

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const bx = lerp(guardX, tipX, frac);
        const by = lerp(guardY, tipY, frac);
        const env = Math.sin(Math.pow(frac, 0.8) * Math.PI);
        const w = halfWidth * (0.25 + env * 0.85) * (0.75 + 0.28 * intensity);
        const wPhase = frac * 8.2 - t * speed + phase;
        const flickL =
          (Math.sin(wPhase) * 3.6 + Math.cos(wPhase * 1.65 + t * 2.8) * 2.0) *
          scale *
          (0.35 + frac * 0.65) *
          intensity;
        const flickR =
          (Math.sin(wPhase + 2.1) * 3.6 + Math.cos(wPhase * 1.55 - t * 2.5) * 2.0) *
          scale *
          (0.35 + frac * 0.65) *
          intensity;

        const riseF = Math.pow(frac, 1.35) * 0.45;
        leftPts.push([
          bx - perpX * (w + flickL) + riseBiasX * riseF,
          by - perpY * (w + flickL) + riseBiasY * riseF,
        ]);
        rightPts.push([
          bx + perpX * (w + flickR) + riseBiasX * riseF,
          by + perpY * (w + flickR) + riseBiasY * riseF,
        ]);
      }

      const tipExtendX = tipX + dirX * 10 * scale * intensity + riseBiasX * 0.55;
      const tipExtendY = tipY + dirY * 10 * scale * intensity + riseBiasY * 0.55;

      const grad = ctx.createLinearGradient(guardX, guardY, tipExtendX, tipExtendY);
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(0.55, colors[1]);
      grad.addColorStop(1, colors[2]);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(guardX + dirX * 3 * scale, guardY + dirY * 3 * scale);
      for (let i = 0; i < leftPts.length; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
      ctx.lineTo(tipExtendX, tipExtendY);
      for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    drawBladeFlameLayer(11.5 * scale, 9.5, 0.0, [
      `rgba(185, 28, 28, ${(0.48 * intensity).toFixed(3)})`,
      `rgba(239, 68, 68, ${(0.38 * intensity).toFixed(3)})`,
      'rgba(220, 38, 38, 0)',
    ]);
    drawBladeFlameLayer(7.5 * scale, 12.6, 2.2, [
      `rgba(234, 88, 12, ${(0.54 * intensity).toFixed(3)})`,
      `rgba(251, 146, 60, ${(0.4 * intensity).toFixed(3)})`,
      'rgba(249, 115, 22, 0)',
    ]);
    drawBladeFlameLayer(3.4 * scale, 15.2, 4.4, [
      `rgba(254, 240, 138, ${(0.62 * intensity).toFixed(3)})`,
      `rgba(251, 191, 36, ${(0.35 * intensity).toFixed(3)})`,
      'rgba(254, 240, 138, 0)',
    ]);

    // Embers drifting continuously off the resting flame blade
    for (let i = 0; i < this.bladeEmbers.length; i++) {
      const e = this.bladeEmbers[i];
      e.life += dt;
      e.x += (e.vx + windGust * 18 + Math.sin(t * 6 + e.phase) * 14) * dt;
      e.y += e.vy * dt;
      if (e.life >= e.maxLife) {
        const spawnFrac = 0.08 + Math.random() * 0.92;
        const jitter = (Math.random() - 0.5) * 11 * scale;
        e.life = 0;
        e.maxLife = 0.42 + Math.random() * 0.55;
        e.x = lerp(guardX, tipX, spawnFrac) + perpX * jitter;
        e.y = lerp(guardY, tipY, spawnFrac) + perpY * jitter;
        e.vx = (Math.random() - 0.35) * 24 * scale + windGust * 10 * scale;
        e.vy = -(36 + Math.random() * 62) * scale;
      }
      const prog = clamp01(e.life / e.maxLife);
      const alpha = Math.sin(prog * Math.PI) * 0.82 * intensity;
      if (alpha <= 0.03) continue;

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = e.hot ? '#fef08a' : '#fb923c';
      ctx.lineWidth = Math.max(0.9, e.size * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - e.vx * 0.035, e.y - e.vy * 0.035);
      ctx.stroke();

      ctx.fillStyle = e.hot ? '#fef9c3' : '#ef4444';
      ctx.beginPath();
      ctx.arc(e.x, e.y, Math.max(0.7, e.size * 0.65 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public render(
    timeSec: number,
    dtSec: number,
    width: number,
    height: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.ready || !this.cleanBackdrop) return;

    const bufW = this.canvas.width;
    const bufH = this.canvas.height;
    const dpr = bufW / Math.max(1, width);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { drawX, drawY, drawW, drawH } = getCoverTransform(
      width,
      height,
      this.imgW,
      this.imgH
    );
    const sx = drawW / this.imgW;
    const sy = drawH / this.imgH;
    const sc = Math.min(sx, sy);

    const uvToPx = (u: number, v: number) => ({
      x: drawX + u * drawW,
      y: drawY + v * drawH,
    });

    // Organic continuous mountain wind & atmospheric pulse (integrated phases -> zero snapping)
    const windGust =
      1.05 +
      0.24 * Math.sin(timeSec * 0.58) +
      0.11 * Math.sin(timeSec * 1.31 + 1.2);
    const crimsonPulse = 0.5 + 0.5 * Math.sin(timeSec * 1.45);
    const capeAmp = 0.85 + 0.35 * (windGust - 0.8);

    this.capePhase += dtSec * (2.35 + 0.85 * windGust);
    this.bannerPhase += dtSec * (2.15 + 0.7 * windGust);

    // 1) Clean backdrop (original castle, stationary red moon, stone ramparts)
    ctx.fillStyle = '#050408';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(this.cleanBackdrop, drawX, drawY, drawW, drawH);

    // Subtle left brazier fire & atmospheric sky crimson breath
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const brazierPos = uvToPx(0.025, 0.445);
    const brazierPulse = 0.2 + 0.11 * Math.sin(timeSec * 10.2) * Math.cos(timeSec * 6.1);
    const bRad = 62 * sc;
    const bGrad = ctx.createRadialGradient(
      brazierPos.x,
      brazierPos.y,
      3 * sc,
      brazierPos.x,
      brazierPos.y,
      bRad
    );
    bGrad.addColorStop(0, `rgba(251, 146, 60, ${brazierPulse.toFixed(3)})`);
    bGrad.addColorStop(0.55, `rgba(220, 38, 38, ${(brazierPulse * 0.45).toFixed(3)})`);
    bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(brazierPos.x, brazierPos.y, bRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2) Seamless wind-rippled hanging crimson banner
    if (this.bannerSprite) {
      const bPos = uvToPx(this.bannerSprite.worldPivotU, this.bannerSprite.worldPivotV);
      this.drawSeamlessClothMesh(
        ctx,
        this.bannerSprite,
        bPos.x,
        bPos.y,
        sx,
        sy,
        this.bannerPhase,
        0.78 * windGust,
        false
      );
    }

    // 3) Seamless wind-rippled cape wings behind Draven (anchored solidly to shoulders/waist)
    if (this.rightCapeSprite) {
      const rcAnchor = uvToPx(
        this.rightCapeSprite.worldPivotU,
        this.rightCapeSprite.worldPivotV
      );
      this.drawSeamlessClothMesh(
        ctx,
        this.rightCapeSprite,
        rcAnchor.x,
        rcAnchor.y,
        sx,
        sy,
        this.capePhase,
        capeAmp,
        true
      );
    }

    if (this.leftCapeSprite) {
      const lcAnchor = uvToPx(
        this.leftCapeSprite.worldPivotU,
        this.leftCapeSprite.worldPivotV
      );
      this.drawSeamlessClothMesh(
        ctx,
        this.leftCapeSprite,
        lcAnchor.x,
        lcAnchor.y,
        sx,
        sy,
        this.capePhase + 0.85,
        capeAmp * 1.08,
        true
      );
    }

    // 4) Cohesive Draven Figure in Front of Billowing Cape (original armor, face, legs, sword intact)
    if (this.dravenBodySprite) {
      const bodyAnchor = uvToPx(
        this.dravenBodySprite.worldPivotU,
        this.dravenBodySprite.worldPivotV
      );
      ctx.drawImage(
        this.dravenBodySprite.canvas,
        bodyAnchor.x - this.dravenBodySprite.pivotX * sx,
        bodyAnchor.y - this.dravenBodySprite.pivotY * sy,
        this.dravenBodySprite.width * sx,
        this.dravenBodySprite.height * sy
      );
    }

    // Subtle natural chest/shoulder breathing (strictly below chin & above waist/hilt)
    if (this.dravenUpperBreathSprite) {
      const breathWave = 0.5 - 0.5 * Math.cos(timeSec * 1.75); // calm 0..1..0 cycle (~3.6s)
      const chestAnchor = uvToPx(
        this.dravenUpperBreathSprite.worldPivotU,
        this.dravenUpperBreathSprite.worldPivotV
      );
      const scaleBreathY = 1 + breathWave * 0.009;
      const scaleBreathX = 1 + breathWave * 0.006;
      const liftY = -breathWave * 1.15 * sy;
      ctx.save();
      ctx.translate(chestAnchor.x, chestAnchor.y + liftY);
      ctx.scale(scaleBreathX, scaleBreathY);
      ctx.drawImage(
        this.dravenUpperBreathSprite.canvas,
        -this.dravenUpperBreathSprite.pivotX * sx,
        -this.dravenUpperBreathSprite.pivotY * sy,
        this.dravenUpperBreathSprite.width * sx,
        this.dravenUpperBreathSprite.height * sy
      );
      ctx.restore();
    }

    // 5) Subtle dynamic crimson glow & resting flames on Draven's stationary broadsword
    const guardScreen = uvToPx(0.304, 0.614);
    const tipScreen = uvToPx(0.351, 0.824);
    const flameIntensity = 0.72 + 0.16 * Math.sin(timeSec * 2.4);

    // Soft reflected crimson firelight on Draven's lower armor & stone ledge
    const chestPos = uvToPx(0.326, 0.48);
    const bladeMidX = (guardScreen.x + tipScreen.x) * 0.5;
    const bladeMidY = (guardScreen.y + tipScreen.y) * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rimRad = 135 * sc;
    const rimGrad = ctx.createRadialGradient(
      bladeMidX,
      bladeMidY,
      10 * sc,
      chestPos.x,
      chestPos.y,
      rimRad
    );
    rimGrad.addColorStop(0, `rgba(249, 115, 22, ${(0.18 * flameIntensity).toFixed(3)})`);
    rimGrad.addColorStop(0.55, `rgba(220, 38, 38, ${(0.14 * flameIntensity).toFixed(3)})`);
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(chestPos.x, chestPos.y, rimRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawRestingSwordFlames(
      ctx,
      guardScreen.x,
      guardScreen.y,
      tipScreen.x,
      tipScreen.y,
      timeSec,
      dtSec,
      windGust,
      flameIntensity,
      sc
    );

    ctx.restore();

    this.telemetry = {
      windGust,
      crimsonPulse,
    };
  }

  public dispose(): void {
    this.ready = false;
    this.cleanBackdrop = null;
    this.bannerSprite = null;
    this.leftCapeSprite = null;
    this.rightCapeSprite = null;
    this.dravenUpperBreathSprite = null;
    this.dravenBodySprite = null;
    this.bladeEmbers = [];
  }
}
