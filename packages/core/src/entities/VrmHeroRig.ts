import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  VRM,
  VRMExpressionPresetName,
  VRMHumanBoneName,
  VRMLoaderPlugin,
  VRMUtils,
} from '@pixiv/three-vrm';
import type { PoseName } from './CharacterRig';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function easeOutCubic(u: number): number {
  const t = clamp(u, 0, 1);
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

function easeInQuad(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t;
}

const COMBAT_EXPRESSIVE_POSES = new Set<PoseName>([
  'combo1',
  'combo2',
  'combo3',
  'parryCounter',
  'castQ',
  'castE',
  'castR',
  'enemyWindup',
  'enemySlash',
  'bossSlam',
]);

/**
 * Shared organic 3D blinking & facial expression controller used by BOTH native VRM rigs
 * (`VrmHeroRig`) and VRoid-hybrid GLB rigs (`HeroGlbRig`).
 *
 * Timing curve:
 * - Interval between blinks: 2.6–5.2 s (per-instance phase jitter prevents synchronized robot blinks)
 * - Fast 75 ms ease-in close -> 45 ms hold -> 130 ms smooth open (~18% chance of quick double-blink)
 * - Gentle warm `happy` (0.12–0.18) in Lobby / Showcase idle
 * - Determined `angry` (0.35) during active combat combos & skills
 */
export class VroidBlinkExpressionDriver {
  private rngState: number;
  private waitTimer: number;
  private blinkPhase: 'idle' | 'closing' | 'hold' | 'opening' | 'doubleGap' = 'idle';
  private phaseTimer = 0;
  private doublePending = false;

  blinkWeight = 0;
  happyWeight = 0;
  angryWeight = 0;

  constructor(seed = 1337) {
    this.rngState = (Math.abs(Math.floor(seed * 7919)) % 233280) + 1;
    // Start slightly offset so multiple characters on screen blink independently
    this.waitTimer = 1.4 + this.nextRand() * 2.4;
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 9301 + 49297) % 233280;
    return this.rngState / 233280;
  }

  private scheduleNextBlink(): void {
    this.waitTimer = 2.6 + this.nextRand() * 2.6;
  }

  update(dt: number, pose: PoseName, elapsed: number): void {
    const stepDt = clamp(dt > 0 ? dt : 1 / 60, 0.001, 0.08);

    // 1. Organic 3D eyelid blink state machine
    if (pose === 'dead') {
      this.blinkWeight = damp(this.blinkWeight, 1.0, 8, stepDt);
    } else if (pose === 'hit' || pose === 'stagger') {
      this.blinkWeight = damp(this.blinkWeight, 0.82, 18, stepDt);
    } else {
      if (this.blinkPhase === 'idle') {
        this.blinkWeight = damp(this.blinkWeight, 0, 24, stepDt);
        this.waitTimer -= stepDt;
        if (this.waitTimer <= 0) {
          this.blinkPhase = 'closing';
          this.phaseTimer = 0;
          this.doublePending = this.nextRand() < 0.18;
        }
      } else if (this.blinkPhase === 'closing') {
        this.phaseTimer += stepDt;
        const u = clamp(this.phaseTimer / 0.075, 0, 1);
        this.blinkWeight = easeInQuad(u);
        if (u >= 1) {
          this.blinkPhase = 'hold';
          this.phaseTimer = 0;
          this.blinkWeight = 1.0;
        }
      } else if (this.blinkPhase === 'hold') {
        this.phaseTimer += stepDt;
        this.blinkWeight = 1.0;
        if (this.phaseTimer >= 0.045) {
          this.blinkPhase = 'opening';
          this.phaseTimer = 0;
        }
      } else if (this.blinkPhase === 'opening') {
        this.phaseTimer += stepDt;
        const u = clamp(this.phaseTimer / 0.130, 0, 1);
        this.blinkWeight = 1.0 - easeOutCubic(u);
        if (u >= 1) {
          this.blinkWeight = 0;
          if (this.doublePending) {
            this.doublePending = false;
            this.blinkPhase = 'doubleGap';
            this.phaseTimer = 0;
          } else {
            this.blinkPhase = 'idle';
            this.scheduleNextBlink();
          }
        }
      } else if (this.blinkPhase === 'doubleGap') {
        this.phaseTimer += stepDt;
        this.blinkWeight = 0;
        if (this.phaseTimer >= 0.115) {
          this.blinkPhase = 'closing';
          this.phaseTimer = 0;
        }
      }
    }

    // 2. Contextual facial expressions:
    // Keep neutral/serene closed-mouth elegance during Lobby idle (so natural 3D eyelid blinking shines without
    // cracking open the VRoid mouth!), subtle warm smile (0.18) on showcaseFlourish, and determined focus in combat!
    const isCombatAction = COMBAT_EXPRESSIVE_POSES.has(pose);
    const targetHappy = pose === 'showcaseFlourish' ? 0.18 : 0.0;
    const targetAngry = isCombatAction ? 0.35 : pose === 'block' ? 0.18 : 0.0;

    this.happyWeight = damp(this.happyWeight, targetHappy, 5.5, stepDt);
    this.angryWeight = damp(this.angryWeight, targetAngry, 10.0, stepDt);
    void elapsed;
  }
}

