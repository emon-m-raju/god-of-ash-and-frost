import * as THREE from 'three';
import { ARENA_RADIUS } from './environment.js';
import { BossTitan } from './boss.js';
import { VoidKingBoss } from './voidking.js';
import { createRim } from './rim.js';

const _proj = new THREE.Vector3();

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

class Enemy {
  constructor(scene, vfx, overlayEl, type, spawnPos, waveNum, diff = { hp: 1, dmg: 1 }) {
    this.scene = scene;
    this.vfx = vfx;
    this.overlayEl = overlayEl;
    this.type = type; // 'raider' | 'brute' | 'acolyte' | 'dummy'

    const waveScale = 1 + (waveNum - 1) * 0.12;
    this.isBrute = type === 'brute';
    this.isAcolyte = type === 'acolyte';
    this.isTrainingDummy = type === 'dummy';
    this.dummyAttackEnabled = false;
    this._regenTimer = 0;

    const baseHp = this.isTrainingDummy ? 500 : this.isBrute ? 145 : this.isAcolyte ? 56 : 68;
    this.maxHp = Math.round(baseHp * (this.isTrainingDummy ? 1 : waveScale * (diff.hp || 1)));
    this.hp = this.maxHp;
    this.maxStun = this.isTrainingDummy ? 65 : this.isBrute ? 85 : this.isAcolyte ? 42 : 50;
    this.stun = 0;

    this.moveSpeed = this.isTrainingDummy ? 2.9 : this.isBrute ? 2.85 : this.isAcolyte ? 3.55 : 4.15;
    this.attackRange = this.isBrute ? 2.75 : this.isAcolyte ? 13.5 : 2.35;
    const baseDmg = this.isTrainingDummy ? 10 : this.isBrute ? 22 : this.isAcolyte ? 15 : 13;
    this.attackDamage = Math.round(baseDmg * (1 + (waveNum - 1) * 0.06) * (diff.dmg || 1));
    this.radius = this.isBrute ? 0.92 : this.isTrainingDummy ? 0.72 : this.isAcolyte ? 0.58 : 0.62;

    this.root = new THREE.Group();
    this.root.position.copy(spawnPos);
    this.yaw = Math.atan2(-spawnPos.x, -spawnPos.z);
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this._buildModel();
    this._createHudElement();

    this.state = 'chase'; // chase | telegraph | attack | recover | stagger | stunned | dead
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.attackFired = false;
    this.attackCooldown = 0.6 + Math.random() * 0.6;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeTimer = 1.2 + Math.random() * 1.4;
    this.walkPhase = Math.random() * Math.PI * 2;

    this.guardActive = this.isBrute;
    this.guardBreakTimer = 0;
    this.hitFlashTimer = 0;
    this.chillTimer = 0;
    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDps = 12;
    this.deathTimer = 0;
    this.removed = false;
    this.hasShownDamage = this.isTrainingDummy;

    // Phase 3: lock-on / execute / rim-glow data
    this.chestY = this.isBrute ? 1.45 : 1.12;
    this.promptY = this.isBrute ? 3.7 : 3.1;
    this.rimFlash = 0;
    this.rimClock = Math.random() * 6;
    this.lockGlow = false;
    this._buildRim();
  }

  _buildRim() {
    const chestW = this.isBrute ? 0.78 : 0.58;
    const chestD = this.isBrute ? 0.46 : 0.34;
    this.rim = createRim([
      { parent: this.torso, w: chestW, h: 0.74, d: chestD },
      { parent: this.torso, w: 0.28, h: 0.3, d: 0.28, y: 0.54 },
      { parent: this.leftLeg, w: 0.19, h: 0.66, d: 0.2, y: -0.33 },
      { parent: this.rightLeg, w: 0.19, h: 0.66, d: 0.2, y: -0.33 }
    ]);
  }

  applyChill(duration = 3.8) {
    if (!this.isAlive()) return;
    this.chillTimer = Math.max(this.chillTimer, duration);
  }

  applyBurn(duration = 3.5, dps = 12) {
    if (!this.isAlive()) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnDps = dps;
  }

  isWindingUp() {
    return this.state === 'telegraph' || this.state === 'attack';
  }

  isExecutable() {
    return this.state === 'stunned' && this.hp > 0;
  }

