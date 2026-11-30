import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HeroSkinVisual } from '../game/EquipmentData';
import { clamp, damp, easeOutQuart, lerp, smoothstep, solveTwoBoneIK } from '../utils/math';
import { applyHumanSkinSss, applySilhouetteRim, type SilhouetteRimHandle } from './HumanSculpt';
import { VroidBlinkExpressionDriver } from './VrmHeroRig';
import type { PoseName } from './CharacterRig';
import shanwenUrl from '../assets/shanwen-armor.jpg';
import ironArmorUrl from '../assets/iron-armor.jpg';
import hanfuBrocadeUrl from '../assets/hanfu-brocade.jpg';

export type GlbBodyBuild =
  | 'hero_male'
  | 'hero_female'
  | 'elder_master'
  | 'armored_vanguard'
  | 'heavy_general'
  | 'sovereign_boss';

export type GlbPoseProfile =
  | 'default'
  | 'linger'
  | 'yueru'
  | 'xuanying'
  | 'jiujianxian'
  | 'enemy'
  | 'boss';

export interface HeroGlbRigOptions {
  modelUrl?: string;
  prototypeId?: string;
  nativeTextures?: boolean;
  targetHeight?: number;
  flowingSkirt?: boolean;
  rimHex?: string;
  rimStrength?: number;
  emissiveLiftHex?: string;
  emissiveLift?: number;
  poseProfile?: GlbPoseProfile;
}

export type VroidMaterialRole =
  | 'face'
  | 'mouth'
  | 'mask'
  | 'eye_white'
  | 'eye_iris'
  | 'eye_highlight'
  | 'eyelash'
  | 'hair'
  | null;

function classifyVroidRole(matName: string, partName: string): VroidMaterialRole {
  const k = `${matName} ${partName}`.toLowerCase();
  if (!k.includes('vroid_')) return null;
  if (k.includes('vroid_mask')) return 'mask';
  if (k.includes('vroid_mouth')) return 'mouth';
  if (k.includes('vroid_eyehighlight') || k.includes('vroid_eye_highlight')) return 'eye_highlight';
  if (k.includes('vroid_eyewhite') || k.includes('vroid_eye_white')) return 'eye_white';
  if (k.includes('vroid_eyeiris') || k.includes('vroid_eye_iris')) return 'eye_iris';
  if (
    k.includes('vroid_eyelash') ||
    k.includes('vroid_eyebrow') ||
    k.includes('vroid_eyeline') ||
    k.includes('vroid_eye_line')
  ) {
    return 'eyelash';
  }
  if (k.includes('vroid_hair')) return 'hair';
  if (k.includes('vroid_face') || k.includes('vroid_skin')) return 'face';
  return 'face';
}

/**
 * Applies a 4x4 transform cleanly to base geometry AND all glTF morph targets (`position` & `normal`).
 * Three.js `BufferGeometry.applyMatrix4()` does NOT transform `morphAttributes`, which would mis-scale
 * or rotate 3D eyelid blink deltas whenever a GLB node transform or height-normalization matrix is applied!
 */
function applyMatrix4ToGeometryAndMorphs(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
  geo.applyMatrix4(matrix);
  const posMorphs = geo.morphAttributes?.position;
  if (posMorphs && posMorphs.length > 0) {
    const linear3 = new THREE.Matrix3().setFromMatrix4(matrix);
    const v = new THREE.Vector3();
    const isRelative = geo.morphTargetsRelative !== false;
    for (let m = 0; m < posMorphs.length; m++) {
      const attr = posMorphs[m];
      for (let i = 0; i < attr.count; i++) {
        v.fromBufferAttribute(attr, i);
        if (isRelative) {
          v.applyMatrix3(linear3);
        } else {
          v.applyMatrix4(matrix);
        }
        attr.setXYZ(i, v.x, v.y, v.z);
      }
      attr.needsUpdate = true;
    }
  }
  const nrmMorphs = geo.morphAttributes?.normal;
  if (nrmMorphs && nrmMorphs.length > 0) {
    const nrmMat = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    for (let m = 0; m < nrmMorphs.length; m++) {
      const attr = nrmMorphs[m];
      for (let i = 0; i < attr.count; i++) {
        v.fromBufferAttribute(attr, i).applyMatrix3(nrmMat);
        if (!geo.morphTargetsRelative && v.lengthSq() > 1e-8) v.normalize();
        attr.setXYZ(i, v.x, v.y, v.z);
      }
      attr.needsUpdate = true;
    }
  }
}

export interface HeroGlbStats {
  loaded: boolean;
  failed: boolean;
  triangles: number;
  skinned: boolean;
  boneCount: number;
  bodyBuild?: GlbBodyBuild;
  skinId?: string;
  prototypeId?: string;
  modelUrl?: string;
  vroidParts?: number;
  morphTargets?: number;
}

export const HERO_BONE_NAMES = [
  'Hips',          // 0
  'Spine',         // 1
  'Chest',         // 2
  'Neck',          // 3
  'Head',          // 4
  'LeftShoulder',  // 5
  'LeftUpperArm',  // 6
  'LeftForearm',   // 7
  'LeftHand',      // 8
  'RightShoulder', // 9
  'RightUpperArm', // 10
  'RightForearm',  // 11
  'RightHand',     // 12
  'LeftThigh',     // 13
  'LeftShin',      // 14
  'LeftFoot',      // 15
  'RightThigh',    // 16
  'RightShin',     // 17
  'RightFoot',     // 18
] as const;

export type HeroBoneName = (typeof HERO_BONE_NAMES)[number];

const BONE_INDEX: Record<HeroBoneName, number> = {
  Hips: 0,
  Spine: 1,
  Chest: 2,
  Neck: 3,
  Head: 4,
  LeftShoulder: 5,
  LeftUpperArm: 6,
  LeftForearm: 7,
  LeftHand: 8,
  RightShoulder: 9,
  RightUpperArm: 10,
  RightForearm: 11,
  RightHand: 12,
  LeftThigh: 13,
  LeftShin: 14,
  LeftFoot: 15,
  RightThigh: 16,
  RightShin: 17,
  RightFoot: 18,
};

const BONE_PARENT: Record<HeroBoneName, HeroBoneName | null> = {
  Hips: null,
  Spine: 'Hips',
  Chest: 'Spine',
  Neck: 'Chest',
  Head: 'Neck',
  LeftShoulder: 'Chest',
  LeftUpperArm: 'LeftShoulder',
  LeftForearm: 'LeftUpperArm',
  LeftHand: 'LeftForearm',
  RightShoulder: 'Chest',
  RightUpperArm: 'RightShoulder',
  RightForearm: 'RightUpperArm',
  RightHand: 'RightForearm',
  LeftThigh: 'Hips',
  LeftShin: 'LeftThigh',
  LeftFoot: 'LeftShin',
  RightThigh: 'Hips',
  RightShin: 'RightThigh',
  RightFoot: 'RightShin',
};

/**
 * Calibrated anatomical landmarks in normalized GLB model space:
 * - Feet grounded at y = 0, total height = 1.82m
 * - Facing +Z, +Y up, character Left = +X, character Right = -X
 * (Will be refined automatically from mesh bounds and calibrated to @glb-generator measurements.)
 */
export interface HeroGlbLandmarks {
  targetHeight: number;
  hipsY: number;
  spineY: number;
  chestY: number;
  neckY: number;
  headY: number;
  headZ: number;
  headTopY: number;
  crotchY: number;
  kneeY: number;
  ankleY: number;
  shoulderCollarX: number;
  shoulderJointX: number;
  shoulderY: number;
  elbowX: number;
  elbowY: number;
  elbowZ: number;
  wristX: number;
  wristY: number;
  wristZ: number;
  hipX: number;
  kneeX: number;
  kneeZ: number;
  ankleX: number;
  ankleZ: number;
  torsoHalfWidthChest: number;
  torsoHalfWidthWaist: number;
  torsoHalfWidthHip: number;
  headCrownOffset: [number, number, number];
  backSocketOffset: [number, number, number];
  rightHandPalmOffset: [number, number, number];
  leftHandPalmOffset: [number, number, number];
}

// Calibrated directly to measured landmarks of public/models/lixiaoyao.glb (height 1.82m, facing +Z, +X=Left, -X=Right)
export const DEFAULT_HERO_GLB_LANDMARKS: HeroGlbLandmarks = {
  targetHeight: 1.82,
  hipsY: 0.96,
  spineY: 1.10,
  chestY: 1.28,
  neckY: 1.49,
  headY: 1.56,
  headZ: 0.01,
  headTopY: 1.82,
  crotchY: 0.80,
  kneeY: 0.48,
  ankleY: 0.10,
  shoulderCollarX: 0.085,
  shoulderJointX: 0.19,
  shoulderY: 1.37,
  elbowX: 0.33,
  elbowY: 1.14,
  elbowZ: -0.020,
  wristX: 0.45,
  wristY: 0.95,
  wristZ: 0.055,
  hipX: 0.133,
  kneeX: 0.147,
  kneeZ: -0.023,
  ankleX: 0.163,
  ankleZ: -0.020,
  torsoHalfWidthChest: 0.165,
  torsoHalfWidthWaist: 0.145,
  torsoHalfWidthHip: 0.195,
  headCrownOffset: [0, 0.195, -0.050],
  backSocketOffset: [0, 0.06, -0.180],
  rightHandPalmOffset: [-0.036, -0.052, 0.008],
  leftHandPalmOffset: [0.036, -0.052, 0.008],
};

function buildBaseLandmarksForBuild(targetHeight: number, bodyBuild: GlbBodyBuild): HeroGlbLandmarks {
  const h = targetHeight / 1.82;
  let wScale = 1.0;
  let waistMul = 1.0;
  let hipMul = 1.0;
  let armSpanMul = 1.0;

  if (bodyBuild === 'hero_female') {
    wScale = 0.85;
    waistMul = 0.80;
    hipMul = 0.88;
    armSpanMul = 0.90;
  } else if (bodyBuild === 'sovereign_boss') {
    wScale = 1.15;
    waistMul = 1.12;
    hipMul = 1.08;
    armSpanMul = 1.06;
  } else if (bodyBuild === 'heavy_general') {
    wScale = 1.10;
    waistMul = 1.08;
    hipMul = 1.05;
    armSpanMul = 1.04;
  } else if (bodyBuild === 'armored_vanguard') {
    wScale = 1.05;
    waistMul = 1.04;
    hipMul = 1.02;
    armSpanMul = 1.02;
  } else if (bodyBuild === 'elder_master') {
    wScale = 1.0;
    waistMul = 1.02;
    hipMul = 1.04;
    armSpanMul = 1.02;
  }

  const d = DEFAULT_HERO_GLB_LANDMARKS;
  const xS = h * wScale;
  const aS = h * armSpanMul;
  return {
    targetHeight,
    hipsY: d.hipsY * h,
    spineY: d.spineY * h,
    chestY: d.chestY * h,
    neckY: d.neckY * h,
    headY: d.headY * h,
    headZ: d.headZ * h,
    headTopY: targetHeight,
    crotchY: d.crotchY * h,
    kneeY: d.kneeY * h,
    ankleY: d.ankleY * h,
    shoulderCollarX: d.shoulderCollarX * xS,
    shoulderJointX: d.shoulderJointX * xS,
    shoulderY: d.shoulderY * h,
    elbowX: d.elbowX * aS,
    elbowY: d.elbowY * h,
    elbowZ: d.elbowZ * h,
    wristX: d.wristX * aS,
    wristY: d.wristY * h,
    wristZ: d.wristZ * h,
    hipX: d.hipX * h * hipMul,
    kneeX: d.kneeX * h * hipMul,
    kneeZ: d.kneeZ * h,
    ankleX: d.ankleX * h * hipMul,
    ankleZ: d.ankleZ * h,
    torsoHalfWidthChest: d.torsoHalfWidthChest * xS,
    torsoHalfWidthWaist: d.torsoHalfWidthWaist * h * waistMul,
    torsoHalfWidthHip: d.torsoHalfWidthHip * h * hipMul,
    headCrownOffset: [d.headCrownOffset[0] * h, d.headCrownOffset[1] * h, d.headCrownOffset[2] * h],
    backSocketOffset: [d.backSocketOffset[0] * h, d.backSocketOffset[1] * h, d.backSocketOffset[2] * h],
    rightHandPalmOffset: [-0.022 * h, -0.026 * h, 0.014 * h],
    leftHandPalmOffset: [0.022 * h, -0.026 * h, 0.014 * h],
  };
}

function buildRestPositions(lm: HeroGlbLandmarks): Record<HeroBoneName, THREE.Vector3> {
  const h = lm.targetHeight / 1.82;
  return {
    Hips: new THREE.Vector3(0, lm.hipsY, 0),
    Spine: new THREE.Vector3(0, lm.spineY, 0.004 * h),
    Chest: new THREE.Vector3(0, lm.chestY, 0.006 * h),
    Neck: new THREE.Vector3(0, lm.neckY, 0.002 * h),
    Head: new THREE.Vector3(0, lm.headY, lm.headZ),
    LeftShoulder: new THREE.Vector3(lm.shoulderCollarX, lm.shoulderY + 0.018 * h, -0.004 * h),
    LeftUpperArm: new THREE.Vector3(lm.shoulderJointX, lm.shoulderY, -0.008 * h),
    LeftForearm: new THREE.Vector3(lm.elbowX, lm.elbowY, lm.elbowZ),
    LeftHand: new THREE.Vector3(lm.wristX, lm.wristY, lm.wristZ),
    RightShoulder: new THREE.Vector3(-lm.shoulderCollarX, lm.shoulderY + 0.018 * h, -0.004 * h),
    RightUpperArm: new THREE.Vector3(-lm.shoulderJointX, lm.shoulderY, -0.008 * h),
    RightForearm: new THREE.Vector3(-lm.elbowX, lm.elbowY, lm.elbowZ),
    RightHand: new THREE.Vector3(-lm.wristX, lm.wristY, lm.wristZ),
    LeftThigh: new THREE.Vector3(lm.hipX, lm.hipsY - 0.06 * h, -0.008 * h),
    LeftShin: new THREE.Vector3(lm.kneeX, lm.kneeY, lm.kneeZ),
    LeftFoot: new THREE.Vector3(lm.ankleX, lm.ankleY, lm.ankleZ),
    RightThigh: new THREE.Vector3(-lm.hipX, lm.hipsY - 0.06 * h, -0.008 * h),
    RightShin: new THREE.Vector3(-lm.kneeX, lm.kneeY, lm.kneeZ),
    RightFoot: new THREE.Vector3(-lm.ankleX, lm.ankleY, lm.ankleZ),
  };
}

interface GlbPoseFrame {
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

const COMBO1_FRAMES: GlbPoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.18, 0, -0.14], lFoot: [0.18, 0, 0.18] },
  { t: 0.24, pelvisOffset: [0.02, -0.1, -0.05], torsoPitch: 0.14, torsoYaw: -0.68, torsoRoll: -0.08, headYaw: 0.55, rHand: [-0.56, 0.84, -0.24], lHand: [0.24, 1.19, 0.35], swordDir: [-0.85, -0.35, -0.4], rFoot: [-0.22, 0, -0.22], lFoot: [0.22, 0, 0.24] },
  { t: 0.36, pelvisOffset: [0.02, -0.11, -0.04], torsoPitch: 0.15, torsoYaw: -0.74, torsoRoll: -0.09, headYaw: 0.62, rHand: [-0.58, 0.80, -0.28], lHand: [0.22, 1.2, 0.36], swordDir: [-0.88, -0.4, -0.32], rFoot: [-0.22, 0, -0.22], lFoot: [0.22, 0, 0.24] },
  { t: 0.58, pelvisOffset: [-0.03, -0.06, 0.14], torsoPitch: 0.18, torsoYaw: 0.64, torsoRoll: 0.09, headYaw: -0.48, rHand: [0.42, 1.43, 0.52], lHand: [0.4, 1.05, -0.18], swordDir: [0.52, 0.62, 0.62], rFoot: [-0.20, 0, 0.30], lFoot: [0.20, 0, -0.18], curve: 'quart' },
  { t: 0.74, pelvisOffset: [-0.04, -0.05, 0.16], torsoPitch: 0.14, torsoYaw: 0.76, torsoRoll: 0.11, headYaw: -0.58, rHand: [0.50, 1.48, 0.42], lHand: [0.42, 1.01, -0.24], swordDir: [0.68, 0.58, 0.44], rFoot: [-0.20, 0, 0.30], lFoot: [0.20, 0, -0.18] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.18, 0, -0.14], lFoot: [0.18, 0, 0.18] },
];

const COMBO2_FRAMES: GlbPoseFrame[] = [
  { t: 0.0, pelvisOffset: [-0.02, -0.05, 0.08], torsoPitch: 0.12, torsoYaw: 0.62, torsoRoll: 0.06, headYaw: -0.45, rHand: [0.46, 1.39, 0.42], lHand: [0.4, 1.05, -0.18], swordDir: [0.6, 0.45, 0.6], rFoot: [-0.20, 0, 0.24], lFoot: [0.20, 0, -0.16] },
  { t: 0.26, pelvisOffset: [-0.04, -0.12, 0.02], torsoPitch: 0.16, torsoYaw: 0.82, torsoRoll: 0.1, headYaw: -0.62, rHand: [0.54, 1.23, 0.16], lHand: [0.44, 1.13, -0.12], swordDir: [0.85, 0.15, -0.2], rFoot: [-0.22, 0, 0.25], lFoot: [0.24, 0, -0.2] },
  { t: 0.38, pelvisOffset: [-0.04, -0.13, 0.02], torsoPitch: 0.17, torsoYaw: 0.88, torsoRoll: 0.11, headYaw: -0.68, rHand: [0.56, 1.21, 0.12], lHand: [0.46, 1.13, -0.1], swordDir: [0.88, 0.1, -0.28], rFoot: [-0.22, 0, 0.25], lFoot: [0.24, 0, -0.2] },
  { t: 0.6, pelvisOffset: [0.05, -0.08, 0.14], torsoPitch: 0.18, torsoYaw: -0.78, torsoRoll: -0.1, headYaw: 0.62, rHand: [-0.54, 1.11, 0.38], lHand: [0.26, 1.21, 0.34], swordDir: [-0.88, 0.06, 0.45], rFoot: [-0.22, 0, -0.22], lFoot: [0.22, 0, 0.30], curve: 'quart' },
  { t: 0.76, pelvisOffset: [0.06, -0.07, 0.14], torsoPitch: 0.15, torsoYaw: -0.88, torsoRoll: -0.12, headYaw: 0.72, rHand: [-0.60, 1.07, 0.22], lHand: [0.24, 1.19, 0.36], swordDir: [-0.92, -0.04, 0.22], rFoot: [-0.22, 0, -0.22], lFoot: [0.22, 0, 0.30] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.18, 0, -0.14], lFoot: [0.18, 0, 0.18] },
];

const COMBO3_FRAMES: GlbPoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.06, 0], torsoPitch: 0.1, torsoYaw: -0.3, torsoRoll: 0, headYaw: 0.22, rHand: [-0.36, 1.13, 0.22], lHand: [0.37, 1.13, 0.3], swordDir: [-0.35, 0.45, 0.8], rFoot: [-0.18, 0, -0.16], lFoot: [0.18, 0, 0.2] },
  { t: 0.28, pelvisOffset: [0, 0.34, 0.06], torsoPitch: -0.22, torsoYaw: -0.15, torsoRoll: 0, headYaw: 0.12, rHand: [-0.14, 1.92, -0.10], lHand: [0.16, 1.88, -0.06], swordDir: [0.0, 0.65, -0.75], rFoot: [-0.20, 0.34, -0.18], lFoot: [0.20, 0.28, 0.18] },
  { t: 0.42, pelvisOffset: [0, 0.42, 0.1], torsoPitch: -0.26, torsoYaw: -0.1, torsoRoll: 0, headYaw: 0.08, rHand: [-0.1, 2.00, -0.14], lHand: [0.12, 1.96, -0.08], swordDir: [0.0, 0.72, -0.68], rFoot: [-0.20, 0.40, -0.15], lFoot: [0.20, 0.34, 0.2] },
  { t: 0.6, pelvisOffset: [0, -0.18, 0.26], torsoPitch: 0.42, torsoYaw: 0.26, torsoRoll: 0.06, headYaw: -0.2, rHand: [-0.12, 0.72, 0.66], lHand: [0.4, 1.13, -0.2], swordDir: [0.05, -0.58, 0.82], rFoot: [-0.22, 0, 0.34], lFoot: [0.22, 0, -0.24], curve: 'quart' },
  { t: 0.78, pelvisOffset: [0, -0.16, 0.26], torsoPitch: 0.36, torsoYaw: 0.32, torsoRoll: 0.06, headYaw: -0.24, rHand: [-0.08, 0.68, 0.64], lHand: [0.42, 1.09, -0.24], swordDir: [0.08, -0.66, 0.75], rFoot: [-0.22, 0, 0.34], lFoot: [0.22, 0, -0.24] },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.18, 0, -0.14], lFoot: [0.18, 0, 0.18] },
];

const COUNTER_FRAMES: GlbPoseFrame[] = [
  { t: 0.0, pelvisOffset: [0, -0.12, -0.08], torsoPitch: 0.24, torsoYaw: -0.6, torsoRoll: -0.08, headYaw: 0.5, rHand: [-0.48, 1.01, -0.24], lHand: [0.28, 1.15, 0.32], swordDir: [-0.4, 0.05, 0.9], rFoot: [-0.22, 0, -0.24], lFoot: [0.22, 0, 0.26] },
  { t: 0.3, pelvisOffset: [0, -0.14, 0.32], torsoPitch: 0.34, torsoYaw: 0.55, torsoRoll: 0.1, headYaw: -0.45, rHand: [-0.08, 1.19, 0.82], lHand: [0.44, 1.03, -0.24], swordDir: [0.08, 0.06, 0.99], rFoot: [-0.22, 0, 0.36], lFoot: [0.22, 0, -0.26], curve: 'quart' },
  { t: 0.62, pelvisOffset: [0, -0.06, 0.22], torsoPitch: 0.18, torsoYaw: 0.78, torsoRoll: 0.12, headYaw: -0.6, rHand: [0.50, 1.43, 0.46], lHand: [0.42, 1.05, -0.2], swordDir: [0.68, 0.45, 0.55], rFoot: [-0.22, 0, 0.32], lFoot: [0.22, 0, -0.22], curve: 'quart' },
  { t: 1.0, pelvisOffset: [0, -0.04, 0], torsoPitch: 0.08, torsoYaw: -0.25, torsoRoll: 0, headYaw: 0.15, rHand: [-0.36, 1.09, 0.25], lHand: [0.37, 1.13, 0.3], swordDir: [-0.4, 0.4, 0.8], rFoot: [-0.18, 0, -0.14], lFoot: [0.18, 0, 0.18] },
];

// Honor-of-Kings sword salute & 360° heroic flourish settling into a poised unobstructed front stance
const SHOWCASE_FLOURISH_FRAMES: GlbPoseFrame[] = [
  { t: 0.0, pelvisOffset: [0.02, -0.04, -0.02], torsoPitch: 0.05, torsoYaw: -0.34, torsoRoll: -0.04, headYaw: 0.30, rHand: [-0.34, 0.96, 0.22], lHand: [0.24, 1.16, 0.26], swordDir: [-0.52, -0.16, 0.82], rFoot: [-0.16, 0, -0.10], lFoot: [0.16, 0, 0.12] },
  { t: 0.26, pelvisOffset: [-0.02, 0.015, 0.05], torsoPitch: -0.05, torsoYaw: 0.34, torsoRoll: 0.05, headYaw: -0.24, rHand: [0.34, 1.48, 0.36], lHand: [0.32, 1.10, 0.08], swordDir: [0.58, 0.68, 0.42], rFoot: [-0.16, 0, 0.10], lFoot: [0.16, 0, -0.07], curve: 'quart' },
  { t: 0.54, pelvisOffset: [0.01, -0.025, 0.02], torsoPitch: 0.02, torsoYaw: -0.22, torsoRoll: -0.03, headYaw: 0.20, rHand: [-0.34, 1.26, 0.28], lHand: [0.24, 1.24, 0.26], swordDir: [-0.46, 0.74, 0.48], rFoot: [-0.16, 0, -0.07], lFoot: [0.16, 0, 0.10], curve: 'quart' },
  { t: 0.84, pelvisOffset: [0, -0.012, 0], torsoPitch: 0.012, torsoYaw: -0.08, torsoRoll: 0, headYaw: 0.08, rHand: [-0.250, 0.885, 0.070], lHand: [0.235, 0.890, 0.055], swordDir: [-0.24, -0.56, -0.79], rFoot: [-0.155, 0, -0.05], lFoot: [0.160, 0, 0.06], curve: 'quart' },
  { t: 1.0, pelvisOffset: [0, -0.012, 0], torsoPitch: 0.012, torsoYaw: -0.08, torsoRoll: 0, headYaw: 0.08, rHand: [-0.250, 0.885, 0.070], lHand: [0.235, 0.890, 0.055], swordDir: [-0.24, -0.56, -0.79], rFoot: [-0.155, 0, -0.05], lFoot: [0.160, 0, 0.06] },
];

