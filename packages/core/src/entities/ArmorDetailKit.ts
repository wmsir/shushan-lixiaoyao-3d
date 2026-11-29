import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CharacterArchetype } from './CharacterRig';

/**
 * 敌方角色精细化甲胄套件（ArmorDetailKit）
 *
 * 为玄铁魔兵 / 血甲剑魔 / 镇狱妖王 / 幽冥玄道补上原来缺失的中近景细节：
 * - 护心镜：铜质底盘 + 铆钉外圈 + 抛光钢镜面 + 太阳纹浮雕 + 十字皮革背带（精英为明光铠双圆护）
 * - 披膊：每侧 3 层叠压甲片（铜包边 + 铆钉），首领额外加装獠牙肩刺
 * - 兽首吞口腰带：兽面、角、獠牙、衔环 + 一圈铜牌饰
 * - 腿裙甲：前两片、后一片、两侧各一片，四层鱼鳞叠片 + 铜包边
 * - 护臂、护胫、护膝：皮革底 + 竖向甲条 + 铜圈；首领护臂带发光符文环
 * - 幽冥玄道：大念珠项链、喇叭袖口、垂挂符箓飘带、腰间八卦镜
 *
 * 性能：同一挂点、同一材质的所有小件在构建时烘焙并合并为一个几何体，
 * 每个原型（archetype）只合并一次并缓存复用，单个敌人只增加约 15 个绘制调用。
 */

export type KitRole = 'armor' | 'bronze' | 'leather' | 'accent' | 'steel' | 'glow' | 'robe';
export type KitAttach = 'torso' | 'pelvis' | 'rForearm' | 'lForearm' | 'rShin' | 'lShin';

export interface KitPart {
  attach: KitAttach;
  role: KitRole;
  geometry: THREE.BufferGeometry;
  castShadow: boolean;
}

const _dummy = new THREE.Object3D();
const _m = new THREE.Matrix4();

class PartCollector {
  private readonly buckets = new Map<string, { attach: KitAttach; role: KitRole; geos: THREE.BufferGeometry[] }>();

