import * as THREE from 'three';
import { createShieldTexture, createGlowSpriteTexture } from './textures.js';
import { ARENA_RADIUS } from './environment.js';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Builds an iconic stylized battle axe mesh (used both in-hand and as thrown projectile).
 */
function buildAxeMesh(scale = 1) {
  const axe = new THREE.Group();
  axe.scale.setScalar(scale);

  const haftMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c24,
    roughness: 0.78,
    metalness: 0.1
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x8d99ab,
    roughness: 0.32,
    metalness: 0.85
  });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x74ecff });

  // Shaft
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 1.32, 8), haftMat);
  haft.position.y = 0.48;
  haft.castShadow = true;
  axe.add(haft);

  // Pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), metalMat);
  pommel.position.y = -0.18;
  axe.add(pommel);

  // Axe Collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), metalMat);
  collar.position.y = 1.02;
  axe.add(collar);

  // Curved Heavy Blade (points along -Z forward)
  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.42), metalMat);
  bladeBody.position.set(0, 1.04, -0.22);
  bladeBody.rotation.x = 0.14;
  bladeBody.castShadow = true;
  axe.add(bladeBody);

  // Glowing frost-rune cutting edge
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.50, 0.09), runeMat);
  edge.position.set(0, 1.04, -0.43);
  edge.rotation.x = 0.14;
  axe.add(edge);

  // Glowing rune glyph on collar
  const runeDot = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), runeMat);
  runeDot.position.set(0.05, 1.02, -0.09);
  axe.add(runeDot);

  return axe;
}

/**
 * Builds a Twin Blade of Ash (curved volcanic steel chaos-blade with glowing magma edge & bronze guard).
 */
function buildAshBladeMesh(scale = 1) {
  const blade = new THREE.Group();
  blade.scale.setScalar(scale);

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x3b2318,
    roughness: 0.72,
    metalness: 0.25
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xd19a45,
    roughness: 0.34,
    metalness: 0.82
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.38,
    metalness: 0.82
  });
  const magmaEdgeMat = new THREE.MeshBasicMaterial({
    color: 0xff6e1f
  });
  const magmaCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffcf6e
  });

  // Hilt & Chain Pommel Ring
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.32, 8), gripMat);
  grip.position.y = 0.08;
  blade.add(grip);

  const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 12), bronzeMat);
  pommelRing.position.y = -0.1;
  blade.add(pommelRing);

  // Winged Bronze Crossguard
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.28), bronzeMat);
  guard.position.set(0, 0.25, -0.02);
  blade.add(guard);

  // Wide Flared Volcanic Steel Fuller (curved forward along -Z)
  const fullerLower = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.42, 0.18), darkIronMat);
  fullerLower.position.set(0, 0.48, -0.04);
  fullerLower.castShadow = true;
  blade.add(fullerLower);

  const fullerUpper = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.27), darkIronMat);
  fullerUpper.position.set(0, 0.86, -0.11);
  fullerUpper.rotation.x = 0.18;
  fullerUpper.castShadow = true;
  blade.add(fullerUpper);

  // Glowing Molten Magma Cutting Edges & Hooked Barb
  const edgeLower = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.055), magmaEdgeMat);
  edgeLower.position.set(0, 0.48, -0.14);
  blade.add(edgeLower);

  const edgeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.46, 0.075), magmaEdgeMat);
  edgeUpper.position.set(0, 0.87, -0.25);
  edgeUpper.rotation.x = 0.18;
  blade.add(edgeUpper);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 4), magmaCoreMat);
  tip.position.set(0, 1.13, -0.24);
  tip.rotation.x = -0.32;
  blade.add(tip);

  const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), magmaCoreMat);
  runeCore.position.set(0, 0.66, -0.11);
  blade.add(runeCore);

  return blade;
}

