import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export type QualityPreset = 'ultra' | 'balanced' | 'smooth';
export type AtmosphereThemeId = 'moonlit' | 'ink_frost' | 'golden_dawn' | 'astral_violet';
export type BloomMode = 'vivid' | 'soft' | 'minimal';

export interface VisualSettingsState {
  quality: QualityPreset;
  atmosphereTheme: AtmosphereThemeId;
  bloomMode: BloomMode;
  autoNavPolicy: 'fight' | 'evade';
  guideCompact: boolean;
  muted: boolean;
}

export const DEFAULT_VISUAL_SETTINGS: VisualSettingsState = {
  quality: 'balanced',
  atmosphereTheme: 'moonlit',
  bloomMode: 'soft',
  autoNavPolicy: 'fight',
  guideCompact: true,
  muted: false,
};

const QUALITY_MAX_DPR: Record<QualityPreset, number> = {
  ultra: 2.0,
  balanced: 1.75,
  smooth: 1.0,
};

const BLOOM_STRENGTH_MAP: Record<BloomMode, number> = {
  vivid: 0.22,
  soft: 0.14,
  minimal: 0.07,
};

const ATMOSPHERE_PRESETS: Record<
  AtmosphereThemeId,
  { tint: [number, number, number]; exposure: number; contrast: number; vignette: number }
