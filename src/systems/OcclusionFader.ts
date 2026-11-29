import * as THREE from 'three';

/**
 * 通用视线遮挡淡化系统（Sightline Occlusion Fader）
 *
 * 旧方案只处理少量手工登记的道具（2D 线段距离判断，不看高度），
 * 竹丛、山石、殿宇、大世界建筑等大量模型从未登记，常把李逍遥整个挡住。
 *
 * 新方案：
 * 1. 自动扫描场景根节点下的所有静态网格，按“道具”聚合为淡化单元（向上合并到半径 ≤ 5m 的祖先组），
 *    一次性缓存世界包围盒；布局/生态切换时通过 markDirty() 重建。
 * 2. 每 ~50ms 从相机向多个采样点（主角头/胸/膝/左右肩、锁定目标、同伴、近身敌人）发射线段，
 *    先做 AABB 线段裁剪，再做精确三角形射线检测，命中的单元淡化。
 * 3. 淡化时为该单元临时克隆材质（不污染共享材质，不影响同材质的其它道具），完全恢复后换回原材质，
 *    保证不淡化时渲染批次/排序与原来完全一致。
 * 4. 相机钻进树冠/岩石内部时整组淡出，避免整屏被一块模型糊住。
 */

export interface OcclusionSample {
  /** 世界坐标采样点 */
  point: THREE.Vector3;
  /** 命中后淡化到的目标透明度（主角用更低值，周边目标用更高值） */
  alpha: number;
}

/** 不可淡化的动态遮挡体（敌人、Boss、坐骑）：用竖直圆柱近似 */
export interface OcclusionBlocker {
  pos: THREE.Vector3;
  radius: number;
  height: number;
}

interface FadeUnit {
  root: THREE.Object3D;
  meshes: THREE.Mesh[];
  box: THREE.Box3;
  alpha: number;
  target: number;
  holdTimer: number;
  swapped: boolean;
  originals: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  clones: Map<THREE.Material, THREE.Material>;
  label: string;
  /** 实例化网格中的单个实例：用逐实例抖动镂空（dither）淡化，不改材质透明队列 */
  instanced?: { mesh: THREE.InstancedMesh; index: number; attr: THREE.InstancedBufferAttribute };
}

const INSTANCE_FADE_ATTR = 'instanceFade';

/**
 * 为实例化网格的材质打补丁：逐实例 instanceFade 属性 + 屏幕空间交错噪声镂空。
 * 仍在不透明队列渲染、写深度，没有排序问题；fade=1 时与原材质完全一致。
 */
function makeInstanceDitherMaterial(src: THREE.Material): THREE.Material {
  const m = src.clone();
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float ${INSTANCE_FADE_ATTR};\nvarying float vInstFade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvInstFade = ${INSTANCE_FADE_ATTR};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstFade;')
      .replace(
        '#include <clipping_planes_fragment>',
        /* glsl */ `#include <clipping_planes_fragment>
        if ( vInstFade < 0.999 ) {
          float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
          if ( ign > vInstFade ) discard;
        }`,
      );
  };
  m.customProgramCacheKey = () => `${src.customProgramCacheKey()}|inst-dither-fade-v1`;
  return m;
}

type OpacityMaterial = THREE.Material & { opacity: number; transparent: boolean };

const MAX_UNIT_RADIUS = 5.2;
const CHECK_INTERVAL = 0.05;
const HOLD_TIME = 0.22;
const FADE_OUT_SPEED = 11;
const FADE_IN_SPEED = 5.5;

function isFadeableMaterial(mat: THREE.Material): mat is OpacityMaterial {
  if ((mat as THREE.ShaderMaterial).isShaderMaterial) return false;
  if (mat.blending !== THREE.NormalBlending) return false;
  if (!('opacity' in mat)) return false;
  const m = mat as OpacityMaterial;
  // 本身就是半透明的雾片 / 光晕 / 水面，不需要再淡化
  if (m.transparent && m.opacity < 0.7) return false;
  return true;
}

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

export class OcclusionFader {
  private units: FadeUnit[] = [];
  private readonly unitByObject = new Map<THREE.Object3D, FadeUnit>();
  private readonly excluded = new Set<THREE.Object3D>();
  private dirty = true;
  private checkTimer = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly probeRaycaster = new THREE.Raycaster();
  private readonly probeDir = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpBox = new THREE.Box3();
  private readonly hitUnits = new Map<FadeUnit, number>();
  private readonly visibleUnits: FadeUnit[] = [];
  private lastOccludedLabels: string[] = [];
  private heroOccluded = false;
  private heroBlockedByUnfadeable = false;
  private enabled = true;