  /** Brutal stun finisher: always lethal against regular enemies, reforges Training Dummy! */
  takeFinisher(_attackerPos, audio) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };
    if (this.isTrainingDummy) {
      const dmg = 180;
      this.hp = this.maxHp;
      this.stun = 0;
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 0.65;
      this.hitFlashTimer = 0.25;
      audio?.playHit?.(true);
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 22, 'gold', 8);
      this.vfx.spawnCallout(
        this.root.position.clone().add(new THREE.Vector3(0, 2.6, 0)),
        'EXECUTED! REFORGED',
        'callout-crit',
        1.1
      );
      this._syncHudBars();
      return { outcome: 'hit', damageApplied: dmg };
    }
    const dmg = this.hp;
    this.hp = 0;
    this.hasShownDamage = true;
    this.hitFlashTimer = 0.2;
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 2.6, 0)),
      'EXECUTED!',
      'callout-crit',
      1.0
    );
    this._die(audio);
    return { outcome: 'killed', damageApplied: dmg };
  }

  _buildModel() {
    const s = this.isBrute ? 1.32 : this.isTrainingDummy ? 1.18 : 1.0;
    this.visual.scale.setScalar(s);

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: this.isTrainingDummy ? 0x5c4a32 : this.isBrute ? 0x2b2832 : this.isAcolyte ? 0x243044 : 0x323742,
      roughness: 0.6,
      metalness: 0.55
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: this.isTrainingDummy ? 0xd9a441 : this.isBrute ? 0xa36d35 : this.isAcolyte ? 0x7b253a : 0x69422e,
      roughness: 0.45,
      metalness: 0.72
    });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: this.isTrainingDummy ? 0xffe484 : this.isAcolyte ? 0x76ecff : 0xff6b21
    });

    // Torso
    this.torso = new THREE.Group();
    this.torso.position.y = 1.04;
    this.visual.add(this.torso);

    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(this.isBrute ? 0.78 : 0.58, 0.74, this.isBrute ? 0.46 : 0.34),
      this.bodyMat
    );
    chest.castShadow = true;
    this.torso.add(chest);

    const chestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(this.isBrute ? 0.82 : 0.60, 0.22, this.isBrute ? 0.49 : 0.37),
      trimMat
    );
    chestPlate.position.y = 0.16;
    this.torso.add(chestPlate);

    // Head + Helmet
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.28), this.bodyMat);
    head.position.y = 0.54;
    head.castShadow = true;
    this.torso.add(head);

    // Glowing eyes (-Z is front)
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.05), eyeMat);
    eyeL.position.set(-0.07, 0.56, -0.13);
    this.torso.add(eyeL);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.05), eyeMat);
    eyeR.position.set(0.07, 0.56, -0.13);
    this.torso.add(eyeR);

    // Horns / Crest
    const hornGeo = new THREE.ConeGeometry(0.05, 0.26, 5);
    const hornL = new THREE.Mesh(hornGeo, trimMat);
    hornL.position.set(-0.17, 0.7, 0);
    hornL.rotation.z = 0.4;
    this.torso.add(hornL);
    const hornR = new THREE.Mesh(hornGeo, trimMat);
    hornR.position.set(0.17, 0.7, 0);
    hornR.rotation.z = -0.4;
    this.torso.add(hornR);

    // Right Arm & Weapon (with emissive telegraph blade!)
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(this.isBrute ? 0.48 : 0.38, 0.24, 0);
    this.torso.add(this.rightArm);

    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), this.bodyMat);
    rArmMesh.position.y = -0.22;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.05, 6), trimMat);
    haft.position.set(0, -0.45, -0.32);
    haft.rotation.x = Math.PI * 0.5;
    this.rightArm.add(haft);

    this.weaponMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      emissive: new THREE.Color(0xff4e16),
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.8
    });
    if (this.isAcolyte) {
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.036, 1.48, 6),
        trimMat
      );
      staff.position.set(0, -0.32, -0.52);
      staff.rotation.x = Math.PI * 0.35;
      this.rightArm.add(staff);

      const blade = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        this.weaponMat
      );
      blade.position.set(0, -0.05, -1.02);
      blade.castShadow = true;
      this.rightArm.add(blade);
    } else {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, this.isBrute ? 0.44 : 0.36, 0.42),
        this.weaponMat
      );
      blade.position.set(0, -0.44, -0.78);
      blade.castShadow = true;
      this.rightArm.add(blade);
    }

    // Bright orange-red telegraph halo at weapon tip
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.44, -0.84);
    this.rightArm.add(this.telegraphOrb);

    // Left Arm (+ Massive Tower Shield for Brute)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(this.isBrute ? -0.48 : -0.38, 0.24, 0);
    this.torso.add(this.leftArm);

    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), this.bodyMat);
    lArmMesh.position.y = -0.22;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    if (this.isBrute) {
      this.towerShield = new THREE.Group();
      this.towerShield.position.set(-0.08, -0.24, -0.32);
      this.leftArm.add(this.towerShield);

      const shieldBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 1.06, 0.10),
        new THREE.MeshStandardMaterial({ color: 0x3b353e, roughness: 0.45, metalness: 0.75 })
      );
      shieldBody.castShadow = true;
      this.towerShield.add(shieldBody);

      const shieldRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.80, 1.12, 0.06),
        trimMat
      );
      shieldRim.position.z = 0.03;
      this.towerShield.add(shieldRim);

      this.guardGlowMat = new THREE.MeshBasicMaterial({
        color: 0xffaa38,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide
      });
      const guardTrim = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.96), this.guardGlowMat);
      guardTrim.position.z = -0.06;
      this.towerShield.add(guardTrim);
    }

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.16, 0.68, 0);
    this.visual.add(this.leftLeg);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.66, 0.20), this.bodyMat);
    lLegMesh.position.y = -0.33;
    lLegMesh.castShadow = true;
    this.leftLeg.add(lLegMesh);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.16, 0.68, 0);
    this.visual.add(this.rightLeg);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.66, 0.20), this.bodyMat);
    rLegMesh.position.y = -0.33;
    rLegMesh.castShadow = true;
    this.rightLeg.add(rLegMesh);

    // Ground danger telegraph ring (especially visible for Brute heavy slam)
    this.groundDangerMat = new THREE.MeshBasicMaterial({
      color: 0xff451a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.groundDangerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, this.isBrute ? 1.85 : 1.15, 24),
      this.groundDangerMat
    );
    this.groundDangerRing.rotation.x = -Math.PI / 2;
    this.groundDangerRing.position.y = 0.07;
    this.root.add(this.groundDangerRing);
  }

  _createHudElement() {
    this.hudEl = document.createElement('div');
    this.hudEl.className = `enemy-hud ${this.isBrute ? 'brute' : ''} hidden`;

    this.hudLabel = document.createElement('div');
    this.hudLabel.className = 'enemy-hud-label';
    this.hudEl.appendChild(this.hudLabel);

    const hpTrack = document.createElement('div');
    hpTrack.className = 'enemy-hp-track';
    this.hpFill = document.createElement('div');
    this.hpFill.className = 'enemy-hp-fill';
    hpTrack.appendChild(this.hpFill);
    this.hudEl.appendChild(hpTrack);

    const stunTrack = document.createElement('div');
    stunTrack.className = 'enemy-stun-track';
    this.stunFill = document.createElement('div');
    this.stunFill.className = 'enemy-stun-fill';
    stunTrack.appendChild(this.stunFill);
    this.hudEl.appendChild(stunTrack);

    this.overlayEl.appendChild(this.hudEl);
    this._syncHudBars();
  }

  _syncHudBars() {
    const hpPct = Math.max(0, (this.hp / this.maxHp) * 100);
    const stunPct = Math.max(0, Math.min(100, (this.stun / this.maxStun) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.stunFill.style.width = `${stunPct}%`;

    this.hudEl.classList.toggle('stunned', this.state === 'stunned');
    if (this.state === 'stunned') {
      this.hudLabel.innerHTML = `<span class="enemy-guard-tag">STUNNED</span>`;
    } else if (this.isTrainingDummy) {
      this.hudLabel.textContent = this.dummyAttackEnabled ? 'DUMMY · SPARRING' : 'WARRIOR DUMMY';
    } else if (this.isBrute && this.guardActive) {
      this.hudLabel.innerHTML = `BRUTE <span class="enemy-guard-tag">SHIELD</span>`;
    } else {
      this.hudLabel.textContent = this.isBrute ? 'BRUTE' : this.isAcolyte ? 'ACOLYTE' : 'RAIDER';
    }
  }

  get position() {
    return this.root.position;
  }

  isAlive() {
    return this.hp > 0 && this.state !== 'dead';
  }

  /**
   * Resolves player melee/axe hit against this enemy.
   * Returns { outcome: 'blocked'|'guard_broken'|'hit'|'killed', damageApplied }
   */
  takeHit({ attackerPos, damage, stagger, breaksGuard = false, knockback = 1.6, isHeavy = false, isRangedAxe = false, isRunic = false, audio }) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0 };

    // Dynamic hit-flash rim glow (frost for axe/runic, gold for heavy, ember-orange for light)
    this.rim.flash(this, isRangedAxe || isRunic ? 0x7defff : isHeavy ? 0xffb347 : 0xff6a2b);

    this.hasShownDamage = true;

    // Check Brute frontal Tower Shield guard
    if (this.isBrute && this.guardActive && this.state !== 'stunned') {
      const toAtkX = attackerPos.x - this.root.position.x;
      const toAtkZ = attackerPos.z - this.root.position.z;
      const dist = Math.hypot(toAtkX, toAtkZ) || 1;
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const frontalDot = (toAtkX / dist) * fwdX + (toAtkZ / dist) * fwdZ;

      if (frontalDot > 0.15) {
        if (breaksGuard) {
          // GUARD BREAK!
          this.guardActive = false;
          this.guardBreakTimer = 4.6;
          this.state = 'stagger';
          this.stateTimer = 0;
          this.stateDuration = 0.72;
          this.groundDangerMat.opacity = 0;
          this.telegraphMat.opacity = 0;
          if (this.guardGlowMat) this.guardGlowMat.opacity = 0;

          const dmg = Math.round(damage * 0.9);
          this.hp = Math.max(0, this.hp - dmg);
          this.stun = Math.min(this.maxStun, this.stun + stagger);

          audio.playGuardBreak();
          this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 18, 'frost', 8.5);
          this.vfx.spawnRing(this.root.position, { color: 0x76ecff, startScale: 0.5, endScale: 3.6, duration: 0.34, yOffset: 1.0 });
          this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.45, 0)), 'GUARD BREAK!', 'callout-break');

          if (this.hp <= 0) {
            this._die(audio);
            return { outcome: 'killed', damageApplied: dmg };
          }
          if (this.stun >= this.maxStun) {
            this._enterStun();
          }
          this._syncHudBars();
          return { outcome: 'guard_broken', damageApplied: dmg };
        }

        // Blocked by Brute's tower shield!
        audio.playShieldBlock();
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(fwdX * 0.65, 1.2, fwdZ * 0.65)), 9, 'gold', 5.5);
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.35, 0)), 'BLOCKED · USE HEAVY/AXE', 'callout-blocked');
        this._syncHudBars();
        return { outcome: 'blocked', damageApplied: 0 };
      }
    }

    // Apply damage (1.5x if stunned!)
    const stunBonus = this.state === 'stunned' ? 1.5 : 1.0;
    const finalDmg = Math.round(damage * stunBonus);
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hitFlashTimer = 0.14;

    if (this.state !== 'stunned') {
      this.stun += stagger;
    }

    // Knockback away from attacker
    const kx = this.root.position.x - attackerPos.x;
    const kz = this.root.position.z - attackerPos.z;
    const kLen = Math.hypot(kx, kz) || 1;
    this.root.position.x += (kx / kLen) * knockback * 0.35;
    this.root.position.z += (kz / kLen) * knockback * 0.35;

    audio.playHit(isHeavy);
    this.vfx.spawnBurst(
      this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
      isHeavy ? 14 : 9,
      isHeavy ? 'orange' : 'crimson',
      isHeavy ? 7.5 : 5.5
    );
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
      `${finalDmg}`,
      isHeavy || this.state === 'stunned' ? 'callout-heavy' : 'callout-dmg'
    );

    this._regenTimer = 2.2;
    if (this.hp <= 0) {
      if (this.isTrainingDummy) {
        this.hp = this.maxHp;
        this.stun = 0;
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 18, 'gold', 7);
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'DUMMY REFORGED!', 'callout-heal', 0.9);
        this._syncHudBars();
        return { outcome: 'hit', damageApplied: finalDmg };
      }
      this._die(audio);
      return { outcome: 'killed', damageApplied: finalDmg };
    }

    if (this.state !== 'stunned' && this.stun >= this.maxStun) {
      this._enterStun();
    } else if (isHeavy || this.state !== 'telegraph') {
      // Heavy interrupts telegraphs; light attacks stagger non-hyper-armored foes
      if (this.state !== 'stunned' && (!this.isBrute || isHeavy)) {
        this.state = 'stagger';
        this.stateTimer = 0;
        this.stateDuration = isHeavy ? 0.42 : 0.24;
        this.groundDangerMat.opacity = 0;
        this.telegraphMat.opacity = 0;
      }
    }

    this._syncHudBars();
    return { outcome: 'hit', damageApplied: finalDmg };
  }

  applyParryStun() {
    if (!this.isAlive()) return;
    this.hasShownDamage = true;
    this.guardActive = false;
    this.guardBreakTimer = 4.6;
    if (this.guardGlowMat) this.guardGlowMat.opacity = 0;
    this.groundDangerMat.opacity = 0;
    this.telegraphMat.opacity = 0;
    this.stun = this.maxStun;
    this._enterStun();
    this._syncHudBars();
  }

  _enterStun() {
    this.state = 'stunned';
    this.stateTimer = 0;
    this.stateDuration = 2.65;
    this.groundDangerMat.opacity = 0;
    this.telegraphMat.opacity = 0;
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'STUNNED!', 'callout-parry');
  }

  _die(audio) {
    this.state = 'dead';
    this.rim.set(0);
    this.lockGlow = false;
    this.deathTimer = 0;
    this.groundDangerMat.opacity = 0;
    this.telegraphMat.opacity = 0;
    this.hudEl.classList.add('hidden');
    audio.playEnemyDeath();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 20, 'orange', 8);
    this.vfx.spawnRing(this.root.position, { color: 0xff6b21, startScale: 0.4, endScale: 2.6, duration: 0.35 });
  }

  update(dt, player, allEnemies, callbacks) {
    if (this.state === 'dead') {
      this.deathTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.48, dt * 8);
      this.visual.position.y = Math.max(-0.5, this.visual.position.y - dt * 0.65);
      if (this.deathTimer > 0.75) {
        this.removed = true;
        this.scene.remove(this.root);
        this.hudEl.remove();
      }
      return;
    }

    // Elemental Status Effects: Frost Chill (-35% speed) & Magma Burn DoT
    if (this.chillTimer > 0) {
      this.chillTimer = Math.max(0, this.chillTimer - dt);
    }
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer += dt;
      if (Math.random() < 0.35) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 1, 'orange', 2.4, -3);
      }
      if (this.burnTickTimer >= 0.5) {
        this.burnTickTimer -= 0.5;
        const burnDmg = Math.max(2, Math.round(this.burnDps * 0.5));
        this.hp = Math.max(this.isTrainingDummy ? 1 : 0, this.hp - burnDmg);
        this.hasShownDamage = true;
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `🔥${burnDmg}`, 'callout-dmg', 0.55);
        this._syncHudBars();
        if (this.hp <= 0 && !this.isTrainingDummy) {
          this._die(callbacks?.audio);
          callbacks?.onBurnKill?.(this);
          return;
        }
      }
    }

    const effDt = this.chillTimer > 0 ? dt * 0.65 : dt;
    if (this.attackCooldown > 0) this.attackCooldown -= effDt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;

    // Immortal Training Dummy passive regeneration
    if (this.isTrainingDummy && this.hp < this.maxHp) {
      if (this._regenTimer > 0) {
        this._regenTimer -= dt;
      } else {
        this.hp = Math.min(this.maxHp, this.hp + 140 * dt);
        this._syncHudBars();
      }
    }

    if (this.isBrute && !this.guardActive && this.state !== 'stunned') {
      this.guardBreakTimer -= dt;
      if (this.guardBreakTimer <= 0) {
        this.guardActive = true;
        if (this.guardGlowMat) this.guardGlowMat.opacity = 0.28;
        this._syncHudBars();
      }
    }

    // Rim glow: hit flash / lock-on / stunned execute-ready pulse
    this.rim.update(dt, this);

    // Material flash on hit / Chill frost sheen / Burn ember tint
    if (this.hitFlashTimer > 0) {
      this.bodyMat.emissive.setHex(0xff7b3b);
      this.bodyMat.emissiveIntensity = 0.65;
    } else if (this.chillTimer > 0) {
      this.bodyMat.emissive.setHex(0x45c8ff);
      this.bodyMat.emissiveIntensity = 0.45;
    } else if (this.burnTimer > 0) {
      this.bodyMat.emissive.setHex(0xff4a10);
      this.bodyMat.emissiveIntensity = 0.38;
    } else {
      this.bodyMat.emissive.setHex(0x000000);
      this.bodyMat.emissiveIntensity = 0;
    }

    // Spectral Direwolf aggro draw: regular foes near the wolf turn toward it!
    let targetPos = player.position;
    if (!this.isTrainingDummy && callbacks?.companionPos) {
      const cdx = callbacks.companionPos.x - this.root.position.x;
      const cdz = callbacks.companionPos.z - this.root.position.z;
      if (cdx * cdx + cdz * cdz < 7.5 * 7.5) {
        targetPos = callbacks.companionPos;
      }
    }

    const toPlayerX = targetPos.x - this.root.position.x;
    const toPlayerZ = targetPos.z - this.root.position.z;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerZ) || 0.001;
    const targetYaw = Math.atan2(-toPlayerX, -toPlayerZ);

    let moving = false;

    if (this.state === 'stunned') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.stun = 0;
        this.state = 'chase';
        this.attackCooldown = 0.7;
        this._syncHudBars();
      }
    } else if (this.state === 'stagger') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'chase';
      }
    } else if (this.state === 'telegraph') {
      this.stateTimer += effDt;
      // Track player gently during first half of telegraph, then lock direction for fair dodging!
      if (this.stateTimer < this.stateDuration * 0.55) {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 8);
      }
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      const pulse = 0.55 + Math.sin(p * 24) * 0.35;
      this.weaponMat.emissiveIntensity = 1.6 + pulse * 1.4;
      this.telegraphMat.opacity = 0.85 * Math.sin(p * Math.PI * 0.75 + 0.2);
      this.telegraphOrb.scale.setScalar(0.8 + p * 0.9);
      this.groundDangerMat.opacity = (this.isBrute ? 0.55 : 0.28) * p;

      if (this.stateTimer >= this.stateDuration) {
        this.state = 'attack';
        this.stateTimer = 0;
        this.stateDuration = 0.34;
        this.attackFired = false;
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      // Small lunge forward for melee
      if (!this.isAcolyte && this.stateTimer < 0.16) {
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);
        this.root.position.x += fwdX * (this.isBrute ? 3.5 : 5.2) * dt;
        this.root.position.z += fwdZ * (this.isBrute ? 3.5 : 5.2) * dt;
      }

      if (!this.attackFired && this.stateTimer >= 0.12) {
        this.attackFired = true;
        this.telegraphMat.opacity = 0;
        this.groundDangerMat.opacity = 0;
        this.weaponMat.emissiveIntensity = 0.35;

        if (this.isAcolyte) {
          const origin = this.root.position.clone().add(new THREE.Vector3(0, 1.45, 0));
          const target = player.root.position.clone().add(new THREE.Vector3(0, 1.15, 0));
          const dir = target.sub(origin).normalize();
          callbacks?.onAcolyteFire?.(origin, dir, this.attackDamage, this);
        } else {
          const hitReach = this.isBrute ? 3.05 : 2.55;
          if (distToPlayer <= hitReach && player.isAlive()) {
            // Verify enemy is roughly facing player
            const fwdX = -Math.sin(this.yaw);
            const fwdZ = -Math.cos(this.yaw);
            const dot = (toPlayerX / distToPlayer) * fwdX + (toPlayerZ / distToPlayer) * fwdZ;
            if (dot > 0.2 || distToPlayer < 1.35) {
              const res = player.receiveAttack(this.root.position, this.attackDamage, this.isBrute, callbacks);
              if (res === 'parried') {
                this.applyParryStun();
              }
            }
          }
          if (this.isBrute) {
            const slamPos = this.root.position.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * 1.1, 0.05, -Math.cos(this.yaw) * 1.1));
            this.vfx.spawnBurst(slamPos, 10, 'orange', 5.5, 14);
            this.vfx.spawnRing(slamPos, { color: 0xff6224, startScale: 0.4, endScale: 2.8, duration: 0.28 });
          }
        }
      }

      if (this.stateTimer >= this.stateDuration) {
        this.state = 'recover';
        this.stateTimer = 0;
        this.stateDuration = this.isBrute ? 0.65 : this.isAcolyte ? 0.55 : 0.45;
        this.attackCooldown = (this.isBrute ? 1.45 : this.isAcolyte ? 2.1 : 1.05) + Math.random() * 0.45;
      }
    } else if (this.state === 'recover') {
      this.stateTimer += dt;
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 5);
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'chase';
      }
    } else {
      // Chase / Circle
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 8);
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDir *= -1;
        this.strafeTimer = 1.4 + Math.random() * 1.5;
      }

      if (this.isTrainingDummy && !this.dummyAttackEnabled) {
        // Passive sparring stance: stay ready and face warrior without attacking
        moving = false;
      } else if (this.isAcolyte && distToPlayer < 7.0) {
        // Keep ranged distance
        moving = true;
        const dirX = toPlayerX / distToPlayer;
        const dirZ = toPlayerZ / distToPlayer;
        const strafeX = -dirZ * this.strafeDir * 0.45;
        const strafeZ = dirX * this.strafeDir * 0.45;
        this.root.position.x += (-dirX + strafeX) * this.moveSpeed * 0.85 * dt;
        this.root.position.z += (-dirZ + strafeZ) * this.moveSpeed * 0.85 * dt;
      } else if (distToPlayer > this.attackRange * 0.9) {
        moving = true;
        const dirX = toPlayerX / distToPlayer;
        const dirZ = toPlayerZ / distToPlayer;
        // Blend slight lateral strafe so multiple foes spread naturally
        const strafeX = -dirZ * this.strafeDir * 0.35;
        const strafeZ = dirX * this.strafeDir * 0.35;
        this.root.position.x += (dirX + strafeX) * this.moveSpeed * dt;
        this.root.position.z += (dirZ + strafeZ) * this.moveSpeed * dt;
      } else if (this.attackCooldown <= 0 && player.isAlive()) {
        // Begin clear telegraphed windup!
        this.state = 'telegraph';
        this.stateTimer = 0;
        this.stateDuration = this.isBrute ? 0.86 : this.isAcolyte ? 1.05 : 0.62;
      } else {
        // Slow menacing circle while waiting for attack window
        moving = true;
        const dirX = toPlayerX / distToPlayer;
        const dirZ = toPlayerZ / distToPlayer;
        this.root.position.x += (-dirZ * this.strafeDir) * (this.moveSpeed * 0.45) * dt;
        this.root.position.z += (dirX * this.strafeDir) * (this.moveSpeed * 0.45) * dt;
      }
    }

    // Separation steering between enemies & player
    for (const other of allEnemies) {
      if (other === this || !other.isAlive()) continue;
      const dx = this.root.position.x - other.root.position.x;
      const dz = this.root.position.z - other.root.position.z;
      const minDist = this.radius + other.radius + 0.35;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (minDist - d) * 4.5 * dt;
        this.root.position.x += (dx / d) * push;
        this.root.position.z += (dz / d) * push;
      }
    }

    // Keep slight body spacing from player
    if (distToPlayer < this.radius + 0.55) {
      const push = (this.radius + 0.55 - distToPlayer) * 6 * dt;
      this.root.position.x -= (toPlayerX / distToPlayer) * push;
      this.root.position.z -= (toPlayerZ / distToPlayer) * push;
    }

    // Arena bounds
    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ARENA_RADIUS - 0.3) {
      const s = (ARENA_RADIUS - 0.3) / r;
      this.root.position.x *= s;
      this.root.position.z *= s;
    }

    this.root.rotation.y = this.yaw;
    this._animate(dt, moving);
  }

  _animate(dt, moving) {
    const k = Math.min(1, dt * 14);
    let rArmX = 0.35;
    let rArmZ = 0;
    let lArmX = 0.3;
    let torsoX = 0;
    let torsoY = 0;

    if (this.state === 'telegraph') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoX = 0.22 * p;
      rArmX = 2.25 * p + 0.2;
      rArmZ = 0.25 * p;
    } else if (this.state === 'attack') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      torsoX = THREE.MathUtils.lerp(0.2, -0.42, Math.min(1, p * 2.2));
      rArmX = THREE.MathUtils.lerp(2.3, -0.9, Math.min(1, p * 2.4));
    } else if (this.state === 'stunned') {
      this.walkPhase += dt * 7;
      torsoX = -0.44;
      torsoY = Math.sin(this.walkPhase) * 0.22;
      rArmX = -0.4;
      lArmX = -0.3;
    } else if (this.state === 'stagger') {
      torsoX = 0.38;
      rArmX = -0.35;
    } else if (this.isBrute && this.guardActive) {
      lArmX = 1.25;
      rArmX = 0.5;
      torsoY = -0.25;
    }

    if (moving) {
      this.walkPhase += dt * (this.isBrute ? 6.5 : 9.2);
      const legS = Math.sin(this.walkPhase) * 0.55;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, legS, k);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -legS, k);
      if (this.state === 'chase') {
        rArmX += Math.sin(this.walkPhase) * 0.25;
      }
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, k);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, k);
    }

    if (this.towerShield) {
      this.towerShield.rotation.y = THREE.MathUtils.lerp(
        this.towerShield.rotation.y,
        this.guardActive && this.state !== 'stunned' ? 0 : 1.15,
        k
      );
    }

    this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, torsoX, k);
    this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, torsoY, k);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, k);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, k);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, k);
  }

  updateHudProjection(camera) {
    if (!this.isAlive()) {
      this.hudEl.classList.add('hidden');
      return;
    }

    // Show bars on damaged enemies or Brutes / Training Dummy / nearby engaged foes
    const dist = this.root.position.distanceTo(camera.position);
    if (!this.hasShownDamage && dist > 15 && !this.isBrute && !this.isTrainingDummy) {
      this.hudEl.classList.add('hidden');
      return;
    }

    _proj.set(this.root.position.x, this.root.position.y + (this.isBrute ? 2.75 : 2.15), this.root.position.z);
    _proj.project(camera);

    if (_proj.z > 1 || _proj.x < -1.15 || _proj.x > 1.15 || _proj.y < -1.15 || _proj.y > 1.15) {
      this.hudEl.classList.add('hidden');
      return;
    }

    const sx = (_proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
    this.hudEl.classList.remove('hidden');
    this.hudEl.style.left = `${sx}px`;
    this.hudEl.style.top = `${sy}px`;
  }

  destroy() {
    this.scene.remove(this.root);
    this.hudEl.remove();
  }
}

