import * as THREE from 'three';
import { clamp } from '../utils/math';

export type AnimeFaceStyle =
  | 'hero'
  | 'ally'
  | 'female_linger'
  | 'female_yueru'
  | 'elder_warm'
  | 'elder'
  | 'vanguard'
  | 'elite'
  | 'boss';

export interface AnimeHeadOptions {
  variant?: 'hero' | 'female' | 'boss';
  jawStrength?: number;
  browDepth?: number;
}

/**
 * Core mathematical surface evaluator for the stylized 3D Donghua / Anime head
 * (Genshin Impact Xiao/Zhongli & Honor of Kings Li Bai aesthetic).
 * Balanced compact vertical ratio (~1.13 height:width), fuller smooth cranium,
 * slender cheeks, crisp heroic V-line jawline & tapered chin, delicate sculpted anime nose,
 * and refined subtle side-profile lips.
 */
export function evalAnimeHeadSurface(
  vx: number,
  vy: number,
  vz: number,
  options?: AnimeHeadOptions,
): THREE.Vector3 {
  const isBoss = options?.variant === 'boss';
  const isFemale = options?.variant === 'female';
  const jawStrength = options?.jawStrength ?? (isBoss ? 1.18 : isFemale ? 0.72 : 1.0);
  const browDepth = options?.browDepth ?? (isBoss ? 1.24 : isFemale ? 0.56 : 0.90);

  // 1. Balanced compact 3D Donghua anime cranium (softer fuller sweetheart oval for female heroines!)
  let x = vx * (isBoss ? 0.095 : isFemale ? 0.094 : 0.095);
  let y = vy * (isBoss ? 0.110 : isFemale ? 0.100 : 0.104);
  let z = vz * (isBoss ? 0.100 : isFemale ? 0.095 : 0.098);

  // Full smooth upper cranium dome for lush anime hair volume
  if (vy > 0.18) {
    const crownT = clamp((vy - 0.18) / 0.82, 0, 1);
    const domeLift = Math.sin(crownT * Math.PI * 0.5);
    x *= 1.0 + domeLift * (isFemale ? 0.048 : 0.042);
    z *= 1.0 + domeLift * 0.034;
  }

  // Rounded natural occipital back skull (vz < 0)
  if (vz < 0) {
    z *= 1.09;
    if (vy > -0.14) y += 0.005 * (-vz);
  }

  // Smooth clean temples (zero harsh indents)
  if (vy > 0.08 && vy < 0.56 && Math.abs(vx) > 0.64) {
    const tMask =
      Math.exp(-Math.pow((vy - 0.30) / 0.22, 2)) * clamp((Math.abs(vx) - 0.64) / 0.36, 0, 1);
    x *= 1.0 - tMask * (isFemale ? 0.018 : 0.026);
  }

  // 2. Graceful Sweetheart V-Jawline (soft rounded cheeks for females, crisp heroic V-jaw for males)
  if (vy < -0.16) {
    const jawT = clamp((-vy - 0.16) / 0.84, 0, 1);
    const frontFactor = clamp(vz * 0.52 + 0.48, 0, 1);
    const vTaper = Math.pow(jawT, isFemale ? 1.26 : 1.16) * (isBoss ? 0.36 : isFemale ? 0.37 : 0.43) * (0.50 + 0.50 * frontFactor);
    x *= 1.0 - vTaper;

    // Subtle handsome anime jaw corner ONLY for males/bosses (females stay silky-smooth cheek-to-chin!)
    const gonial =
      Math.exp(-Math.pow((Math.abs(vx) - 0.66) / 0.22, 2)) *
      Math.exp(-Math.pow((vy + 0.52) / 0.18, 2));
    x += Math.sign(vx) * gonial * (isFemale ? 0.0008 : 0.0040) * jawStrength;

    // Delicate compact sculpted anime chin
    if (vz > 0.10) {
      const chin =
        Math.exp(-Math.pow(vx / (isBoss ? 0.30 : isFemale ? 0.26 : 0.24), 2)) *
        Math.exp(-Math.pow((vy + 0.86) / 0.18, 2));
      z += chin * (isBoss ? 0.0115 : isFemale ? 0.0076 : 0.0098) * jawStrength;
      y += (1 - chin) * (isFemale ? 0.0014 : 0.002) * jawT;
    }

    // Crisp sub-chin jaw underside tuck so 3/4 & side profile jawline reads refined
    if (vz < 0.28 && vy < -0.58) {
      const underT = clamp((-vy - 0.58) / 0.42, 0, 1) * clamp((0.28 - vz) / 0.68, 0, 1);
      y += underT * 0.012;
    }
  }

  // 3. Clean Stylized Donghua Front Face (vz > 0.05) — landmarks calibrated cleanly to eyeVy = -0.108 (female) / -0.094 (male)
  if (vz > 0.05) {
    const fMask = clamp((vz - 0.05) / 0.45, 0, 1);
    const eyeMidVy = isFemale ? -0.108 : -0.094;

    // Gently flattened front eye-plane so anime eyes read large, soulful, and distortion-free in front & 3/4 view
    const eyePlane =
      Math.exp(-Math.pow(vx / 0.68, 2)) *
      Math.exp(-Math.pow((vy - eyeMidVy) / 0.26, 2));
    z -= eyePlane * (isFemale ? 0.0042 : 0.0036) * fMask;

    // Subtle smooth brow plane above eyes
    const browArch =
      Math.exp(-Math.pow((vy - 0.10) / 0.095, 2)) *
      Math.exp(-Math.pow(vx / 0.60, 2));
    z += browArch * (isBoss ? 0.0072 : isFemale ? 0.0022 : 0.0032) * browDepth * fMask;

    // Shallow smooth anime eye-bed recess aligned cleanly at eyeMidVy
    const sockL =
      Math.exp(-Math.pow((vx + 0.376) / 0.20, 2)) *
      Math.exp(-Math.pow((vy - eyeMidVy) / 0.115, 2));
    const sockR =
      Math.exp(-Math.pow((vx - 0.376) / 0.20, 2)) *
      Math.exp(-Math.pow((vy - eyeMidVy) / 0.115, 2));
    z -= (isFemale ? 0.0026 : 0.0032) * (sockL + sockR) * fMask;

    // Soft youthful anime apple-cheek fullness below outer eyes
    const cheekL =
      Math.exp(-Math.pow((vx + 0.47) / 0.25, 2)) *
      Math.exp(-Math.pow((vy + 0.30) / 0.19, 2));
    const cheekR =
      Math.exp(-Math.pow((vx - 0.47) / 0.25, 2)) *
      Math.exp(-Math.pow((vy + 0.30) / 0.19, 2));
    z += (isFemale ? 0.0058 : 0.0046) * (cheekL + cheekR) * fMask;

    // Delicate petite anime nose bridge for females (zero heavy protruding snout!), crisp nose for males
    const noseWidth = isBoss ? 0.076 : isFemale ? 0.052 : 0.060;
    const noseProfile = Math.exp(-Math.pow(vx / noseWidth, 2));
    const noseT = clamp((-0.05 - vy) / 0.31, 0, 1);
    const noseBridge = vy > -0.36 && vy < -0.05 ? Math.pow(Math.sin(noseT * Math.PI * 0.85), 1.05) : 0;
    const noseTip =
      Math.exp(-Math.pow(vx / (isBoss ? 0.080 : isFemale ? 0.054 : 0.064), 2)) *
      Math.exp(-Math.pow((vy + 0.345) / 0.060, 2));
    const underNose =
      Math.exp(-Math.pow(vx / 0.084, 2)) *
      Math.exp(-Math.pow((vy + 0.435) / 0.044, 2));
    z +=
      (noseProfile * noseBridge * (isBoss ? 0.0115 : isFemale ? 0.0068 : 0.0094) +
        noseTip * (isBoss ? 0.0160 : isFemale ? 0.0108 : 0.0140) -
        underNose * (isFemale ? 0.0020 : 0.0026)) *
      fMask;

    // Soft delicate sculpted upper/lower lip silhouette for charming 3/4 & side profile (mouth at vy = -0.58)
    const mouthW = Math.exp(-Math.pow(vx / (isFemale ? 0.175 : 0.185), 2));
    const upperLip = mouthW * Math.exp(-Math.pow((vy + 0.555) / 0.036, 2));
    const lowerLip = mouthW * Math.exp(-Math.pow((vy + 0.620) / 0.040, 2));
    const chinHollow = mouthW * Math.exp(-Math.pow((vy + 0.715) / 0.048, 2));
    z += (upperLip * 0.0034 + lowerLip * 0.0034 - chinHollow * 0.0024) * fMask;
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * Stylized 3D Donghua / Anime head mesh (64x48) with compact heroic proportions,
 * clean V-line jawline, refined small sculpted nose, and seamless front-projected UVs.
 */
export function createAnimeHeadGeometry(options?: AnimeHeadOptions): THREE.BufferGeometry {
  const segU = 64;
  const segV = 48;
  const geo = new THREE.SphereGeometry(1.0, segU, segV);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const p = evalAnimeHeadSurface(vx, vy, vz, options);
    pos.setXYZ(i, p.x, p.y, p.z);

    if (vz >= 0.02) {
      const u = clamp(0.5 + p.x / 0.200, 0.04, 0.96);
      const v = clamp(0.52 + p.y / 0.224, 0.04, 0.96);
      uv.setXY(i, u, v);
    } else {
      // Uniform pure base skin edge so back skull, temples, jaw, ears & neck blend with zero seam
      uv.setXY(i, 0.03, 0.50);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a 100% SEALED 3D anime hair cap geometry conforming directly to evalAnimeHeadSurface:
 * - Covers ALL of the back cranium & behind both ears smoothly down to the nape (vy = -0.84 — ZERO white bald patches in side/3/4/back view!)
 * - Sweeps smoothly down temples & sideburns in front of both ears (vy = -0.38)
 * - Clean natural forehead hairline at vy = +0.30 seamlessly joined into lush layered bangs!
 */
export function createAnimeHairCapGeometry(options?: {
  variant?: 'hero' | 'female' | 'boss';
  volumeLift?: number;
}): THREE.BufferGeometry {
  const headOpts: AnimeHeadOptions = { variant: options?.variant ?? 'hero' };
  const volLift = options?.volumeLift ?? 0.013;
  const segU = 60;
  const segV = 36;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const tv = iv / segV; // 0 = crown top pole, 1 = hairline outer rim
    for (let iu = 0; iu <= segU; iu++) {
      const tu = iu / segU;
      const phi = tu * Math.PI * 2; // 0 = front (+Z), PI/2 = left (+X), PI = back (-Z)
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      // Smooth piecewise hairline elevation rimVy around all 360°:
      // - Front face opening (cosP > 0.45): natural forehead hairline around vy = +0.28..+0.32
      // - Temple & sideburn zone (cosP in [0.05..0.45]): drops smoothly from +0.28 down to -0.44 right beside the ear!
      // - Behind ears & entire back skull (cosP <= 0.05): wraps ALL THE WAY down to nape vy = -0.84! ZERO bald scalp!
      let rimVy: number;
      if (cosP >= 0.48) {
        const ft = clamp((cosP - 0.48) / 0.52, 0, 1);
        const centerPeak = Math.pow(ft, 3.0) * 0.055;
        rimVy = THREE.MathUtils.lerp(0.18, 0.30, ft) - centerPeak;
      } else if (cosP >= 0.06) {
        const st = (cosP - 0.06) / 0.42; // 0 at ear, 1 at outer forehead
        const smoothS = st * st * (3 - 2 * st);
        rimVy = THREE.MathUtils.lerp(-0.52, 0.18, smoothS);
      } else {
        const bt = clamp((0.06 - cosP) / 0.48, 0, 1); // 0 right behind ear, 1 across full back nape
        const smoothB = bt * bt * (3 - 2 * bt);
        rimVy = THREE.MathUtils.lerp(-0.52, -0.84, smoothB);
      }

      const minTheta = 0.02;
      const maxTheta = Math.acos(clamp(rimVy, -0.92, 0.65));
      const theta = THREE.MathUtils.lerp(minTheta, maxTheta, tv);

      const vy = Math.cos(theta);
      const sinT = Math.sin(theta);
      const vx = sinT * sinP;
      const vz = sinT * cosP;

      const p = evalAnimeHeadSurface(vx, vy, vz, headOpts);

      // Lush anime hair crown & occiput volume, tucking smoothly into forehead hairline & nape (ZERO helmet visor lip!)
      const backWeight = clamp(-cosP * 0.5 + 0.5, 0, 1);
      const frontRimTuck = clamp((cosP - 0.25) / 0.75, 0, 1) * clamp((tv - 0.55) / 0.45, 0, 1);
      const edgeTuck = (tv > 0.85 ? THREE.MathUtils.lerp(1.0, 0.36, (tv - 0.85) / 0.15) : 1.0) * (1.0 - frontRimTuck * 0.52);
      const crownFull = 0.82 + 0.44 * Math.sin(tv * Math.PI * 0.82) + backWeight * 0.38 * tv;
      const flowRib = Math.sin(phi * 16.0 + tv * 2.2) * 0.0014 * Math.sin(tv * Math.PI);
      const offset = volLift * crownFull * edgeTuck + flowRib;

      const nLen = Math.max(1e-4, Math.hypot(vx, vy, vz));
      const nx = vx / nLen;
      const ny = vy / nLen;
      const nz = vz / nLen;

      positions.push(
        p.x + nx * offset,
        p.y + ny * offset + (vy > 0.15 ? 0.0045 * (1 - tv * 0.5) : 0),
        p.z + nz * offset,
      );
      uvs.push(tu * 2.0, tv);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface AnimeEyeRigGeometries {
  center: THREE.Vector3;
  sclera: THREE.BufferGeometry;
  iris: THREE.BufferGeometry;
  cornea: THREE.BufferGeometry;
  upperLash: THREE.BufferGeometry;
  lowerLash: THREE.BufferGeometry;
  eyelidFold: THREE.BufferGeometry;
  brow: THREE.BufferGeometry;
}

/**
 * Generates surface-conformal 3D sculpted Donghua anime eyes & heroic sword eyebrows
 * positioned at the classic anime facial midpoint (eyeVy = -0.090, ~47% from chin to crown):
 * - Sleek ~1.45:1 almond 丹凤剑目 shape (wider horizontally, heroic poised gaze — NEVER startled!)
 * - Top ~24% of the jewel iris tucks cleanly under a bold dark upper lash/eyelid curve!
 * - Conformal to evalAnimeHeadSurface so zero floating/clipping occurs at any 360° view.
 */
export function createAnimeEyeGeometrySet(
  side: -1 | 1,
  options?: {
    variant?: 'hero' | 'female' | 'boss';
    fierce?: boolean;
  },
): AnimeEyeRigGeometries {
  const headOpts: AnimeHeadOptions = { variant: options?.variant ?? 'hero' };
  const isFemale = options?.variant === 'female';
  const fierce = options?.fierce ?? options?.variant === 'boss';

  // Classic Donghua midpoint placement (~45% up from chin to crown for soulful maiden beauty, ~47% for handsome swordsman)
  const eyeVx0 = side * (fierce ? 0.382 : isFemale ? 0.376 : 0.374);
  const eyeVy0 = fierce ? -0.070 : isFemale ? -0.108 : -0.094;
  const eyeVz0 = Math.sqrt(Math.max(0.05, 1 - eyeVx0 * eyeVx0 - eyeVy0 * eyeVy0));
  const center = evalAnimeHeadSurface(eyeVx0, eyeVy0, eyeVz0, headOpts);

  const rxNorm = isFemale ? 0.094 : 0.095;
  const ryNorm = isFemale ? 0.100 : 0.104;
  const rzNorm = isFemale ? 0.095 : 0.098;
  const projectHead = (vx: number, vy: number, lift: number, relativeToCenter: boolean): THREE.Vector3 => {
    const vz = Math.sqrt(Math.max(0.06, 1 - vx * vx - vy * vy));
    const p = evalAnimeHeadSurface(vx, vy, vz, headOpts);
    const nx = vx / rxNorm;
    const ny = vy / ryNorm;
    const nz = vz / rzNorm;
    const nl = Math.max(1e-4, Math.hypot(nx, ny, nz));
    p.x += (nx / nl) * lift;
    p.y += (ny / nl) * lift;
    p.z += (nz / nl) * lift;
    if (relativeToCenter) p.sub(center);
    return p;
  };

  // Large soulful luminous doe-almond eyes for female heroines, crisp handsome 丹凤剑目 for swordsmen!
  const halfW = fierce ? 0.186 : isFemale ? 0.248 : 0.220;
  const halfH = fierce ? 0.080 : isFemale ? 0.150 : 0.112;
  const tilt = fierce ? 0.026 : isFemale ? 0.016 : 0.022;

  const sampleUpperEdge = (u: number): [number, number] => {
    const s = (u - 0.5) * 2.0;
    const vx = eyeVx0 + side * s * halfW;
    // Full open graceful upper lid arch for luminous expressive Donghua eyes
    const arch = Math.pow(Math.sin(u * Math.PI), isFemale ? 0.54 : 0.60) * (isFemale ? 0.96 + 0.08 * s : 0.94 + 0.12 * s);
    const vy = eyeVy0 + arch * halfH + s * tilt;
    return [vx, vy];
  };

  const sampleLowerEdge = (u: number): [number, number] => {
    const s = (u - 0.5) * 2.0;
    const vx = eyeVx0 + side * s * halfW;
    const curve = Math.pow(Math.sin(u * Math.PI), isFemale ? 0.78 : 0.86);
    const vy = eyeVy0 - curve * halfH * (fierce ? 0.66 : isFemale ? 0.78 : 0.72) + s * (tilt * 0.68);
    return [vx, vy];
  };

  const buildAlmondPatch = (
    segU: number,
    segV: number,
    liftBase: number,
    domeLift: number,
    relative: boolean,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const [ux, uy] = sampleUpperEdge(u);
        const [lx, ly] = sampleLowerEdge(u);
        const vx = THREE.MathUtils.lerp(lx, ux, v);
        const vy = THREE.MathUtils.lerp(ly, uy, v);
        const bulge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * domeLift;
        const p = projectHead(vx, vy, liftBase + bulge, relative);
        positions.push(p.x, p.y, p.z);
        uvs.push(side > 0 ? u : 1 - u, v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (side > 0) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // 1. Curved Pearl-Ivory Sclera Backing (recessed cleanly behind iris so iris NEVER z-fights or gets clipped!)
  const sclera = buildAlmondPatch(18, 10, 0.0009, 0.0005, true);

  // 2. Large Sparkling 3D Anime Iris Disc — sitting cleanly (+1.7mm) in front of sclera, tucked under upper lash!
  const buildIrisPatch = (liftBase: number, domeLift: number, radiusScale = 1.0): THREE.BufferGeometry => {
    const segU = 16;
    const segV = 16;
    const irisRx = (fierce ? 0.104 : isFemale ? 0.150 : 0.128) * radiusScale;
    const irisRy = (fierce ? 0.098 : isFemale ? 0.154 : 0.126) * radiusScale;
    const irisCx = eyeVx0 - side * (isFemale ? 0.005 : 0.007);
    const irisCy = eyeVy0 + (fierce ? 0.008 : isFemale ? 0.006 : 0.010);

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const ny = (v - 0.5) * 2.0;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const nx = (u - 0.5) * 2.0;
        const r2 = nx * nx + ny * ny;
        const dome = Math.max(0, 1 - r2) * domeLift;
        const vx = irisCx + nx * irisRx;
        const uEye = clamp(((vx - eyeVx0) * side) / (halfW * 2) + 0.5, 0.04, 0.96);
        const [, upperVy] = sampleUpperEdge(uEye);
        const [, lowerVy] = sampleLowerEdge(uEye);
        const rawVy = irisCy + ny * irisRy;
        const vy = clamp(rawVy, lowerVy + 0.002, upperVy + 0.002);
        const p = projectHead(vx, vy, liftBase + dome, true);
        positions.push(p.x, p.y, p.z);
        uvs.push(u, v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const iris = buildIrisPatch(0.0026, 0.0014, 1.0);
  const cornea = buildIrisPatch(0.0041, 0.0016, 1.02);

  const buildCurvedRibbon3D = (
    points: Array<{ vx: number; vy: number; halfThickVy: number; lift: number; depth: number }>,
    relative: boolean,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      const u = i / Math.max(1, points.length - 1);
      const pBotBack = projectHead(pt.vx, pt.vy - pt.halfThickVy, pt.lift - 0.0005, relative);
      const pBotFront = projectHead(pt.vx, pt.vy - pt.halfThickVy * 0.85, pt.lift + pt.depth, relative);
      const pTopFront = projectHead(pt.vx, pt.vy + pt.halfThickVy * 0.85, pt.lift + pt.depth, relative);
      const pTopBack = projectHead(pt.vx, pt.vy + pt.halfThickVy, pt.lift - 0.0005, relative);
      const ring = [pBotBack, pBotFront, pTopFront, pTopBack];
      for (let k = 0; k < 4; k++) {
        positions.push(ring[k].x, ring[k].y, ring[k].z);
        uvs.push(u, k / 3);
      }
    }
    for (let i = 0; i < points.length - 1; i++) {
      const o0 = i * 4;
      const o1 = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        if (side > 0) {
          indices.push(o0 + k, o1 + k, o0 + kn, o0 + kn, o1 + k, o1 + kn);
        } else {
          indices.push(o0 + k, o0 + kn, o1 + k, o0 + kn, o1 + kn, o1 + k);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // 3. Silky Refined Curved Winged Upper Eyelash (NEVER a chunky black bar occluding the jewel iris!)
  const upperLashPts: Array<{ vx: number; vy: number; halfThickVy: number; lift: number; depth: number }> = [];
  const lashSegs = 18;
  for (let i = 0; i <= lashSegs; i++) {
    const rawU = i / lashSegs;
    const u = rawU * (isFemale ? 1.15 : 1.12);
    let vx: number;
    let vy: number;
    if (u <= 1.0) {
      [vx, vy] = sampleUpperEdge(u);
    } else {
      const [ox, oy] = sampleUpperEdge(1.0);
      const wingT = (u - 1.0) / (isFemale ? 0.15 : 0.12);
      vx = ox + side * wingT * (isFemale ? 0.044 : 0.036);
      vy = oy + wingT * (fierce ? 0.026 : isFemale ? 0.024 : 0.020);
    }
    const peakThick = fierce ? 0.022 : isFemale ? 0.0195 : 0.0190;
    const midThick = fierce ? 0.017 : isFemale ? 0.0155 : 0.0155;
    const thickProfile =
      u < 0.16
        ? THREE.MathUtils.lerp(0.005, midThick, u / 0.16)
        : u < 0.84
          ? THREE.MathUtils.lerp(midThick, peakThick, (u - 0.16) / 0.68)
          : THREE.MathUtils.lerp(peakThick, 0.0038, (u - 0.84) / (isFemale ? 0.31 : 0.28));
    upperLashPts.push({
      vx,
      vy: vy + thickProfile * 0.45,
      halfThickVy: thickProfile,
      lift: 0.0044,
      depth: 0.0016,
    });
  }
  const upperLash = buildCurvedRibbon3D(upperLashPts, true);

  // 4. Delicate Whisper-Thin Lower Lash Framing (accenting outer lower eye softly so gaze feels bright & open)
  const lowerLashPts: Array<{ vx: number; vy: number; halfThickVy: number; lift: number; depth: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const uStart = isFemale ? 0.30 : 0.22;
    const u = THREE.MathUtils.lerp(uStart, 1.02, i / 10);
    const [vx, vy] = sampleLowerEdge(Math.min(1, u));
    const taper = Math.sin(((u - uStart) / (1.02 - uStart)) * Math.PI);
    lowerLashPts.push({
      vx: vx + (u > 1 ? side * 0.008 : 0),
      vy: vy - 0.003,
      halfThickVy: 0.0018 + taper * (isFemale ? 0.0038 : 0.0052),
      lift: 0.0028,
      depth: 0.0010,
    });
  }
  const lowerLash = buildCurvedRibbon3D(lowerLashPts, true);

  // 5. Delicate Double-Eyelid Crease Line (双眼皮)
  const foldPts: Array<{ vx: number; vy: number; halfThickVy: number; lift: number; depth: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const u = THREE.MathUtils.lerp(0.12, 0.94, i / 10);
    const [vx, vy] = sampleUpperEdge(u);
    const taper = Math.sin(((u - 0.12) / 0.82) * Math.PI);
    foldPts.push({
      vx,
      vy: vy + (isFemale ? 0.032 : 0.036) + taper * 0.005,
      halfThickVy: 0.0014 + taper * (isFemale ? 0.0024 : 0.0030),
      lift: 0.0015,
      depth: 0.0008,
    });
  }
  const eyelidFold = buildCurvedRibbon3D(foldPts, true);

  // 6. Graceful Slender Willow-Leaf Female Brows (柳叶眉) / Crisp Heroic Sword Brows (剑眉)
  const browPts: Array<{ vx: number; vy: number; halfThickVy: number; lift: number; depth: number }> = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const vx = side * THREE.MathUtils.lerp(fierce ? 0.135 : isFemale ? 0.152 : 0.146, fierce ? 0.635 : isFemale ? 0.615 : 0.620, t);
    const archVy = fierce
      ? THREE.MathUtils.lerp(0.055, 0.185, Math.pow(t, 0.86)) - (t > 0.82 ? (t - 0.82) * 0.12 : 0)
      : isFemale
        ? 0.092 + Math.sin(t * Math.PI * 0.86) * 0.046 - (t > 0.68 ? Math.pow((t - 0.68) / 0.32, 1.4) * 0.028 : 0)
        : THREE.MathUtils.lerp(0.072, 0.144, Math.pow(t, 0.86)) - (t > 0.78 ? (t - 0.78) * 0.11 : 0);
    const halfThick =
      t < 0.14
        ? THREE.MathUtils.lerp(isFemale ? 0.0048 : 0.011, fierce ? 0.024 : isFemale ? 0.0088 : 0.0165, t / 0.14)
        : t < 0.70
          ? THREE.MathUtils.lerp(
              fierce ? 0.024 : isFemale ? 0.0088 : 0.0165,
              fierce ? 0.020 : isFemale ? 0.0068 : 0.0135,
              (t - 0.14) / 0.56,
            )
          : THREE.MathUtils.lerp(fierce ? 0.020 : isFemale ? 0.0068 : 0.0135, 0.0020, (t - 0.70) / 0.30);
    browPts.push({
      vx,
      vy: archVy,
      halfThickVy: halfThick,
      lift: 0.0022,
      depth: 0.0014,
    });
  }
  const brow = buildCurvedRibbon3D(browPts, false);

  return {
    center,
    sclera,
    iris,
    cornea,
    upperLash,
    lowerLash,
    eyelidFold,
    brow,
  };
}

/**
 * High-res 1024x1024 commercial Chinese Xianxia Donghua / Genshin-inspired face CanvasTexture:
 * Calibrated rich warm porcelain-peach complexion (NEVER washes out to chalky white under 3-point studio fill!),
 * soft forehead hair-bangs shadow, warm eyeshadow + glowing tear-trough (卧蚕), diagonal rosy cheek blush (腮红),
 * refined nose-bridge highlight, glossy gradient cherry/peach lips (点绛唇), and Zhao Linger's crimson-gold lotus mark (眉心花钿)!
 */
export function createAnimeFaceTexture(style: AnimeFaceStyle): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const isFemale = style === 'female_linger' || style === 'female_yueru';

  const palettes: Record<
    AnimeFaceStyle,
    {
      base: string;
      foreheadLit: string;
      cheekBlush: string;
      cheekAlpha: number;
      eyeshadow: string;
      noseShade: string;
      mouthColor: string;
      lipTint: string;
      lipCore: string;
      jawShade: string;
    }
  > = {
    hero: {
      base: '#e4b394',
      foreheadLit: '#f6d2ba',
      cheekBlush: '#dc745e',
      cheekAlpha: 0.28,
      eyeshadow: '#be846e',
      noseShade: '#b87c60',
      mouthColor: '#9e4c44',
      lipTint: '#cf7c6e',
      lipCore: '#b65c52',
      jawShade: '#c2886c',
    },
    ally: {
      base: '#ca987c',
      foreheadLit: '#dfbaa2',
      cheekBlush: '#c86a56',
      cheekAlpha: 0.26,
      eyeshadow: '#8c5e54',
      noseShade: '#9e6850',
      mouthColor: '#8c3e3a',
      lipTint: '#be6e62',
      lipCore: '#a04c46',
      jawShade: '#a6725a',
    },
    female_linger: {
      base: '#d8a490',
      foreheadLit: '#ecc2b2',
      cheekBlush: '#dc5c76',
      cheekAlpha: 0.32,
      eyeshadow: '#cc6c78',
      noseShade: '#b4786a',
      mouthColor: '#a62c46',
      lipTint: '#e06880',
      lipCore: '#c43250',
      jawShade: '#ba8070',
    },
    female_yueru: {
      base: '#d49d84',
      foreheadLit: '#e8bc9e',
      cheekBlush: '#da5662',
      cheekAlpha: 0.30,
      eyeshadow: '#ca605c',
      noseShade: '#b0705e',
      mouthColor: '#a22438',
      lipTint: '#dc5e6c',
      lipCore: '#bc2840',
      jawShade: '#b67864',
    },
    elder_warm: {
      base: '#dca884',
      foreheadLit: '#f0c6a4',
      cheekBlush: '#c67252',
      cheekAlpha: 0.22,
      eyeshadow: '#a87458',
      noseShade: '#aa7252',
      mouthColor: '#88483c',
      lipTint: '#b86c5c',
      lipCore: '#9c5244',
      jawShade: '#b27c5c',
    },
    elder: {
      base: '#dcc0a8',
      foreheadLit: '#f0d6c2',
      cheekBlush: '#be846e',
      cheekAlpha: 0.16,
      eyeshadow: '#a27a6a',
      noseShade: '#aa7c68',
      mouthColor: '#8a5248',
      lipTint: '#b27468',
      lipCore: '#985c52',
      jawShade: '#b6907a',
    },
    vanguard: {
      base: '#d09e7e',
      foreheadLit: '#e4b698',
      cheekBlush: '#aa6248',
      cheekAlpha: 0.18,
      eyeshadow: '#8e624c',
      noseShade: '#92624a',
      mouthColor: '#7e4238',
      lipTint: '#a46050',
      lipCore: '#8a4c40',
      jawShade: '#a06e52',
    },
    elite: {
      base: '#c4a69c',
      foreheadLit: '#d8bcb2',
      cheekBlush: '#965252',
      cheekAlpha: 0.16,
      eyeshadow: '#825c58',
      noseShade: '#86625c',
      mouthColor: '#70383c',
      lipTint: '#945256',
      lipCore: '#7a3e42',
      jawShade: '#906e68',
    },
    boss: {
      base: '#c0b2be',
      foreheadLit: '#d6cad6',
      cheekBlush: '#88566a',
      cheekAlpha: 0.14,
      eyeshadow: '#7a6276',
      noseShade: '#806c7c',
      mouthColor: '#663040',
      lipTint: '#884a5c',
      lipCore: '#703648',
      jawShade: '#8a788a',
    },
  };

  const pal = palettes[style];

  // 1. Rich uniform warm porcelain-peach anime skin base (seamless with neck, ears, hands!)
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, size, size);

  // 2. Soft subtle outer-face oval contour framing so cheeks & jaw feel sculpted, NEVER flat white!
  const faceVignette = ctx.createRadialGradient(size * 0.5, size * 0.54, size * 0.18, size * 0.5, size * 0.54, size * 0.48);
  faceVignette.addColorStop(0, 'rgba(255, 255, 255, 0)');
  faceVignette.addColorStop(1, pal.jawShade);
  ctx.save();
  ctx.globalAlpha = isFemale ? 0.24 : 0.28;
  ctx.fillStyle = faceVignette;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // 3. Soft translucent bangs cast-shadow across upper forehead (classic Genshin/Donghua depth secret!)
  const bangsShadow = ctx.createLinearGradient(0, size * 0.14, 0, size * 0.42);
  bangsShadow.addColorStop(0, pal.jawShade);
  bangsShadow.addColorStop(0.55, pal.noseShade);
  bangsShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.globalAlpha = isFemale ? 0.20 : 0.24;
  ctx.fillStyle = bangsShadow;
  ctx.fillRect(0, size * 0.14, size, size * 0.28);
  ctx.restore();

  // 4. Soft luminous center-face T-zone & cheekbone highlight
  const tZone = ctx.createRadialGradient(size * 0.5, size * 0.48, size * 0.02, size * 0.5, size * 0.48, size * 0.23);
  tZone.addColorStop(0, pal.foreheadLit);
  tZone.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.save();
  ctx.globalAlpha = isFemale ? 0.34 : 0.28;
  ctx.fillStyle = tZone;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // 5. Lush Donghua Rosy Cheek Blush (腮红 — soft diagonal bloom sweeping below eyes toward temples!)
  const blushY = isFemale ? 0.606 : 0.618;
  for (const sideSign of [-1, 1]) {
    const cx = 0.5 + sideSign * (isFemale ? 0.215 : 0.205);
    ctx.save();
    ctx.translate(size * cx, size * blushY);
    ctx.rotate(sideSign * -0.18);
    ctx.scale(1.28, 0.74);
    const blush = ctx.createRadialGradient(0, 0, size * 0.005, 0, 0, size * (isFemale ? 0.132 : 0.108));
    blush.addColorStop(0, pal.cheekBlush);
    blush.addColorStop(0.32, pal.cheekBlush);
    blush.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalAlpha = pal.cheekAlpha;
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.138, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle feminine inner-cheek porcelain dew highlight dot (adds radiant Donghua charm!)
    if (isFemale) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = '#fff4ee';
      ctx.beginPath();
      ctx.ellipse(size * (0.5 + sideSign * 0.21), size * 0.598, size * 0.022, size * 0.011, sideSign * -0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 6. Warm Painted Eyeshadow, Outer-Corner Blush & Luminous Tear-Trough (卧蚕) framing eyes deeply & soulfully!
  const eyeCanvasY = isFemale ? 0.526 : 0.518;
  for (const sideSign of [-1, 1]) {
    const ex = 0.5 + sideSign * 0.178;
    // Soft upper eyelid peach-rose / smoky shading
    ctx.save();
    ctx.translate(size * ex, size * (eyeCanvasY - 0.028));
    ctx.scale(1.32, 0.72);
    const lidShade = ctx.createRadialGradient(0, 0, size * 0.01, 0, 0, size * 0.088);
    lidShade.addColorStop(0, pal.eyeshadow);
    lidShade.addColorStop(0.6, pal.eyeshadow);
    lidShade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = isFemale ? 0.36 : 0.30;
    ctx.fillStyle = lidShade;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.092, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Outer eye corner warm Xianxia crimson-peach makeup sweep (眼尾晕染) for female heroines!
    if (isFemale) {
      ctx.save();
      const outerX = 0.5 + sideSign * 0.258;
      const tailTint = ctx.createRadialGradient(size * outerX, size * (eyeCanvasY + 0.002), size * 0.005, size * outerX, size * (eyeCanvasY + 0.002), size * 0.056);
      tailTint.addColorStop(0, style === 'female_yueru' ? '#d84452' : '#e0647a');
      tailTint.addColorStop(1, 'rgba(220, 100, 120, 0)');
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = tailTint;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();

      // Delicate glowing tear-trough highlight (卧蚕) + ultra-soft shadow arc under lower lid
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = pal.foreheadLit;
      ctx.beginPath();
      ctx.ellipse(size * ex, size * (eyeCanvasY + 0.044), size * 0.064, size * 0.013, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = pal.noseShade;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(size * (ex - sideSign * 0.052), size * (eyeCanvasY + 0.052));
      ctx.quadraticCurveTo(size * ex, size * (eyeCanvasY + 0.062), size * (ex + sideSign * 0.058), size * (eyeCanvasY + 0.050));
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. Delicate Refined Anime Nose Highlight & Whisper-Soft Tip Shading (zero clunky brown blotch!)
  ctx.save();
  if (!isFemale) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = pal.noseShade;
    ctx.beginPath();
    ctx.ellipse(size * 0.478, size * 0.585, size * 0.014, size * 0.054, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(size * 0.522, size * 0.585, size * 0.011, size * 0.048, -0.08, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Whisper-soft rose-peach nose-bridge blush & sunlit center highlight
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = pal.cheekBlush;
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.620, size * 0.022, size * 0.014, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit anime nose bridge & tiny nose-tip sparkle highlight
  ctx.globalAlpha = isFemale ? 0.52 : 0.44;
  ctx.fillStyle = pal.foreheadLit;
  ctx.beginPath();
  ctx.ellipse(size * 0.501, size * 0.588, size * (isFemale ? 0.0085 : 0.011), size * 0.044, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.501, size * 0.626, size * (isFemale ? 0.007 : 0.008), 0, Math.PI * 2);
  ctx.fill();

  // Petite crisp underside nose-tip shadow
  ctx.globalAlpha = isFemale ? 0.36 : 0.48;
  ctx.fillStyle = pal.noseShade;
  ctx.beginPath();
  ctx.moveTo(size * (isFemale ? 0.486 : 0.479), size * 0.640);
  ctx.quadraticCurveTo(size * 0.50, size * (isFemale ? 0.654 : 0.660), size * (isFemale ? 0.514 : 0.521), size * 0.640);
  ctx.quadraticCurveTo(size * 0.50, size * 0.647, size * (isFemale ? 0.486 : 0.479), size * 0.640);
  ctx.fill();
  ctx.restore();

  // 8. Lush Painted Donghua Lips (点绛唇 / 咬唇妆 for females; poised heroic mouth for males!)
  ctx.save();
  const my = size * (isFemale ? 0.736 : 0.748);
  const mw = style === 'boss' || style === 'elite' ? size * 0.072 : isFemale ? size * 0.064 : size * 0.062;

  if (isFemale) {
    // Soft outer peach-rose feathered lip aura (咬唇妆外晕)
    const lipGrad = ctx.createRadialGradient(size * 0.5, my + size * 0.004, size * 0.006, size * 0.5, my + size * 0.004, mw * 1.15);
    lipGrad.addColorStop(0, pal.lipCore);
    lipGrad.addColorStop(0.55, pal.lipTint);
    lipGrad.addColorStop(1, 'rgba(235, 130, 145, 0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = lipGrad;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 - mw * 0.96, my + size * 0.002);
    ctx.quadraticCurveTo(size * 0.5 - mw * 0.34, my - size * 0.019, size * 0.5, my - size * 0.010);
    ctx.quadraticCurveTo(size * 0.5 + mw * 0.34, my - size * 0.019, size * 0.5 + mw * 0.96, my + size * 0.002);
    ctx.quadraticCurveTo(size * 0.5, my + size * 0.032, size * 0.5 - mw * 0.96, my + size * 0.002);
    ctx.fill();

    // Rich cherry inner center tint (点绛唇核心)
    ctx.globalAlpha = 0.64;
    ctx.fillStyle = pal.lipCore;
    ctx.beginPath();
    ctx.ellipse(size * 0.5, my + size * 0.005, mw * 0.58, size * 0.012, 0, 0, Math.PI * 2);
    ctx.fill();

    // Delicate graceful smiling lip parting line (sweet gentle smile upturn!)
    const smileLift = style === 'female_yueru' ? -6.5 : -5.5;
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = pal.mouthColor;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.5 - mw * 0.95, my + smileLift);
    ctx.quadraticCurveTo(size * 0.5 - mw * 0.35, my + 4.0, size * 0.5, my + 1.4);
    ctx.quadraticCurveTo(size * 0.5 + mw * 0.35, my + 4.0, size * 0.5 + mw * 0.95, my + smileLift);
    ctx.stroke();

    // Tiny glossy satin lower-lip highlight sparkle + subtle under-lip dimple shadow
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = '#fff5f2';
    ctx.beginPath();
    ctx.ellipse(size * 0.5, my + size * 0.016, mw * 0.28, size * 0.0055, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = pal.noseShade;
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(size * 0.476, my + size * 0.036);
    ctx.quadraticCurveTo(size * 0.5, my + size * 0.043, size * 0.524, my + size * 0.036);
    ctx.stroke();
  } else {
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = pal.lipTint;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 - mw * 0.88, my);
    ctx.quadraticCurveTo(size * 0.5 - mw * 0.28, my - size * 0.014, size * 0.5, my - size * 0.007);
    ctx.quadraticCurveTo(size * 0.5 + mw * 0.28, my - size * 0.014, size * 0.5 + mw * 0.88, my);
    ctx.quadraticCurveTo(size * 0.5, my + size * 0.019, size * 0.5 - mw * 0.88, my);
    ctx.fill();

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = pal.mouthColor;
    ctx.lineWidth = 5.8;
    ctx.lineCap = 'round';
    const cornerLift = style === 'hero' || style === 'ally' ? -5.5 : style === 'elder' ? 0 : 4.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 - mw, my + cornerLift);
    ctx.quadraticCurveTo(size * 0.5 - mw * 0.36, my + 4.0, size * 0.5, my + 1.2);
    ctx.quadraticCurveTo(size * 0.5 + mw * 0.36, my + 4.0, size * 0.5 + mw, my + cornerLift);
    ctx.stroke();

    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = pal.noseShade;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(size * 0.468, my + size * 0.032);
    ctx.quadraticCurveTo(size * 0.5, my + size * 0.040, size * 0.532, my + size * 0.032);
    ctx.stroke();
  }
  ctx.restore();

  // 9. Archetype-Specific Crisp Donghua Markings
  if (style === 'female_linger') {
    // 女娲后人 · 眉心朱砂金蕊三瓣莲花钿 (delicate iconic crimson-vermilion & gold Xianxia forehead lotus mark!)
    ctx.save();
    const fx = size * 0.5;
    const fy = size * 0.398;
    // Central vermilion-crimson lotus petal
    const petalGrad = ctx.createLinearGradient(fx, fy - size * 0.032, fx, fy + size * 0.022);
    petalGrad.addColorStop(0, '#ff4858');
    petalGrad.addColorStop(0.55, '#d61c34');
    petalGrad.addColorStop(1, '#8c0e22');
    ctx.fillStyle = petalGrad;
    ctx.beginPath();
    ctx.moveTo(fx, fy - size * 0.032);
    ctx.quadraticCurveTo(fx + size * 0.015, fy - size * 0.002, fx, fy + size * 0.022);
    ctx.quadraticCurveTo(fx - size * 0.015, fy - size * 0.002, fx, fy - size * 0.032);
    ctx.fill();
    // Flanking delicate curved crimson side petals
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx + s * size * 0.005, fy + size * 0.012);
      ctx.quadraticCurveTo(fx + s * size * 0.024, fy - size * 0.014, fx + s * size * 0.028, fy - size * 0.008);
      ctx.quadraticCurveTo(fx + s * size * 0.018, fy + size * 0.014, fx + s * size * 0.005, fy + size * 0.016);
      ctx.fill();
    }
    // Delicate gold-pearl center dot & tiny lower dot
    ctx.fillStyle = '#ffe49e';
    ctx.beginPath();
    ctx.arc(fx, fy - size * 0.002, size * 0.0042, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d61c34';
    ctx.beginPath();
    ctx.arc(fx, fy + size * 0.030, size * 0.0036, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (style === 'elder') {
    ctx.save();
    ctx.strokeStyle = '#7e48d8';
    ctx.fillStyle = '#c89eff';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.385);
    ctx.lineTo(size * 0.516, size * 0.422);
    ctx.lineTo(size * 0.5, size * 0.458);
    ctx.lineTo(size * 0.484, size * 0.422);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (style === 'vanguard') {
    ctx.save();
    ctx.strokeStyle = '#9c221c';
    ctx.lineWidth = 11.0;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.80;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(size * (0.5 + s * 0.16), size * 0.605);
      ctx.lineTo(size * (0.5 + s * 0.30), size * 0.578);
      ctx.stroke();
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(size * (0.5 + s * 0.18), size * 0.642);
      ctx.lineTo(size * (0.5 + s * 0.29), size * 0.622);
      ctx.stroke();
      ctx.lineWidth = 11.0;
    }
    ctx.restore();
  } else if (style === 'elite' || style === 'boss') {
    ctx.save();
    const isBossStyle = style === 'boss';
    ctx.strokeStyle = isBossStyle ? '#b81832' : '#9c1c24';
    ctx.fillStyle = isBossStyle ? '#e83044' : '#b8222a';
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.355);
    ctx.quadraticCurveTo(size * 0.522, size * 0.405, size * 0.5, size * 0.450);
    ctx.quadraticCurveTo(size * 0.478, size * 0.405, size * 0.5, size * 0.355);
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.lineWidth = isBossStyle ? 9.5 : 7.5;
      ctx.beginPath();
      ctx.moveTo(size * (0.5 + s * 0.22), size * 0.555);
      ctx.quadraticCurveTo(size * (0.5 + s * 0.29), size * 0.615, size * (0.5 + s * 0.22), size * 0.690);
      ctx.stroke();
      if (isBossStyle) {
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = '#d49a3c';
        ctx.beginPath();
        ctx.moveTo(size * (0.5 + s * 0.26), size * 0.535);
        ctx.quadraticCurveTo(size * (0.5 + s * 0.32), size * 0.605, size * (0.5 + s * 0.26), size * 0.665);
        ctx.stroke();
        ctx.strokeStyle = '#b81832';
      }
    }
    ctx.restore();
  }

  // 10. Soft chin-under transition shade
  const chinShade = ctx.createLinearGradient(0, size * 0.87, 0, size);
  chinShade.addColorStop(0, 'rgba(0,0,0,0)');
  chinShade.addColorStop(1, pal.jawShade);
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = chinShade;
  ctx.fillRect(0, size * 0.87, size, size * 0.13);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Radiant 512x512 multi-tone crystalline Genshin/Donghua 3D Anime Eye Iris Texture:
 * Luminous jewel gradient (deep gem top -> saturated mid-iris -> glowing pearl-crescent bottom),
 * refined deep-tinted limbal ring, sparkling prism facets, crisp pupil, and twin vivid white catchlights!
 */
export function createAnimeIrisTexture(
  primaryHex: string,
  brightHex: string,
  pupilHex = '#0a0d16',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  const primaryCol = new THREE.Color(primaryHex);
  const deepUpperCol = primaryCol.clone().multiplyScalar(0.24);
  const deepUpperHex = `#${deepUpperCol.getHexString()}`;
  const richMidCol = primaryCol.clone().multiplyScalar(0.62);
  const richMidHex = `#${richMidCol.getHexString()}`;
  const limbalCol = primaryCol.clone().multiplyScalar(0.14);
  const limbalHex = `#${limbalCol.getHexString()}`;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.96, r, 0, 0, Math.PI * 2);
  ctx.clip();

  // 1. Deep richly saturated jewel gradient (stays vivid & soulful under 7x studio irradiance — ZERO white washout!)
  const baseGrad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  baseGrad.addColorStop(0.0, '#070a14');
  baseGrad.addColorStop(0.26, deepUpperHex);
  baseGrad.addColorStop(0.52, richMidHex);
  baseGrad.addColorStop(0.76, primaryHex);
  baseGrad.addColorStop(0.92, brightHex);
  baseGrad.addColorStop(1.0, richMidHex);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Radiant jewel lower crescent (color-saturated, never flat white!)
  const glowCrescent = ctx.createRadialGradient(cx, cy + r * 0.44, r * 0.04, cx, cy + r * 0.38, r * 0.56);
  glowCrescent.addColorStop(0.0, brightHex);
  glowCrescent.addColorStop(0.55, primaryHex);
  glowCrescent.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = glowCrescent;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // 3. Crystalline radial iris starburst fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? brightHex : '#080c16';
    ctx.globalAlpha = i % 2 === 0 ? 0.34 : 0.32;
    ctx.lineWidth = i % 3 === 0 ? 5.0 : 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28);
    ctx.lineTo(Math.cos(a) * r * 0.90, Math.sin(a) * r * 0.90);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Bold deep dark anime pupil (clearly legible at full-body lobby distance!) + delicate bright lower arc
  const pupilR = r * 0.41;
  ctx.save();
  ctx.fillStyle = pupilHex;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.01, pupilR * 0.92, pupilR * 1.04, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = brightHex;
  ctx.globalAlpha = 0.82;
  ctx.lineWidth = 7.0;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.04, pupilR * 1.16, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();
  ctx.restore();

  // 5. Deep upper eyelid shadow arc (~30% for soulful Donghua depth!)
  const upperShadow = ctx.createLinearGradient(0, cy - r, 0, cy - r * 0.04);
  upperShadow.addColorStop(0.0, 'rgba(6, 9, 18, 0.88)');
  upperShadow.addColorStop(0.55, 'rgba(10, 14, 26, 0.52)');
  upperShadow.addColorStop(1.0, 'rgba(10, 14, 26, 0.0)');
  ctx.fillStyle = upperShadow;
  ctx.fillRect(0, cy - r, size, r * 1.02);

  // 6. Crisp deep outer limbal ring giving unmistakable iris definition against soft pearl sclera!
  ctx.strokeStyle = limbalHex;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.92, r * 0.97, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 7. Vivid crisp anime dual white catchlights!
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(cx - r * 0.34, cy - r * 0.24);
  ctx.rotate(-0.28);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx + r * 0.32, cy + r * 0.28, r * 0.11, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.80;
  ctx.beginPath();
  ctx.arc(cx - r * 0.18, cy + r * 0.44, r * 0.065, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * SOLID VOLUMETRIC 3D SCULPTED ANIME HAIR SPIKE / LOCK.
 * Full soft-edged arched ribbon volume tapering smoothly to a graceful anime tip
 * (wider, fuller & more sculptural than thin needles!).
 */
export function createAnimeHairSpikeGeo(
  len: number,
  width: number,
  depth: number,
  curveZ: number,
  curveX: number,
  twist = 0,
): THREE.BufferGeometry {
  const lenSegs = 12;
  const profilePts: Array<[number, number]> = [
    [0.0, 1.0],
    [0.62, 0.62],
    [1.0, 0.05],
    [0.60, -0.42],
    [0.0, -0.55],
    [-0.60, -0.42],
    [-1.0, 0.05],
    [-0.62, 0.62],
  ];
  const radSegs = profilePts.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= lenSegs; iv++) {
    const t = iv / lenSegs;
    // Fuller across upper 60% of the lock so hair reads lush & cohesive (not skinny needles!), then graceful pointed tip
    const rootEase = t < 0.14 ? 0.72 + 0.28 * Math.sin((t / 0.14) * (Math.PI * 0.5)) : 1.0;
    const tipEase = t > 0.34 ? Math.pow(clamp(1 - (t - 0.34) / 0.66, 0, 1), 0.72) : 1.0;
    const wScale = Math.max(0.03, rootEase * tipEase);
    const dScale = Math.max(0.03, rootEase * Math.pow(clamp(1 - t * 0.88, 0.05, 1), 0.70));

    const halfW = width * 0.5 * wScale;
    const halfD = depth * 0.5 * dScale;

    const cy = -t * len;
    const cz = curveZ * t * t + Math.sin(t * Math.PI) * (Math.abs(curveZ) * 0.20 + depth * 0.20);
    const cx = curveX * Math.pow(t, 1.22) + Math.sin(t * Math.PI) * curveX * 0.12;

    const angTwist = twist * t;
    const cosTw = Math.cos(angTwist);
    const sinTw = Math.sin(angTwist);

    for (let ir = 0; ir <= radSegs; ir++) {
      const [px, pz] = profilePts[ir % radSegs];
      const lx0 = px * halfW;
      const lz0 = pz * halfD;
      const lx = lx0 * cosTw - lz0 * sinTw;
      const lz = lx0 * sinTw + lz0 * cosTw;
      positions.push(cx + lx, cy, cz + lz);
      uvs.push(ir / radSegs, t);
    }
  }

  const stride = radSegs + 1;
  for (let iv = 0; iv < lenSegs; iv++) {
    for (let ir = 0; ir < radSegs; ir++) {
      const a = iv * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const tipIdx = positions.length / 3;
  positions.push(curveX, -len * 1.018, curveZ);
  uvs.push(0.5, 1.0);
  const lastRing = lenSegs * stride;
  for (let ir = 0; ir < radSegs; ir++) {
    indices.push(lastRing + ir, tipIdx, lastRing + ir + 1);
  }

  const rootIdx = positions.length / 3;
  positions.push(0, 0.005, 0);
  uvs.push(0.5, 0.0);
  for (let ir = 0; ir < radSegs; ir++) {
    indices.push(rootIdx, ir, ir + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rich stylized Donghua Silk & Auspicious-Cloud Brocade CanvasTexture with warm ivory-celadon
 * tonal gradient, visible delicate Xianxia cloud jacquard, and refined hem accent border
 * (eliminates flat chalk-white plastic cloth while tinting cleanly across all 5 Hero Skins!).
 */
export function createDonghuaSilkTexture(variant: 'inner' | 'brocade' = 'inner'): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = size;
  cMap.height = cBump.height = size;
  const ctx = cMap.getContext('2d')!;
  const bctx = cBump.getContext('2d')!;

  // Rich cel-inspired Donghua silk gradient (luminous upper chest -> cool celadon-shaded lower folds!)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  if (variant === 'inner') {
    grad.addColorStop(0.0, '#eae3d6');
    grad.addColorStop(0.42, '#ded7ca');
    grad.addColorStop(0.78, '#c8ced4');
    grad.addColorStop(1.0, '#b2bec8');
  } else {
    grad.addColorStop(0.0, '#e8edf2');
    grad.addColorStop(0.48, '#ced8e2');
    grad.addColorStop(0.84, '#b0c0cf');
    grad.addColorStop(1.0, '#96aac0');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle horizontal silk weave micro-shimmer
  ctx.save();
  ctx.globalAlpha = variant === 'inner' ? 0.05 : 0.065;
  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#ffffff' : '#64768c';
    ctx.fillRect(0, y, size, 2);
  }
  ctx.restore();

  // Crisp readable Xianxia auspicious-cloud & mountain-wave silk jacquard weave (祥云暗纹)
  const drawCloudMotif = (
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    sc: number,
    stroke: string,
    lw: number,
  ) => {
    target.strokeStyle = stroke;
    target.lineWidth = lw;
    target.lineCap = 'round';
    target.beginPath();
    target.arc(cx, cy, 20 * sc, Math.PI * 0.9, Math.PI * 2.1);
    target.arc(cx + 22 * sc, cy + 5 * sc, 14 * sc, Math.PI * 1.15, Math.PI * 2.35);
    target.arc(cx - 22 * sc, cy + 5 * sc, 14 * sc, Math.PI * 0.65, Math.PI * 1.85);
    target.stroke();
    target.beginPath();
    target.arc(cx, cy + 14 * sc, 26 * sc, Math.PI * 0.12, Math.PI * 0.88);
    target.stroke();
    // Delicate inner spiral swirl
    target.beginPath();
    target.arc(cx, cy + 2 * sc, 7 * sc, 0, Math.PI * 1.6);
    target.stroke();
  };

  ctx.save();
  bctx.save();
  const cols = 4;
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = (c + (r % 2 === 0 ? 0.25 : 0.75)) * (size / cols);
      const oy = (r + 0.5) * (size / rows);
      // Soft dark-indigo damask shadow + bright silk thread highlight for clear read!
      ctx.globalAlpha = variant === 'brocade' ? 0.16 : 0.09;
      drawCloudMotif(ctx, ox + 2, oy + 2, 1.0, '#44586c', 3.0);
      ctx.globalAlpha = variant === 'brocade' ? 0.24 : 0.14;
      drawCloudMotif(ctx, ox, oy, 1.0, '#fffaf0', 2.6);
      bctx.globalAlpha = variant === 'brocade' ? 0.30 : 0.14;
      drawCloudMotif(bctx, ox, oy, 1.0, '#b8b8b8', 2.6);
    }
  }
  ctx.restore();
  bctx.restore();

  // Elegant woven Xianxia border band near lower hem on brocade variant
  if (variant === 'brocade') {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 38, 56, 0.24)';
    ctx.fillRect(0, size - 52, size, 42);
    ctx.strokeStyle = 'rgba(248, 224, 152, 0.52)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, size - 52);
    ctx.lineTo(size, size - 52);
    ctx.moveTo(0, size - 12);
    ctx.lineTo(size, size - 12);
    ctx.stroke();
    // Geometric Fretwork (回字纹) accent along hem band
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(248, 224, 152, 0.38)';
    for (let x = 8; x < size; x += 32) {
      ctx.strokeRect(x, size - 44, 22, 24);
      ctx.strokeRect(x + 5, size - 39, 12, 14);
    }
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Legacy compatibility helpers retained so zero external imports break.
 */
const SEAMLESS_FACE_CROP = {
  sx: 0.17,
  sy: 0.09,
  sw: 0.66,
  sh: 0.85,
  dx: 0.07,
  dy: 0.06,
  dw: 0.86,
  dh: 0.88,
} as const;

type ReadyImageLike = (HTMLImageElement | ImageBitmap | HTMLCanvasElement) & {
  width: number;
  height: number;
  naturalWidth?: number;
  naturalHeight?: number;
  complete?: boolean;
};

function getReadySourceImage(sourceTex: THREE.Texture): { img: ReadyImageLike; w: number; h: number } | null {
  const img = sourceTex.image as ReadyImageLike | null | undefined;
  if (!img) return null;
  if ('complete' in img && img.complete === false) return null;
  const w = typeof img.naturalWidth === 'number' && img.naturalWidth > 0 ? img.naturalWidth : img.width;
  const h = typeof img.naturalHeight === 'number' && img.naturalHeight > 0 ? img.naturalHeight : img.height;
  if (!w || !h) return null;
  return { img, w, h };
}

function subscribeSourceTextureReady(sourceTex: THREE.Texture, onReady: (img: ReadyImageLike, w: number, h: number) => void): void {
  let done = false;
  const attempt = (): boolean => {
    if (done) return true;
    const ready = getReadySourceImage(sourceTex);
    if (!ready) return false;
    done = true;
    onReady(ready.img, ready.w, ready.h);
    return true;
  };
  if (attempt()) return;
  const img = sourceTex.image as HTMLImageElement | null | undefined;
  if (img && typeof img.addEventListener === 'function') {
    img.addEventListener('load', () => { attempt(); }, { once: true });
  }
  const listeners = ((sourceTex.userData.__seamlessListeners ??= []) as Array<() => void>);
  listeners.push(() => { attempt(); });
}

function drawFeatheredPortraitCrop(
  targetCtx: CanvasRenderingContext2D,
  img: ReadyImageLike,
  srcW: number,
  srcH: number,
  canvasSize: number,
): void {
  const off = document.createElement('canvas');
  off.width = canvasSize;
  off.height = canvasSize;
  const octx = off.getContext('2d');
  if (!octx) return;
  const sx = SEAMLESS_FACE_CROP.sx * srcW;
  const sy = SEAMLESS_FACE_CROP.sy * srcH;
  const sw = SEAMLESS_FACE_CROP.sw * srcW;
  const sh = SEAMLESS_FACE_CROP.sh * srcH;
  const dx = SEAMLESS_FACE_CROP.dx * canvasSize;
  const dy = SEAMLESS_FACE_CROP.dy * canvasSize;
  const dw = SEAMLESS_FACE_CROP.dw * canvasSize;
  const dh = SEAMLESS_FACE_CROP.dh * canvasSize;
  octx.clearRect(0, 0, canvasSize, canvasSize);
  octx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  targetCtx.drawImage(off, 0, 0);
}

export function createSeamlessFaceTexture(sourceTex: THREE.Texture, skinEdgeHex = '#efc2a4'): THREE.Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = skinEdgeHex;
  ctx.fillRect(0, 0, size, size);
  const outTex = new THREE.CanvasTexture(canvas);
  outTex.colorSpace = THREE.SRGBColorSpace;
  outTex.needsUpdate = true;
  subscribeSourceTextureReady(sourceTex, (img, w, h) => {
    ctx.fillStyle = skinEdgeHex;
    ctx.fillRect(0, 0, size, size);
    drawFeatheredPortraitCrop(ctx, img, w, h, size);
    outTex.needsUpdate = true;
  });
  return outTex;
}

export function createSeamlessFaceAuxTexture(sourceTex: THREE.Texture, baseFillCss = '#8080ff'): THREE.Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseFillCss;
  ctx.fillRect(0, 0, size, size);
  const outTex = new THREE.CanvasTexture(canvas);
  outTex.colorSpace = THREE.NoColorSpace;
  outTex.needsUpdate = true;
  subscribeSourceTextureReady(sourceTex, (img, w, h) => {
    ctx.fillStyle = baseFillCss;
    ctx.fillRect(0, 0, size, size);
    drawFeatheredPortraitCrop(ctx, img, w, h, size);
    outTex.needsUpdate = true;
  });
  return outTex;
}

export function applyHumanSkinSss<T extends THREE.MeshStandardMaterial>(
  mat: T,
  tintHex = '#e06848',
  strength = 0.24,
): T {
  const sssColor = new THREE.Color(tintHex);
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ''}|anime-human-sss-v3`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: strength };
    const physPars = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
      `float rawNL = dot( geometryNormal, directLight.direction );
       float dotNL = saturate( rawNL );
       float sssBand = smoothstep( -0.38, 0.30, rawNL ) * ( 1.0 - smoothstep( 0.06, 0.70, rawNL ) );
       float sssLuma = dot( material.diffuseColor, vec3( 0.299, 0.587, 0.114 ) );
       float sssWarm = smoothstep( 0.18, 0.42, sssLuma ) * smoothstep( -0.02, 0.08, material.diffuseColor.r - material.diffuseColor.b );
       reflectedLight.directDiffuse += directLight.color * material.diffuseColor * uSssColor * ( sssBand * sssWarm * uSssStrength * RECIPROCAL_PI );`,
    );
    shader.fragmentShader =
      `uniform vec3 uSssColor;\nuniform float uSssStrength;\n` +
      shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', physPars);
  };
  mat.needsUpdate = true;
  return mat;
}

export interface SilhouetteRimHandle {
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uRimPower: { value: number };
}

export function applySilhouetteRim<T extends THREE.MeshStandardMaterial>(
  mat: T,
  rimHex: string,
  strength: number,
  power = 2.8,
  outHandles?: SilhouetteRimHandle[],
): T {
  const handle: SilhouetteRimHandle = {
    uRimColor: { value: new THREE.Color(rimHex) },
    uRimStrength: { value: strength },
    uRimPower: { value: power },
  };
  if (outHandles) outHandles.push(handle);
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ''}|silhouette-rim-v2`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    shader.uniforms.uRimColor = handle.uRimColor;
    shader.uniforms.uRimStrength = handle.uRimStrength;
    shader.uniforms.uRimPower = handle.uRimPower;
    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimPower;\n` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         vec3 _rimV = normalize( vViewPosition );
         float _rimNdV = saturate( abs( dot( normal, _rimV ) ) );
         float _rimTerm = pow( 1.0 - _rimNdV, uRimPower );
         totalEmissiveRadiance += uRimColor * ( _rimTerm * uRimStrength );`,
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export function createAnatomicalHeadGeometry(options?: {
  faceSpanX?: number;
  faceSpanY?: number;
  uvCenterY?: number;
  jawStrength?: number;
  browDepth?: number;
  seamlessEdgeUv?: boolean;
}): THREE.BufferGeometry {
  return createAnimeHeadGeometry({
    variant: (options?.jawStrength ?? 1.0) > 1.15 ? 'boss' : 'hero',
    jawStrength: options?.jawStrength,
    browDepth: options?.browDepth,
  });
}

export function createSculptedHairLockGeo(
  len: number,
  width: number,
  curveZ: number,
  flareX = 0,
): THREE.BufferGeometry {
  return createAnimeHairSpikeGeo(len, width, width * 0.46, curveZ, flareX, 0);
}

export function createEarGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.023);
  shape.quadraticCurveTo(0.017, 0.020, 0.015, -0.004);
  shape.quadraticCurveTo(0.011, -0.024, 0.001, -0.026);
  shape.quadraticCurveTo(-0.006, -0.016, -0.003, 0.015);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0052,
    bevelEnabled: true,
    bevelThickness: 0.0034,
    bevelSize: 0.0026,
    bevelSegments: 3,
  });
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedHumanTorsoGeometry(broadness = 1.0): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.132, 0.09),
    new THREE.Vector2(0.162, 0.21),
    new THREE.Vector2(0.195, 0.36),
    new THREE.Vector2(0.205, 0.46),
    new THREE.Vector2(0.125, 0.525),
    new THREE.Vector2(0.062, 0.560),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(1.08 * broadness, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

export function createHairStrandAlphaTexture(
  baseColor = '#141213',
  midColor = '#272220',
  highlightColor = '#463f3a',
): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 128;
  const h = 256;
  const cMap = document.createElement('canvas');
  const cAlpha = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cAlpha.width = cBump.width = w;
  cMap.height = cAlpha.height = cBump.height = h;
  const m = cMap.getContext('2d')!;
  const a = cAlpha.getContext('2d')!;
  const b = cBump.getContext('2d')!;
  m.fillStyle = baseColor;
  m.fillRect(0, 0, w, h);
  a.fillStyle = '#ffffff';
  a.fillRect(0, 0, w, h);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);
  m.strokeStyle = midColor;
  m.fillStyle = highlightColor;
  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, alphaMap: new THREE.CanvasTexture(cAlpha), bumpMap: new THREE.CanvasTexture(cBump) };
}

export function createCurvedHairCardGeo(
  len: number,
  width: number,
  curveBack: number,
  flareOut = 0,
): THREE.BufferGeometry {
  return createAnimeHairSpikeGeo(len, width, width * 0.34, -curveBack, flareOut, 0);
}
