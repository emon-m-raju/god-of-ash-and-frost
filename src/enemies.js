import * as THREE from 'three';
import { ISLAND_RADIUS } from './world.js';
import { VoidKingBoss } from './voidking.js';
import { createRim } from './rim.js';
import {
  getSkinMaps,
  getMetalMaps,
  getLeatherMaps,
  getFabricMaps,
  getFurMaps,
  getObsidianMaps,
  getEyeTexture
} from './textures.js';

const _proj = new THREE.Vector3();
const _enTmpA = new THREE.Vector3();
const _enTmpB = new THREE.Vector3();
const _enDir = new THREE.Vector3();
const _raiderMatCache = new Map();
const _raiderGeoCache = {};
const _enContactGeo = new THREE.CircleGeometry(1, 10);
_enContactGeo.rotateX(-Math.PI / 2);
const _enContactMat = new THREE.MeshBasicMaterial({
  color: 0x09120e,
  transparent: true,
  opacity: 0.4,
  depthWrite: false
});

function getSharedRaiderMats(type, isValk, isMobile = false) {
  const key = `${type}_${isValk ? 1 : 0}_${isMobile ? 1 : 0}`;
  if (_raiderMatCache.has(key)) return _raiderMatCache.get(key);

  const isRegion = type === 'regionboss';
  const isMini = type === 'miniboss' || isRegion;
  const isShield = type === 'shield';
  const isMarksman = type === 'marksman';

  const skinMaps = getSkinMaps();
  const metalMaps = getMetalMaps();
  const leatherMaps = getLeatherMaps();
  const fabricMaps = getFabricMaps();
  const furMaps = getFurMaps();
  const obsidianMaps = getObsidianMaps();

  const armorColor = isValk
    ? 0x26394d
    : isRegion
      ? 0x4b2c1a
      : isMini
        ? 0x2a2434
        : isShield
          ? 0x353c48
          : isMarksman
            ? 0x243036
            : 0x382826;
  const accentColor = isValk
    ? 0x28f5ff
    : isRegion
      ? 0xffa62b
      : isMini
        ? 0xff9f1c
        : isShield
          ? 0xd69a2d
          : isMarksman
            ? 0xe03248
            : 0xe25822;
  const skinTint = isValk ? 0xd9ad92 : isMini ? 0xa97d65 : isShield ? 0xb58669 : 0xc08c6c;
  const useObsidian = isMini && !isValk;
  const plateMaps = useObsidian ? obsidianMaps : metalMaps;
  const eyeHex = isValk ? 0x38f5ff : isMini ? 0xffbf38 : isShield ? 0xffd25a : isMarksman ? 0xff465c : 0xff8c38;

  const mats = {
    skinMat: new THREE.MeshStandardMaterial({
      color: skinTint,
      map: skinMaps.map,
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.012,
      roughnessMap: skinMaps.roughnessMap,
      roughness: 0.62,
      metalness: 0.03
    }),
    armorMat: new THREE.MeshStandardMaterial({
      color: armorColor,
      map: plateMaps.map,
      bumpMap: plateMaps.bumpMap,
      bumpScale: useObsidian ? 0.028 : 0.018,
      roughnessMap: plateMaps.roughnessMap,
      roughness: isValk ? 0.28 : 0.38,
      metalness: isValk ? 0.82 : 0.72
    }),
    steelMat: new THREE.MeshStandardMaterial({
      color: isValk ? 0x99b8cc : 0x8a95a2,
      map: metalMaps.map,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: metalMaps.roughnessMap,
      roughness: 0.25,
      metalness: 0.88
    }),
    leatherMat: new THREE.MeshStandardMaterial({
      color: isMarksman ? 0x3c2e24 : isShield ? 0x4b3322 : 0x543824,
      map: leatherMaps.map,
      bumpMap: leatherMaps.bumpMap,
      bumpScale: 0.022,
      roughnessMap: leatherMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.08
    }),
    clothMat: new THREE.MeshStandardMaterial({
      color: isValk ? 0x1a3346 : isMarksman ? 0x1d262c : isShield ? 0x2c2520 : 0x2f2321,
      map: fabricMaps.map,
      bumpMap: fabricMaps.bumpMap,
      bumpScale: 0.016,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide
    }),
    furMat: new THREE.MeshStandardMaterial({
      color: isValk ? 0xcbd5df : isMini ? 0x4a3b32 : 0x625347,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.035,
      roughness: 0.92,
      metalness: 0.02
    }),
    accentMat: new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: isMini ? 0.42 : 0.28,
      roughness: 0.32,
      metalness: 0.65
    }),
    hairMat: new THREE.MeshStandardMaterial({
      color: isValk ? 0x1d1a22 : 0x241914,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.05
    }),
    hornMat: new THREE.MeshStandardMaterial({
      color: isRegion ? 0xd2b382 : 0xb29a78,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.56,
      metalness: 0.1
    }),
    eyeBallMat: new THREE.MeshBasicMaterial({ map: getEyeTexture(eyeHex) }),
    corneaMat: isMobile
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.24,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04
        })
  };
  _raiderMatCache.set(key, mats);
  return mats;
}

