// High-Craft Cinematic Main Menu Scene & Title Animator for Dynasty of Shadows.
// Preserves the exact original pixel-art cover composition, DYNASTY OF SHADOWS typography,
// central statue position, and interactive buttons while animating every layer with real depth:
// - 4-part Title Animation: travelling red-gold energy wave, heated incandescent metal borders,
//   front/back ascending embers, and periodic cinematic surge
// - 3-depth volumetric mist (background forest, curling around statue, foreground floor mist)
// - Sculpted roaring candle & lantern flames with rising sparks and oscillating stone-wall bounce
// - Central statue clipped supernatural light sweep, hood/sigil glow & orbiting magic particles
// - Segmented wind-swayed foreground gnarled trees, roots, hanging vines & cloth hems
// - Moving twilight clouds, wind-tumbled leaves/debris, dust & multi-plane depth parallax

interface RectUv {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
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

interface CloudShadow {
  u: number;
  v: number;
  du: number;
  ru: number;
  rv: number;
  alpha: number;
  phase: number;
}

interface MistWisp {
  u: number;
  v: number;
  du: number;
  ru: number;
  rv: number;
  alpha: number;
  phase: number;
  layer: 'back' | 'mid' | 'front';
}

interface EmberParticle {
  u: number;
  v: number;
  du: number;
  dv: number;
  size: number;
  alpha: number;
  phase: number;
  crimson: boolean;
  layer: 'mid' | 'front';
}

interface FlameSpark {
  srcIdx: number;
  u: number;
  v: number;
  du: number;
  dv: number;
  life: number;
  maxLife: number;
  size: number;
  phase: number;
  hot: boolean;
}

interface DustMote {
  u: number;
  v: number;
  du: number;
  dv: number;
  size: number;
  alpha: number;
  phase: number;
  aroundStatue: boolean;
}

interface WindLeaf {
  u: number;
  v: number;
  du: number;
  dv: number;
  size: number;
  rot: number;
  vRot: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

interface TitleSpark {
  u: number;
  v: number;
  du: number;
  dv: number;
  life: number;
  maxLife: number;
  size: number;
  phase: number;
  inFront: boolean;
  hot: boolean;
}

interface LightSource {
  u: number;
  v: number;
  radiusUv: number;
  flameScale: number;
  intensity: number;
  speed: number;
  phase: number;
  isLantern?: boolean;
  wicks: Array<[number, number]>;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function getCoverCenterTransform(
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
    return { drawX: (canvasW - drawW) * 0.5, drawY: 0, drawW, drawH };
  }
}

export class MainMenuSceneRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private ready = false;
  private disposed = false;
  private imgW = 2080;
  private imgH = 1136;

  private baseBackdrop: HTMLCanvasElement | null = null;

  // Pixel-locked "DYNASTY OF SHADOWS" masks & pre-allocated scratch canvas
  private titleRectUv: RectUv = { u0: 0.138, v0: 0.072, u1: 0.862, v1: 0.272 };
  private titleCrimsonMask: HTMLCanvasElement | null = null;
  private titleGoldMask: HTMLCanvasElement | null = null;
  private titleRimEdgeMask: HTMLCanvasElement | null = null;
  private titleAuraMask: HTMLCanvasElement | null = null;
  private titleScratch: HTMLCanvasElement | null = null;

  // Central hooded statue silhouette mask & pre-allocated scratch canvas
  private statueRectUv: RectUv = { u0: 0.452, v0: 0.298, u1: 0.530, v1: 0.588 };
  private statueMask: HTMLCanvasElement | null = null;
  private statueScratch: HTMLCanvasElement | null = null;

  // Foreground wind-swayed gnarled tree branches, roots & subtle cloth drapes
  private leftBranchSprite: CutoutSprite | null = null;
  private rightBranchSprite: CutoutSprite | null = null;
  private topCanopySprite: CutoutSprite | null = null;
  private bottomLeftRootSprite: CutoutSprite | null = null;
  private bottomRightRootSprite: CutoutSprite | null = null;
  private cloakHemSprite: CutoutSprite | null = null;
  private chestClothSprite: CutoutSprite | null = null;

  private windPhase = 0;

  // Continuous atmospheric particle & depth pools
  private clouds: CloudShadow[] = [];
  private mistWisps: MistWisp[] = [];
  private embers: EmberParticle[] = [];
  private flameSparks: FlameSpark[] = [];
  private dustMotes: DustMote[] = [];
  private windLeaves: WindLeaf[] = [];
  private titleSparks: TitleSpark[] = [];

  // Exact light sources mapped to the artwork's candles & hanging lantern
  private lightSources: LightSource[] = [
    // 0: Hooded traveler's hanging lantern (right path)
    {
      u: 0.770,
      v: 0.650,
      radiusUv: 0.14,
      flameScale: 1.55,
      intensity: 1.0,
      speed: 7.4,
      phase: 0.4,
      isLantern: true,
      wicks: [[0, 0]],
    },
    // 1: Bottom-left archway candle cluster
    {
      u: 0.163,
      v: 0.776,
      radiusUv: 0.105,
      flameScale: 1.12,
      intensity: 0.92,
      speed: 8.6,
      phase: 1.5,
      wicks: [
        [-0.011, 0.005],
        [-0.002, -0.002],
        [0.008, 0.004],
      ],
    },
    // 2: Left ruin step candle beside chest
    {
      u: 0.218,
      v: 0.715,
      radiusUv: 0.072,
      flameScale: 0.9,
      intensity: 0.75,
      speed: 9.2,
      phase: 2.8,
      wicks: [[0, 0]],
    },
    // 3: Foreground bottom-left root candle
    {
      u: 0.256,
      v: 0.862,
      radiusUv: 0.08,
      flameScale: 0.96,
      intensity: 0.82,
      speed: 8.1,
      phase: 3.7,
      wicks: [[0, 0]],
    },
    // 4: Right-of-chest candle cluster
    {
      u: 0.341,
      v: 0.776,
      radiusUv: 0.098,
      flameScale: 1.08,
      intensity: 0.9,
      speed: 7.9,
      phase: 4.3,
      wicks: [
        [-0.012, 0.002],
        [0.001, -0.003],
        [0.012, 0.004],
      ],
    },
    // 5: Mid-left ruin pedestal candles
    {
      u: 0.338,
      v: 0.618,
      radiusUv: 0.072,
      flameScale: 0.86,
      intensity: 0.75,
      speed: 8.9,
      phase: 5.1,
      wicks: [
        [-0.006, 0.002],
        [0.006, -0.001],
      ],
    },
    // 6: Upper ruin candle near arch
    {
      u: 0.391,
      v: 0.578,
      radiusUv: 0.062,
      flameScale: 0.82,
      intensity: 0.7,
      speed: 9.5,
      phase: 0.9,
      wicks: [[0, 0]],
    },
    // 7: Right-of-center stone candle clusters
    {
      u: 0.653,
      v: 0.682,
      radiusUv: 0.105,
      flameScale: 1.1,
      intensity: 0.92,
      speed: 7.6,
      phase: 2.1,
      wicks: [
        [-0.009, -0.002],
        [0.003, 0.003],
        [0.012, 0.006],
      ],
    },
    // 8: Lower-right pedestal candles
    {
      u: 0.692,
      v: 0.728,
      radiusUv: 0.084,
      flameScale: 0.96,
      intensity: 0.82,
      speed: 8.4,
      phase: 3.4,
      wicks: [
        [-0.005, 0.0],
        [0.006, 0.002],
      ],
    },
    // 9: Lower-right skull candle
    {
      u: 0.652,
      v: 0.786,
      radiusUv: 0.068,
      flameScale: 0.84,
      intensity: 0.72,
      speed: 9.1,
      phase: 4.8,
      wicks: [[0, 0]],
    },
    // 10: Path-edge candle
    {
      u: 0.742,
      v: 0.840,
      radiusUv: 0.070,
      flameScale: 0.86,
      intensity: 0.72,
      speed: 8.8,
      phase: 1.1,
      wicks: [[0, 0]],
    },
  ];

