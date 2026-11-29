import * as THREE from 'three';
import { clamp, damp, easeInOutCubic } from '../utils/math';

export type InspectFocusTarget = 'full' | 'face' | 'torso' | 'waist' | 'boots';

const INSPECT_FOCUS_LOOK_Y: Record<InspectFocusTarget, number> = {
  full: 0.94,
  face: 1.54,
  torso: 1.24,
  waist: 0.96,
  boots: 0.36,
};

interface CutsceneState {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startLook: THREE.Vector3;
  focusPos: THREE.Vector3;
  focusLook: THREE.Vector3;
}

/**
 * Xianxia Isometric-Oblique Action Camera Rig:
 * - Tight zoom lock (0.95 - 1.25x) so spatial judgment stays reliable
 * - Focus leash: pulls subtly toward Boss (max ~3.2m) while keeping Li Xiaoyao centered
 * - Smooth cutscene blend landing right on the exact gameplay camera pose before handoff
 * - Clamps camera Y above terrain height
 */
export class CameraRig {
  // 防遮挡斜俯视动作镜头（~22° 俯角，原 18.6°）：更高的机位让主角身后的柱、树、石灯不再横在视线中间，
  // 观察点由 +2.0m 降到 +1.7m，主角在画面中更靠上，脚下与前方战斗区域更完整，同时仍保留顶部约 15% 的仙山天空。
  private readonly baseOffset = new THREE.Vector3(0, 6.0, 14.7);
  private readonly lookHeight = 1.7;
  private readonly currentPos = new THREE.Vector3(0, 7.7, 14.7);
  private readonly currentLook = new THREE.Vector3(0, 2.0, 0);
  private readonly targetLook = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();

  private shakeTrauma = 0;
  private zoomFactor = 1.0;
  private followRamp = 1.0;
  private prevHeroZ: number | null = null;
  private forwardZBias = -0.85;
  private inspectLookY = 0.94;
  /** 被不可淡化的模型挡住时的升镜量（0..1），平滑过渡 */
  private occlusionLift = 0;
  private occlusionLiftTarget = 0;

  private readonly cutscene: CutsceneState = {
    active: false,
    elapsed: 0,
    duration: 2.8,
    startPos: new THREE.Vector3(),
    startLook: new THREE.Vector3(),
    focusPos: new THREE.Vector3(),
    focusLook: new THREE.Vector3(),
  };

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  addShake(amount: number): void {
    this.shakeTrauma = clamp(this.shakeTrauma + amount, 0, 1.0);
  }

  private readonly basePos = new THREE.Vector3();

  /** 不含防遮挡升镜偏移的基准机位（遮挡探测用） */
  getBaseCameraPos(): THREE.Vector3 {
    return this.basePos;
  }

  /** 主角被山体、实例化竹林等无法淡化的物体挡住时，镜头自动抬高并稍微推近，越过遮挡物 */
  setOcclusionLift(blocked: boolean): void {
    this.occlusionLiftTarget = blocked ? 1 : 0;
  }

  setZoom(factor: number): void {
    this.zoomFactor = clamp(factor, 0.92, 1.32);
  }

