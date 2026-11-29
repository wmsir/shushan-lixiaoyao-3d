import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BatchStaticOptions {
  /**
   * Spatial cell size in XZ (meters).
   * - `0` merges across the entire root regardless of position (ideal for floating peaks or local shrines).
   * - `> 0` buckets meshes into cellSize × cellSize regions so Three.js frustum culling stays effective
   *   across large open worlds.
   */
  cellSize?: number;
  /** Objects (and their entire subtrees) to skip from static batching (animated, interactive, or individually faded). */
  skipObjects?: ReadonlySet<THREE.Object3D>;
  /** Optional predicate returning true to exclude a mesh from batching. */
  shouldSkipMesh?: (mesh: THREE.Mesh) => boolean;
  /** Prefix assigned to newly created merged meshes. */
  namePrefix?: string;
}

export interface BatchStaticStats {
  inputMeshes: number;
  mergedMeshes: number;
  outputMeshes: number;
  savedDrawCalls: number;
}

function hasAncestorInSet(obj: THREE.Object3D, set: ReadonlySet<THREE.Object3D>, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (set.has(cur)) return true;
    if (cur === stopAt) return false;
    cur = cur.parent;
  }
  return false;
}

/**
 * Merges static `THREE.Mesh` descendants of `root` by `(material, castShadow, receiveShadow, cell, attributeSet)`.
 * Keeps dynamic/animated/interactive subtrees untouched, preserves world transforms relative to `root`,
 * and removes emptied static wrapper groups.
 */
