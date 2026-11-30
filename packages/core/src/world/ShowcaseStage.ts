import * as THREE from 'three';
import { createSoftParticleTexture } from './Materials';

function createWhiteJadeTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const base = ctx.createRadialGradient(128, 128, 14, 128, 128, 132);
  base.addColorStop(0, '#eef7f4');
  base.addColorStop(0.55, '#d7e8e3');
  base.addColorStop(1, '#b8cfc9');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Subtle carved celadon-jade marble veins & satin flecks
  for (let i = 0; i < 28; i++) {
    const y0 = (i * 37) % size;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 178, 168, 0.20)' : 'rgba(255, 252, 240, 0.26)';
    ctx.lineWidth = 1.2 + (i % 3) * 0.9;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 24; x <= size; x += 24) {
      const wave = Math.sin(x * 0.045 + i * 1.3) * 10 + Math.cos(x * 0.09 - i) * 4;
      ctx.lineTo(x, y0 + wave);
    }
    ctx.stroke();
  }

  // Subtle gilded concentric inlay ring accent
  ctx.strokeStyle = 'rgba(218, 184, 108, 0.34)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCloudPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Multi-lobe soft feathered Xianxia cloud billow (moonlight-cyan core + warm golden-peach sunlit rim)
  const lobes: Array<[number, number, number, string, string]> = [
    [128, 134, 96, 'rgba(176, 228, 242, 0.50)', 'rgba(116, 184, 212, 0.0)'],
    [88, 126, 72, 'rgba(224, 244, 252, 0.56)', 'rgba(134, 198, 224, 0.0)'],
    [168, 124, 74, 'rgba(255, 232, 198, 0.52)', 'rgba(222, 178, 136, 0.0)'],
    [128, 98, 68, 'rgba(255, 246, 228, 0.60)', 'rgba(182, 224, 236, 0.0)'],
    [106, 148, 62, 'rgba(162, 222, 232, 0.40)', 'rgba(92, 158, 188, 0.0)'],
    [152, 148, 64, 'rgba(244, 212, 178, 0.42)', 'rgba(148, 184, 204, 0.0)'],
  ];

  for (const [cx, cy, r, inner, outer] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.55, inner.replace(/0\.\d+\)$/, '0.20)'));
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface RearFanSpiritSword {
  pivot: THREE.Group;
  fanOffset: number;
  baseRadius: number;
  baseY: number;
  bobPhase: number;
  fanRoll: number;
}

interface CloudPuffRef {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  baseY: number;
  speed: number;
  phase: number;
}

/**
 * Honor-of-Kings inspired Shushan Floating Sword-Peak 360° Hero Showcase Stage.
 * Mounted for both Lobby (`title`) and Full-Screen / Shop 360° Showcase with ZERO
 * opaque dark curtain so the 360° Shushan sky, floating immortal peaks, waterfalls,
 * and celestial sword array remain completely unobstructed from every orbit angle.
 */
export class ShowcaseStage {
  readonly group = new THREE.Group();

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly pedestalSpinGroup = new THREE.Group();
  private readonly runeDiscMat: THREE.ShaderMaterial;
  private readonly lotusPetalMat: THREE.MeshStandardMaterial;
  private readonly lotusOuterMat: THREE.MeshStandardMaterial;
  private readonly underCrystalMat: THREE.MeshStandardMaterial;

