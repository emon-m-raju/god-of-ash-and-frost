import * as THREE from 'three';
import { ISLAND_RADIUS } from './world.js';
import { createRim } from './rim.js';

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export const ENDING_SCENES = [
  {
    id: 'mask_shatter',
    duration: 4.2,
    speaker: '',
    text: 'The defeated Void King collapses to his knees. His dark iron mask cracks... and shatters away.',
    action: 'shatter_mask'
  },
  {
    id: 'revelation_1',
    duration: 5.2,
    speaker: 'THE VOID KING (OLDER, SCARRED SELF)',
    text: '"Look closely, Guardian. Beneath this armor stares your own face—scarred by centuries of watching this world bleed."',
    action: 'zoom_face'
  },
  {
    id: 'revelation_2',
    duration: 5.4,
    speaker: 'THE VOID KING',
    text: '"I tried to unmake creation because I believed there was no other way to end its suffering. Now the burden is yours."',
    action: 'zoom_face'
  },
  {
    id: 'world_restored',
    duration: 4.8,
    speaker: 'THE FIVE DIVINE CORES',
    text: 'You channel Nature, Fire, Ice, Water, and Shadow together. A blinding wave of golden light erases the Void forever.',
    action: 'restore_world'
  },
  {
    id: 'peaceful_life',
    duration: 4.2,
    speaker: '',
    text: 'Blue skies and blooming life return across all five realms. At last, the Last Guardian begins a peaceful new life.',
    action: 'peace_pan'
  },
  {
    id: 'mirror_calm',
    duration: 3.8,
    speaker: 'SANCTUARY EPILOGUE',
    text: 'In the quiet of his sanctuary, the Guardian steps before an ancient polished mirror, his expression calm and serious...',
    action: 'mirror_calm'
  },
  {
    id: 'mirror_smirk',
    duration: 1.5,
    speaker: '',
    text: '...yet in the glass, his reflection slowly turns its gaze toward you—and curls into a subtle, knowing smirk.',
    action: 'mirror_smirk'
  },
  {
    id: 'cut_to_black',
    duration: 999,
    speaker: '',
    text: '',
    action: 'cut_to_black'
  }
];

/**
 * 3-Phase Final Boss: THE VOID KING (The Endless Realm).
 *  - Phase 1 (100%-66%): Void Sovereign — parryable void-blade combos & dark energy waves
 *  - Phase 2 (66%-33%): Corrupted Reflection — mirrors Hero's Axe, Bow volleys & Elemental blasts
 *  - Phase 3 (33%-0%): Cataclysm Unbound — rapid void teleports, red unblockable void-meteors & shockwaves
 */
export class VoidKingBoss {
  constructor(scene, vfx, spawnPos, diff = { hp: 1, dmg: 1 }, ngPlusLevel = 0) {
    this.scene = scene;
    this.vfx = vfx;
    this.type = 'boss';
    this.variant = 'voidking';
    this.isBoss = true;
    this.isVoidKing = true;
    this.isBrute = false;
    this.dmgMult = (diff.dmg || 1) * 0.65 * (1 + ngPlusLevel * 0.25);

    this.phase = 1;
    this.name = 'THE VOID KING · PHASE I';
    this.maxHp = Math.round(920 * (diff.hp || 1) * (1 + ngPlusLevel * 0.35));
    this.hp = this.maxHp;
    this.maxStun = 150;
    this.stun = 0;

    this.moveSpeed = 3.8;
    this.radius = 1.35;
    this.guardActive = false;

    this.root = new THREE.Group();
    this.root.position.copy(spawnPos);
    this.yaw = Math.atan2(-spawnPos.x, -spawnPos.z);
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this._buildModel();

    this.chestY = 2.25;
    this.headY = 3.35;
    this.promptY = 5.4;
    this.rimFlash = 0;
    this.rimClock = 0;
    this.lockGlow = false;
    this.rim = createRim([
      { parent: this.torso, w: 0.8, h: 0.82, d: 0.48 },
      { parent: this.torso, w: 0.32, h: 0.34, d: 0.32, y: 0.6 }
    ]);

    this.state = 'chase';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.attackFired = false;
    this.attackCooldown = 1.0;
    this.patternIndex = 0;
    this.walkPhase = 0;
    this.hitFlashTimer = 0;
    this.chillTimer = 0;
    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDps = 14;
    this.removed = false;

    this.projectiles = [];
    this.meteors = [];
  }