export class EnemyManager {
  constructor(scene, vfx, overlayEl) {
    this.scene = scene;
    this.vfx = vfx;
    this.overlayEl = overlayEl;
    this.enemies = [];
    this.projectiles = [];
    this.trainingDummy = null;
  }

  clearAll() {
    for (const e of this.enemies) {
      e.destroy();
    }
    this.enemies = [];
    this.trainingDummy = null;
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.projectiles = [];
  }

  spawnTrainingDummy(playerPos) {
    const baseAngle = Math.atan2(playerPos.z, playerPos.x) + Math.PI;
    const pos = new THREE.Vector3(Math.cos(baseAngle) * 5.5, 0, Math.sin(baseAngle) * 5.5);
    const dummy = new Enemy(this.scene, this.vfx, this.overlayEl, 'dummy', pos, 1, { hp: 1, dmg: 1 });
    this.vfx.spawnRing(pos, { color: 0xffd268, startScale: 0.4, endScale: 2.8, duration: 0.45 });
    this.enemies.push(dummy);
    this.trainingDummy = dummy;
    return dummy;
  }

  setDummyAttack(enabled) {
    if (this.trainingDummy && this.trainingDummy.isAlive()) {
      this.trainingDummy.dummyAttackEnabled = Boolean(enabled);
      this.trainingDummy._syncHudBars();
    }
  }

