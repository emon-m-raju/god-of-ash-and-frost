import * as THREE from 'three';
import { ARENA_RADIUS } from './environment.js';

/**
 * Spectral Frost-Fire Direwolf Companion Summon (18s cooldown, 7s active duration).
 * Charges across the arena mauling enemies, building stagger bars, and drawing aggro!
 */
export class SpectralCompanion {
  constructor(scene, vfx, audio) {
    this.scene = scene;
    this.vfx = vfx;
    this.audio = audio;

    this.maxCooldown = 18.0;
    this.cooldown = 0;
    this.duration = 7.0;
    this.active = false;
    this.life = 0;
    this.biteCooldown = 0;
    this.runPhase = 0;
    this.yaw = 0;

    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this._buildDirewolfModel();
  }

  _buildDirewolfModel() {
    const frostSpiritMat = new THREE.MeshBasicMaterial({
      color: 0x76ecff,
      transparent: true,
      opacity: 0.72
    });
    const fireManeMat = new THREE.MeshBasicMaterial({
      color: 0xff7b29,
      transparent: true,
      opacity: 0.88
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff2a6 });

    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.y = 0.72;
    this.root.add(this.bodyGroup);

    // Sculpted Direwolf Torso & Chest
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.15, 10), frostSpiritMat);
    torso.rotation.x = Math.PI / 2;
    this.bodyGroup.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), frostSpiritMat);
    chest.position.set(0, 0.05, -0.42);
    this.bodyGroup.add(chest);

    // Blazing Fire-Frost Mane Spikes along neck & spine
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36 - i * 0.03, 5), i % 2 === 0 ? fireManeMat : frostSpiritMat);
      spike.position.set(0, 0.32 - i * 0.03, -0.45 + i * 0.22);
      spike.rotation.x = 0.55;
      this.bodyGroup.add(spike);
    }

    // Fierce Wolf Head, Snout, Ears & Glowing Eyes (-Z forward)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), frostSpiritMat);
    head.scale.set(0.95, 0.9, 1.2);
    head.position.set(0, 0.26, -0.74);
    this.bodyGroup.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), frostSpiritMat);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, 0.21, -1.0);
    this.bodyGroup.add(snout);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), fireManeMat);
      ear.position.set(side * 0.12, 0.46, -0.68);
      ear.rotation.z = side * -0.2;
      this.bodyGroup.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
      eye.position.set(side * 0.09, 0.31, -0.92);
      this.bodyGroup.add(eye);
    }

    // Flaming Spectral Tail (+Z back)
    this.tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 6), fireManeMat);
    this.tail.position.set(0, 0.14, 0.78);
    this.tail.rotation.x = Math.PI * 0.38;
    this.bodyGroup.add(this.tail);

    // 4 Articulated Galloping Legs
    this.legs = [];
    const legOffsets = [
      [-0.2, -0.42],
      [0.2, -0.42],
      [-0.18, 0.42],
      [0.18, 0.42]
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Group();
      leg.position.set(lx, -0.1, lz);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.62, 7), frostSpiritMat);
      limb.position.y = -0.3;
      leg.add(limb);
      this.bodyGroup.add(leg);
      this.legs.push(leg);
    }

    // Spectral Aura Ring beneath Wolf
    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.95, 20),
      new THREE.MeshBasicMaterial({
        color: 0x76ecff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.07;
    this.root.add(this.auraRing);
  }

  get position() {
    return this.root.position;
  }

  reset() {
    this.active = false;
    this.cooldown = 0;
    this.life = 0;
    this.biteCooldown = 0;
    this.root.visible = false;
  }

  triggerSummon(playerPos, playerYaw) {
    if (this.cooldown > 0 || this.active) return false;
    this.active = true;
    this.life = this.duration;
    this.cooldown = this.maxCooldown;
    this.biteCooldown = 0.1;

    // Spawn beside warrior facing forward
    const spawnX = playerPos.x - Math.sin(playerYaw) * 1.8 + Math.cos(playerYaw) * 1.1;
    const spawnZ = playerPos.z - Math.cos(playerYaw) * 1.8 - Math.sin(playerYaw) * 1.1;
    this.root.position.set(spawnX, 0, spawnZ);
    this.yaw = playerYaw;
    this.root.rotation.y = this.yaw;
    this.root.visible = true;

    this.audio.playSummonHowl();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 20, 'frost', 8);
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 14, 'orange', 7);
    this.vfx.spawnRing(this.root.position, { color: 0x76ecff, startScale: 0.5, endScale: 4.2, duration: 0.42 });
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'SPECTRAL DIREWOLF!', 'callout-interrupt', 0.95);
    return true;
  }

  update(dt, playerPos, enemies, callbacks) {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }
    if (!this.active) return;

    this.life -= dt;
    if (this.life <= 0) {
      this.active = false;
      this.root.visible = false;
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 18, 'frost', 6.5);
      return;
    }

    if (this.biteCooldown > 0) this.biteCooldown -= dt;

    // Find nearest alive enemy to hunt & draw aggro
    let target = null;
    let bestD = Infinity;
    for (const e of enemies) {
      if (!e.isAlive()) continue;
      const d = Math.hypot(e.position.x - this.root.position.x, e.position.z - this.root.position.z);
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }

    const goalPos = target ? target.position : playerPos;
    const dx = goalPos.x - this.root.position.x;
    const dz = goalPos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    this.yaw = Math.atan2(-dx, -dz);
    this.root.rotation.y = this.yaw;

    const minStop = target ? (target.radius || 0.8) + 1.0 : 2.6;
    if (dist > minStop) {
      const spd = 12.2;
      this.root.position.x += (dx / dist) * spd * dt;
      this.root.position.z += (dz / dist) * spd * dt;
    }

    // Clamp inside arena
    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ARENA_RADIUS - 0.5) {
      const sc = (ARENA_RADIUS - 0.5) / r;
      this.root.position.x *= sc;
      this.root.position.z *= sc;
    }

    // Maul enemy on contact!
    if (target && dist <= (target.radius || 0.8) + 1.75 && this.biteCooldown <= 0) {
      this.biteCooldown = 0.62;
      this.vfx.spawnBurst(target.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 12, 'frost', 6.5);
      this.vfx.spawnBurst(target.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 8, 'orange', 5.5);
      this.vfx.spawnRing(target.position, { color: 0x76ecff, startScale: 0.3, endScale: 2.3, duration: 0.26 });
      callbacks?.onCompanionHitEnemy?.(target, this.root.position);
    }

    // Galloping procedural animation + trailing sparks
    this.runPhase += dt * 16;
    const stride = Math.sin(this.runPhase) * 0.65;
    this.legs[0].rotation.x = stride;
    this.legs[1].rotation.x = stride * 0.85;
    this.legs[2].rotation.x = -stride;
    this.legs[3].rotation.x = -stride * 0.85;
    this.bodyGroup.position.y = 0.72 + Math.abs(Math.sin(this.runPhase)) * 0.16;
    this.tail.rotation.y = Math.sin(this.runPhase * 0.8) * 0.35;
    this.auraRing.rotation.z += dt * 3.5;

    if (Math.random() < 0.45) {
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 1, Math.random() < 0.5 ? 'frost' : 'orange', 2.4, 2);
    }
  }
}

