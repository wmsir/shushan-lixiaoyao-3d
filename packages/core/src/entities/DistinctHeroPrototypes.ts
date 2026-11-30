import * as THREE from 'three';
import {
  applyHumanSkinSss,
  createAnimeEyeGeometrySet,
  createAnimeFaceTexture,
  createAnimeHairCapGeometry,
  createAnimeHairSpikeGeo,
  createAnimeHeadGeometry,
  createAnimeIrisTexture,
  createEarGeometry,
  evalAnimeHeadSurface,
  type AnimeEyeRigGeometries,
} from './HumanSculpt';
import {
  createCurvedCrossStrapGeo,
  createCurvedHanfuCollarGeo,
  createFlowingCoatTailGeo,
  createFlushShoulderMantleGeo,
  createInnerHanfuCollarGeo,
  createSculptedPauldronGeo,
  createSculptedScabbardGroup,
  createSculptedWaistSashGeo,
  createSeamlessTorsoSkinnedMesh,
} from './SkinnedHumanBody';
import {
  createForgedSteelPbr,
  createLeatherPbr,
  createWovenClothPbr,
  type PbrTexSet,
} from './RealisticTextures';

import hanfuBrocadeUrl from '../assets/hanfu-brocade.jpg';
import hanfuBrocadeNrmUrl from '../assets/hanfu-brocade-nrm.jpg';
import ironArmorUrl from '../assets/iron-armor.jpg';
import ironArmorNrmUrl from '../assets/iron-armor-nrm.jpg';

export type DistinctHeroId = 'hero_linger' | 'hero_yueru' | 'hero_xuanying' | 'npc_wine_master';

export interface DistinctPrototypeVisuals {
  id: DistinctHeroId;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  weaponGroup: THREE.Group;
  rSleeveGroup?: THREE.Group;
  lSleeveGroup?: THREE.Group;
  rLegAccentGroup?: THREE.Group;
  lLegAccentGroup?: THREE.Group;
  eyeGroupL?: THREE.Group;
  eyeGroupR?: THREE.Group;
  bodyPalette: {
    upperArmHex: string;
    foreArmHex: string;
    pantsHex: string;
    bootHex: string;
    skinHex: string;
    trimHex: string;
    accentHex: string;
    femaleScale: boolean;
  };
  animatedRibbons: THREE.Object3D[];
}

function loadTiledTex(url: string, srgb: boolean, repX = 2, repY = 2): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Commercial Donghua / Genshin-grade smooth lustrous silk & embroidered brocade CanvasTexture set
 * (zero muddy linen noise or harsh dirt streaks — radiant color gradient + refined Xianxia damask + gold/silver hem!).
 */
function createDonghuaSilkPbr(opts: {
  topHex: string;
  midHex: string;
  botHex: string;
  motifHex: string;
  hemGoldHex?: string;
  motif: 'lotus' | 'phoenix' | 'shadow';
}): PbrTexSet {
  const size = 512;
  const cA = document.createElement('canvas');
  const cB = document.createElement('canvas');
  const cR = document.createElement('canvas');
  cA.width = cB.width = cR.width = size;
  cA.height = cB.height = cR.height = size;
  const a = cA.getContext('2d')!;
  const b = cB.getContext('2d')!;
  const r = cR.getContext('2d')!;

  const grad = a.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, opts.topHex);
  grad.addColorStop(0.55, opts.midHex);
  grad.addColorStop(1.0, opts.botHex);
  a.fillStyle = grad;
  a.fillRect(0, 0, size, size);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#a8a8a8';
  r.fillRect(0, 0, size, size);

  // Subtle vertical silk sheen striations (drapery luminosity without dark muddy stripes)
  for (let i = 0; i < 12; i++) {
    const fx = ((i + 0.5) / 12) * size;
    const fg = a.createLinearGradient(fx - 26, 0, fx + 26, 0);
    fg.addColorStop(0, 'rgba(255,255,255,0)');
    fg.addColorStop(0.42, 'rgba(0,0,0,0.06)');
    fg.addColorStop(0.62, 'rgba(255,255,255,0.08)');
    fg.addColorStop(1, 'rgba(255,255,255,0)');
    a.fillStyle = fg;
    a.fillRect(fx - 26, 0, 52, size);

    const bg = b.createLinearGradient(fx - 24, 0, fx + 24, 0);
    bg.addColorStop(0, 'rgba(128,128,128,0)');
    bg.addColorStop(0.45, 'rgba(72,72,72,0.34)');
    bg.addColorStop(0.65, 'rgba(192,192,192,0.34)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = bg;
    b.fillRect(fx - 24, 0, 48, size);
  }

  // Delicate Xianxia woven damask motif (莲花云纹 / 凤羽祥云 / 暗影云雷纹)
  a.save();
  b.save();
  const cols = 4;
  const rows = 4;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = (col + (row % 2 === 0 ? 0.25 : 0.75)) * (size / cols);
      const cy = (row + 0.5) * (size / rows);
      a.strokeStyle = opts.motifHex;
      a.globalAlpha = 0.22;
      a.lineWidth = 2.4;
      a.lineCap = 'round';
      b.strokeStyle = '#bcbcbc';
      b.globalAlpha = 0.25;
      b.lineWidth = 2.4;

      if (opts.motif === 'lotus') {
        for (const t of [a, b]) {
          t.beginPath();
          t.arc(cx, cy, 18, Math.PI * 1.05, Math.PI * 1.95);
          t.arc(cx + 16, cy + 5, 11, Math.PI * 1.1, Math.PI * 2.1);
          t.stroke();
          t.beginPath();
          t.moveTo(cx, cy - 20);
          t.quadraticCurveTo(cx + 12, cy - 4, cx, cy + 12);
          t.quadraticCurveTo(cx - 12, cy - 4, cx, cy - 20);
          t.stroke();
        }
      } else if (opts.motif === 'phoenix') {
        for (const t of [a, b]) {
          t.beginPath();
          t.arc(cx, cy, 20, Math.PI * 0.85, Math.PI * 2.05);
          t.arc(cx - 16, cy + 8, 13, Math.PI * 0.6, Math.PI * 1.8);
          t.stroke();
          t.beginPath();
          t.moveTo(cx - 22, cy + 16);
          t.quadraticCurveTo(cx, cy - 4, cx + 24, cy + 12);
          t.stroke();
        }
      } else {
        for (const t of [a, b]) {
          t.strokeRect(cx - 16, cy - 12, 32, 24);
          t.strokeRect(cx - 9, cy - 6, 18, 12);
          t.beginPath();
          t.moveTo(cx - 26, cy);
          t.lineTo(cx - 16, cy);
          t.moveTo(cx + 16, cy);
          t.lineTo(cx + 26, cy);
          t.stroke();
        }
      }
    }
  }
  a.restore();
  b.restore();

  // Luminous embroidered gold/silver Xianxia hem border
  if (opts.hemGoldHex) {
    a.save();
    a.fillStyle = 'rgba(14, 22, 34, 0.16)';
    a.fillRect(0, size - 54, size, 44);
    a.fillStyle = opts.hemGoldHex;
    a.globalAlpha = 0.88;
    a.fillRect(0, size - 54, size, 4);
    a.fillRect(0, size - 13, size, 4);
    a.strokeStyle = opts.hemGoldHex;
    a.lineWidth = 2.6;
    b.strokeStyle = '#ececec';
    b.lineWidth = 3.0;
    r.fillStyle = '#5c5c5c';
    r.fillRect(0, size - 54, size, 45);
    for (let x = 8; x < size - 12; x += 32) {
      if (opts.motif === 'lotus') {
        a.beginPath();
        a.arc(x + 12, size - 32, 10, Math.PI, Math.PI * 2);
        a.stroke();
        a.beginPath();
        a.arc(x + 12, size - 32, 4, 0, Math.PI * 2);
        a.stroke();
        b.beginPath();
        b.arc(x + 12, size - 32, 10, Math.PI, Math.PI * 2);
        b.stroke();
      } else {
        a.strokeRect(x, size - 44, 22, 22);
        a.strokeRect(x + 6, size - 38, 10, 10);
        b.strokeRect(x, size - 44, 22, 22);
      }
    }
    a.restore();
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return {
    map: wrap(cA, true),
    bumpMap: wrap(cB, false),
    roughnessMap: wrap(cR, false),
  };
}

/**
 * Rich Honor-of-Kings / Donghua PBR silk & brocade material.
 */
function makeCraftClothMat(opts: {
  color: string;
  pbr?: PbrTexSet;
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  normalScale?: number;
  sheenColor?: string;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  doubleSide?: boolean;
}): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color),
    map: opts.map ?? opts.pbr?.map ?? null,
    bumpMap: opts.pbr?.bumpMap ?? null,
    bumpScale: opts.pbr ? 0.014 : 0.008,
    roughnessMap: opts.pbr?.roughnessMap ?? null,
    normalMap: opts.normalMap ?? null,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.52, opts.normalScale ?? 0.52),
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0.05,
    sheen: 0.55,
    sheenColor: new THREE.Color(opts.sheenColor ?? '#ffffff'),
    sheenRoughness: 0.48,
    clearcoat: opts.clearcoat ?? 0.06,
    emissive: new THREE.Color(opts.emissive ?? opts.color),
    emissiveIntensity: opts.emissiveIntensity ?? 0.045,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    depthWrite: opts.depthWrite ?? !(opts.transparent && (opts.opacity ?? 1) < 0.72),
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function makeHairMat(colorHex: string, sheenHex: string, roughness = 0.38): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness,
    metalness: 0.06,
    sheen: 0.52,
    sheenColor: new THREE.Color(sheenHex),
    sheenRoughness: 0.44,
    clearcoat: 0.12,
    clearcoatRoughness: 0.38,
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 0.04,
    side: THREE.DoubleSide,
  });
}

/**
 * Calibrated warm porcelain-peach Donghua skin material — stays rosy & sculpted under 3-point
 * studio lighting instead of blowing out to flat chalk-white!
 */
function makeSkinMat(skinHex: string, sssHex: string, sssStrength: number): THREE.MeshPhysicalMaterial {
  return applyHumanSkinSss(
    new THREE.MeshPhysicalMaterial({
      color: skinHex,
      roughness: 0.76,
      metalness: 0.0,
      sheen: 0.04,
      sheenColor: new THREE.Color('#f4c4ae'),
      sheenRoughness: 0.82,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0.0,
    }),
    sssHex,
    sssStrength,
  );
}

function makeFaceMat(faceMap: THREE.Texture, sssHex: string, sssStrength: number): THREE.MeshPhysicalMaterial {
  return applyHumanSkinSss(
    new THREE.MeshPhysicalMaterial({
      map: faceMap,
      color: '#ffffff',
      roughness: 0.76,
      metalness: 0.0,
      sheen: 0.04,
      sheenColor: new THREE.Color('#f4c4ae'),
      sheenRoughness: 0.82,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0.0,
    }),
    sssHex,
    sssStrength,
  );
}