  constructor(canvas: HTMLCanvasElement, imageUrl: string) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.initParticlePools();

    const img = new Image();
    const handleLoad = () => {
      if (this.disposed || this.ready) return;
      this.imgW = img.naturalWidth || 2080;
      this.imgH = img.naturalHeight || 1136;
      this.buildLayers(img);
      this.ready = true;
    };
    img.onload = handleLoad;
    img.src = imageUrl;
    if (img.complete && img.naturalWidth > 0) {
      handleLoad();
    }
  }

  public isReady(): boolean {
    return this.ready;
  }

  private initParticlePools(): void {
    // Moving twilight clouds & dappled forest shadow drifts in upper background
    this.clouds = Array.from({ length: 8 }, (_, i) => ({
      u: (i / 8) * 1.3 - 0.15,
      v: 0.04 + (i % 4) * 0.095,
      du: 0.009 + (i % 3) * 0.004,
      ru: 0.16 + (i % 3) * 0.06,
      rv: 0.048 + (i % 2) * 0.022,
      alpha: 0.14 + (i % 3) * 0.05,
      phase: i * 0.9,
    }));

    // 3-depth mist layers: background forest -> mid statue arch -> foreground creeping floor mist
    this.mistWisps = [
      // Back mist behind ruins & statue
      ...Array.from({ length: 5 }, (_, i) => ({
        u: (i / 5) * 1.24 - 0.12,
        v: 0.34 + (i % 3) * 0.07,
        du: 0.008 + (i % 2) * 0.003,
        ru: 0.18 + (i % 2) * 0.05,
        rv: 0.052,
        alpha: 0.14 + (i % 2) * 0.03,
        phase: i * 1.4,
        layer: 'back' as const,
      })),
      // Mid mist curling around & in front of the central statue's lower half
      ...Array.from({ length: 6 }, (_, i) => ({
        u: (i / 6) * 1.24 - 0.12,
        v: 0.48 + (i % 3) * 0.065,
        du: 0.015 + (i % 3) * 0.004,
        ru: 0.16 + (i % 3) * 0.04,
        rv: 0.048 + (i % 2) * 0.018,
        alpha: 0.16 + (i % 3) * 0.035,
        phase: i * 1.1 + 0.4,
        layer: 'mid' as const,
      })),
      // Foreground dense mist creeping across ruin steps & ground
      ...Array.from({ length: 8 }, (_, i) => ({
        u: (i / 8) * 1.28 - 0.14,
        v: 0.66 + (i % 3) * 0.095,
        du: 0.022 + (i % 3) * 0.006,
        ru: 0.19 + (i % 3) * 0.05,
        rv: 0.055 + (i % 2) * 0.022,
        alpha: 0.21 + (i % 3) * 0.04,
        phase: i * 0.85,
        layer: 'front' as const,
      })),
    ];

    // Floating embers across mid & foreground depth planes
    this.embers = Array.from({ length: 56 }, (_, i) => ({
      u: i % 3 === 0 ? 0.64 + Math.random() * 0.34 : Math.random(),
      v: 0.25 + Math.random() * 0.72,
      du: (Math.random() - 0.32) * 0.022,
      dv: -(0.022 + Math.random() * 0.032),
      size: i % 2 === 0 ? 2.1 + Math.random() * 2.2 : 1.5 + Math.random() * 1.8,
      alpha: 0.52 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      crimson: i % 3 === 0,
      layer: i % 2 === 0 ? ('front' as const) : ('mid' as const),
    }));

    // Dedicated continuous rising sparks anchored directly to candle clusters & lantern
    this.flameSparks = Array.from({ length: 42 }, (_, i) => {
      const srcIdx = i % this.lightSources.length;
      const ls = this.lightSources[srcIdx];
      return {
        srcIdx,
        u: ls.u + (Math.random() - 0.5) * 0.015,
        v: ls.v - Math.random() * 0.08,
        du: (Math.random() - 0.35) * 0.014,
        dv: -(0.028 + Math.random() * 0.036),
        life: Math.random() * 1.4,
        maxLife: 0.9 + Math.random() * 0.9,
        size: 1.4 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        hot: i % 2 === 0,
      };
    });

    // Atmospheric & magical statue dust motes
    this.dustMotes = Array.from({ length: 64 }, (_, i) => {
      const aroundStatue = i < 28;
      return {
        u: aroundStatue
          ? 0.415 + Math.random() * 0.15
          : 0.03 + Math.random() * 0.94,
        v: aroundStatue
          ? 0.275 + Math.random() * 0.31
          : 0.14 + Math.random() * 0.78,
        du: (Math.random() - 0.42) * 0.011,
        dv: -(0.005 + Math.random() * 0.010),
        size: aroundStatue ? 1.5 + Math.random() * 1.8 : 1.2 + Math.random() * 1.5,
        alpha: aroundStatue
          ? 0.42 + Math.random() * 0.42
          : 0.28 + Math.random() * 0.34,
        phase: Math.random() * Math.PI * 2,
        aroundStatue,
      };
    });

    // Wind-blown withered leaves & dark twigs drifting noticeably across the screen
    this.windLeaves = Array.from({ length: 24 }, (_, i) => ({
      u: Math.random(),
      v: 0.12 + Math.random() * 0.78,
      du: 0.034 + (i % 4) * 0.011,
      dv: 0.008 + Math.random() * 0.012,
      size: 3.4 + (i % 3) * 1.4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 3.4,
      alpha: 0.62 + (i % 3) * 0.14,
      phase: Math.random() * Math.PI * 2,
      warm: i % 4 === 0,
    }));

    // Dedicated embers & sparks rising behind and IN FRONT OF "DYNASTY OF SHADOWS"
    this.titleSparks = Array.from({ length: 44 }, (_, i) => ({
      u: 0.14 + Math.random() * 0.72,
      v: 0.09 + Math.random() * 0.18,
      du: (Math.random() - 0.4) * 0.014,
      dv: -(0.018 + Math.random() * 0.024),
      life: (i / 44) * 2.2,
      maxLife: 1.3 + Math.random() * 1.2,
      size: 1.6 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
      inFront: i % 3 !== 0,
      hot: i % 3 === 0,
    }));
  }