function sampleGlbFrames(frames: GlbPoseFrame[], t: number): GlbPoseFrame {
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

// ============================================================================
// Anatomical Capsule-Distance Auto-Skinning + UV-Seam-Welded Weight Smoothing
// ============================================================================

interface BoneCapsule {
  boneIdx: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  sigma: number;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-8) {
    t = clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq, 0, 1);
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

function buildBoneCapsules(rest: Record<HeroBoneName, THREE.Vector3>, lm: HeroGlbLandmarks): BoneCapsule[] {
  const h = lm.targetHeight / 1.82;
  const handExtL = rest.LeftHand.clone()
    .sub(rest.LeftForearm)
    .normalize()
    .multiplyScalar(0.11 * h)
    .add(rest.LeftHand);
  const handExtR = rest.RightHand.clone()
    .sub(rest.RightForearm)
    .normalize()
    .multiplyScalar(0.11 * h)
    .add(rest.RightHand);
  const footToeL = new THREE.Vector3(rest.LeftFoot.x, 0.03 * h, rest.LeftFoot.z + 0.13 * h);
  const footToeR = new THREE.Vector3(rest.RightFoot.x, 0.03 * h, rest.RightFoot.z + 0.13 * h);
  const headCrown = new THREE.Vector3(0, lm.headTopY - 0.04 * h, 0.0);

  return [
    { boneIdx: BONE_INDEX.Hips, a: new THREE.Vector3(0, lm.crotchY + 0.02 * h, 0), b: rest.Spine, sigma: 0.155 * h },
    { boneIdx: BONE_INDEX.Spine, a: rest.Hips, b: rest.Chest, sigma: 0.145 * h },
    { boneIdx: BONE_INDEX.Chest, a: rest.Spine, b: rest.Neck, sigma: 0.155 * h },
    { boneIdx: BONE_INDEX.Neck, a: rest.Chest.clone().lerp(rest.Neck, 0.55), b: rest.Head, sigma: 0.075 * h },
    { boneIdx: BONE_INDEX.Head, a: rest.Head, b: headCrown, sigma: 0.135 * h },
    { boneIdx: BONE_INDEX.LeftShoulder, a: rest.LeftShoulder, b: rest.LeftUpperArm, sigma: 0.095 * h },
    { boneIdx: BONE_INDEX.LeftUpperArm, a: rest.LeftUpperArm, b: rest.LeftForearm, sigma: 0.092 * h },
    { boneIdx: BONE_INDEX.LeftForearm, a: rest.LeftForearm, b: rest.LeftHand, sigma: 0.088 * h },
    { boneIdx: BONE_INDEX.LeftHand, a: rest.LeftHand, b: handExtL, sigma: 0.068 * h },
    { boneIdx: BONE_INDEX.RightShoulder, a: rest.RightShoulder, b: rest.RightUpperArm, sigma: 0.095 * h },
    { boneIdx: BONE_INDEX.RightUpperArm, a: rest.RightUpperArm, b: rest.RightForearm, sigma: 0.092 * h },
    { boneIdx: BONE_INDEX.RightForearm, a: rest.RightForearm, b: rest.RightHand, sigma: 0.088 * h },
    { boneIdx: BONE_INDEX.RightHand, a: rest.RightHand, b: handExtR, sigma: 0.068 * h },
    { boneIdx: BONE_INDEX.LeftThigh, a: rest.LeftThigh, b: rest.LeftShin, sigma: 0.115 * h },
    { boneIdx: BONE_INDEX.LeftShin, a: rest.LeftShin, b: rest.LeftFoot, sigma: 0.095 * h },
    { boneIdx: BONE_INDEX.LeftFoot, a: rest.LeftFoot, b: footToeL, sigma: 0.082 * h },
    { boneIdx: BONE_INDEX.RightThigh, a: rest.RightThigh, b: rest.RightShin, sigma: 0.115 * h },
    { boneIdx: BONE_INDEX.RightShin, a: rest.RightShin, b: rest.RightFoot, sigma: 0.095 * h },
    { boneIdx: BONE_INDEX.RightFoot, a: rest.RightFoot, b: footToeR, sigma: 0.082 * h },
  ];
}

function evalTorsoHalfWidth(y: number, lm: HeroGlbLandmarks): number {
  if (y <= lm.hipsY) {
    return lm.torsoHalfWidthHip;
  }
  if (y <= lm.spineY) {
    const t = smoothstep(lm.hipsY, lm.spineY, y);
    return lerp(lm.torsoHalfWidthHip, lm.torsoHalfWidthWaist, t);
  }
  if (y <= lm.chestY) {
    const t = smoothstep(lm.spineY, lm.chestY, y);
    return lerp(lm.torsoHalfWidthWaist, lm.torsoHalfWidthChest, t);
  }
  const t = smoothstep(lm.chestY, lm.neckY, y);
  return lerp(lm.torsoHalfWidthChest, lm.shoulderJointX * 0.88, t);
}

/**
 * Auto-calibrates 19-bone landmarks from normalized mesh bounds & vertex cross-sections:
 * - Preserves exact calibrated landmarks for legacy lixiaoyao.glb (~0.514m half-span).
 * - Measures actual arm-span, wrist X/Y/Z, and waist/chest/hip torso widths for bespoke Hunyuan3D-2 GLBs
 *   so female heroines, wide-sleeve Daoists, armored enemies, and broad bosses rig accurately!
 */
function resolveCalibratedLandmarks(
  geometries: THREE.BufferGeometry[],
  base: HeroGlbLandmarks,
  isLegacyXiaoyao = true,
): HeroGlbLandmarks {
  const lm: HeroGlbLandmarks = { ...base };
  const H = lm.targetHeight;
  const h = H / 1.82;
  let maxAbsXUpper = 0;

  const armBandMinY = 0.40 * H;
  const armBandMaxY = 0.84 * H;
  for (const geo of geometries) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > armBandMinY && y < armBandMaxY) {
        const ax = Math.abs(pos.getX(i));
        if (ax > maxAbsXUpper) maxAbsXUpper = ax;
      }
    }
  }

  // Legacy Li Xiaoyao GLB: preserve exact hand-calibrated landmarks when arm-span matches
  if (isLegacyXiaoyao && Math.abs(maxAbsXUpper - 0.514) < 0.06) {
    return lm;
  }

  // Measure outer arm tip Y/Z centroid + waist/chest density profiles for bespoke Hunyuan3D-2 GLBs
  const tipThresh = Math.max(0.26 * h, maxAbsXUpper * 0.86);
  let tipYSum = 0;
  let tipZSum = 0;
  let tipCount = 0;

  // 24 radial bins across [0, 0.36 * h] to separate central torso core from separated A-pose arms
  const BINS = 24;
  const binMaxX = 0.36 * h;
  const waistBins = new Int32Array(BINS);
  const chestBins = new Int32Array(BINS);
  const hipBins = new Int32Array(BINS);

  const waistLo = 0.56 * H;
  const waistHi = 0.64 * H;
  const chestLo = 0.69 * H;
  const chestHi = 0.76 * H;
  const hipLo = 0.47 * H;
  const hipHi = 0.55 * H;

  for (const geo of geometries) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ax = Math.abs(x);

      if (y > armBandMinY && y < armBandMaxY && ax >= tipThresh) {
        tipYSum += y;
        tipZSum += z;
        tipCount++;
      }

      if (ax < binMaxX) {
        const b = Math.min(BINS - 1, Math.floor((ax / binMaxX) * BINS));
        if (y >= waistLo && y <= waistHi) waistBins[b]++;
        else if (y >= chestLo && y <= chestHi) chestBins[b]++;
        else if (y >= hipLo && y <= hipHi) hipBins[b]++;
      }
    }
  }

  const measureCoreHalfWidth = (bins: Int32Array, minR: number, maxR: number, fallback: number): number => {
    let peak = 0;
    const minBin = Math.max(1, Math.floor((minR / binMaxX) * BINS));
    const maxBin = Math.min(BINS - 1, Math.ceil((maxR / binMaxX) * BINS));
    for (let b = 0; b <= maxBin; b++) {
      if (bins[b] > peak) peak = bins[b];
    }
    if (peak < 8) return fallback;
    const dropThresh = Math.max(2, peak * 0.16);
    let edgeBin = minBin;
    for (let b = minBin; b <= maxBin; b++) {
      if (bins[b] <= dropThresh) {
        edgeBin = b;
        break;
      }
      edgeBin = b;
    }
    return clamp(((edgeBin + 0.5) / BINS) * binMaxX, minR, maxR);
  };

  if (!isLegacyXiaoyao) {
    const measuredWaist = measureCoreHalfWidth(waistBins, 0.10 * h, 0.22 * h, lm.torsoHalfWidthWaist);
    const measuredChest = measureCoreHalfWidth(chestBins, 0.125 * h, 0.25 * h, lm.torsoHalfWidthChest);
    const measuredHip = measureCoreHalfWidth(hipBins, 0.135 * h, 0.26 * h, lm.torsoHalfWidthHip);

    lm.torsoHalfWidthWaist = lerp(lm.torsoHalfWidthWaist, measuredWaist, 0.55);
    lm.torsoHalfWidthChest = lerp(lm.torsoHalfWidthChest, measuredChest, 0.50);
    lm.torsoHalfWidthHip = lerp(lm.torsoHalfWidthHip, measuredHip, 0.50);
    lm.shoulderJointX = clamp(
      lerp(lm.shoulderJointX, lm.torsoHalfWidthChest * 1.12, 0.45),
      0.145 * h,
      0.26 * h,
    );
    lm.shoulderCollarX = lm.shoulderJointX * 0.45;
  }

  if (maxAbsXUpper > 0.30 * h) {
    lm.wristX = clamp(maxAbsXUpper - 0.058 * h, 0.30 * h, 0.68 * h);
    if (tipCount > 8) {
      const avgTipY = tipYSum / tipCount;
      const avgTipZ = tipZSum / tipCount;
      lm.wristY = clamp(lerp(lm.wristY, avgTipY, 0.65), 0.45 * H, 0.64 * H);
      lm.wristZ = clamp(lerp(lm.wristZ, avgTipZ, 0.55), -0.06 * h, 0.12 * h);
    }
    lm.elbowX = lerp(lm.shoulderJointX, lm.wristX, 0.52);
    lm.elbowY = lerp(lm.shoulderY, lm.wristY, 0.48);
    lm.elbowZ = lerp(-0.01 * h, lm.wristZ, 0.40);
  }
  return lm;
}

/**
 * Computes clean 19-bone anatomical capsule-distance skin weights across ALL primitives of a
 * normalized A-pose character mesh (`Body` + `HD_Face`) simultaneously!
 * Welding coincident `(x, y, z)` vertices into ONE shared vertex cloud & topology graph guarantees
 * shared neck/collar seam vertices receive bit-for-bit identical `(skinIndex, skinWeight)` across
 * primitives so turning the head 90° NEVER opens a 1-pixel neck crack!
 */