/** Graceful anatomical curved neck flaring cleanly into the clavicle (zero rigid giraffe tube!). */
function createSculptedNeckGeo(female: boolean): THREE.BufferGeometry {
  const s = female ? 0.80 : 0.96;
  const pts = [
    new THREE.Vector2(0.062 * s, -0.068),
    new THREE.Vector2(0.048 * s, -0.024),
    new THREE.Vector2(0.041 * s, 0.018),
    new THREE.Vector2(0.040 * s, 0.056),
    new THREE.Vector2(0.046 * s, 0.094),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/** Graceful bell-flared Xianxia wide silk water-sleeve (轻纱广袖) mounted seamlessly onto slender elbow bone! */
function createBellSleeveGeo(topR = 0.038, botR = 0.126, len = 0.28): THREE.BufferGeometry {
  const segU = 24;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = 0.036 - v * len;
    const flare = Math.pow(v, 1.32);
    const r = THREE.MathUtils.lerp(topR, botR, flare);
    const droopZ = -flare * 0.058;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = u * Math.PI * 2;
      const pleat = Math.sin(ang * 7) * 0.0065 * v + Math.cos(ang * 3) * 0.004 * v;
      const x = Math.sin(ang) * (r + pleat);
      const z = Math.cos(ang) * (r * 0.92 + pleat) + droopZ;
      positions.push(x, y, z);
      uvs.push(u * 1.5, v);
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

/** Pleated A-line skirt geometry with forward Z-clearance so legs/knees NEVER poke through! */
function createPleatedInnerSkirtGeo(
  topR: number,
  botR: number,
  height: number,
  pleats: number,
  zFlareMul = 1.12,
): THREE.BufferGeometry {
  const segU = 44;
  const segV = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = -v * height;
    // Soft bell curve flare right below hips so thighs & knees stay well inside skirt
    const flare = Math.pow(v, 0.88);
    const baseR = THREE.MathUtils.lerp(topR, botR, flare);
    const zMul = THREE.MathUtils.lerp(0.86, zFlareMul, Math.pow(v, 0.72));
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = u * Math.PI * 2;
      const pleatWave = Math.sin(ang * pleats) * (0.015 * v) + Math.cos(ang * pleats * 2) * (0.004 * v);
      const r = baseR + pleatWave;
      const x = Math.sin(ang) * r * 1.04;
      const z = Math.cos(ang) * r * zMul;
      positions.push(x, y, z);
      uvs.push(u * 2.0, v);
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

/** Graceful flowing fairy ribbon (飞仙披帛) arching softly behind shoulders and draping beside elbows! */
function createFairyRibbonArchGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector3(-0.34, 0.06, 0.02),
    new THREE.Vector3(-0.31, 0.24, -0.08),
    new THREE.Vector3(-0.22, 0.44, -0.17),
    new THREE.Vector3(0.0, 0.56, -0.21),
    new THREE.Vector3(0.22, 0.44, -0.17),
    new THREE.Vector3(0.31, 0.24, -0.08),
    new THREE.Vector3(0.34, 0.06, 0.02),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tan).normalize();
    side.crossVectors(tan, up).normalize();
    if (side.lengthSq() < 0.01) side.set(0, 1, 0);
    const halfW = 0.024 * (0.55 + 0.45 * Math.sin(t * Math.PI));
    const pL = p.clone().addScaledVector(side, -halfW);
    const pR = p.clone().addScaledVector(side, halfW);
    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    uvs.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Face-conformal sculpted obsidian-silver half-face assassin mask for 玄影
 * sampled directly from evalAnimeHeadSurface (ZERO blocky protruding cylinder!).
 */
function createSculptedHalfMaskGeo(): { maskGeo: THREE.BufferGeometry; trimGeo: THREE.BufferGeometry } {
  const headOpts = { variant: 'hero' as const };
  const segU = 28;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const trimPts: THREE.Vector3[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = upper cheek/nose-bridge edge, 1 = under-chin tuck
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = (u - 0.5) * Math.PI * 0.96; // wraps cleanly from left jaw to right jaw
      const absPhi = Math.abs(phi);
      // Graceful V-peak rising softly over nose bridge, curving down under cheekbones toward ears
      const nosePeak = Math.exp(-Math.pow(phi / 0.36, 2)) * 0.14;
      const topVy = -0.34 + nosePeak - absPhi * 0.08;
      const botVy = -0.96 + absPhi * 0.18;
      const vy = THREE.MathUtils.lerp(topVy, botVy, v);
      const horizR = Math.sqrt(Math.max(0.04, 1 - vy * vy));
      const vx = Math.sin(phi) * horizR;
      const vz = Math.cos(phi) * horizR;
      const p = evalAnimeHeadSurface(vx, vy, vz, headOpts);
      const ridge = Math.exp(-Math.pow(phi / 0.14, 2)) * 0.0042 * (1 - v * 0.4);
      const lift = 0.0048 + ridge;
      const nLen = Math.max(1e-4, Math.hypot(vx, vy, vz));
      p.x += (vx / nLen) * lift;
      p.y += (vy / nLen) * lift;
      p.z += (vz / nLen) * lift;
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
      if (iv === 0) {
        trimPts.push(p.clone().add(new THREE.Vector3(0, 0.001, 0.0018)));
      }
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
  const maskGeo = new THREE.BufferGeometry();
  maskGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  maskGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  maskGeo.setIndex(indices);
  maskGeo.computeVertexNormals();

  const trimCurve = new THREE.CatmullRomCurve3(trimPts);
  const trimGeo = new THREE.TubeGeometry(trimCurve, 32, 0.0028, 6, false);
  return { maskGeo, trimGeo };
}

interface SharedProtoAssets {
  femaleHeadGeo: THREE.BufferGeometry;
  femaleHairCapGeo: THREE.BufferGeometry;
  femaleEyeR: AnimeEyeRigGeometries;
  femaleEyeL: AnimeEyeRigGeometries;
  femaleNeckGeo: THREE.BufferGeometry;
  maleHeadGeo: THREE.BufferGeometry;
  maleHairCapGeo: THREE.BufferGeometry;
  maleEyeR: AnimeEyeRigGeometries;
  maleEyeL: AnimeEyeRigGeometries;
  maleNeckGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  faceLinger: THREE.CanvasTexture;
  faceYueru: THREE.CanvasTexture;
  faceXuanying: THREE.CanvasTexture;
  faceWineMaster: THREE.CanvasTexture;
  irisLinger: THREE.CanvasTexture;
  irisYueru: THREE.CanvasTexture;
  irisXuanying: THREE.CanvasTexture;
  irisWineMaster: THREE.CanvasTexture;
  brocadeTex: THREE.Texture;
  brocadeNrm: THREE.Texture;
  ironTex: THREE.Texture;
  ironNrm: THREE.Texture;
  steelPbr: PbrTexSet;
  leatherPbr: PbrTexSet;
  clothLingerIvory: PbrTexSet;
  clothLingerAzure: PbrTexSet;
  clothYueruIvory: PbrTexSet;
  clothYueruCrimson: PbrTexSet;
  clothXuanyingIndigo: PbrTexSet;
  clothWineHemp: PbrTexSet;
  clothWineOchre: PbrTexSet;
  // Lush multi-shaped hair locks
  bangCenter: THREE.BufferGeometry;
  bangWhisp: THREE.BufferGeometry;
  bangSweepL: THREE.BufferGeometry;
  bangSweepR: THREE.BufferGeometry;
  bangMid: THREE.BufferGeometry;
  bangOuter: THREE.BufferGeometry;
  cheekLockL: THREE.BufferGeometry;
  cheekLockR: THREE.BufferGeometry;
  templeLock: THREE.BufferGeometry;
  backHairLong: THREE.BufferGeometry;
  ponytailCenter: THREE.BufferGeometry;
  ponytailSide: THREE.BufferGeometry;
  beardMain: THREE.BufferGeometry;
  beardSide: THREE.BufferGeometry;
  mustacheLock: THREE.BufferGeometry;
  // Female-tailored & male-tailored Hanfu garment geometries
  femInnerCollar: THREE.BufferGeometry;
  femCollarL: THREE.BufferGeometry;
  femCollarR: THREE.BufferGeometry;
  femMantle: THREE.BufferGeometry;
  femWaistSash: THREE.BufferGeometry;
  maleInnerCollar: THREE.BufferGeometry;
  assassinHighCollar: THREE.BufferGeometry;
  maleCollarL: THREE.BufferGeometry;
  maleCollarR: THREE.BufferGeometry;
  maleMantle: THREE.BufferGeometry;
  maleWaistSash: THREE.BufferGeometry;
  maleCrossStrap: THREE.BufferGeometry;
  lamellarPauldron: THREE.BufferGeometry;
  fairyInnerSkirt: THREE.BufferGeometry;
  yueruPleatedSkirt: THREE.BufferGeometry;
  fairyRibbonArch: THREE.BufferGeometry;
  frontApronLong: THREE.BufferGeometry;
  frontApronShort: THREE.BufferGeometry;
  sideSkirtPanel: THREE.BufferGeometry;
  backSwallowLong: THREE.BufferGeometry;
  backSwallowMid: THREE.BufferGeometry;
  bellSleeveFairy: THREE.BufferGeometry;
  bellSleeveDao: THREE.BufferGeometry;
  halfMask: { maskGeo: THREE.BufferGeometry; trimGeo: THREE.BufferGeometry };
}

let cachedSharedProtoAssets: SharedProtoAssets | null = null;

function getProtoAssets(): SharedProtoAssets {
  if (cachedSharedProtoAssets) return cachedSharedProtoAssets;
  cachedSharedProtoAssets = {
    femaleHeadGeo: createAnimeHeadGeometry({ variant: 'female' }),
    femaleHairCapGeo: createAnimeHairCapGeometry({ variant: 'female', volumeLift: 0.014 }),
    femaleEyeR: createAnimeEyeGeometrySet(-1, { variant: 'female' }),
    femaleEyeL: createAnimeEyeGeometrySet(1, { variant: 'female' }),
    femaleNeckGeo: createSculptedNeckGeo(true),
    maleHeadGeo: createAnimeHeadGeometry({ variant: 'hero' }),
    maleHairCapGeo: createAnimeHairCapGeometry({ variant: 'hero', volumeLift: 0.014 }),
    maleEyeR: createAnimeEyeGeometrySet(-1, { variant: 'hero' }),
    maleEyeL: createAnimeEyeGeometrySet(1, { variant: 'hero' }),
    maleNeckGeo: createSculptedNeckGeo(false),
    earGeo: createEarGeometry(),
    faceLinger: createAnimeFaceTexture('female_linger'),
    faceYueru: createAnimeFaceTexture('female_yueru'),
    faceXuanying: createAnimeFaceTexture('ally'),
    faceWineMaster: createAnimeFaceTexture('elder_warm'),
    // Rich deeply-saturated jewel iris palettes (crystal-clear under any lighting!)
    irisLinger: createAnimeIrisTexture('#1260cc', '#5ceeff', '#071026'),
    irisYueru: createAnimeIrisTexture('#b82428', '#ffba52', '#1e060a'),
    irisXuanying: createAnimeIrisTexture('#0a9c7e', '#62ffe2', '#041412'),
    irisWineMaster: createAnimeIrisTexture('#a86418', '#ffd066', '#1a0e04'),
    brocadeTex: loadTiledTex(hanfuBrocadeUrl, true, 2, 2),
    brocadeNrm: loadTiledTex(hanfuBrocadeNrmUrl, false, 2, 2),
    ironTex: loadTiledTex(ironArmorUrl, true, 2, 2),
    ironNrm: loadTiledTex(ironArmorNrmUrl, false, 2, 2),
    steelPbr: createForgedSteelPbr(),
    leatherPbr: createLeatherPbr('#261d17'),
    // ACES-calibrated luminous Donghua silk brocade textures (rich contrast & folds — NEVER blown-out white!)
    clothLingerIvory: createDonghuaSilkPbr({
      topHex: '#d4e8f7',
      midHex: '#a8d2f0',
      botHex: '#5ca4db',
      motifHex: '#3e84be',
      hemGoldHex: '#ecc464',
      motif: 'lotus',
    }),
    clothLingerAzure: createDonghuaSilkPbr({
      topHex: '#3c9ce0',
      midHex: '#206cb8',
      botHex: '#12407c',
      motifHex: '#a8e6ff',
      hemGoldHex: '#f2cc70',
      motif: 'lotus',
    }),
    clothYueruIvory: createDonghuaSilkPbr({
      topHex: '#e4cec2',
      midHex: '#d2b4a6',
      botHex: '#b89284',
      motifHex: '#b87670',
      motif: 'phoenix',
    }),
    clothYueruCrimson: createDonghuaSilkPbr({
      topHex: '#bc1e3c',
      midHex: '#8c122a',
      botHex: '#520a1c',
      motifHex: '#f696ac',
      hemGoldHex: '#f0c462',
      motif: 'phoenix',
    }),
    clothXuanyingIndigo: createDonghuaSilkPbr({
      topHex: '#1f3e50',
      midHex: '#142838',
      botHex: '#0b1620',
      motifHex: '#58d4c2',
      hemGoldHex: '#7ad4c8',
      motif: 'shadow',
    }),
    clothWineHemp: createWovenClothPbr('#c9b392', '#8e7556', false, true),
    clothWineOchre: createWovenClothPbr('#b66e22', '#4a321e', true, true),
    // Soft feathered varied-length bangs & inward-curving cheek locks (hug face delicately!)
    bangCenter: createAnimeHairSpikeGeo(0.098, 0.030, 0.016, 0.018, -0.008),
    bangWhisp: createAnimeHairSpikeGeo(0.088, 0.022, 0.013, 0.019, 0.006),
    bangSweepL: createAnimeHairSpikeGeo(0.118, 0.040, 0.019, 0.020, -0.028, -0.08),
    bangSweepR: createAnimeHairSpikeGeo(0.118, 0.040, 0.019, 0.020, 0.028, 0.08),
    bangMid: createAnimeHairSpikeGeo(0.116, 0.036, 0.019, 0.018, 0.0),
    bangOuter: createAnimeHairSpikeGeo(0.144, 0.042, 0.020, 0.018, 0.0),
    cheekLockL: createAnimeHairSpikeGeo(0.24, 0.040, 0.020, 0.020, 0.038, 0.14),
    cheekLockR: createAnimeHairSpikeGeo(0.24, 0.040, 0.020, 0.020, -0.038, -0.14),
    templeLock: createAnimeHairSpikeGeo(0.20, 0.044, 0.022, 0.012, 0.0),
    backHairLong: createAnimeHairSpikeGeo(0.60, 0.078, 0.036, -0.052, 0.0),
    ponytailCenter: createAnimeHairSpikeGeo(0.54, 0.074, 0.036, -0.105, 0.0),
    ponytailSide: createAnimeHairSpikeGeo(0.46, 0.058, 0.028, -0.088, 0.0),
    beardMain: createAnimeHairSpikeGeo(0.24, 0.058, 0.028, 0.024, 0.0),
    beardSide: createAnimeHairSpikeGeo(0.16, 0.036, 0.020, 0.018, 0.0),
    mustacheLock: createAnimeHairSpikeGeo(0.096, 0.022, 0.014, 0.016, 0.034),
    // True feminine-profile tailored Hanfu collars, narrow scalloped cloud-shoulder mantle, cinched corset!
    femInnerCollar: createInnerHanfuCollarGeo(0.94, 'female'),
    femCollarL: createCurvedHanfuCollarGeo(0.94, 1, 'female'),
    femCollarR: createCurvedHanfuCollarGeo(0.94, -1, 'female'),
    femMantle: createFlushShoulderMantleGeo(0.94, 'female'),
    femWaistSash: createSculptedWaistSashGeo(0.94, 'female'),
    // Male / assassin tailored collars & high stand-collar
    maleInnerCollar: createInnerHanfuCollarGeo(0.98, 'hero'),
    assassinHighCollar: createInnerHanfuCollarGeo(0.98, 'hero', 0.048),
    maleCollarL: createCurvedHanfuCollarGeo(0.98, 1, 'hero'),
    maleCollarR: createCurvedHanfuCollarGeo(0.98, -1, 'hero'),
    maleMantle: createFlushShoulderMantleGeo(0.98, 'hero'),
    maleWaistSash: createSculptedWaistSashGeo(0.98, 'hero'),
    maleCrossStrap: createCurvedCrossStrapGeo(0.98, 1),
    lamellarPauldron: createSculptedPauldronGeo(true),
    // Sleek layered 流仙裙: inner sky-ivory pleated gown (botR=0.36) framed OUTSIDE by azure lotus overskirt panels (botR=0.41..0.46)!
    fairyInnerSkirt: createPleatedInnerSkirtGeo(0.126, 0.36, 0.86, 16, 1.06),
    yueruPleatedSkirt: createPleatedInnerSkirtGeo(0.128, 0.295, 0.37, 16, 1.12),
    fairyRibbonArch: createFairyRibbonArchGeo(),
    frontApronLong: createFlowingCoatTailGeo(1.06, 0.146, 0.41, 0.76, 'frontV'),
    frontApronShort: createFlowingCoatTailGeo(0.90, 0.138, 0.25, 0.44, 'frontV'),
    sideSkirtPanel: createFlowingCoatTailGeo(1.24, 0.148, 0.43, 0.74, 'sideSplit'),
    backSwallowLong: createFlowingCoatTailGeo(1.78, 0.152, 0.46, 0.86, 'backSwallowtail'),
    backSwallowMid: createFlowingCoatTailGeo(1.62, 0.146, 0.34, 0.68, 'backSwallowtail'),
    // Slender-arm-matched gossamer water-sleeve (topR=0.036 hugs slender female elbow cleanly!)
    bellSleeveFairy: createBellSleeveGeo(0.036, 0.124, 0.28),
    bellSleeveDao: createBellSleeveGeo(0.060, 0.145, 0.28),
    halfMask: createSculptedHalfMaskGeo(),
  };
  return cachedSharedProtoAssets;
}

function mountEyesAndEars(
  headGrp: THREE.Group,
  skullY: number,
  headScale: number,
  eyeR: AnimeEyeRigGeometries,
  eyeL: AnimeEyeRigGeometries,
  irisTex: THREE.Texture,
  earGeo: THREE.BufferGeometry,
  skinMat: THREE.Material,
  browHex: string,
  lashHex = '#221520',
  irisEmissiveIntensity = 0.44,
): { eyeGroupL: THREE.Group; eyeGroupR: THREE.Group } {
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.setScalar(headScale * 0.82);
    ear.position.set(s * 0.088 * headScale, skullY - 0.014 * headScale, -0.010 * headScale);
    ear.rotation.y = s * 0.28;
    headGrp.add(ear);
  }

  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#d4cac6',
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0.0,
    roughness: 0.82,
    metalness: 0.0,
  });
  // Unlit painted Genshin/Donghua anime jewel iris (stays deeply colored & razor-crisp under ANY studio lighting — ZERO white specular washout!)
  const irisMat = new THREE.MeshBasicMaterial({
    map: irisTex,
    color: '#ffffff',
    transparent: true,
    alphaTest: 0.05,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.06,
    clearcoat: 0.8,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
  });
  void irisEmissiveIntensity;
  const lashMat = new THREE.MeshStandardMaterial({ color: lashHex, roughness: 0.55 });
  const foldMat = new THREE.MeshStandardMaterial({ color: '#9c6258', roughness: 0.72 });
  const browMat = new THREE.MeshStandardMaterial({ color: browHex, roughness: 0.55 });

  const container = new THREE.Group();
  container.position.y = skullY;
  container.scale.setScalar(headScale);
  headGrp.add(container);

  const buildOne = (set: AnimeEyeRigGeometries, name: string) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(set.center);
    g.add(
      new THREE.Mesh(set.sclera, scleraMat),
      new THREE.Mesh(set.iris, irisMat),
      new THREE.Mesh(set.cornea, corneaMat),
      new THREE.Mesh(set.upperLash, lashMat),
      new THREE.Mesh(set.lowerLash, lashMat),
      new THREE.Mesh(set.eyelidFold, foldMat),
    );
    container.add(g, new THREE.Mesh(set.brow, browMat));
    return g;
  };

  const eyeGroupR = buildOne(eyeR, 'protoEyeR');
  const eyeGroupL = buildOne(eyeL, 'protoEyeL');
  return { eyeGroupL, eyeGroupR };
}