  _buildModel() {
    this.visual.scale.setScalar(2.05);

    this.armorMat = new THREE.MeshStandardMaterial({ color: 0x161222, roughness: 0.42, metalness: 0.78 });
    const voidGlowMat = new THREE.MeshBasicMaterial({ color: 0xc84dff });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x7b52a8, roughness: 0.34, metalness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc4b9b0, roughness: 0.65 });
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x3b3634, roughness: 0.9 }); // Older grey-streaked beard
    const scarMat = new THREE.MeshBasicMaterial({ color: 0x9c1c28 });

    this.torso = new THREE.Group();
    this.torso.position.y = 1.06;
    this.visual.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.8, 12), this.armorMat);
    chest.scale.set(1.12, 1, 0.76);
    chest.castShadow = true;
    this.torso.add(chest);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), voidGlowMat);
    core.position.set(0, 0.14, -0.26);
    this.torso.add(core);

    // Void Sovereign Mantle / Cape
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 1.15, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x261038, roughness: 0.75 })
    );
    cape.position.set(0, -0.1, 0.28);
    cape.rotation.x = -0.14;
    this.torso.add(cape);

    // Sculpted Head: Hero's Older Scarred Face hidden underneath detachable Dark Mask!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.6, 0);
    this.torso.add(this.headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skinMat);
    cranium.scale.set(0.95, 1.12, 1.02);
    this.headGroup.add(cranium);

    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.24, 8), beardMat);
    beard.rotation.x = Math.PI + 0.14;
    beard.position.set(0, -0.15, -0.09);
    this.headGroup.add(beard);

    const scar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.21, 0.02), scarMat);
    scar.position.set(-0.06, 0.04, -0.155);
    scar.rotation.z = -0.16;
    this.headGroup.add(scar);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xd980ff });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eye.position.set(side * 0.06, 0.03, -0.152);
      this.headGroup.add(eye);
    }

    // Detachable Dark Iron Sovereign Mask + Jagged Void Crown (shatters in Ending Act 1!)
    this.maskGroup = new THREE.Group();
    const maskPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.14), this.armorMat);
    maskPlate.position.set(0, 0.0, -0.13);
    this.maskGroup.add(maskPlate);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28 + (2 - Math.abs(i)) * 0.06, 5), trimMat);
      spike.position.set(i * 0.08, 0.24, -0.04);
      this.maskGroup.add(spike);
    }
    this.headGroup.add(this.maskGroup);

    // Right Arm + Void Greatsword
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.48, 0.26, 0);
    this.torso.add(this.rightArm);
    const rArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.56, 8), this.armorMat);
    rArmMesh.position.y = -0.24;
    this.rightArm.add(rArmMesh);

    this.weaponMat = new THREE.MeshStandardMaterial({
      color: 0x261a38,
      emissive: new THREE.Color(0xb840ff),
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.85
    });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.55), this.weaponMat);
    blade.position.set(0, -0.48, -0.95);
    this.rightArm.add(blade);

    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xd058ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.48, -1.4);
    this.rightArm.add(this.telegraphOrb);

    // Left Arm
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.48, 0.26, 0);
    this.torso.add(this.leftArm);
    const lArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.56, 8), this.armorMat);
    lArmMesh.position.y = -0.24;
    this.leftArm.add(lArmMesh);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.2, 0.72, 0);
    this.visual.add(this.leftLeg);
    const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.68, 8), this.armorMat);
    lLeg.position.y = -0.34;
    this.leftLeg.add(lLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.2, 0.72, 0);
    this.visual.add(this.rightLeg);
    const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.68, 8), this.armorMat);
    rLeg.position.y = -0.34;
    this.rightLeg.add(rLeg);
  }

  get position() {
    return this.root.position;
  }

  isAlive() {
    return this.hp > 0 && this.state !== 'defeated_kneel' && this.state !== 'dead';
  }

  isExecutable() {
    return this.state === 'stunned' && this.hp > 0;
  }

  isExecuteReady() {
    return this.isAlive() && (this.hp <= this.maxHp * 0.18 || (this.phase === 3 && this.state === 'stunned' && this.hp <= this.maxHp * 0.3));
  }

  isWindingUp() {
    return this.state === 'windup_combo' || this.state === 'windup_volley' || this.state === 'windup_meteor';
  }

  applyChill(duration = 3.0) {
    if (!this.isAlive()) return;
    this.chillTimer = Math.max(this.chillTimer, duration);
  }

  applyBurn(duration = 3.5, dps = 14) {
    if (!this.isAlive()) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnDps = dps;
  }

  /** Called during Ending Cutscene Act 1 to visibly shatter the mask and reveal Hero's scarred face! */
  shatterMask() {
    if (!this.maskGroup.visible) return;
    this.maskGroup.visible = false;
    const headWorld = new THREE.Vector3();
    this.headGroup.getWorldPosition(headWorld);
    this.vfx.spawnBurst(headWorld, 28, 'amethyst', 8.5, 12);
    this.vfx.spawnBurst(headWorld, 16, 'gold', 6.5, 10);
  }

  takeFinisher(attackerPos, audio, damage = 160) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };
    const res = this.takeHit({ attackerPos, damage, stagger: 0, knockback: 0, isHeavy: true, audio });
    if (this.isAlive()) {
      this.stun = 0;
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 1.0;
    }
    return res;
  }

  takeHit({ attackerPos, damage, stagger, knockback = 0.4, isHeavy = false, audio }) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };
    this.rim.flash(this, 0xd058ff);

    const isCrit = this.state === 'stunned';
    const finalDmg = Math.round(damage * (isCrit ? 2.0 : 1.0));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hitFlashTimer = 0.14;
    if (this.state !== 'stunned') {
      this.stun = Math.min(this.maxStun, this.stun + stagger);
    }

    const kx = this.root.position.x - attackerPos.x;
    const kz = this.root.position.z - attackerPos.z;
    const kLen = Math.hypot(kx, kz) || 1;
    this.root.position.x += (kx / kLen) * knockback * 0.1;
    this.root.position.z += (kz / kLen) * knockback * 0.1;

    audio?.playHit?.(isHeavy || isCrit);
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)), isHeavy ? 14 : 8, 'amethyst', 7);
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 3.4, 0)),
      isCrit ? `CRIT! ${finalDmg}` : `${finalDmg}`,
      isCrit ? 'callout-crit' : isHeavy ? 'callout-heavy' : 'callout-dmg'
    );

    // Phase Transitions!
    const pct = this.hp / this.maxHp;
    if (this.phase === 1 && pct <= 0.66 && this.hp > 0) {
      this.phase = 2;
      this.name = 'THE VOID KING · CORRUPTED REFLECTION';
      this.moveSpeed = 4.3;
      this.vfx.spawnRing(this.root.position, { color: 0xc84dff, startScale: 0.8, endScale: 7.5, duration: 0.6 });
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 4.0, 0)), 'PHASE II: CORRUPTED REFLECTION!', 'callout-unblockable', 1.5);
      audio?.playBossRedWarning?.();
    } else if (this.phase === 2 && pct <= 0.33 && this.hp > 0) {
      this.phase = 3;
      this.name = 'THE VOID KING · CATACLYSM UNBOUND';
      this.moveSpeed = 4.8;
      this.vfx.spawnRing(this.root.position, { color: 0xff2846, startScale: 0.8, endScale: 8.5, duration: 0.7 });
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 4.0, 0)), 'PHASE III: CATACLYSM UNBOUND!', 'callout-unblockable', 1.6);
      audio?.playBossRedWarning?.();
    }

    if (this.hp <= 0) {
      this.state = 'defeated_kneel';
      this.telegraphMat.opacity = 0;
      this._clearProjectiles();
      this._clearMeteors();
      audio?.playBossVictory?.();
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 36, 'amethyst', 10);
      return { outcome: 'killed', damageApplied: finalDmg };
    }

    if (this.state !== 'stunned' && this.stun >= this.maxStun) {
      this.state = 'stunned';
      this.stateTimer = 0;
      this.stateDuration = 3.6;
      this.telegraphMat.opacity = 0;
      audio?.playBossStagger?.();
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.8, 0)), 'STUNNED · 2x CRIT!', 'callout-crit', 1.15);
    }

    return { outcome: 'hit', damageApplied: finalDmg };
  }

  applyParryStun(audio) {
    if (!this.isAlive()) return;
    this.stun = Math.min(this.maxStun, this.stun + 52);
    this.telegraphMat.opacity = 0;
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.6, 0)), 'VOID KING PARRIED!', 'callout-parry');
    if (this.stun >= this.maxStun) {
      this.state = 'stunned';
      this.stateTimer = 0;
      this.stateDuration = 3.6;
      audio?.playBossStagger?.();
    } else {
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 0.75;
    }
  }

  _spawnProjectile(playerPos, angleOff = 0) {
    const start = this.root.position.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * 1.4, 2.1, -Math.cos(this.yaw) * 1.4));
    const dir = new THREE.Vector3(playerPos.x - start.x, 1.2 - start.y, playerPos.z - start.z).normalize();
    if (angleOff !== 0) {
      const c = Math.cos(angleOff);
      const s = Math.sin(angleOff);
      const nx = dir.x * c - dir.z * s;
      const nz = dir.x * s + dir.z * c;
      dir.x = nx;
      dir.z = nz;
    }
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: this.phase >= 2 ? 0xd058ff : 0x76ecff })
    );
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, pos: start, origin: start.clone(), vel: dir.multiplyScalar(21), life: 2.3 });
  }

  _spawnVoidMeteor(targetPos) {
    // Bright RED unblockable ground warning ring + falling Void Meteor!
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2233,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 3.2, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(targetPos.x, 0.08, targetPos.z);
    this.scene.add(ring);

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.85, 0),
      new THREE.MeshBasicMaterial({ color: 0x9b24ff })
    );
    rock.position.set(targetPos.x, 18, targetPos.z);
    this.scene.add(rock);

    this.meteors.push({
      ring,
      rock,
      pos: new THREE.Vector3(targetPos.x, 0, targetPos.z),
      timer: 0,
      delay: 1.05
    });
  }

  _clearProjectiles() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
  }

  _clearMeteors() {
    for (const m of this.meteors) {
      this.scene.remove(m.ring);
      this.scene.remove(m.rock);
    }
    this.meteors = [];
  }

  update(dt, player, _allEnemies, callbacks) {
    // Update projectiles & Phase 3 Void Meteors
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y += 10 * dt;
      let remove = p.life <= 0;
      if (!remove && player.isAlive() && Math.hypot(player.position.x - p.pos.x, player.position.z - p.pos.z) < 1.15) {
        const res = player.receiveDamage(Math.round(18 * this.dmgMult), callbacks, p.origin || this.root.position);
        if (res !== 'dodged') remove = true;
      }
      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.timer += dt;
      const p = Math.min(1, m.timer / m.delay);
      m.rock.position.y = THREE.MathUtils.lerp(18, 0.4, p * p);
      m.rock.rotation.x += 8 * dt;
      m.ring.scale.setScalar(0.35 + p * 0.65);
      if (m.timer >= m.delay) {
        callbacks?.audio?.playHeavySlam?.();
        callbacks?.onBossSlam?.();
        this.vfx.spawnBurst(m.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 22, 'crimson', 9, 14);
        this.vfx.spawnRing(m.pos, { color: 0xff2233, startScale: 0.6, endScale: 4.0, duration: 0.36 });
        if (player.isAlive() && Math.hypot(player.position.x - m.pos.x, player.position.z - m.pos.z) < 3.4) {
          player.receiveDamage(Math.round(24 * this.dmgMult), callbacks, m.pos);
        }
        this.scene.remove(m.ring);
        this.scene.remove(m.rock);
        this.meteors.splice(i, 1);
      }
    }

    if (this.state === 'defeated_kneel') {
      // Dramatic kneeling pose for Ending Cutscene!
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, -0.68, Math.min(1, dt * 6));
      this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, -0.32, Math.min(1, dt * 6));
      return;
    }

    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer += dt;
      if (this.burnTickTimer >= 0.5) {
        this.burnTickTimer -= 0.5;
        this.hp = Math.max(1, this.hp - Math.round(this.burnDps * 0.5));
      }
    }

    const effDt = this.chillTimer > 0 ? dt * 0.65 : dt;
    if (this.attackCooldown > 0) this.attackCooldown -= effDt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    this.rim.update(dt, this);

    const toX = player.position.x - this.root.position.x;
    const toZ = player.position.z - this.root.position.z;
    const dist = Math.hypot(toX, toZ) || 0.001;
    const targetYaw = Math.atan2(-toX, -toZ);

    let moving = false;

    if (this.state === 'stunned' || this.state === 'stagger') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        if (this.state === 'stunned') this.stun = 0;
        this.state = 'chase';
        this.attackCooldown = 0.8;
      }
    } else if (this.state === 'windup_combo') {
      this.stateTimer += effDt;
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 7);
      this.telegraphMat.color.setHex(0xffb838);
      this.telegraphMat.opacity = 0.92;
      this.telegraphOrb.scale.setScalar(1.2 + Math.sin(this.stateTimer * 24) * 0.45);
      if (this.stateTimer >= this.stateDuration) {
        this.telegraphOrb.scale.setScalar(1);
        this.state = 'strike_combo';
        this.stateTimer = 0;
        this.stateDuration = 0.32;
        this.attackFired = false;
      }
    } else if (this.state === 'strike_combo') {
      this.stateTimer += dt;
      if (this.stateTimer < 0.16) {
        this.root.position.x += -Math.sin(this.yaw) * 10 * dt;
        this.root.position.z += -Math.cos(this.yaw) * 10 * dt;
      }
      if (!this.attackFired && this.stateTimer >= 0.1) {
        this.attackFired = true;
        this.telegraphMat.opacity = 0;
        callbacks?.audio?.playSwing?.(3, true);
        if (dist <= 4.5 && player.isAlive()) {
          player.receiveDamage(Math.round(20 * this.dmgMult), callbacks, this.root.position);
        }
      }
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'chase';
        this.attackCooldown = this.phase === 3 ? 0.72 : 1.05;
      }
    } else if (this.state === 'windup_volley') {
      this.stateTimer += effDt;
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 7);
      this.telegraphMat.color.setHex(0xc84dff);
      this.telegraphMat.opacity = 0.9;
      if (this.stateTimer >= this.stateDuration) {
        this.telegraphMat.opacity = 0;
        const count = this.phase >= 2 ? 3 : 1;
        for (let k = 0; k < count; k++) {
          this._spawnProjectile(player.position, count === 3 ? (k - 1) * 0.24 : 0);
        }
        callbacks?.audio?.playBossProjectile?.();
        this.state = 'chase';
        this.attackCooldown = 1.15;
      }
    } else if (this.state === 'windup_meteor') {
      this.stateTimer += effDt;
      this.telegraphMat.color.setHex(0xff2233);
      this.telegraphMat.opacity = 0.95;
      if (this.stateTimer >= this.stateDuration) {
        this.telegraphMat.opacity = 0;
        // Phase 3 Cataclysm: Drop 3 red unblockable Void Meteors around player + teleport!
        this._spawnVoidMeteor(player.position.clone());
        for (let m = 0; m < 2; m++) {
          const a = Math.random() * Math.PI * 2;
          this._spawnVoidMeteor(player.position.clone().add(new THREE.Vector3(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5)));
        }
        // Rapid Void Teleport behind/flanking player
        const tpAngle = Math.random() * Math.PI * 2;
        this.root.position.set(Math.cos(tpAngle) * 10, 0, Math.sin(tpAngle) * 10);
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 18, 'amethyst', 8);
        this.state = 'chase';
        this.attackCooldown = 1.3;
      }
    } else {
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 7);
      if (dist > 3.6) {
        moving = true;
        this.root.position.x += (toX / dist) * this.moveSpeed * dt;
        this.root.position.z += (toZ / dist) * this.moveSpeed * dt;
      }
      if (this.attackCooldown <= 0 && player.isAlive()) {
        const pick = this.patternIndex++ % 3;
        if (this.phase === 3 && pick === 2) {
          this.state = 'windup_meteor';
          this.stateTimer = 0;
          this.stateDuration = 0.85;
          this.vfx.spawnWarningRing(player.position, { color: 0xff2233, radius: 3.4, duration: 0.85 });
          callbacks?.audio?.playBossRedWarning?.();
        } else if (pick === 1 || dist > 6.5) {
          this.state = 'windup_volley';
          this.stateTimer = 0;
          this.stateDuration = 0.95;
          const startWarn = this.root.position.clone().add(new THREE.Vector3(0, 1.8, 0));
          this.vfx.spawnWarningLine(startWarn, player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), { color: 0xc84dff, duration: 0.85 });
        } else {
          this.state = 'windup_combo';
          this.stateTimer = 0;
          this.stateDuration = 0.68;
          this.vfx.spawnWarningRing(this.root.position, { color: 0xffb838, radius: 4.5, duration: 0.68 });
        }
      }
    }

    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ISLAND_RADIUS - 3.5) {
      const s = (ISLAND_RADIUS - 3.5) / r;
      this.root.position.x *= s;
      this.root.position.z *= s;
    }

    this.root.rotation.y = this.yaw;
    this.walkPhase += dt * (moving ? 7 : 2.2);
    this.leftLeg.rotation.x = moving ? Math.sin(this.walkPhase) * 0.5 : 0;
    this.rightLeg.rotation.x = moving ? -Math.sin(this.walkPhase) * 0.5 : 0;
    this.visual.position.y = this.state === 'stunned' ? -0.52 : 0;
  }

  updateHudProjection() {}

  destroy() {
    this._clearProjectiles();
    this._clearMeteors();
    this.scene.remove(this.root);
  }
}