function computeUnifiedAnatomicalSkinWeights(
  geos: THREE.BufferGeometry[],
  rest: Record<HeroBoneName, THREE.Vector3>,
  lm: HeroGlbLandmarks,
  flowingSkirt = false,
  geoVroidRoles?: VroidMaterialRole[],
): void {
  if (geos.length === 0) return;
  const boneCount = HERO_BONE_NAMES.length;
  const capsules = buildBoneCapsules(rest, lm);
  const h = lm.targetHeight / 1.82;

  // Arm direction vectors for projecting vertices along A-pose arm axes
  const armDirL = rest.LeftHand.clone().sub(rest.LeftUpperArm).normalize();
  const armDirR = rest.RightHand.clone().sub(rest.RightUpperArm).normalize();
  const armLenL = Math.max(0.22 * h, rest.LeftHand.distanceTo(rest.LeftUpperArm));
  const armLenR = Math.max(0.22 * h, rest.RightHand.distanceTo(rest.RightUpperArm));

  // Step 1: Weld coincident vertices across ALL primitives (1mm spatial hash) so UV seams AND cross-primitive
  // Body <-> HD_Face / VRoid_Face neck boundary seams stay 100% watertight under any head turn or torso twist!
  const quantScale = 1000;
  const weldedMap = new Map<number, number>();
  const vertToUniqueByGeo: Int32Array[] = [];
  const uniqueCoords: number[] = [];
  const uniqueVroidTag: number[] = []; // 0 = body/generic, 1 = VRoid rigid head (eyes/lashes/brows/upper face/bangs), 2 = VRoid lower neck gradient
  let uniqueCount = 0;
  const vroidJawCutY = lm.headY - 0.04 * h;

  for (let gIdx = 0; gIdx < geos.length; gIdx++) {
    const geo = geos[gIdx];
    const role = geoVroidRoles?.[gIdx] ?? null;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const vCount = pos.count;
    const vertToUnique = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ix = Math.round(x * quantScale) + 2048;
      const iy = Math.round(y * quantScale) + 2048;
      const iz = Math.round(z * quantScale) + 2048;
      const key = ix + iy * 4096 + iz * 16777216;
      let uid = weldedMap.get(key);
      if (uid === undefined) {
        uid = uniqueCount++;
        weldedMap.set(key, uid);
        uniqueCoords.push(x, y, z);
        uniqueVroidTag.push(0);
      }
      if (role !== null) {
        // Eyes, eye-whites, highlights, lashes, brows, mouth, 3D fitted half-mask, upper face & bangs move 100% rigidly with Head!
        // Lower VRoid_Face neck vertices (y < headY - 0.04) blend smoothly Neck -> Head across the collar seam.
        const isRigidVroidPart =
          role === 'eye_white' ||
          role === 'eye_iris' ||
          role === 'eye_highlight' ||
          role === 'eyelash' ||
          role === 'mouth' ||
          role === 'mask' ||
          (role === 'hair' && y >= lm.neckY - 0.01 * h) ||
          (role === 'face' && y >= vroidJawCutY);
        if (isRigidVroidPart) {
          uniqueVroidTag[uid] = 1;
        } else if (role === 'face' && uniqueVroidTag[uid] === 0) {
          uniqueVroidTag[uid] = 2;
        }
      }
      vertToUnique[i] = uid;
    }
    vertToUniqueByGeo.push(vertToUnique);
  }

  // Step 2: Evaluate anatomical region masks & capsule weights per unique vertex
  const weightsA = new Float32Array(uniqueCount * boneCount);
  const weightsB = new Float32Array(uniqueCount * boneCount);
  const rigidMask = new Uint8Array(uniqueCount); // 1 = keep sharp (e.g. face/head core)
  const legSideLock = new Int8Array(uniqueCount); // -1 = R leg below knee, +1 = L leg below knee, 0 = free

  const armpitY = lm.shoulderY - 0.105 * h;
  const rawW = new Float32Array(boneCount);

  for (let u = 0; u < uniqueCount; u++) {
    const x = uniqueCoords[u * 3];
    const y = uniqueCoords[u * 3 + 1];
    const z = uniqueCoords[u * 3 + 2];
    const ax = Math.abs(x);
    rawW.fill(0);

    // VRoid Head rigid-unison lock: eyes, lashes, eyebrows, highlights, upper face & bangs follow Head 100% rigidly
    // so head yaw/pitch/roll NEVER introduces sub-millimeter eye/lash separation; lower VRoid neck blends Neck -> Head!
    const vTag = uniqueVroidTag[u];
    if (vTag === 1) {
      rigidMask[u] = 1;
      const baseOff = u * boneCount;
      weightsA[baseOff + BONE_INDEX.Head] = 1.0;
      continue;
    } else if (vTag === 2) {
      const neckT = smoothstep(lm.neckY - 0.030 * h, vroidJawCutY, y);
      const chestT = clamp(1 - smoothstep(lm.neckY - 0.045 * h, lm.neckY + 0.005 * h, y), 0, 1) * 0.25;
      const rem = 1 - chestT;
      const baseOff = u * boneCount;
      weightsA[baseOff + BONE_INDEX.Head] = rem * neckT;
      weightsA[baseOff + BONE_INDEX.Neck] = rem * (1 - neckT);
      weightsA[baseOff + BONE_INDEX.Chest] = chestT;
      continue;
    }

    // Determine anatomical regions cleanly:
    // (A) Head & Neck region (including back & shoulder-draping long hair smooth transition)
    const headBaseY = lm.neckY - 0.024 * h;
    const isBackHairZone =
      z < -0.045 * h && y < lm.neckY + 0.04 * h && y > lm.chestY - 0.18 * h && ax < 0.21 * h;
    const headMask = smoothstep(headBaseY - 0.030 * h, lm.headY - 0.005 * h, y);
    if (y > lm.headY + 0.01 * h && !isBackHairZone) {
      rigidMask[u] = 1;
    }

    // (B) Left / Right Arm + Wide Sleeve region (separated cleanly from torso cylinder!)
    const torsoR = evalTorsoHalfWidth(y, lm);
    const isLeftSide = x >= 0;
    const shPos = isLeftSide ? rest.LeftUpperArm : rest.RightUpperArm;
    const armDir = isLeftSide ? armDirL : armDirR;
    const armLen = isLeftSide ? armLenL : armLenR;

    const dxS = x - shPos.x;
    const dyS = y - shPos.y;
    const dzS = z - shPos.z;
    const armProj = dxS * armDir.x + dyS * armDir.y + dzS * armDir.z;
    const armProjClamped = clamp(armProj, 0, armLen + 0.16 * h);
    const closestArmX = shPos.x + armDir.x * armProjClamped;
    const closestArmY = shPos.y + armDir.y * armProjClamped;
    const closestArmZ = shPos.z + armDir.z * armProjClamped;
    const distToArmAxis = Math.hypot(x - closestArmX, y - closestArmY, z - closestArmZ);

    // Account for hanging Xianxia sleeves & fingertips while keeping hip/gourd/skirt untouched!
    const sleeveDropPad = (flowingSkirt ? 0.23 : 0.18) * h;
    const sleeveAxisMax = (flowingSkirt ? 0.28 : 0.25) * h;
    const lateralOutsideTorso = ax - torsoR;
    const inArmVerticalBand =
      y < lm.shoulderY + 0.12 * h &&
      y > lm.wristY - sleeveDropPad &&
      (y > armpitY - 0.09 * h || lateralOutsideTorso > 0.055 * h);

    let armMask = 0;
    if (inArmVerticalBand && headMask < 0.85) {
      const latFactor = smoothstep(-0.022 * h, 0.048 * h, lateralOutsideTorso);
      const axisProx = 1.0 - smoothstep(0.115 * h, sleeveAxisMax, distToArmAxis);
      const projFactor = smoothstep(-0.065 * h, 0.032 * h, armProj);
      const farOutside =
        smoothstep(0.065 * h, 0.115 * h, lateralOutsideTorso) *
        smoothstep(lm.wristY - sleeveDropPad, lm.wristY - 0.05 * h, y);
      armMask = clamp(Math.max(latFactor * axisProx * projFactor, farOutside * axisProx), 0, 1);
      // Never let head vertices leak into arm mask
      armMask *= 1 - headMask;
    }

    // (C) Lower body / Legs vs Torso (with smooth coat-tail / flowing dress blending along x=0)
    const legMask = (1 - armMask) * (1 - headMask) * (1 - smoothstep(lm.crotchY - 0.02 * h, lm.hipsY + 0.06 * h, y));
    const torsoMask = clamp(1 - armMask - headMask - legMask, 0, 1);

    if (y < lm.kneeY + 0.02 * h && legMask > 0.6 && (!flowingSkirt || ax > 0.095 * h)) {
      legSideLock[u] = x >= 0 ? 1 : -1;
    }

    // Accumulate Gaussian capsule weights per region so bones NEVER leak across anatomical boundaries!
    const addCapsule = (bIdx: number, regionWeight: number, sigmaMul = 1.0) => {
      if (regionWeight <= 1e-4) return;
      const cap = capsules[bIdx];
      const d2 = pointToSegmentDistSq(x, y, z, cap.a.x, cap.a.y, cap.a.z, cap.b.x, cap.b.y, cap.b.z);
      const sig = cap.sigma * sigmaMul;
      const w = Math.exp(-d2 / (2 * sig * sig)) * regionWeight;
      rawW[bIdx] += w;
    };

    // 1. Head & Neck region
    if (headMask > 1e-3) {
      if (isBackHairZone) {
        const tailT = smoothstep(lm.chestY - 0.16 * h, lm.neckY + 0.02 * h, y);
        rawW[BONE_INDEX.Head] += headMask * (0.25 + 0.65 * tailT);
        rawW[BONE_INDEX.Neck] += headMask * 0.25 * (1 - Math.abs(tailT - 0.5) * 2);
        rawW[BONE_INDEX.Chest] += headMask * 0.65 * (1 - tailT);
      } else {
        const jawBlend = smoothstep(lm.neckY - 0.01 * h, lm.headY + 0.015 * h, y);
        rawW[BONE_INDEX.Head] += headMask * (0.15 + 0.85 * jawBlend);
        rawW[BONE_INDEX.Neck] += headMask * (1 - jawBlend) * 0.85;
      }
    }

    // 2. Arm region (Left or Right only — never cross-arm!)
    if (armMask > 1e-3) {
      const bSh = isLeftSide ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
      const bUp = isLeftSide ? BONE_INDEX.LeftUpperArm : BONE_INDEX.RightUpperArm;
      const bFo = isLeftSide ? BONE_INDEX.LeftForearm : BONE_INDEX.RightForearm;
      const bHa = isLeftSide ? BONE_INDEX.LeftHand : BONE_INDEX.RightHand;

      // Project cleanly along the arm chain so hanging sleeves follow their exact parent bone!
      const uLen = rest.LeftUpperArm.distanceTo(rest.LeftForearm);
      const fLen = rest.LeftForearm.distanceTo(rest.LeftHand);
      const shFrac = clamp(1 - smoothstep(-0.02 * h, 0.095 * h, armProj), 0, 1);
      const elbowT = smoothstep(uLen - 0.065 * h, uLen + 0.065 * h, armProj);
      const wristT = smoothstep(uLen + fLen - 0.045 * h, uLen + fLen + 0.035 * h, armProj);

      // Weight strictly along anatomical arm segments (prevents hanging sleeve cuff from pulling UpperArm!)
      rawW[bSh] += armMask * shFrac * 0.65;
      rawW[bUp] += armMask * (1 - shFrac * 0.55) * (1 - elbowT);
      rawW[bFo] += armMask * elbowT * (1 - wristT);
      rawW[bHa] += armMask * wristT;
    }

    // 3. Torso / Spine region (Hips, Spine, Chest, subtle Collar/Shoulder influence near top outer chest)
    if (torsoMask > 1e-3) {
      addCapsule(BONE_INDEX.Hips, torsoMask, 1.0);
      addCapsule(BONE_INDEX.Spine, torsoMask, 1.0);
      addCapsule(BONE_INDEX.Chest, torsoMask, 1.05);
      if (y > lm.chestY + 0.02 * h && ax > 0.075 * h) {
        const collarBlend =
          smoothstep(0.075 * h, lm.shoulderJointX, ax) * smoothstep(lm.chestY + 0.02 * h, lm.shoulderY, y);
        const bSh = isLeftSide ? BONE_INDEX.LeftShoulder : BONE_INDEX.RightShoulder;
        rawW[bSh] += torsoMask * collarBlend * 0.35;
      }
      if (y > lm.neckY - 0.05 * h) {
        addCapsule(BONE_INDEX.Neck, torsoMask * 0.45, 0.9);
      }
    }

    // 4. Lower Body / Legs + Flowing Hanfu Skirts / Coat-Tails
    if (legMask > 1e-3) {
      const kneeFactor = smoothstep(lm.kneeY - 0.04 * h, lm.crotchY + 0.04 * h, y);
      // Wide continuous midline blend for flowing dresses/robes prevents jagged center splits!
      const midHalfWidth = flowingSkirt
        ? lerp(0.078 * h, 0.132 * h, kneeFactor)
        : lerp(0.012 * h, 0.055 * h, kneeFactor);
      const leftRatio = smoothstep(-midHalfWidth, midHalfWidth, x);
      const rightRatio = 1 - leftRatio;

      // Upper pelvis/skirt anchor so waist & flowing hem drape continuously without tearing
      const hipAnchor = flowingSkirt
        ? lerp(0.18, 0.56, smoothstep(lm.ankleY + 0.05 * h, lm.hipsY + 0.02 * h, y))
        : smoothstep(lm.crotchY - 0.16 * h, lm.hipsY + 0.02 * h, y) * 0.55;
      const legBodyW = legMask * (1 - hipAnchor);
      if (hipAnchor > 1e-3) {
        rawW[BONE_INDEX.Hips] += legMask * hipAnchor;
      }

      const thighSigma = flowingSkirt ? 1.25 : 1.05;
      const shinSigma = flowingSkirt ? 1.15 : 0.95;
      if (leftRatio > 1e-3) {
        addCapsule(BONE_INDEX.LeftThigh, legBodyW * leftRatio, thighSigma);
        addCapsule(BONE_INDEX.LeftShin, legBodyW * leftRatio, shinSigma);
        addCapsule(BONE_INDEX.LeftFoot, legBodyW * leftRatio, 0.92);
      }
      if (rightRatio > 1e-3) {
        addCapsule(BONE_INDEX.RightThigh, legBodyW * rightRatio, thighSigma);
        addCapsule(BONE_INDEX.RightShin, legBodyW * rightRatio, shinSigma);
        addCapsule(BONE_INDEX.RightFoot, legBodyW * rightRatio, 0.92);
      }
    }

    // Normalize initial weights for this unique vertex
    let sum = 0;
    for (let b = 0; b < boneCount; b++) sum += rawW[b];
    if (sum < 1e-7) {
      // Defensive fallback: nearest capsule
      let bestB = 0;
      let bestD2 = Infinity;
      for (let b = 0; b < boneCount; b++) {
        const cap = capsules[b];
        const d2 = pointToSegmentDistSq(x, y, z, cap.a.x, cap.a.y, cap.a.z, cap.b.x, cap.b.y, cap.b.z);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestB = b;
        }
      }
      rawW[bestB] = 1;
      sum = 1;
    }
    const baseOff = u * boneCount;
    for (let b = 0; b < boneCount; b++) {
      weightsA[baseOff + b] = rawW[b] / sum;
    }
  }

  // Step 3: Build topology-aware welded vertex adjacency for smooth Laplacian diffusion
  const neighbors: number[][] = Array.from({ length: uniqueCount }, () => []);
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    // Do NOT smooth across opposite legs below the knees (except center of flowing skirts)!
    if (legSideLock[a] !== 0 && legSideLock[b] !== 0 && legSideLock[a] !== legSideLock[b]) return;
    const listA = neighbors[a];
    if (listA.length < 16 && !listA.includes(b)) listA.push(b);
    const listB = neighbors[b];
    if (listB.length < 16 && !listB.includes(a)) listB.push(a);
  };

  for (let gIdx = 0; gIdx < geos.length; gIdx++) {
    const geo = geos[gIdx];
    const vertToUnique = vertToUniqueByGeo[gIdx];
    const vCount = vertToUnique.length;
    const indexAttr = geo.index;
    if (indexAttr) {
      const arr = indexAttr.array;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        const a = vertToUnique[arr[i]];
        const b = vertToUnique[arr[i + 1]];
        const c = vertToUnique[arr[i + 2]];
        addEdge(a, b);
        addEdge(b, c);
        addEdge(c, a);
      }
    } else {
      for (let i = 0; i + 2 < vCount; i += 3) {
        const a = vertToUnique[i];
        const b = vertToUnique[i + 1];
        const c = vertToUnique[i + 2];
        addEdge(a, b);
        addEdge(b, c);
        addEdge(c, a);
      }
    }
  }

  // 2 passes standard (3 passes on flowing skirts for ultra-smooth cloth draping!)
  const smoothPasses = flowingSkirt ? 3 : 2;
  let src = weightsA;
  let dst = weightsB;
  for (let pass = 0; pass < smoothPasses; pass++) {
    for (let u = 0; u < uniqueCount; u++) {
      const off = u * boneCount;
      const nbs = neighbors[u];
      if (rigidMask[u] === 1 || nbs.length === 0) {
        for (let b = 0; b < boneCount; b++) dst[off + b] = src[off + b];
        continue;
      }
      const invN = 1 / nbs.length;
      const selfW = 0.56;
      const nbW = 0.44 * invN;
      let sum = 0;
      for (let b = 0; b < boneCount; b++) {
        let acc = src[off + b] * selfW;
        for (let k = 0; k < nbs.length; k++) {
          acc += src[nbs[k] * boneCount + b] * nbW;
        }
        dst[off + b] = acc;
        sum += acc;
      }
      if (sum > 1e-6) {
        const invS = 1 / sum;
        for (let b = 0; b < boneCount; b++) dst[off + b] *= invS;
      }
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }

  // Step 4: Pack top-4 influences per unique vertex, normalize to sum 1.0, scatter to all vertices
  const uniqueTopIdx = new Uint16Array(uniqueCount * 4);
  const uniqueTopW = new Float32Array(uniqueCount * 4);

  for (let u = 0; u < uniqueCount; u++) {
    const off = u * boneCount;
    let i0 = 0;
    let i1 = 0;
    let i2 = 0;
    let i3 = 0;
    let w0 = -1;
    let w1 = -1;
    let w2 = -1;
    let w3 = -1;

    for (let b = 0; b < boneCount; b++) {
      const w = src[off + b];
      if (w > w0) {
        w3 = w2; i3 = i2;
        w2 = w1; i2 = i1;
        w1 = w0; i1 = i0;
        w0 = w; i0 = b;
      } else if (w > w1) {
        w3 = w2; i3 = i2;
        w2 = w1; i2 = i1;
        w1 = w; i1 = b;
      } else if (w > w2) {
        w3 = w2; i3 = i2;
        w2 = w; i2 = b;
      } else if (w > w3) {
        w3 = w; i3 = b;
      }
    }

    if (w0 < 0) w0 = 1;
    if (w1 < 0.005) w1 = 0;
    if (w2 < 0.005) w2 = 0;
    if (w3 < 0.005) w3 = 0;
    const sum = w0 + w1 + w2 + w3;
    const inv = sum > 1e-6 ? 1 / sum : 1;

    const u4 = u * 4;
    uniqueTopIdx[u4] = i0;
    uniqueTopIdx[u4 + 1] = i1;
    uniqueTopIdx[u4 + 2] = i2;
    uniqueTopIdx[u4 + 3] = i3;
    uniqueTopW[u4] = w0 * inv;
    uniqueTopW[u4 + 1] = w1 * inv;
    uniqueTopW[u4 + 2] = w2 * inv;
    uniqueTopW[u4 + 3] = w3 * inv;
  }

  for (let gIdx = 0; gIdx < geos.length; gIdx++) {
    const geo = geos[gIdx];
    const vertToUnique = vertToUniqueByGeo[gIdx];
    const vCount = vertToUnique.length;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      const u4 = vertToUnique[i] * 4;
      const v4 = i * 4;
      skinIndices[v4] = uniqueTopIdx[u4];
      skinIndices[v4 + 1] = uniqueTopIdx[u4 + 1];
      skinIndices[v4 + 2] = uniqueTopIdx[u4 + 2];
      skinIndices[v4 + 3] = uniqueTopIdx[u4 + 3];
      skinWeights[v4] = uniqueTopW[u4];
      skinWeights[v4 + 1] = uniqueTopW[u4 + 1];
      skinWeights[v4 + 2] = uniqueTopW[u4 + 2];
      skinWeights[v4 + 3] = uniqueTopW[u4 + 3];
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
}

function computeAnatomicalSkinWeights(
  geo: THREE.BufferGeometry,
  rest: Record<HeroBoneName, THREE.Vector3>,
  lm: HeroGlbLandmarks,
  flowingSkirt = false,
): void {
  computeUnifiedAnatomicalSkinWeights([geo], rest, lm, flowingSkirt);
}

// ============================================================================
// Multi-Archetype 3D-Coordinate-Aware PBR Albedo + Normal Synthesis & Morphs
// ============================================================================

type PatternKind = 'none' | 'brocade' | 'iron' | 'shanwen';
type FaceStyleMode =
  | 'original'
  | 'female_fair'
  | 'female_warm'
  | 'cool_hero'
  | 'elder_warm'
  | 'warrior_fierce'
  | 'elder_mystic'
  | 'demon_crimson'
  | 'boss_sovereign'
  | 'boss_titan'
  | 'boss_phantom'
  | 'boss_inferno'
  | 'boss_celestial'
  | 'boss_astral';

interface SkinShaderPreset {
  rimHex: string;
  rimStrength: number;
  emissiveHex: string;
  emissiveIntensity: number;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  metalRgb: [number, number, number];
  darkTintRgb: [number, number, number];
  darkLift: number;
  saturationBoost: number;
  hairRgb?: [number, number, number];
  faceMode?: FaceStyleMode;
  eyeRgb?: [number, number, number];
  foreheadMarkRgb?: [number, number, number];
  patternKind?: PatternKind;
  patternStrength?: number;
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  hideGourd?: boolean;
}

function hexToRgb01(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function getSkinShaderPreset(skinVisual: HeroSkinVisual, skinId: string): SkinShaderPreset {
  if (skinId === 'skin_shuangxue') {
    return {
      rimHex: '#a4e4ff',
      rimStrength: 0.24,
      emissiveHex: '#102e46',
      emissiveIntensity: 0.08,
      primaryRgb: hexToRgb01('#f2f9ff'),
      secondaryRgb: hexToRgb01('#7ac8f8'),
      accentRgb: hexToRgb01('#38b4ec'),
      metalRgb: hexToRgb01('#e4f0fc'),
      darkTintRgb: hexToRgb01('#3d5f88'),
      hairRgb: hexToRgb01('#dce8f6'),
      darkLift: 0.18,
      saturationBoost: 1.08,
      patternKind: 'brocade',
      patternStrength: 0.16,
      roughness: 0.62,
      metalness: 0.10,
      envMapIntensity: 0.68,
    };
  }
  if (skinId === 'skin_chiyan') {
    return {
      rimHex: '#ff7048',
      rimStrength: 0.28,
      emissiveHex: '#340b06',
      emissiveIntensity: 0.10,
      primaryRgb: hexToRgb01('#483238'),
      secondaryRgb: hexToRgb01('#cc2a2e'),
      accentRgb: hexToRgb01('#ff5828'),
      metalRgb: hexToRgb01('#f6b448'),
      darkTintRgb: hexToRgb01('#361b20'),
      hairRgb: hexToRgb01('#2a151c'),
      darkLift: 0.06,
      saturationBoost: 1.18,
      patternKind: 'brocade',
      patternStrength: 0.18,
      roughness: 0.58,
      metalness: 0.14,
      envMapIntensity: 0.70,
    };
  }
  if (skinId === 'skin_zixiao') {
    return {
      rimHex: '#c892ff',
      rimStrength: 0.26,
      emissiveHex: '#1e0e3e',
      emissiveIntensity: 0.09,
      primaryRgb: hexToRgb01('#efe8fc'),
      secondaryRgb: hexToRgb01('#7e50d6'),
      accentRgb: hexToRgb01('#b06eff'),
      metalRgb: hexToRgb01('#f2d67c'),
      darkTintRgb: hexToRgb01('#36245e'),
      hairRgb: hexToRgb01('#261c46'),
      darkLift: 0.08,
      saturationBoost: 1.15,
      patternKind: 'brocade',
      patternStrength: 0.18,
      roughness: 0.60,
      metalness: 0.12,
      envMapIntensity: 0.68,
    };
  }
  if (skinId === 'skin_jinwu') {
    return {
      rimHex: '#ffe478',
      rimStrength: 0.28,
      emissiveHex: '#342006',
      emissiveIntensity: 0.10,
      primaryRgb: hexToRgb01('#34384c'),
      secondaryRgb: hexToRgb01('#eca82c'),
      accentRgb: hexToRgb01('#ffc438'),
      metalRgb: hexToRgb01('#ffea8c'),
      darkTintRgb: hexToRgb01('#302618'),
      hairRgb: hexToRgb01('#2c2216'),
      darkLift: 0.06,
      saturationBoost: 1.18,
      patternKind: 'brocade',
      patternStrength: 0.20,
      roughness: 0.54,
      metalness: 0.22,
      envMapIntensity: 0.74,
    };
  }
  if (skinId === 'skin_taixu_xian') {
    return {
      rimHex: '#7ef6ff',
      rimStrength: 0.30,
      emissiveHex: '#14264e',
      emissiveIntensity: 0.11,
      primaryRgb: hexToRgb01('#f4f8ff'),
      secondaryRgb: hexToRgb01('#6a7ef0'),
      accentRgb: hexToRgb01('#54ecff'),
      metalRgb: hexToRgb01('#ffe488'),
      darkTintRgb: hexToRgb01('#344478'),
      hairRgb: hexToRgb01('#e8f0ff'),
      faceMode: 'cool_hero',
      eyeRgb: hexToRgb01('#5ceeff'),
      foreheadMarkRgb: hexToRgb01('#7cf8ff'),
      darkLift: 0.14,
      saturationBoost: 1.16,
      patternKind: 'brocade',
      patternStrength: 0.22,
      roughness: 0.54,
      metalness: 0.18,
      envMapIntensity: 0.75,
    };
  }
  if (skinId === 'hero_linger') {
    return {
      rimHex: '#8ceaff',
      rimStrength: 0.24,
      emissiveHex: '#0e283c',
      emissiveIntensity: 0.06,
      primaryRgb: hexToRgb01('#f8fcff'),
      secondaryRgb: hexToRgb01('#64c8f8'),
      accentRgb: hexToRgb01('#46e6d4'),
      metalRgb: hexToRgb01('#f6d884'),
      darkTintRgb: hexToRgb01('#365a80'),
      hairRgb: hexToRgb01('#1b2236'),
      faceMode: 'female_fair',
      eyeRgb: hexToRgb01('#32b8ff'),
      foreheadMarkRgb: hexToRgb01('#76f2ff'),
      darkLift: 0.18,
      saturationBoost: 1.14,
      patternKind: 'brocade',
      patternStrength: 0.18,
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.70,
      hideGourd: true,
    };
  }
  if (skinId === 'hero_yueru') {
    return {
      rimHex: '#ff96b8',
      rimStrength: 0.26,
      emissiveHex: '#2c0d18',
      emissiveIntensity: 0.07,
      primaryRgb: hexToRgb01('#fff4f6'),
      secondaryRgb: hexToRgb01('#de486c'),
      accentRgb: hexToRgb01('#ff7490'),
      metalRgb: hexToRgb01('#f8cc64'),
      darkTintRgb: hexToRgb01('#5c2438'),
      hairRgb: hexToRgb01('#2c1a1e'),
      faceMode: 'female_warm',
      eyeRgb: hexToRgb01('#d85042'),
      foreheadMarkRgb: hexToRgb01('#ff6886'),
      darkLift: 0.14,
      saturationBoost: 1.16,
      patternKind: 'brocade',
      patternStrength: 0.20,
      roughness: 0.60,
      metalness: 0.10,
      envMapIntensity: 0.70,
      hideGourd: true,
    };
  }
  if (skinId === 'hero_xuanying' || skinId === 'ally') {
    return {
      rimHex: '#66f0c8',
      rimStrength: 0.24,
      emissiveHex: '#0b2622',
      emissiveIntensity: 0.07,
      primaryRgb: hexToRgb01('#e4f2ee'),
      secondaryRgb: hexToRgb01('#2e7c78'),
      accentRgb: hexToRgb01('#4ae6ba'),
      metalRgb: hexToRgb01('#d4e2de'),
      darkTintRgb: hexToRgb01('#27404a'),
      hairRgb: hexToRgb01('#161e28'),
      faceMode: 'cool_hero',
      eyeRgb: hexToRgb01('#38d8a8'),
      darkLift: 0.12,
      saturationBoost: 1.12,
      patternKind: 'brocade',
      patternStrength: 0.18,
      roughness: 0.62,
      metalness: 0.12,
      envMapIntensity: 0.68,
      hideGourd: true,
    };
  }
  if (skinId === 'npc_wine_master') {
    return {
      rimHex: '#f6d27a',
      rimStrength: 0.22,
      emissiveHex: '#241808',
      emissiveIntensity: 0.06,
      primaryRgb: hexToRgb01('#f4ead4'),
      secondaryRgb: hexToRgb01('#c28436'),
      accentRgb: hexToRgb01('#b22e2a'),
      metalRgb: hexToRgb01('#ecc464'),
      darkTintRgb: hexToRgb01('#4c3424'),
      hairRgb: hexToRgb01('#bcc4d0'),
      faceMode: 'elder_warm',
      eyeRgb: hexToRgb01('#d8943a'),
      darkLift: 0.14,
      saturationBoost: 1.10,
      patternKind: 'brocade',
      patternStrength: 0.20,
      roughness: 0.64,
      metalness: 0.10,
      envMapIntensity: 0.68,
      hideGourd: false,
    };
  }
  if (skinId === 'bladesman') {
    return {
      rimHex: '#ff8a58',
      rimStrength: 0.34,
      emissiveHex: '#22100a',
      emissiveIntensity: 0.09,
      primaryRgb: hexToRgb01('#8c96a8'),
      secondaryRgb: hexToRgb01('#647082'),
      accentRgb: hexToRgb01('#c8382c'),
      metalRgb: hexToRgb01('#e4ba6a'),
      darkTintRgb: hexToRgb01('#424856'),
      hairRgb: hexToRgb01('#241c1c'),
      faceMode: 'warrior_fierce',
      eyeRgb: hexToRgb01('#ffb43a'),
      darkLift: 0.18,
      saturationBoost: 1.12,
      patternKind: 'iron',
      patternStrength: 0.42,
      roughness: 0.46,
      metalness: 0.28,
      envMapIntensity: 0.84,
      hideGourd: true,
    };
  }
  if (skinId === 'caster') {
    return {
      rimHex: '#bc84ff',
      rimStrength: 0.40,
      emissiveHex: '#1c1038',
      emissiveIntensity: 0.12,
      primaryRgb: hexToRgb01('#e4def6'),
      secondaryRgb: hexToRgb01('#664ea6'),
      accentRgb: hexToRgb01('#9c62f4'),
      metalRgb: hexToRgb01('#ecc870'),
      darkTintRgb: hexToRgb01('#3c325a'),
      hairRgb: hexToRgb01('#e0e6f4'),
      faceMode: 'elder_mystic',
      eyeRgb: hexToRgb01('#c282ff'),
      foreheadMarkRgb: hexToRgb01('#ff4468'),
      darkLift: 0.16,
      saturationBoost: 1.16,
      patternKind: 'brocade',
      patternStrength: 0.32,
      roughness: 0.56,
      metalness: 0.14,
      envMapIntensity: 0.76,
      hideGourd: true,
    };
  }
  if (skinId === 'elite') {
    return {
      rimHex: '#ff644c',
      rimStrength: 0.46,
      emissiveHex: '#2e0a0e',
      emissiveIntensity: 0.14,
      primaryRgb: hexToRgb01('#b84a54'),
      secondaryRgb: hexToRgb01('#862c38'),
      accentRgb: hexToRgb01('#e83c3e'),
      metalRgb: hexToRgb01('#f2c064'),
      darkTintRgb: hexToRgb01('#46242c'),
      hairRgb: hexToRgb01('#321c24'),
      faceMode: 'demon_crimson',
      eyeRgb: hexToRgb01('#ff4438'),
      foreheadMarkRgb: hexToRgb01('#ff3a2e'),
      darkLift: 0.16,
      saturationBoost: 1.22,
      patternKind: 'iron',
      patternStrength: 0.46,
      roughness: 0.42,
      metalness: 0.34,
      envMapIntensity: 0.88,
      hideGourd: true,
    };
  }
  if (skinId === 'boss_titan') {
    return {
      rimHex: '#ffc85c',
      rimStrength: 0.48,
      emissiveHex: '#2e1c06',
      emissiveIntensity: 0.14,
      primaryRgb: hexToRgb01('#d6b478'),
      secondaryRgb: hexToRgb01('#9c703a'),
      accentRgb: hexToRgb01('#f29c2c'),
      metalRgb: hexToRgb01('#ffe68c'),
      darkTintRgb: hexToRgb01('#4e3c26'),
      hairRgb: hexToRgb01('#dcd0b4'),
      faceMode: 'boss_titan',
      eyeRgb: hexToRgb01('#ffd448'),
      foreheadMarkRgb: hexToRgb01('#ffb832'),
      darkLift: 0.18,
      saturationBoost: 1.18,
      patternKind: 'shanwen',
      patternStrength: 0.52,
      roughness: 0.40,
      metalness: 0.36,
      envMapIntensity: 0.92,
      hideGourd: true,
    };
  }
  if (skinId === 'boss_phantom') {
    return {
      rimHex: '#c480ff',
      rimStrength: 0.50,
      emissiveHex: '#1e103c',
      emissiveIntensity: 0.16,
      primaryRgb: hexToRgb01('#989cd4'),
      secondaryRgb: hexToRgb01('#544498'),
      accentRgb: hexToRgb01('#ac66ff'),
      metalRgb: hexToRgb01('#e2e6ff'),
      darkTintRgb: hexToRgb01('#342e5c'),
      hairRgb: hexToRgb01('#e2dcf8'),
      faceMode: 'boss_phantom',
      eyeRgb: hexToRgb01('#d07aff'),
      foreheadMarkRgb: hexToRgb01('#b866ff'),
      darkLift: 0.16,
      saturationBoost: 1.20,
      patternKind: 'shanwen',
      patternStrength: 0.48,
      roughness: 0.42,
      metalness: 0.30,
      envMapIntensity: 0.88,
      hideGourd: true,
    };
  }
  if (skinId === 'boss_inferno') {
    return {
      rimHex: '#ff7a38',
      rimStrength: 0.52,
      emissiveHex: '#381006',
      emissiveIntensity: 0.18,
      primaryRgb: hexToRgb01('#b05a4c'),
      secondaryRgb: hexToRgb01('#cc3c24'),
      accentRgb: hexToRgb01('#ff7228'),
      metalRgb: hexToRgb01('#ffc654'),
      darkTintRgb: hexToRgb01('#48221e'),
      hairRgb: hexToRgb01('#f2c4a4'),
      faceMode: 'boss_inferno',
      eyeRgb: hexToRgb01('#ff9c2a'),
      foreheadMarkRgb: hexToRgb01('#ff561a'),
      darkLift: 0.16,
      saturationBoost: 1.24,
      patternKind: 'shanwen',
      patternStrength: 0.52,
      roughness: 0.42,
      metalness: 0.32,
      envMapIntensity: 0.90,
      hideGourd: true,
    };
  }
  if (skinId === 'boss_celestial') {
    return {
      rimHex: '#ff6ea0',
      rimStrength: 0.48,
      emissiveHex: '#2c1026',
      emissiveIntensity: 0.14,
      primaryRgb: hexToRgb01('#dcd0ec'),
      secondaryRgb: hexToRgb01('#86427e'),
      accentRgb: hexToRgb01('#f24c82'),
      metalRgb: hexToRgb01('#f8cca2'),
      darkTintRgb: hexToRgb01('#482a4e'),
      hairRgb: hexToRgb01('#eeeaf8'),
      faceMode: 'boss_celestial',
      eyeRgb: hexToRgb01('#ff588e'),
      foreheadMarkRgb: hexToRgb01('#ff447a'),
      darkLift: 0.18,
      saturationBoost: 1.18,
      patternKind: 'shanwen',
      patternStrength: 0.46,
      roughness: 0.44,
      metalness: 0.30,
      envMapIntensity: 0.88,
      hideGourd: true,
    };
  }
  if (skinId === 'boss_astral') {
    return {
      rimHex: '#6cf8ff',
      rimStrength: 0.52,
      emissiveHex: '#0e2246',
      emissiveIntensity: 0.16,
      primaryRgb: hexToRgb01('#c8e2ff'),
      secondaryRgb: hexToRgb01('#486eb8'),
      accentRgb: hexToRgb01('#5cf0ff'),
      metalRgb: hexToRgb01('#ffe896'),
      darkTintRgb: hexToRgb01('#2e4274'),
      hairRgb: hexToRgb01('#f2f8ff'),
      faceMode: 'boss_astral',
      eyeRgb: hexToRgb01('#68f8ff'),
      foreheadMarkRgb: hexToRgb01('#7cf8ff'),
      darkLift: 0.20,
      saturationBoost: 1.18,
      patternKind: 'shanwen',
      patternStrength: 0.46,
      roughness: 0.40,
      metalness: 0.34,
      envMapIntensity: 0.92,
      hideGourd: true,
    };
  }
  if (skinId === 'boss') {
    return {
      rimHex: '#ff5268',
      rimStrength: 0.46,
      emissiveHex: '#280b12',
      emissiveIntensity: 0.14,
      primaryRgb: hexToRgb01('#a898b0'),
      secondaryRgb: hexToRgb01('#8c2c3c'),
      accentRgb: hexToRgb01('#da3244'),
      metalRgb: hexToRgb01('#f4c86c'),
      darkTintRgb: hexToRgb01('#402838'),
      hairRgb: hexToRgb01('#dce2f0'),
      faceMode: 'boss_sovereign',
      eyeRgb: hexToRgb01('#ff4458'),
      foreheadMarkRgb: hexToRgb01('#ff3850'),
      darkLift: 0.16,
      saturationBoost: 1.20,
      patternKind: 'shanwen',
      patternStrength: 0.50,
      roughness: 0.42,
      metalness: 0.34,
      envMapIntensity: 0.90,
      hideGourd: true,
    };
  }
  return {
    rimHex: '#b4ecfa',
    rimStrength: 0.14,
    emissiveHex: '#000000',
    emissiveIntensity: 0.0,
    primaryRgb: hexToRgb01(skinVisual.primaryHex),
    secondaryRgb: hexToRgb01(skinVisual.secondaryHex),
    accentRgb: hexToRgb01(skinVisual.accentHex),
    metalRgb: hexToRgb01(skinVisual.bronzeHex),
    darkTintRgb: hexToRgb01(skinVisual.trimHex),
    darkLift: 0.04,
    saturationBoost: 1.0,
    roughness: 0.64,
    metalness: 0.08,
    envMapIntensity: 0.68,
  };
}

// ============================================================================
// Detail Pattern Preloader (Shanwen / Iron / Brocade) & UV-to-3D Position Atlas
// ============================================================================

interface DetailPatternBuffer {
  size: number;
  luma: Float32Array;
  gradX: Float32Array;
  gradY: Float32Array;
}

const DETAIL_PATTERNS: Partial<Record<Exclude<PatternKind, 'none'>, DetailPatternBuffer>> = {};
let DETAIL_PATTERNS_PROMISE: Promise<void> | null = null;

function loadImageToPatternBuffer(url: string, size = 256): Promise<DetailPatternBuffer | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const px = ctx.getImageData(0, 0, size, size).data;
        const luma = new Float32Array(size * size);
        for (let i = 0; i < size * size; i++) {
          luma[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
        }
        const gradX = new Float32Array(size * size);
        const gradY = new Float32Array(size * size);
        for (let y = 0; y < size; y++) {
          const ym = (y - 1 + size) % size;
          const yp = (y + 1) % size;
          for (let x = 0; x < size; x++) {
            const xm = (x - 1 + size) % size;
            const xp = (x + 1) % size;
            gradX[y * size + x] = luma[y * size + xp] - luma[y * size + xm];
            gradY[y * size + x] = luma[yp * size + x] - luma[ym * size + x];
          }
        }
        resolve({ size, luma, gradX, gradY });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function ensureDetailPatternsLoaded(): Promise<void> {
  if (DETAIL_PATTERNS_PROMISE) return DETAIL_PATTERNS_PROMISE;
  DETAIL_PATTERNS_PROMISE = Promise.all([
    loadImageToPatternBuffer(shanwenUrl, 256).then((b) => {
      if (b) DETAIL_PATTERNS.shanwen = b;
    }),
    loadImageToPatternBuffer(ironArmorUrl, 256).then((b) => {
      if (b) DETAIL_PATTERNS.iron = b;
    }),
    loadImageToPatternBuffer(hanfuBrocadeUrl, 256).then((b) => {
      if (b) DETAIL_PATTERNS.brocade = b;
    }),
  ]).then(() => {});
  return DETAIL_PATTERNS_PROMISE;
}

interface UvPositionAtlas {
  size: number;
  data: Float32Array; // [x, y, z, valid] * size * size
}

function buildUvPositionAtlas(geo: THREE.BufferGeometry, flipY: boolean, size = 512): UvPositionAtlas {
  const data = new Float32Array(size * size * 4);
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!pos || !uv) return { size, data };

  const idx = geo.index;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  const maxIdx = size - 1;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const u0 = uv.getX(i0) * maxIdx;
    const v0 = (flipY ? 1 - uv.getY(i0) : uv.getY(i0)) * maxIdx;
    const u1 = uv.getX(i1) * maxIdx;
    const v1 = (flipY ? 1 - uv.getY(i1) : uv.getY(i1)) * maxIdx;
    const u2 = uv.getX(i2) * maxIdx;
    const v2 = (flipY ? 1 - uv.getY(i2) : uv.getY(i2)) * maxIdx;

    const minX = Math.max(0, Math.floor(Math.min(u0, u1, u2)));
    const maxX = Math.min(maxIdx, Math.ceil(Math.max(u0, u1, u2)));
    const minY = Math.max(0, Math.floor(Math.min(v0, v1, v2)));
    const maxY = Math.min(maxIdx, Math.ceil(Math.max(v0, v1, v2)));

    const denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(denom) < 1e-6) continue;
    const invD = 1 / denom;

    const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
    const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
    const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const w0 = ((v1 - v2) * (px - u2) + (u2 - u1) * (py - v2)) * invD;
        const w1 = ((v2 - v0) * (px - u2) + (u0 - u2) * (py - v2)) * invD;
        const w2 = 1 - w0 - w1;
        if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) {
          const off = (py * size + px) * 4;
          data[off] = w0 * x0 + w1 * x1 + w2 * x2;
          data[off + 1] = w0 * y0 + w1 * y1 + w2 * y2;
          data[off + 2] = w0 * z0 + w1 * z1 + w2 * z2;
          data[off + 3] = 1;
        }
      }
    }
  }

  // 2 passes of 4-neighbor dilation to cover UV seam gutter texels cleanly
  const scratch = new Float32Array(data.length);
  for (let pass = 0; pass < 2; pass++) {
    scratch.set(data);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const off = (y * size + x) * 4;
        if (data[off + 3] > 0.5) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        const nbs = [off - 4, off + 4, off - size * 4, off + size * 4];
        for (const n of nbs) {
          if (data[n + 3] > 0.5) {
            sx += data[n];
            sy += data[n + 1];
            sz += data[n + 2];
            cnt++;
          }
        }
        if (cnt > 0) {
          scratch[off] = sx / cnt;
          scratch[off + 1] = sy / cnt;
          scratch[off + 2] = sz / cnt;
          scratch[off + 3] = 1;
        }
      }
    }
    data.set(scratch);
  }

  return { size, data };
}