  private buildLayers(img: HTMLImageElement): void {
    const w = this.imgW;
    const h = this.imgH;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sCtx = srcCanvas.getContext('2d');
    if (!sCtx) return;
    sCtx.drawImage(img, 0, 0, w, h);

    // 1. Clean base backdrop (patching sky behind outer swaying twigs only)
    this.baseBackdrop = this.buildBaseWithBranchSkyPatch(srcCanvas);

    // 2. Pixel-locked masks for "DYNASTY OF SHADOWS" (core, gold trim, rim bevel, soft aura)
    this.buildTitleMasks(srcCanvas);

    // 3. Pixel-locked mask for the central stone statue
    this.buildStatueMask(srcCanvas);

    // 4. Outer trees, top canopy, bottom foreground roots & wind-fluttered cloth trims
    this.leftBranchSprite = this.extractDarkWoodBranch(
      srcCanvas,
      { u0: 0.0, v0: 0.0, u1: 0.136, v1: 0.58 },
      [0.01, 0.05],
      3.5
    );
    this.rightBranchSprite = this.extractDarkWoodBranch(
      srcCanvas,
      { u0: 0.864, v0: 0.0, u1: 1.0, v1: 0.62 },
      [0.99, 0.22],
      3.5
    );
    this.topCanopySprite = this.extractDarkWoodBranch(
      srcCanvas,
      { u0: 0.14, v0: 0.0, u1: 0.86, v1: 0.072 },
      [0.5, 0.004],
      3
    );
    this.bottomLeftRootSprite = this.extractDarkWoodBranch(
      srcCanvas,
      { u0: 0.0, v0: 0.74, u1: 0.21, v1: 1.0 },
      [0.02, 0.98],
      4
    );
    this.bottomRightRootSprite = this.extractDarkWoodBranch(
      srcCanvas,
      { u0: 0.79, v0: 0.74, u1: 1.0, v1: 1.0 },
      [0.98, 0.98],
      4
    );
    // Subtle cloth hem of the lantern bearer & tattered chest cloth
    this.cloakHemSprite = this.extractSoftSilhouetteSprite(
      srcCanvas,
      { u0: 0.785, v0: 0.58, u1: 0.855, v1: 0.77 },
      [0.805, 0.59],
      5
    );
    this.chestClothSprite = this.extractSoftSilhouetteSprite(
      srcCanvas,
      { u0: 0.270, v0: 0.69, u1: 0.326, v1: 0.77 },
      [0.295, 0.70],
      4
    );
  }

  private buildBaseWithBranchSkyPatch(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const base = document.createElement('canvas');
    base.width = w;
    base.height = h;
    const ctx = base.getContext('2d');
    if (!ctx) return srcCanvas;

    ctx.drawImage(srcCanvas, 0, 0);

    const patchSkyStrip = (
      x0: number,
      y0: number,
      pw: number,
      ph: number,
      sampleDx: number,
      sampleDy: number
    ) => {
      const strip = document.createElement('canvas');
      strip.width = pw;
      strip.height = ph;
      const pCtx = strip.getContext('2d');
      if (!pCtx) return;

      pCtx.drawImage(
        srcCanvas,
        Math.max(0, Math.min(w - pw, x0 + sampleDx)),
        Math.max(0, Math.min(h - ph, y0 + sampleDy)),
        pw,
        ph,
        0,
        0,
        pw,
        ph
      );
      pCtx.fillStyle = 'rgba(10, 14, 22, 0.42)';
      pCtx.fillRect(0, 0, pw, ph);

      const mask = document.createElement('canvas');
      mask.width = pw;
      mask.height = ph;
      const mCtx = mask.getContext('2d');
      if (mCtx) {
        const g = mCtx.createRadialGradient(
          pw * 0.5,
          ph * 0.5,
          Math.min(pw, ph) * 0.14,
          pw * 0.5,
          ph * 0.5,
          Math.max(pw, ph) * 0.5
        );
        g.addColorStop(0, 'rgba(255,255,255,0.92)');
        g.addColorStop(0.68, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        mCtx.fillStyle = g;
        mCtx.fillRect(0, 0, pw, ph);
        pCtx.globalCompositeOperation = 'destination-in';
        pCtx.drawImage(mask, 0, 0);
      }

      const origData = ctx.getImageData(x0, y0, pw, ph);
      const patchData = pCtx.getImageData(0, 0, pw, ph);
      const od = origData.data;
      const pd = patchData.data;
      for (let i = 0; i < od.length; i += 4) {
        const lum = od[i] * 0.3 + od[i + 1] * 0.55 + od[i + 2] * 0.15;
        if (lum < 48 && pd[i + 3] > 0) {
          const blend = (pd[i + 3] / 255) * (1 - smoothstep(18, 48, lum));
          od[i] = Math.round(od[i] + (pd[i] - od[i]) * blend);
          od[i + 1] = Math.round(od[i + 1] + (pd[i + 1] - od[i + 1]) * blend);
          od[i + 2] = Math.round(od[i + 2] + (pd[i + 2] - od[i + 2]) * blend);
        }
      }
      ctx.putImageData(origData, x0, y0);
    };

    patchSkyStrip(Math.round(w * 0.02), Math.round(h * 0.03), Math.round(w * 0.114), Math.round(h * 0.44), Math.round(w * 0.068), Math.round(h * 0.02));
    patchSkyStrip(Math.round(w * 0.866), Math.round(h * 0.04), Math.round(w * 0.114), Math.round(h * 0.50), -Math.round(w * 0.068), Math.round(h * 0.02));

    return base;
  }

  private buildTitleMasks(srcCanvas: HTMLCanvasElement): void {
    const w = this.imgW;
    const h = this.imgH;
    const x0 = Math.floor(this.titleRectUv.u0 * w);
    const y0 = Math.floor(this.titleRectUv.v0 * h);
    const tw = Math.ceil((this.titleRectUv.u1 - this.titleRectUv.u0) * w);
    const th = Math.ceil((this.titleRectUv.v1 - this.titleRectUv.v0) * h);

    const crop = document.createElement('canvas');
    crop.width = tw;
    crop.height = th;
    const cCtx = crop.getContext('2d');
    if (!cCtx) return;
    cCtx.drawImage(srcCanvas, x0, y0, tw, th, 0, 0, tw, th);

    const srcData = cCtx.getImageData(0, 0, tw, th).data;

    const crimsonCanvas = document.createElement('canvas');
    crimsonCanvas.width = tw;
    crimsonCanvas.height = th;
    const crCtx = crimsonCanvas.getContext('2d');

    const goldCanvas = document.createElement('canvas');
    goldCanvas.width = tw;
    goldCanvas.height = th;
    const gdCtx = goldCanvas.getContext('2d');

    const rimEdgeCanvas = document.createElement('canvas');
    rimEdgeCanvas.width = tw;
    rimEdgeCanvas.height = th;
    const rmCtx = rimEdgeCanvas.getContext('2d');

    const fullSilhouette = document.createElement('canvas');
    fullSilhouette.width = tw;
    fullSilhouette.height = th;
    const fsCtx = fullSilhouette.getContext('2d');

    if (!crCtx || !gdCtx || !rmCtx || !fsCtx) return;

    const crImg = crCtx.createImageData(tw, th);
    const gdImg = gdCtx.createImageData(tw, th);
    const rmImg = rmCtx.createImageData(tw, th);
    const fsImg = fsCtx.createImageData(tw, th);

    const letterAlpha = new Uint8Array(tw * th);

    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const i = (y * tw + x) * 4;
        const r = srcData[i];
        const g = srcData[i + 1];
        const b = srcData[i + 2];

        // Inclusive detection for golden metallic border + warm orange/crimson letter fill
        const warmness = r - b;
        const isGold = r > 135 && g > 88 && warmness > 40 && g >= r * 0.50;
        const isCrimson = r > 74 && warmness > 24 && r - g > 10;

        if (isGold) {
          const strength = Math.round(255 * smoothstep(135, 208, r));
          gdImg.data[i] = 255;
          gdImg.data[i + 1] = 255;
          gdImg.data[i + 2] = 255;
          gdImg.data[i + 3] = strength;
        }

        if (isCrimson) {
          const strength = Math.round(255 * smoothstep(74, 165, r));
          crImg.data[i] = 255;
          crImg.data[i + 1] = 255;
          crImg.data[i + 2] = 255;
          crImg.data[i + 3] = strength;
        }

        if (isGold || isCrimson) {
          letterAlpha[y * tw + x] = 1;
          fsImg.data[i] = 255;
          fsImg.data[i + 1] = 255;
          fsImg.data[i + 2] = 255;
          fsImg.data[i + 3] = 240;
        }
      }
    }

