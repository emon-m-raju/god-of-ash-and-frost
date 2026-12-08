import * as THREE from 'three';
import { getPantherFurMaps, getEyeTexture } from './textures.js';

const _cmpTmp = new THREE.Vector3();
const _cmpFollow = new THREE.Vector3();
const _cmpContactGeo = new THREE.CircleGeometry(0.58, 10);
_cmpContactGeo.rotateX(-Math.PI / 2);
const _cmpContactMat = new THREE.MeshBasicMaterial({
  color: 0x09120e,
  transparent: true,
  opacity: 0.4,
  depthWrite: false
});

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
  constructor(scene, vfx, audio, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.audio = audio;
    this.isMobile = Boolean(isMobile);

    this.root = new THREE.Group();
    scene.add(this.root);

    this.contactShadow = new THREE.Mesh(_cmpContactGeo, _cmpContactMat);
    this.contactShadow.position.y = 0.025;
    this.contactShadow.visible = this.isMobile;
    this.root.add(this.contactShadow);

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
    this.roarTimer = 0;
    this.victoryMode = false;
    this.level = 1;
    this.teamKills = 0;
    this.autoComboLeft = 0;
    this.autoComboTick = 0;
    this.tagTeamCooldown = 0;
    this.pendingHitStop = 0;
  }

  _buildMesh() {
    const furMaps = getPantherFurMaps();
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x1a152a,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.48,
      metalness: 0.16,
      emissive: new THREE.Color(0x0c2c44),
      emissiveIntensity: 0.28
    });
    const innerEarMat = new THREE.MeshStandardMaterial({
      color: 0x261d34,
      roughness: 0.7
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0x120f18,
      roughness: 0.32,
      metalness: 0.1
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0x9ef9ff,
      emissive: new THREE.Color(0x28f5ff),
      emissiveIntensity: 0.55,
      roughness: 0.2
    });
    this.clawMat = clawMat;
    const auraShellMat = new THREE.MeshBasicMaterial({
      color: 0x28f5ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.auraShellMat = auraShellMat;
    const eyeBallMat = new THREE.MeshBasicMaterial({ map: getEyeTexture(0x28f5ff) });
    const corneaMat = this.isMobile
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.25,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04
        });

    const castObj = (o) => {
      o.castShadow = !this.isMobile;
      o.receiveShadow = !this.isMobile;
      return o;
    };

    // Main arched spine container for supple breathing & leap arching
    this.spineGroup = new THREE.Group();
    this.spineGroup.position.set(0, 0.64, 0);
    this.visual.add(this.spineGroup);

    // Anatomical Feline Body via LatheGeometry rotated forward along -Z
    const bodyPts = [
      new THREE.Vector2(0.001, -0.58), // Tail base / rump
      new THREE.Vector2(0.145, -0.52),
      new THREE.Vector2(0.205, -0.34), // Muscular haunches
      new THREE.Vector2(0.155, -0.04), // Lithe narrow waist
      new THREE.Vector2(0.225, 0.28),  // Deep muscular ribcage
      new THREE.Vector2(0.215, 0.46),  // Broad shoulders
      new THREE.Vector2(0.135, 0.56),  // Neck base
      new THREE.Vector2(0.001, 0.58)
    ];
    const bodyGeo = new THREE.LatheGeometry(bodyPts, this.isMobile ? 10 : 12);
    bodyGeo.rotateX(-Math.PI / 2); // Map +Y axis forward toward -Z!

    const body = castObj(new THREE.Mesh(bodyGeo, furMat));
    body.scale.set(0.92, 1.04, 1.05);
    this.spineGroup.add(body);

    const auraBody = new THREE.Mesh(bodyGeo, auraShellMat);
    auraBody.scale.set(1.02, 1.12, 1.09);
    this.spineGroup.add(auraBody);

    // Evolving Runic Spine Crystals (unlock visually as Pet Level grows Lv.2 -> Lv.5!)
    this.spineRuneMat = new THREE.MeshBasicMaterial({ color: 0x28f5ff });
    this.spineRunes = [];
    for (let i = 0; i < 4; i++) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 - i * 0.006, 0), this.spineRuneMat);
      crystal.scale.set(0.65, 1.45, 0.9);
      crystal.position.set(0, 0.205 - i * 0.015, -0.3 + i * 0.22);
      crystal.rotation.x = -0.38;
      crystal.visible = false;
      this.spineGroup.add(crystal);
      this.spineRunes.push(crystal);
    }

    // Muscular sculpted shoulder & haunch masses
    for (const s of [-1, 1]) {
      const shoulder = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), furMat));
      shoulder.scale.set(0.82, 1.15, 1.08);
      shoulder.position.set(s * 0.14, 0.01, -0.36);
      this.spineGroup.add(shoulder);

      const haunch = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), furMat));
      haunch.scale.set(0.82, 1.18, 1.12);
      haunch.position.set(s * 0.13, 0.02, 0.36);
      this.spineGroup.add(haunch);
    }

    // Neck & Sculpted Feline Predator Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.18, -0.58);
    this.spineGroup.add(this.headGroup);

    const neck = castObj(new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.145, 0.26, 12), furMat));
    neck.rotation.x = 0.65;
    neck.position.set(0, -0.07, 0.08);
    this.headGroup.add(neck);

    const skull = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), furMat));
    skull.scale.set(0.96, 0.86, 1.15);
    skull.position.set(0, 0.02, -0.04);
    this.headGroup.add(skull);

    const muzzle = castObj(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.108, 0.17, 12), furMat));
    muzzle.rotation.x = Math.PI / 2;
    muzzle.scale.set(1.0, 1.0, 0.78);
    muzzle.position.set(0, -0.025, -0.21);
    this.headGroup.add(muzzle);

    const lowerJaw = castObj(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.088, 0.15, 10), furMat));
    lowerJaw.rotation.x = Math.PI / 2;
    lowerJaw.scale.set(0.92, 1.0, 0.55);
    lowerJaw.position.set(0, -0.075, -0.19);
    this.headGroup.add(lowerJaw);

    const nosePad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.028, 0), noseMat);
    nosePad.scale.set(1.2, 0.78, 0.8);
    nosePad.position.set(0, -0.005, -0.295);
    this.headGroup.add(nosePad);

    // Pointed Ears + Fangs + Multi-Layer Glowing Cyan Eyes
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const ear = castObj(new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.145, 6), furMat));
      ear.position.set(side * 0.105, 0.17, -0.01);
      ear.rotation.z = side * -0.24;
      ear.rotation.x = 0.15;
      this.headGroup.add(ear);

      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 5), innerEarMat);
      earIn.position.set(side * 0.105, 0.16, -0.022);
      earIn.rotation.z = side * -0.24;
      earIn.rotation.x = 0.15;
      this.headGroup.add(earIn);

      const eyeSocket = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x090810 })
      );
      eyeSocket.position.set(side * 0.076, 0.045, -0.168);
      this.headGroup.add(eyeSocket);

      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeBallMat);
      eyeBall.position.set(side * 0.076, 0.045, -0.174);
      eyeBall.rotation.y = -Math.PI / 2;
      this.headGroup.add(eyeBall);

      const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.0275, 10, 10), corneaMat);
      cornea.position.copy(eyeBall.position);
      this.headGroup.add(cornea);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 5), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.044, -0.062, -0.255);
      this.headGroup.add(fang);
    }

    // 4 Articulated 2-Joint Feline Limbs + Padded Paws & Claws
    const makePantherLegGeo = (rTop, rBot, len) => {
      const pts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(rTop, 0.05 * len),
        new THREE.Vector2(rTop * 0.85, 0.55 * len),
        new THREE.Vector2(rBot, len)
      ];
      const g = new THREE.LatheGeometry(pts, 10);
      g.translate(0, -len, 0);
      return g;
    };
    const upperLegGeo = makePantherLegGeo(0.075, 0.052, 0.28);
    const lowerLegGeo = makePantherLegGeo(0.050, 0.036, 0.27);
    const pawGeo = new THREE.SphereGeometry(0.058, 8, 6);
    const clawGeo = new THREE.ConeGeometry(0.008, 0.038, 4);

    this.limbs = [];
    const legOffsets = [
      [-0.16, 0.56, -0.38, -0.25], // Front Left
      [0.16, 0.56, -0.38, -0.25],  // Front Right
      [-0.15, 0.58, 0.36, 0.25],   // Back Left
      [0.15, 0.58, 0.36, 0.25]     // Back Right
    ];
    for (const [lx, ly, lz, restUpper] of legOffsets) {
      const hip = new THREE.Group();
      hip.position.set(lx, ly, lz);
      this.visual.add(hip);
      hip.add(castObj(new THREE.Mesh(upperLegGeo, furMat)));

      const knee = new THREE.Group();
      knee.position.set(0, -0.26, 0);
      hip.add(knee);
      knee.add(castObj(new THREE.Mesh(lowerLegGeo, furMat)));

      const paw = castObj(new THREE.Mesh(pawGeo, furMat));
      paw.scale.set(0.95, 0.52, 1.35);
      paw.position.set(0, -0.27, -0.03);
      knee.add(paw);

      for (const cx of [-0.022, 0, 0.022]) {
        const claw = new THREE.Mesh(clawGeo, clawMat);
        claw.rotation.x = -Math.PI * 0.42;
        claw.position.set(cx, -0.275, -0.095);
        knee.add(claw);
      }

      this.limbs.push({ hip, knee, restUpper });
    }

    // Chained 4-Segment S-Curve Feline Tail
    this.tailSegs = [];
    let parentTail = this.spineGroup;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      if (i === 0) seg.position.set(0, 0.06, 0.54);
      else seg.position.set(0, 0, 0.21);
      parentTail.add(seg);

      const rStart = 0.052 - i * 0.009;
      const rEnd = Math.max(0.015, rStart - 0.009);
      const tMesh = castObj(new THREE.Mesh(new THREE.CylinderGeometry(rEnd, rStart, 0.23, 8), furMat));
      tMesh.rotation.x = Math.PI / 2;
      tMesh.position.z = 0.11;
      seg.add(tMesh);

      if (i === 3) {
        const tipAura = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), auraShellMat);
        tipAura.position.z = 0.22;
        seg.add(tipAura);
      }

      this.tailSegs.push(seg);
      parentTail = seg;
    }
  }

  reset(heroPos) {
    this.state = 'follow';
    this.autoCooldown = 1.2;
    this.stateTimer = 0;
    this.target = null;
    this.frenzyStrikesLeft = 0;
    this.autoComboLeft = 0;
    this.tagTeamCooldown = 0;
    this.pendingHitStop = 0;
    this.roarTimer = 0;
    this.victoryMode = false;
    this.level = 1;
    this.teamKills = 0;
    this._syncLevelVisuals();
    this.root.position.set(heroPos.x - 1.5, 0, heroPos.z + 1.2);
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.root.visible = true;
  }

  _syncLevelVisuals() {
    const lv = Math.max(1, Math.min(5, this.level || 1));
    this.visual.scale.setScalar(1 + (lv - 1) * 0.05);
    if (this.auraShellMat) {
      this.auraShellMat.color.setHex(lv >= 4 ? 0xffd24a : 0x28f5ff);
      this.auraShellMat.opacity = 0.14 + (lv - 1) * 0.055;
    }
    if (this.spineRuneMat) {
      this.spineRuneMat.color.setHex(lv >= 3 ? 0xffd24a : 0x28f5ff);
    }
    if (this.clawMat) {
      this.clawMat.emissive.setHex(lv >= 3 ? 0xffbf38 : 0x28f5ff);
    }
    if (this.spineRunes) {
      for (let i = 0; i < this.spineRunes.length; i++) {
        this.spineRunes[i].visible = lv >= 2 && i < lv;
      }
    }
  }

  addLevel(delta = 1) {
    const prev = this.level;
    this.level = Math.min(5, Math.max(1, this.level + delta));
    if (this.level > prev) {
      this._syncLevelVisuals();
      this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.4, endScale: 4.0, duration: 0.45 });
      this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, 0.9, this.root.position.z), 18, 'gold', 7.5);
      this.vfx.spawnCallout(_cmpTmp.set(this.root.position.x, 1.8, this.root.position.z), `PANTHER EVOLVED · PET LV.${this.level}!`, 'callout-parry', 1.35);
      this.audio?.playUpgrade?.();
      return true;
    }
    return false;
  }

  registerTeamKill() {
    this.teamKills++;
    const targetLv = Math.min(5, 1 + Math.floor(this.teamKills / 3));
    if (targetLv > this.level) {
      this.addLevel(targetLv - this.level);
    }
  }

  getDamageMultiplier() {
    return 1 + (Math.max(1, this.level) - 1) * 0.22;
  }

  triggerTagTeamFinisher(target, player, callbacks) {
    if (!target || !target.isAlive() || this.tagTeamCooldown > 0) return false;
    this.tagTeamCooldown = 1.6;
    const dx = target.position.x - this.root.position.x;
    const dz = target.position.z - this.root.position.z;
    const ang = Math.atan2(dx, dz) + Math.PI;
    this.root.position.set(
      target.position.x + Math.sin(ang) * 1.5,
      0,
      target.position.z + Math.cos(ang) * 1.5
    );
    this.yaw = Math.atan2(-(target.position.x - this.root.position.x), -(target.position.z - this.root.position.z));
    this.root.rotation.y = this.yaw;

    this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.25, 0xffd24a, 1.85, false);
    this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.25, 0x28f5ff, 1.85, true);
    this.vfx.spawnRing(target.position, { color: 0xffd24a, startScale: 0.4, endScale: 3.6, duration: 0.35 });
    this.vfx.spawnCallout(_cmpTmp.set(target.position.x, 2.2, target.position.z), 'TAG-TEAM FINISHER!', 'callout-parry', 1.05);
    this.audio?.playPantherPounce?.();
    this.pendingHitStop = 0.04;

    const dmg = Math.round(129 * this.getDamageMultiplier() * (player?.dmgMult || 1));
    callbacks?.onPantherTagTeamHit?.(target, dmg);
    return true;
  }

  triggerRoar() {
    this.roarTimer = 0.85;
    this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.3, endScale: 2.8, duration: 0.35 });
    this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, this.root.position.y + 0.9, this.root.position.z), 14, 'gold', 6.5);
  }

  triggerLaunchJump() {
    this.state = 'follow';
    this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, this.root.position.y + 0.5, this.root.position.z), 10, 'cyan', 5.5);
  }

  poseVictory(elapsed, daisPos) {
    this.victoryMode = true;
    this.root.visible = true;
    this.root.position.set(daisPos.x - 1.35, 0.7, daisPos.z + 0.35);
    this.yaw = 0.25;
    this.root.rotation.y = this.yaw;
    this.visual.position.y = 0;
    this.visual.rotation.set(0, 0, 0);
    const breath = Math.sin(elapsed * 2.4);
    if (this.spineGroup) this.spineGroup.position.y = 0.64 + breath * 0.012;
    if (this.headGroup) {
      this.headGroup.rotation.x = -0.14 + breath * 0.04;
      this.headGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.14;
    }
    if (this.tailSegs) {
      for (let i = 0; i < this.tailSegs.length; i++) {
        this.tailSegs[i].rotation.y = Math.sin(elapsed * 3.2 - i * 0.8) * (0.2 + i * 0.05);
        this.tailSegs[i].rotation.x = -0.18;
      }
    }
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
    return _cmpFollow.set(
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

    let hitStop = this.pendingHitStop || 0;
    this.pendingHitStop = 0;
    const isFever = Boolean(player.feverTimer > 0);
    const speedMul = (isFever ? 1.45 : 1.0) * (1 + (this.level - 1) * 0.08);
    if (this.autoCooldown > 0) this.autoCooldown -= dt * speedMul;
    if (this.tagTeamCooldown > 0) this.tagTeamCooldown = Math.max(0, this.tagTeamCooldown - dt);
    if (this.roarTimer > 0) this.roarTimer = Math.max(0, this.roarTimer - dt);

    // Synchronize panther aerial altitude alongside Hero during Launch Pad jumps
    const followLaunch = Boolean(player.launchAirborne || player.position.y > 0.25);

    if (this.state === 'frenzy_leap') {
      this.stateTimer += dt;
      const t = Math.min(1, this.stateTimer / this.stateDuration);
      this.root.position.lerpVectors(this.startPos, this.targetPos, t);
      this.visual.position.y = Math.sin(t * Math.PI) * 1.45;
      this.visual.rotation.x = Math.cos(t * Math.PI) * 0.25;
      if (Math.random() < 0.8) {
        this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, this.root.position.y + 0.7, this.root.position.z), 2, 'cyan', 4.5, 4);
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
        this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, this.root.position.y + 0.85, this.root.position.z), 12, 'cyan', 7.5);
        this.audio.playBladeClang?.();

        const baseClawDmg = (isFinalClaw ? 142 : 92) * this.getDamageMultiplier() * (player.dmgMult || 1) * (player.pounceDmgMult || 1) * (1 + ((player.weaponTier || 1) - 1) * 0.2);
        world?.damageBarrelInArea?.(this.root.position, 4.3, this.vfx, enemies, this.audio, callbacks?.onBarrelEnemyHit);
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          if (e.isVoidKing && e.shieldCrystals?.length) {
            for (const cr of e.shieldCrystals) {
              if (cr.alive && Math.hypot(cr.pos.x - this.root.position.x, cr.pos.z - this.root.position.z) <= 5.5) {
                e.hitShieldCrystal(cr, baseClawDmg, this.audio);
              }
            }
          }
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
      this.stateTimer += dt * speedMul;
      if (this.target && this.target.isAlive()) {
        this.targetPos.set(this.target.position.x, 0, this.target.position.z);
      }
      const dx = this.targetPos.x - this.root.position.x;
      const dz = this.targetPos.z - this.root.position.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      this.yaw = Math.atan2(-dx, -dz);

      const t = Math.min(1, this.stateTimer / this.stateDuration);
      this.root.position.x += (dx / dist) * Math.min(dist, 28 * speedMul * dt);
      this.root.position.z += (dz / dist) * Math.min(dist, 28 * speedMul * dt);
      this.visual.position.y = Math.sin(t * Math.PI) * 1.0;

      if (dist <= 1.85 || t >= 1) {
        this.visual.position.y = 0;
        this.state = 'auto_combo';
        this.autoComboLeft = 2;
        this.autoComboTick = 0;
      }
    } else if (this.state === 'auto_combo') {
      this.autoComboTick -= dt * speedMul;
      if (this.autoComboTick <= 0 && this.autoComboLeft > 0) {
        this.autoComboLeft--;
        this.autoComboTick = 0.14;
        if (this.target && this.target.isAlive()) {
          const dx = this.target.position.x - this.root.position.x;
          const dz = this.target.position.z - this.root.position.z;
          const dist = Math.hypot(dx, dz);
          this.yaw = Math.atan2(-dx, -dz);
          if (dist <= 4.0) {
            const isBite = this.autoComboLeft === 0;
            this.vfx.spawnSlashArc(this.root.position, this.yaw, isBite ? -0.22 : 0.22, isBite ? 0xffd24a : 0x28f5ff, 1.45, isBite);
            this.vfx.spawnBurst(_cmpTmp.set(this.target.position.x, 1.0, this.target.position.z), 10, isBite ? 'gold' : 'cyan', 6.5);
            this.audio.playSwing?.(isBite ? 3 : 2, isBite);
            if (this.target.isVoidKing && this.target.shieldCrystals?.length) {
              for (const cr of this.target.shieldCrystals) {
                if (cr.alive) {
                  this.target.hitShieldCrystal(cr, 52, this.audio);
                  break;
                }
              }
            }
            const baseDmg = (isBite ? 96 : 63) * this.getDamageMultiplier() * (player.dmgMult || 1) * (1 + ((player.weaponTier || 1) - 1) * 0.15);
            const { dmg, isCrit } = player.rollDamage(baseDmg);
            callbacks?.onPantherAllyHit?.(this.target, dmg, isCrit || isBite);
          }
        }
      }
      if (this.autoComboLeft <= 0 || !this.target || !this.target.isAlive()) {
        this.state = 'follow';
        this.autoCooldown = Math.max(0.55, 1.75 - (this.level - 1) * 0.18);
      }
    } else {
      // Autonomous follow + engage nearby threats (18m lethal detection + priority Hero target assist)
      const spot = this._getFollowSpot(player);
      const dx = spot.x - this.root.position.x;
      const dz = spot.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 22) {
        this.root.position.copy(spot);
      } else if (dist > 0.35) {
        const spd = Math.min(16.5, Math.max(5.5, dist * 5.0)) * speedMul;
        this.root.position.x += (dx / dist) * spd * dt;
        this.root.position.z += (dz / dist) * spd * dt;
        const moveYaw = Math.atan2(-dx, -dz);
        this.yaw += shortestAngleDiff(this.yaw, moveYaw) * Math.min(1, dt * 12);
      } else {
        this.yaw += shortestAngleDiff(this.yaw, player.yaw || 0) * Math.min(1, dt * 10);
      }

      if (this.autoCooldown <= 0) {
        let bestEnemy = null;
        const heroTarget = player.lastAttackedTarget;
        if (heroTarget && heroTarget.isAlive() && Math.hypot(heroTarget.position.x - player.position.x, heroTarget.position.z - player.position.z) <= 18.0) {
          bestEnemy = heroTarget;
        } else {
          let bestScore = Infinity;
          for (const e of enemies) {
            if (!e.isAlive()) continue;
            const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
            const maxRange = e.isBoss ? 24.0 : 18.0;
            const score = e.isBoss || e.isBounty ? d * 0.65 : d;
            if (d < maxRange && score < bestScore) {
              bestScore = score;
              bestEnemy = e;
            }
          }
        }
        if (bestEnemy) {
          this.target = bestEnemy;
          this.targetPos.copy(bestEnemy.position);
          this.state = 'auto_leap';
          this.stateTimer = 0;
          this.stateDuration = 0.28;
          this.vfx.spawnBurst(_cmpTmp.set(this.root.position.x, 0.6, this.root.position.z), 6, 'cyan', 4.5);
        }
      }
    }

    world?.resolveObstacles?.(this.root.position, 0.42);
    this.root.position.y = followLaunch ? Math.max(0, player.position.y - 0.15) : 0;
    this.root.rotation.y = this.yaw;

    // Quadruped trot, spine arch, head stabilization & S-curve tail animation
    const moving = this.state !== 'follow' || player.isMoving;
    const isLeaping = this.state === 'frenzy_leap' || this.state === 'auto_leap' || followLaunch;
    this.walkPhase += dt * (isLeaping ? 18 : moving ? 15 : 4.2);

    const stride = moving ? Math.sin(this.walkPhase) * 0.56 : Math.sin(this.walkPhase) * 0.06;
    const kneeFlex = moving ? Math.max(0, -Math.cos(this.walkPhase)) * 0.48 + 0.16 : 0.22;
    const kneeFlexR = moving ? Math.max(0, Math.cos(this.walkPhase)) * 0.48 + 0.16 : 0.22;

    if (isLeaping) {
      this.limbs[0].hip.rotation.x = 0.65;
      this.limbs[1].hip.rotation.x = 0.65;
      this.limbs[2].hip.rotation.x = -0.68;
      this.limbs[3].hip.rotation.x = -0.68;
      this.limbs[0].knee.rotation.x = -0.45;
      this.limbs[1].knee.rotation.x = -0.45;
      this.limbs[2].knee.rotation.x = 0.35;
      this.limbs[3].knee.rotation.x = 0.35;
    } else {
      this.limbs[0].hip.rotation.x = stride + this.limbs[0].restUpper;
      this.limbs[1].hip.rotation.x = stride * 0.82 + this.limbs[1].restUpper;
      this.limbs[2].hip.rotation.x = -stride + this.limbs[2].restUpper;
      this.limbs[3].hip.rotation.x = -stride * 0.82 + this.limbs[3].restUpper;
      this.limbs[0].knee.rotation.x = -kneeFlex;
      this.limbs[1].knee.rotation.x = -kneeFlex;
      this.limbs[2].knee.rotation.x = kneeFlexR * 0.65;
      this.limbs[3].knee.rotation.x = kneeFlexR * 0.65;
    }

    const spineBreath = Math.sin(elapsed * 2.8);
    if (this.spineGroup) {
      this.spineGroup.position.y = 0.64 + (moving ? Math.abs(Math.cos(this.walkPhase)) * 0.045 : spineBreath * 0.012);
      this.spineGroup.rotation.x = isLeaping ? 0.12 : moving ? Math.cos(this.walkPhase) * 0.06 : 0;
    }
    if (this.headGroup) {
      const roarTilt = this.roarTimer > 0 ? 0.42 * Math.sin((this.roarTimer / 0.85) * Math.PI) : 0;
      this.headGroup.rotation.x = -0.06 + roarTilt + (moving ? -Math.cos(this.walkPhase) * 0.05 : spineBreath * 0.03);
      this.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.08;
    }
    if (this.tailSegs) {
      for (let i = 0; i < this.tailSegs.length; i++) {
        this.tailSegs[i].rotation.y = Math.sin(elapsed * (moving ? 6.5 : 3.8) - i * 0.82) * (0.22 + i * 0.05);
        this.tailSegs[i].rotation.x = -0.18 + Math.cos(elapsed * 3.2 - i * 0.6) * 0.12;
      }
    }

    return hitStop;
  }
}
