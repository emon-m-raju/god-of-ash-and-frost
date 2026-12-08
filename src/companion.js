import * as THREE from 'three';

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Persistent Active Shadow Panther Companion:
 *  - Trots sleekly beside the Hero throughout battle (translucent cyan + shadow spirit).
 *  - Autonomously leaps onto nearby enemies to stagger and interrupt them.
 *  - Surges into a 3-claw Multi-Claw Frenzy whenever Shadow Pounce is activated.
 */
export class ShadowPantherCompanion {
  constructor(scene, vfx, audio) {
    this.scene = scene;
    this.vfx = vfx;
    this.audio = audio;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this._buildMesh();

    this.state = 'follow'; // follow | auto_leap | frenzy_leap | frenzy_claw | return
    this.yaw = 0;
    this.walkPhase = 0;
    this.autoCooldown = 1.6;
    this.stateTimer = 0;
    this.stateDuration = 0.28;
    this.startPos = new THREE.Vector3();
    this.targetPos = new THREE.Vector3();
    this.target = null;
    this.frenzyStrikesLeft = 0;
    this.frenzyTick = 0;
  }

  _buildMesh() {
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x3b187a,
      transparent: true,
      opacity: 0.72
    });
    const cyanShellMat = new THREE.MeshBasicMaterial({
      color: 0x28f5ff,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Sleek feline body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 1.18), shadowMat);
    body.position.set(0, 0.64, 0);
    this.visual.add(body);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.49, 1.28), cyanShellMat);
    shell.position.set(0, 0.64, 0);
    this.visual.add(shell);

    const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.29, 0), cyanShellMat);
    chest.scale.set(0.95, 0.95, 1.1);
    chest.position.set(0, 0.68, -0.4);
    this.visual.add(chest);

    // Head + Pointed Ears + Glowing Eyes
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), shadowMat);
    head.scale.set(0.95, 0.85, 1.22);
    head.position.set(0, 0.82, -0.72);
    this.visual.add(head);

    const headGlow = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), cyanShellMat);
    headGlow.scale.set(0.95, 0.85, 1.22);
    headGlow.position.set(0, 0.82, -0.72);
    this.visual.add(headGlow);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 4), cyanShellMat);
      ear.position.set(side * 0.12, 1.02, -0.66);
      ear.rotation.z = side * -0.22;
      this.visual.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
      eye.position.set(side * 0.095, 0.85, -0.92);
      this.visual.add(eye);
    }

    this.legs = [];
    const legOffsets = [
      [-0.18, 0.42, -0.44],
      [0.18, 0.42, -0.44],
      [-0.18, 0.42, 0.42],
      [0.18, 0.42, 0.42]
    ];
    for (const [lx, ly, lz] of legOffsets) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.13), cyanShellMat);
      leg.position.set(lx, ly, lz);
      this.visual.add(leg);
      this.legs.push(leg);
    }

    this.tail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.72), cyanShellMat);
    this.tail.position.set(0, 0.78, 0.86);
    this.tail.rotation.x = 0.44;
    this.visual.add(this.tail);
  }

  reset(heroPos) {
    this.state = 'follow';
    this.autoCooldown = 1.6;
    this.stateTimer = 0;
    this.target = null;
    this.frenzyStrikesLeft = 0;
    this.root.position.set(heroPos.x - 1.5, 0, heroPos.z + 1.2);
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.root.visible = true;
  }

  triggerFrenzy(target, endPos, heroYaw) {
    this.state = 'frenzy_leap';
    this.stateTimer = 0;
    this.stateDuration = 0.25;
    this.startPos.copy(this.root.position);
    this.targetPos.copy(endPos);
    this.target = target || null;
    this.yaw = heroYaw;
    this.frenzyStrikesLeft = 3;
    this.frenzyTick = 0;
  }

  _getFollowSpot(player) {
    const yaw = player.yaw || 0;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);
    return new THREE.Vector3(
      player.position.x - rightX * 1.55 + backX * 1.15,
      0,
      player.position.z - rightZ * 1.55 + backZ * 1.15
    );
  }

  update(dt, elapsed, player, world, enemies, callbacks) {
    if (!player.isAlive()) {
      this.root.visible = false;
      return 0;
    }
    this.root.visible = true;

    let hitStop = 0;
    if (this.autoCooldown > 0) this.autoCooldown -= dt;

    if (this.state === 'frenzy_leap') {
      this.stateTimer += dt;
      const t = Math.min(1, this.stateTimer / this.stateDuration);
      this.root.position.lerpVectors(this.startPos, this.targetPos, t);
      this.visual.position.y = Math.sin(t * Math.PI) * 1.45;
      this.visual.rotation.x = Math.cos(t * Math.PI) * 0.25;
      if (Math.random() < 0.8) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 2, 'cyan', 4.5, 4);
      }
      if (t >= 1) {
        this.state = 'frenzy_claw';
        this.stateTimer = 0;
        this.frenzyTick = 0;
        this.visual.position.y = 0;
        this.visual.rotation.x = 0;
        this.vfx.spawnRing(this.root.position, { color: 0x28f5ff, startScale: 0.5, endScale: 4.4, duration: 0.36 });
        this.vfx.spawnRing(this.root.position, { color: 0x9b24ff, startScale: 0.4, endScale: 3.4, duration: 0.3 });
        this.audio.playHeavySlam?.();
      }
    } else if (this.state === 'frenzy_claw') {
      this.frenzyTick -= dt;
      if (this.frenzyTick <= 0 && this.frenzyStrikesLeft > 0) {
        this.frenzyStrikesLeft--;
        this.frenzyTick = 0.16;

        // Dash slightly around target cluster for multi-claw frenzy visual
        if (this.target && this.target.isAlive()) {
          const ang = (3 - this.frenzyStrikesLeft) * 2.1;
          this.root.position.set(
            this.target.position.x + Math.cos(ang) * 1.4,
            0,
            this.target.position.z + Math.sin(ang) * 1.4
          );
          const dx = this.target.position.x - this.root.position.x;
          const dz = this.target.position.z - this.root.position.z;
          this.yaw = Math.atan2(-dx, -dz);
        }

        const isFinalClaw = this.frenzyStrikesLeft === 0;
        this.vfx.spawnSlashArc(this.root.position, this.yaw, isFinalClaw ? 0.24 : -0.22, isFinalClaw ? 0xffd24a : 0x28f5ff, 1.75, this.frenzyStrikesLeft % 2 === 0);
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.85, 0)), 12, 'cyan', 7.5);
        this.audio.playBladeClang?.();

        const baseClawDmg = (isFinalClaw ? 72 : 46) * (player.dmgMult || 1) * (player.pounceDmgMult || 1) * (1 + ((player.weaponTier || 1) - 1) * 0.2);
        world?.damageBarrelInArea?.(this.root.position, 4.3, this.vfx, enemies, this.audio, callbacks?.onBarrelEnemyHit);
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          const d = Math.hypot(e.position.x - this.root.position.x, e.position.z - this.root.position.z);
          if (d <= 4.3 + (e.radius || 0.6)) {
            const { dmg, isCrit } = player.rollDamage(baseClawDmg);
            callbacks?.onPantherHitEnemy?.(e, dmg, isCrit || isFinalClaw, isFinalClaw);
            if (isFinalClaw) hitStop = 0.035;
          }
        }
      }

      if (this.frenzyStrikesLeft <= 0 && this.frenzyTick <= 0) {
        this.state = 'follow';
        this.autoCooldown = 2.6;
      }
    } else if (this.state === 'auto_leap') {
      this.stateTimer += dt;
      if (this.target && this.target.isAlive()) {
        this.targetPos.set(this.target.position.x, 0, this.target.position.z);
      }
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      this.yaw = Math.atan2(-dx, -dz);

      const t = Math.min(1, this.stateTimer / this.stateDuration);
      this.root.position.x += (dx / dist) * Math.min(dist, 22 * dt);
      this.root.position.z += (dz / dist) * Math.min(dist, 22 * dt);
      this.visual.position.y = Math.sin(t * Math.PI) * 0.95;

      if (dist <= 1.75 || t >= 1) {
        this.visual.position.y = 0;
        if (this.target && this.target.isAlive() && dist <= 3.2) {
          this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.18, 0x28f5ff, 1.35, false);
          this.vfx.spawnBurst(this.target.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 10, 'cyan', 6.5);
          this.audio.playSwing?.(2, false);
          const baseDmg = 30 * (player.dmgMult || 1) * (1 + ((player.weaponTier || 1) - 1) * 0.15);
          const { dmg, isCrit } = player.rollDamage(baseDmg);
          callbacks?.onPantherAllyHit?.(this.target, dmg, isCrit);
        }
        this.state = 'follow';
        this.autoCooldown = 3.2;
      }
    } else {
      // Autonomous follow + engage nearby threats
      const spot = this._getFollowSpot(player);
      const dx = spot.x - this.root.position.x;
      const dz = spot.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 22) {
        this.root.position.copy(spot);
      } else if (dist > 0.35) {
        const spd = Math.min(13.5, Math.max(4.5, dist * 4.5));
        this.root.position.x += (dx / dist) * spd * dt;
        this.root.position.z += (dz / dist) * spd * dt;
        const moveYaw = Math.atan2(-dx, -dz);
        this.yaw += shortestAngleDiff(this.yaw, moveYaw) * Math.min(1, dt * 12);
      } else {
        this.yaw += shortestAngleDiff(this.yaw, player.yaw || 0) * Math.min(1, dt * 10);
      }

      // Autonomous pounce trigger when enemy is near Hero
      if (this.autoCooldown <= 0) {
        let bestEnemy = null;
        let bestD = 14.5;
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
          if (d < bestD) {
            bestD = d;
            bestEnemy = e;
          }
        }
        if (bestEnemy) {
          this.target = bestEnemy;
          this.targetPos.copy(bestEnemy.position);
          this.state = 'auto_leap';
          this.stateTimer = 0;
          this.stateDuration = 0.36;
          this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 6, 'cyan', 4.0);
        }
      }
    }

    world?.resolveObstacles?.(this.root.position, 0.42);
    this.root.rotation.y = this.yaw;

    // Trot & tail animation
    const moving = this.state !== 'follow' || player.isMoving;
    this.walkPhase += dt * (moving ? 15 : 4.5);
    const stride = moving ? Math.sin(this.walkPhase) * 0.58 : Math.sin(this.walkPhase) * 0.08;
    this.legs[0].rotation.x = stride;
    this.legs[1].rotation.x = stride * 0.85;
    this.legs[2].rotation.x = -stride;
    this.legs[3].rotation.x = -stride * 0.85;
    this.tail.rotation.y = Math.sin(elapsed * 5.2) * 0.34;

    return hitStop;
  }
}
