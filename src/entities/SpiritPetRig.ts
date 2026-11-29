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
  private readonly leftWing: THREE.Mesh;
  private readonly rightWing: THREE.Mesh;
  private readonly tailGroup = new THREE.Group();
  private readonly haloRing: THREE.Mesh;
  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly pos = new THREE.Vector3(1.2, 1.65, 7.6);
  private attackFlash = 0;
  private currentPetId: SpiritPetId = 'pet_qingluan';

  constructor() {
    this.coreMat = new THREE.MeshStandardMaterial({
      color: '#35c6be',
      emissive: new THREE.Color('#1a706c'),
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.18,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: '#94f7ff',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Sculpted body + head
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), this.coreMat);
    torso.scale.set(0.95, 0.88, 1.2);
    this.bodyGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), this.coreMat);
    head.position.set(0, 0.15, 0.2);
    this.bodyGroup.add(head);

    // Bright jade/golden eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#fff8d6' });
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    lEye.position.set(-0.075, 0.17, 0.34);
    const rEye = lEye.clone();
    rEye.position.x = 0.075;
    this.bodyGroup.add(lEye, rEye);

    // Spirit crest / ears
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), this.glowMat);
    crest.position.set(0, 0.34, 0.18);
    crest.rotation.x = -0.35;
    this.bodyGroup.add(crest);

    // Animated wings
    const wingGeo = new THREE.ConeGeometry(0.14, 0.48, 5);
    wingGeo.rotateZ(Math.PI / 2);
    this.leftWing = new THREE.Mesh(wingGeo, this.glowMat);
    this.leftWing.position.set(-0.26, 0.08, -0.02);
    this.rightWing = new THREE.Mesh(wingGeo, this.glowMat);
    this.rightWing.rotation.y = Math.PI;
    this.rightWing.position.set(0.26, 0.08, -0.02);
    this.bodyGroup.add(this.leftWing, this.rightWing);

    // Flowing tail plumes
    for (let i = -1; i <= 1; i++) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 6), this.glowMat);
      plume.rotation.x = -Math.PI / 2 - 0.18;
      plume.rotation.z = i * 0.24;
      plume.position.set(i * 0.08, 0.02, -0.32);
      this.tailGroup.add(plume);
    }
    this.bodyGroup.add(this.tailGroup);

    // Floating halo ring beneath pet
    this.haloRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 24), this.glowMat);
    this.haloRing.rotation.x = -Math.PI / 2;
    this.haloRing.position.y = -0.26;
    this.bodyGroup.add(this.haloRing);

    this.root.add(this.bodyGroup);
    this.root.position.copy(this.pos);
    this.applyPetStyle('pet_qingluan');
  }

  applyPetStyle(petId: SpiritPetId): void {
    this.currentPetId = petId;
    const def = SPIRIT_PET_MAP[petId] ?? SPIRIT_PET_MAP.pet_qingluan;
    this.coreMat.color.set(def.bodyHex);
    this.coreMat.emissive.set(def.accentHex);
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
      const s = 1 + this.attackFlash * 0.34;
      this.bodyGroup.scale.setScalar(s);
      this.coreMat.emissiveIntensity = 0.45 + this.attackFlash * 1.35;
    } else {
      this.coreMat.emissiveIntensity = 0.45;
    }
  }
}