function getRaiderSharedPrimitiveGeos() {
  if (_raiderGeoCache.ready) return _raiderGeoCache;
  _raiderGeoCache.ready = true;
  const makeLimbGeo = (rTop, rMid, rBot, len) => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(rTop, 0.02 * len),
      new THREE.Vector2(rTop * 1.06, 0.28 * len),
      new THREE.Vector2(rMid, 0.55 * len),
      new THREE.Vector2(rBot * 1.02, 0.85 * len),
      new THREE.Vector2(rBot, len)
    ];
    const g = new THREE.LatheGeometry(pts, 8);
    g.translate(0, -len, 0);
    return g;
  };
  _raiderGeoCache.upperArmGeo = makeLimbGeo(0.078, 0.068, 0.058, 0.28);
  _raiderGeoCache.forearmGeo = makeLimbGeo(0.056, 0.052, 0.042, 0.25);
  _raiderGeoCache.thighGeo = makeLimbGeo(0.105, 0.088, 0.072, 0.34);
  _raiderGeoCache.shinGeo = makeLimbGeo(0.070, 0.065, 0.048, 0.34);
  _raiderGeoCache.bracerGeo = new THREE.CylinderGeometry(0.058, 0.046, 0.17, 8);
  _raiderGeoCache.greaveGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.24, 8);
  _raiderGeoCache.handGeo = new THREE.SphereGeometry(0.048, 6, 5);
  _raiderGeoCache.kneeGeo = new THREE.SphereGeometry(0.074, 7, 5);
  _raiderGeoCache.bootGeo = new THREE.BoxGeometry(0.105, 0.085, 0.22);
  _raiderGeoCache.craniumGeo = new THREE.SphereGeometry(0.145, 10, 8);
  _raiderGeoCache.jawGeo = new THREE.CylinderGeometry(0.108, 0.072, 0.12, 8);
  _raiderGeoCache.noseGeo = new THREE.ConeGeometry(0.021, 0.058, 5);
  _raiderGeoCache.eyeSocketGeo = new THREE.SphereGeometry(0.024, 6, 5);
  _raiderGeoCache.eyeBallGeo = new THREE.SphereGeometry(0.021, 7, 5);
  _raiderGeoCache.telegraphGeo = new THREE.OctahedronGeometry(0.24, 0);
  _raiderGeoCache.eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x160e0c });
  return _raiderGeoCache;
}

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
  constructor(scene, vfx, world, barContainer, type, spawnPos, index, customName = null, hpScale = 1, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.world = world;
    this.isMobile = Boolean(isMobile);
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
    this.chillTimer = 0;
    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDps = 14;
    this.guardActive = this.type === 'shield';
    this.guardBroken = false;
    this.shotCounter = 0;
    this.nextAttackKind = 'bolt';
    this.flankAngle = 0;

    this.root = new THREE.Group();
    this.root.position.set(spawnPos.x, 0, spawnPos.z);
    this.yaw = Math.random() * Math.PI * 2;
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.contactShadow = new THREE.Mesh(_enContactGeo, _enContactMat);
    this.contactShadow.position.y = 0.03;
    this.contactShadow.scale.setScalar(this.radius * 1.15);
    this.contactShadow.visible = this.isMobile;
    this.root.add(this.contactShadow);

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

    // Floating HP bar (dirty-checked for zero DOM thrash)
    this.barEl = document.createElement('div');
    this.barEl.className = 'enemy-bar hidden';
    const barClass =
      this.type === 'miniboss' ? 'miniboss' : this.type === 'shield' ? 'shield' : this.type === 'marksman' ? 'marksman' : 'rusher';
    this.barEl.innerHTML = `<div class="enemy-bar-fill ${barClass}"></div>`;
    barContainer.appendChild(this.barEl);
    this.barFill = this.barEl.querySelector('.enemy-bar-fill');
    this._barHidden = true;
    this._barTransform = '';
    this._barWidth = '100%';
  }

  _buildMesh() {
    const isRegion = this.type === 'regionboss';
    const isMini = this.type === 'miniboss' || isRegion;
    const isShield = this.type === 'shield';
    const isMarksman = this.type === 'marksman';
    const isValk = isRegion && this.regionVariant === 'valkyrie';

    if (isRegion) this.visual.scale.setScalar(1.88);
    else if (isMini) this.visual.scale.setScalar(1.68);
    else if (isShield) this.visual.scale.setScalar(1.16);
    else if (!isMarksman) this.visual.scale.setScalar(1.04);

    const {
      skinMat,
      armorMat,
      steelMat,
      leatherMat,
      clothMat,
      furMat,
      accentMat,
      hairMat,
      hornMat,
      eyeBallMat,
      corneaMat
    } = getSharedRaiderMats(this.type, isValk, this.isMobile);
    const prims = getRaiderSharedPrimitiveGeos();

    const castShadowObj = (o) => {
      o.castShadow = !this.isMobile;
      o.receiveShadow = !this.isMobile;
      return o;
    };

    // ========================================================
    // TORSO (Anatomical musculature + segmented plate/leather)
    // ========================================================
    this.torso = new THREE.Group();
    this.torso.position.y = 1.02;
    this.visual.add(this.torso);

    const chestKey = `chest_${isValk ? 1 : 0}`;
    if (!_raiderGeoCache[chestKey]) {
      const torsoPts = isValk
        ? [
            new THREE.Vector2(0.001, -0.34),
            new THREE.Vector2(0.20, -0.32),
            new THREE.Vector2(0.165, -0.10),
            new THREE.Vector2(0.21, 0.08),
            new THREE.Vector2(0.25, 0.26),
            new THREE.Vector2(0.13, 0.35),
            new THREE.Vector2(0.082, 0.44),
            new THREE.Vector2(0.001, 0.46)
          ]
        : [
            new THREE.Vector2(0.001, -0.34),
            new THREE.Vector2(0.23, -0.32),
            new THREE.Vector2(0.21, -0.09),
            new THREE.Vector2(0.28, 0.14),
            new THREE.Vector2(0.305, 0.27),
            new THREE.Vector2(0.15, 0.36),
            new THREE.Vector2(0.095, 0.45),
            new THREE.Vector2(0.001, 0.47)
          ];
      _raiderGeoCache[chestKey] = new THREE.LatheGeometry(torsoPts, 10);
    }
    const chest = castShadowObj(new THREE.Mesh(_raiderGeoCache[chestKey], isMarksman ? leatherMat : clothMat));
    chest.scale.set(isMini ? 1.12 : 1.02, 1, 0.72);
    this.torso.add(chest);

    const plateKey = `plate_${isValk ? 1 : 0}`;
    if (!_raiderGeoCache[plateKey]) {
      const platePts = isValk
        ? [
            new THREE.Vector2(0.18, -0.08),
            new THREE.Vector2(0.225, 0.10),
            new THREE.Vector2(0.26, 0.26),
            new THREE.Vector2(0.15, 0.34)
          ]
        : [
            new THREE.Vector2(0.225, -0.09),
            new THREE.Vector2(0.295, 0.14),
            new THREE.Vector2(0.32, 0.26),
            new THREE.Vector2(0.175, 0.34)
          ];
      _raiderGeoCache[plateKey] = new THREE.LatheGeometry(platePts, 10);
    }
    const breastplate = castShadowObj(new THREE.Mesh(_raiderGeoCache[plateKey], armorMat));
    breastplate.scale.set(isMini ? 1.12 : 1.02, 1, 0.75);
    this.torso.add(breastplate);

    // Pectoral & Rune Chest Trim
    const chestPlateAccent = new THREE.Mesh(
      new THREE.TorusGeometry(isValk ? 0.17 : 0.20, 0.022, 5, 10, Math.PI),
      accentMat
    );
    chestPlateAccent.position.set(0, 0.15, -0.17);
    chestPlateAccent.rotation.x = Math.PI + 0.18;
    this.torso.add(chestPlateAccent);

    // Fur collar for Shield / MiniBoss / Valkyrie
    if (isMini || isShield) {
      if (!_raiderGeoCache.collarGeo) {
        const collarPts = [
          new THREE.Vector2(0.16, 0.30),
          new THREE.Vector2(0.27, 0.33),
          new THREE.Vector2(0.24, 0.39),
          new THREE.Vector2(0.14, 0.36)
        ];
        _raiderGeoCache.collarGeo = new THREE.LatheGeometry(collarPts, 10);
      }
      const furCollar = castShadowObj(new THREE.Mesh(_raiderGeoCache.collarGeo, furMat));
      furCollar.scale.set(1.12, 1, 0.85);
      this.torso.add(furCollar);
    }

    // Crossed leather chest baldrics & Heavy Belt with metal buckle
    for (const s of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.56, 0.34), leatherMat);
      strap.position.set(0, 0.08, 0);
      strap.rotation.z = s * 0.52;
      this.torso.add(strap);
    }
    const beltPts = [
      new THREE.Vector2(0.23, -0.22),
      new THREE.Vector2(0.255, -0.15),
      new THREE.Vector2(0.235, -0.07)
    ];
    const belt = castShadowObj(new THREE.Mesh(new THREE.LatheGeometry(beltPts, 16), leatherMat));
    belt.scale.set(isMini ? 1.12 : 1.03, 1, 0.78);
    this.torso.add(belt);

    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.032, 12), accentMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, -0.15, -0.205);
    this.torso.add(buckle);

    // Segmented Waist Tassets & Battle Kilt Panels
    const tassetShape = new THREE.Shape();
    tassetShape.moveTo(-0.085, 0);
    tassetShape.lineTo(0.085, 0);
    tassetShape.lineTo(0.062, -0.28);
    tassetShape.lineTo(0, -0.34);
    tassetShape.lineTo(-0.062, -0.28);
    tassetShape.closePath();
    const tassetGeo = new THREE.ExtrudeGeometry(tassetShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
    for (const [tx, tz, ry, mat] of [
      [0, -0.21, 0, leatherMat],
      [-0.22, -0.02, -Math.PI / 2, armorMat],
      [0.22, -0.02, Math.PI / 2, armorMat],
      [0, 0.21, Math.PI, clothMat]
    ]) {
      const tass = castShadowObj(new THREE.Mesh(tassetGeo, mat));
      tass.position.set(tx, -0.19, tz);
      tass.rotation.y = ry;
      tass.rotation.x = 0.14;
      this.torso.add(tass);
    }

    // Layered Articulated Pauldrons
    for (const s of [-1, 1]) {
      const pauldronGrp = new THREE.Group();
      pauldronGrp.position.set(s * (isValk ? 0.30 : 0.34), 0.24, 0);
      this.torso.add(pauldronGrp);

      const mainShell = castShadowObj(
        new THREE.Mesh(
          new THREE.SphereGeometry(isMini ? 0.19 : 0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          armorMat
        )
      );
      mainShell.rotation.z = s * -0.45;
      mainShell.scale.set(1.12, 0.85, 1.05);
      pauldronGrp.add(mainShell);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(isMini ? 0.17 : 0.14, 0.016, 6, 16, Math.PI), accentMat);
      trim.rotation.z = s * -0.45;
      trim.rotation.y = Math.PI / 2;
      trim.position.y = -0.02;
      pauldronGrp.add(trim);

      if (isMini) {
        const spike = castShadowObj(new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 8), steelMat));
        spike.position.set(s * 0.07, 0.15, 0);
        spike.rotation.z = s * -0.5;
        pauldronGrp.add(spike);
      }
    }

    // Frostflame Valkyrie Sculpted Articulated Feathered Wings
    this.leftWing = null;
    this.rightWing = null;
    if (isValk) {
      const featherShape = new THREE.Shape();
      featherShape.moveTo(0, 0);
      featherShape.quadraticCurveTo(0.14, 0.28, 0.05, 0.68);
      featherShape.lineTo(0, 0.74);
      featherShape.lineTo(-0.04, 0.45);
      featherShape.closePath();
      const featherGeo = new THREE.ExtrudeGeometry(featherShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });

      for (const s of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(s * 0.14, 0.22, 0.22);
        wing.rotation.y = s * -0.35;
        this.torso.add(wing);

        for (let i = 0; i < 6; i++) {
          const f = castShadowObj(new THREE.Mesh(featherGeo, i % 2 === 0 ? steelMat : accentMat));
          f.position.set(s * (0.08 + i * 0.085), 0.06 - i * 0.05, i * 0.01);
          f.rotation.z = s * -(0.28 + i * 0.20);
          f.scale.set(1.0, 1.08 - i * 0.1, 1);
          wing.add(f);
        }
        if (s < 0) this.leftWing = wing;
        else this.rightWing = wing;
      }
    }

    // ========================================================
    // HEAD: Anatomical Sculpted Face + Eyes + War Helm / Hood
    // ========================================================
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    const cranium = castShadowObj(new THREE.Mesh(prims.craniumGeo, skinMat));
    cranium.scale.set(0.92, 1.06, 0.98);
    this.head.add(cranium);

    const jaw = new THREE.Mesh(prims.jawGeo, skinMat);
    jaw.scale.set(0.95, 1, 0.95);
    jaw.position.set(0, -0.075, -0.025);
    this.head.add(jaw);

    const nose = new THREE.Mesh(prims.noseGeo, skinMat);
    nose.rotation.x = -Math.PI * 0.38;
    nose.position.set(0, -0.005, -0.148);
    this.head.add(nose);

    const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.024, 0.045), skinMat);
    browRidge.position.set(0, 0.04, -0.122);
    this.head.add(browRidge);

    // Scarred Cheek & Multi-layer PBR Eyes
    for (const s of [-1, 1]) {
      const socket = new THREE.Mesh(prims.eyeSocketGeo, prims.eyeDarkMat);
      socket.position.set(s * 0.045, 0.022, -0.118);
      this.head.add(socket);

      const eyeBall = new THREE.Mesh(prims.eyeBallGeo, eyeBallMat);
      eyeBall.position.set(s * 0.045, 0.022, -0.123);
      eyeBall.rotation.y = -Math.PI / 2;
      this.head.add(eyeBall);

      const cornea = new THREE.Mesh(prims.eyeBallGeo, corneaMat);
      cornea.scale.setScalar(1.07);
      cornea.position.copy(eyeBall.position);
      this.head.add(cornea);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairMat);
      brow.position.set(s * 0.046, 0.044, -0.132);
      brow.rotation.z = s * -0.22;
      this.head.add(brow);
    }

    if (isMarksman) {
      // Hooded cowl & dark cloth face mask over lower jaw
      const hood = castShadowObj(
        new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14, -0.15, Math.PI * 2, 0, Math.PI * 0.72), clothMat)
      );
      hood.rotation.x = 0.22;
      hood.scale.set(1.02, 1.08, 1.12);
      this.head.add(hood);

      const faceMask = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.095, 0.10, 12, 1, false, -Math.PI * 0.55, Math.PI * 1.1), leatherMat);
      faceMask.rotation.y = Math.PI;
      faceMask.position.set(0, -0.055, -0.02);
      this.head.add(faceMask);
    } else if (isShield || isMini) {
      // Heavy Steel War-Helm / Valkyrie Crown leaving jaw & eyes visible
      const dome = castShadowObj(
        new THREE.Mesh(new THREE.SphereGeometry(0.162, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), armorMat)
      );
      dome.position.y = 0.02;
      this.head.add(dome);

      const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.016, 8, 20), accentMat);
      helmRim.rotation.x = Math.PI / 2;
      helmRim.position.y = 0.035;
      this.head.add(helmRim);

      const nasalGuard = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.11, 0.028), steelMat);
      nasalGuard.position.set(0, 0.015, -0.155);
      this.head.add(nasalGuard);

      for (const s of [-1, 1]) {
        const cheekGuard = castShadowObj(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.12), armorMat));
        cheekGuard.position.set(s * 0.13, -0.04, -0.04);
        cheekGuard.rotation.y = s * -0.35;
        this.head.add(cheekGuard);
      }

      // Rugged beard for Shield & Colossus/MiniBoss; dark hair & Valkyrie wing-crests for Valkyrie
      if (isValk) {
        for (const s of [-1, 1]) {
          const vane = castShadowObj(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 6), accentMat));
          vane.position.set(s * 0.16, 0.15, 0.01);
          vane.rotation.z = s * -0.68;
          vane.rotation.x = -0.35;
          this.head.add(vane);
        }
      } else {
        const beard = castShadowObj(new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.16, 10), hairMat));
        beard.rotation.x = Math.PI;
        beard.position.set(0, -0.145, -0.055);
        this.head.add(beard);

        if (isMini) {
          for (const s of [-1, 1]) {
            const hornCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(s * 0.13, 0.09, 0),
              new THREE.Vector3(s * 0.23, 0.15, -0.03),
              new THREE.Vector3(s * 0.26, 0.29, -0.08)
            ]);
            const horn = castShadowObj(new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 8, 0.028, 7, false), hornMat));
            this.head.add(horn);
          }
        }
      }
    } else {
      // Agile Blade Raider: Norse nasal brow-band + rugged short hair & stubble
      const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.014, 6, 18), steelMat);
      browBand.rotation.x = Math.PI / 2;
      browBand.position.y = 0.055;
      this.head.add(browBand);

      const hairCap = castShadowObj(
        new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat)
      );
      hairCap.position.set(0, 0.02, 0.012);
      this.head.add(hairCap);

      const stubble = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.074, 0.07, 10), hairMat);
      stubble.position.set(0, -0.09, -0.026);
      this.head.add(stubble);
    }

    // ========================================================
    // RIGHT ARM + ARTICULATED ELBOW + PBR WEAPON
    // ========================================================
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(isValk ? 0.34 : 0.38, 0.22, 0);
    this.torso.add(this.rightArm);

    const upperArmGeo = prims.upperArmGeo;
    this.rightArm.add(castShadowObj(new THREE.Mesh(upperArmGeo, isBladeOrSkin(isMini, isMarksman, isShield, isValk) ? skinMat : clothMat)));

    function isBladeOrSkin(mini, marks, shd, valk) {
      return !marks && !shd && !valk && !mini;
    }

    this.rightForearm = new THREE.Group();
    this.rightForearm.position.set(0, -0.27, 0);
    this.rightArm.add(this.rightForearm);

    const forearmGeo = prims.forearmGeo;
    this.rightForearm.add(castShadowObj(new THREE.Mesh(forearmGeo, skinMat)));

    const rBracer = castShadowObj(new THREE.Mesh(prims.bracerGeo, leatherMat));
    rBracer.position.y = -0.14;
    this.rightForearm.add(rBracer);

    const rHand = castShadowObj(new THREE.Mesh(prims.handGeo, leatherMat));
    rHand.position.set(0, -0.25, -0.01);
    this.rightForearm.add(rHand);

    // Weapon attached to forearm hand
    if (isValk) {
      // Frostflame Runic Glaive
      const shaft = castShadowObj(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.55, 8), armorMat));
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, -0.26, -0.45);
      this.rightForearm.add(shaft);

      const gShape = new THREE.Shape();
      gShape.moveTo(0, 0);
      gShape.quadraticCurveTo(0.11, 0.16, 0.02, 0.56);
      gShape.lineTo(0, 0.64);
      gShape.lineTo(-0.04, 0.18);
      gShape.closePath();
      const glaiveGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 });
      glaiveGeo.translate(0, 0, -0.009);
      glaiveGeo.rotateY(Math.PI / 2);
      glaiveGeo.rotateX(-Math.PI / 2);
      const glaiveBlade = castShadowObj(new THREE.Mesh(glaiveGeo, steelMat));
      glaiveBlade.position.set(0, -0.26, -1.10);
      this.rightForearm.add(glaiveBlade);

      const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), accentMat);
      coreGem.position.set(0, -0.26, -1.08);
      this.rightForearm.add(coreGem);
    } else if (isMini) {
      // Heavy Etched Obsidian Warhammer
      const haft = castShadowObj(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.38, 8), leatherMat));
      haft.rotation.x = Math.PI / 2;
      haft.position.set(0, -0.26, -0.45);
      this.rightForearm.add(haft);

      const hammerBlock = castShadowObj(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.36), armorMat));
      hammerBlock.position.set(0, -0.26, -1.04);
      this.rightForearm.add(hammerBlock);

      const strikeFace = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.05), steelMat);
      strikeFace.position.set(0, -0.26, -1.21);
      this.rightForearm.add(strikeFace);

      const runeBand = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.04, 0.16), accentMat);
      runeBand.position.set(0, -0.26, -1.04);
      this.rightForearm.add(runeBand);
    } else if (isShield) {
      // Flanged War Mace
      const haft = castShadowObj(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.92, 8), leatherMat));
      haft.rotation.x = Math.PI / 2;
      haft.position.set(0, -0.25, -0.32);
      this.rightForearm.add(haft);

      const maceCore = castShadowObj(new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), steelMat));
      maceCore.position.set(0, -0.25, -0.76);
      this.rightForearm.add(maceCore);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const flange = castShadowObj(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.18), accentMat));
        flange.position.set(Math.cos(ang) * 0.07, -0.25 + Math.sin(ang) * 0.07, -0.76);
        flange.rotation.z = ang;
        this.rightForearm.add(flange);
      }
    } else if (isMarksman) {
      // Detailed Heavy Repeating Arbalest Crossbow
      const stock = castShadowObj(new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, 0.88), leatherMat));
      stock.position.set(0, -0.22, -0.44);
      this.rightForearm.add(stock);

      const prodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.34, -0.20, -0.60),
        new THREE.Vector3(-0.16, -0.20, -0.78),
        new THREE.Vector3(0.16, -0.20, -0.78),
        new THREE.Vector3(0.34, -0.20, -0.60)
      ]);
      const prod = castShadowObj(new THREE.Mesh(new THREE.TubeGeometry(prodCurve, 12, 0.022, 6, false), steelMat));
      this.rightForearm.add(prod);

      const railGlow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.44), accentMat);
      railGlow.position.set(0, -0.175, -0.62);
      this.rightForearm.add(railGlow);
    } else {
      // Agile Blade Raider: Beveled Curved Steel Saber
      const sShape = new THREE.Shape();
      sShape.moveTo(0, 0);
      sShape.quadraticCurveTo(0.04, 0.42, 0.11, 0.80);
      sShape.lineTo(0.03, 0.90);
      sShape.quadraticCurveTo(-0.02, 0.46, -0.025, 0);
      sShape.closePath();
      const saberGeo = new THREE.ExtrudeGeometry(sShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
      saberGeo.translate(0, 0, -0.007);
      saberGeo.rotateY(Math.PI / 2);
      saberGeo.rotateX(-Math.PI / 2);
      const saber = castShadowObj(new THREE.Mesh(saberGeo, steelMat));
      saber.position.set(0, -0.25, -0.08);
      this.rightForearm.add(saber);

      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.035), accentMat);
      guard.position.set(0, -0.25, -0.08);
      this.rightForearm.add(guard);
    }

    // ========================================================
    // LEFT ARM + ARTICULATED ELBOW + SHIELD / OFFHAND SABER
    // ========================================================
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(isValk ? -0.34 : -0.38, 0.22, 0);
    this.torso.add(this.leftArm);
    this.leftArm.add(castShadowObj(new THREE.Mesh(upperArmGeo, isMarksman || isShield || isValk ? clothMat : skinMat)));

    this.leftForearm = new THREE.Group();
    this.leftForearm.position.set(0, -0.27, 0);
    this.leftArm.add(this.leftForearm);
    this.leftForearm.add(castShadowObj(new THREE.Mesh(forearmGeo, skinMat)));

    const lBracer = castShadowObj(new THREE.Mesh(prims.bracerGeo, leatherMat));
    lBracer.position.y = -0.14;
    this.leftForearm.add(lBracer);

    const lHand = castShadowObj(new THREE.Mesh(prims.handGeo, leatherMat));
    lHand.position.set(0, -0.25, -0.01);
    this.leftForearm.add(lHand);

    if (isShield) {
      this.shieldGroup = new THREE.Group();
      this.shieldGroup.position.set(-0.14, -0.12, -0.24);
      const tShape = new THREE.Shape();
      tShape.moveTo(-0.28, 0.44);
      tShape.lineTo(0.28, 0.44);
      tShape.lineTo(0.26, -0.22);
      tShape.lineTo(0, -0.46);
      tShape.lineTo(-0.26, -0.22);
      tShape.closePath();
      const plateGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 2 });
      const plate = castShadowObj(new THREE.Mesh(plateGeo, armorMat));
      this.shieldGroup.add(plate);

      const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), steelMat);
      shieldBoss.scale.set(1, 1, 0.45);
      shieldBoss.position.set(0, 0.04, 0.045);
      this.shieldGroup.add(shieldBoss);

      this.shieldRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.60, 0.92, 0.03),
        new THREE.MeshBasicMaterial({ color: 0xffc83b, transparent: true, opacity: 0.65 })
      );
      this.shieldRim.position.z = -0.03;
      this.shieldGroup.add(this.shieldRim);
      this.leftForearm.add(this.shieldGroup);
    } else if (!isMarksman && !isMini) {
      const oShape = new THREE.Shape();
      oShape.moveTo(0, 0);
      oShape.quadraticCurveTo(-0.03, 0.34, -0.09, 0.65);
      oShape.lineTo(-0.02, 0.74);
      oShape.quadraticCurveTo(0.02, 0.38, 0.022, 0);
      oShape.closePath();
      const oGeo = new THREE.ExtrudeGeometry(oShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
      oGeo.translate(0, 0, -0.006);
      oGeo.rotateY(Math.PI / 2);
      oGeo.rotateX(-Math.PI / 2);
      const offSaber = castShadowObj(new THREE.Mesh(oGeo, steelMat));
      offSaber.position.set(0, -0.25, -0.06);
      this.leftForearm.add(offSaber);
    }

    // Telegraph orb + bright weapon glint
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: isValk ? 0x28f5ff : isMini ? 0xff9f1c : 0xff3b4e,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(prims.telegraphGeo, this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.22, -0.92);
    this.rightForearm.add(this.telegraphOrb);

    // ========================================================
    // LEGS + ARTICULATED KNEES & GREAVES / BOOTS
    // ========================================================
    const buildLeg = (xSign) => {
      const hip = new THREE.Group();
      hip.position.set(xSign * 0.14, 0.68, 0);
      this.visual.add(hip);
      hip.add(castShadowObj(new THREE.Mesh(prims.thighGeo, clothMat)));

      const knee = castShadowObj(new THREE.Mesh(prims.kneeGeo, armorMat));
      knee.position.set(0, -0.34, -0.01);
      hip.add(knee);

      const shin = new THREE.Group();
      shin.position.set(0, -0.34, 0);
      hip.add(shin);
      shin.add(castShadowObj(new THREE.Mesh(prims.shinGeo, leatherMat)));

      const greave = castShadowObj(new THREE.Mesh(prims.greaveGeo, armorMat));
      greave.position.y = -0.17;
      shin.add(greave);

      const boot = castShadowObj(new THREE.Mesh(prims.bootGeo, leatherMat));
      boot.position.set(0, -0.32, -0.05);
      shin.add(boot);

      return { hip, shin };
    };

    const leftLegParts = buildLeg(-1);
    const rightLegParts = buildLeg(1);
    this.leftLeg = leftLegParts.hip;
    this.leftShin = leftLegParts.shin;
    this.rightLeg = rightLegParts.hip;
    this.rightShin = rightLegParts.shin;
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

  applyChill(duration = 3.5) {
    if (!this.isAlive()) return;
    this.chillTimer = Math.max(this.chillTimer, duration);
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
          _enTmpA.set(this.root.position.x, this.headY + 0.9, this.root.position.z),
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
    this.contactShadow.visible = false;
    if (!this._barHidden) {
      this._barHidden = true;
      this.barEl.classList.add('hidden');
    }
    audio?.playEnemyDeath?.();
    this.vfx.spawnBurst(
      _enTmpA.set(this.root.position.x, 1.1, this.root.position.z),
      this.isMiniBoss ? 24 : 14,
      'orange',
      this.isMiniBoss ? 9.5 : 7.5
    );
    return { outcome: 'killed', damageApplied: finalDmg, isHeadshot, name: this.name };
  }

  update(dt, elapsed, player, spawnBolt, callbacks, spawnFireOrb) {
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
    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    const chillMul = this.chillTimer > 0 ? 0.6 : 1.0; // Glacier Frost Gem slows by 40%
    const effDt = dt * chillMul;
    if (this.attackCooldown > 0) this.attackCooldown -= effDt;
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
          this.stateTimer += effDt;
          this.telegraphMat.opacity = 0.92;
          this.telegraphOrb.scale.setScalar(1.25 + Math.sin(this.stateTimer * 26) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.35, Math.min(1, dt * 12));
          const reqDur = this.nextAttackKind === 'fire_orb' ? 1.0 : 0.65;
          if (this.stateTimer >= reqDur) {
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            this.state = 'engage';
            this.attackCooldown = 2.45 + Math.random() * 0.7;
            this.lastShotTime = elapsed;
            if (this.nextAttackKind === 'fire_orb' && spawnFireOrb) {
              spawnFireOrb(this, this.orbTargetPos || player.position);
            } else {
              spawnBolt(this, player.position);
            }
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.9, Math.min(1, dt * 8));
          const nx = toX / dist;
          const nz = toZ / dist;
          const sx = -nz * this.strafeDir;
          const sz = nx * this.strafeDir;

          // Tactical Cover-Seeking when injured (HP < 65%): duck behind nearest wall opposite Hero
          let seekedCover = false;
          if (this.hp < this.maxHp * 0.65 && this.world.colliders?.length) {
            let bestCov = null;
            let bestCDist = 18;
            for (const c of this.world.colliders) {
              if (c.maxX - c.minX < 1.8 && c.maxZ - c.minZ < 1.8) continue;
              const cx = (c.minX + c.maxX) * 0.5;
              const cz = (c.minZ + c.maxZ) * 0.5;
              const dToMarks = Math.hypot(cx - this.root.position.x, cz - this.root.position.z);
              if (dToMarks < bestCDist && Math.hypot(cx - player.position.x, cz - player.position.z) > 6) {
                bestCDist = dToMarks;
                bestCov = c;
              }
            }
            if (bestCov) {
              const cx = (bestCov.minX + bestCov.maxX) * 0.5;
              const cz = (bestCov.minZ + bestCov.maxZ) * 0.5;
              const awayX = cx - player.position.x;
              const awayZ = cz - player.position.z;
              const aLen = Math.hypot(awayX, awayZ) || 1;
              const destX = cx + (awayX / aLen) * 2.1 + sx * 0.6;
              const destZ = cz + (awayZ / aLen) * 2.1 + sz * 0.6;
              const cdx = destX - this.root.position.x;
              const cdz = destZ - this.root.position.z;
              const cDist = Math.hypot(cdx, cdz);
              if (cDist > 0.65) {
                this.root.position.x += (cdx / cDist) * this.moveSpeed * 0.85 * chillMul * dt;
                this.root.position.z += (cdz / cDist) * this.moveSpeed * 0.85 * chillMul * dt;
                moving = true;
              }
              seekedCover = true;
            }
          }

          if (!seekedCover) {
            let mx = sx * 0.72;
            let mz = sz * 0.72;
            if (dist > 22) {
              mx += nx * 0.75;
              mz += nz * 0.75;
            } else if (dist < 10) {
              mx -= nx * 0.65;
              mz -= nz * 0.65;
            }
            const mLen = Math.hypot(mx, mz) || 1;
            this.root.position.x += (mx / mLen) * this.moveSpeed * 0.75 * chillMul * dt;
            this.root.position.z += (mz / mLen) * this.moveSpeed * 0.75 * chillMul * dt;
            moving = true;
          }

          if (this.attackCooldown <= 0 && dist < 30 && player.isAlive()) {
            this.state = 'windup';
            this.stateTimer = 0;
            this.shotCounter++;
            if (this.shotCounter % 3 === 2 && spawnFireOrb) {
              this.nextAttackKind = 'fire_orb';
              this.orbTargetPos = player.position.clone();
              this.vfx.spawnWarningRing(this.orbTargetPos, {
                color: 0xff2218,
                radius: 3.1,
                duration: 1.0
              });
            } else {
              this.nextAttackKind = 'bolt';
            const startWarn = _enTmpA.set(this.root.position.x, 1.35, this.root.position.z);
            this.vfx.spawnWarningLine(startWarn, _enTmpB.set(player.position.x, player.position.y + 1.15, player.position.z), {
              color: 0xff2846,
              duration: 0.65
            });
            }
          }
        }
      } else if (this.type === 'miniboss' || this.type === 'regionboss') {
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 7);
        if (this.state === 'windup_slam') {
          this.stateTimer += effDt;
          this.telegraphMat.opacity = 0.95;
          this.telegraphOrb.scale.setScalar(1.4 + Math.sin(this.stateTimer * 24) * 0.45);
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.5, Math.min(1, dt * 10));
          if (this.stateTimer >= 0.78) {
            this.state = 'strike';
            this.stateTimer = 0;
            this.telegraphMat.opacity = 0;
            this.telegraphOrb.scale.setScalar(1);
            this.vfx.spawnRing(this.root.position, { color: 0xff8a1f, startScale: 0.5, endScale: 4.6, duration: 0.38 });
            this.vfx.spawnBurst(_enTmpA.set(this.root.position.x, 0.4, this.root.position.z), 18, 'orange', 8.0);
            callbacks?.audio?.playHeavySlam?.();
            if (dist <= (this.isRegionBoss ? 4.6 : 4.1) && player.isAlive()) {
              player.receiveDamage(this.isRegionBoss ? 15 : 12, callbacks, this.root.position);
            }
          }
        } else if (this.state === 'windup') {
          this.stateTimer += effDt;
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
          this.stateTimer += effDt;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.75, Math.min(1, dt * 18));
          if (this.stateTimer >= 0.34) {
            this.state = 'engage';
            this.attackCooldown = this.isRegionBoss ? 1.5 : 1.85;
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.25, Math.min(1, dt * 8));
          if (dist > 2.9) {
            this.root.position.x += (toX / dist) * this.moveSpeed * chillMul * dt;
            this.root.position.z += (toZ / dist) * this.moveSpeed * chillMul * dt;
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
              _enTmpA.set(this.root.position.x, 1.8, this.root.position.z),
              _enTmpB.set(player.position.x, player.position.y + 1.2, player.position.z),
              { color: 0xff9f1c, duration: 0.65 }
            );
          }
        }
      } else {
        // Agile Blade Raider & Shield Guardian coordinated flank AI with 0.65s telegraph & turn-taking
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 9);
        if (this.state === 'windup') {
          this.stateTimer += effDt;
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
          this.stateTimer += effDt;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.7, Math.min(1, dt * 18));
          if (this.stateTimer >= 0.28) {
            this.state = 'engage';
            this.attackCooldown = 1.85;
          }
        } else {
          this.telegraphMat.opacity = 0;
          this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.25, Math.min(1, dt * 8));
          if (!this.canMeleeEngage) {
            // Coordinate distributed angular flank slot around Hero instead of stacking!
            const flankAng = (player.yaw || 0) + (this.flankAngle || 1.2);
            const flankR = 5.2;
            const targetFx = player.position.x + Math.sin(flankAng) * flankR;
            const targetFz = player.position.z + Math.cos(flankAng) * flankR;
            const fdx = targetFx - this.root.position.x;
            const fdz = targetFz - this.root.position.z;
            const fDist = Math.hypot(fdx, fdz);
            if (fDist > 0.75) {
              this.root.position.x += (fdx / fDist) * this.moveSpeed * 0.72 * chillMul * dt;
              this.root.position.z += (fdz / fDist) * this.moveSpeed * 0.72 * chillMul * dt;
              moving = true;
            }
          } else {
            if (dist > 2.25) {
              this.root.position.x += (toX / dist) * this.moveSpeed * chillMul * dt;
              this.root.position.z += (toZ / dist) * this.moveSpeed * chillMul * dt;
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
    this.walkPhase += dt * (moving ? 9.5 : 2.3);
    const stride = Math.sin(this.walkPhase);
    const legSwing = moving ? stride * 0.64 : Math.sin(elapsed * 1.4 + this.walkPhase) * 0.03;
    this.leftLeg.rotation.x = legSwing;
    this.rightLeg.rotation.x = -legSwing;
    if (this.leftShin && this.rightShin) {
      this.leftShin.rotation.x = moving ? -Math.max(0, -stride) * 0.72 - 0.08 : -0.06;
      this.rightShin.rotation.x = moving ? -Math.max(0, stride) * 0.72 - 0.08 : -0.06;
    }

    // Fluid torso breathing, weight bob, counter-rotation & articulated elbow bend
    const isAttacking = this.state === 'windup' || this.state === 'windup_slam' || this.state === 'strike';
    const breath = Math.sin(elapsed * 2.4 + this.walkPhase);
    this.torso.scale.y = 1 + breath * 0.015;
    this.torso.position.y = 1.02 + (moving ? Math.abs(Math.cos(this.walkPhase)) * 0.042 : breath * 0.008);
    if (!isAttacking) {
      this.torso.rotation.y = THREE.MathUtils.lerp(
        this.torso.rotation.y,
        moving ? -stride * 0.14 : Math.sin(elapsed * 1.1) * 0.04,
        Math.min(1, dt * 8)
      );
      if (this.leftArm && !this.guardBroken && !this.guardActive) {
        this.leftArm.rotation.x = THREE.MathUtils.lerp(
          this.leftArm.rotation.x,
          moving ? stride * 0.46 : 0.18 + breath * 0.04,
          Math.min(1, dt * 8)
        );
      }
      if (this.rightForearm) {
        this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, 0.45, Math.min(1, dt * 8));
      }
      if (this.leftForearm) {
        this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, this.guardActive ? 0.85 : 0.42, Math.min(1, dt * 8));
      }
    } else {
      const targetTwist = this.state === 'strike' ? 0.38 : -0.32;
      this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, targetTwist, Math.min(1, dt * 12));
      if (this.rightForearm) {
        this.rightForearm.rotation.x = THREE.MathUtils.lerp(
          this.rightForearm.rotation.x,
          this.state === 'strike' ? 0.12 : 0.72,
          Math.min(1, dt * 14)
        );
      }
    }
    if (this.head) {
      this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, breath * 0.03, Math.min(1, dt * 6));
    }
    if (this.leftWing && this.rightWing) {
      const wingSpread = this.state === 'windup_slam' ? 0.55 : moving ? 0.18 + Math.sin(this.walkPhase * 1.1) * 0.14 : 0.08 + breath * 0.05;
      this.leftWing.rotation.y = THREE.MathUtils.lerp(this.leftWing.rotation.y, 0.35 + wingSpread, Math.min(1, dt * 8));
      this.rightWing.rotation.y = THREE.MathUtils.lerp(this.rightWing.rotation.y, -(0.35 + wingSpread), Math.min(1, dt * 8));
    }
  }

  updateHudProjection(camera, w, h) {
    const hideBar = () => {
      if (!this._barHidden) {
        this._barHidden = true;
        this.barEl.classList.add('hidden');
      }
    };
    if (!this.isAlive()) {
      hideBar();
      return;
    }
    const dist = camera.position.distanceTo(this.root.position);
    if (dist > 36) {
      hideBar();
      return;
    }
    _proj.set(this.root.position.x, this.headY + 0.55, this.root.position.z).project(camera);
    if (_proj.z > 1) {
      hideBar();
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * w;
    const sy = (-_proj.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) {
      hideBar();
      return;
    }
    if (this._barHidden) {
      this._barHidden = false;
      this.barEl.classList.remove('hidden');
    }
    const tf = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    if (tf !== this._barTransform) {
      this._barTransform = tf;
      this.barEl.style.transform = tf;
    }
    const pct = `${Math.max(0, Math.round((this.hp / this.maxHp) * 100))}%`;
    if (pct !== this._barWidth) {
      this._barWidth = pct;
      this.barFill.style.width = pct;
    }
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
  constructor(scene, vfx, world, barContainer, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.world = world;
    this.barContainer = barContainer;
    this.isMobile = Boolean(isMobile);

    this.enemies = [];
    this.voidKing = null;
    this.voidKingSpawned = false;
    this.enemyBolts = [];
    this.fireOrbs = [];

    this.boltGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5);
    this.boltGeo.rotateX(Math.PI / 2);
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
    this.fireOrbGeo = new THREE.SphereGeometry(0.28, 7, 5);
    this.fireOrbMat = new THREE.MeshBasicMaterial({ color: 0xff5518 });

    // Fixed Object Pool for Enemy Crossbow Bolts (20 slots)
    this.boltPool = [];
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
      mesh.visible = false;
      scene.add(mesh);
      this.boltPool.push({
        mesh,
        pos: new THREE.Vector3(),
        origin: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        active: false
      });
    }

    // Fixed Object Pool for Marksman Fire Orbs (8 slots)
    this.fireOrbPool = [];
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(this.fireOrbGeo, this.fireOrbMat);
      mesh.visible = false;
      scene.add(mesh);
      this.fireOrbPool.push({
        mesh,
        start: new THREE.Vector3(),
        target: new THREE.Vector3(),
        timer: 0,
        delay: 1.0,
        active: false
      });
    }
  }

  clear() {
    for (const e of this.enemies) e.destroy();
    this.enemies = [];
    if (this.voidKing) {
      this.voidKing.destroy();
      this.voidKing = null;
    }
    this.voidKingSpawned = false;
    for (const b of this.enemyBolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    this.enemyBolts.length = 0;
    for (const o of this.fireOrbs) {
      o.active = false;
      o.mesh.visible = false;
    }
    this.fireOrbs.length = 0;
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
        this.enemies.push(new Raider(this.scene, this.vfx, this.world, this.barContainer, 'blade', sp, i, null, 1, this.isMobile));
      }
      return;
    }

    const list = waveSpecs[waveNum] || waveSpecs[1];
    list.forEach((type, idx) => {
      const pos = this._pickWaveSpawn(playerPos, idx, list.length);
      const customName = type === 'miniboss' ? (waveNum >= 4 ? 'OBSIDIAN WARLORD' : 'IRON JUGGERNAUT') : null;
      const hpScale = type === 'miniboss' && waveNum >= 4 ? 1.24 : 1.0;
      const raider = new Raider(this.scene, this.vfx, this.world, this.barContainer, type, pos, idx, customName, hpScale, this.isMobile);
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
    const boss = new Raider(this.scene, this.vfx, this.world, this.barContainer, 'regionboss', pos, bossIdx, null, stageNum === 2 ? 1.15 : 1.0, this.isMobile);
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
        const raider = new Raider(this.scene, this.vfx, this.world, this.barContainer, type, pos, i, null, 1, this.isMobile);
        this.enemies.push(raider);
      }
    });
  }

  spawnVoidKing(pos, audio) {
    if (this.voidKingSpawned) return null;
    this.voidKingSpawned = true;
    const spawnPos = pos ? pos.clone() : new THREE.Vector3(0, 0, -10);
    spawnPos.y = 0;
    this.voidKing = new VoidKingBoss(this.scene, this.vfx, spawnPos, { hp: 0.72, dmg: 0.85 }, 0, this.isMobile);
    this.enemies.push(this.voidKing);
    this.vfx.spawnRing(spawnPos, { color: 0xc84dff, startScale: 1.0, endScale: 10, duration: 0.8 });
    audio?.playBossRedWarning?.();
    return this.voidKing;
  }

  spawnBountyWarlord(pos, audio) {
    const spawnPos = pos ? pos.clone() : new THREE.Vector3(0, 0, -24);
    spawnPos.y = 0;
    const warlord = new Raider(
      this.scene,
      this.vfx,
      this.world,
      this.barContainer,
      'miniboss',
      spawnPos,
      1,
      '🎯 BOUNTY WARLORD',
      0.85,
      this.isMobile
    );
    warlord.isBounty = true;

    const beaconGrp = new THREE.Group();
    const skyBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.68, 34, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff3b5c,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    skyBeam.position.y = 17;
    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.55, 22),
      new THREE.MeshBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.08;
    const crownPrism = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xff3b5c })
    );
    crownPrism.position.y = 3.95;
    beaconGrp.add(skyBeam, haloRing, crownPrism);
    warlord.root.add(beaconGrp);
    warlord.bountyBeacon = beaconGrp;

    this.enemies.push(warlord);
    this.vfx.spawnRing(spawnPos, { color: 0xff3b5c, startScale: 0.8, endScale: 6.2, duration: 0.65 });
    this.vfx.spawnBurst(spawnPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 22, 'crimson', 8.0);
    audio?.playBossRedWarning?.();
    return warlord;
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
    const slot = this.boltPool.find((b) => !b.active) || this.boltPool[0];
    slot.pos.set(
      shooter.position.x - Math.sin(shooter.yaw) * 0.75,
      1.35,
      shooter.position.z - Math.cos(shooter.yaw) * 0.75
    );
    slot.origin.copy(shooter.position);
    _enDir.set(
      targetPos.x + (Math.random() - 0.5) * 1.1 - slot.pos.x,
      1.15 - slot.pos.y,
      targetPos.z + (Math.random() - 0.5) * 1.1 - slot.pos.z
    ).normalize();

    slot.mesh.position.copy(slot.pos);
    slot.mesh.lookAt(_enTmpA.copy(slot.pos).add(_enDir));
    slot.vel.copy(_enDir).multiplyScalar(27);
    slot.life = 1.7;
    slot.mesh.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.enemyBolts.push(slot);
    }
  }

  _spawnFireOrb(shooter, targetPos) {
    const slot = this.fireOrbPool.find((o) => !o.active) || this.fireOrbPool[0];
    slot.start.set(shooter.position.x, 1.65, shooter.position.z);
    slot.target.copy(targetPos);
    slot.timer = 0;
    slot.delay = 1.0;
    slot.mesh.position.copy(slot.start);
    slot.mesh.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.fireOrbs.push(slot);
    }
  }

  update(dt, elapsed, player, callbacks) {
    // Limit simultaneous melee attackers & distribute flank angles so raiders never stack
    const flankSlots = [-0.95, 0.95, -1.9, 1.9, Math.PI, -0.48, 0.48];
    let flankIdx = 0;
    let activeMelee = null;
    for (const e of this.enemies) {
      if (!e.isVoidKing && (e.type === 'blade' || e.type === 'shield') && e.isAlive()) {
        e.canMeleeEngage = false;
        e.flankAngle = flankSlots[flankIdx++ % flankSlots.length];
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
        e.update(
          dt,
          elapsed,
          player,
          (shooter, tPos) => this._spawnEnemyBolt(shooter, tPos),
          callbacks,
          (shooter, tPos) => this._spawnFireOrb(shooter, tPos)
        );
        if (e.isBounty && e.bountyBeacon) {
          if (!e.isAlive()) e.bountyBeacon.visible = false;
          else e.bountyBeacon.rotation.y += dt * 1.8;
        }
        if (e.removed) {
          e.destroy();
          this.enemies.splice(i, 1);
        }
      }
    }

    // Strong enemy-vs-enemy separation so melee squads never stack inside one spot
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.isAlive()) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.isAlive()) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const minD = a.radius + b.radius + 0.55;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < minD) {
          const push = (minD - d) * 0.62;
          const nx = dx / d;
          const nz = dz / d;
          a.position.x -= nx * push;
          a.position.z -= nz * push;
          b.position.x += nx * push;
          b.position.z += nz * push;
        }
      }
    }

    // Update Telegraphed Marksman Fire Orbs (1.0s arc -> red ring blast)
    for (let i = this.fireOrbs.length - 1; i >= 0; i--) {
      const orb = this.fireOrbs[i];
      orb.timer += dt;
      const p = Math.min(1, orb.timer / orb.delay);
      orb.mesh.position.x = THREE.MathUtils.lerp(orb.start.x, orb.target.x, p);
      orb.mesh.position.z = THREE.MathUtils.lerp(orb.start.z, orb.target.z, p);
      orb.mesh.position.y = THREE.MathUtils.lerp(orb.start.y, 0.25, p) + Math.sin(p * Math.PI) * 4.8;
      orb.mesh.rotation.y += 8 * dt;
      if (orb.timer >= orb.delay) {
        this.vfx.spawnRing(orb.target, { color: 0xff3b1f, startScale: 0.5, endScale: 3.2, duration: 0.35 });
        this.vfx.spawnBurst(_enTmpA.set(orb.target.x, orb.target.y + 0.4, orb.target.z), 14, 'orange', 7.0);
        callbacks?.audio?.playExplosion?.();
        if (player.isAlive() && Math.hypot(player.position.x - orb.target.x, player.position.z - orb.target.z) <= 3.1) {
          player.receiveDamage(11, callbacks, orb.target);
        }
        orb.active = false;
        orb.mesh.visible = false;
        this.fireOrbs.splice(i, 1);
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
        b.active = false;
        b.mesh.visible = false;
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
      } else if (e.isBounty) {
        out.push({ x: e.position.x, z: e.position.z, kind: 'bounty' });
      } else {
        const firing = elapsed - (e.lastShotTime || -99) < 2.2;
        out.push({ x: e.position.x, z: e.position.z, kind: firing ? 'firing' : 'enemy' });
      }
    }
    return out;
  }
}
