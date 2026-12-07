import * as THREE from 'three';
import { ARENA_RADIUS } from './environment.js';
import { createRim } from './rim.js';

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Mythic Bosses for Campaign, Boss Rush & Endless Mini-Boss waves:
 *  - 'titan' (default): IGNIS FROST TITAN — Volcanic magma + mountain frost colossus
 *  - 'executioner': ASH-FORGED EXECUTIONER — Fast dual-cleaver combos + parryable rush strikes
 *  - 'valkyrie': GLACIER VALKYRIE — Winged aerial dashes, 3-way frost volleys & sky-dive red slams
 */
export class BossTitan {
  constructor(scene, vfx, spawnPos, waveNum = 3, variant = 'titan', diff = { hp: 1, dmg: 1 }) {
    this.scene = scene;
    this.vfx = vfx;
    this.type = 'boss';
    this.variant = variant; // 'titan' | 'executioner' | 'valkyrie'
    this.isBoss = true;
    this.isBrute = false;
    this.dmgMult = diff.dmg || 1;

    const NAMES = {
      titan: 'IGNIS FROST TITAN',
      executioner: 'ASH-FORGED EXECUTIONER',
      valkyrie: 'GLACIER VALKYRIE'
    };
    this.name = NAMES[variant] || NAMES.titan;

    const baseHp = variant === 'executioner' ? 480 : variant === 'valkyrie' ? 540 : 620;
    const endlessScale = waveNum > 3 ? 1 + (waveNum - 3) * 0.14 : 1.0;
    this.maxHp = Math.round(baseHp * endlessScale * (diff.hp || 1));
    this.hp = this.maxHp;
    this.maxStun = variant === 'executioner' ? 115 : variant === 'valkyrie' ? 125 : 140;
    this.stun = 0;

    this.moveSpeed = variant === 'valkyrie' ? 4.4 : variant === 'executioner' ? 3.85 : 3.15;
    this.radius = variant === 'titan' ? 1.45 : 1.18;
    this.guardActive = false;

    this.root = new THREE.Group();
    this.root.position.copy(spawnPos);
    this.yaw = Math.atan2(-spawnPos.x, -spawnPos.z);
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this.wingsGroup = null;
    this._comboFollowup = false;

    this._buildTitanModel();

    // Phase 3: lock-on / execute / rim-glow data
    this.chestY = variant === 'titan' ? 2.4 : 2.05;
    this.promptY = variant === 'titan' ? 5.9 : 4.9;
    this.rimFlash = 0;
    this.rimClock = 0;
    this.lockGlow = false;
    this._buildRim();

    this.state = 'chase'; // chase | windup_sweep | strike_sweep | windup_red_slam | shockwave_slam | charge_throw | stagger | stunned | dead
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.attackFired = false;
    this.attackCooldown = 1.1;
    this.patternIndex = 0;
    this.walkPhase = 0;
    this.hitFlashTimer = 0;
    this.chillTimer = 0;
    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDps = 14;
    this.deathTimer = 0;
    this.removed = false;
    this.shownChargeTip = false;

    // Active expanding red shockwave (Pattern B)
    this.shockwave = {
      active: false,
      timer: 0,
      duration: 0.42,
      maxRadius: 5.5,
      hitPlayer: false,
      origin: new THREE.Vector3()
    };

    // Active ranged ember-ice projectile (Pattern C)
    this.projectiles = [];
  }

  applyChill(duration = 3.2) {
    if (!this.isAlive()) return;
    this.chillTimer = Math.max(this.chillTimer, duration);
  }

  applyBurn(duration = 3.5, dps = 14) {
    if (!this.isAlive()) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnDps = dps;
  }

  isWindingUp() {
    return (
      this.state === 'windup_sweep' ||
      this.state === 'strike_sweep' ||
      this.state === 'windup_red_slam' ||
      this.state === 'charge_throw'
    );
  }

  _buildTitanModel() {
    const isExec = this.variant === 'executioner';
    const isValk = this.variant === 'valkyrie';
    this.visual.scale.setScalar(isExec ? 1.82 : isValk ? 1.88 : 2.15);

    this.armorMat = new THREE.MeshStandardMaterial({
      color: isValk ? 0xd0deee : isExec ? 0x2b1b1c : 0x242834,
      roughness: isValk ? 0.32 : 0.55,
      metalness: isValk ? 0.82 : 0.65
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: isValk ? 0x62e8ff : 0xff5418,
      emissive: new THREE.Color(isValk ? 0x22a8dd : 0xff4a10),
      emissiveIntensity: 1.5,
      roughness: 0.35
    });
    const frostMat = new THREE.MeshStandardMaterial({
      color: isExec ? 0xb8371c : 0x6ce5ff,
      emissive: new THREE.Color(isExec ? 0x771c0a : 0x2899cc),
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.4,
      flatShading: true
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: isValk ? 0xf0c96a : 0xc99646,
      roughness: 0.35,
      metalness: 0.8
    });

    // Torso
    this.torso = new THREE.Group();
    this.torso.position.y = 1.06;
    this.visual.add(this.torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.50), this.armorMat);
    chest.castShadow = true;
    this.torso.add(chest);