function addLushFringeAndSideLocks(
  headGrp: THREE.Group,
  a: SharedProtoAssets,
  hairMat: THREE.Material,
  skullY: number,
  headScale: number,
  style: 'parted_feminine' | 'swept_martial' | 'shadow_asym' | 'wild_elder',
): void {
  const configs: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; rot: [number, number, number]; s: number }> =
    style === 'parted_feminine'
      ? [
          // Airy feathered parted 八字刘海 sweeping organically down from crown over forehead & framing jaw!
          { geo: a.bangWhisp, pos: [-0.012, 0.095, 0.072], rot: [0.05, -0.14, -0.22], s: 0.96 },
          { geo: a.bangWhisp, pos: [0.012, 0.095, 0.072], rot: [0.05, 0.14, 0.22], s: 0.96 },
          { geo: a.bangSweepL, pos: [-0.026, 0.092, 0.068], rot: [0.04, -0.26, -0.18], s: 1.08 },
          { geo: a.bangSweepR, pos: [0.026, 0.092, 0.068], rot: [0.04, 0.26, 0.18], s: 1.08 },
          { geo: a.bangMid, pos: [-0.048, 0.084, 0.062], rot: [0.03, -0.44, -0.10], s: 1.10 },
          { geo: a.bangMid, pos: [0.048, 0.084, 0.062], rot: [0.03, 0.44, 0.10], s: 1.10 },
          { geo: a.bangOuter, pos: [-0.068, 0.072, 0.048], rot: [0.02, -0.68, -0.04], s: 1.08 },
          { geo: a.bangOuter, pos: [0.068, 0.072, 0.048], rot: [0.02, 0.68, 0.04], s: 1.08 },
          { geo: a.cheekLockL, pos: [-0.076, 0.056, 0.030], rot: [0.04, -0.88, -0.08], s: 1.02 },
          { geo: a.cheekLockR, pos: [0.076, 0.056, 0.030], rot: [0.04, 0.88, 0.08], s: 1.02 },
          { geo: a.templeLock, pos: [-0.088, 0.048, 0.004], rot: [0.02, -1.28, -0.02], s: 1.04 },
          { geo: a.templeLock, pos: [0.088, 0.048, 0.004], rot: [0.02, 1.28, 0.02], s: 1.04 },
        ]
      : style === 'swept_martial'
        ? [
            // Spirited sweeping feathered martial bangs flowing naturally from crown over temples!
            { geo: a.bangWhisp, pos: [-0.009, 0.096, 0.072], rot: [0.05, -0.10, -0.20], s: 0.98 },
            { geo: a.bangSweepL, pos: [-0.027, 0.092, 0.068], rot: [0.04, -0.26, -0.20], s: 1.10 },
            { geo: a.bangSweepR, pos: [0.022, 0.092, 0.068], rot: [0.04, 0.24, 0.20], s: 1.06 },
            { geo: a.bangMid, pos: [-0.049, 0.084, 0.060], rot: [0.03, -0.46, -0.10], s: 1.08 },
            { geo: a.bangMid, pos: [0.047, 0.084, 0.060], rot: [0.03, 0.46, 0.10], s: 1.08 },
            { geo: a.bangOuter, pos: [-0.068, 0.070, 0.046], rot: [0.02, -0.70, -0.04], s: 1.06 },
            { geo: a.bangOuter, pos: [0.068, 0.070, 0.046], rot: [0.02, 0.70, 0.04], s: 1.06 },
            { geo: a.cheekLockL, pos: [-0.076, 0.054, 0.028], rot: [0.03, -0.88, -0.07], s: 0.96 },
            { geo: a.cheekLockR, pos: [0.076, 0.054, 0.028], rot: [0.03, 0.88, 0.07], s: 0.96 },
            { geo: a.templeLock, pos: [-0.088, 0.046, 0.002], rot: [0.02, -1.30, -0.02], s: 1.02 },
            { geo: a.templeLock, pos: [0.088, 0.046, 0.002], rot: [0.02, 1.30, 0.02], s: 1.02 },
          ]
        : style === 'shadow_asym'
          ? [
              // Handsome windswept asymmetrical shadow bangs flowing down from crown over brow!
              { geo: a.bangSweepL, pos: [-0.015, 0.094, 0.071], rot: [0.05, -0.14, -0.24], s: 1.10 },
              { geo: a.bangSweepL, pos: [-0.038, 0.090, 0.064], rot: [0.04, -0.34, -0.18], s: 1.12 },
              { geo: a.bangCenter, pos: [0.014, 0.094, 0.070], rot: [0.05, 0.12, -0.14], s: 1.04 },
              { geo: a.bangSweepR, pos: [0.039, 0.088, 0.062], rot: [0.04, 0.36, 0.14], s: 1.06 },
              { geo: a.bangOuter, pos: [-0.066, 0.074, 0.048], rot: [0.02, -0.66, -0.08], s: 1.08 },
              { geo: a.bangOuter, pos: [0.066, 0.074, 0.048], rot: [0.02, 0.66, 0.08], s: 1.06 },
              { geo: a.cheekLockL, pos: [-0.084, 0.054, 0.030], rot: [0.02, -0.94, -0.04], s: 0.96 },
              { geo: a.cheekLockR, pos: [0.084, 0.054, 0.030], rot: [0.02, 0.94, 0.04], s: 0.94 },
              { geo: a.templeLock, pos: [-0.094, 0.046, 0.002], rot: [0.02, -1.32, 0.02], s: 1.06 },
              { geo: a.templeLock, pos: [0.094, 0.046, 0.002], rot: [0.02, 1.32, -0.02], s: 1.06 },
            ]
          : [
              // Wild windswept silver-haired Sword Saint bangs & temples
              { geo: a.bangSweepL, pos: [-0.024, 0.086, 0.070], rot: [0.04, -0.24, -0.16], s: 1.04 },
              { geo: a.bangSweepR, pos: [0.024, 0.086, 0.070], rot: [0.04, 0.24, 0.16], s: 1.04 },
              { geo: a.bangOuter, pos: [-0.056, 0.070, 0.050], rot: [0.04, -0.58, -0.12], s: 1.06 },
              { geo: a.bangOuter, pos: [0.056, 0.070, 0.050], rot: [0.04, 0.58, 0.12], s: 1.06 },
              { geo: a.cheekLockL, pos: [-0.086, 0.048, 0.026], rot: [0.04, -0.98, 0.04], s: 0.94 },
              { geo: a.cheekLockR, pos: [0.086, 0.048, 0.026], rot: [0.04, 0.98, -0.04], s: 0.94 },
              { geo: a.templeLock, pos: [-0.094, 0.040, -0.002], rot: [0.03, -1.34, 0.04], s: 1.05 },
              { geo: a.templeLock, pos: [0.094, 0.040, -0.002], rot: [0.03, 1.34, -0.04], s: 1.05 },
            ];

  for (const cfg of configs) {
    const m = new THREE.Mesh(cfg.geo, hairMat);
    m.scale.setScalar(headScale * cfg.s);
    m.position.set(cfg.pos[0] * headScale, skullY + cfg.pos[1] * headScale, cfg.pos[2] * headScale);
    m.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    m.castShadow = true;
    headGrp.add(m);
  }
}