  add(
    attach: KitAttach,
    role: KitRole,
    geo: THREE.BufferGeometry,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    parent?: THREE.Matrix4,
  ): void {
    _dummy.position.set(pos[0], pos[1], pos[2]);
    _dummy.rotation.set(rot[0], rot[1], rot[2]);
    _dummy.scale.set(scale[0], scale[1], scale[2]);
    _dummy.updateMatrix();
    _m.copy(_dummy.matrix);
    if (parent) _m.premultiply(parent);
    const g = geo.clone();
    g.applyMatrix4(_m);
    // 只保留合并所需的公共属性
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    g.clearGroups();
    const key = `${attach}|${role}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { attach, role, geos: [] };
      this.buckets.set(key, b);
    }
    b.geos.push(g);
  }

  finalize(): KitPart[] {
    const out: KitPart[] = [];
    for (const b of this.buckets.values()) {
      const merged = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      out.push({
        attach: b.attach,
        role: b.role,
        geometry: merged,
        castShadow: (b.role === 'armor' || b.role === 'robe' || b.role === 'leather') && (b.attach === 'torso' || b.attach === 'pelvis'),
      });
    }
    return out;
  }
}

function matrixOf(
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Matrix4 {
  _dummy.position.set(pos[0], pos[1], pos[2]);
  _dummy.rotation.set(rot[0], rot[1], rot[2]);
  _dummy.scale.set(scale[0], scale[1], scale[2]);
  _dummy.updateMatrix();
  return _dummy.matrix.clone();
}

// ---------- 共享基础几何（构建期使用，合并后即释放） ----------
function baseGeos() {
  return {
    rivet: new THREE.SphereGeometry(1, 7, 5),
    sphere: new THREE.SphereGeometry(1, 16, 12),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 18, 1),
    cone: new THREE.ConeGeometry(1, 1, 8),
  };
}

/** 护心镜（以 +Z 为正面，中心在原点） */
function addChestMirror(c: PartCollector, at: THREE.Matrix4, R: number, withSunRays: boolean): void {
  const g = baseGeos();
  // 铜质底盘
  c.add('torso', 'bronze', g.cyl, [0, 0, -0.004], [Math.PI / 2, 0, 0], [R * 1.14, 0.012, R * 1.14], at);
  // 外圈包边
  const bezel = new THREE.TorusGeometry(R * 1.08, R * 0.11, 8, 40);
  c.add('torso', 'bronze', bezel, [0, 0, 0.006], [0, 0, 0], [1, 1, 1], at);
  // 铆钉一圈
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    c.add('torso', 'bronze', g.rivet, [Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08, 0.006 + R * 0.1], [0, 0, 0], [R * 0.065, R * 0.065, R * 0.05], at);
  }
  // 抛光钢镜面（微凸）
  const dome = new THREE.SphereGeometry(R * 0.96, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
  c.add('torso', 'steel', dome, [0, 0, 0.0], [Math.PI / 2, 0, 0], [1, 0.3, 1], at);
  // 浮雕环
  const ring = new THREE.TorusGeometry(R * 0.62, R * 0.035, 6, 32);
  c.add('torso', 'bronze', ring, [0, 0, R * 0.26], [0, 0, 0], [1, 1, 1], at);
  // 中心兽钮
  c.add('torso', 'bronze', g.sphere, [0, 0, R * 0.3], [0, 0, 0], [R * 0.2, R * 0.2, R * 0.13], at);
  if (withSunRays) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.add(
        'torso',
        'bronze',
        g.cone,
        [Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36, R * 0.27],
        [0, 0, a - Math.PI / 2],
        [R * 0.06, R * 0.2, R * 0.03],
        at,
      );
    }
  }
  bezel.dispose();
  dome.dispose();
  ring.dispose();
}

/** 披膊：3 层叠压弧形甲片（side = 1 为左肩 +X） */
function addPauldronLames(c: PartCollector, side: 1 | -1, shoulderX: number, k: number, spiked: boolean, yOff: number): void {
  const g = baseGeos();
  const arc = 2.3;
  for (let i = 0; i < 3; i++) {
    const R = (0.094 + i * 0.007) * k;
    const y = 0.402 + yOff - i * 0.047 * k;
    const cx = side * (shoulderX - 0.016 + i * 0.011);
    const tilt = side * -(0.32 + i * 0.05);
    // 甲片坐标系：环绕上臂外侧，外缘下垂
    const lameM = matrixOf([cx, y, 0.0], [0, 0, tilt]);
    if (side < 0) lameM.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
    const band = new THREE.TorusGeometry(R, 0.0115 * k, 5, 18, arc);
    band.rotateZ(-arc / 2);
    band.rotateX(Math.PI / 2);
    c.add('torso', 'armor', band, [0, 0, 0], [0, 0, 0], [1, 2.5, 1], lameM);
    const trim = new THREE.TorusGeometry(R + 0.004 * k, 0.0042 * k, 4, 18, arc);
    trim.rotateZ(-arc / 2);
    trim.rotateX(Math.PI / 2);
    c.add('torso', 'bronze', trim, [0, -0.027 * k, 0], [0, 0, 0], [1, 1, 1], lameM);
    for (const a of [-0.75, 0, 0.75]) {
      c.add(
        'torso',
        'bronze',
        g.rivet,
        [Math.cos(a) * (R + 0.012 * k), 0.006 * k, Math.sin(a) * (R + 0.012 * k)],
        [0, 0, 0],
        [0.0075 * k, 0.0075 * k, 0.0075 * k],
        lameM,
      );
    }
    band.dispose();
    trim.dispose();
  }
  if (spiked) {
    for (let i = 0; i < 3; i++) {
      c.add(
        'torso',
        'bronze',
        g.cone,
        [side * (shoulderX + 0.02 + i * 0.026), 0.565 + yOff - i * 0.026, (-0.045 + i * 0.045) * k],
        [0.2 - i * 0.2, 0, side * -(0.55 + i * 0.12)],
        [0.019 * k, 0.1 * k, 0.019 * k],
      );
    }
  }
}

/** 十字皮革背带：护心镜四角连到肩与腰 */
function addHarness(c: PartCollector, mirrorY: number, z: number, R: number, k: number): void {
  const g = baseGeos();
  const strap = (x0: number, y0: number, x1: number, y1: number, zz: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dx, dy);
    c.add('torso', 'leather', g.box, [(x0 + x1) / 2, (y0 + y1) / 2, zz], [0, 0, -ang], [0.026 * k, len, 0.008 * k]);
  };
  for (const s of [-1, 1]) {
    strap(s * R * 0.78, mirrorY + R * 0.62, s * 0.17 * k, 0.5 * k, z - 0.012);
    strap(s * R * 0.78, mirrorY - R * 0.62, s * 0.15 * k, 0.17 * k, z - 0.016);
    // 背带铜环
    const ringG = new THREE.TorusGeometry(0.016 * k, 0.0045 * k, 5, 14);
    c.add('torso', 'bronze', ringG, [s * 0.165 * k, 0.49 * k, z - 0.03], [0, 0, 0]);
    ringG.dispose();
  }
}

/** 兽首吞口腰带扣 + 腰带牌饰 */
function addBeastBelt(c: PartCollector, z: number, k: number, rx: number, rz: number): void {
  const g = baseGeos();
  const y = 0.042;
  c.add('pelvis', 'bronze', g.sphere, [0, y + 0.004, z + 0.016], [0, 0, 0], [0.04 * k, 0.034 * k, 0.02 * k]);
  const brow = new THREE.TorusGeometry(0.026 * k, 0.0055 * k, 5, 14, Math.PI);
  c.add('pelvis', 'bronze', brow, [0, y + 0.012 * k, z + 0.03 * k], [0, 0, 0]);
  brow.dispose();
  for (const s of [-1, 1]) {
    c.add('pelvis', 'glow', g.sphere, [s * 0.014 * k, y + 0.01 * k, z + 0.034 * k], [0, 0, 0], [0.0068 * k, 0.0056 * k, 0.004 * k]);
    c.add('pelvis', 'bronze', g.cone, [s * 0.032 * k, y + 0.036 * k, z + 0.012], [0.3, 0, s * -0.65], [0.0085 * k, 0.04 * k, 0.0085 * k]);
    c.add('pelvis', 'bronze', g.cone, [s * 0.011 * k, y - 0.016 * k, z + 0.036 * k], [Math.PI, 0, 0], [0.0045 * k, 0.014 * k, 0.0045 * k]);
  }
  c.add('pelvis', 'bronze', g.sphere, [0, y + 0.002, z + 0.04 * k], [0, 0, 0], [0.009 * k, 0.008 * k, 0.007 * k]);
  const mouthRing = new THREE.TorusGeometry(0.017 * k, 0.0045 * k, 6, 16);
  c.add('pelvis', 'bronze', mouthRing, [0, y - 0.028 * k, z + 0.034 * k], [0.15, 0, 0]);
  mouthRing.dispose();
  // 腰带铜牌饰
  for (const a of [0.72, 1.2, 1.72, 2.3, 2.85]) {
    for (const s of [-1, 1]) {
      const th = s * a;
      c.add('pelvis', 'bronze', g.box, [Math.sin(th) * rx, y, Math.cos(th) * rz], [0, th, 0], [0.03 * k, 0.04 * k, 0.008 * k]);
    }
  }
}

/** 腿裙甲：鱼鳞叠片（plateX: 甲片中心 x，faceZ: 甲片离身体中心距离，rows: 层数） */
function addTassetPlate(
  c: PartCollector,
  yawAround: number,
  plateX: number,
  faceZ: number,
  width: number,
  rows: number,
  k: number,
): void {
  const g = baseGeos();
  const frame = new THREE.Matrix4().makeRotationY(yawAround);
  // 顶部挂带
  c.add('pelvis', 'leather', g.box, [plateX, -0.005, faceZ - 0.004], [0, 0, 0], [0.034 * k, 0.05 * k, 0.008 * k], frame);
  for (let j = 0; j < rows; j++) {
    const y = -0.04 - j * 0.05 * k;
    const z = faceZ + j * 0.009 * k;
    const tilt = -0.1 - j * 0.035;
    c.add('pelvis', 'armor', g.box, [plateX, y, z], [tilt, 0, 0], [width * k, 0.058 * k, 0.011 * k], frame);
    for (const s of [-1, 1]) {
      c.add('pelvis', 'bronze', g.rivet, [plateX + s * width * 0.36 * k, y + 0.014 * k, z + 0.007 * k], [0, 0, 0], [0.0058 * k, 0.0058 * k, 0.004 * k], frame);
    }
    if (j === rows - 1) {
      c.add('pelvis', 'bronze', g.box, [plateX, y - 0.03 * k, z + 0.004 * k], [tilt, 0, 0], [(width + 0.006) * k, 0.011 * k, 0.015 * k], frame);
    }
  }
}

/** 护臂（前臂骨骼局部坐标：Y 轴朝肘部，前臂沿 -Y） */
function addBracer(c: PartCollector, attach: KitAttach, r0: number, r1: number, glowRunes: boolean): void {
  const g = baseGeos();
  const top = -0.07;
  const bot = -0.248;
  const len = top - bot;
  const cyl = new THREE.CylinderGeometry(r0, r1, len, 16, 1);
  c.add(attach, 'leather', cyl, [0, (top + bot) / 2, 0]);
  cyl.dispose();
  const rimTop = new THREE.TorusGeometry(r0 + 0.002, 0.0072, 6, 18);
  const rimBot = new THREE.TorusGeometry(r1 + 0.002, 0.0066, 6, 18);
  c.add(attach, 'bronze', rimTop, [0, top, 0], [Math.PI / 2, 0, 0]);
  c.add(attach, 'bronze', rimBot, [0, bot, 0], [Math.PI / 2, 0, 0]);
  rimTop.dispose();
  rimBot.dispose();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const rm = (r0 + r1) / 2 + 0.004;
    c.add(attach, 'armor', g.box, [Math.sin(a) * rm, (top + bot) / 2, Math.cos(a) * rm], [0, a, -0.0], [0.017, len * 0.86, 0.007]);
    c.add(attach, 'bronze', g.rivet, [Math.sin(a) * (rm + 0.004), top - 0.022, Math.cos(a) * (rm + 0.004)], [0, 0, 0], [0.0055, 0.0055, 0.0055]);
  }
  if (glowRunes) {
    const rune = new THREE.TorusGeometry((r0 + r1) / 2 + 0.006, 0.0036, 4, 22);
    c.add(attach, 'glow', rune, [0, (top + bot) / 2, 0], [Math.PI / 2, 0, 0]);
    rune.dispose();
  }
}

/** 护胫 + 护膝（小腿骨骼局部坐标：+Z 为前方，小腿沿 -Y） */
function addGreave(c: PartCollector, attach: KitAttach, r0: number, r1: number, k: number, spiked: boolean): void {
  const g = baseGeos();
  const top = -0.085;
  const bot = -0.39;
  const len = top - bot;
  const wrap = new THREE.CylinderGeometry(r0, r1, len, 16, 1);
  c.add(attach, 'leather', wrap, [0, (top + bot) / 2, 0]);
  wrap.dispose();
  // 前胫甲：弧形板
  const shin = new THREE.CylinderGeometry(r0 + 0.01, r1 + 0.008, len * 0.96, 14, 1, false, -0.95, 1.9);
  c.add(attach, 'armor', shin, [0, (top + bot) / 2, 0]);
  shin.dispose();
  for (const yy of [top + 0.01, (top + bot) / 2, bot + 0.012]) {
    const t = (yy - top) / (bot - top);
    const r = r0 + (r1 - r0) * t + 0.012;
    const strap = new THREE.TorusGeometry(r, 0.0052, 5, 18);
    c.add(attach, yy === (top + bot) / 2 ? 'leather' : 'bronze', strap, [0, yy, 0], [Math.PI / 2, 0, 0]);
    strap.dispose();
  }
  // 护膝
  c.add(attach, 'armor', g.sphere, [0, -0.012, r0 * 0.82], [0, 0, 0], [0.056 * k, 0.05 * k, 0.03 * k]);
  c.add(attach, 'bronze', g.sphere, [0, -0.012, r0 * 0.82 + 0.024 * k], [0, 0, 0], [0.013 * k, 0.013 * k, 0.008 * k]);
  if (spiked) {
    c.add(attach, 'bronze', g.cone, [0, -0.01, r0 * 0.82 + 0.03 * k], [Math.PI / 2, 0, 0], [0.012 * k, 0.05 * k, 0.012 * k]);
  }
}

function buildArmoredParts(archetype: 'bladesman' | 'elite' | 'boss'): KitPart[] {
  const c = new PartCollector();
  const isBoss = archetype === 'boss';
  const isElite = archetype === 'elite';
  const k = isBoss ? 1.08 : isElite ? 1.03 : 1.0;
  const chestDepth = isBoss ? 0.162 : 0.147;
  const shoulderX = isBoss ? 0.27 : isElite ? 0.248 : 0.236;

  // 护心镜
  const mirrorY = 0.345;
  if (isElite) {
    // 明光铠：左右双圆护 + 中央小兽钮
    for (const s of [-1, 1]) {
      addChestMirror(c, matrixOf([s * 0.088, mirrorY + 0.012, chestDepth + 0.006], [0, s * 0.32, 0]), 0.07, false);
    }
    addHarness(c, mirrorY, chestDepth + 0.004, 0.1, k);
  } else {
    const R = isBoss ? 0.112 : 0.092;
    addChestMirror(c, matrixOf([0, mirrorY, chestDepth + 0.012]), R, true);
    addHarness(c, mirrorY, chestDepth + 0.006, R, k);
    if (isBoss) {
      // 首领：两侧再加小护镜
      for (const s of [-1, 1]) {
        addChestMirror(c, matrixOf([s * 0.15, 0.27, chestDepth - 0.012], [0, s * 0.62, 0]), 0.05, false);
      }
    }
  }

  // 披膊
  const lameYOff = isBoss ? 0.018 : isElite ? 0.008 : 0;
  addPauldronLames(c, 1, shoulderX, k, isBoss, lameYOff);
  addPauldronLames(c, -1, shoulderX, k, isBoss, lameYOff);

  // 兽首腰带
  addBeastBelt(c, 0.156, k, 0.2 * (isBoss ? 1.06 : 1.0), 0.162 * (isBoss ? 1.06 : 1.0));

  // 腿裙甲
  const faceFront = isBoss ? 0.186 : 0.172;
  const faceSide = isBoss ? 0.222 : 0.205;
  const rows = isBoss ? 5 : 4;
  addTassetPlate(c, 0, 0.09, faceFront, 0.13, rows, k);
  addTassetPlate(c, 0, -0.09, faceFront, 0.13, rows, k);
  addTassetPlate(c, Math.PI, 0, faceFront - 0.004, 0.2, rows, k);
  addTassetPlate(c, Math.PI / 2, 0, faceSide, 0.14, rows - 1, k);
  addTassetPlate(c, -Math.PI / 2, 0, faceSide, 0.14, rows - 1, k);

  // 护臂 / 护胫
  const big = isBoss || isElite;
  for (const a of ['rForearm', 'lForearm'] as const) {
    addBracer(c, a, big ? 0.074 : 0.061, big ? 0.06 : 0.05, isBoss);
  }
  for (const a of ['rShin', 'lShin'] as const) {
    addGreave(c, a, big ? 0.084 : 0.072, big ? 0.066 : 0.058, k, isBoss);
  }

  return c.finalize();
}

function buildCasterParts(): KitPart[] {
  const c = new PartCollector();
  const g = baseGeos();
  // 大念珠项链（挂在锁骨前，略呈 U 形）
  const beads = 21;
  for (let i = 0; i < beads; i++) {
    const t = i / (beads - 1);
    const a = (t - 0.5) * Math.PI * 1.25;
    const x = Math.sin(a) * 0.118;
    const z = Math.cos(a) * 0.112 + 0.012;
    const y = 0.47 - Math.cos(a) * 0.09;
    const big = i === Math.floor(beads / 2);
    c.add('torso', big ? 'glow' : 'bronze', g.sphere, [x, y, z + 0.018], [0, 0, 0], big ? [0.019, 0.019, 0.016] : [0.0115, 0.0115, 0.0115]);
  }
  // 念珠坠穗
  c.add('torso', 'accent', g.cone, [0, 0.338, 0.15], [0, 0, 0], [0.012, 0.05, 0.008]);

  // 腰间八卦镜
  const bagua = new THREE.CylinderGeometry(0.046, 0.046, 0.012, 8);
  c.add('pelvis', 'bronze', bagua, [-0.125, -0.03, 0.135], [Math.PI / 2, 0, 0.39]);
  bagua.dispose();
  c.add('pelvis', 'glow', g.sphere, [-0.125, -0.03, 0.143], [0, 0, 0], [0.018, 0.018, 0.006]);
  const baguaRim = new THREE.TorusGeometry(0.047, 0.0045, 5, 8);
  c.add('pelvis', 'bronze', baguaRim, [-0.125, -0.03, 0.142], [0, 0, 0.39]);
  baguaRim.dispose();

  // 垂挂符箓飘带（腰后两条 + 前侧一条）
  for (const [x, z, yaw] of [
    [0.07, -0.15, Math.PI],
    [-0.07, -0.15, Math.PI],
    [0.12, 0.12, 0],
  ] as Array<[number, number, number]>) {
    for (let j = 0; j < 5; j++) {
      c.add('pelvis', j % 2 === 0 ? 'accent' : 'robe', g.box, [x, -0.04 - j * 0.058, z + (yaw === 0 ? 0.006 : -0.006) * j], [yaw === 0 ? -0.06 : 0.06, yaw, 0], [0.036, 0.06, 0.004]);
    }
    c.add('pelvis', 'bronze', g.sphere, [x, -0.04 - 5 * 0.058 + 0.02, z], [0, 0, 0], [0.01, 0.01, 0.01]);
  }

  // 喇叭袖口
  for (const a of ['rForearm', 'lForearm'] as const) {
    const sleeve = new THREE.CylinderGeometry(0.064, 0.112, 0.17, 18, 1);
    c.add(a, 'robe', sleeve, [0, -0.17, 0]);
    sleeve.dispose();
    const cuff = new THREE.TorusGeometry(0.112, 0.008, 6, 22);
    c.add(a, 'bronze', cuff, [0, -0.255, 0], [Math.PI / 2, 0, 0]);
    cuff.dispose();
    const band = new THREE.TorusGeometry(0.085, 0.006, 6, 20);
    c.add(a, 'accent', band, [0, -0.2, 0], [Math.PI / 2, 0, 0]);
    band.dispose();
  }
  return c.finalize();
}

const partCache = new Map<string, KitPart[]>();

export function getArmorDetailParts(archetype: CharacterArchetype): KitPart[] {
  if (archetype === 'xiaoyao' || archetype === 'ally') return [];
  let parts = partCache.get(archetype);
  if (!parts) {
    parts = archetype === 'caster' ? buildCasterParts() : buildArmoredParts(archetype);
    partCache.set(archetype, parts);
  }
  return parts;
}

const sharedSteel = new Map<string, THREE.MeshStandardMaterial>();
const sharedGlow = new Map<string, THREE.MeshStandardMaterial>();

/** 抛光钢镜面：较亮的底色 + 适中金属度，避免旧版护心镜在暗环境里反射成“黑洞” */
export function getKitSteelMaterial(archetype: CharacterArchetype): THREE.MeshStandardMaterial {
  let m = sharedSteel.get(archetype);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: archetype === 'boss' ? '#c8bfb4' : archetype === 'elite' ? '#c9a9a6' : '#b9c2cc',
      metalness: 0.62,
      roughness: 0.3,
      emissive: new THREE.Color(archetype === 'boss' ? '#3a1410' : '#141a22'),
      emissiveIntensity: 0.35,
      envMapIntensity: 1.25,
    });
    sharedSteel.set(archetype, m);
  }
  return m;
}

export function getKitGlowMaterial(archetype: CharacterArchetype): THREE.MeshStandardMaterial {
  let m = sharedGlow.get(archetype);
  if (!m) {
    const col =
      archetype === 'boss' ? '#ff3a30' : archetype === 'elite' ? '#ff5a3c' : archetype === 'caster' ? '#a86bff' : '#ffb347';
    m = new THREE.MeshStandardMaterial({
      color: col,
      emissive: new THREE.Color(col),
      emissiveIntensity: archetype === 'boss' ? 2.2 : 1.5,
      roughness: 0.4,
      metalness: 0.1,
    });
    sharedGlow.set(archetype, m);
  }
  return m;
}
