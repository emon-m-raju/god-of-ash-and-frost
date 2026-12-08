import * as THREE from 'three';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export const HERO_SKINS = {
  spartan: {
    id: 'spartan',
    name: 'Ashen Spartan',
    skin: 0xd4cbc2,
    armor: 0x313846,
    armorDark: 0x1f2430,
    trim: 0xd9a84e,
    leather: 0x543624,
    fur: 0x4f3d30,
    cape: 0xa61f1f,
    warpaint: 0xc21e18,
    emblem: 0xffa638,
    eye: 0xffe082,
    crest: 'spartan'
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie Gold',
    skin: 0xd9c2ad,
    armor: 0xe6edf7,
    armorDark: 0x9aa9bf,
    trim: 0xf7cd5e,
    leather: 0x3a4e78,
    fur: 0xdbe5f2,
    cape: 0x1e56b5,
    warpaint: 0x3a86e8,
    emblem: 0x76ecff,
    eye: 0x99f6ff,
    crest: 'valkyrie'
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Dragon',
    skin: 0x736c67,
    armor: 0x1d2029,
    armorDark: 0x11131a,
    trim: 0xff6a1f,
    leather: 0x2e1b16,
    fur: 0x2b211e,
    cape: 0x421412,
    warpaint: 0xff5214,
    emblem: 0xff621a,
    eye: 0xff7024,
    crest: 'obsidian'
  }
};

function buildArcaneCrossbowMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b3240, roughness: 0.36, metalness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe0b04e, roughness: 0.3, metalness: 0.85 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x62f2ff });

  // Main Rifle/Crossbow Stock & Barrel (points along -Z)
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.86), bodyMat);
  stock.position.set(0, 0, -0.22);
  stock.castShadow = true;
  g.add(stock);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.74), glowMat);
  rail.position.set(0, 0.075, -0.32);
  g.add(rail);

  // Swept Crossbow Energy Limbs
  for (const side of [-1, 1]) {
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.075), goldMat);
    limb.position.set(side * 0.22, 0.04, -0.48);
    limb.rotation.y = side * -0.34;
    g.add(limb);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowMat);
    tip.position.set(side * 0.42, 0.04, -0.4);
    g.add(tip);
  }

  // Sight Scope
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.24, 8), goldMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.12, -0.18);
  g.add(scope);

  return g;
}

function buildAxeMesh(scale = 1) {
  const axe = new THREE.Group();
  axe.scale.setScalar(scale);
  const haftMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.75 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8d9cb0, roughness: 0.28, metalness: 0.86 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe0b04e, roughness: 0.3, metalness: 0.86 });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x6ceeff });

  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 1.32, 8), haftMat);
  haft.position.y = 0.48;
  haft.castShadow = true;
  axe.add(haft);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), goldMat);
  collar.position.y = 1.02;
  axe.add(collar);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.44), metalMat);
  blade.position.set(0, 1.04, -0.22);
  blade.rotation.x = 0.14;
  blade.castShadow = true;
  axe.add(blade);

  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.095), runeMat);
  edge.position.set(0, 1.04, -0.44);
  edge.rotation.x = 0.14;
  axe.add(edge);

  return axe;
}