  snapTo(heroPos: THREE.Vector3): void {
    this.prevHeroZ = heroPos.z;
    this.forwardZBias = -0.85;
    this.occlusionLift = 0;
    this.occlusionLiftTarget = 0;
    this.currentLook.set(heroPos.x, heroPos.y + this.lookHeight, heroPos.z + this.forwardZBias);
    this.currentPos.copy(this.currentLook).addScaledVector(this.baseOffset, this.zoomFactor);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** Dramatic Boss entrance camera pan that returns smoothly right to gameplay camera! */
  startCutscene(bossPos: THREE.Vector3, duration = 2.6): void {
    this.cutscene.active = true;
    this.cutscene.elapsed = 0;
    this.cutscene.duration = duration;
    this.cutscene.startPos.copy(this.currentPos);
    this.cutscene.startLook.copy(this.currentLook);
    this.cutscene.focusLook.set(bossPos.x, this.lookHeight, bossPos.z);
    this.cutscene.focusPos.set(bossPos.x + 2.4, 4.6, bossPos.z + 7.2);
  }

  isCutsceneActive(): boolean {
    return this.cutscene.active;
  }

  /**
   * Moonlit front-facing interactive 360° title lobby framing:
   * - Defaults to gentle front breathing sway until the user drags on the Lobby 3D canvas.
   * - Supports full 360° yaw orbit, wide vertical pitch (-0.45..+0.82 rad), and smooth zoom.
   * - Portrait: frames Li Xiaoyao in the unobstructed middle window above the bottom dock.
   * - Landscape / Desktop: frames Li Xiaoyao cleanly in the left showcase pane beside the right lobby card.
   */
  updateTitleOrbit(
    heroPos: THREE.Vector3,
    elapsed: number,
    isPortrait = false,
    userYawOffset = 0,
    userPitchOffset = 0,
    userZoom = 0,
    userInteracted = false,
  ): void {
    const aspect = Math.max(0.35, this.camera.aspect || (isPortrait ? 390 / 844 : 16 / 9));
    const portraitView = isPortrait || aspect < 0.92;
    const zT = clamp(userZoom, 0, 1);
    const sway = userInteracted ? 0 : Math.sin(elapsed * 0.28) * 0.14;
    const orbitYaw = userYawOffset + sway;
    const clampedPitch = clamp(userPitchOffset, -0.45, 0.82);

    if (portraitView) {
      const baseDist = 4.35;
      const closeDist = 1.68;
      const dist = baseDist + (closeDist - baseDist) * zT;
      const lookY = heroPos.y + 0.58 + (1.42 - 0.58) * zT;
      const basePitch = 0.22 * (1 - zT) + 0.04 * zT;
      const pitch = clamp(basePitch + clampedPitch, -0.45, 0.86);
      const horizDist = dist * Math.cos(pitch);
      const bob = userInteracted ? 0 : Math.sin(elapsed * 0.48) * 0.045;
      const camY = Math.max(heroPos.y + 0.18, lookY + dist * Math.sin(pitch) + bob);
      this.currentLook.set(heroPos.x, lookY, heroPos.z);
      this.currentPos.set(
        heroPos.x + Math.sin(orbitYaw) * horizDist,
        camY,
        heroPos.z + Math.cos(orbitYaw) * horizDist,
      );
    } else {
      const baseDist = 4.75;
      const closeDist = 1.62;
      const dist = baseDist + (closeDist - baseDist) * zT;
      const lookY = heroPos.y + 1.02 + (1.50 - 1.02) * zT;
      const basePitch = 0.09 * (1 - zT) + 0.02 * zT;
      const pitch = clamp(basePitch + clampedPitch, -0.45, 0.86);
      const horizDist = dist * Math.cos(pitch);
      const bob = userInteracted ? 0 : Math.sin(elapsed * 0.45) * 0.045;
      const camY = Math.max(heroPos.y + 0.18, lookY + dist * Math.sin(pitch) + bob);
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 40);
      const actualDist = Math.hypot(horizDist, camY - lookY);
      const halfH = actualDist * Math.tan(fovRad * 0.5);
      const halfW = halfH * aspect;
      const leftZoneRatio = aspect > 1.85 ? 0.46 : 0.50;
      const targetNdcX = clamp(leftZoneRatio - 1, -0.64, -0.42);
      const rightShift = Math.abs(targetNdcX) * halfW;

      const rightX = Math.cos(orbitYaw);
      const rightZ = -Math.sin(orbitYaw);
      const lookX = heroPos.x + rightX * rightShift;
      const lookZ = heroPos.z + rightZ * rightShift;
      const camX = lookX + Math.sin(orbitYaw) * horizDist;
      const camZ = lookZ + Math.cos(orbitYaw) * horizDist;

      this.currentLook.set(lookX, lookY, lookZ);
      this.currentPos.set(camX, camY, camZ);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** Wide Donghua 3D full-cast showcase framing all 4 heroes/bosses + Li Xiaoyao's full sword & jade aura cleanly! */
  updateShowcase(heroPos: THREE.Vector3, elapsed: number): void {
    const a = Math.sin(elapsed * 0.3) * 0.08;
    this.currentLook.set(heroPos.x, 1.48, heroPos.z - 0.1);
    this.currentPos.set(heroPos.x + Math.sin(a) * 6.2, 1.82, heroPos.z + Math.cos(a) * 6.2);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  snapInspectFocus(focusTarget: InspectFocusTarget = 'full', zoomFactor = 0): void {
    const zT = clamp(zoomFactor, 0, 1);
    this.inspectLookY =
      focusTarget === 'full'
        ? INSPECT_FOCUS_LOOK_Y.full + (INSPECT_FOCUS_LOOK_Y.face - INSPECT_FOCUS_LOOK_Y.full) * zT
        : INSPECT_FOCUS_LOOK_Y[focusTarget];
  }

  /**
   * Honor-of-Kings Multi-Axis 360° Full-Inspection Dressing-Room & Full-Screen Showcase Camera:
   * - Full 360° horizontal orbit (`yawOffset`) with wide vertical pitch (`-0.50 .. +0.88 rad`) and camY >= heroPos.y + 0.18.
   * - Continuous zoom (`zoomFactor` 0..1) + Focus Target (`'full' | 'face' | 'torso' | 'waist' | 'boots'`) with smooth damped `lookY`.
   * - Full-Screen Pure 360° Mode (`fullscreen = true`): sets `targetNdcX = 0` (`panelRatio = 1.0`) so Li Xiaoyao is dead-center!
   */
  updateShopPreview(
    heroPos: THREE.Vector3,
    heroYaw: number,
    yawOffset: number,
    isPortrait: boolean,
    leftPanelRatio?: number,
    pitchOffset = 0,
    zoomFactor = 0,
    fullscreen = false,
    focusTarget: InspectFocusTarget = 'full',
    dt = 0.016,
  ): void {
    const aspect = Math.max(0.35, this.camera.aspect || (isPortrait ? 390 / 844 : 844 / 390));
    const portraitView = isPortrait || aspect < 1;
    const panelRatio = fullscreen
      ? 1.0
      : (leftPanelRatio ?? (portraitView ? 0.44 : aspect > 1.9 ? 0.44 : 0.47));
    const zT = clamp(zoomFactor, 0, 1);

    const fullDist = fullscreen
      ? portraitView
        ? clamp(1.76 / Math.max(0.43, aspect), 3.65, 4.10)
        : aspect > 1.9
          ? 3.72
          : 3.68
      : portraitView
        ? clamp(1.83 / Math.max(0.43, aspect), 3.85, 4.15)
        : aspect > 1.9
          ? 3.62
          : 3.58;

    const closeDistByFocus: Record<InspectFocusTarget, number> = {
      full: portraitView ? 1.46 : 1.36,
      face: portraitView ? 1.44 : 1.32,
      torso: portraitView ? 1.92 : 1.78,
      waist: portraitView ? 1.95 : 1.82,
      boots: portraitView ? 2.05 : 1.88,
    };
    const closeDist = closeDistByFocus[focusTarget];
    const dist = fullDist + (closeDist - fullDist) * zT;

    const desiredLocalLookY =
      focusTarget === 'full'
        ? INSPECT_FOCUS_LOOK_Y.full + (INSPECT_FOCUS_LOOK_Y.face - INSPECT_FOCUS_LOOK_Y.full) * zT
        : INSPECT_FOCUS_LOOK_Y[focusTarget];
    if (dt <= 0) {
      this.inspectLookY = desiredLocalLookY;
    } else {
      this.inspectLookY = damp(this.inspectLookY, desiredLocalLookY, 11.5, Math.min(0.1, dt));
    }
    const lookY = heroPos.y + this.inspectLookY;

    const clampedPitch = clamp(pitchOffset, -0.50, 0.88);
    const basePitch = (focusTarget === 'face' ? 0.02 : 0.06) * (1 - zT * 0.65);
    const pitch = clamp(basePitch + clampedPitch, -0.50, 0.92);

    const horizDist = dist * Math.cos(pitch);
    const camY = Math.max(heroPos.y + 0.18, lookY + dist * Math.sin(pitch));
    const actualDist = Math.hypot(horizDist, camY - lookY);

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 40);
    const halfH = actualDist * Math.tan(fovRad * 0.5);
    const halfW = halfH * aspect;

    // Full-screen mode: panelRatio = 1.0 -> targetNdcX = 0 (hero dead-center!)
    const targetNdcX = fullscreen ? 0 : clamp(panelRatio - 1, -0.72, -0.35);
    const rightShift = Math.abs(targetNdcX) * halfW;

    const orbitYaw = heroYaw + yawOffset;
    const rightX = Math.cos(orbitYaw);
    const rightZ = -Math.sin(orbitYaw);

    // Shift both camera and lookAt along +right so the hero projects cleanly onto targetNdcX at full-body & close-up
    const lookX = heroPos.x + rightX * rightShift;
    const lookZ = heroPos.z + rightZ * rightShift;
    const camX = lookX + Math.sin(orbitYaw) * horizDist;
    const camZ = lookZ + Math.cos(orbitYaw) * horizDist;

    this.currentPos.set(camX, camY, camZ);
    this.currentLook.set(lookX, lookY, lookZ);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** Convenience alias for Full-Screen 360° Hero Inspection. */
  updateHeroInspect(
    heroPos: THREE.Vector3,
    heroYaw: number,
    yawOffset: number,
    isPortrait: boolean,
    pitchOffset = 0,
    zoomFactor = 0,
    focusTarget: InspectFocusTarget = 'full',
    dt = 0.016,
  ): void {
    this.updateShopPreview(
      heroPos,
      heroYaw,
      yawOffset,
      isPortrait,
      1.0,
      pitchOffset,
      zoomFactor,
      true,
      focusTarget,
      dt,
    );
  }

  updateGameplay(
    dt: number,
    elapsed: number,
    heroPos: THREE.Vector3,
    bossPos: THREE.Vector3 | null,
    mouseNdc: { x: number; y: number },
  ): void {
    // Track forward -Z canyon crossing movement to bias camera sightline ahead over pillars/bridges
    let desiredForwardBias = -0.75;
    if (this.prevHeroZ !== null && dt > 1e-4) {
      const vz = (heroPos.z - this.prevHeroZ) / dt;
      if (vz < -0.4) desiredForwardBias = -1.25;
      else if (vz > 0.4) desiredForwardBias = -0.5;
    }
    this.prevHeroZ = heroPos.z;
    this.forwardZBias = damp(this.forwardZBias, desiredForwardBias, 5.0, dt);

    // Compute exact desired gameplay look & position
    this.targetLook.set(heroPos.x, heroPos.y + this.lookHeight, heroPos.z);
    if (bossPos) {
      // Leash focus at most 3.0m toward Boss so Li Xiaoyao always stays near center
      const dx = bossPos.x - heroPos.x;
      const dz = bossPos.z - heroPos.z;
      const d = Math.hypot(dx, dz);
      const bias = Math.min(3.0, d * 0.24);
      if (d > 0.01) {
        this.targetLook.x += (dx / d) * bias;
        this.targetLook.z += (dz / d) * bias;
      }
      this.targetLook.z += this.forwardZBias * 0.4;
    } else {
      // Slight forward -Z bias toward canyon crossings + gentle mouse lead
      this.targetLook.x += clamp(mouseNdc.x, -1, 1) * 0.75;
      this.targetLook.z += this.forwardZBias - clamp(mouseNdc.y, -1, 1) * 0.55;
    }

    const desiredZoom = bossPos ? 1.12 : this.zoomFactor;
    this.targetPos.copy(this.targetLook).addScaledVector(this.baseOffset, desiredZoom);
    this.basePos.copy(this.targetPos);
    // 防遮挡升镜：遮挡出现时快速抬升（~0.25s），消失后缓慢回落（~0.8s），避免镜头来回抽动
    this.occlusionLift = damp(
      this.occlusionLift,
      this.occlusionLiftTarget,
      this.occlusionLiftTarget > this.occlusionLift ? 4.2 : 1.4,
      dt,
    );
    if (this.occlusionLift > 0.001) {
      const lift = easeInOutCubic(clamp(this.occlusionLift, 0, 1));
      this.targetPos.y += lift * 3.4;
      this.targetPos.z -= lift * 2.6 * desiredZoom;
    }

    if (this.cutscene.active) {
      this.cutscene.elapsed += dt;
      const p = clamp(this.cutscene.elapsed / this.cutscene.duration, 0, 1);
      if (p < 0.34) {
        const u = easeInOutCubic(p / 0.34);
        this.currentPos.lerpVectors(this.cutscene.startPos, this.cutscene.focusPos, u);
        this.currentLook.lerpVectors(this.cutscene.startLook, this.cutscene.focusLook, u);
      } else if (p < 0.72) {
        // Hold dramatic view with subtle drift
        const drift = (p - 0.34) * 1.4;
        this.currentPos.set(
          this.cutscene.focusPos.x - drift * 1.6,
          this.cutscene.focusPos.y + drift * 0.35,
          this.cutscene.focusPos.z,
        );
        this.currentLook.copy(this.cutscene.focusLook);
      } else {
        // Return directly onto live gameplay camera target so zero jump-cut occurs on handoff
        const u = easeInOutCubic((p - 0.72) / 0.28);
        this.currentPos.lerpVectors(this.cutscene.focusPos, this.targetPos, u);
        this.currentLook.lerpVectors(this.cutscene.focusLook, this.targetLook, u);
      }
      if (p >= 1) {
        this.cutscene.active = false;
        this.followRamp = 0.25;
      }
    } else {
      this.followRamp = Math.min(1, this.followRamp + dt * 1.8);
      const lambda = 7.5 * this.followRamp;
      this.currentPos.x = damp(this.currentPos.x, this.targetPos.x, lambda, dt);
      this.currentPos.y = damp(this.currentPos.y, this.targetPos.y, lambda, dt);
      this.currentPos.z = damp(this.currentPos.z, this.targetPos.z, lambda, dt);
      this.currentLook.x = damp(this.currentLook.x, this.targetLook.x, lambda * 1.15, dt);
      this.currentLook.y = damp(this.currentLook.y, this.targetLook.y, lambda * 1.15, dt);
      this.currentLook.z = damp(this.currentLook.z, this.targetLook.z, lambda * 1.15, dt);
    }

    // Clamp camera well above ground level
    this.currentPos.y = Math.max(2.2, this.currentPos.y);

    // Trauma-squared screen shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTrauma > 0.001) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.42;
      sx = Math.sin(elapsed * 67.3) * mag;
      sy = Math.cos(elapsed * 81.9) * mag * 0.75;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
    }

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }
}