  private hardOccluders: Array<{ mesh: THREE.Mesh; box: THREE.Box3 }> = [];

  constructor(private readonly root: THREE.Object3D) {}

  /** 排除整棵子树（天穹、远山背景、水面等永远不该淡化的对象） */
  exclude(...objects: Array<THREE.Object3D | null | undefined>): void {
    for (const o of objects) if (o) this.excluded.add(o);
    this.dirty = true;
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** 立即恢复所有被淡化的道具（切到大厅/商店/展示台时调用） */
  reset(): void {
    this.restoreAll();
    this.heroOccluded = false;
    this.heroBlockedByUnfadeable = false;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.restoreAll();
  }

  /** 当前主角是否被（任何）模型挡住 —— 用于驱动主角 X 光剪影 */
  isHeroOccluded(): boolean {
    return this.heroOccluded;
  }

  /** 主角是否被无法淡化的场景模型（着色器材质山体、实例化竹林等）挡住 → 驱动镜头升镜 */
  isHeroBlockedByUnfadeable(): boolean {
    return this.heroBlockedByUnfadeable;
  }

  getStats(): {
    fadeUnits: number;
    hardOccluders: number;
    fadingNow: number;
    heroOccluded: boolean;
    heroHardBlocked: boolean;
    occluders: string[];
  } {
    let fading = 0;
    for (const u of this.units) if (u.alpha < 0.995) fading++;
    return {
      fadeUnits: this.units.length,
      hardOccluders: this.hardOccluders.length,
      fadingNow: fading,
      heroOccluded: this.heroOccluded,
      heroHardBlocked: this.heroBlockedByUnfadeable,
      occluders: this.lastOccludedLabels.slice(0, 8),
    };
  }

  private rebuild(): void {
    this.restoreAll();
    this.units = [];
    this.hardOccluders = [];
    this.unitByObject.clear();
    this.root.updateMatrixWorld(true);

    const boxMemo = new Map<THREE.Object3D, THREE.Box3>();
    const boxOf = (o: THREE.Object3D): THREE.Box3 => {
      let b = boxMemo.get(o);
      if (!b) {
        b = new THREE.Box3().setFromObject(o);
        boxMemo.set(o, b);
      }
      return b;
    };
    const radiusXZ = (b: THREE.Box3): number => {
      if (b.isEmpty()) return 0;
      return Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5;
    };
    const isExcluded = (o: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = o;
      while (cur) {
        if (this.excluded.has(cur) || cur.userData?.noOcclusionFade) return true;
        if (cur === this.root) return false;
        cur = cur.parent;
      }
      return false;
    };

    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if ((mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (isExcluded(mesh)) return;
      const inst = mesh as unknown as THREE.InstancedMesh;
      if (
        inst.isInstancedMesh &&
        inst.count <= 2400 &&
        !Array.isArray(inst.material) &&
        isFadeableMaterial(inst.material) &&
        !(inst.material as OpacityMaterial).transparent
      ) {
        this.addInstancedUnits(inst);
        return;
      }
      if (inst.isInstancedMesh || !materialsOf(mesh).some(isFadeableMaterial)) {
        // 不可淡化的遮挡体（着色器山体、实例化竹林等）：只参与“主角被挡 → 显示剪影”的判断
        if (inst.isInstancedMesh && inst.count > 480) return; // 草地等海量实例，既矮又不挡人
        const mats = materialsOf(mesh);
        if (mats.every((mm) => mm.blending !== THREE.NormalBlending || (mm.transparent && (mm as OpacityMaterial).opacity < 0.7))) return;
        const hb = new THREE.Box3().setFromObject(mesh);
        if (hb.isEmpty() || hb.max.y < 1.05 || hb.min.y > 9.5) return;
        if (hb.max.y - hb.min.y < 0.7 && hb.max.y < 1.6) return;
        this.hardOccluders.push({ mesh, box: hb.expandByScalar(0.1) });
        return;
      }

      // 聚合为“道具单元”：向上合并到半径不超过 MAX_UNIT_RADIUS 的祖先组
      let unitRoot: THREE.Object3D = mesh;
      let parent = mesh.parent;
      while (parent && parent !== this.root) {
        const pb = boxOf(parent);
        if (radiusXZ(pb) > MAX_UNIT_RADIUS || pb.max.y - pb.min.y > 16) break;
        unitRoot = parent;
        parent = parent.parent;
      }

      const box = boxOf(unitRoot);
      if (box.isEmpty()) return;
      const height = box.max.y - box.min.y;
      // 地面、台阶、路沿、法阵等低矮物体不会挡视线
      if (box.max.y < 1.05 || (height < 0.7 && box.max.y < 1.6)) return;
      // 天上的浮岛、孔明灯等离地很高的物体不在战斗视线内
      if (box.min.y > 9.5) return;

      let unit = this.unitByObject.get(unitRoot);
      if (!unit) {
        unit = {
          root: unitRoot,
          meshes: [],
          box: box.clone().expandByScalar(0.15),
          alpha: 1,
          target: 1,
          holdTimer: 0,
          swapped: false,
          originals: new Map(),
          clones: new Map(),
          label: unitRoot.name || mesh.name || mesh.geometry.type,
        };
        this.unitByObject.set(unitRoot, unit);
        this.units.push(unit);
      }
      unit.meshes.push(mesh);
    });

    this.dirty = false;
  }

  private addInstancedUnits(inst: THREE.InstancedMesh): void {
    const geo = inst.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const gb = geo.boundingBox;
    if (!gb) return;
    let attr = geo.getAttribute(INSTANCE_FADE_ATTR) as THREE.InstancedBufferAttribute | undefined;
    const pending: FadeUnit[] = [];
    const im = new THREE.Matrix4();
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, im);
      im.premultiply(inst.matrixWorld);
      const box = gb.clone().applyMatrix4(im);
      if (box.isEmpty() || box.max.y < 1.05 || box.min.y > 9.5) continue;
      if (box.max.y - box.min.y < 0.7 && box.max.y < 1.6) continue;
      pending.push({
        root: inst,
        meshes: [],
        box: box.expandByScalar(0.1),
        alpha: 1,
        target: 1,
        holdTimer: 0,
        swapped: false,
        originals: new Map(),
        clones: new Map(),
        label: `${inst.name || geo.type}#${i}`,
        instanced: { mesh: inst, index: i, attr: undefined as unknown as THREE.InstancedBufferAttribute },
      });
    }
    if (pending.length === 0) return;
    if (!attr) {
      const arr = new Float32Array(inst.instanceMatrix.count).fill(1);
      attr = new THREE.InstancedBufferAttribute(arr, 1);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(INSTANCE_FADE_ATTR, attr);
    }
    if (!inst.userData.instDitherPatched) {
      inst.material = makeInstanceDitherMaterial(inst.material as THREE.Material);
      inst.userData.instDitherPatched = true;
    }
    for (const u of pending) {
      u.instanced!.attr = attr;
      this.units.push(u);
    }
  }

  /**
   * @param cameraPos 当前相机位置（含震屏前位置即可）
   * @param heroSamples 主角身上的采样点（命中即判定主角被挡）
   * @param extraSamples 锁定目标、同伴、近身敌人、前方路线等次要采样点
   * @param blockers 额外的“不可淡化遮挡体”（如 Boss/敌人，圆柱近似）——只参与主角剪影判断
   */
  update(
    dt: number,
    camera: THREE.Camera,
    heroSamples: OcclusionSample[],
    extraSamples: OcclusionSample[],
    blockers: OcclusionBlocker[] = [],
    hardProbeOrigin?: THREE.Vector3,
  ): void {
    if (!this.enabled) return;
    if (this.dirty) this.rebuild();

    this.checkTimer -= dt;
    if (this.checkTimer <= 0) {
      this.checkTimer = CHECK_INTERVAL;
      this.runSightlineChecks(camera, heroSamples, extraSamples, blockers, hardProbeOrigin ?? camera.position);
    }

    for (const unit of this.units) {
      if (unit.holdTimer > 0) unit.holdTimer -= dt;
      const desired = unit.holdTimer > 0 ? unit.target : 1;
      if (desired === 1 && unit.alpha === 1 && !unit.swapped && !unit.instanced) continue;
      if (desired === 1 && unit.alpha === 1 && unit.instanced && unit.instanced.attr.getX(unit.instanced.index) === 1) continue;
      const speed = desired < unit.alpha ? FADE_OUT_SPEED : FADE_IN_SPEED;
      unit.alpha += (desired - unit.alpha) * Math.min(1, dt * speed);
      if (desired === 1 && unit.alpha > 0.995) unit.alpha = 1;
      this.applyAlpha(unit);
    }
  }

  private runSightlineChecks(
    camera: THREE.Camera,
    heroSamples: OcclusionSample[],
    extraSamples: OcclusionSample[],
    blockers: OcclusionBlocker[],
    hardProbeOrigin: THREE.Vector3,
  ): void {
    this.hitUnits.clear();
    let heroHit = false;
    let heroHardBlocked = false;
    const cameraPos = camera.position;
    const heroDist = heroSamples.length > 0 ? heroSamples[0].point.distanceTo(cameraPos) : 16;

    // 本轮只检测当前可见的单元（其它布局 / 生态的道具整组隐藏）
    const visible = this.visibleUnits;
    visible.length = 0;
    for (const unit of this.units) {
      if (this.isUnitVisible(unit)) visible.push(unit);
    }

    for (const unit of visible) {
      const d = unit.box.distanceToPoint(cameraPos);
      if (d > heroDist * 0.72) continue;
      // 相机钻进了某个道具（树冠、岩石、殿柱）内部 → 整组淡出
      if (d <= 0) {
        this.hitUnits.set(unit, 0.12);
        continue;
      }
      // 镜头前景大件（竹丛、松冠、石灯）占据画面过多 → 半透明，避免“半个屏幕被一棵树糊住”
      const cover = this.screenCoverage(unit.box, camera);
      if (cover > 0.085) this.hitUnits.set(unit, cover > 0.2 ? 0.16 : 0.32);
    }

    const all = heroSamples.length + extraSamples.length;
    for (let i = 0; i < all; i++) {
      const isHero = i < heroSamples.length;
      const s = isHero ? heroSamples[i] : extraSamples[i - heroSamples.length];
      this.tmpDir.subVectors(s.point, cameraPos);
      const len = this.tmpDir.length();
      if (len < 0.5) continue;
      this.tmpDir.multiplyScalar(1 / len);
      this.raycaster.set(cameraPos, this.tmpDir);
      this.raycaster.near = 0.05;
      this.raycaster.far = len - 0.3;
      const ray = this.raycaster.ray;
      const instHitCache = new Map<THREE.InstancedMesh, Set<number>>();

      for (const unit of visible) {
        // 线段裁剪：交点必须在相机与目标之间
        const hitPt = ray.intersectBox(unit.box, this.tmpBoxPoint);
        if (!hitPt || hitPt.distanceTo(cameraPos) > len - 0.3) continue;
        if (unit.instanced) {
          // 同一实例化网格在一条射线上只做一次精确检测
          let ids = instHitCache.get(unit.instanced.mesh);
          if (!ids) {
            ids = new Set<number>();
            for (const h of this.raycaster.intersectObject(unit.instanced.mesh, false)) {
              if (h.instanceId !== undefined) ids.add(h.instanceId);
            }
            instHitCache.set(unit.instanced.mesh, ids);
          }
          if (!ids.has(unit.instanced.index)) continue;
        } else if (this.raycaster.intersectObject(unit.root, true).length === 0) continue;
        const prev = this.hitUnits.get(unit);
        this.hitUnits.set(unit, prev === undefined ? s.alpha : Math.min(prev, s.alpha));
        if (isHero) heroHit = true;
      }

      if (isHero) {
        // 不可淡化的遮挡：着色器山体 / 实例化竹林 / 敌人与 Boss 身体
        if (!heroHardBlocked && this.hardOccluders.length > 0) {
          // 用“未升镜”的基准机位探测，避免升镜后遮挡消失 → 回落 → 再遮挡的来回抽动
          this.probeDir.subVectors(s.point, hardProbeOrigin);
          const plen = this.probeDir.length();
          if (plen > 0.5) {
            this.probeRaycaster.set(hardProbeOrigin, this.probeDir.multiplyScalar(1 / plen));
            this.probeRaycaster.near = 0.05;
            this.probeRaycaster.far = plen - 0.3;
            const pray = this.probeRaycaster.ray;
            for (const h of this.hardOccluders) {
              if (!pray.intersectsBox(h.box)) continue;
              if (!this.isObjectVisible(h.mesh)) continue;
              if (this.probeRaycaster.intersectObject(h.mesh, false).length > 0) {
                heroHardBlocked = true;
                break;
              }
            }
          }
        }
        if (!heroHit && !heroHardBlocked && blockers.length > 0) {
          for (const b of blockers) {
            this.tmpBox.min.set(b.pos.x - b.radius, b.pos.y, b.pos.z - b.radius);
            this.tmpBox.max.set(b.pos.x + b.radius, b.pos.y + b.height, b.pos.z + b.radius);
            if (!ray.intersectsBox(this.tmpBox)) continue;
            const p = ray.intersectBox(this.tmpBox, this.tmpBoxPoint);
            if (p && p.distanceTo(cameraPos) < len - 0.5) {
              heroHit = true; // 敌人/Boss 挡住：只透出剪影，不升镜（避免战斗中镜头上下抽动）
              break;
            }
          }
        }
      }
    }

    const labels: string[] = [];
    for (const [unit, alpha] of this.hitUnits) {
      unit.target = alpha;
      unit.holdTimer = HOLD_TIME;
      labels.push(unit.label);
    }
    this.lastOccludedLabels = labels;
    this.heroOccluded = heroHit || heroHardBlocked;
    this.heroBlockedByUnfadeable = heroHardBlocked;
  }

  private readonly tmpBoxPoint = new THREE.Vector3();
  private readonly tmpCorner = new THREE.Vector3();

  /** 包围盒投影到屏幕后所占面积比例（0..1），相机后方的角点按贴边处理 */
  private screenCoverage(box: THREE.Box3, camera: THREE.Camera): number {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let inFront = 0;
    for (let i = 0; i < 8; i++) {
      const c = this.tmpCorner.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      c.applyMatrix4(camera.matrixWorldInverse);
      if (c.z > -0.1) continue;
      inFront++;
      c.applyMatrix4(camera.projectionMatrix);
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x);
      minY = Math.min(minY, c.y);
      maxY = Math.max(maxY, c.y);
    }
    if (inFront === 0) return 0;
    if (inFront < 8) {
      // 部分角点在相机后方：说明物体紧贴镜头，按大面积处理
      return 0.3;
    }
    const w = Math.max(0, Math.min(1, maxX) - Math.max(-1, minX));
    const h = Math.max(0, Math.min(1, maxY) - Math.max(-1, minY));
    return (w * h) / 4;
  }

  private isObjectVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  private isUnitVisible(unit: FadeUnit): boolean {
    return this.isObjectVisible(unit.root);
  }

  private applyAlpha(unit: FadeUnit): void {
    if (unit.instanced) {
      const { attr, index } = unit.instanced;
      // 镂空式淡化需要更低的保留率才能真正“看穿”
      const v = unit.alpha >= 1 ? 1 : Math.max(0.12, unit.alpha * 0.85);
      if (attr.getX(index) !== v) {
        attr.setX(index, v);
        attr.needsUpdate = true;
      }
      return;
    }
    if (unit.alpha >= 1) {
      if (unit.swapped) this.restoreUnit(unit);
      return;
    }
    if (!unit.swapped) {
      for (const mesh of unit.meshes) {
        unit.originals.set(mesh, mesh.material);
        const mats = materialsOf(mesh).map((m) => this.cloneFor(unit, m));
        mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
      }
      unit.swapped = true;
    }
    const writeDepth = unit.alpha > 0.9;
    for (const [orig, clone] of unit.clones) {
      if (orig === clone) continue;
      const c = clone as OpacityMaterial;
      c.opacity = (orig as OpacityMaterial).opacity * unit.alpha;
      c.depthWrite = writeDepth && orig.depthWrite;
    }
  }

  private cloneFor(unit: FadeUnit, mat: THREE.Material): THREE.Material {
    let c = unit.clones.get(mat);
    if (c) return c;
    if (!isFadeableMaterial(mat)) {
      unit.clones.set(mat, mat);
      return mat;
    }
    c = mat.clone();
    (c as OpacityMaterial).transparent = true;
    unit.clones.set(mat, c);
    return c;
  }

  private restoreUnit(unit: FadeUnit): void {
    for (const [mesh, mat] of unit.originals) mesh.material = mat;
    unit.originals.clear();
    unit.swapped = false;
  }

  private restoreAll(): void {
    for (const u of this.units) {
      u.alpha = 1;
      u.holdTimer = 0;
      if (u.instanced) this.applyAlpha(u);
      else if (u.swapped) this.restoreUnit(u);
    }
  }
}

