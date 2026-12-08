import * as THREE from 'three';
import { ISLAND_RADIUS } from './world.js';
import { VoidKingBoss } from './voidking.js';
import { createRim } from './rim.js';

const _proj = new THREE.Vector3();

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

const ARCHETYPE_NAMES = {
  marksman: [
    'Crossbow Marksman',
    'Crimson Sniper',
    'Ruin Ranger',
    'Frost Crossbowman',
    'Ashen Scout',
    'Valkyrie Hunter'
  ],
  blade: [
    'Agile Blade Raider',
    'Ash Duelist',
    'Crimson Skirmisher',
    'Ember Striker',
    'Obsidian Cutthroat',
    'Vanguard Raider'
  ],
  shield: [
    'Shield Guardian',
    'Iron Bastion',
    'Aegis Sentinel',
    'Bulwark Raider',
    'Bronze Warden'
  ],
  miniboss: [
    'IRON JUGGERNAUT',
    'OBSIDIAN WARLORD'
  ],
  regionboss: [
    'SOLAR COLOSSUS',
    'FROSTFLAME VALKYRIE'
  ]
};

/**
 * Varied Battleground Enemies:
 *  - 'blade': Agile Blade Raider with dual curved sabers
 *  - 'shield': Shield Guardian whose tower shield is shattered by Heavy Cleave / Shadow Pounce
 *  - 'marksman': Crossbow Marksman with 0.65s telegraphed sniper laser lines
 *  - 'miniboss': Towering Mini-Boss with heavy ground-slam & warhammer cleave
 *  - 'regionboss': Elite Region Boss for Boss Duel mode (Solar Colossus & Frostflame Valkyrie)
 */
class Raider {
  constructor(scene, vfx, world, barContainer, type, spawnPos, index, customName = null, hpScale = 1) {
    this.scene = scene;
    this.vfx = vfx;
    this.world = world;
    this.type = type === 'rusher' ? 'blade' : type;
    this.isBoss = this.type === 'regionboss';
    this.isVoidKing = false;
    this.isMiniBoss = this.type === 'miniboss' || this.type === 'regionboss';
    this.isRegionBoss = this.type === 'regionboss';
    this.regionVariant = index % 2 === 1 ? 'valkyrie' : 'colossus';

    const names = ARCHETYPE_NAMES[this.type] || ARCHETYPE_NAMES.blade;
    this.name = customName || names[index % names.length];

    if (this.type === 'regionboss') {
      this.maxHp = Math.round(640 * hpScale);
      this.radius = 1.2;
      this.moveSpeed = this.regionVariant === 'valkyrie' ? 5.1 : 4.2;
      this.chestY = 2.1;
      this.headY = 3.15;
      this.maxStun = 130;
    } else if (this.type === 'miniboss') {
      this.maxHp = Math.round(340 * hpScale);
      this.radius = 1.05;
      this.moveSpeed = 4.1;
      this.chestY = 1.85;
      this.headY = 2.85;
      this.maxStun = 100;
    } else if (this.type === 'shield') {
      this.maxHp = Math.round(115 * hpScale);
      this.radius = 0.68;
      this.moveSpeed = 4.3;
      this.chestY = 1.25;
      this.headY = 1.92;
      this.maxStun = 70;
    } else if (this.type === 'marksman') {
      this.maxHp = Math.round(68 * hpScale);
      this.radius = 0.56;
      this.moveSpeed = 4.2;
      this.chestY = 1.15;
      this.headY = 1.72;
      this.maxStun = 50;
    } else {
      this.maxHp = Math.round(85 * hpScale);
      this.radius = 0.6;
      this.moveSpeed = 5.6;
      this.chestY = 1.2;
      this.headY = 1.82;
      this.maxStun = 55;
    }

    this.hp = this.maxHp;
    this.stun = 0;
    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDps = 14;
    this.guardActive = this.type === 'shield';
    this.guardBroken = false;

    this.root = new THREE.Group();
    this.root.position.set(spawnPos.x, 0, spawnPos.z);
    this.yaw = Math.random() * Math.PI * 2;
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this._buildMesh();

    this.rimFlash = 0;
    this.rimClock = 0;
    this.lockGlow = false;
    this.rim = createRim([{ parent: this.torso, w: 0.64, h: 0.74, d: 0.4 }]);

    this.state = 'patrol'; // patrol | engage | windup | windup_slam | strike | knockdown | stunned | dead
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.attackCooldown = 1.4 + Math.random() * 1.1;
    this.canMeleeEngage = true;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 1.5 + Math.random() * 2;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.lastShotTime = -99;
    this.deathTimer = 0;
    this.removed = false;

    // Floating HP bar
    this.barEl = document.createElement('div');
    this.barEl.className = 'enemy-bar hidden';
    const barClass =
      this.type === 'miniboss' ? 'miniboss' : this.type === 'shield' ? 'shield' : this.type === 'marksman' ? 'marksman' : 'rusher';
    this.barEl.innerHTML = `<div class="enemy-bar-fill ${barClass}"></div>`;
    barContainer.appendChild(this.barEl);
    this.barFill = this.barEl.querySelector('.enemy-bar-fill');
  }

