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
 * Rich Honor-of-Kings / Donghua PBR silk & brocade material:
 * Uses real normal maps + woven drapery fold bump/roughness maps + subtle directional emissive
 * (0.04–0.07 instead of washed-out 0.22!) so natural shadows & highlights sculpt every garment fold!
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
  doubleSide?: boolean;
}): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color),
    map: opts.map ?? opts.pbr?.map,
    bumpMap: opts.pbr?.bumpMap,
    bumpScale: opts.pbr ? 0.018 : 0.01,
    roughnessMap: opts.pbr?.roughnessMap,
    normalMap: opts.normalMap,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.72, opts.normalScale ?? 0.72),
    roughness: opts.roughness ?? 0.64,
    metalness: opts.metalness ?? 0.06,
    sheen: 0.46,
    sheenColor: new THREE.Color(opts.sheenColor ?? '#ffffff'),
    sheenRoughness: 0.56,
    clearcoat: opts.clearcoat ?? 0.04,
    emissive: new THREE.Color(opts.emissive ?? opts.color),
    emissiveIntensity: opts.emissiveIntensity ?? 0.055,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  return mat;
}

function makeHairMat(colorHex: string, sheenHex: string, roughness = 0.36): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness,
    metalness: 0.08,
    sheen: 0.58,
    sheenColor: new THREE.Color(sheenHex),
    sheenRoughness: 0.42,
    clearcoat: 0.18,
    clearcoatRoughness: 0.34,
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 0.05,
    side: THREE.DoubleSide,
  });
}

function makeSkinMat(skinHex: string, sssHex: string, sssStrength: number): THREE.MeshPhysicalMaterial {
  return applyHumanSkinSss(
    new THREE.MeshPhysicalMaterial({
      color: skinHex,
      roughness: 0.60,
      metalness: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color('#ffe0cc'),
      sheenRoughness: 0.68,
      emissive: new THREE.Color('#382018'),
      emissiveIntensity: 0.11,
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
      roughness: 0.60,
      metalness: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color('#ffe0cc'),
      sheenRoughness: 0.68,
      emissive: new THREE.Color('#341d16'),
      emissiveIntensity: 0.10,
    }),
    sssHex,
    sssStrength,
  );
}