/**
 * 主角 X 光剪影：当主角被挡住（尤其是被无法淡化的山体、Boss、实例化竹林遮挡）时，
 * 以玉青色描边剪影透出被挡住的部分。
 *
 * 实现：为每个网格创建共享几何（蒙皮网格共享骨骼）的“鬼影”子网格，深度测试取 GreaterDepth，
 * 只在被前方物体挡住的像素绘制；顶点在视空间向相机拉近 0.55m 并做等比投影补偿，
 * 从而屏蔽角色自身前后肢体互相遮挡造成的误绘。
 */
export class HeroSilhouette {
  private readonly ghosts: THREE.Mesh[] = [];
  private readonly material: THREE.MeshBasicMaterial;
  private readonly floorY = { value: 0 };
  private strength = 0;
  private attachedRoot: THREE.Object3D | null = null;
  private attachedCount = 0;

  constructor(color = '#62f0ff') {
    this.material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
      fog: false,
      toneMapped: false,
    });
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uGhostFloorY = this.floorY;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        {
          float pull = 0.55;
          float zNew = min(mvPosition.z + pull, -0.05);
          mvPosition.xy *= zNew / mvPosition.z;
          mvPosition.z = zNew;
          gl_Position = projectionMatrix * mvPosition;
        }`,
      );
      // 菲涅尔式边缘增强：越靠近轮廓越亮
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vRim;\nvarying float vGhostY;')
        .replace(
          '#include <fog_vertex>',
          /* glsl */ `#include <fog_vertex>
          vGhostY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;
          {
            #if defined( USE_ENVMAP ) || defined( USE_SKINNING )
              vec3 rimN = objectNormal;
            #else
              vec3 rimN = normal;
            #endif
            vec3 nV = normalize(normalMatrix * rimN);
            vRim = 1.0 - abs(nV.z);
          }`,
        );
      // 脚踝以下渐隐：避免地面草叶挡住脚面时出现零碎的青色斑点
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRim;\nvarying float vGhostY;\nuniform float uGhostFloorY;')
        .replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          'vec4 diffuseColor = vec4( diffuse * (0.75 + vRim * 0.9), opacity * (0.38 + vRim * 0.62) * smoothstep( uGhostFloorY + 0.22, uGhostFloorY + 0.62, vGhostY ) );',
        );
    };
    this.material.customProgramCacheKey = () => 'hero-xray-silhouette-v2';
  }

  /** 绑定到角色根节点（换装/换模型后再次调用即可重建） */
  attach(root: THREE.Object3D): void {
    let count = 0;
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.isXrayGhost) count++;
    });
    if (this.attachedRoot === root && this.attachedCount === count) return;
    this.detach();
    this.attachedRoot = root;
    this.attachedCount = count;
    const sources: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.isXrayGhost) return;
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      const mats = materialsOf(m);
      // 跳过特效、光晕、阴影贴片等半透明/加色混合部件
      if (mats.every((mm) => mm.blending !== THREE.NormalBlending || (mm.transparent && (mm as OpacityMaterial).opacity < 0.6))) return;
      sources.push(m);
    });
    for (const src of sources) {
      let ghost: THREE.Mesh;
      const skinned = src as unknown as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh) {
        const g = new THREE.SkinnedMesh(src.geometry, this.material);
        g.bindMode = skinned.bindMode;
        g.bind(skinned.skeleton, skinned.bindMatrix);
        ghost = g;
      } else {
        ghost = new THREE.Mesh(src.geometry, this.material);
      }
      ghost.userData.isXrayGhost = true;
      ghost.renderOrder = 990;
      ghost.frustumCulled = false;
      ghost.castShadow = false;
      ghost.receiveShadow = false;
      ghost.visible = false;
      ghost.raycast = () => {};
      src.add(ghost);
      this.ghosts.push(ghost);
    }
  }

  detach(): void {
    for (const g of this.ghosts) g.parent?.remove(g);
    this.ghosts.length = 0;
    this.attachedRoot = null;
    this.attachedCount = 0;
  }

  update(dt: number, occluded: boolean, floorY = 0): void {
    this.floorY.value = floorY;
    const target = occluded ? 1 : 0;
    this.strength += (target - this.strength) * Math.min(1, dt * (occluded ? 10 : 6));
    if (this.strength < 0.01) this.strength = 0;
    const show = this.strength > 0;
    this.material.opacity = 0.62 * this.strength;
    for (const g of this.ghosts) g.visible = show;
  }

  getStrength(): number {
    return this.strength;
  }
}
