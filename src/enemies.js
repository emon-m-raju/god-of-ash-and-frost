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

const RAIDER_NAMES = {
  marksman: [
    'Shadow Marksman',
    'Crimson Sniper',
    'Ruin Ranger',
    'Frost Crossbowman',
    'Ashen Scout',
    'Valkyrie Hunter'
  ],
  rusher: [
    'Ash Berserker',
    'Iron Cleaver',
    'Spartan Raider',
    'Ember Vanguard',
    'Obsidian Brute',
    'Warlord Rusher'
  ]
};

/**
 * High-contrast TPS Battleground Raider:
 *  - 'marksman': takes ranged angles, telegraphs, fires bright bolts, creates radar gunfire blips.
 *  - 'rusher': sprints in aggressively around cover and executes close-range axe cleaves.
 */
class Raider {
  constructor(scene, vfx, world, barContainer, type, spawnPos, index) {
    this.scene = scene;
    this.vfx = vfx;
    this.world = world;
    this.type = type;
    this.isBoss = false;
    this.isVoidKing = false;

    const names = RAIDER_NAMES[type] || RAIDER_NAMES.marksman;
    this.name = names[index % names.length];

    this.maxHp = type === 'rusher' ? 90 : 66;
    this.hp = this.maxHp;
    this.radius = type === 'rusher' ? 0.65 : 0.56;
    this.moveSpeed = type === 'rusher' ? 5.6 : 4.2;
    this.chestY = type === 'rusher' ? 1.25 : 1.15;
    this.headY = type === 'rusher' ? 1.92 : 1.72;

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
    this.rim = createRim([{ parent: this.torso, w: 0.62, h: 0.72, d: 0.38 }]);

    this.state = 'patrol'; // patrol | engage | windup | strike | dead
    this.stateTimer = 0;
    this.attackCooldown = 1.6 + Math.random() * 1.1;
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
    this.barEl.innerHTML = `<div class="enemy-bar-fill ${type === 'rusher' ? 'rusher' : 'marksman'}"></div>`;
    barContainer.appendChild(this.barEl);
    this.barFill = this.barEl.querySelector('.enemy-bar-fill');
  }