    // Volcanic Magma Core & Cracks across chest
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), magmaMat);
    core.position.set(0, 0.08, -0.22);
    this.torso.add(core);

    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.52), magmaMat);
    ribL.position.set(-0.18, -0.1, 0);
    ribL.rotation.z = 0.25;
    this.torso.add(ribL);

    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.52), magmaMat);
    ribR.position.set(0.18, -0.1, 0);
    ribR.rotation.z = -0.25;
    this.torso.add(ribR);

    // Jagged Mountain Frost Crystal Pauldrons
    const spikeGeo = new THREE.ConeGeometry(0.16, 0.45, 5);
    const pauldronL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), frostMat);
    pauldronL.position.set(-0.52, 0.34, 0);
    this.torso.add(pauldronL);
    const spikeL = new THREE.Mesh(spikeGeo, frostMat);
    spikeL.position.set(-0.6, 0.58, 0);
    spikeL.rotation.z = 0.42;
    this.torso.add(spikeL);

    const pauldronR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), frostMat);
    pauldronR.position.set(0.52, 0.34, 0);
    this.torso.add(pauldronR);
    const spikeR = new THREE.Mesh(spikeGeo, frostMat);
    spikeR.position.set(0.6, 0.58, 0);
    spikeR.rotation.z = -0.42;
    this.torso.add(spikeR);

    // Horned Crown Head (-Z forward)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), this.armorMat);
    head.position.y = 0.60;
    head.castShadow = true;
    this.torso.add(head);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb838 });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.05), eyeMat);
    eyeL.position.set(-0.08, 0.62, -0.15);
    this.torso.add(eyeL);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.05), eyeMat);
    eyeR.position.set(0.08, 0.62, -0.15);
    this.torso.add(eyeR);

    const crownL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 5), frostMat);
    crownL.position.set(-0.18, 0.84, -0.02);
    crownL.rotation.z = 0.32;
    this.torso.add(crownL);
    const crownR = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 5), isValk ? goldTrimMat : frostMat);
    crownR.position.set(0.18, 0.84, -0.02);
    crownR.rotation.z = -0.32;
    this.torso.add(crownR);

    // Glacier Valkyrie Radiant Articulated Frost Wings (+Z back)
    if (isValk) {
      this.wingsGroup = new THREE.Group();
      this.wingsGroup.position.set(0, 0.25, 0.24);
      this.torso.add(this.wingsGroup);
      for (const side of [-1, 1]) {
        const wingSide = new THREE.Group();
        for (let f = 0; f < 4; f++) {
          const feather = new THREE.Mesh(
            new THREE.BoxGeometry(0.07, 0.22 + f * 0.1, 0.95 + f * 0.22),
            f % 2 === 0 ? frostMat : goldTrimMat
          );
          feather.position.set(side * (0.28 + f * 0.24), 0.15 + f * 0.16, 0.2 + f * 0.08);
          feather.rotation.y = side * (0.65 + f * 0.14);
          feather.rotation.x = 0.28 + f * 0.1;
          wingSide.add(feather);
        }
        this.wingsGroup.add(wingSide);
      }
    }

    // Right Arm + Massive Volcanic Frost Warhammer/Greatsword
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.54, 0.28, 0);
    this.torso.add(this.rightArm);

    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), this.armorMat);
    rArmMesh.position.y = -0.24;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    const rGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.26, 0.25), frostMat);
    rGauntlet.position.y = -0.48;
    this.rightArm.add(rGauntlet);

    // Weapon Variants: Executioner Dual Molten Cleavers | Valkyrie Frost Spear | Titan Warhammer
    this.weaponHeadMat = new THREE.MeshStandardMaterial({
      color: isValk ? 0x9cefff : 0x3b4252,
      emissive: new THREE.Color(isValk ? 0x2bb8ff : 0xff5a18),
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.82
    });

    if (isExec) {
      const haftR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 8), goldTrimMat);
      haftR.position.set(0, -0.48, -0.36);
      haftR.rotation.x = Math.PI * 0.5;
      this.rightArm.add(haftR);
      const cleaverR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.86), this.weaponHeadMat);
      cleaverR.position.set(0, -0.48, -0.92);
      this.rightArm.add(cleaverR);
      const edgeR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.6, 0.14), magmaMat);
      edgeR.position.set(0, -0.52, -1.28);
      this.rightArm.add(edgeR);
    } else if (isValk) {
      const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.95, 8), goldTrimMat);
      spearShaft.position.set(0, -0.48, -0.68);
      spearShaft.rotation.x = Math.PI * 0.5;
      this.rightArm.add(spearShaft);
      const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 5), this.weaponHeadMat);
      spearTip.position.set(0, -0.48, -1.68);
      spearTip.rotation.x = -Math.PI * 0.5;
      this.rightArm.add(spearTip);
    } else {
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.65, 8), goldTrimMat);
      haft.position.set(0, -0.48, -0.58);
      haft.rotation.x = Math.PI * 0.5;
      this.rightArm.add(haft);
      const hammerCore = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.58), this.weaponHeadMat);
      hammerCore.position.set(0, -0.48, -1.28);
      hammerCore.castShadow = true;
      this.rightArm.add(hammerCore);
      const frostEdge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.64, 0.72), frostMat);
      frostEdge.position.set(0, -0.48, -1.34);
      this.rightArm.add(frostEdge);
    }

    // Telegraph glow orb at weapon head (Orange-gold for Sweep, RED for Unblockable)
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xffa833,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.48, -1.36);
    this.rightArm.add(this.telegraphOrb);

    // Left Arm + Charging Ember/Ice Orb (Pattern C)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.54, 0.28, 0);
    this.torso.add(this.leftArm);

    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), this.armorMat);
    lArmMesh.position.y = -0.24;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    const lGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.26, 0.25), frostMat);
    lGauntlet.position.y = -0.48;
    this.leftArm.add(lGauntlet);

    // Off-hand Dual Molten Cleaver for Ash-Forged Executioner
    if (isExec) {
      const haftL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 8), goldTrimMat);
      haftL.position.set(0, -0.48, -0.36);
      haftL.rotation.x = Math.PI * 0.5;
      this.leftArm.add(haftL);
      const cleaverL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.86), this.weaponHeadMat);
      cleaverL.position.set(0, -0.48, -0.92);
      this.leftArm.add(cleaverL);
      const edgeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.6, 0.14), magmaMat);
      edgeL.position.set(0, -0.52, -1.28);
      this.leftArm.add(edgeL);
    }

    this.chargeOrbMat = new THREE.MeshBasicMaterial({
      color: 0x76ecff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.chargeOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), this.chargeOrbMat);
    this.chargeOrb.position.set(0, -0.56, -0.24);
    this.leftArm.add(this.chargeOrb);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.22, 0.70, 0);
    this.visual.add(this.leftLeg);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.26), this.armorMat);
    lLegMesh.position.y = -0.34;
    lLegMesh.castShadow = true;
    this.leftLeg.add(lLegMesh);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.22, 0.70, 0);
    this.visual.add(this.rightLeg);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.26), this.armorMat);
    rLegMesh.position.y = -0.34;
    rLegMesh.castShadow = true;
    this.rightLeg.add(rLegMesh);

    // Pattern B: Ground RED Unblockable Warning Ring (in world space under Titan)
    this.redWarningMat = new THREE.MeshBasicMaterial({
      color: 0xff1e1e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.redWarningRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 5.2, 36), this.redWarningMat);
    this.redWarningRing.rotation.x = -Math.PI / 2;
    this.redWarningRing.position.y = 0.08;
    this.root.add(this.redWarningRing);

    // Pattern B: Active expanding shockwave ring in world space
    this.waveMeshMat = new THREE.MeshBasicMaterial({
      color: 0xff3b22,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.waveMesh = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.1, 36), this.waveMeshMat);
    this.waveMesh.rotation.x = -Math.PI / 2;
    this.waveMesh.visible = false;
    this.scene.add(this.waveMesh);
  }

  get position() {
    return this.root.position;
  }

  _buildRim() {
    this.rim = createRim([
      { parent: this.torso, w: 0.84, h: 0.84, d: 0.5 },
      { parent: this.torso, w: 0.32, h: 0.34, d: 0.32, y: 0.6 },
      { parent: this.leftLeg, w: 0.24, h: 0.68, d: 0.26, y: -0.34 },
      { parent: this.rightLeg, w: 0.24, h: 0.68, d: 0.26, y: -0.34 }
    ]);
  }

  isExecutable() {
    return this.state === 'stunned' && this.hp > 0;
  }

  /**
   * Stun finisher: massive damage (doubled by the stagger-punish crit), then the stun is consumed.
   */
  takeFinisher(attackerPos, audio, damage = 150) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };
    const res = this.takeHit({ attackerPos, damage, stagger: 0, knockback: 0, isHeavy: true, audio });
    if (this.isAlive()) {
      this.stun = 0;
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 1.1;
      this.attackCooldown = 1.3;
      this.weaponHeadMat.emissiveIntensity = 0.45;
    }
    return res;
  }

  isAlive() {
    return this.hp > 0 && this.state !== 'dead';
  }

  takeHit({
    attackerPos,
    damage,
    stagger,
    knockback = 0.6,
    isHeavy = false,
    isRangedAxe = false,
    isRunic = false,
    audio
  }) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };

    // Dynamic hit-flash rim glow
    this.rim.flash(this, isRangedAxe || isRunic ? 0x7defff : isHeavy ? 0xffb347 : 0xff6a2b);

    // Pattern C Interrupt Mechanic: Throwing Axe or Runic Slam interrupts Charged Ember/Ice Throw!
    let interrupted = false;
    if (this.state === 'charge_throw' && (isRangedAxe || isRunic)) {
      interrupted = true;
      this.chargeOrbMat.opacity = 0;
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 0.85;
      this.stun += 55;
      audio.playBossInterrupt();
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 22, 'frost', 9);
      this.vfx.spawnRing(this.root.position, { color: 0x76ecff, startScale: 0.7, endScale: 4.8, duration: 0.36, yOffset: 1.8 });
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.8, 0)), 'INTERRUPTED! +STAGGER', 'callout-interrupt', 1.0);
    }

    const isCrit = this.state === 'stunned';
    const finalDmg = Math.round(damage * (isCrit ? 2.0 : 1.0));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hitFlashTimer = 0.14;

    if (this.state !== 'stunned') {
      this.stun = Math.min(this.maxStun, this.stun + stagger);
    }

    // Light pushback (Boss resists heavy displacement)
    const kx = this.root.position.x - attackerPos.x;
    const kz = this.root.position.z - attackerPos.z;
    const kLen = Math.hypot(kx, kz) || 1;
    this.root.position.x += (kx / kLen) * knockback * 0.14;
    this.root.position.z += (kz / kLen) * knockback * 0.14;

    audio.playHit(isHeavy || isCrit);
    this.vfx.spawnBurst(
      this.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
      isHeavy || isCrit ? 16 : 9,
      isCrit ? 'gold' : 'orange',
      isHeavy ? 7.5 : 5.5
    );
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 3.3, 0)),
      isCrit ? `CRIT! ${finalDmg}` : `${finalDmg}`,
      isCrit ? 'callout-crit' : isHeavy ? 'callout-heavy' : 'callout-dmg'
    );

    if (this.hp <= 0) {
      this._die(audio);
      return { outcome: 'killed', damageApplied: finalDmg, interrupted };
    }

    if (this.state !== 'stunned' && this.stun >= this.maxStun) {
      this._enterStun(audio);
    }

    return { outcome: interrupted ? 'interrupted' : 'hit', damageApplied: finalDmg, interrupted };
  }

  applyParryStun(audio) {
    if (!this.isAlive()) return;
    // Parrying Pattern A Heavy Sweep deals heavy stagger damage to Boss!
    this.stun = Math.min(this.maxStun, this.stun + 50);
    this.telegraphMat.opacity = 0;
    this.weaponHeadMat.emissiveIntensity = 0.45;
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 3.6, 0)),
      'TITAN STAGGERED!',
      'callout-parry'
    );

    if (this.stun >= this.maxStun) {
      this._enterStun(audio);
    } else {
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 0.72;
    }
  }

  _enterStun(audio) {
    this.state = 'stunned';
    this.stateTimer = 0;
    this.stateDuration = 3.5;
    this.telegraphMat.opacity = 0;
    this.redWarningMat.opacity = 0;
    this.chargeOrbMat.opacity = 0;
    this.weaponHeadMat.emissiveIntensity = 0.35;
    audio?.playBossStagger?.();
    this.vfx.spawnRing(this.root.position, { color: 0xffdf5e, startScale: 0.8, endScale: 4.5, duration: 0.4 });
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.9, 0)), 'STUNNED · 2x CRIT!', 'callout-crit', 1.15);
  }

  _die(audio) {
    this.state = 'dead';
    this.deathTimer = 0;
    this.rim.set(0);
    this.lockGlow = false;
    this.telegraphMat.opacity = 0;
    this.redWarningMat.opacity = 0;
    this.chargeOrbMat.opacity = 0;
    this.shockwave.active = false;
    this.waveMesh.visible = false;
    this._clearProjectiles();

    audio.playBossVictory();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 36, 'gold', 11);
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 28, 'frost', 10);
    this.vfx.spawnRing(this.root.position, { color: 0xffe27a, startScale: 0.8, endScale: 7.5, duration: 0.7 });
  }

  _clearProjectiles() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
  }

  _spawnBossProjectile(playerPos, angleOffset = 0) {
    const startPos = this.root.position.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * 1.4, 2.35, -Math.cos(this.yaw) * 1.4));
    const target = new THREE.Vector3(playerPos.x, 1.25, playerPos.z);
    const dir = target.sub(startPos).normalize();
    if (angleOffset !== 0) {
      const cos = Math.cos(angleOffset);
      const sin = Math.sin(angleOffset);
      const nx = dir.x * cos - dir.z * sin;
      const nz = dir.x * sin + dir.z * cos;
      dir.x = nx;
      dir.z = nz;
    }
    const speed = this.variant === 'valkyrie' ? 22.0 : 19.5;
    const vel = dir.multiplyScalar(speed);

    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 1),
      new THREE.MeshBasicMaterial({ color: this.variant === 'valkyrie' ? 0x8cf4ff : 0xff7029 })
    );
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.54, 0),
      new THREE.MeshBasicMaterial({ color: this.variant === 'executioner' ? 0xff4411 : 0x76ecff, wireframe: true })
    );
    group.add(core);
    group.add(shell);
    group.position.copy(startPos);
    this.scene.add(group);

    this.projectiles.push({
      mesh: group,
      pos: startPos,
      vel,
      life: 0,
      maxLife: 2.4
    });
  }

  update(dt, player, _allEnemies, callbacks) {
    this._updateShockwave(dt, player, callbacks);
    this._updateProjectiles(dt, player, callbacks);

    if (this.state === 'dead') {
      this.deathTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.46, dt * 3.8);
      this.visual.position.y = Math.max(-0.85, this.visual.position.y - dt * 0.85);
      return;
    }

    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer += dt;
      if (Math.random() < 0.45) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 1, 'orange', 2.8, -3);
      }
      if (this.burnTickTimer >= 0.5) {
        this.burnTickTimer -= 0.5;
        const burnDmg = Math.max(3, Math.round(this.burnDps * 0.5));
        this.hp = Math.max(0, this.hp - burnDmg);
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.2, 0)), `🔥${burnDmg}`, 'callout-dmg', 0.55);
        if (this.hp <= 0) {
          this._die(callbacks?.audio);
          callbacks?.onBurnKill?.(this);
          return;
        }
      }
    }

    const effDt = this.chillTimer > 0 ? dt * 0.65 : dt;
    if (this.attackCooldown > 0) this.attackCooldown -= effDt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;

    this.rim.update(dt, this);
    if (this.hitFlashTimer > 0) {
      this.armorMat.emissive.setHex(0xff7b3b);
      this.armorMat.emissiveIntensity = 0.55;
    } else if (this.chillTimer > 0) {
      this.armorMat.emissive.setHex(0x45c8ff);
      this.armorMat.emissiveIntensity = 0.42;
    } else if (this.burnTimer > 0) {
      this.armorMat.emissive.setHex(0xff4a10);
      this.armorMat.emissiveIntensity = 0.35;
    } else {
      this.armorMat.emissive.setHex(0x000000);
      this.armorMat.emissiveIntensity = 0;
    }

    const toPlayerX = player.position.x - this.root.position.x;
    const toPlayerZ = player.position.z - this.root.position.z;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerZ) || 0.001;
    const targetYaw = Math.atan2(-toPlayerX, -toPlayerZ);

    let moving = false;

    if (this.state === 'stunned') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.stun = 0;
        this.state = 'chase';
        this.attackCooldown = 1.0;
      }
    } else if (this.state === 'stagger') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'chase';
        this.attackCooldown = 0.8;
      }
    } else if (this.state === 'windup_sweep') {
      // Pattern A: Orange-Gold Heavy Sweep (Parryable)
      this.stateTimer += effDt;
      if (this.stateTimer < this.stateDuration * 0.6) {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 6);
      }
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      this.telegraphMat.color.setHex(0xffb838);
      this.telegraphMat.opacity = 0.9 * (0.4 + 0.6 * Math.sin(p * 22));
      this.telegraphOrb.scale.setScalar(0.9 + p * 0.9);
      this.weaponHeadMat.emissive.setHex(0xffa629);
      this.weaponHeadMat.emissiveIntensity = 1.6 + p * 1.4;

      if (this.stateTimer >= this.stateDuration) {
        this.state = 'strike_sweep';
        this.stateTimer = 0;
        this.stateDuration = 0.36;
        this.attackFired = false;
      }
    } else if (this.state === 'strike_sweep') {
      this.stateTimer += dt;
      const rushSpd = this.variant === 'valkyrie' ? 12.5 : this.variant === 'executioner' ? 9.2 : 4.5;
      if (this.stateTimer < 0.18) {
        this.root.position.x += -Math.sin(this.yaw) * rushSpd * dt;
        this.root.position.z += -Math.cos(this.yaw) * rushSpd * dt;
      }
      if (!this.attackFired && this.stateTimer >= 0.11) {
        this.attackFired = true;
        this.telegraphMat.opacity = 0;
        this.weaponHeadMat.emissive.setHex(this.variant === 'valkyrie' ? 0x2bb8ff : 0xff5a18);
        this.weaponHeadMat.emissiveIntensity = 0.45;
        callbacks?.audio?.playSwing?.(3, true);

        if (distToPlayer <= 4.7 && player.isAlive()) {
          const fwdX = -Math.sin(this.yaw);
          const fwdZ = -Math.cos(this.yaw);
          const dot = (toPlayerX / distToPlayer) * fwdX + (toPlayerZ / distToPlayer) * fwdZ;
          if (dot > -0.15 || distToPlayer < 2.2) {
            const dmg = Math.round((this.variant === 'executioner' ? 18 : 22) * this.dmgMult);
            const res = player.receiveAttack(this.root.position, dmg, true, callbacks, false);
            if (res === 'parried') {
              this._comboFollowup = false;
              this.applyParryStun(callbacks?.audio);
              return;
            }
          }
        }
      }
      if (this.stateTimer >= this.stateDuration) {
        // Executioner chains a rapid 2nd dual-cleaver swing!
        if (this.variant === 'executioner' && this._comboFollowup) {
          this._comboFollowup = false;
          this.state = 'windup_sweep';
          this.stateTimer = 0;
          this.stateDuration = 0.46;
        } else {
          this.state = 'chase';
          this.attackCooldown = this.variant === 'valkyrie' ? 0.95 : this.variant === 'executioner' ? 1.0 : 1.25;
        }
      }
    } else if (this.state === 'windup_red_slam') {
      // Pattern B: RED Unblockable Slam / Valkyrie Aerial Sky-Dive (Must Dodge!)
      this.stateTimer += effDt;
      if (this.stateTimer < this.stateDuration * 0.5) {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 6);
        if (this.variant === 'valkyrie') {
          // Valkyrie glides closer overhead during first half of leap!
          this.root.position.x += (toPlayerX / distToPlayer) * 7.5 * dt;
          this.root.position.z += (toPlayerZ / distToPlayer) * 7.5 * dt;
        }
      }
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      this.telegraphMat.color.setHex(0xff1e1e);
      this.telegraphMat.opacity = 0.95;
      this.telegraphOrb.scale.setScalar(1.0 + p * 1.15);
      this.weaponHeadMat.emissive.setHex(0xff1e1e);
      this.weaponHeadMat.emissiveIntensity = 2.0 + Math.sin(p * 28) * 1.2;
      this.redWarningMat.opacity = 0.25 + 0.45 * p;
      this.redWarningRing.scale.setScalar(0.35 + p * 0.65);

      if (this.stateTimer >= this.stateDuration) {
        this.state = 'shockwave_slam';
        this.stateTimer = 0;
        this.stateDuration = 0.48;
        this.attackFired = false;
      }
    } else if (this.state === 'shockwave_slam') {
      this.stateTimer += dt;
      if (!this.attackFired && this.stateTimer >= 0.08) {
        this.attackFired = true;
        this.telegraphMat.opacity = 0;
        this.redWarningMat.opacity = 0;
        this.weaponHeadMat.emissive.setHex(0xff5a18);
        this.weaponHeadMat.emissiveIntensity = 0.45;

        const slamPos = this.root.position.clone();
        slamPos.y = 0.06;
        this.shockwave.active = true;
        this.shockwave.timer = 0;
        this.shockwave.hitPlayer = false;
        this.shockwave.origin.copy(slamPos);
        this.waveMesh.position.copy(slamPos);
        this.waveMesh.visible = true;

        callbacks?.audio?.playHeavySlam?.();
        callbacks?.onBossSlam?.();
        this.vfx.spawnBurst(slamPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 24, 'crimson', 9.5, 16);
        this.vfx.spawnBurst(slamPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 14, 'frost', 8.5, 14);
      }
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'chase';
        this.attackCooldown = 1.45;
      }
    } else if (this.state === 'charge_throw') {
      // Pattern C: Charged Ember/Ice Throw (Interruptible by Axe Throw or Runic Slam)
      this.stateTimer += dt;
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 6);
      const p = Math.min(1, this.stateTimer / this.stateDuration);

      this.chargeOrbMat.opacity = 0.92;
      this.chargeOrbMat.color.setHex(Math.floor(p * 10) % 2 === 0 ? 0x76ecff : 0xff7b29);
      this.chargeOrb.scale.setScalar(0.5 + p * 1.45);
      this.chargeOrb.rotation.y += dt * 8;

      if (this.stateTimer >= this.stateDuration) {
        this.chargeOrbMat.opacity = 0;
        if (this.variant === 'valkyrie') {
          // 3-way frost crystal volley!
          this._spawnBossProjectile(player.position, -0.22);
          this._spawnBossProjectile(player.position, 0);
          this._spawnBossProjectile(player.position, 0.22);
        } else {
          this._spawnBossProjectile(player.position, 0);
        }
        callbacks?.audio?.playBossProjectile?.();
        this.state = 'chase';
        this.attackCooldown = this.variant === 'valkyrie' ? 1.15 : 1.4;
      }
    } else {
      // Chase & Pattern Selection
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 6.5);

      if (distToPlayer > 3.8) {
        moving = true;
        this.root.position.x += (toPlayerX / distToPlayer) * this.moveSpeed * dt;
        this.root.position.z += (toPlayerZ / distToPlayer) * this.moveSpeed * dt;
      }

      if (this.attackCooldown <= 0 && player.isAlive()) {
        // Rotate deliberately through all 3 signature Boss patterns based on range
        const choice = this.patternIndex % 3;
        this.patternIndex++;

        if (choice === 2 && distToPlayer > 4.2) {
          this.state = 'charge_throw';
          this.stateTimer = 0;
          this.stateDuration = 1.62;
          if (!this.shownChargeTip) {
            this.shownChargeTip = true;
            this.vfx.spawnCallout(
              this.root.position.clone().add(new THREE.Vector3(0, 3.8, 0)),
              'CHARGING! THROW AXE TO INTERRUPT!',
              'callout-break',
              1.4
            );
          }
        } else if (choice === 1 || (distToPlayer <= 4.8 && choice === 2)) {
          this.state = 'windup_red_slam';
          this.stateTimer = 0;
          this.stateDuration = 1.18;
          callbacks?.audio?.playBossRedWarning?.();
          this.vfx.spawnCallout(
            this.root.position.clone().add(new THREE.Vector3(0, 3.8, 0)),
            'UNBLOCKABLE! DODGE!',
            'callout-unblockable',
            1.15
          );
        } else if (distToPlayer <= (this.variant === 'valkyrie' ? 8.2 : this.variant === 'executioner' ? 7.2 : 5.2)) {
          this.state = 'windup_sweep';
          this.stateTimer = 0;
          this.stateDuration = this.variant === 'executioner' ? 0.66 : this.variant === 'valkyrie' ? 0.72 : 0.88;
          this._comboFollowup = this.variant === 'executioner';
        } else {
          // Far away on sweep turn -> fire Charged Ember/Ice Throw
          this.state = 'charge_throw';
          this.stateTimer = 0;
          this.stateDuration = 1.62;
        }
      }
    }

    // Body spacing from player
    if (distToPlayer < this.radius + 0.65) {
      const push = (this.radius + 0.65 - distToPlayer) * 6 * dt;
      this.root.position.x -= (toPlayerX / distToPlayer) * push;
      this.root.position.z -= (toPlayerZ / distToPlayer) * push;
    }

    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ARENA_RADIUS - 0.8) {
      const s = (ARENA_RADIUS - 0.8) / r;
      this.root.position.x *= s;
      this.root.position.z *= s;
    }

    this.root.rotation.y = this.yaw;
    this._animate(dt, moving);
  }

  _updateShockwave(dt, player, callbacks) {
    if (!this.shockwave.active) return;
    this.shockwave.timer += dt;
    const p = this.shockwave.timer / this.shockwave.duration;
    if (p >= 1) {
      this.shockwave.active = false;
      this.waveMesh.visible = false;
      return;
    }

    const radius = THREE.MathUtils.lerp(0.8, this.shockwave.maxRadius, p);
    this.waveMesh.scale.setScalar(radius);
    this.waveMeshMat.opacity = 0.9 * (1 - p);

    if (!this.shockwave.hitPlayer && player.isAlive()) {
      const d = player.position.distanceTo(this.shockwave.origin);
      if (Math.abs(d - radius) < 1.05 || (p < 0.25 && d < 2.2)) {
        const res = player.receiveAttack(this.shockwave.origin, Math.round(28 * this.dmgMult), true, callbacks, true);
        if (res === 'hit') {
          this.shockwave.hitPlayer = true;
        }
      }
    }
  }

  _updateProjectiles(dt, player, callbacks) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life += dt;
      proj.pos.addScaledVector(proj.vel, dt);
      proj.mesh.position.copy(proj.pos);
      proj.mesh.rotation.x += 10 * dt;
      proj.mesh.rotation.y += 12 * dt;

      if (Math.random() < 0.65) {
        this.vfx.spawnBurst(proj.pos, 1, Math.random() < 0.5 ? 'frost' : 'orange', 2.2, 2);
      }

      const dx = player.position.x - proj.pos.x;
      const dz = player.position.z - proj.pos.z;
      if (dx * dx + dz * dz < 1.15 * 1.15 && player.isAlive()) {
        const res = player.receiveAttack(proj.pos, Math.round(22 * this.dmgMult), true, callbacks, false);
        if (res !== 'dodged') {
          this.vfx.spawnBurst(proj.pos, 14, res === 'parried' ? 'gold' : 'frost', 7);
          this.scene.remove(proj.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      const r = Math.hypot(proj.pos.x, proj.pos.z);
      if (proj.life >= proj.maxLife || r > ARENA_RADIUS + 2 || proj.pos.y < 0.1) {
        this.vfx.spawnBurst(proj.pos, 8, 'orange', 4.5);
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _animate(dt, moving) {
    const k = Math.min(1, dt * 12);
    let rArmX = 0.28;
    let rArmZ = -0.14;
    let lArmX = 0.24;
    let lArmZ = 0.14;
    let torsoX = 0;
    let torsoY = 0;
    let visualY = 0;

    if (this.state === 'windup_sweep') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoY = -0.85 * p;
      rArmX = 1.45 * p;
      rArmZ = 0.85 * p;
    } else if (this.state === 'strike_sweep') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoY = THREE.MathUtils.lerp(-0.85, 0.95, Math.min(1, p * 2.1));
      rArmX = 1.3;
      rArmZ = THREE.MathUtils.lerp(0.85, -1.25, Math.min(1, p * 2.1));
    } else if (this.state === 'windup_red_slam') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoX = 0.28 * p;
      rArmX = 2.5 * p;
      lArmX = 2.2 * p;
      if (this.variant === 'valkyrie') {
        visualY = Math.sin(p * Math.PI * 0.85) * 2.1;
      }
    } else if (this.state === 'shockwave_slam') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoX = THREE.MathUtils.lerp(0.28, -0.46, Math.min(1, p * 2.5));
      rArmX = THREE.MathUtils.lerp(2.5, -0.65, Math.min(1, p * 2.8));
      lArmX = THREE.MathUtils.lerp(2.2, -0.4, Math.min(1, p * 2.8));
    } else if (this.state === 'charge_throw') {
      torsoY = 0.32;
      lArmX = 1.48;
      rArmX = -0.25;
    } else if (this.state === 'stunned') {
      this.walkPhase += dt * 5;
      visualY = -0.58;
      torsoX = -0.45;
      torsoY = Math.sin(this.walkPhase) * 0.12;
      rArmX = -0.25;
      lArmX = 0.35;
    } else if (this.state === 'stagger') {
      torsoX = 0.34;
      rArmX = -0.35;
    }

    if (moving) {
      this.walkPhase += dt * 5.6;
      const legS = Math.sin(this.walkPhase) * 0.5;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, legS, k);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -legS, k);
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, k);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, k);
    }

    if (this.wingsGroup) {
      const flap = this.state === 'windup_red_slam' || this.state === 'charge_throw' ? 1.25 : 1 + Math.sin(this.walkPhase * 0.8) * 0.08;
      this.wingsGroup.scale.set(flap, flap, 1);
    }

    this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, visualY, k);
    this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, torsoX, k);
    this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, torsoY, k);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, k);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, k);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, k);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lArmZ, k);
  }

  updateHudProjection() {
    // Boss uses top-center Boss HUD rather than floating bar
  }

  destroy() {
    this._clearProjectiles();
    this.scene.remove(this.waveMesh);
    this.scene.remove(this.root);
  }
}