  spawnBossByVariant(variant, waveNum, playerPos, diff = { hp: 1, dmg: 1 }) {
    const baseAngle = Math.atan2(playerPos.z, playerPos.x) + Math.PI;
    const pos = new THREE.Vector3(Math.cos(baseAngle) * 13.5, 0, Math.sin(baseAngle) * 13.5);
    const boss = new BossTitan(this.scene, this.vfx, pos, waveNum, variant, diff);
    this.vfx.spawnRing(pos, { color: 0xff5a18, startScale: 0.6, endScale: 4.8, duration: 0.65 });
    this.vfx.spawnRing(pos, { color: 0x76ecff, startScale: 0.4, endScale: 3.8, duration: 0.55 });
    this.vfx.spawnBurst(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 24, 'orange', 7);
    this.enemies.push(boss);
    return boss;
  }

  spawnNamedBoss(name, variant, waveNum, playerPos, diff = { hp: 1, dmg: 1 }, coreId = null, isSecret = false) {
    const boss = this.spawnBossByVariant(variant, waveNum, playerPos, diff);
    boss.name = name;
    boss.regionCoreId = coreId;
    boss.isSecretBoss = isSecret;
    return boss;
  }

  spawnVoidKing(playerPos, diff = { hp: 1, dmg: 1 }, ngPlusLevel = 0) {
    const pos = new THREE.Vector3(0, 0, -14);
    const vk = new VoidKingBoss(this.scene, this.vfx, pos, diff, ngPlusLevel);
    this.vfx.spawnRing(pos, { color: 0xc84dff, startScale: 0.8, endScale: 6.5, duration: 0.75 });
    this.vfx.spawnBurst(pos.clone().add(new THREE.Vector3(0, 2.0, 0)), 32, 'amethyst', 9);
    this.enemies.push(vk);
    return vk;
  }

