import * as THREE from 'three';

export type BossMechanicKind = 'weakpoint_shield' | 'channel_tether' | 'mirror_clones';

export interface BossMechanicMeta {
  kind: BossMechanicKind;
  name: string;
  hint: string;
  accentHex: string;
}

export const BOSS_MECHANIC_META: Record<BossMechanicKind, BossMechanicMeta> = {
  weakpoint_shield: {
    kind: 'weakpoint_shield',
    name: '破盾弱点 · 玄罡护体',
    hint: '首领展开玄罡护盾！限时内以技能/重击/弹反击破护盾可令其虚弱易伤 1.65x！',
    accentHex: '#f6c358',
  },
  channel_tether: {
    kind: 'channel_tether',
    name: '连线打断 · 聚灵血柱',
    hint: '首领连线灵柱持续回血！速攻打断首领或摧毁能量灵柱即可破阵反噬！',
    accentHex: '#d47cff',
  },
  mirror_clones: {
    kind: 'mirror_clones',
    name: '分身找真身 · 九幽幻阵',
    hint: '首领幻化影分身！识破金色真身重创或击破幻影可破除阵法并使其破势！',
    accentHex: '#5ae6e0',
  },
};

export interface BossMechanicRuntime {
  bossId: number;
  kind: BossMechanicKind;
  phaseTriggered: boolean;
  active: boolean;
  timer: number;
  maxTimer: number;
  /** Weakpoint shield HP remaining */
  shieldHp: number;
  maxShieldHp: number;
  /** Vulnerable debuff after breaking mechanic */
  vulnerableTimer: number;
  /** Channel tether energy node position & remaining HP */
  tetherPos: THREE.Vector3;
  tetherHp: number;
  tetherMaxHp: number;
  tetherMesh: THREE.Group | null;
  tetherBeam: THREE.Mesh | null;
  /** Mirror clone enemy IDs spawned by illusion mechanic */
  cloneEnemyIds: number[];
  /** Cooldown before mechanic can re-trigger */
  retriggerCd: number;
}

/**
 * Deterministic per-stage Boss phase mechanic assignment across all 5 chapters,
 * tower floors, and world bosses so each Boss encounter feels distinct.
 */
export function getBossMechanicForStage(stageId: number, chapter: number, isWorldBoss = false): BossMechanicKind {
  if (isWorldBoss) {
    const idx = Math.abs(stageId) % 3;
    return idx === 0 ? 'weakpoint_shield' : idx === 1 ? 'channel_tether' : 'mirror_clones';
  }
  if (chapter === 1 || stageId % 5 === 0 && chapter === 4) return 'weakpoint_shield';
  if (chapter === 2 || chapter === 5) return stageId % 2 === 0 ? 'channel_tether' : 'mirror_clones';
  if (chapter === 3) return 'channel_tether';
  return 'weakpoint_shield';
}

export function createBossMechanicRuntime(
  bossId: number,
  kind: BossMechanicKind,
): BossMechanicRuntime {
  return {
    bossId,
    kind,
    phaseTriggered: false,
    active: false,
    timer: 0,
    maxTimer: 11,
    shieldHp: 0,
    maxShieldHp: 0,
    vulnerableTimer: 0,
    tetherPos: new THREE.Vector3(),
    tetherHp: 0,
    tetherMaxHp: 0,
    tetherMesh: null,
    tetherBeam: null,
    cloneEnemyIds: [],
    retriggerCd: 14,
  };
}

/** Builds a visible glowing Tether Pillar + energy beam mesh between Boss and Tether node. */
export function buildTetherVisuals(
  scene: THREE.Scene,
  tetherPos: THREE.Vector3,
  bossPos: THREE.Vector3,
): { pillar: THREE.Group; beam: THREE.Mesh } {
  const pillar = new THREE.Group();
  pillar.position.set(tetherPos.x, 0, tetherPos.z);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.68, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.1, 0.85, 2.8),
      transparent: true,
      opacity: 0.92,
    }),
  );
  core.position.y = 1.65;
  pillar.add(core);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.55, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.9, 0.7, 2.6),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  pillar.add(ring);

  const beamGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 8, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.9, 2.8),
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  updateTetherBeamTransform(beam, tetherPos, bossPos);

  scene.add(pillar, beam);
  return { pillar, beam };
}

export function updateTetherBeamTransform(
  beam: THREE.Mesh,
  tetherPos: THREE.Vector3,
  bossPos: THREE.Vector3,
): void {
  const ax = tetherPos.x;
  const ay = 1.65;
  const az = tetherPos.z;
  const bx = bossPos.x;
  const by = 1.8;
  const bz = bossPos.z;
  const dist = Math.max(0.2, Math.hypot(bx - ax, by - ay, bz - az));
  beam.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  beam.scale.set(1, 1, dist);
  beam.lookAt(bx, by, bz);
}

export function disposeBossMechanicVisuals(scene: THREE.Scene, rt: BossMechanicRuntime | null): void {
  if (!rt) return;
  if (rt.tetherMesh) {
    scene.remove(rt.tetherMesh);
    rt.tetherMesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      }
    });
    rt.tetherMesh = null;
  }
  if (rt.tetherBeam) {
    scene.remove(rt.tetherBeam);
    rt.tetherBeam.geometry?.dispose();
    (rt.tetherBeam.material as THREE.Material)?.dispose();
    rt.tetherBeam = null;
  }
}