    // Extract beveled metallic/incandescent border mask around the letters (2px perimeter shell)
    for (let y = 2; y < th - 2; y++) {
      for (let x = 2; x < tw - 2; x++) {
        const idx = y * tw + x;
        if (letterAlpha[idx] === 1) {
          const nearDarkEdge =
            letterAlpha[idx - 2] === 0 ||
            letterAlpha[idx + 2] === 0 ||
            letterAlpha[idx - tw * 2] === 0 ||
            letterAlpha[idx + tw * 2] === 0;
          if (nearDarkEdge) {
            const p = idx * 4;
            rmImg.data[p] = 255;
            rmImg.data[p + 1] = 255;
            rmImg.data[p + 2] = 255;
            rmImg.data[p + 3] = 255;
          }
        }
      }
    }

    crCtx.putImageData(crImg, 0, 0);
    gdCtx.putImageData(gdImg, 0, 0);
    rmCtx.putImageData(rmImg, 0, 0);
    fsCtx.putImageData(fsImg, 0, 0);

    // Build GPU-independent soft bloom halo around letters using multi-ring stamping
    // (works identically across Android Chrome, iOS WebKit & Desktop without relying on ctx.filter)
    const aura = document.createElement('canvas');
    aura.width = tw;
    aura.height = th;
    const aCtx = aura.getContext('2d');
    if (aCtx) {
      const rings: Array<[number, number]> = [
        [2, 0.22],
        [5, 0.14],
        [9, 0.08],
      ];
      for (const [rad, ringAlpha] of rings) {
        aCtx.globalAlpha = ringAlpha;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          aCtx.drawImage(fullSilhouette, Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
      }
      aCtx.globalAlpha = 1;
    }

    const scratch = document.createElement('canvas');
    scratch.width = tw;
    scratch.height = th;

    this.titleCrimsonMask = crimsonCanvas;
    this.titleGoldMask = goldCanvas;
    this.titleRimEdgeMask = rimEdgeCanvas;
    this.titleAuraMask = aura;
    this.titleScratch = scratch;
  }

  private buildStatueMask(srcCanvas: HTMLCanvasElement): void {
    const w = this.imgW;
    const h = this.imgH;
    const x0 = Math.floor(this.statueRectUv.u0 * w);
    const y0 = Math.floor(this.statueRectUv.v0 * h);
    const sw = Math.ceil((this.statueRectUv.u1 - this.statueRectUv.u0) * w);
    const sh = Math.ceil((this.statueRectUv.v1 - this.statueRectUv.v0) * h);

    const crop = document.createElement('canvas');
    crop.width = sw;
    crop.height = sh;
    const cCtx = crop.getContext('2d');
    if (!cCtx) return;
    cCtx.drawImage(srcCanvas, x0, y0, sw, sh, 0, 0, sw, sh);

    const mask = document.createElement('canvas');
    mask.width = sw;
    mask.height = sh;
    const mCtx = mask.getContext('2d');
    if (!mCtx) return;

    const src = cCtx.getImageData(0, 0, sw, sh).data;
    const out = mCtx.createImageData(sw, sh);

    for (let y = 0; y < sh; y++) {
      const ny = (y / sh - 0.5) * 2;
      for (let x = 0; x < sw; x++) {
        const nx = (x / sw - 0.5) * 2;
        const ell = nx * nx * 1.1 + ny * ny * 0.9;
        if (ell > 1.0) continue;

        const idx = (y * sw + x) * 4;
        const r = src[idx];
        const g = src[idx + 1];
        const b = src[idx + 2];
        const lum = r * 0.3 + g * 0.55 + b * 0.15;

        const stoneFactor = smoothstep(46, 92, lum);
        const edgeFade = 1 - smoothstep(0.65, 1.0, ell);
        out.data[idx] = 255;
        out.data[idx + 1] = 255;
        out.data[idx + 2] = 255;
        out.data[idx + 3] = Math.round(255 * stoneFactor * edgeFade);
      }
    }

    mCtx.putImageData(out, 0, 0);

    const scratch = document.createElement('canvas');
    scratch.width = sw;
    scratch.height = sh;

    this.statueMask = mask;
    this.statueScratch = scratch;
  }

  private extractDarkWoodBranch(
    srcCanvas: HTMLCanvasElement,
    rect: RectUv,
    pivotUv: [number, number],
    featherPx: number
  ): CutoutSprite {
    const w = this.imgW;
    const h = this.imgH;
    const sx = Math.max(0, Math.floor(rect.u0 * w));
    const sy = Math.max(0, Math.floor(rect.v0 * h));
    const sw = Math.max(2, Math.ceil((rect.u1 - rect.u0) * w));
    const sh = Math.max(2, Math.ceil((rect.v1 - rect.v0) * h));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const oCtx = out.getContext('2d');
    if (oCtx) {
      oCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const imgData = oCtx.getImageData(0, 0, sw, sh);
      const d = imgData.data;

      for (let y = 0; y < sh; y++) {
        const edgeY = Math.min(y, sh - 1 - y);
        const fadeY = smoothstep(0, featherPx * 2.4, edgeY);
        for (let x = 0; x < sw; x++) {
          const edgeX = Math.min(x, sw - 1 - x);
          const fadeX = smoothstep(0, featherPx * 2.4, edgeX);
          const idx = (y * sw + x) * 4;
          const lum = d[idx] * 0.3 + d[idx + 1] * 0.55 + d[idx + 2] * 0.15;
          const woodKeep = 1 - smoothstep(30, 56, lum);
          d[idx + 3] = Math.round(255 * woodKeep * fadeX * fadeY);
        }
      }
      oCtx.putImageData(imgData, 0, 0);
    }

    return {
      canvas: out,
      width: sw,
      height: sh,
      pivotX: pivotUv[0] * w - sx,
      pivotY: pivotUv[1] * h - sy,
      worldPivotU: pivotUv[0],
      worldPivotV: pivotUv[1],
    };
  }

  private extractSoftSilhouetteSprite(
    srcCanvas: HTMLCanvasElement,
    rect: RectUv,
    pivotUv: [number, number],
    featherPx: number
  ): CutoutSprite {
    const w = this.imgW;
    const h = this.imgH;
    const sx = Math.max(0, Math.floor(rect.u0 * w));
    const sy = Math.max(0, Math.floor(rect.v0 * h));
    const sw = Math.max(2, Math.ceil((rect.u1 - rect.u0) * w));
    const sh = Math.max(2, Math.ceil((rect.v1 - rect.v0) * h));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const oCtx = out.getContext('2d');
    if (oCtx) {
      oCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const imgData = oCtx.getImageData(0, 0, sw, sh);
      const d = imgData.data;

      for (let y = 0; y < sh; y++) {
        const edgeY = Math.min(y, sh - 1 - y);
        const fadeY = smoothstep(0, featherPx * 3, edgeY);
        for (let x = 0; x < sw; x++) {
          const edgeX = Math.min(x, sw - 1 - x);
          const fadeX = smoothstep(0, featherPx * 3, edgeX);
          const idx = (y * sw + x) * 4;
          d[idx + 3] = Math.round(255 * fadeX * fadeY);
        }
      }
      oCtx.putImageData(imgData, 0, 0);
    }

    return {
      canvas: out,
      width: sw,
      height: sh,
      pivotX: pivotUv[0] * w - sx,
      pivotY: pivotUv[1] * h - sy,
      worldPivotU: pivotUv[0],
      worldPivotV: pivotUv[1],
    };
  }