export interface VrmHeroRigOptions {
  modelUrl: string;
  targetHeight?: number;
  poseProfile?: 'default' | 'linger' | 'yueru' | 'xuanying' | 'jiujianxian' | 'boss';
  blinkSeed?: number;
}

export interface VrmHeroRigAudit {
  loaded: boolean;
  failed: boolean;
  vrmVersion: string;
  modelUrl: string;
  hasExpressionManager: boolean;
  hasSpringBones: boolean;
  triangles: number;
}

function resolveVrmUrl(modelUrl: string): string {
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

/**
 * Native VRoid Studio `.vrm` (VRM 0.x & VRM 1.0) hero loader & real-time rig driver powered by `@pixiv/three-vrm`.
 * Supports any `.vrm` exported directly from VRoid Studio GUI with humanoid bone posing,
 * real `vrm.expressionManager` blinking/expressions, and `vrm.springBoneManager` hair/cloth physics.
 */
export class VrmHeroRig {
  readonly root = new THREE.Group();
  readonly rightHandSocket = new THREE.Group();
  readonly leftHandSocket = new THREE.Group();
  readonly headSocket = new THREE.Group();
  readonly backSocket = new THREE.Group();

  private vrm: VRM | null = null;
  private loaded = false;
  private failed = false;
  private triangles = 0;
  private vrmVersion = 'unknown';
  private readonly modelUrl: string;
  private readonly targetHeight: number;
  private readonly poseProfile: NonNullable<VrmHeroRigOptions['poseProfile']>;
  private readonly expressionDriver: VroidBlinkExpressionDriver;

  // Smoothed humanoid rotation targets (degrees/radians damped smoothly)
  private smSpinePitch = 0;
  private smSpineYaw = 0;
  private smHeadYaw = 0;
  private smHeadPitch = 0;
  private smHeadRoll = 0;
  private smRArmZ = -1.18;
  private smLArmZ = 1.18;
  private smRArmX = 0.08;
  private smLArmX = 0.08;
  private smRForearmY = 0.16;
  private smLForearmY = -0.16;
  private smRLegX = 0;
  private smLLegX = 0;
  private smRKneeX = 0;
  private smLKneeX = 0;
  private smHipsY = 0;
  private baseHipsY = 0.92;
  private hasAppliedPose = false;

  constructor(
    options: VrmHeroRigOptions,
    onReady?: (vrm: VRM) => void,
    onFail?: (err: unknown) => void,
  ) {
    this.modelUrl = options.modelUrl;
    this.targetHeight = options.targetHeight ?? 1.72;
    this.poseProfile = options.poseProfile ?? 'default';
    this.expressionDriver = new VroidBlinkExpressionDriver(
      options.blinkSeed ?? Math.round(Math.random() * 10000),
    );
    this.root.name = `vrm_hero_rig_${this.poseProfile}`;

    this.loadVrm(onReady, onFail);
  }

  private loadVrm(onReady?: (vrm: VRM) => void, onFail?: (err: unknown) => void): void {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.load(
      resolveVrmUrl(this.modelUrl),
      (gltf) => {
        try {
          const vrm = gltf.userData.vrm as VRM | undefined;
          if (!vrm) {
            throw new Error(`Loaded file ${this.modelUrl} does not contain valid VRM data`);
          }

          // Optimize geometry & skeleton cleanly (recommended by @pixiv/three-vrm v3)
          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.combineSkeletons(gltf.scene);
          // Rotate VRM 0.x models (-Z front) to match VRM 1.0 & Shushan arena (+Z front)
          VRMUtils.rotateVRM0(vrm);

          this.vrmVersion = vrm.meta?.metaVersion ?? 'unknown';

          // Normalize character height and ground feet cleanly at y = 0
          vrm.scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(vrm.scene);
          const size = new THREE.Vector3();
          box.getSize(size);
          if (size.y > 0.05) {
            const scale = this.targetHeight / size.y;
            vrm.scene.scale.setScalar(scale);
            vrm.scene.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3().setFromObject(vrm.scene);
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            vrm.scene.position.set(-center.x, -scaledBox.min.y, -center.z);
          }

          let triCount = 0;
          vrm.scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = false;
              obj.frustumCulled = false;
              const geo = obj.geometry;
              if (geo) {
                triCount += geo.index
                  ? Math.floor(geo.index.count / 3)
                  : Math.floor((geo.attributes.position?.count ?? 0) / 3);
              }
            }
          });
          this.triangles = triCount;

          // Attach weapon & cosmetic sockets to VRM raw humanoid bones
          const rHand = vrm.humanoid.getRawBoneNode(VRMHumanBoneName.RightHand);
          const lHand = vrm.humanoid.getRawBoneNode(VRMHumanBoneName.LeftHand);
          const head = vrm.humanoid.getRawBoneNode(VRMHumanBoneName.Head);
          const chest =
            vrm.humanoid.getRawBoneNode(VRMHumanBoneName.UpperChest) ??
            vrm.humanoid.getRawBoneNode(VRMHumanBoneName.Chest) ??
            vrm.humanoid.getRawBoneNode(VRMHumanBoneName.Spine);
          const hips = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Hips);
          if (hips) {
            this.baseHipsY = hips.position.y;
            this.smHipsY = hips.position.y;
          }

          if (rHand) rHand.add(this.rightHandSocket);
          if (lHand) lHand.add(this.leftHandSocket);
          if (head) head.add(this.headSocket);
          if (chest) chest.add(this.backSocket);

          this.vrm = vrm;
          this.root.add(vrm.scene);
          this.loaded = true;
          this.hasAppliedPose = false;

          onReady?.(vrm);
        } catch (err) {
          this.failed = true;
          onFail?.(err);
        }
      },
      undefined,
      (err) => {
        this.failed = true;
        onFail?.(err);
      },
    );
  }

  isReady(): boolean {
    return this.loaded && this.vrm !== null;
  }

  hasFailed(): boolean {
    return this.failed;
  }

  getVrm(): VRM | null {
    return this.vrm;
  }

  getAudit(): VrmHeroRigAudit {
    return {
      loaded: this.loaded,
      failed: this.failed,
      vrmVersion: this.vrmVersion,
      modelUrl: this.modelUrl,
      hasExpressionManager: Boolean(this.vrm?.expressionManager),
      hasSpringBones: Boolean(this.vrm?.springBoneManager),
      triangles: this.triangles,
    };
  }

  /**
   * Drives VRM Humanoid bones, real 3D blinking/expressions (`vrm.expressionManager`),
   * and live spring-bone hair/cloth physics (`vrm.update(dt)`) from Shushan's pose state.
   */
  applyVrmPose(pose: PoseName, t: number, elapsed: number, dt: number, moveSpeed = 0): void {
    const vrm = this.vrm;
    if (!this.loaded || !vrm) return;

    const stepDt = this.hasAppliedPose && dt > 0 ? clamp(dt, 0.001, 0.05) : 1 / 60;
    const snap = !this.hasAppliedPose;

    const breathWave = Math.sin(elapsed * 1.65) * 0.75 + Math.sin(elapsed * 3.30 - 0.55) * 0.20;
    let spinePitch = 0.02 - breathWave * 0.014;
    let spineYaw = -0.06 + Math.sin(elapsed * 0.78) * 0.018;
    let headYaw = 0.05 + Math.sin(elapsed * 0.61) * 0.032;
    let headPitch = -0.01 + breathWave * 0.012;
    let headRoll = Math.sin(elapsed * 0.43 + 0.5) * 0.016;
    // Relaxed arms-down Xianxia showcase poise (VRoid T-pose upperArms rotate ~1.18 rad downward)
    let rArmZ = -1.16 + breathWave * 0.02;
    let lArmZ = 1.16 - breathWave * 0.02;
    let rArmX = 0.08;
    let lArmX = 0.06;
    let rForearmY = 0.18;
    let lForearmY = -0.18;
    let rLegX = -0.03;
    let lLegX = 0.04;
    let rKneeX = 0.04;
    let lKneeX = 0.03;
    let hipsOffsetY = breathWave * 0.006;
    let lambda = 14;

    if (pose === 'run') {
      const cyc = elapsed * (moveSpeed > 0.1 ? 10.6 : 9.2);
      const s = Math.sin(cyc);
      spinePitch = 0.18;
      spineYaw = s * 0.14;
      headYaw = -spineYaw * 0.65;
      headPitch = -0.10;
      rArmZ = -1.06;
      lArmZ = 1.06;
      rArmX = -0.35 * s;
      lArmX = 0.35 * s;
      rForearmY = 0.45;
      lForearmY = -0.45;
      rLegX = s * 0.48;
      lLegX = -s * 0.48;
      rKneeX = Math.max(0, -Math.cos(cyc)) * 0.62;
      lKneeX = Math.max(0, Math.cos(cyc)) * 0.62;
      hipsOffsetY = -0.035 + Math.abs(s) * 0.04;
      lambda = 24;
    } else if (pose === 'combo1' || pose === 'combo2' || pose === 'combo3' || pose === 'parryCounter') {
      const u = easeOutCubic(clamp(t, 0, 1));
      const swing = Math.sin(u * Math.PI);
      spinePitch = 0.12;
      spineYaw = (pose === 'combo2' ? 1 : -1) * (0.48 * (u * 2 - 1));
      headYaw = -spineYaw * 0.55;
      rArmZ = -0.42 - swing * 0.38;
      rArmX = -0.58 + u * 1.12;
      lArmZ = 0.96;
      lArmX = 0.28;
      rForearmY = 0.55;
      rLegX = -0.22;
      lLegX = 0.24;
      rKneeX = 0.26;
      lKneeX = 0.18;
      hipsOffsetY = -0.06;
      lambda = 32;
    } else if (pose === 'castQ' || pose === 'castE' || pose === 'castR') {
      const u = easeOutCubic(clamp(t, 0, 1));
      spinePitch = pose === 'castQ' ? 0.10 : -0.12 * u;
      spineYaw = pose === 'castQ' ? (u - 0.5) * 0.72 : 0;
      rArmZ = pose === 'castQ' ? -0.48 : -0.18;
      lArmZ = pose === 'castQ' ? 0.68 : 0.42;
      rArmX = pose === 'castQ' ? -0.55 : -1.15 * u;
      lArmX = pose === 'castQ' ? -0.35 : -0.78 * u;
      hipsOffsetY = pose === 'castR' ? Math.sin(u * Math.PI) * 0.24 : -0.04;
      lambda = 28;
    } else if (pose === 'block') {
      spinePitch = 0.10;
      spineYaw = -0.28;
      headYaw = 0.24;
      rArmZ = -0.52;
      rArmX = -0.68;
      rForearmY = 0.85;
      lArmZ = 0.78;
      lArmX = -0.42;
      hipsOffsetY = -0.07;
      lambda = 26;
    } else if (pose === 'dodge') {
      spinePitch = 0.36;
      spineYaw = -0.26;
      headPitch = -0.20;
      rArmZ = -0.88;
      lArmZ = 0.88;
      rArmX = 0.45;
      lArmX = -0.38;
      hipsOffsetY = -0.14;
      lambda = 32;
    } else if (pose === 'hit' || pose === 'stagger') {
      const sway = pose === 'stagger' ? Math.sin(elapsed * 8.0) * 0.14 : (1 - clamp(t, 0, 1)) * 0.30;
      spinePitch = -0.22;
      spineYaw = sway;
      rArmZ = -0.72;
      lArmZ = 0.72;
      hipsOffsetY = -0.06;
      lambda = 28;
    } else if (pose === 'dead') {
      const u = easeOutCubic(clamp(t, 0, 1));
      spinePitch = -1.25 * u;
      hipsOffsetY = -0.68 * u;
      lambda = 20;
    }

    const sm = (cur: number, nxt: number) => (snap ? nxt : damp(cur, nxt, lambda, stepDt));
    this.smSpinePitch = sm(this.smSpinePitch, spinePitch);
    this.smSpineYaw = sm(this.smSpineYaw, spineYaw);
    this.smHeadYaw = sm(this.smHeadYaw, headYaw);
    this.smHeadPitch = sm(this.smHeadPitch, headPitch);
    this.smHeadRoll = sm(this.smHeadRoll, headRoll);
    this.smRArmZ = sm(this.smRArmZ, rArmZ);
    this.smLArmZ = sm(this.smLArmZ, lArmZ);
    this.smRArmX = sm(this.smRArmX, rArmX);
    this.smLArmX = sm(this.smLArmX, lArmX);
    this.smRForearmY = sm(this.smRForearmY, rForearmY);
    this.smLForearmY = sm(this.smLForearmY, lForearmY);
    this.smRLegX = sm(this.smRLegX, rLegX);
    this.smLLegX = sm(this.smLLegX, lLegX);
    this.smRKneeX = sm(this.smRKneeX, rKneeX);
    this.smLKneeX = sm(this.smLKneeX, lKneeX);
    this.smHipsY = sm(this.smHipsY, this.baseHipsY + hipsOffsetY);
    this.hasAppliedPose = true;

    const getBone = (name: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(name);
    const hips = getBone(VRMHumanBoneName.Hips);
    const spine = getBone(VRMHumanBoneName.Spine);
    const chest = getBone(VRMHumanBoneName.Chest);
    const neck = getBone(VRMHumanBoneName.Neck);
    const head = getBone(VRMHumanBoneName.Head);
    const rUpArm = getBone(VRMHumanBoneName.RightUpperArm);
    const lUpArm = getBone(VRMHumanBoneName.LeftUpperArm);
    const rLoArm = getBone(VRMHumanBoneName.RightLowerArm);
    const lLoArm = getBone(VRMHumanBoneName.LeftLowerArm);
    const rUpLeg = getBone(VRMHumanBoneName.RightUpperLeg);
    const lUpLeg = getBone(VRMHumanBoneName.LeftUpperLeg);
    const rLoLeg = getBone(VRMHumanBoneName.RightLowerLeg);
    const lLoLeg = getBone(VRMHumanBoneName.LeftLowerLeg);

    if (hips) hips.position.y = this.smHipsY;
    if (spine) spine.rotation.set(this.smSpinePitch * 0.45, this.smSpineYaw * 0.45, 0);
    if (chest) chest.rotation.set(this.smSpinePitch * 0.55, this.smSpineYaw * 0.55, 0);
    if (neck) neck.rotation.set(this.smHeadPitch * 0.35, this.smHeadYaw * 0.35, this.smHeadRoll * 0.35);
    if (head) head.rotation.set(this.smHeadPitch * 0.65, this.smHeadYaw * 0.65, this.smHeadRoll * 0.65);
    if (rUpArm) rUpArm.rotation.set(this.smRArmX, 0, this.smRArmZ);
    if (lUpArm) lUpArm.rotation.set(this.smLArmX, 0, this.smLArmZ);
    if (rLoArm) rLoArm.rotation.set(0, this.smRForearmY, 0);
    if (lLoArm) lLoArm.rotation.set(0, this.smLForearmY, 0);
    if (rUpLeg) rUpLeg.rotation.set(this.smRLegX, 0, 0);
    if (lUpLeg) lUpLeg.rotation.set(this.smLLegX, 0, 0);
    if (rLoLeg) rLoLeg.rotation.set(-this.smRKneeX, 0, 0);
    if (lLoLeg) lLoLeg.rotation.set(-this.smLKneeX, 0, 0);

    // Real-time VRoid 3D blinking & expression manager + spring bone hair/cloth physics
    this.expressionDriver.update(stepDt, pose, elapsed);
    const expr = vrm.expressionManager;
    if (expr) {
      expr.setValue(VRMExpressionPresetName.Blink, this.expressionDriver.blinkWeight);
      expr.setValue(VRMExpressionPresetName.Happy, this.expressionDriver.happyWeight);
      expr.setValue(VRMExpressionPresetName.Angry, this.expressionDriver.angryWeight);
    }

    vrm.update(stepDt);
  }

  dispose(): void {
    if (this.vrm) {
      this.root.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
    this.loaded = false;
  }
}
