import * as THREE from 'three';
import {
  getArmorDetailParts,
  getKitGlowMaterial,
  getKitSteelMaterial,
  type KitAttach,
  type KitRole,
} from './ArmorDetailKit';
import { clamp, easeOutQuart, lerp, solveTwoBoneIK } from '../utils/math';
import type { EquipRarity, HeroSkinVisual, WeaponVisual } from '../game/EquipmentData';
import {
  createForgedSteelPbr,
  createLeatherPbr,
  createTalismanTexture,
} from './RealisticTextures';
import {
  applyHumanSkinSss,
  applySilhouetteRim,
  createAnimeEyeGeometrySet,
  createAnimeFaceTexture,
  createAnimeHairCapGeometry,
  createAnimeHairSpikeGeo,
  createAnimeHeadGeometry,
  createAnimeIrisTexture,
  createDonghuaSilkTexture,
  createEarGeometry,
  type AnimeEyeRigGeometries,
  type SilhouetteRimHandle,
} from './HumanSculpt';
import {
  ContinuousLimbRig,
  ContinuousTorsoRig,
  createCurvedCrossStrapGeo,
  createCurvedHanfuCollarGeo,
  createCurvedWarHornGeo,
  createCurvedWarPlumeGeo,
  createDetailedMartialBootGroup,
  createFlowingCoatTailGeo,
  createFlushShoulderMantleGeo,
  createInnerHanfuCollarGeo,
  createRealisticHandGroup,
  createSculptedPauldronGeo,
  createSculptedScabbardGroup,
  createSculptedWaistSashGeo,
  createSeamlessLimbSkinnedMesh,
  createSeamlessTorsoSkinnedMesh,
  createSlenderFemaleBootGroup,
  solveContinuousLimbBones,
} from './SkinnedHumanBody';
import {
  HeroGlbRig,
  type GlbBodyBuild,
  type GlbPoseProfile,
  type HeroGlbStats,
} from './HeroGlbRig';
import {
  buildDistinctHeroPrototype,
  type DistinctHeroId,
  type DistinctPrototypeVisuals,
} from './DistinctHeroPrototypes';

import shanwenUrl from '../assets/shanwen-armor.jpg';
import shanwenNrmUrl from '../assets/shanwen-armor-nrm.jpg';
import ironArmorUrl from '../assets/iron-armor.jpg';
import ironArmorNrmUrl from '../assets/iron-armor-nrm.jpg';

export type CharacterArchetype = 'xiaoyao' | 'ally' | 'bladesman' | 'caster' | 'elite' | 'boss';
export type BossArchetype = 'titan' | 'phantom' | 'inferno' | 'celestial' | 'astral';

export type PoseName =
  | 'idle'
  | 'combatIdle'
  | 'run'
  | 'combo1'
  | 'combo2'
  | 'combo3'
  | 'block'
  | 'parryCounter'
  | 'dodge'
  | 'castQ'
  | 'castE'
  | 'castR'
  | 'drink'
  | 'hit'
  | 'stagger'
  | 'dead'
  | 'enemyWindup'
  | 'enemySlash'
  | 'bossIntro'
  | 'bossSlam'
  | 'mountHorse'
  | 'mountSword'
  | 'showcaseFlourish';

interface PoseFrame {
  t: number;
  pelvisOffset: [number, number, number];
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headYaw: number;
  rHand: [number, number, number];
  lHand: [number, number, number];
  swordDir: [number, number, number];
  rFoot: [number, number, number];
  lFoot: [number, number, number];
  curve?: 'linear' | 'quart';
}

const COMBO1_FRAMES: PoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.19, 0, -0.14], lFoot: [0.19, 0, 0.18] },
  { t: 0.24, pelvisOffset: [0.02, -0.1, -0.05], torsoPitch: 0.14, torsoYaw: -0.68, torsoRoll: -0.08, headYaw: 0.55, rHand: [-0.58, 0.83, -0.28], lHand: [0.24, 1.19, 0.35], swordDir: [-0.85, -0.35, -0.4], rFoot: [-0.24, 0, -0.22], lFoot: [0.24, 0, 0.26] },
  { t: 0.36, pelvisOffset: [0.02, -0.11, -0.04], torsoPitch: 0.15, torsoYaw: -0.74, torsoRoll: -0.09, headYaw: 0.62, rHand: [-0.6, 0.79, -0.32], lHand: [0.22, 1.2, 0.36], swordDir: [-0.88, -0.4, -0.32], rFoot: [-0.24, 0, -0.22], lFoot: [0.24, 0, 0.26] },
  { t: 0.58, pelvisOffset: [-0.03, -0.06, 0.14], torsoPitch: 0.18, torsoYaw: 0.64, torsoRoll: 0.09, headYaw: -0.48, rHand: [0.46, 1.43, 0.52], lHand: [0.4, 1.05, -0.18], swordDir: [0.52, 0.62, 0.62], rFoot: [-0.22, 0, 0.32], lFoot: [0.22, 0, -0.18], curve: 'quart' },
  { t: 0.74, pelvisOffset: [-0.04, -0.05, 0.16], torsoPitch: 0.14, torsoYaw: 0.76, torsoRoll: 0.11, headYaw: -0.58, rHand: [0.54, 1.49, 0.42], lHand: [0.42, 1.01, -0.24], swordDir: [0.68, 0.58, 0.44], rFoot: [-0.22, 0, 0.32], lFoot: [0.22, 0, -0.18] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.19, 0, -0.14], lFoot: [0.19, 0, 0.18] },
];

const COMBO2_FRAMES: PoseFrame[] = [
  { t: 0.0, pelvisOffset: [-0.02, -0.05, 0.08], torsoPitch: 0.12, torsoYaw: 0.62, torsoRoll: 0.06, headYaw: -0.45, rHand: [0.48, 1.39, 0.42], lHand: [0.4, 1.05, -0.18], swordDir: [0.6, 0.45, 0.6], rFoot: [-0.22, 0, 0.25], lFoot: [0.22, 0, -0.16] },
  { t: 0.26, pelvisOffset: [-0.04, -0.12, 0.02], torsoPitch: 0.16, torsoYaw: 0.82, torsoRoll: 0.1, headYaw: -0.62, rHand: [0.56, 1.23, 0.16], lHand: [0.44, 1.13, -0.12], swordDir: [0.85, 0.15, -0.2], rFoot: [-0.24, 0, 0.26], lFoot: [0.26, 0, -0.2] },
  { t: 0.38, pelvisOffset: [-0.04, -0.13, 0.02], torsoPitch: 0.17, torsoYaw: 0.88, torsoRoll: 0.11, headYaw: -0.68, rHand: [0.58, 1.21, 0.12], lHand: [0.46, 1.13, -0.1], swordDir: [0.88, 0.1, -0.28], rFoot: [-0.24, 0, 0.26], lFoot: [0.26, 0, -0.2] },
  { t: 0.6, pelvisOffset: [0.05, -0.08, 0.14], torsoPitch: 0.18, torsoYaw: -0.78, torsoRoll: -0.1, headYaw: 0.62, rHand: [-0.56, 1.11, 0.38], lHand: [0.26, 1.21, 0.34], swordDir: [-0.88, 0.06, 0.45], rFoot: [-0.24, 0, -0.22], lFoot: [0.24, 0, 0.32], curve: 'quart' },
  { t: 0.76, pelvisOffset: [0.06, -0.07, 0.14], torsoPitch: 0.15, torsoYaw: -0.88, torsoRoll: -0.12, headYaw: 0.72, rHand: [-0.62, 1.07, 0.22], lHand: [0.24, 1.19, 0.36], swordDir: [-0.92, -0.04, 0.22], rFoot: [-0.24, 0, -0.22], lFoot: [0.24, 0, 0.32] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.19, 0, -0.14], lFoot: [0.19, 0, 0.18] },
];

const COMBO3_FRAMES: PoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.06, 0], torsoPitch: 0.1, torsoYaw: -0.3, torsoRoll: 0, headYaw: 0.22, rHand: [-0.36, 1.13, 0.22], lHand: [0.37, 1.13, 0.3], swordDir: [-0.35, 0.45, 0.8], rFoot: [-0.2, 0, -0.16], lFoot: [0.2, 0, 0.2] },
  { t: 0.28, pelvisOffset: [0, 0.34, 0.06], torsoPitch: -0.22, torsoYaw: -0.15, torsoRoll: 0, headYaw: 0.12, rHand: [-0.14, 1.95, -0.12], lHand: [0.16, 1.91, -0.08], swordDir: [0.0, 0.65, -0.75], rFoot: [-0.22, 0.36, -0.18], lFoot: [0.22, 0.28, 0.18] },
  { t: 0.42, pelvisOffset: [0, 0.42, 0.1], torsoPitch: -0.26, torsoYaw: -0.1, torsoRoll: 0, headYaw: 0.08, rHand: [-0.1, 2.03, -0.16], lHand: [0.12, 1.99, -0.1], swordDir: [0.0, 0.72, -0.68], rFoot: [-0.22, 0.42, -0.15], lFoot: [0.22, 0.35, 0.2] },
  { t: 0.6, pelvisOffset: [0, -0.18, 0.26], torsoPitch: 0.44, torsoYaw: 0.26, torsoRoll: 0.06, headYaw: -0.2, rHand: [-0.12, 0.71, 0.68], lHand: [0.4, 1.13, -0.2], swordDir: [0.05, -0.58, 0.82], rFoot: [-0.24, 0, 0.36], lFoot: [0.24, 0, -0.26], curve: 'quart' },
  { t: 0.78, pelvisOffset: [0, -0.16, 0.26], torsoPitch: 0.38, torsoYaw: 0.32, torsoRoll: 0.06, headYaw: -0.24, rHand: [-0.08, 0.67, 0.66], lHand: [0.42, 1.09, -0.24], swordDir: [0.08, -0.66, 0.75], rFoot: [-0.24, 0, 0.36], lFoot: [0.24, 0, -0.26] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.19, 0, -0.14], lFoot: [0.19, 0, 0.18] },
];

const COUNTER_FRAMES: PoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.12, -0.08], torsoPitch: 0.24, torsoYaw: -0.6, torsoRoll: -0.08, headYaw: 0.5, rHand: [-0.48, 1.01, -0.26], lHand: [0.28, 1.15, 0.32], swordDir: [-0.4, 0.05, 0.9], rFoot: [-0.24, 0, -0.26], lFoot: [0.24, 0, 0.28] },
  { t: 0.3, pelvisOffset: [0, -0.14, 0.32], torsoPitch: 0.36, torsoYaw: 0.55, torsoRoll: 0.1, headYaw: -0.45, rHand: [-0.08, 1.19, 0.86], lHand: [0.44, 1.03, -0.24], swordDir: [0.08, 0.06, 0.99], rFoot: [-0.24, 0, 0.4], lFoot: [0.24, 0, -0.28], curve: 'quart' },
  { t: 0.62, pelvisOffset: [0, -0.06, 0.22], torsoPitch: 0.18, torsoYaw: 0.78, torsoRoll: 0.12, headYaw: -0.6, rHand: [0.52, 1.43, 0.46], lHand: [0.42, 1.05, -0.2], swordDir: [0.68, 0.45, 0.55], rFoot: [-0.24, 0, 0.34], lFoot: [0.24, 0, -0.22], curve: 'quart' },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.19, 0, -0.14], lFoot: [0.19, 0, 0.18] },
];

// Honor-of-Kings / Genshin style dramatic ~1.15s try-on sword flourish settling into a poised unobstructed front showcase stance
const SHOWCASE_FLOURISH_FRAMES: PoseFrame[] = [
  { t: 0.0, pelvisOffset: [0.02, -0.05, -0.02], torsoPitch: 0.06, torsoYaw: -0.32, torsoRoll: -0.04, headYaw: 0.28, rHand: [-0.38, 0.96, 0.22], lHand: [0.24, 1.20, 0.30], swordDir: [-0.58, -0.18, 0.78], rFoot: [-0.19, 0, -0.14], lFoot: [0.18, 0, 0.16] },
  { t: 0.28, pelvisOffset: [-0.02, 0.01, 0.05], torsoPitch: -0.05, torsoYaw: 0.34, torsoRoll: 0.05, headYaw: -0.24, rHand: [0.40, 1.54, 0.36], lHand: [0.36, 1.14, 0.06], swordDir: [0.62, 0.68, 0.38], rFoot: [-0.18, 0, 0.13], lFoot: [0.19, 0, -0.08], curve: 'quart' },
  { t: 0.56, pelvisOffset: [0.01, -0.03, 0.02], torsoPitch: 0.03, torsoYaw: -0.24, torsoRoll: -0.03, headYaw: 0.22, rHand: [-0.40, 1.28, 0.30], lHand: [0.24, 1.30, 0.32], swordDir: [-0.50, 0.72, 0.46], rFoot: [-0.17, 0, -0.09], lFoot: [0.17, 0, 0.14], curve: 'quart' },
  { t: 0.84, pelvisOffset: [0, -0.015, 0], torsoPitch: 0.012, torsoYaw: -0.11, torsoRoll: 0, headYaw: 0.11, rHand: [-0.30, 1.00, 0.18], lHand: [0.25, 1.14, 0.24], swordDir: [-0.34, 0.44, 0.83], rFoot: [-0.15, 0, -0.06], lFoot: [0.16, 0, 0.11], curve: 'quart' },
  { t: 1.0, pelvisOffset: [0, -0.015, 0], torsoPitch: 0.012, torsoYaw: -0.11, torsoRoll: 0, headYaw: 0.11, rHand: [-0.30, 1.00, 0.18], lHand: [0.25, 1.14, 0.24], swordDir: [-0.34, 0.44, 0.83], rFoot: [-0.15, 0, -0.06], lFoot: [0.16, 0, 0.11] },
];

function samplePoseFrames(frames: PoseFrame[], t: number): PoseFrame {
  const ct = clamp(t, 0, 1);
  let i = 0;
  while (i < frames.length - 2 && frames[i + 1].t < ct) i++;
  const a = frames[i];
  const b = frames[i + 1];
  const rawU = b.t > a.t ? clamp((ct - a.t) / (b.t - a.t), 0, 1) : 1;
  const u = b.curve === 'quart' ? easeOutQuart(rawU) : rawU * rawU * (3 - 2 * rawU);
  const lv = (va: [number, number, number], vb: [number, number, number]): [number, number, number] => [
    lerp(va[0], vb[0], u),
    lerp(va[1], vb[1], u),
    lerp(va[2], vb[2], u),
  ];
  return {
    t: ct,
    pelvisOffset: lv(a.pelvisOffset, b.pelvisOffset),
    torsoPitch: lerp(a.torsoPitch, b.torsoPitch, u),
    torsoYaw: lerp(a.torsoYaw, b.torsoYaw, u),
    torsoRoll: lerp(a.torsoRoll, b.torsoRoll, u),
    headYaw: lerp(a.headYaw, b.headYaw, u),
    rHand: lv(a.rHand, b.rHand),
    lHand: lv(a.lHand, b.lHand),
    swordDir: lv(a.swordDir, b.swordDir),
    rFoot: lv(a.rFoot, b.rFoot),
    lFoot: lv(a.lFoot, b.lFoot),
  };
}

function createPleatedSkirtPanelGeo(arcAngle: number, topR: number, botR: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topR, botR, height, 20, 9, true, -arcAngle * 0.5, arcAngle);
  geo.translate(0, -height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp(-y / height, 0, 1);
    const ang = Math.atan2(x, z);
    const pleat = Math.sin(ang * 16.0) * 0.018 * t + Math.cos(ang * 7.0 + t * 2.2) * 0.008 * t;
    const r = Math.hypot(x, z) + pleat;
    pos.setX(i, Math.sin(ang) * r);
    pos.setZ(i, Math.cos(ang) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

function loadTex(url: string, srgb: boolean, repeat = 1): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url, (loaded) => {
    const listeners = loaded.userData.__seamlessListeners as Array<() => void> | undefined;
    if (listeners && listeners.length > 0) {
      for (const fn of listeners) fn();
      listeners.length = 0;
    }
  });
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  }
  tex.anisotropy = 8;
  return tex;
}

function createSilkRibbonSegGeo(width = 0.024, len = 0.11): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, len, 3, 4);
  geo.translate(0, -len * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp(-y / len, 0, 1);
    const nx = x / (width * 0.5);
    const archZ = (1 - nx * nx) * 0.0028;
    const drapeZ = -0.008 * Math.sin(t * Math.PI);
    pos.setXYZ(i, x * (1 - t * 0.12), y, archZ + drapeZ);
  }
  geo.computeVertexNormals();
  return geo;
}

let SHARED_ASSETS: {
  shadow: THREE.CircleGeometry;
  shadowTex: THREE.CanvasTexture;
  heroHead: THREE.BufferGeometry;
  bossHead: THREE.BufferGeometry;
  heroHairCap: THREE.BufferGeometry;
  bossHairCap: THREE.BufferGeometry;
  heroEyeR: AnimeEyeRigGeometries;
  heroEyeL: AnimeEyeRigGeometries;
  bossEyeR: AnimeEyeRigGeometries;
  bossEyeL: AnimeEyeRigGeometries;
  ear: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  belt: THREE.CylinderGeometry;
  heroWaistSash: THREE.BufferGeometry;
  frontSkirt: THREE.BufferGeometry;
  backSkirt: THREE.BufferGeometry;
  sideSkirt: THREE.BufferGeometry;
  heroFrontCoat: THREE.BufferGeometry;
  heroBackCoat: THREE.BufferGeometry;
  heroSideCoat: THREE.BufferGeometry;
  heroInnerCape: THREE.BufferGeometry;
  capePanel: THREE.BufferGeometry;
  pauldronArmor: THREE.BufferGeometry;
  pauldronCloth: THREE.BufferGeometry;
  shoulderMantleHero: THREE.BufferGeometry;
  innerCollarHero: THREE.BufferGeometry;
  collarHeroL: THREE.BufferGeometry;
  collarHeroR: THREE.BufferGeometry;
  strapHero: THREE.BufferGeometry;
  strapVanguard: THREE.BufferGeometry;
  hornL: THREE.BufferGeometry;
  hornR: THREE.BufferGeometry;
  plumeShort: THREE.BufferGeometry;
  plumeLong: THREE.BufferGeometry;
  // Lush Volumetric 3D Sculpted Anime Hair Locks (ZERO wire needles, ZERO visor shelf!)
  spikeBangCenter: THREE.BufferGeometry;
  spikeBangCenterR: THREE.BufferGeometry;
  spikeBangSweepL: THREE.BufferGeometry;
  spikeBangSweepR: THREE.BufferGeometry;
  spikeBangMidL: THREE.BufferGeometry;
  spikeBangMidR: THREE.BufferGeometry;
  spikeBangOuterL: THREE.BufferGeometry;
  spikeBangOuterR: THREE.BufferGeometry;
  spikeCheekLockL: THREE.BufferGeometry;
  spikeCheekLockR: THREE.BufferGeometry;
  spikeTempleLockL: THREE.BufferGeometry;
  spikeTempleLockR: THREE.BufferGeometry;
  spikeCrownTuftL: THREE.BufferGeometry;
  spikeCrownTuftR: THREE.BufferGeometry;
  spikeNape: THREE.BufferGeometry;
  spikeTailCenter: THREE.BufferGeometry;
  spikeTailMidL: THREE.BufferGeometry;
  spikeTailMidR: THREE.BufferGeometry;
  spikeTailOuterL: THREE.BufferGeometry;
  spikeTailOuterR: THREE.BufferGeometry;
  spikeTailUpperL: THREE.BufferGeometry;
  spikeTailUpperR: THREE.BufferGeometry;
  spikeEnemyLong: THREE.BufferGeometry;
  spikeEnemyMid: THREE.BufferGeometry;
  spikeBeardMain: THREE.BufferGeometry;
  spikeMustacheL: THREE.BufferGeometry;
  spikeMustacheR: THREE.BufferGeometry;
  silkRibbonSeg: THREE.BufferGeometry;
  // Clean stylized 3D Donghua / Anime Face & Iris Textures (ZERO photo JPG stickers!)
  heroFaceTex: THREE.CanvasTexture;
  allyFaceTex: THREE.CanvasTexture;
  elderFaceTex: THREE.CanvasTexture;
  vanguardFaceTex: THREE.CanvasTexture;
  eliteFaceTex: THREE.CanvasTexture;
  bossFaceTex: THREE.CanvasTexture;
  irisBySkin: Record<string, THREE.CanvasTexture>;
  irisAlly: THREE.CanvasTexture;
  irisVanguard: THREE.CanvasTexture;
  irisElder: THREE.CanvasTexture;
  irisElite: THREE.CanvasTexture;
  irisBoss: THREE.CanvasTexture;
  // Smooth Donghua Silk & Armor PBR textures
  donghuaSilkInner: ReturnType<typeof createDonghuaSilkTexture>;
  donghuaSilkBrocade: ReturnType<typeof createDonghuaSilkTexture>;
  shanwenTex: THREE.Texture;
  shanwenNrm: THREE.Texture;
  ironArmorTex: THREE.Texture;
  ironArmorNrm: THREE.Texture;
  steelPbr: ReturnType<typeof createForgedSteelPbr>;
  leatherPbr: ReturnType<typeof createLeatherPbr>;
  talismanTex: THREE.CanvasTexture;
} | null = null;