export function batchStaticMeshesInGroup(
  root: THREE.Object3D,
  options: BatchStaticOptions = {},
): BatchStaticStats {
  const cellSize = options.cellSize ?? 0;
  const skipSet = options.skipObjects;
  const shouldSkipMesh = options.shouldSkipMesh;
  const namePrefix = options.namePrefix ?? 'batched-static';

  root.updateWorldMatrix(true, true);
  const invRoot = root.matrixWorld.clone().invert();

  interface BucketEntry {
    mesh: THREE.Mesh;
    relMatrix: THREE.Matrix4;
  }
  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    entries: BucketEntry[];
    hasAnyIndexed: boolean;
    hasAnyNonIndexed: boolean;
    commonAttrs: string[];
  }

  const buckets = new Map<string, Bucket>();
  const candidates: THREE.Mesh[] = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if ((mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!mesh.visible) return;
    if (skipSet && hasAncestorInSet(mesh, skipSet, root)) return;
    if (shouldSkipMesh && shouldSkipMesh(mesh)) return;
    if (Array.isArray(mesh.material)) return;
    const mat = mesh.material;
    if (!mat) return;
    // Skip custom shader materials that rely on local-space vertex position/normals
    if ((mat as THREE.ShaderMaterial).isShaderMaterial) return;
    const geo = mesh.geometry;
    if (!geo || !geo.attributes.position) return;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return;

    candidates.push(mesh);
  });

  const tmpPos = new THREE.Vector3();

  for (const mesh of candidates) {
    const mat = mesh.material as THREE.Material;
    const geo = mesh.geometry;
    const relMatrix = invRoot.clone().multiply(mesh.matrixWorld);

    let cellKey = '0,0';
    if (cellSize > 0) {
      tmpPos.set(0, 0, 0).applyMatrix4(relMatrix);
      const cx = Math.floor(tmpPos.x / cellSize);
      const cz = Math.floor(tmpPos.z / cellSize);
      cellKey = `${cx},${cz}`;
    }

    const hasNormal = Boolean(geo.attributes.normal);
    const hasUv = Boolean(geo.attributes.uv);
    const hasColor = Boolean(geo.attributes.color);
    const attrKey = `${hasNormal ? 'n' : ''}${hasUv ? 'u' : ''}${hasColor ? 'c' : ''}`;
    const key = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${cellKey}|${attrKey}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      const commonAttrs = ['position'];
      if (hasNormal) commonAttrs.push('normal');
      if (hasUv) commonAttrs.push('uv');
      if (hasColor) commonAttrs.push('color');
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        entries: [],
        hasAnyIndexed: false,
        hasAnyNonIndexed: false,
        commonAttrs,
      };
      buckets.set(key, bucket);
    }

    if (geo.index) bucket.hasAnyIndexed = true;
    else bucket.hasAnyNonIndexed = true;
    bucket.entries.push({ mesh, relMatrix });
  }

  let mergedMeshes = 0;
  let outputMeshes = 0;
  const removedParents = new Set<THREE.Object3D>();

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.entries.length < 2) continue;

    const needsNonIndexed = bucket.hasAnyIndexed && bucket.hasAnyNonIndexed;
    const clonedGeos: THREE.BufferGeometry[] = [];
    let failed = false;

    for (const entry of bucket.entries) {
      let g = entry.mesh.geometry.clone();
      if (needsNonIndexed && g.index) {
        const nonIdx = g.toNonIndexed();
        g.dispose();
        g = nonIdx;
      }
      g.applyMatrix4(entry.relMatrix);
      for (const attrName of Object.keys(g.attributes)) {
        if (!bucket.commonAttrs.includes(attrName)) {
          g.deleteAttribute(attrName);
        }
      }
      // Ensure consistent itemSize for color/uv/normal
      if (bucket.commonAttrs.includes('normal') && !g.attributes.normal) {
        g.computeVertexNormals();
      }
      g.clearGroups();
      clonedGeos.push(g);
    }

    let merged: THREE.BufferGeometry | null = null;
    try {
      merged = mergeGeometries(clonedGeos, false);
    } catch {
      failed = true;
    }

    for (const g of clonedGeos) g.dispose();

    if (failed || !merged) continue;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.name = `${namePrefix}-${outputMeshes}`;
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.userData.batchedKey = key;
    root.add(mergedMesh);

    for (const entry of bucket.entries) {
      const parent = entry.mesh.parent;
      if (parent) {
        parent.remove(entry.mesh);
        removedParents.add(parent);
      }
    }

    mergedMeshes += bucket.entries.length;
    outputMeshes += 1;
  }

  // Prune empty non-skipped static wrapper groups bottom-up
  for (const p of removedParents) {
    let cur: THREE.Object3D | null = p;
    while (cur && cur !== root) {
      if (cur.children.length > 0) break;
      if (skipSet && skipSet.has(cur)) break;
      const next: THREE.Object3D | null = cur.parent;
      next?.remove(cur);
      cur = next;
    }
  }

  return {
    inputMeshes: candidates.length,
    mergedMeshes,
    outputMeshes,
    savedDrawCalls: Math.max(0, mergedMeshes - outputMeshes),
  };
}

/**
 * Recursively disposes geometries and non-shared materials inside `group` and clears all children.
 * Preserves any textures/materials listed in `sharedMaterials` / `sharedTextures`.
 */
export function disposeGroupContents(
  group: THREE.Object3D,
  sharedMaterials?: ReadonlySet<THREE.Material>,
  sharedTextures?: ReadonlySet<THREE.Texture>,
): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();

  group.traverse((obj) => {
    if (obj === group) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) mats.add(m);
      } else {
        mats.add(mesh.material);
      }
    }
  });

  while (group.children.length > 0) {
    group.remove(group.children[group.children.length - 1]);
  }

  for (const g of geos) {
    g.dispose();
  }

  for (const m of mats) {
    if (sharedMaterials?.has(m)) continue;
    const rec = m as unknown as Record<string, unknown>;
    for (const texKey of ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap']) {
      const tex = rec[texKey];
      if (tex instanceof THREE.Texture && (!sharedTextures || !sharedTextures.has(tex))) {
        tex.dispose();
      }
    }
    m.dispose();
  }
}