export class Player {
  constructor(scene, vfx, audio) {
    this.scene = scene;
    this.vfx = vfx;
    this.audio = audio;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this._buildWarriorModel();

    // Glowing axe aura (finisher windup / rage)
    this.axeGlowMat = new THREE.SpriteMaterial({
      map: createGlowSpriteTexture(),
      color: 0xbff6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.axeGlow = new THREE.Sprite(this.axeGlowMat);
    this.axeGlow.position.set(0, 1.04, -0.32);
    this.axeGlow.scale.set(1.3, 1.3, 1);
    this.axeGlow.visible = false;
    this.axeInHand.add(this.axeGlow);
    this.axeGlowLevel = 0;

    // World projectile axe
    this.worldAxe = buildAxeMesh(1.12);
    this.worldAxe.visible = false;
    scene.add(this.worldAxe);

    // Subtle glowing tether line when recalling
    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3()
    ]);
    const tetherMat = new THREE.LineBasicMaterial({
      color: 0x76ecff,
      transparent: true,
      opacity: 0.55
    });
    this.recallLine = new THREE.Line(tetherGeo, tetherMat);
    this.recallLine.visible = false;
    scene.add(this.recallLine);

    // Fiery Magma Chain-Hook Grapple Line & Spear Tip (Twin Blades Stance)
    const chainGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3()
    ]);
    const chainMat = new THREE.LineBasicMaterial({
      color: 0xff7a22,
      transparent: true,
      opacity: 0.92
    });
    this.chainLine = new THREE.Line(chainGeo, chainMat);
    this.chainLine.visible = false;
    scene.add(this.chainLine);

    this.chainTip = buildAshBladeMesh(0.75);
    this.chainTip.visible = false;
    scene.add(this.chainTip);

    this.baseParryWindow = 0.25;

    // Reusable Frost-Fire Runic Shockwave Wave mesh
    this.runicWaveGroup = new THREE.Group();
    const waveFrostMat = new THREE.MeshBasicMaterial({
      color: 0x76ecff,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    const waveFireMat = new THREE.MeshBasicMaterial({
      color: 0xff7024,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const crescent = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.2, 20, 1, -Math.PI / 2 - Math.PI * 0.44, Math.PI * 0.88),
      waveFrostMat
    );
    crescent.rotation.x = Math.PI / 2;
    crescent.position.y = 0.22;
    this.runicWaveGroup.add(crescent);

    const spikeGeo = new THREE.ConeGeometry(0.28, 1.35, 5);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(spikeGeo, i % 2 === 0 ? waveFrostMat : waveFireMat);
      spike.position.set(i * 0.72, 0.68, -1.6 + Math.abs(i) * 0.22);
      spike.rotation.x = -0.22;
      this.runicWaveGroup.add(spike);
    }
    this.runicWaveGroup.visible = false;
    scene.add(this.runicWaveGroup);

    this.reset();
  }

  _buildWarriorModel() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99c7c, roughness: 0.72 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x3b4352, roughness: 0.42, metalness: 0.72 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xc99646, roughness: 0.36, metalness: 0.8 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x8e2422, roughness: 0.78 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2f, roughness: 0.92, flatShading: true });
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x241d1a, roughness: 0.9 });

    // Torso
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 1.05;
    this.visual.add(this.torsoGroup);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.76, 0.40), armorMat);
    chest.castShadow = true;
    this.torsoGroup.add(chest);

    // Belt + crimson waist tassets
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), bronzeMat);
    belt.position.y = -0.34;
    this.torsoGroup.add(belt);

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.36, 8), clothMat);
    skirt.position.y = -0.52;
    skirt.castShadow = true;
    this.torsoGroup.add(skirt);

    // Shoulder Fur Mantle & Pauldrons
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.46), furMat);
    mantle.position.y = 0.34;
    mantle.castShadow = true;
    this.torsoGroup.add(mantle);

    const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), bronzeMat);
    pauldronL.position.set(-0.42, 0.28, 0);
    pauldronL.scale.set(1, 0.85, 1.1);
    this.torsoGroup.add(pauldronL);

    const pauldronR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), bronzeMat);
    pauldronR.position.set(0.42, 0.28, 0);
    pauldronR.scale.set(1, 0.85, 1.1);
    this.torsoGroup.add(pauldronR);

    // Crimson back cape/sash (+Z is warrior's back)
    this.cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.05), clothMat);
    this.cape.position.set(0, -0.05, 0.24);
    this.cape.rotation.x = -0.12;
    this.cape.castShadow = true;
    this.torsoGroup.add(this.cape);

    // Stowed Weapons on Warrior's Back (visible for whichever weapon isn't currently active!)
    this.stowedAxe = buildAxeMesh(0.86);
    this.stowedAxe.position.set(-0.18, -0.18, 0.27);
    this.stowedAxe.rotation.set(0.1, Math.PI * 0.5, 0.62);
    this.stowedAxe.visible = false;
    this.torsoGroup.add(this.stowedAxe);

    this.stowedBlades = new THREE.Group();
    const sbL = buildAshBladeMesh(0.76);
    sbL.position.set(-0.14, -0.12, 0.28);
    sbL.rotation.set(0.08, Math.PI * 0.5, 0.58);
    const sbR = buildAshBladeMesh(0.76);
    sbR.position.set(0.14, -0.12, 0.28);
    sbR.rotation.set(-0.08, -Math.PI * 0.5, -0.58);
    this.stowedBlades.add(sbL, sbR);
    this.torsoGroup.add(this.stowedBlades);

    // Head (-Z is warrior's front)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.56, 0);
    this.torsoGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.30), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.24, 6), beardMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.14, -0.09);
    this.headGroup.add(beard);

    const helmBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.32), bronzeMat);
    helmBand.position.y = 0.09;
    this.headGroup.add(helmBand);

    // Right Arm + Battle Axe
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.44, 0.26, 0);
    this.torsoGroup.add(this.rightArm);

    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), skinMat);
    rArmMesh.position.y = -0.22;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    const rGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.20), bronzeMat);
    rGauntlet.position.y = -0.44;
    this.rightArm.add(rGauntlet);

    this.axeInHand = buildAxeMesh(1.0);
    this.axeInHand.position.set(0, -0.48, -0.1);
    this.axeInHand.rotation.x = -Math.PI * 0.46;
    this.rightArm.add(this.axeInHand);

    this.bladeRight = buildAshBladeMesh(0.95);
    this.bladeRight.position.set(0, -0.46, -0.08);
    this.bladeRight.rotation.x = -Math.PI * 0.46;
    this.bladeRight.visible = false;
    this.rightArm.add(this.bladeRight);

    // Left Arm + Guardian Shield + Left Twin Blade
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.44, 0.26, 0);
    this.torsoGroup.add(this.leftArm);

    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), skinMat);
    lArmMesh.position.y = -0.22;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    const lGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.20), bronzeMat);
    lGauntlet.position.y = -0.44;
    this.leftArm.add(lGauntlet);

    this.bladeLeft = buildAshBladeMesh(0.95);
    this.bladeLeft.position.set(0, -0.46, -0.08);
    this.bladeLeft.rotation.x = -Math.PI * 0.46;
    this.bladeLeft.visible = false;
    this.leftArm.add(this.bladeLeft);

    // Collapsible Guardian Shield on left forearm
    this.shieldGroup = new THREE.Group();
    this.shieldGroup.position.set(-0.14, -0.34, -0.04);
    this.shieldGroup.rotation.y = -Math.PI / 2;
    this.leftArm.add(this.shieldGroup);

    const shieldTex = createShieldTexture();
    const shieldDiscMat = new THREE.MeshStandardMaterial({
      map: shieldTex,
      roughness: 0.36,
      metalness: 0.7
    });
    this.shieldDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 16), shieldDiscMat);
    this.shieldDisc.rotation.x = Math.PI / 2;
    this.shieldDisc.castShadow = true;
    this.shieldGroup.add(this.shieldDisc);

    this.shieldEnergyMat = new THREE.MeshBasicMaterial({
      color: 0xffcf5c,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide
    });
    this.shieldEnergyRing = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.56, 20), this.shieldEnergyMat);
    this.shieldEnergyRing.position.z = 0.04;
    this.shieldGroup.add(this.shieldEnergyRing);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.17, 0.72, 0);
    this.visual.add(this.leftLeg);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.24), armorMat);
    lLegMesh.position.y = -0.34;
    lLegMesh.castShadow = true;
    this.leftLeg.add(lLegMesh);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.17, 0.72, 0);
    this.visual.add(this.rightLeg);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.24), armorMat);
    rLegMesh.position.y = -0.34;
    rLegMesh.castShadow = true;
    this.rightLeg.add(rLegMesh);

    // Rage floor aura ring
    const rageMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.rageRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.08, 24), rageMat);
    this.rageRing.rotation.x = -Math.PI / 2;
    this.rageRing.position.y = 0.06;
    this.rageRing.visible = false;
    this.root.add(this.rageRing);
  }

  reset() {
    this.root.position.set(0, 0, 7);
    this.yaw = 0; // facing arena center (toward -Z)
    this.root.rotation.y = this.yaw;

    this.upgrades = { sharpen: 0, armor: 0, runic: 0 };
    this.maxHp = 100;
    this.hp = 100;
    this.executeTarget = null;
    this.lungeFrom = new THREE.Vector3();
    this.lungeTo = new THREE.Vector3();
    this.rage = 0;
    this.maxRage = 100;
    this.rageActive = false;
    this.rageTimer = 0;

    this.state = 'idle'; // idle | attack | dodge | hurt | dead
    this.stateTimer = 0;
    this.stateDuration = 0;

    // Attack info
    this.attackKind = null; // light1 | light2 | light3 | heavy | punch1 | shieldbash | throw
    this.attackHitFired = false;
    this.attackHitTime = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.comboBuffered = false;
    this.heavyBuffered = false;

    // Dodge
    this.dodgeDir = new THREE.Vector3(0, 0, -1);
    this.dodgeCooldown = 0;
    this.invulnTimer = 0;

    // Runic Ground Slam (10s Cooldown)
    this.runicMaxCooldown = 10.0;
    this.runicCooldown = 0;
    this.runicWave = {
      active: false,
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, -1),
      life: 0,
      maxLife: 0.72,
      hitSet: new Set()
    };
    this.runicWaveGroup.visible = false;

    // Shield & Parry
    this.blocking = false;
    this.wasShieldPressed = false;
    this.parryWindowTimer = 0;
    this.parryTapCooldown = 0;
    this.shieldScale = 0.55;

    // Dual Weapon Stance: 'axe' (Frost Leviathan Axe) | 'blades' (Twin Blades of Ash)
    this.weaponStance = 'axe';

    // Axe throw / embed / recall
    this.axeState = 'held'; // held | flying | embedded_ground | embedded_enemy | returning
    this.axePos = new THREE.Vector3();
    this.axeVel = new THREE.Vector3();
    this.axeFlyTime = 0;
    this.axeHitSet = new Set();
    this.embeddedEnemy = null;
    this.embeddedLocalOffset = new THREE.Vector3(0, 1.2, 0.25);
    this.axeInHand.visible = true;
    this.bladeRight.visible = false;
    this.bladeLeft.visible = false;
    this.stowedAxe.visible = false;
    this.stowedBlades.visible = true;
    this.worldAxe.visible = false;
    this.recallLine.visible = false;

    // Fiery Chain-Hook Grapple state (Twin Blades stance)
    this.chainGrapple = {
      active: false,
      phase: 'idle', // idle | extending | pulling_enemy | dashing_player
      timer: 0,
      duration: 0.22,
      tipPos: new THREE.Vector3(),
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      targetEnemy: null
    };
    this.chainLine.visible = false;
    this.chainTip.visible = false;

    this.walkPhase = 0;
    this.hitFlashTimer = 0;
    this.isMoving = false;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
  }

  get position() {
    return this.root.position;
  }

  isAlive() {
    return this.hp > 0 && this.state !== 'dead';
  }

  get damageMult() {
    return 1 + 0.2 * this.upgrades.sharpen;
  }

  get rageGainMult() {
    return 1 + 0.25 * this.upgrades.runic;
  }

  /** Shrine upgrades: sharpen (+20% melee/throw dmg), armor (+25 max HP, heal), runic (-20% cd, +25% rage gain). */
  applyUpgrade(kind) {
    if (kind === 'sharpen') {
      this.upgrades.sharpen++;
    } else if (kind === 'armor') {
      this.upgrades.armor++;
      this.maxHp += 25;
      this.hp = Math.min(this.maxHp, this.hp + 40);
    } else if (kind === 'runic') {
      this.upgrades.runic++;
      this.runicMaxCooldown = 10.0 * Math.pow(0.8, this.upgrades.runic);
      this.runicCooldown = Math.min(this.runicCooldown, this.runicMaxCooldown);
    }
  }

  addRage(amount) {
    if (this.rageActive || !this.isAlive()) return;
    this.rage = Math.min(this.maxRage, this.rage + amount * this.rageGainMult);
  }

  activateRage() {
    if (!this.isAlive() || this.rageActive || this.rage < this.maxRage) return false;
    this.rageActive = true;
    this.rageTimer = 8.0;
    this.rage = this.maxRage;
    this.rageRing.visible = true;
    this.audio.playRageActivate();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 22, 'orange', 9);
    this.vfx.spawnRing(this.root.position, { color: 0xff6b21, startScale: 0.6, endScale: 5.5, duration: 0.45 });
    return true;
  }

  toggleWeaponStance() {
    if (!this.isAlive() || this.isExecuting() || this.chainGrapple.active) return null;

    const toBlades = this.weaponStance === 'axe';
    this.weaponStance = toBlades ? 'blades' : 'axe';
    this.comboStep = 0;
    this.comboBuffered = false;
    this.heavyBuffered = false;

    // If switching to Twin Blades while the Frost Axe is out, snap Axe cleanly to stowed back mount
    if (toBlades && this.axeState !== 'held') {
      this.axeState = 'held';
      this.worldAxe.visible = false;
      this.recallLine.visible = false;
      this.embeddedEnemy = null;
    }

    this._syncWeaponMeshes();
    this.audio.playWeaponSwitch(toBlades);
    const fxPos = this.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    this.vfx.spawnBurst(fxPos, 14, toBlades ? 'orange' : 'frost', 6.5, 8);
    this.vfx.spawnRing(this.root.position, {
      color: toBlades ? 0xff7024 : 0x76ecff,
      startScale: 0.4,
      endScale: 2.6,
      duration: 0.26,
      yOffset: 1.0
    });
    return this.weaponStance;
  }

  _syncWeaponMeshes() {
    const isBlades = this.weaponStance === 'blades';
    this.bladeRight.visible = isBlades;
    this.bladeLeft.visible = isBlades;
    this.stowedAxe.visible = isBlades;
    this.stowedBlades.visible = !isBlades;
    this.axeInHand.visible = !isBlades && this.axeState === 'held';
  }

  triggerRunicSlam(cameraYaw) {
    if (!this.isAlive() || this.state === 'dodge' || this.runicCooldown > 0 || this.isExecuting()) return false;

    // Magically snap axe back to hand if currently thrown/embedded in axe stance
    if (this.weaponStance === 'axe' && this.axeState !== 'held') {
      this.axeState = 'held';
      this.worldAxe.visible = false;
      this.axeInHand.visible = true;
      this.recallLine.visible = false;
      this.embeddedEnemy = null;
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 10, 'frost', 6);
    }

    this.blocking = false;
    this.comboBuffered = false;
    this.heavyBuffered = false;
    this.yaw = cameraYaw;
    this.runicCooldown = this.runicMaxCooldown;
    this.invulnTimer = Math.max(this.invulnTimer, 0.34);

    this._startAttack('runic', 0.48, 0.19);
    this.audio.playSwing(3, true);
    return true;
  }

  isExecuting() {
    return this.state === 'attack' && this.attackKind === 'execute';
  }

  /**
   * Stun-grab finisher: lunge in front of the stunned target and perform a heavy overhead cleave.
   * The strike lands at hit time and is reported via events.executeStrike.
   */
  triggerExecute(target) {
    if (!this.isAlive() || !target || this.isExecuting()) return false;

    // Magically snap axe back to hand if currently thrown/embedded in axe stance
    if (this.weaponStance === 'axe' && this.axeState !== 'held') {
      this.axeState = 'held';
      this.worldAxe.visible = false;
      this.axeInHand.visible = true;
      this.recallLine.visible = false;
      this.embeddedEnemy = null;
    }

    this.blocking = false;
    this.comboBuffered = false;
    this.heavyBuffered = false;
    this.parryWindowTimer = 0;

    const dx = target.position.x - this.root.position.x;
    const dz = target.position.z - this.root.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    this.yaw = Math.atan2(-dx, -dz);

    const standoff = target.isBoss ? 3.4 : target.isBrute ? 2.3 : 1.9;
    const travel = Math.max(0, dist - standoff);
    this.lungeFrom.copy(this.root.position);
    this.lungeTo.set(
      this.root.position.x + (dx / dist) * travel,
      this.root.position.y,
      this.root.position.z + (dz / dist) * travel
    );

    this.executeTarget = target;
    this.invulnTimer = Math.max(this.invulnTimer, 0.85);
    this._startAttack('execute', 0.42, 0.22);
    this.audio.playSwing(3, true);
    return true;
  }

  triggerLightAttack(cameraYaw) {
    if (!this.isAlive()) return;
    if (this.state === 'dodge' || this.chainGrapple.active) return;

    if (this.state === 'attack') {
      // Queue next combo step when near second half of current swing
      const chainable =
        this.attackKind === 'light1' ||
        this.attackKind === 'light2' ||
        this.attackKind === 'blade1' ||
        this.attackKind === 'blade2' ||
        this.attackKind === 'blade3';
      if (chainable && this.stateTimer > this.stateDuration * 0.32) {
        this.comboBuffered = true;
      }
      return;
    }

    this.blocking = false;
    this.yaw = cameraYaw;
    this.comboBuffered = false;
    const speedMul = this.rageActive ? 0.78 : 1.0;

    if (this.weaponStance === 'blades') {
      // Fast 4-hit wide sweeping Twin Blades combo!
      const nextStep = this.comboResetTimer > 0 ? (this.comboStep % 4) + 1 : 1;
      this.comboStep = nextStep;
      if (nextStep === 1) {
        this._startAttack('blade1', 0.25 * speedMul, 0.08 * speedMul);
      } else if (nextStep === 2) {
        this._startAttack('blade2', 0.26 * speedMul, 0.09 * speedMul);
      } else if (nextStep === 3) {
        this._startAttack('blade3', 0.29 * speedMul, 0.10 * speedMul);
      } else {
        this._startAttack('blade4', 0.42 * speedMul, 0.15 * speedMul);
      }
      this.audio.playBladeSwing(nextStep, false);
      return;
    }

    if (this.axeState !== 'held') {
      this._startAttack('punch1', 0.30, 0.10);
      this.audio.playSwing(1, false);
      return;
    }

    const nextStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
    this.comboStep = nextStep;

    if (nextStep === 1) {
      this._startAttack('light1', 0.34 * speedMul, 0.11 * speedMul);
    } else if (nextStep === 2) {
      this._startAttack('light2', 0.36 * speedMul, 0.12 * speedMul);
    } else {
      this._startAttack('light3', 0.48 * speedMul, 0.17 * speedMul);
    }
    this.audio.playSwing(nextStep, false);
  }

  triggerHeavyAttack(cameraYaw) {
    if (!this.isAlive()) return;
    if (this.state === 'dodge' || this.chainGrapple.active) return;

    if (this.state === 'attack') {
      if (
        this.stateTimer > this.stateDuration * 0.45 &&
        this.attackKind !== 'heavy' &&
        this.attackKind !== 'blade_heavy'
      ) {
        this.heavyBuffered = true;
      }
      return;
    }

    this.blocking = false;
    this.yaw = cameraYaw;
    this.comboStep = 0;
    const speedMul = this.rageActive ? 0.78 : 1.0;

    if (this.weaponStance === 'blades') {
      this._startAttack('blade_heavy', 0.52 * speedMul, 0.20 * speedMul);
      this.audio.playBladeSwing(3, true);
      return;
    }

    if (this.axeState !== 'held') {
      this._startAttack('shieldbash', 0.42 * speedMul, 0.16 * speedMul);
      this.audio.playSwing(2, true);
    } else {
      this._startAttack('heavy', 0.62 * speedMul, 0.25 * speedMul);
      this.audio.playSwing(3, true);
    }
  }

  triggerDodge(moveX, moveY, cameraYaw) {
    if (!this.isAlive() || this.state === 'dodge' || this.dodgeCooldown > 0 || this.isExecuting()) return false;

    this.state = 'dodge';
    this.stateTimer = 0;
    this.stateDuration = 0.29;
    this.dodgeCooldown = 0.48;
    this.invulnTimer = 0.32;
    this.blocking = false;
    this.comboBuffered = false;
    this.heavyBuffered = false;

    _forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, moveY);
    _moveDir.addScaledVector(_right, moveX);

    if (_moveDir.lengthSq() > 0.01) {
      _moveDir.normalize();
      this.dodgeDir.copy(_moveDir);
      this.yaw = Math.atan2(-_moveDir.x, -_moveDir.z);
    } else {
      // Quick backstep if stationary
      this.dodgeDir.copy(_forward).negate();
    }

    this.audio.playDodge();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.25, 0)), 8, 'dust', 4.5, 8);
    return true;
  }

  triggerAxeAction(cameraYaw, aimTargetPoint, enemies = []) {
    if (!this.isAlive() || this.state === 'dodge' || this.isExecuting() || this.chainGrapple.active) return null;

    if (this.weaponStance === 'blades') {
      return this._triggerChainGrapple(cameraYaw, aimTargetPoint, enemies);
    }

    if (this.axeState === 'held') {
      this.blocking = false;
      this.yaw = cameraYaw;
      this._startAttack('throw', 0.26, 0.08);
      this._pendingAimPoint = aimTargetPoint.clone();
      return 'throwing';
    }

    if (this.axeState === 'flying' || this.axeState === 'embedded_ground' || this.axeState === 'embedded_enemy') {
      // Rip axe from embedded enemy if alive
      let rippedEnemy = null;
      if (this.axeState === 'embedded_enemy' && this.embeddedEnemy && this.embeddedEnemy.isAlive()) {
        rippedEnemy = this.embeddedEnemy;
      }
      this.embeddedEnemy = null;
      this.axeState = 'returning';
      this.axeHitSet.clear();
      this.recallLine.visible = true;
      this.audio.playAxeRecall();
      this.vfx.spawnBurst(this.axePos, 10, 'frost', 5.5, 8);
      return { action: 'recalling', rippedEnemy };
    }

    return null;
  }

  _triggerChainGrapple(cameraYaw, aimTargetPoint, enemies) {
    this.blocking = false;
    this.yaw = cameraYaw;
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);

    // Find best enemy in front within 18.5m for magnetic chain hook
    let bestTarget = null;
    let bestScore = -Infinity;
    for (const e of enemies) {
      if (!e.isAlive()) continue;
      const dx = e.position.x - this.root.position.x;
      const dz = e.position.z - this.root.position.z;
      const dist = Math.hypot(dx, dz) || 1;
      if (dist > 18.5 || dist < 1.2) continue;
      const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
      if (dot < 0.45) continue;
      const score = dot * 22 - dist;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = e;
      }
    }

    if (bestTarget) {
      this.yaw = Math.atan2(-(bestTarget.position.x - this.root.position.x), -(bestTarget.position.z - this.root.position.z));
    }

    this.chainGrapple.active = true;
    this.chainGrapple.phase = 'extending';
    this.chainGrapple.timer = 0;
    this.chainGrapple.duration = 0.14;
    this.chainGrapple.targetEnemy = bestTarget;
    this.chainGrapple.startPos.set(
      this.root.position.x + Math.cos(this.yaw) * 0.4,
      1.25,
      this.root.position.z - Math.sin(this.yaw) * 0.4
    );
    if (bestTarget) {
      this.chainGrapple.endPos.set(bestTarget.position.x, bestTarget.position.y + (bestTarget.chestY || 1.2), bestTarget.position.z);
    } else {
      const fallbackDist = Math.min(14, this.root.position.distanceTo(aimTargetPoint));
      this.chainGrapple.endPos.set(
        this.root.position.x - Math.sin(this.yaw) * Math.max(8, fallbackDist),
        1.2,
        this.root.position.z - Math.cos(this.yaw) * Math.max(8, fallbackDist)
      );
    }
    this.chainGrapple.tipPos.copy(this.chainGrapple.startPos);
    this.chainLine.visible = true;
    this.chainTip.visible = true;
    this._startAttack('throw', 0.28, 0.28);
    this.audio.playChainLaunch();
    return { action: 'grappling', target: bestTarget };
  }

  _startAttack(kind, duration, hitTime) {
    this.state = 'attack';
    this.attackKind = kind;
    this.stateTimer = 0;
    this.stateDuration = duration;
    this.attackHitFired = false;
    this.attackHitTime = hitTime;
  }

  _launchWorldAxe() {
    this.axeState = 'flying';
    this.axeInHand.visible = false;
    this.worldAxe.visible = true;
    this.axeHitSet.clear();
    this.axeFlyTime = 0;

    // Launch from right shoulder height
    const rightX = Math.cos(this.yaw) * 0.42;
    const rightZ = -Math.sin(this.yaw) * 0.42;
    this.axePos.set(
      this.root.position.x + rightX,
      1.38,
      this.root.position.z + rightZ
    );

    const dir = _toTarget.subVectors(this._pendingAimPoint, this.axePos);
    if (dir.lengthSq() < 0.1) {
      dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      dir.normalize();
    }
    this.axeVel.copy(dir).multiplyScalar(29.5);
    this.worldAxe.position.copy(this.axePos);
    this.worldAxe.rotation.order = 'YXZ';
    this.worldAxe.rotation.set(0, this.yaw, 0.25);
    this.audio.playAxeThrow();
  }

  embedAxeInGround(point) {
    this.axeState = 'embedded_ground';
    this.axePos.copy(point);
    this.axePos.y = Math.max(0.18, this.axePos.y);
    this.worldAxe.position.copy(this.axePos);
    this.worldAxe.rotation.set(0.35, this.yaw + 0.3, Math.PI * 0.85);
    this.audio.playAxeStick();
    this.vfx.spawnBurst(this.axePos, 10, 'orange', 5, 14);
  }

  embedAxeInEnemy(enemy) {
    this.axeState = 'embedded_enemy';
    this.embeddedEnemy = enemy;
    this.audio.playAxeStick();
    this.vfx.spawnBurst(this.axePos, 12, 'frost', 6, 12);
  }

  receiveAttack(attackerPos, damage, isHeavyEnemyAttack, callbacks, unblockable = false) {
    if (!this.isAlive()) return 'ignored';
    if (this.invulnTimer > 0) return 'dodged';

    // Check frontal arc for shield block / parry
    const toAttackerX = attackerPos.x - this.root.position.x;
    const toAttackerZ = attackerPos.z - this.root.position.z;
    const dist = Math.hypot(toAttackerX, toAttackerZ) || 1;
    const pFwdX = -Math.sin(this.yaw);
    const pFwdZ = -Math.cos(this.yaw);
    const dot = (toAttackerX / dist) * pFwdX + (toAttackerZ / dist) * pFwdZ;

    if (!unblockable && this.blocking && dot > 0.22) {
      if (this.parryWindowTimer > 0) {
        // TIMED PARRY!
        this.audio.playParry();
        this.addRage(24);
        this.vfx.spawnBurst(
          this.root.position.clone().add(new THREE.Vector3(pFwdX * 0.7, 1.25, pFwdZ * 0.7)),
          20,
          'gold',
          9.5
        );
        this.vfx.spawnRing(this.root.position, { color: 0xffe478, startScale: 0.4, endScale: 4.4, duration: 0.32, yOffset: 1.1 });
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.35, 0)), 'PARRY!', 'callout-parry');
        callbacks?.onParry?.();
        return 'parried';
      }

      // Standard Shield Block
      this.audio.playShieldBlock();
      this.addRage(6);
      // Slight knockback
      this.root.position.x -= (toAttackerX / dist) * 0.42;
      this.root.position.z -= (toAttackerZ / dist) * 0.42;
      this.vfx.spawnBurst(
        this.root.position.clone().add(new THREE.Vector3(pFwdX * 0.65, 1.2, pFwdZ * 0.65)),
        10,
        'gold',
        6
      );
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.1, 0)), 'BLOCKED', 'callout-blocked');
      callbacks?.onBlock?.();
      return 'blocked';
    }

    if (unblockable && this.blocking) {
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'UNBLOCKABLE!', 'callout-unblockable');
    }

    // Player takes hit
    const finalDmg = this.rageActive ? Math.round(damage * 0.55) : damage;
    this.hp = Math.max(0, this.hp - finalDmg);
    this.audio.playPlayerHurt();
    this.hitFlashTimer = 0.2;
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 12, 'crimson', 6);
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.15, 0)), `-${finalDmg}`, 'callout-player-hit');

    if (!this.rageActive && isHeavyEnemyAttack && this.state !== 'dodge') {
      this.state = 'hurt';
      this.stateTimer = 0;
      this.stateDuration = 0.24;
      this.blocking = false;
    }

    if (this.hp <= 0) {
      this.state = 'dead';
      this.blocking = false;
      this.rageActive = false;
      this.rageRing.visible = false;
    }

    callbacks?.onHurt?.(finalDmg);
    return 'hit';
  }

  /**
   * Updates movement, combat timers, thrown/returning axe, and procedural animations.
   * Returns event flags (e.g. attackHitbox, axeCaught, axeHitCheck) for Game loop resolution.
   */
  update(dt, input, cameraYaw, enemies, callbacks) {
    const events = {
      meleeStrike: null,
      executeStrike: null,
      axeCaught: false
    };

    if (!this.isAlive()) {
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.46, dt * 8);
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0.28, dt * 8);
      return events;
    }

    // Cooldowns & buffs
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.runicCooldown > 0) this.runicCooldown = Math.max(0, this.runicCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.parryWindowTimer > 0) this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    if (this.parryTapCooldown > 0) this.parryTapCooldown = Math.max(0, this.parryTapCooldown - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.rageActive) {
      this.rageTimer -= dt;
      this.rage = Math.max(0, (this.rageTimer / 8.0) * this.maxRage);
      this.rageRing.rotation.z += dt * 2.5;
      if (Math.random() < 0.45) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 1, 'orange', 2.8, -3);
      }
      if (this.rageTimer <= 0) {
        this.rageActive = false;
        this.rage = 0;
        this.rageRing.visible = false;
      }
    }

    // Shield input edge detection for Timed Parry window
    const shieldNow = Boolean(input.shield) && (this.state === 'idle' || this.state === 'move') && !this.chainGrapple.active;
    if (shieldNow && !this.wasShieldPressed) {
      if (this.parryTapCooldown <= 0) {
        this.parryWindowTimer = this.baseParryWindow || 0.25;
        this.parryTapCooldown = 0.18;
      }
      this.audio.playShieldRaise();
    }
    this.wasShieldPressed = Boolean(input.shield);
    this.blocking = shieldNow;

    // Movement vector relative to camera yaw
    _forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, input.moveY);
    _moveDir.addScaledVector(_right, input.moveX);
    const hasMove = _moveDir.lengthSq() > 0.01;
    if (hasMove) _moveDir.normalize();
    this.isMoving = hasMove && (this.state === 'idle' || this.state === 'move');

    if (this.state === 'dodge') {
      this.stateTimer += dt;
      const spd = 17.5 * (1 - 0.35 * (this.stateTimer / this.stateDuration));
      this.root.position.addScaledVector(this.dodgeDir, spd * dt);
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'idle';
      }
    } else if (this.state === 'hurt') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'idle';
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      // Forward combat step lunge during swings
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      if (this.attackKind === 'execute') {
        // Dramatic lunge in front of the stunned target
        const lp = Math.min(1, this.stateTimer / 0.16);
        const ease = 1 - (1 - lp) * (1 - lp);
        this.root.position.x = this.lungeFrom.x + (this.lungeTo.x - this.lungeFrom.x) * ease;
        this.root.position.z = this.lungeFrom.z + (this.lungeTo.z - this.lungeFrom.z) * ease;
      } else if (this.stateTimer < this.attackHitTime + 0.06) {
        const stepSpeed = this.attackKind === 'heavy' || this.attackKind === 'light3' ? 4.4 : 2.6;
        this.root.position.x += fwdX * stepSpeed * dt;
        this.root.position.z += fwdZ * stepSpeed * dt;
      }

      if (!this.attackHitFired && this.stateTimer >= this.attackHitTime) {
        this.attackHitFired = true;
        if (this.attackKind === 'throw') {
          this._launchWorldAxe();
        } else if (this.attackKind === 'execute') {
          events.executeStrike = this.executeTarget;
          this._executeFx();
        } else if (this.attackKind === 'runic') {
          this._launchRunicWave();
          events.runicSlamFired = true;
        } else {
          events.meleeStrike = this._buildMeleeStrikePayload();
        }
      }

      if (this.stateTimer >= this.stateDuration) {
        this.comboResetTimer = 0.65;
        this.state = 'idle';
        if (this.heavyBuffered) {
          this.heavyBuffered = false;
          this.triggerHeavyAttack(cameraYaw);
        } else if (this.comboBuffered) {
          this.comboBuffered = false;
          this.triggerLightAttack(cameraYaw);
        }
      }
    } else {
      // Idle / Move
      if (hasMove) {
        let speed = 7.4;
        if (this.rageActive) speed *= 1.35;
        if (this.blocking) speed *= 0.56;
        this.root.position.addScaledVector(_moveDir, speed * dt);

        // If blocking, keep facing camera forward so shield faces threats cleanly
        const targetYaw = (this.blocking || input.lockOn) ? cameraYaw : Math.atan2(-_moveDir.x, -_moveDir.z);
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 14);
      } else if (this.blocking || input.lockOn) {
        this.yaw += shortestAngleDiff(this.yaw, cameraYaw) * Math.min(1, dt * 16);
      }
    }

    // Clamp player inside Fire Temple stone arena
    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > ARENA_RADIUS) {
      const clampScale = ARENA_RADIUS / r;
      this.root.position.x *= clampScale;
      this.root.position.z *= clampScale;
    }
    this.root.rotation.y = this.yaw;

    // Update World Axe Projectile / Embedded / Recall, Chain Grapple & Runic Frost-Fire Wave
    events.axeCaught = this._updateWorldAxe(dt, enemies, callbacks);
    events.chainHooked = this._updateChainGrapple(dt, callbacks);
    this._updateRunicWave(dt, enemies, callbacks);

    // Update Procedural Warrior Pose & Limbs
    this._animateCharacter(dt);

    return events;
  }

  _updateChainGrapple(dt, callbacks) {
    const cg = this.chainGrapple;
    if (!cg.active) return false;

    cg.timer += dt;
    const handOrigin = new THREE.Vector3(
      this.root.position.x + Math.cos(this.yaw) * 0.4,
      1.22,
      this.root.position.z - Math.sin(this.yaw) * 0.4
    );

    if (cg.phase === 'extending') {
      const p = Math.min(1, cg.timer / cg.duration);
      if (cg.targetEnemy && cg.targetEnemy.isAlive()) {
        cg.endPos.set(
          cg.targetEnemy.position.x,
          cg.targetEnemy.position.y + (cg.targetEnemy.chestY || 1.2),
          cg.targetEnemy.position.z
        );
      }
      cg.tipPos.lerpVectors(handOrigin, cg.endPos, p);
      if (Math.random() < 0.75) {
        this.vfx.spawnBurst(cg.tipPos, 1, 'orange', 2.5, 4);
      }

      if (p >= 1) {
        if (cg.targetEnemy && cg.targetEnemy.isAlive()) {
          const target = cg.targetEnemy;
          this.audio.playChainPull();
          this.vfx.spawnBurst(cg.endPos, 16, 'orange', 7.5, 10);
          callbacks?.onChainHitEnemy?.(target);

          cg.timer = 0;
          cg.duration = 0.18;
          if (target.isBoss || target.isBrute || target.isTrainingDummy) {
            // Zip warrior straight to heavy target!
            cg.phase = 'dashing_player';
            cg.startPos.copy(this.root.position);
            const dx = target.position.x - this.root.position.x;
            const dz = target.position.z - this.root.position.z;
            const dist = Math.hypot(dx, dz) || 1;
            const standoff = target.isBoss ? 3.2 : 2.05;
            const travel = Math.max(0, dist - standoff);
            cg.endPos.set(
              this.root.position.x + (dx / dist) * travel,
              this.root.position.y,
              this.root.position.z + (dz / dist) * travel
            );
            this.invulnTimer = Math.max(this.invulnTimer, 0.25);
          } else {
            // Yank regular foe right in front of warrior!
            cg.phase = 'pulling_enemy';
            cg.startPos.copy(target.position);
            cg.endPos.set(
              this.root.position.x - Math.sin(this.yaw) * 1.85,
              target.position.y,
              this.root.position.z - Math.cos(this.yaw) * 1.85
            );
          }
          return true;
        }
        // Whiffed into air -> retract quickly
        cg.active = false;
        this.chainLine.visible = false;
        this.chainTip.visible = false;
        return false;
      }
    } else if (cg.phase === 'pulling_enemy') {
      const p = Math.min(1, cg.timer / cg.duration);
      const target = cg.targetEnemy;
      if (target && target.isAlive()) {
        target.position.lerpVectors(cg.startPos, cg.endPos, p);
        cg.tipPos.set(target.position.x, target.position.y + (target.chestY || 1.2), target.position.z);
      }
      if (p >= 1 || !target || !target.isAlive()) {
        cg.active = false;
        this.chainLine.visible = false;
        this.chainTip.visible = false;
        return false;
      }
    } else if (cg.phase === 'dashing_player') {
      const p = Math.min(1, cg.timer / cg.duration);
      this.root.position.lerpVectors(cg.startPos, cg.endPos, p);
      const target = cg.targetEnemy;
      if (target && target.isAlive()) {
        cg.tipPos.set(target.position.x, target.position.y + (target.chestY || 1.2), target.position.z);
      }
      if (p >= 1) {
        cg.active = false;
        this.chainLine.visible = false;
        this.chainTip.visible = false;
        this.vfx.spawnRing(this.root.position, { color: 0xff6e1f, startScale: 0.4, endScale: 2.8, duration: 0.25 });
        return false;
      }
    }

    // Update chain line & blazing blade tip
    const arr = this.chainLine.geometry.attributes.position.array;
    arr[0] = handOrigin.x;
    arr[1] = handOrigin.y;
    arr[2] = handOrigin.z;
    arr[3] = cg.tipPos.x;
    arr[4] = cg.tipPos.y;
    arr[5] = cg.tipPos.z;
    this.chainLine.geometry.attributes.position.needsUpdate = true;

    this.chainTip.position.copy(cg.tipPos);
    this.chainTip.rotation.set(-Math.PI * 0.5, this.yaw, cg.timer * 18);
    return false;
  }

  _buildMeleeStrikePayload() {
    const rageDmg = (this.rageActive ? 1.55 : 1.0) * this.damageMult;
    const rageStagger = this.rageActive ? 1.5 : 1.0;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);

    if (this.attackKind === 'blade1') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.18, 0xff6b1f, 1.35, false);
      return { kind: 'blade1', dmg: Math.round(15 * rageDmg), stagger: Math.round(13 * rageStagger), range: 3.85, arcDot: -0.35, heavy: false, hitStop: 0.016, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade2') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.18, 0xff9436, 1.42, true);
      return { kind: 'blade2', dmg: Math.round(17 * rageDmg), stagger: Math.round(15 * rageStagger), range: 3.95, arcDot: -0.38, heavy: false, hitStop: 0.018, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade3') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.25, 0xff6b1f, 1.48, false);
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.25, 0xffcf5c, 1.48, true);
      return { kind: 'blade3', dmg: Math.round(22 * rageDmg), stagger: Math.round(20 * rageStagger), range: 4.1, arcDot: -0.45, heavy: false, hitStop: 0.024, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade4') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.06, 0xffd268, 1.7, false);
      this.vfx.spawnRing(this.root.position, { color: 0xff6e1f, startScale: 0.6, endScale: 4.1, duration: 0.3, yOffset: 0.9 });
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(fwdX * 1.5, 1.0, fwdZ * 1.5)), 14, 'orange', 8);
      return { kind: 'blade4', dmg: Math.round(32 * rageDmg), stagger: Math.round(30 * rageStagger), range: 4.35, arcDot: -0.6, heavy: false, hitStop: 0.038, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade_heavy') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.9, 0.1, fwdZ * 1.9));
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.52, 0xff6218, 1.65, false);
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.52, 0xffcf5c, 1.65, true);
      this.vfx.spawnBurst(impactPos, 20, 'orange', 9, 15);
      this.vfx.spawnRing(impactPos, { color: 0xff7024, startScale: 0.5, endScale: 4.5, duration: 0.36 });
      this.audio.playHeavySlam();
      return { kind: 'blade_heavy', dmg: Math.round(42 * rageDmg), stagger: Math.round(50 * rageStagger), range: 4.15, arcDot: -0.35, heavy: true, hitStop: 0.05, fwdX, fwdZ };
    }

    if (this.attackKind === 'light1') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.25, 0x76ecff, 1.05, false);
      return { kind: 'light1', dmg: Math.round(18 * rageDmg), stagger: Math.round(16 * rageStagger), range: 3.1, arcDot: 0.1, heavy: false, hitStop: 0.02, fwdX, fwdZ };
    }
    if (this.attackKind === 'light2') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.2, 0x76ecff, 1.15, true);
      return { kind: 'light2', dmg: Math.round(22 * rageDmg), stagger: Math.round(20 * rageStagger), range: 3.2, arcDot: 0.05, heavy: false, hitStop: 0.022, fwdX, fwdZ };
    }
    if (this.attackKind === 'light3') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.05, 0xffd268, 1.32, false);
      this.vfx.spawnRing(
        this.root.position.clone().add(new THREE.Vector3(fwdX * 1.5, 0, fwdZ * 1.5)),
        { color: 0x76ecff, startScale: 0.4, endScale: 2.6, duration: 0.26 }
      );
      return { kind: 'light3', dmg: Math.round(34 * rageDmg), stagger: Math.round(34 * rageStagger), range: 3.5, arcDot: -0.05, heavy: false, hitStop: 0.042, fwdX, fwdZ };
    }
    if (this.attackKind === 'heavy') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.75, 0.05, fwdZ * 1.75));
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.48, 0xffae42, 1.4, false);
      this.vfx.spawnBurst(impactPos, 18, 'orange', 8.5, 16);
      this.vfx.spawnRing(impactPos, { color: 0xffa63b, startScale: 0.5, endScale: 4.2, duration: 0.36 });
      this.audio.playHeavySlam();
      return { kind: 'heavy', dmg: Math.round(46 * rageDmg), stagger: Math.round(56 * rageStagger), range: 3.7, arcDot: -0.1, heavy: true, hitStop: 0.055, fwdX, fwdZ };
    }
    if (this.attackKind === 'shieldbash') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.35, 1.0, fwdZ * 1.35));
      this.vfx.spawnBurst(impactPos, 12, 'gold', 7);
      this.vfx.spawnRing(this.root.position, { color: 0xffd166, startScale: 0.4, endScale: 3.1, duration: 0.28, yOffset: 0.9 });
      return { kind: 'shieldbash', dmg: Math.round(24 * rageDmg), stagger: Math.round(48 * rageStagger), range: 2.9, arcDot: 0.15, heavy: true, hitStop: 0.045, fwdX, fwdZ };
    }
    // Unarmed punch when axe is away
    return { kind: 'punch1', dmg: Math.round(14 * rageDmg), stagger: Math.round(22 * rageStagger), range: 2.55, arcDot: 0.2, heavy: false, hitStop: 0.018, fwdX, fwdZ };
  }

  _executeFx() {
    const t = this.executeTarget;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const base = t ? t.position : this.root.position;
    const chest = new THREE.Vector3(
      t ? base.x : base.x + fwdX * 2,
      (t && t.chestY) || 1.2,
      t ? base.z : base.z + fwdZ * 2
    );

    // Heavy glowing overhead cleave + fire-frost spark burst
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 1.15, 0xffd57a, 2.1, false);
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.7, 0x8ff2ff, 1.8, true);
    this.vfx.spawnBurst(chest, 24, 'frost', 11, 12);
    this.vfx.spawnBurst(chest, 24, 'orange', 11, 12);
    this.vfx.spawnBurst(chest, 12, 'gold', 8, 10);
    this.vfx.spawnRing(base, { color: 0xffe08a, startScale: 0.6, endScale: 6.2, duration: 0.5 });
    this.vfx.spawnRing(base, { color: 0x76ecff, startScale: 0.4, endScale: 4.4, duration: 0.42, yOffset: 0.8 });
    this.audio.playFinisher();
  }

  _launchRunicWave() {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.6, 0.06, fwdZ * 1.6));

    this.audio.playRunicSlam();
    this.vfx.spawnBurst(impactPos, 20, 'frost', 9.5, 14);
    this.vfx.spawnBurst(impactPos, 16, 'orange', 8.5, 14);
    this.vfx.spawnRing(impactPos, { color: 0x76ecff, startScale: 0.5, endScale: 4.8, duration: 0.4 });
    this.vfx.spawnRing(impactPos, { color: 0xff7024, startScale: 0.4, endScale: 3.8, duration: 0.34 });

    this.runicWave.active = true;
    this.runicWave.life = 0;
    this.runicWave.pos.copy(this.root.position).add(new THREE.Vector3(fwdX * 1.4, 0, fwdZ * 1.4));
    this.runicWave.dir.set(fwdX, 0, fwdZ);
    this.runicWave.hitSet.clear();
    this.runicWaveGroup.position.copy(this.runicWave.pos);
    this.runicWaveGroup.rotation.y = this.yaw;
    this.runicWaveGroup.scale.setScalar(1.0);
    this.runicWaveGroup.visible = true;
  }

  _updateRunicWave(dt, enemies, callbacks) {
    if (!this.runicWave.active) return;
    this.runicWave.life += dt;
    const p = this.runicWave.life / this.runicWave.maxLife;
    if (p >= 1) {
      this.runicWave.active = false;
      this.runicWaveGroup.visible = false;
      return;
    }

    const speed = 22.0;
    this.runicWave.pos.addScaledVector(this.runicWave.dir, speed * dt);
    this.runicWaveGroup.position.copy(this.runicWave.pos);
    const waveScale = 1.0 + p * 0.75;
    this.runicWaveGroup.scale.set(waveScale, 1.0 - p * 0.35, waveScale);

    if (Math.random() < 0.7) {
      this.vfx.spawnBurst(
        this.runicWave.pos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        2,
        Math.random() < 0.5 ? 'frost' : 'orange',
        5.5,
        10
      );
    }

    for (const e of enemies) {
      if (!e.isAlive() || this.runicWave.hitSet.has(e)) continue;
      const dx = e.position.x - this.runicWave.pos.x;
      const dz = e.position.z - this.runicWave.pos.z;
      const hitR = (e.isBoss ? 2.4 : e.radius) + 1.85;
      if (dx * dx + dz * dz < hitR * hitR) {
        this.runicWave.hitSet.add(e);
        callbacks?.onRunicHitEnemy?.(e);
      }
    }
  }

  _updateWorldAxe(dt, enemies, callbacks) {
    if (this.axeState === 'held') return false;

    if (this.axeState === 'flying') {
      this.axeFlyTime += dt;
      this.axePos.addScaledVector(this.axeVel, dt);
      // Slight subtle drop after 0.35s so distant throws feel weighted
      if (this.axeFlyTime > 0.35) {
        this.axeVel.y -= 5.2 * dt;
      }

      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x -= 26 * dt;

      if (Math.random() < 0.65) {
        this.vfx.spawnBurst(this.axePos, 1, 'frost', 1.8, 3);
      }

      // Check enemy collision
      for (const e of enemies) {
        if (!e.isAlive() || this.axeHitSet.has(e)) continue;
        const dx = e.position.x - this.axePos.x;
        const dz = e.position.z - this.axePos.z;
        const targetY = e.isBoss ? 2.1 : 1.15;
        const dy = (e.position.y + targetY) - this.axePos.y;
        const hitRadius = e.isBoss ? 1.85 : e.type === 'brute' ? 1.15 : 0.9;
        const dyLimit = e.isBoss ? 2.6 : 1.35;
        if (dx * dx + dz * dz < hitRadius * hitRadius && Math.abs(dy) < dyLimit) {
          this.axeHitSet.add(e);
          callbacks?.onAxeHitEnemy?.(e, 'throw');
          this.embedAxeInEnemy(e);
          return false;
        }
      }

      // Ground or arena perimeter collision
      const r = Math.hypot(this.axePos.x, this.axePos.z);
      if (this.axePos.y <= 0.22 || r > ARENA_RADIUS + 0.9 || this.axeFlyTime > 1.35) {
        const clampedR = Math.min(r, ARENA_RADIUS + 0.5);
        if (r > 0.01 && r > clampedR) {
          this.axePos.x *= clampedR / r;
          this.axePos.z *= clampedR / r;
        }
        this.embedAxeInGround(this.axePos);
      }
      return false;
    }

    if (this.axeState === 'embedded_enemy') {
      if (this.embeddedEnemy && this.embeddedEnemy.isAlive()) {
        const e = this.embeddedEnemy;
        const offsetScale = e.isBoss ? -0.65 : -0.25;
        const ex = e.position.x + Math.sin(e.yaw) * offsetScale;
        const ez = e.position.z + Math.cos(e.yaw) * offsetScale;
        this.axePos.set(ex, e.isBoss ? 2.25 : 1.32, ez);
        this.worldAxe.position.copy(this.axePos);
        this.worldAxe.rotation.set(0.6, e.yaw + 0.4, 0.3);
      } else {
        this.embeddedEnemy = null;
        this.embedAxeInGround(this.axePos);
      }
      return false;
    }

    if (this.axeState === 'returning') {
      const handTarget = new THREE.Vector3(
        this.root.position.x + Math.cos(this.yaw) * 0.45,
        1.28,
        this.root.position.z - Math.sin(this.yaw) * 0.45
      );
      const toHand = _toTarget.subVectors(handTarget, this.axePos);
      const dist = toHand.length();

      if (dist < 1.05) {
        // Caught in hand!
        this.axeState = 'held';
        this.worldAxe.visible = false;
        this._syncWeaponMeshes();
        this.recallLine.visible = false;
        this.audio.playAxeCatch();
        this.vfx.spawnBurst(handTarget, 14, 'frost', 6.5, 8);
        this.vfx.spawnRing(this.root.position, { color: 0x76ecff, startScale: 0.3, endScale: 2.2, duration: 0.24, yOffset: 1.0 });
        this.addRage(8);
        return true;
      }

      toHand.normalize();
      const returnSpeed = Math.min(44, 24 + (1 / Math.max(0.15, dist)) * 14);
      this.axePos.addScaledVector(toHand, returnSpeed * dt);
      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x += 30 * dt;

      // Update recall line tether
      const linePos = this.recallLine.geometry.attributes.position.array;
      linePos[0] = this.axePos.x;
      linePos[1] = this.axePos.y;
      linePos[2] = this.axePos.z;
      linePos[3] = handTarget.x;
      linePos[4] = handTarget.y;
      linePos[5] = handTarget.z;
      this.recallLine.geometry.attributes.position.needsUpdate = true;

      if (Math.random() < 0.7) {
        this.vfx.spawnBurst(this.axePos, 1, 'frost', 1.4, 2);
      }

      // Slice enemies along return flight path
      for (const e of enemies) {
        if (!e.isAlive() || this.axeHitSet.has(e)) continue;
        const dx = e.position.x - this.axePos.x;
        const dz = e.position.z - this.axePos.z;
        const hitR = e.isBoss ? 1.9 : e.type === 'brute' ? 1.25 : 1.0;
        if (dx * dx + dz * dz < hitR * hitR) {
          this.axeHitSet.add(e);
          callbacks?.onAxeHitEnemy?.(e, 'recall');
        }
      }
    }

    return false;
  }

  _animateCharacter(dt) {
    const lerpRate = Math.min(1, dt * 18);

    // Shield expand & golden parry/block rim glow
    const targetShieldScale = this.blocking ? 1.38 : 0.62;
    this.shieldScale = THREE.MathUtils.lerp(this.shieldScale, targetShieldScale, Math.min(1, dt * 16));
    this.shieldGroup.scale.setScalar(this.shieldScale);

    if (this.blocking) {
      this.shieldEnergyMat.opacity = this.parryWindowTimer > 0 ? 0.92 : 0.42;
      this.shieldEnergyMat.color.setHex(this.parryWindowTimer > 0 ? 0xfff0a0 : 0xffb84d);
    } else {
      this.shieldEnergyMat.opacity = 0;
    }

    // Default pose targets (-Z is warrior front)
    let torsoRotX = 0;
    let torsoRotY = 0;
    let rArmX = 0.25;
    let rArmZ = -0.14;
    let lArmX = 0.25;
    let lArmY = 0;
    let lArmZ = 0.15;
    let visualTiltZ = 0;

    if (this.state === 'dodge') {
      torsoRotX = -0.38;
      visualTiltZ = 0.16;
      rArmX = -0.55;
      lArmX = 0.65;
    } else if (this.state === 'hurt') {
      torsoRotX = 0.34;
      rArmX = -0.3;
    } else if (this.state === 'attack') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      if (this.attackKind === 'light1' || this.attackKind === 'blade1') {
        torsoRotY = THREE.MathUtils.lerp(-0.65, 0.75, p);
        rArmX = THREE.MathUtils.lerp(1.5, -0.45, p);
        rArmZ = THREE.MathUtils.lerp(0.95, -0.85, p);
        if (this.attackKind === 'blade1') lArmX = -0.35;
      } else if (this.attackKind === 'light2' || this.attackKind === 'blade2') {
        torsoRotY = THREE.MathUtils.lerp(0.8, -0.8, p);
        if (this.attackKind === 'blade2') {
          lArmX = THREE.MathUtils.lerp(1.55, -0.4, p);
          lArmZ = THREE.MathUtils.lerp(-0.95, 0.85, p);
          rArmX = -0.25;
        } else {
          rArmX = THREE.MathUtils.lerp(0.7, 1.25, Math.sin(p * Math.PI));
          rArmZ = THREE.MathUtils.lerp(-1.0, 1.0, p);
        }
      } else if (this.attackKind === 'blade3') {
        torsoRotY = THREE.MathUtils.lerp(-0.9, 0.9, p);
        rArmX = THREE.MathUtils.lerp(1.4, -0.3, p);
        lArmX = THREE.MathUtils.lerp(1.4, -0.3, p);
        rArmZ = THREE.MathUtils.lerp(1.0, -0.9, p);
        lArmZ = THREE.MathUtils.lerp(-1.0, 0.9, p);
      } else if (this.attackKind === 'blade4' || this.attackKind === 'blade_heavy') {
        torsoRotY = THREE.MathUtils.lerp(-1.1, 1.2, p);
        torsoRotX = p < 0.35 ? 0.25 : -0.38;
        rArmX = p < 0.35 ? 2.3 : THREE.MathUtils.lerp(2.3, -0.85, (p - 0.35) / 0.65);
        lArmX = p < 0.35 ? 2.3 : THREE.MathUtils.lerp(2.3, -0.85, (p - 0.35) / 0.65);
      } else if (this.attackKind === 'light3') {
        torsoRotY = THREE.MathUtils.lerp(-0.35, 0.45, p);
        torsoRotX = p < 0.4 ? 0.22 : -0.34;
        rArmX = p < 0.35 ? 2.25 : THREE.MathUtils.lerp(2.25, -0.75, (p - 0.35) / 0.65);
      } else if (this.attackKind === 'execute') {
        // Overhead windup, then crushing cleave
        if (p < 0.5) {
          const w = p / 0.5;
          torsoRotX = 0.34 * w;
          rArmX = 3.0 * w;
          lArmX = 1.5 * w;
        } else {
          const s = Math.min(1, (p - 0.5) / 0.5);
          torsoRotX = THREE.MathUtils.lerp(0.34, -0.55, Math.min(1, s * 2.2));
          rArmX = THREE.MathUtils.lerp(3.0, -1.0, Math.min(1, s * 2.4));
          lArmX = THREE.MathUtils.lerp(1.5, 0.2, s);
        }
      } else if (this.attackKind === 'heavy' || this.attackKind === 'runic') {
        if (p < 0.38) {
          const w = p / 0.38;
          torsoRotX = 0.26 * w;
          rArmX = 2.5 * w;
          lArmX = 1.15 * w;
        } else {
          const s = (p - 0.38) / 0.62;
          torsoRotX = THREE.MathUtils.lerp(0.26, -0.42, Math.min(1, s * 1.8));
          rArmX = THREE.MathUtils.lerp(2.5, -0.85, Math.min(1, s * 2.1));
        }
      } else if (this.attackKind === 'shieldbash') {
        torsoRotY = 0.42;
        torsoRotX = -0.26;
        lArmX = 1.45;
        lArmY = -0.75;
      } else if (this.attackKind === 'throw') {
        torsoRotY = THREE.MathUtils.lerp(-0.75, 0.7, p);
        rArmX = THREE.MathUtils.lerp(2.0, -0.5, p);
      } else if (this.attackKind === 'punch1') {
        torsoRotY = THREE.MathUtils.lerp(-0.4, 0.6, p);
        rArmX = THREE.MathUtils.lerp(0.4, 1.55, Math.sin(p * Math.PI));
      }
    } else if (this.blocking) {
      torsoRotY = -0.32;
      torsoRotX = -0.1;
      lArmX = 1.38;
      lArmY = -0.85;
      lArmZ = 0.22;
      rArmX = -0.2;
      rArmZ = -0.32;
    } else if (this.isMoving) {
      this.walkPhase += dt * (this.rageActive ? 14 : 10.5);
      torsoRotX = -0.14;
      rArmX = Math.sin(this.walkPhase) * 0.42 + 0.2;
      lArmX = -Math.sin(this.walkPhase) * 0.35 + 0.2;
    } else {
      this.walkPhase += dt * 2.4;
      rArmX = 0.22 + Math.sin(this.walkPhase) * 0.04;
      lArmX = 0.22 - Math.sin(this.walkPhase) * 0.04;
    }

    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, torsoRotX, lerpRate);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoRotY, lerpRate);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, lerpRate);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, lerpRate);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, lerpRate);
    this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, lArmY, lerpRate);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lArmZ, lerpRate);
    this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, visualTiltZ, lerpRate);

    // Legs stride
    const legSwing = this.isMoving ? Math.sin(this.walkPhase) * 0.62 : 0;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, legSwing, lerpRate);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -legSwing, lerpRate);

    // Cape flutter backward toward +Z
    const capeTarget = this.isMoving || this.state === 'dodge' ? -0.55 - Math.sin(this.walkPhase * 1.4) * 0.14 : -0.12;
    this.cape.rotation.x = THREE.MathUtils.lerp(this.cape.rotation.x, capeTarget, lerpRate);

    // Glowing axe aura: frost-white during finisher windup, golden during Rage
    const executing = this.state === 'attack' && this.attackKind === 'execute';
    const glowTarget = executing ? 0.95 : this.rageActive ? 0.45 : 0;
    this.axeGlowLevel += (glowTarget - this.axeGlowLevel) * Math.min(1, dt * 14);
    this.axeGlowMat.opacity = this.axeGlowLevel;
    this.axeGlowMat.color.setHex(executing ? 0xbff6ff : 0xffb347);
    this.axeGlow.scale.setScalar(executing ? 2.6 : 1.4);
    this.axeGlow.visible = this.axeGlowLevel > 0.03;
  }
}