  /**
   * Segmented wind-sheared mesh for branches, hanging roots & cloth hems so limbs ripple
   * organically in the breeze without snapping or detaching at the anchor.
   */
  private drawWindSwayMesh(
    ctx: CanvasRenderingContext2D,
    sprite: CutoutSprite | null,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    fgExtraX: number,
    fgExtraY: number,
    phase: number,
    ampPx: number,
    verticalDroop: boolean
  ): void {
    if (!sprite) return;
    const sx = drawW / this.imgW;
    const sy = drawH / this.imgH;
    const ax = drawX + sprite.worldPivotU * drawW + fgExtraX;
    const ay = drawY + sprite.worldPivotV * drawH + fgExtraY;
    const sw = sprite.width;
    const sh = sprite.height;
    const strips = 18;

    ctx.save();
    ctx.translate(ax, ay);

    if (verticalDroop) {
      const sliceH = sh / strips;
      const evalX = (localY: number) => {
        const dFrac = clamp01(Math.abs((localY - sprite.pivotY) / Math.max(1, sh)));
        const env = Math.pow(dFrac, 1.45);
        return (
          (Math.sin(phase - dFrac * 3.8) * 0.72 +
            Math.cos(phase * 1.45 - dFrac * 5.6) * 0.28) *
          ampPx *
          env
        );
      };
      for (let i = 0; i < strips; i++) {
        const sy0 = i * sliceH;
        const sy1 = sy0 + sliceH;
        const srcH = Math.min(sh - sy0, sliceH + 0.8);
        const x0 = evalX(sy0);
        const x1 = evalX(sy1);
        const dx0 = -sprite.pivotX * sx + x0;
        const dy0 = (sy0 - sprite.pivotY) * sy;
        const dy1 = (sy1 - sprite.pivotY) * sy;
        const slopeX = (x1 - x0) / Math.max(0.5, dy1 - dy0);

        ctx.save();
        ctx.transform(1, 0, slopeX, 1, dx0, dy0);
        ctx.drawImage(sprite.canvas, 0, sy0, sw, srcH, 0, 0, sw * sx, srcH * sy);
        ctx.restore();
      }
    } else {
      const sliceW = sw / strips;
      const evalY = (localX: number) => {
        const dFrac = clamp01(Math.abs((localX - sprite.pivotX) / Math.max(1, sw)));
        const env = Math.pow(dFrac, 1.45);
        return (
          (Math.sin(phase - dFrac * 3.8) * 0.72 +
            Math.cos(phase * 1.4 - dFrac * 5.5) * 0.28) *
          ampPx *
          env
        );
      };
      for (let i = 0; i < strips; i++) {
        const sx0 = i * sliceW;
        const sx1 = sx0 + sliceW;
        const srcW = Math.min(sw - sx0, sliceW + 0.8);
        const y0 = evalY(sx0);
        const y1 = evalY(sx1);
        const dx0 = (sx0 - sprite.pivotX) * sx;
        const dx1 = (sx1 - sprite.pivotX) * sx;
        const dy0 = -sprite.pivotY * sy + y0;
        const slopeY = (y1 - y0) / Math.max(0.5, dx1 - dx0);

        ctx.save();
        ctx.transform(1, slopeY, 0, 1, dx0, dy0);
        ctx.drawImage(sprite.canvas, sx0, 0, srcW, sh, 0, 0, srcW * sx, sh * sy);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private renderTitleEffects(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    t: number
  ): void {
    if (
      !this.titleCrimsonMask ||
      !this.titleGoldMask ||
      !this.titleRimEdgeMask ||
      !this.titleAuraMask ||
      !this.titleScratch
    ) {
      return;
    }

    const tx = drawX + this.titleRectUv.u0 * drawW;
    const ty = drawY + this.titleRectUv.v0 * drawH;
    const tw = (this.titleRectUv.u1 - this.titleRectUv.u0) * drawW;
    const th = (this.titleRectUv.v1 - this.titleRectUv.v0) * drawH;

    const mw = this.titleScratch.width;
    const mh = this.titleScratch.height;
    const sCtx = this.titleScratch.getContext('2d');
    if (!sCtx) return;

    // Periodic cinematic shockwave / full-logo luminous surge (~7.5s period)
    const impactCycle = (t / 7.5) % 1;
    const impactFlash =
      impactCycle < 0.22
        ? Math.sin((impactCycle / 0.22) * Math.PI)
        : 0;

    // Smooth heated-metal pulse (~3.8s period)
    const moltenPulse = 0.5 - 0.5 * Math.cos(t * 1.65);

    // --- Efeito 2 & 4 (Aura externa incandescente atrás das letras) ---
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24 + moltenPulse * 0.24 + impactFlash * 0.42;
    ctx.drawImage(this.titleAuraMask, tx, ty, tw, th);
    ctx.restore();

    // --- Efeito 1 & 2 (Onda de energia vermelha-dourada + metal aquecido no interior das letras) ---
    sCtx.clearRect(0, 0, mw, mh);
    sCtx.globalCompositeOperation = 'source-over';

    // Heated internal ember core
    sCtx.fillStyle = `rgba(220, 42, 32, ${(0.22 + moltenPulse * 0.26 + impactFlash * 0.32).toFixed(3)})`;
    sCtx.fillRect(0, 0, mw, mh);

    // Traveling red-gold energy wave across DYNASTY OF SHADOWS (4.6s cycle: 3.4s sweep + 1.2s smooth fade/rest)
    const waveCycle = (t / 4.6) % 1;
    if (waveCycle < 0.78) {
      const p = waveCycle / 0.78;
      const env = Math.sin(p * Math.PI); // fades cleanly in/out at start & end
      const waveX = (-0.15 + p * 1.30) * mw;
      const bandW = mw * 0.20;
      const eGrad = sCtx.createLinearGradient(
        waveX - bandW,
        0,
        waveX + bandW,
        mh * 0.35
      );
      eGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      eGrad.addColorStop(0.32, `rgba(239, 68, 68, ${(0.65 * env).toFixed(3)})`);
      eGrad.addColorStop(0.5, `rgba(254, 215, 130, ${(0.88 * env).toFixed(3)})`);
      eGrad.addColorStop(0.68, `rgba(249, 115, 22, ${(0.65 * env).toFixed(3)})`);
      eGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      sCtx.fillStyle = eGrad;
      sCtx.fillRect(0, 0, mw, mh);
    }

    // Impact cinematic surge wave across entire name
    if (impactFlash > 0.01) {
      const iWaveX = (-0.2 + (impactCycle / 0.22) * 1.4) * mw;
      const iGrad = sCtx.createLinearGradient(iWaveX - mw * 0.28, 0, iWaveX + mw * 0.28, 0);
      iGrad.addColorStop(0, 'rgba(255, 220, 150, 0)');
      iGrad.addColorStop(0.5, `rgba(255, 240, 195, ${(0.75 * impactFlash).toFixed(3)})`);
      iGrad.addColorStop(1, 'rgba(255, 220, 150, 0)');
      sCtx.fillStyle = iGrad;
      sCtx.fillRect(0, 0, mw, mh);
    }

    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(this.titleCrimsonMask, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.titleScratch, tx, ty, tw, th);
    ctx.restore();

    // --- Efeito 2 (Bordas metálicas incandescentes em vermelho & laranja) ---
    sCtx.clearRect(0, 0, mw, mh);
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.fillStyle = `rgba(249, 115, 22, ${(0.20 + moltenPulse * 0.28 + impactFlash * 0.35).toFixed(3)})`;
    sCtx.fillRect(0, 0, mw, mh);
    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(this.titleRimEdgeMask, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.titleScratch, tx, ty, tw, th);
    ctx.restore();

    // --- Efeito 1 & 4 (Brilho metálico dourado percorrendo todo o contorno das letras) ---
    sCtx.clearRect(0, 0, mw, mh);
    sCtx.globalCompositeOperation = 'source-over';

    sCtx.fillStyle = `rgba(250, 200, 96, ${(0.12 + moltenPulse * 0.16 + impactFlash * 0.38).toFixed(3)})`;
    sCtx.fillRect(0, 0, mw, mh);

    if (waveCycle < 0.78) {
      const p = waveCycle / 0.78;
      const env = Math.sin(p * Math.PI);
      const glintX = (-0.15 + p * 1.30) * mw;
      const glintW = mw * 0.14;
      const gGrad = sCtx.createLinearGradient(
        glintX - glintW,
        0,
        glintX + glintW,
        mh * 0.65
      );
      gGrad.addColorStop(0, 'rgba(255, 220, 140, 0)');
      gGrad.addColorStop(0.32, `rgba(251, 146, 60, ${(0.62 * env).toFixed(3)})`);
      gGrad.addColorStop(0.5, `rgba(255, 250, 225, ${(0.95 * env).toFixed(3)})`);
      gGrad.addColorStop(0.68, `rgba(239, 68, 68, ${(0.55 * env).toFixed(3)})`);
      gGrad.addColorStop(1, 'rgba(255, 220, 140, 0)');
      sCtx.fillStyle = gGrad;
      sCtx.fillRect(0, 0, mw, mh);
    }

    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(this.titleGoldMask, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.titleScratch, tx, ty, tw, th);
    ctx.restore();
  }

  private renderTitleSparks(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    dtSec: number,
    frontPass: boolean
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sp of this.titleSparks) {
      if (sp.inFront !== frontPass) continue;
      if (!frontPass) {
        // Advance life once on back pass (front sparks advance during their own pass)
      }
      sp.life += dtSec;
      sp.phase += dtSec * 3.4;
      sp.u += (sp.du + Math.sin(sp.phase) * 0.0038) * dtSec;
      sp.v += sp.dv * dtSec;
      if (sp.life >= sp.maxLife) {
        sp.life = 0;
        sp.u = 0.14 + Math.random() * 0.72;
        sp.v = 0.10 + Math.random() * 0.17;
      }
      const p = sp.life / sp.maxLife;
      const a = Math.sin(p * Math.PI) * (frontPass ? 0.92 : 0.72);
      if (a <= 0.02) continue;

      const sx = drawX + sp.u * drawW;
      const sy = drawY + sp.v * drawH;

      // Soft spark glow halo
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = sp.hot ? '#fb923c' : '#ef4444';
      ctx.beginPath();
      ctx.arc(sx, sy, sp.size * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Bright spark core
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.hot ? '#fef08a' : '#f87171';
      ctx.fillRect(Math.round(sx - sp.size * 0.5), Math.round(sy - sp.size * 0.5), sp.size, sp.size);
    }
    ctx.restore();
  }

  private renderStatueAtmosphere(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    t: number
  ): void {
    const sx = drawX + this.statueRectUv.u0 * drawW;
    const sy = drawY + this.statueRectUv.v0 * drawH;
    const sw = (this.statueRectUv.u1 - this.statueRectUv.u0) * drawW;
    const sh = (this.statueRectUv.v1 - this.statueRectUv.v0) * drawH;

    // 1. Slow breathing ancient sanctuary aura behind the statue arch
    const awakePulse = 0.5 - 0.5 * Math.cos(t * 0.92);
    const archCx = drawX + 0.491 * drawW;
    const archCy = drawY + 0.425 * drawH;
    const archRad = drawW * 0.085;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const archGrad = ctx.createRadialGradient(archCx, archCy, 4, archCx, archCy, archRad);
    archGrad.addColorStop(0, `rgba(148, 185, 225, ${(0.08 + awakePulse * 0.14).toFixed(3)})`);
    archGrad.addColorStop(0.55, `rgba(165, 48, 62, ${(0.04 + awakePulse * 0.09).toFixed(3)})`);
    archGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = archGrad;
    ctx.beginPath();
    ctx.arc(archCx, archCy, archRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Supernatural light wave gliding smoothly across the statue's carved details
    if (this.statueMask && this.statueScratch) {
      const mw = this.statueScratch.width;
      const mh = this.statueScratch.height;
      const sCtx = this.statueScratch.getContext('2d');
      if (sCtx) {
        sCtx.clearRect(0, 0, mw, mh);
        sCtx.globalCompositeOperation = 'source-over';

        // Base slow illumination rise/fall on stone robes
        sCtx.fillStyle = `rgba(190, 215, 240, ${(0.06 + awakePulse * 0.14).toFixed(3)})`;
        sCtx.fillRect(0, 0, mw, mh);

        const sweepProg = (t / 5.4) % 1;
        const beamY = (-0.35 + sweepProg * 1.7) * mh;
        const beamGrad = sCtx.createLinearGradient(
          0,
          beamY - mh * 0.25,
          mw * 0.55,
          beamY + mh * 0.25
        );
        beamGrad.addColorStop(0, 'rgba(180, 205, 235, 0)');
        beamGrad.addColorStop(0.5, 'rgba(220, 238, 255, 0.55)');
        beamGrad.addColorStop(1, 'rgba(180, 205, 235, 0)');
        sCtx.fillStyle = beamGrad;
        sCtx.fillRect(0, 0, mw, mh);

        sCtx.globalCompositeOperation = 'destination-in';
        sCtx.drawImage(this.statueMask, 0, 0);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(this.statueScratch, sx, sy, sw, sh);
        ctx.restore();
      }
    }

    // 3. Awakening supernatural detail glow under the hood & carved chest sigil
    const hoodX = drawX + 0.491 * drawW;
    const hoodY = drawY + 0.341 * drawH;
    const chestX = drawX + 0.491 * drawW;
    const chestY = drawY + 0.402 * drawH;
    const hoodR = drawW * 0.020;
    const chestR = drawW * 0.032;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const hoodGrad = ctx.createRadialGradient(hoodX, hoodY, 1, hoodX, hoodY, hoodR);
    hoodGrad.addColorStop(0, `rgba(218, 236, 255, ${(0.22 + awakePulse * 0.32).toFixed(3)})`);
    hoodGrad.addColorStop(0.45, `rgba(205, 68, 76, ${(0.12 + awakePulse * 0.18).toFixed(3)})`);
    hoodGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.arc(hoodX, hoodY, hoodR, 0, Math.PI * 2);
    ctx.fill();

    const chestGrad = ctx.createRadialGradient(chestX, chestY, 2, chestX, chestY, chestR);
    chestGrad.addColorStop(0, `rgba(195, 222, 248, ${(0.10 + awakePulse * 0.18).toFixed(3)})`);
    chestGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = chestGrad;
    ctx.beginPath();
    ctx.arc(chestX, chestY, chestR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderCandlesAndWallLight(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    t: number,
    dtSec: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const ls of this.lightSources) {
      const lx = drawX + ls.u * drawW;
      const ly = drawY + ls.v * drawH;

      // Vivid organic flame flicker synced between flame & wall projection
      const f1 = Math.sin(t * ls.speed + ls.phase);
      const f2 = Math.cos(t * (ls.speed * 0.58) + ls.phase * 1.4);
      const flick = 0.78 + 0.22 * f1 + 0.11 * f2;

      // Oscillating warm light cast onto adjacent stone walls & floor
      const wallRad = drawW * ls.radiusUv * (0.92 + 0.16 * f1);
      const wallAlpha = (ls.isLantern ? 0.38 : 0.25) * ls.intensity * flick;
      const wGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, wallRad);
      wGrad.addColorStop(0, `rgba(251, 146, 60, ${wallAlpha.toFixed(3)})`);
      wGrad.addColorStop(0.45, `rgba(220, 62, 28, ${(wallAlpha * 0.52).toFixed(3)})`);
      wGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.arc(lx, ly, wallRad, 0, Math.PI * 2);
      ctx.fill();

      // Double-layered dancing flames at each wick & inside the hanging lantern
      for (let wi = 0; wi < ls.wicks.length; wi++) {
        const [du, dv] = ls.wicks[wi];
        const wx = lx + du * drawW;
        const wy = ly + dv * drawH;
        const swayX =
          (Math.sin(t * (ls.speed * 1.18) + wi * 1.9 + ls.phase) * 3.0 +
            Math.cos(t * (ls.speed * 0.72) + wi) * 1.2) *
          ls.flameScale;
        const flameH =
          (ls.isLantern ? 21 : 13.5) * (drawW / 1280) * ls.flameScale * flick;
        const flameW =
          (ls.isLantern ? 6.8 : 4.4) * (drawW / 1280) * ls.flameScale;

        // Outer orange-crimson licking flame
        const fGrad = ctx.createRadialGradient(
          wx + swayX * 0.4,
          wy - flameH * 0.35,
          0.5,
          wx,
          wy - flameH * 0.35,
          flameH
        );
        fGrad.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
        fGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.82)');
        fGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');

        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.moveTo(wx - flameW, wy);
        ctx.quadraticCurveTo(wx - flameW * 0.7, wy - flameH * 0.62, wx + swayX, wy - flameH);
        ctx.quadraticCurveTo(wx + flameW * 0.7, wy - flameH * 0.62, wx + flameW, wy);
        ctx.closePath();
        ctx.fill();

        // Bright white-gold core
        ctx.fillStyle = 'rgba(255, 251, 215, 0.88)';
        ctx.beginPath();
        ctx.ellipse(wx + swayX * 0.2, wy - flameH * 0.25, flameW * 0.38, flameH * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Continuous rising sparks emitted directly from the torches/candles & lantern
    for (const fs of this.flameSparks) {
      fs.life += dtSec;
      fs.phase += dtSec * 4.0;
      fs.u += (fs.du + Math.sin(fs.phase) * 0.006) * dtSec;
      fs.v += fs.dv * dtSec;
      if (fs.life >= fs.maxLife) {
        const src = this.lightSources[fs.srcIdx];
        fs.life = 0;
        fs.u = src.u + (Math.random() - 0.5) * 0.012;
        fs.v = src.v - 0.004;
      }
      const p = fs.life / fs.maxLife;
      const a = Math.sin(p * Math.PI) * 0.92;
      if (a <= 0.02) continue;

      const fx = drawX + fs.u * drawW;
      const fy = drawY + fs.v * drawH;
      ctx.globalAlpha = a;
      ctx.fillStyle = fs.hot ? '#fef08a' : '#fb923c';
      ctx.fillRect(Math.round(fx), Math.round(fy), fs.size, fs.size);
    }

    ctx.restore();
  }

  private drawMistLayer(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    dtSec: number,
    layer: 'back' | 'mid' | 'front',
    parallaxOffsetX: number,
    parallaxOffsetY: number
  ): void {
    for (const m of this.mistWisps) {
      if (m.layer !== layer) continue;
      m.u += m.du * dtSec;
      m.phase += dtSec * 0.75;
      if (m.u - m.ru > 1.15) m.u = -m.ru - 0.08;

      const mx = drawX + m.u * drawW + parallaxOffsetX;
      const my = drawY + m.v * drawH + parallaxOffsetY;
      const rx = m.ru * drawW;
      const ry = m.rv * drawH;

      // Softly reduce mist directly over lower-center buttons so button text stays ultra crisp
      const overButtonZone =
        layer === 'front' && m.u > 0.36 && m.u < 0.64 && m.v > 0.62
          ? 0.55
          : 1.0;

      const breathAlpha = m.alpha * overButtonZone * (0.82 + 0.18 * Math.sin(m.phase));

      const grad = ctx.createRadialGradient(mx, my, 4, mx, my, rx);
      if (layer === 'back') {
        grad.addColorStop(0, `rgba(138, 158, 190, ${breathAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(78, 94, 124, ${(breathAlpha * 0.45).toFixed(3)})`);
      } else if (layer === 'mid') {
        grad.addColorStop(0, `rgba(155, 172, 198, ${breathAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(88, 96, 122, ${(breathAlpha * 0.45).toFixed(3)})`);
      } else {
        grad.addColorStop(0, `rgba(166, 178, 200, ${breathAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(92, 98, 118, ${(breathAlpha * 0.42).toFixed(3)})`);
      }
      grad.addColorStop(1, 'rgba(8, 12, 20, 0)');

      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(1, ry / Math.max(1, rx));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  public render(timeSec: number, dtSec: number, width: number, height: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.ready || !this.baseBackdrop) return;

    const bufW = this.canvas.width;
    const bufH = this.canvas.height;
    const dpr = bufW / Math.max(1, width);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cover = getCoverCenterTransform(width, height, this.imgW, this.imgH);

    // Real multi-plane depth parallax with 3.0% scale cushion so edges never gap at any viewport aspect
    const microScale = 1.030;
    const scaledW = cover.drawW * microScale;
    const scaledH = cover.drawH * microScale;
    const scaleOffsetX = (cover.drawW - scaledW) * 0.5;
    const scaleOffsetY = (cover.drawH - scaledH) * 0.5;

    const camDriftX = Math.sin(timeSec * 0.36) * Math.min(5.2, cover.drawW * 0.0055);
    const camDriftY = Math.cos(timeSec * 0.27) * Math.min(2.8, cover.drawH * 0.004);

    const drawX = cover.drawX + scaleOffsetX + camDriftX;
    const drawY = cover.drawY + scaleOffsetY + camDriftY;
    const drawW = scaledW;
    const drawH = scaledH;

    // 1. Base dark sanctuary artwork
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(this.baseBackdrop, drawX, drawY, drawW, drawH);

    // 2. Slow moving clouds & twilight shadow drifts (far background plane -> 0.45x slower parallax)
    for (const c of this.clouds) {
      c.u += c.du * dtSec;
      c.phase += dtSec * 0.45;
      if (c.u - c.ru > 1.15) c.u = -c.ru - 0.1;

      const cx = drawX + c.u * drawW - camDriftX * 0.55;
      const cy = drawY + c.v * drawH - camDriftY * 0.55;
      const rx = c.ru * drawW;
      const ry = c.rv * drawH;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      grad.addColorStop(0, `rgba(12, 18, 30, ${c.alpha.toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(8, 12, 22, ${(c.alpha * 0.5).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(6, 10, 18, 0)');

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Background mist drifting behind stone arch & statue
    this.drawMistLayer(ctx, drawX, drawY, drawW, drawH, dtSec, 'back', -camDriftX * 0.35, 0);

    // 4. Central Statue atmospheric awakening (stays strictly in place!)
    this.renderStatueAtmosphere(ctx, drawX, drawY, drawW, drawH, timeSec);

    // 5. Mid-depth mist passing directly across & in front of the lower statue arch
    this.drawMistLayer(ctx, drawX, drawY, drawW, drawH, dtSec, 'mid', camDriftX * 0.35, camDriftY * 0.35);

    // 6. Subtle cloth flutter on traveler cloak hem & chest cloth
    const breeze = 0.88 + 0.35 * Math.sin(timeSec * 0.62);
    this.windPhase += dtSec * (1.85 + 0.45 * breeze);
    this.drawWindSwayMesh(ctx, this.cloakHemSprite, drawX, drawY, drawW, drawH, 0, 0, this.windPhase + 0.7, 2.4 * breeze, true);
    this.drawWindSwayMesh(ctx, this.chestClothSprite, drawX, drawY, drawW, drawH, 0, 0, this.windPhase + 1.9, 1.8 * breeze, true);

    // 7. Roaring candles, hanging lantern, rising flame sparks & oscillating wall light
    this.renderCandlesAndWallLight(ctx, drawX, drawY, drawW, drawH, timeSec, dtSec);

    // 8. Title back sparks + 4-part DYNASTY OF SHADOWS animation + Title front sparks
    this.renderTitleSparks(ctx, drawX, drawY, drawW, drawH, dtSec, false);
    this.renderTitleEffects(ctx, drawX, drawY, drawW, drawH, timeSec);
    this.renderTitleSparks(ctx, drawX, drawY, drawW, drawH, dtSec, true);

    // 9. Atmospheric & magical statue dust motes
    for (const dm of this.dustMotes) {
      dm.phase += dtSec * 1.5;
      dm.u += (dm.du + Math.sin(dm.phase) * 0.0022) * dtSec;
      dm.v += dm.dv * dtSec;
      if (dm.aroundStatue) {
        if (dm.v < 0.27) dm.v = 0.585;
        if (dm.u < 0.41) dm.u = 0.565;
        if (dm.u > 0.57) dm.u = 0.415;
      } else {
        if (dm.v < 0.10) dm.v = 0.92;
        if (dm.u < 0.01) dm.u = 0.98;
        if (dm.u > 0.99) dm.u = 0.02;
      }
      const px = drawX + dm.u * drawW + camDriftX * 0.4;
      const py = drawY + dm.v * drawH + camDriftY * 0.4;
      const tw = 0.5 + 0.5 * Math.sin(dm.phase * 2.1);
      ctx.globalAlpha = dm.alpha * tw;
      ctx.fillStyle = dm.aroundStatue ? '#dbeafe' : '#e2e8f0';
      ctx.fillRect(Math.round(px), Math.round(py), dm.size, dm.size);
    }
    ctx.globalAlpha = 1;

    // 10. Floating embers across mid & foreground depth layers
    for (const em of this.embers) {
      em.phase += dtSec * 2.2;
      const pMul = em.layer === 'front' ? 1.15 : 0.45;
      em.u += (em.du + Math.sin(em.phase) * 0.0065) * dtSec;
      em.v += em.dv * dtSec;
      if (em.v < 0.08) {
        em.v = 0.96;
        em.u = Math.random();
      }
      if (em.u < -0.02) em.u = 1.02;
      if (em.u > 1.02) em.u = -0.02;

      const ex = drawX + em.u * drawW + camDriftX * pMul;
      const ey = drawY + em.v * drawH + camDriftY * pMul;
      const flick = 0.65 + 0.35 * Math.sin(em.phase * 2.4);
      ctx.globalAlpha = em.alpha * flick;
      ctx.fillStyle = em.crimson ? '#ef4444' : '#f59e0b';
      ctx.fillRect(Math.round(ex), Math.round(ey), em.size, em.size);
    }
    ctx.globalAlpha = 1;

    // 11. Foreground creeping ground mist (faster foreground parallax)
    this.drawMistLayer(ctx, drawX, drawY, drawW, drawH, dtSec, 'front', camDriftX * 0.95, camDriftY * 0.95);

    // 12. Wind-blown leaves & debris tumbling across the scene
    for (const lf of this.windLeaves) {
      lf.phase += dtSec * 2.1;
      lf.u += lf.du * dtSec;
      lf.v += (lf.dv + Math.sin(lf.phase) * 0.006) * dtSec;
      lf.rot += lf.vRot * dtSec;
      if (lf.u > 1.05) {
        lf.u = -0.05;
        lf.v = 0.12 + Math.random() * 0.72;
      }
      if (lf.v > 0.98) lf.v = 0.14;

      const lx = drawX + lf.u * drawW + camDriftX * 1.1;
      const ly = drawY + lf.v * drawH + camDriftY * 1.1;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(lf.rot);
      ctx.globalAlpha = lf.alpha;
      ctx.fillStyle = lf.warm ? '#7c5e46' : '#4a3d33';
      ctx.fillRect(-lf.size * 0.75, -lf.size * 0.32, lf.size * 1.5, lf.size * 0.64);
      ctx.restore();
    }

    // 13. Foreground gnarled branches, top canopy & roots waving smoothly in the wind (+ foreground depth parallax)
    const fgExtraX = camDriftX * 1.1;
    const fgExtraY = camDriftY * 1.1;

    this.drawWindSwayMesh(ctx, this.leftBranchSprite, drawX, drawY, drawW, drawH, fgExtraX, fgExtraY, this.windPhase, 9.5 * breeze, false);
    this.drawWindSwayMesh(ctx, this.rightBranchSprite, drawX, drawY, drawW, drawH, fgExtraX, fgExtraY, this.windPhase + 1.4, 9.0 * breeze, false);
    this.drawWindSwayMesh(ctx, this.topCanopySprite, drawX, drawY, drawW, drawH, fgExtraX * 0.8, fgExtraY * 0.8, this.windPhase + 2.3, 5.0 * breeze, true);
    this.drawWindSwayMesh(ctx, this.bottomLeftRootSprite, drawX, drawY, drawW, drawH, fgExtraX, fgExtraY, this.windPhase + 0.6, 5.5 * breeze, false);
    this.drawWindSwayMesh(ctx, this.bottomRightRootSprite, drawX, drawY, drawW, drawH, fgExtraX, fgExtraY, this.windPhase + 2.1, 5.5 * breeze, false);

    ctx.restore();
  }

  public dispose(): void {
    this.disposed = true;
    this.ready = false;
    this.baseBackdrop = null;
    this.titleCrimsonMask = null;
    this.titleGoldMask = null;
    this.titleRimEdgeMask = null;
    this.titleAuraMask = null;
    this.titleScratch = null;
    this.statueMask = null;
    this.statueScratch = null;
    this.leftBranchSprite = null;
    this.rightBranchSprite = null;
    this.topCanopySprite = null;
    this.bottomLeftRootSprite = null;
    this.bottomRightRootSprite = null;
    this.cloakHemSprite = null;
    this.chestClothSprite = null;
  }
}