  spawnRegionPatrol(regionDef, corruptionLevel, playerPos, diff = { hp: 1, dmg: 1 }, ngPlusLevel = 0) {
    const scale = {
      hp: (diff.hp || 1) * (1 + corruptionLevel * 0.16 + ngPlusLevel * 0.3),
      dmg: (diff.dmg || 1) * (1 + corruptionLevel * 0.12 + ngPlusLevel * 0.22)
    };
    const specs = ['raider', 'raider', 'brute'];
    if (corruptionLevel >= 1 || regionDef.id !== 'forest') specs.push('acolyte');
    if (corruptionLevel >= 2) specs.push('raider', 'brute');
    this._spawnSpecsRing(specs, 1 + corruptionLevel, playerPos, scale);
  }

  spawnEndlessWave(waveNum, playerPos, diff = { hp: 1, dmg: 1 }) {
    // Mini-Boss every 4th wave in Endless Survival!
    if (waveNum % 4 === 0) {
      const variants = ['executioner', 'valkyrie', 'titan'];
      const variant = variants[(Math.floor(waveNum / 4) - 1) % variants.length];
      this.spawnBossByVariant(variant, waveNum, playerPos, diff);
      // From wave 8 onward, add 2 vanguard raiders alongside the mini-boss!
      if (waveNum >= 8) {
        for (let i = 0; i < 2; i++) {
          const a = (i === 0 ? -0.55 : 0.55) + Math.atan2(playerPos.z, playerPos.x) + Math.PI;
          const p = new THREE.Vector3(Math.cos(a) * 15, 0, Math.sin(a) * 15);
          this.enemies.push(new Enemy(this.scene, this.vfx, this.overlayEl, 'raider', p, waveNum, diff));
        }
      }
      return;
    }

    const specs = [];
    const raiderCount = Math.min(7, 2 + Math.floor(waveNum * 0.7));
    const bruteCount = waveNum >= 2 ? Math.min(4, Math.floor(waveNum * 0.45)) : 0;
    const acolyteCount = waveNum >= 2 ? Math.min(2, Math.floor(waveNum / 2)) : 0;
    for (let i = 0; i < raiderCount; i++) specs.push('raider');
    for (let i = 0; i < bruteCount; i++) specs.push('brute');
    for (let i = 0; i < acolyteCount; i++) specs.push('acolyte');

    this._spawnSpecsRing(specs, waveNum, playerPos, diff);
  }