const TINTED_ALBEDO_CACHE = new Map<string, THREE.CanvasTexture>();
const PATTERN_NORMAL_CACHE = new Map<string, THREE.CanvasTexture>();

/**
 * Subtle portrait micro-contrast & eye-definition polish strictly inside Li Xiaoyao's 3D face zone
 * (leaves his signature azure-white-gold robes & all 5+ skins 100% untouched!).
 */
function getOrCreatePolishedXiaoyaoBaseAlbedo(
  baseTex: THREE.Texture,
  posAtlas: UvPositionAtlas | null,
): THREE.Texture {
  if (!posAtlas) return baseTex;
  const cacheKey = `${baseTex.uuid}__xiaoyao_hd_face_v1`;
  const cached = TINTED_ALBEDO_CACHE.get(cacheKey);
  if (cached) return cached;

  const img = baseTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') return baseTex;
  const rawW = 'width' in img ? img.width : 0;
  const rawH = 'height' in img ? img.height : 0;
  if (!rawW || !rawH) return baseTex;

  const maxDim = 2048;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(64, Math.round(rawW * scale));
  const h = Math.max(64, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return baseTex;

  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const srcCopy = new Uint8ClampedArray(data);

  const aSize = posAtlas.size;
  const aData = posAtlas.data;

  for (let py = 1; py < h - 1; py++) {
    const ay = Math.min(aSize - 1, Math.floor((py / h) * aSize));
    for (let px = 1; px < w - 1; px++) {
      const ax = Math.min(aSize - 1, Math.floor((px / w) * aSize));
      const aOff = (ay * aSize + ax) * 4;
      if (aData[aOff + 3] < 0.5) continue;
      const vx = aData[aOff];
      const vy = aData[aOff + 1];
      const vz = aData[aOff + 2];
      const absX = Math.abs(vx);
      if (vy < 1.49 || vy > 1.69 || vz < 0.012 || absX > 0.096) continue;

      const i = (py * w + px) * 4;
      const r0 = srcCopy[i] / 255;
      const g0 = srcCopy[i + 1] / 255;
      const b0 = srcCopy[i + 2] / 255;

      // Crisp local unsharp mask inside face & eyes (brings out brows, lashes, iris ring & lip edge cleanly)
      const iL = i - 4;
      const iR = i + 4;
      const iU = i - w * 4;
      const iD = i + w * 4;
      const blurR = (srcCopy[iL] + srcCopy[iR] + srcCopy[iU] + srcCopy[iD]) / (4 * 255);
      const blurG = (srcCopy[iL + 1] + srcCopy[iR + 1] + srcCopy[iU + 1] + srcCopy[iD + 1]) / (4 * 255);
      const blurB = (srcCopy[iL + 2] + srcCopy[iR + 2] + srcCopy[iU + 2] + srcCopy[iD + 2]) / (4 * 255);

      const inEyeBrowBand = vy >= 1.572 && vy <= 1.628 && vz > 0.042 && absX >= 0.012 && absX <= 0.058;
      const sharpGain = inEyeBrowBand ? 0.64 : 0.28;
      let r = clamp(r0 + (r0 - blurR) * sharpGain, 0, 1);
      let g = clamp(g0 + (g0 - blurG) * sharpGain, 0, 1);
      let b = clamp(b0 + (b0 - blurB) * sharpGain, 0, 1);

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (inEyeBrowBand && luma < 0.45) {
        // Deepen dark lash/brow/pupil micro-contrast so Li Xiaoyao's eyes & heroic brows pop up close
        const darkBoost = clamp((0.45 - luma) / 0.35, 0, 1) * 0.22;
        r *= 1 - darkBoost;
        g *= 1 - darkBoost;
        b *= 1 - darkBoost * 0.85;
      } else if (vy >= 1.530 && vy <= 1.558 && vz > 0.055 && absX < 0.022 && r > g + 0.025) {
        // Subtle healthy vitality on lips
        r = clamp(r * 1.035, 0, 1);
        g *= 0.975;
        b *= 0.975;
      } else if (luma > 0.60 && r > b + 0.02) {
        // Softly compress pale cheek/forehead highlight peaks with warm porcelain peach balance
        const hi = clamp((luma - 0.60) / 0.36, 0, 1);
        r *= 1 - hi * 0.045;
        g *= 1 - hi * 0.068;
        b *= 1 - hi * 0.088;
      }

      data[i] = Math.round(r * 255);
      data[i + 1] = Math.round(g * 255);
      data[i + 2] = Math.round(b * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = baseTex.flipY;
  tex.wrapS = baseTex.wrapS;
  tex.wrapT = baseTex.wrapT;
  tex.repeat.copy(baseTex.repeat);
  tex.offset.copy(baseTex.offset);
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  TINTED_ALBEDO_CACHE.set(cacheKey, tex);
  return tex;
}

function getOrCreateTintedAlbedo(
  baseTex: THREE.Texture,
  skinVisual: HeroSkinVisual,
  skinId: string,
  posAtlas: UvPositionAtlas | null,
): THREE.Texture {
  if (skinId === 'skin_xiaoyao') return getOrCreatePolishedXiaoyaoBaseAlbedo(baseTex, posAtlas);

  const cacheKey = `${baseTex.uuid}__${skinId}`;
  const cached = TINTED_ALBEDO_CACHE.get(cacheKey);
  if (cached) return cached;

  const img = baseTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') return baseTex;

  const rawW = 'width' in img ? img.width : 0;
  const rawH = 'height' in img ? img.height : 0;
  if (!rawW || !rawH) return baseTex;

  const maxDim = 2048;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(64, Math.round(rawW * scale));
  const h = Math.max(64, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return baseTex;

  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const preset = getSkinShaderPreset(skinVisual, skinId);

  const [pR, pG, pB] = preset.primaryRgb;
  const [sR, sG, sB] = preset.secondaryRgb;
  const [aR, aG, aB] = preset.accentRgb;
  const [mR, mG, mB] = preset.metalRgb;
  const [dR, dG, dB] = preset.darkTintRgb;
  const hairRgb = preset.hairRgb;
  const eyeRgb = preset.eyeRgb;
  const markRgb = preset.foreheadMarkRgb;
  const faceMode = preset.faceMode ?? 'original';
  const patKind = preset.patternKind ?? 'none';
  const patBuf = patKind !== 'none' ? DETAIL_PATTERNS[patKind] ?? null : null;
  const patStrength = preset.patternStrength ?? 0;
  const patRepeat = patKind === 'shanwen' ? 11.5 : patKind === 'iron' ? 9.5 : 7.5;
  const hideGourd = preset.hideGourd ?? false;

  const aSize = posAtlas ? posAtlas.size : 0;
  const aData = posAtlas ? posAtlas.data : null;

  for (let py = 0; py < h; py++) {
    const ay = aSize > 0 ? Math.min(aSize - 1, Math.floor((py / h) * aSize)) : 0;
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const delta = maxC - minC;
      const v = maxC;
      const s = maxC > 1e-4 ? delta / maxC : 0;

      let hue = 0;
      if (delta > 1e-4) {
        if (maxC === r) hue = 60 * (((g - b) / delta) % 6);
        else if (maxC === g) hue = 60 * ((b - r) / delta + 2);
        else hue = 60 * ((r - g) / delta + 4);
        if (hue < 0) hue += 360;
      }

      // Sample exact 3D body coordinates from baked UV-to-3D atlas!
      let vx = 0, vy = 1.0, vz = 0, hasPos = false;
      if (aData && aSize > 0) {
        const ax = Math.min(aSize - 1, Math.floor((px / w) * aSize));
        const off = (ay * aSize + ax) * 4;
        if (aData[off + 3] > 0.5) {
          vx = aData[off];
          vy = aData[off + 1];
          vz = aData[off + 2];
          hasPos = true;
        }
      }

      // 1. Detect anime/human peach skin pixels
      const isWarmHue = hue >= 5 && hue <= 44;
      const skinHueScore = isWarmHue
        ? smoothstep(5, 13, hue) * (1 - smoothstep(32, 44, hue))
        : 0;
      const skinSatScore = smoothstep(0.09, 0.17, s) * (1 - smoothstep(0.46, 0.62, s));
      const skinValScore = smoothstep(0.42, 0.56, v);
      const rgOrderScore = r > g && g > b - 0.04 ? 1 : 0;
      const skinMask = clamp(skinHueScore * skinSatScore * skinValScore * rgOrderScore, 0, 1);

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const absX = Math.abs(vx);

      // Protect Li Xiaoyao's face, hair, headband, and neck skin 100% untouched on ALL alternate skins
      // (works seamlessly for BOTH dual-primitive HD_Face + Body AND unified single-primitive 2K PBR GLBs!)
      if (skinId.startsWith('skin_') && ((hasPos && vy >= 1.46) || skinMask > 0.45)) {
        continue;
      }

      // 3D anatomical zone flags
      const inFaceZone = hasPos && vy >= 1.49 && vy <= 1.69 && vz > 0.012 && absX < 0.096;
      const inEyeBand = hasPos && vy >= 1.576 && vy <= 1.616 && vz > 0.044 && absX >= 0.014 && absX <= 0.056;
      const inForeheadMark = hasPos && vy >= 1.622 && vy <= 1.652 && vz > 0.052 && absX < 0.015;
      const inHairZone =
        hasPos &&
        (vy > 1.662 ||
          (vy > 1.24 && vy <= 1.68 && vz < -0.048 && absX < 0.15) ||
          (vy > 1.52 && absX > 0.070 && vz < 0.036));
      const inGourdZone = hasPos && hideGourd && vx < -0.135 && vy >= 0.78 && vy <= 1.07 && vz > -0.10;
      const inBodyClothArmor = hasPos && vy >= 0.12 && vy <= 1.49 && skinMask < 0.35;

      let outR = r;
      let outG = g;
      let outB = b;

      // (A) Face / Eye / Forehead Seal customization (preserves crisp sculpted features!)
      if (inFaceZone && (skinMask > 0.35 || inEyeBand || inForeheadMark)) {
        if (inForeheadMark && markRgb) {
          const dMark = Math.hypot(vx / 0.011, (vy - 1.637) / 0.012);
          const mAlpha = clamp(1 - smoothstep(0.45, 1.0, dMark), 0, 1) * 0.85;
          outR = lerp(outR, markRgb[0], mAlpha);
          outG = lerp(outG, markRgb[1], mAlpha);
          outB = lerp(outB, markRgb[2], mAlpha);
        }
        if (inEyeBand && eyeRgb && luma < 0.42 && skinMask < 0.35) {
          // Tint dark iris pixels cleanly to vibrant glowing character/boss eye color!
          const irisBlend = clamp((0.42 - luma) / 0.30, 0, 1) * 0.86;
          outR = lerp(outR, eyeRgb[0], irisBlend);
          outG = lerp(outG, eyeRgb[1], irisBlend);
          outB = lerp(outB, eyeRgb[2], irisBlend);
        } else if (skinMask > 0.35 && faceMode !== 'original') {
          let tr = r, tg = g, tb = b;
          if (faceMode === 'female_fair') {
            tr = clamp(r * 1.07 + 0.035, 0, 1);
            tg = clamp(g * 1.06 + 0.025, 0, 1);
            tb = clamp(b * 1.09 + 0.040, 0, 1);
            // Soft rosy cheek blush
            if (vy >= 1.54 && vy <= 1.58 && absX >= 0.022 && absX <= 0.062) {
              tr = clamp(tr + 0.045, 0, 1);
              tg = clamp(tg - 0.01, 0, 1);
            }
          } else if (faceMode === 'female_warm') {
            tr = clamp(r * 1.06 + 0.03, 0, 1);
            tg = clamp(g * 1.04 + 0.015, 0, 1);
            tb = clamp(b * 1.02 + 0.015, 0, 1);
          } else if (faceMode === 'cool_hero') {
            tr = clamp(r * 1.01 + 0.01, 0, 1);
            tg = clamp(g * 1.03 + 0.015, 0, 1);
            tb = clamp(b * 1.06 + 0.025, 0, 1);
          } else if (faceMode === 'elder_warm') {
            tr = clamp(r * 0.96, 0, 1);
            tg = clamp(g * 0.91, 0, 1);
            tb = clamp(b * 0.84, 0, 1);
          } else if (faceMode === 'warrior_fierce') {
            tr = clamp(r * 0.90, 0, 1);
            tg = clamp(g * 0.82, 0, 1);
            tb = clamp(b * 0.74, 0, 1);
          } else if (faceMode === 'elder_mystic') {
            tr = clamp(luma * 1.04 + 0.04, 0, 1);
            tg = clamp(luma * 1.02 + 0.03, 0, 1);
            tb = clamp(luma * 1.12 + 0.06, 0, 1);
          } else if (faceMode === 'demon_crimson') {
            tr = clamp(luma * 1.02 + 0.04, 0, 1);
            tg = clamp(luma * 0.88, 0, 1);
            tb = clamp(luma * 0.90, 0, 1);
          } else if (faceMode === 'boss_titan') {
            tr = clamp(luma * 1.04 + 0.02, 0, 1);
            tg = clamp(luma * 0.94, 0, 1);
            tb = clamp(luma * 0.78, 0, 1);
          } else if (faceMode === 'boss_phantom') {
            tr = clamp(luma * 0.94 + 0.03, 0, 1);
            tg = clamp(luma * 0.96 + 0.04, 0, 1);
            tb = clamp(luma * 1.18 + 0.08, 0, 1);
          } else if (faceMode === 'boss_inferno') {
            tr = clamp(luma * 1.06 + 0.05, 0, 1);
            tg = clamp(luma * 0.82, 0, 1);
            tb = clamp(luma * 0.72, 0, 1);
          } else if (faceMode === 'boss_celestial' || faceMode === 'boss_astral') {
            tr = clamp(luma * 1.05 + 0.06, 0, 1);
            tg = clamp(luma * 1.06 + 0.06, 0, 1);
            tb = clamp(luma * 1.14 + 0.09, 0, 1);
          } else {
            // boss_sovereign pale silver-violet visage
            tr = clamp(luma * 0.98 + 0.03, 0, 1);
            tg = clamp(luma * 0.94 + 0.02, 0, 1);
            tb = clamp(luma * 1.06 + 0.05, 0, 1);
          }
          const k = clamp(skinMask * 0.92, 0, 1);
          outR = lerp(outR, tr, k);
          outG = lerp(outG, tg, k);
          outB = lerp(outB, tb, k);
        }
        data[i] = Math.round(clamp(outR, 0, 1) * 255);
        data[i + 1] = Math.round(clamp(outG, 0, 1) * 255);
        data[i + 2] = Math.round(clamp(outB, 0, 1) * 255);
        continue;
      }

      // Protect non-face skin (hands/neck) cleanly while harmonizing subtly
      if (skinMask > 0.86) {
        if (faceMode === 'female_fair') {
          outR = clamp(r * 1.05 + 0.02, 0, 1);
          outG = clamp(g * 1.04 + 0.02, 0, 1);
          outB = clamp(b * 1.07 + 0.03, 0, 1);
        } else if (faceMode === 'boss_sovereign' || faceMode === 'boss_phantom' || faceMode === 'demon_crimson') {
          outR = lerp(r, luma * 0.98, 0.55);
          outG = lerp(g, luma * 0.92, 0.55);
          outB = lerp(b, luma * 1.02, 0.55);
        }
        data[i] = Math.round(clamp(outR, 0, 1) * 255);
        data[i + 1] = Math.round(clamp(outG, 0, 1) * 255);
        data[i + 2] = Math.round(clamp(outB, 0, 1) * 255);
        continue;
      }

      // (B) Hair zone recoloring (silky silver-white / chestnut / indigo / obsidian!)
      if (inHairZone && hairRgb && luma < 0.54 && skinMask < 0.25) {
        const strandShade = clamp(0.48 + luma * 1.75, 0.34, 1.24);
        outR = hairRgb[0] * strandShade;
        outG = hairRgb[1] * strandShade;
        outB = hairRgb[2] * strandShade;
        data[i] = Math.round(clamp(outR, 0, 1) * 255);
        data[i + 1] = Math.round(clamp(outG, 0, 1) * 255);
        data[i + 2] = Math.round(clamp(outB, 0, 1) * 255);
        continue;
      }

      // (C) Smoothly re-theme right-hip gourd into armored hip tasset / silk sash when hideGourd is active
      if (inGourdZone && hue >= 18 && hue <= 62 && s > 0.22) {
        const shade = clamp(0.42 + luma * 1.15, 0.28, 1.18);
        outR = lerp(dR, sR, 0.55) * shade;
        outG = lerp(dG, sG, 0.55) * shade;
        outB = lerp(dB, sB, 0.55) * shade;
      } else {
        // (D) Classify original fabric / armor / trim pixels smoothly
        const blueMask =
          smoothstep(150, 178, hue) * (1 - smoothstep(238, 265, hue)) * smoothstep(0.11, 0.24, s);
        const goldMask =
          smoothstep(26, 36, hue) * (1 - smoothstep(54, 66, hue)) * smoothstep(0.24, 0.42, s) * (1 - skinMask);
        const redHue = hue < 22 ? 1 - smoothstep(12, 22, hue) : smoothstep(330, 348, hue);
        const redMask = redHue * smoothstep(0.28, 0.45, s) * (1 - skinMask);
        const whiteMask = (1 - smoothstep(0.10, 0.24, s)) * smoothstep(0.46, 0.70, luma);
        const darkMask = (1 - smoothstep(0.18, 0.38, luma)) * (1 - blueMask * 0.65);

        const clothWeight = clamp(blueMask + goldMask + redMask + whiteMask + darkMask, 0, 1);
        if (clothWeight > 1e-3) {
          let tr = 0, tg = 0, tb = 0, wSum = 0;

          if (blueMask > 1e-3) {
            const shade = clamp(0.36 + luma * 1.34, 0.24, 1.32);
            tr += sR * shade * blueMask;
            tg += sG * shade * blueMask;
            tb += sB * shade * blueMask;
            wSum += blueMask;
          }
          if (goldMask > 1e-3) {
            const shade = clamp(0.42 + luma * 1.24, 0.28, 1.36);
            tr += mR * shade * goldMask;
            tg += mG * shade * goldMask;
            tb += mB * shade * goldMask;
            wSum += goldMask;
          }
          if (redMask > 1e-3) {
            const shade = clamp(0.36 + luma * 1.32, 0.24, 1.34);
            tr += aR * shade * redMask;
            tg += aG * shade * redMask;
            tb += aB * shade * redMask;
            wSum += redMask;
          }
          if (whiteMask > 1e-3) {
            const foldShade = clamp(0.48 + (luma - 0.34) * 1.12, 0.38, 1.22);
            tr += pR * foldShade * whiteMask;
            tg += pG * foldShade * whiteMask;
            tb += pB * foldShade * whiteMask;
            wSum += whiteMask;
          }
          if (darkMask > 1e-3) {
            const lifted = clamp(luma + preset.darkLift, 0.08, 0.68);
            const shade = 0.44 + lifted * 1.38;
            tr += dR * shade * darkMask;
            tg += dG * shade * darkMask;
            tb += dB * shade * darkMask;
            wSum += darkMask;
          }

          if (wSum > 1e-4) {
            const blend = clamp(clothWeight * 0.90, 0, 0.94) * (1 - skinMask);
            outR = lerp(r, tr / wSum, blend);
            outG = lerp(g, tg / wSum, blend);
            outB = lerp(b, tb / wSum, blend);
          }
        } else {
          const blend = 0.28 * (1 - skinMask);
          const shade = clamp(0.42 + luma * 1.12, 0.24, 1.22);
          outR = lerp(r, pR * shade, blend);
          outG = lerp(g, pG * shade, blend);
          outB = lerp(b, pB * shade, blend);
        }
      }

      // (E) True 3D cylindrical-projected Shanwen Armor / Forged Iron / Hanfu Brocade micro-texture relief!
      if (patBuf && patStrength > 0.01 && inBodyClothArmor) {
        const theta = Math.atan2(vx, vz) / (Math.PI * 2) + 0.5;
        const pu = ((theta * patRepeat) % 1 + 1) % 1;
        const pv = ((vy * patRepeat * 0.68) % 1 + 1) % 1;
        const pIdx =
          Math.min(patBuf.size - 1, Math.floor(pv * patBuf.size)) * patBuf.size +
          Math.min(patBuf.size - 1, Math.floor(pu * patBuf.size));
        const patLuma = patBuf.luma[pIdx];
        const mod = 1.0 + (patLuma - 0.5) * patStrength * 1.45;
        outR *= mod;
        outG *= mod;
        outB *= mod;
        // Subtle metallic specular edge gleam along raised mountain-scale / iron edges
        if ((patKind === 'shanwen' || patKind === 'iron') && patLuma > 0.62) {
          const glint = (patLuma - 0.62) * patStrength * 0.65;
          outR += mR * glint;
          outG += mG * glint;
          outB += mB * glint;
        }
      }

      data[i] = Math.round(clamp(outR, 0, 1) * 255);
      data[i + 1] = Math.round(clamp(outG, 0, 1) * 255);
      data[i + 2] = Math.round(clamp(outB, 0, 1) * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = baseTex.flipY;
  tex.wrapS = baseTex.wrapS;
  tex.wrapT = baseTex.wrapT;
  tex.repeat.copy(baseTex.repeat);
  tex.offset.copy(baseTex.offset);
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  TINTED_ALBEDO_CACHE.set(cacheKey, tex);
  return tex;
}

function getOrCreatePatternNormalMap(
  baseNormal: THREE.Texture | null,
  patternKind: PatternKind,
  posAtlas: UvPositionAtlas | null,
): THREE.Texture | null {
  if (!baseNormal || patternKind === 'none' || !posAtlas) return baseNormal;
  const patBuf = DETAIL_PATTERNS[patternKind];
  if (!patBuf) return baseNormal;

  const key = `${baseNormal.uuid}__nrm_${patternKind}`;
  const cached = PATTERN_NORMAL_CACHE.get(key);
  if (cached) return cached;

  const img = baseNormal.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') return baseNormal;
  const rawW = 'width' in img ? img.width : 0;
  const rawH = 'height' in img ? img.height : 0;
  if (!rawW || !rawH) return baseNormal;

  const w = Math.min(512, rawW);
  const h = Math.min(512, rawH);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return baseNormal;

  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const aSize = posAtlas.size;
  const aData = posAtlas.data;
  const patRepeat = patternKind === 'shanwen' ? 11.5 : patternKind === 'iron' ? 9.5 : 7.5;
  const bumpGain = patternKind === 'shanwen' ? 1.55 : patternKind === 'iron' ? 1.35 : 0.72;

  for (let py = 0; py < h; py++) {
    const ay = Math.min(aSize - 1, Math.floor((py / h) * aSize));
    for (let px = 0; px < w; px++) {
      const ax = Math.min(aSize - 1, Math.floor((px / w) * aSize));
      const aOff = (ay * aSize + ax) * 4;
      if (aData[aOff + 3] < 0.5) continue;
      const vx = aData[aOff];
      const vy = aData[aOff + 1];
      const vz = aData[aOff + 2];
      if (vy < 0.12 || vy > 1.48) continue;

      const theta = Math.atan2(vx, vz) / (Math.PI * 2) + 0.5;
      const pu = ((theta * patRepeat) % 1 + 1) % 1;
      const pv = ((vy * patRepeat * 0.68) % 1 + 1) % 1;
      const pIdx =
        Math.min(patBuf.size - 1, Math.floor(pv * patBuf.size)) * patBuf.size +
        Math.min(patBuf.size - 1, Math.floor(pu * patBuf.size));

      const i = (py * w + px) * 4;
      const nx = d[i] / 127.5 - 1.0 + patBuf.gradX[pIdx] * bumpGain;
      const ny = d[i + 1] / 127.5 - 1.0 + patBuf.gradY[pIdx] * bumpGain;
      const nz = Math.max(0.25, d[i + 2] / 127.5 - 1.0);
      const invLen = 1 / Math.hypot(nx, ny, nz);
      d[i] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = baseNormal.flipY;
  tex.wrapS = baseNormal.wrapS;
  tex.wrapT = baseNormal.wrapT;
  tex.repeat.copy(baseNormal.repeat);
  tex.offset.copy(baseNormal.offset);
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  PATTERN_NORMAL_CACHE.set(key, tex);
  return tex;
}

// ============================================================================
// Cached 3D Anatomical Body-Build Morphing (Zero Per-Spawn Overhead!)
// ============================================================================

function morphGlbGeometryForBuild(
  baseGeo: THREE.BufferGeometry,
  build: GlbBodyBuild,
  restPositions: Record<HeroBoneName, THREE.Vector3>,
  landmarks: HeroGlbLandmarks,
): THREE.BufferGeometry {
  if (build === 'hero_male') return baseGeo;

  const geo = baseGeo.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const absX = Math.abs(x);

    // Smoothly tuck right-hip wine gourd on non-gourd builds (keep arms outside |x| > 0.27 untouched!)
    const tuckGourd = build !== 'elder_master';
    if (tuckGourd && x < -0.145 && x > -0.285 && y > 0.78 && y < 1.07 && z > -0.10) {
      const gx = smoothstep(-0.145, -0.195, x) * (1 - smoothstep(-0.245, -0.285, x));
      const gy = smoothstep(0.78, 0.86, y) * (1 - smoothstep(1.00, 1.07, y));
      const gMask = gx * gy;
      x = lerp(x, -0.152, gMask * 0.62);
      z = lerp(z, z * 0.78, gMask * 0.50);
    }

    // Core torso mask keeps outer hands/wrists aligned with exact 19-bone IK hand sockets
    const torsoCore = 1 - smoothstep(0.22, 0.34, absX);

    if (build === 'hero_female') {
      // Graceful Donghua heroine sculpt: slimmer shoulders, cinched waist, subtle feminine chest, flared fairy skirt!
      const shBand = smoothstep(1.20, 1.32, y) * (1 - smoothstep(1.44, 1.52, y)) * torsoCore;
      const waistBand = smoothstep(0.92, 1.04, y) * (1 - smoothstep(1.16, 1.28, y)) * torsoCore;
      const skirtBand = smoothstep(0.14, 0.34, y) * (1 - smoothstep(0.76, 0.94, y));
      const chestFront =
        smoothstep(1.16, 1.24, y) *
        (1 - smoothstep(1.30, 1.38, y)) *
        smoothstep(0.02, 0.08, z) *
        (1 - smoothstep(0.08, 0.15, absX));

      x *= 1 - shBand * 0.11 - waistBand * 0.15 + skirtBand * 0.12;
      z *= 1 - waistBand * 0.11 + skirtBand * 0.13;
      z += chestFront * 0.016;
      // Slightly soften jaw corner for delicate feminine anime face
      if (y > 1.50 && y < 1.60 && z > 0.01 && absX < 0.09) {
        x *= 0.95;
      }
    } else if (build === 'elder_master') {
      // Dignified tall Daoist wide-sleeve & flowing long-robe silhouette
      const skirtBand = smoothstep(0.10, 0.32, y) * (1 - smoothstep(0.78, 0.96, y));
      const sleeveDrop = smoothstep(0.22, 0.32, absX) * smoothstep(0.92, 1.06, y) * (1 - smoothstep(1.24, 1.36, y));
      x *= 1 + skirtBand * 0.09;
      z *= 1 + skirtBand * 0.09;
      y -= sleeveDrop * 0.028;
    } else if (build === 'armored_vanguard') {
      // Sturdy armored soldier torso, broader pauldrons & armored greaves
      const upperBand = smoothstep(1.06, 1.26, y) * (1 - smoothstep(1.46, 1.54, y)) * torsoCore;
      const lowerBand = smoothstep(0.06, 0.24, y) * (1 - smoothstep(0.76, 0.92, y));
      x *= 1 + upperBand * 0.11 + lowerBand * 0.05;
      z *= 1 + upperBand * 0.10 + lowerBand * 0.06;
    } else if (build === 'heavy_general') {
      // Heavy muscular Demon General V-taper & broad chestplate
      const upperBand = smoothstep(1.04, 1.26, y) * (1 - smoothstep(1.48, 1.56, y)) * torsoCore;
      const lowerBand = smoothstep(0.06, 0.24, y) * (1 - smoothstep(0.80, 0.96, y));
      x *= 1 + upperBand * 0.17 + lowerBand * 0.08;
      z *= 1 + upperBand * 0.15 + lowerBand * 0.09;
    } else if (build === 'sovereign_boss') {
      // Towering Demon Sovereign broad heroic chest, armored mantle & powerful stance
      const upperBand = smoothstep(1.02, 1.26, y) * (1 - smoothstep(1.48, 1.56, y)) * torsoCore;
      const mantleBand = smoothstep(0.08, 0.28, y) * (1 - smoothstep(0.82, 0.98, y));
      x *= 1 + upperBand * 0.22 + mantleBand * 0.11;
      z *= 1 + upperBand * 0.18 + mantleBand * 0.11;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  computeAnatomicalSkinWeights(geo, restPositions, landmarks);
  return geo;
}

// ============================================================================
// Shared Async GLB Template Loader & Normalizer (Fetched Once Across Instances)
// ============================================================================

interface HeroGlbTemplatePart {
  name: string;
  isHdFace: boolean;
  vroidRole: VroidMaterialRole;
  hasFullPbrMaps: boolean;
  geometry: THREE.BufferGeometry;
  morphTargetDictionary: Record<string, number> | null;
  baseMaterial: THREE.MeshPhysicalMaterial;
  originalMap: THREE.Texture | null;
  originalNormalMap: THREE.Texture | null;
  posAtlas: UvPositionAtlas | null;
  morphedByBuild: Partial<Record<GlbBodyBuild, THREE.BufferGeometry>>;
}

interface HeroGlbTemplate {
  parts: HeroGlbTemplatePart[];
  triangles: number;
  landmarks: HeroGlbLandmarks;
  restPositions: Record<HeroBoneName, THREE.Vector3>;
  nativeTextures: boolean;
}

interface TemplateLoadSpec {
  modelUrl: string;
  targetHeight: number;
  bodyBuild: GlbBodyBuild;
  flowingSkirt: boolean;
  nativeTextures: boolean;
  emissiveLiftHex: string;
  emissiveLift: number;
}

const TEMPLATE_PROMISE_CACHE = new Map<string, Promise<HeroGlbTemplate>>();
const TEMPLATE_FAILED_CACHE = new Set<string>();

function resolveHeroGlbUrl(modelUrl = 'models/lixiaoyao.glb'): string {
  const clean =
    modelUrl.startsWith('./') || modelUrl.startsWith('/') || /^https?:\/\//i.test(modelUrl)
      ? modelUrl
      : `./${modelUrl}`;
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL(clean, window.location.href).href;
    } catch {
      return clean;
    }
  }
  return clean;
}

function getTemplateCacheKey(spec: TemplateLoadSpec): string {
  const url = resolveHeroGlbUrl(spec.modelUrl);
  return `${url}::${spec.targetHeight.toFixed(3)}::${spec.bodyBuild}::${spec.flowingSkirt ? 'skirt' : 'std'}::${spec.nativeTextures ? 'native' : 'tint'}`;
}

function loadHeroGlbTemplate(spec: TemplateLoadSpec): Promise<HeroGlbTemplate> {
  const cacheKey = getTemplateCacheKey(spec);
  const existing = TEMPLATE_PROMISE_CACHE.get(cacheKey);
  if (existing) return existing;

  const url = resolveHeroGlbUrl(spec.modelUrl);
  const loader = new GLTFLoader();
  const patternPreload = spec.nativeTextures ? Promise.resolve() : ensureDetailPatternsLoaded();

  const promise = new Promise<HeroGlbTemplate>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        patternPreload
          .catch(() => {})
          .finally(() => {
            try {
              gltf.scene.updateMatrixWorld(true);
              const rawParts: Array<{
                name: string;
                geometry: THREE.BufferGeometry;
                material: THREE.Material;
                vroidRole: VroidMaterialRole;
                morphTargetDictionary: Record<string, number> | null;
              }> = [];

              gltf.scene.traverse((obj) => {
                if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
                const geo = obj.geometry.clone();
                // Preserve morph target deltas accurately across GLTF node transforms!
                applyMatrix4ToGeometryAndMorphs(geo, obj.matrixWorld);
                const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
                if (!mat) return;
                const partName = obj.name || `hero_part_${rawParts.length}`;
                const vroidRole = classifyVroidRole(mat.name || '', partName);
                let morphDict: Record<string, number> | null = obj.morphTargetDictionary
                  ? { ...obj.morphTargetDictionary }
                  : null;
                const targetNames = (geo.userData as { targetNames?: unknown } | undefined)?.targetNames;
                if (!morphDict && Array.isArray(targetNames) && targetNames.length > 0) {
                  morphDict = {};
                  for (let ti = 0; ti < targetNames.length; ti++) {
                    morphDict[String(targetNames[ti])] = ti;
                  }
                }
                rawParts.push({
                  name: partName,
                  geometry: geo,
                  material: mat,
                  vroidRole,
                  morphTargetDictionary: morphDict,
                });
              });

              if (rawParts.length === 0) {
                throw new Error(`${spec.modelUrl} contains no meshes`);
              }

              // Compute overall bounding box across all meshes
              const box = new THREE.Box3();
              const vTmp = new THREE.Vector3();
              for (const part of rawParts) {
                const pos = part.geometry.attributes.position as THREE.BufferAttribute;
                for (let i = 0; i < pos.count; i++) {
                  vTmp.fromBufferAttribute(pos, i);
                  box.expandByPoint(vTmp);
                }
              }

              const rawSize = new THREE.Vector3();
              box.getSize(rawSize);
              if (rawSize.y < 1e-4) {
                throw new Error(`${spec.modelUrl} has degenerate height`);
              }

              const rawCenter = new THREE.Vector3();
              box.getCenter(rawCenter);
              const isLegacyXiaoyao = !spec.nativeTextures;
              const alreadyNormalized =
                isLegacyXiaoyao &&
                Math.abs(box.min.y) < 0.015 &&
                Math.abs(rawSize.y - spec.targetHeight) < 0.025 &&
                Math.abs(rawCenter.x) < 0.04 &&
                Math.abs(rawCenter.z) < 0.04;

              let normMatrix: THREE.Matrix4 | null = null;
              if (!alreadyNormalized) {
                const yLow = box.min.y + rawSize.y * 0.08;
                const yHigh = box.min.y + rawSize.y * 0.72;
                let sumX = 0;
                let sumZ = 0;
                let coreCount = 0;
                for (const part of rawParts) {
                  const pos = part.geometry.attributes.position as THREE.BufferAttribute;
                  for (let i = 0; i < pos.count; i++) {
                    const py = pos.getY(i);
                    if (py >= yLow && py <= yHigh) {
                      sumX += pos.getX(i);
                      sumZ += pos.getZ(i);
                      coreCount++;
                    }
                  }
                }
                const centerX = coreCount > 16 ? sumX / coreCount : rawCenter.x;
                const centerZ = coreCount > 16 ? sumZ / coreCount : rawCenter.z;
                const scaleFactor = spec.targetHeight / rawSize.y;
                normMatrix = new THREE.Matrix4()
                  .makeScale(scaleFactor, scaleFactor, scaleFactor)
                  .multiply(new THREE.Matrix4().makeTranslation(-centerX, -box.min.y, -centerZ));
              }

              let triangles = 0;
              const normalizedGeos: THREE.BufferGeometry[] = [];
              const geoVroidRoles: VroidMaterialRole[] = [];
              for (const part of rawParts) {
                if (normMatrix) {
                  applyMatrix4ToGeometryAndMorphs(part.geometry, normMatrix);
                }
                if (!part.geometry.attributes.normal) {
                  part.geometry.computeVertexNormals();
                }
                part.geometry.computeBoundingBox();
                part.geometry.computeBoundingSphere();
                normalizedGeos.push(part.geometry);
                geoVroidRoles.push(part.vroidRole);
                triangles += part.geometry.index
                  ? Math.floor(part.geometry.index.count / 3)
                  : Math.floor(part.geometry.attributes.position.count / 3);
              }

              const baseLandmarks = isLegacyXiaoyao
                ? DEFAULT_HERO_GLB_LANDMARKS
                : buildBaseLandmarksForBuild(spec.targetHeight, spec.bodyBuild);
              const landmarks = resolveCalibratedLandmarks(normalizedGeos, baseLandmarks, isLegacyXiaoyao);
              const restPositions = buildRestPositions(landmarks);

              // Cross-Primitive Unified Skin Weight Welding: weld Body + HD_Face / VRoid_Face neck boundary vertices
              // into ONE shared vertex cloud & adjacency graph, while locking VRoid eyes/lashes/brows/bangs 100% to Head!
              computeUnifiedAnatomicalSkinWeights(
                normalizedGeos,
                restPositions,
                landmarks,
                spec.flowingSkirt,
                geoVroidRoles,
              );

              const templateParts: HeroGlbTemplatePart[] = rawParts.map((part) => {
                const srcMat = part.material as THREE.MeshStandardMaterial;
                const srcMatName = srcMat.name || '';
                const isHdFace =
                  srcMatName === 'HD_Face' ||
                  srcMatName.toLowerCase().includes('hd_face') ||
                  part.name === 'HD_Face' ||
                  part.name.toLowerCase().includes('hd_face');

                const srcIsStd = srcMat instanceof THREE.MeshStandardMaterial;
                const srcMap = 'map' in srcMat ? ((srcMat as { map?: THREE.Texture | null }).map ?? null) : null;
                const srcNormalMap = srcIsStd ? (srcMat.normalMap ?? null) : null;
                const srcRoughnessMap = srcIsStd ? (srcMat.roughnessMap ?? null) : null;
                const srcMetalnessMap = srcIsStd ? (srcMat.metalnessMap ?? null) : null;
                const srcAoMap = srcIsStd ? (srcMat.aoMap ?? null) : null;
                const srcEmissiveMap = srcIsStd ? (srcMat.emissiveMap ?? null) : null;
                const srcAlphaMap = srcIsStd ? (srcMat.alphaMap ?? null) : null;
                const srcRoughness = srcIsStd ? srcMat.roughness : 0.62;
                const srcMetalness = srcIsStd ? srcMat.metalness : 0.10;
                const hasFullPbrMaps = Boolean(srcRoughnessMap || srcMetalnessMap);

                // Upgrade ALL GLB primitives cleanly to MeshPhysicalMaterial (supports silk sheen, clearcoat,
                // studio PMREM metallic reflections, and composable Skin SSS + Silhouette Rim with 0 warnings!)
                const physMat = new THREE.MeshPhysicalMaterial({
                  name: srcMatName || part.name,
                  color: '#ffffff',
                  map: srcMap,
                  normalMap: srcNormalMap,
                  roughnessMap: srcRoughnessMap,
                  metalnessMap: srcMetalnessMap,
                  aoMap: srcAoMap,
                  aoMapIntensity: srcIsStd ? srcMat.aoMapIntensity : 1.0,
                  emissiveMap: srcEmissiveMap,
                  alphaMap: srcAlphaMap,
                  alphaTest: srcMat.alphaTest ?? 0,
                  transparent: srcMat.transparent ?? false,
                  opacity: srcMat.opacity ?? 1,
                  roughness: srcRoughness,
                  metalness: srcMetalness,
                  side: THREE.FrontSide,
                });
                if (srcIsStd && srcMat.normalScale) {
                  physMat.normalScale.copy(srcMat.normalScale);
                }

                // Maximize sampling crispness across BOTH 2K Body AND HD_Face maps!
                if (physMat.map) {
                  physMat.map.colorSpace = THREE.SRGBColorSpace;
                  physMat.map.anisotropy = 16;
                  physMat.map.minFilter = THREE.LinearMipmapLinearFilter;
                  physMat.map.magFilter = THREE.LinearFilter;
                  physMat.map.generateMipmaps = true;
                  physMat.map.needsUpdate = true;
                }
                if (physMat.normalMap) {
                  physMat.normalMap.anisotropy = 8;
                  if (isHdFace) {
                    physMat.normalScale.set(0.45, 0.45);
                  } else if (hasFullPbrMaps) {
                    const ns = clamp(physMat.normalScale.x || 0.72, 0.48, 0.85);
                    physMat.normalScale.set(ns, ns);
                  }
                }
                if (physMat.roughnessMap) {
                  physMat.roughnessMap.anisotropy = 8;
                }
                if (physMat.metalnessMap) {
                  physMat.metalnessMap.anisotropy = 8;
                }

                const vroidRole = part.vroidRole;

                if (vroidRole === 'face') {
                  // Flagship VRoid Anime/Donghua Luminous Porcelain Skin (receiveShadow=false applied on SkinnedMesh)
                  physMat.color.set('#f2eae4');
                  physMat.roughness = 0.72;
                  physMat.metalness = 0.0;
                  physMat.envMapIntensity = 0.34;
                  physMat.sheen = 0.20;
                  physMat.sheenRoughness = 0.74;
                  physMat.sheenColor = new THREE.Color('#ffd8c8');
                  physMat.clearcoat = 0.0;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#f8e2d8');
                  physMat.emissiveIntensity = 0.06;
                } else if (vroidRole === 'mouth') {
                  // Clean natural matte oral cavity (receiveShadow=false, protected from skin tinting & hit flash!)
                  physMat.color.set('#ebe4e0');
                  physMat.roughness = 0.76;
                  physMat.metalness = 0.0;
                  physMat.envMapIntensity = 0.25;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#f5ded8');
                  physMat.emissiveIntensity = 0.04;
                } else if (vroidRole === 'mask') {
                  // Sleek 3D curved metallic obsidian-silver-jade half-mask (honors embedded normal/MR maps 1:1!)
                  physMat.color.set('#f0f4f8');
                  physMat.envMapIntensity = 1.05;
                  physMat.roughness = physMat.roughnessMap
                    ? clamp(srcRoughness ?? 1.0, 0.85, 1.0)
                    : clamp(srcRoughness ?? 0.25, 0.18, 0.42);
                  physMat.metalness = physMat.metalnessMap
                    ? clamp(srcMetalness ?? 1.0, 0.80, 1.0)
                    : clamp(srcMetalness ?? 0.85, 0.65, 0.96);
                  physMat.clearcoat = 0.22;
                  physMat.clearcoatRoughness = 0.20;
                  physMat.side = THREE.DoubleSide;
                  if (physMat.normalMap) {
                    const ns = clamp(physMat.normalScale.x || 0.75, 0.50, 0.90);
                    physMat.normalScale.set(ns, ns);
                  }
                } else if (vroidRole === 'eye_white') {
                  // Clean luminous sclera so eye whites NEVER turn muddy gray
                  physMat.color.set('#ffffff');
                  physMat.roughness = 0.35;
                  physMat.metalness = 0.0;
                  physMat.envMapIntensity = 0.35;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#ffffff');
                  physMat.emissiveIntensity = 0.10;
                } else if (vroidRole === 'eye_iris') {
                  // Sparkling jewel irises with glossy cornea clearcoat & subtle self-luminance
                  physMat.color.set('#ffffff');
                  physMat.roughness = 0.08;
                  physMat.metalness = 0.0;
                  physMat.clearcoat = 1.0;
                  physMat.clearcoatRoughness = 0.05;
                  physMat.envMapIntensity = 1.1;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#ffffff');
                  physMat.emissiveIntensity = 0.22;
                } else if (vroidRole === 'eye_highlight') {
                  // Crisp starlight cornea catchlights cleanly layered over iris
                  physMat.color.set('#ffffff');
                  physMat.transparent = true;
                  physMat.alphaTest = 0;
                  physMat.depthWrite = false;
                  physMat.roughness = 0.10;
                  physMat.metalness = 0.0;
                  physMat.side = THREE.DoubleSide;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#ffffff');
                  physMat.emissiveIntensity = 0.55;
                } else if (vroidRole === 'eyelash') {
                  // Crisp 3D sculpted eyelashes, eyebrows & eyelines (zero dark alpha fringes!)
                  const isBlendAlpha = Boolean(srcMat.transparent);
                  physMat.color.set('#ffffff');
                  physMat.roughness = 0.65;
                  physMat.metalness = 0.0;
                  physMat.envMapIntensity = 0.25;
                  physMat.side = THREE.DoubleSide;
                  if (isBlendAlpha) {
                    physMat.transparent = true;
                    physMat.depthWrite = false;
                    physMat.alphaTest = 0.02;
                  } else {
                    physMat.transparent = false;
                    physMat.depthWrite = true;
                    physMat.alphaTest = 0.35;
                  }
                } else if (vroidRole === 'hair') {
                  // Silky multi-strand VRoid bangs/hair matching Xianxia silk sheen
                  const isBlendAlpha = Boolean(srcMat.transparent);
                  physMat.color.set('#ece8e4');
                  physMat.roughness = 0.42;
                  physMat.metalness = 0.08;
                  physMat.envMapIntensity = 0.62;
                  physMat.sheen = 0.35;
                  physMat.sheenRoughness = 0.45;
                  physMat.sheenColor = new THREE.Color('#c8e4ff');
                  physMat.clearcoat = 0.12;
                  physMat.clearcoatRoughness = 0.35;
                  physMat.side = THREE.DoubleSide;
                  if (isBlendAlpha) {
                    physMat.transparent = true;
                    physMat.alphaTest = 0.15;
                  } else {
                    physMat.transparent = false;
                    physMat.alphaTest = 0.38;
                  }
                } else if (isHdFace) {
                  // Dedicated Ultra-HD 1024x1024 Portrait Face PBR:
                  // Honor baked roughnessMap (0.16 glossy eyes, 0.24 lips, 0.62 skin, 0.46 hair) & metalnessMap
                  // (0.0 dielectric skin, metallic gold crowns / masks / helmets) at 1:1 fidelity + porcelain sheen!
                  physMat.color.set('#ece4de');
                  physMat.envMapIntensity = 0.48;
                  physMat.roughness = physMat.roughnessMap ? 1.0 : 0.62;
                  physMat.metalness = physMat.metalnessMap
                    ? clamp(srcMetalness ?? 0.25, 0.0, 0.45)
                    : clamp(srcMetalness ?? 0.04, 0.0, 0.08);
                  physMat.sheen = 0.22;
                  physMat.sheenRoughness = 0.72;
                  physMat.sheenColor = new THREE.Color('#ffd8c8');
                  physMat.clearcoat = 0.0;
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set('#f5ded4');
                  physMat.emissiveIntensity = 0.042;
                } else if (hasFullPbrMaps) {
                  // Next-Gen Full-Body 2K PBR (TRELLIS.2-4B / Hunyuan3D-2.1):
                  // Honor real embedded roughnessMap + metalnessMap 1:1 so gold/iron armor, jade buckles & silk shine!
                  physMat.color.set('#e8e3de');
                  physMat.envMapIntensity = 0.95;
                  physMat.roughness = physMat.roughnessMap
                    ? clamp(srcRoughness ?? 1.0, 0.88, 1.0)
                    : clamp(srcRoughness ?? 0.64, 0.48, 0.82);
                  physMat.metalness = physMat.metalnessMap
                    ? clamp(srcMetalness ?? 1.0, 0.80, 1.0)
                    : clamp(srcMetalness ?? 0.08, 0.0, 0.18);
                  physMat.sheen = 0.28;
                  physMat.sheenRoughness = 0.56;
                  physMat.sheenColor = new THREE.Color('#eaf2f8');
                  physMat.clearcoat = 0.08;
                  physMat.clearcoatRoughness = 0.36;
                  if (spec.nativeTextures && physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                    physMat.emissive.set(spec.emissiveLiftHex);
                    physMat.emissiveIntensity = Math.min(spec.emissiveLift, 0.030);
                  }
                } else if (spec.nativeTextures) {
                  // Legacy body texture without body PBR maps: calibrated matte-silk exposure + soft fabric sheen
                  physMat.color.set('#dbd6d2');
                  physMat.envMapIntensity = 0.66;
                  physMat.roughness = clamp(Math.max(0.66, srcRoughness ?? 0.66), 0.64, 0.84);
                  physMat.metalness = clamp(srcMetalness ?? 0.08, 0.0, 0.16);
                  physMat.sheen = 0.24;
                  physMat.sheenRoughness = 0.62;
                  physMat.sheenColor = new THREE.Color('#e6eef5');
                  if (physMat.map && !physMat.emissiveMap) {
                    physMat.emissiveMap = physMat.map;
                  }
                  physMat.emissive.set(spec.emissiveLiftHex);
                  physMat.emissiveIntensity = Math.min(spec.emissiveLift, 0.032);
                } else {
                  // Legacy Li Xiaoyao body skins without embedded body PBR maps: luminous matte-silk response
                  physMat.color.set('#f0eae5');
                  physMat.envMapIntensity = 0.66;
                  physMat.roughness = clamp(Math.max(0.66, srcRoughness ?? 0.66), 0.62, 0.86);
                  physMat.metalness = clamp(srcMetalness ?? 0.08, 0.0, 0.14);
                  physMat.sheen = 0.24;
                  physMat.sheenRoughness = 0.62;
                  physMat.sheenColor = new THREE.Color('#e6eef5');
                }
                physMat.needsUpdate = true;

                // Only build CPU UV-to-3D atlas for non-HD_Face / non-VRoid body primitives when Xiaoyao skin recoloring is enabled!
                const posAtlas =
                  !spec.nativeTextures && !isHdFace && vroidRole === null && physMat.map
                    ? buildUvPositionAtlas(part.geometry, physMat.map.flipY, 512)
                    : null;

                return {
                  name: part.name,
                  isHdFace,
                  vroidRole,
                  hasFullPbrMaps,
                  geometry: part.geometry,
                  morphTargetDictionary: part.morphTargetDictionary,
                  baseMaterial: physMat,
                  originalMap: physMat.map ?? null,
                  originalNormalMap: physMat.normalMap ?? null,
                  posAtlas,
                  morphedByBuild: { [spec.bodyBuild]: part.geometry },
                };
              });

              resolve({
                parts: templateParts,
                triangles,
                landmarks,
                restPositions,
                nativeTextures: spec.nativeTextures,
              });
            } catch (err) {
              TEMPLATE_FAILED_CACHE.add(cacheKey);
              TEMPLATE_PROMISE_CACHE.delete(cacheKey);
              reject(err);
            }
          });
      },
      undefined,
      (err) => {
        TEMPLATE_FAILED_CACHE.add(cacheKey);
        TEMPLATE_PROMISE_CACHE.delete(cacheKey);
        reject(err);
      },
    );
  });

  TEMPLATE_PROMISE_CACHE.set(cacheKey, promise);
  return promise;
}

function getGeometryForBuild(tpl: HeroGlbTemplate, part: HeroGlbTemplatePart, build: GlbBodyBuild): THREE.BufferGeometry {
  if (tpl.nativeTextures) return part.geometry;
  const existing = part.morphedByBuild[build];
  if (existing) return existing;
  const morphed = morphGlbGeometryForBuild(part.geometry, build, tpl.restPositions, tpl.landmarks);
  part.morphedByBuild[build] = morphed;
  return morphed;
}

// ============================================================================
// HeroGlbRig Instance: 19-Bone Skeleton, Sockets, Skin Theming & Pose Driver
// ============================================================================

const FALLBACK_SKIN_VISUAL: HeroSkinVisual = {
  primaryHex: '#dce8f2',
  robeInnerHex: '#eef4f8',
  secondaryHex: '#2d5c84',
  sheenHex: '#78d8e8',
  accentHex: '#b8322e',
  trimHex: '#253d56',
  bronzeHex: '#cfa85a',
};

export class HeroGlbRig {
  readonly root = new THREE.Group();
  readonly skeletonRoot = new THREE.Group();

  // Attachment sockets parented directly to live animated GLB bones
  readonly rightHandSocket = new THREE.Group();
  readonly leftHandSocket = new THREE.Group();
  readonly headSocket = new THREE.Group();
  readonly faceSocket = new THREE.Group();
  readonly backSocket = new THREE.Group();
  readonly chestSocket = new THREE.Group();
  readonly leftShoulderSocket = new THREE.Group();
  readonly rightShoulderSocket = new THREE.Group();
  readonly hipSocket = new THREE.Group();

  private loaded = false;
  private failed = false;
  private triangles = 0;

  private templateRef: HeroGlbTemplate | null = null;
  private landmarks: HeroGlbLandmarks = { ...DEFAULT_HERO_GLB_LANDMARKS };
  private restPositions: Record<HeroBoneName, THREE.Vector3> = buildRestPositions(DEFAULT_HERO_GLB_LANDMARKS);
  private restBoneDirs: Partial<Record<HeroBoneName, THREE.Vector3>> = {};
  private upperArmLen = 0.30;
  private foreArmLen = 0.28;
  private thighLen = 0.44;
  private shinLen = 0.41;

  private skeleton: THREE.Skeleton | null = null;
  private bones = {} as Record<HeroBoneName, THREE.Bone>;
  private skinnedMeshes: THREE.SkinnedMesh[] = [];
  private materials: THREE.MeshPhysicalMaterial[] = [];
  private partIsHdFace: boolean[] = [];
  private partVroidRoles: VroidMaterialRole[] = [];
  private partHasFullPbrMaps: boolean[] = [];
  private partBaseTransparent: boolean[] = [];
  private partBaseDepthWrite: boolean[] = [];
  private partBaseEmissiveColors: THREE.Color[] = [];
  private partBaseEmissiveIntensities: number[] = [];
  private partBaseRimStrengths: number[] = [];
  private originalMaps: Array<THREE.Texture | null> = [];
  private originalNormalMaps: Array<THREE.Texture | null> = [];
  private posAtlases: Array<UvPositionAtlas | null> = [];
  private rimHandles: Array<SilhouetteRimHandle | null> = [];

  // Real-time VRoid 3D eyelid blinking & facial expression morph bindings
  private readonly blinkDriver: VroidBlinkExpressionDriver;
  private morphBindings: Array<{
    mesh: THREE.SkinnedMesh;
    blinkIdx: number[];
    happyIdx: number[];
    angryIdx: number[];
  }> = [];
  private expressionOverride: { blink?: number; happy?: number; angry?: number } | null = null;
  private totalMorphTargetCount = 0;
  private lastPoseName: PoseName = 'idle';
  private lastElapsed = 0;

  private currentBodyBuild: GlbBodyBuild = 'hero_male';
  private currentSkinId = 'skin_xiaoyao';
  private currentSkinVisual: HeroSkinVisual | null = null;
  private readonly modelUrl: string;
  private readonly prototypeId: string | undefined;
  private readonly nativeTextures: boolean;
  private readonly targetHeight: number;
  private readonly flowingSkirt: boolean;
  private readonly poseProfile: GlbPoseProfile;
  private baseRimHex = '#b4ecfa';
  private baseRimStrength = 0.14;
  private baseEmissiveColor = new THREE.Color('#000000');
  private baseEmissiveIntensity = 0;
  private phase2Active = false;
  private currentOpacity = 1;
  private hasAppliedPose = false;
  private aspectScale = new THREE.Vector3(1, 1, 1);
  private baseRootScale = 1;

  // Smoothed animation state (prevents snapping between poses while staying razor-crisp in combat)
  private smPelvis = new THREE.Vector3();
  private smTorso = new THREE.Vector3(); // pitch, yaw, roll
  private smHeadYaw = 0;
  private smHeadPitch = 0;
  private smHeadRoll = 0;
  private smRHand = new THREE.Vector3(-0.30, 0.92, 0.14);
  private smLHand = new THREE.Vector3(0.28, 0.96, 0.14);
  private smSwordDir = new THREE.Vector3(-0.24, -0.42, 0.86);
  private smRFoot = new THREE.Vector3(-0.13, 0, -0.04);
  private smLFoot = new THREE.Vector3(0.14, 0, 0.06);

  // Reusable scratch math objects (zero per-frame GC allocations!)
  private readonly _vA = new THREE.Vector3();
  private readonly _vB = new THREE.Vector3();
  private readonly _vC = new THREE.Vector3();
  private readonly _vMid = new THREE.Vector3();
  private readonly _vEnd = new THREE.Vector3();
  private readonly _vPole = new THREE.Vector3();
  private readonly _vTarget = new THREE.Vector3();
  private readonly _vDir = new THREE.Vector3();
  private readonly _upY = new THREE.Vector3(0, 1, 0);
  private readonly _qParentInv = new THREE.Quaternion();
  private readonly _qSwing = new THREE.Quaternion();
  private readonly _qWorld = new THREE.Quaternion();
  private readonly _qSword = new THREE.Quaternion();
  private readonly _mInvRoot = new THREE.Matrix4();

  constructor(
    onReady?: () => void,
    onFail?: () => void,
    initialBodyBuild: GlbBodyBuild = 'hero_male',
    initialSkinId = 'skin_xiaoyao',
    options?: HeroGlbRigOptions,
  ) {
    this.currentBodyBuild = initialBodyBuild;
    this.currentSkinId = initialSkinId;
    this.modelUrl = options?.modelUrl ?? 'models/lixiaoyao.glb';
    this.prototypeId = options?.prototypeId;
    const isXiaoyaoModel = this.modelUrl.endsWith('lixiaoyao.glb');
    this.nativeTextures = options?.nativeTextures ?? !isXiaoyaoModel;
    this.targetHeight =
      options?.targetHeight ??
      (initialBodyBuild === 'hero_female' ? 1.72 : initialBodyBuild === 'sovereign_boss' ? 1.88 : 1.82);
    this.flowingSkirt = options?.flowingSkirt ?? false;
    this.poseProfile = options?.poseProfile ?? 'default';

    // Per-instance seeded organic blink driver so heroes/NPCs on screen never blink in unison
    let seedHash = 7331;
    const seedStr = `${this.modelUrl}:${this.prototypeId ?? initialSkinId}`;
    for (let si = 0; si < seedStr.length; si++) {
      seedHash = (seedHash * 31 + seedStr.charCodeAt(si)) & 0x7fffffff;
    }
    this.blinkDriver = new VroidBlinkExpressionDriver(seedHash + Math.floor(Math.random() * 997));

    if (this.nativeTextures) {
      this.baseRimHex = options?.rimHex ?? '#b4ecfa';
      this.baseRimStrength = options?.rimStrength ?? 0.22;
      this.baseEmissiveColor.set(options?.emissiveLiftHex ?? '#fff8f2');
      this.baseEmissiveIntensity = options?.emissiveLift ?? 0.06;
    }

    this.root.name = 'HeroGlbRoot';
    this.skeletonRoot.name = 'Root';
    this.root.add(this.skeletonRoot);

    this.rightHandSocket.name = 'rightHandSocket';
    this.leftHandSocket.name = 'leftHandSocket';
    this.headSocket.name = 'headSocket';
    this.faceSocket.name = 'faceSocket';
    this.backSocket.name = 'backSocket';
    this.chestSocket.name = 'chestSocket';
    this.leftShoulderSocket.name = 'leftShoulderSocket';
    this.rightShoulderSocket.name = 'rightShoulderSocket';
    this.hipSocket.name = 'hipSocket';

    const loadSpec: TemplateLoadSpec = {
      modelUrl: this.modelUrl,
      targetHeight: this.targetHeight,
      bodyBuild: this.currentBodyBuild,
      flowingSkirt: this.flowingSkirt,
      nativeTextures: this.nativeTextures,
      emissiveLiftHex: options?.emissiveLiftHex ?? '#fff8f2',
      emissiveLift: options?.emissiveLift ?? 0.06,
    };

    const cacheKey = getTemplateCacheKey(loadSpec);
    if (TEMPLATE_FAILED_CACHE.has(cacheKey)) {
      this.failed = true;
      onFail?.();
      return;
    }

    loadHeroGlbTemplate(loadSpec)
      .then((tpl) => {
        this.buildFromTemplate(tpl);
        onReady?.();
      })
      .catch((err) => {
        this.failed = true;
        console.warn(`[HeroGlbRig] Falling back to procedural rig for ${this.modelUrl}:`, err);
        onFail?.();
      });
  }

  resetPoseSmoothing(): void {
    this.hasAppliedPose = false;
  }

  getLandmarks(): HeroGlbLandmarks {
    return this.landmarks;
  }

  setBaseRootScale(scale: number): void {
    this.baseRootScale = scale;
    this.root.scale.set(
      this.baseRootScale * this.aspectScale.x,
      this.baseRootScale * this.aspectScale.y,
      this.baseRootScale * this.aspectScale.z,
    );
  }

  setAspectScale(sx: number, sy: number, sz: number): void {
    this.aspectScale.set(sx, sy, sz);
    this.root.scale.set(
      this.baseRootScale * sx,
      this.baseRootScale * sy,
      this.baseRootScale * sz,
    );
  }

  isReady(): boolean {
    return this.loaded && this.skeleton !== null;
  }

  hasFailed(): boolean {
    return this.failed;
  }

  getStats(): HeroGlbStats {
    const vroidParts = this.partVroidRoles.filter((r) => r !== null).length;
    return {
      loaded: this.loaded,
      failed: this.failed,
      triangles: this.triangles,
      skinned: this.loaded && this.skinnedMeshes.length > 0 && this.skeleton !== null,
      boneCount: this.skeleton ? this.skeleton.bones.length : 0,
      bodyBuild: this.currentBodyBuild,
      skinId: this.currentSkinId,
      prototypeId: this.prototypeId,
      modelUrl: this.modelUrl,
      ...(vroidParts > 0 ? { vroidParts } : {}),
      ...(this.totalMorphTargetCount > 0 ? { morphTargets: this.totalMorphTargetCount } : {}),
    };
  }

  /** Optional QA / cutscene override for VRoid 3D blink/happy/angry morph weights (pass null to resume organic auto-blink). */
  setExpressionOverride(override: { blink?: number; happy?: number; angry?: number } | null): void {
    this.expressionOverride = override;
    if (override) {
      this.applyMorphWeights(
        clamp(override.blink ?? this.blinkDriver.blinkWeight, 0, 1),
        clamp(override.happy ?? this.blinkDriver.happyWeight, 0, 1),
        clamp(override.angry ?? this.blinkDriver.angryWeight, 0, 1),
      );
    }
  }

  /** Updates real-time VRoid 3D eyelid blinking & contextual expressions (also called automatically inside applyGlbPose). */
  update(dt: number, pose: PoseName = this.lastPoseName, elapsed = this.lastElapsed + dt): void {
    if (!this.loaded || this.morphBindings.length === 0) return;
    this.blinkDriver.update(dt, pose, elapsed);
    const ov = this.expressionOverride;
    this.applyMorphWeights(
      clamp(ov?.blink ?? this.blinkDriver.blinkWeight, 0, 1),
      clamp(ov?.happy ?? this.blinkDriver.happyWeight, 0, 1),
      clamp(ov?.angry ?? this.blinkDriver.angryWeight, 0, 1),
    );
  }

  private applyMorphWeights(blink: number, happy: number, angry: number): void {
    for (let b = 0; b < this.morphBindings.length; b++) {
      const binding = this.morphBindings[b];
      const inf = binding.mesh.morphTargetInfluences;
      if (!inf) continue;
      for (let i = 0; i < binding.blinkIdx.length; i++) {
        inf[binding.blinkIdx[i]] = blink;
      }
      for (let i = 0; i < binding.happyIdx.length; i++) {
        inf[binding.happyIdx[i]] = happy;
      }
      for (let i = 0; i < binding.angryIdx.length; i++) {
        inf[binding.angryIdx[i]] = angry;
      }
    }
  }

  setBodyBuild(build: GlbBodyBuild): void {
    if (this.nativeTextures) return;
    if (this.currentBodyBuild === build) return;
    this.currentBodyBuild = build;
    if (!this.loaded || !this.templateRef || !this.skeleton) return;
    for (let i = 0; i < this.skinnedMeshes.length; i++) {
      const part = this.templateRef.parts[i];
      if (!part) continue;
      const nextGeo = getGeometryForBuild(this.templateRef, part, build);
      if (this.skinnedMeshes[i].geometry !== nextGeo) {
        // Keep existing rest-pose skeleton binding & boneInverses (re-calling .bind() while posed snaps to A-pose!)
        this.skinnedMeshes[i].geometry = nextGeo;
      }
    }
  }

  private buildFromTemplate(tpl: HeroGlbTemplate): void {
    this.templateRef = tpl;
    this.landmarks = { ...tpl.landmarks };
    this.restPositions = tpl.restPositions;
    this.triangles = tpl.triangles;

    // 1. Construct the clean 19-bone hierarchical THREE.Skeleton
    const boneList: THREE.Bone[] = [];
    for (const name of HERO_BONE_NAMES) {
      const bone = new THREE.Bone();
      bone.name = name;
      this.bones[name] = bone;
      boneList.push(bone);
    }

    for (const name of HERO_BONE_NAMES) {
      const bone = this.bones[name];
      const parentName = BONE_PARENT[name];
      const pos = this.restPositions[name];
      if (!parentName) {
        bone.position.copy(pos);
        this.skeletonRoot.add(bone);
      } else {
        const parentPos = this.restPositions[parentName];
        bone.position.copy(pos).sub(parentPos);
        this.bones[parentName].add(bone);
      }
    }

    // Precompute rest-pose local limb directions and exact measured bone lengths
    const dirBetween = (a: HeroBoneName, b: HeroBoneName) =>
      this.restPositions[b].clone().sub(this.restPositions[a]).normalize();

    this.restBoneDirs.LeftUpperArm = dirBetween('LeftUpperArm', 'LeftForearm');
    this.restBoneDirs.LeftForearm = dirBetween('LeftForearm', 'LeftHand');
    this.restBoneDirs.RightUpperArm = dirBetween('RightUpperArm', 'RightForearm');
    this.restBoneDirs.RightForearm = dirBetween('RightForearm', 'RightHand');
    this.restBoneDirs.LeftThigh = dirBetween('LeftThigh', 'LeftShin');
    this.restBoneDirs.LeftShin = dirBetween('LeftShin', 'LeftFoot');
    this.restBoneDirs.RightThigh = dirBetween('RightThigh', 'RightShin');
    this.restBoneDirs.RightShin = dirBetween('RightShin', 'RightFoot');

    this.upperArmLen = Math.max(0.18, this.restPositions.RightUpperArm.distanceTo(this.restPositions.RightForearm));
    this.foreArmLen = Math.max(0.18, this.restPositions.RightForearm.distanceTo(this.restPositions.RightHand));
    this.thighLen = Math.max(0.28, this.restPositions.RightThigh.distanceTo(this.restPositions.RightShin));
    this.shinLen = Math.max(0.28, this.restPositions.RightShin.distanceTo(this.restPositions.RightFoot));

    // Attach clean sockets to animated bones
    this.rightHandSocket.position.set(...this.landmarks.rightHandPalmOffset);
    this.bones.RightHand.add(this.rightHandSocket);

    this.leftHandSocket.position.set(...this.landmarks.leftHandPalmOffset);
    this.bones.LeftHand.add(this.leftHandSocket);

    this.headSocket.position.set(...this.landmarks.headCrownOffset);
    this.bones.Head.add(this.headSocket);

    this.faceSocket.position.set(0, 0.032, 0.068);
    this.bones.Head.add(this.faceSocket);

    this.backSocket.position.set(...this.landmarks.backSocketOffset);
    this.bones.Chest.add(this.backSocket);

    this.chestSocket.position.set(0, 0.045, 0.132);
    this.bones.Chest.add(this.chestSocket);

    this.leftShoulderSocket.position.set(0.21, 0.11, -0.005);
    this.bones.Chest.add(this.leftShoulderSocket);

    this.rightShoulderSocket.position.set(-0.21, 0.11, -0.005);
    this.bones.Chest.add(this.rightShoulderSocket);

    this.hipSocket.position.set(0, -0.02, 0);
    this.bones.Hips.add(this.hipSocket);

    // 2. Bind SkinnedMeshes to the shared 19-bone skeleton in exact rest pose
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(boneList);

    const hasAnyDedicatedFace = tpl.parts.some((p) => p.isHdFace || p.vroidRole === 'face');
    this.morphBindings.length = 0;
    this.totalMorphTargetCount = 0;

    for (const part of tpl.parts) {
      const mat = part.baseMaterial.clone();
      const vRole = part.vroidRole;
      const isEyeLashOrMouth =
        vRole === 'eye_white' ||
        vRole === 'eye_iris' ||
        vRole === 'eye_highlight' ||
        vRole === 'eyelash' ||
        vRole === 'mouth';
      const rimStrength = isEyeLashOrMouth
        ? 0
        : vRole === 'face'
          ? Math.min(this.baseRimStrength, 0.10)
          : vRole === 'mask'
            ? Math.min(this.baseRimStrength, 0.16)
            : vRole === 'hair'
              ? Math.min(this.baseRimStrength, 0.14)
              : part.isHdFace
                ? Math.min(this.baseRimStrength, 0.12)
                : this.nativeTextures
                  ? this.baseRimStrength
                  : 0.14;
      const rimPower =
        vRole === 'face' ? 3.6 : vRole === 'mask' ? 3.0 : vRole === 'hair' ? 3.2 : part.isHdFace ? 3.5 : 3.1;

      // Compose Warm Porcelain Skin SSS BEFORE Silhouette Rim (both chain onBeforeCompile cleanly!):
      // - VRoid_Face & HD_Face get soft Genshin/HoK porcelain cheek/nose wrap SSS (skin-chroma-masked)
      // - Unified 2K PBR models & legacy Li Xiaoyao GLB also get skin-chroma-masked SSS so face/hands glow warmly!
      if (vRole === 'face' || part.isHdFace) {
        applyHumanSkinSss(mat, '#e87862', 0.22);
      } else if (vRole === null && (!this.nativeTextures || !hasAnyDedicatedFace)) {
        applyHumanSkinSss(mat, '#e47258', 0.18);
      }

      if (!isEyeLashOrMouth) {
        const tmpRim: SilhouetteRimHandle[] = [];
        applySilhouetteRim(
          mat,
          this.nativeTextures ? this.baseRimHex : '#b4ecfa',
          rimStrength,
          rimPower,
          tmpRim,
        );
        this.rimHandles.push(tmpRim[0] ?? null);
      } else {
        this.rimHandles.push(null);
      }

      const partBaseEmissiveCol =
        vRole !== null || part.isHdFace ? mat.emissive.clone() : this.baseEmissiveColor.clone();
      const partBaseEmissiveInt =
        vRole !== null || part.isHdFace ? mat.emissiveIntensity : this.baseEmissiveIntensity;

      this.materials.push(mat);
      this.partIsHdFace.push(part.isHdFace);
      this.partVroidRoles.push(vRole);
      this.partHasFullPbrMaps.push(part.hasFullPbrMaps);
      this.partBaseTransparent.push(mat.transparent);
      this.partBaseDepthWrite.push(mat.depthWrite);
      this.partBaseEmissiveColors.push(partBaseEmissiveCol);
      this.partBaseEmissiveIntensities.push(partBaseEmissiveInt);
      this.partBaseRimStrengths.push(rimStrength);
      this.originalMaps.push(part.originalMap);
      this.originalNormalMaps.push(part.originalNormalMap);
      this.posAtlases.push(part.posAtlas);

      const geo = getGeometryForBuild(tpl, part, this.currentBodyBuild);
      const skinnedMesh = new THREE.SkinnedMesh(geo, mat);
      skinnedMesh.name = part.name;
      // Disable receiveShadow on VRoid face/mask/eyes/lashes/mouth so delicate anime features & mask never get shadow acne!
      skinnedMesh.castShadow = !isEyeLashOrMouth;
      skinnedMesh.receiveShadow = !(vRole === 'face' || vRole === 'mask' || isEyeLashOrMouth);
      if (vRole === 'eye_highlight') {
        skinnedMesh.renderOrder = 4;
      }
      skinnedMesh.frustumCulled = false;

      // Preserve glTF morph targets (VRoid 3D eyelid blink + happy/angry expressions!) on SkinnedMesh
      const posMorphs = geo.morphAttributes?.position;
      if (posMorphs && posMorphs.length > 0) {
        skinnedMesh.updateMorphTargets();
        if (part.morphTargetDictionary) {
          skinnedMesh.morphTargetDictionary = { ...part.morphTargetDictionary };
        }
        if (!skinnedMesh.morphTargetInfluences || skinnedMesh.morphTargetInfluences.length < posMorphs.length) {
          skinnedMesh.morphTargetInfluences = new Array(posMorphs.length).fill(0);
        }
        this.totalMorphTargetCount = Math.max(this.totalMorphTargetCount, posMorphs.length);

        const dict = skinnedMesh.morphTargetDictionary ?? {};
        const blinkExact: number[] = [];
        const blinkSides: number[] = [];
        const happyIdx: number[] = [];
        const angryIdx: number[] = [];
        for (const [mName, idx] of Object.entries(dict)) {
          if (typeof idx !== 'number' || idx < 0 || idx >= posMorphs.length) continue;
          const low = mName.toLowerCase();
          if (
            low === 'blink' ||
            low === 'fcl_eye_close' ||
            low === 'eye_close' ||
            low === 'eyes_closed' ||
            low === 'close_eye' ||
            (low.includes('eye_close') && !low.includes('_l') && !low.includes('_r'))
          ) {
            blinkExact.push(idx);
          } else if (
            low === 'blink_l' ||
            low === 'blink_r' ||
            low === 'fcl_eye_close_l' ||
            low === 'fcl_eye_close_r' ||
            low === 'eye_close_l' ||
            low === 'eye_close_r'
          ) {
            blinkSides.push(idx);
          } else if (
            low === 'happy' ||
            low === 'joy' ||
            low === 'fcl_all_joy' ||
            low.includes('all_joy') ||
            low.includes('happy')
          ) {
            happyIdx.push(idx);
          } else if (
            low === 'angry' ||
            low === 'fcl_all_angry' ||
            low.includes('all_angry') ||
            low.includes('brw_angry') ||
            low.includes('angry')
          ) {
            angryIdx.push(idx);
          }
        }
        const blinkIdx = blinkExact.length > 0 ? blinkExact : blinkSides;
        if (blinkIdx.length > 0 || happyIdx.length > 0 || angryIdx.length > 0) {
          this.morphBindings.push({ mesh: skinnedMesh, blinkIdx, happyIdx, angryIdx });
        }
      }

      skinnedMesh.bind(this.skeleton);

      this.root.add(skinnedMesh);
      this.skinnedMeshes.push(skinnedMesh);
    }

    this.loaded = true;

    // Immediately apply curated archetype / skin theme (legacy Xiaoyao) or preserve native Hunyuan3D-2 PBR
    if (!this.nativeTextures) {
      this.applySkinTheme(this.currentSkinVisual ?? FALLBACK_SKIN_VISUAL, this.currentSkinId);
    }
    if (this.phase2Active) {
      this.setPhase2(true);
    }
    if (this.currentOpacity < 0.999) {
      this.setOpacity(this.currentOpacity);
    }
  }

  /**
   * Non-destructive multi-character & boss PBR skin theming:
   * - Bespoke Hunyuan3D-2 character/boss/enemy GLBs (`nativeTextures === true`): preserves 100% native
   *   painted PBR face (`HD_Face`) & outfit (`Body`) textures (`SRGBColorSpace`) with balanced luminance & rim light!
   * - Legacy `lixiaoyao.glb` (`nativeTextures === false`): supports all Li Xiaoyao skins (`skin_xiaoyao`,
   *   `skin_shuangxue`, `skin_chiyan`, `skin_zixiao`, `skin_jinwu`, `skin_taixu_xian`) with HD face contrast polish!
   */
  applySkinTheme(skinVisual: HeroSkinVisual, skinId: string): void {
    this.currentSkinVisual = skinVisual;
    this.currentSkinId = skinId;

    if (this.nativeTextures) {
      // NEVER overwrite native Hunyuan3D-2 / VRoid painted PBR texture with Xiaoyao recoloring!
      if (!this.loaded) return;
      for (let i = 0; i < this.materials.length; i++) {
        const mat = this.materials[i];
        const vRole = this.partVroidRoles[i];
        const isEyeOrLash =
          vRole === 'eye_white' ||
          vRole === 'eye_iris' ||
          vRole === 'eye_highlight' ||
          vRole === 'eyelash' ||
          vRole === 'mouth';
        const baseCol = this.partBaseEmissiveColors[i] ?? this.baseEmissiveColor;
        const baseInt = this.partBaseEmissiveIntensities[i] ?? this.baseEmissiveIntensity;
        if (isEyeOrLash) {
          mat.emissive.copy(baseCol);
          mat.emissiveIntensity = baseInt;
        } else {
          mat.emissive.copy(this.phase2Active ? new THREE.Color('#ff4a2e') : baseCol);
          mat.emissiveIntensity = this.phase2Active
            ? Math.max(this.partIsHdFace[i] || vRole === 'face' ? 0.16 : 0.28, baseInt * 2.8)
            : baseInt;
        }
      }
      for (let i = 0; i < this.rimHandles.length; i++) {
        const h = this.rimHandles[i];
        if (!h) continue;
        const baseRim = this.partBaseRimStrengths[i] ?? this.baseRimStrength;
        h.uRimColor.value.set(this.phase2Active ? '#ff5828' : this.baseRimHex);
        h.uRimStrength.value = this.phase2Active ? Math.max(0.58, baseRim * 1.65) : baseRim;
      }
      return;
    }

    const preset = getSkinShaderPreset(skinVisual, skinId);
    this.baseEmissiveColor.set(preset.emissiveHex);
    this.baseEmissiveIntensity = preset.emissiveIntensity;
    this.baseRimHex = preset.rimHex;
    this.baseRimStrength = preset.rimStrength;

    if (!this.loaded) return;

    const patKind = preset.patternKind ?? 'none';

    for (let i = 0; i < this.materials.length; i++) {
      const mat = this.materials[i];
      const origMap = this.originalMaps[i];
      const origNrm = this.originalNormalMaps[i];
      const posAtlas = this.posAtlases[i];
      const vRole = this.partVroidRoles[i];

      // Protect ALL dedicated HD_Face & VRoid_* primitives across ALL 6 Li Xiaoyao skins (never overwrite face, eyes,
      // highlights, eyelashes, eyebrows, or VRoid bangs with outfit recoloring or fabric bump patterns!)
      if (this.partIsHdFace[i] || vRole !== null) {
        const isEyeOrLash =
          vRole === 'eye_white' ||
          vRole === 'eye_iris' ||
          vRole === 'eye_highlight' ||
          vRole === 'eyelash' ||
          vRole === 'mouth';
        const faceEmissiveCol = this.partBaseEmissiveColors[i] ?? new THREE.Color('#f5ded4');
        const faceEmissiveInt = this.partBaseEmissiveIntensities[i] ?? 0.045;
        this.partBaseRimStrengths[i] = isEyeOrLash
          ? 0
          : vRole === 'hair'
            ? Math.min(this.baseRimStrength, 0.14)
            : Math.min(this.baseRimStrength, 0.12);
        if (isEyeOrLash) {
          mat.emissive.copy(faceEmissiveCol);
          mat.emissiveIntensity = faceEmissiveInt;
        } else {
          mat.emissive.copy(this.phase2Active ? new THREE.Color('#4a1014') : faceEmissiveCol);
          mat.emissiveIntensity = this.phase2Active ? Math.max(0.16, faceEmissiveInt * 2.8) : faceEmissiveInt;
        }
        continue;
      }

      const hasFullPbr = this.partHasFullPbrMaps[i] ?? false;

      if (origMap) {
        // Default skin_xiaoyao ALWAYS preserves pure crisp native 2K PBR texture untouched (zero canvas re-encode!);
        // alternate skins tint ONLY outfit pixels on Body (preserving face/hair/skin 100% untouched at up to 2048px!)
        const nextMap =
          skinId === 'skin_xiaoyao'
            ? origMap
            : getOrCreateTintedAlbedo(origMap, skinVisual, skinId, posAtlas);
        if (mat.map !== nextMap) {
          mat.map = nextMap;
          mat.needsUpdate = true;
        }
        mat.color.set(hasFullPbr ? '#e8e3de' : '#f0eae5');
      } else {
        mat.color.set(skinId === 'skin_xiaoyao' ? '#ffffff' : skinVisual.secondaryHex);
      }

      const nextNrm =
        skinId === 'skin_xiaoyao' || patKind === 'none' || hasFullPbr
          ? origNrm
          : getOrCreatePatternNormalMap(origNrm, patKind, posAtlas);
      if (mat.normalMap !== nextNrm) {
        mat.normalMap = nextNrm;
        mat.needsUpdate = true;
      }

      // NEVER clobber real full-body 2K PBR roughnessMap / metalnessMap / studio envMapIntensity with flat scalars!
      if (!hasFullPbr) {
        if (preset.roughness !== undefined) mat.roughness = preset.roughness;
        if (preset.metalness !== undefined) mat.metalness = preset.metalness;
        if (preset.envMapIntensity !== undefined) mat.envMapIntensity = preset.envMapIntensity;
      }

      this.partBaseEmissiveColors[i] = this.baseEmissiveColor.clone();
      this.partBaseEmissiveIntensities[i] = this.baseEmissiveIntensity;
      this.partBaseRimStrengths[i] = this.baseRimStrength;

      mat.emissive.copy(this.baseEmissiveColor);
      mat.emissiveIntensity = this.phase2Active ? Math.max(0.24, this.baseEmissiveIntensity * 1.7) : this.baseEmissiveIntensity;
    }

    for (let i = 0; i < this.rimHandles.length; i++) {
      const h = this.rimHandles[i];
      if (!h) continue;
      const baseRim = this.partBaseRimStrengths[i] ?? this.baseRimStrength;
      h.uRimColor.value.set(this.phase2Active ? '#ff5828' : this.baseRimHex);
      h.uRimStrength.value = this.phase2Active
        ? Math.max(this.partIsHdFace[i] || this.partVroidRoles[i] !== null ? 0.36 : 0.86, baseRim * 1.65)
        : baseRim;
    }
  }

  setPhase2(active: boolean): void {
    this.phase2Active = active;
    if (!this.loaded) return;
    const p2Color = this.nativeTextures ? new THREE.Color('#ff4a2e') : new THREE.Color('#4a1014');
    for (let i = 0; i < this.materials.length; i++) {
      const mat = this.materials[i];
      const vRole = this.partVroidRoles[i];
      const isEyeOrLash =
        vRole === 'eye_white' || vRole === 'eye_iris' || vRole === 'eye_highlight' || vRole === 'eyelash';
      const baseCol = this.partBaseEmissiveColors[i] ?? this.baseEmissiveColor;
      const baseInt = this.partBaseEmissiveIntensities[i] ?? this.baseEmissiveIntensity;
      if (isEyeOrLash) {
        mat.emissive.copy(baseCol);
        mat.emissiveIntensity = baseInt;
        continue;
      }
      const p2Int =
        this.partIsHdFace[i] || vRole === 'face'
          ? Math.max(0.16, baseInt * 2.8)
          : this.nativeTextures
            ? Math.max(0.28, baseInt * 2.8)
            : Math.max(0.24, baseInt * 1.7);
      mat.emissive.copy(active ? p2Color : baseCol);
      mat.emissiveIntensity = active ? p2Int : baseInt;
    }
    for (let i = 0; i < this.rimHandles.length; i++) {
      const h = this.rimHandles[i];
      if (!h) continue;
      const baseRim = this.partBaseRimStrengths[i] ?? this.baseRimStrength;
      h.uRimColor.value.set(active ? '#ff5828' : this.baseRimHex);
      h.uRimStrength.value = active ? Math.max(0.58, baseRim * 1.65) : baseRim;
    }
  }

  setHitFlash(strength: number): void {
    if (!this.loaded) return;
    if (strength > 0.01) {
      for (let i = 0; i < this.materials.length; i++) {
        const mat = this.materials[i];
        const vRole = this.partVroidRoles[i];
        if (
          vRole === 'eye_white' ||
          vRole === 'eye_iris' ||
          vRole === 'eye_highlight' ||
          vRole === 'eyelash' ||
          vRole === 'mouth'
        ) {
          continue;
        }
        if (this.nativeTextures) {
          mat.emissive.setRGB(strength * 1.05, strength * 0.24, strength * 0.20);
          mat.emissiveIntensity = 0.92;
        } else {
          mat.emissive.setRGB(strength * 0.62, strength * 0.16, strength * 0.14);
          mat.emissiveIntensity = 0.82;
        }
      }
    } else {
      const p2Color = this.nativeTextures ? new THREE.Color('#ff4a2e') : new THREE.Color('#4a1014');
      for (let i = 0; i < this.materials.length; i++) {
        const mat = this.materials[i];
        const vRole = this.partVroidRoles[i];
        const isEyeOrLash =
          vRole === 'eye_white' ||
          vRole === 'eye_iris' ||
          vRole === 'eye_highlight' ||
          vRole === 'eyelash' ||
          vRole === 'mouth';
        const baseCol = this.partBaseEmissiveColors[i] ?? this.baseEmissiveColor;
        const baseInt = this.partBaseEmissiveIntensities[i] ?? this.baseEmissiveIntensity;
        if (isEyeOrLash) {
          mat.emissive.copy(baseCol);
          mat.emissiveIntensity = baseInt;
          continue;
        }
        const p2Int =
          this.partIsHdFace[i] || vRole === 'face'
            ? Math.max(0.16, baseInt * 2.8)
            : this.nativeTextures
              ? Math.max(0.28, baseInt * 2.8)
              : Math.max(0.24, baseInt * 1.7);
        mat.emissive.copy(this.phase2Active ? p2Color : baseCol);
        mat.emissiveIntensity = this.phase2Active ? p2Int : baseInt;
      }
    }
  }

  setOpacity(opacity: number): void {
    this.currentOpacity = clamp(opacity, 0, 1);
    if (!this.loaded) return;
    const isTransparent = this.currentOpacity < 0.995;
    for (let i = 0; i < this.materials.length; i++) {
      const mat = this.materials[i];
      mat.transparent = isTransparent || Boolean(this.partBaseTransparent[i]);
      mat.opacity = this.currentOpacity;
      mat.depthWrite = isTransparent ? false : Boolean(this.partBaseDepthWrite[i] ?? true);
    }
  }

  /**
   * Computes local-model-space position & world-in-model quaternion of any bone.
   */
  private getBoneModelTransform(
    bone: THREE.Bone,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ): void {
    bone.updateMatrixWorld(true);
    this._mInvRoot.copy(this.root.matrixWorld).invert();
    const localMat = this._mInvRoot.multiply(bone.matrixWorld);
    localMat.decompose(outPos, outQuat, this._vC);
  }

  /**
   * Solves a 2-bone limb (Upper -> Lower -> End) in model space relative to its actual A-pose rest vectors,
   * so any A-pose arm/leg geometry transitions smoothly without twisting or pinching!
   */
  private solveLimbChain(
    upperName: HeroBoneName,
    lowerName: HeroBoneName,
    target: THREE.Vector3,
    poleHint: THREE.Vector3,
    len1: number,
    len2: number,
    maxUpperAngleRad: number,
  ): void {
    const upperBone = this.bones[upperName];
    const lowerBone = this.bones[lowerName];
    const parentBone = upperBone.parent as THREE.Bone;
    const restUpperDir = this.restBoneDirs[upperName];
    const restLowerDir = this.restBoneDirs[lowerName];
    if (!parentBone || !restUpperDir || !restLowerDir) return;

    // 1. Get shoulder/hip world position & parent orientation in model space
    this.getBoneModelTransform(parentBone, this._vB, this._qWorld);
    this._qParentInv.copy(this._qWorld).invert();
    this.getBoneModelTransform(upperBone, this._vA, this._qWorld);

    // 2. Run 2-bone analytical IK in model space
    solveTwoBoneIK(this._vA, target, poleHint, len1, len2, this._vMid, this._vEnd);

    // 3. Upper bone swing from restUpperDir -> desiredUpperLocal
    this._vDir.subVectors(this._vMid, this._vA);
    if (this._vDir.lengthSq() < 1e-6) return;
    this._vDir.normalize().applyQuaternion(this._qParentInv);

    this._qSwing.setFromUnitVectors(restUpperDir, this._vDir);
    // Clamp extreme angular excursion so cloth/armpit never folds over itself
    const angle = 2 * Math.acos(clamp(Math.abs(this._qSwing.w), 0, 1));
    if (angle > maxUpperAngleRad && angle > 1e-4) {
      const ratio = maxUpperAngleRad / angle;
      upperBone.quaternion.identity().slerp(this._qSwing, ratio);
    } else {
      upperBone.quaternion.copy(this._qSwing);
    }

    // 4. Lower bone swing from restLowerDir -> desiredLowerLocal (in updated upperBone space!)
    this.getBoneModelTransform(upperBone, this._vB, this._qWorld);
    this._qParentInv.copy(this._qWorld).invert();

    this._vDir.subVectors(this._vEnd, this._vMid);
    if (this._vDir.lengthSq() < 1e-6) {
      lowerBone.quaternion.identity();
      return;
    }
    this._vDir.normalize().applyQuaternion(this._qParentInv);
    lowerBone.quaternion.setFromUnitVectors(restLowerDir, this._vDir);
  }

  /**
   * Full 23-pose animation driver mapping every CharacterRig pose smoothly onto the 19-bone GLB skeleton.
   * Crucially relaxes the A-pose arms downward (~28–34° inward + natural elbow bend + breathing)
   * in idle / lobby / 360° showcase so Li Xiaoyao stands in a confident Honor-of-Kings sword-immortal stance!
   */
  applyGlbPose(pose: PoseName, t: number, elapsed: number, dt: number, moveSpeed = 0): void {
    if (!this.loaded || !this.skeleton) return;

    const breath = Math.sin(elapsed * 2.15);
    let pelX = 0;
    let pelY = -0.02 + breath * 0.011;
    let pelZ = 0;
    let tPitch = 0.03;
    let tYaw = -0.14;
    let tRoll = 0;
    let hYaw = 0.12;
    let hPitch = 0;

    // Default combatIdle targets (relaxed athletic Shushan sword guard — NOT A-pose!)
    let rHand: [number, number, number] = [-0.29, 1.02 + breath * 0.013, 0.24];
    let lHand: [number, number, number] = [0.27, 1.12 - breath * 0.012, 0.27];
    let swordDir: [number, number, number] = [-0.30, 0.44, 0.84];
    let rFoot: [number, number, number] = [-0.14, 0, -0.07];
    let lFoot: [number, number, number] = [0.14, 0, 0.10];
    let lambda = 18;

    if (pose === 'idle') {
      const bi = Math.sin(elapsed * 1.9);
      if (this.poseProfile === 'linger') {
        // 赵灵儿 · 仙灵优雅立姿（右手轻执天蛇灵杖立于身侧不遮面，左手轻扬兰花指，莲步轻敛绝不拉裂流仙裙！）
        pelX = 0.005;
        pelY = -0.008 + bi * 0.008;
        tPitch = 0.006 + bi * 0.008;
        tYaw = -0.05 + Math.sin(elapsed * 0.85) * 0.015;
        tRoll = 0.012 + Math.sin(elapsed * 1.05) * 0.006;
        hYaw = 0.045 + Math.sin(elapsed * 0.78) * 0.030;
        hPitch = -0.008 + Math.sin(elapsed * 1.35) * 0.010;
        rHand = [-0.285, 0.960 + bi * 0.009, 0.130];
        lHand = [0.245, 0.955 - bi * 0.010, 0.160];
        swordDir = [-0.08, 0.988, 0.10];
        rFoot = [-0.112, 0, -0.022];
        lFoot = [0.115, 0, 0.028];
        lambda = 14;
      } else if (this.poseProfile === 'yueru') {
        // 林月如 · 江南女侠飒爽持剑立姿（越女金蛇剑斜指身侧外下方，舒展挺拔不遮面且剑尖清朗不穿台！）
        pelX = -0.006;
        pelY = -0.010 + bi * 0.009;
        tPitch = 0.010 + bi * 0.008;
        tYaw = -0.07 + Math.sin(elapsed * 0.85) * 0.018;
        tRoll = -0.012 + Math.sin(elapsed * 1.05) * 0.006;
        hYaw = 0.055 + Math.sin(elapsed * 0.82) * 0.032;
        hPitch = -0.008 + Math.sin(elapsed * 1.35) * 0.010;
        rHand = [-0.295, 0.945 + bi * 0.009, 0.110];
        lHand = [0.235, 0.935 - bi * 0.009, 0.115];
        swordDir = [-0.56, -0.66, 0.50];
        rFoot = [-0.126, 0, -0.036];
        lFoot = [0.130, 0, 0.052];
        lambda = 14;
      } else if (this.poseProfile === 'xuanying') {
        // 玄影 · 蜀山暗影剑客冷峻持刃立姿（青冥暗影剑斜垂身侧后下方，孤傲峻冷！）
        pelY = -0.012 + bi * 0.009;
        tPitch = 0.014 + bi * 0.008;
        tYaw = -0.09 + Math.sin(elapsed * 0.78) * 0.018;
        tRoll = -0.008 + Math.sin(elapsed * 1.0) * 0.006;
        hYaw = 0.08 + Math.sin(elapsed * 0.75) * 0.030;
        hPitch = -0.008 + Math.sin(elapsed * 1.3) * 0.010;
        rHand = [-0.278, 0.910 + bi * 0.009, 0.085];
        lHand = [0.248, 0.905 - bi * 0.009, 0.075];
        swordDir = [-0.36, -0.74, -0.56];
        rFoot = [-0.148, 0, -0.044];
        lFoot = [0.154, 0, 0.062];
        lambda = 14;
      } else if (this.poseProfile === 'jiujianxian') {
        // 酒剑仙 · 逍遥剑仙松弛洒脱立姿（广袖自然垂落，气定神闲）
        pelY = -0.008 + bi * 0.009;
        tPitch = 0.006 + bi * 0.009;
        tYaw = -0.06 + Math.sin(elapsed * 0.75) * 0.025;
        tRoll = Math.sin(elapsed * 0.95) * 0.012;
        hYaw = 0.06 + Math.sin(elapsed * 0.70) * 0.055;
        hPitch = -0.012 + Math.sin(elapsed * 1.2) * 0.014;
        rHand = [-0.285, 0.900 + bi * 0.010, 0.085];
        lHand = [0.270, 0.920 - bi * 0.010, 0.095];
        swordDir = [-0.26, -0.62, -0.74];
        rFoot = [-0.145, 0, -0.032];
        lFoot = [0.148, 0, 0.042];
        lambda = 14;
      } else if (this.poseProfile === 'boss') {
        // 魔尊首领 · 威严压迫持剑立姿（宽肩稳步，重剑外展斜指地面！）
        pelY = -0.016 + bi * 0.011;
        tPitch = 0.022 + bi * 0.010;
        tYaw = -0.10 + Math.sin(elapsed * 0.72) * 0.02;
        tRoll = Math.sin(elapsed * 0.9) * 0.010;
        hYaw = 0.10 + Math.sin(elapsed * 0.65) * 0.035;
        rHand = [-0.335, 0.920 + bi * 0.010, 0.120];
        lHand = [0.315, 0.935 - bi * 0.010, 0.105];
        swordDir = [-0.38, -0.72, 0.58];
        rFoot = [-0.175, 0, -0.05];
        lFoot = [0.180, 0, 0.06];
        lambda = 14;
      } else {
        // Natural relaxed Shushan swordsman poise: arms draped cleanly beside Hanfu hips (ZERO bowed elbows!),
        // sword held gracefully downward-back clearing boots & robes!
        pelY = -0.010 + bi * 0.009;
        tPitch = 0.012 + bi * 0.010;
        tYaw = -0.07 + Math.sin(elapsed * 0.9) * 0.02;
        tRoll = Math.sin(elapsed * 1.1) * 0.010;
        hYaw = 0.07 + Math.sin(elapsed * 0.85) * 0.05;
        hPitch = -0.012 + Math.sin(elapsed * 1.4) * 0.014;
        rHand = [-0.250, 0.885 + bi * 0.010, 0.070];
        lHand = [0.235, 0.890 - bi * 0.009, 0.055];
        swordDir = [-0.24, -0.56, -0.79];
        rFoot = [-0.155, 0, -0.04];
        lFoot = [0.160, 0, 0.05];
        lambda = 14;
      }
    } else if (pose === 'run') {
      const cyc = elapsed * (this.poseProfile === 'boss' ? 7.6 : 11.2);
      const stride = Math.sin(cyc);
      const skirtScale = this.flowingSkirt ? 0.66 : 1.0;
      const liftR = Math.max(0, Math.cos(cyc)) * 0.18 * skirtScale;
      const liftL = Math.max(0, -Math.cos(cyc)) * 0.18 * skirtScale;
      pelY = -0.055 + Math.abs(Math.sin(cyc)) * 0.065;
      tPitch = this.flowingSkirt ? 0.15 : 0.20;
      tYaw = stride * 0.15;
      tRoll = -stride * 0.042;
      hYaw = -tYaw * 0.7;
      hPitch = -0.10;
      rHand = [-0.36, 1.04 + stride * 0.07, -0.16 - stride * 0.12];
      lHand = [0.34, 1.10 - stride * 0.07, 0.22 + stride * 0.18];
      swordDir = this.poseProfile === 'linger' ? [-0.16, 0.88, -0.44] : [-0.32, -0.22, -0.92];
      rFoot = [this.flowingSkirt ? -0.125 : -0.15, liftR, stride * 0.40 * skirtScale];
      lFoot = [this.flowingSkirt ? 0.125 : 0.15, liftL, -stride * 0.40 * skirtScale];
      lambda = 26;
    } else if (pose === 'combo1' || pose === 'combo2' || pose === 'combo3' || pose === 'parryCounter') {
      const table =
        pose === 'combo1'
          ? COMBO1_FRAMES
          : pose === 'combo2'
            ? COMBO2_FRAMES
            : pose === 'combo3'
              ? COMBO3_FRAMES
              : COUNTER_FRAMES;
      const f = sampleGlbFrames(table, t);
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
      lambda = 38;
    } else if (pose === 'block') {
      pelY = -0.09;
      tPitch = 0.13;
      tYaw = -0.34;
      hYaw = 0.30;
      rHand = [-0.18, 1.24, 0.36];
      lHand = [0.16, 1.30, 0.38];
      swordDir = [0.72, 0.66, 0.14];
      rFoot = [-0.21, 0, -0.20];
      lFoot = [0.21, 0, 0.24];
      lambda = 30;
    } else if (pose === 'dodge') {
      pelY = -0.20;
      pelZ = 0.14;
      tPitch = 0.48;
      tYaw = -0.36;
      hYaw = 0.32;
      hPitch = -0.24;
      rHand = [-0.44, 0.99, -0.30];
      lHand = [0.34, 1.04, 0.36];
      swordDir = [-0.35, -0.1, -0.92];
      rFoot = [-0.20, 0.11, -0.34];
      lFoot = [0.20, 0.05, 0.30];
      lambda = 34;
    } else if (pose === 'castQ') {
      const u = easeOutQuart(t);
      pelY = -0.07;
      tPitch = 0.14;
      tYaw = lerp(-0.52, 0.42, u);
      hYaw = -tYaw * 0.7;
      rHand = [lerp(-0.38, -0.12, u), 1.32, lerp(-0.08, 0.58, u)];
      lHand = [0.22, 1.34, 0.40];
      swordDir = [0.05, 0.15, 0.98];
      rFoot = [-0.20, 0, -0.20];
      lFoot = [0.22, 0, 0.26];
      lambda = 34;
    } else if (pose === 'castE' || pose === 'castR') {
      const rise = clamp(t * 2.2, 0, 1);
      pelY = pose === 'castR' ? Math.sin(clamp(t, 0, 1) * Math.PI) * 0.32 : -0.03;
      tPitch = -0.13 * rise;
      tYaw = 0;
      hPitch = -0.14 * rise;
      rHand = [-0.14, lerp(1.16, 1.90, rise), 0.14];
      lHand = [0.24, lerp(1.12, 1.48, rise), 0.32];
      swordDir = [0.0, 0.98, 0.12];
      rFoot = [-0.19, pelY > 0.05 ? 0.16 : 0, -0.09];
      lFoot = [0.19, pelY > 0.05 ? 0.22 : 0, 0.13];
      lambda = 30;
    } else if (pose === 'drink') {
      pelY = -0.02;
      tPitch = -0.15 * Math.sin(clamp(t, 0, 1) * Math.PI);
      tYaw = 0.12;
      hPitch = -0.22 * Math.sin(clamp(t, 0, 1) * Math.PI);
      rHand = [-0.34, 1.02, 0.14];
      lHand = [0.09, 1.54, 0.24];
      swordDir = [-0.3, -0.45, 0.84];
      lambda = 22;
    } else if (pose === 'hit' || pose === 'stagger') {
      const sway = pose === 'stagger' ? Math.sin(elapsed * 8.5) * 0.14 : (1 - t) * 0.36;
      pelY = -0.09;
      pelZ = -0.12 * (1 - t);
      tPitch = -0.28 - sway * 0.45;
      tYaw = sway;
      rHand = [-0.44, 1.18, -0.06];
      lHand = [0.44, 1.20, 0.04];
      swordDir = [-0.7, 0.5, 0.35];
      lambda = 32;
    } else if (pose === 'enemyWindup') {
      const u = clamp(t, 0, 1);
      pelY = -0.07 - u * 0.05;
      tPitch = 0.10 - u * 0.24;
      tYaw = -0.72 * u;
      hYaw = 0.60 * u;
      rHand = [-0.48, 1.25 + u * 0.56, -0.20 * u];
      lHand = [0.32, 1.20, 0.26];
      swordDir = [-0.4, 0.62, -0.65];
      rFoot = [-0.20, 0, -0.22];
      lFoot = [0.20, 0, 0.24];
      lambda = 28;
    } else if (pose === 'enemySlash' || pose === 'bossSlam') {
      const u = easeOutQuart(t);
      pelY = pose === 'bossSlam' ? -0.20 * u : -0.09;
      pelZ = 0.22 * u;
      tPitch = lerp(-0.16, 0.40, u);
      tYaw = pose === 'bossSlam' ? 0.14 * u : lerp(-0.70, 0.72, u);
      hYaw = -tYaw * 0.65;
      rHand =
        pose === 'bossSlam'
          ? [-0.12, lerp(1.88, 0.70, u), lerp(-0.1, 0.68, u)]
          : [lerp(-0.50, 0.52, u), lerp(1.46, 1.03, u), lerp(-0.1, 0.50, u)];
      lHand = [0.34, 1.09, -0.14];
      swordDir =
        pose === 'bossSlam'
          ? [0.0, lerp(0.7, -0.58, u), lerp(-0.6, 0.82, u)]
          : [lerp(-0.7, 0.75, u), 0.1, 0.65];
      rFoot = [-0.22, 0, 0.30];
      lFoot = [0.22, 0, -0.20];
      lambda = 34;
    } else if (pose === 'bossIntro') {
      const u = easeOutQuart(clamp(t, 0, 1));
      pelY = lerp(-0.40, 0.0, u);
      tPitch = lerp(0.48, -0.08, u);
      tYaw = lerp(-0.18, 0, u);
      rHand = [-0.34, lerp(0.82, 1.58, u), 0.32];
      lHand = [0.36, lerp(0.76, 1.30, u), 0.22];
      swordDir = [0.1, lerp(-0.85, 0.65, u), 0.5];
      rFoot = [-0.22, 0, -0.14];
      lFoot = [0.22, 0, 0.20];
      lambda = 24;
    } else if (pose === 'mountHorse') {
      const gallop = moveSpeed > 0.4 ? Math.sin(elapsed * 8.5) * 0.04 : 0;
      pelY = -0.34 + gallop * 0.4;
      pelZ = -0.04;
      tPitch = moveSpeed > 0.4 ? 0.15 + gallop : 0.05;
      tYaw = 0;
      tRoll = 0;
      hYaw = Math.sin(elapsed * 1.1) * 0.05;
      rHand = [-0.34, 0.94, 0.16];
      lHand = [0.16, 0.96, 0.42];
      swordDir = [-0.24, -0.45, 0.85];
      rFoot = [-0.32, 0.03, 0.12];
      lFoot = [0.32, 0.03, 0.12];
      lambda = 20;
    } else if (pose === 'mountSword') {
      const sway = Math.sin(elapsed * 2.8) * 0.025;
      pelY = -0.07;
      tPitch = moveSpeed > 0.4 ? 0.11 : 0.04;
      tYaw = -0.42;
      tRoll = sway * 0.5;
      hYaw = 0.42;
      lHand = [0.22, 1.30 + sway, 0.42];
      rHand = [-0.36, 1.10 - sway, -0.22];
      swordDir = [-0.42, 0.35, -0.84];
      rFoot = [-0.09, 0.02, -0.30];
      lFoot = [0.09, 0.02, 0.30];
      lambda = 22;
    } else if (pose === 'showcaseFlourish') {
      const f = sampleGlbFrames(SHOWCASE_FLOURISH_FRAMES, clamp(t, 0, 1));
      const settleBreath = clamp((t - 0.70) / 0.30, 0, 1);
      const sb = Math.sin(elapsed * 2.15) * settleBreath;
      pelX = f.pelvisOffset[0];
      pelY = f.pelvisOffset[1] + sb * 0.011;
      pelZ = f.pelvisOffset[2];
      tPitch = f.torsoPitch + sb * 0.012;
      tYaw = f.torsoYaw;
      tRoll = f.torsoRoll + Math.sin(elapsed * 1.3) * 0.01 * settleBreath;
      hYaw = f.headYaw + Math.sin(elapsed * 0.95) * 0.045 * settleBreath;
      rHand = [f.rHand[0], f.rHand[1] + sb * 0.014, f.rHand[2]];
      lHand = [f.lHand[0], f.lHand[1] - sb * 0.012, f.lHand[2]];
      swordDir = f.swordDir;
      rFoot = f.rFoot;
      lFoot = f.lFoot;

      // Blend cleanly into each hero's signature non-obstructing Showcase pose
      if (this.poseProfile === 'linger') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.285, s), lerp(rHand[1], 0.965 + sb * 0.01, s), lerp(rHand[2], 0.135, s)];
        lHand = [lerp(lHand[0], 0.240, s), lerp(lHand[1], 0.960 - sb * 0.01, s), lerp(lHand[2], 0.165, s)];
        swordDir = [lerp(swordDir[0], -0.10, s), lerp(swordDir[1], 0.985, s), lerp(swordDir[2], 0.12, s)];
        rFoot = [-0.112, 0, -0.022];
        lFoot = [0.115, 0, 0.028];
      } else if (this.poseProfile === 'yueru') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.275, s), lerp(rHand[1], 0.910 + sb * 0.01, s), lerp(rHand[2], 0.100, s)];
        lHand = [lerp(lHand[0], 0.225, s), lerp(lHand[1], 0.935 - sb * 0.01, s), lerp(lHand[2], 0.110, s)];
        swordDir = [lerp(swordDir[0], -0.46, s), lerp(swordDir[1], -0.78, s), lerp(swordDir[2], 0.42, s)];
        rFoot = [-0.126, 0, -0.040];
        lFoot = [0.130, 0, 0.058];
      } else if (this.poseProfile === 'xuanying') {
        const s = settleBreath;
        rHand = [lerp(rHand[0], -0.268, s), lerp(rHand[1], 0.895 + sb * 0.01, s), lerp(rHand[2], 0.080, s)];
        lHand = [lerp(lHand[0], 0.240, s), lerp(lHand[1], 0.900 - sb * 0.01, s), lerp(lHand[2], 0.070, s)];
        swordDir = [lerp(swordDir[0], -0.34, s), lerp(swordDir[1], -0.76, s), lerp(swordDir[2], -0.55, s)];
      }
      lambda = 32;
    } else if (pose === 'dead') {
      const u = easeOutQuart(clamp(t, 0, 1));
      pelY = lerp(-0.08, -0.78, u);
      tPitch = lerp(0.1, -1.38, u);
      rHand = [-0.44, lerp(1.04, 0.22, u), 0.1];
      lHand = [0.44, lerp(1.04, 0.2, u), 0.1];
      swordDir = [-0.8, -0.2, 0.4];
      rFoot = [-0.18, 0, 0.2];
      lFoot = [0.18, 0, 0.24];
      lambda = 24;
    }

    // Scale spatial pose coordinates proportionally to this model's normalized height (1.72m female / 1.82m hero / 1.88m boss)
    const hScale = this.landmarks.targetHeight / 1.82;
    if (Math.abs(hScale - 1.0) > 0.005) {
      pelX *= hScale;
      pelY *= hScale;
      pelZ *= hScale;
      rHand = [rHand[0] * hScale, rHand[1] * hScale, rHand[2] * hScale];
      lHand = [lHand[0] * hScale, lHand[1] * hScale, lHand[2] * hScale];
      rFoot = [rFoot[0] * hScale, rFoot[1] * hScale, rFoot[2] * hScale];
      lFoot = [lFoot[0] * hScale, lFoot[1] * hScale, lFoot[2] * hScale];
    }

    // Ensure relaxed idle/showcase arms stay cleanly clear of wider skirts or broad boss hip armor
    if (pose === 'idle' || (pose === 'showcaseFlourish' && t >= 0.72)) {
      const minClearX = Math.max(0.22 * hScale, this.landmarks.torsoHalfWidthHip + 0.055 * hScale);
      if (Math.abs(rHand[0]) < minClearX) rHand = [-minClearX, rHand[1], rHand[2]];
      if (Math.abs(lHand[0]) < minClearX) lHand = [minClearX, lHand[1], lHand[2]];
    }

    // Natural asymmetric breathing & gentle alive gaze micro-motion for Lobby / Showcase idle
    const isAliveIdle = pose === 'idle' || (pose === 'showcaseFlourish' && t >= 0.70);
    const aliveMix = pose === 'idle' ? 1.0 : pose === 'showcaseFlourish' ? clamp((t - 0.70) / 0.30, 0, 1) : 0;
    const breathWave = Math.sin(elapsed * 1.65) * 0.75 + Math.sin(elapsed * 3.30 - 0.55) * 0.20;
    const microHeadYaw = isAliveIdle ? (Math.sin(elapsed * 0.61) * 0.022 + Math.sin(elapsed * 1.07 + 0.8) * 0.010) * aliveMix : 0;
    const microHeadPitch = isAliveIdle ? (breathWave * 0.011 + Math.sin(elapsed * 0.73 + 1.4) * 0.008) * aliveMix : 0;
    const hRoll = isAliveIdle ? (Math.sin(elapsed * 0.43 + 0.5) * 0.015 + Math.sin(elapsed * 0.89) * 0.007) * aliveMix : 0;

    // Smoothly damp pose targets (or snap immediately on first frame so A-pose NEVER flashes!)
    const stepDt = this.hasAppliedPose && dt > 0 ? clamp(dt, 0.001, 0.05) : 10;
    const smooth = (cur: number, nxt: number) => (stepDt >= 1 ? nxt : damp(cur, nxt, lambda, stepDt));

    this.smPelvis.set(
      smooth(this.smPelvis.x, pelX),
      smooth(this.smPelvis.y, pelY + (isAliveIdle ? breathWave * 0.005 * aliveMix : 0)),
      smooth(this.smPelvis.z, pelZ),
    );
    this.smTorso.set(
      smooth(this.smTorso.x, tPitch - (isAliveIdle ? breathWave * 0.009 * aliveMix : 0)),
      smooth(this.smTorso.y, tYaw),
      smooth(this.smTorso.z, tRoll),
    );
    this.smHeadYaw = smooth(this.smHeadYaw, hYaw + microHeadYaw);
    this.smHeadPitch = smooth(this.smHeadPitch, hPitch + microHeadPitch);
    this.smHeadRoll = smooth(this.smHeadRoll, hRoll);
    this.smRHand.set(
      smooth(this.smRHand.x, rHand[0]),
      smooth(this.smRHand.y, rHand[1]),
      smooth(this.smRHand.z, rHand[2]),
    );
    this.smLHand.set(
      smooth(this.smLHand.x, lHand[0]),
      smooth(this.smLHand.y, lHand[1]),
      smooth(this.smLHand.z, lHand[2]),
    );
    this.smSwordDir.set(
      smooth(this.smSwordDir.x, swordDir[0]),
      smooth(this.smSwordDir.y, swordDir[1]),
      smooth(this.smSwordDir.z, swordDir[2]),
    );
    this.smRFoot.set(
      smooth(this.smRFoot.x, rFoot[0]),
      smooth(this.smRFoot.y, rFoot[1]),
      smooth(this.smRFoot.z, rFoot[2]),
    );
    this.smLFoot.set(
      smooth(this.smLFoot.x, lFoot[0]),
      smooth(this.smLFoot.y, lFoot[1]),
      smooth(this.smLFoot.z, lFoot[2]),
    );
    this.hasAppliedPose = true;

    // 1. Hips / Pelvis
    const hipsRest = this.restPositions.Hips;
    this.bones.Hips.position.set(
      hipsRest.x + this.smPelvis.x,
      hipsRest.y + this.smPelvis.y,
      hipsRest.z + this.smPelvis.z,
    );
    this.bones.Hips.rotation.set(
      this.smTorso.x * 0.14,
      this.smTorso.y * 0.22,
      this.smTorso.z * 0.20,
    );

    // 2. Spine & Chest (smooth anatomical bend distribution + subtle organic breathing ribcage expansion!)
    this.bones.Spine.rotation.set(
      this.smTorso.x * 0.40,
      this.smTorso.y * 0.36,
      this.smTorso.z * 0.38,
    );
    this.bones.Chest.rotation.set(
      this.smTorso.x * 0.46,
      this.smTorso.y * 0.42,
      this.smTorso.z * 0.42,
    );
    const chestExp = isAliveIdle ? breathWave * aliveMix : 0;
    this.bones.Chest.scale.set(
      1.0 + chestExp * 0.008,
      1.0 + chestExp * 0.007,
      1.0 + chestExp * 0.013,
    );

    // 3. Neck & Head (smooth organic gaze follow-through + gentle alive tilt)
    this.bones.Neck.rotation.set(
      this.smHeadPitch * 0.35,
      this.smHeadYaw * 0.35,
      -this.smTorso.z * 0.25 + this.smHeadRoll * 0.35,
    );
    this.bones.Head.rotation.set(
      this.smHeadPitch * 0.65,
      this.smHeadYaw * 0.65,
      -this.smTorso.z * 0.35 + this.smHeadRoll * 0.65,
    );

    // 4. Subtle clavicle / shoulder follow-through + gentle inhale shoulder rise (clamped to avoid rib collapse)
    const shoulderBreath = isAliveIdle ? breathWave * 0.022 * aliveMix : 0;
    const rRaise = clamp((this.smRHand.y - this.landmarks.shoulderY) * 0.22 + shoulderBreath, -0.10, 0.20);
    const rFwd = clamp((this.smRHand.z - 0.05) * 0.18, -0.14, 0.16);
    this.bones.RightShoulder.rotation.set(0, -rFwd, -rRaise);

    const lRaise = clamp((this.smLHand.y - this.landmarks.shoulderY) * 0.22 + shoulderBreath, -0.10, 0.20);
    const lFwd = clamp((this.smLHand.z - 0.05) * 0.18, -0.14, 0.16);
    this.bones.LeftShoulder.rotation.set(0, lFwd, lRaise);

    this.root.updateMatrixWorld(true);

    // 5. Right Arm 2-Bone IK (tuck elbow pole inward/back in relaxed poses so arms drape naturally with ZERO lat-spread!)
    const isRelaxedArmPose = pose === 'idle' || (pose === 'showcaseFlourish' && t >= 0.72);
    const poleOutX = isRelaxedArmPose ? 0.08 : 0.20;
    const poleDownY = isRelaxedArmPose ? 0.18 : 0.24;
    const poleBackZ = isRelaxedArmPose ? 0.58 : 0.46;

    this.getBoneModelTransform(this.bones.RightUpperArm, this._vA, this._qWorld);
    this._vPole.set(this._vA.x - poleOutX, this._vA.y - poleDownY, this._vA.z - poleBackZ);
    this.solveLimbChain(
      'RightUpperArm',
      'RightForearm',
      this.smRHand,
      this._vPole,
      this.upperArmLen,
      this.foreArmLen,
      1.95,
    );
    this.bones.RightHand.rotation.set(0.06, 0, 0.04);

    // 6. Left Arm 2-Bone IK
    this.getBoneModelTransform(this.bones.LeftUpperArm, this._vA, this._qWorld);
    this._vPole.set(this._vA.x + poleOutX, this._vA.y - poleDownY, this._vA.z - poleBackZ);
    this.solveLimbChain(
      'LeftUpperArm',
      'LeftForearm',
      this.smLHand,
      this._vPole,
      this.upperArmLen,
      this.foreArmLen,
      1.95,
    );
    this.bones.LeftHand.rotation.set(0.04, 0, -0.04);

    // 7. Orient rightHandSocket precisely along choreographed swordDir in model space!
    // (Keeps sword gripped cleanly in sculpted GLB hand without clipping legs or robes!)
    this.getBoneModelTransform(this.bones.RightHand, this._vA, this._qWorld);
    this._qParentInv.copy(this._qWorld).invert();
    this._vDir.copy(this.smSwordDir);
    if (this._vDir.lengthSq() > 1e-6) {
      this._vDir.normalize();
      this._qSword.setFromUnitVectors(this._upY, this._vDir);
      this.rightHandSocket.quaternion.copy(this._qParentInv).multiply(this._qSword);
    }

    // 8. Right & Left Leg 2-Bone IK (smooth ground-planted stances + energetic run/leap strides!)
    const footFloorY = this.landmarks.ankleY;
    this.getBoneModelTransform(this.bones.RightThigh, this._vA, this._qWorld);
    this._vTarget.set(this.smRFoot.x, this.smRFoot.y + footFloorY, this.smRFoot.z);
    this._vPole.set(this._vA.x - 0.06, this._vA.y - 0.24, this._vA.z + 0.60);
    this.solveLimbChain(
      'RightThigh',
      'RightShin',
      this._vTarget,
      this._vPole,
      this.thighLen,
      this.shinLen,
      1.45,
    );
    // Keep right boot flat relative to ground
    this.getBoneModelTransform(this.bones.RightShin, this._vA, this._qWorld);
    this._qParentInv.copy(this._qWorld).invert();
    this.bones.RightFoot.quaternion.copy(this._qParentInv);

    this.getBoneModelTransform(this.bones.LeftThigh, this._vA, this._qWorld);
    this._vTarget.set(this.smLFoot.x, this.smLFoot.y + footFloorY, this.smLFoot.z);
    this._vPole.set(this._vA.x + 0.06, this._vA.y - 0.24, this._vA.z + 0.60);
    this.solveLimbChain(
      'LeftThigh',
      'LeftShin',
      this._vTarget,
      this._vPole,
      this.thighLen,
      this.shinLen,
      1.45,
    );
    // Keep left boot flat relative to ground
    this.getBoneModelTransform(this.bones.LeftShin, this._vA, this._qWorld);
    this._qParentInv.copy(this._qWorld).invert();
    this.bones.LeftFoot.quaternion.copy(this._qParentInv);

    this.lastPoseName = pose;
    this.lastElapsed = elapsed;
    if (this.morphBindings.length > 0) {
      this.update(dt > 0 ? dt : 1 / 60, pose, elapsed);
    }

    this.root.updateMatrixWorld(true);
  }
}
