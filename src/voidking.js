import * as THREE from 'three';
import { ISLAND_RADIUS } from './world.js';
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

const _vkTmpA = new THREE.Vector3();
const _vkTmpB = new THREE.Vector3();
const _vkDir = new THREE.Vector3();
const _vkContactGeo = new THREE.CircleGeometry(1.65, 12);
_vkContactGeo.rotateX(-Math.PI / 2);
const _vkContactMat = new THREE.MeshBasicMaterial({
  color: 0x09120e,
  transparent: true,
  opacity: 0.45,
  depthWrite: false
});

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
  constructor(scene, vfx, spawnPos, diff = { hp: 1, dmg: 1 }, ngPlusLevel = 0, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.isMobile = Boolean(isMobile);
    this.type = 'boss';
    this.variant = 'voidking';
    this.isBoss = true;
    this.isVoidKing = true;
    this.isBrute = false;
    this.dmgMult = (diff.dmg || 1) * 0.36 * (1 + ngPlusLevel * 0.25);

    this.phase = 1;
    this.name = 'THE VOID KING · PHASE I';
    this.maxHp = Math.round(550 * 0.55 * (diff.hp || 1) * (1 + ngPlusLevel * 0.3));
    this.hp = this.maxHp;
    this.maxStun = 120;
    this.stun = 0;

    this.moveSpeed = 3.8;
    this.radius = 1.35;
    this.guardActive = false;

    this.root = new THREE.Group();
    this.root.position.copy(spawnPos);
    this.yaw = Math.atan2(-spawnPos.x, -spawnPos.z);
    this.root.rotation.y = this.yaw;
    scene.add(this.root);

    this.contactShadow = new THREE.Mesh(_vkContactGeo, _vkContactMat);
    this.contactShadow.position.y = 0.035;
    this.contactShadow.visible = this.isMobile;
    this.root.add(this.contactShadow);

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
    this.projectilePool = [];
    const projGeo = new THREE.OctahedronGeometry(0.36, 0);
    this.projMatPhase1 = new THREE.MeshBasicMaterial({ color: 0x76ecff });
    this.projMatPhase2 = new THREE.MeshBasicMaterial({ color: 0xd058ff });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(projGeo, this.projMatPhase1);
      mesh.visible = false;
      scene.add(mesh);
      this.projectilePool.push({
        mesh,
        pos: new THREE.Vector3(),
        origin: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        active: false
      });
    }

    this.meteors = [];
    this.meteorPool = [];
    const metRingGeo = new THREE.RingGeometry(0.5, 3.2, 16);
    metRingGeo.rotateX(-Math.PI / 2);
    const metRingMat = new THREE.MeshBasicMaterial({
      color: 0xff2233,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const metRockGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const metRockMat = new THREE.MeshBasicMaterial({ color: 0x9b24ff });
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(metRingGeo, metRingMat);
      ring.visible = false;
      scene.add(ring);
      const rock = new THREE.Mesh(metRockGeo, metRockMat);
      rock.visible = false;
      scene.add(rock);
      this.meteorPool.push({
        ring,
        rock,
        pos: new THREE.Vector3(),
        timer: 0,
        delay: 1.05,
        active: false
      });
    }
    this.shieldCrystals = [];
  }

  _buildModel() {
    this.visual.scale.setScalar(2.05);
    this.bossClock = 0;

    const skinMaps = getSkinMaps();
    const metalMaps = getMetalMaps();
    const leatherMaps = getLeatherMaps();
    const fabricMaps = getFabricMaps();
    const furMaps = getFurMaps();
    const obsidianMaps = getObsidianMaps();

    this.armorMat = new THREE.MeshStandardMaterial({
      color: 0x1b1629,
      map: obsidianMaps.map,
      bumpMap: obsidianMaps.bumpMap,
      bumpScale: 0.032,
      roughnessMap: obsidianMaps.roughnessMap,
      roughness: 0.34,
      metalness: 0.84
    });
    const steelTrimMat = new THREE.MeshStandardMaterial({
      color: 0x6f5b96,
      map: metalMaps.map,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.02,
      roughnessMap: metalMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.88
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x261d28,
      map: leatherMaps.map,
      bumpMap: leatherMaps.bumpMap,
      bumpScale: 0.024,
      roughnessMap: leatherMaps.roughnessMap,
      roughness: 0.68,
      metalness: 0.1
    });
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x2b2530,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.038,
      roughness: 0.92
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x210d32,
      map: fabricMaps.map,
      bumpMap: fabricMaps.bumpMap,
      bumpScale: 0.022,
      roughness: 0.86,
      side: THREE.DoubleSide
    });
    const voidGlowMat = new THREE.MeshStandardMaterial({
      color: 0xc84dff,
      emissive: new THREE.Color(0xc84dff),
      emissiveIntensity: 1.4,
      roughness: 0.2
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xcab6a8,
      map: skinMaps.map,
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.015,
      roughnessMap: skinMaps.roughnessMap,
      roughness: 0.58,
      metalness: 0.03
    });
    const beardMat = new THREE.MeshStandardMaterial({
      color: 0x4b4644,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.88
    });
    const scarMat = new THREE.MeshStandardMaterial({ color: 0x8d1b28, roughness: 0.52 });

    const eyeBallMat = new THREE.MeshBasicMaterial({ map: getEyeTexture(0xd980ff) });
    const corneaMat = this.isMobile
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.24,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04
        });

    const castObj = (o) => {
      o.castShadow = !this.isMobile;
      o.receiveShadow = !this.isMobile;
      return o;
    };

    const makeLimbGeo = (rTop, rMid, rBot, len) => {
      const pts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(rTop, 0.02 * len),
        new THREE.Vector2(rTop * 1.08, 0.3 * len),
        new THREE.Vector2(rMid, 0.56 * len),
        new THREE.Vector2(rBot * 1.02, 0.86 * len),
        new THREE.Vector2(rBot, len)
      ];
      const g = new THREE.LatheGeometry(pts, 10);
      g.translate(0, -len, 0);
      return g;
    };

    // ========================================================
    // TORSO: Etched Obsidian Warlord Plate + Fur Mantle + Tattered Cloak
    // ========================================================
    this.torso = new THREE.Group();
    this.torso.position.y = 1.06;
    this.visual.add(this.torso);

    // Translucent Void Barrier Aura visible while Phase 2 Shield Crystals stand
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xc84dff, wireframe: true, transparent: true, opacity: 0.26 })
    );
    this.shieldBubble.position.y = 0.08;
    this.shieldBubble.visible = false;
    this.torso.add(this.shieldBubble);

    const torsoPts = [
      new THREE.Vector2(0.001, -0.38),
      new THREE.Vector2(0.26, -0.35),
      new THREE.Vector2(0.23, -0.10),
      new THREE.Vector2(0.32, 0.14),
      new THREE.Vector2(0.36, 0.30),
      new THREE.Vector2(0.18, 0.40),
      new THREE.Vector2(0.11, 0.49),
      new THREE.Vector2(0.001, 0.51)
    ];
    const chest = castObj(new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 12), this.armorMat));
    chest.scale.set(1.12, 1, 0.76);
    this.torso.add(chest);

    // Beveled pectoral trim & Amethyst Reactor Core
    const coreFrame = castObj(new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.028, 8, 16), steelTrimMat));
    coreFrame.position.set(0, 0.15, -0.255);
    this.torso.add(coreFrame);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 1), voidGlowMat);
    core.position.set(0, 0.15, -0.26);
    this.torso.add(core);

    // Royal Fur Sovereign Collar
    const furCollarPts = [
      new THREE.Vector2(0.20, 0.34),
      new THREE.Vector2(0.33, 0.37),
      new THREE.Vector2(0.30, 0.44),
      new THREE.Vector2(0.16, 0.41)
    ];
    const furCollar = castObj(new THREE.Mesh(new THREE.LatheGeometry(furCollarPts, 20), furMat));
    furCollar.scale.set(1.15, 1, 0.88);
    this.torso.add(furCollar);

    // Leather & Obsidian Belt + Waist Tassets
    const belt = castObj(new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.285, 0.13, 18), leatherMat));
    belt.scale.set(1.12, 1, 0.78);
    belt.position.y = -0.17;
    this.torso.add(belt);

    const beltGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), voidGlowMat);
    beltGem.position.set(0, -0.17, -0.225);
    this.torso.add(beltGem);

    const tassShape = new THREE.Shape();
    tassShape.moveTo(-0.11, 0);
    tassShape.lineTo(0.11, 0);
    tassShape.lineTo(0.075, -0.34);
    tassShape.lineTo(0, -0.42);
    tassShape.lineTo(-0.075, -0.34);
    tassShape.closePath();
    const tassGeo = new THREE.ExtrudeGeometry(tassShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    for (const [tx, tz, ry] of [
      [-0.25, -0.02, -Math.PI / 2],
      [0.25, -0.02, Math.PI / 2],
      [0, -0.22, 0]
    ]) {
      const t = castObj(new THREE.Mesh(tassGeo, this.armorMat));
      t.position.set(tx, -0.22, tz);
      t.rotation.y = ry;
      t.rotation.x = 0.12;
      this.torso.add(t);
    }

    // Layered Spiked Pauldrons
    for (const s of [-1, 1]) {
      const pg = new THREE.Group();
      pg.position.set(s * 0.42, 0.27, 0);
      this.torso.add(pg);

      const shell = castObj(
        new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), this.armorMat)
      );
      shell.rotation.z = s * -0.45;
      shell.scale.set(1.15, 0.9, 1.05);
      pg.add(shell);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.018, 6, 16, Math.PI), steelTrimMat);
      rim.rotation.z = s * -0.45;
      rim.rotation.y = Math.PI / 2;
      rim.position.y = -0.02;
      pg.add(rim);

      for (const ang of [-0.25, -0.68]) {
        const sp = castObj(new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.26, 7), steelTrimMat));
        sp.position.set(s * (0.06 - ang * 0.14), 0.16, 0);
        sp.rotation.z = s * ang;
        pg.add(sp);
      }
    }

    // Flowing Tattered Sovereign Cloak (dynamic multi-vertex animation in update)
    this.cloakGeo = new THREE.PlaneGeometry(1.12, 1.48, 5, 8);
    const cPos = this.cloakGeo.attributes.position;
    this.cloakBasePos = new Float32Array(cPos.array.length);
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const normY = (0.74 - vy) / 1.48; // 0 top .. 1 hem
      cPos.setX(i, vx * (0.58 + normY * 0.52));
      // Sculpt jagged tattered bottom hem
      if (normY > 0.88) {
        cPos.setY(i, vy - Math.abs(Math.sin(vx * 9.5)) * 0.14);
      }
      cPos.setZ(i, 0.04 * normY * normY);
    }
    this.cloakGeo.computeVertexNormals();
    this.cloakBasePos.set(cPos.array);

    const cape = castObj(new THREE.Mesh(this.cloakGeo, cloakMat));
    cape.position.set(0, -0.30, 0.25);
    cape.rotation.x = 0.16;
    this.torso.add(cape);

    // ========================================================
    // SCULPTED HEAD: Hero's Older Scarred Likeness beneath Detachable Mask
    // ========================================================
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.62, 0);
    this.torso.add(this.headGroup);

    const cranium = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 14), skinMat));
    cranium.scale.set(0.92, 1.08, 1.0);
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.078, 0.13, 12), skinMat);
    jaw.position.set(0, -0.085, -0.025);
    this.headGroup.add(jaw);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.062, 6), skinMat);
    nose.rotation.x = -Math.PI * 0.38;
    nose.position.set(0, -0.005, -0.155);
    this.headGroup.add(nose);

    const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.05), skinMat);
    browRidge.position.set(0, 0.042, -0.128);
    this.headGroup.add(browRidge);

    // Layered weathered grey-dark hair locks & rugged bearded chin/cheeks
    const hairCrown = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), beardMat));
    hairCrown.position.set(0, 0.02, 0.015);
    this.headGroup.add(hairCrown);

    const beardCore = castObj(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.21, 10), beardMat));
    beardCore.rotation.x = Math.PI + 0.12;
    beardCore.position.set(0, -0.145, -0.065);
    this.headGroup.add(beardCore);

    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.05), beardMat);
    mustache.position.set(0, -0.068, -0.13);
    this.headGroup.add(mustache);

    // Deep Crimson Facial Scar across left eye & cheek
    const scar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.19, 0.02), scarMat);
    scar.position.set(-0.052, 0.015, -0.148);
    scar.rotation.z = -0.16;
    this.headGroup.add(scar);

    // Realistic Multi-layered Amethyst-Glow Eyes
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x160a14 })
      );
      socket.position.set(side * 0.048, 0.024, -0.124);
      this.headGroup.add(socket);

      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), eyeBallMat);
      eyeBall.position.set(side * 0.048, 0.024, -0.130);
      eyeBall.rotation.y = -Math.PI / 2;
      this.headGroup.add(eyeBall);

      const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.0235, 12, 10), corneaMat);
      cornea.position.copy(eyeBall.position);
      this.headGroup.add(cornea);
    }

    // Detachable Sculpted Obsidian Sovereign Mask + Jagged Void Crown (shatters in Ending Act 1)
    this.maskGroup = new THREE.Group();
    const maskShape = new THREE.Shape();
    maskShape.moveTo(0, 0.14);
    maskShape.lineTo(0.14, 0.08);
    maskShape.lineTo(0.12, -0.08);
    maskShape.lineTo(0, -0.15);
    maskShape.lineTo(-0.12, -0.08);
    maskShape.lineTo(-0.14, 0.08);
    maskShape.closePath();
    const maskGeo = new THREE.ExtrudeGeometry(maskShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 });
    const maskPlate = castObj(new THREE.Mesh(maskGeo, this.armorMat));
    maskPlate.position.set(0, 0.01, -0.185);
    this.maskGroup.add(maskPlate);

    for (const s of [-1, 1]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.02), voidGlowMat);
      slit.position.set(s * 0.052, 0.032, -0.198);
      slit.rotation.z = s * 0.18;
      this.maskGroup.add(slit);
    }
    for (let i = -2; i <= 2; i++) {
      const spike = castObj(new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.26 + (2 - Math.abs(i)) * 0.06, 6), steelTrimMat));
      spike.position.set(i * 0.078, 0.22, -0.04);
      spike.rotation.z = -i * 0.14;
      this.maskGroup.add(spike);
    }
    this.headGroup.add(this.maskGroup);

    // ========================================================
    // ARMS & ARTICULATED FOREARMS + VOID GREATSWORD
    // ========================================================
    const upperGeo = makeLimbGeo(0.095, 0.082, 0.072, 0.30);
    const lowerGeo = makeLimbGeo(0.070, 0.064, 0.052, 0.28);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.46, 0.26, 0);
    this.torso.add(this.rightArm);
    this.rightArm.add(castObj(new THREE.Mesh(upperGeo, this.armorMat)));

    this.rightForearm = new THREE.Group();
    this.rightForearm.position.set(0, -0.29, 0);
    this.rightArm.add(this.rightForearm);
    this.rightForearm.add(castObj(new THREE.Mesh(lowerGeo, steelTrimMat)));

    const rGauntlet = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), this.armorMat));
    rGauntlet.position.set(0, -0.28, -0.01);
    this.rightForearm.add(rGauntlet);

    // Beveled Obsidian-Void Greatsword
    this.weaponMat = new THREE.MeshStandardMaterial({
      color: 0x201532,
      map: obsidianMaps.map,
      bumpMap: obsidianMaps.bumpMap,
      bumpScale: 0.02,
      emissive: new THREE.Color(0x9b30ff),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.88
    });
    const gsShape = new THREE.Shape();
    gsShape.moveTo(-0.08, 0);
    gsShape.lineTo(0.08, 0);
    gsShape.lineTo(0.11, 1.18);
    gsShape.lineTo(0, 1.54);
    gsShape.lineTo(-0.11, 1.18);
    gsShape.closePath();
    const gsGeo = new THREE.ExtrudeGeometry(gsShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 2 });
    gsGeo.translate(0, 0, -0.016);
    gsGeo.rotateY(Math.PI / 2);
    gsGeo.rotateX(-Math.PI / 2);
    const blade = castObj(new THREE.Mesh(gsGeo, this.weaponMat));
    blade.position.set(0, -0.28, -0.18);
    this.rightForearm.add(blade);

    const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.038, 1.16), voidGlowMat);
    bladeCore.position.set(0, -0.28, -0.80);
    this.rightForearm.add(bladeCore);

    const crossguard = castObj(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.085), steelTrimMat));
    crossguard.position.set(0, -0.28, -0.18);
    this.rightForearm.add(crossguard);

    const swordHilt = castObj(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.34, 8), leatherMat));
    swordHilt.rotation.x = Math.PI / 2;
    swordHilt.position.set(0, -0.28, -0.02);
    this.rightForearm.add(swordHilt);

    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xd058ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.telegraphOrb = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), this.telegraphMat);
    this.telegraphOrb.position.set(0, -0.28, -1.25);
    this.rightForearm.add(this.telegraphOrb);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.46, 0.26, 0);
    this.torso.add(this.leftArm);
    this.leftArm.add(castObj(new THREE.Mesh(upperGeo, this.armorMat)));

    this.leftForearm = new THREE.Group();
    this.leftForearm.position.set(0, -0.29, 0);
    this.leftArm.add(this.leftForearm);
    this.leftForearm.add(castObj(new THREE.Mesh(lowerGeo, steelTrimMat)));

    const lGauntlet = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), this.armorMat));
    lGauntlet.position.set(0, -0.28, -0.01);
    this.leftForearm.add(lGauntlet);

    // ========================================================
    // LEGS + ARTICULATED KNEES & OBSIDIAN SABATONS
    // ========================================================
    const thighGeo = makeLimbGeo(0.125, 0.105, 0.085, 0.36);
    const shinGeo = makeLimbGeo(0.082, 0.075, 0.056, 0.36);

    const buildLeg = (xSign) => {
      const hip = new THREE.Group();
      hip.position.set(xSign * 0.18, 0.72, 0);
      this.visual.add(hip);
      hip.add(castObj(new THREE.Mesh(thighGeo, this.armorMat)));

      const knee = castObj(new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), steelTrimMat));
      knee.position.set(0, -0.36, -0.01);
      hip.add(knee);

      const shin = new THREE.Group();
      shin.position.set(0, -0.36, 0);
      hip.add(shin);
      shin.add(castObj(new THREE.Mesh(shinGeo, this.armorMat)));

      const sabaton = castObj(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.27), steelTrimMat));
      sabaton.position.set(0, -0.35, -0.06);
      shin.add(sabaton);

      return { hip, shin };
    };

    const lParts = buildLeg(-1);
    const rParts = buildLeg(1);
    this.leftLeg = lParts.hip;
    this.leftShin = lParts.shin;
    this.rightLeg = rParts.hip;
    this.rightShin = rParts.shin;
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
    const shielded = this.getActiveCrystalCount() > 0;
    const shieldMul = shielded ? 0.42 : 1.0;
    const finalDmg = Math.max(4, Math.round(damage * (isCrit ? 2.5 : 1.0) * shieldMul));
    this.hp = Math.max(0, this.hp - finalDmg);
    this.hitFlashTimer = 0.14;
    if (this.state !== 'stunned') {
      this.stun = Math.min(this.maxStun, this.stun + stagger * (shielded ? 0.55 : 1.0));
    }

    if (attackerPos) {
      const kx = this.root.position.x - attackerPos.x;
      const kz = this.root.position.z - attackerPos.z;
      const kLen = Math.hypot(kx, kz) || 1;
      this.root.position.x += (kx / kLen) * knockback * 0.1;
      this.root.position.z += (kz / kLen) * knockback * 0.1;
    }

    audio?.playHit?.(isHeavy || isCrit);
    this.vfx.spawnBurst(_vkTmpA.set(this.root.position.x, 2.0, this.root.position.z), isHeavy ? 14 : 8, 'amethyst', 7);
    this.vfx.spawnCallout(
      _vkTmpB.set(this.root.position.x, 3.4, this.root.position.z),
      shielded ? `SHIELDED (${finalDmg}) · BREAK CRYSTALS!` : isCrit ? `CRIT! ${finalDmg}` : `${finalDmg}`,
      shielded ? 'callout-frost' : isCrit ? 'callout-crit' : isHeavy ? 'callout-heavy' : 'callout-dmg'
    );

    // Phase Transitions!
    let phaseTransitioned = 0;
    const pct = this.hp / this.maxHp;
    if (this.phase === 1 && pct <= 0.66 && this.hp > 0) {
      this.phase = 2;
      phaseTransitioned = 2;
      this.name = 'THE VOID KING · CORRUPTED REFLECTION';
      this.moveSpeed = 4.3;
      this.spawnShieldCrystals();
      this.vfx.spawnRing(this.root.position, { color: 0xc84dff, startScale: 0.8, endScale: 7.5, duration: 0.6 });
      this.vfx.spawnCallout(_vkTmpB.set(this.root.position.x, 4.0, this.root.position.z), 'PHASE II · BREAK CRYSTALS · +4 ORBS!', 'callout-unblockable', 1.6);
      audio?.playBossRedWarning?.();
    } else if (this.phase === 2 && pct <= 0.33 && this.hp > 0) {
      this.phase = 3;
      phaseTransitioned = 3;
      this._clearShieldCrystals();
      this.name = 'THE VOID KING · CATACLYSM UNBOUND';
      this.moveSpeed = 4.7;
      this.vfx.spawnRing(this.root.position, { color: 0xff2846, startScale: 0.8, endScale: 8.5, duration: 0.7 });
      this.vfx.spawnCallout(_vkTmpB.set(this.root.position.x, 4.0, this.root.position.z), 'PHASE III · CATACLYSM · +4 ORBS!', 'callout-unblockable', 1.6);
      audio?.playBossRedWarning?.();
    }

    if (this.hp <= 0) {
      this.state = 'defeated_kneel';
      this.telegraphMat.opacity = 0;
      this._clearProjectiles();
      this._clearMeteors();
      this._clearShieldCrystals();
      audio?.playBossVictory?.();
      this.vfx.spawnBurst(_vkTmpA.set(this.root.position.x, 2.0, this.root.position.z), 36, 'amethyst', 10);
      return { outcome: 'killed', damageApplied: finalDmg, isHeadshot: isCrit, phaseTransitioned };
    }

    if (this.state !== 'stunned' && this.stun >= this.maxStun) {
      this.state = 'stunned';
      this.stateTimer = 0;
      this.stateDuration = 4.0;
      this.telegraphMat.opacity = 0;
      audio?.playBossStagger?.();
      this.vfx.spawnCallout(_vkTmpB.set(this.root.position.x, 3.8, this.root.position.z), 'STUNNED · 2.5x CRIT!', 'callout-crit', 1.15);
    }

    return { outcome: 'hit', damageApplied: finalDmg, isHeadshot: isCrit, phaseTransitioned };
  }

  applyParryStun(audio) {
    if (!this.isAlive()) return;
    this.stun = Math.min(this.maxStun, this.stun + 52);
    this.telegraphMat.opacity = 0;
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 3.6, 0)), 'VOID KING PARRIED!', 'callout-parry');
    if (this.stun >= this.maxStun) {
      this.state = 'stunned';
      this.stateTimer = 0;
      this.stateDuration = 4.0;
      audio?.playBossStagger?.();
    } else {
      this.state = 'stagger';
      this.stateTimer = 0;
      this.stateDuration = 0.75;
    }
  }

  _spawnProjectile(playerPos, angleOff = 0) {
    const slot = this.projectilePool.find((p) => !p.active) || this.projectilePool[0];
    slot.pos.set(
      this.root.position.x - Math.sin(this.yaw) * 1.4,
      this.root.position.y + 2.1,
      this.root.position.z - Math.cos(this.yaw) * 1.4
    );
    slot.origin.copy(slot.pos);
    _vkDir.set(playerPos.x - slot.pos.x, 1.2 - slot.pos.y, playerPos.z - slot.pos.z).normalize();
    if (angleOff !== 0) {
      const c = Math.cos(angleOff);
      const s = Math.sin(angleOff);
      const nx = _vkDir.x * c - _vkDir.z * s;
      const nz = _vkDir.x * s + _vkDir.z * c;
      _vkDir.x = nx;
      _vkDir.z = nz;
    }
    slot.vel.copy(_vkDir).multiplyScalar(21);
    slot.life = 2.3;
    slot.mesh.material = this.phase >= 2 ? this.projMatPhase2 : this.projMatPhase1;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.projectiles.push(slot);
    }
  }

  _spawnVoidMeteor(targetPos) {
    const slot = this.meteorPool.find((m) => !m.active) || this.meteorPool[0];
    slot.pos.set(targetPos.x, 0, targetPos.z);
    slot.timer = 0;
    slot.delay = 1.05;
    slot.ring.position.set(targetPos.x, 0.08, targetPos.z);
    slot.ring.scale.setScalar(0.35);
    slot.ring.visible = true;
    slot.rock.position.set(targetPos.x, 18, targetPos.z);
    slot.rock.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.meteors.push(slot);
    }
  }

  _clearProjectiles() {
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    this.projectiles.length = 0;
  }

  _clearMeteors() {
    for (const m of this.meteors) {
      m.active = false;
      m.ring.visible = false;
      m.rock.visible = false;
    }
    this.meteors.length = 0;
  }

  spawnShieldCrystals() {
    this._clearShieldCrystals();
    for (let i = 0; i < 2; i++) {
      const grp = new THREE.Group();
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.46, 0),
        new THREE.MeshBasicMaterial({ color: 0x38efff })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.04, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xd058ff })
      );
      grp.add(crystal, halo);
      this.scene.add(grp);
      this.shieldCrystals.push({
        mesh: grp,
        halo,
        pos: grp.position,
        hp: 50,
        angle: i * Math.PI,
        alive: true
      });
    }
    if (this.shieldBubble) this.shieldBubble.visible = true;
  }

  getActiveCrystalCount() {
    let n = 0;
    for (const c of this.shieldCrystals) if (c.alive) n++;
    return n;
  }

  getNearestCrystal(fromPos) {
    let best = null;
    let bestD = Infinity;
    for (const c of this.shieldCrystals) {
      if (!c.alive) continue;
      const d = c.pos.distanceTo(fromPos);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  hitShieldCrystal(crystal, rawDmg, audio) {
    if (!crystal || !crystal.alive) return false;
    // Breaks cleanly in 1-2 hits from Crossbow Bolts, Axe Throws, or Cleaver Slashes
    const dealt = Math.max(30, rawDmg);
    crystal.hp -= dealt;
    this.vfx.spawnBurst(crystal.pos, 10, 'cyan', 6.5);
    audio?.playBladeClang?.();
    if (crystal.hp <= 0) {
      crystal.alive = false;
      this.scene.remove(crystal.mesh);
      this.vfx.spawnRing(crystal.pos, { color: 0x38efff, startScale: 0.4, endScale: 3.4, duration: 0.35 });
      this.vfx.spawnCallout(_vkTmpB.set(crystal.pos.x, crystal.pos.y + 0.5, crystal.pos.z), 'SHIELD CRYSTAL SHATTERED!', 'callout-frost', 1.0);
      audio?.playGuardBreak?.();
      if (this.getActiveCrystalCount() === 0) {
        if (this.shieldBubble) this.shieldBubble.visible = false;
        this.state = 'stunned';
        this.stateTimer = 0;
        this.stateDuration = 4.0;
        this.stun = 0;
        this.telegraphMat.opacity = 0;
        audio?.playBossInterrupt?.();
        audio?.playBossStagger?.();
        this.vfx.spawnCallout(_vkTmpB.set(this.root.position.x, 3.8, this.root.position.z), 'SHIELD BROKEN · STAGGERED 4.0s (2.5x CRIT)!', 'callout-parry', 1.45);
      }
      return true;
    }
    this.vfx.spawnCallout(_vkTmpB.set(crystal.pos.x, crystal.pos.y + 0.4, crystal.pos.z), `CRYSTAL -${Math.round(dealt)}`, 'callout-frost', 0.65);
    return false;
  }

  _calcBossDamage(baseDmg, player) {
    const scaled = Math.round(baseDmg * 0.4 * this.dmgMult);
    const maxAllowed = Math.min(55, Math.max(1, Math.floor((player?.maxHp || 650) * 0.15)));
    return Math.max(2, Math.min(maxAllowed, scaled));
  }

  _clearShieldCrystals() {
    for (const c of this.shieldCrystals) {
      if (c.alive) this.scene.remove(c.mesh);
    }
    this.shieldCrystals = [];
    if (this.shieldBubble) this.shieldBubble.visible = false;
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
        const dmg = this._calcBossDamage(18, player);
        const res = player.receiveDamage(dmg, callbacks, p.origin || this.root.position, { isVoidKing: true, bossRef: this });
        if (res !== 'dodged') remove = true;
      }
      if (remove) {
        p.active = false;
        p.mesh.visible = false;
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
        this.vfx.spawnBurst(_vkTmpA.set(m.pos.x, m.pos.y + 0.5, m.pos.z), 22, 'crimson', 9, 14);
        this.vfx.spawnRing(m.pos, { color: 0xff2233, startScale: 0.6, endScale: 4.0, duration: 0.36 });
        if (player.isAlive() && Math.hypot(player.position.x - m.pos.x, player.position.z - m.pos.z) < 3.4) {
          const dmg = this._calcBossDamage(24, player);
          player.receiveDamage(dmg, callbacks, m.pos, { isVoidKing: true, bossRef: this });
        }
        m.active = false;
        m.ring.visible = false;
        m.rock.visible = false;
        this.meteors.splice(i, 1);
      }
    }

    this.bossClock += dt;

    // Orbit active Phase 2 Void Shield Crystals around the Void King
    for (const c of this.shieldCrystals) {
      if (!c.alive) continue;
      c.angle += dt * 1.85;
      c.pos.set(
        this.root.position.x + Math.cos(c.angle) * 2.85,
        2.15 + Math.sin(this.bossClock * 3.0 + c.angle) * 0.25,
        this.root.position.z + Math.sin(c.angle) * 2.85
      );
      c.mesh.rotation.y += dt * 4.5;
      c.halo.rotation.x += dt * 3.2;
    }
    if (this.shieldBubble && this.shieldBubble.visible) {
      this.shieldBubble.rotation.y += dt * 1.4;
    }

    if (this.state === 'defeated_kneel') {
      // Dramatic kneeling pose for Ending Cutscene!
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, -0.68, Math.min(1, dt * 6));
      this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, -0.32, Math.min(1, dt * 6));
      if (this.leftShin && this.rightShin) {
        this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, -1.1, Math.min(1, dt * 6));
        this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, -1.1, Math.min(1, dt * 6));
      }
      this._animateCloak(0.6, 0.03);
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
          const dmg = this._calcBossDamage(20, player);
          player.receiveDamage(dmg, callbacks, this.root.position, { isVoidKing: true, bossRef: this });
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
        this._spawnVoidMeteor(player.position);
        for (let m = 0; m < 2; m++) {
          const a = Math.random() * Math.PI * 2;
          _vkTmpA.set(player.position.x + Math.cos(a) * 4.5, 0, player.position.z + Math.sin(a) * 4.5);
          this._spawnVoidMeteor(_vkTmpA);
        }
        // Rapid Void Teleport behind/flanking player
        const tpAngle = Math.random() * Math.PI * 2;
        this.root.position.set(Math.cos(tpAngle) * 10, 0, Math.sin(tpAngle) * 10);
        this.vfx.spawnBurst(_vkTmpA.set(this.root.position.x, 1.8, this.root.position.z), 18, 'amethyst', 8);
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
          _vkTmpA.set(this.root.position.x, 1.8, this.root.position.z);
          _vkTmpB.set(player.position.x, player.position.y + 1.2, player.position.z);
          this.vfx.spawnWarningLine(_vkTmpA, _vkTmpB, { color: 0xc84dff, duration: 0.85 });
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
    const stride = Math.sin(this.walkPhase);
    const breath = Math.sin(this.bossClock * 2.2);

    this.leftLeg.rotation.x = moving ? stride * 0.5 : breath * 0.025;
    this.rightLeg.rotation.x = moving ? -stride * 0.5 : -breath * 0.025;
    if (this.leftShin && this.rightShin) {
      this.leftShin.rotation.x = this.state === 'stunned' ? -0.72 : moving ? -Math.max(0, -stride) * 0.62 - 0.08 : -0.06;
      this.rightShin.rotation.x = this.state === 'stunned' ? -0.72 : moving ? -Math.max(0, stride) * 0.62 - 0.08 : -0.06;
    }

    // Expressive greatsword combat, casting, and idle breathing animations
    const lerpF = Math.min(1, dt * 10);
    this.torso.scale.y = 1 + breath * 0.014;
    if (this.state === 'windup_combo') {
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 2.2, lerpF);
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, -0.35, lerpF);
      if (this.rightForearm) this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, 0.55, lerpF);
      this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, -0.35, lerpF);
    } else if (this.state === 'strike_combo') {
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.82, Math.min(1, dt * 20));
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.42, Math.min(1, dt * 20));
      if (this.rightForearm) this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, 0.12, Math.min(1, dt * 20));
      this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, 0.45, Math.min(1, dt * 20));
    } else if (this.state === 'windup_volley' || this.state === 'windup_meteor') {
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 1.6, lerpF);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.35, lerpF);
      if (this.rightForearm) this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, 0.35, lerpF);
      this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, 0, lerpF);
    } else {
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, moving ? -stride * 0.25 + 0.18 : 0.14 + breath * 0.04, lerpF);
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.08, lerpF);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, moving ? stride * 0.45 : 0.12 - breath * 0.04, lerpF);
      if (this.rightForearm) this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, 0.38, lerpF);
      if (this.leftForearm) this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, 0.32, lerpF);
      this.torso.rotation.y = THREE.MathUtils.lerp(this.torso.rotation.y, moving ? -stride * 0.12 : 0, lerpF);
    }

    this._animateCloak(moving ? 1.55 : 0.9, moving ? 0.16 : 0.03);

    this.visual.position.y = this.state === 'stunned' ? -0.52 : 0;
  }

  _animateCloak(speedMul = 1.0, windBias = 0.03) {
    const pos = this.cloakGeo?.attributes?.position;
    const base = this.cloakBasePos;
    if (!pos || !base) return;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1];
      const bz = base[ix + 2];
      const normY = Math.max(0, Math.min(1, (0.74 - by) / 1.48));
      const flutter = Math.sin(this.bossClock * (3.2 * speedMul) - normY * 3.8 + bx * 2.4) * (0.04 + 0.14 * normY * normY);
      pos.array[ix + 2] = bz + flutter + windBias * normY;
    }
    pos.needsUpdate = true;
  }

  updateHudProjection() {}

  destroy() {
    for (const p of this.projectilePool) this.scene.remove(p.mesh);
    this.projectilePool.length = 0;
    this.projectiles.length = 0;
    for (const m of this.meteorPool) {
      this.scene.remove(m.ring);
      this.scene.remove(m.rock);
    }
    this.meteorPool.length = 0;
    this.meteors.length = 0;
    this._clearShieldCrystals();
    this.scene.remove(this.root);
  }
}