function getSharedAssets() {
  if (!SHARED_ASSETS) {
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sctx = sc.getContext('2d')!;
    const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sg.addColorStop(0, 'rgba(3, 6, 10, 0.9)');
    sg.addColorStop(0.55, 'rgba(3, 6, 10, 0.45)');
    sg.addColorStop(1, 'rgba(3, 6, 10, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);

    // Smooth slender anime neck extending deep (-0.088) inside the upper chest cavity so ZERO hollow neck slit can EVER appear!
    const neckPts = [
      new THREE.Vector2(0.078, -0.088),
      new THREE.Vector2(0.068, -0.032),
      new THREE.Vector2(0.056, 0.018),
      new THREE.Vector2(0.050, 0.066),
      new THREE.Vector2(0.054, 0.118),
    ];
    const neckGeo = new THREE.LatheGeometry(neckPts, 24);
    neckGeo.computeVertexNormals();

    SHARED_ASSETS = {
      shadow: new THREE.CircleGeometry(0.66, 24),
      shadowTex: new THREE.CanvasTexture(sc),
      heroHead: createAnimeHeadGeometry({ variant: 'hero', jawStrength: 1.0, browDepth: 0.90 }),
      bossHead: createAnimeHeadGeometry({ variant: 'boss', jawStrength: 1.18, browDepth: 1.24 }),
      heroHairCap: createAnimeHairCapGeometry({ variant: 'hero', volumeLift: 0.0135 }),
      bossHairCap: createAnimeHairCapGeometry({ variant: 'boss', volumeLift: 0.014 }),
      heroEyeR: createAnimeEyeGeometrySet(-1, { variant: 'hero', fierce: false }),
      heroEyeL: createAnimeEyeGeometrySet(1, { variant: 'hero', fierce: false }),
      bossEyeR: createAnimeEyeGeometrySet(-1, { variant: 'boss', fierce: true }),
      bossEyeL: createAnimeEyeGeometrySet(1, { variant: 'boss', fierce: true }),
      ear: createEarGeometry(),
      neck: neckGeo,
      belt: new THREE.CylinderGeometry(0.180, 0.192, 0.105, 24),
      heroWaistSash: createSculptedWaistSashGeo(0.98),
      frontSkirt: createPleatedSkirtPanelGeo(1.06, 0.194, 0.305, 0.66),
      backSkirt: createPleatedSkirtPanelGeo(1.48, 0.198, 0.36, 0.74),
      sideSkirt: createPleatedSkirtPanelGeo(0.86, 0.192, 0.295, 0.6),
      heroFrontCoat: createFlowingCoatTailGeo(0.92, 0.164, 0.250, 0.60, 'frontV'),
      heroBackCoat: createFlowingCoatTailGeo(1.56, 0.174, 0.338, 0.62, 'backSwallowtail'),
      heroSideCoat: createFlowingCoatTailGeo(0.94, 0.162, 0.242, 0.54, 'sideSplit'),
      heroInnerCape: createFlowingCoatTailGeo(1.26, 0.158, 0.312, 0.78, 'backSwallowtail'),
      capePanel: createPleatedSkirtPanelGeo(1.46, 0.25, 0.56, 1.28),
      pauldronArmor: createSculptedPauldronGeo(true),
      pauldronCloth: createSculptedPauldronGeo(false),
      shoulderMantleHero: createFlushShoulderMantleGeo(0.98),
      innerCollarHero: createInnerHanfuCollarGeo(0.98),
      collarHeroL: createCurvedHanfuCollarGeo(0.98, -1),
      collarHeroR: createCurvedHanfuCollarGeo(0.98, 1),
      strapHero: createCurvedCrossStrapGeo(0.98, -1),
      strapVanguard: createCurvedCrossStrapGeo(1.06, 1),
      hornL: createCurvedWarHornGeo(-1),
      hornR: createCurvedWarHornGeo(1),
      plumeShort: createCurvedWarPlumeGeo(0.22),
      plumeLong: createCurvedWarPlumeGeo(0.32),
      // Lush fuller layered 3D anime hair locks calibrated flush to heroHairCap (grazing sword-brows cleanly, ZERO eye occlusion!)
      spikeBangCenter: createAnimeHairSpikeGeo(0.088, 0.034, 0.016, 0.032, -0.010, 0.05),
      spikeBangCenterR: createAnimeHairSpikeGeo(0.082, 0.030, 0.015, 0.032, 0.016, -0.05),
      spikeBangSweepL: createAnimeHairSpikeGeo(0.096, 0.046, 0.020, 0.030, -0.038, -0.10),
      spikeBangSweepR: createAnimeHairSpikeGeo(0.092, 0.044, 0.020, 0.030, 0.036, 0.10),
      spikeBangMidL: createAnimeHairSpikeGeo(0.112, 0.046, 0.020, 0.028, -0.026, -0.08),
      spikeBangMidR: createAnimeHairSpikeGeo(0.108, 0.044, 0.020, 0.028, 0.026, 0.08),
      spikeBangOuterL: createAnimeHairSpikeGeo(0.136, 0.048, 0.022, 0.024, -0.016, -0.06),
      spikeBangOuterR: createAnimeHairSpikeGeo(0.136, 0.048, 0.022, 0.024, 0.016, 0.06),
      // Fuller soft cheek-framing side locks (长鬓发 — NOT skinny wire needles!)
      spikeCheekLockL: createAnimeHairSpikeGeo(0.184, 0.042, 0.022, 0.012, 0.024, 0.06),
      spikeCheekLockR: createAnimeHairSpikeGeo(0.184, 0.042, 0.022, 0.012, -0.024, -0.06),
      spikeTempleLockL: createAnimeHairSpikeGeo(0.168, 0.048, 0.024, 0.008, 0.012, -0.04),
      spikeTempleLockR: createAnimeHairSpikeGeo(0.168, 0.048, 0.024, 0.008, -0.012, 0.04),
      spikeCrownTuftL: createAnimeHairSpikeGeo(0.078, 0.032, 0.016, -0.026, -0.024, -0.08),
      spikeCrownTuftR: createAnimeHairSpikeGeo(0.074, 0.030, 0.016, -0.024, 0.022, 0.08),
      // Lush overlapping nape curtain & rich flowing ponytail locks
      spikeNape: createAnimeHairSpikeGeo(0.188, 0.068, 0.028, 0.016, 0.0, 0),
      spikeTailCenter: createAnimeHairSpikeGeo(0.46, 0.084, 0.042, 0.086, 0.0, 0),
      spikeTailMidL: createAnimeHairSpikeGeo(0.41, 0.068, 0.034, 0.074, 0.034, 0.12),
      spikeTailMidR: createAnimeHairSpikeGeo(0.41, 0.068, 0.034, 0.074, -0.034, -0.12),
      spikeTailOuterL: createAnimeHairSpikeGeo(0.35, 0.056, 0.028, 0.056, 0.050, 0.18),
      spikeTailOuterR: createAnimeHairSpikeGeo(0.35, 0.056, 0.028, 0.056, -0.050, -0.18),
      spikeTailUpperL: createAnimeHairSpikeGeo(0.29, 0.054, 0.028, 0.092, 0.022, 0.10),
      spikeTailUpperR: createAnimeHairSpikeGeo(0.29, 0.054, 0.028, 0.092, -0.022, -0.10),
      spikeEnemyLong: createAnimeHairSpikeGeo(0.42, 0.066, 0.030, 0.082, 0.0, 0),
      spikeEnemyMid: createAnimeHairSpikeGeo(0.24, 0.056, 0.026, 0.042, 0.0, 0),
      spikeBeardMain: createAnimeHairSpikeGeo(0.145, 0.036, 0.018, 0.024, 0.0, 0),
      spikeMustacheL: createAnimeHairSpikeGeo(0.058, 0.016, 0.010, 0.010, -0.030, 0),
      spikeMustacheR: createAnimeHairSpikeGeo(0.058, 0.016, 0.010, 0.010, 0.030, 0),
      silkRibbonSeg: createSilkRibbonSegGeo(0.022, 0.108),
      // Clean stylized 3D Donghua face textures
      heroFaceTex: createAnimeFaceTexture('hero'),
      allyFaceTex: createAnimeFaceTexture('ally'),
      elderFaceTex: createAnimeFaceTexture('elder'),
      vanguardFaceTex: createAnimeFaceTexture('vanguard'),
      eliteFaceTex: createAnimeFaceTexture('elite'),
      bossFaceTex: createAnimeFaceTexture('boss'),
      // Deeply saturated jewel-like 256x256 3D anime iris textures (ZERO grey-white washout!)
      irisBySkin: {
        skin_xiaoyao: createAnimeIrisTexture('#0e7c94', '#2ce8f8', '#08141c'),
        skin_shuangxue: createAnimeIrisTexture('#1c68c8', '#74e4ff', '#09152b'),
        skin_chiyan: createAnimeIrisTexture('#b41c14', '#ff9e28', '#1a0608'),
        skin_zixiao: createAnimeIrisTexture('#6428c8', '#d490ff', '#120826'),
        skin_jinwu: createAnimeIrisTexture('#c2720c', '#ffe84c', '#1c1004'),
      },
      irisAlly: createAnimeIrisTexture('#12806a', '#48f0c8', '#081a16'),
      irisVanguard: createAnimeIrisTexture('#c26c10', '#ffe066', '#1c1004'),
      irisElder: createAnimeIrisTexture('#7638d8', '#cca0ff', '#140826'),
      irisElite: createAnimeIrisTexture('#d41a1a', '#ffa23c', '#200406'),
      irisBoss: createAnimeIrisTexture('#e0142c', '#ffce50', '#1c0206'),
      // Clean stylized Donghua silk/brocade + forged armor textures
      donghuaSilkInner: createDonghuaSilkTexture('inner'),
      donghuaSilkBrocade: createDonghuaSilkTexture('brocade'),
      shanwenTex: loadTex(shanwenUrl, true, 2),
      shanwenNrm: loadTex(shanwenNrmUrl, false, 2),
      ironArmorTex: loadTex(ironArmorUrl, true, 2),
      ironArmorNrm: loadTex(ironArmorNrmUrl, false, 2),
      steelPbr: createForgedSteelPbr(),
      leatherPbr: createLeatherPbr('#241b16'),
      talismanTex: createTalismanTexture(),
    };
  }
  return SHARED_ASSETS;
}

export interface HeroArmorVisual {
  rarity: EquipRarity;
  tintHex?: string;
}

export interface HeroRelicVisual {
  rarity: EquipRarity;
  auraHex?: string;
}

interface GlbArchetypeSpec {
  modelUrl: string;
  prototypeId: string;
  bodyBuild: GlbBodyBuild;
  targetHeight: number;
  flowingSkirt: boolean;
  nativeTextures: boolean;
  rimHex: string;
  rimStrength: number;
  emissiveLift: number;
  poseProfile: GlbPoseProfile;
  cancelBodyScale: boolean;
}

const GLB_ARCHETYPE_CATALOG: Record<string, GlbArchetypeSpec> = {
  xiaoyao: {
    modelUrl: 'models/lixiaoyao.glb',
    prototypeId: 'glb_xiaoyao',
    bodyBuild: 'hero_male',
    targetHeight: 1.82,
    flowingSkirt: false,
    nativeTextures: false,
    rimHex: '#b4ecfa',
    rimStrength: 0.14,
    emissiveLift: 0.0,
    poseProfile: 'default',
    cancelBodyScale: true,
  },
  hero_linger: {
    modelUrl: 'models/linger.glb',
    prototypeId: 'glb_linger',
    bodyBuild: 'hero_female',
    targetHeight: 1.72,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#8ceaff',
    rimStrength: 0.14,
    emissiveLift: 0.025,
    poseProfile: 'linger',
    cancelBodyScale: true,
  },
  hero_yueru: {
    modelUrl: 'models/yueru.glb',
    prototypeId: 'glb_yueru',
    bodyBuild: 'hero_female',
    targetHeight: 1.72,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#ff96b8',
    rimStrength: 0.14,
    emissiveLift: 0.025,
    poseProfile: 'yueru',
    cancelBodyScale: true,
  },
  hero_xuanying: {
    modelUrl: 'models/xuanying.glb',
    prototypeId: 'glb_xuanying',
    bodyBuild: 'hero_male',
    targetHeight: 1.82,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#66f0c8',
    rimStrength: 0.15,
    emissiveLift: 0.025,
    poseProfile: 'xuanying',
    cancelBodyScale: true,
  },
  npc_wine_master: {
    modelUrl: 'models/jiujianxian.glb',
    prototypeId: 'glb_jiujianxian',
    bodyBuild: 'elder_master',
    targetHeight: 1.82,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#f6d27a',
    rimStrength: 0.15,
    emissiveLift: 0.03,
    poseProfile: 'jiujianxian',
    cancelBodyScale: true,
  },
  ally: {
    modelUrl: 'models/xuanying.glb',
    prototypeId: 'glb_xuanying',
    bodyBuild: 'hero_male',
    targetHeight: 1.82,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#66f0c8',
    rimStrength: 0.15,
    emissiveLift: 0.03,
    poseProfile: 'xuanying',
    cancelBodyScale: true,
  },
  bladesman: {
    modelUrl: 'models/enemy_bladesman.glb',
    prototypeId: 'glb_enemy_bladesman',
    bodyBuild: 'armored_vanguard',
    targetHeight: 1.82,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#ff8a58',
    rimStrength: 0.22,
    emissiveLift: 0.045,
    poseProfile: 'enemy',
    cancelBodyScale: false,
  },
  caster: {
    modelUrl: 'models/enemy_caster.glb',
    prototypeId: 'glb_enemy_caster',
    bodyBuild: 'elder_master',
    targetHeight: 1.82,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#bc84ff',
    rimStrength: 0.24,
    emissiveLift: 0.05,
    poseProfile: 'enemy',
    cancelBodyScale: false,
  },
  elite: {
    modelUrl: 'models/enemy_elite.glb',
    prototypeId: 'glb_enemy_elite',
    bodyBuild: 'heavy_general',
    targetHeight: 1.82,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#ff644c',
    rimStrength: 0.24,
    emissiveLift: 0.05,
    poseProfile: 'enemy',
    cancelBodyScale: false,
  },
  boss_titan: {
    modelUrl: 'models/boss_titan.glb',
    prototypeId: 'glb_boss_titan',
    bodyBuild: 'sovereign_boss',
    targetHeight: 1.88,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#ffc85c',
    rimStrength: 0.24,
    emissiveLift: 0.05,
    poseProfile: 'boss',
    cancelBodyScale: false,
  },
  boss_phantom: {
    modelUrl: 'models/boss_phantom.glb',
    prototypeId: 'glb_boss_phantom',
    bodyBuild: 'sovereign_boss',
    targetHeight: 1.88,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#c480ff',
    rimStrength: 0.26,
    emissiveLift: 0.055,
    poseProfile: 'boss',
    cancelBodyScale: false,
  },
  boss_inferno: {
    modelUrl: 'models/boss_inferno.glb',
    prototypeId: 'glb_boss_inferno',
    bodyBuild: 'sovereign_boss',
    targetHeight: 1.88,
    flowingSkirt: false,
    nativeTextures: true,
    rimHex: '#ff7a38',
    rimStrength: 0.26,
    emissiveLift: 0.055,
    poseProfile: 'boss',
    cancelBodyScale: false,
  },
  boss_celestial: {
    modelUrl: 'models/boss_celestial.glb',
    prototypeId: 'glb_boss_celestial',
    bodyBuild: 'sovereign_boss',
    targetHeight: 1.88,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#ff6ea0',
    rimStrength: 0.24,
    emissiveLift: 0.05,
    poseProfile: 'boss',
    cancelBodyScale: false,
  },
  boss_astral: {
    modelUrl: 'models/boss_astral.glb',
    prototypeId: 'glb_boss_astral',
    bodyBuild: 'sovereign_boss',
    targetHeight: 1.88,
    flowingSkirt: true,
    nativeTextures: true,
    rimHex: '#6cf8ff',
    rimStrength: 0.26,
    emissiveLift: 0.055,
    poseProfile: 'boss',
    cancelBodyScale: false,
  },
};

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly weaponHandMount = new THREE.Group();
  readonly weaponBackMount = new THREE.Group();
  readonly weaponMesh: THREE.Group;
  readonly weaponTipLocal = new THREE.Vector3(0, 1.25, 0);
  readonly scale: number;
  readonly archetype: CharacterArchetype;

  private readonly pelvis = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();

  // Seamless continuous SkinnedMesh anatomical body (zero ball-and-cylinder toy seams!)
  private readonly torsoRig: ContinuousTorsoRig;
  private readonly rArmRig: ContinuousLimbRig;
  private readonly lArmRig: ContinuousLimbRig;
  private readonly rLegRig: ContinuousLimbRig;
  private readonly lLegRig: ContinuousLimbRig;

  private readonly rHandGroup: THREE.Group;
  private readonly lHandGroup: THREE.Group;
  private readonly rFootMesh: THREE.Object3D;
  private readonly lFootMesh: THREE.Object3D;

  private readonly ribbonSegs: THREE.Mesh[][] = [];
  private readonly skirtPanels: THREE.Object3D[] = [];
  private readonly capeMesh?: THREE.Mesh;
  private readonly floatingOrbitals: THREE.Object3D[] = [];
  private readonly weaponGlowMat: THREE.MeshStandardMaterial;
  private bladeSteelMat?: THREE.MeshPhysicalMaterial;
  private weaponEdgeMat?: THREE.MeshStandardMaterial;
  private guardCrystalMat?: THREE.MeshPhysicalMaterial;
  private bossRelicEmberMat?: THREE.MeshStandardMaterial;
  private bossEyeMat?: THREE.MeshStandardMaterial;
  private readonly bossRimHandles: SilhouetteRimHandle[] = [];
  private bossArmorMat?: THREE.MeshStandardMaterial;
  private bossTrimMat?: THREE.MeshStandardMaterial;
  private bossOrnamentGroup: THREE.Group | null = null;
  private bossWheelMesh: THREE.Object3D | null = null;
  private bossWingBlades: THREE.Object3D[] = [];
  private readonly skinPrimaryMat?: THREE.MeshPhysicalMaterial;
  private readonly skinSecondaryMat?: THREE.MeshPhysicalMaterial;
  private readonly skinRobeInnerMat?: THREE.MeshPhysicalMaterial;
  private readonly skinAccentMat?: THREE.MeshPhysicalMaterial;
  private readonly skinTrimMat?: THREE.MeshStandardMaterial;
  private readonly skinBronzeMat?: THREE.MeshStandardMaterial;
  private readonly heroHairMat?: THREE.MeshPhysicalMaterial;
  private readonly heroHairBaseMat?: THREE.MeshPhysicalMaterial;
  private heroEyeGroupL?: THREE.Group;
  private heroEyeGroupR?: THREE.Group;
  private heroIrisMat?: THREE.MeshStandardMaterial;
  private heroBrowMat?: THREE.MeshStandardMaterial;
  private heroPonytailGroup?: THREE.Group;
  private readonly heroCrownVariants: Partial<Record<string, THREE.Group>> = {};
  private readonly heroSkinOrnaments: Partial<Record<string, THREE.Group>> = {};
  private heroFrostCrystals: THREE.Object3D[] = [];
  private heroFlamePlumes: THREE.Object3D[] = [];
  private heroStarWheel: THREE.Object3D | null = null;
  private heroSunHalo: THREE.Object3D | null = null;
  private heroSunFeathers: THREE.Object3D[] = [];
  private activeHeroSkinId = 'skin_xiaoyao';
  private heroArmorGroup?: THREE.Group;
  private heroArmorPlateMat?: THREE.MeshPhysicalMaterial;
  private heroArmorTrimMat?: THREE.MeshStandardMaterial;
  private heroArmorRarity: EquipRarity = 'common';
  private heroRelicGroup?: THREE.Group;
  private heroRelicOrbitals: THREE.Object3D[] = [];
  private heroRelicHalo?: THREE.Mesh;
  private heroRelicOrbMat?: THREE.MeshStandardMaterial;
  private heroRelicTalMat?: THREE.MeshStandardMaterial;
  private heroRelicHaloMat?: THREE.MeshBasicMaterial;
  private heroRelicRarity: EquipRarity = 'common';
  private readonly flashMats: THREE.MeshStandardMaterial[] = [];
  private readonly flashMatBase: Array<{ mat: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }> = [];
  private readonly gourdMesh?: THREE.Group;
  private readonly gourdHipMount?: THREE.Group;
  private heroGlbRig?: HeroGlbRig;
  private glbRigs: Record<string, HeroGlbRig> = {};
  private glbBackBridges: Record<string, THREE.Group> = {};
  private glbSlotMounted = new Set<string>();
  private activeGlbKey: string | null = null;
  private distinctPrototypes: Partial<Record<DistinctHeroId, DistinctPrototypeVisuals>> = {};
  private activeDistinctHeroId: DistinctHeroId | null = null;
  private activeDistinctWeapon: THREE.Group | null = null;
  private defaultHeadChildren: THREE.Object3D[] = [];
  private defaultTorsoChildren: THREE.Object3D[] = [];
  private defaultPelvisChildren: THREE.Object3D[] = [];
  private defaultLimbAttachments: THREE.Object3D[] = [];
  private defaultBackScabbard?: THREE.Object3D;
  private limbUpperMat?: THREE.MeshStandardMaterial;
  private limbForeMat?: THREE.MeshStandardMaterial;
  private limbPantsMat?: THREE.MeshStandardMaterial;
  private limbBootMat?: THREE.MeshStandardMaterial;
  private limbSkinMat?: THREE.MeshStandardMaterial;
  // Dedicated slender sculpted female limbs, delicate hands & embroidered boots for 赵灵儿 / 林月如
  private femRArmRig?: ContinuousLimbRig;
  private femLArmRig?: ContinuousLimbRig;
  private femRLegRig?: ContinuousLimbRig;
  private femLLegRig?: ContinuousLimbRig;
  private femRHandGroup?: THREE.Group;
  private femLHandGroup?: THREE.Group;
  private femRFootMesh?: THREE.Group;
  private femLFootMesh?: THREE.Group;
  private femLimbUpperMat?: THREE.MeshPhysicalMaterial;
  private femLimbForeMat?: THREE.MeshPhysicalMaterial;
  private femLimbPantsMat?: THREE.MeshPhysicalMaterial;
  private femLimbBootMat?: THREE.MeshPhysicalMaterial;
  private femLimbTrimMat?: THREE.MeshStandardMaterial;
  private femLimbSkinMat?: THREE.MeshPhysicalMaterial;
  private activeFemaleLimbs = false;
  private glbFaceAccessories: Record<string, THREE.Group> = {};
  private glbHeadAccessories: Record<string, THREE.Group> = {};
  private glbBackAccessories: Record<string, THREE.Group> = {};
  private glbBossEyeGlowMat?: THREE.MeshBasicMaterial;
  private activeBossVariant: BossArchetype | null = null;
  private lastSkinVisual?: HeroSkinVisual;
  private lastPoseArgs?: { pose: PoseName; t: number; elapsed: number; moveSpeed: number };
  private currentOpacity = 1;

  private weaponDrawn = true;
  private hitFlash = 0;
  private ribbonPhase = 0;
  private phase2Active = false;
  private weaponTierFactor = 0.08;
  private weaponTierBoost = 0.65;
  private swordGlowInput = 0.85;

  private readonly _rShoulder = new THREE.Vector3();
  private readonly _lShoulder = new THREE.Vector3();
  private readonly _rHip = new THREE.Vector3();
  private readonly _lHip = new THREE.Vector3();
  private readonly _rTarget = new THREE.Vector3();
  private readonly _lTarget = new THREE.Vector3();
  private readonly _rPole = new THREE.Vector3();
  private readonly _lPole = new THREE.Vector3();
  private readonly _mid = new THREE.Vector3();
  private readonly _end = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly _upY = new THREE.Vector3(0, 1, 0);
  private readonly _lowerQuat = new THREE.Quaternion();
  private readonly _shoulderLocalR = new THREE.Vector3();
  private readonly _shoulderLocalL = new THREE.Vector3();

  // True 7.7-head live-action athletic adult human proportions
  private readonly hipY = 0.98;
  private readonly shoulderX: number;
  private readonly defaultShoulderY: number;
  private readonly hipX = 0.122;
  private readonly upperArmLen = 0.32;
  private readonly foreArmLen = 0.30;
  private readonly thighLen = 0.48;
  private readonly shinLen = 0.48;

  constructor(archetype: CharacterArchetype) {
    const assets = getSharedAssets();
    this.archetype = archetype;
    this.scale =
      archetype === 'boss'
        ? 1.52
        : archetype === 'elite'
          ? 1.22
          : archetype === 'bladesman'
            ? 1.07
            : archetype === 'caster'
              ? 1.04
              : 1.02;

    const isHeroLike = archetype === 'xiaoyao' || archetype === 'ally';
    const isBossOrElite = archetype === 'boss' || archetype === 'elite';
    // Natural sloping Donghua shoulder sockets nested cleanly inside the trapezius-deltoid mantle (ZERO protruding marshmallow tops!)
    this.shoulderX = archetype === 'boss' ? 0.270 : archetype === 'elite' ? 0.248 : isHeroLike ? 0.194 : 0.236;
    this.defaultShoulderY = isHeroLike ? 0.398 : 0.452;
    this._shoulderLocalR.set(-this.shoulderX, this.defaultShoulderY, 0.0);
    this._shoulderLocalL.set(this.shoulderX, this.defaultShoulderY, 0.0);

    this.root.add(this.bodyGroup);
    this.bodyGroup.scale.setScalar(this.scale);

    // Grounded contact shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      map: assets.shadowTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(assets.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.032;
    this.bodyGroup.add(shadow);

    const palette = this.buildPalette(archetype, assets);
    this.weaponGlowMat = palette.weaponGlow;
    if (archetype === 'xiaoyao') {
      this.skinPrimaryMat = palette.primary as THREE.MeshPhysicalMaterial;
      this.skinSecondaryMat = palette.secondary as THREE.MeshPhysicalMaterial;
      this.skinRobeInnerMat = palette.robeInner as THREE.MeshPhysicalMaterial;
      this.skinAccentMat = palette.accent as THREE.MeshPhysicalMaterial;
      this.skinTrimMat = palette.trim as THREE.MeshStandardMaterial;
      this.skinBronzeMat = palette.bronze;
      this.heroHairMat = palette.hair as THREE.MeshPhysicalMaterial;
      this.heroHairBaseMat = palette.hairBase as THREE.MeshPhysicalMaterial;
    } else if (archetype === 'boss') {
      this.bossArmorMat = palette.primary as THREE.MeshStandardMaterial;
      this.bossTrimMat = palette.trim as THREE.MeshStandardMaterial;
    }
    this.flashMats.push(palette.primary, palette.secondary, palette.armor);
    for (const m of this.flashMats) {
      this.flashMatBase.push({
        mat: m,
        emissive: m.emissive.clone(),
        intensity: m.emissiveIntensity,
      });
    }

    // Pelvis Root & Seamless Continuous Torso SkinnedMesh
    this.pelvis.position.set(0, this.hipY, 0);
    this.bodyGroup.add(this.pelvis);

    const torsoStyle =
      archetype === 'boss'
        ? 'boss'
        : archetype === 'elite' || archetype === 'bladesman'
          ? 'armored'
          : archetype === 'caster'
            ? 'robe'
            : 'hero';
    const torsoMat = isHeroLike ? palette.primary : archetype === 'caster' ? palette.robeOuter : palette.armor;
    this.torsoRig = createSeamlessTorsoSkinnedMesh(torsoStyle, torsoMat);
    this.pelvis.add(this.torsoRig.mesh);

    // Sculpted Waist Sash (锦缎腰封) + Seamless Dark Pelvis Connector + Flowing Layered Donghua Coat-Tails
    if (isHeroLike || archetype === 'caster') {
      // Solid dark-indigo pelvis/hip connector sealing hips into thighs cleanly (ZERO white pelvis corners below sash!)
      const pelvisBrief = new THREE.Mesh(new THREE.SphereGeometry(0.158, 22, 14), palette.pants);
      pelvisBrief.scale.set(1.02, 0.72, 0.76);
      pelvisBrief.position.set(0, -0.058, 0);
      pelvisBrief.castShadow = true;
      this.pelvis.add(pelvisBrief);

      const waistSash = new THREE.Mesh(assets.heroWaistSash, palette.trim);
      waistSash.castShadow = true;
      waistSash.receiveShadow = true;
      this.pelvis.add(waistSash);

      // Crisp top & bottom gold-trimmed silk sash piping rims
      const sashTopRim = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.0062, 8, 28), palette.bronze);
      sashTopRim.rotation.x = Math.PI / 2;
      sashTopRim.scale.set(1.01, 0.78, 1);
      sashTopRim.position.y = 0.122;
      const sashBotRim = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.0062, 8, 28), palette.bronze);
      sashBotRim.rotation.x = Math.PI / 2;
      sashBotRim.scale.set(1.01, 0.78, 1);
      sashBotRim.position.y = -0.032;
      this.pelvis.add(sashTopRim, sashBotRim);

      // Sleek woven accent waist-knot cord & twin hanging front tassels
      const accentWrap = new THREE.Mesh(new THREE.TorusGeometry(0.164, 0.009, 8, 28), palette.accent);
      accentWrap.rotation.x = Math.PI / 2;
      accentWrap.scale.set(1.02, 0.79, 1);
      accentWrap.position.y = 0.045;
      this.pelvis.add(accentWrap);

      // Ornate carved Celadon-Jade & Gold Waist Clasp (玉带扣)
      const claspFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.039, 0.018, 16), palette.bronze);
      claspFrame.rotation.x = Math.PI / 2;
      claspFrame.scale.set(1.18, 0.88, 0.72);
      claspFrame.position.set(0, 0.045, 0.136);
      const claspJade = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.022, 0),
        new THREE.MeshPhysicalMaterial({
          color: archetype === 'caster' ? '#9c68ff' : '#58c4b2',
          emissive: new THREE.Color(archetype === 'caster' ? '#4a2096' : '#18524a'),
          emissiveIntensity: 0.28,
          roughness: 0.16,
          clearcoat: 0.9,
        }),
      );
      claspJade.scale.set(1.05, 0.88, 0.42);
      claspJade.position.set(0, 0.045, 0.146);
      this.pelvis.add(claspFrame, claspJade);

      // Twin hanging braided silk waist cords with gold tassel beads
      for (const s of [-1, 1]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0038, 0.160, 8), palette.accent);
        cord.position.set(s * 0.024, -0.056, 0.140);
        cord.rotation.set(-0.08, 0, s * -0.10);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 8, 6), palette.bronze);
        bead.position.set(s * 0.034, -0.134, 0.146);
        const tasselEnd = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.055, 8), palette.accent);
        tasselEnd.position.set(s * 0.037, -0.168, 0.148);
        this.pelvis.add(cord, bead, tasselEnd);
      }

      // Softly Curved Multi-Layered Flowing Donghua Hanfu Coat-Tails (tucked seamlessly inside waist sash!)
      const frontCoat = new THREE.Mesh(assets.heroFrontCoat, palette.robeOuter);
      frontCoat.position.set(0, -0.016, 0);
      frontCoat.castShadow = true;
      this.pelvis.add(frontCoat);
      this.skirtPanels.push(frontCoat);

      const backCoat = new THREE.Mesh(assets.heroBackCoat, palette.robeOuter);
      backCoat.rotation.y = Math.PI;
      backCoat.position.set(0, -0.014, 0);
      backCoat.castShadow = true;
      this.pelvis.add(backCoat);
      this.skirtPanels.push(backCoat);

      const leftCoat = new THREE.Mesh(assets.heroSideCoat, palette.robeOuter);
      leftCoat.rotation.y = Math.PI / 2;
      leftCoat.position.set(0, -0.016, 0);
      leftCoat.castShadow = true;
      this.pelvis.add(leftCoat);
      this.skirtPanels.push(leftCoat);

      const rightCoat = new THREE.Mesh(assets.heroSideCoat, palette.robeOuter);
      rightCoat.rotation.y = -Math.PI / 2;
      rightCoat.position.set(0, -0.016, 0);
      rightCoat.castShadow = true;
      this.pelvis.add(rightCoat);
      this.skirtPanels.push(rightCoat);

      // Longer Flowing Mist-Silk Inner Back Swallowtail Layer peeking gracefully BELOW outer brocade coat!
      if (isHeroLike) {
        const innerCape = new THREE.Mesh(assets.heroInnerCape, palette.robeInner);
        innerCape.rotation.y = Math.PI;
        innerCape.position.set(0, -0.018, 0.008);
        innerCape.castShadow = true;
        this.pelvis.add(innerCape);
        this.capeMesh = innerCape;
      }
    } else {
      const belt = new THREE.Mesh(assets.belt, palette.leather);
      belt.scale.set(1.06, 1, 0.80);
      belt.position.y = 0.04;
      this.pelvis.add(belt);

      const buckleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.022, 16), palette.bronze);
      buckleBase.rotation.x = Math.PI / 2;
      buckleBase.scale.set(1.12, 0.92, 0.72);
      buckleBase.position.set(0, 0.04, 0.156);
      this.pelvis.add(buckleBase);

      const sashCord = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.016, 10, 26), palette.accent);
      sashCord.rotation.x = Math.PI / 2;
      sashCord.scale.set(1.04, 0.80, 1);
      sashCord.position.y = 0.008;
      this.pelvis.add(sashCord);

      const frontSkirt = new THREE.Mesh(assets.frontSkirt, palette.robeOuter);
      frontSkirt.position.set(0, 0.005, 0);
      frontSkirt.castShadow = true;
      this.pelvis.add(frontSkirt);
      this.skirtPanels.push(frontSkirt);

      const backSkirt = new THREE.Mesh(assets.backSkirt, palette.robeOuter);
      backSkirt.rotation.y = Math.PI;
      backSkirt.position.set(0, 0.005, 0);
      backSkirt.castShadow = true;
      this.pelvis.add(backSkirt);
      this.skirtPanels.push(backSkirt);

      const leftSkirt = new THREE.Mesh(assets.sideSkirt, palette.robeInner);
      leftSkirt.rotation.y = Math.PI / 2;
      leftSkirt.position.set(0, 0.005, 0);
      leftSkirt.castShadow = true;
      this.pelvis.add(leftSkirt);
      this.skirtPanels.push(leftSkirt);

      const rightSkirt = new THREE.Mesh(assets.sideSkirt, palette.robeInner);
      rightSkirt.rotation.y = -Math.PI / 2;
      rightSkirt.position.set(0, 0.005, 0);
      rightSkirt.castShadow = true;
      this.pelvis.add(rightSkirt);
      this.skirtPanels.push(rightSkirt);
    }

    // Upper Torso Attachment Group (locked to chestBone pivot at y = 0.09)
    this.torso.position.set(0, 0.09, 0);
    this.pelvis.add(this.torso);

    // Tailored FLUSH Two-Layer V-Shaped Hanfu Cross-Collar + Cloud-Shoulder Mantle (ZERO floating bar, ZERO protruding flaps, ZERO bulbous domes!)
    if (isHeroLike || archetype === 'caster') {
      const innerVCollar = new THREE.Mesh(assets.innerCollarHero, palette.robeInner);
      innerVCollar.position.y = -0.09;
      const collarL = new THREE.Mesh(assets.collarHeroL, palette.secondary);
      collarL.position.y = -0.09;
      const collarR = new THREE.Mesh(assets.collarHeroR, palette.secondary);
      collarR.position.y = -0.09;
      // Sleek continuous Xianxia cloud-shoulder mantle (云肩) hugging shoulders & upper back seamlessly!
      const shoulderMantle = new THREE.Mesh(assets.shoulderMantleHero, palette.secondary);
      shoulderMantle.position.y = -0.09;
      shoulderMantle.castShadow = true;
      this.torso.add(innerVCollar, collarL, collarR, shoulderMantle);
    }

    // Sculpted War Pauldrons for Armored Enemies/Bosses ONLY (Hero/Ally use flush Hanfu cloud-shoulder mantle above!)
    if (!isHeroLike && archetype !== 'caster') {
      for (const side of [-1, 1]) {
        const sh = new THREE.Mesh(assets.pauldronArmor, palette.armor);
        if (archetype === 'boss') {
          sh.scale.set(1.42, 1.18, 1.32);
          sh.position.set(side * 0.270, 0.478, 0.0);
          sh.rotation.set(0, side > 0 ? 0 : Math.PI, side * -0.24);
        } else if (archetype === 'elite') {
          sh.scale.set(1.24, 1.04, 1.18);
          sh.position.set(side * 0.248, 0.468, 0.0);
          sh.rotation.set(0, side > 0 ? 0 : Math.PI, side * -0.22);
        } else {
          sh.scale.set(1.06, 0.94, 1.04);
          sh.position.set(side * 0.232, 0.46, 0.0);
          sh.rotation.set(0, side > 0 ? 0 : Math.PI, side * -0.2);
        }
        sh.castShadow = true;
        this.torso.add(sh);
      }
    }

    this.weaponBackMount.position.set(0.04, 0.39, -0.175);
    this.weaponBackMount.rotation.set(0.1, 0, -2.52);
    this.torso.add(this.weaponBackMount);

    // Stylized 3D Donghua / Anime Head Mounted Seamlessly Above Solid Sealed Neck Base
    this.head.position.set(0, isHeroLike ? 0.502 : 0.508, 0.006);
    this.torso.add(this.head);
    this.buildHeadDetails(archetype, palette, assets);

    // Armored Iron Gorget ONLY for armored enemies/bosses (Hero/Ally use seamless tailored V-collar above!)
    if (!isHeroLike && archetype !== 'caster') {
      const gorget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.084, 0.122, 0.068, 22),
        palette.armor,
      );
      gorget.position.set(0, 0.504, 0.01);
      this.torso.add(gorget);
      const gorgetTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.086, 0.011, 10, 24),
        palette.bronze,
      );
      gorgetTrim.rotation.x = Math.PI / 2 + 0.1;
      gorgetTrim.position.set(0, 0.536, 0.012);
      this.torso.add(gorgetTrim);
    }

    // Grounded Realistic Archetype Accessories
    if (isHeroLike) {
      const chestStrap = new THREE.Mesh(assets.strapHero, palette.leather);
      chestStrap.position.y = -0.09;
      this.torso.add(chestStrap);

      const scabbard = createSculptedScabbardGroup(palette.leather, palette.bronze);
      this.defaultBackScabbard = scabbard;
      this.weaponBackMount.add(scabbard);

      // Authentic carved Celadon Jade Pendant (玉佩) hanging at waist
      const jade = new THREE.Mesh(
        new THREE.TorusGeometry(0.032, 0.01, 10, 20),
        new THREE.MeshPhysicalMaterial({
          color: archetype === 'ally' ? '#66b4a8' : '#4a8a7e',
          roughness: 0.22,
          metalness: 0.05,
          clearcoat: 0.6,
          clearcoatRoughness: 0.18,
        }),
      );
      jade.position.set(-0.185, -0.05, 0.115);
      this.pelvis.add(jade);

      this.gourdHipMount = new THREE.Group();
      this.gourdHipMount.position.set(0.23, -0.04, -0.09);
      this.pelvis.add(this.gourdHipMount);
      this.gourdMesh = this.buildWineGourd(palette.bronze, palette.accent);
      this.gourdHipMount.add(this.gourdMesh);

      if (archetype === 'xiaoyao') {
        this.buildHeroArmorAndRelicVisuals(assets);
        this.buildHeroSkinOrnaments();
      }
    } else if (archetype === 'bladesman') {
      const strap = new THREE.Mesh(assets.strapVanguard, palette.leather);
      strap.position.y = -0.09;
      this.torso.add(strap);
      // 护心镜、披膊叠片、兽首腰带、腿裙甲、护臂护胫由 ArmorDetailKit 统一构建（见 attachArmorDetailKit）
    } else if (archetype === 'elite') {
      const cape = new THREE.Mesh(assets.capePanel, palette.accent);
      cape.rotation.y = Math.PI;
      cape.position.set(0, 0.48, -0.055);
      cape.castShadow = true;
      this.torso.add(cape);
      this.capeMesh = cape;

      // 明光铠双圆护由 ArmorDetailKit 构建
    } else if (archetype === 'caster') {
      const talMat = new THREE.MeshStandardMaterial({
        map: assets.talismanTex,
        emissive: new THREE.Color('#6b32d6'),
        emissiveIntensity: 0.46,
        roughness: 0.85,
        side: THREE.DoubleSide,
      });
      const talGeo = new THREE.PlaneGeometry(0.088, 0.25);
      for (let i = 0; i < 4; i++) {
        const tal = new THREE.Mesh(talGeo, talMat);
        tal.userData.orbitPhase = (i / 4) * Math.PI * 2;
        this.torso.add(tal);
        this.floatingOrbitals.push(tal);
      }
    } else if (archetype === 'boss') {
      // Heavy Draped Dark-Crimson Sovereign War Cape
      const cape = new THREE.Mesh(assets.capePanel, palette.accent);
      cape.rotation.y = Math.PI;
      cape.position.set(0, 0.49, -0.058);
      cape.castShadow = true;
      this.torso.add(cape);
      this.capeMesh = cape;

      // 首领护心镜（含两侧小护镜）由 ArmorDetailKit 构建

      // Restrained forged dark-iron & oxidized-bronze floating war-relic swords (NO cartoon neon torus rings!)
      const relicSteelMat = new THREE.MeshStandardMaterial({
        map: assets.steelPbr.map,
        bumpMap: assets.steelPbr.bumpMap,
        bumpScale: 0.02,
        roughnessMap: assets.steelPbr.roughnessMap,
        color: '#b8c0ca',
        emissive: new THREE.Color('#2a090d'),
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.88,
      });
      const emberFullerMat = new THREE.MeshStandardMaterial({
        color: '#802026',
        emissive: new THREE.Color('#b6282e'),
        emissiveIntensity: 0.72,
        roughness: 0.35,
        metalness: 0.6,
      });
      this.bossRelicEmberMat = emberFullerMat;
      for (const ang of [-0.72, 0, 0.72]) {
        const sw = new THREE.Group();
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.042, 0.84, 4), relicSteelMat);
        b.scale.set(1, 1, 0.28);
        b.rotation.y = Math.PI / 4;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.18, 4), relicSteelMat);
        tip.scale.set(1, 1, 0.28);
        tip.rotation.y = Math.PI / 4;
        tip.position.y = 0.51;
        const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.01, 0.74, 4), emberFullerMat);
        fuller.scale.set(1, 1, 0.55);
        fuller.rotation.y = Math.PI / 4;
        const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.25, 8), palette.bronze);
        guard.rotation.z = Math.PI / 2;
        guard.position.y = -0.41;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.18, 8), palette.leather);
        hilt.position.y = -0.51;
        const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 16), palette.bronze);
        pommel.position.y = -0.62;
        sw.add(b, tip, fuller, guard, hilt, pommel);
        sw.position.set(Math.sin(ang) * 0.68, 0.74 + Math.cos(ang) * 0.22, -0.36);
        sw.rotation.z = -ang * 0.78;
        sw.userData.baseY = sw.position.y;
        sw.userData.phase = ang * 2.1;
        this.torso.add(sw);
        this.floatingOrbitals.push(sw);
      }
    }

    // Continuous Seamless SkinnedMesh Arms & Legs (ZERO floating shoulder/elbow/knee sphere seams!)
    const upperArmMat = isHeroLike ? palette.primary : archetype === 'caster' ? palette.robeOuter : palette.armor;
    const foreArmMat = isHeroLike ? palette.trim : archetype === 'caster' ? palette.secondary : palette.armor;
    const lowerLegMat = isHeroLike ? palette.bootMat : isBossOrElite ? palette.armor : palette.leather;

    const armSpec = {
      kind: 'arm' as const,
      upperLen: this.upperArmLen,
      lowerLen: this.foreArmLen,
      topCapRadius: isBossOrElite ? 0.088 : 0.062,
      upperRadii: isBossOrElite
        ? ([
            [0.086, 0.0],
            [0.078, 0.35],
            [0.068, 0.85],
            [0.064, 1.0],
          ] as Array<[number, number]>)
        : ([
            [0.062, 0.0],
            [0.061, 0.40],
            [0.056, 0.85],
            [0.052, 1.0],
          ] as Array<[number, number]>),
      lowerRadii: isBossOrElite
        ? ([
            [0.064, 0.0],
            [0.068, 0.25],
            [0.056, 0.72],
            [0.044, 1.0],
          ] as Array<[number, number]>)
        : ([
            [0.052, 0.0],
            [0.055, 0.24],
            [0.046, 0.74],
            [0.039, 1.0],
          ] as Array<[number, number]>),
      splitT: 0.54,
      clothFolds: isHeroLike || archetype === 'caster',
      cuffRidge: 0.010,
    };

    const legSpec = {
      kind: 'leg' as const,
      upperLen: this.thighLen,
      lowerLen: this.shinLen,
      topCapRadius: isBossOrElite ? 0.104 : 0.090,
      upperRadii: isBossOrElite
        ? ([
            [0.102, 0.0],
            [0.098, 0.35],
            [0.084, 0.82],
            [0.074, 1.0],
          ] as Array<[number, number]>)
        : ([
            [0.090, 0.0],
            [0.084, 0.36],
            [0.071, 0.82],
            [0.062, 1.0],
          ] as Array<[number, number]>),
      lowerRadii: isBossOrElite
        ? ([
            [0.074, 0.0],
            [0.076, 0.3],
            [0.062, 0.76],
            [0.048, 1.0],
          ] as Array<[number, number]>)
        : ([
            [0.062, 0.0],
            [0.065, 0.30],
            [0.054, 0.76],
            [0.046, 1.0],
          ] as Array<[number, number]>),
      splitT: 0.53,
      clothFolds: false,
      cuffRidge: 0.010,
    };

    this.rArmRig = createSeamlessLimbSkinnedMesh(armSpec, upperArmMat, foreArmMat);
    this.lArmRig = createSeamlessLimbSkinnedMesh(armSpec, upperArmMat, foreArmMat);
    this.rLegRig = createSeamlessLimbSkinnedMesh(legSpec, palette.pants, lowerLegMat);
    this.lLegRig = createSeamlessLimbSkinnedMesh(legSpec, palette.pants, lowerLegMat);
    this.limbUpperMat = upperArmMat as THREE.MeshStandardMaterial;
    this.limbForeMat = foreArmMat as THREE.MeshStandardMaterial;
    this.limbPantsMat = palette.pants as THREE.MeshStandardMaterial;
    this.limbBootMat = lowerLegMat as THREE.MeshStandardMaterial;
    this.limbSkinMat = palette.skin as THREE.MeshStandardMaterial;
    this.bodyGroup.add(this.rArmRig.mesh, this.lArmRig.mesh, this.rLegRig.mesh, this.lLegRig.mesh);

    // Mount Gold-Trimmed Xianxia Arm Bracer Cuffs & Knee-High Martial Boot Guards directly to elbow/knee bones!
    if (isHeroLike) {
      const bracerTopRimGeo = new THREE.TorusGeometry(0.062, 0.0062, 8, 20);
      const bracerCrestGeo = new THREE.OctahedronGeometry(0.013, 0);
      for (const armRig of [this.rArmRig, this.lArmRig]) {
        const cuffRim = new THREE.Mesh(bracerTopRimGeo, palette.bronze);
        cuffRim.rotation.x = Math.PI / 2;
        cuffRim.position.set(0, -0.028, 0);
        const crest = new THREE.Mesh(bracerCrestGeo, palette.bronze);
        crest.scale.set(0.85, 1.45, 0.45);
        crest.position.set(0, -0.105, -0.056);
        armRig.midBone.add(cuffRim, crest);
        this.defaultLimbAttachments.push(cuffRim, crest);
      }

      const bootCollarGeo = new THREE.TorusGeometry(0.068, 0.0068, 8, 22);
      const kneePlateGeo = new THREE.SphereGeometry(0.044, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const shinStrapGeo = new THREE.TorusGeometry(0.060, 0.0046, 6, 18);
      for (const legRig of [this.rLegRig, this.lLegRig]) {
        const bootRim = new THREE.Mesh(bootCollarGeo, palette.bronze);
        bootRim.rotation.x = Math.PI / 2;
        bootRim.position.set(0, -0.026, 0);

        const kneeGuard = new THREE.Mesh(kneePlateGeo, palette.bronze);
        kneeGuard.rotation.x = Math.PI / 2;
        kneeGuard.scale.set(0.95, 0.48, 1.15);
        kneeGuard.position.set(0, -0.012, 0.056);

        const shinStrap = new THREE.Mesh(shinStrapGeo, palette.trim);
        shinStrap.rotation.x = Math.PI / 2;
        shinStrap.position.set(0, -0.165, 0);

        legRig.midBone.add(bootRim, kneeGuard, shinStrap);
        this.defaultLimbAttachments.push(bootRim, kneeGuard, shinStrap);
      }
    }

    // 敌方精细甲胄 / 道袍细节（合并几何，每原型缓存）
    if (!isHeroLike) {
      this.attachArmorDetailKit(archetype, palette);
    }

    // Properly Proportioned Sculpted Anime Hands (with gold-rimmed martial bracer cuffs) & Detailed Martial Boots
    const handMat = isHeroLike || archetype === 'caster' ? palette.skin : isBossOrElite ? palette.armor : palette.leather;
    this.rHandGroup = createRealisticHandGroup(
      handMat,
      'grip',
      isHeroLike ? palette.bronze : undefined,
      isHeroLike ? palette.trim : undefined,
    );
    this.lHandGroup = createRealisticHandGroup(
      handMat,
      isHeroLike ? 'swordFinger' : 'grip',
      isHeroLike ? palette.bronze : undefined,
      isHeroLike ? palette.trim : undefined,
    );

    this.rFootMesh = createDetailedMartialBootGroup(lowerLegMat, palette.trim, palette.bronze);
    this.lFootMesh = createDetailedMartialBootGroup(lowerLegMat, palette.trim, palette.bronze);
    this.bodyGroup.add(this.rHandGroup, this.lHandGroup, this.rFootMesh, this.lFootMesh);

    this.bodyGroup.add(this.weaponHandMount);
    this.weaponMesh = this.buildWeapon(archetype, palette, assets);
    this.weaponHandMount.add(this.weaponMesh);
    this.setWeaponDrawn(true);

    // Snapshot default procedural sub-trees so bespoke hero/NPC prototypes (赵灵儿/林月如/玄影/酒剑仙) swap cleanly without duplicating Li Xiaoyao!
    this.defaultHeadChildren = [...this.head.children];
    this.defaultTorsoChildren = this.torso.children.filter((c) => c !== this.head && c !== this.weaponBackMount);
    this.defaultPelvisChildren = this.pelvis.children.filter((c) => c !== this.torso);

    this.applyPose('combatIdle', 0, 0, 0.016);

    // Wire EVERY archetype to its own dedicated sculpted Hunyuan3D-2 Colab GLB model!
    // Defer default 'xiaoyao' and 'boss' by one microtask so immediate synchronous swaps
    // (e.g. wineRig -> npc_wine_master, saved hero -> hero_linger, boss -> applyBossArchetype('phantom'))
    // load ONLY their exact target GLB without wasted fetches!
    if (archetype === 'xiaoyao') {
      queueMicrotask(() => {
        if (!this.activeGlbKey) this.requestGlbSlot('xiaoyao');
      });
    } else if (archetype === 'boss') {
      queueMicrotask(() => {
        if (!this.activeGlbKey) this.requestGlbSlot(this.activeBossVariant ? `boss_${this.activeBossVariant}` : 'boss_titan');
      });
    } else if (GLB_ARCHETYPE_CATALOG[archetype]) {
      this.requestGlbSlot(archetype);
    }
  }

  private buildGlbSignatureAccessories(glb: HeroGlbRig, backBridge: THREE.Group): void {
    const assets = getSharedAssets();
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#e6c068',
      emissive: new THREE.Color('#4a300c'),
      emissiveIntensity: 0.22,
      roughness: 0.26,
      metalness: 0.86,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: assets.steelPbr.map,
      color: '#cfd8e4',
      roughness: 0.26,
      metalness: 0.88,
    });

    const addFlushChestMirror = (radius: number, doubleMirror: boolean, accentHex: string) => {
      const grp = new THREE.Group();
      const accentMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.55,
      });
      const makeOne = (ox: number, r: number) => {
        const m = new THREE.Group();
        m.position.set(ox, 0, 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.14, 8, 22), bronzeMat);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.96, 0.014, 18), steelMat);
        disc.rotation.x = Math.PI / 2;
        const boss = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.28, 0), accentMat);
        boss.position.z = 0.01;
        m.add(rim, disc, boss);
        return m;
      };
      if (doubleMirror) {
        grp.add(makeOne(-0.068, radius * 0.72), makeOne(0.068, radius * 0.72));
      } else {
        grp.add(makeOne(0, radius));
      }
      glb.chestSocket.add(grp);
    };

    const buildSilverBeard = (colorHex = '#d8dfec'): THREE.Group => {
      const grp = new THREE.Group();
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: 0.38,
        metalness: 0.06,
        sheen: 0.55,
        sheenColor: new THREE.Color('#ffffff'),
      });
      const beard = new THREE.Mesh(assets.spikeBeardMain, mat);
      beard.scale.setScalar(0.95);
      beard.position.set(0, -0.095, 0.014);
      beard.rotation.x = 0.08;
      const mustL = new THREE.Mesh(assets.spikeMustacheL, mat);
      mustL.scale.setScalar(0.92);
      mustL.position.set(-0.014, -0.056, 0.022);
      mustL.rotation.set(0.10, -0.25, -0.35);
      const mustR = new THREE.Mesh(assets.spikeMustacheR, mat);
      mustR.scale.setScalar(0.92);
      mustR.position.set(0.014, -0.056, 0.022);
      mustR.rotation.set(0.10, 0.25, 0.35);
      grp.add(beard, mustL, mustR);
      return grp;
    };

    if (this.archetype === 'xiaoyao' || this.archetype === 'ally') {
      // 1. 赵灵儿 (hero_linger): Lotus-Jade Crown + twin floating Sky-Silk Fairy Ribbons (仙女披帛)!
      const lingerCrown = new THREE.Group();
      const jadeMat = new THREE.MeshPhysicalMaterial({
        color: '#6ce8ff',
        emissive: new THREE.Color('#2894cc'),
        emissiveIntensity: 0.45,
        roughness: 0.16,
        clearcoat: 0.9,
      });
      const lotusBase = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 22), bronzeMat);
      lotusBase.rotation.x = Math.PI / 2;
      lotusBase.position.set(0, -0.01, 0.04);
      lingerCrown.add(lotusBase);
      for (let i = -2; i <= 2; i++) {
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.064, 5), i === 0 ? jadeMat : bronzeMat);
        petal.position.set(i * 0.024, 0.018 - Math.abs(i) * 0.006, 0.082 - Math.abs(i) * 0.012);
        petal.rotation.z = -i * 0.22;
        petal.rotation.x = 0.16;
        lingerCrown.add(petal);
      }
      lingerCrown.visible = false;
      glb.headSocket.add(lingerCrown);
      this.glbHeadAccessories.hero_linger = lingerCrown;

      const lingerRibbons = new THREE.Group();
      const skySilkMat = new THREE.MeshPhysicalMaterial({
        color: '#6ad8f8',
        emissive: new THREE.Color('#1c6a98'),
        emissiveIntensity: 0.14,
        roughness: 0.44,
        sheen: 0.65,
        sheenColor: new THREE.Color('#dff8ff'),
        transparent: true,
        opacity: 0.90,
        side: THREE.DoubleSide,
      });
      const arcRibbonGeo = new THREE.TorusGeometry(0.28, 0.014, 6, 26, Math.PI * 0.92);
      const arcRibbon = new THREE.Mesh(arcRibbonGeo, skySilkMat);
      arcRibbon.position.set(0, 0.34, -0.18);
      arcRibbon.rotation.set(0.28, 0, -0.12);
      lingerRibbons.add(arcRibbon);
      for (const s of [-1, 1]) {
        const trail = new THREE.Mesh(assets.silkRibbonSeg, skySilkMat);
        trail.scale.set(2.2, 5.2, 1.4);
        trail.position.set(s * 0.24, 0.32, -0.17);
        trail.rotation.set(0.18, s * 0.24, s * -0.16);
        lingerRibbons.add(trail);
      }
      lingerRibbons.visible = false;
      backBridge.add(lingerRibbons);
      this.glbBackAccessories.hero_linger = lingerRibbons;

      // 2. 林月如 (hero_yueru): Golden Phoenix Hairpin & Graceful Draped Crimson Ribbons!
      const yueruCrown = new THREE.Group();
      const roseMat = new THREE.MeshPhysicalMaterial({
        color: '#e83e68',
        emissive: new THREE.Color('#6a102a'),
        emissiveIntensity: 0.18,
        roughness: 0.36,
        sheen: 0.55,
        sheenColor: new THREE.Color('#ffc4d6'),
        side: THREE.DoubleSide,
      });
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 8), bronzeMat);
      pin.rotation.z = Math.PI / 2 - 0.14;
      pin.position.set(0, 0.015, 0.01);
      const phoenixCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), roseMat);
      phoenixCrest.scale.set(1.2, 1.4, 0.55);
      phoenixCrest.position.set(0, 0.032, 0.072);
      yueruCrown.add(pin, phoenixCrest);
      yueruCrown.visible = false;
      glb.headSocket.add(yueruCrown);
      this.glbHeadAccessories.hero_yueru = yueruCrown;

      const yueruRibbons = new THREE.Group();
      for (const s of [-1, 1]) {
        const sash = new THREE.Mesh(assets.silkRibbonSeg, roseMat);
        sash.scale.set(1.9, 4.6, 1.2);
        sash.position.set(s * 0.15, 0.36, -0.16);
        sash.rotation.set(0.24, s * 0.18, s * -0.14);
        yueruRibbons.add(sash);
      }
      yueruRibbons.visible = false;
      backBridge.add(yueruRibbons);
      this.glbBackAccessories.hero_yueru = yueruRibbons;

      // 3. 酒剑仙 (npc_wine_master): Sculpted Silver-Grey Daoist Beard & Antique Gold Hairpin!
      const wineBeard = buildSilverBeard('#c8cfd8');
      wineBeard.visible = false;
      glb.faceSocket.add(wineBeard);
      this.glbFaceAccessories.npc_wine_master = wineBeard;

      const winePin = new THREE.Group();
      const wPinBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.22, 8), bronzeMat);
      wPinBar.rotation.z = Math.PI / 2;
      wPinBar.position.set(0, 0.02, 0);
      winePin.add(wPinBar);
      winePin.visible = false;
      glb.headSocket.add(winePin);
      this.glbHeadAccessories.npc_wine_master = winePin;

      // 4. 太虚仙尊袍 (skin_taixu_xian): Cosmic Starlight Back Halo!
      const taixuHalo = new THREE.Group();
      const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.9, 2.3), transparent: true, opacity: 0.85 });
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.016, 8, 28), starMat);
      haloRing.position.set(0, 0.44, -0.26);
      taixuHalo.add(haloRing);
      taixuHalo.visible = false;
      backBridge.add(taixuHalo);
      this.glbBackAccessories.skin_taixu_xian = taixuHalo;
    } else if (this.archetype === 'bladesman') {
      // Sculpted Iron War-Helm + Bronze Brim + Crimson Plume on GLB Head + Chest Heart-Mirror!
      const helmGrp = new THREE.Group();
      const helmMat = new THREE.MeshStandardMaterial({
        map: assets.ironArmorTex,
        normalMap: assets.ironArmorNrm,
        color: '#8894a8',
        roughness: 0.40,
        metalness: 0.62,
      });
      const plumeMat = new THREE.MeshStandardMaterial({ color: '#c83428', roughness: 0.62 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.50), helmMat);
      dome.scale.set(1.02, 0.96, 1.12);
      dome.position.set(0, -0.055, 0.042);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.013, 8, 24), bronzeMat);
      brim.rotation.x = Math.PI / 2 - 0.14;
      brim.scale.set(0.98, 1.10, 1);
      brim.position.set(0, -0.042, 0.044);
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.024, 0.08, 10), bronzeMat);
      finial.position.set(0, 0.052, 0.032);
      const plume = new THREE.Mesh(assets.plumeShort, plumeMat);
      plume.position.set(0, 0.086, 0.028);
      helmGrp.add(dome, brim, finial, plume);
      glb.headSocket.add(helmGrp);
      addFlushChestMirror(0.088, false, '#e07a38');
    } else if (this.archetype === 'caster') {
      // Sculpted Silver Daoist Beard + Bronze Daoist Crown & Hairpin + 4 Orbiting Violet Talismans!
      const casterBeard = buildSilverBeard('#e0e6f4');
      glb.faceSocket.add(casterBeard);

      const crownGrp = new THREE.Group();
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.115, 12), bronzeMat);
      crown.position.set(0, 0.022, 0.015);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.24, 8), bronzeMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, 0.032, 0.015);
      crownGrp.add(crown, pin);
      glb.headSocket.add(crownGrp);

      for (const tal of this.floatingOrbitals) {
        backBridge.add(tal);
      }
    } else if (this.archetype === 'elite') {
      // Crimson-Gold Demon War-Crown + Long Plume + Dual Chest Mirrors + Crimson War-Cape!
      const crownGrp = new THREE.Group();
      const plumeMat = new THREE.MeshStandardMaterial({ color: '#e03038', roughness: 0.56 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.015, 8, 24), bronzeMat);
      ring.rotation.x = Math.PI / 2 - 0.14;
      ring.scale.set(0.98, 1.12, 1);
      ring.position.set(0, -0.042, 0.044);
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.11, 10), bronzeMat);
      crest.position.set(0, 0.035, 0.022);
      const plume = new THREE.Mesh(assets.plumeLong, plumeMat);
      plume.position.set(0, 0.072, 0.016);
      crownGrp.add(ring, crest, plume);
      glb.headSocket.add(crownGrp);

      addFlushChestMirror(0.095, true, '#ff4838');
      if (this.capeMesh) {
        this.capeMesh.position.set(0, 0.44, -0.14);
        backBridge.add(this.capeMesh);
      }
    } else if (this.archetype === 'boss') {
      // Sculpted Ribbed Demon Sovereign Horns + Imperial Diadem + Glowing Ruby Gem + HDR Eye Gleam!
      const bossHeadGrp = new THREE.Group();
      const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.016, 10, 26), bronzeMat);
      diadem.rotation.x = Math.PI / 2 - 0.14;
      diadem.scale.set(0.98, 1.14, 1);
      diadem.position.set(0, -0.044, 0.045);
      const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.13, 12), bronzeMat);
      topCrown.position.set(0, 0.042, 0.018);

      const rubyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.35, 0.45) });
      this.glbBossEyeGlowMat = rubyMat;
      const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.020, 0), rubyMat);
      centerGem.scale.set(0.88, 1.38, 0.58);
      centerGem.position.set(0, -0.036, 0.155);

      const hornMat = new THREE.MeshStandardMaterial({
        map: assets.ironArmorTex,
        normalMap: assets.ironArmorNrm,
        vertexColors: true,
        color: '#f2e6d4',
        roughness: 0.32,
        metalness: 0.56,
      });
      const hornL = new THREE.Mesh(assets.hornL, hornMat);
      hornL.scale.setScalar(1.12);
      hornL.position.set(-0.088, -0.038, 0.036);
      const hornR = new THREE.Mesh(assets.hornR, hornMat);
      hornR.scale.setScalar(1.12);
      hornR.position.set(0.088, -0.038, 0.036);

      bossHeadGrp.add(diadem, topCrown, centerGem, hornL, hornR);
      glb.headSocket.add(bossHeadGrp);

      // Subtle HDR Sovereign Eye Gleam orbs aligned cleanly to GLB eye sockets
      const eyeGlowGeo = new THREE.SphereGeometry(0.0085, 8, 6);
      for (const sx of [-1, 1]) {
        const eg = new THREE.Mesh(eyeGlowGeo, rubyMat);
        eg.scale.set(1.35, 0.72, 0.55);
        eg.position.set(sx * 0.031, 0.008, 0.020);
        glb.faceSocket.add(eg);
      }

      addFlushChestMirror(0.105, false, '#ff4050');

      if (this.capeMesh) {
        this.capeMesh.position.set(0, 0.45, -0.15);
        backBridge.add(this.capeMesh);
      }
      for (const sw of this.floatingOrbitals) {
        backBridge.add(sw);
      }
      if (this.bossOrnamentGroup) {
        backBridge.add(this.bossOrnamentGroup);
      }
    }
  }

  private getDefaultGlbKey(): string {
    if (this.archetype === 'xiaoyao') {
      return this.activeDistinctHeroId ?? 'xiaoyao';
    }
    if (this.archetype === 'boss') {
      return `boss_${this.activeBossVariant ?? 'titan'}`;
    }
    return this.archetype;
  }

  private getActiveReadyGlb(): HeroGlbRig | null {
    if (!this.activeGlbKey) return null;
    const rig = this.glbRigs[this.activeGlbKey];
    return rig && rig.isReady() ? rig : null;
  }

  private requestGlbSlot(key: string): void {
    const spec = GLB_ARCHETYPE_CATALOG[key];
    if (!spec) return;
    this.activeGlbKey = key;

    if (!this.glbRigs[key]) {
      const rig = new HeroGlbRig(
        () => this.onGlbSlotReady(key),
        () => this.onGlbSlotFail(key),
        spec.bodyBuild,
        key === 'xiaoyao' ? this.activeHeroSkinId : key,
        {
          modelUrl: spec.modelUrl,
          prototypeId: spec.prototypeId,
          nativeTextures: spec.nativeTextures,
          targetHeight: spec.targetHeight,
          flowingSkirt: spec.flowingSkirt,
          rimHex: spec.rimHex,
          rimStrength: spec.rimStrength,
          emissiveLift: spec.emissiveLift,
          poseProfile: spec.poseProfile,
        },
      );
      rig.setBaseRootScale(spec.cancelBodyScale ? 1.0 / this.scale : 1.0);
      rig.root.visible = false;
      this.glbRigs[key] = rig;
      if (key === 'xiaoyao') {
        this.heroGlbRig = rig;
      }
    }

    this.syncActiveGlbVisibility();
  }

  private onGlbSlotReady(key: string): void {
    const glb = this.glbRigs[key];
    if (!glb || !glb.isReady()) return;

    if (!this.glbSlotMounted.has(key)) {
      this.glbSlotMounted.add(key);
      this.bodyGroup.add(glb.root);

      const hScale = glb.getLandmarks().targetHeight / 1.82;
      const backBridge = new THREE.Group();
      backBridge.name = `glbBackVfxBridge_${key}`;
      backBridge.position.set(0, -0.27 * hScale, 0.180 * hScale);
      glb.backSocket.add(backBridge);
      this.glbBackBridges[key] = backBridge;

      // Bespoke Hunyuan3D-2.1 2K PBR GLBs (including lixiaoyao.glb!) already carry sculpted hair topknots,
      // pauldrons, belts & robes — NEVER mount legacy low-poly procedural crowns or 4-sided cone back spikes!
      if (key === 'xiaoyao') {
        for (const crownGrp of Object.values(this.heroCrownVariants)) {
          if (crownGrp) crownGrp.visible = false;
        }
        for (const ornGrp of Object.values(this.heroSkinOrnaments)) {
          if (ornGrp) ornGrp.visible = false;
        }
        this.buildGlbSignatureAccessories(glb, backBridge);
        this.weaponBackMount.position.set(0.02, 0.36, -0.112);
        this.weaponBackMount.rotation.set(0.06, 0.04, -2.74);
        this.weaponBackMount.scale.setScalar(0.86);
        backBridge.add(this.weaponBackMount);
      }

      if (this.phase2Active) {
        glb.setPhase2(true);
      }
      if (this.currentOpacity < 0.999) {
        glb.setOpacity(this.currentOpacity);
      }
    }

    if (this.activeGlbKey === key) {
      this.syncActiveGlbVisibility();
    } else {
      glb.root.visible = false;
    }
  }

  private onGlbSlotFail(key: string): void {
    if (this.activeGlbKey === key) {
      this.syncActiveGlbVisibility();
    }
  }

  private syncActiveGlbVisibility(): void {
    // Hide all GLB roots first to guarantee zero ghost overlaps during hero or boss swaps
    for (const rig of Object.values(this.glbRigs)) {
      rig.root.visible = false;
    }

    const activeKey = this.activeGlbKey;
    const activeGlb = this.getActiveReadyGlb();

    if (activeGlb && activeKey) {
      activeGlb.root.visible = true;
      // Restore uniform bodyGroup scale so bespoke GLB targetHeight (1.72/1.82/1.88) isn't double-scaled
      this.bodyGroup.scale.setScalar(this.scale);

      // Hide all procedural body, limbs, hands, boots & distinct procedural head/torso/pelvis fallback!
      this.pelvis.visible = false;
      this.rArmRig.mesh.visible = false;
      this.lArmRig.mesh.visible = false;
      this.rLegRig.mesh.visible = false;
      this.lLegRig.mesh.visible = false;
      this.rHandGroup.visible = false;
      this.lHandGroup.visible = false;
      this.rFootMesh.visible = false;
      this.lFootMesh.visible = false;
      this.setFemaleLimbsVisible(false);

      for (const proto of Object.values(this.distinctPrototypes)) {
        if (!proto) continue;
        proto.headGroup.visible = false;
        proto.torsoGroup.visible = false;
        proto.pelvisGroup.visible = false;
        proto.weaponGroup.visible = false;
        if (proto.rSleeveGroup) proto.rSleeveGroup.visible = false;
        if (proto.lSleeveGroup) proto.lSleeveGroup.visible = false;
        if (proto.rLegAccentGroup) proto.rLegAccentGroup.visible = false;
        if (proto.lLegAccentGroup) proto.lLegAccentGroup.visible = false;
      }

      // Keep active signature weapon visible & reparented to active GLB hand/back socket!
      if (this.activeDistinctHeroId && this.activeDistinctWeapon) {
        this.activeDistinctWeapon.visible = true;
        this.weaponMesh.visible = false;
      } else {
        this.weaponMesh.visible = true;
      }

      // Attach floating non-clipping combat orbitals cleanly onto this GLB's back bridge
      const bridge = this.glbBackBridges[activeKey];
      if (bridge) {
        if (this.heroRelicGroup && this.archetype === 'xiaoyao') {
          bridge.add(this.heroRelicGroup);
        }
        if (this.archetype === 'caster') {
          for (const tal of this.floatingOrbitals) {
            bridge.add(tal);
          }
        }
      }

      // Forward Li Xiaoyao 2K PBR skin visual while keeping legacy procedural crowns & low-poly cones hidden
      if (activeKey === 'xiaoyao' && this.lastSkinVisual) {
        activeGlb.setBodyBuild('hero_male');
        activeGlb.setAspectScale(1.0, 1.0, 1.0);
        activeGlb.applySkinTheme(this.lastSkinVisual, this.activeHeroSkinId);
      }
      for (const crownGrp of Object.values(this.heroCrownVariants)) {
        if (crownGrp) crownGrp.visible = false;
      }
      for (const ornGrp of Object.values(this.heroSkinOrnaments)) {
        if (ornGrp) ornGrp.visible = false;
      }

      this.attachHeroWeaponToActiveMount();
      const lp = this.lastPoseArgs;
      activeGlb.resetPoseSmoothing();
      activeGlb.applyGlbPose(lp?.pose ?? 'idle', lp?.t ?? 0, lp?.elapsed ?? 0, 0, lp?.moveSpeed ?? 0);
      this.bodyGroup.updateMatrixWorld(true);
      return;
    }

    // Fallback path while GLB is loading or if unavailable: display procedural rig seamlessly!
    if (this.activeDistinctHeroId) {
      const proto = this.distinctPrototypes[this.activeDistinctHeroId];
      if (proto) {
        const useFemale = proto.bodyPalette.femaleScale;
        this.pelvis.visible = true;
        this.rArmRig.mesh.visible = !useFemale;
        this.lArmRig.mesh.visible = !useFemale;
        this.rLegRig.mesh.visible = !useFemale;
        this.lLegRig.mesh.visible = !useFemale;
        this.rHandGroup.visible = !useFemale;
        this.lHandGroup.visible = !useFemale;
        this.rFootMesh.visible = !useFemale;
        this.lFootMesh.visible = !useFemale;
        this.setFemaleLimbsVisible(useFemale);
        proto.headGroup.visible = true;
        proto.torsoGroup.visible = true;
        proto.pelvisGroup.visible = true;
        proto.weaponGroup.visible = true;
        if (proto.rSleeveGroup) proto.rSleeveGroup.visible = true;
        if (proto.lSleeveGroup) proto.lSleeveGroup.visible = true;
        if (proto.rLegAccentGroup) proto.rLegAccentGroup.visible = true;
        if (proto.lLegAccentGroup) proto.lLegAccentGroup.visible = true;
        this.weaponMesh.visible = false;
        if (useFemale) {
          this.bodyGroup.scale.set(this.scale * 0.93, this.scale * 0.95, this.scale * 0.93);
        } else {
          this.bodyGroup.scale.setScalar(this.scale);
        }
      }
    } else {
      this.setFemaleLimbsVisible(false);
      this.pelvis.visible = true;
      this.rArmRig.mesh.visible = true;
      this.lArmRig.mesh.visible = true;
      this.rLegRig.mesh.visible = true;
      this.lLegRig.mesh.visible = true;
      this.rHandGroup.visible = true;
      this.lHandGroup.visible = true;
      this.rFootMesh.visible = true;
      this.lFootMesh.visible = true;
      this.bodyGroup.scale.setScalar(this.scale);
      this.weaponMesh.visible = true;
    }
    if (this.heroRelicGroup && this.archetype === 'xiaoyao') {
      this.torso.add(this.heroRelicGroup);
    }
    if (this.archetype === 'caster') {
      for (const tal of this.floatingOrbitals) {
        this.torso.add(tal);
      }
    }
    this.attachHeroWeaponToActiveMount();
    const lp = this.lastPoseArgs;
    if (lp) {
      this.applyPose(lp.pose, lp.t, lp.elapsed, 0, lp.moveSpeed);
    }
  }

  private ensureFemaleLimbRigs(): void {
    if (this.femRArmRig) return;

    const makeClothMat = (hex: string) =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.56,
        metalness: 0.04,
        sheen: 0.48,
        sheenColor: new THREE.Color('#ffffff'),
        sheenRoughness: 0.52,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.04,
      });

    const upperMat = makeClothMat('#e6f3fc');
    const foreMat = makeClothMat('#eabca8');
    const pantsMat = makeClothMat('#d4ebf8');
    const bootMat = makeClothMat('#d8eefc');
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#3c98dc',
      roughness: 0.44,
      metalness: 0.16,
      emissive: new THREE.Color('#142a40'),
      emissiveIntensity: 0.06,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ecc468',
      emissive: new THREE.Color('#66420e'),
      emissiveIntensity: 0.16,
      roughness: 0.22,
      metalness: 0.88,
    });
    const skinMat = applyHumanSkinSss(
      new THREE.MeshPhysicalMaterial({
        color: '#d8a490',
        roughness: 0.76,
        metalness: 0.0,
        sheen: 0.04,
        sheenColor: new THREE.Color('#f4c4ae'),
        sheenRoughness: 0.82,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0.0,
      }),
      '#e0766c',
      0.14,
    );

    const femArmSpec = {
      kind: 'arm' as const,
      upperLen: this.upperArmLen,
      lowerLen: this.foreArmLen,
      topCapRadius: 0.043,
      upperRadii: [
        [0.042, 0.0],
        [0.039, 0.36],
        [0.035, 0.84],
        [0.032, 1.0],
      ] as Array<[number, number]>,
      lowerRadii: [
        [0.032, 0.0],
        [0.034, 0.24],
        [0.028, 0.74],
        [0.023, 1.0],
      ] as Array<[number, number]>,
      splitT: 0.54,
      clothFolds: true,
      cuffRidge: 0.0025,
    };
    const femLegSpec = {
      kind: 'leg' as const,
      upperLen: this.thighLen,
      lowerLen: this.shinLen,
      topCapRadius: 0.070,
      upperRadii: [
        [0.070, 0.0],
        [0.063, 0.36],
        [0.050, 0.82],
        [0.042, 1.0],
      ] as Array<[number, number]>,
      lowerRadii: [
        [0.042, 0.0],
        [0.046, 0.30],
        [0.037, 0.76],
        [0.029, 1.0],
      ] as Array<[number, number]>,
      splitT: 0.52,
      clothFolds: false,
      cuffRidge: 0.0035,
    };

    this.femRArmRig = createSeamlessLimbSkinnedMesh(femArmSpec, upperMat, foreMat);
    this.femLArmRig = createSeamlessLimbSkinnedMesh(femArmSpec, upperMat, foreMat);
    this.femRLegRig = createSeamlessLimbSkinnedMesh(femLegSpec, pantsMat, bootMat);
    this.femLLegRig = createSeamlessLimbSkinnedMesh(femLegSpec, pantsMat, bootMat);
    this.femRHandGroup = createRealisticHandGroup(skinMat, 'gracefulFemale', goldMat);
    this.femLHandGroup = createRealisticHandGroup(skinMat, 'gracefulFemale', goldMat);
    this.femRFootMesh = createSlenderFemaleBootGroup(bootMat, trimMat, goldMat);
    this.femLFootMesh = createSlenderFemaleBootGroup(bootMat, trimMat, goldMat);

    this.femLimbUpperMat = upperMat;
    this.femLimbForeMat = foreMat;
    this.femLimbPantsMat = pantsMat;
    this.femLimbBootMat = bootMat;
    this.femLimbTrimMat = trimMat;
    this.femLimbSkinMat = skinMat;

    this.bodyGroup.add(
      this.femRArmRig.mesh,
      this.femLArmRig.mesh,
      this.femRLegRig.mesh,
      this.femLLegRig.mesh,
      this.femRHandGroup,
      this.femLHandGroup,
      this.femRFootMesh,
      this.femLFootMesh,
    );
  }

  private setFemaleLimbsVisible(visible: boolean): void {
    if (!this.femRArmRig) return;
    this.femRArmRig.mesh.visible = visible;
    this.femLArmRig!.mesh.visible = visible;
    this.femRLegRig!.mesh.visible = visible;
    this.femLLegRig!.mesh.visible = visible;
    this.femRHandGroup!.visible = visible;
    this.femLHandGroup!.visible = visible;
    this.femRFootMesh!.visible = visible;
    this.femLFootMesh!.visible = visible;
  }

  private setDistinctHeroPrototype(heroId: DistinctHeroId | null): void {
    // Hide any previously active bespoke hero prototype
    for (const proto of Object.values(this.distinctPrototypes)) {
      if (!proto) continue;
      proto.headGroup.visible = false;
      proto.torsoGroup.visible = false;
      proto.pelvisGroup.visible = false;
      proto.weaponGroup.visible = false;
      if (proto.rSleeveGroup) proto.rSleeveGroup.visible = false;
      if (proto.lSleeveGroup) proto.lSleeveGroup.visible = false;
      if (proto.rLegAccentGroup) proto.rLegAccentGroup.visible = false;
      if (proto.lLegAccentGroup) proto.lLegAccentGroup.visible = false;
    }

    this.activeDistinctHeroId = heroId;
    this.activeDistinctWeapon = null;
    this.activeFemaleLimbs = false;

    if (!heroId) {
      // Restore default archetype GLB (e.g. Li Xiaoyao lixiaoyao.glb) or default procedural body
      this._shoulderLocalR.set(-this.shoulderX, this.defaultShoulderY, 0.0);
      this._shoulderLocalL.set(this.shoulderX, this.defaultShoulderY, 0.0);
      this.setFemaleLimbsVisible(false);
      for (const att of this.defaultLimbAttachments) att.visible = true;
      if (this.defaultBackScabbard) this.defaultBackScabbard.visible = true;
      for (const c of this.defaultHeadChildren) c.visible = true;
      for (const c of this.defaultTorsoChildren) c.visible = true;
      for (const c of this.defaultPelvisChildren) c.visible = true;
      this.weaponMesh.visible = true;
      this.requestGlbSlot(this.getDefaultGlbKey());
      return;
    }

    // Lazily build & mount this character's distinct sculpted PBR prototype (instant fallback while GLB loads + signature weapon!)
    let proto = this.distinctPrototypes[heroId];
    if (!proto) {
      proto = buildDistinctHeroPrototype(heroId);
      if (proto.bodyPalette.femaleScale) {
        this.ensureFemaleLimbRigs();
      }
      const targetRArm = proto.bodyPalette.femaleScale ? this.femRArmRig! : this.rArmRig;
      const targetLArm = proto.bodyPalette.femaleScale ? this.femLArmRig! : this.lArmRig;
      const targetRLeg = proto.bodyPalette.femaleScale ? this.femRLegRig! : this.rLegRig;
      const targetLLeg = proto.bodyPalette.femaleScale ? this.femLLegRig! : this.lLegRig;

      this.head.add(proto.headGroup);
      this.torso.add(proto.torsoGroup);
      this.pelvis.add(proto.pelvisGroup);
      this.weaponHandMount.add(proto.weaponGroup);
      if (proto.rSleeveGroup) targetRArm.midBone.add(proto.rSleeveGroup);
      if (proto.lSleeveGroup) targetLArm.midBone.add(proto.lSleeveGroup);
      if (proto.rLegAccentGroup) targetRLeg.midBone.add(proto.rLegAccentGroup);
      if (proto.lLegAccentGroup) targetLLeg.midBone.add(proto.lLegAccentGroup);
      this.distinctPrototypes[heroId] = proto;
    }

    const useFemale = proto.bodyPalette.femaleScale;
    this.activeFemaleLimbs = useFemale;
    if (useFemale) this.ensureFemaleLimbRigs();

    // Hide default Xiaoyao bulky male metal kneecaps, bracer crests & back scabbard!
    for (const att of this.defaultLimbAttachments) att.visible = false;
    if (this.defaultBackScabbard) this.defaultBackScabbard.visible = false;
    for (const c of this.defaultHeadChildren) c.visible = false;
    for (const c of this.defaultTorsoChildren) c.visible = false;
    for (const c of this.defaultPelvisChildren) c.visible = false;

    this.activeDistinctWeapon = proto.weaponGroup;
    this.weaponMesh.visible = false;

    // Tint articulated fallback arms, legs, boots & hands with calibrated warm PBR shading matching the prototype
    const pal = proto.bodyPalette;
    const tintLimb = (mat: THREE.MeshStandardMaterial | undefined, hex: string, emisScale = 0.04) => {
      if (!mat) return;
      mat.color.set(hex);
      mat.emissive.set(hex);
      mat.emissiveIntensity = emisScale;
    };
    if (useFemale) {
      tintLimb(this.femLimbUpperMat, pal.upperArmHex, 0.04);
      tintLimb(this.femLimbForeMat, pal.foreArmHex, 0.04);
      tintLimb(this.femLimbPantsMat, pal.pantsHex, 0.03);
      tintLimb(this.femLimbBootMat, pal.bootHex, 0.04);
      tintLimb(this.femLimbTrimMat, pal.trimHex, 0.05);
      if (this.femLimbSkinMat) {
        this.femLimbSkinMat.color.set(pal.skinHex);
        this.femLimbSkinMat.emissive.set('#000000');
        this.femLimbSkinMat.emissiveIntensity = 0.0;
      }
      this._shoulderLocalR.set(-0.142, 0.376, 0.0);
      this._shoulderLocalL.set(0.142, 0.376, 0.0);
    } else {
      tintLimb(this.limbUpperMat, pal.upperArmHex, 0.04);
      tintLimb(this.limbForeMat, pal.foreArmHex, 0.04);
      tintLimb(this.limbPantsMat, pal.pantsHex, 0.03);
      tintLimb(this.limbBootMat, pal.bootHex, 0.04);
      if (this.limbSkinMat) {
        this.limbSkinMat.color.set(pal.skinHex);
        this.limbSkinMat.emissive.set('#000000');
        this.limbSkinMat.emissiveIntensity = 0.0;
      }
      this._shoulderLocalR.set(-this.shoulderX, this.defaultShoulderY, 0.0);
      this._shoulderLocalL.set(this.shoulderX, this.defaultShoulderY, 0.0);
    }

    // Activate or load this character's dedicated Colab Hunyuan3D-2 GLB (linger.glb / yueru.glb / xuanying.glb / jiujianxian.glb)!
    this.requestGlbSlot(heroId);
  }

  private isDistinctHeroShowcaseWeaponInHand(): boolean {
    return (
      this.activeDistinctHeroId === 'hero_linger' ||
      this.activeDistinctHeroId === 'hero_yueru' ||
      this.activeDistinctHeroId === 'hero_xuanying'
    );
  }

  private attachHeroWeaponToActiveMount(): void {
    const activeWeapon = this.activeDistinctWeapon ?? this.weaponMesh;
    const glb = this.getActiveReadyGlb();
    if (glb) {
      if (this.weaponDrawn || this.isDistinctHeroShowcaseWeaponInHand()) {
        glb.rightHandSocket.add(activeWeapon);
        activeWeapon.position.set(0, 0, 0);
        activeWeapon.rotation.set(0, 0, 0);
      } else if (this.activeGlbKey === 'xiaoyao') {
        this.weaponBackMount.add(activeWeapon);
        activeWeapon.position.set(0, -0.05, 0.02);
        activeWeapon.rotation.set(0, 0, 0);
      } else {
        // Sheathe non-Xiaoyao bespoke weapons (e.g. 酒剑仙 peachwood sword) cleanly on GLB backSocket
        glb.backSocket.add(activeWeapon);
        activeWeapon.position.set(0.02, 0.04, -0.02);
        activeWeapon.rotation.set(0.08, 0.04, -2.68);
      }
      return;
    }
    // Procedural fallback mount: playable distinct heroes hold their signature weapon in hand during Lobby/Idle
    if (this.weaponDrawn || this.isDistinctHeroShowcaseWeaponInHand()) {
      this.weaponHandMount.add(activeWeapon);
      activeWeapon.position.set(0, 0, 0);
      activeWeapon.rotation.set(0, 0, 0);
    } else {
      this.weaponBackMount.add(activeWeapon);
      activeWeapon.position.set(0, -0.05, 0.02);
      activeWeapon.rotation.set(0, 0, 0);
    }
  }

  getGlbStats(): HeroGlbStats {
    const key = this.activeGlbKey ?? this.getDefaultGlbKey();
    if (!this.glbRigs[key] && GLB_ARCHETYPE_CATALOG[key]) {
      this.requestGlbSlot(key);
    }
    const rig = this.glbRigs[key];
    if (rig) {
      const stats = rig.getStats();
      const prototypeId =
        key === 'xiaoyao'
          ? `glb_xiaoyao:${this.activeHeroSkinId}`
          : (stats.prototypeId ?? GLB_ARCHETYPE_CATALOG[key]?.prototypeId ?? `glb_${key}`);
      return {
        ...stats,
        prototypeId,
      };
    }
    let triangles = 0;
    this.bodyGroup.traverseVisible((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const g = obj.geometry;
      if (!g) return;
      const idx = g.getIndex();
      if (idx) triangles += Math.floor(idx.count / 3);
      else {
        const pos = g.getAttribute('position');
        if (pos) triangles += Math.floor(pos.count / 3);
      }
    });
    const prototypeId = this.activeDistinctHeroId
      ? `sculpt_${this.activeDistinctHeroId}`
      : this.archetype === 'boss' && this.activeBossVariant
        ? `sculpt_boss_${this.activeBossVariant}`
        : `sculpt_${this.archetype}`;
    return {
      loaded: false,
      failed: true,
      triangles,
      skinned: true,
      boneCount: 14,
      skinId: this.activeDistinctHeroId ?? this.activeHeroSkinId,
      prototypeId,
    };
  }

  setOpacity(opacity: number): void {
    this.currentOpacity = clamp(opacity, 0, 1);
    const isTransparent = this.currentOpacity < 0.995;
    for (const m of this.flashMats) {
      m.transparent = isTransparent;
      m.opacity = this.currentOpacity;
    }
    for (const rig of Object.values(this.glbRigs)) {
      rig.setOpacity(this.currentOpacity);
    }
  }

  private attachArmorDetailKit(
    archetype: CharacterArchetype,
    palette: ReturnType<CharacterRig['buildPalette']>,
  ): void {
    const parts = getArmorDetailParts(archetype);
    if (parts.length === 0) return;
    const attachMap: Record<KitAttach, THREE.Object3D> = {
      torso: this.torso,
      pelvis: this.pelvis,
      rForearm: this.rArmRig.midBone,
      lForearm: this.lArmRig.midBone,
      rShin: this.rLegRig.midBone,
      lShin: this.lLegRig.midBone,
    };
    const roleMat: Record<KitRole, THREE.Material> = {
      armor: palette.armor,
      bronze: palette.bronze,
      leather: palette.leather,
      accent: palette.accent,
      robe: palette.robeOuter,
      steel: getKitSteelMaterial(archetype),
      glow: getKitGlowMaterial(archetype),
    };
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geometry, roleMat[p.role]);
      mesh.castShadow = p.castShadow;
      mesh.userData.armorKit = true;
      attachMap[p.attach].add(mesh);
    }
  }

  private buildPalette(
    archetype: CharacterArchetype,
    assets: ReturnType<typeof getSharedAssets>,
  ) {
    const bronze = new THREE.MeshStandardMaterial({
      color: '#f2ca70',
      emissive: new THREE.Color('#6a4814'),
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.86,
    });
    const leather = new THREE.MeshStandardMaterial({
      map: assets.leatherPbr.map,
      bumpMap: assets.leatherPbr.bumpMap,
      bumpScale: 0.024,
      roughnessMap: assets.leatherPbr.roughnessMap,
      color: '#6e564c',
      emissive: new THREE.Color('#281e1a'),
      emissiveIntensity: 0.16,
      roughness: 0.56,
      metalness: 0.14,
    });

    // Clean, luminous Donghua Silk Brocade (Honor-of-Kings sunlit finish!)
    const donghuaBrocade = new THREE.MeshPhysicalMaterial({
      map: assets.donghuaSilkBrocade.map,
      bumpMap: assets.donghuaSilkBrocade.bumpMap,
      bumpScale: 0.012,
      color: new THREE.Color('#4a86b4'),
      emissive: new THREE.Color('#18364e'),
      emissiveIntensity: 0.18,
      roughness: 0.52,
      metalness: 0.08,
      sheen: 0.58,
      sheenColor: new THREE.Color('#9cd8f8'),
      sheenRoughness: 0.48,
      side: THREE.DoubleSide,
    });

    const shanwenArmor = new THREE.MeshStandardMaterial({
      map: assets.shanwenTex,
      normalMap: assets.shanwenNrm,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.34,
      metalness: 0.72,
      color: new THREE.Color('#dcd6e4'),
      emissive: new THREE.Color('#342838'),
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });

    // Silky glossy 3D Anime Hair material (soft anime "angel ring" sheen without harsh white back-ridge blowout!)
    const makeAnimeHairMat = (colorHex = '#1b1d26', sheenHex = '#647698', rough = 0.38) =>
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: rough,
        metalness: 0.08,
        sheen: 0.52,
        sheenColor: new THREE.Color(sheenHex),
        sheenRoughness: 0.42,
        clearcoat: 0.14,
        clearcoatRoughness: 0.36,
        side: THREE.DoubleSide,
      });

    const makeAnimeHairBaseMat = (colorHex = '#161820', sheenHex = '#526282', rough = 0.38) =>
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: rough,
        metalness: 0.09,
        sheen: 0.66,
        sheenColor: new THREE.Color(sheenHex),
        sheenRoughness: 0.40,
        clearcoat: 0.22,
        clearcoatRoughness: 0.32,
        side: THREE.DoubleSide,
      });

    // Clean, luminous cel-inspired Donghua Anime Skin (100% seamless across face, ears, neck & hands!)
    const makeAnimeSkinMat = (
      skinHex: string,
      sssHex: string,
      sssStrength: number,
      opts?: { sheen?: number; sheenColor?: string; emissive?: string; emissiveIntensity?: number; roughness?: number },
    ) =>
      applyHumanSkinSss(
        new THREE.MeshPhysicalMaterial({
          color: skinHex,
          roughness: opts?.roughness ?? 0.62,
          metalness: 0.0,
          sheen: opts?.sheen ?? 0.22,
          sheenColor: new THREE.Color(opts?.sheenColor ?? '#ffe0cc'),
          sheenRoughness: 0.68,
          emissive: new THREE.Color(opts?.emissive ?? '#382018'),
          emissiveIntensity: opts?.emissiveIntensity ?? 0.14,
        }),
        sssHex,
        sssStrength,
      );

    const makeAnimeFaceMat = (
      faceMap: THREE.Texture,
      sssHex: string,
      sssStrength: number,
      opts?: { sheen?: number; sheenColor?: string; emissive?: string; emissiveIntensity?: number; roughness?: number },
    ) =>
      applyHumanSkinSss(
        new THREE.MeshPhysicalMaterial({
          map: faceMap,
          color: '#ffffff',
          roughness: opts?.roughness ?? 0.62,
          metalness: 0.0,
          sheen: opts?.sheen ?? 0.22,
          sheenColor: new THREE.Color(opts?.sheenColor ?? '#ffe0cc'),
          sheenRoughness: 0.68,
          emissive: new THREE.Color(opts?.emissive ?? '#382018'),
          emissiveIntensity: opts?.emissiveIntensity ?? 0.14,
        }),
        sssHex,
        sssStrength,
      );

    const heroBootMat = new THREE.MeshStandardMaterial({
      color: '#364056',
      emissive: new THREE.Color('#121828'),
      emissiveIntensity: 0.18,
      roughness: 0.46,
      metalness: 0.18,
    });

    if (archetype === 'xiaoyao') {
      const heroBronze = bronze.clone();
      const heroPrimary = applySilhouetteRim(
        new THREE.MeshPhysicalMaterial({
          map: assets.donghuaSilkInner.map,
          bumpMap: assets.donghuaSilkInner.bumpMap,
          bumpScale: 0.012,
          color: '#e2dccf',
          roughness: 0.78,
          metalness: 0.02,
          sheen: 0.24,
          sheenColor: new THREE.Color('#ece6da'),
          sheenRoughness: 0.72,
          side: THREE.DoubleSide,
        }),
        '#6ad8e8',
        0.16,
        3.2,
      );
      applySilhouetteRim(donghuaBrocade, '#5ecae0', 0.22, 3.0);
      return {
        primary: heroPrimary,
        secondary: donghuaBrocade,
        robeOuter: donghuaBrocade,
        robeInner: new THREE.MeshPhysicalMaterial({
          map: assets.donghuaSilkInner.map,
          bumpMap: assets.donghuaSilkInner.bumpMap,
          bumpScale: 0.008,
          color: '#d4dce4',
          roughness: 0.78,
          metalness: 0.02,
          sheen: 0.24,
          sheenColor: new THREE.Color('#e4eef4'),
          side: THREE.DoubleSide,
        }),
        armor: leather,
        accent: new THREE.MeshPhysicalMaterial({
          color: '#8e2224',
          roughness: 0.58,
          metalness: 0.04,
          sheen: 0.48,
          sheenColor: new THREE.Color('#d85652'),
          side: THREE.DoubleSide,
        }),
        trim: new THREE.MeshStandardMaterial({
          color: '#253d56',
          emissive: new THREE.Color('#0c1826'),
          emissiveIntensity: 0.14,
          roughness: 0.50,
          metalness: 0.16,
          side: THREE.DoubleSide,
        }),
        bronze: heroBronze,
        leather,
        bootMat: heroBootMat,
        skin: makeAnimeSkinMat('#efc2a4', '#e06848', 0.24, {
          roughness: 0.64,
          sheen: 0.16,
          sheenColor: '#ffd2b4',
          emissive: '#3e1e12',
          emissiveIntensity: 0.10,
        }),
        faceMat: makeAnimeFaceMat(assets.heroFaceTex, '#e06848', 0.24, {
          roughness: 0.64,
          sheen: 0.16,
          sheenColor: '#ffd2b4',
          emissive: '#3e1e12',
          emissiveIntensity: 0.10,
        }),
        hair: makeAnimeHairMat('#191b24', '#5c729a', 0.34),
        hairBase: makeAnimeHairBaseMat('#151720', '#4c6084', 0.38),
        pants: new THREE.MeshPhysicalMaterial({
          color: '#2c3e5e',
          emissive: new THREE.Color('#0e1828'),
          emissiveIntensity: 0.14,
          roughness: 0.66,
          sheen: 0.34,
          sheenColor: new THREE.Color('#668ac0'),
        }),
        weaponGlow: new THREE.MeshStandardMaterial({
          map: assets.steelPbr.map,
          color: '#cfdbe2',
          emissive: new THREE.Color('#1d6a7c'),
          emissiveIntensity: 0.28,
          roughness: 0.2,
          metalness: 0.92,
        }),
      };
    }

    const ironArmor = new THREE.MeshStandardMaterial({
      map: assets.ironArmorTex,
      normalMap: assets.ironArmorNrm,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.34,
      metalness: 0.66,
      color: new THREE.Color('#b6c4d8'),
      emissive: new THREE.Color('#283444'),
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });

    if (archetype === 'ally') {
      const silverBrocade = donghuaBrocade.clone();
      silverBrocade.color.set('#5ca4ba');
      silverBrocade.emissive.set('#1a4452');
      silverBrocade.emissiveIntensity = 0.20;
      silverBrocade.sheenColor.set('#aef0f8');
      applySilhouetteRim(silverBrocade, '#74f0ce', 0.30, 2.8);
      const allyPrimary = applySilhouetteRim(
        new THREE.MeshPhysicalMaterial({
          map: assets.donghuaSilkInner.map,
          bumpMap: assets.donghuaSilkInner.bumpMap,
          bumpScale: 0.010,
          color: '#e8f4f6',
          emissive: new THREE.Color('#324852'),
          emissiveIntensity: 0.16,
          roughness: 0.54,
          metalness: 0.04,
          sheen: 0.42,
          sheenColor: new THREE.Color('#b8eef2'),
          sheenRoughness: 0.56,
          side: THREE.DoubleSide,
        }),
        '#74f0ce',
        0.24,
        2.9,
      );
      return {
        primary: allyPrimary,
        secondary: silverBrocade,
        robeOuter: silverBrocade,
        robeInner: new THREE.MeshPhysicalMaterial({
          map: assets.donghuaSilkInner.map,
          color: '#e4f0f4',
          emissive: new THREE.Color('#2c3e48'),
          emissiveIntensity: 0.14,
          roughness: 0.60,
          side: THREE.DoubleSide,
        }),
        armor: leather,
        accent: new THREE.MeshPhysicalMaterial({
          color: '#2ca898',
          emissive: new THREE.Color('#124a44'),
          emissiveIntensity: 0.20,
          roughness: 0.50,
          metalness: 0.06,
          sheen: 0.52,
          sheenColor: new THREE.Color('#7cf0dc'),
          side: THREE.DoubleSide,
        }),
        trim: new THREE.MeshStandardMaterial({
          color: '#3c627e',
          emissive: new THREE.Color('#162a3a'),
          emissiveIntensity: 0.16,
          roughness: 0.46,
          metalness: 0.18,
          side: THREE.DoubleSide,
        }),
        bronze,
        leather,
        bootMat: heroBootMat,
        skin: makeAnimeSkinMat('#f2ccb2', '#e47454', 0.26, {
          roughness: 0.58,
          sheen: 0.18,
          sheenColor: '#ffdcc2',
          emissive: '#4c281c',
          emissiveIntensity: 0.16,
        }),
        faceMat: makeAnimeFaceMat(assets.allyFaceTex, '#e47454', 0.26, {
          roughness: 0.58,
          sheen: 0.18,
          sheenColor: '#ffdcc2',
          emissive: '#4c281c',
          emissiveIntensity: 0.16,
        }),
        hair: makeAnimeHairMat('#1c2436', '#6c8ab4', 0.34),
        hairBase: makeAnimeHairBaseMat('#171e2e', '#58749c', 0.38),
        pants: new THREE.MeshStandardMaterial({ color: '#385272', emissive: new THREE.Color('#122032'), emissiveIntensity: 0.16, roughness: 0.62 }),
        weaponGlow: new THREE.MeshStandardMaterial({
          map: assets.steelPbr.map,
          color: '#d8f0ec',
          emissive: new THREE.Color('#289482'),
          emissiveIntensity: 0.36,
          roughness: 0.2,
          metalness: 0.92,
        }),
      };
    }

    if (archetype === 'bladesman') {
      applySilhouetteRim(ironArmor, '#f0784e', 0.44, 2.7);
      const bladesmanAccent = applySilhouetteRim(
        new THREE.MeshPhysicalMaterial({
          color: '#c23a2c',
          emissive: new THREE.Color('#561610'),
          emissiveIntensity: 0.22,
          roughness: 0.54,
          sheen: 0.46,
          sheenColor: new THREE.Color('#f47c64'),
          side: THREE.DoubleSide,
        }),
        '#f47a52',
        0.34,
        2.7,
      );
      return {
        primary: ironArmor,
        secondary: new THREE.MeshStandardMaterial({ color: '#783c34', emissive: new THREE.Color('#2c1210'), emissiveIntensity: 0.18, roughness: 0.58, metalness: 0.20 }),
        robeOuter: ironArmor,
        robeInner: new THREE.MeshStandardMaterial({ color: '#64322e', emissive: new THREE.Color('#241010'), emissiveIntensity: 0.16, roughness: 0.66, side: THREE.DoubleSide }),
        armor: ironArmor,
        accent: bladesmanAccent,
        trim: new THREE.MeshStandardMaterial({ color: '#8a3e30', emissive: new THREE.Color('#36140e'), emissiveIntensity: 0.18, roughness: 0.52 }),
        bronze,
        leather,
        bootMat: leather,
        skin: makeAnimeSkinMat('#e4b898', '#d46c44', 0.24, { emissive: '#422216', emissiveIntensity: 0.16 }),
        faceMat: makeAnimeFaceMat(assets.vanguardFaceTex, '#d46c44', 0.24, { emissive: '#422216', emissiveIntensity: 0.16 }),
        hair: makeAnimeHairMat('#261e1e', '#765a52', 0.36),
        hairBase: makeAnimeHairBaseMat('#1f1818', '#624a44', 0.40),
        pants: new THREE.MeshStandardMaterial({ color: '#46424c', emissive: new THREE.Color('#18161e'), emissiveIntensity: 0.16, roughness: 0.66 }),
        weaponGlow: new THREE.MeshStandardMaterial({
          map: assets.steelPbr.map,
          color: '#f0b896',
          emissive: new THREE.Color('#c84422'),
          emissiveIntensity: 0.48,
          roughness: 0.24,
          metalness: 0.88,
        }),
      };
    }

    if (archetype === 'elite') {
      const eliteArmor = shanwenArmor.clone();
      eliteArmor.color.set('#df686c');
      eliteArmor.emissive.set('#4c141c');
      eliteArmor.emissiveIntensity = 0.26;
      eliteArmor.roughness = 0.30;
      eliteArmor.metalness = 0.68;
      applySilhouetteRim(eliteArmor, '#ff6852', 0.56, 2.5);
      const eliteAccent = applySilhouetteRim(
        new THREE.MeshPhysicalMaterial({
          color: '#c42c38',
          emissive: new THREE.Color('#541018'),
          emissiveIntensity: 0.24,
          roughness: 0.54,
          sheen: 0.48,
          sheenColor: new THREE.Color('#ff7c84'),
          side: THREE.DoubleSide,
        }),
        '#ff7056',
        0.46,
        2.5,
      );
      return {
        primary: eliteArmor,
        secondary: new THREE.MeshStandardMaterial({ color: '#862c38', emissive: new THREE.Color('#340e14'), emissiveIntensity: 0.20, roughness: 0.56, metalness: 0.24 }),
        robeOuter: eliteArmor,
        robeInner: new THREE.MeshStandardMaterial({ color: '#68242e', emissive: new THREE.Color('#280c12'), emissiveIntensity: 0.18, roughness: 0.64, side: THREE.DoubleSide }),
        armor: eliteArmor,
        accent: eliteAccent,
        trim: new THREE.MeshStandardMaterial({ color: '#b4423e', emissive: new THREE.Color('#421614'), emissiveIntensity: 0.20, roughness: 0.48, metalness: 0.32 }),
        bronze,
        leather,
        bootMat: eliteArmor,
        skin: makeAnimeSkinMat('#dfbfb4', '#c85846', 0.24, { emissive: '#3e1e1c', emissiveIntensity: 0.16 }),
        faceMat: makeAnimeFaceMat(assets.eliteFaceTex, '#c85846', 0.24, { emissive: '#3e1e1c', emissiveIntensity: 0.16 }),
        hair: makeAnimeHairMat('#2c1e26', '#9e4c5e', 0.34),
        hairBase: makeAnimeHairBaseMat('#241820', '#823c4c', 0.38),
        pants: new THREE.MeshStandardMaterial({ color: '#463844', emissive: new THREE.Color('#1c141c'), emissiveIntensity: 0.18, roughness: 0.64 }),
        weaponGlow: new THREE.MeshStandardMaterial({
          map: assets.steelPbr.map,
          color: '#f6c2b4',
          emissive: new THREE.Color('#dc343c'),
          emissiveIntensity: 0.64,
          roughness: 0.22,
          metalness: 0.88,
        }),
      };
    }

    if (archetype === 'caster') {
      const casterBrocade = donghuaBrocade.clone();
      casterBrocade.color.set('#7a68bc');
      casterBrocade.emissive.set('#2c1c58');
      casterBrocade.emissiveIntensity = 0.24;
      casterBrocade.sheenColor.set('#ccb4ff');
      applySilhouetteRim(casterBrocade, '#b480ff', 0.48, 2.5);
      const casterAccent = applySilhouetteRim(
        new THREE.MeshPhysicalMaterial({
          color: '#6e52aa',
          emissive: new THREE.Color('#2c1a52'),
          emissiveIntensity: 0.22,
          roughness: 0.54,
          sheen: 0.48,
          sheenColor: new THREE.Color('#c8a8ff'),
          side: THREE.DoubleSide,
        }),
        '#c292ff',
        0.42,
        2.5,
      );
      return {
        primary: casterBrocade,
        secondary: new THREE.MeshStandardMaterial({ color: '#58488c', emissive: new THREE.Color('#20183c'), emissiveIntensity: 0.20, roughness: 0.58, side: THREE.DoubleSide }),
        robeOuter: casterBrocade,
        robeInner: new THREE.MeshStandardMaterial({ color: '#dcd8f0', emissive: new THREE.Color('#342c50'), emissiveIntensity: 0.16, roughness: 0.62, side: THREE.DoubleSide }),
        armor: casterBrocade,
        accent: casterAccent,
        trim: new THREE.MeshStandardMaterial({ color: '#8670c0', emissive: new THREE.Color('#2c2050'), emissiveIntensity: 0.20, roughness: 0.52, side: THREE.DoubleSide }),
        bronze,
        leather,
        bootMat: heroBootMat,
        skin: makeAnimeSkinMat('#ecd2bc', '#d4866c', 0.22, { emissive: '#422c24', emissiveIntensity: 0.16 }),
        faceMat: makeAnimeFaceMat(assets.elderFaceTex, '#d4866c', 0.22, { emissive: '#422c24', emissiveIntensity: 0.16 }),
        hair: makeAnimeHairMat('#e2e6f2', '#ffffff', 0.34),
        hairBase: makeAnimeHairBaseMat('#cdd4e4', '#eef2ff', 0.38),
        pants: new THREE.MeshStandardMaterial({ color: '#423c66', emissive: new THREE.Color('#1a1632'), emissiveIntensity: 0.18, roughness: 0.66 }),
        weaponGlow: new THREE.MeshStandardMaterial({
          color: '#d8beff',
          emissive: new THREE.Color('#8e4cf6'),
          emissiveIntensity: 0.85,
          roughness: 0.24,
          metalness: 0.5,
        }),
      };
    }

    // Boss: Stylized 3D Donghua Demon Sovereign in luminous Tang/Ming Shanwen Armor (山文甲)
    const bossArmor = shanwenArmor.clone();
    bossArmor.color.set('#e2d8e8');
    bossArmor.emissive.set('#3c1824');
    bossArmor.emissiveIntensity = 0.26;
    applySilhouetteRim(bossArmor, '#ff5068', 0.52, 2.4, this.bossRimHandles);
    const bossAccent = applySilhouetteRim(
      new THREE.MeshPhysicalMaterial({
        color: '#a82838',
        emissive: new THREE.Color('#480e18'),
        emissiveIntensity: 0.24,
        roughness: 0.56,
        metalness: 0.08,
        sheen: 0.48,
        sheenColor: new THREE.Color('#f06878'),
        sheenRoughness: 0.56,
        side: THREE.DoubleSide,
      }),
      '#ff5868',
      0.46,
      2.4,
      this.bossRimHandles,
    );

    return {
      primary: bossArmor,
      secondary: new THREE.MeshStandardMaterial({ color: '#7a2c3c', emissive: new THREE.Color('#300e18'), emissiveIntensity: 0.20, roughness: 0.56, metalness: 0.24 }),
      robeOuter: bossArmor,
      robeInner: new THREE.MeshStandardMaterial({ color: '#642432', emissive: new THREE.Color('#280c14'), emissiveIntensity: 0.18, roughness: 0.64, side: THREE.DoubleSide }),
      armor: bossArmor,
      accent: bossAccent,
      trim: new THREE.MeshStandardMaterial({ color: '#b43e4c', emissive: new THREE.Color('#42141c'), emissiveIntensity: 0.22, roughness: 0.50, metalness: 0.34 }),
      bronze,
      leather,
      bootMat: bossArmor,
      skin: makeAnimeSkinMat('#daccd8', '#b85662', 0.24, { emissive: '#3a2232', emissiveIntensity: 0.16 }),
      faceMat: makeAnimeFaceMat(assets.bossFaceTex, '#b85662', 0.24, { emissive: '#3a2232', emissiveIntensity: 0.16 }),
      hair: makeAnimeHairMat('#d4d8e8', '#ffffff', 0.32),
      hairBase: makeAnimeHairBaseMat('#b8bed2', '#eef2ff', 0.36),
      pants: new THREE.MeshStandardMaterial({ color: '#423a54', emissive: new THREE.Color('#1c1628'), emissiveIntensity: 0.18, roughness: 0.62 }),
      weaponGlow: new THREE.MeshStandardMaterial({
        map: assets.steelPbr.map,
        color: '#f2b8ac',
        emissive: new THREE.Color('#c8303e'),
        emissiveIntensity: 0.64,
        roughness: 0.22,
        metalness: 0.88,
      }),
    };
  }

  private buildHeadDetails(
    archetype: CharacterArchetype,
    palette: ReturnType<CharacterRig['buildPalette']>,
    assets: ReturnType<typeof getSharedAssets>,
  ): void {
    const neck = new THREE.Mesh(assets.neck, palette.skin);
    neck.position.y = 0.025;
    this.head.add(neck);

    const isHeroLike = archetype === 'xiaoyao' || archetype === 'ally';
    // Balanced 6.8-7.0-head compact Donghua / Genshin Hero head scale
    const headScale = isHeroLike ? 1.09 : archetype === 'boss' || archetype === 'elite' ? 0.96 : 0.98;
    const headGeo = isHeroLike ? assets.heroHead : assets.bossHead;
    const skullY = isHeroLike ? 0.150 : 0.150;
    const skull = new THREE.Mesh(headGeo, palette.faceMat);
    skull.scale.setScalar(headScale);
    skull.position.y = skullY;
    skull.castShadow = true;
    skull.receiveShadow = true;
    this.head.add(skull);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(assets.ear, palette.skin);
      ear.scale.setScalar(headScale * (isHeroLike ? 0.90 : 0.96));
      ear.position.set(s * (isHeroLike ? 0.088 : 0.090) * headScale, skullY - 0.012 * headScale, -0.008 * headScale);
      ear.rotation.y = s * 0.28;
      this.head.add(ear);
    }

    // Shared True 3D Sculpted Anime Eyes & Heroic 3D Sword Brows builder (conformal to skull surface!)
    const mountAnimeEyes = (
      eyeSetR: AnimeEyeRigGeometries,
      eyeSetL: AnimeEyeRigGeometries,
      irisTex: THREE.Texture,
      opts: {
        scleraHex: string;
        scleraEmissive: string;
        irisEmissiveIntensity: number;
        lashHex: string;
        browHex: string;
        foldHex: string;
        trackHeroRefs?: boolean;
        trackBossEyeMat?: boolean;
      },
    ) => {
      const scleraMat = new THREE.MeshStandardMaterial({
        color: opts.scleraHex,
        emissive: new THREE.Color(opts.scleraEmissive),
        emissiveIntensity: 0.10,
        roughness: 0.34,
        metalness: 0.0,
      });
      const irisMat = new THREE.MeshStandardMaterial({
        map: irisTex,
        color: '#e4ecf0',
        emissiveMap: irisTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: opts.irisEmissiveIntensity,
        roughness: 0.22,
        metalness: 0.04,
        transparent: true,
        alphaTest: 0.06,
      });
      const corneaMat = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.02,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
      });
      const lashMat = new THREE.MeshStandardMaterial({
        color: opts.lashHex,
        roughness: 0.42,
        metalness: 0.05,
      });
      const foldMat = new THREE.MeshStandardMaterial({
        color: opts.foldHex,
        roughness: 0.65,
        metalness: 0.0,
      });
      const browMat = new THREE.MeshStandardMaterial({
        color: opts.browHex,
        roughness: 0.44,
        metalness: 0.06,
      });

      if (opts.trackHeroRefs) {
        this.heroIrisMat = irisMat;
        this.heroBrowMat = browMat;
      }
      if (opts.trackBossEyeMat) {
        this.bossEyeMat = irisMat;
      }

      const eyesContainer = new THREE.Group();
      eyesContainer.position.y = skullY;
      eyesContainer.scale.setScalar(headScale);
      this.head.add(eyesContainer);

      const pairs: Array<{ set: AnimeEyeRigGeometries; isLeft: boolean }> = [
        { set: eyeSetR, isLeft: false },
        { set: eyeSetL, isLeft: true },
      ];
      for (const { set, isLeft } of pairs) {
        const eyeGrp = new THREE.Group();
        eyeGrp.name = isLeft ? 'animeEyeL' : 'animeEyeR';
        eyeGrp.position.copy(set.center);

        const scleraMesh = new THREE.Mesh(set.sclera, scleraMat);
        const irisMesh = new THREE.Mesh(set.iris, irisMat);
        const corneaMesh = new THREE.Mesh(set.cornea, corneaMat);
        const upperLashMesh = new THREE.Mesh(set.upperLash, lashMat);
        const lowerLashMesh = new THREE.Mesh(set.lowerLash, lashMat);
        const foldMesh = new THREE.Mesh(set.eyelidFold, foldMat);
        eyeGrp.add(scleraMesh, irisMesh, corneaMesh, upperLashMesh, lowerLashMesh, foldMesh);
        eyesContainer.add(eyeGrp);

        // 3D Sculpted Sword Eyebrow sits directly in eyesContainer (stays poised while eyes blink!)
        const browMesh = new THREE.Mesh(set.brow, browMat);
        eyesContainer.add(browMesh);

        if (opts.trackHeroRefs) {
          if (isLeft) this.heroEyeGroupL = eyeGrp;
          else this.heroEyeGroupR = eyeGrp;
        }
      }
    };

    const addVolumetricBackMane = (
      hairMat: THREE.Material,
      count: number,
      arcSpan: number,
      yBase: number,
      zBack: number,
      useLong: boolean,
    ) => {
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) - 0.5 : 0;
        const ang = t * arcSpan;
        const spike = new THREE.Mesh(useLong ? assets.spikeEnemyLong : assets.spikeEnemyMid, hairMat);
        spike.scale.setScalar(headScale * (0.94 + Math.cos(t * 2.2) * 0.12));
        spike.position.set(Math.sin(ang) * 0.084 * headScale, yBase, zBack - Math.cos(ang) * 0.022 * headScale);
        spike.rotation.set(0.20 + Math.abs(t) * 0.06, ang + Math.PI, t * 0.14);
        spike.castShadow = true;
        this.head.add(spike);
      }
    };

    if (isHeroLike) {
      // 1. TRUE 3D Sculpted Expressive Anime Eyes (sleek 丹凤剑目, deeply saturated ocean-teal iris — ZERO bleach-out!)
      mountAnimeEyes(
        assets.heroEyeR,
        assets.heroEyeL,
        archetype === 'xiaoyao' ? assets.irisBySkin.skin_xiaoyao : assets.irisAlly,
        {
          scleraHex: '#f6f2ee',
          scleraEmissive: '#282224',
          irisEmissiveIntensity: 0.16,
          lashHex: '#121018',
          browHex: '#181620',
          foldHex: '#ab7864',
          trackHeroRefs: archetype === 'xiaoyao',
        },
      );

      // 2. 100% SEALED 3D Anime Hair Cap (wraps down behind ears & nape to vy=-0.84 — ZERO white bald patches in 360°!)
      const hairCap = new THREE.Mesh(assets.heroHairCap, palette.hairBase);
      hairCap.scale.setScalar(headScale);
      hairCap.position.y = skullY;
      hairCap.castShadow = true;
      hairCap.receiveShadow = true;
      this.head.add(hairCap);

      // 3. 14 Lush Overlapping Sculpted 3D Anime Bang, Temple & Cheek Locks (Genshin Xiao / HoK Li Bai style!)
      const animeSpikeConfigs: Array<{
        geo: THREE.BufferGeometry;
        pos: [number, number, number];
        rot: [number, number, number];
        scale: number;
      }> = [
        // Sweeping lush layered M-part forehead bangs rooted flush inside hair cap & grazing cleanly above sword-brows!
        { geo: assets.spikeBangCenter, pos: [-0.006, 0.084, 0.070], rot: [0.02, -0.04, -0.05], scale: 0.98 },
        { geo: assets.spikeBangCenterR, pos: [0.014, 0.084, 0.069], rot: [0.02, 0.08, 0.06], scale: 0.95 },
        { geo: assets.spikeBangSweepL, pos: [-0.024, 0.082, 0.066], rot: [0.02, -0.22, -0.12], scale: 1.04 },
        { geo: assets.spikeBangSweepR, pos: [0.026, 0.082, 0.065], rot: [0.02, 0.24, 0.14], scale: 1.02 },
        { geo: assets.spikeBangMidL, pos: [-0.044, 0.076, 0.058], rot: [0.02, -0.44, -0.08], scale: 1.04 },
        { geo: assets.spikeBangMidR, pos: [0.044, 0.076, 0.058], rot: [0.02, 0.44, 0.08], scale: 1.04 },
        { geo: assets.spikeBangOuterL, pos: [-0.064, 0.066, 0.045], rot: [0.02, -0.68, -0.06], scale: 1.04 },
        { geo: assets.spikeBangOuterR, pos: [0.064, 0.066, 0.045], rot: [0.02, 0.68, 0.06], scale: 1.04 },
        // Fuller lush cheek-hugging Donghua side-locks (长鬓发 framing jawline softly — ZERO wire needles!)
        { geo: assets.spikeCheekLockL, pos: [-0.080, 0.052, 0.032], rot: [0.02, -0.92, 0.02], scale: 1.02 },
        { geo: assets.spikeCheekLockR, pos: [0.080, 0.052, 0.032], rot: [0.02, 0.92, -0.02], scale: 1.02 },
        // Thick temple & behind-ear sealing locks bridging cheek locks seamlessly into back nape hair!
        { geo: assets.spikeTempleLockL, pos: [-0.090, 0.044, 0.004], rot: [0.02, -1.32, 0.02], scale: 1.04 },
        { geo: assets.spikeTempleLockR, pos: [0.090, 0.044, 0.004], rot: [0.02, 1.32, -0.02], scale: 1.04 },
        // Windswept anime crown volume tufts
        { geo: assets.spikeCrownTuftL, pos: [-0.024, 0.106, 0.014], rot: [-0.46, -0.45, -0.30], scale: 0.96 },
        { geo: assets.spikeCrownTuftR, pos: [0.026, 0.105, 0.012], rot: [-0.44, 0.48, 0.32], scale: 0.94 },
      ];
      for (const cfg of animeSpikeConfigs) {
        const spike = new THREE.Mesh(cfg.geo, palette.hair);
        spike.scale.setScalar(headScale * cfg.scale);
        spike.position.set(cfg.pos[0] * headScale, skullY + cfg.pos[1] * headScale, cfg.pos[2] * headScale);
        spike.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
        spike.castShadow = true;
        this.head.add(spike);
      }

      // 4. Lush Overlapping Sculpted Volumetric Nape Curtain wrapping back skull seamlessly down to collar
      for (let i = 0; i < 8; i++) {
        const t = i / 7 - 0.5;
        const ang = t * 1.95;
        const napeLock = new THREE.Mesh(assets.spikeNape, palette.hair);
        napeLock.scale.setScalar(headScale * (0.96 + Math.cos(t * 2.1) * 0.10));
        napeLock.position.set(
          Math.sin(ang) * 0.088 * headScale,
          skullY + 0.016 * headScale,
          (-0.072 - Math.cos(ang) * 0.028) * headScale,
        );
        napeLock.rotation.set(0.14, ang + Math.PI, t * 0.12);
        napeLock.castShadow = true;
        this.head.add(napeLock);
      }

      // 5. High Martial Topknot Bun + Lush 7-Ribbon Overlapping Volumetric Ponytail
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.039 * headScale, 16, 12), palette.hairBase);
      bun.scale.set(0.96, 1.14, 0.96);
      bun.position.set(0, skullY + 0.108 * headScale, -0.068 * headScale);
      bun.castShadow = true;
      this.head.add(bun);

      const ponytailGroup = new THREE.Group();
      ponytailGroup.position.set(0, skullY + 0.098 * headScale, -0.100 * headScale);
      const tailSpecs: Array<{
        geo: THREE.BufferGeometry;
        pos: [number, number, number];
        rot: [number, number, number];
        scale: number;
      }> = [
        { geo: assets.spikeTailCenter, pos: [0, 0.006, -0.008], rot: [0.18, Math.PI, 0], scale: 1.06 },
        { geo: assets.spikeTailMidL, pos: [-0.017, 0.002, -0.005], rot: [0.22, Math.PI + 0.22, 0.07], scale: 1.02 },
        { geo: assets.spikeTailMidR, pos: [0.017, 0.002, -0.005], rot: [0.22, Math.PI - 0.22, -0.07], scale: 1.02 },
        { geo: assets.spikeTailOuterL, pos: [-0.026, -0.004, 0.004], rot: [0.16, Math.PI + 0.40, 0.12], scale: 0.95 },
        { geo: assets.spikeTailOuterR, pos: [0.026, -0.004, 0.004], rot: [0.16, Math.PI - 0.40, -0.12], scale: 0.95 },
        { geo: assets.spikeTailUpperL, pos: [-0.010, 0.010, -0.012], rot: [0.32, Math.PI + 0.14, 0.05], scale: 0.96 },
        { geo: assets.spikeTailUpperR, pos: [0.010, 0.010, -0.012], rot: [0.32, Math.PI - 0.14, -0.05], scale: 0.96 },
      ];
      for (const ts of tailSpecs) {
        const lock = new THREE.Mesh(ts.geo, palette.hair);
        lock.scale.setScalar(headScale * ts.scale);
        lock.position.set(ts.pos[0] * headScale, ts.pos[1] * headScale, ts.pos[2] * headScale);
        lock.rotation.set(ts.rot[0], ts.rot[1], ts.rot[2]);
        lock.castShadow = true;
        ponytailGroup.add(lock);
      }
      this.head.add(ponytailGroup);
      if (archetype === 'xiaoyao') {
        this.heroPonytailGroup = ponytailGroup;
      }

      // 6. Per-Skin 3D Headpiece Crowns mounted regally on the Topknot
      const crownMount = new THREE.Group();
      crownMount.position.set(0, skullY + 0.110 * headScale, -0.062 * headScale);
      crownMount.scale.setScalar(headScale);
      this.head.add(crownMount);
      if (archetype === 'xiaoyao') {
        this.buildHeroCrownVariants(crownMount, palette.bronze);
      } else {
        const allyClasp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.038, 14), palette.bronze);
        allyClasp.rotation.x = -0.22;
        const allyPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.14, 8), palette.bronze);
        allyPin.rotation.z = Math.PI / 2;
        allyPin.position.y = 0.012;
        crownMount.add(allyClasp, allyPin);
      }

      // 7. Slim Sleek Silk Forehead Ribbon nestled organically inside the upper hair crown (NOT a stiff plastic hoop!)
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.100 * headScale, 0.101 * headScale, 0.010, 28, 1, true),
        palette.accent,
      );
      band.scale.set(0.985, 1, 1.07);
      band.position.set(0, skullY + 0.064 * headScale, -0.010 * headScale);
      band.rotation.x = -0.24;
      this.head.add(band);

      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.011 * headScale, 10, 8), palette.accent);
      knot.scale.set(1.22, 0.76, 0.72);
      knot.position.set(0, skullY + 0.044 * headScale, -0.108 * headScale);
      this.head.add(knot);

      for (const side of [-1, 1]) {
        const chain: THREE.Mesh[] = [];
        let parent: THREE.Object3D = this.head;
        for (let i = 0; i < 4; i++) {
          const seg = new THREE.Mesh(assets.silkRibbonSeg, palette.accent);
          if (i === 0) {
            seg.scale.setScalar(headScale);
            seg.position.set(side * 0.017 * headScale, skullY + 0.042 * headScale, -0.111 * headScale);
          } else {
            seg.scale.set(0.88, 1, 1);
            seg.position.set(0, -0.102, 0);
          }
          parent.add(seg);
          chain.push(seg);
          parent = seg;
        }
        this.ribbonSegs.push(chain);
      }
    } else if (archetype === 'bladesman') {
      // Fierce 3D Donghua warrior eyes & brows
      mountAnimeEyes(assets.bossEyeR, assets.bossEyeL, assets.irisVanguard, {
        scleraHex: '#f0e2d2',
        scleraEmissive: '#382010',
        irisEmissiveIntensity: 0.65,
        lashHex: '#181010',
        browHex: '#201614',
        foldHex: '#8a5c46',
      });

      const hairCap = new THREE.Mesh(assets.bossHairCap, palette.hairBase);
      hairCap.scale.setScalar(headScale * 0.99);
      hairCap.position.y = skullY;
      this.head.add(hairCap);

      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.108 * headScale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        palette.armor,
      );
      helm.scale.set(0.98, 1.02, 1.12);
      helm.position.set(0, skullY + 0.044 * headScale, -0.010 * headScale);
      helm.rotation.x = -0.18;
      this.head.add(helm);

      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.106 * headScale, 0.011, 10, 26), palette.bronze);
      brim.rotation.x = Math.PI / 2 - 0.16;
      brim.scale.set(0.96, 1.10, 1);
      brim.position.set(0, skullY + 0.064 * headScale, -0.008 * headScale);
      this.head.add(brim);

      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 0.072, 12), palette.bronze);
      finial.position.set(0, skullY + 0.160 * headScale, -0.024 * headScale);
      this.head.add(finial);

      const plume = new THREE.Mesh(assets.plumeShort, palette.accent);
      plume.position.set(0, skullY + 0.188 * headScale, -0.026 * headScale);
      this.head.add(plume);

      for (const s of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.115, 10), palette.armor);
        flap.scale.set(0.45, 1, 1.6);
        flap.position.set(s * 0.098 * headScale, skullY - 0.006 * headScale, -0.024 * headScale);
        flap.rotation.z = s * 0.12;
        this.head.add(flap);
      }
      addVolumetricBackMane(palette.hair, 5, 1.2, skullY + 0.036 * headScale, -0.088 * headScale, false);
    } else if (archetype === 'caster') {
      // Mystic Elder Daoist glowing violet 3D anime eyes, sweeping silver brows & sculpted 3D Daoist beard!
      mountAnimeEyes(assets.bossEyeR, assets.bossEyeL, assets.irisElder, {
        scleraHex: '#f2ecfa',
        scleraEmissive: '#2c1e48',
        irisEmissiveIntensity: 0.78,
        lashHex: '#241c30',
        browHex: '#cfd4e2',
        foldHex: '#a4867c',
      });

      const hairCap = new THREE.Mesh(assets.bossHairCap, palette.hairBase);
      hairCap.scale.setScalar(headScale);
      hairCap.position.y = skullY;
      this.head.add(hairCap);

      // Sculpted volumetric silver Daoist goatee & drooping mustache
      const beard = new THREE.Mesh(assets.spikeBeardMain, palette.hair);
      beard.scale.setScalar(headScale);
      beard.position.set(0, skullY - 0.094 * headScale, 0.072 * headScale);
      beard.rotation.x = 0.08;
      const mustL = new THREE.Mesh(assets.spikeMustacheL, palette.hair);
      mustL.scale.setScalar(headScale);
      mustL.position.set(-0.014 * headScale, skullY - 0.056 * headScale, 0.084 * headScale);
      mustL.rotation.set(0.10, -0.25, -0.35);
      const mustR = new THREE.Mesh(assets.spikeMustacheR, palette.hair);
      mustR.scale.setScalar(headScale);
      mustR.position.set(0.014 * headScale, skullY - 0.056 * headScale, 0.084 * headScale);
      mustR.rotation.set(0.10, 0.25, 0.35);
      this.head.add(beard, mustL, mustR);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.105, 12), palette.bronze);
      crown.position.set(0, skullY + 0.138 * headScale, -0.028 * headScale);
      this.head.add(crown);
      const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.22, 8), palette.bronze);
      hairpin.rotation.z = Math.PI / 2;
      hairpin.position.set(0, skullY + 0.146 * headScale, -0.028 * headScale);
      this.head.add(hairpin);

      addVolumetricBackMane(palette.hair, 7, 1.55, skullY + 0.052 * headScale, -0.086 * headScale, true);
    } else if (archetype === 'elite') {
      // Intense glowing crimson-flame 3D demon-general eyes & fierce furrowed brows
      mountAnimeEyes(assets.bossEyeR, assets.bossEyeL, assets.irisElite, {
        scleraHex: '#2c161a',
        scleraEmissive: '#3e1014',
        irisEmissiveIntensity: 0.96,
        lashHex: '#12080a',
        browHex: '#221418',
        foldHex: '#6c4448',
      });

      const hairCap = new THREE.Mesh(assets.bossHairCap, palette.hairBase);
      hairCap.scale.setScalar(headScale);
      hairCap.position.y = skullY;
      this.head.add(hairCap);

      for (const s of [-1, 1]) {
        const bang = new THREE.Mesh(s < 0 ? assets.spikeBangOuterL : assets.spikeBangOuterR, palette.hair);
        bang.scale.setScalar(headScale * 1.06);
        bang.position.set(s * 0.056 * headScale, skullY + 0.098 * headScale, 0.058 * headScale);
        bang.rotation.set(-0.12, s * 0.54, s * 0.16);
        this.head.add(bang);
      }

      const warCrown = new THREE.Mesh(new THREE.TorusGeometry(0.104 * headScale, 0.013, 10, 26), palette.bronze);
      warCrown.rotation.x = Math.PI / 2 - 0.15;
      warCrown.scale.set(0.95, 1.13, 1);
      warCrown.position.set(0, skullY + 0.070 * headScale, -0.006 * headScale);
      this.head.add(warCrown);

      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.105, 12), palette.armor);
      crest.position.set(0, skullY + 0.148 * headScale, -0.032 * headScale);
      this.head.add(crest);

      const crimsonPlume = new THREE.Mesh(assets.plumeLong, palette.accent);
      crimsonPlume.position.set(0, skullY + 0.186 * headScale, -0.036 * headScale);
      this.head.add(crimsonPlume);

      addVolumetricBackMane(palette.hair, 7, 1.5, skullY + 0.055 * headScale, -0.086 * headScale, true);
    } else {
      // BOSS: Stylized 3D Donghua Demon Sovereign — molten ruby-gold glowing 3D eyes, volumetric silver mane & ribbed war-horns!
      mountAnimeEyes(assets.bossEyeR, assets.bossEyeL, assets.irisBoss, {
        scleraHex: '#1c1018',
        scleraEmissive: '#380a16',
        irisEmissiveIntensity: 1.12,
        lashHex: '#10080e',
        browHex: '#8d92a8',
        foldHex: '#6c5a6c',
        trackBossEyeMat: true,
      });

      const hairCap = new THREE.Mesh(assets.bossHairCap, palette.hairBase);
      hairCap.scale.setScalar(headScale);
      hairCap.position.y = skullY;
      this.head.add(hairCap);

      // Fierce swept silver Demon Sovereign forehead spikes framing the diadem
      for (const s of [-1, 1]) {
        const frontLock = new THREE.Mesh(s < 0 ? assets.spikeBangSweepL : assets.spikeBangSweepR, palette.hair);
        frontLock.scale.setScalar(headScale * 1.12);
        frontLock.position.set(s * 0.042 * headScale, skullY + 0.108 * headScale, 0.068 * headScale);
        frontLock.rotation.set(-0.14, s * 0.42, s * 0.22);
        const sideLock = new THREE.Mesh(s < 0 ? assets.spikeCheekLockL : assets.spikeCheekLockR, palette.hair);
        sideLock.scale.setScalar(headScale * 1.06);
        sideLock.position.set(s * 0.084 * headScale, skullY + 0.068 * headScale, 0.026 * headScale);
        sideLock.rotation.set(-0.04, s * 0.96, s * -0.06);
        this.head.add(frontLock, sideLock);
      }

      const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.104 * headScale, 0.013, 10, 26), palette.bronze);
      diadem.rotation.x = Math.PI / 2 - 0.14;
      diadem.scale.set(0.95, 1.14, 1);
      diadem.position.set(0, skullY + 0.072 * headScale, -0.006 * headScale);
      this.head.add(diadem);

      const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.12, 12), palette.bronze);
      topCrown.position.set(0, skullY + 0.154 * headScale, -0.036 * headScale);
      this.head.add(topCrown);

      const rubyMat = new THREE.MeshPhysicalMaterial({
        color: '#a81624',
        emissive: new THREE.Color('#680c16'),
        emissiveIntensity: 0.58,
        roughness: 0.14,
        metalness: 0.22,
        clearcoat: 0.92,
      });
      const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.015 * headScale, 0), rubyMat);
      centerGem.scale.set(0.85, 1.35, 0.55);
      centerGem.position.set(0, skullY + 0.078 * headScale, 0.098 * headScale);
      this.head.add(centerGem);

      const hornMat = new THREE.MeshStandardMaterial({
        map: assets.ironArmorTex,
        normalMap: assets.ironArmorNrm,
        normalScale: new THREE.Vector2(1.15, 1.15),
        vertexColors: true,
        color: '#f0e4d2',
        roughness: 0.34,
        metalness: 0.52,
      });
      const hornL = new THREE.Mesh(assets.hornL, hornMat);
      hornL.position.set(-0.078 * headScale, skullY + 0.076 * headScale, -0.015 * headScale);
      const hornR = new THREE.Mesh(assets.hornR, hornMat);
      hornR.position.set(0.078 * headScale, skullY + 0.076 * headScale, -0.015 * headScale);
      this.head.add(hornL, hornR);

      // Wild sculpted volumetric silver-iron shoulder mane
      addVolumetricBackMane(palette.hair, 9, 1.75, skullY + 0.058 * headScale, -0.088 * headScale, true);
    }
  }

  private buildWineGourd(bronzeMat: THREE.Material, accentMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const gourdMat = new THREE.MeshPhysicalMaterial({
      color: '#965d24',
      roughness: 0.44,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.38,
    });
    const pts = [
      new THREE.Vector2(0.001, -0.105),
      new THREE.Vector2(0.072, -0.072),
      new THREE.Vector2(0.074, -0.024),
      new THREE.Vector2(0.034, 0.018),
      new THREE.Vector2(0.054, 0.056),
      new THREE.Vector2(0.03, 0.092),
      new THREE.Vector2(0.015, 0.112),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), gourdMat);
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 16), accentMat);
    cord.rotation.x = Math.PI / 2;
    cord.position.y = 0.018;
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.032, 10), bronzeMat);
    stopper.position.y = 0.122;
    g.add(body, cord, stopper);
    return g;
  }

  private buildHeroCrownVariants(crownMount: THREE.Group, heroBronzeMat: THREE.MeshStandardMaterial): void {
    // 1. skin_xiaoyao — 青玉发冠 (Carved Qing-Jade & Bronze Hairpin Crown)
    const gXiaoyao = new THREE.Group();
    const jadeMat = new THREE.MeshPhysicalMaterial({
      color: '#4ea898',
      emissive: new THREE.Color('#13453d'),
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
    const xBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.037, 0.042, 16), heroBronzeMat);
    xBase.position.y = 0.006;
    const xRimTop = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0045, 8, 20), heroBronzeMat);
    xRimTop.rotation.x = Math.PI / 2;
    xRimTop.position.y = 0.026;
    const xJadeCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), jadeMat);
    xJadeCrest.scale.set(0.88, 1.48, 0.45);
    xJadeCrest.position.set(0, 0.038, 0.028);
    const xJadeArch = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.005, 8, 18, Math.PI), jadeMat);
    xJadeArch.position.set(0, 0.024, 0.012);
    const xPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.155, 8), heroBronzeMat);
    xPin.rotation.z = Math.PI / 2;
    xPin.position.y = 0.015;
    for (const s of [-1, 1]) {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), jadeMat);
      pearl.position.set(s * 0.08, 0.015, 0);
      gXiaoyao.add(pearl);
    }
    gXiaoyao.add(xBase, xRimTop, xJadeCrest, xJadeArch, xPin);
    gXiaoyao.visible = true;
    crownMount.add(gXiaoyao);
    this.heroCrownVariants.skin_xiaoyao = gXiaoyao;

    // 2. skin_shuangxue — 冰莲水晶冠 (Faceted Translucent Ice-Lotus Crystal Crown)
    const gShuang = new THREE.Group();
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#dce8f6',
      emissive: new THREE.Color('#284c70'),
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.92,
    });
    const iceCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#a4e2ff',
      emissive: new THREE.Color('#2894d8'),
      emissiveIntensity: 0.28,
      roughness: 0.10,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.88,
    });
    const sRing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.034, 16), silverMat);
    sRing.position.y = 0.005;
    const sCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), iceCrystalMat);
    sCore.scale.set(0.68, 2.05, 0.68);
    sCore.position.set(0, 0.056, 0.016);
    gShuang.add(sRing, sCore);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.056, 4), iceCrystalMat);
      petal.scale.set(1.0, 1.0, 0.42);
      petal.position.set(Math.sin(ang) * 0.034, 0.034, Math.cos(ang) * 0.034);
      petal.rotation.set(Math.cos(ang) * 0.42, ang, -Math.sin(ang) * 0.42);
      gShuang.add(petal);
    }
    const sPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.17, 8), silverMat);
    sPin.rotation.z = Math.PI / 2;
    sPin.position.y = 0.014;
    for (const s of [-1, 1]) {
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.0095, 0), iceCrystalMat);
      prism.scale.set(0.65, 1.45, 0.65);
      prism.position.set(s * 0.088, 0.014, 0);
      gShuang.add(prism);
    }
    gShuang.add(sPin);
    gShuang.visible = false;
    crownMount.add(gShuang);
    this.heroCrownVariants.skin_shuangxue = gShuang;

    // 3. skin_chiyan — 赤焰修罗冠 (Swept Crimson-Gold Demon-Flame Horn Crown with glowing ruby core)
    const gChiyan = new THREE.Group();
    const obsidianGoldMat = new THREE.MeshStandardMaterial({
      color: '#341c1d',
      roughness: 0.34,
      metalness: 0.84,
    });
    const flameGoldMat = new THREE.MeshStandardMaterial({
      color: '#e6a03c',
      emissive: new THREE.Color('#7c2410'),
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.9,
    });
    const rubyCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#ff3828',
      emissive: new THREE.Color('#ff3e14'),
      emissiveIntensity: 1.05,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
    });
    const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.039, 0.04, 14), obsidianGoldMat);
    cBase.position.y = 0.006;
    const cRim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 8, 18), flameGoldMat);
    cRim.rotation.x = Math.PI / 2;
    cRim.position.y = 0.025;
    const cRuby = new THREE.Mesh(new THREE.OctahedronGeometry(0.019, 0), rubyCoreMat);
    cRuby.scale.set(0.85, 1.5, 0.65);
    cRuby.position.set(0, 0.044, 0.026);
    gChiyan.add(cBase, cRim, cRuby);
    for (const s of [-1, 1]) {
      // Swept sculpted crimson-gold demon-flame horn
      const hornLower = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.015, 0.056, 8), flameGoldMat);
      hornLower.position.set(s * 0.046, 0.036, 0.006);
      hornLower.rotation.set(-0.18, 0, s * -0.62);
      const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.058, 8), rubyCoreMat);
      hornTip.position.set(s * 0.072, 0.076, -0.008);
      hornTip.rotation.set(-0.28, 0, s * -0.32);
      const innerProng = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.044, 6), flameGoldMat);
      innerProng.position.set(s * 0.022, 0.048, 0.022);
      innerProng.rotation.z = s * -0.22;
      gChiyan.add(hornLower, hornTip, innerProng);
    }
    gChiyan.visible = false;
    crownMount.add(gChiyan);
    this.heroCrownVariants.skin_chiyan = gChiyan;

    // 4. skin_zixiao — 紫霄星冕 (Purple-Gold Star Crescent Diadem)
    const gZixiao = new THREE.Group();
    const starGoldMat = new THREE.MeshStandardMaterial({
      color: '#ebd078',
      emissive: new THREE.Color('#6b4d18'),
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.92,
    });
    const amethystMat = new THREE.MeshPhysicalMaterial({
      color: '#c88cff',
      emissive: new THREE.Color('#8e48ff'),
      emissiveIntensity: 0.88,
      roughness: 0.1,
      metalness: 0.14,
      clearcoat: 1.0,
    });
    const zBase = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.038, 0.044, 16), starGoldMat);
    zBase.position.y = 0.008;
    const zCrescent = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0058, 10, 22, Math.PI * 1.15), starGoldMat);
    zCrescent.position.set(0, 0.054, 0.018);
    zCrescent.rotation.z = Math.PI - Math.PI * 0.075;
    const zStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), amethystMat);
    zStar.scale.set(0.95, 1.35, 0.72);
    zStar.position.set(0, 0.062, 0.018);
    const zPin = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.165, 8), starGoldMat);
    zPin.rotation.z = Math.PI / 2;
    zPin.position.y = 0.016;
    for (const s of [-1, 1]) {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), amethystMat);
      orb.position.set(s * 0.086, 0.016, 0);
      gZixiao.add(orb);
    }
    gZixiao.add(zBase, zCrescent, zStar, zPin);
    gZixiao.visible = false;
    crownMount.add(gZixiao);
    this.heroCrownVariants.skin_zixiao = gZixiao;

    // 5. skin_jinwu — 金乌烈日帝冠 (Imperial Sun-Phoenix Multi-Tier Crown)
    const gJinwu = new THREE.Group();
    const imperialGoldMat = new THREE.MeshStandardMaterial({
      color: '#fce27e',
      emissive: new THREE.Color('#a46812'),
      emissiveIntensity: 0.34,
      roughness: 0.18,
      metalness: 0.94,
    });
    const sunPearlMat = new THREE.MeshPhysicalMaterial({
      color: '#fff4b0',
      emissive: new THREE.Color('#ffaa18'),
      emissiveIntensity: 1.12,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const jTier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.036, 16), imperialGoldMat);
    jTier1.position.y = 0.006;
    const jTier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.032, 16), imperialGoldMat);
    jTier2.position.y = 0.034;
    const jSunRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0042, 8, 22), imperialGoldMat);
    jSunRing.position.set(0, 0.068, 0.02);
    const jSunPearl = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 14, 10), sunPearlMat);
    jSunPearl.position.set(0, 0.068, 0.02);
    gJinwu.add(jTier1, jTier2, jSunRing, jSunPearl);
    for (let i = -2; i <= 2; i++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.066 - Math.abs(i) * 0.008, 4), imperialGoldMat);
      feather.scale.set(1.0, 1.0, 0.34);
      feather.position.set(i * 0.022, 0.056 - Math.abs(i) * 0.006, 0.008 - Math.abs(i) * 0.005);
      feather.rotation.z = -i * 0.24;
      gJinwu.add(feather);
    }
    for (const s of [-1, 1]) {
      const wingCrest = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.082, 4), imperialGoldMat);
      wingCrest.scale.set(1.0, 1.0, 0.28);
      wingCrest.position.set(s * 0.062, 0.044, -0.004);
      wingCrest.rotation.set(-0.1, 0, s * -0.92);
      gJinwu.add(wingCrest);
    }
    gJinwu.visible = false;
    crownMount.add(gJinwu);
    this.heroCrownVariants.skin_jinwu = gJinwu;
  }

  private buildHeroSkinOrnaments(): void {
    // 1. skin_shuangxue — 4 orbiting translucent frost crystals (冰晶浮菱)
    const gShuang = new THREE.Group();
    const frostMat = new THREE.MeshPhysicalMaterial({
      color: '#daf6ff',
      emissive: new THREE.Color('#4ac8f8'),
      emissiveIntensity: 0.68,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const frostRingMat = new THREE.MeshStandardMaterial({
      color: '#dceeff',
      emissive: new THREE.Color('#68c8f2'),
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.85,
    });
    const crystalGeo = new THREE.OctahedronGeometry(0.054, 0);
    const ringGeo = new THREE.TorusGeometry(0.052, 0.0045, 6, 18);
    for (let i = 0; i < 4; i++) {
      const node = new THREE.Group();
      const crystal = new THREE.Mesh(crystalGeo, frostMat);
      crystal.scale.set(0.54, 1.85, 0.54);
      const ring = new THREE.Mesh(ringGeo, frostRingMat);
      ring.rotation.x = Math.PI * 0.42;
      node.add(crystal, ring);
      node.userData.phase = (i / 4) * Math.PI * 2;
      gShuang.add(node);
      this.heroFrostCrystals.push(node);
    }
    gShuang.visible = false;
    this.torso.add(gShuang);
    this.heroSkinOrnaments.skin_shuangxue = gShuang;

    // 2. skin_chiyan — crimson-gold flame plumes / ember blades floating behind shoulders
    const gChiyan = new THREE.Group();
    const emberBladeMat = new THREE.MeshStandardMaterial({
      color: '#5a1618',
      emissive: new THREE.Color('#d83214'),
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.78,
    });
    const flameEdgeMat = new THREE.MeshStandardMaterial({
      color: '#ffb448',
      emissive: new THREE.Color('#ff5418'),
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.4,
    });
    const plumeGeo = new THREE.ConeGeometry(0.036, 0.34, 4);
    const plumeCoreGeo = new THREE.ConeGeometry(0.018, 0.28, 4);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const tier = i % 3;
      const plume = new THREE.Group();
      const outer = new THREE.Mesh(plumeGeo, emberBladeMat);
      outer.scale.set(1.0, 1.0, 0.24);
      const inner = new THREE.Mesh(plumeCoreGeo, flameEdgeMat);
      inner.scale.set(1.0, 1.0, 0.32);
      inner.position.y = 0.025;
      plume.add(outer, inner);
      const bx = side * (0.28 + tier * 0.115);
      const by = 0.56 - tier * 0.105;
      const bz = -0.23 - tier * 0.02;
      plume.position.set(bx, by, bz);
      plume.rotation.set(-0.12, side * 0.18, side * (-0.42 - tier * 0.28));
      plume.userData.baseX = bx;
      plume.userData.baseY = by;
      plume.userData.phase = i * 0.95;
      gChiyan.add(plume);
      this.heroFlamePlumes.push(plume);
    }
    gChiyan.visible = false;
    this.torso.add(gChiyan);
    this.heroSkinOrnaments.skin_chiyan = gChiyan;

    // 3. skin_zixiao — tilted glowing purple Bagua star ring (紫霄星轮) rotating behind back
    const gZixiao = new THREE.Group();
    const starWheel = new THREE.Group();
    starWheel.position.set(0, 0.49, -0.25);
    starWheel.rotation.x = 0.1;
    const purpleRingMat = new THREE.MeshStandardMaterial({
      color: '#d8b2ff',
      emissive: new THREE.Color('#9246ff'),
      emissiveIntensity: 0.92,
      roughness: 0.2,
      metalness: 0.45,
    });
    const goldSpokeMat = new THREE.MeshStandardMaterial({
      color: '#f2d67c',
      emissive: new THREE.Color('#b68428'),
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.88,
    });
    const outerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.011, 8, 36), purpleRingMat);
    const innerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.0085, 8, 28), goldSpokeMat);
    starWheel.add(outerWheel, innerWheel);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const trigramBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.135, 0.008), goldSpokeMat);
      trigramBar.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0);
      trigramBar.rotation.z = a + Math.PI / 2;
      const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), purpleRingMat);
      starGem.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.006);
      starWheel.add(trigramBar, starGem);
    }
    gZixiao.add(starWheel);
    this.heroStarWheel = starWheel;
    gZixiao.visible = false;
    this.torso.add(gZixiao);
    this.heroSkinOrnaments.skin_zixiao = gZixiao;

    // 4. skin_jinwu — grand rotating Golden Solar Halo (大日金乌神环) with 8 radiant sun feathers!
    const gJinwu = new THREE.Group();
    const sunHalo = new THREE.Group();
    sunHalo.position.set(0, 0.51, -0.26);
    sunHalo.rotation.x = 0.08;
    const solarGoldMat = new THREE.MeshStandardMaterial({
      color: '#ffe688',
      emissive: new THREE.Color('#e89416'),
      emissiveIntensity: 0.86,
      roughness: 0.18,
      metalness: 0.9,
    });
    const solarCoreMat = new THREE.MeshStandardMaterial({
      color: '#fff6be',
      emissive: new THREE.Color('#ffae24'),
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.55,
    });
    const outerSolar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.014, 10, 40), solarGoldMat);
    const innerSolar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.009, 8, 32), solarCoreMat);
    sunHalo.add(outerSolar, innerSolar);
    const featherGeo = new THREE.ConeGeometry(0.034, 0.22, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const feather = new THREE.Mesh(featherGeo, i % 2 === 0 ? solarCoreMat : solarGoldMat);
      feather.scale.set(1.0, 1.0, 0.24);
      feather.position.set(Math.cos(a) * 0.50, Math.sin(a) * 0.50, 0);
      feather.rotation.z = a - Math.PI / 2;
      feather.userData.baseAngle = a;
      sunHalo.add(feather);
      this.heroSunFeathers.push(feather);
    }
    gJinwu.add(sunHalo);
    this.heroSunHalo = sunHalo;
    gJinwu.visible = false;
    this.torso.add(gJinwu);
    this.heroSkinOrnaments.skin_jinwu = gJinwu;
  }

  private buildHeroArmorAndRelicVisuals(assets: ReturnType<typeof getSharedAssets>): void {
    // 1. Sleek Sculpted Xianxia Armor Overlay (玄甲衣袍: refined metallic pauldrons & chest guard that frame heroically without blowing out white)
    const armorGroup = new THREE.Group();
    const plateMat = new THREE.MeshPhysicalMaterial({
      map: assets.shanwenTex,
      normalMap: assets.shanwenNrm,
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: '#9eb4c6',
      emissive: new THREE.Color('#20546a'),
      emissiveIntensity: 0.12,
      roughness: 0.32,
      metalness: 0.84,
      clearcoat: 0.46,
      clearcoatRoughness: 0.24,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cfa954',
      emissive: new THREE.Color('#9c7224'),
      emissiveIntensity: 0.18,
      roughness: 0.26,
      metalness: 0.9,
    });

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(assets.pauldronArmor, plateMat);
      pauldron.scale.set(0.82, 0.78, 0.84);
      pauldron.position.set(side * 0.214, 0.456, 0.0);
      pauldron.rotation.set(0, side > 0 ? 0 : Math.PI, side * -0.18);
      pauldron.castShadow = true;
      armorGroup.add(pauldron);

      const trimArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.078, 0.0085, 8, 22, Math.PI * 1.08),
        trimMat,
      );
      trimArc.position.set(side * 0.220, 0.456, 0.012);
      trimArc.rotation.set(0.18, side * 0.26, side > 0 ? -0.42 : Math.PI + 0.42);
      armorGroup.add(trimArc);

      const shoulderCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), trimMat);
      shoulderCrest.scale.set(0.72, 1.18, 0.72);
      shoulderCrest.position.set(side * 0.236, 0.492, 0.008);
      shoulderCrest.rotation.z = side * -0.32;
      armorGroup.add(shoulderCrest);
    }

    // Chest Heart-Mirror Guard (护心镜)
    const mirrorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0095, 10, 26), trimMat);
    mirrorBezel.position.set(0, 0.34, 0.146);
    const mirrorDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
      plateMat,
    );
    mirrorDome.rotation.x = Math.PI / 2;
    mirrorDome.scale.set(1, 0.34, 1);
    mirrorDome.position.set(0, 0.34, 0.140);
    const mirrorCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), trimMat);
    mirrorCore.scale.set(0.92, 1.12, 0.62);
    mirrorCore.position.set(0, 0.34, 0.162);
    armorGroup.add(mirrorBezel, mirrorDome, mirrorCore);

    // Sleek V-collar armor clasps sitting flush on the tailored Hanfu lapels (zero floating neck torus!)
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), trimMat);
      clasp.scale.set(1.2, 0.72, 0.45);
      clasp.position.set(side * 0.068, 0.452, 0.118);
      clasp.rotation.z = side * -0.52;
      armorGroup.add(clasp);
    }

    armorGroup.visible = false;
    this.torso.add(armorGroup);
    this.heroArmorGroup = armorGroup;
    this.heroArmorPlateMat = plateMat;
    this.heroArmorTrimMat = trimMat;

    // 2. Sculpted Orbiting Spirit Talisman & Relic Aura (镇妖灵宝)
    const relicGroup = new THREE.Group();
    const orbMat = new THREE.MeshStandardMaterial({
      color: '#a8fff0',
      emissive: new THREE.Color('#48e0c8'),
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.35,
    });
    const talMat = new THREE.MeshStandardMaterial({
      map: assets.talismanTex,
      color: '#fff4d4',
      emissive: new THREE.Color('#e6b84c'),
      emissiveIntensity: 0.72,
      roughness: 0.48,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe07a'),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const talGeo = new THREE.PlaneGeometry(0.068, 0.175);
    const orbGeo = new THREE.OctahedronGeometry(0.042, 1);
    const orbRingGeo = new THREE.TorusGeometry(0.064, 0.0055, 6, 20);

    for (let i = 0; i < 4; i++) {
      const sat = new THREE.Group();
      if (i % 2 === 0) {
        const slip = new THREE.Mesh(talGeo, talMat);
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), orbMat);
        core.position.set(0, 0.105, 0);
        sat.add(slip, core);
      } else {
        const gem = new THREE.Mesh(orbGeo, orbMat);
        const ring = new THREE.Mesh(orbRingGeo, talMat);
        ring.rotation.x = Math.PI * 0.38;
        sat.add(gem, ring);
      }
      sat.userData.orbitPhase = (i / 4) * Math.PI * 2;
      sat.userData.orbitIndex = i;
      relicGroup.add(sat);
      this.heroRelicOrbitals.push(sat);
    }

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.0085, 8, 36), haloMat);
    halo.position.set(0, 0.42, -0.25);
    halo.visible = false;
    relicGroup.add(halo);

    relicGroup.visible = false;
    this.torso.add(relicGroup);
    this.heroRelicGroup = relicGroup;
    this.heroRelicHalo = halo;
    this.heroRelicOrbMat = orbMat;
    this.heroRelicTalMat = talMat;
    this.heroRelicHaloMat = haloMat;
  }

  private buildWeapon(
    archetype: CharacterArchetype,
    palette: ReturnType<CharacterRig['buildPalette']>,
    assets: ReturnType<typeof getSharedAssets>,
  ): THREE.Group {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshPhysicalMaterial({
      map: assets.steelPbr.map,
      bumpMap: assets.steelPbr.bumpMap,
      bumpScale: 0.024,
      roughnessMap: assets.steelPbr.roughnessMap,
      color: '#d8e0e8',
      roughness: 0.22,
      metalness: 0.88,
      clearcoat: archetype === 'xiaoyao' || archetype === 'ally' ? 0.42 : 0.18,
      clearcoatRoughness: 0.18,
    });
    this.bladeSteelMat = steelMat;

    if (archetype === 'xiaoyao' || archetype === 'ally') {
      // Authentic Forged Chinese Jian (七星龙渊剑): Damascus steel + beveled glowing edge + faceted guard crystal
      const edgeMat = new THREE.MeshStandardMaterial({
        color: palette.weaponGlow.color.clone(),
        emissive: palette.weaponGlow.emissive.clone(),
        emissiveIntensity: 0.22,
        roughness: 0.16,
        metalness: 0.92,
      });
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: palette.weaponGlow.color.clone(),
        emissive: palette.weaponGlow.emissive.clone(),
        emissiveIntensity: 0.55,
        roughness: 0.1,
        metalness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      this.weaponEdgeMat = edgeMat;
      this.guardCrystalMat = crystalMat;

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.23, 12), palette.leather);
      grip.position.y = -0.05;
      const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.036, 12), palette.bronze);
      pommel.position.y = -0.176;
      const pommelGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), crystalMat);
      pommelGem.position.y = -0.194;
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.16, 10), palette.accent);
      tassel.position.y = -0.265;

      const guardWing = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.175, 10), palette.bronze);
      guardWing.rotation.z = Math.PI / 2;
      guardWing.scale.set(0.82, 1, 0.72);
      guardWing.position.y = 0.068;
      const guardCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 1), palette.bronze);
      guardCore.scale.set(1.15, 0.72, 0.62);
      guardCore.position.y = 0.072;
      const guardCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), crystalMat);
      guardCrystal.scale.set(0.92, 1.4, 0.96);
      guardCrystal.position.y = 0.072;

      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.98, 4), steelMat);
      blade.scale.set(1.0, 1.0, 0.28);
      blade.rotation.y = Math.PI / 4;
      blade.position.y = 0.57;
      blade.castShadow = true;

      const bladeEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.0156, 0.0282, 0.985, 4), edgeMat);
      bladeEdge.scale.set(1.06, 1.0, 0.135);
      bladeEdge.rotation.y = Math.PI / 4;
      bladeEdge.position.y = 0.57;

      const fuller = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.01, 0.9, 4), this.weaponGlowMat);
      fuller.scale.set(1.0, 1.0, 0.48);
      fuller.rotation.y = Math.PI / 4;
      fuller.position.y = 0.57;

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.23, 4), steelMat);
      tip.scale.set(1.0, 1.0, 0.28);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 1.175;

      const tipEdge = new THREE.Mesh(new THREE.ConeGeometry(0.0156, 0.236, 4), edgeMat);
      tipEdge.scale.set(1.06, 1.0, 0.135);
      tipEdge.rotation.y = Math.PI / 4;
      tipEdge.position.y = 1.175;

      const tipFuller = new THREE.Mesh(new THREE.ConeGeometry(0.0048, 0.15, 4), this.weaponGlowMat);
      tipFuller.scale.set(1.0, 1.0, 0.48);
      tipFuller.rotation.y = Math.PI / 4;
      tipFuller.position.y = 1.085;

      g.add(
        grip,
        pommel,
        pommelGem,
        tassel,
        guardWing,
        guardCore,
        guardCrystal,
        blade,
        bladeEdge,
        fuller,
        tip,
        tipEdge,
        tipFuller,
      );
      this.weaponTipLocal.set(0, 1.29, 0);
    } else if (archetype === 'bladesman') {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.34, 10), palette.leather);
      grip.position.y = -0.08;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 18), palette.bronze);
      ring.position.y = -0.27;
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 14), palette.bronze);
      guard.position.y = 0.09;
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.054, 1.04, 4), steelMat);
      blade.scale.set(1.0, 1.0, 0.24);
      blade.rotation.y = Math.PI / 4;
      blade.position.set(0.012, 0.62, 0);
      blade.castShadow = true;
      const bladeFuller = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.92, 4), this.weaponGlowMat);
      bladeFuller.scale.set(1.0, 1.0, 0.44);
      bladeFuller.rotation.y = Math.PI / 4;
      bladeFuller.position.set(0.012, 0.6, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22, 4), steelMat);
      tip.scale.set(1.0, 1.0, 0.24);
      tip.rotation.y = Math.PI / 4;
      tip.position.set(0.012, 1.25, 0);
      g.add(grip, ring, guard, blade, bladeFuller, tip);
      this.weaponTipLocal.set(0, 1.32, 0);
    } else if (archetype === 'elite') {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.42, 10), palette.leather);
      grip.position.y = -0.14;
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 1), palette.bronze);
      pommel.position.y = -0.36;
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.34, 8), palette.bronze);
      guard.rotation.z = Math.PI / 2;
      guard.position.y = 0.08;
      const guardCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), this.weaponGlowMat);
      guardCore.scale.set(1.1, 1.0, 0.72);
      guardCore.position.y = 0.085;
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.07, 1.28, 4), steelMat);
      blade.scale.set(1.0, 1.0, 0.3);
      blade.rotation.y = Math.PI / 4;
      blade.position.y = 0.74;
      blade.castShadow = true;
      const runeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 1.14, 4), this.weaponGlowMat);
      runeCore.scale.set(1.0, 1.0, 0.56);
      runeCore.rotation.y = Math.PI / 4;
      runeCore.position.y = 0.72;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.3, 4), steelMat);
      tip.scale.set(1.0, 1.0, 0.3);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 1.52;
      g.add(grip, pommel, guard, guardCore, blade, runeCore, tip);
      this.weaponTipLocal.set(0, 1.66, 0);
    } else if (archetype === 'caster') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 1.72, 12), palette.leather);
      shaft.position.y = 0.56;
      const finial = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 10, 22), palette.bronze);
      finial.position.y = 1.5;
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.0085, 8, 20), this.weaponGlowMat);
      innerRing.position.y = 1.5;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 2), this.weaponGlowMat);
      orb.position.y = 1.5;
      g.add(shaft, finial, innerRing, orb);
      this.weaponTipLocal.set(0, 1.56, 0);
    } else {
      // Boss: Forged Beveled Damascus Greatsword (九幽断岳重剑)
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.027, 0.44, 10), palette.leather);
      grip.position.y = -0.15;
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 1), palette.bronze);
      pommel.position.y = -0.38;
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.42, 8), palette.bronze);
      guard.rotation.z = Math.PI / 2;
      guard.position.y = 0.08;
      const guardCenter = new THREE.Mesh(new THREE.OctahedronGeometry(0.064, 1), palette.bronze);
      guardCenter.scale.set(1.2, 0.85, 0.62);
      guardCenter.position.y = 0.085;
      const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), this.weaponGlowMat);
      guardGem.scale.set(0.95, 1.15, 0.88);
      guardGem.position.y = 0.085;

      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.092, 1.44, 4), steelMat);
      blade.scale.set(1.0, 1.0, 0.32);
      blade.rotation.y = Math.PI / 4;
      blade.position.y = 0.82;
      blade.castShadow = true;

      const runeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.016, 1.28, 4), this.weaponGlowMat);
      runeCore.scale.set(1.0, 1.0, 0.58);
      runeCore.rotation.y = Math.PI / 4;
      runeCore.position.y = 0.8;

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.36, 4), steelMat);
      tip.rotation.y = Math.PI / 4;
      tip.scale.set(1, 1, 0.32);
      tip.position.y = 1.72;
      g.add(grip, pommel, guard, guardCenter, guardGem, blade, runeCore, tip);
      this.weaponTipLocal.set(0, 1.9, 0);
    }

    return g;
  }

  setWeaponDrawn(drawn: boolean): void {
    if (this.weaponDrawn === drawn) return;
    this.weaponDrawn = drawn;
    this.attachHeroWeaponToActiveMount();
  }

  setPhase2(active: boolean): void {
    this.phase2Active = active;
    if (this.archetype === 'boss') {
      for (const rig of Object.values(this.glbRigs)) {
        rig.setPhase2(active);
      }
      this.weaponGlowMat.emissive.set(active ? '#e0242c' : '#b02230');
      this.weaponGlowMat.emissiveIntensity = active ? 1.38 : 0.68;
      if (this.bossEyeMat) {
        this.bossEyeMat.emissiveIntensity = active ? 1.68 : 1.12;
      }
      if (this.glbBossEyeGlowMat) {
        this.glbBossEyeGlowMat.color.setRGB(active ? 2.8 : 2.2, active ? 0.52 : 0.35, active ? 0.25 : 0.45);
      }
      if (this.bossRelicEmberMat) {
        this.bossRelicEmberMat.emissive.set(active ? '#e6302a' : '#b6282e');
        this.bossRelicEmberMat.emissiveIntensity = active ? 1.32 : 0.72;
      }
      for (const h of this.bossRimHandles) {
        h.uRimColor.value.set(active ? '#ff5828' : '#ff2c46');
        h.uRimStrength.value = active ? 1.04 : 0.62;
      }
    }
  }

  applyBossArchetype(variant: BossArchetype): void {
    if (this.archetype !== 'boss') return;
    this.activeBossVariant = variant;

    if (this.bossOrnamentGroup) {
      this.bossOrnamentGroup.parent?.remove(this.bossOrnamentGroup);
      this.bossOrnamentGroup = null;
    }
    this.bossWheelMesh = null;
    this.bossWingBlades = [];

    // Dynamically load/swap this Boss variant's dedicated sculpted Colab Hunyuan3D-2 GLB (models/boss_${variant}.glb)!
    this.requestGlbSlot(`boss_${variant}`);

    if (this.glbBossEyeGlowMat) {
      if (variant === 'titan') this.glbBossEyeGlowMat.color.setRGB(2.4, 1.8, 0.35);
      else if (variant === 'phantom') this.glbBossEyeGlowMat.color.setRGB(1.8, 0.7, 2.6);
      else if (variant === 'inferno') this.glbBossEyeGlowMat.color.setRGB(2.6, 0.95, 0.22);
      else if (variant === 'astral') this.glbBossEyeGlowMat.color.setRGB(0.55, 2.35, 2.6);
      else this.glbBossEyeGlowMat.color.setRGB(2.4, 0.45, 0.95);
    }

    const grp = new THREE.Group();
    if (variant === 'titan') {
      this.bossArmorMat?.color.set('#d2b488');
      this.bossTrimMat?.color.set('#8f5e24');
      this.weaponGlowMat.emissive.set('#e08a24');
      for (const h of this.bossRimHandles) h.uRimColor.value.set('#ffb848');
      const spikeMat = new THREE.MeshStandardMaterial({
        color: '#e0b058',
        emissive: new THREE.Color('#6b380c'),
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.85,
      });
      for (const sx of [-1, 1]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.48, 6), spikeMat);
        spike.position.set(sx * 0.34, 0.56, -0.02);
        spike.rotation.z = sx * -0.58;
        spike.rotation.x = -0.18;
        grp.add(spike);
      }
    } else if (variant === 'phantom') {
      this.bossArmorMat?.color.set('#b4aef2');
      this.bossTrimMat?.color.set('#5e4cb8');
      this.weaponGlowMat.emissive.set('#9642ff');
      for (const h of this.bossRimHandles) h.uRimColor.value.set('#b264ff');
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#9c78f8',
        emissive: new THREE.Color('#6a34dc'),
        emissiveIntensity: 0.62,
        roughness: 0.28,
        metalness: 0.55,
        transparent: true,
        opacity: 0.76,
      });
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1;
        const idx = i % 3;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78 - idx * 0.1, 0.025), wingMat);
        const bx = side * (0.34 + idx * 0.18);
        const by = 0.52 - idx * 0.14;
        blade.position.set(bx, by, -0.26);
        blade.rotation.z = side * (-0.36 - idx * 0.22);
        blade.userData.baseX = bx;
        blade.userData.baseY = by;
        blade.userData.phase = i * 0.75;
        grp.add(blade);
        this.bossWingBlades.push(blade);
      }
    } else if (variant === 'inferno') {
      this.bossArmorMat?.color.set('#e48864');
      this.bossTrimMat?.color.set('#cc3e22');
      this.weaponGlowMat.emissive.set('#ff4e1a');
      for (const h of this.bossRimHandles) h.uRimColor.value.set('#ff6a28');
      const flameMat = new THREE.MeshStandardMaterial({
        color: '#ff9648',
        emissive: new THREE.Color('#e84414'),
        emissiveIntensity: 0.72,
        roughness: 0.26,
        metalness: 0.42,
      });
      const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 6, 20), flameMat);
      crownRing.position.set(0, 0.74, -0.14);
      crownRing.rotation.x = 0.35;
      grp.add(crownRing);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 5), flameMat);
        horn.position.set(Math.cos(a) * 0.24, 0.78, -0.14 + Math.sin(a) * 0.12);
        grp.add(horn);
      }
    } else if (variant === 'astral') {
      this.bossArmorMat?.color.set('#a8ccf8');
      this.bossTrimMat?.color.set('#385ca8');
      this.weaponGlowMat.emissive.set('#48d8f0');
      for (const h of this.bossRimHandles) h.uRimColor.value.set('#58e8ff');
      const wheel = new THREE.Group();
      wheel.position.set(0, 0.44, -0.34);
      const cyanRingMat = new THREE.MeshStandardMaterial({
        color: '#6ce4ff',
        emissive: new THREE.Color('#2898cc'),
        emissiveIntensity: 0.58,
        roughness: 0.24,
        metalness: 0.65,
        transparent: true,
        opacity: 0.74,
      });
      const goldRingMat = new THREE.MeshStandardMaterial({
        color: '#f2ca6e',
        emissive: new THREE.Color('#a47620'),
        emissiveIntensity: 0.52,
        roughness: 0.24,
        metalness: 0.82,
        transparent: true,
        opacity: 0.82,
      });
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.70, 0.022, 8, 28), cyanRingMat);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 6, 22), goldRingMat);
      inner.rotation.y = 0.45;
      wheel.add(outer, inner);
      for (let i = 0; i < 4; i++) {
        const side = i < 2 ? -1 : 1;
        const idx = i % 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.70 - idx * 0.12, 0.022), cyanRingMat);
        const bx = side * (0.42 + idx * 0.2);
        const by = 0.54 - idx * 0.18;
        blade.position.set(bx, by, -0.26);
        blade.rotation.z = side * (-0.34 - idx * 0.24);
        blade.userData.baseX = bx;
        blade.userData.baseY = by;
        blade.userData.phase = i * 1.1;
        grp.add(blade);
        this.bossWingBlades.push(blade);
      }
      grp.add(wheel);
      this.bossWheelMesh = wheel;
    } else {
      // celestial
      this.bossArmorMat?.color.set('#e8dcf2');
      this.bossTrimMat?.color.set('#8c4692');
      this.weaponGlowMat.emissive.set('#e84674');
      for (const h of this.bossRimHandles) h.uRimColor.value.set('#ff6496');
      const wheel = new THREE.Group();
      wheel.position.set(0, 0.42, -0.32);
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#f4a8c4',
        emissive: new THREE.Color('#c83668'),
        emissiveIntensity: 0.56,
        roughness: 0.26,
        metalness: 0.62,
        transparent: true,
        opacity: 0.78,
      });
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.028, 8, 28), ringMat);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 6, 20), ringMat);
      wheel.add(outer, inner);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.02), ringMat);
        spoke.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0);
        spoke.rotation.z = a + Math.PI / 2;
        wheel.add(spoke);
      }
      grp.add(wheel);
      this.bossWheelMesh = wheel;
    }

    // Procedural boss ornaments belong to procedural fallback torso only (never clip sculpted Colab Boss GLBs)
    this.torso.add(grp);
    this.bossOrnamentGroup = grp;
  }

  triggerHitFlash(strength = 1.0): void {
    this.hitFlash = Math.max(this.hitFlash, strength);
  }

  setSwordGlow(intensity: number): void {
    this.swordGlowInput = intensity;
    this.updateWeaponShimmer(0);
  }

  private updateWeaponShimmer(pulse: number): void {
    const shimmer = 1 + pulse * (0.06 + this.weaponTierFactor * 0.16);
    const tierBoost = this.weaponTierBoost;
    this.weaponGlowMat.emissiveIntensity = Math.min(2.2, this.swordGlowInput * 0.48 * tierBoost * shimmer);
    if (this.weaponEdgeMat) {
      this.weaponEdgeMat.emissiveIntensity = Math.min(
        1.65,
        (0.1 + this.weaponTierFactor * 0.72) * (0.72 + this.swordGlowInput * 0.36) * shimmer,
      );
    }
    if (this.guardCrystalMat) {
      this.guardCrystalMat.emissiveIntensity = Math.min(
        2.3,
        (0.32 + this.weaponTierFactor * 1.12) * (0.8 + this.swordGlowInput * 0.28) * shimmer,
      );
    }
    if (this.bladeSteelMat && (this.archetype === 'xiaoyao' || this.archetype === 'ally')) {
      const baseSteel = 0.03 + this.weaponTierFactor * 0.2;
      this.bladeSteelMat.emissiveIntensity = baseSteel * (0.85 + this.swordGlowInput * 0.22) * shimmer;
    }
  }

  applySkinVisual(skin: HeroSkinVisual, skinId?: string): string {
    const resolvedSkinId =
      skinId ??
      (skin.secondaryHex.toLowerCase() === '#8ec2ec'
        ? 'skin_shuangxue'
        : skin.secondaryHex.toLowerCase() === '#94282e'
          ? 'skin_chiyan'
          : skin.secondaryHex.toLowerCase() === '#704cb2'
            ? 'skin_zixiao'
            : skin.secondaryHex.toLowerCase() === '#d9a438'
              ? 'skin_jinwu'
              : 'skin_xiaoyao');
    this.activeHeroSkinId = resolvedSkinId;
    this.lastSkinVisual = skin;
    const assets = getSharedAssets();

    // Route non-Xiaoyao playable heroes & named NPCs to their OWN distinct sculpted 3D prototypes
    // (unique face, hairstyle, body silhouette, outfit & weapon — NEVER Li Xiaoyao's face/outfit!)
    const distinctIds: DistinctHeroId[] = ['hero_linger', 'hero_yueru', 'hero_xuanying', 'npc_wine_master'];
    if (distinctIds.includes(resolvedSkinId as DistinctHeroId)) {
      this.setDistinctHeroPrototype(resolvedSkinId as DistinctHeroId);
      return resolvedSkinId;
    }

    // Li Xiaoyao skins use his sculpted 37,144-tri GLB model (models/lixiaoyao.glb)
    if (this.activeDistinctHeroId) {
      this.setDistinctHeroPrototype(null);
    } else if (this.activeGlbKey !== 'xiaoyao') {
      this.requestGlbSlot('xiaoyao');
    }
    const xiaoyaoGlb = this.glbRigs.xiaoyao;
    if (xiaoyaoGlb) {
      xiaoyaoGlb.setBodyBuild('hero_male');
      xiaoyaoGlb.setAspectScale(1.0, 1.0, 1.0);
      xiaoyaoGlb.applySkinTheme(skin, resolvedSkinId);
    }

    for (const [id, grp] of Object.entries(this.glbHeadAccessories)) {
      grp.visible = id === resolvedSkinId;
    }
    for (const [id, grp] of Object.entries(this.glbFaceAccessories)) {
      grp.visible = id === resolvedSkinId;
    }
    for (const [id, grp] of Object.entries(this.glbBackAccessories)) {
      grp.visible = id === resolvedSkinId;
    }

    // Clean vibrant Donghua silk coloring: default skin_xiaoyao uses warm ivory-celadon + Shu-Mountain celadon-indigo
    const isDefaultXiaoyaoHex =
      resolvedSkinId === 'skin_xiaoyao' &&
      skin.primaryHex.toLowerCase() === '#ffffff' &&
      skin.secondaryHex.toLowerCase() === '#ffffff';
    if (this.skinPrimaryMat) {
      this.skinPrimaryMat.color.set(isDefaultXiaoyaoHex ? '#e2dccf' : skin.primaryHex);
    }
    if (this.skinRobeInnerMat) {
      this.skinRobeInnerMat.color.set(isDefaultXiaoyaoHex ? '#d4dce4' : skin.robeInnerHex);
    }
    if (this.skinSecondaryMat) {
      this.skinSecondaryMat.color.set(isDefaultXiaoyaoHex ? '#2d5c84' : skin.secondaryHex);
      this.skinSecondaryMat.sheenColor.set(isDefaultXiaoyaoHex ? '#78b8dc' : skin.sheenHex);
      this.skinSecondaryMat.metalness = 0.08;
      this.skinSecondaryMat.roughness = 0.64;
    }
    if (this.skinAccentMat) {
      this.skinAccentMat.color.set(skin.accentHex);
      this.skinAccentMat.sheenColor.set(skin.sheenHex);
    }
    if (this.skinTrimMat) {
      this.skinTrimMat.color.set(isDefaultXiaoyaoHex ? '#253d56' : skin.trimHex);
      this.skinTrimMat.emissive.set('#000000');
      this.skinTrimMat.emissiveIntensity = 0;
    }
    if (this.skinBronzeMat) this.skinBronzeMat.color.set(skin.bronzeHex);

    // Per-skin dynamic jewel 3D Anime Iris Texture swap!
    if (this.heroIrisMat) {
      const irisTex = assets.irisBySkin[resolvedSkinId] ?? assets.irisBySkin.skin_xiaoyao;
      if (this.heroIrisMat.map !== irisTex) {
        this.heroIrisMat.map = irisTex;
        this.heroIrisMat.emissiveMap = irisTex;
        this.heroIrisMat.needsUpdate = true;
      }
    }

    // Per-skin silky Donghua hair tint, angel-ring sheen, harmonized 3D eyebrows, crowns & back ornaments
    const hairPalette: Record<
      string,
      { main: string; base: string; sheen: string; brow: string; emissive: string; emissiveInt: number; rough: number }
    > = {
      skin_shuangxue: {
        main: '#d4e4f4',
        base: '#bdd2e8',
        sheen: '#ffffff',
        brow: '#687e96',
        emissive: '#16283e',
        emissiveInt: 0.08,
        rough: 0.34,
      },
      skin_chiyan: {
        main: '#2a1218',
        base: '#1f0d12',
        sheen: '#c8444e',
        brow: '#2c1418',
        emissive: '#22060a',
        emissiveInt: 0.09,
        rough: 0.32,
      },
      skin_zixiao: {
        main: '#22193d',
        base: '#191230',
        sheen: '#a682ff',
        brow: '#261c44',
        emissive: '#160c32',
        emissiveInt: 0.10,
        rough: 0.32,
      },
      skin_jinwu: {
        main: '#261d12',
        base: '#1d160d',
        sheen: '#eab850',
        brow: '#2a1f12',
        emissive: '#1e1204',
        emissiveInt: 0.09,
        rough: 0.30,
      },
      skin_xiaoyao: {
        main: '#1b1d26',
        base: '#161820',
        sheen: '#66789c',
        brow: '#1e1c24',
        emissive: '#080b14',
        emissiveInt: 0.04,
        rough: 0.34,
      },
    };
    const hp = hairPalette[resolvedSkinId] ?? hairPalette.skin_xiaoyao;
    if (this.heroHairMat) {
      this.heroHairMat.color.set(hp.main);
      this.heroHairMat.sheenColor.set(hp.sheen);
      this.heroHairMat.emissive.set(hp.emissive);
      this.heroHairMat.emissiveIntensity = hp.emissiveInt;
      this.heroHairMat.roughness = hp.rough;
    }
    if (this.heroHairBaseMat) {
      this.heroHairBaseMat.color.set(hp.base);
      this.heroHairBaseMat.sheenColor.set(hp.sheen);
      this.heroHairBaseMat.emissive.set(hp.emissive);
      this.heroHairBaseMat.emissiveIntensity = hp.emissiveInt * 0.78;
    }
    if (this.heroBrowMat) {
      this.heroBrowMat.color.set(hp.brow);
    }
    const glbReady = Boolean(this.getActiveReadyGlb() || this.heroGlbRig?.isReady());
    for (const [id, crownGrp] of Object.entries(this.heroCrownVariants)) {
      if (crownGrp) {
        // Never clip legacy procedural crowns through bespoke Hunyuan3D-2.1 sculpted hair topknots!
        crownGrp.visible = !glbReady && id === resolvedSkinId;
      }
    }
    for (const [id, ornGrp] of Object.entries(this.heroSkinOrnaments)) {
      if (ornGrp) {
        // Never glue legacy 4-sided low-poly cone spikes onto bespoke Hunyuan3D-2.1 2K PBR armor!
        ornGrp.visible = !glbReady && id === resolvedSkinId;
      }
    }
    return resolvedSkinId;
  }

  setWeaponVisual(weapon: WeaponVisual, forgeLevel = 0): void {
    const emCol = new THREE.Color(weapon.emissiveHex);
    const glowCol = new THREE.Color(weapon.glowHex);
    const emMax = Math.max(emCol.r, emCol.g, emCol.b);
    const emSat = emMax - Math.min(emCol.r, emCol.g, emCol.b);
    const edgeSum = weapon.trailEdge[0] + weapon.trailEdge[1] + weapon.trailEdge[2];
    const chromaScore = clamp((emSat - 0.36) / 0.44, 0, 1);
    const lumaScore = clamp((emMax - 0.48) / 0.42, 0, 1);
    const trailScore = clamp((edgeSum - 2.6) / 0.95, 0, 1);
    const amberEpicBonus = emCol.r > 0.8 && emCol.b < 0.2 ? 0.12 : 0;
    const goldLegendBonus = glowCol.r > 0.9 && glowCol.g > 0.85 && glowCol.b < 0.75 ? 0.25 : 0;
    // +7 强化唤醒灵光流溢，+10 强化激活太初神芒满溢特效
    const forgeBoost = forgeLevel >= 10 ? 0.45 : forgeLevel >= 7 ? 0.24 : 0;
    const tier = clamp(chromaScore * 0.4 + lumaScore * 0.35 + trailScore * 0.25 + amberEpicBonus + goldLegendBonus + forgeBoost, 0, 1.35);

    this.weaponTierFactor = tier;
    this.weaponTierBoost = 0.58 + tier * 1.15;

    if (this.bladeSteelMat) {
      this.bladeSteelMat.color.set(weapon.steelHex);
      this.bladeSteelMat.emissive.set(weapon.emissiveHex);
      this.bladeSteelMat.roughness = 0.24 - tier * 0.09;
      this.bladeSteelMat.metalness = 0.88 + tier * 0.06;
      this.bladeSteelMat.clearcoat = 0.35 + tier * 0.55;
      this.bladeSteelMat.sheen = tier * 0.45;
      this.bladeSteelMat.sheenColor.set(weapon.glowHex);
    }
    this.weaponGlowMat.color.set(weapon.glowHex);
    this.weaponGlowMat.emissive.set(weapon.emissiveHex);
    if (this.weaponEdgeMat) {
      this.weaponEdgeMat.color.set(weapon.glowHex);
      this.weaponEdgeMat.emissive.set(weapon.emissiveHex);
    }
    if (this.guardCrystalMat) {
      this.guardCrystalMat.color.set(weapon.glowHex);
      this.guardCrystalMat.emissive.set(weapon.emissiveHex);
    }
    this.updateWeaponShimmer(0);
  }

  applyHeroAppearance(
    skin: HeroSkinVisual,
    weapon: WeaponVisual,
    armorVisual?: HeroArmorVisual,
    relicVisual?: HeroRelicVisual,
    skinId?: string,
  ): void {
    this.applySkinVisual(skin, skinId);

    // Apply Armor Visual (玄甲衣袍: sleek refined metallic shoulder plates without white blowout)
    const armorRarity: EquipRarity = armorVisual?.rarity ?? 'common';
    this.heroArmorRarity = armorRarity;
    if (this.heroArmorGroup && this.heroArmorPlateMat && this.heroArmorTrimMat) {
      if (!armorVisual || armorRarity === 'common') {
        this.heroArmorGroup.visible = false;
      } else {
        this.heroArmorGroup.visible = true;
        const defaultPlateHex =
          armorRarity === 'legendary' ? '#c8a65a' : armorRarity === 'epic' ? '#9e88b8' : '#7ea6be';
        const defaultGlowHex =
          armorRarity === 'legendary' ? '#dca838' : armorRarity === 'epic' ? '#be8238' : '#40a8bc';
        const tintHex = armorVisual.tintHex ?? defaultGlowHex;
        const armorScale = armorRarity === 'legendary' ? 0.86 : armorRarity === 'epic' ? 0.81 : 0.76;
        this.heroArmorGroup.scale.setScalar(armorScale);
        this.heroArmorPlateMat.color.set(defaultPlateHex);
        this.heroArmorPlateMat.emissive.set(tintHex);
        this.heroArmorPlateMat.emissiveIntensity =
          armorRarity === 'legendary' ? 0.16 : armorRarity === 'epic' ? 0.13 : 0.10;
        this.heroArmorPlateMat.metalness =
          armorRarity === 'legendary' ? 0.90 : armorRarity === 'epic' ? 0.84 : 0.76;
        this.heroArmorPlateMat.roughness =
          armorRarity === 'legendary' ? 0.24 : armorRarity === 'epic' ? 0.29 : 0.35;
        this.heroArmorPlateMat.clearcoat =
          armorRarity === 'legendary' ? 0.62 : armorRarity === 'epic' ? 0.48 : 0.34;

        this.heroArmorTrimMat.color.set(tintHex);
        this.heroArmorTrimMat.emissive.set(tintHex);
        this.heroArmorTrimMat.emissiveIntensity =
          armorRarity === 'legendary' ? 0.22 : armorRarity === 'epic' ? 0.16 : 0.12;

        if (this.skinSecondaryMat) {
          this.skinSecondaryMat.metalness =
            armorRarity === 'legendary' ? 0.26 : armorRarity === 'epic' ? 0.18 : 0.12;
          this.skinSecondaryMat.roughness =
            armorRarity === 'legendary' ? 0.62 : armorRarity === 'epic' ? 0.70 : 0.78;
        }
        if (this.skinTrimMat) {
          this.skinTrimMat.emissive.set(tintHex);
          this.skinTrimMat.emissiveIntensity =
            armorRarity === 'legendary' ? 0.20 : armorRarity === 'epic' ? 0.15 : 0.10;
        }
      }
    }

    // Apply Relic Visual (镇妖灵宝: orbiting floating jade/gold spirit talisman & halo aura)
    const relicRarity: EquipRarity = relicVisual?.rarity ?? 'common';
    this.heroRelicRarity = relicRarity;
    if (this.heroRelicGroup && this.heroRelicOrbMat && this.heroRelicTalMat && this.heroRelicHaloMat) {
      if (!relicVisual) {
        this.heroRelicGroup.visible = false;
      } else {
        this.heroRelicGroup.visible = true;
        const defaultAuraHex =
          relicRarity === 'legendary'
            ? '#ffe066'
            : relicRarity === 'epic'
              ? '#c872ff'
              : relicRarity === 'rare'
                ? '#4cf0d2'
                : '#e8c474';
        const auraHex = relicVisual.auraHex ?? defaultAuraHex;
        const activeCount =
          relicRarity === 'legendary' ? 4 : relicRarity === 'epic' ? 3 : relicRarity === 'rare' ? 2 : 1;
        const orbScale =
          relicRarity === 'legendary' ? 1.12 : relicRarity === 'epic' ? 1.0 : relicRarity === 'rare' ? 0.9 : 0.68;

        this.heroRelicOrbMat.color.set(auraHex);
        this.heroRelicOrbMat.emissive.set(auraHex);
        this.heroRelicOrbMat.emissiveIntensity =
          relicRarity === 'legendary' ? 1.55 : relicRarity === 'epic' ? 1.24 : relicRarity === 'rare' ? 0.96 : 0.58;

        this.heroRelicTalMat.emissive.set(auraHex);
        this.heroRelicTalMat.emissiveIntensity =
          relicRarity === 'legendary' ? 1.05 : relicRarity === 'epic' ? 0.82 : relicRarity === 'rare' ? 0.64 : 0.36;

        this.heroRelicHaloMat.color.set(auraHex);
        this.heroRelicHaloMat.opacity =
          relicRarity === 'legendary' ? 0.7 : relicRarity === 'epic' ? 0.46 : 0;

        for (let i = 0; i < this.heroRelicOrbitals.length; i++) {
          const sat = this.heroRelicOrbitals[i];
          sat.visible = i < activeCount;
          sat.scale.setScalar(orbScale);
        }
        if (this.heroRelicHalo) {
          this.heroRelicHalo.visible = relicRarity === 'epic' || relicRarity === 'legendary';
          this.heroRelicHalo.scale.setScalar(relicRarity === 'legendary' ? 1.08 : 0.92);
        }
      }
    }

    this.setWeaponVisual(weapon);
  }

  getWeaponTipWorld(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.weaponTipLocal);
    const activeWpn = this.activeDistinctWeapon ?? this.weaponMesh;
    return activeWpn.localToWorld(out);
  }

  private updateHeroOrnamentsAnimation(elapsed: number): void {
    if (this.heroArmorGroup?.visible && this.heroArmorTrimMat) {
      const baseTrim =
        this.heroArmorRarity === 'legendary' ? 0.22 : this.heroArmorRarity === 'epic' ? 0.16 : 0.12;
      this.heroArmorTrimMat.emissiveIntensity = baseTrim * (0.88 + Math.sin(elapsed * 3.0) * 0.14);
    }
    // Animate Per-Skin Signature Floating Back/Shoulder Ornaments
    if (this.activeHeroSkinId === 'skin_shuangxue' && this.heroSkinOrnaments.skin_shuangxue?.visible) {
      for (let i = 0; i < this.heroFrostCrystals.length; i++) {
        const cry = this.heroFrostCrystals[i];
        const ph = ((cry.userData.phase as number) ?? 0) + elapsed * 1.15;
        cry.position.set(
          Math.cos(ph) * 0.44,
          0.47 + Math.sin(ph * 1.5 + i) * 0.085,
          -0.16 + Math.sin(ph) * 0.20,
        );
        cry.rotation.y = -ph * 1.4;
        cry.rotation.z = Math.sin(elapsed * 2.2 + i) * 0.16;
      }
    } else if (this.activeHeroSkinId === 'skin_chiyan' && this.heroSkinOrnaments.skin_chiyan?.visible) {
      for (const plume of this.heroFlamePlumes) {
        const baseY = (plume.userData.baseY as number) ?? 0.48;
        const baseX = (plume.userData.baseX as number) ?? 0.32;
        const ph = (plume.userData.phase as number) ?? 0;
        const pulse = Math.sin(elapsed * 3.6 + ph);
        plume.position.y = baseY + pulse * 0.028;
        plume.position.x = baseX + Math.sign(baseX) * (0.012 * Math.cos(elapsed * 2.8 + ph));
        plume.scale.setScalar(0.96 + pulse * 0.06);
      }
    } else if (this.activeHeroSkinId === 'skin_zixiao' && this.heroStarWheel && this.heroSkinOrnaments.skin_zixiao?.visible) {
      this.heroStarWheel.rotation.z = elapsed * 0.72;
      this.heroStarWheel.position.y = 0.49 + Math.sin(elapsed * 2.1) * 0.018;
    } else if (this.activeHeroSkinId === 'skin_jinwu' && this.heroSunHalo && this.heroSkinOrnaments.skin_jinwu?.visible) {
      this.heroSunHalo.rotation.z = -elapsed * 0.52;
      this.heroSunHalo.position.y = 0.51 + Math.sin(elapsed * 2.0) * 0.018;
      for (let i = 0; i < this.heroSunFeathers.length; i++) {
        const f = this.heroSunFeathers[i];
        const s = 0.94 + Math.sin(elapsed * 3.8 + i * 0.8) * 0.08;
        f.scale.set(s, s, 0.24);
      }
    }
    if (this.heroRelicGroup?.visible) {
      const activeCount =
        this.heroRelicRarity === 'legendary'
          ? 4
          : this.heroRelicRarity === 'epic'
            ? 3
            : this.heroRelicRarity === 'rare'
              ? 2
              : 1;
      const radius = this.heroRelicRarity === 'common' ? 0.39 : this.heroRelicRarity === 'legendary' ? 0.55 : 0.49;
      const speed = this.heroRelicRarity === 'legendary' ? 1.55 : 1.2;
      const baseY = this.heroRelicRarity === 'common' ? 0.14 : 0.34;
      for (let i = 0; i < this.heroRelicOrbitals.length; i++) {
        const sat = this.heroRelicOrbitals[i];
        if (!sat.visible) continue;
        const ph = (i / Math.max(1, activeCount)) * Math.PI * 2 + elapsed * speed;
        sat.position.set(
          Math.cos(ph) * radius,
          baseY + Math.sin(ph * 1.8 + i) * 0.08,
          Math.sin(ph) * radius,
        );
        sat.rotation.y = -ph + Math.PI * 0.5;
        sat.rotation.z = Math.sin(elapsed * 2.4 + i) * 0.12;
      }
      if (this.heroRelicHalo?.visible) {
        this.heroRelicHalo.rotation.z = elapsed * 0.85;
      }
    }
  }

  applyPose(pose: PoseName, t: number, elapsed: number, dt: number, moveSpeed = 0): void {
    this.lastPoseArgs = { pose, t, elapsed, moveSpeed };

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 7.5);
      if (this.hitFlash > 0.01) {
        for (const m of this.flashMats) {
          m.emissive.setRGB(this.hitFlash * 0.62, this.hitFlash * 0.16, this.hitFlash * 0.14);
          m.emissiveIntensity = 0.85;
        }
      } else {
        this.hitFlash = 0;
        for (const base of this.flashMatBase) {
          base.mat.emissive.copy(base.emissive);
          base.mat.emissiveIntensity = base.intensity;
        }
      }
    }
    if (this.archetype === 'xiaoyao' && this.weaponTierFactor > 0.12) {
      this.updateWeaponShimmer(Math.sin(elapsed * 4.2));
    }

    // Fast path whenever ANY character/NPC/enemy/boss 19-bone GLB model is active and ready!
    const activeGlb = this.getActiveReadyGlb();
    if (activeGlb) {
      activeGlb.setHitFlash(this.hitFlash);
      activeGlb.applyGlbPose(pose, t, elapsed, dt, moveSpeed);
      if (this.activeGlbKey === 'xiaoyao' && this.gourdMesh && this.gourdHipMount) {
        if (pose === 'drink') {
          if (this.gourdMesh.parent !== activeGlb.leftHandSocket) {
            activeGlb.leftHandSocket.add(this.gourdMesh);
          }
          this.gourdMesh.visible = true;
          this.gourdMesh.position.set(-0.02, 0.03, 0.04);
          this.gourdMesh.rotation.set(-0.85, 0, -0.45);
        } else {
          if (this.gourdMesh.parent !== this.gourdHipMount) {
            this.gourdHipMount.add(this.gourdMesh);
            this.gourdMesh.position.set(0, 0, 0);
            this.gourdMesh.rotation.set(0, 0, 0);
          }
        }
      }
      if (this.archetype === 'xiaoyao') {
        this.updateHeroOrnamentsAnimation(elapsed);
        if (this.activeGlbKey === 'xiaoyao') {
          const taixuHalo = this.glbBackAccessories.skin_taixu_xian;
          if (taixuHalo?.visible) {
            taixuHalo.rotation.z = elapsed * 0.75;
          }
        }
      } else if (this.archetype === 'caster') {
        for (const orb of this.floatingOrbitals) {
          const ph = (orb.userData.orbitPhase as number) + elapsed * 1.65;
          orb.position.set(Math.cos(ph) * 0.76, 0.26 + Math.sin(ph * 2) * 0.09, Math.sin(ph) * 0.76);
          orb.rotation.y = -ph + Math.PI / 2;
        }
      }
      this.bodyGroup.updateMatrixWorld(true);
      return;
    }

    let pelX = 0;
    let pelY = -0.025 + Math.sin(elapsed * 2.3) * 0.014;
    let pelZ = 0;
    let tPitch = 0.04;
    let tYaw = -0.16;
    let tRoll = 0;
    let hYaw = 0.14;
    let hRoll = 0;
    // Poised Donghua swordsman combat stance (relaxed athletic arms, ZERO wide A-pose!)
    let rHand: [number, number, number] = [-0.29, 1.03 + Math.sin(elapsed * 2.3) * 0.015, 0.24];
    let lHand: [number, number, number] = [0.27, 1.14 - Math.sin(elapsed * 2.3) * 0.014, 0.28];
    let swordDir: [number, number, number] = [-0.30, 0.44, 0.84];
    let rFoot: [number, number, number] = [-0.16, 0, -0.09];
    let lFoot: [number, number, number] = [0.16, 0, 0.13];
    let drinking = false;

    const breathIdle = Math.sin(elapsed * 1.9);
    if (pose === 'idle') {
      if (this.activeDistinctHeroId === 'hero_linger') {
        // 赵灵儿 · 仙灵流仙优雅立姿（右手轻执天蛇灵杖立于身侧，左手广袖轻扬兰花指，莲步微收绝不穿裙！）
        pelX = 0.008;
        pelY = -0.014 + breathIdle * 0.010;
        tPitch = 0.010;
        tYaw = -0.10;
        tRoll = 0.022;
        hYaw = 0.10 + Math.sin(elapsed * 0.78) * 0.045;
        hRoll = -0.036;
        rHand = [-0.265, 1.03 + breathIdle * 0.010, 0.135];
        lHand = [0.215, 1.08 - breathIdle * 0.012, 0.205];
        swordDir = [-0.12, 0.98, 0.12];
        rFoot = [-0.088, 0, -0.025];
        lFoot = [0.092, 0, 0.035];
      } else if (this.activeDistinctHeroId === 'hero_yueru') {
        // 林月如 · 江南女侠飒爽持剑立姿（右手斜垂越女金蛇剑，左手轻扶鎏金腰带，顾盼生辉！）
        pelX = -0.010;
        pelY = -0.018 + breathIdle * 0.011;
        tPitch = 0.018;
        tYaw = -0.16;
        tRoll = -0.024;
        hYaw = 0.15 + Math.sin(elapsed * 0.82) * 0.050;
        hRoll = 0.030;
        rHand = [-0.252, 0.96 + breathIdle * 0.010, 0.105];
        lHand = [0.172, 0.96 - breathIdle * 0.009, 0.105];
        swordDir = [-0.48, -0.78, 0.40];
        rFoot = [-0.108, 0, -0.048];
        lFoot = [0.114, 0, 0.072];
      } else if (this.activeDistinctHeroId === 'hero_xuanying') {
        // 玄影 · 蜀山暗影剑客冷峻持刃立姿（青冥暗影剑斜指身侧后下方，挺拔峻冷！）
        pelY = -0.020 + breathIdle * 0.010;
        tPitch = 0.024;
        tYaw = -0.20;
        tRoll = -0.012;
        hYaw = 0.19 + Math.sin(elapsed * 0.72) * 0.040;
        hRoll = -0.016;
        rHand = [-0.268, 0.92 + breathIdle * 0.010, 0.085];
        lHand = [0.228, 0.89 - breathIdle * 0.009, 0.075];
        swordDir = [-0.40, -0.82, -0.40];
        rFoot = [-0.142, 0, -0.058];
        lFoot = [0.152, 0, 0.086];
      } else {
        // Natural heroic swordsman lobby/camp idle — relaxed poised arms closer to body!
        tPitch = 0.015;
        tYaw = -0.08;
        hYaw = 0.08 + Math.sin(elapsed * 0.85) * 0.055;
        rHand = [-0.26, 0.94 + breathIdle * 0.012, 0.12];
        lHand = [0.25, 0.99 - breathIdle * 0.012, 0.14];
        swordDir = [-0.20, -0.58, 0.78];
        rFoot = [-0.14, 0, -0.04];
        lFoot = [0.15, 0, 0.07];
      }
    } else if (pose === 'run') {
      const cyc = elapsed * (this.archetype === 'boss' ? 7.0 : 11.2);
      const stride = Math.sin(cyc);
      const liftR = Math.max(0, Math.cos(cyc)) * 0.2;
      const liftL = Math.max(0, -Math.cos(cyc)) * 0.2;
      const isLingerSkirt = this.activeDistinctHeroId === 'hero_linger';
      const strideScale = isLingerSkirt ? 0.62 : 1.0;
      pelY = -0.06 + Math.abs(Math.sin(cyc)) * 0.072;
      tPitch = isLingerSkirt ? 0.15 : 0.21;
      tYaw = stride * 0.16;
      tRoll = -stride * 0.045;
      hYaw = -tYaw * 0.7;
      rHand = [-0.36, 1.07 + stride * 0.08, -0.16 - stride * 0.12];
      lHand = [0.34, 1.13 - stride * 0.08, 0.22 + stride * 0.18];
      swordDir = isLingerSkirt ? [-0.18, 0.88, -0.44] : [-0.32, -0.22, -0.92];
      rFoot = [isLingerSkirt ? -0.10 : -0.18, liftR * strideScale, stride * 0.44 * strideScale];
      lFoot = [isLingerSkirt ? 0.10 : 0.18, liftL * strideScale, -stride * 0.44 * strideScale];
    } else if (pose === 'combo1' || pose === 'combo2' || pose === 'combo3' || pose === 'parryCounter') {
      const table =
        pose === 'combo1'
          ? COMBO1_FRAMES
          : pose === 'combo2'
            ? COMBO2_FRAMES
            : pose === 'combo3'
              ? COMBO3_FRAMES
              : COUNTER_FRAMES;
      const f = samplePoseFrames(table, t);
      [pelX, pelY, pelZ] = f.pelvisOffset;
      tPitch = f.torsoPitch;
      tYaw = f.torsoYaw;
      tRoll = f.torsoRoll;
      hYaw = f.headYaw;
      rHand = f.rHand;
      lHand = f.lHand;
      swordDir = f.swordDir;
      rFoot = f.rFoot;
      lFoot = f.lFoot;
    } else if (pose === 'block') {
      pelY = -0.1;
      tPitch = 0.14;
      tYaw = -0.35;
      hYaw = 0.32;
      rHand = [-0.18, 1.25, 0.36];
      lHand = [0.16, 1.31, 0.38];
      swordDir = [0.72, 0.66, 0.14];
      rFoot = [-0.24, 0, -0.22];
      lFoot = [0.24, 0, 0.26];
    } else if (pose === 'dodge') {
      pelY = -0.22;
      pelZ = 0.15;
      tPitch = 0.54;
      tYaw = -0.38;
      hYaw = 0.34;
      rHand = [-0.46, 1.01, -0.34];
      lHand = [0.36, 1.05, 0.38];
      swordDir = [-0.35, -0.1, -0.92];
      rFoot = [-0.22, 0.12, -0.38];
      lFoot = [0.22, 0.05, 0.34];
    } else if (pose === 'castQ') {
      const u = easeOutQuart(t);
      pelY = -0.08;
      tPitch = 0.15;
      tYaw = lerp(-0.55, 0.45, u);
      hYaw = -tYaw * 0.7;
      rHand = [lerp(-0.4, -0.12, u), 1.33, lerp(-0.1, 0.62, u)];
      lHand = [0.22, 1.35, 0.42];
      swordDir = [0.05, 0.15, 0.98];
      rFoot = [-0.22, 0, -0.22];
      lFoot = [0.24, 0, 0.3];
    } else if (pose === 'castE' || pose === 'castR') {
      const rise = clamp(t * 2.2, 0, 1);
      pelY = pose === 'castR' ? Math.sin(clamp(t, 0, 1) * Math.PI) * 0.32 : -0.04;
      tPitch = -0.14 * rise;
      tYaw = 0;
      rHand = [-0.14, lerp(1.17, 1.97, rise), 0.14];
      lHand = [0.24, lerp(1.13, 1.51, rise), 0.34];
      swordDir = [0.0, 0.98, 0.12];
      rFoot = [-0.22, pelY > 0.05 ? 0.16 : 0, -0.1];
      lFoot = [0.22, pelY > 0.05 ? 0.22 : 0, 0.14];
    } else if (pose === 'drink') {
      drinking = true;
      pelY = -0.02;
      tPitch = -0.16 * Math.sin(clamp(t, 0, 1) * Math.PI);
      tYaw = 0.12;
      rHand = [-0.36, 1.05, 0.14];
      lHand = [0.08, 1.59, 0.24];
      swordDir = [-0.3, -0.45, 0.84];
    } else if (pose === 'hit' || pose === 'stagger') {
      const sway = pose === 'stagger' ? Math.sin(elapsed * 8.5) * 0.14 : (1 - t) * 0.38;
      pelY = -0.1;
      pelZ = -0.14 * (1 - t);
      tPitch = -0.32 - sway * 0.5;
      tYaw = sway;
      rHand = [-0.46, 1.19, -0.08];
      lHand = [0.46, 1.21, 0.04];
      swordDir = [-0.7, 0.5, 0.35];
    } else if (pose === 'enemyWindup') {
      const u = clamp(t, 0, 1);
      pelY = -0.08 - u * 0.06;
      tPitch = 0.12 - u * 0.26;
      tYaw = -0.78 * u;
      hYaw = 0.65 * u;
      rHand = [-0.52, 1.27 + u * 0.62, -0.22 * u];
      lHand = [0.34, 1.21, 0.28];
      swordDir = [-0.4, 0.62, -0.65];
      rFoot = [-0.24, 0, -0.24];
      lFoot = [0.24, 0, 0.28];
    } else if (pose === 'enemySlash' || pose === 'bossSlam') {
      const u = easeOutQuart(t);
      pelY = pose === 'bossSlam' ? -0.22 * u : -0.1;
      pelZ = 0.24 * u;
      tPitch = lerp(-0.18, 0.44, u);
      tYaw = pose === 'bossSlam' ? 0.15 * u : lerp(-0.75, 0.78, u);
      hYaw = -tYaw * 0.65;
      rHand =
        pose === 'bossSlam'
          ? [-0.12, lerp(1.93, 0.69, u), lerp(-0.1, 0.74, u)]
          : [lerp(-0.54, 0.56, u), lerp(1.49, 1.03, u), lerp(-0.1, 0.54, u)];
      lHand = [0.36, 1.09, -0.14];
      swordDir =
        pose === 'bossSlam'
          ? [0.0, lerp(0.7, -0.58, u), lerp(-0.6, 0.82, u)]
          : [lerp(-0.7, 0.75, u), 0.1, 0.65];
      rFoot = [-0.25, 0, 0.34];
      lFoot = [0.25, 0, -0.22];
    } else if (pose === 'bossIntro') {
      const u = easeOutQuart(clamp(t, 0, 1));
      pelY = lerp(-0.44, 0.0, u);
      tPitch = lerp(0.55, -0.08, u);
      tYaw = lerp(-0.2, 0, u);
      rHand = [-0.36, lerp(0.81, 1.61, u), 0.35];
      lHand = [0.38, lerp(0.73, 1.31, u), 0.22];
      swordDir = [0.1, lerp(-0.85, 0.65, u), 0.5];
      rFoot = [-0.26, 0, -0.14];
      lFoot = [0.26, 0, 0.22];
    } else if (pose === 'mountHorse') {
      const gallop = moveSpeed > 0.4 ? Math.sin(elapsed * 8.5) * 0.04 : 0;
      pelY = -0.36 + gallop * 0.4;
      pelZ = -0.04;
      tPitch = moveSpeed > 0.4 ? 0.16 + gallop : 0.05;
      tYaw = 0;
      tRoll = 0;
      hYaw = Math.sin(elapsed * 1.1) * 0.05;
      rHand = [-0.36, 0.94, 0.14];
      lHand = [0.16, 0.96, 0.44];
      swordDir = [-0.24, -0.45, 0.85];
      rFoot = [-0.36, 0.02, 0.12];
      lFoot = [0.36, 0.02, 0.12];
    } else if (pose === 'mountSword') {
      const sway = Math.sin(elapsed * 2.8) * 0.025;
      pelY = -0.08;
      tPitch = moveSpeed > 0.4 ? 0.12 : 0.04;
      tYaw = -0.44;
      tRoll = sway * 0.5;
      hYaw = 0.44;
      lHand = [0.22, 1.32 + sway, 0.44];
      rHand = [-0.38, 1.12 - sway, -0.24];
      swordDir = [-0.42, 0.35, -0.84];
      rFoot = [-0.09, 0.02, -0.34];
      lFoot = [0.09, 0.02, 0.34];
    } else if (pose === 'showcaseFlourish') {
      const f = samplePoseFrames(SHOWCASE_FLOURISH_FRAMES, clamp(t, 0, 1));
      const settleBreath = clamp((t - 0.68) / 0.32, 0, 1);
      const breath = Math.sin(elapsed * 2.15) * settleBreath;
      pelX = f.pelvisOffset[0];
      pelY = f.pelvisOffset[1] + breath * 0.012;
      pelZ = f.pelvisOffset[2];
      tPitch = f.torsoPitch + breath * 0.012;
      tYaw = f.torsoYaw;
      tRoll = f.torsoRoll + Math.sin(elapsed * 1.3) * 0.01 * settleBreath;
      hYaw = f.headYaw + Math.sin(elapsed * 0.95) * 0.045 * settleBreath;
      rHand = [f.rHand[0], f.rHand[1] + breath * 0.015, f.rHand[2]];
      lHand = [f.lHand[0], f.lHand[1] - breath * 0.013, f.lHand[2]];
      swordDir = f.swordDir;
      rFoot = f.rFoot;
      lFoot = f.lFoot;

      if (this.activeDistinctHeroId === 'hero_linger') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.265, s), lerp(rHand[1], 1.03 + breath * 0.01, s), lerp(rHand[2], 0.135, s)];
        lHand = [lerp(lHand[0], 0.215, s), lerp(lHand[1], 1.08 - breath * 0.012, s), lerp(lHand[2], 0.205, s)];
        swordDir = [lerp(swordDir[0], -0.12, s), lerp(swordDir[1], 0.98, s), lerp(swordDir[2], 0.12, s)];
        rFoot = [-0.088, 0, -0.025];
        lFoot = [0.092, 0, 0.035];
        hRoll = -0.036 * s;
      } else if (this.activeDistinctHeroId === 'hero_yueru') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.245, s), lerp(rHand[1], 0.90 + breath * 0.01, s), lerp(rHand[2], 0.085, s)];
        lHand = [lerp(lHand[0], 0.175, s), lerp(lHand[1], 0.97 - breath * 0.009, s), lerp(lHand[2], 0.115, s)];
        swordDir = [lerp(swordDir[0], -0.44, s), lerp(swordDir[1], -0.83, s), lerp(swordDir[2], 0.34, s)];
        rFoot = [-0.108, 0, -0.048];
        lFoot = [0.114, 0, 0.072];
        hRoll = 0.030 * s;
      } else if (this.activeDistinctHeroId === 'hero_xuanying') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.265, s), lerp(rHand[1], 0.88 + breath * 0.01, s), lerp(rHand[2], 0.075, s)];
        lHand = [lerp(lHand[0], 0.205, s), lerp(lHand[1], 0.96 - breath * 0.009, s), lerp(lHand[2], 0.135, s)];
        swordDir = [lerp(swordDir[0], -0.36, s), lerp(swordDir[1], -0.84, s), lerp(swordDir[2], -0.40, s)];
      }
    } else if (pose === 'dead') {
      const u = easeOutQuart(clamp(t, 0, 1));
      pelY = lerp(-0.08, -0.82, u);
      tPitch = lerp(0.1, -1.42, u);
      rHand = [-0.45, lerp(1.07, 0.22, u), 0.1];
      lHand = [0.45, lerp(1.07, 0.2, u), 0.1];
      swordDir = [-0.8, -0.2, 0.4];
      rFoot = [-0.2, 0, 0.2];
      lFoot = [0.2, 0, 0.24];
    }

    const hoverY = this.archetype === 'caster' && pose !== 'dead' ? 0.32 + Math.sin(elapsed * 2.9) * 0.09 : 0;

    this.pelvis.position.set(pelX, this.hipY + pelY + hoverY, pelZ);
    this.torso.rotation.set(tPitch, tYaw, tRoll);
    this.torsoRig.chestBone.rotation.set(tPitch, tYaw, tRoll);
    this.head.rotation.y = hYaw;
    this.head.rotation.z = hRoll;

    const useFemale = this.activeFemaleLimbs && Boolean(this.femRArmRig);
    const activeRArm = useFemale ? this.femRArmRig! : this.rArmRig;
    const activeLArm = useFemale ? this.femLArmRig! : this.lArmRig;
    const activeRLeg = useFemale ? this.femRLegRig! : this.rLegRig;
    const activeLLeg = useFemale ? this.femLLegRig! : this.lLegRig;
    const activeRHand = useFemale ? this.femRHandGroup! : this.rHandGroup;
    const activeLHand = useFemale ? this.femLHandGroup! : this.lHandGroup;
    const activeRFoot = useFemale ? this.femRFootMesh! : this.rFootMesh;
    const activeLFoot = useFemale ? this.femLFootMesh! : this.lFootMesh;
    const activeHipX = useFemale ? 0.094 : this.hipX;

    // Exact 3D shoulder socket anchors derived directly from pitched/yawed/rolled torso (arms NEVER detach!)
    this._rShoulder
      .copy(this._shoulderLocalR)
      .applyEuler(this.torso.rotation)
      .add(this.torso.position)
      .add(this.pelvis.position);
    this._lShoulder
      .copy(this._shoulderLocalL)
      .applyEuler(this.torso.rotation)
      .add(this.torso.position)
      .add(this.pelvis.position);
    this._rHip.set(pelX - activeHipX, this.hipY + pelY + hoverY - 0.04, pelZ);
    this._lHip.set(pelX + activeHipX, this.hipY + pelY + hoverY - 0.04, pelZ);

    // Right arm IK -> Continuous Seamless SkinnedMesh Bones
    this._rTarget.set(rHand[0], rHand[1] + hoverY, rHand[2]);
    this._rPole.set(this._rShoulder.x - (useFemale ? 0.28 : 0.35), this._rShoulder.y - 0.25, this._rShoulder.z - 0.42);
    solveTwoBoneIK(
      this._rShoulder,
      this._rTarget,
      this._rPole,
      this.upperArmLen,
      this.foreArmLen,
      this._mid,
      this._end,
    );
    solveContinuousLimbBones(
      activeRArm,
      this._rShoulder,
      this._mid,
      this._end,
      this._rPole,
      false,
      this._lowerQuat,
    );
    activeRHand.position.copy(this._end);
    activeRHand.quaternion.copy(this._lowerQuat);

    if (this.weaponDrawn || this.isDistinctHeroShowcaseWeaponInHand()) {
      this.weaponHandMount.position.copy(this._end);
      this._dir.set(swordDir[0], swordDir[1], swordDir[2]).normalize();
      this.weaponHandMount.quaternion.setFromUnitVectors(this._upY, this._dir);
    }

    // Left arm IK -> Continuous Seamless SkinnedMesh Bones
    this._lTarget.set(lHand[0], lHand[1] + hoverY, lHand[2]);
    this._lPole.set(this._lShoulder.x + (useFemale ? 0.28 : 0.35), this._lShoulder.y - 0.25, this._lShoulder.z - 0.38);
    solveTwoBoneIK(
      this._lShoulder,
      this._lTarget,
      this._lPole,
      this.upperArmLen,
      this.foreArmLen,
      this._mid,
      this._end,
    );
    solveContinuousLimbBones(
      activeLArm,
      this._lShoulder,
      this._mid,
      this._end,
      this._lPole,
      false,
      this._lowerQuat,
    );
    activeLHand.position.copy(this._end);
    activeLHand.quaternion.copy(this._lowerQuat);

    if (this.gourdMesh && this.gourdHipMount) {
      if (drinking) {
        if (this.gourdMesh.parent !== this.bodyGroup) this.bodyGroup.add(this.gourdMesh);
        this.gourdMesh.position.copy(this._end).add(new THREE.Vector3(-0.04, 0.04, 0.05));
        this.gourdMesh.rotation.set(-0.9, 0, -0.5);
      } else if (this.gourdMesh.parent !== this.gourdHipMount) {
        this.gourdHipMount.add(this.gourdMesh);
        this.gourdMesh.position.set(0, 0, 0);
        this.gourdMesh.rotation.set(0, 0, 0);
      }
    }

    // Right & Left Leg IK -> Continuous Seamless SkinnedMesh Bones
    // Soft knee forward pole on Zhao Linger guarantees knees NEVER pierce her flowing 流仙裙!
    const kneePoleZ = this.activeDistinctHeroId === 'hero_linger' ? 0.30 : 0.56;
    this._rTarget.set(rFoot[0], rFoot[1] + 0.045 + hoverY * 0.85, rFoot[2]);
    this._rPole.set(this._rHip.x - (useFemale ? 0.03 : 0.06), this._rHip.y - 0.22, this._rHip.z + kneePoleZ);
    solveTwoBoneIK(
      this._rHip,
      this._rTarget,
      this._rPole,
      this.thighLen,
      this.shinLen,
      this._mid,
      this._end,
    );
    solveContinuousLimbBones(activeRLeg, this._rHip, this._mid, this._end, this._rPole, true);
    activeRFoot.position.set(this._end.x, Math.max(0.028, this._end.y - 0.014), this._end.z + 0.016);

    this._lTarget.set(lFoot[0], lFoot[1] + 0.045 + hoverY * 0.85, lFoot[2]);
    this._lPole.set(this._lHip.x + (useFemale ? 0.03 : 0.06), this._lHip.y - 0.22, this._lHip.z + kneePoleZ);
    solveTwoBoneIK(
      this._lHip,
      this._lTarget,
      this._lPole,
      this.thighLen,
      this.shinLen,
      this._mid,
      this._end,
    );
    solveContinuousLimbBones(activeLLeg, this._lHip, this._mid, this._end, this._lPole, true);
    activeLFoot.position.set(this._end.x, Math.max(0.028, this._end.y - 0.014), this._end.z + 0.016);

    // Live Natural Anime Eye Blinking for both default hero & distinct prototypes!
    let eyeScaleY = 1.0;
    if (pose === 'dead') {
      eyeScaleY = 0.08;
    } else if (pose === 'hit' || pose === 'stagger') {
      eyeScaleY = 0.42;
    } else {
      const blinkCycle = elapsed % 4.1;
      if (blinkCycle > 3.94 && blinkCycle < 4.09) {
        const bp = (blinkCycle - 3.94) / 0.15;
        const closed = Math.sin(bp * Math.PI);
        eyeScaleY = Math.max(0.08, 1.0 - closed * 0.92);
      }
    }
    if (this.heroEyeGroupL && this.heroEyeGroupR) {
      this.heroEyeGroupL.scale.y = eyeScaleY;
      this.heroEyeGroupR.scale.y = eyeScaleY;
    }
    if (this.activeDistinctHeroId) {
      const protoBlink = this.distinctPrototypes[this.activeDistinctHeroId];
      if (protoBlink?.eyeGroupL && protoBlink?.eyeGroupR) {
        protoBlink.eyeGroupL.scale.y = eyeScaleY;
        protoBlink.eyeGroupR.scale.y = eyeScaleY;
      }
    }

    // Secondary Cloth Motion: natural gravity-draped twin silk ribbons hanging downward behind shoulders (never flipping above head!)
    this.ribbonPhase += dt * (3.2 + moveSpeed * 1.15);
    const flourishWind = pose === 'showcaseFlourish' ? Math.sin(clamp(t, 0, 1) * Math.PI) * 0.18 : 0;
    const windTrail = clamp(moveSpeed * 0.075 + flourishWind, 0, 0.52);
    for (let c = 0; c < this.ribbonSegs.length; c++) {
      const sideSign = c === 0 ? -1 : 1;
      const chain = this.ribbonSegs[c];
      for (let i = 0; i < chain.length; i++) {
        const wave = Math.sin(this.ribbonPhase - i * 0.82 + c * 1.15);
        if (i === 0) {
          // Gentle positive X tilt keeps downward -Y ribbons draped cleanly behind shoulders & back
          chain[i].rotation.x = 0.18 + windTrail * 0.42 + wave * 0.03;
          chain[i].rotation.z = sideSign * (0.09 + windTrail * 0.04) + wave * 0.025;
          chain[i].rotation.y = sideSign * 0.10 + wave * 0.04;
        } else {
          chain[i].rotation.x = 0.03 + windTrail * 0.10 + wave * (0.045 + i * 0.015);
          chain[i].rotation.z = wave * (0.035 + i * 0.014);
          chain[i].rotation.y = wave * (0.045 + i * 0.018);
        }
      }
    }

    if (this.heroPonytailGroup) {
      const tailWave = Math.sin(this.ribbonPhase * 0.78);
      this.heroPonytailGroup.rotation.x = 0.06 + windTrail * 0.34 + tailWave * 0.04;
      this.heroPonytailGroup.rotation.z = Math.sin(this.ribbonPhase * 0.55) * (0.04 + windTrail * 0.06);
    }

    const flapLift = clamp(moveSpeed * 0.055 + flourishWind * 0.25, 0, 0.36);
    if (this.skirtPanels.length === 4) {
      // Front coat flares gently forward (-X); back outer brocade coat (Ry=PI) flares gently backward (+X) outside inner cape!
      this.skirtPanels[0].rotation.x = -0.04 - flapLift * 0.28;
      this.skirtPanels[1].rotation.x = 0.065 + flapLift * 0.72 + Math.sin(elapsed * 2.1) * 0.02;
    }
    if (this.capeMesh) {
      const isHeroInnerCape = this.archetype === 'xiaoyao' || this.archetype === 'ally';
      this.capeMesh.rotation.x =
        (isHeroInnerCape ? 0.032 : 0.08) + flapLift * (isHeroInnerCape ? 0.64 : 0.78) + Math.sin(elapsed * 2.4) * 0.03;
    }

    if (this.archetype === 'xiaoyao') {
      this.updateHeroOrnamentsAnimation(elapsed);
    } else if (this.archetype === 'caster') {
      for (const orb of this.floatingOrbitals) {
        const ph = (orb.userData.orbitPhase as number) + elapsed * 1.65;
        orb.position.set(Math.cos(ph) * 0.76, 0.26 + Math.sin(ph * 2) * 0.09, Math.sin(ph) * 0.76);
        orb.rotation.y = -ph + Math.PI / 2;
      }
    } else if (this.archetype === 'boss') {
      const amp = this.phase2Active ? 0.075 : 0.038;
      const spd = this.phase2Active ? 3.2 : 1.7;
      for (const sw of this.floatingOrbitals) {
        const baseY = (sw.userData.baseY as number) ?? 0.78;
        const ph = (sw.userData.phase as number) ?? 0;
        sw.position.y = baseY + Math.sin(elapsed * spd + ph) * amp;
      }
      if (this.bossWheelMesh) {
        this.bossWheelMesh.rotation.z = elapsed * (this.phase2Active ? 2.2 : 1.15);
      }
      for (const blade of this.bossWingBlades) {
        const baseY = (blade.userData.baseY as number) ?? 0.4;
        const ph = (blade.userData.phase as number) ?? 0;
        blade.position.y = baseY + Math.sin(elapsed * 3.4 + ph) * 0.055;
      }
    }

    if (this.activeDistinctHeroId) {
      const proto = this.distinctPrototypes[this.activeDistinctHeroId];
      if (proto) {
        const swayAmp = 0.06 + clamp(moveSpeed * 0.025, 0, 0.14);
        proto.animatedRibbons.forEach((r, idx) => {
          r.rotation.z = Math.sin(elapsed * 2.6 + idx * 1.3) * swayAmp;
          r.rotation.x = Math.cos(elapsed * 2.1 + idx) * (swayAmp * 0.65);
        });
      }
    }

    this.bodyGroup.updateMatrixWorld(true);
  }
}