/**
 * Builds commercial Xianxia Donghua / Genshin-grade 3D hero prototypes for
 * 赵灵儿 / 林月如 / 玄影 / 酒剑仙 — luminous painted faces, sparkling jewel eyes,
 * sculpted slender feminine / athletic swordsman silhouettes, flowing garments & iconic weapons!
 */
export function buildDistinctHeroPrototype(id: DistinctHeroId): DistinctPrototypeVisuals {
  const a = getProtoAssets();
  const headGroup = new THREE.Group();
  const torsoGroup = new THREE.Group();
  const pelvisGroup = new THREE.Group();
  const weaponGroup = new THREE.Group();
  const animatedRibbons: THREE.Object3D[] = [];

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#ecc468',
    emissive: new THREE.Color('#66420e'),
    emissiveIntensity: 0.18,
    roughness: 0.22,
    metalness: 0.90,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: '#d8e4f0',
    emissive: new THREE.Color('#283c4c'),
    emissiveIntensity: 0.12,
    roughness: 0.20,
    metalness: 0.92,
  });
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: '#fff8f2',
    emissive: new THREE.Color('#5a4842'),
    emissiveIntensity: 0.14,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 1.0,
  });
  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: '#9e7a44',
    emissive: new THREE.Color('#32200a'),
    emissiveIntensity: 0.10,
    roughness: 0.34,
    metalness: 0.84,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    map: a.steelPbr.map,
    bumpMap: a.steelPbr.bumpMap,
    bumpScale: 0.02,
    roughnessMap: a.steelPbr.roughnessMap,
    color: '#e4f0fa',
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.50,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: a.leatherPbr.map,
    bumpMap: a.leatherPbr.bumpMap,
    bumpScale: 0.022,
    roughnessMap: a.leatherPbr.roughnessMap,
    color: '#342a26',
    roughness: 0.68,
    metalness: 0.10,
  });

  if (id === 'hero_linger') {
    // ===== ① 赵灵儿 · 女娲后人（仙灵绝美少女 + 飞仙双髻珠玉步摇 + 轻纱广袖青白流仙裙 + 仙女披帛 + 天蛇灵杖） =====
    const headScale = 1.18;
    const skullY = 0.118;
    const skinMat = makeSkinMat('#d8a490', '#e0766c', 0.14);
    const faceMat = makeFaceMat(a.faceLinger, '#e0766c', 0.14);
    const hairMat = makeHairMat('#17213a', '#7cc4ff', 0.28);

    const pearlSilk = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothLingerIvory,
      normalMap: a.brocadeNrm,
      normalScale: 0.42,
      sheenColor: '#b8e4ff',
      emissive: '#0e2436',
      emissiveIntensity: 0.02,
      roughness: 0.64,
      doubleSide: true,
    });
    const azureBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothLingerAzure,
      normalMap: a.brocadeNrm,
      normalScale: 0.68,
      sheenColor: '#98e4ff',
      emissive: '#0c3058',
      emissiveIntensity: 0.04,
      roughness: 0.54,
      doubleSide: true,
    });
    const deepSapphireTrim = makeCraftClothMat({
      color: '#1b4f8c',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.72,
      sheenColor: '#76d2ff',
      emissive: '#0a2244',
      emissiveIntensity: 0.04,
      roughness: 0.48,
      doubleSide: true,
    });
    const aquaJade = new THREE.MeshPhysicalMaterial({
      color: '#2ad6c6',
      emissive: new THREE.Color('#107876'),
      emissiveIntensity: 0.34,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const gossamerSilk = new THREE.MeshPhysicalMaterial({
      color: '#4eb4f0',
      sheen: 0.65,
      sheenColor: new THREE.Color('#c8f2ff'),
      emissive: new THREE.Color('#145080'),
      emissiveIntensity: 0.08,
      roughness: 0.38,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Graceful sculpted feminine neck + Donghua maiden head + large luminous sapphire eyes
    const neck = new THREE.Mesh(a.femaleNeckGeo, skinMat);
    neck.position.y = 0.018;
    const skull = new THREE.Mesh(a.femaleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    const { eyeGroupL, eyeGroupR } = mountEyesAndEars(
      headGroup,
      skullY,
      headScale,
      a.femaleEyeR,
      a.femaleEyeL,
      a.irisLinger,
      a.earGeo,
      skinMat,
      '#242a44',
      '#1e182a',
      0.44,
    );

    // Voluminous glossy hair cap + 12-lock feathered airy bangs & cheek-framing locks
    const hairCap = new THREE.Mesh(a.femaleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'parted_feminine');

    // Refined classical fairy twin buns (飞仙双髻 — graceful tucked oval loops with pearl-jade 步摇 hairpins!)
    for (const s of [-1, 1]) {
      const bunPivot = new THREE.Group();
      bunPivot.position.set(s * 0.072 * headScale, skullY + 0.088 * headScale, -0.032 * headScale);
      bunPivot.rotation.set(-0.14, s * 0.24, s * -0.44);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.038 * headScale, 16, 12), hairMat);
      bun.scale.set(0.88, 1.24, 0.92);
      const bunBand = new THREE.Mesh(new THREE.TorusGeometry(0.036 * headScale, 0.0055, 8, 22), goldMat);
      bunBand.rotation.x = Math.PI / 2;
      bunBand.position.y = -0.012 * headScale;
      const pearlPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.105 * headScale, 6), goldMat);
      pearlPin.rotation.z = s * 0.72;
      pearlPin.position.set(s * 0.022 * headScale, 0.014 * headScale, 0.008 * headScale);
      const pearlHead = new THREE.Mesh(new THREE.SphereGeometry(0.010 * headScale, 10, 8), pearlMat);
      pearlHead.position.set(s * 0.052 * headScale, 0.036 * headScale, 0.012 * headScale);
      const bunJade = new THREE.Mesh(new THREE.OctahedronGeometry(0.011 * headScale, 0), aquaJade);
      bunJade.scale.set(0.85, 1.35, 0.65);
      bunJade.position.set(s * 0.026 * headScale, -0.006 * headScale, 0.030 * headScale);
      bunPivot.add(bun, bunBand, pearlPin, pearlHead, bunJade);

      const bunRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.28), gossamerSilk);
      bunRibbon.position.set(s * 0.106 * headScale, skullY - 0.032 * headScale, -0.044 * headScale);
      bunRibbon.rotation.set(0.10, s * 0.18, s * 0.16);
      headGroup.add(bunPivot, bunRibbon);
      animatedRibbons.push(bunRibbon);
    }

    // Delicate Silver-Gold & Pearl-Jade Lotus Crown Tiara (精致女娲莲玉发饰)
    const tiaraArc = new THREE.Mesh(new THREE.TorusGeometry(0.056 * headScale, 0.0038, 8, 24, Math.PI * 0.68), goldMat);
    tiaraArc.position.set(0, skullY + 0.088 * headScale, 0.036 * headScale);
    tiaraArc.rotation.set(Math.PI / 2 - 0.28, 0, Math.PI * 0.16);
    headGroup.add(tiaraArc);
    for (let i = -1; i <= 1; i++) {
      const petal = new THREE.Mesh(
        new THREE.ConeGeometry(0.0085, i === 0 ? 0.034 : 0.024, 6),
        i === 0 ? aquaJade : pearlMat,
      );
      petal.scale.set(1.0, 1.0, 0.45);
      petal.position.set(i * 0.018 * headScale, skullY + (0.095 - Math.abs(i) * 0.004) * headScale, (0.072 - Math.abs(i) * 0.008) * headScale);
      petal.rotation.z = -i * 0.26;
      petal.rotation.x = 0.18;
      headGroup.add(petal);
    }

    // Lush 11-strand cascading waist-length dark-sapphire back hair curtain
    for (let i = 0; i < 11; i++) {
      const t = i / 10 - 0.5;
      const lock = new THREE.Mesh(a.backHairLong, hairMat);
      lock.scale.setScalar(headScale * (0.94 + Math.cos(t * 2.5) * 0.16));
      lock.position.set(t * 0.175 * headScale, skullY + 0.034 * headScale, (-0.072 - (0.25 - t * t) * 0.065) * headScale);
      lock.rotation.set(0.14, Math.PI + t * 0.46, t * 0.08);
      lock.castShadow = true;
      headGroup.add(lock);
    }

    // Slender Feminine Bodice + Flush Female Hanfu Cross-Collar + Petite Scalloped Cloud-Shoulder Drape!
    const femTorso = createSeamlessTorsoSkinnedMesh('female', pearlSilk);
    femTorso.mesh.position.y = -0.09;
    torsoGroup.add(femTorso.mesh);

    const innerCollar = new THREE.Mesh(a.femInnerCollar, pearlSilk);
    innerCollar.position.set(0, -0.09, 0.002);
    const collarL = new THREE.Mesh(a.femCollarL, deepSapphireTrim);
    collarL.position.set(0, -0.09, 0.005);
    const collarR = new THREE.Mesh(a.femCollarR, deepSapphireTrim);
    collarR.position.set(0, -0.09, 0.005);
    const cloudMantle = new THREE.Mesh(a.femMantle, azureBrocade);
    cloudMantle.position.set(0, -0.09, 0.0);
    cloudMantle.castShadow = true;

    const chestClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.020, 0), aquaJade);
    chestClasp.scale.set(1.0, 1.38, 0.44);
    chestClasp.position.set(0, 0.305, 0.128);
    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0038, 8, 20), goldMat);
    chestRing.position.copy(chestClasp.position);
    torsoGroup.add(innerCollar, collarL, collarR, cloudMantle, chestClasp, chestRing);

    // Ethereal S-curved floating fairy silk ribbon behind shoulders (仙女披帛)
    const silkArch = new THREE.Mesh(a.fairyRibbonArch, gossamerSilk);
    torsoGroup.add(silkArch);
    animatedRibbons.push(silkArch);

    // Cinched Hourglass Sapphire-Gold Corset + Dreamy Multi-Layered 流仙裙 (ZERO leg poke-through!)
    const waistCorset = new THREE.Mesh(a.femWaistSash, deepSapphireTrim);
    const goldBeltTop = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.0048, 8, 30), goldMat);
    goldBeltTop.rotation.x = Math.PI / 2;
    goldBeltTop.scale.set(1.00, 0.80, 1.0);
    goldBeltTop.position.y = 0.088;
    const goldBeltBot = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.0052, 8, 30), goldMat);
    goldBeltBot.rotation.x = Math.PI / 2;
    goldBeltBot.scale.set(1.00, 0.80, 1.0);
    goldBeltBot.position.y = 0.010;
    const jadePendant = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0062, 8, 20), aquaJade);
    jadePendant.position.set(0, -0.036, 0.126);
    const jadeKnot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), goldMat);
    jadeKnot.position.set(0, 0.010, 0.124);

    // Full A-line sky-ivory pleated 流仙裙 + vibrant azure lotus overskirt layers cleanly framing OUTSIDE!
    const innerSkirt = new THREE.Mesh(a.fairyInnerSkirt, pearlSilk);
    innerSkirt.position.y = 0.018;
    innerSkirt.castShadow = true;

    const frontLotusApron = new THREE.Mesh(a.frontApronLong, azureBrocade);
    frontLotusApron.scale.set(0.98, 0.94, 1.06);
    frontLotusApron.position.set(0, 0.018, 0.022);
    frontLotusApron.castShadow = true;

    const leftLotusPanel = new THREE.Mesh(a.sideSkirtPanel, azureBrocade);
    leftLotusPanel.rotation.y = Math.PI / 2;
    leftLotusPanel.scale.set(1.02, 0.98, 1.02);
    leftLotusPanel.position.y = 0.016;
    leftLotusPanel.castShadow = true;

    const rightLotusPanel = new THREE.Mesh(a.sideSkirtPanel, azureBrocade);
    rightLotusPanel.rotation.y = -Math.PI / 2;
    rightLotusPanel.scale.set(1.02, 0.98, 1.02);
    rightLotusPanel.position.y = 0.016;
    rightLotusPanel.castShadow = true;

    const backLotusTrail = new THREE.Mesh(a.backSwallowLong, deepSapphireTrim);
    backLotusTrail.rotation.y = Math.PI;
    backLotusTrail.scale.set(1.04, 1.04, 1.04);
    backLotusTrail.position.y = 0.018;
    backLotusTrail.castShadow = true;

    pelvisGroup.add(
      waistCorset,
      goldBeltTop,
      goldBeltBot,
      jadeKnot,
      jadePendant,
      innerSkirt,
      frontLotusApron,
      leftLotusPanel,
      rightLotusPanel,
      backLotusTrail,
    );

    // Twin front hanging pearl-sky silk waist tassels with gold tips
    for (const s of [-1, 1]) {
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.48), gossamerSilk);
      sash.position.set(s * 0.062, -0.24, 0.148);
      sash.rotation.set(-0.08, 0, s * 0.08);
      pelvisGroup.add(sash);
      animatedRibbons.push(sash);
    }

    // Gossamer Translucent Flowing Water-Sleeves (轻纱广袖) sized seamlessly to slender female arms!
    const buildFairySleeve = () => {
      const g = new THREE.Group();
      const outerBell = new THREE.Mesh(a.bellSleeveFairy, gossamerSilk);
      const innerSilk = new THREE.Mesh(a.bellSleeveFairy, pearlSilk);
      innerSilk.scale.set(0.84, 0.86, 0.84);
      innerSilk.position.y = 0.012;
      const goldCuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0040, 8, 20), goldMat);
      goldCuff.rotation.x = Math.PI / 2;
      goldCuff.position.y = 0.026;
      const pearlCuff = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 6), pearlMat);
      pearlCuff.position.set(0, 0.026, 0.040);
      g.add(outerBell, innerSilk, goldCuff, pearlCuff);
      return g;
    };
    const rSleeveGroup = buildFairySleeve();
    const lSleeveGroup = buildFairySleeve();

    // Ornate 天蛇灵杖 (Lacquered jade-rosewood shaft + sculpted gilded lotus-serpent crescent + luminous spirit orb!)
    // Balanced grip position so bottom ferrule rests near ankle & luminous aqua ring frames cleanly beside head!
    const staffWood = new THREE.MeshStandardMaterial({
      color: '#4c2c20',
      roughness: 0.42,
      metalness: 0.28,
    });
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 1.54, 12), staffWood);
    staffShaft.position.y = 0.20;
    const ferrule = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.07, 10), goldMat);
    ferrule.rotation.x = Math.PI;
    ferrule.position.y = -0.60;
    for (const ry of [-0.26, 0.22, 0.72]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0040, 8, 18), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = ry;
      weaponGroup.add(band);
    }
    const serpentRing = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.013, 10, 28), goldMat);
    serpentRing.position.y = 1.07;
    const serpentHalo = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.0075, 8, 26, Math.PI * 1.25), goldMat);
    serpentHalo.position.y = 1.08;
    serpentHalo.rotation.z = -0.52;
    const serpentFinial = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.12, 6), goldMat);
    serpentFinial.position.y = 1.26;
    const spiritPearl = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 2), aquaJade);
    spiritPearl.position.y = 1.07;
    const staffTassel = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.20, 10), gossamerSilk);
    staffTassel.position.set(0, 0.84, 0);
    weaponGroup.add(staffShaft, ferrule, serpentRing, serpentHalo, serpentFinial, spiritPearl, staffTassel);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      eyeGroupL,
      eyeGroupR,
      bodyPalette: {
        upperArmHex: '#c4e2f6',
        foreArmHex: '#7cc2ee',
        pantsHex: '#a4d0ec',
        bootHex: '#3c88c4',
        skinHex: '#d8a490',
        trimHex: '#2878be',
        accentHex: '#2ad6c6',
        femaleScale: true,
      },
      animatedRibbons,
    };
  }

  if (id === 'hero_yueru') {
    // ===== ② 林月如 · 江南明珠女侠（飒爽绝美女体 + 凌云高马尾金凤冠 + 绯红鎏金云肩百褶短裙劲装 + 越女金蛇剑） =====
    const headScale = 1.18;
    const skullY = 0.118;
    const skinMat = makeSkinMat('#d49d84', '#de7464', 0.14);
    const faceMat = makeFaceMat(a.faceYueru, '#de7464', 0.14);
    const hairMat = makeHairMat('#26121a', '#df7690', 0.28);

    const ivorySilk = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothYueruIvory,
      normalMap: a.brocadeNrm,
      normalScale: 0.45,
      sheenColor: '#f8dcd0',
      emissive: '#22120e',
      emissiveIntensity: 0.02,
      roughness: 0.62,
      doubleSide: true,
    });
    const crimsonBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothYueruCrimson,
      normalMap: a.brocadeNrm,
      normalScale: 0.72,
      sheenColor: '#f68ca6',
      emissive: '#340612',
      emissiveIntensity: 0.04,
      roughness: 0.52,
      doubleSide: true,
    });
    const wineBurgundy = makeCraftClothMat({
      color: '#621428',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.68,
      sheenColor: '#f48aa4',
      emissive: '#2a0812',
      emissiveIntensity: 0.05,
      roughness: 0.48,
      doubleSide: true,
    });
    const rubyGem = new THREE.MeshPhysicalMaterial({
      color: '#f0284c',
      emissive: new THREE.Color('#9e0e2a'),
      emissiveIntensity: 0.40,
      roughness: 0.12,
      clearcoat: 1.0,
    });

    // Graceful sculpted feminine neck + lively Jiangnan beauty head + bright ruby-amber eyes
    const neck = new THREE.Mesh(a.femaleNeckGeo, skinMat);
    neck.position.y = 0.018;
    const skull = new THREE.Mesh(a.femaleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    const { eyeGroupL, eyeGroupR } = mountEyesAndEars(
      headGroup,
      skullY,
      headScale,
      a.femaleEyeR,
      a.femaleEyeL,
      a.irisYueru,
      a.earGeo,
      skinMat,
      '#341620',
      '#241218',
      0.46,
    );

    const hairCap = new THREE.Mesh(a.femaleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'swept_martial');

    // Ornate High Martial Ponytail + Sculpted 金凤发冠 (Golden Phoenix Crown) + Fluttering Crimson Ribbons!
    const highBun = new THREE.Mesh(new THREE.SphereGeometry(0.044 * headScale, 16, 12), hairMat);
    highBun.position.set(0, skullY + 0.106 * headScale, -0.056 * headScale);
    const goldCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * headScale, 0.044 * headScale, 0.040 * headScale, 20, 1, true), goldMat);
    goldCrown.position.copy(highBun.position);
    const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.037 * headScale, 0.0042, 8, 22), goldMat);
    crownRim.rotation.x = Math.PI / 2;
    crownRim.position.set(0, skullY + 0.125 * headScale, -0.056 * headScale);
    // Swept phoenix wings on gold crown
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.068 * headScale, 5), goldMat);
      wing.scale.set(1.0, 1.0, 0.30);
      wing.position.set(s * 0.044 * headScale, skullY + 0.124 * headScale, -0.048 * headScale);
      wing.rotation.set(-0.18, s * 0.22, s * -0.78);
      headGroup.add(wing);
    }
    const phoenixPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.22 * headScale, 8), goldMat);
    phoenixPin.rotation.z = Math.PI / 2 - 0.12;
    phoenixPin.position.set(0, skullY + 0.114 * headScale, -0.054 * headScale);
    const phoenixGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.016 * headScale, 0), rubyGem);
    phoenixGem.scale.set(1.0, 1.35, 0.45);
    phoenixGem.position.set(0, skullY + 0.106 * headScale, 0.056 * headScale);
    headGroup.add(highBun, goldCrown, crownRim, phoenixPin, phoenixGem);

    const ponyGrp = new THREE.Group();
    ponyGrp.position.set(0, skullY + 0.102 * headScale, -0.088 * headScale);
    const mainTail = new THREE.Mesh(a.ponytailCenter, hairMat);
    mainTail.scale.setScalar(headScale * 1.12);
    mainTail.rotation.set(0.24, Math.PI, 0);
    mainTail.castShadow = true;
    ponyGrp.add(mainTail);
    for (const i of [-3, -2, -1, 1, 2, 3]) {
      const tail = new THREE.Mesh(a.ponytailSide, hairMat);
      tail.scale.setScalar(headScale * (1.06 - Math.abs(i) * 0.08));
      tail.position.set(i * 0.014 * headScale, -Math.abs(i) * 0.004, -Math.abs(i) * 0.006);
      tail.rotation.set(0.26 + Math.abs(i) * 0.035, Math.PI + i * 0.18, i * 0.07);
      tail.castShadow = true;
      ponyGrp.add(tail);
    }
    for (const s of [-1, 1]) {
      const headRib = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.42), crimsonBrocade);
      headRib.position.set(s * 0.034, -0.20, -0.032);
      headRib.rotation.set(0.22, s * 0.12, s * 0.16);
      ponyGrp.add(headRib);
    }
    headGroup.add(ponyGrp);
    animatedRibbons.push(ponyGrp);

    // Fitted Hourglass Jiangnan Martial Bodice + Flush Crimson Lapels + Narrow Scalloped Cloud-Shoulder Capelet!
    const femTorso = createSeamlessTorsoSkinnedMesh('female', ivorySilk);
    femTorso.mesh.position.y = -0.09;
    torsoGroup.add(femTorso.mesh);

    const innerCollar = new THREE.Mesh(a.femInnerCollar, ivorySilk);
    innerCollar.position.set(0, -0.09, 0.002);
    const collarL = new THREE.Mesh(a.femCollarL, crimsonBrocade);
    collarL.position.set(0, -0.09, 0.005);
    const collarR = new THREE.Mesh(a.femCollarR, crimsonBrocade);
    collarR.position.set(0, -0.09, 0.005);
    const martialMantle = new THREE.Mesh(a.femMantle, crimsonBrocade);
    martialMantle.position.set(0, -0.09, 0.0);
    martialMantle.castShadow = true;
    const chestBrooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), rubyGem);
    chestBrooch.scale.set(1.0, 1.35, 0.44);
    chestBrooch.position.set(0, 0.305, 0.128);
    const chestRim = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0038, 8, 18), goldMat);
    chestRim.position.copy(chestBrooch.position);
    torsoGroup.add(innerCollar, collarL, collarR, martialMantle, chestBrooch, chestRim);

    // Cinched Burgundy-Gold Waist Corset + Layered Scalloped Pleated Crimson Martial Skirt!
    const waistCorset = new THREE.Mesh(a.femWaistSash, wineBurgundy);
    const beltGoldTop = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.0052, 8, 28), goldMat);
    beltGoldTop.rotation.x = Math.PI / 2;
    beltGoldTop.scale.set(1.00, 0.80, 1.0);
    beltGoldTop.position.y = 0.082;
    const beltGoldBot = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.0055, 8, 28), goldMat);
    beltGoldBot.rotation.x = Math.PI / 2;
    beltGoldBot.scale.set(1.00, 0.80, 1.0);
    beltGoldBot.position.y = 0.008;
    const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), rubyGem);
    beltBuckle.scale.set(1.15, 1.0, 0.44);
    beltBuckle.position.set(0, 0.036, 0.124);
    const beltBuckleFrame = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 8, 18), goldMat);
    beltBuckleFrame.position.copy(beltBuckle.position);

    // Full pleated flared crimson martial skirt (replaces flat thin strip!) + layered embroidered brocade panels
    const pleatedSkirt = new THREE.Mesh(a.yueruPleatedSkirt, crimsonBrocade);
    pleatedSkirt.position.y = 0.015;
    pleatedSkirt.castShadow = true;

    const frontTasset = new THREE.Mesh(a.frontApronShort, wineBurgundy);
    frontTasset.scale.set(0.82, 0.94, 1.04);
    frontTasset.position.set(0, 0.016, 0.016);
    frontTasset.castShadow = true;

    const sideSkirtL = new THREE.Mesh(a.sideSkirtPanel, crimsonBrocade);
    sideSkirtL.rotation.y = Math.PI / 2;
    sideSkirtL.scale.set(0.92, 0.78, 0.94);
    sideSkirtL.position.y = 0.015;
    sideSkirtL.castShadow = true;

    const sideSkirtR = new THREE.Mesh(a.sideSkirtPanel, crimsonBrocade);
    sideSkirtR.rotation.y = -Math.PI / 2;
    sideSkirtR.scale.set(0.92, 0.78, 0.94);
    sideSkirtR.position.y = 0.015;
    sideSkirtR.castShadow = true;

    const backTail = new THREE.Mesh(a.backSwallowMid, wineBurgundy);
    backTail.rotation.y = Math.PI;
    backTail.scale.set(0.94, 0.96, 0.96);
    backTail.position.y = 0.015;
    backTail.castShadow = true;

    pelvisGroup.add(
      waistCorset,
      beltGoldTop,
      beltGoldBot,
      beltBuckle,
      beltBuckleFrame,
      pleatedSkirt,
      frontTasset,
      sideSkirtL,
      sideSkirtR,
      backTail,
    );

    for (const s of [-1, 1]) {
      const hipRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.44), crimsonBrocade);
      hipRibbon.position.set(s * 0.145, -0.20, -0.02);
      hipRibbon.rotation.set(0.06, s * 0.35, s * 0.16);
      pelvisGroup.add(hipRibbon);
      animatedRibbons.push(hipRibbon);
    }

    // Slender Fitted Crimson-Gold Martial Arm Bracers (sized for slender female forearms!)
    const buildMartialBracer = () => {
      const g = new THREE.Group();
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.21, 16, 1, true), crimsonBrocade);
      wrap.position.y = -0.115;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.0042, 8, 20), goldMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = -0.014;
      const botRim = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0038, 8, 20), goldMat);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = -0.22;
      g.add(wrap, topRim, botRim);
      return g;
    };
    const rSleeveGroup = buildMartialBracer();
    const lSleeveGroup = buildMartialBracer();

    // Sleek Gold-Trimmed Riding Boot Top Cuff (replaces ugly clunky gold knee-balls!)
    const buildRidingBootTrim = () => {
      const g = new THREE.Group();
      const cuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.0042, 8, 20), goldMat);
      cuffRim.rotation.x = Math.PI / 2;
      cuffRim.position.y = -0.022;
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.009, 0), rubyGem);
      jewel.scale.set(0.85, 1.25, 0.45);
      jewel.position.set(0, -0.022, 0.048);
      g.add(cuffRim, jewel);
      return g;
    };
    const rLegAccentGroup = buildRidingBootTrim();
    const lLegAccentGroup = buildRidingBootTrim();

    // Bespoke Weapon: 越女金蛇剑 (Gleaming Phoenix-Wing Crimson-Gold Jian + flowing crimson tassel)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.22, 10), wineBurgundy);
    grip.position.y = -0.05;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), goldMat);
    pommel.position.y = -0.17;
    const swordTassel = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.18, 8), crimsonBrocade);
    swordTassel.position.y = -0.27;
    const guardWing = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.012, 8, 24, Math.PI), goldMat);
    guardWing.position.y = 0.07;
    const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), rubyGem);
    guardGem.position.y = 0.075;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.022, 1.00, 4), steelMat);
    blade.scale.set(1, 1, 0.25);
    blade.rotation.y = Math.PI / 4;
    blade.position.y = 0.58;
    const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0075, 0.88, 4), goldMat);
    fuller.scale.set(1, 1, 0.48);
    fuller.rotation.y = Math.PI / 4;
    fuller.position.y = 0.55;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.22, 4), steelMat);
    tip.scale.set(1, 1, 0.25);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.19;
    weaponGroup.add(grip, pommel, swordTassel, guardWing, guardGem, blade, fuller, tip);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      rLegAccentGroup,
      lLegAccentGroup,
      eyeGroupL,
      eyeGroupR,
      bodyPalette: {
        upperArmHex: '#dec8bc',
        foreArmHex: '#9c1832',
        pantsHex: '#361420',
        bootHex: '#721428',
        skinHex: '#d49d84',
        trimHex: '#b41c38',
        accentHex: '#ecc468',
        femaleScale: true,
      },
      animatedRibbons,
    };
  }

  if (id === 'hero_xuanying') {
    // ===== ③ 玄影 · 蜀山暗影剑客（冷峻俊美翠瞳 + 贴面玄铁银纹半面罩 + 高领墨靛银纹劲装 + 叠片单肩甲 + 青冥暗影剑） =====
    const headScale = 1.14;
    const skullY = 0.124;
    const skinMat = makeSkinMat('#ca987c', '#c26c56', 0.14);
    const faceMat = makeFaceMat(a.faceXuanying, '#c26c56', 0.14);
    const hairMat = makeHairMat('#121a2a', '#5ce0d0', 0.28);

    const indigoBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothXuanyingIndigo,
      normalMap: a.brocadeNrm,
      normalScale: 0.72,
      sheenColor: '#66e4d2',
      emissive: '#081a24',
      emissiveIntensity: 0.05,
      roughness: 0.54,
      doubleSide: true,
    });
    const deepCharcoalTrim = makeCraftClothMat({
      color: '#18232f',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.72,
      sheenColor: '#56ccb8',
      emissive: '#07111a',
      emissiveIntensity: 0.05,
      roughness: 0.52,
      doubleSide: true,
    });
    const forgedIronArmor = new THREE.MeshStandardMaterial({
      map: a.ironTex,
      normalMap: a.ironNrm,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: '#46586b',
      emissive: new THREE.Color('#0a1822'),
      emissiveIntensity: 0.08,
      roughness: 0.30,
      metalness: 0.86,
      side: THREE.DoubleSide,
    });
    const obsidianMaskMat = new THREE.MeshPhysicalMaterial({
      color: '#1b2634',
      roughness: 0.26,
      metalness: 0.78,
      clearcoat: 0.55,
      emissive: new THREE.Color('#0a1a24'),
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
    });
    const jadeGlow = new THREE.MeshPhysicalMaterial({
      color: '#30e8c2',
      emissive: new THREE.Color('#14927a'),
      emissiveIntensity: 0.46,
      roughness: 0.14,
      clearcoat: 1.0,
    });

    // Sculpted athletic neck + handsome swordsman head + sharp glowing emerald-jade eyes
    const neck = new THREE.Mesh(a.maleNeckGeo, skinMat);
    neck.position.y = 0.018;
    const skull = new THREE.Mesh(a.maleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    const { eyeGroupL, eyeGroupR } = mountEyesAndEars(
      headGroup,
      skullY,
      headScale,
      a.maleEyeR,
      a.maleEyeL,
      a.irisXuanying,
      a.earGeo,
      skinMat,
      '#141e2e',
      '#101824',
      0.50,
    );

    // Form-Fitting Sculpted Obsidian-Silver Half-Mask with Luminous Jade Filigree Trim (ZERO blocky cylinder!)
    const maskMesh = new THREE.Mesh(a.halfMask.maskGeo, obsidianMaskMat);
    maskMesh.scale.setScalar(headScale);
    maskMesh.position.y = skullY;
    const maskTrim = new THREE.Mesh(a.halfMask.trimGeo, jadeGlow);
    maskTrim.scale.setScalar(headScale);
    maskTrim.position.y = skullY;
    headGroup.add(maskMesh, maskTrim);

    // Voluminous dark-indigo hair + windswept asymmetrical shadow bangs + layered assassin ponytail!
    const hairCap = new THREE.Mesh(a.maleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'shadow_asym');

    const tailClasp = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * headScale, 0.025 * headScale, 0.028 * headScale, 12), silverMat);
    tailClasp.position.set(0, skullY + 0.028 * headScale, -0.096 * headScale);
    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, skullY + 0.024 * headScale, -0.100 * headScale);
    const lowTail = new THREE.Mesh(a.ponytailCenter, hairMat);
    lowTail.scale.setScalar(headScale * 0.96);
    lowTail.rotation.set(0.18, Math.PI, 0);
    lowTail.castShadow = true;
    tailGrp.add(lowTail);
    for (const s of [-1, 1]) {
      const sideTail = new THREE.Mesh(a.ponytailSide, hairMat);
      sideTail.scale.setScalar(headScale * 0.84);
      sideTail.position.set(s * 0.018 * headScale, -0.008, -0.005);
      sideTail.rotation.set(0.20, Math.PI + s * 0.22, s * 0.08);
      tailGrp.add(sideTail);
    }
    headGroup.add(tailClasp, tailGrp);
    animatedRibbons.push(tailGrp);

    // Tailored High-Collar Midnight-Indigo Assassin Coat + Sleek Forged-Iron Lamellar Left Pauldron!
    const assassinTorso = createSeamlessTorsoSkinnedMesh('hero', indigoBrocade);
    assassinTorso.mesh.position.y = -0.09;
    torsoGroup.add(assassinTorso.mesh);

    // High stand-up assassin collar frames his lower jaw/mask seamlessly (kills exposed thick white neck!)
    const innerCollar = new THREE.Mesh(a.assassinHighCollar, deepCharcoalTrim);
    innerCollar.position.y = -0.09;
    const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.0042, 8, 26), silverMat);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.position.set(0, 0.542, 0.002);
    const collarL = new THREE.Mesh(a.maleCollarL, deepCharcoalTrim);
    collarL.position.y = -0.09;
    const collarR = new THREE.Mesh(a.maleCollarR, deepCharcoalTrim);
    collarR.position.y = -0.09;
    const mantle = new THREE.Mesh(a.maleMantle, deepCharcoalTrim);
    mantle.position.y = -0.09;
    mantle.castShadow = true;
    const crossStrap = new THREE.Mesh(a.maleCrossStrap, leatherMat);
    crossStrap.position.y = -0.09;

    // Refined sleek sculpted forged-iron lamellar left pauldron (tucked clean, NOT a giant blob!)
    const leftPauldron = new THREE.Mesh(a.lamellarPauldron, forgedIronArmor);
    leftPauldron.scale.set(0.88, 0.84, 0.88);
    leftPauldron.position.set(0.208, 0.432, 0.0);
    leftPauldron.rotation.set(0, 0, -0.20);
    leftPauldron.castShadow = true;
    const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.0048, 8, 20, Math.PI * 1.05), jadeGlow);
    pauldronTrim.position.set(0.215, 0.430, 0.008);
    pauldronTrim.rotation.set(0.16, 0.24, -0.44);

    const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), jadeGlow);
    chestEmblem.scale.set(0.95, 1.38, 0.46);
    chestEmblem.position.set(0, 0.34, 0.144);
    const chestBuckle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0046, 8, 20), silverMat);
    chestBuckle.position.copy(chestEmblem.position);
    torsoGroup.add(innerCollar, collarRim, collarL, collarR, mantle, crossStrap, leftPauldron, pauldronTrim, chestEmblem, chestBuckle);

    // Compact Sleek Crossed Assassin Back Scabbards tucked cleanly behind upper back (ZERO tall antennae above head!)
    for (const s of [-1, 1]) {
      const scab = createSculptedScabbardGroup(leatherMat, silverMat);
      scab.scale.setScalar(0.54);
      scab.position.set(s * 0.03, -0.04, -0.155);
      scab.rotation.set(0.06, 0, s * 0.54);
      torsoGroup.add(scab);
    }

    // Tailored Obsidian-Silver Belt + Dramatic Layered Swallowtail Assassin Coat-Tails
    const belt = new THREE.Mesh(a.maleWaistSash, forgedIronArmor);
    const beltJade = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), jadeGlow);
    beltJade.scale.set(1.2, 0.88, 0.45);
    beltJade.position.set(0, 0.04, 0.148);
    const beltFrame = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 8, 20), silverMat);
    beltFrame.position.copy(beltJade.position);

    const frontTail = new THREE.Mesh(a.frontApronShort, deepCharcoalTrim);
    frontTail.position.set(0, 0.015, 0.010);
    frontTail.castShadow = true;
    const leftCoat = new THREE.Mesh(a.sideSkirtPanel, indigoBrocade);
    leftCoat.rotation.y = Math.PI / 2;
    leftCoat.scale.set(1.0, 0.96, 1.0);
    leftCoat.position.y = 0.015;
    const rightCoat = new THREE.Mesh(a.sideSkirtPanel, indigoBrocade);
    rightCoat.rotation.y = -Math.PI / 2;
    rightCoat.scale.set(1.0, 0.96, 1.0);
    rightCoat.position.y = 0.015;
    const backSwallow = new THREE.Mesh(a.backSwallowLong, indigoBrocade);
    backSwallow.rotation.y = Math.PI;
    backSwallow.position.y = 0.015;
    backSwallow.castShadow = true;
    pelvisGroup.add(belt, beltJade, beltFrame, frontTail, leftCoat, rightCoat, backSwallow);

    // Forged-Iron & Glowing Jade Assassin Vambraces on Forearms
    const buildShadowBracer = () => {
      const g = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.22, 16, 1, true), forgedIronArmor);
      plate.position.y = -0.125;
      const trimTop = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.0045, 8, 18), jadeGlow);
      trimTop.rotation.x = Math.PI / 2;
      trimTop.position.y = -0.02;
      const trimBot = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.0040, 8, 18), silverMat);
      trimBot.rotation.x = Math.PI / 2;
      trimBot.position.y = -0.23;
      g.add(plate, trimTop, trimBot);
      return g;
    };
    const rSleeveGroup = buildShadowBracer();
    const lSleeveGroup = buildShadowBracer();

    // Sleek Forged-Iron & Silver-Jade Assassin Knee Guards (replaces clashing yellow-gold kneecaps!)
    const buildShadowShinGuard = () => {
      const g = new THREE.Group();
      const kneePlate = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), forgedIronArmor);
      kneePlate.rotation.x = Math.PI / 2;
      kneePlate.scale.set(0.92, 0.42, 1.18);
      kneePlate.position.set(0, -0.016, 0.056);
      const cuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0045, 8, 20), silverMat);
      cuffRim.rotation.x = Math.PI / 2;
      cuffRim.position.set(0, -0.026, 0);
      const jadeStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.010, 0), jadeGlow);
      jadeStud.scale.set(0.85, 1.3, 0.45);
      jadeStud.position.set(0, -0.016, 0.072);
      g.add(kneePlate, cuffRim, jadeStud);
      return g;
    };
    const rLegAccentGroup = buildShadowShinGuard();
    const lLegAccentGroup = buildShadowShinGuard();

    // Bespoke Weapon: 青冥暗影窄刃剑 (Polished Damascus steel narrow blade + luminous emerald-jade spine core!)
    const shadowBladeJade = new THREE.MeshStandardMaterial({
      color: '#64ffe0',
      emissive: new THREE.Color('#22d8b4'),
      emissiveIntensity: 0.92,
      roughness: 0.14,
      metalness: 0.35,
    });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.24, 10), leatherMat);
    grip.position.y = -0.05;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), silverMat);
    pommel.position.y = -0.175;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.020, 0.034), silverMat);
    guard.position.y = 0.07;
    const guardCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), shadowBladeJade);
    guardCore.position.y = 0.072;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.025, 1.06, 4), steelMat);
    blade.scale.set(1, 1, 0.26);
    blade.rotation.y = Math.PI / 4;
    blade.position.y = 0.61;
    const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.010, 0.96, 4), shadowBladeJade);
    fuller.scale.set(1, 1, 0.50);
    fuller.rotation.y = Math.PI / 4;
    fuller.position.y = 0.60;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.24, 4), steelMat);
    tip.scale.set(1, 1, 0.26);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.26;
    weaponGroup.add(grip, pommel, guard, guardCore, blade, fuller, tip);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      rLegAccentGroup,
      lLegAccentGroup,
      eyeGroupL,
      eyeGroupR,
      bodyPalette: {
        upperArmHex: '#1d3444',
        foreArmHex: '#243444',
        pantsHex: '#15202c',
        bootHex: '#1d2a36',
        skinHex: '#ca987c',
        trimHex: '#30e8c2',
        accentHex: '#30e8c2',
        femaleScale: false,
      },
      animatedRibbons,
    };
  }

  // ===== ④ 师尊 · 酒剑仙（豪迈银发长髯蜀山剑圣 + 暖赭金墨鹤氅宽袖道袍 + 朱漆大酒葫芦 + 古青铜桃木剑） =====
  const headScale = 1.10;
  const skullY = 0.128;
  const skinMat = makeSkinMat('#dca884', '#c87256', 0.16);
  const faceMat = makeFaceMat(a.faceWineMaster, '#c87256', 0.16);
  const silverHair = makeHairMat('#cfd8e6', '#ffffff', 0.34);

  const hempInnerRobe = makeCraftClothMat({
    color: '#ffffff',
    pbr: a.clothWineHemp,
    normalMap: a.brocadeNrm,
    normalScale: 0.68,
    sheenColor: '#f2e0c4',
    emissive: '#2c2014',
    emissiveIntensity: 0.05,
    roughness: 0.68,
    doubleSide: true,
  });
  const ochreDaoRobe = makeCraftClothMat({
    color: '#ffffff',
    pbr: a.clothWineOchre,
    normalMap: a.brocadeNrm,
    normalScale: 0.88,
    sheenColor: '#f8cb7e',
    emissive: '#341c08',
    emissiveIntensity: 0.06,
    roughness: 0.58,
    doubleSide: true,
  });
  const inkDaoTrim = makeCraftClothMat({
    color: '#2c2a30',
    map: a.brocadeTex,
    normalMap: a.brocadeNrm,
    normalScale: 0.85,
    sheenColor: '#d4b47c',
    emissive: '#141218',
    emissiveIntensity: 0.05,
    roughness: 0.60,
    doubleSide: true,
  });
  const crimsonSash = makeCraftClothMat({
    color: '#a8261e',
    map: a.brocadeTex,
    normalMap: a.brocadeNrm,
    normalScale: 0.72,
    sheenColor: '#ff9678',
    emissive: '#380a08',
    emissiveIntensity: 0.06,
    roughness: 0.52,
    doubleSide: true,
  });

  const neck = new THREE.Mesh(a.maleNeckGeo, skinMat);
  neck.position.y = 0.018;
  const skull = new THREE.Mesh(a.maleHeadGeo, faceMat);
  skull.scale.setScalar(headScale);
  skull.position.y = skullY;
  skull.castShadow = true;
  headGroup.add(neck, skull);
  const { eyeGroupL, eyeGroupR } = mountEyesAndEars(
    headGroup,
    skullY,
    headScale,
    a.maleEyeR,
    a.maleEyeL,
    a.irisWineMaster,
    a.earGeo,
    skinMat,
    '#c8d2e2',
    '#2a2428',
    0.34,
  );

  const hairCap = new THREE.Mesh(a.maleHairCapGeo, silverHair);
  hairCap.scale.setScalar(headScale);
  hairCap.position.y = skullY;
  const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.044 * headScale, 14, 10), silverHair);
  topBun.position.set(0, skullY + 0.114 * headScale, -0.048 * headScale);
  const daoCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * headScale, 0.044 * headScale, 0.052 * headScale, 16, 1, true), antiqueBronze);
  daoCrown.position.copy(topBun.position);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.25 * headScale, 8), goldMat);
  pin.rotation.z = Math.PI / 2;
  pin.position.copy(topBun.position);
  headGroup.add(hairCap, topBun, daoCrown, pin);
  addLushFringeAndSideLocks(headGroup, a, silverHair, skullY, headScale, 'wild_elder');

  const beard = new THREE.Mesh(a.beardMain, silverHair);
  beard.scale.setScalar(headScale * 1.10);
  beard.position.set(0, skullY - 0.088 * headScale, 0.074 * headScale);
  beard.rotation.x = 0.08;
  for (const s of [-1, 1]) {
    const bSide = new THREE.Mesh(a.beardSide, silverHair);
    bSide.scale.setScalar(headScale);
    bSide.position.set(s * 0.032 * headScale, skullY - 0.076 * headScale, 0.066 * headScale);
    bSide.rotation.set(0.08, s * 0.22, s * -0.14);
    headGroup.add(bSide);
  }
  const mustL = new THREE.Mesh(a.mustacheLock, silverHair);
  mustL.scale.setScalar(headScale);
  mustL.position.set(-0.015 * headScale, skullY - 0.052 * headScale, 0.084 * headScale);
  mustL.rotation.set(0.10, -0.25, -0.35);
  const mustR = new THREE.Mesh(a.mustacheLock, silverHair);
  mustR.scale.setScalar(headScale);
  mustR.position.set(0.015 * headScale, skullY - 0.052 * headScale, 0.084 * headScale);
  mustR.rotation.set(0.10, 0.25, 0.35);
  headGroup.add(beard, mustL, mustR);

  for (let i = 0; i < 7; i++) {
    const t = i / 6 - 0.5;
    const mane = new THREE.Mesh(a.backHairLong, silverHair);
    mane.scale.setScalar(headScale * 0.78);
    mane.position.set(t * 0.15 * headScale, skullY + 0.038 * headScale, -0.078 * headScale);
    mane.rotation.set(0.20, Math.PI + t * 0.5, t * 0.14);
    headGroup.add(mane);
  }

  const sageTorso = createSeamlessTorsoSkinnedMesh('robe', hempInnerRobe);
  sageTorso.mesh.position.y = -0.09;
  torsoGroup.add(sageTorso.mesh);

  const daoInnerCollar = new THREE.Mesh(a.maleInnerCollar, hempInnerRobe);
  daoInnerCollar.position.y = -0.09;
  const daoCollarL = new THREE.Mesh(a.maleCollarL, ochreDaoRobe);
  daoCollarL.position.y = -0.09;
  const daoCollarR = new THREE.Mesh(a.maleCollarR, ochreDaoRobe);
  daoCollarR.position.y = -0.09;
  const daoMantle = new THREE.Mesh(a.maleMantle, inkDaoTrim);
  daoMantle.position.y = -0.09;
  daoMantle.castShadow = true;
  const daoStrap = new THREE.Mesh(a.maleCrossStrap, crimsonSash);
  daoStrap.position.y = -0.09;
  torsoGroup.add(daoInnerCollar, daoCollarL, daoCollarR, daoMantle, daoStrap);

  const gourdMat = new THREE.MeshPhysicalMaterial({
    color: '#a83416',
    sheen: 0.45,
    sheenColor: new THREE.Color('#ffbe6a'),
    emissive: new THREE.Color('#421204'),
    emissiveIntensity: 0.12,
    roughness: 0.28,
    clearcoat: 0.78,
  });
  const gourdGrp = new THREE.Group();
  const gBot = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 12), gourdMat);
  const gTop = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 12), gourdMat);
  gTop.position.y = 0.160;
  const gCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.05, 10), antiqueBronze);
  gCap.position.y = 0.252;
  const gCord = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 8, 18), crimsonSash);
  gCord.rotation.x = Math.PI / 2;
  gCord.position.y = 0.090;
  const gTassel = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.18, 8), crimsonSash);
  gTassel.position.set(0.08, -0.06, 0);
  gourdGrp.add(gBot, gTop, gCap, gCord, gTassel);
  gourdGrp.position.set(0.18, 0.18, -0.18);
  gourdGrp.rotation.set(0.22, 0.28, -0.44);
  torsoGroup.add(gourdGrp);

  const wineBelt = new THREE.Mesh(a.maleWaistSash, crimsonSash);
  const beltJade = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 18), goldMat);
  beltJade.position.set(0, 0.04, 0.155);

  const frontDaoApron = new THREE.Mesh(a.frontApronLong, ochreDaoRobe);
  frontDaoApron.position.y = 0.015;
  frontDaoApron.castShadow = true;

  const sideDaoL = new THREE.Mesh(a.sideSkirtPanel, hempInnerRobe);
  sideDaoL.rotation.y = Math.PI / 2;
  sideDaoL.scale.set(1.02, 1.06, 1.02);
  sideDaoL.position.y = 0.015;
  sideDaoL.castShadow = true;

  const sideDaoR = new THREE.Mesh(a.sideSkirtPanel, hempInnerRobe);
  sideDaoR.rotation.y = -Math.PI / 2;
  sideDaoR.scale.set(1.02, 1.06, 1.02);
  sideDaoR.position.y = 0.015;
  sideDaoR.castShadow = true;

  const backDaoRobe = new THREE.Mesh(a.backSwallowLong, inkDaoTrim);
  backDaoRobe.rotation.y = Math.PI;
  backDaoRobe.scale.set(1.04, 1.04, 1.04);
  backDaoRobe.position.y = 0.015;
  backDaoRobe.castShadow = true;

  pelvisGroup.add(wineBelt, beltJade, frontDaoApron, sideDaoL, sideDaoR, backDaoRobe);

  const buildDaoSleeve = () => {
    const g = new THREE.Group();
    const bell = new THREE.Mesh(a.bellSleeveDao, ochreDaoRobe);
    bell.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.006, 8, 18), inkDaoTrim);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.02;
    g.add(bell, cuff);
    return g;
  };
  const rSleeveGroup = buildDaoSleeve();
  const lSleeveGroup = buildDaoSleeve();

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 10), crimsonSash);
  grip.position.y = -0.05;
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.19, 8), antiqueBronze);
  guard.rotation.z = Math.PI / 2;
  guard.position.y = 0.07;
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.026, 0.98, 4), steelMat);
  blade.scale.set(1, 1, 0.28);
  blade.rotation.y = Math.PI / 4;
  blade.position.y = 0.57;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.22, 4), steelMat);
  tip.scale.set(1, 1, 0.28);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 1.17;
  weaponGroup.add(grip, guard, blade, tip);

  return {
    id,
    headGroup,
    torsoGroup,
    pelvisGroup,
    weaponGroup,
    rSleeveGroup,
    lSleeveGroup,
    eyeGroupL,
    eyeGroupR,
    bodyPalette: {
      upperArmHex: '#b89f7c',
      foreArmHex: '#9c5e1e',
      pantsHex: '#322820',
      bootHex: '#3e2c20',
      skinHex: '#dca884',
      trimHex: '#a8261e',
      accentHex: '#b66e22',
      femaleScale: false,
    },
    animatedRibbons,
  };
}
