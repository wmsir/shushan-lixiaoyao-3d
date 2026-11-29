import * as THREE from 'three';
import { SPIRIT_PET_MAP, type SpiritPetId } from '../game/SpiritPetData';

/**
 * 3D floating Xianxia Spirit Pet companion rig:
 * - Smooth spring-damped orbit beside the hero's shoulder
 * - Distinct sculpted silhouette/palette per pet (青鸾灵雏 / 九尾小狐 / 玄霜灵龟)
 * - Wing/tail flap animation, glowing spirit halo, and attack pulse flash
 */
export class SpiritPetRig {
  readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly leftWing = new THREE.Group();
  private readonly rightWing = new THREE.Group();
  private readonly tailGroup = new THREE.Group();
  private readonly haloRing: THREE.Mesh;
  private readonly coreMat: THREE.MeshPhysicalMaterial;
  private readonly featherMat: THREE.MeshPhysicalMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly pos = new THREE.Vector3(1.2, 1.65, 7.6);
  private attackFlash = 0;
  private currentPetId: SpiritPetId = 'pet_qingluan';

  constructor() {
    this.coreMat = new THREE.MeshPhysicalMaterial({
      color: '#46c6be',
      emissive: new THREE.Color('#165a56'),
      emissiveIntensity: 0.22,
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      sheen: 0.55,
      sheenColor: new THREE.Color('#b4fff6'),
    });
    this.featherMat = new THREE.MeshPhysicalMaterial({
      color: '#7ef0e8',
      emissive: new THREE.Color('#1d7a78'),
      emissiveIntensity: 0.28,
      roughness: 0.38,
      metalness: 0.12,
      clearcoat: 0.4,
      side: THREE.DoubleSide,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: '#f0cc72',
      emissive: new THREE.Color('#6b4810'),
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.85,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: '#88ecff',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Sculpted teardrop body + chest belly + filigree neck collar
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), this.coreMat);
    torso.scale.set(0.92, 0.86, 1.24);
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), this.featherMat);
    belly.scale.set(0.86, 0.72, 1.05);
    belly.position.set(0, -0.055, 0.05);
    this.bodyGroup.add(belly);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 8, 20), this.goldMat);
    collar.rotation.x = Math.PI / 2 - 0.35;
    collar.position.set(0, 0.08, 0.14);
    this.bodyGroup.add(collar);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), this.coreMat);
    head.position.set(0, 0.16, 0.19);
    head.castShadow = true;
    this.bodyGroup.add(head);

    // Sculpted delicate gold beak / snout + jewel forehead gem
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 6), this.goldMat);
    beak.rotation.x = Math.PI / 2 + 0.15;
    beak.position.set(0, 0.145, 0.355);
    const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), this.goldMat);
    browGem.position.set(0, 0.22, 0.325);
    this.bodyGroup.add(beak, browGem);

    // Expressive dark iris + gold specular highlight eyes
    const eyeDarkMat = new THREE.MeshPhysicalMaterial({ color: '#142030', roughness: 0.08, clearcoat: 1.0 });
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: '#fff8d8' });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), eyeDarkMat);
      eye.position.set(s * 0.068, 0.175, 0.315);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), eyeShineMat);
      shine.position.set(s * 0.074, 0.186, 0.340);
      this.bodyGroup.add(eye, shine);
    }

    // Layered crown crest feathers
    for (let i = -1; i <= 1; i++) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.036 - Math.abs(i) * 0.008, 0.22 - Math.abs(i) * 0.04, 6), this.featherMat);
      plume.position.set(i * 0.042, 0.33 - Math.abs(i) * 0.02, 0.14);
      plume.rotation.set(-0.42, 0, i * -0.26);
      this.bodyGroup.add(plume);
    }

    // Layered sculpted PBR feather wings (3 overlapping feathers per wing!)
    const buildWing = (dir: -1 | 1, target: THREE.Group) => {
      for (let i = 0; i < 3; i++) {
        const len = 0.44 - i * 0.08;
        const w = 0.10 - i * 0.015;
        const fGeo = new THREE.ConeGeometry(w, len, 6);
        fGeo.rotateZ(dir * -Math.PI / 2);
        fGeo.scale(1, 0.26, 0.72);
        const f = new THREE.Mesh(fGeo, i === 0 ? this.coreMat : this.featherMat);
        f.position.set(dir * (len * 0.46), 0.02 - i * 0.035, -0.02 - i * 0.065);
        f.rotation.y = dir * (i * 0.22);
        f.castShadow = true;
        target.add(f);
      }
      const trim = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.goldMat);
      target.add(trim);
    };
    buildWing(-1, this.leftWing);
    buildWing(1, this.rightWing);
    this.leftWing.position.set(-0.18, 0.06, -0.02);
    this.rightWing.position.set(0.18, 0.06, -0.02);
    this.bodyGroup.add(this.leftWing, this.rightWing);

    // Sculpted ribbon tail plumes with gold tips
    for (let i = -1; i <= 1; i++) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.44 - Math.abs(i) * 0.06, 6), this.featherMat);
      plume.rotation.x = -Math.PI / 2 - 0.16;
      plume.rotation.z = i * 0.26;
      plume.scale.set(1, 1, 0.35);
      plume.position.set(i * 0.07, 0.01, -0.34);
      this.tailGroup.add(plume);
    }
    this.bodyGroup.add(this.tailGroup);

    // Delicate gilded spirit halo ring beneath pet (subtle, never blinding!)
    this.haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 28), this.goldMat);
    this.haloRing.rotation.x = Math.PI / 2;
    this.haloRing.position.y = -0.22;
    const softAura = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 24), this.glowMat);
    softAura.rotation.x = -Math.PI / 2;
    softAura.position.y = -0.23;
    this.bodyGroup.add(this.haloRing, softAura);

    this.root.add(this.bodyGroup);
    this.root.position.copy(this.pos);
    this.applyPetStyle('pet_qingluan');
  }

  applyPetStyle(petId: SpiritPetId): void {
    this.currentPetId = petId;
    const def = SPIRIT_PET_MAP[petId] ?? SPIRIT_PET_MAP.pet_qingluan;
    this.coreMat.color.set(def.bodyHex);
    this.coreMat.emissive.set(def.accentHex);
    this.featherMat.color.set(def.glowHex);
    this.featherMat.emissive.set(def.accentHex);
    this.glowMat.color.set(def.glowHex);
    if (petId === 'pet_xuangui') {
      this.bodyGroup.scale.set(1.12, 0.86, 1.12);
    } else if (petId === 'pet_jiuwei') {
      this.bodyGroup.scale.set(0.96, 0.96, 1.14);
    } else {
      this.bodyGroup.scale.set(1, 1, 1);
    }
  }

  triggerAttackPulse(): void {
    this.attackFlash = 1.0;
  }

  getWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.root.position);
  }

  update(dt: number, elapsed: number, heroPos: THREE.Vector3, heroYaw: number, visible: boolean): void {
    this.root.visible = visible;
    if (!visible) return;

    // Follow smoothly slightly behind & to the right of the hero's shoulder
    const rightX = Math.cos(heroYaw);
    const rightZ = -Math.sin(heroYaw);
    const backX = -Math.sin(heroYaw);
    const backZ = -Math.cos(heroYaw);
    const targetX = heroPos.x + rightX * 1.15 + backX * 0.72 + Math.cos(elapsed * 1.6) * 0.22;
    const targetY = heroPos.y + 1.58 + Math.sin(elapsed * 2.8) * 0.18;
    const targetZ = heroPos.z + rightZ * 1.15 + backZ * 0.72 + Math.sin(elapsed * 1.6) * 0.22;

    const distSq = (targetX - this.pos.x) ** 2 + (targetZ - this.pos.z) ** 2;
    if (distSq > 225) {
      this.pos.set(targetX, targetY, targetZ);
    } else {
      const k = 1 - Math.exp(-dt * 6.5);
      this.pos.x += (targetX - this.pos.x) * k;
      this.pos.y += (targetY - this.pos.y) * k;
      this.pos.z += (targetZ - this.pos.z) * k;
    }

    this.root.position.copy(this.pos);
    this.root.rotation.y = heroYaw;

    const flapSpeed = this.currentPetId === 'pet_xuangui' ? 4.5 : 9.5;
    const flap = Math.sin(elapsed * flapSpeed) * 0.42;
    this.leftWing.rotation.z = flap;
    this.rightWing.rotation.z = -flap;
    this.tailGroup.rotation.y = Math.sin(elapsed * 5.2) * 0.24;
    this.haloRing.rotation.z = elapsed * 1.8;

    if (this.attackFlash > 0) {
      this.attackFlash = Math.max(0, this.attackFlash - dt * 2.8);
      const s = 1 + this.attackFlash * 0.28;
      this.bodyGroup.scale.setScalar(s);
      this.coreMat.emissiveIntensity = 0.22 + this.attackFlash * 0.95;
    } else {
      this.coreMat.emissiveIntensity = 0.22;
    }
  }
}