/** Graceful bell-flared Xianxia wide silk sleeve (广袖) mounted to elbow bone (y = 0..-0.26). */
function createBellSleeveGeo(topR = 0.056, botR = 0.132, len = 0.28): THREE.BufferGeometry {
  const segU = 22;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = 0.025 - v * len;
    const flare = Math.pow(v, 1.35);
    const r = THREE.MathUtils.lerp(topR, botR, flare);
    // Natural gravity drape elongates sleeve downward toward -Z (back/underside of arm)
    const droopZ = -flare * 0.052;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = u * Math.PI * 2;
      const pleat = Math.sin(ang * 6) * 0.006 * v;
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

function createPleatedInnerSkirtGeo(topR: number, botR: number, height: number, pleats: number): THREE.BufferGeometry {
  const segU = 40;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = -v * height;
    const flare = Math.pow(v, 1.2);
    const baseR = THREE.MathUtils.lerp(topR, botR, flare);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = u * Math.PI * 2;
      const pleatWave = Math.sin(ang * pleats) * (0.017 * v) + Math.cos(ang * pleats * 2) * (0.005 * v);
      const r = baseR + pleatWave;
      const x = Math.sin(ang) * r * 1.06;
      const z = Math.cos(ang) * r * 1.04;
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

interface SharedProtoAssets {
  femaleHeadGeo: THREE.BufferGeometry;
  femaleHairCapGeo: THREE.BufferGeometry;
  femaleEyeR: AnimeEyeRigGeometries;
  femaleEyeL: AnimeEyeRigGeometries;
  maleHeadGeo: THREE.BufferGeometry;
  maleHairCapGeo: THREE.BufferGeometry;
  maleEyeR: AnimeEyeRigGeometries;
  maleEyeL: AnimeEyeRigGeometries;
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
  // Bespoke 512x512 draped cloth PBR textures with embroidered gold hems & shadow folds
  clothLingerIvory: PbrTexSet;
  clothLingerAzure: PbrTexSet;
  clothYueruIvory: PbrTexSet;
  clothYueruCrimson: PbrTexSet;
  clothXuanyingIndigo: PbrTexSet;
  clothWineHemp: PbrTexSet;
  clothWineOchre: PbrTexSet;
  // Lush multi-shaped hair locks matching CharacterRig hero density
  bangCenter: THREE.BufferGeometry;
  bangSweepL: THREE.BufferGeometry;
  bangSweepR: THREE.BufferGeometry;
  bangMid: THREE.BufferGeometry;
  bangOuter: THREE.BufferGeometry;
  cheekLock: THREE.BufferGeometry;
  templeLock: THREE.BufferGeometry;
  backHairLong: THREE.BufferGeometry;
  ponytailCenter: THREE.BufferGeometry;
  ponytailSide: THREE.BufferGeometry;
  beardMain: THREE.BufferGeometry;
  beardSide: THREE.BufferGeometry;
  mustacheLock: THREE.BufferGeometry;
  // Sculpted Hanfu garment geometries (flush collars, cloud-shoulders, sashes, multi-panel skirts)
  femInnerCollar: THREE.BufferGeometry;
  femCollarL: THREE.BufferGeometry;
  femCollarR: THREE.BufferGeometry;
  femMantle: THREE.BufferGeometry;
  femWaistSash: THREE.BufferGeometry;
  maleInnerCollar: THREE.BufferGeometry;
  maleCollarL: THREE.BufferGeometry;
  maleCollarR: THREE.BufferGeometry;
  maleMantle: THREE.BufferGeometry;
  maleWaistSash: THREE.BufferGeometry;
  maleCrossStrap: THREE.BufferGeometry;
  lamellarPauldron: THREE.BufferGeometry;
  fairyInnerSkirt: THREE.BufferGeometry;
  frontApronLong: THREE.BufferGeometry;
  frontApronShort: THREE.BufferGeometry;
  sideSkirtPanel: THREE.BufferGeometry;
  backSwallowLong: THREE.BufferGeometry;
  backSwallowMid: THREE.BufferGeometry;
  bellSleeveFairy: THREE.BufferGeometry;
  bellSleeveDao: THREE.BufferGeometry;
}

let cachedSharedProtoAssets: SharedProtoAssets | null = null;

function getProtoAssets(): SharedProtoAssets {
  if (cachedSharedProtoAssets) return cachedSharedProtoAssets;
  cachedSharedProtoAssets = {
    femaleHeadGeo: createAnimeHeadGeometry({ variant: 'female' }),
    femaleHairCapGeo: createAnimeHairCapGeometry({ variant: 'female', volumeLift: 0.015 }),
    femaleEyeR: createAnimeEyeGeometrySet(-1, { variant: 'female' }),
    femaleEyeL: createAnimeEyeGeometrySet(1, { variant: 'female' }),
    maleHeadGeo: createAnimeHeadGeometry({ variant: 'hero' }),
    maleHairCapGeo: createAnimeHairCapGeometry({ variant: 'hero', volumeLift: 0.014 }),
    maleEyeR: createAnimeEyeGeometrySet(-1, { variant: 'hero' }),
    maleEyeL: createAnimeEyeGeometrySet(1, { variant: 'hero' }),
    earGeo: createEarGeometry(),
    faceLinger: createAnimeFaceTexture('female_linger'),
    faceYueru: createAnimeFaceTexture('female_yueru'),
    faceXuanying: createAnimeFaceTexture('ally'),
    faceWineMaster: createAnimeFaceTexture('elder_warm'),
    irisLinger: createAnimeIrisTexture('#1e9ce8', '#9cf0ff', '#091830'),
    irisYueru: createAnimeIrisTexture('#d43c2c', '#ffc86e', '#240a0e'),
    irisXuanying: createAnimeIrisTexture('#16b892', '#8cfbe0', '#071b18'),
    irisWineMaster: createAnimeIrisTexture('#be7824', '#ffd87a', '#1d1004'),
    brocadeTex: loadTiledTex(hanfuBrocadeUrl, true, 2, 2),
    brocadeNrm: loadTiledTex(hanfuBrocadeNrmUrl, false, 2, 2),
    ironTex: loadTiledTex(ironArmorUrl, true, 2, 2),
    ironNrm: loadTiledTex(ironArmorNrmUrl, false, 2, 2),
    steelPbr: createForgedSteelPbr(),
    leatherPbr: createLeatherPbr('#261d17'),
    clothLingerIvory: createWovenClothPbr('#edf6fc', '#b6d5ea', true, false),
    clothLingerAzure: createWovenClothPbr('#3ca2dc', '#1c5a8e', true, false),
    clothYueruIvory: createWovenClothPbr('#f4e8e2', '#d2b4aa', false, false),
    clothYueruCrimson: createWovenClothPbr('#c22848', '#681228', true, false),
    clothXuanyingIndigo: createWovenClothPbr('#23404f', '#101d28', true, true),
    clothWineHemp: createWovenClothPbr('#c9b392', '#8e7556', false, true),
    clothWineOchre: createWovenClothPbr('#b66e22', '#4a321e', true, true),
    // Rich multi-width hair bangs & framing locks
    bangCenter: createAnimeHairSpikeGeo(0.106, 0.036, 0.022, 0.015, -0.008),
    bangSweepL: createAnimeHairSpikeGeo(0.118, 0.038, 0.022, 0.017, -0.018),
    bangSweepR: createAnimeHairSpikeGeo(0.118, 0.038, 0.022, 0.017, 0.018),
    bangMid: createAnimeHairSpikeGeo(0.102, 0.035, 0.021, 0.015, 0.0),
    bangOuter: createAnimeHairSpikeGeo(0.128, 0.038, 0.022, 0.018, 0.0),
    cheekLock: createAnimeHairSpikeGeo(0.25, 0.044, 0.024, 0.016, 0.016),
    templeLock: createAnimeHairSpikeGeo(0.20, 0.046, 0.026, 0.010, 0.0),
    backHairLong: createAnimeHairSpikeGeo(0.56, 0.072, 0.034, -0.045, 0.0),
    ponytailCenter: createAnimeHairSpikeGeo(0.48, 0.064, 0.032, -0.095, 0.0),
    ponytailSide: createAnimeHairSpikeGeo(0.42, 0.052, 0.026, -0.080, 0.0),
    beardMain: createAnimeHairSpikeGeo(0.24, 0.058, 0.028, 0.024, 0.0),
    beardSide: createAnimeHairSpikeGeo(0.16, 0.036, 0.020, 0.018, 0.0),
    mustacheLock: createAnimeHairSpikeGeo(0.096, 0.022, 0.014, 0.016, 0.034),
    // Tailored flush Hanfu collars, cloud-shoulder mantles, sashes & layered skirts
    femInnerCollar: createInnerHanfuCollarGeo(0.80),
    femCollarL: createCurvedHanfuCollarGeo(0.80, 1),
    femCollarR: createCurvedHanfuCollarGeo(0.80, -1),
    femMantle: createFlushShoulderMantleGeo(0.80),
    femWaistSash: createSculptedWaistSashGeo(0.84),
    maleInnerCollar: createInnerHanfuCollarGeo(0.98),
    maleCollarL: createCurvedHanfuCollarGeo(0.98, 1),
    maleCollarR: createCurvedHanfuCollarGeo(0.98, -1),
    maleMantle: createFlushShoulderMantleGeo(0.98),
    maleWaistSash: createSculptedWaistSashGeo(0.98),
    maleCrossStrap: createCurvedCrossStrapGeo(0.98, 1),
    lamellarPauldron: createSculptedPauldronGeo(true),
    fairyInnerSkirt: createPleatedInnerSkirtGeo(0.156, 0.44, 0.84, 14),
    frontApronLong: createFlowingCoatTailGeo(0.92, 0.162, 0.29, 0.72, 'frontV'),
    frontApronShort: createFlowingCoatTailGeo(0.82, 0.156, 0.24, 0.48, 'frontV'),
    sideSkirtPanel: createFlowingCoatTailGeo(1.18, 0.164, 0.34, 0.68, 'sideSplit'),
    backSwallowLong: createFlowingCoatTailGeo(1.72, 0.166, 0.38, 0.82, 'backSwallowtail'),
    backSwallowMid: createFlowingCoatTailGeo(1.56, 0.160, 0.31, 0.64, 'backSwallowtail'),
    bellSleeveFairy: createBellSleeveGeo(0.052, 0.132, 0.27),
    bellSleeveDao: createBellSleeveGeo(0.060, 0.145, 0.28),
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
  lashHex = '#14111c',
): void {
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.setScalar(headScale * 0.88);
    ear.position.set(s * 0.085 * headScale, skullY - 0.012 * headScale, -0.008 * headScale);
    ear.rotation.y = s * 0.28;
    headGrp.add(ear);
  }

  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#f8f4f0',
    emissive: new THREE.Color('#2c2426'),
    emissiveIntensity: 0.12,
    roughness: 0.32,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    map: irisTex,
    color: '#e8f0f6',
    emissiveMap: irisTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.18,
    roughness: 0.20,
    transparent: true,
    alphaTest: 0.06,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.02,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
  });
  const lashMat = new THREE.MeshStandardMaterial({ color: lashHex, roughness: 0.42 });
  const foldMat = new THREE.MeshStandardMaterial({ color: '#aa7666', roughness: 0.65 });
  const browMat = new THREE.MeshStandardMaterial({ color: browHex, roughness: 0.42 });

  const container = new THREE.Group();
  container.position.y = skullY;
  container.scale.setScalar(headScale);
  headGrp.add(container);

  for (const set of [eyeR, eyeL]) {
    const g = new THREE.Group();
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
  }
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
          { geo: a.bangSweepL, pos: [-0.015, 0.084, 0.069], rot: [0.02, -0.18, -0.14], s: 0.96 },
          { geo: a.bangSweepR, pos: [0.015, 0.084, 0.069], rot: [0.02, 0.18, 0.14], s: 0.96 },
          { geo: a.bangMid, pos: [-0.036, 0.080, 0.062], rot: [0.02, -0.36, -0.12], s: 1.02 },
          { geo: a.bangMid, pos: [0.036, 0.080, 0.062], rot: [0.02, 0.36, 0.12], s: 1.02 },
          { geo: a.bangOuter, pos: [-0.060, 0.068, 0.048], rot: [0.02, -0.64, -0.06], s: 1.04 },
          { geo: a.bangOuter, pos: [0.060, 0.068, 0.048], rot: [0.02, 0.64, 0.06], s: 1.04 },
          { geo: a.cheekLock, pos: [-0.080, 0.050, 0.032], rot: [0.03, -0.92, 0.02], s: 1.06 },
          { geo: a.cheekLock, pos: [0.080, 0.050, 0.032], rot: [0.03, 0.92, -0.02], s: 1.06 },
          { geo: a.templeLock, pos: [-0.090, 0.042, 0.002], rot: [0.02, -1.30, 0.02], s: 1.04 },
          { geo: a.templeLock, pos: [0.090, 0.042, 0.002], rot: [0.02, 1.30, -0.02], s: 1.04 },
        ]
      : style === 'swept_martial'
        ? [
            { geo: a.bangCenter, pos: [-0.004, 0.086, 0.070], rot: [0.02, -0.08, -0.14], s: 0.98 },
            { geo: a.bangSweepL, pos: [-0.026, 0.083, 0.066], rot: [0.02, -0.26, -0.16], s: 1.04 },
            { geo: a.bangSweepR, pos: [0.022, 0.083, 0.066], rot: [0.02, 0.28, 0.18], s: 1.02 },
            { geo: a.bangMid, pos: [-0.046, 0.075, 0.058], rot: [0.02, -0.48, -0.10], s: 1.02 },
            { geo: a.bangMid, pos: [0.046, 0.075, 0.058], rot: [0.02, 0.48, 0.10], s: 1.02 },
            { geo: a.bangOuter, pos: [-0.065, 0.064, 0.045], rot: [0.02, -0.70, -0.06], s: 1.02 },
            { geo: a.bangOuter, pos: [0.065, 0.064, 0.045], rot: [0.02, 0.70, 0.06], s: 1.02 },
            { geo: a.cheekLock, pos: [-0.080, 0.048, 0.030], rot: [0.02, -0.92, 0.03], s: 0.94 },
            { geo: a.cheekLock, pos: [0.080, 0.048, 0.030], rot: [0.02, 0.92, -0.03], s: 0.94 },
            { geo: a.templeLock, pos: [-0.089, 0.040, 0.002], rot: [0.02, -1.32, 0.02], s: 1.00 },
            { geo: a.templeLock, pos: [0.089, 0.040, 0.002], rot: [0.02, 1.32, -0.02], s: 1.00 },
          ]
        : style === 'shadow_asym'
          ? [
              // Dramatic sweeping shadow bangs angling across one brow
              { geo: a.bangSweepL, pos: [-0.012, 0.085, 0.070], rot: [0.03, -0.10, -0.24], s: 1.12 },
              { geo: a.bangSweepL, pos: [-0.034, 0.082, 0.064], rot: [0.03, -0.34, -0.22], s: 1.14 },
              { geo: a.bangCenter, pos: [0.016, 0.085, 0.069], rot: [0.03, 0.12, -0.18], s: 1.06 },
              { geo: a.bangSweepR, pos: [0.038, 0.079, 0.061], rot: [0.02, 0.38, 0.10], s: 1.00 },
              { geo: a.bangOuter, pos: [-0.062, 0.068, 0.046], rot: [0.02, -0.66, -0.10], s: 1.06 },
              { geo: a.bangOuter, pos: [0.062, 0.068, 0.046], rot: [0.02, 0.66, 0.08], s: 1.02 },
              { geo: a.cheekLock, pos: [-0.082, 0.050, 0.030], rot: [0.02, -0.94, 0.02], s: 0.98 },
              { geo: a.cheekLock, pos: [0.082, 0.050, 0.030], rot: [0.02, 0.94, -0.02], s: 0.96 },
              { geo: a.templeLock, pos: [-0.091, 0.042, 0.002], rot: [0.02, -1.32, 0.02], s: 1.04 },
              { geo: a.templeLock, pos: [0.091, 0.042, 0.002], rot: [0.02, 1.32, -0.02], s: 1.04 },
            ]
          : [
              // Wild windswept silver-haired Sword Saint bangs & temples
              { geo: a.bangSweepL, pos: [-0.024, 0.084, 0.066], rot: [0.04, -0.24, -0.16], s: 1.04 },
              { geo: a.bangSweepR, pos: [0.024, 0.084, 0.066], rot: [0.04, 0.24, 0.16], s: 1.04 },
              { geo: a.bangOuter, pos: [-0.056, 0.070, 0.050], rot: [0.04, -0.58, -0.12], s: 1.06 },
              { geo: a.bangOuter, pos: [0.056, 0.070, 0.050], rot: [0.04, 0.58, 0.12], s: 1.06 },
              { geo: a.cheekLock, pos: [-0.084, 0.048, 0.026], rot: [0.04, -0.98, 0.04], s: 0.96 },
              { geo: a.cheekLock, pos: [0.084, 0.048, 0.026], rot: [0.04, 0.98, -0.04], s: 0.96 },
              { geo: a.templeLock, pos: [-0.092, 0.040, -0.002], rot: [0.03, -1.34, 0.04], s: 1.05 },
              { geo: a.templeLock, pos: [0.092, 0.040, -0.002], rot: [0.03, 1.34, -0.04], s: 1.05 },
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
 * Builds a genuinely distinct, Honor-of-Kings PBR sculpted 3D prototype for
 * 赵灵儿 / 林月如 / 玄影 / 酒剑仙 — each with unique face, lush multi-lock hair,
 * tailored normal-mapped Hanfu brocade/armor silhouettes, flowing sleeves, and signature weapons!
 */
export function buildDistinctHeroPrototype(id: DistinctHeroId): DistinctPrototypeVisuals {
  const a = getProtoAssets();
  const headGroup = new THREE.Group();
  const torsoGroup = new THREE.Group();
  const pelvisGroup = new THREE.Group();
  const weaponGroup = new THREE.Group();
  const animatedRibbons: THREE.Object3D[] = [];

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e8bc5c',
    emissive: new THREE.Color('#5a3a0c'),
    emissiveIntensity: 0.16,
    roughness: 0.24,
    metalness: 0.90,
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
    color: '#dce8f4',
    roughness: 0.22,
    metalness: 0.90,
    clearcoat: 0.42,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: a.leatherPbr.map,
    bumpMap: a.leatherPbr.bumpMap,
    bumpScale: 0.024,
    roughnessMap: a.leatherPbr.roughnessMap,
    color: '#4a382c',
    roughness: 0.72,
    metalness: 0.08,
  });

  if (id === 'hero_linger') {
    // ===== ① 赵灵儿 · 女娲后人（娇柔女体 + 双髻莲玉冠 + 交领云肩青白广袖流仙裙 + 飞仙披帛 + 天蛇灵杖） =====
    const headScale = 1.09;
    const skullY = 0.148;
    const skinMat = makeSkinMat('#f6d4c4', '#e88878', 0.22);
    const faceMat = makeFaceMat(a.faceLinger, '#e88878', 0.22);
    const hairMat = makeHairMat('#172038', '#5c96e0', 0.34);

    const whiteSilk = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothLingerIvory,
      normalMap: a.brocadeNrm,
      normalScale: 0.55,
      sheenColor: '#d2f0ff',
      emissive: '#223848',
      emissiveIntensity: 0.05,
      roughness: 0.62,
      doubleSide: true,
    });
    const azureBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothLingerAzure,
      normalMap: a.brocadeNrm,
      normalScale: 0.82,
      sheenColor: '#a8eaff',
      emissive: '#10385c',
      emissiveIntensity: 0.06,
      roughness: 0.56,
      doubleSide: true,
    });
    const deepSapphireTrim = makeCraftClothMat({
      color: '#1b4e82',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.90,
      sheenColor: '#86d8ff',
      emissive: '#0c2648',
      emissiveIntensity: 0.06,
      roughness: 0.48,
      doubleSide: true,
    });
    const aquaJade = new THREE.MeshPhysicalMaterial({
      color: '#2ad6c6',
      emissive: new THREE.Color('#0e6c6a'),
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.94,
      side: THREE.DoubleSide,
    });
    const ribbonSilk = new THREE.MeshPhysicalMaterial({
      color: '#6ec8f5',
      sheen: 0.65,
      sheenColor: new THREE.Color('#e0f8ff'),
      emissive: new THREE.Color('#1a5c88'),
      emissiveIntensity: 0.14,
      roughness: 0.36,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });

    // Petite feminine head, neck, ears, sculpted anime eyes
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 14), skinMat);
    neck.position.y = 0.024;
    const skull = new THREE.Mesh(a.femaleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    mountEyesAndEars(headGroup, skullY, headScale, a.femaleEyeR, a.femaleEyeL, a.irisLinger, a.earGeo, skinMat, '#1c243c');

    // Sealed hair cap + 10-lock parted feminine anime fringe & cheek locks
    const hairCap = new THREE.Mesh(a.femaleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'parted_feminine');

    // Twin classical fairy buns (双髻) with gold filigree & turquoise ribbons
    for (const s of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048 * headScale, 16, 12), hairMat);
      bun.position.set(s * 0.084 * headScale, skullY + 0.098 * headScale, -0.022 * headScale);
      bun.scale.set(0.96, 1.14, 0.96);
      const bunRing = new THREE.Mesh(new THREE.TorusGeometry(0.045 * headScale, 0.0085, 8, 20), goldMat);
      bunRing.position.copy(bun.position);
      bunRing.rotation.set(0.42, s * 0.32, s * 0.48);
      const bunJade = new THREE.Mesh(new THREE.OctahedronGeometry(0.016 * headScale, 0), aquaJade);
      bunJade.position.set(s * 0.094 * headScale, skullY + 0.095 * headScale, 0.020 * headScale);
      const bunRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.22, 0.005), ribbonSilk);
      bunRibbon.position.set(s * 0.118 * headScale, skullY + 0.005 * headScale, -0.036 * headScale);
      bunRibbon.rotation.z = s * 0.20;
      headGroup.add(bun, bunRing, bunJade, bunRibbon);
      animatedRibbons.push(bunRibbon);
    }
    // Ornate Lotus-Jade Forehead Tiara (女娲莲玉冠)
    const tiaraArc = new THREE.Mesh(new THREE.TorusGeometry(0.068 * headScale, 0.0055, 8, 20, Math.PI * 0.72), goldMat);
    tiaraArc.position.set(0, skullY + 0.088 * headScale, 0.024 * headScale);
    tiaraArc.rotation.set(Math.PI / 2 - 0.25, 0, Math.PI * 0.14);
    headGroup.add(tiaraArc);
    for (let i = -2; i <= 2; i++) {
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.048, 5), i === 0 ? aquaJade : goldMat);
      petal.position.set(i * 0.020 * headScale, skullY + (0.096 - Math.abs(i) * 0.006) * headScale, (0.068 - Math.abs(i) * 0.011) * headScale);
      petal.rotation.z = -i * 0.24;
      petal.rotation.x = 0.14;
      headGroup.add(petal);
    }
    // Lush 9-strand flowing waist-length back hair curtain
    for (let i = 0; i < 9; i++) {
      const t = i / 8 - 0.5;
      const lock = new THREE.Mesh(a.backHairLong, hairMat);
      lock.scale.setScalar(headScale * (0.96 + Math.cos(t * 2.4) * 0.14));
      lock.position.set(t * 0.16 * headScale, skullY + 0.034 * headScale, (-0.070 - (0.25 - t * t) * 0.06) * headScale);
      lock.rotation.set(0.14, Math.PI + t * 0.48, t * 0.10);
      lock.castShadow = true;
      headGroup.add(lock);
    }

    // Slender Feminine Bodice + Flush Tailored Hanfu V-Collar + Cloud-Shoulder Mantle (covers deltoid seam smoothly!)
    const femTorso = createSeamlessTorsoSkinnedMesh('female', whiteSilk);
    femTorso.mesh.position.y = -0.09;
    torsoGroup.add(femTorso.mesh);

    const innerCollar = new THREE.Mesh(a.femInnerCollar, whiteSilk);
    innerCollar.position.set(0, -0.09, 0.004);
    const collarL = new THREE.Mesh(a.femCollarL, deepSapphireTrim);
    collarL.position.set(0, -0.09, 0.009);
    const collarR = new THREE.Mesh(a.femCollarR, deepSapphireTrim);
    collarR.position.set(0, -0.09, 0.009);
    const cloudMantle = new THREE.Mesh(a.femMantle, azureBrocade);
    cloudMantle.position.set(0, -0.092, 0.0);
    cloudMantle.scale.set(0.96, 0.97, 0.95);
    cloudMantle.castShadow = true;
    const chestClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), aquaJade);
    chestClasp.scale.set(1.0, 1.35, 0.48);
    chestClasp.position.set(0, 0.30, 0.136);
    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 8, 18), goldMat);
    chestRing.position.copy(chestClasp.position);
    torsoGroup.add(innerCollar, collarL, collarR, cloudMantle, chestClasp, chestRing);

    // Floating fairy silk arch behind shoulders (仙女披帛)
    const silkArch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.013, 8, 28, Math.PI * 0.94), ribbonSilk);
    silkArch.position.set(0, 0.37, -0.14);
    silkArch.rotation.set(0.26, 0, -0.06);
    torsoGroup.add(silkArch);
    animatedRibbons.push(silkArch);

    // Sculpted sapphire-gold brocade waist corset + multi-layered lotus fairy gown (流仙裙)
    const waistCorset = new THREE.Mesh(a.femWaistSash, deepSapphireTrim);
    waistCorset.scale.set(1.0, 1.02, 0.96);
    const goldBeltRim = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.007, 8, 28), goldMat);
    goldBeltRim.rotation.x = Math.PI / 2;
    goldBeltRim.scale.set(1.02, 0.80, 1.0);
    goldBeltRim.position.y = 0.04;
    const jadePendant = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0075, 8, 18), aquaJade);
    jadePendant.position.set(0, -0.045, 0.138);

    // Inner pleated pearl-ivory silk skirt + 4 sculpted overlapping azure-gold lotus coat-tail panels!
    const innerSkirt = new THREE.Mesh(a.fairyInnerSkirt, whiteSilk);
    innerSkirt.position.y = 0.015;
    innerSkirt.castShadow = true;

    const frontLotusApron = new THREE.Mesh(a.frontApronLong, azureBrocade);
    frontLotusApron.scale.set(0.90, 0.94, 0.92);
    frontLotusApron.position.set(0, 0.02, 0.012);
    frontLotusApron.castShadow = true;

    const leftLotusPanel = new THREE.Mesh(a.sideSkirtPanel, azureBrocade);
    leftLotusPanel.rotation.y = Math.PI / 2;
    leftLotusPanel.scale.set(0.92, 0.96, 0.92);
    leftLotusPanel.position.y = 0.015;
    leftLotusPanel.castShadow = true;

    const rightLotusPanel = new THREE.Mesh(a.sideSkirtPanel, azureBrocade);
    rightLotusPanel.rotation.y = -Math.PI / 2;
    rightLotusPanel.scale.set(0.92, 0.96, 0.92);
    rightLotusPanel.position.y = 0.015;
    rightLotusPanel.castShadow = true;

    const backLotusTrail = new THREE.Mesh(a.backSwallowLong, deepSapphireTrim);
    backLotusTrail.rotation.y = Math.PI;
    backLotusTrail.scale.set(0.94, 1.0, 0.94);
    backLotusTrail.position.y = 0.015;
    backLotusTrail.castShadow = true;

    pelvisGroup.add(
      waistCorset,
      goldBeltRim,
      jadePendant,
      innerSkirt,
      frontLotusApron,
      leftLotusPanel,
      rightLotusPanel,
      backLotusTrail,
    );

    // Twin front hanging turquoise silk waist tassels
    for (const s of [-1, 1]) {
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.42, 0.005), ribbonSilk);
      sash.position.set(s * 0.068, -0.22, 0.145);
      sash.rotation.z = s * 0.07;
      pelvisGroup.add(sash);
      animatedRibbons.push(sash);
    }

    // Flowing Wide Bell Water-Sleeves (广袖) attached directly to elbows!
    const buildFairySleeve = () => {
      const g = new THREE.Group();
      const bell = new THREE.Mesh(a.bellSleeveFairy, azureBrocade);
      bell.castShadow = true;
      const goldCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0055, 8, 18), goldMat);
      goldCuff.rotation.x = Math.PI / 2;
      goldCuff.position.y = 0.018;
      g.add(bell, goldCuff);
      return g;
    };
    const rSleeveGroup = buildFairySleeve();
    const lSleeveGroup = buildFairySleeve();

    // Rich Contrasting 天蛇灵杖 (Antique dark rosewood-bronze shaft + sculpted gilded twin-serpent head + emerald jade orb!)
    const staffWood = new THREE.MeshStandardMaterial({
      color: '#4a2b1c',
      roughness: 0.48,
      metalness: 0.25,
    });
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 1.66, 12), staffWood);
    staffShaft.position.y = 0.56;
    for (const ry of [0.22, 0.68, 1.16]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.005, 8, 16), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = ry;
      weaponGroup.add(band);
    }
    const serpentRing = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.018, 10, 28), goldMat);
    serpentRing.position.y = 1.48;
    const serpentCrestL = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.012, 8, 24, Math.PI * 1.15), antiqueBronze);
    serpentCrestL.position.y = 1.49;
    serpentCrestL.rotation.z = -0.45;
    const serpentFinial = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 6), goldMat);
    serpentFinial.position.y = 1.70;
    const spiritPearl = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 2), aquaJade);
    spiritPearl.position.y = 1.48;
    const staffTassel = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.20, 8), ribbonSilk);
    staffTassel.position.set(0, 1.22, 0);
    weaponGroup.add(staffShaft, serpentRing, serpentCrestL, serpentFinial, spiritPearl, staffTassel);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      bodyPalette: {
        upperArmHex: '#dcebf6',
        foreArmHex: '#2f82bf',
        pantsHex: '#bcd8ee',
        bootHex: '#2a5884',
        skinHex: '#f6d4c4',
        trimHex: '#2c82c0',
        accentHex: '#2ad6c6',
        femaleScale: true,
      },
      animatedRibbons,
    };
  }

  if (id === 'hero_yueru') {
    // ===== ② 林月如 · 江南女侠（飒爽女体 + 凌云高马尾金凤冠 + 绯红鎏金云肩短打劲装 + 越女金蛇剑） =====
    const headScale = 1.09;
    const skullY = 0.148;
    const skinMat = makeSkinMat('#f4cdb6', '#e68470', 0.22);
    const faceMat = makeFaceMat(a.faceYueru, '#e68470', 0.22);
    const hairMat = makeHairMat('#26121a', '#c6627c', 0.34);

    const ivoryBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothYueruIvory,
      normalMap: a.brocadeNrm,
      normalScale: 0.62,
      sheenColor: '#ffe4dc',
      emissive: '#38221e',
      emissiveIntensity: 0.05,
      roughness: 0.62,
      doubleSide: true,
    });
    const crimsonBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothYueruCrimson,
      normalMap: a.brocadeNrm,
      normalScale: 0.88,
      sheenColor: '#ff9eb4',
      emissive: '#420a18',
      emissiveIntensity: 0.06,
      roughness: 0.54,
      doubleSide: true,
    });
    const wineBurgundy = makeCraftClothMat({
      color: '#5a1426',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.85,
      sheenColor: '#f08098',
      emissive: '#280812',
      emissiveIntensity: 0.05,
      roughness: 0.52,
      doubleSide: true,
    });
    const rubyGem = new THREE.MeshPhysicalMaterial({
      color: '#e8284a',
      emissive: new THREE.Color('#8e0e26'),
      emissiveIntensity: 0.34,
      roughness: 0.16,
      clearcoat: 0.96,
    });

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 14), skinMat);
    neck.position.y = 0.024;
    const skull = new THREE.Mesh(a.femaleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    mountEyesAndEars(headGroup, skullY, headScale, a.femaleEyeR, a.femaleEyeL, a.irisYueru, a.earGeo, skinMat, '#2a141c');

    const hairCap = new THREE.Mesh(a.femaleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'swept_martial');

    // Ornate High Martial Ponytail + Gold-Phoenix Hairpin Crown + Sweeping Crimson Headband Ribbon!
    const highBun = new THREE.Mesh(new THREE.SphereGeometry(0.048 * headScale, 16, 12), hairMat);
    highBun.position.set(0, skullY + 0.116 * headScale, -0.056 * headScale);
    const goldCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * headScale, 0.048 * headScale, 0.046 * headScale, 18, 1, true), goldMat);
    goldCrown.position.copy(highBun.position);
    const phoenixPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.25 * headScale, 8), goldMat);
    phoenixPin.rotation.z = Math.PI / 2 - 0.14;
    phoenixPin.position.set(0, skullY + 0.126 * headScale, -0.054 * headScale);
    const phoenixGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.021 * headScale, 0), rubyGem);
    phoenixGem.scale.set(1.1, 1.35, 0.5);
    phoenixGem.position.set(0, skullY + 0.122 * headScale, 0.054 * headScale);
    headGroup.add(highBun, goldCrown, phoenixPin, phoenixGem);

    const ponyGrp = new THREE.Group();
    ponyGrp.position.set(0, skullY + 0.110 * headScale, -0.090 * headScale);
    const mainTail = new THREE.Mesh(a.ponytailCenter, hairMat);
    mainTail.scale.setScalar(headScale * 1.12);
    mainTail.rotation.set(0.26, Math.PI, 0);
    mainTail.castShadow = true;
    ponyGrp.add(mainTail);
    for (const i of [-2, -1, 1, 2]) {
      const tail = new THREE.Mesh(a.ponytailSide, hairMat);
      tail.scale.setScalar(headScale * (1.06 - Math.abs(i) * 0.09));
      tail.position.set(i * 0.017 * headScale, 0, -Math.abs(i) * 0.006);
      tail.rotation.set(0.28 + Math.abs(i) * 0.04, Math.PI + i * 0.20, i * 0.08);
      tail.castShadow = true;
      ponyGrp.add(tail);
    }
    // Sweeping crimson silk hair-ribbons trailing behind ponytail!
    for (const s of [-1, 1]) {
      const headRib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.36, 0.005), crimsonBrocade);
      headRib.position.set(s * 0.036, -0.18, -0.035);
      headRib.rotation.set(0.24, 0, s * 0.16);
      ponyGrp.add(headRib);
    }
    headGroup.add(ponyGrp);
    animatedRibbons.push(ponyGrp);

    // Tailored Jiangnan Martial Bodice + Flush Crimson Cross-Collar + Embroidered Cloud-Shoulder Mantle
    const femTorso = createSeamlessTorsoSkinnedMesh('female', ivoryBrocade);
    femTorso.mesh.position.y = -0.09;
    torsoGroup.add(femTorso.mesh);

    const innerCollar = new THREE.Mesh(a.femInnerCollar, ivoryBrocade);
    innerCollar.position.set(0, -0.09, 0.004);
    const collarL = new THREE.Mesh(a.femCollarL, crimsonBrocade);
    collarL.position.set(0, -0.09, 0.009);
    const collarR = new THREE.Mesh(a.femCollarR, crimsonBrocade);
    collarR.position.set(0, -0.09, 0.009);
    const martialMantle = new THREE.Mesh(a.femMantle, crimsonBrocade);
    martialMantle.position.set(0, -0.092, 0.0);
    martialMantle.scale.set(0.96, 0.97, 0.95);
    martialMantle.castShadow = true;
    const chestBrooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.023, 0), rubyGem);
    chestBrooch.scale.set(1.0, 1.3, 0.5);
    chestBrooch.position.set(0, 0.31, 0.138);
    const chestRim = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0045, 8, 18), goldMat);
    chestRim.position.copy(chestBrooch.position);
    torsoGroup.add(innerCollar, collarL, collarR, martialMantle, chestBrooch, chestRim);

    // Sculpted Burgundy-Gold Brocade Waist Corset + Multi-Panel Split Crimson Riding Skirt!
    const waistCorset = new THREE.Mesh(a.femWaistSash, wineBurgundy);
    waistCorset.scale.set(1.0, 1.04, 0.96);
    const beltGold = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.0085, 8, 28), goldMat);
    beltGold.rotation.x = Math.PI / 2;
    beltGold.scale.set(1.02, 0.80, 1.0);
    beltGold.position.y = 0.03;
    const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), rubyGem);
    beltBuckle.scale.set(1.2, 1.0, 0.45);
    beltBuckle.position.set(0, 0.03, 0.138);

    const frontTasset = new THREE.Mesh(a.frontApronShort, crimsonBrocade);
    frontTasset.scale.set(0.84, 0.94, 0.90);
    frontTasset.position.set(0, 0.015, 0.012);
    frontTasset.castShadow = true;

    const sideSkirtL = new THREE.Mesh(a.sideSkirtPanel, crimsonBrocade);
    sideSkirtL.rotation.y = Math.PI / 2;
    sideSkirtL.scale.set(0.90, 0.86, 0.90);
    sideSkirtL.position.y = 0.015;
    sideSkirtL.castShadow = true;

    const sideSkirtR = new THREE.Mesh(a.sideSkirtPanel, crimsonBrocade);
    sideSkirtR.rotation.y = -Math.PI / 2;
    sideSkirtR.scale.set(0.90, 0.86, 0.90);
    sideSkirtR.position.y = 0.015;
    sideSkirtR.castShadow = true;

    const backTail = new THREE.Mesh(a.backSwallowMid, wineBurgundy);
    backTail.rotation.y = Math.PI;
    backTail.scale.set(0.92, 0.98, 0.92);
    backTail.position.y = 0.015;
    backTail.castShadow = true;

    pelvisGroup.add(waistCorset, beltGold, beltBuckle, frontTasset, sideSkirtL, sideSkirtR, backTail);

    for (const s of [-1, 1]) {
      const hipRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.44, 0.006), crimsonBrocade);
      hipRibbon.position.set(s * 0.155, -0.20, -0.04);
      hipRibbon.rotation.z = s * 0.16;
      pelvisGroup.add(hipRibbon);
      animatedRibbons.push(hipRibbon);
    }

    // Fitted Crimson-Gold Martial Arm Bracers on Elbows
    const buildMartialBracer = () => {
      const g = new THREE.Group();
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.043, 0.22, 16, 1, true), crimsonBrocade);
      wrap.position.y = -0.12;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.006, 8, 18), goldMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = -0.015;
      const botRim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0055, 8, 18), goldMat);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = -0.23;
      g.add(wrap, topRim, botRim);
      return g;
    };
    const rSleeveGroup = buildMartialBracer();
    const lSleeveGroup = buildMartialBracer();

    // Bespoke Weapon: 越女金蛇剑 (Crimson-Gold Phoenix Rapier-Jian)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.22, 10), wineBurgundy);
    grip.position.y = -0.05;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), goldMat);
    pommel.position.y = -0.17;
    const guardWing = new THREE.Mesh(new THREE.TorusGeometry(0.090, 0.013, 8, 22, Math.PI), goldMat);
    guardWing.position.y = 0.07;
    const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.025, 0), rubyGem);
    guardGem.position.y = 0.075;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.023, 1.02, 4), steelMat);
    blade.scale.set(1, 1, 0.26);
    blade.rotation.y = Math.PI / 4;
    blade.position.y = 0.59;
    const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.90, 4), goldMat);
    fuller.scale.set(1, 1, 0.48);
    fuller.rotation.y = Math.PI / 4;
    fuller.position.y = 0.56;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.22, 4), steelMat);
    tip.scale.set(1, 1, 0.26);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.21;
    weaponGroup.add(grip, pommel, guardWing, guardGem, blade, fuller, tip);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      bodyPalette: {
        upperArmHex: '#e8d8d0',
        foreArmHex: '#9c2038',
        pantsHex: '#3e1824',
        bootHex: '#681c2e',
        skinHex: '#f4cdb6',
        trimHex: '#b82442',
        accentHex: '#e8bc5c',
        femaleScale: true,
      },
      animatedRibbons,
    };
  }

  if (id === 'hero_xuanying') {
    // ===== ③ 玄影 · 蜀山暗影剑客（玄铁半面面罩 + 偏分暗影刘海 + 墨靛锦缎劲装 + 真锻铁叠片单肩甲 + 双鞘暗刃） =====
    const headScale = 1.08;
    const skullY = 0.148;
    const skinMat = makeSkinMat('#e8c2a8', '#d47c64', 0.18);
    const faceMat = makeFaceMat(a.faceXuanying, '#d47c64', 0.18);
    const hairMat = makeHairMat('#141c2a', '#42c4b0', 0.34);

    const indigoBrocade = makeCraftClothMat({
      color: '#ffffff',
      pbr: a.clothXuanyingIndigo,
      normalMap: a.brocadeNrm,
      normalScale: 0.85,
      sheenColor: '#5ad8c4',
      emissive: '#081822',
      emissiveIntensity: 0.05,
      roughness: 0.62,
      doubleSide: true,
    });
    const deepCharcoalTrim = makeCraftClothMat({
      color: '#1b2632',
      map: a.brocadeTex,
      normalMap: a.brocadeNrm,
      normalScale: 0.85,
      sheenColor: '#48baa8',
      emissive: '#08121a',
      emissiveIntensity: 0.05,
      roughness: 0.58,
      doubleSide: true,
    });
    const forgedIronArmor = new THREE.MeshStandardMaterial({
      map: a.ironTex,
      normalMap: a.ironNrm,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: '#526478',
      emissive: new THREE.Color('#0c1a24'),
      emissiveIntensity: 0.08,
      roughness: 0.36,
      metalness: 0.82,
      side: THREE.DoubleSide,
    });
    const jadeGlow = new THREE.MeshPhysicalMaterial({
      color: '#28d8b4',
      emissive: new THREE.Color('#107a68'),
      emissiveIntensity: 0.32,
      roughness: 0.18,
      clearcoat: 0.92,
    });

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.050, 0.11, 14), skinMat);
    neck.position.y = 0.024;
    const skull = new THREE.Mesh(a.maleHeadGeo, faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    headGroup.add(neck, skull);
    mountEyesAndEars(headGroup, skullY, headScale, a.maleEyeR, a.maleEyeL, a.irisXuanying, a.earGeo, skinMat, '#141c2a');

    // Sculpted Forged-Iron Half-Face Assassin Mask + Engraved Jade Rim
    const maskDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.089 * headScale, 0.068 * headScale, 0.082 * headScale, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      forgedIronArmor,
    );
    maskDome.position.set(0, skullY - 0.054 * headScale, 0.022 * headScale);
    const maskTrim = new THREE.Mesh(new THREE.TorusGeometry(0.088 * headScale, 0.0052, 6, 22, Math.PI * 0.84), jadeGlow);
    maskTrim.rotation.x = Math.PI / 2;
    maskTrim.rotation.z = -Math.PI * 0.42;
    maskTrim.position.set(0, skullY - 0.015 * headScale, 0.024 * headScale);
    headGroup.add(maskDome, maskTrim);

    // Lush 10-lock asymmetrical shadow hair + nape curtain + low assassin tail
    const hairCap = new THREE.Mesh(a.maleHairCapGeo, hairMat);
    hairCap.scale.setScalar(headScale);
    hairCap.position.y = skullY;
    headGroup.add(hairCap);
    addLushFringeAndSideLocks(headGroup, a, hairMat, skullY, headScale, 'shadow_asym');

    const lowTail = new THREE.Mesh(a.ponytailCenter, hairMat);
    lowTail.scale.setScalar(headScale * 0.94);
    lowTail.position.set(0, skullY + 0.022 * headScale, -0.096 * headScale);
    lowTail.rotation.set(0.18, Math.PI, 0);
    lowTail.castShadow = true;
    headGroup.add(lowTail);
    animatedRibbons.push(lowTail);

    // Agile Shadow Assassin Tunic + Flush Hanfu Cross-Collar + Lamellar Forged-Iron Pauldron + Crossed Leather Harness
    const assassinTorso = createSeamlessTorsoSkinnedMesh('hero', indigoBrocade);
    assassinTorso.mesh.position.y = -0.09;
    torsoGroup.add(assassinTorso.mesh);

    const innerCollar = new THREE.Mesh(a.maleInnerCollar, deepCharcoalTrim);
    innerCollar.position.y = -0.09;
    const collarL = new THREE.Mesh(a.maleCollarL, deepCharcoalTrim);
    collarL.position.y = -0.09;
    const collarR = new THREE.Mesh(a.maleCollarR, deepCharcoalTrim);
    collarR.position.y = -0.09;
    const mantle = new THREE.Mesh(a.maleMantle, deepCharcoalTrim);
    mantle.position.y = -0.09;
    mantle.castShadow = true;
    const crossStrap = new THREE.Mesh(a.maleCrossStrap, leatherMat);
    crossStrap.position.y = -0.09;

    // REAL sculpted tiered lamellar forged-iron asymmetric left pauldron (NOT a shiny sphere!)
    const leftPauldron = new THREE.Mesh(a.lamellarPauldron, forgedIronArmor);
    leftPauldron.scale.set(1.06, 0.96, 1.04);
    leftPauldron.position.set(0.214, 0.425, 0.0);
    leftPauldron.rotation.set(0, 0, -0.22);
    leftPauldron.castShadow = true;

    const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), jadeGlow);
    chestEmblem.scale.set(1.0, 1.35, 0.48);
    chestEmblem.position.set(0, 0.34, 0.145);
    const chestBuckle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 8, 18), antiqueBronze);
    chestBuckle.position.copy(chestEmblem.position);
    torsoGroup.add(innerCollar, collarL, collarR, mantle, crossStrap, leftPauldron, chestEmblem, chestBuckle);

    // Twin sculpted leather-and-bronze scabbards crossed on back!
    for (const s of [-1, 1]) {
      const scab = createSculptedScabbardGroup(leatherMat, antiqueBronze);
      scab.scale.setScalar(0.86);
      scab.position.set(s * 0.05, 0.34, -0.17);
      scab.rotation.set(0.08, 0, s * 0.56);
      torsoGroup.add(scab);
    }

    // Armored Waist Sash + Multi-Panel Swallowtail Assassin Coat-Tails
    const belt = new THREE.Mesh(a.maleWaistSash, forgedIronArmor);
    const frontTail = new THREE.Mesh(a.frontApronShort, deepCharcoalTrim);
    frontTail.position.y = 0.015;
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
    pelvisGroup.add(belt, frontTail, leftCoat, rightCoat, backSwallow);

    // Forged-Iron Assassin Vambraces on Forearms
    const buildShadowBracer = () => {
      const g = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.23, 14, 1, true), forgedIronArmor);
      plate.position.y = -0.13;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.005, 8, 16), jadeGlow);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = -0.02;
      g.add(plate, trim);
      return g;
    };
    const rSleeveGroup = buildShadowBracer();
    const lSleeveGroup = buildShadowBracer();

    // Bespoke Weapon: 青冥暗影窄刃剑
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.24, 10), leatherMat);
    grip.position.y = -0.05;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.036), forgedIronArmor);
    guard.position.y = 0.07;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.024, 1.06, 4), forgedIronArmor);
    blade.scale.set(1, 1, 0.26);
    blade.rotation.y = Math.PI / 4;
    blade.position.y = 0.61;
    const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.96, 4), jadeGlow);
    fuller.scale.set(1, 1, 0.45);
    fuller.rotation.y = Math.PI / 4;
    fuller.position.y = 0.60;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.24, 4), forgedIronArmor);
    tip.scale.set(1, 1, 0.26);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 1.26;
    weaponGroup.add(grip, guard, blade, fuller, tip);

    return {
      id,
      headGroup,
      torsoGroup,
      pelvisGroup,
      weaponGroup,
      rSleeveGroup,
      lSleeveGroup,
      bodyPalette: {
        upperArmHex: '#1f3644',
        foreArmHex: '#2f4050',
        pantsHex: '#192632',
        bootHex: '#24323e',
        skinHex: '#e8c2a8',
        trimHex: '#28d8b4',
        accentHex: '#28d8b4',
        femaleScale: false,
      },
      animatedRibbons,
    };
  }

  // ===== ④ 师尊 · 酒剑仙（豪迈银发长髯蜀山剑圣 + 暖赭金墨鹤氅宽袖道袍 + 朱漆大酒葫芦 + 古青铜桃木剑） =====
  const headScale = 1.08;
  const skullY = 0.148;
  const skinMat = makeSkinMat('#e0b492', '#c87256', 0.18);
  const faceMat = makeFaceMat(a.faceWineMaster, '#c87256', 0.18);
  const silverHair = makeHairMat('#cfd8e6', '#ffffff', 0.36);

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

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.11, 14), skinMat);
  neck.position.y = 0.024;
  const skull = new THREE.Mesh(a.maleHeadGeo, faceMat);
  skull.scale.setScalar(headScale);
  skull.position.y = skullY;
  skull.castShadow = true;
  headGroup.add(neck, skull);
  mountEyesAndEars(headGroup, skullY, headScale, a.maleEyeR, a.maleEyeL, a.irisWineMaster, a.earGeo, skinMat, '#c8d2e2');

  // Tousled silver-white hair + Daoist bronze lotus crown + flowing tiered silver beard!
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

  // Flowing tiered silver Sword Saint beard & mustache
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

  // Majestic Layered Daoist Sword Saint Crane Robe (鹤氅道袍 — warm antique hemp + deep ochre-gold lapels & dark ink trim!)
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

  // Oversized Cinnabar-Lacquered Giant Wine Gourd (朱红大酒葫芦) slung across back!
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

  // Layered Multi-Panel Daoist Robe Coat-Tails (NO white wedding-dress cone — grounded, dignified wuxia Sword Saint!)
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

  // Flowing Wide Daoist Crane Sleeves (鹤氅广袖) attached to elbows!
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

  // Classic Daoist Peachwood & Antique-Bronze Sword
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
    bodyPalette: {
      upperArmHex: '#b89f7c',
      foreArmHex: '#9c5e1e',
      pantsHex: '#322820',
      bootHex: '#3e2c20',
      skinHex: '#e0b492',
      trimHex: '#a8261e',
      accentHex: '#b66e22',
      femaleScale: false,
    },
    animatedRibbons,
  };
}