  _buildMesh() {
    const isRegion = this.type === 'regionboss';
    const isMini = this.type === 'miniboss' || isRegion;
    const isShield = this.type === 'shield';
    const isMarksman = this.type === 'marksman';

    if (isRegion) this.visual.scale.setScalar(1.88);
    else if (isMini) this.visual.scale.setScalar(1.68);
    else if (isShield) this.visual.scale.setScalar(1.16);
    else if (!isMarksman) this.visual.scale.setScalar(1.04);

    const isValk = isRegion && this.regionVariant === 'valkyrie';
    const armorColor = isValk ? 0x1c2b3c : isRegion ? 0x3b2416 : isMini ? 0x26182c : isShield ? 0x2b303a : isMarksman ? 0x222a36 : 0x2d2124;
    const accentColor = isValk ? 0x28f5ff : isRegion ? 0xffa62b : isMini ? 0xff9f1c : isShield ? 0xe0a838 : isMarksman ? 0xe03248 : 0xff5a22;

    const armorMat = new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.44, metalness: 0.58 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 0.32,
      roughness: 0.35
    });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.38, metalness: 0.65 });
    const visorMat = new THREE.MeshBasicMaterial({
      color: isMini ? 0xffbf38 : isShield ? 0xffd25a : isMarksman ? 0xff465c : 0xff8c38
    });

    // Torso
    this.torso = new THREE.Group();
    this.torso.position.y = 1.02;
    this.visual.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.68, 10), armorMat);
    chest.scale.set(1.1, 1, 0.72);
    chest.castShadow = true;
    this.torso.add(chest);

    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.42), accentMat);
    sash.position.y = 0.1;
    this.torso.add(sash);

    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(isMini ? 0.22 : 0.18, 8, 6), accentMat);
      p.position.set(s * 0.36, 0.24, 0);
      p.scale.set(1.1, 0.8, 1.0);
      this.torso.add(p);
      if (isMini) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 5), visorMat);
        spike.position.set(s * 0.44, 0.42, 0);
        spike.rotation.z = s * -0.45;
        this.torso.add(spike);
      }
    }

    // Head + Glowing Visor
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), helmetMat);
    helm.castShadow = true;
    this.head.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), visorMat);
    visor.position.set(0, 0.02, -0.15);
    this.head.add(visor);

    if (isMini) {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 5), accentMat);
        horn.position.set(s * 0.16, 0.22, -0.02);
        horn.rotation.z = s * -0.45;
        this.head.add(horn);
      }
    }

    // Right Arm & Weapon
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.38, 0.22, 0);
    this.torso.add(this.rightArm);

    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 8), armorMat);
    rArm.position.y = -0.22;
    this.rightArm.add(rArm);

    if (isMini) {
      // Heavy Warhammer
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 1.35, 6), armorMat);
      haft.rotation.x = Math.PI / 2;
      haft.position.set(0, -0.42, -0.46);
      this.rightArm.add(haft);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.42), accentMat);
      head.position.set(0, -0.42, -1.04);
      this.rightArm.add(head);
    } else if (isShield) {
      // War Mace
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.95, 6), armorMat);
      haft.rotation.x = Math.PI / 2;
      haft.position.set(0, -0.38, -0.32);
      this.rightArm.add(haft);
      const mace = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), accentMat);
      mace.position.set(0, -0.38, -0.78);
      this.rightArm.add(mace);
    } else if (isMarksman) {
      // Tactical Spirit Rifle
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.92), armorMat);
      stock.position.set(0, -0.28, -0.48);
      this.rightArm.add(stock);
      const barrelGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.55), visorMat);
      barrelGlow.position.set(0, -0.24, -0.76);
      this.rightArm.add(barrelGlow);
    } else {
      // Agile Blade Raider curved saber
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.92), visorMat);
      blade.position.set(0, -0.36, -0.44);
      this.rightArm.add(blade);
    }

    // Left Arm (+ Tower Shield for Shield Guardian or off-hand blade for Blade Raider)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.38, 0.22, 0);
    this.torso.add(this.leftArm);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 8), armorMat);
    lArm.position.y = -0.22;
    this.leftArm.add(lArm);

    if (isShield) {
      this.shieldGroup = new THREE.Group();
      this.shieldGroup.position.set(-0.14, -0.28, -0.26);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.09), armorMat);
      plate.castShadow = true;
      this.shieldGroup.add(plate);
      this.shieldRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.94, 0.05),
        new THREE.MeshBasicMaterial({ color: 0xffc83b, transparent: true, opacity: 0.72 })
      );
      this.shieldRim.position.z = -0.04;
      this.shieldGroup.add(this.shieldRim);
      this.leftArm.add(this.shieldGroup);
    } else if (!isMarksman && !isMini) {
      const offBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.74), visorMat);
      offBlade.position.set(0, -0.34, -0.38);
      this.leftArm.add(offBlade);
    }

    // Telegraph orb + bright weapon glint
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: isMini ? 0xff9f1c : 0xff3b4e,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.26, -1.02);
    this.rightArm.add(this.telegraphOrb);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.15, 0.68, 0);
    this.visual.add(this.leftLeg);
    const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.66, 8), armorMat);
    lLeg.position.y = -0.33;
    this.leftLeg.add(lLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.15, 0.68, 0);
    this.visual.add(this.rightLeg);
    const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.66, 8), armorMat);
    rLeg.position.y = -0.33;
    this.rightLeg.add(rLeg);
  }

  get position() {
    return this.root.position;
  }

  isAlive() {
    return this.hp > 0 && this.state !== 'dead';
  }

  isWindingUp() {
    return this.state === 'windup' || this.state === 'windup_slam';
  }

  applyBurn(duration = 4.0, dps = 14) {
    if (!this.isAlive()) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnDps = dps;
  }

  isExecuteReady() {
    if (!this.isAlive()) return false;
    if (this.isMiniBoss) {
      return this.hp <= this.maxHp * 0.24 || this.state === 'stunned';
    }
    return (
      this.hp <= this.maxHp * 0.36 ||
      this.state === 'stunned' ||
      this.guardBroken ||
      (this.state === 'knockdown' && this.hp <= this.maxHp * 0.65)
    );
  }

  takeHit({
    attackerPos,
    damage,
    stagger = 15,
    isHeadshot = false,
    isHeavy = false,
    breaksGuard = false,
    knockdown = false,
    knockback = 0.5,
    audio
  }) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0, isHeadshot: false, name: this.name };

    // Shield Guardian guard check!
    if (this.guardActive && !breaksGuard) {
      const blockedDmg = Math.max(4, Math.round(damage * 0.35));
      this.hp = Math.max(0, this.hp - blockedDmg);
      this.rim.flash(this, 0x38d9ff);
      audio?.playShieldBlock?.();
      this.vfx.spawnBurst(
        new THREE.Vector3(this.root.position.x, this.chestY, this.root.position.z),
        8,
        'gold',
        5.5
      );
      this.vfx.spawnCallout(
        new THREE.Vector3(this.root.position.x, this.headY + 0.5, this.root.position.z),
        `BLOCKED (${blockedDmg}) · HEAVY [F]`,
        'callout-frost',
        0.75
      );
      if (this.hp <= 0) {
        return this._finishKill(blockedDmg, isHeadshot, audio);
      }
      return { outcome: 'blocked', damageApplied: blockedDmg, isHeadshot: false, name: this.name };
    }

    let dmgMul = 1.0;
    if (this.guardActive && breaksGuard) {
      this.guardActive = false;
      this.guardBroken = true;
      this.state = 'stunned';
      this.stateTimer = 0;
      this.stateDuration = 2.8;
      this.telegraphMat.opacity = 0;
      if (this.shieldRim) this.shieldRim.visible = false;
      this.leftArm.rotation.z = -1.1;
      dmgMul = 1.35;
      audio?.playGuardBreak?.();
      this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.4, endScale: 3.4, duration: 0.35 });
      this.vfx.spawnCallout(
        new THREE.Vector3(this.root.position.x, this.headY + 0.85, this.root.position.z),
        'GUARD BROKEN!',
        'callout-parry',
        1.0
      );
    }

    if (this.state === 'stunned') dmgMul *= 1.35;
    const finalDmg = Math.round(damage * dmgMul);
    this.hp = Math.max(0, this.hp - finalDmg);
    this.rim.flash(this, isHeadshot ? 0xff4242 : 0xffdf78);

    // Knockback
    if (attackerPos) {
      const kx = this.root.position.x - attackerPos.x;
      const kz = this.root.position.z - attackerPos.z;
      const kLen = Math.hypot(kx, kz) || 1;
      const kbScale = this.isMiniBoss ? 0.12 : 0.34;
      this.root.position.x += (kx / kLen) * knockback * kbScale;
      this.root.position.z += (kz / kLen) * knockback * kbScale;
      this.world.resolveObstacles(this.root.position, this.radius);
    }

    const hitY = isHeadshot ? this.headY : this.chestY;
    this.vfx.spawnBurst(
      new THREE.Vector3(this.root.position.x, hitY, this.root.position.z),
      isHeadshot ? 14 : isHeavy ? 11 : 7,
      isHeadshot ? 'crimson' : 'gold',
      isHeadshot ? 7.5 : 5.5
    );
    this.vfx.spawnCallout(
      new THREE.Vector3(this.root.position.x, this.headY + 0.45, this.root.position.z),
      isHeadshot ? `CRIT! ${finalDmg}` : `${finalDmg}`,
      isHeadshot ? 'callout-crit' : isHeavy ? 'callout-heavy' : 'callout-dmg',
      isHeadshot ? 0.95 : 0.65
    );

    if (this.hp <= 0) {
      return this._finishKill(finalDmg, isHeadshot, audio);
    }

    // Stun / Knockdown progression
    if (this.state !== 'stunned') {
      this.stun += stagger + (breaksGuard ? 35 : 0);
      if (this.isMiniBoss && this.stun >= this.maxStun) {
        this.stun = 0;
        this.state = 'stunned';
        this.stateTimer = 0;
        this.stateDuration = 3.0;
        this.telegraphMat.opacity = 0;
        audio?.playBossStagger?.();
        this.vfx.spawnCallout(
          new THREE.Vector3(this.root.position.x, this.headY + 0.9, this.root.position.z),
          'STAGGERED · EXECUTE [E]!',
          'callout-crit',
          1.1
        );
      } else if (!this.isMiniBoss && knockdown && this.state !== 'knockdown') {
        this.state = 'knockdown';
        this.stateTimer = 0;
        this.stateDuration = 1.25;
        this.telegraphMat.opacity = 0;
      }
    }

    return { outcome: 'hit', damageApplied: finalDmg, isHeadshot, name: this.name, guardBroken: this.guardBroken && breaksGuard };
  }

  _finishKill(finalDmg, isHeadshot, audio) {
    this.state = 'dead';
    this.deathTimer = 0;
    this.telegraphMat.opacity = 0;
    this.barEl.classList.add('hidden');
    audio?.playEnemyDeath?.();
    this.vfx.spawnBurst(
      new THREE.Vector3(this.root.position.x, 1.1, this.root.position.z),
      this.isMiniBoss ? 28 : 18,
      'orange',
      this.isMiniBoss ? 9.5 : 7.5
    );
    return { outcome: 'killed', damageApplied: finalDmg, isHeadshot, name: this.name };
  }

  update(dt, elapsed, player, spawnBolt, callbacks) {
    if (this.state === 'dead') {
      this.deathTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, -Math.PI / 2, Math.min(1, dt * 8));
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0.2, Math.min(1, dt * 8));
      if (this.deathTimer > 0.9) {
        this.removed = true;
      }
      return;
    }

    this.rim.update(dt, this);
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnTickTimer += dt;
      if (this.burnTickTimer >= 0.5) {
        this.burnTickTimer -= 0.5;
        const burnDmg = Math.round(this.burnDps * 0.5);
        this.hp = Math.max(1, this.hp - burnDmg);
        this.vfx.spawnBurst(new THREE.Vector3(this.root.position.x, this.chestY, this.root.position.z), 3, 'orange', 3.5);
      }
    }
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeDir = -this.strafeDir;
      this.strafeTimer = 1.4 + Math.random() * 2.2;
    }

    const toX = player.position.x - this.root.position.x;
    const toZ = player.position.z - this.root.position.z;
    const dist = Math.hypot(toX, toZ) || 0.001;
    const targetYaw = Math.atan2(-toX, -toZ);

    let moving = false;

    if (this.state === 'stunned') {
      this.stateTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, 0.28, Math.min(1, dt * 8));
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, -0.15, Math.min(1, dt * 8));
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'engage';
        this.attackCooldown = 1.2;
        this.visual.rotation.x = 0;
        this.visual.position.y = 0;
      }
    } else if (this.state === 'knockdown') {
      this.stateTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, -1.05, Math.min(1, dt * 10));
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0.15, Math.min(1, dt * 10));
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'engage';
        this.attackCooldown = 1.1;
      }
    } else {
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, 0, Math.min(1, dt * 10));
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0, Math.min(1, dt * 10));

      const outsideZone = this.world.isOutsideZone(this.root.position);
      if (outsideZone) {
        const toCenterX = this.world.zoneCenter.x - this.root.position.x;
        const toCenterZ = this.world.zoneCenter.z - this.root.position.z;
        const cLen = Math.hypot(toCenterX, toCenterZ) || 1;
        const cYaw = Math.atan2(-toCenterX, -toCenterZ);
        this.yaw += shortestAngleDiff(this.yaw, cYaw) * Math.min(1, dt * 6);
        this.root.position.x += (toCenterX / cLen) * this.moveSpeed * dt;
        this.root.position.z += (toCenterZ / cLen) * this.moveSpeed * dt;
        moving = true;
      } else if (dist > 36) {
        const toCX = this.world.zoneCenter.x - this.root.position.x;
        const toCZ = this.world.zoneCenter.z - this.root.position.z;
        const cDist = Math.hypot(toCX, toCZ);
        if (cDist > 12) {
          const cYaw = Math.atan2(-toCX, -toCZ);
          this.yaw += shortestAngleDiff(this.yaw, cYaw) * Math.min(1, dt * 3);
          this.root.position.x += (toCX / cDist) * (this.moveSpeed * 0.5) * dt;
          this.root.position.z += (toCZ / cDist) * (this.moveSpeed * 0.5) * dt;
          moving = true;
        }
      } else if (this.type === 'marksman') {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 8);
        if (this.state === 'windup') {
          this.stateTimer += dt;
          this.telegraphMat.opacity = 0.92;
          this.telegraphOrb.scale.setScalar(1.25 + Math.sin(this.stateTimer * 26) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.35, Math.min(1, dt * 12));
          if (this.stateTimer >= 0.65) {
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            this.state = 'engage';
            this.attackCooldown = 2.45 + Math.random() * 0.7;
            this.lastShotTime = elapsed;
            spawnBolt(this, player.position);
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.9, Math.min(1, dt * 8));
          const nx = toX / dist;
          const nz = toZ / dist;
          const sx = -nz * this.strafeDir;
          const sz = nx * this.strafeDir;

          let mx = sx * 0.62;
          let mz = sz * 0.62;
          if (dist > 22) {
            mx += nx * 0.75;
            mz += nz * 0.75;
          } else if (dist < 10) {
            mx -= nx * 0.65;
            mz -= nz * 0.65;
          }
          const mLen = Math.hypot(mx, mz) || 1;
          this.root.position.x += (mx / mLen) * this.moveSpeed * 0.75 * dt;
          this.root.position.z += (mz / mLen) * this.moveSpeed * 0.75 * dt;
          moving = true;

          if (this.attackCooldown <= 0 && dist < 30 && player.isAlive()) {
            this.state = 'windup';
            this.stateTimer = 0;
            const startWarn = new THREE.Vector3(this.root.position.x, 1.35, this.root.position.z);
            this.vfx.spawnWarningLine(startWarn, player.position.clone().add(new THREE.Vector3(0, 1.15, 0)), {
              color: 0xff2846,
              duration: 0.65
            });
          }
        }
      } else if (this.type === 'miniboss' || this.type === 'regionboss') {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 7);
        if (this.state === 'windup_slam') {
          this.stateTimer += dt;
          this.telegraphMat.opacity = 0.95;
          this.telegraphOrb.scale.setScalar(1.4 + Math.sin(this.stateTimer * 24) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.5, Math.min(1, dt * 10));
          if (this.stateTimer >= 0.78) {
            this.state = 'strike';
            this.stateTimer = 0;
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            this.vfx.spawnRing(this.root.position, { color: 0xff8a1f, startScale: 0.5, endScale: 4.6, duration: 0.38 });
            this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 18, 'orange', 8.0);
            callbacks?.audio?.playHeavySlam?.();
            if (dist <= (this.isRegionBoss ? 4.6 : 4.1) && player.isAlive()) {
              player.receiveDamage(this.isRegionBoss ? 15 : 12, callbacks, this.root.position);
            }
          }
        } else if (this.state === 'windup') {
          this.stateTimer += dt;
          this.telegraphMat.opacity = 0.92;
          this.telegraphOrb.scale.setScalar(1.3 + Math.sin(this.stateTimer * 24) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.2, Math.min(1, dt * 10));
          if (this.stateTimer >= 0.65) {
            this.state = 'strike';
            this.stateTimer = 0;
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            if (dist <= (this.isRegionBoss ? 4.0 : 3.6) && player.isAlive()) {
              player.receiveDamage(this.isRegionBoss ? 13 : 10, callbacks, this.root.position);
            }
            if (this.isRegionBoss && dist > 4.2) {
              spawnBolt(this, player.position);
            }
            callbacks?.audio?.playSwing?.(3, true);
          }
        } else if (this.state === 'strike') {
          this.stateTimer += dt;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.75, Math.min(1, dt * 18));
          if (this.stateTimer >= 0.34) {
            this.state = 'engage';
            this.attackCooldown = this.isRegionBoss ? 1.5 : 1.85;
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.25, Math.min(1, dt * 8));
          if (dist > 2.9) {
            this.root.position.x += (toX / dist) * this.moveSpeed * dt;
            this.root.position.z += (toZ / dist) * this.moveSpeed * dt;
            moving = true;
          }
          if (dist <= (this.isRegionBoss ? 4.2 : 3.4) && this.attackCooldown <= 0 && player.isAlive()) {
            this.state = Math.random() < 0.45 ? 'windup_slam' : 'windup';
            this.stateTimer = 0;
            if (this.state === 'windup_slam') {
              this.vfx.spawnWarningRing(this.root.position, { color: 0xff3040, radius: this.isRegionBoss ? 4.5 : 4.0, duration: 0.78 });
            } else {
              this.vfx.spawnWarningRing(this.root.position, { color: 0xff9f1c, radius: this.isRegionBoss ? 3.9 : 3.5, duration: 0.65 });
            }
          } else if (this.isRegionBoss && dist > 6.5 && this.attackCooldown <= 0 && player.isAlive()) {
            this.state = 'windup';
            this.stateTimer = 0;
            this.vfx.spawnWarningLine(
              new THREE.Vector3(this.root.position.x, 1.8, this.root.position.z),
              player.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
              { color: 0xff9f1c, duration: 0.65 }
            );
          }
        }
      } else {
        // Agile Blade Raider & Shield Guardian melee AI with 0.65s telegraph & turn-taking
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 9);
        if (this.state === 'windup') {
          this.stateTimer += dt;
          this.telegraphMat.opacity = 0.92;
          this.telegraphOrb.scale.setScalar(1.25 + Math.sin(this.stateTimer * 26) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.2, Math.min(1, dt * 10));
          if (this.stateTimer >= 0.65) {
            this.state = 'strike';
            this.stateTimer = 0;
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            if (dist <= 3.1 && player.isAlive()) {
              player.receiveDamage(this.type === 'shield' ? 9 : 7, callbacks, this.root.position);
            }
            callbacks?.audio?.playSwing?.(2, true);
          }
        } else if (this.state === 'strike') {
          this.stateTimer += dt;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.7, Math.min(1, dt * 18));
          if (this.stateTimer >= 0.28) {
            this.state = 'engage';
            this.attackCooldown = 1.85;
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.25, Math.min(1, dt * 8));
          if (!this.canMeleeEngage) {
            const nx = toX / dist;
            const nz = toZ / dist;
            const sx = -nz * this.strafeDir;
            const sz = nx * this.strafeDir;
            let mx = sx * 0.65;
            let mz = sz * 0.65;
            if (dist > 6.4) {
              mx += nx * 0.8;
              mz += nz * 0.8;
            } else if (dist < 4.8) {
              mx -= nx * 0.7;
              mz -= nz * 0.7;
            }
            const mLen = Math.hypot(mx, mz) || 1;
            this.root.position.x += (mx / mLen) * this.moveSpeed * 0.68 * dt;
            this.root.position.z += (mz / mLen) * this.moveSpeed * 0.68 * dt;
            moving = true;
          } else {
            if (dist > 2.25) {
              this.root.position.x += (toX / dist) * this.moveSpeed * dt;
              this.root.position.z += (toZ / dist) * this.moveSpeed * dt;
              moving = true;
            }
            if (dist <= 2.6 && this.attackCooldown <= 0 && player.isAlive()) {
              this.state = 'windup';
              this.stateTimer = 0;
              this.vfx.spawnWarningRing(this.root.position, { color: 0xff3b4e, radius: 3.1, duration: 0.65 });
            }
          }
        }
      }
    }

    this.world.resolveObstacles(this.root.position, this.radius);

    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ISLAND_RADIUS - 2.5) {
      const s = (ISLAND_RADIUS - 2.5) / r;
      this.root.position.x *= s;
      this.root.position.z *= s;
    }

    this.root.rotation.y = this.yaw;
    this.walkPhase += dt * (moving ? 9.5 : 2.5);
    this.leftLeg.rotation.x = moving ? Math.sin(this.walkPhase) * 0.65 : 0;
    this.rightLeg.rotation.x = moving ? -Math.sin(this.walkPhase) * 0.65 : 0;
  }

  updateHudProjection(camera, w, h) {
    if (!this.isAlive()) {
      this.barEl.classList.add('hidden');
      return;
    }
    const dist = camera.position.distanceTo(this.root.position);
    if (dist > 36) {
      this.barEl.classList.add('hidden');
      return;
    }
    _proj.set(this.root.position.x, this.headY + 0.55, this.root.position.z).project(camera);
    if (_proj.z > 1) {
      this.barEl.classList.add('hidden');
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * w;
    const sy = (-_proj.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) {
      this.barEl.classList.add('hidden');
      return;
    }
    this.barEl.classList.remove('hidden');
    this.barEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    this.barFill.style.width = `${Math.max(0, (this.hp / this.maxHp) * 100)}%`;
  }

  destroy() {
    this.scene.remove(this.root);
    this.barEl.remove();
  }
}