  private readonly cloudLayers: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; speed: number }> = [];
  private readonly cloudPuffs: CloudPuffRef[] = [];
  private readonly cloudAbyssMat: THREE.ShaderMaterial;

  private readonly swordArrayGroup = new THREE.Group();
  private readonly spiritSwords: RearFanSpiritSword[] = [];
  private readonly swordBladeMat: THREE.MeshStandardMaterial;
  private readonly swordAuraMat: THREE.ShaderMaterial;
  private readonly energyRingMat: THREE.ShaderMaterial;
  private readonly energyRingMesh: THREE.Mesh;
  private readonly energyRingHaloMesh: THREE.Mesh;

  private readonly motePoints: THREE.Points;
  private readonly moteData: Float32Array;
  private readonly moteMat: THREE.ShaderMaterial;

  // Orbit-synced Portrait Beauty Lighting Trio (subtle eye catchlight + warm chin bounce + hair rim)
  private readonly portraitCatchlight: THREE.PointLight;
  private readonly portraitChinFill: THREE.PointLight;
  private readonly portraitHairRim: THREE.PointLight;

  private readonly accentColor = new THREE.Color('#5ef0d6');
  private readonly rimColor = new THREE.Color('#f2c872');
  private flourishMix = 0;

  constructor() {
    this.group.name = 'shushan_showcase_stage';
    this.group.visible = false;

    const jadeTex = createWhiteJadeTexture();
    const cloudTex = createCloudPuffTexture();
    const orbTex = createSoftParticleTexture('orb');
    this.disposables.push(jadeTex, cloudTex, orbTex);

    // ─── 1. Multi-Tier Carved White-Jade & Brushed-Gold Octagonal Bagua Lotus Pedestal ───
    // Lifted slightly above y = 0.0 (top at y = +0.022) with polygonOffset so it NEVER z-fights
    // with the ShushanArena courtyard floor (y = 0.0) at any pitch including top-down +0.72 rad.
    const whiteJadeMat = new THREE.MeshStandardMaterial({
      map: jadeTex,
      color: '#cbe0dc',
      roughness: 0.42,
      metalness: 0.14,
      emissive: new THREE.Color('#143038'),
      emissiveIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const carvedJadeSideMat = new THREE.MeshStandardMaterial({
      map: jadeTex,
      color: '#acc8c4',
      roughness: 0.48,
      metalness: 0.18,
      emissive: new THREE.Color('#10242c'),
      emissiveIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const brushedGoldMat = new THREE.MeshStandardMaterial({
      color: '#e6c274',
      roughness: 0.30,
      metalness: 0.78,
      emissive: new THREE.Color('#5c3c10'),
      emissiveIntensity: 0.36,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.underCrystalMat = new THREE.MeshStandardMaterial({
      color: '#62ecda',
      emissive: new THREE.Color('#28b8b0'),
      emissiveIntensity: 0.85,
      roughness: 0.24,
      metalness: 0.32,
    });
    this.disposables.push(whiteJadeMat, carvedJadeSideMat, brushedGoldMat, this.underCrystalMat);

    // Tier 1: Lower carved octagonal white-jade base (y = -0.17 .. -0.07)
    const tier1Geo = new THREE.CylinderGeometry(1.36, 1.54, 0.10, 8);
    const tier1 = new THREE.Mesh(tier1Geo, carvedJadeSideMat);
    tier1.position.y = -0.12;
    tier1.receiveShadow = true;

    const tier1GoldGeo = new THREE.TorusGeometry(1.38, 0.022, 10, 8);
    const tier1Gold = new THREE.Mesh(tier1GoldGeo, brushedGoldMat);
    tier1Gold.rotation.x = Math.PI / 2;
    tier1Gold.rotation.z = Math.PI / 8;
    tier1Gold.position.y = -0.068;

    // Tier 2: Mid octagonal jade cornice (y = -0.07 .. -0.008)
    const tier2Geo = new THREE.CylinderGeometry(1.16, 1.32, 0.064, 8);
    const tier2 = new THREE.Mesh(tier2Geo, whiteJadeMat);
    tier2.position.y = -0.04;
    tier2.receiveShadow = true;

    const tier2GoldGeo = new THREE.TorusGeometry(1.18, 0.018, 10, 48);
    const tier2Gold = new THREE.Mesh(tier2GoldGeo, brushedGoldMat);
    tier2Gold.rotation.x = Math.PI / 2;
    tier2Gold.position.y = -0.008;

    // Tier 3: Top standing white-jade dais (clean top surface at y = +0.022, zero floor z-fighting!)
    const tier3Geo = new THREE.CylinderGeometry(1.04, 1.14, 0.038, 24);
    const tier3 = new THREE.Mesh(tier3Geo, whiteJadeMat);
    tier3.position.y = 0.003;
    tier3.receiveShadow = true;
    tier3.renderOrder = 1;

    const topRimGeo = new THREE.TorusGeometry(1.05, 0.018, 10, 64);
    const topRim = new THREE.Mesh(topRimGeo, brushedGoldMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 0.024;
    topRim.renderOrder = 2;

    // Underside sculpted floating immortal-jade peak root & glowing crystal tip (visible from low pitch)
    const underRootGeo = new THREE.ConeGeometry(1.38, 0.62, 8);
    const underRoot = new THREE.Mesh(underRootGeo, carvedJadeSideMat);
    underRoot.rotation.x = Math.PI;
    underRoot.position.y = -0.48;

    const underCrystalGeo = new THREE.OctahedronGeometry(0.28, 0);
    const underCrystal = new THREE.Mesh(underCrystalGeo, this.underCrystalMat);
    underCrystal.scale.set(0.85, 1.45, 0.85);
    underCrystal.position.y = -0.78;

    // 8 carved brushed-gold corner brackets around octagonal plinth
    const bracketGeo = new THREE.BoxGeometry(0.11, 0.14, 0.14);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const br = new THREE.Mesh(bracketGeo, brushedGoldMat);
      br.position.set(Math.sin(a) * 1.38, -0.095, Math.cos(a) * 1.38);
      br.rotation.y = a;
      this.group.add(br);
    }

    this.disposables.push(
      tier1Geo,
      tier1GoldGeo,
      tier2Geo,
      tier2GoldGeo,
      tier3Geo,
      topRimGeo,
      underRootGeo,
      underCrystalGeo,
      bracketGeo,
    );
    this.group.add(tier1, tier1Gold, tier2, tier2Gold, tier3, topRim, underRoot, underCrystal);

    // Luminous Etched Taiji / Bagua Rune Disc cleanly above tier3 at y = +0.032 (renderOrder = 3)
    this.runeDiscMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      uniforms: {
        uTime: { value: 0 },
        uAccent: { value: this.accentColor.clone() },
        uRim: { value: this.rimColor.clone() },
        uFlourish: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAccent;
        uniform vec3 uRim;
        uniform float uFlourish;
        varying vec2 vUv;

        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float a = atan(vUv.y, vUv.x);

          // Concentric sacred jade-gold rings
          float rOuter = smoothstep(0.022, 0.004, abs(r - 0.94));
          float rMid   = smoothstep(0.016, 0.003, abs(r - 0.72));
          float rInner = smoothstep(0.016, 0.003, abs(r - 0.36));

          // Octagonal Bagua frame
          float octA = mod(a + 0.3927, 0.7854) - 0.3927;
          float octR = 0.83 / cos(octA);
          float octLine = smoothstep(0.015, 0.003, abs(r - octR));

          // 8 rotating Bagua trigrams
          float rotA = a + uTime * 0.14;
          float sector = floor(mod((rotA + 3.14159265) / 0.7854, 8.0));
          float localA = fract((rotA + 3.14159265) / 0.7854);
          float inBand = step(0.17, localA) * step(localA, 0.83);
          float gap = step(0.43, localA) * step(localA, 0.57);
          float b0 = smoothstep(0.017, 0.004, abs(r - 0.47)) * (mod(sector, 2.0) > 0.5 ? (1.0 - gap) : 1.0);
          float b1 = smoothstep(0.017, 0.004, abs(r - 0.54)) * (mod(floor(sector * 0.5), 2.0) > 0.5 ? (1.0 - gap) : 1.0);
          float b2 = smoothstep(0.017, 0.004, abs(r - 0.61)) * (mod(floor(sector * 0.25), 2.0) > 0.5 ? (1.0 - gap) : 1.0);
          float trigrams = (b0 + b1 + b2) * inBand;

          // Subtle rotating Taiji S-curve & yin-yang dots inside r < 0.35
          float ta = a - uTime * 0.28;
          vec2 tp = vec2(cos(ta), sin(ta)) * r;
          float dTop = length(tp - vec2(0.0, 0.175));
          float dBot = length(tp - vec2(0.0, -0.175));
          float sCurve = (
            smoothstep(0.016, 0.004, abs(dTop - 0.175)) * step(0.0, tp.x) +
            smoothstep(0.016, 0.004, abs(dBot - 0.175)) * step(tp.x, 0.0)
          ) * step(r, 0.36);
          float dots = smoothstep(0.042, 0.018, dTop) + smoothstep(0.042, 0.018, dBot);

          // Compass ticks
          float ticks = step(0.84, cos(a * 32.0 - uTime * 0.2)) * smoothstep(0.025, 0.005, abs(r - 0.90));

          // Soft restrained jade radiance across dais surface (keeps hero gown & boots crisp!)
          float softGlow = smoothstep(0.98, 0.20, r) * 0.08;

          float lineMask = clamp(
            rOuter + rMid * 0.82 + rInner * 0.90 + octLine * 0.85 +
            trigrams * 0.95 + sCurve * 0.85 + dots * 0.72 + ticks * 0.65,
            0.0,
            1.25
          );
          float pulse = 0.86 + 0.14 * sin(uTime * 2.2 - r * 5.0);
          vec3 col = mix(uAccent, uRim, smoothstep(0.32, 0.92, r) * 0.72 + rOuter * 0.35);
          float alpha = (lineMask * 0.56 + softGlow) * pulse * (0.82 + uFlourish * 0.30);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
        }
      `,
    });
    const runeDiscGeo = new THREE.PlaneGeometry(2.12, 2.12);
    const runeDisc = new THREE.Mesh(runeDiscGeo, this.runeDiscMat);
    runeDisc.rotation.x = -Math.PI / 2;
    runeDisc.position.y = 0.032;
    runeDisc.renderOrder = 3;
    this.pedestalSpinGroup.add(runeDisc);

    // Soft Radial Contact Ambient-Occlusion Shadow Disc right under hero feet (y = 0.025)
    // Grounds boots/hems with physical weight on the luminous jade dais without interfering with Bagua runes!
    const contactAoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          // Broad soft torso/hem AO + subtle dual-stance foot contact lobes
          float bodyAo = exp(-r * r * 3.8) * 0.34;
          float footL = exp(-dot(vUv - vec2(-0.22, -0.04), vUv - vec2(-0.22, -0.04)) * 18.0) * 0.24;
          float footR = exp(-dot(vUv - vec2(0.22, 0.06), vUv - vec2(0.22, 0.06)) * 18.0) * 0.24;
          float edgeFade = smoothstep(1.0, 0.65, r);
          float alpha = clamp((bodyAo + footL + footR) * edgeFade, 0.0, 0.54);
          gl_FragColor = vec4(0.035, 0.075, 0.105, alpha);
        }
      `,
    });
    const contactAoGeo = new THREE.PlaneGeometry(1.36, 1.36);
    const contactAoDisc = new THREE.Mesh(contactAoGeo, contactAoMat);
    contactAoDisc.rotation.x = -Math.PI / 2;
    contactAoDisc.position.y = 0.025;
    contactAoDisc.renderOrder = 2;
    this.group.add(contactAoDisc);
    this.disposables.push(contactAoMat, contactAoGeo);

    // 16 Gracefully Curved Translucent Jade-Gold Lotus Petals ringing the pedestal smoothly (zero sharp spikes!)
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.bezierCurveTo(0.16, 0.08, 0.17, 0.24, 0.0, 0.36);
    petalShape.bezierCurveTo(-0.17, 0.24, -0.16, 0.08, 0, 0);
    const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    petalGeo.translate(0, 0.0, -0.009);
    this.lotusPetalMat = new THREE.MeshStandardMaterial({
      color: '#c8ebe4',
      emissive: this.accentColor.clone(),
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.lotusOuterMat = new THREE.MeshStandardMaterial({
      color: '#e8d09e',
      emissive: this.rimColor.clone(),
      emissiveIntensity: 0.24,
      roughness: 0.32,
      metalness: 0.48,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    for (let i = 0; i < 16; i++) {
      const isOuter = i % 2 === 1;
      const a = (i / 16) * Math.PI * 2;
      const rad = isOuter ? 1.15 : 1.06;
      const petal = new THREE.Mesh(petalGeo, isOuter ? this.lotusOuterMat : this.lotusPetalMat);
      petal.scale.set(isOuter ? 1.02 : 0.88, isOuter ? 0.96 : 0.82, 1.0);
      petal.position.set(Math.sin(a) * rad, isOuter ? 0.008 : 0.022, Math.cos(a) * rad);
      petal.rotation.order = 'YXZ';
      petal.rotation.y = a;
      petal.rotation.x = isOuter ? 1.18 : 1.02;
      petal.renderOrder = 2;
      this.pedestalSpinGroup.add(petal);
    }

    this.disposables.push(this.runeDiscMat, runeDiscGeo, petalGeo, this.lotusPetalMat, this.lotusOuterMat);
    this.group.add(this.pedestalSpinGroup);

    // ─── 2. Billowing Volumetric-Feel Xianxia Cloud Sea Skirt (clean above y = 0.0 outside pedestal!) ───
    const makeCloudRingMat = (innerR: number, outerR: number, opacity: number, seed: number) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed },
          uOpacity: { value: opacity },
          uInnerR: { value: innerR },
          uOuterR: { value: outerR },
          uAccent: { value: this.accentColor.clone() },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uSeed;
          uniform float uOpacity;
          uniform float uInnerR;
          uniform float uOuterR;
          uniform vec3 uAccent;
          varying vec2 vUv;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise(p);
              p *= 2.02;
              a *= 0.5;
            }
            return v;
          }

          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;
            float radial = smoothstep(uInnerR, uInnerR + 0.22, r) * smoothstep(uOuterR, uOuterR - 0.34, r);
            if (radial < 0.005) discard;

            vec2 flowUv = vUv * 2.4 + vec2(uTime * 0.035 + uSeed, -uTime * 0.022 + uSeed * 0.7);
            float n1 = fbm(flowUv);
            float n2 = fbm(flowUv * 1.85 - vec2(uTime * 0.04, uTime * 0.025));
            float billow = smoothstep(0.32, 0.76, n1 * 0.62 + n2 * 0.38);

            // Moonlight-cyan cloud body with warm golden-peach edge tint
            vec3 coolCloud = mix(vec3(0.46, 0.76, 0.88), vec3(0.76, 0.92, 0.98), n1);
            vec3 warmPeach = vec3(0.98, 0.80, 0.62);
            vec3 col = mix(coolCloud, warmPeach, smoothstep(0.42, 0.86, n2) * 0.52);
            col = mix(col, uAccent * 0.95 + vec3(0.25), 0.14 * (1.0 - r));

            float alpha = radial * billow * uOpacity;
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

    // Upper cloud skirt layers float cleanly above y = 0.0 outside the pedestal (innerR leaves pedestal 100% crisp)
    const cloudSpecs: Array<{
      size: number;
      y: number;
      innerR: number;
      outerR: number;
      opacity: number;
      speed: number;
      seed: number;
      renderOrder: number;
    }> = [
      { size: 11.5, y: 0.055, innerR: 0.24, outerR: 0.98, opacity: 0.44, speed: 0.026, seed: 1.3, renderOrder: 2 },
      { size: 17.5, y: 0.038, innerR: 0.17, outerR: 0.98, opacity: 0.48, speed: -0.018, seed: 4.7, renderOrder: 1 },
      { size: 25.0, y: -0.68, innerR: 0.06, outerR: 0.99, opacity: 0.62, speed: 0.014, seed: 8.2, renderOrder: 0 },
      { size: 34.0, y: -1.32, innerR: 0.00, outerR: 1.00, opacity: 0.68, speed: -0.010, seed: 12.5, renderOrder: 0 },
    ];

    for (const cs of cloudSpecs) {
      const cGeo = new THREE.PlaneGeometry(cs.size, cs.size);
      const cMat = makeCloudRingMat(cs.innerR, cs.outerR, cs.opacity, cs.seed);
      const mesh = new THREE.Mesh(cGeo, cMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = cs.y;
      mesh.renderOrder = cs.renderOrder;
      this.group.add(mesh);
      this.cloudLayers.push({ mesh, mat: cMat, speed: cs.speed });
      this.disposables.push(cGeo, cMat);
    }

    // 16 slow-drifting translucent cloud puffs ringing cleanly above ground around the floating peak edge
    const puffGeo = new THREE.PlaneGeometry(3.2, 2.2);
    const puffMatCyan = new THREE.MeshBasicMaterial({
      map: cloudTex,
      color: '#d8f4fc',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const puffMatPeach = new THREE.MeshBasicMaterial({
      map: cloudTex,
      color: '#ffe6cb',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(puffGeo, puffMatCyan, puffMatPeach);

    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = 2.35 + (i % 4) * 1.1;
      const baseY = 0.08 + (i % 3) * 0.08;
      const puff = new THREE.Mesh(puffGeo, i % 3 === 0 ? puffMatPeach : puffMatCyan);
      const sc = 0.82 + (i % 4) * 0.30;
      puff.scale.set(sc, sc * 0.8, 1);
      puff.rotation.x = -Math.PI / 2 + (i % 2 === 0 ? 0.08 : -0.06);
      puff.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
      puff.renderOrder = 2;
      this.group.add(puff);
      this.cloudPuffs.push({
        mesh: puff,
        angle: ang,
        radius: rad,
        baseY,
        speed: (i % 2 === 0 ? 1 : -1) * (0.04 + (i % 3) * 0.014),
        phase: i * 0.85,
      });
    }

    // ─── 3. 6 Sculpted Xianxia Flying Spirit Swords Flanking Left & Right Like Graceful Imperial Wings ───
    // Kept strictly in a WIDE rear flanking wing arc (|offset| >= 0.54, radius 2.58..2.92) so NO sword ever
    // pokes out behind the hero's ears/head or crosses between camera & face at any 360° orbit angle!
    this.swordBladeMat = new THREE.MeshStandardMaterial({
      color: '#edf7ff',
      emissive: this.accentColor.clone(),
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.90,
      envMapIntensity: 1.45,
    });
    const swordHiltMat = new THREE.MeshStandardMaterial({
      color: '#202d3c',
      roughness: 0.56,
      metalness: 0.24,
      emissive: new THREE.Color('#0a1520'),
      emissiveIntensity: 0.12,
    });
    this.swordAuraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAccent: { value: this.accentColor.clone() },
        uRim: { value: this.rimColor.clone() },
        uOpacity: { value: 0.24 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAccent;
        uniform vec3 uRim;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 cuv = clamp(vUv, vec2(0.0), vec2(1.0));
          float dx = abs(cuv.x - 0.5) * 2.0;
          float widthEnv = smoothstep(0.0, 0.14, cuv.y) * smoothstep(1.0, 0.30, cuv.y);
          float radial = pow(max(1e-4, 1.0 - dx / max(0.18, widthEnv)), 2.2);
          float vFade = smoothstep(0.0, 0.16, cuv.y) * smoothstep(1.0, 0.72, cuv.y);
          float shimmer = 0.78 + 0.22 * sin(cuv.y * 14.0 - uTime * 3.8);
          vec3 col = mix(uAccent, uRim, smoothstep(0.15, 0.85, cuv.y) * 0.45);
          float alpha = radial * vFade * shimmer * uOpacity;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    // Sculpted beveled double-edged Xianxia Jian blade (diamond-bevel taper with sharp fuller ridge!)
    const swordBladeGeo = (() => {
      const slices: Array<{ y: number; w: number; t: number }> = [
        { y: -0.22, w: 0.040, t: 0.015 },
        { y: 0.10, w: 0.036, t: 0.014 },
        { y: 0.36, w: 0.028, t: 0.011 },
        { y: 0.52, w: 0.018, t: 0.008 },
      ];
      const positions: number[] = [];
      const pushTri = (a: number[], b: number[], c: number[]) => {
        positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      };
      const ring = (s: { y: number; w: number; t: number }) => [
        [-s.w, s.y, 0],
        [0, s.y, s.t],
        [s.w, s.y, 0],
        [0, s.y, -s.t],
      ];
      for (let i = 0; i < slices.length - 1; i++) {
        const r0 = ring(slices[i]);
        const r1 = ring(slices[i + 1]);
        for (let e = 0; e < 4; e++) {
          const ne = (e + 1) % 4;
          pushTri(r0[e], r0[ne], r1[ne]);
          pushTri(r0[e], r1[ne], r1[e]);
        }
      }
      const topR = ring(slices[slices.length - 1]);
      const tip = [0, 0.66, 0];
      for (let e = 0; e < 4; e++) {
        pushTri(topR[e], topR[(e + 1) % 4], tip);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      return geo;
    })();

    const swordFullerGeo = new THREE.BoxGeometry(0.009, 0.48, 0.022);

    // Ornate curved golden cloud-wing crossguard (云纹剑格)
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.115, 0.026);
    guardShape.quadraticCurveTo(-0.072, -0.014, 0, -0.022);
    guardShape.quadraticCurveTo(0.072, -0.014, 0.115, 0.026);
    guardShape.quadraticCurveTo(0.068, 0.020, 0, 0.036);
    guardShape.quadraticCurveTo(-0.068, 0.020, -0.115, 0.026);
    const swordGuardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    swordGuardGeo.translate(0, 0, -0.012);

    const guardGemGeo = new THREE.OctahedronGeometry(0.019, 0);
    const swordHiltGeo = new THREE.CylinderGeometry(0.013, 0.016, 0.17, 10);
    const swordCollarGeo = new THREE.CylinderGeometry(0.021, 0.018, 0.026, 10);
    const swordPommelGeo = new THREE.OctahedronGeometry(0.024, 0);
    const swordAuraGeo = new THREE.PlaneGeometry(0.16, 0.96);
    this.disposables.push(
      this.swordBladeMat,
      swordHiltMat,
      this.swordAuraMat,
      swordBladeGeo,
      swordFullerGeo,
      swordGuardGeo,
      guardGemGeo,
      swordHiltGeo,
      swordCollarGeo,
      swordPommelGeo,
      swordAuraGeo,
    );

    // Wide framing imperial wing crescent (|offset| >= 0.56, radius 2.58..2.92 — ZERO clutter behind hero's head!)
    const fanConfigs: Array<{ offset: number; radius: number; y: number; roll: number }> = [
      { offset: -1.16, radius: 2.92, y: 1.12, roll: 0.56 },
      { offset: -0.84, radius: 2.72, y: 1.62, roll: 0.36 },
      { offset: -0.56, radius: 2.58, y: 2.08, roll: 0.18 },
      { offset: 0.56, radius: 2.58, y: 2.08, roll: -0.18 },
      { offset: 0.84, radius: 2.72, y: 1.62, roll: -0.36 },
      { offset: 1.16, radius: 2.92, y: 1.12, roll: -0.56 },
    ];

    for (let i = 0; i < fanConfigs.length; i++) {
      const cfg = fanConfigs[i];
      const pivot = new THREE.Group();
      pivot.scale.setScalar(0.76);

      const blade = new THREE.Mesh(swordBladeGeo, this.swordBladeMat);
      const fuller = new THREE.Mesh(swordFullerGeo, brushedGoldMat);
      fuller.position.y = 0.04;
      const guard = new THREE.Mesh(swordGuardGeo, brushedGoldMat);
      guard.position.y = -0.22;
      const gem = new THREE.Mesh(guardGemGeo, this.underCrystalMat);
      gem.position.set(0, -0.215, 0);
      gem.scale.set(0.9, 1.2, 0.8);
      const hilt = new THREE.Mesh(swordHiltGeo, swordHiltMat);
      hilt.position.y = -0.33;
      const collar = new THREE.Mesh(swordCollarGeo, brushedGoldMat);
      collar.position.y = -0.415;
      const pommel = new THREE.Mesh(swordPommelGeo, this.underCrystalMat);
      pommel.position.y = -0.455;
      const aura = new THREE.Mesh(swordAuraGeo, this.swordAuraMat);
      aura.position.y = 0.20;
      aura.renderOrder = 3;

      pivot.add(blade, fuller, guard, gem, hilt, collar, pommel, aura);
      this.swordArrayGroup.add(pivot);

      this.spiritSwords.push({
        pivot,
        fanOffset: cfg.offset,
        baseRadius: cfg.radius,
        baseY: cfg.y,
        bobPhase: i * 0.95,
        fanRoll: cfg.roll,
      });
    }

    // Subtle Golden-Jade Energy Rings positioned cleanly around the pedestal feet (y = 0.11..0.22m, NEVER across face!)
    this.energyRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAccent: { value: this.accentColor.clone() },
        uRim: { value: this.rimColor.clone() },
        uFlourish: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAccent;
        uniform vec3 uRim;
        uniform float uFlourish;
        varying vec2 vUv;
        void main() {
          vec2 cuv = clamp(vUv, vec2(0.0), vec2(1.0));
          float dash = 0.55 + 0.45 * sin(cuv.x * 62.8318 - uTime * 2.6);
          float pulse = 0.68 + 0.32 * sin(cuv.x * 18.8495 + uTime * 1.6);
          float edge = max(0.0, sin(cuv.y * 3.14159265));
          vec3 col = mix(uAccent, uRim, 0.5 + 0.5 * sin(cuv.x * 12.566 + uTime));
          float alpha = pow(max(1e-4, edge), 1.5) * (0.11 + 0.13 * dash * pulse) * (0.85 + uFlourish * 0.45);
          gl_FragColor = vec4(col, min(alpha, 0.24));
        }
      `,
    });
    const energyRingGeo = new THREE.TorusGeometry(1.38, 0.015, 8, 72);
    this.energyRingMesh = new THREE.Mesh(energyRingGeo, this.energyRingMat);
    this.energyRingMesh.position.y = 0.11;
    this.energyRingMesh.rotation.set(Math.PI / 2 + 0.05, 0, 0.04);
    this.energyRingMesh.renderOrder = 3;

    const energyHaloGeo = new THREE.TorusGeometry(1.54, 0.010, 6, 72);
    this.energyRingHaloMesh = new THREE.Mesh(energyHaloGeo, this.energyRingMat);
    this.energyRingHaloMesh.position.y = 0.21;
    this.energyRingHaloMesh.rotation.set(Math.PI / 2 - 0.05, 0, -0.05);
    this.energyRingHaloMesh.renderOrder = 3;

    this.swordArrayGroup.add(this.energyRingMesh, this.energyRingHaloMesh);
    this.group.add(this.swordArrayGroup);
    this.disposables.push(this.energyRingMat, energyRingGeo, energyHaloGeo);

    // ─── 4. Rising Golden-Jade Spiritual Petals / Firefly Motes (kept outside face close-up sightline) ───
    const moteCount = 64;
    const motePos = new Float32Array(moteCount * 3);
    const moteColorMix = new Float32Array(moteCount);
    const moteData = new Float32Array(moteCount * 4); // angle, radius, speed, phase
    for (let i = 0; i < moteCount; i++) {
      const a = (i / moteCount) * Math.PI * 2 + ((i * 7) % 13) * 0.21;
      const r = 1.28 + ((i * 19) % 23) / 23 * 1.75;
      const y = 0.08 + ((i * 11) % 31) / 31 * 3.0;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = y;
      motePos[i * 3 + 2] = Math.sin(a) * r;
      moteColorMix[i] = i % 3 === 0 ? 1.0 : 0.0;
      moteData[i * 4] = a;
      moteData[i * 4 + 1] = r;
      moteData[i * 4 + 2] = 0.26 + (i % 5) * 0.10;
      moteData[i * 4 + 3] = i * 0.73;
    }
    this.moteData = moteData;

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('aTint', new THREE.BufferAttribute(moteColorMix, 1));
    this.moteMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: orbTex },
        uTime: { value: 0 },
        uAccent: { value: this.accentColor.clone() },
        uRim: { value: this.rimColor.clone() },
        uFlourish: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aTint;
        uniform float uTime;
        uniform float uFlourish;
        varying float vTint;
        varying float vAlpha;
        void main() {
          vTint = aTint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.6, -mv.z);
          float hFade = smoothstep(0.04, 0.40, position.y) * smoothstep(3.08, 2.15, position.y);
          float twinkle = 0.66 + 0.34 * sin(uTime * 3.0 + position.x * 4.0 + position.z * 3.0);
          vAlpha = hFade * twinkle * smoothstep(1.35, 2.65, dist) * (0.62 + uFlourish * 0.28);
          gl_PointSize = clamp((118.0 + uFlourish * 28.0) / dist, 2.5, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uAccent;
        uniform vec3 uRim;
        varying float vTint;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          if (t.a * vAlpha < 0.03) discard;
          vec3 col = mix(uAccent, uRim, vTint);
          gl_FragColor = vec4(t.rgb * col * 1.1, t.a * vAlpha);
        }
      `,
    });
    this.motePoints = new THREE.Points(moteGeo, this.moteMat);
    this.motePoints.frustumCulled = false;
    this.group.add(this.motePoints);
    this.disposables.push(moteGeo, this.moteMat);

    // ─── 5. Distant Misty Mountain Ring Halo & Glowing Cloud-Sea Abyss (for top-down pitch +0.85 rad!) ───
    this.cloudAbyssMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAccent: { value: this.accentColor.clone() },
        uRim: { value: this.rimColor.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAccent;
        uniform vec3 uRim;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float a = atan(vUv.y, vUv.x);
          float swirl = noise(vUv * 4.5 + vec2(uTime * 0.025, -uTime * 0.018));
          float ring = smoothstep(0.98, 0.25, r);
          vec3 abyssBase = mix(vec3(0.12, 0.26, 0.36), vec3(0.26, 0.48, 0.58), swirl);
          float goldenRing = smoothstep(0.22, 0.68, r) * smoothstep(0.96, 0.62, r);
          vec3 col = mix(abyssBase, vec3(0.78, 0.68, 0.52), goldenRing * 0.38 * (0.65 + 0.35 * sin(a * 3.0 + uTime * 0.15)));
          col += uAccent * (1.0 - smoothstep(0.0, 0.42, r)) * 0.20;
          gl_FragColor = vec4(col, ring * 0.78);
        }
      `,
    });
    const abyssGeo = new THREE.PlaneGeometry(88, 88);
    const abyssDisc = new THREE.Mesh(abyssGeo, this.cloudAbyssMat);
    abyssDisc.rotation.x = -Math.PI / 2;
    abyssDisc.position.y = -3.4;
    this.group.add(abyssDisc);

    // Subtle distant misty mountain silhouette ring far below horizon (r = 24..30m, y = -2.8)
    const haloPeakMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uRim: { value: this.rimColor.clone() },
      },
      vertexShader: /* glsl */ `
        varying float vH;
        void main() {
          vH = clamp((position.y + 3.2) / 6.4, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRim;
        varying float vH;
        void main() {
          vec3 base = vec3(0.18, 0.35, 0.45);
          vec3 crest = mix(vec3(0.48, 0.74, 0.84), uRim, 0.35);
          vec3 col = mix(base, crest, smoothstep(0.2, 0.95, vH));
          float alpha = smoothstep(0.0, 0.35, vH) * (1.0 - smoothstep(0.75, 1.0, vH) * 0.2) * 0.44;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const haloPeakGeo = new THREE.ConeGeometry(4.2, 6.4, 7, 1, true);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const dist = 24 + (i % 3) * 3.8;
      const m = new THREE.Mesh(haloPeakGeo, haloPeakMat);
      m.position.set(Math.cos(a) * dist, -3.1 + (i % 3) * 0.35, Math.sin(a) * dist);
      m.scale.set(1.0 + (i % 3) * 0.25, 0.72 + (i % 4) * 0.16, 1.0);
      m.rotation.y = a;
      this.group.add(m);
    }
    this.disposables.push(this.cloudAbyssMat, abyssGeo, haloPeakMat, haloPeakGeo);

    // ─── 6. Orbit-Synced Flattering Portrait Beauty Lighting Trio (Active ONLY on Lobby / 360° Showcase) ───
    // Kept restrained (low intensity + quadratic decay) to sculpt delicate nose/cheek contours,
    // ignite sparkling eye/lip catchlights on HD_Face roughnessMap, and carve hair rim without washing fair skin!
    this.portraitCatchlight = new THREE.PointLight('#fff6ec', 0.42, 3.6, 2.0);
    this.portraitCatchlight.position.set(0.60, 1.98, 1.35);
    this.portraitChinFill = new THREE.PointLight('#ffdcc4', 0.36, 3.0, 2.0);
    this.portraitChinFill.position.set(-0.48, 1.08, 1.24);
    this.portraitHairRim = new THREE.PointLight('#d8f4ff', 0.56, 3.8, 2.0);
    this.portraitHairRim.position.set(-0.24, 2.08, -1.32);
    this.group.add(this.portraitCatchlight, this.portraitChinFill, this.portraitHairRim);
    this.disposables.push(this.portraitCatchlight, this.portraitChinFill, this.portraitHairRim);
  }

  setTheme(accentHex: string, rimHex?: string): void {
    this.accentColor.set(accentHex || '#5ef0d6');
    if (rimHex) {
      this.rimColor.set(rimHex);
    } else {
      this.rimColor.set('#f2c872').lerp(this.accentColor, 0.22);
    }
    this.portraitHairRim.color.set('#e8f6ff').lerp(this.accentColor, 0.26);

    (this.runeDiscMat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    (this.runeDiscMat.uniforms.uRim.value as THREE.Color).copy(this.rimColor);
    this.lotusPetalMat.emissive.copy(this.accentColor);
    this.lotusOuterMat.emissive.copy(this.rimColor);
    this.underCrystalMat.emissive.copy(this.accentColor);
    this.swordBladeMat.emissive.copy(this.accentColor);
    (this.swordAuraMat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    (this.swordAuraMat.uniforms.uRim.value as THREE.Color).copy(this.rimColor);
    (this.energyRingMat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    (this.energyRingMat.uniforms.uRim.value as THREE.Color).copy(this.rimColor);
    (this.moteMat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    (this.moteMat.uniforms.uRim.value as THREE.Color).copy(this.rimColor);
    (this.cloudAbyssMat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    (this.cloudAbyssMat.uniforms.uRim.value as THREE.Color).copy(this.rimColor);
    for (const cl of this.cloudLayers) {
      (cl.mat.uniforms.uAccent.value as THREE.Color).copy(this.accentColor);
    }
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  update(
    dt: number,
    elapsed: number,
    heroPos: THREE.Vector3,
    orbitYaw: number,
    flourishActive: boolean,
  ): void {
    this.group.position.copy(heroPos);
    if (!this.group.visible) return;

    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    const targetFlourish = flourishActive ? 1.0 : 0.0;
    this.flourishMix += (targetFlourish - this.flourishMix) * Math.min(1, clampedDt * 5.5);

    // 1. Pedestal Bagua disc & lotus gentle rotation
    this.pedestalSpinGroup.rotation.y += clampedDt * (0.24 + this.flourishMix * 1.15);
    this.runeDiscMat.uniforms.uTime.value = elapsed;
    this.runeDiscMat.uniforms.uFlourish.value = this.flourishMix;
    this.lotusPetalMat.emissiveIntensity = 0.26 + 0.08 * Math.sin(elapsed * 2.1) + this.flourishMix * 0.24;
    this.lotusOuterMat.emissiveIntensity = 0.22 + 0.07 * Math.cos(elapsed * 1.8) + this.flourishMix * 0.20;

    // 2. Layered cloud sea skirt & drifting puffs
    for (const cl of this.cloudLayers) {
      cl.mat.uniforms.uTime.value = elapsed;
      cl.mesh.rotation.z += clampedDt * cl.speed;
    }
    this.cloudAbyssMat.uniforms.uTime.value = elapsed;

    for (const puff of this.cloudPuffs) {
      const a = puff.angle + elapsed * puff.speed;
      puff.mesh.position.set(
        Math.cos(a) * puff.radius,
        puff.baseY + Math.sin(elapsed * 0.75 + puff.phase) * 0.04,
        Math.sin(a) * puff.radius,
      );
      puff.mesh.rotation.z = -a * 0.5 + orbitYaw * 0.08;
    }

    // 3. 6 Spirit Swords held strictly in a graceful REAR FAN ARC BEHIND the hero relative to orbitYaw
    // Camera lies toward (+sin(orbitYaw), +cos(orbitYaw)); rear center is orbitYaw + PI.
    const catchAng = orbitYaw + 0.42;
    this.portraitCatchlight.position.set(Math.sin(catchAng) * 1.48, 1.98, Math.cos(catchAng) * 1.48);
    const chinAng = orbitYaw - 0.38;
    this.portraitChinFill.position.set(Math.sin(chinAng) * 1.32, 1.08, Math.cos(chinAng) * 1.32);
    const rimAng = orbitYaw + Math.PI + 0.18;
    this.portraitHairRim.position.set(Math.sin(rimAng) * 1.35, 2.08, Math.cos(rimAng) * 1.35);

    const rearCenter = orbitYaw + Math.PI;
    const fanSpreadBoost = 1.0 + this.flourishMix * 0.08;
    for (let i = 0; i < this.spiritSwords.length; i++) {
      const sw = this.spiritSwords[i];
      const sway = Math.sin(elapsed * 1.05 + sw.bobPhase) * 0.035;
      const rawOffset = sw.fanOffset * fanSpreadBoost + sway;
      const sign = sw.fanOffset < 0 ? -1 : 1;
      const clampedOffset = sign * Math.max(0.52, Math.min(1.28, Math.abs(rawOffset)));
      const theta = rearCenter + clampedOffset;
      const rad = sw.baseRadius + Math.sin(elapsed * 1.25 + sw.bobPhase) * 0.07 + this.flourishMix * 0.16;
      const y = sw.baseY + Math.sin(elapsed * 1.6 + sw.bobPhase) * 0.09 + this.flourishMix * 0.10;

      sw.pivot.position.set(Math.sin(theta) * rad, y, Math.cos(theta) * rad);
      // Face swords cleanly toward the camera plane with symmetric imperial wing fan roll
      sw.pivot.rotation.order = 'YXZ';
      sw.pivot.rotation.set(
        0.08 + Math.sin(elapsed * 1.3 + sw.bobPhase) * 0.04,
        orbitYaw,
        sw.fanRoll * (1.0 + this.flourishMix * 0.14),
      );
    }

    this.energyRingMat.uniforms.uTime.value = elapsed;
    this.energyRingMat.uniforms.uFlourish.value = this.flourishMix;
    this.energyRingMesh.rotation.z = elapsed * (0.28 + this.flourishMix * 0.55);
    this.energyRingHaloMesh.rotation.z = -elapsed * (0.22 + this.flourishMix * 0.45);
    this.swordBladeMat.emissiveIntensity = 0.22 + this.flourishMix * 0.26;
    this.swordAuraMat.uniforms.uTime.value = elapsed;
    this.swordAuraMat.uniforms.uOpacity.value = 0.20 + this.flourishMix * 0.12;

    // 4. Rising Golden-Jade Spiritual Petals / Firefly Motes
    this.moteMat.uniforms.uTime.value = elapsed;
    this.moteMat.uniforms.uFlourish.value = this.flourishMix;
    const posAttr = this.motePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const riseBoost = 1.0 + this.flourishMix * 1.35;
    for (let i = 0; i < arr.length / 3; i++) {
      const baseA = this.moteData[i * 4];
      const baseR = this.moteData[i * 4 + 1];
      const speed = this.moteData[i * 4 + 2];
      const phase = this.moteData[i * 4 + 3];

      let y = arr[i * 3 + 1] + speed * riseBoost * clampedDt;
      if (y > 3.08) y -= 3.0;

      const spiralA = baseA + elapsed * (0.20 + this.flourishMix * 0.22) + y * 0.30;
      const r = baseR + Math.sin(elapsed * 1.4 + phase) * 0.12;
      arr[i * 3] = Math.cos(spiralA) * r;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(spiralA) * r;
    }
    posAttr.needsUpdate = true;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