> = {
  moonlit: { tint: [1.01, 1.005, 1.015], exposure: 1.02, contrast: 1.095, vignette: 0.13 },
  ink_frost: { tint: [0.95, 1.02, 1.09], exposure: 1.03, contrast: 1.10, vignette: 0.14 },
  golden_dawn: { tint: [1.07, 1.02, 0.93], exposure: 1.04, contrast: 1.085, vignette: 0.11 },
  astral_violet: { tint: [1.04, 0.97, 1.10], exposure: 1.01, contrast: 1.095, vignette: 0.15 },
};

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.095 },
    uVignette: { value: 0.13 },
    uTintColor: { value: new THREE.Vector3(1.01, 1.005, 1.015) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uVignette;
    uniform vec3 uTintColor;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      if ( any( isnan( col ) ) || any( isinf( col ) ) || !( col.r + col.g + col.b < 1e6 ) ) {
        vec3 n1 = texture2D(tDiffuse, clamp(vUv + vec2(0.002, 0.0), vec2(0.0), vec2(1.0))).rgb;
        vec3 n2 = texture2D(tDiffuse, clamp(vUv - vec2(0.002, 0.0), vec2(0.0), vec2(1.0))).rgb;
        col = (any(isnan(n1)) || any(isinf(n1))) ? ((any(isnan(n2)) || any(isinf(n2))) ? vec3(0.0) : n2) : n1;
      }
      col = clamp(col, vec3(0.0), vec3(12.0));
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Flagship Xianxia ink-jade split-toning: rich deep ink-jade shadow anchor + warm porcelain-gold highlights (NO pastel fog wash!)
      vec3 shadowTint = vec3(0.92, 0.975, 1.025);
      vec3 highTint = vec3(1.045, 1.015, 0.965);
      col *= mix(shadowTint, highTint, smoothstep(0.10, 0.78, lum));
      float shadowToe = mix(0.84, 1.0, smoothstep(0.0, 0.22, lum));
      col *= shadowToe;
      // Tasteful painter vibrance (+10% midtone richness for lacquer, jade, gold & silk brocade without neon clipping)
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float midMask = smoothstep(0.04, 0.24, l2) * (1.0 - smoothstep(0.76, 1.05, l2) * 0.45);
      col = mix(vec3(l2), col, 1.0 + 0.10 * midMask);
      col *= uTintColor;
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, vec3(0.0));
      float d = length(vUv - vec2(0.5));
      float vig = smoothstep(0.96, 0.36, d);
      col *= mix(1.0 - uVignette, 1.0, vig);
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface SceneRenderStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export class RenderPipeline {
  readonly renderer: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  private readonly renderPass: RenderPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private userMaxDpr: number | null = null;
  private adaptiveDprScale = 1.0;
  private emaDt = 1 / 60;
  private adaptCooldown = 0;
  private bloomEnabled = true;
  private currentQuality: QualityPreset = 'balanced';
  private bloomScale = 0.75;
  private lastAppliedDpr = 0;
  private lastClientWidth = 0;
  private lastClientHeight = 0;
  private disposed = false;
  private lastSceneCalls = 0;
  private lastSceneTriangles = 0;
  private benchmarkResult: { quality: QualityPreset; score: number; reason: string } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);

    // WebGL2 hardware 4x MSAA render target for EffectComposer so hair strands, eyelashes, crowns & silhouettes
    // stay razor-smooth instead of falling back to 0-sample jagged post-processing!
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const supportsHalfFloatRT =
      isWebGL2 &&
      (this.renderer.extensions.has('EXT_color_buffer_float') ||
        this.renderer.extensions.has('EXT_color_buffer_half_float'));
    const msaaSamples = isWebGL2 ? Math.min(4, this.renderer.capabilities.maxSamples || 0) : 0;
    const composerTarget = new THREE.WebGLRenderTarget(w, h, {
      type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: msaaSamples,
    });
    this.composer = new EffectComposer(this.renderer, composerTarget);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Restrained HDR bloom (threshold 1.38, strength 0.14, radius 0.24): crisp hero/VFX clarity without white-out soup in combat!
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.24, 1.38);
    // NaN / Inf & HDR 守卫：清洗异常像素并将入泛光亮度严格封顶至 3.2，杜绝叠加特效在手机端 WebGL2 爆白遮屏。
    const highPass = this.bloomPass.materialHighPassFilter;
    highPass.fragmentShader = highPass.fragmentShader.replace(
      'vec4 texel = texture2D( tDiffuse, vUv );',
      `vec4 texel = texture2D( tDiffuse, vUv );
			if ( any( isnan( texel ) ) || any( isinf( texel ) ) || !( texel.r + texel.g + texel.b < 1e6 ) ) texel = vec4( 0.0 );
			texel = clamp( texel, vec4( 0.0 ), vec4( 3.2 ) );`,
    );
    highPass.needsUpdate = true;
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(FilmicGradeShader);
    this.composer.addPass(this.gradePass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.resize(true);
  }

  /** Synthesizes a moonlit Xianxia studio + mountain IBL environment map for metallic/armor reflections. */
  buildMoonlitEnvironment(): THREE.Texture {
    if (this.envRenderTarget) return this.envRenderTarget.texture;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(24, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          vec3 d = normalize(vPos);
          // Flagship Shushan studio + mountain IBL dome: rich azure-ink zenith, misty jade horizon & deep slate-jade bounce
          vec3 zenith = vec3(0.18, 0.42, 0.78);
          vec3 horizon = vec3(0.76, 0.88, 0.86);
          vec3 ground = vec3(0.18, 0.30, 0.30);
          vec3 col = d.y >= 0.0
            ? mix(horizon, zenith, smoothstep(0.0, 0.68, d.y))
            : mix(horizon, ground, smoothstep(0.0, -0.45, d.y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    envScene.add(skyMesh);

    // 4-panel studio softbox + specular strip rig so metallic gold/iron armor, jade buckles, silk sheen & glossy eyes truly gleam!
    const overheadGeo = new THREE.PlaneGeometry(14, 9);
    const overheadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.8, 4.15, 3.25), side: THREE.DoubleSide });
    const overheadPanel = new THREE.Mesh(overheadGeo, overheadMat);
    overheadPanel.position.set(6, 15, 10);
    overheadPanel.lookAt(0, 0, 0);

    const specStripGeo = new THREE.PlaneGeometry(2.6, 14);
    const specStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(7.2, 6.7, 5.8), side: THREE.DoubleSide });
    const specStripPanel = new THREE.Mesh(specStripGeo, specStripMat);
    specStripPanel.position.set(14, 9, 11);
    specStripPanel.lookAt(0, 0, 0);

    const rimBoxGeo = new THREE.PlaneGeometry(12, 8);
    const rimBoxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 3.5, 4.6), side: THREE.DoubleSide });
    const rimBoxPanel = new THREE.Mesh(rimBoxGeo, rimBoxMat);
    rimBoxPanel.position.set(-13, 9, -11);
    rimBoxPanel.lookAt(0, 0, 0);

    const bounceGeo = new THREE.PlaneGeometry(12, 7);
    const bounceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.35, 1.2), side: THREE.DoubleSide });
    const bouncePanel = new THREE.Mesh(bounceGeo, bounceMat);
    bouncePanel.position.set(-6, -5, 12);
    bouncePanel.lookAt(0, 0, 0);

    envScene.add(overheadPanel, specStripPanel, rimBoxPanel, bouncePanel);
    this.envRenderTarget = pmrem.fromScene(envScene, 0.035);

    skyGeo.dispose();
    skyMat.dispose();
    overheadGeo.dispose();
    overheadMat.dispose();
    specStripGeo.dispose();
    specStripMat.dispose();
    rimBoxGeo.dispose();
    rimBoxMat.dispose();
    bounceGeo.dispose();
    bounceMat.dispose();
    pmrem.dispose();

    return this.envRenderTarget.texture;
  }

  setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
    this.bloomPass.enabled = enabled;
  }

  setExposure(exposure: number): void {
    this.renderer.toneMappingExposure = exposure;
  }

  setMaxDpr(dpr: number): void {
    this.userMaxDpr = Math.max(0.75, Math.min(2.0, dpr));
    this.resize(true);
  }

  /** Applies live quality tier, shadow map toggle, bloom resolution scale & atmosphere color grading. */
  applyVisualSettings(opts: {
    quality: QualityPreset;
    atmosphereTheme: AtmosphereThemeId;
    bloomMode: BloomMode;
  }): void {
    this.currentQuality = opts.quality;
    const maxDpr = QUALITY_MAX_DPR[opts.quality] ?? QUALITY_MAX_DPR.balanced;
    // 「流畅」档关闭实时阴影并降低泛光采样分辨率至 0.5x，显著减轻手机端 GPU 填充与阴影绘制开销
    const shadowsEnabled = opts.quality !== 'smooth';
    if (this.renderer.shadowMap.enabled !== shadowsEnabled) {
      this.renderer.shadowMap.enabled = shadowsEnabled;
      this.renderer.shadowMap.autoUpdate = shadowsEnabled;
      if (shadowsEnabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.bloomScale = opts.quality === 'smooth' ? 0.5 : opts.quality === 'balanced' ? 0.75 : 1.0;

    const baseStrength = BLOOM_STRENGTH_MAP[opts.bloomMode] ?? BLOOM_STRENGTH_MAP.soft;
    const isMobile = this.isMobileOrCoarseViewport(
      this.lastClientWidth || window.innerWidth || 1280,
      this.lastClientHeight || window.innerHeight || 720,
    );
    const mobileCap = opts.quality === 'ultra' ? 0.18 : 0.14;
    const qualityStrength = opts.quality === 'smooth' ? Math.min(baseStrength, 0.14) : baseStrength;
    this.bloomPass.strength = isMobile ? Math.min(qualityStrength, mobileCap) : qualityStrength;
    this.bloomPass.enabled = this.bloomEnabled;

    const preset = ATMOSPHERE_PRESETS[opts.atmosphereTheme] ?? ATMOSPHERE_PRESETS.moonlit;
    this.setExposure(preset.exposure);
    const uniforms = this.gradePass.uniforms as Record<string, { value: unknown }>;
    const tintVec = uniforms['uTintColor']?.value as THREE.Vector3 | undefined;
    if (tintVec && typeof tintVec.set === 'function') {
      tintVec.set(preset.tint[0], preset.tint[1], preset.tint[2]);
    }
    if (uniforms['uContrast']) uniforms['uContrast'].value = preset.contrast;
    if (uniforms['uVignette']) uniforms['uVignette'].value = preset.vignette;

    this.setMaxDpr(maxDpr);
  }

  /**
   * First-launch lightweight GPU/CPU benchmark to auto-recommend 'ultra' | 'balanced' | 'smooth'.
   * Never blocks rendering (< 8ms total) and falls back cleanly on headless / mobile WebViews.
   */
  detectRecommendedQuality(): { quality: QualityPreset; score: number; reason: string } {
    if (this.benchmarkResult) return this.benchmarkResult;
    const gl = this.renderer.getContext();
    let gpuName = '';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    } catch {
      gpuName = '';
    }
    const lowerGpu = gpuName.toLowerCase();
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const memGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory || 4)
        : 4;
    const isMobile = this.isMobileOrCoarseViewport(
      window.innerWidth || 1280,
      window.innerHeight || 720,
    );

    // Quick ~3ms CPU/JS math throughput micro-bench
    const t0 = performance.now();
    let acc = 0;
    for (let i = 0; i < 65000; i++) {
      acc += Math.sin(i * 0.0017) * Math.cos(i * 0.0013);
    }
    const elapsedMs = Math.max(0.2, performance.now() - t0 + (acc === 999999 ? 0.001 : 0));

    let score = 60;
    if (cores >= 8) score += 16;
    else if (cores <= 4) score -= 12;
    if (memGb >= 8) score += 12;
    else if (memGb <= 3) score -= 18;
    if (elapsedMs < 3.5) score += 14;
    else if (elapsedMs > 9.5) score -= 18;
    if (isMobile) score -= 14;

    if (/(swiftshader|llvmpipe|mali-4|mali-t|adreno \(tm\) [345]\d\d|powervr|intel hd 4)/i.test(lowerGpu)) {
      score -= 32;
    } else if (/(rtx|rx [6789]|radeon pro|apple m[1-5]|adreno \(tm\) [78]\d\d|immortalis)/i.test(lowerGpu)) {
      score += 22;
    }

    score = Math.max(10, Math.min(100, Math.round(score)));
    const quality: QualityPreset = score >= 78 ? 'ultra' : score >= 46 ? 'balanced' : 'smooth';
    const reason =
      quality === 'ultra'
        ? `高性能设备（评分 ${score} · ${cores}核）`
        : quality === 'balanced'
          ? `均衡画质推荐（评分 ${score} · ${cores}核）`
          : `移动/轻量设备流畅护航（评分 ${score} · 关阴影降泛光）`;
    this.benchmarkResult = { quality, score, reason };
    return this.benchmarkResult;
  }

  getQualityDiagnostics(): {
    quality: QualityPreset;
    shadowsEnabled: boolean;
    bloomScale: number;
    dpr: number;
    benchmark: { quality: QualityPreset; score: number; reason: string } | null;
  } {
    return {
      quality: this.currentQuality,
      shadowsEnabled: this.renderer.shadowMap.enabled,
      bloomScale: this.bloomScale,
      dpr: Number(this.lastAppliedDpr.toFixed(2)),
      benchmark: this.benchmarkResult,
    };
  }

  private isMobileOrCoarseViewport(width: number, height: number): boolean {
    const coarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    return coarsePointer || width < 768 || Math.min(width, height) < 540;
  }

  /** Dynamically scales render DPR based on smoothed frame time to sustain 60fps on mobile/APK. */
  tickAdaptiveDpr(rawDt: number, active: boolean): void {
    if (!active || this.disposed) return;
    const clampedDt = Math.min(0.08, Math.max(0.004, rawDt));
    this.emaDt = this.emaDt * 0.9 + clampedDt * 0.1;
    if (this.adaptCooldown > 0) {
      this.adaptCooldown -= clampedDt;
      return;
    }
    if (this.emaDt > 0.028 && this.adaptiveDprScale > 0.72) {
      this.adaptiveDprScale = Math.max(0.72, Number((this.adaptiveDprScale - 0.1).toFixed(2)));
      this.adaptCooldown = 6.0;
      this.resize(true);
    } else if (this.emaDt < 0.015 && this.adaptiveDprScale < 1.0) {
      this.adaptiveDprScale = Math.min(1.0, Number((this.adaptiveDprScale + 0.05).toFixed(2)));
      this.adaptCooldown = 6.0;
      this.resize(true);
    }
  }

  resize(force = false): boolean {
    if (this.disposed) return false;
    const canvas = this.renderer.domElement;
    const width = Math.max(1, Math.floor(canvas.clientWidth || window.innerWidth));
    const height = Math.max(1, Math.floor(canvas.clientHeight || window.innerHeight));

    const isMobile = this.isMobileOrCoarseViewport(width, height);
    const hardCap = isMobile ? (this.userMaxDpr !== null && this.userMaxDpr >= 1.9 ? 2.0 : 1.75) : 2.0;
    const effectiveMaxDpr =
      this.userMaxDpr !== null ? Math.min(this.userMaxDpr, hardCap) : hardCap;
    const pixelBudget = isMobile ? 1_300_000 : 3_400_000;
    const budgetDpr = Math.sqrt(pixelBudget / (width * height));
    const baseDpr = Math.min(window.devicePixelRatio || 1, effectiveMaxDpr, budgetDpr);
    const dpr = Math.max(0.75, Math.min(hardCap, baseDpr * this.adaptiveDprScale));

    const needsResize =
      force ||
      width !== this.lastClientWidth ||
      height !== this.lastClientHeight ||
      Math.abs(this.lastAppliedDpr - dpr) > 0.015;

    if (needsResize) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
      this.composer.setSize(width, height);
      this.composer.setPixelRatio(dpr);
      // Scale bloom internal render target resolution per quality tier (smooth=0.5x, balanced=0.75x, ultra=1.0x)
      const bw = Math.max(64, Math.floor(width * dpr * this.bloomScale));
      const bh = Math.max(64, Math.floor(height * dpr * this.bloomScale));
      this.bloomPass.setSize(bw, bh);
      this.lastAppliedDpr = dpr;
      this.lastClientWidth = width;
      this.lastClientHeight = height;
      this.camera.aspect = width / height;
      this.camera.fov = width / height < 0.85 ? 50 : 40;
      this.camera.updateProjectionMatrix();
    }
    return needsResize;
  }

  render(): void {
    if (this.disposed) return;
    if (this.bloomEnabled) {
      // Accumulate real scene + post draw calls across composer passes instead of letting OutputPass overwrite to 1
      this.renderer.info.autoReset = false;
      this.renderer.info.reset();
      this.composer.render();
      this.lastSceneCalls = this.renderer.info.render.calls;
      this.lastSceneTriangles = this.renderer.info.render.triangles;
      this.renderer.info.autoReset = true;
    } else {
      this.renderer.render(this.scene, this.camera);
      this.lastSceneCalls = this.renderer.info.render.calls;
      this.lastSceneTriangles = this.renderer.info.render.triangles;
    }
  }

  getStats(): SceneRenderStats {
    return {
      calls: this.lastSceneCalls,
      triangles: this.lastSceneTriangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderPass.dispose();
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.envRenderTarget?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