/**
 * Manages wave-based Raiders, Shield Guardians, Mini-Bosses, enemy projectiles, and The Void King Boss.
 */
export class EnemyManager {
  constructor(scene, vfx, world, barContainer) {
    this.scene = scene;
    this.vfx = vfx;
    this.world = world;
    this.barContainer = barContainer;

    this.enemies = [];
    this.voidKing = null;
    this.voidKingSpawned = false;
    this.enemyBolts = [];

    this.boltGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6);
    this.boltGeo.rotateX(Math.PI / 2);
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
  }

  clear() {
    for (const e of this.enemies) e.destroy();
    this.enemies = [];
    if (this.voidKing) {
      this.voidKing.destroy();
      this.voidKing = null;
    }
    this.voidKingSpawned = false;
    for (const b of this.enemyBolts) this.scene.remove(b.mesh);
    this.enemyBolts = [];
  }

  _pickWaveSpawn(playerPos, index, total) {
    const baseAngle = (index / Math.max(1, total)) * Math.PI * 2 + Math.random() * 0.45;
    const dist = 17 + Math.random() * 14;
    const pos = new THREE.Vector3(
      playerPos.x + Math.cos(baseAngle) * dist,
      0,
      playerPos.z + Math.sin(baseAngle) * dist
    );
    const maxR = Math.max(10, this.world.zoneRadius - 3.5);
    const r = Math.hypot(pos.x, pos.z);
    if (r > maxR) {
      pos.x *= maxR / r;
      pos.z *= maxR / r;
    }
    this.world.resolveObstacles(pos, 1.0);
    return pos;
  }

  spawnWave(waveNum, playerPos, audio) {
    // Clean up any lingering dead raiders while keeping bolts cleared
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!this.enemies[i].isAlive()) {
        this.enemies[i].destroy();
        this.enemies.splice(i, 1);
      }
    }

    const waveSpecs = {
      1: ['blade', 'blade', 'blade', 'blade', 'marksman', 'marksman'],
      2: ['blade', 'blade', 'blade', 'shield', 'shield', 'marksman', 'marksman', 'miniboss'],
      3: ['blade', 'blade', 'blade', 'blade', 'shield', 'shield', 'shield', 'marksman', 'marksman', 'marksman'],
      4: ['blade', 'blade', 'blade', 'shield', 'shield', 'shield', 'marksman', 'marksman', 'miniboss']
    };

    if (waveNum >= 5) {
      const bossPos = this._pickWaveSpawn(playerPos, 0, 3);
      this.spawnVoidKing(bossPos, audio);
      for (let i = 1; i <= 2; i++) {
        const sp = this._pickWaveSpawn(playerPos, i, 3);
        this.enemies.push(new Raider(this.scene, this.vfx, this.world, this.barContainer, 'blade', sp, i));
      }
      return;
    }

    const list = waveSpecs[waveNum] || waveSpecs[1];
    list.forEach((type, idx) => {
      const pos = this._pickWaveSpawn(playerPos, idx, list.length);
      const customName = type === 'miniboss' ? (waveNum >= 4 ? 'OBSIDIAN WARLORD' : 'IRON JUGGERNAUT') : null;
      const hpScale = type === 'miniboss' && waveNum >= 4 ? 1.24 : 1.0;
      const raider = new Raider(this.scene, this.vfx, this.world, this.barContainer, type, pos, idx, customName, hpScale);
      this.enemies.push(raider);
      this.vfx.spawnRing(pos, {
        color: type === 'miniboss' ? 0xff9f1c : 0x28f5ff,
        startScale: 0.4,
        endScale: type === 'miniboss' ? 4.5 : 2.2,
        duration: 0.45
      });
    });

    if (list.includes('miniboss')) {
      audio?.playBossRedWarning?.();
    }
  }

  spawnBossDuelStage(stageNum, playerPos, audio) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!this.enemies[i].isAlive()) {
        this.enemies[i].destroy();
        this.enemies.splice(i, 1);
      }
    }
    const pos = this._pickWaveSpawn(playerPos, 0, 1);
    if (stageNum >= 3) {
      this.spawnVoidKing(pos, audio);
      return;
    }
    const bossIdx = stageNum - 1;
    const boss = new Raider(this.scene, this.vfx, this.world, this.barContainer, 'regionboss', pos, bossIdx, null, stageNum === 2 ? 1.15 : 1.0);
    this.enemies.push(boss);
    this.vfx.spawnRing(pos, { color: bossIdx === 1 ? 0x28f5ff : 0xffa62b, startScale: 0.8, endScale: 6.5, duration: 0.7 });
    audio?.playBossRedWarning?.();
  }

  getActiveBoss() {
    if (this.voidKing && this.voidKing.isAlive()) return this.voidKing;
    for (const e of this.enemies) {
      if (e.isAlive() && (e.isRegionBoss || e.isMiniBoss)) return e;
    }
    return null;
  }

  getNearbyEngagedCount(playerPos, maxDist = 18) {
    let n = 0;
    for (const e of this.enemies) {
      if (!e.isAlive()) continue;
      if (Math.hypot(e.position.x - playerPos.x, e.position.z - playerPos.z) <= maxDist) n++;
    }
    return n;
  }

  spawnBattleground(spawnPoints) {
    this.clear();
    spawnPoints.forEach((sp, i) => {
      if (!sp) return;
      const pos = sp.pos ? sp.pos : sp;
      const type = sp.type || (i % 3 === 0 ? 'blade' : 'marksman');
      if (typeof pos.x === 'number' && typeof pos.z === 'number') {
        const raider = new Raider(this.scene, this.vfx, this.world, this.barContainer, type, pos, i);
        this.enemies.push(raider);
      }
    });
  }

  spawnVoidKing(pos, audio) {
    if (this.voidKingSpawned) return null;
    this.voidKingSpawned = true;
    const spawnPos = pos ? pos.clone() : new THREE.Vector3(0, 0, -10);
    spawnPos.y = 0;
    this.voidKing = new VoidKingBoss(this.scene, this.vfx, spawnPos, { hp: 0.72, dmg: 0.85 }, 0);
    this.enemies.push(this.voidKing);
    this.vfx.spawnRing(spawnPos, { color: 0xc84dff, startScale: 1.0, endScale: 10, duration: 0.8 });
    audio?.playBossRedWarning?.();
    return this.voidKing;
  }

  getAliveEnemies() {
    return this.enemies.filter((e) => e.isAlive());
  }

  getAliveCount() {
    let n = 0;
    for (const e of this.enemies) {
      if (e.isAlive()) n++;
    }
    return n;
  }

  _spawnEnemyBolt(shooter, targetPos) {
    const start = new THREE.Vector3(
      shooter.position.x - Math.sin(shooter.yaw) * 0.75,
      1.35,
      shooter.position.z - Math.cos(shooter.yaw) * 0.75
    );
    const dir = new THREE.Vector3(
      targetPos.x + (Math.random() - 0.5) * 1.1 - start.x,
      1.15 - start.y,
      targetPos.z + (Math.random() - 0.5) * 1.1 - start.z
    ).normalize();

    const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(dir));
    this.scene.add(mesh);
    this.enemyBolts.push({
      mesh,
      pos: start,
      origin: shooter.position.clone(),
      vel: dir.multiplyScalar(27),
      life: 1.7
    });
  }

  update(dt, elapsed, player, callbacks) {
    // Limit simultaneous melee attackers so raiders take turns engaging
    let activeMelee = null;
    for (const e of this.enemies) {
      if (!e.isVoidKing && (e.type === 'blade' || e.type === 'shield') && e.isAlive()) {
        e.canMeleeEngage = false;
        if (!activeMelee && (e.state === 'windup' || e.state === 'strike')) {
          activeMelee = e;
        }
      }
    }
    if (activeMelee) {
      activeMelee.canMeleeEngage = true;
    } else {
      const bossClose =
        this.voidKing &&
        this.voidKing.isAlive() &&
        Math.hypot(player.position.x - this.voidKing.position.x, player.position.z - this.voidKing.position.z) < 7.0;
      if (!bossClose) {
        let bestRaider = null;
        let bestScore = Infinity;
        for (const e of this.enemies) {
          if (e.isVoidKing || (e.type !== 'blade' && e.type !== 'shield') || !e.isAlive()) continue;
          if (this.world.isOutsideZone(e.position)) continue;
          const dist = Math.hypot(player.position.x - e.position.x, player.position.z - e.position.z);
          if (dist > 36) continue;
          const score = dist + Math.max(0, e.attackCooldown) * 3.5;
          if (score < bestScore) {
            bestScore = score;
            bestRaider = e;
          }
        }
        if (bestRaider) bestRaider.canMeleeEngage = true;
      }
    }

    // Update Raiders + Void King
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.isVoidKing) {
        e.update(dt, player, this.enemies, callbacks);
      } else {
        e.update(dt, elapsed, player, (shooter, tPos) => this._spawnEnemyBolt(shooter, tPos), callbacks);
        if (e.removed) {
          e.destroy();
          this.enemies.splice(i, 1);
        }
      }
    }

    // Soft enemy-vs-enemy separation
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.isAlive()) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.isAlive()) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const minD = a.radius + b.radius + 0.2;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < minD) {
          const push = (minD - d) * 0.45;
          const nx = dx / d;
          const nz = dz / d;
          a.position.x -= nx * push;
          a.position.z -= nz * push;
          b.position.x += nx * push;
          b.position.z += nz * push;
        }
      }
    }

    // Update enemy rifle bolts
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      b.life -= dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      let remove = b.life <= 0;
      if (!remove && this.world.hitObstaclePoint(b.pos)) {
        this.vfx.spawnBurst(b.pos, 5, 'dust', 3.5);
        remove = true;
      }
      if (!remove && player.isAlive()) {
        const d = Math.hypot(player.position.x - b.pos.x, player.position.z - b.pos.z);
        const py = player.position.y + (player.isCrouching ? 0.85 : 1.15);
        if (d < 0.72 && Math.abs(b.pos.y - py) < 1.05) {
          const res = player.receiveDamage(5, callbacks, b.origin);
          if (res !== 'dodged') remove = true;
        }
      }

      if (remove) {
        this.scene.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }
  }

  updateHudProjections(camera, w, h) {
    for (const e of this.enemies) {
      e.updateHudProjection(camera, w, h);
    }
  }

  /** Returns radar blips for nearby enemies + active gunfire blips + Void King boss */
  getRadarBlips(elapsed) {
    const out = [];
    for (const e of this.enemies) {
      if (!e.isAlive()) continue;
      if (e.isVoidKing) {
        out.push({ x: e.position.x, z: e.position.z, kind: 'boss' });
      } else {
        const firing = elapsed - (e.lastShotTime || -99) < 2.2;
        out.push({ x: e.position.x, z: e.position.z, kind: firing ? 'firing' : 'enemy' });
      }
    }
    return out;
  }
}