  _buildMesh() {
    const isRusher = this.type === 'rusher';
    if (isRusher) this.visual.scale.setScalar(1.12);

    const armorMat = new THREE.MeshStandardMaterial({
      color: isRusher ? 0x2c2224 : 0x222a36,
      roughness: 0.45,
      metalness: 0.55
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: isRusher ? 0xff5a22 : 0xe03248,
      emissive: new THREE.Color(isRusher ? 0xb82e08 : 0x8f1428),
      emissiveIntensity: 0.42,
      roughness: 0.35
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: isRusher ? 0x3b2c2a : 0x1e2530,
      roughness: 0.38,
      metalness: 0.65
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: isRusher ? 0xffae38 : 0xff465c });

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

    // High-contrast shoulder pauldrons
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), accentMat);
      p.position.set(s * 0.36, 0.24, 0);
      p.scale.set(1.1, 0.8, 1.0);
      this.torso.add(p);
    }

    // Head + Glowing Visor (distinct headshot target)
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), helmetMat);
    helm.castShadow = true;
    this.head.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), visorMat);
    visor.position.set(0, 0.02, -0.15);
    this.head.add(visor);

    // Arms & Weapon
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.38, 0.22, 0);
    this.torso.add(this.rightArm);

    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 8), armorMat);
    rArm.position.y = -0.22;
    this.rightArm.add(rArm);

    if (isRusher) {
      // Heavy Raider Battle-Axe
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.2, 6), armorMat);
      haft.rotation.x = Math.PI / 2;
      haft.position.set(0, -0.4, -0.42);
      this.rightArm.add(haft);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.32), accentMat);
      blade.position.set(0, -0.4, -0.94);
      this.rightArm.add(blade);
    } else {
      // Tactical Spirit Rifle / Crossbow
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.92), armorMat);
      stock.position.set(0, -0.28, -0.48);
      this.rightArm.add(stock);
      const barrelGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.55), visorMat);
      barrelGlow.position.set(0, -0.24, -0.76);
      this.rightArm.add(barrelGlow);
    }

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.38, 0.22, 0);
    this.torso.add(this.leftArm);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 8), armorMat);
    lArm.position.y = -0.22;
    this.leftArm.add(lArm);

    // Telegraph orb
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xff3b4e,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), this.telegraphMat);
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

  takeHit({ attackerPos, damage, isHeadshot = false, isHeavy = false, knockback = 0.5, audio }) {
    if (!this.isAlive()) return { outcome: 'ignored', damageApplied: 0, isHeadshot: false, name: this.name };

    const finalDmg = Math.round(damage);
    this.hp = Math.max(0, this.hp - finalDmg);
    this.rim.flash(this, isHeadshot ? 0xff4242 : 0xffdf78);

    // Subtle knockback
    if (attackerPos) {
      const kx = this.root.position.x - attackerPos.x;
      const kz = this.root.position.z - attackerPos.z;
      const kLen = Math.hypot(kx, kz) || 1;
      this.root.position.x += (kx / kLen) * knockback * 0.28;
      this.root.position.z += (kz / kLen) * knockback * 0.28;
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
      isHeadshot ? `HEADSHOT! ${finalDmg}` : `${finalDmg}`,
      isHeadshot ? 'callout-crit' : isHeavy ? 'callout-heavy' : 'callout-dmg',
      isHeadshot ? 0.95 : 0.65
    );

    if (this.hp <= 0) {
      this.state = 'dead';
      this.deathTimer = 0;
      this.telegraphMat.opacity = 0;
      this.barEl.classList.add('hidden');
      audio?.playEnemyDeath?.();
      this.vfx.spawnBurst(
        new THREE.Vector3(this.root.position.x, 1.1, this.root.position.z),
        18,
        'orange',
        7.5
      );
      return { outcome: 'killed', damageApplied: finalDmg, isHeadshot, name: this.name };
    }

    return { outcome: 'hit', damageApplied: finalDmg, isHeadshot, name: this.name };
  }

  update(dt, elapsed, player, spawnBolt, callbacks) {
    if (this.state === 'dead') {
      this.deathTimer += dt;
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, -Math.PI / 2, Math.min(1, dt * 8));
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0.2, Math.min(1, dt * 8));
      if (this.deathTimer > 1.0) {
        this.removed = true;
      }
      return;
    }

    this.rim.update(dt, this);
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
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

    // Move inward if outside shrinking Safe Zone!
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
      // Idle patrol / slow drift toward battleground center
      const toCX = this.world.zoneCenter.x - this.root.position.x;
      const toCZ = this.world.zoneCenter.z - this.root.position.z;
      const cDist = Math.hypot(toCX, toCZ);
      if (cDist > 12) {
        const cYaw = Math.atan2(-toCX, -toCZ);
        this.yaw += shortestAngleDiff(this.yaw, cYaw) * Math.min(1, dt * 3);
        this.root.position.x += (toCX / cDist) * (this.moveSpeed * 0.45) * dt;
        this.root.position.z += (toCZ / cDist) * (this.moveSpeed * 0.45) * dt;
        moving = true;
      }
    } else if (this.type === 'marksman') {
      // Marksman: strafe at medium range (12-26m), telegraph & fire glowing bolts
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 8);

      if (this.state === 'windup') {
        this.stateTimer += dt;
        this.telegraphMat.opacity = 0.85;
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.35, Math.min(1, dt * 12));
        if (this.stateTimer >= 0.52) {
          this.telegraphMat.opacity = 0;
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
        }
      }
    } else {
      // Ash Rusher: sprint straight at player and swing heavy battle-axe
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 9);

      if (this.state === 'windup') {
        this.stateTimer += dt;
        this.telegraphMat.opacity = 0.9;
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.2, Math.min(1, dt * 10));
        if (this.stateTimer >= 0.45) {
          this.state = 'strike';
          this.stateTimer = 0;
          this.telegraphMat.opacity = 0;
          if (dist <= 3.1 && player.isAlive()) {
            player.receiveDamage(7, callbacks);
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
          }
        }
      }
    }

    // Slide smoothly around cover walls & watchtowers
    this.world.resolveObstacles(this.root.position, this.radius);

    // Clamp to island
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
    if (dist > 34) {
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
 * Manages all 20 Battleground Raiders, enemy projectiles, and the Final Circle Void King Boss.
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

  spawnBattleground(spawnPoints) {
    this.clear();
    spawnPoints.forEach((sp, i) => {
      if (!sp) return;
      const pos = sp.pos ? sp.pos : sp;
      const type = sp.type || (i % 3 === 0 ? 'rusher' : 'marksman');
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
    // Slight realistic spread so strafing/cover feels great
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
      vel: dir.multiplyScalar(27),
      life: 1.7
    });
  }

  update(dt, elapsed, player, callbacks) {
    // Limit simultaneous melee attackers so rushers take turns engaging
    let activeMelee = null;
    for (const e of this.enemies) {
      if (!e.isVoidKing && e.type === 'rusher' && e.isAlive()) {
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
        let bestRusher = null;
        let bestScore = Infinity;
        for (const e of this.enemies) {
          if (e.isVoidKing || e.type !== 'rusher' || !e.isAlive()) continue;
          if (this.world.isOutsideZone(e.position)) continue;
          const dist = Math.hypot(player.position.x - e.position.x, player.position.z - e.position.z);
          if (dist > 36) continue;
          const score = dist + Math.max(0, e.attackCooldown) * 3.5;
          if (score < bestScore) {
            bestScore = score;
            bestRusher = e;
          }
        }
        if (bestRusher) bestRusher.canMeleeEngage = true;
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
          const res = player.receiveDamage(5, callbacks);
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