function buildAshBladeMesh(scale = 1) {
  const b = new THREE.Group();
  b.scale.setScalar(scale);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.35, metalness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a448, roughness: 0.32, metalness: 0.82 });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6e1f });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.3, 8), goldMat);
  grip.position.y = 0.08;
  b.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), goldMat);
  guard.position.y = 0.24;
  b.add(guard);

  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.78, 0.22), darkMat);
  fuller.position.set(0, 0.66, -0.06);
  fuller.castShadow = true;
  b.add(fuller);

  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.82, 0.065), fireMat);
  edge.position.set(0, 0.68, -0.18);
  b.add(edge);

  return b;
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

    this.skinId = 'spartan';
    this._buildWarriorModel();

    // Thrown Leviathan Axe world projectile
    this.worldAxe = buildAxeMesh(1.1);
    this.worldAxe.visible = false;
    scene.add(this.worldAxe);

    const tetherGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.recallLine = new THREE.Line(
      tetherGeo,
      new THREE.LineBasicMaterial({ color: 0x6ceeff, transparent: true, opacity: 0.7 })
    );
    this.recallLine.visible = false;
    scene.add(this.recallLine);

    this.bolts = [];
    this.reset();
  }

  _buildWarriorModel() {
    const s = HERO_SKINS[this.skinId];
    this.matSkin = new THREE.MeshStandardMaterial({ color: s.skin, roughness: 0.62 });
    this.matArmor = new THREE.MeshStandardMaterial({ color: s.armor, roughness: 0.34, metalness: 0.74 });
    this.matArmorDark = new THREE.MeshStandardMaterial({ color: s.armorDark, roughness: 0.44, metalness: 0.66 });
    this.matTrim = new THREE.MeshStandardMaterial({ color: s.trim, roughness: 0.28, metalness: 0.86 });
    this.matLeather = new THREE.MeshStandardMaterial({ color: s.leather, roughness: 0.78 });
    this.matFur = new THREE.MeshStandardMaterial({ color: s.fur, roughness: 0.92, flatShading: true });
    this.matBeard = new THREE.MeshStandardMaterial({ color: 0x1e1714, roughness: 0.9 });
    this.matCape = new THREE.MeshStandardMaterial({ color: s.cape, roughness: 0.7, side: THREE.DoubleSide });
    this.matWarpaint = new THREE.MeshStandardMaterial({ color: s.warpaint, roughness: 0.5 });
    this.matEmblem = new THREE.MeshBasicMaterial({ color: s.emblem });
    this.matEye = new THREE.MeshBasicMaterial({ color: s.eye });

    // Sculpted Muscular Torso
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 1.06;
    this.visual.add(this.torsoGroup);

    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 0.72, 12), this.matArmor);
    cuirass.scale.set(1.08, 1.0, 0.74);
    cuirass.castShadow = true;
    this.torsoGroup.add(cuirass);

    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.matEmblem);
    emblem.position.set(0, 0.16, -0.25);
    this.torsoGroup.add(emblem);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.285, 0.15, 12), this.matLeather);
    belt.scale.set(1.06, 1, 0.78);
    belt.position.y = -0.32;
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), this.matTrim);
    buckle.position.set(0, -0.32, -0.23);
    this.torsoGroup.add(buckle);

    const loincloth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.05), this.matCape);
    loincloth.position.set(0, -0.54, -0.21);
    this.torsoGroup.add(loincloth);

    // Fur Shoulder Mantle + Asymmetrical Pauldrons
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 - Math.abs(i) * 0.01, 0), this.matFur);
      tuft.scale.set(1.2, 0.62, 1.3);
      tuft.position.set(i * 0.16, 0.35, 0.04);
      this.torsoGroup.add(tuft);
    }

    const pL = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), this.matArmor);
    pL.position.set(-0.43, 0.29, 0);
    pL.rotation.z = 0.45;
    this.torsoGroup.add(pL);

    const pR = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), this.matTrim);
    pR.position.set(0.42, 0.28, 0);
    pR.rotation.z = -0.4;
    this.torsoGroup.add(pR);

    // Multi-Segment Animated Flowing Battle Cape
    this.capeGeo = new THREE.PlaneGeometry(0.68, 1.15, 5, 9);
    this.capeGeo.translate(0, -0.575, 0);
    this.capeBasePos = new Float32Array(this.capeGeo.attributes.position.array);
    this.cape = new THREE.Mesh(this.capeGeo, this.matCape);
    this.cape.position.set(0, 0.34, 0.23);
    this.cape.castShadow = true;
    this.torsoGroup.add(this.cape);

    // Sculpted Bearded Warrior Head + Spartan War-Paint & Crests
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.58, -0.02);
    this.torsoGroup.add(this.headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), this.matSkin);
    cranium.scale.set(0.95, 1.12, 1.02);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.24, 8), this.matBeard);
    beard.rotation.x = Math.PI + 0.14;
    beard.position.set(0, -0.15, -0.09);
    this.headGroup.add(beard);

    const scar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.02), this.matWarpaint);
    scar.position.set(-0.06, 0.04, -0.155);
    scar.rotation.z = -0.16;
    this.headGroup.add(scar);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), this.matEye);
      eye.position.set(side * 0.06, 0.026, -0.15);
      this.headGroup.add(eye);
    }

    this.crestSpartan = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 16), this.matTrim);
    this.crestSpartan.rotation.x = Math.PI / 2;
    this.crestSpartan.position.y = 0.095;
    this.headGroup.add(this.crestSpartan);

    this.crestValkyrie = new THREE.Group();
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.26), this.matTrim);
      w.position.set(side * 0.18, 0.16, 0.04);
      w.rotation.set(0.4, side * 0.25, side * -0.35);
      this.crestValkyrie.add(w);
    }
    this.crestValkyrie.visible = false;
    this.headGroup.add(this.crestValkyrie);

    this.crestObsidian = new THREE.Group();
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 6), this.matTrim);
      h.position.set(side * 0.15, 0.2, -0.02);
      h.rotation.set(-0.28, 0, side * -0.52);
      this.crestObsidian.add(h);
    }
    this.crestObsidian.visible = false;
    this.headGroup.add(this.crestObsidian);

    // Right Arm + Slot 1 Crossbow/Rifle + Slot 2 Axe + Slot 3 Right Blade
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.44, 0.25, 0);
    this.torsoGroup.add(this.rightArm);
    const rBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.3, 8), this.matSkin);
    rBicep.position.y = -0.16;
    this.rightArm.add(rBicep);
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.28, 8), this.matArmor);
    rFore.position.y = -0.4;
    this.rightArm.add(rFore);

    this.crossbowMesh = buildArcaneCrossbowMesh();
    this.crossbowMesh.position.set(-0.14, -0.42, -0.3);
    this.rightArm.add(this.crossbowMesh);

    this.axeInHand = buildAxeMesh(1.0);
    this.axeInHand.position.set(0, -0.52, -0.08);
    this.axeInHand.rotation.x = -Math.PI * 0.46;
    this.axeInHand.visible = false;
    this.rightArm.add(this.axeInHand);

    this.bladeRight = buildAshBladeMesh(0.95);
    this.bladeRight.position.set(0, -0.5, -0.08);
    this.bladeRight.rotation.x = -Math.PI * 0.46;
    this.bladeRight.visible = false;
    this.rightArm.add(this.bladeRight);

    // Left Arm + Slot 3 Left Blade
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.44, 0.25, 0);
    this.torsoGroup.add(this.leftArm);
    const lBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.3, 8), this.matSkin);
    lBicep.position.y = -0.16;
    this.leftArm.add(lBicep);
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.28, 8), this.matArmor);
    lFore.position.y = -0.4;
    this.leftArm.add(lFore);

    this.bladeLeft = buildAshBladeMesh(0.95);
    this.bladeLeft.position.set(0, -0.5, -0.08);
    this.bladeLeft.rotation.x = -Math.PI * 0.46;
    this.bladeLeft.visible = false;
    this.leftArm.add(this.bladeLeft);

    // Sculpted Legs & Greaves
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.175, 0.74, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.098, 0.36, 8), this.matArmorDark);
      thigh.position.y = -0.17;
      leg.add(thigh);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.092, 8, 6), this.matTrim);
      knee.position.set(0, -0.35, -0.03);
      leg.add(knee);
      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.076, 0.32, 8), this.matArmor);
      greave.position.y = -0.52;
      leg.add(greave);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.26), this.matLeather);
      boot.position.set(0, -0.68, -0.04);
      leg.add(boot);
      return leg;
    };
    this.leftLeg = makeLeg(-1);
    this.visual.add(this.leftLeg);
    this.rightLeg = makeLeg(1);
    this.visual.add(this.rightLeg);

    this.capePhase = 0;
  }

  setSkin(skinId) {
    const s = HERO_SKINS[skinId] || HERO_SKINS.spartan;
    this.skinId = s.id;
    this.matSkin.color.setHex(s.skin);
    this.matArmor.color.setHex(s.armor);
    this.matArmorDark.color.setHex(s.armorDark);
    this.matTrim.color.setHex(s.trim);
    this.matLeather.color.setHex(s.leather);
    this.matFur.color.setHex(s.fur);
    this.matCape.color.setHex(s.cape);
    this.matWarpaint.color.setHex(s.warpaint);
    this.matEmblem.color.setHex(s.emblem);
    this.matEye.color.setHex(s.eye);
    this.crestSpartan.visible = s.crest === 'spartan';
    this.crestValkyrie.visible = s.crest === 'valkyrie';
    this.crestObsidian.visible = s.crest === 'obsidian';
  }

  reset() {
    this.root.position.set(0, 0, 22);
    this.yaw = 0;
    this.root.rotation.y = 0;

    // Survival Stats (350 HP + Lv.2 100 Armor Shield!)
    this.maxHp = 350;
    this.hp = 350;
    this.armorLevel = 2; // 0, 1 (50), 2 (100), 3 (150)
    this.armor = 100;
    this.maxArmor = 100;
    this.medkits = 2;
    this.medkitDuration = 0.8;
    this.medkitTimer = 0; // 0.8s channel
    this.weaponTier = 1; // Upgraded via Supply Crates (+20% dmg/tier)

    // Locomotion: Jump, Crouch/Slide, Sprint, Dodge
    this.vy = 0;
    this.isGrounded = true;
    this.crouching = false;
    this.slideTimer = 0;
    this.slideDir = new THREE.Vector3();
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3();
    this.invulnTimer = 0;
    this.damageCooldown = 0;

    // 3 Weapon Slots: 1='rifle', 2='axe', 3='blades'
    this.activeSlot = 1;
    this.magSize = 24;
    this.ammo = 24;
    this.reserveAmmo = 120;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    // Melee combo state
    this.meleeTimer = 0;
    this.meleeDuration = 0;
    this.meleeHitFired = false;
    this.meleeStep = 0;
    this.meleeResetTimer = 0;

    // Axe Throw & Recall
    this.axeState = 'held'; // held | flying | embedded | returning
    this.axePos = new THREE.Vector3();
    this.axeVel = new THREE.Vector3();
    this.axeFlyTime = 0;
    this.axeHitSet = new Set();
    this.worldAxe.visible = false;
    this.recallLine.visible = false;

    this._clearBolts();
    this.walkPhase = 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this._syncWeaponMeshes();
  }

  _clearBolts() {
    for (const b of this.bolts) this.scene.remove(b.mesh);
    this.bolts = [];
  }

  get position() {
    return this.root.position;
  }

  isAlive() {
    return this.hp > 0;
  }

  get isCrouching() {
    return this.crouching;
  }

  addMedkit(count = 1) {
    this.medkits = Math.min(9, this.medkits + count);
  }

  addAmmo(count = 24) {
    this.reserveAmmo = Math.min(360, this.reserveAmmo + count);
    if (this.ammo === 0 && this.reloadTimer <= 0) {
      const take = Math.min(this.magSize, this.reserveAmmo);
      this.ammo = take;
      this.reserveAmmo -= take;
    }
  }

  upgradeWeapons() {
    this.weaponTier = Math.min(5, this.weaponTier + 1);
  }

  selectSlot(slot) {
    if (![1, 2, 3].includes(slot) || this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.reloadTimer = 0;
    this.meleeStep = 0;
    this.audio.playWeaponSwitch(slot === 3);
    this._syncWeaponMeshes();
  }

  _syncWeaponMeshes() {
    this.crossbowMesh.visible = this.activeSlot === 1;
    this.axeInHand.visible = this.activeSlot === 2 && this.axeState === 'held';
    this.bladeRight.visible = this.activeSlot === 3;
    this.bladeLeft.visible = this.activeSlot === 3;
  }

  equipArmor(level) {
    const caps = [0, 50, 100, 150];
    const newMax = caps[Math.min(3, Math.max(1, level))];
    if (level > this.armorLevel || this.armor < newMax) {
      this.armorLevel = Math.max(this.armorLevel, level);
      this.maxArmor = caps[this.armorLevel];
      this.armor = this.maxArmor;
      this.audio.playUpgrade();
      return true;
    }
    return false;
  }

  startMedkit() {
    if (!this.isAlive() || this.medkits <= 0 || this.hp >= this.maxHp || this.medkitTimer > 0) return false;
    this.medkitTimer = this.medkitDuration;
    this.audio.playHealOrb();
    return true;
  }

  healOnKill(amount = 25) {
    if (!this.isAlive()) return;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = Math.round(this.hp - prev);
    if (gained > 0) {
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 10, 'frost', 4.5);
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.25, 0)), `+${gained} HP`, 'callout-heal');
    }
  }

  triggerReloadOrAxe(cameraYaw, aimTargetPoint) {
    if (!this.isAlive()) return;
    if (this.activeSlot === 1) {
      if (this.reloadTimer <= 0 && this.ammo < this.magSize && this.reserveAmmo > 0) {
        this.reloadTimer = 1.35;
        this.audio.playReload?.();
      }
    } else if (this.activeSlot === 2) {
      if (this.axeState === 'held') {
        this.axeState = 'flying';
        this.axeFlyTime = 0;
        this.axeHitSet.clear();
        this.axeInHand.visible = false;
        this.worldAxe.visible = true;
        this.yaw = cameraYaw;
        this.axePos.set(
          this.root.position.x + Math.cos(this.yaw) * 0.4,
          this.root.position.y + 1.4,
          this.root.position.z - Math.sin(this.yaw) * 0.4
        );
        const dir = _toTarget.subVectors(aimTargetPoint, this.axePos).normalize();
        this.axeVel.copy(dir).multiplyScalar(36);
        this.worldAxe.position.copy(this.axePos);
        this.audio.playAxeThrow();
      } else if (this.axeState === 'flying' || this.axeState === 'embedded') {
        this.axeState = 'returning';
        this.axeHitSet.clear();
        this.recallLine.visible = true;
        this.audio.playAxeRecall();
      }
    }
  }

  receiveDamage(rawDmg, callbacks) {
    if (!this.isAlive() || this.invulnTimer > 0 || this.damageCooldown > 0) return false;
    let dmg = rawDmg;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.round(rawDmg * 0.55));
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.damageCooldown = 0.8;
    this.medkitTimer = 0; // Interrupt medkit on hit
    this.audio.playPlayerHurt();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 8, 'crimson', 5.5);
    callbacks?.onPlayerHurt?.(dmg);
    return true;
  }

  _fireBolt(cameraYaw, aimTargetPoint, isAiming) {
    if (this.ammo <= 0) {
      this.triggerReloadOrAxe(cameraYaw, aimTargetPoint);
      return false;
    }
    this.ammo--;
    this.fireCooldown = 0.135;
    this.medkitTimer = 0;
    this.yaw = cameraYaw;

    const muzzle = new THREE.Vector3(
      this.root.position.x + Math.cos(this.yaw) * 0.34 - Math.sin(this.yaw) * 0.65,
      this.root.position.y + (this.crouching ? 1.05 : 1.44),
      this.root.position.z - Math.sin(this.yaw) * 0.34 - Math.cos(this.yaw) * 0.65
    );
    const dir = _toTarget.subVectors(aimTargetPoint, muzzle).normalize();
    // Crisp tiny spread when hip-firing; laser-pinpoint in ADS Scope!
    const spread = isAiming ? 0.004 : this.isMoving ? 0.022 : 0.011;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.9, 6),
      new THREE.MeshBasicMaterial({ color: 0x62f2ff })
    );
    mesh.rotation.x = Math.PI / 2;
    const grp = new THREE.Group();
    grp.add(mesh);
    grp.position.copy(muzzle);
    grp.lookAt(muzzle.clone().add(dir));
    this.scene.add(grp);

    const dmg = Math.round(38 * (1 + (this.weaponTier - 1) * 0.2));
    this.bolts.push({ mesh: grp, pos: muzzle, vel: dir.multiplyScalar(78), dmg, life: 1.25 });
    this.audio.playRifleShot?.();
    this.vfx.spawnBurst(muzzle, 4, 'electric', 4, 2);
    return true;
  }

  update(dt, input, cameraYaw, aimTargetPoint, world, enemies, callbacks) {
    const events = { firedBolt: false, meleeHit: null, axeCaught: false };
    if (!this.isAlive()) {
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.46, dt * 8);
      return events;
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.damageCooldown > 0) this.damageCooldown -= dt;
    if (this.meleeResetTimer > 0) this.meleeResetTimer -= dt;

    // Medkit channel
    if (this.medkitTimer > 0) {
      this.medkitTimer -= dt;
      if (this.medkitTimer <= 0) {
        this.medkitTimer = 0;
        this.medkits = Math.max(0, this.medkits - 1);
        this.hp = Math.min(this.maxHp, this.hp + 100);
        this.audio.playHealOrb();
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, 'frost', 5.5);
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.3, 0)), '+100 HP MEDKIT', 'callout-heal');
      }
    }

    // Reload timer
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const need = this.magSize - this.ammo;
        const take = Math.min(need, this.reserveAmmo);
        this.ammo += take;
        this.reserveAmmo -= take;
        this.audio.playLockOn();
      }
    }

    // Movement vector relative to camera
    _fwd.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    _move.set(0, 0, 0).addScaledVector(_fwd, input.moveY).addScaledVector(_right, input.moveX);
    const hasMove = _move.lengthSq() > 0.01;
    if (hasMove) _move.normalize();

    // Crouch / Tactical Slide
    if (input.crouch) {
      if (this.isSprinting && this.isGrounded && this.slideTimer <= 0) {
        this.slideTimer = 0.42;
        this.slideDir.copy(hasMove ? _move : _fwd);
        this.crouching = true;
        this.audio.playDodge();
      } else {
        this.crouching = !this.crouching;
      }
    }

    // Quick Dodge Roll
    if (input.dodge && this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
      this.dodgeTimer = 0.28;
      this.dodgeCooldown = 0.7;
      this.invulnTimer = 0.34;
      this.crouching = false;
      this.dodgeDir.copy(hasMove ? _move : _fwd);
      this.yaw = Math.atan2(-this.dodgeDir.x, -this.dodgeDir.z);
      this.audio.playDodge();
    }

    // Real Jump with Gravity
    if (input.jump && this.isGrounded) {
      this.vy = 8.6;
      this.isGrounded = false;
      this.crouching = false;
      this.audio.playDodge();
    }

    // Horizontal Locomotion
    this.isMoving = hasMove;
    this.isSprinting = Boolean(input.sprint) && hasMove && !input.aim && !this.crouching && this.medkitTimer <= 0;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.root.position.addScaledVector(this.dodgeDir, 16.5 * dt);
    } else if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      this.root.position.addScaledVector(this.slideDir, 13.5 * dt);
      if (this.slideTimer <= 0) this.crouching = false;
    } else if (hasMove) {
      let spd = this.isSprinting ? 10.4 : this.crouching ? 4.4 : input.aim ? 5.2 : 7.6;
      if (this.medkitTimer > 0) spd *= 0.45;
      this.root.position.addScaledVector(_move, spd * dt);

      // Face camera forward while aiming/firing; face movement direction while freely sprinting
      const faceCam = input.aim || input.fire || this.meleeTimer > 0;
      const targetYaw = faceCam ? cameraYaw : Math.atan2(-_move.x, -_move.z);
      this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 15);
    } else if (input.aim || input.fire) {
      this.yaw += shortestAngleDiff(this.yaw, cameraYaw) * Math.min(1, dt * 18);
    }

    // Vertical Gravity & Landing
    this.vy -= 22.0 * dt;
    this.root.position.y += this.vy * dt;
    if (this.root.position.y <= 0) {
      this.root.position.y = 0;
      this.vy = 0;
      this.isGrounded = true;
    }

    // Smooth sliding collision against all island walls, towers, boulders & cover!
    world.resolveObstacles(this.root.position, 0.55);
    this.root.rotation.y = this.yaw;

    // Weapon Fire / Melee Attack
    if (input.fire && this.dodgeTimer <= 0 && this.reloadTimer <= 0) {
      if (this.activeSlot === 1 && this.fireCooldown <= 0) {
        events.firedBolt = this._fireBolt(cameraYaw, aimTargetPoint, input.aim);
      } else if ((this.activeSlot === 2 || this.activeSlot === 3) && this.meleeTimer <= 0) {
        this.yaw = cameraYaw;
        const isBlades = this.activeSlot === 3;
        const maxSteps = isBlades ? 4 : 3;
        this.meleeStep = this.meleeResetTimer > 0 ? (this.meleeStep % maxSteps) + 1 : 1;
        this.meleeDuration = isBlades ? 0.24 : 0.36;
        this.meleeTimer = this.meleeDuration;
        this.meleeHitFired = false;
        this.meleeResetTimer = 0.7;
        this.audio.playSwing(this.meleeStep, !isBlades && this.meleeStep === 3);
      }
    }

    if (this.meleeTimer > 0) {
      this.meleeTimer -= dt;
      if (!this.meleeHitFired && this.meleeTimer <= this.meleeDuration * 0.58) {
        this.meleeHitFired = true;
        const isBlades = this.activeSlot === 3;
        const tierMul = 1 + (this.weaponTier - 1) * 0.2;
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);
        this.vfx.spawnSlashArc(
          this.root.position,
          this.yaw,
          this.meleeStep % 2 === 0 ? -0.22 : 0.22,
          isBlades ? 0xff7024 : 0x6ceeff,
          isBlades ? 1.45 : 1.25,
          this.meleeStep % 2 === 0
        );
        events.meleeHit = {
          dmg: Math.round((isBlades ? 46 : 70) * tierMul),
          range: isBlades ? 4.1 : 3.5,
          arcDot: isBlades ? -0.35 : 0.0,
          heavy: !isBlades,
          fwdX,
          fwdZ
        };
      }
    }

    this._updateBolts(dt, world, enemies, callbacks);
    events.axeCaught = this._updateWorldAxe(dt, world, enemies, callbacks);
    this._animate(dt, input.aim);

    return events;
  }

  _updateBolts(dt, world, enemies, callbacks) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      let hit = b.life <= 0 || b.pos.y < 0.05 || world.hitObstaclePoint(b.pos);
      if (hit && b.life > 0) {
        this.vfx.spawnBurst(b.pos, 5, 'dust', 4, 12);
      }

      if (!hit) {
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          const dx = e.position.x - b.pos.x;
          const dz = e.position.z - b.pos.z;
          const hitR = e.isBoss ? 1.55 : (e.radius || 0.72) + 0.28;
          if (dx * dx + dz * dz < hitR * hitR && b.pos.y >= e.position.y && b.pos.y <= e.position.y + (e.isBoss ? 4.2 : 2.35)) {
            // Headshot check (upper 28% of enemy silhouette -> 2x Critical!)
            const headMinY = e.position.y + (e.isBoss ? 3.05 : 1.52);
            const isHeadshot = b.pos.y >= headMinY;
            callbacks?.onBoltHitEnemy?.(e, b.dmg * (isHeadshot ? 2 : 1), isHeadshot, b.pos);
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }

  _updateWorldAxe(dt, world, enemies, callbacks) {
    if (this.axeState === 'held') return false;
    if (this.axeState === 'flying') {
      this.axeFlyTime += dt;
      this.axePos.addScaledVector(this.axeVel, dt);
      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x -= 28 * dt;
      if (Math.random() < 0.6) this.vfx.spawnBurst(this.axePos, 1, 'frost', 2, 3);

      for (const e of enemies) {
        if (!e.isAlive() || this.axeHitSet.has(e)) continue;
        const dx = e.position.x - this.axePos.x;
        const dz = e.position.z - this.axePos.z;
        const hitR = e.isBoss ? 1.8 : 1.05;
        if (dx * dx + dz * dz < hitR * hitR && Math.abs(this.axePos.y - (e.position.y + 1.3)) < 1.8) {
          this.axeHitSet.add(e);
          const dmg = Math.round(100 * (1 + (this.weaponTier - 1) * 0.2));
          callbacks?.onAxeHitEnemy?.(e, dmg, this.axePos);
          this.axeState = 'embedded';
          this.audio.playAxeStick();
          return false;
        }
      }
      if (this.axePos.y <= 0.2 || this.axeFlyTime > 1.2 || world.hitObstaclePoint(this.axePos)) {
        this.axeState = 'embedded';
        this.audio.playAxeStick();
      }
    } else if (this.axeState === 'returning') {
      const hand = new THREE.Vector3(
        this.root.position.x + Math.cos(this.yaw) * 0.4,
        this.root.position.y + 1.35,
        this.root.position.z - Math.sin(this.yaw) * 0.4
      );
      const toHand = _toTarget.subVectors(hand, this.axePos);
      const dist = toHand.length();
      if (dist < 1.15) {
        this.axeState = 'held';
        this.worldAxe.visible = false;
        this.recallLine.visible = false;
        this._syncWeaponMeshes();
        this.audio.playAxeCatch();
        return true;
      }
      toHand.normalize();
      this.axePos.addScaledVector(toHand, 42 * dt);
      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x += 30 * dt;
      const arr = this.recallLine.geometry.attributes.position.array;
      arr[0] = this.axePos.x; arr[1] = this.axePos.y; arr[2] = this.axePos.z;
      arr[3] = hand.x; arr[4] = hand.y; arr[5] = hand.z;
      this.recallLine.geometry.attributes.position.needsUpdate = true;

      for (const e of enemies) {
        if (!e.isAlive() || this.axeHitSet.has(e)) continue;
        if (Math.hypot(e.position.x - this.axePos.x, e.position.z - this.axePos.z) < 1.25) {
          this.axeHitSet.add(e);
          const returnDmg = Math.round(65 * (1 + (this.weaponTier - 1) * 0.2));
          callbacks?.onAxeHitEnemy?.(e, returnDmg, this.axePos);
        }
      }
    }
    return false;
  }

  _animate(dt, isAiming) {
    const k = Math.min(1, dt * 16);
    const crouchY = this.crouching ? -0.34 : 0;
    this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, crouchY, k);

    let torsoX = this.crouching ? -0.26 : this.isSprinting ? -0.22 : 0;
    let torsoY = 0;
    let rArmX = this.activeSlot === 1 ? 1.35 : 0.25;
    let lArmX = this.activeSlot === 1 ? 1.15 : 0.25;
    let rArmZ = -0.1;

    if (this.dodgeTimer > 0) {
      torsoX = -0.55;
      this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, 0.35, k);
    } else {
      this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, 0, k);
    }

    if (this.meleeTimer > 0) {
      const p = 1 - this.meleeTimer / this.meleeDuration;
      torsoY = this.meleeStep % 2 === 0 ? THREE.MathUtils.lerp(0.8, -0.8, p) : THREE.MathUtils.lerp(-0.8, 0.8, p);
      rArmX = THREE.MathUtils.lerp(1.6, -0.5, p);
      rArmZ = THREE.MathUtils.lerp(0.9, -0.9, p);
    } else if (isAiming && this.activeSlot === 1) {
      rArmX = 1.52;
      lArmX = 1.38;
    }

    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, torsoX, k);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoY, k);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, k);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, k);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, k);

    if (this.isMoving && this.isGrounded) {
      this.walkPhase += dt * (this.isSprinting ? 14 : 9.5);
    }
    const stride = this.isMoving && this.isGrounded ? Math.sin(this.walkPhase) * (this.isSprinting ? 0.72 : 0.5) : 0;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, stride, k);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -stride, k);

    // Flowing Cape Cloth-Wave Animation
    this.capePhase += dt * (this.isSprinting ? 13 : this.isMoving ? 9 : 3.2);
    const billow = this.dodgeTimer > 0 || this.slideTimer > 0 ? 0.6 : this.isSprinting ? 0.48 : this.isMoving ? 0.28 : 0.08;
    const posAttr = this.capeGeo.attributes.position;
    const arr = posAttr.array;
    const base = this.capeBasePos;
    for (let i = 0; i < posAttr.count; i++) {
      const ix = i * 3;
      const t = Math.min(1, Math.max(0, -base[ix + 1] / 1.15));
      const t2 = t * t;
      arr[ix] = base[ix] * (1 + t * 0.2);
      arr[ix + 1] = base[ix + 1] * (1 - billow * 0.14 * t);
      arr[ix + 2] = base[ix + 2] + billow * t2 * 1.1 + Math.sin(this.capePhase - t * 5) * 0.09 * t2;
    }
    posAttr.needsUpdate = true;
  }
}