  spawnProjectile(origin, dir, damage, owner) {
    const geo = new THREE.SphereGeometry(0.24, 10, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0xff6b21 : 0x76ecff
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(15.5),
      damage,
      owner,
      life: 3.2
    });
  }

  spawnWave(waveNum, playerPos, diff = { hp: 1, dmg: 1 }) {
    // Campaign Wave 3 (and every 3rd wave if continuing after Campaign) spawns the Mythic Boss
    if (waveNum === 3 || (waveNum > 3 && waveNum % 3 === 0)) {
      this.spawnBossByVariant('titan', waveNum, playerPos, diff);
      return;
    }

    const specs = [];
    if (waveNum === 1) {
      specs.push('raider', 'raider', 'raider', 'raider');
    } else if (waveNum === 2) {
      specs.push('raider', 'raider', 'raider', 'brute', 'brute', 'acolyte');
    } else {
      const raiderCount = Math.min(7, 2 + Math.floor(waveNum * 0.75));
      const bruteCount = Math.min(4, 1 + Math.floor(waveNum * 0.45));
      const acolyteCount = Math.min(2, 1 + Math.floor((waveNum - 2) / 3));
      for (let i = 0; i < raiderCount; i++) specs.push('raider');
      for (let i = 0; i < bruteCount; i++) specs.push('brute');
      for (let i = 0; i < acolyteCount; i++) specs.push('acolyte');
    }

    this._spawnSpecsRing(specs, waveNum, playerPos, diff);
  }

  _spawnSpecsRing(specs, waveNum, playerPos, diff) {
    const count = specs.length;
    for (let i = 0; i < count; i++) {
      // Spawn across far side of arena relative to player
      const baseAngle = Math.atan2(playerPos.z, playerPos.x) + Math.PI;
      const arc = count <= 3 ? Math.PI * 0.72 : Math.PI * 1.15;
      const spread = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * arc;
      const angle = baseAngle + spread;
      const radius = 14 + (i % 2) * 3.2;
      const pos = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);

      const enemy = new Enemy(this.scene, this.vfx, this.overlayEl, specs[i], pos, waveNum, diff);
      this.vfx.spawnRing(pos, { color: 0xff621a, startScale: 0.3, endScale: 2.5, duration: 0.45 });
      this.vfx.spawnBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 10, 'orange', 5);
      this.enemies.push(enemy);
    }
  }

  getActiveBoss() {
    for (const e of this.enemies) {
      if (e.isBoss && e.isAlive()) return e;
    }
    return null;
  }

  getAliveCount() {
    let n = 0;
    for (const e of this.enemies) {
      if (e.isAlive()) n++;
    }
    return n;
  }

  update(dt, player, camera, callbacks) {
    const enemyCallbacks = {
      ...callbacks,
      onAcolyteFire: (origin, dir, damage, owner) => {
        this.spawnProjectile(origin, dir, damage, owner);
        callbacks?.onAcolyteFireSound?.();
      }
    };

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(dt, player, this.enemies, enemyCallbacks);
      if (e.removed) {
        this.enemies.splice(i, 1);
      } else {
        e.updateHudProjection(camera);
      }
    }

    // Update Acolyte projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (Math.random() < 0.4) {
        this.vfx.spawnBurst(p.mesh.position, 1, 'orange', 1.8, 7);
      }

      let remove = p.life <= 0 || Math.hypot(p.mesh.position.x, p.mesh.position.z) > 28;
      if (!remove && player.isAlive()) {
        const dx = p.mesh.position.x - player.root.position.x;
        const dz = p.mesh.position.z - player.root.position.z;
        const dy = p.mesh.position.y - (player.root.position.y + 1.1);
        if (dx * dx + dz * dz < 0.85 * 0.85 && Math.abs(dy) < 1.15) {
          const res = player.receiveAttack(p.mesh.position, p.damage, false, callbacks);
          if (res === 'parried' && p.owner && p.owner.isAlive()) {
            p.owner.applyParryStun();
          }
          this.vfx.spawnBurst(p.mesh.position, 8, 'orange', 4.5, 11);
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }
}

