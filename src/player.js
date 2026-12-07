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

export const HERO_SKINS = {
  spartan: {
    id: 'spartan',
    name: 'Ashen Spartan',
    desc: 'Pale ash skin, crimson war-paint, dark iron & bronze armor, crimson cape.',
    cost: 0,
    skin: 0xd4cbc2,
    armor: 0x313846,
    armorDark: 0x1e232d,
    trim: 0xcfa04c,
    leather: 0x4e3222,
    fur: 0x4b3a2e,
    cape: 0x8f1d1d,
    capeTrim: 0xd4a046,
    warpaint: 0xb81d18,
    emblem: 0xff9b38,
    eye: 0xffd27a,
    crest: 'spartan'
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie Sovereign',
    desc: 'Gleaming celestial gold & pearl-white steel armor, royal blue-gold cape, radiant aura.',
    cost: 80,
    skin: 0xd9c2ad,
    armor: 0xdce4f0,
    armorDark: 0x8d9cb4,
    trim: 0xf4c85b,
    leather: 0x3b4d74,
    fur: 0xd5dfec,
    cape: 0x1e4c9a,
    capeTrim: 0xf6cf65,
    warpaint: 0x3a82e0,
    emblem: 0x76ecff,
    eye: 0x8cf4ff,
    crest: 'valkyrie'
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Dragon',
    desc: 'Charred volcanic black scale armor with molten orange cracks and ember cape.',
    cost: 140,
    skin: 0x6c6662,
    armor: 0x181b22,
    armorDark: 0x0e1015,
    trim: 0xff621a,
    leather: 0x2a1814,
    fur: 0x261d1a,
    cape: 0x3a1210,
    capeTrim: 0xff6a1f,
    warpaint: 0xff5214,
    emblem: 0xff5a18,
    eye: 0xff6b1f,
    crest: 'obsidian'
  }
};

export const AXE_CATALOG = {
  leviathan: {
    id: 'leviathan',
    name: 'Leviathan Frost Axe',
    shortName: 'LEVIATHAN AXE',
    cost: 0,
    element: 'frost',
    colorHex: 0x76ecff,
    particleKind: 'frost',
    desc: 'Chills foes (-35% speed) & shatters chilled targets for +22% bonus damage.',
    dmgMul: 1.0,
    staggerMul: 1.0
  },
  vulcan: {
    id: 'vulcan',
    name: 'Vulcan Magma Greataxe',
    shortName: 'VULCAN GREATAXE',
    cost: 60,
    element: 'fire',
    colorHex: 0xff6218,
    particleKind: 'orange',
    desc: 'Double-headed magma axe. Inflicts Burning DoT & fiery explosion on Axe Throw.',
    dmgMul: 1.08,
    staggerMul: 1.05
  },
  stormbreaker: {
    id: 'stormbreaker',
    name: 'Stormbreaker Thunder Axe',
    shortName: 'STORMBREAKER',
    cost: 120,
    element: 'lightning',
    colorHex: 0x7af5ff,
    particleKind: 'electric',
    desc: 'Chains lightning arcs to 2 nearby foes & shatters shields 50% faster.',
    dmgMul: 1.05,
    staggerMul: 1.35
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Soul-Cleaver',
    shortName: 'SOUL-CLEAVER',
    cost: 200,
    element: 'soul',
    colorHex: 0xc25cff,
    particleKind: 'amethyst',
    desc: 'Restores +4 HP per melee hit & deals +45% critical damage to staggered foes.',
    dmgMul: 1.14,
    staggerMul: 1.15
  }
};

export const AXE_ORDER = ['leviathan', 'vulcan', 'stormbreaker', 'obsidian'];
export const AXE_LEVEL_COSTS = [0, 25, 55, 95, 150]; // Cost to reach Lv.2, Lv.3, Lv.4, Lv.5

export const ELEMENTAL_MAGICS = {
  nature: { id: 'nature', name: 'Nature Magic', short: 'NATURE', icon: '🌿', colorHex: 0x4dff88, particle: 'frost', desc: 'Healing vine aura (+28 HP) + Root-Bind AoE trap.' },
  fire: { id: 'fire', name: 'Fire Magic', short: 'FIRE', icon: '🔥', colorHex: 0xff6218, particle: 'orange', desc: 'Blazing flame wave + heavy Burn DoT.' },
  ice: { id: 'ice', name: 'Ice Magic', short: 'ICE', icon: '❄️', colorHex: 0x76ecff, particle: 'frost', desc: 'Explosive Frost Nova freezing nearby foes solid.' },
  water: { id: 'water', name: 'Water Magic', short: 'WATER', icon: '🌊', colorHex: 0x38c8ff, particle: 'electric', desc: 'Crashing tidal surge knockback + cleanse (+12 HP).' },
  shadow: { id: 'shadow', name: 'Shadow Magic', short: 'SHADOW', icon: '🌑', colorHex: 0xc25cff, particle: 'amethyst', desc: 'Void blink-strike teleport + dark burst damage.' }
};

export const MAGIC_ORDER = ['nature', 'fire', 'ice', 'water', 'shadow'];

function buildGuardianSwordMesh(scale = 1) {
  const sword = new THREE.Group();
  sword.scale.setScalar(scale);
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x3a241a, roughness: 0.75 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b856, roughness: 0.3, metalness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcad6e8, roughness: 0.22, metalness: 0.9 });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x7cf0ff });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.32, 8), gripMat);
  grip.position.y = 0.08;
  sword.add(grip);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), goldMat);
  pommel.position.y = -0.1;
  sword.add(pommel);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.38), goldMat);
  guard.position.y = 0.26;
  sword.add(guard);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.05, 0.13), steelMat);
  blade.position.y = 0.82;
  blade.castShadow = true;
  sword.add(blade);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.24, 4), steelMat);
  tip.position.y = 1.46;
  sword.add(tip);

  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.86, 0.036), runeMat);
  fuller.position.y = 0.78;
  sword.add(fuller);

  return sword;
}

function buildSpiritBowMesh(scale = 1) {
  const bow = new THREE.Group();
  bow.scale.setScalar(scale);
  const limbMat = new THREE.MeshStandardMaterial({ color: 0xc99c4c, roughness: 0.32, metalness: 0.8 });
  const energyMat = new THREE.MeshBasicMaterial({ color: 0x7df5ff });

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 8, 20, Math.PI * 1.15), limbMat);
  arc.rotation.y = Math.PI / 2;
  arc.rotation.z = -Math.PI * 0.58;
  bow.add(arc);

  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.04, 6), energyMat);
  string.position.set(0, 0, 0.14);
  bow.add(string);

  const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), energyMat);
  runeCore.position.set(0, 0, -0.54);
  bow.add(runeCore);

  return bow;
}

/**
 * Builds a detailed, visually evolving 3D Mythic Axe mesh supporting all 4 Axe archetypes
 * and visual upgrades from Level 1 to Level 5 (gold filigree, wider crescent, luminous channels, orbiting rune).
 */
export function buildAxeMesh(axeId = 'leviathan', level = 1, scale = 1) {
  const def = AXE_CATALOG[axeId] || AXE_CATALOG.leviathan;
  const lv = Math.max(1, Math.min(5, level));
  const axe = new THREE.Group();
  axe.scale.setScalar(scale);

  const haftColor =
    axeId === 'obsidian' ? 0x261d2b : axeId === 'vulcan' ? 0x3b231a : axeId === 'stormbreaker' ? 0x64432a : 0x563922;
  const bladeMetalColor =
    axeId === 'obsidian' ? 0x221b2c : axeId === 'vulcan' ? 0x332726 : axeId === 'stormbreaker' ? 0x8f9db2 : 0x7e8da3;

  const haftMat = new THREE.MeshStandardMaterial({ color: haftColor, roughness: 0.72, metalness: 0.18 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: bladeMetalColor,
    roughness: 0.28,
    metalness: 0.88
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: axeId === 'obsidian' ? 0xc25cff : 0xe4b352,
    emissive: new THREE.Color(axeId === 'obsidian' ? 0x56167a : 0x4a2f08),
    emissiveIntensity: lv >= 3 ? 0.45 : 0.15,
    roughness: 0.28,
    metalness: 0.88
  });
  const runeMat = new THREE.MeshBasicMaterial({ color: def.colorHex });
  const hotCoreMat = new THREE.MeshBasicMaterial({
    color: axeId === 'vulcan' ? 0xffd268 : axeId === 'obsidian' ? 0xff4c7a : 0xe6fbff
  });

  // Sculpted Curved Haft
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 1.38, 10), haftMat);
  haft.position.y = 0.5;
  haft.castShadow = true;
  axe.add(haft);

  // Leather grip wraps
  for (let i = 0; i < 3; i++) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.011, 6, 12), goldMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.y = 0.02 + i * 0.14;
    axe.add(wrap);
  }

  // Sculpted Pommel (more ornate at Lv.2+)
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(lv >= 2 ? 0.088 : 0.07, 0), lv >= 2 ? goldMat : metalMat);
  pommel.position.y = -0.2;
  axe.add(pommel);

  // Ornate Axe Head Collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.25, 0.18), lv >= 2 ? goldMat : metalMat);
  collar.position.y = 1.04;
  axe.add(collar);

  const edgeWidthScale = 1 + (lv - 1) * 0.11;

  if (axeId === 'vulcan') {
    // Double-Headed Volcanic Magma Greataxe
    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.48 * edgeWidthScale, 0.42), metalMat);
      head.position.set(0, 1.05, side * 0.26);
      head.rotation.x = side * -0.14;
      head.castShadow = true;
      axe.add(head);

      const moltenEdge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.56 * edgeWidthScale, 0.11), runeMat);
      moltenEdge.position.set(0, 1.05, side * 0.47);
      moltenEdge.rotation.x = side * -0.14;
      axe.add(moltenEdge);

      if (lv >= 3) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), hotCoreMat);
        vent.position.set(0, 1.05, side * 0.3);
        axe.add(vent);
      }
    }
  } else if (axeId === 'stormbreaker') {
    // Stormbreaker: Broad Thunder Blade (-Z) + Heavy Hammer Back (+Z)
    const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48 * edgeWidthScale, 0.45), metalMat);
    bladeBody.position.set(0, 1.05, -0.25);
    bladeBody.rotation.x = 0.12;
    bladeBody.castShadow = true;
    axe.add(bladeBody);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.56 * edgeWidthScale, 0.1), runeMat);
    edge.position.set(0, 1.05, -0.47);
    edge.rotation.x = 0.12;
    axe.add(edge);

    const hammerBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.26), metalMat);
    hammerBack.position.set(0, 1.06, 0.2);
    axe.add(hammerBack);

    const hammerCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.06), goldMat);
    hammerCap.position.set(0, 1.06, 0.33);
    axe.add(hammerCap);
  } else if (axeId === 'obsidian') {
    // Obsidian Soul-Cleaver: Curved Wicked Reaper Crescent + Rear Spike
    const bladeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.54 * edgeWidthScale, 0.44), metalMat);
    bladeUpper.position.set(0, 1.08, -0.24);
    bladeUpper.rotation.x = 0.22;
    bladeUpper.castShadow = true;
    axe.add(bladeUpper);

    const beardHook = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 4), runeMat);
    beardHook.position.set(0, 0.78, -0.34);
    beardHook.rotation.x = Math.PI + 0.35;
    axe.add(beardHook);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.62 * edgeWidthScale, 0.1), runeMat);
    edge.position.set(0, 1.08, -0.46);
    edge.rotation.x = 0.22;
    axe.add(edge);

    const rearSpike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 4), hotCoreMat);
    rearSpike.position.set(0, 1.08, 0.22);
    rearSpike.rotation.x = Math.PI * 0.5;
    axe.add(rearSpike);
  } else {
    // Leviathan Frost Axe: Bearded Curved Crescent Blade
    const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.46 * edgeWidthScale, 0.44), metalMat);
    bladeBody.position.set(0, 1.05, -0.23);
    bladeBody.rotation.x = 0.15;
    bladeBody.castShadow = true;
    axe.add(bladeBody);

    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.22, 0.2), metalMat);
    beard.position.set(0, 0.78, -0.24);
    beard.rotation.x = -0.2;
    axe.add(beard);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.54 * edgeWidthScale, 0.095), runeMat);
    edge.position.set(0, 1.04, -0.45);
    edge.rotation.x = 0.15;
    axe.add(edge);
  }

  // Level-driven Visual Upgrades!
  if (lv >= 2) {
    // Golden collar filigree bands
    const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 6, 12), goldMat);
    bandTop.rotation.x = Math.PI / 2;
    bandTop.position.y = 1.18;
    axe.add(bandTop);
    const bandBot = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 12), goldMat);
    bandBot.rotation.x = Math.PI / 2;
    bandBot.position.y = 0.89;
    axe.add(bandBot);
  }

  if (lv >= 3) {
    // Bright glowing rune inlay along blade cheek
    const runeBar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.26, 0.08), runeMat);
    runeBar.position.set(0, 1.05, -0.24);
    runeBar.rotation.x = 0.4;
    axe.add(runeBar);
  }

  if (lv >= 4) {
    // Gilded crown finial atop axe head + twin side engravings
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 5), goldMat);
    finial.position.set(0, 1.32, 0);
    axe.add(finial);
    const gemL = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), hotCoreMat);
    gemL.position.set(0.068, 1.05, -0.14);
    axe.add(gemL);
    const gemR = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), hotCoreMat);
    gemR.position.set(-0.068, 1.05, -0.14);
    axe.add(gemR);
  }

  if (lv >= 5) {
    // Level 5 Mythic Ascended Halo Ring & Glowing Core Spike
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 8, 20),
      hotCoreMat
    );
    haloRing.position.set(0, 1.06, -0.18);
    haloRing.rotation.y = Math.PI / 2;
    axe.add(haloRing);
  }

  // Core Rune Gem on Collar
  const runeDot = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 + lv * 0.008, 0), runeMat);
  runeDot.position.set(0.055, 1.04, -0.09);
  axe.add(runeDot);

  return axe;
}

/**
 * Builds a Twin Blade of Ash (curved volcanic steel chaos-blade with glowing magma edge & bronze guard).
 */
function buildAshBladeMesh(scale = 1) {
  const blade = new THREE.Group();
  blade.scale.setScalar(scale);

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x3b2318, roughness: 0.72, metalness: 0.25 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xd19a45, roughness: 0.34, metalness: 0.82 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.38, metalness: 0.82 });
  const magmaEdgeMat = new THREE.MeshBasicMaterial({ color: 0xff6e1f });
  const magmaCoreMat = new THREE.MeshBasicMaterial({ color: 0xffcf6e });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.32, 8), gripMat);
  grip.position.y = 0.08;
  blade.add(grip);

  const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 12), bronzeMat);
  pommelRing.position.y = -0.1;
  blade.add(pommelRing);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.28), bronzeMat);
  guard.position.set(0, 0.25, -0.02);
  blade.add(guard);

  const fullerLower = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.42, 0.18), darkIronMat);
  fullerLower.position.set(0, 0.48, -0.04);
  fullerLower.castShadow = true;
  blade.add(fullerLower);

  const fullerUpper = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.27), darkIronMat);
  fullerUpper.position.set(0, 0.86, -0.11);
  fullerUpper.rotation.x = 0.18;
  fullerUpper.castShadow = true;
  blade.add(fullerUpper);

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

    this.skinId = 'spartan';
    this.axeId = 'leviathan';
    this.axeLevel = 1;
    this.arenaRadius = ARENA_RADIUS;
    this.skillBonuses = { mastery: 0, magic: 0, vitality: 0 };
    this.activeMagicId = null; // null = default Runic Slam, or 'nature'|'fire'|'ice'|'water'|'shadow'
    this.arrows = [];
    this.bowCooldown = 0;

    this._buildWarriorModel();

    // Glowing axe aura (finisher windup / rage / Level 4-5)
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
    this.worldAxe = buildAxeMesh(this.axeId, this.axeLevel, 1.14);
    this.worldAxe.visible = false;
    scene.add(this.worldAxe);

    // Subtle glowing tether line when recalling
    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3()
    ]);
    this.recallLineMat = new THREE.LineBasicMaterial({
      color: 0x76ecff,
      transparent: true,
      opacity: 0.62
    });
    this.recallLine = new THREE.Line(tetherGeo, this.recallLineMat);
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
    const s = HERO_SKINS[this.skinId] || HERO_SKINS.spartan;

    // Materials kept as instance fields so setSkin() swaps colors instantaneously!
    this.matSkin = new THREE.MeshStandardMaterial({ color: s.skin, roughness: 0.64, metalness: 0.04 });
    this.matArmor = new THREE.MeshStandardMaterial({ color: s.armor, roughness: 0.36, metalness: 0.76 });
    this.matArmorDark = new THREE.MeshStandardMaterial({ color: s.armorDark, roughness: 0.46, metalness: 0.68 });
    this.matTrim = new THREE.MeshStandardMaterial({ color: s.trim, roughness: 0.3, metalness: 0.88 });
    this.matLeather = new THREE.MeshStandardMaterial({ color: s.leather, roughness: 0.78, metalness: 0.1 });
    this.matFur = new THREE.MeshStandardMaterial({ color: s.fur, roughness: 0.94, flatShading: true });
    this.matBeard = new THREE.MeshStandardMaterial({ color: 0x1e1714, roughness: 0.9 });
    this.matCape = new THREE.MeshStandardMaterial({
      color: s.cape,
      roughness: 0.74,
      metalness: 0.08,
      side: THREE.DoubleSide
    });
    this.matWarpaint = new THREE.MeshStandardMaterial({ color: s.warpaint, roughness: 0.5 });
    this.matEmblem = new THREE.MeshBasicMaterial({ color: s.emblem });
    this.matEye = new THREE.MeshBasicMaterial({ color: s.eye });

    // === 1. SCULPTED MUSCULAR TORSO & LAYERED ARMOR ===
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 1.06;
    this.visual.add(this.torsoGroup);

    // V-Tapered Athletic Ribcage / Waist
    const torsoCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.72, 12), this.matSkin);
    torsoCore.scale.set(1.12, 1.0, 0.72);
    torsoCore.castShadow = true;
    this.torsoGroup.add(torsoCore);

    // Sculpted Chest Breastplate & Pectoral Relief
    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.255, 0.54, 12), this.matArmor);
    cuirass.scale.set(1.09, 1.0, 0.74);
    cuirass.position.y = 0.07;
    cuirass.castShadow = true;
    this.torsoGroup.add(cuirass);

    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), this.matArmor);
      pec.scale.set(1.05, 0.78, 0.65);
      pec.position.set(side * 0.14, 0.18, -0.17);
      this.torsoGroup.add(pec);
    }

    // Diagonal Studded Leather Chest Strap + Metallic Studs
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 7, 18), this.matLeather);
    strap.scale.set(1.04, 1.18, 0.85);
    strap.rotation.set(0.35, 0.25, 0.72);
    strap.position.set(0, 0.06, -0.01);
    this.torsoGroup.add(strap);

    for (let i = -2; i <= 2; i++) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), this.matTrim);
      stud.position.set(i * 0.085, 0.08 - i * 0.08, -0.245);
      this.torsoGroup.add(stud);
    }

    // Glowing Runic Chest Emblem
    const emblemRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), this.matTrim);
    emblemRing.position.set(0, 0.15, -0.255);
    this.torsoGroup.add(emblemRing);

    const emblemCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), this.matEmblem);
    emblemCore.position.set(0, 0.15, -0.26);
    this.torsoGroup.add(emblemCore);

    // Armored War Belt + Gold Buckle + Fur Loincloth & Articulated Hip Tassets
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.285, 0.15, 12), this.matLeather);
    belt.scale.set(1.08, 1.0, 0.78);
    belt.position.y = -0.32;
    this.torsoGroup.add(belt);

    const beltRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.022, 6, 18), this.matTrim);
    beltRim.rotation.x = Math.PI / 2;
    beltRim.scale.set(1.05, 0.78, 1);
    beltRim.position.y = -0.32;
    this.torsoGroup.add(beltRim);

    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.matTrim);
    buckle.scale.set(1.2, 0.9, 0.5);
    buckle.position.set(0, -0.32, -0.23);
    this.torsoGroup.add(buckle);

    // Articulated Tassets & Fur Loincloth
    const loincloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.05), this.matCape);
    loincloth.position.set(0, -0.56, -0.21);
    loincloth.rotation.x = -0.06;
    this.torsoGroup.add(loincloth);

    const loinTrim = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.06), this.matTrim);
    loinTrim.position.set(0, -0.76, -0.22);
    this.torsoGroup.add(loinTrim);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.045), i % 2 === 0 ? this.matArmorDark : this.matLeather);
      tasset.position.set(Math.cos(ang) * 0.27, -0.51, Math.sin(ang) * 0.21);
      tasset.rotation.y = -ang + Math.PI / 2;
      tasset.rotation.x = -0.14;
      this.torsoGroup.add(tasset);
    }

    // Layered Fur Mantle across Shoulders
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145 - Math.abs(i) * 0.012, 0), this.matFur);
      tuft.scale.set(1.25, 0.65, 1.35);
      tuft.position.set(i * 0.16, 0.35 - Math.abs(i) * 0.015, 0.04 + Math.abs(i) * 0.02);
      tuft.castShadow = true;
      this.torsoGroup.add(tuft);
    }

    // Ornate Asymmetrical Shoulder Pauldrons
    // Left Shoulder: Heavy Multi-Tiered Spartan Shield Pauldron with Gold Trim & Crest Ridge
    const pauldronL = new THREE.Group();
    pauldronL.position.set(-0.43, 0.29, 0);
    const pLMain = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), this.matArmor);
    pLMain.rotation.z = 0.45;
    pLMain.scale.set(1.05, 0.95, 1.18);
    pLMain.castShadow = true;
    pauldronL.add(pLMain);
    const pLTrim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 6, 16), this.matTrim);
    pLTrim.rotation.set(Math.PI / 2, 0.45, 0);
    pLTrim.position.y = -0.02;
    pauldronL.add(pLTrim);
    const pLRidge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.34), this.matTrim);
    pLRidge.position.set(-0.08, 0.14, 0);
    pLRidge.rotation.z = 0.4;
    pauldronL.add(pLRidge);
    this.torsoGroup.add(pauldronL);

    // Right Shoulder: Agile Sculpted Weapon-Arm Pauldron + Fur Trim
    const pauldronR = new THREE.Group();
    pauldronR.position.set(0.42, 0.28, 0);
    const pRMain = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), this.matArmorDark);
    pRMain.rotation.z = -0.4;
    pRMain.scale.set(1.0, 0.88, 1.1);
    pauldronR.add(pRMain);
    const pRTrim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 14), this.matTrim);
    pRTrim.rotation.set(Math.PI / 2, -0.4, 0);
    pauldronR.add(pRTrim);
    this.torsoGroup.add(pauldronR);

    // Golden Cape Clasps
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 10), this.matTrim);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(side * 0.26, 0.33, -0.15);
      this.torsoGroup.add(clasp);
    }

    // === 2. ANIMATED MULTI-SEGMENT FLOWING BATTLE CAPE (Cloth-Wave Vertex Animation!) ===
    this.capeGeo = new THREE.PlaneGeometry(0.68, 1.18, 6, 10);
    // Shift origin to top edge (y=0) hanging down to y=-1.18
    this.capeGeo.translate(0, -0.59, 0);
    this.capeBasePos = new Float32Array(this.capeGeo.attributes.position.array);
    this.cape = new THREE.Mesh(this.capeGeo, this.matCape);
    this.cape.position.set(0, 0.34, 0.23);
    this.cape.castShadow = true;
    this.torsoGroup.add(this.cape);

    // Stowed Weapons on Warrior's Back
    this.stowedAxe = buildAxeMesh(this.axeId, this.axeLevel, 0.86);
    this.stowedAxe.position.set(-0.18, -0.16, 0.28);
    this.stowedAxe.rotation.set(0.1, Math.PI * 0.5, 0.62);
    this.stowedAxe.visible = false;
    this.torsoGroup.add(this.stowedAxe);

    this.stowedBlades = new THREE.Group();
    const sbL = buildAshBladeMesh(0.76);
    sbL.position.set(-0.14, -0.12, 0.29);
    sbL.rotation.set(0.08, Math.PI * 0.5, 0.58);
    const sbR = buildAshBladeMesh(0.76);
    sbR.position.set(0.14, -0.12, 0.29);
    sbR.rotation.set(-0.08, -Math.PI * 0.5, -0.58);
    this.stowedBlades.add(sbL, sbR);
    this.torsoGroup.add(this.stowedBlades);

    // === 3. SCULPTED HEROIC BEARDED HEAD, FIERCE BROW, WAR-PAINT & CRESTS ===
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.58, -0.02);
    this.torsoGroup.add(this.headGroup);

    // Muscular Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.18, 10), this.matSkin);
    neck.position.y = -0.17;
    this.headGroup.add(neck);

    // Sculpted Cranium & Jaw
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.168, 14, 12), this.matSkin);
    cranium.scale.set(0.95, 1.12, 1.02);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.14, 10), this.matSkin);
    jaw.position.set(0, -0.09, -0.025);
    this.headGroup.add(jaw);

    // Fierce Sculpted Brow Ridge & Nose Bridge
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.08), this.matSkin);
    brow.position.set(0, 0.055, -0.135);
    this.headGroup.add(brow);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 5), this.matSkin);
    nose.position.set(0, 0.0, -0.17);
    nose.rotation.x = -0.3;
    this.headGroup.add(nose);

    // Glowing Fierce Eyes (-Z forward)
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), this.matEye);
    eyeL.scale.set(1.25, 0.65, 0.8);
    eyeL.position.set(-0.062, 0.026, -0.152);
    this.headGroup.add(eyeL);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), this.matEye);
    eyeR.scale.set(1.25, 0.65, 0.8);
    eyeR.position.set(0.062, 0.026, -0.152);
    this.headGroup.add(eyeR);

    // Iconic Spartan Crimson War-Paint / Face Scar across Left Eye & Forehead
    const faceStripe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.21, 0.02), this.matWarpaint);
    faceStripe.position.set(-0.065, 0.045, -0.156);
    faceStripe.rotation.z = -0.16;
    this.headGroup.add(faceStripe);

    const cheekMark = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.02), this.matWarpaint);
    cheekMark.position.set(-0.095, -0.02, -0.145);
    cheekMark.rotation.y = 0.45;
    this.headGroup.add(cheekMark);

    // Sculpted Full Layered Warrior Beard
    const beardMain = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.25, 8), this.matBeard);
    beardMain.rotation.x = Math.PI + 0.14;
    beardMain.position.set(0, -0.16, -0.095);
    this.headGroup.add(beardMain);

    for (const side of [-1, 1]) {
      const sideBeard = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), this.matBeard);
      sideBeard.scale.set(0.8, 1.35, 0.95);
      sideBeard.position.set(side * 0.095, -0.095, -0.065);
      this.headGroup.add(sideBeard);
    }

    // Skin-Specific Head Crest Options (Spartan Crown Band | Valkyrie Winged Circlet | Obsidian Dragon Horns)
    this.crestSpartan = new THREE.Group();
    const sBand = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 18), this.matTrim);
    sBand.rotation.x = Math.PI / 2;
    sBand.position.y = 0.095;
    this.crestSpartan.add(sBand);
    this.headGroup.add(this.crestSpartan);

    this.crestValkyrie = new THREE.Group();
    const vBand = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.024, 8, 20), this.matTrim);
    vBand.rotation.x = Math.PI / 2;
    vBand.position.y = 0.105;
    this.crestValkyrie.add(vBand);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.28), this.matTrim);
      wing.position.set(side * 0.18, 0.16, 0.04);
      wing.rotation.set(0.42, side * 0.25, side * -0.35);
      this.crestValkyrie.add(wing);
    }
    this.crestValkyrie.visible = false;
    this.headGroup.add(this.crestValkyrie);

    this.crestObsidian = new THREE.Group();
    const oCrown = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.025, 6, 16), this.matArmorDark);
    oCrown.rotation.x = Math.PI / 2;
    oCrown.position.y = 0.1;
    this.crestObsidian.add(oCrown);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.3, 6), this.matTrim);
      horn.position.set(side * 0.15, 0.21, -0.02);
      horn.rotation.set(-0.28, 0, side * -0.55);
      this.crestObsidian.add(horn);
    }
    this.crestObsidian.visible = false;
    this.headGroup.add(this.crestObsidian);

    // === 4. SCULPTED RIGHT ARM + AXE / RIGHT BLADE ===
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.44, 0.25, 0);
    this.torsoGroup.add(this.rightArm);

    const rDelt = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), this.matSkin);
    rDelt.position.y = -0.04;
    this.rightArm.add(rDelt);

    const rBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.3, 10), this.matSkin);
    rBicep.position.y = -0.18;
    rBicep.castShadow = true;
    this.rightArm.add(rBicep);

    const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.28, 10), this.matArmor);
    rForearm.position.y = -0.42;
    rForearm.castShadow = true;
    this.rightArm.add(rForearm);

    const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12), this.matTrim);
    rCuff.rotation.x = Math.PI / 2;
    rCuff.position.y = -0.33;
    this.rightArm.add(rCuff);

    const rFist = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 8), this.matArmorDark);
    rFist.position.set(0, -0.56, -0.02);
    this.rightArm.add(rFist);

    this.axeInHand = buildAxeMesh(this.axeId, this.axeLevel, 1.0);
    this.axeInHand.position.set(0, -0.54, -0.08);
    this.axeInHand.rotation.x = -Math.PI * 0.46;
    this.rightArm.add(this.axeInHand);

    this.bladeRight = buildAshBladeMesh(0.95);
    this.bladeRight.position.set(0, -0.52, -0.08);
    this.bladeRight.rotation.x = -Math.PI * 0.46;
    this.bladeRight.visible = false;
    this.rightArm.add(this.bladeRight);

    this.guardianSword = buildGuardianSwordMesh(1.0);
    this.guardianSword.position.set(0, -0.52, -0.08);
    this.guardianSword.rotation.x = -Math.PI * 0.46;
    this.guardianSword.visible = false;
    this.rightArm.add(this.guardianSword);

    // === 5. SCULPTED LEFT ARM + GUARDIAN SHIELD + LEFT BLADE ===
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.44, 0.25, 0);
    this.torsoGroup.add(this.leftArm);

    const lDelt = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), this.matSkin);
    lDelt.position.y = -0.04;
    this.leftArm.add(lDelt);

    const lBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.3, 10), this.matSkin);
    lBicep.position.y = -0.18;
    lBicep.castShadow = true;
    this.leftArm.add(lBicep);

    const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.28, 10), this.matArmor);
    lForearm.position.y = -0.42;
    lForearm.castShadow = true;
    this.leftArm.add(lForearm);

    const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12), this.matTrim);
    lCuff.rotation.x = Math.PI / 2;
    lCuff.position.y = -0.33;
    this.leftArm.add(lCuff);

    const lFist = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 8), this.matArmorDark);
    lFist.position.set(0, -0.56, -0.02);
    this.leftArm.add(lFist);

    this.bladeLeft = buildAshBladeMesh(0.95);
    this.bladeLeft.position.set(0, -0.52, -0.08);
    this.bladeLeft.rotation.x = -Math.PI * 0.46;
    this.bladeLeft.visible = false;
    this.leftArm.add(this.bladeLeft);

    this.spiritBow = buildSpiritBowMesh(1.0);
    this.spiritBow.position.set(-0.08, -0.42, -0.22);
    this.spiritBow.visible = false;
    this.leftArm.add(this.spiritBow);

    // Collapsible Guardian Shield on left forearm
    this.shieldGroup = new THREE.Group();
    this.shieldGroup.position.set(-0.14, -0.36, -0.04);
    this.shieldGroup.rotation.y = -Math.PI / 2;
    this.leftArm.add(this.shieldGroup);

    const shieldTex = createShieldTexture();
    const shieldDiscMat = new THREE.MeshStandardMaterial({
      map: shieldTex,
      roughness: 0.34,
      metalness: 0.74
    });
    this.shieldDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 20), shieldDiscMat);
    this.shieldDisc.rotation.x = Math.PI / 2;
    this.shieldDisc.castShadow = true;
    this.shieldGroup.add(this.shieldDisc);

    this.shieldEnergyMat = new THREE.MeshBasicMaterial({
      color: 0xffcf5c,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide
    });
    this.shieldEnergyRing = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.56, 24), this.shieldEnergyMat);
    this.shieldEnergyRing.position.z = 0.04;
    this.shieldGroup.add(this.shieldEnergyRing);

    // === 6. SCULPTED LEGS, KNEE GUARDS, GREAVES & WAR BOOTS ===
    const buildSculptedLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.175, 0.74, 0);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.1, 0.36, 10), this.matArmorDark);
      thigh.position.y = -0.17;
      thigh.castShadow = true;
      leg.add(thigh);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.098, 8, 8), this.matTrim);
      knee.scale.set(1.0, 1.0, 1.15);
      knee.position.set(0, -0.35, -0.03);
      leg.add(knee);

      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.078, 0.32, 10), this.matArmor);
      greave.position.y = -0.52;
      greave.castShadow = true;
      leg.add(greave);

      const bootFur = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.028, 6, 10), this.matFur);
      bootFur.rotation.x = Math.PI / 2;
      bootFur.position.y = -0.4;
      leg.add(bootFur);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.27), this.matLeather);
      boot.position.set(0, -0.68, -0.045);
      boot.castShadow = true;
      leg.add(boot);

      return leg;
    };

    this.leftLeg = buildSculptedLeg(-1);
    this.visual.add(this.leftLeg);
    this.rightLeg = buildSculptedLeg(1);
    this.visual.add(this.rightLeg);

    // Rage / Valkyrie floor aura ring
    const rageMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.rageRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.12, 28), rageMat);
    this.rageRing.rotation.x = -Math.PI / 2;
    this.rageRing.position.y = 0.06;
    this.rageRing.visible = false;
    this.root.add(this.rageRing);

    this.capePhase = 0;
  }

  /** Instantaneously swaps Hero Armor Skin & Crest with zero page reload! */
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

  /** Rebuilds in-hand, thrown world, and back-stowed Axe meshes to match selected Axe + Level (1..5). */
  setAxeLoadout(axeId, axeLevel = this.axeLevel) {
    const def = AXE_CATALOG[axeId] || AXE_CATALOG.leviathan;
    this.axeId = def.id;
    this.axeLevel = Math.max(1, Math.min(5, axeLevel));

    // Swap in-hand axe
    const prevHandVis = this.axeInHand.visible;
    this.rightArm.remove(this.axeInHand);
    this.axeInHand = buildAxeMesh(this.axeId, this.axeLevel, 1.0);
    this.axeInHand.position.set(0, -0.54, -0.08);
    this.axeInHand.rotation.x = -Math.PI * 0.46;
    this.axeInHand.visible = prevHandVis;
    this.axeInHand.add(this.axeGlow);
    this.rightArm.add(this.axeInHand);

    // Swap world projectile axe
    const prevWorldVis = this.worldAxe.visible;
    const prevWorldPos = this.worldAxe.position.clone();
    const prevWorldRot = this.worldAxe.rotation.clone();
    this.scene.remove(this.worldAxe);
    this.worldAxe = buildAxeMesh(this.axeId, this.axeLevel, 1.14);
    this.worldAxe.position.copy(prevWorldPos);
    this.worldAxe.rotation.copy(prevWorldRot);
    this.worldAxe.visible = prevWorldVis;
    this.scene.add(this.worldAxe);

    // Swap stowed back axe
    const prevStowedVis = this.stowedAxe.visible;
    this.torsoGroup.remove(this.stowedAxe);
    this.stowedAxe = buildAxeMesh(this.axeId, this.axeLevel, 0.86);
    this.stowedAxe.position.set(-0.18, -0.16, 0.28);
    this.stowedAxe.rotation.set(0.1, Math.PI * 0.5, 0.62);
    this.stowedAxe.visible = prevStowedVis;
    this.torsoGroup.add(this.stowedAxe);

    this.recallLineMat.color.setHex(def.colorHex);
    this._syncWeaponMeshes();
  }

  getActiveAxeDef() {
    return AXE_CATALOG[this.axeId] || AXE_CATALOG.leviathan;
  }

  get axeLevelDamageMult() {
    return (1 + (this.axeLevel - 1) * 0.18) * this.getActiveAxeDef().dmgMul;
  }

  get axeLevelStaggerMult() {
    return (1 + (this.axeLevel - 1) * 0.14) * this.getActiveAxeDef().staggerMul;
  }

  get axeThrowVelocity() {
    return 29.5 * (1 + (this.axeLevel - 1) * 0.1);
  }

  reset() {
    this.root.position.set(0, 0, 7);
    this.yaw = 0; // facing arena center (toward -Z)
    this.root.rotation.y = this.yaw;

    this.upgrades = { sharpen: 0, armor: 0, runic: 0 };
    const vitBonus = (this.skillBonuses?.vitality || 0) * 20;
    this.maxHp = 100 + vitBonus;
    this.hp = this.maxHp;
    this._clearArrows();
    this.bowCooldown = 0;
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
    this.attackKind = null;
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

    // Dual Weapon Stance: 'axe' | 'blades'
    this.weaponStance = 'axe';

    // Axe throw / embed / recall
    this.axeState = 'held';
    this.axePos = new THREE.Vector3();
    this.axeVel = new THREE.Vector3();
    this.axeFlyTime = 0;
    this.axeHitSet = new Set();
    this.embeddedEnemy = null;
    this.embeddedLocalOffset = new THREE.Vector3(0, 1.2, 0.25);
    this.worldAxe.visible = false;
    this.recallLine.visible = false;
    this._syncWeaponMeshes();

    // Fiery Chain-Hook Grapple state (Twin Blades stance)
    this.chainGrapple = {
      active: false,
      phase: 'idle',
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

  _clearArrows() {
    for (const a of this.arrows) {
      this.scene.remove(a.mesh);
    }
    this.arrows = [];
  }

  get damageMult() {
    return (1 + 0.2 * this.upgrades.sharpen) * (1 + 0.12 * (this.skillBonuses?.mastery || 0));
  }

  get magicMult() {
    return 1 + 0.18 * (this.skillBonuses?.magic || 0);
  }

  get rageGainMult() {
    return (1 + 0.25 * this.upgrades.runic) * (1 + 0.12 * (this.skillBonuses?.vitality || 0));
  }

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

    const order = ['axe', 'blades', 'sword', 'bow'];
    const idx = order.indexOf(this.weaponStance);
    this.weaponStance = order[(idx + 1) % order.length];
    this.comboStep = 0;
    this.comboBuffered = false;
    this.heavyBuffered = false;

    if (this.weaponStance !== 'axe' && this.axeState !== 'held') {
      this.axeState = 'held';
      this.worldAxe.visible = false;
      this.recallLine.visible = false;
      this.embeddedEnemy = null;
    }

    this._syncWeaponMeshes();
    this.audio.playWeaponSwitch(this.weaponStance === 'blades');
    const axeDef = this.getActiveAxeDef();
    const fxColor =
      this.weaponStance === 'blades' ? 0xff7024 : this.weaponStance === 'sword' ? 0xffe28a : this.weaponStance === 'bow' ? 0x7df5ff : axeDef.colorHex;
    const fxKind =
      this.weaponStance === 'blades' ? 'orange' : this.weaponStance === 'sword' ? 'gold' : this.weaponStance === 'bow' ? 'electric' : axeDef.particleKind;
    const fxPos = this.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    this.vfx.spawnBurst(fxPos, 14, fxKind, 6.5, 8);
    this.vfx.spawnRing(this.root.position, { color: fxColor, startScale: 0.4, endScale: 2.6, duration: 0.26, yOffset: 1.0 });
    return this.weaponStance;
  }

  _syncWeaponMeshes() {
    const isAxe = this.weaponStance === 'axe';
    const isBlades = this.weaponStance === 'blades';
    const isSword = this.weaponStance === 'sword';
    const isBow = this.weaponStance === 'bow';

    this.axeInHand.visible = isAxe && this.axeState === 'held';
    this.bladeRight.visible = isBlades;
    this.bladeLeft.visible = isBlades;
    if (this.guardianSword) this.guardianSword.visible = isSword;
    if (this.spiritBow) this.spiritBow.visible = isBow;
    this.stowedAxe.visible = !isAxe;
    this.stowedBlades.visible = !isBlades;
  }

  fireSpiritArrow(cameraYaw, aimTargetPoint, isHeavy = false) {
    if (!this.isAlive() || this.bowCooldown > 0) return false;
    this.blocking = false;
    this.yaw = cameraYaw;
    this.bowCooldown = isHeavy ? 0.48 : 0.28;
    this._startAttack('bow_shot', 0.22, 0.22);

    const start = new THREE.Vector3(
      this.root.position.x - Math.sin(this.yaw) * 0.65,
      1.38,
      this.root.position.z - Math.cos(this.yaw) * 0.65
    );
    const dir = _toTarget.subVectors(aimTargetPoint, start);
    if (dir.lengthSq() < 0.1) dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    else dir.normalize();

    const mesh = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6),
      new THREE.MeshBasicMaterial({ color: isHeavy ? 0xffd268 : 0x7df5ff })
    );
    shaft.rotation.x = Math.PI / 2;
    mesh.add(shaft);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(dir));
    this.scene.add(mesh);

    this.arrows.push({
      mesh,
      pos: start,
      vel: dir.clone().multiplyScalar(isHeavy ? 42 : 35),
      dmg: Math.round((isHeavy ? 40 : 24) * this.damageMult * (this.rageActive ? 1.5 : 1)),
      stagger: isHeavy ? 38 : 18,
      isHeavy,
      life: 1.4
    });

    this.audio.playAxeThrow();
    this.vfx.spawnBurst(start, isHeavy ? 10 : 5, isHeavy ? 'gold' : 'electric', 4.5, 4);
    return true;
  }

  triggerRunicSlam(cameraYaw) {
    if (!this.isAlive() || this.state === 'dodge' || this.runicCooldown > 0 || this.isExecuting()) return false;

    if (this.weaponStance === 'axe' && this.axeState !== 'held') {
      this.axeState = 'held';
      this.worldAxe.visible = false;
      this.axeInHand.visible = true;
      this.recallLine.visible = false;
      this.embeddedEnemy = null;
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 10, this.getActiveAxeDef().particleKind, 6);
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

  triggerExecute(target) {
    if (!this.isAlive() || !target || this.isExecuting()) return false;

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

  triggerLightAttack(cameraYaw, aimTargetPoint = null) {
    if (!this.isAlive()) return;
    if (this.state === 'dodge' || this.chainGrapple.active) return;

    if (this.weaponStance === 'bow' && aimTargetPoint) {
      this.fireSpiritArrow(cameraYaw, aimTargetPoint, false);
      return;
    }

    if (this.state === 'attack') {
      const chainable =
        this.attackKind === 'light1' ||
        this.attackKind === 'light2' ||
        this.attackKind === 'blade1' ||
        this.attackKind === 'blade2' ||
        this.attackKind === 'blade3' ||
        this.attackKind === 'sword1' ||
        this.attackKind === 'sword2' ||
        this.attackKind === 'sword3';
      if (chainable && this.stateTimer > this.stateDuration * 0.32) {
        this.comboBuffered = true;
      }
      return;
    }

    this.blocking = false;
    this.yaw = cameraYaw;
    this.comboBuffered = false;
    const speedMul = this.rageActive ? 0.78 : 1.0;

    if (this.weaponStance === 'sword') {
      const nextStep = this.comboResetTimer > 0 ? (this.comboStep % 4) + 1 : 1;
      this.comboStep = nextStep;
      const durs = [0.23, 0.24, 0.26, 0.36];
      const hits = [0.08, 0.08, 0.09, 0.13];
      this._startAttack(`sword${nextStep}`, durs[nextStep - 1] * speedMul, hits[nextStep - 1] * speedMul);
      this.audio.playSwing(nextStep, false);
      return;
    }

    if (this.weaponStance === 'blades') {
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

  triggerHeavyAttack(cameraYaw, aimTargetPoint = null) {
    if (!this.isAlive()) return;
    if (this.state === 'dodge' || this.chainGrapple.active) return;

    if (this.weaponStance === 'bow' && aimTargetPoint) {
      this.fireSpiritArrow(cameraYaw, aimTargetPoint, true);
      return;
    }

    if (this.state === 'attack') {
      if (
        this.stateTimer > this.stateDuration * 0.45 &&
        this.attackKind !== 'heavy' &&
        this.attackKind !== 'blade_heavy' &&
        this.attackKind !== 'sword_heavy'
      ) {
        this.heavyBuffered = true;
      }
      return;
    }

    this.blocking = false;
    this.yaw = cameraYaw;
    this.comboStep = 0;
    const speedMul = this.rageActive ? 0.78 : 1.0;

    if (this.weaponStance === 'sword') {
      this._startAttack('sword_heavy', 0.46 * speedMul, 0.17 * speedMul);
      this.audio.playSwing(3, true);
      return;
    }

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
    if (this.weaponStance === 'bow') {
      this.fireSpiritArrow(cameraYaw, aimTargetPoint, true);
      return 'bow_shot';
    }
    if (this.weaponStance === 'sword') {
      this.triggerHeavyAttack(cameraYaw, aimTargetPoint);
      return 'sword_thrust';
    }

    if (this.axeState === 'held') {
      this.blocking = false;
      this.yaw = cameraYaw;
      this._startAttack('throw', 0.26, 0.08);
      this._pendingAimPoint = aimTargetPoint.clone();
      return 'throwing';
    }

    if (this.axeState === 'flying' || this.axeState === 'embedded_ground' || this.axeState === 'embedded_enemy') {
      let rippedEnemy = null;
      if (this.axeState === 'embedded_enemy' && this.embeddedEnemy && this.embeddedEnemy.isAlive()) {
        rippedEnemy = this.embeddedEnemy;
      }
      this.embeddedEnemy = null;
      this.axeState = 'returning';
      this.axeHitSet.clear();
      this.recallLine.visible = true;
      this.audio.playAxeRecall();
      this.vfx.spawnBurst(this.axePos, 10, this.getActiveAxeDef().particleKind, 5.5, 8);
      return { action: 'recalling', rippedEnemy };
    }

    return null;
  }

  _triggerChainGrapple(cameraYaw, aimTargetPoint, enemies) {
    this.blocking = false;
    this.yaw = cameraYaw;
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);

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
    this.axeVel.copy(dir).multiplyScalar(this.axeThrowVelocity);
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
    this.vfx.spawnBurst(this.axePos, 10, this.getActiveAxeDef().particleKind, 5, 14);
  }

  embedAxeInEnemy(enemy) {
    this.axeState = 'embedded_enemy';
    this.embeddedEnemy = enemy;
    this.audio.playAxeStick();
    this.vfx.spawnBurst(this.axePos, 12, this.getActiveAxeDef().particleKind, 6, 12);
  }

  receiveAttack(attackerPos, damage, isHeavyEnemyAttack, callbacks, unblockable = false) {
    if (!this.isAlive()) return 'ignored';
    if (this.invulnTimer > 0) return 'dodged';

    const toAttackerX = attackerPos.x - this.root.position.x;
    const toAttackerZ = attackerPos.z - this.root.position.z;
    const dist = Math.hypot(toAttackerX, toAttackerZ) || 1;
    const pFwdX = -Math.sin(this.yaw);
    const pFwdZ = -Math.cos(this.yaw);
    const dot = (toAttackerX / dist) * pFwdX + (toAttackerZ / dist) * pFwdZ;

    if (!unblockable && this.blocking && dot > 0.22) {
      if (this.parryWindowTimer > 0) {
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

      this.audio.playShieldBlock();
      this.addRage(6);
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

  update(dt, input, cameraYaw, enemies, callbacks) {
    const events = {
      meleeStrike: null,
      executeStrike: null,
      axeCaught: false,
      chainHooked: false
    };

    if (!this.isAlive()) {
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.46, dt * 8);
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, 0.28, dt * 8);
      return events;
    }

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.bowCooldown > 0) this.bowCooldown = Math.max(0, this.bowCooldown - dt);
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
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      if (this.attackKind === 'execute') {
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
      if (hasMove) {
        let speed = 7.4;
        if (this.rageActive) speed *= 1.35;
        if (this.blocking) speed *= 0.56;
        this.root.position.addScaledVector(_moveDir, speed * dt);

        const targetYaw = (this.blocking || input.lockOn) ? cameraYaw : Math.atan2(-_moveDir.x, -_moveDir.z);
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 14);
      } else if (this.blocking || input.lockOn) {
        this.yaw += shortestAngleDiff(this.yaw, cameraYaw) * Math.min(1, dt * 16);
      }
    }

    const boundR = this.arenaRadius || ARENA_RADIUS;
    const r = Math.hypot(this.root.position.x, this.root.position.z);
    if (r > boundR) {
      const clampScale = boundR / r;
      this.root.position.x *= clampScale;
      this.root.position.z *= clampScale;
    }
    this.root.rotation.y = this.yaw;

    events.axeCaught = this._updateWorldAxe(dt, enemies, callbacks);
    events.chainHooked = this._updateChainGrapple(dt, callbacks);
    this._updateArrows(dt, enemies, callbacks);
    this._updateRunicWave(dt, enemies, callbacks);
    this._animateCharacter(dt);

    return events;
  }

  _updateArrows(dt, enemies, callbacks) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.life -= dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      let hit = a.life <= 0;

      if (!hit) {
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          const dx = e.position.x - a.pos.x;
          const dz = e.position.z - a.pos.z;
          const hitR = e.isBoss ? 1.8 : (e.radius || 0.7) + 0.45;
          if (dx * dx + dz * dz < hitR * hitR) {
            callbacks?.onArrowHitEnemy?.(e, a);
            this.vfx.spawnBurst(a.pos, a.isHeavy ? 14 : 8, a.isHeavy ? 'gold' : 'electric', 6);
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this.scene.remove(a.mesh);
        this.arrows.splice(i, 1);
      }
    }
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

    if (this.attackKind === 'sword1' || this.attackKind === 'sword2' || this.attackKind === 'sword3' || this.attackKind === 'sword4') {
      const step = parseInt(this.attackKind.slice(5), 10) || 1;
      this.vfx.spawnSlashArc(this.root.position, this.yaw, step % 2 === 0 ? -0.22 : 0.22, step === 4 ? 0xffe28a : 0x8ef4ff, 1.2 + step * 0.08, step % 2 === 0);
      return {
        kind: this.attackKind,
        weapon: 'sword',
        dmg: Math.round((15 + step * 4) * rageDmg),
        stagger: Math.round((14 + step * 4) * rageStagger),
        range: 3.35,
        arcDot: -0.1,
        heavy: step === 4,
        hitStop: step === 4 ? 0.036 : 0.016,
        fwdX,
        fwdZ
      };
    }
    if (this.attackKind === 'sword_heavy') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.08, 0xffe28a, 1.55, false);
      this.vfx.spawnRing(this.root.position.clone().add(new THREE.Vector3(fwdX * 1.8, 0, fwdZ * 1.8)), { color: 0xffe28a, startScale: 0.4, endScale: 3.4, duration: 0.3 });
      return { kind: 'sword_heavy', weapon: 'sword', dmg: Math.round(44 * rageDmg), stagger: Math.round(48 * rageStagger), range: 4.0, arcDot: 0.05, heavy: true, hitStop: 0.048, fwdX, fwdZ };
    }

    if (this.attackKind === 'blade1') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.18, 0xff6b1f, 1.35, false);
      return { kind: 'blade1', weapon: 'blades', dmg: Math.round(15 * rageDmg), stagger: Math.round(13 * rageStagger), range: 3.85, arcDot: -0.35, heavy: false, hitStop: 0.016, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade2') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.18, 0xff9436, 1.42, true);
      return { kind: 'blade2', weapon: 'blades', dmg: Math.round(17 * rageDmg), stagger: Math.round(15 * rageStagger), range: 3.95, arcDot: -0.38, heavy: false, hitStop: 0.018, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade3') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.25, 0xff6b1f, 1.48, false);
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.25, 0xffcf5c, 1.48, true);
      return { kind: 'blade3', weapon: 'blades', dmg: Math.round(22 * rageDmg), stagger: Math.round(20 * rageStagger), range: 4.1, arcDot: -0.45, heavy: false, hitStop: 0.024, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade4') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.06, 0xffd268, 1.7, false);
      this.vfx.spawnRing(this.root.position, { color: 0xff6e1f, startScale: 0.6, endScale: 4.1, duration: 0.3, yOffset: 0.9 });
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(fwdX * 1.5, 1.0, fwdZ * 1.5)), 14, 'orange', 8);
      return { kind: 'blade4', weapon: 'blades', dmg: Math.round(32 * rageDmg), stagger: Math.round(30 * rageStagger), range: 4.35, arcDot: -0.6, heavy: false, hitStop: 0.038, fwdX, fwdZ };
    }
    if (this.attackKind === 'blade_heavy') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.9, 0.1, fwdZ * 1.9));
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.52, 0xff6218, 1.65, false);
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.52, 0xffcf5c, 1.65, true);
      this.vfx.spawnBurst(impactPos, 20, 'orange', 9, 15);
      this.vfx.spawnRing(impactPos, { color: 0xff7024, startScale: 0.5, endScale: 4.5, duration: 0.36 });
      this.audio.playHeavySlam();
      return { kind: 'blade_heavy', weapon: 'blades', dmg: Math.round(42 * rageDmg), stagger: Math.round(50 * rageStagger), range: 4.15, arcDot: -0.35, heavy: true, hitStop: 0.05, fwdX, fwdZ };
    }

    // Axe Stance attacks inherit Axe Level (+18%/lv dmg, +14%/lv stagger) & Axe Elemental visuals!
    const axeDef = this.getActiveAxeDef();
    const axeDmgMul = rageDmg * this.axeLevelDamageMult;
    const axeStagMul = rageStagger * this.axeLevelStaggerMult;
    const lvScale = 1 + (this.axeLevel - 1) * 0.08;

    if (this.attackKind === 'light1') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.25, axeDef.colorHex, 1.08 * lvScale, false);
      return { kind: 'light1', weapon: 'axe', axeId: this.axeId, dmg: Math.round(18 * axeDmgMul), stagger: Math.round(16 * axeStagMul), range: 3.15, arcDot: 0.1, heavy: false, hitStop: 0.02, fwdX, fwdZ };
    }
    if (this.attackKind === 'light2') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.2, axeDef.colorHex, 1.18 * lvScale, true);
      return { kind: 'light2', weapon: 'axe', axeId: this.axeId, dmg: Math.round(22 * axeDmgMul), stagger: Math.round(20 * axeStagMul), range: 3.25, arcDot: 0.05, heavy: false, hitStop: 0.022, fwdX, fwdZ };
    }
    if (this.attackKind === 'light3') {
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.05, 0xffd268, 1.35 * lvScale, false);
      this.vfx.spawnRing(
        this.root.position.clone().add(new THREE.Vector3(fwdX * 1.5, 0, fwdZ * 1.5)),
        { color: axeDef.colorHex, startScale: 0.4, endScale: 2.7 * lvScale, duration: 0.26 }
      );
      return { kind: 'light3', weapon: 'axe', axeId: this.axeId, dmg: Math.round(34 * axeDmgMul), stagger: Math.round(34 * axeStagMul), range: 3.55, arcDot: -0.05, heavy: false, hitStop: 0.042, fwdX, fwdZ };
    }
    if (this.attackKind === 'heavy') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.75, 0.05, fwdZ * 1.75));
      this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.48, axeDef.colorHex, 1.44 * lvScale, false);
      this.vfx.spawnBurst(impactPos, 16 + this.axeLevel * 2, axeDef.particleKind, 8.5, 16);
      this.vfx.spawnRing(impactPos, { color: axeDef.colorHex, startScale: 0.5, endScale: 4.3 * lvScale, duration: 0.36 });
      this.audio.playHeavySlam();
      return { kind: 'heavy', weapon: 'axe', axeId: this.axeId, dmg: Math.round(46 * axeDmgMul), stagger: Math.round(56 * axeStagMul), range: 3.75, arcDot: -0.1, heavy: true, hitStop: 0.055, fwdX, fwdZ };
    }
    if (this.attackKind === 'shieldbash') {
      const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.35, 1.0, fwdZ * 1.35));
      this.vfx.spawnBurst(impactPos, 12, 'gold', 7);
      this.vfx.spawnRing(this.root.position, { color: 0xffd166, startScale: 0.4, endScale: 3.1, duration: 0.28, yOffset: 0.9 });
      return { kind: 'shieldbash', weapon: 'shield', dmg: Math.round(24 * rageDmg), stagger: Math.round(48 * rageStagger), range: 2.9, arcDot: 0.15, heavy: true, hitStop: 0.045, fwdX, fwdZ };
    }
    return { kind: 'punch1', weapon: 'unarmed', dmg: Math.round(14 * rageDmg), stagger: Math.round(22 * rageStagger), range: 2.55, arcDot: 0.2, heavy: false, hitStop: 0.018, fwdX, fwdZ };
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

    const axeDef = this.getActiveAxeDef();
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 1.15, 0xffd57a, 2.1, false);
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.7, axeDef.colorHex, 1.8, true);
    this.vfx.spawnBurst(chest, 24, axeDef.particleKind, 11, 12);
    this.vfx.spawnBurst(chest, 24, 'orange', 11, 12);
    this.vfx.spawnBurst(chest, 12, 'gold', 8, 10);
    this.vfx.spawnRing(base, { color: 0xffe08a, startScale: 0.6, endScale: 6.2, duration: 0.5 });
    this.vfx.spawnRing(base, { color: axeDef.colorHex, startScale: 0.4, endScale: 4.4, duration: 0.42, yOffset: 0.8 });
    this.audio.playFinisher();
  }

  _launchRunicWave() {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const impactPos = this.root.position.clone().add(new THREE.Vector3(fwdX * 1.6, 0.06, fwdZ * 1.6));
    const axeDef = this.getActiveAxeDef();

    this.audio.playRunicSlam();
    this.vfx.spawnBurst(impactPos, 20, axeDef.particleKind, 9.5, 14);
    this.vfx.spawnBurst(impactPos, 16, 'orange', 8.5, 14);
    this.vfx.spawnRing(impactPos, { color: axeDef.colorHex, startScale: 0.5, endScale: 4.8, duration: 0.4 });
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

    callbacks?.onRunicWaveMove?.(this.runicWave.pos);

    if (Math.random() < 0.7) {
      this.vfx.spawnBurst(
        this.runicWave.pos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        2,
        Math.random() < 0.5 ? this.getActiveAxeDef().particleKind : 'orange',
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
    const axeDef = this.getActiveAxeDef();
    const trailRate = 0.55 + this.axeLevel * 0.08;

    if (this.axeState === 'flying') {
      this.axeFlyTime += dt;
      this.axePos.addScaledVector(this.axeVel, dt);
      if (this.axeFlyTime > 0.35) {
        this.axeVel.y -= 5.2 * dt;
      }

      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x -= 26 * dt;

      if (Math.random() < trailRate) {
        this.vfx.spawnBurst(this.axePos, this.axeLevel >= 4 ? 2 : 1, axeDef.particleKind, 2.0, 3);
      }

      callbacks?.onAxeMove?.(this.axePos);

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
        this.axeState = 'held';
        this.worldAxe.visible = false;
        this._syncWeaponMeshes();
        this.recallLine.visible = false;
        this.audio.playAxeCatch();
        this.vfx.spawnBurst(handTarget, 14, axeDef.particleKind, 6.5, 8);
        this.vfx.spawnRing(this.root.position, { color: axeDef.colorHex, startScale: 0.3, endScale: 2.2, duration: 0.24, yOffset: 1.0 });
        this.addRage(8);
        return true;
      }

      toHand.normalize();
      const returnSpeed = Math.min(46, 24 + (1 / Math.max(0.15, dist)) * 14);
      this.axePos.addScaledVector(toHand, returnSpeed * dt);
      this.worldAxe.position.copy(this.axePos);
      this.worldAxe.rotation.x += 30 * dt;

      const linePos = this.recallLine.geometry.attributes.position.array;
      linePos[0] = this.axePos.x;
      linePos[1] = this.axePos.y;
      linePos[2] = this.axePos.z;
      linePos[3] = handTarget.x;
      linePos[4] = handTarget.y;
      linePos[5] = handTarget.z;
      this.recallLine.geometry.attributes.position.needsUpdate = true;

      if (Math.random() < trailRate) {
        this.vfx.spawnBurst(this.axePos, 1, axeDef.particleKind, 1.4, 2);
      }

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

  _animateCape(dt) {
    const isAction = this.state === 'attack' || this.state === 'dodge';
    const windSpeed = this.state === 'dodge' ? 16 : this.isMoving ? 10.5 : isAction ? 13 : 3.2;
    this.capePhase += dt * windSpeed;

    const billowBase = this.state === 'dodge' ? 0.62 : this.isMoving ? 0.42 : isAction ? 0.34 : 0.09;
    const waveAmp = this.state === 'dodge' ? 0.16 : this.isMoving ? 0.11 : isAction ? 0.12 : 0.04;

    const posAttr = this.capeGeo.attributes.position;
    const arr = posAttr.array;
    const base = this.capeBasePos;

    for (let i = 0; i < posAttr.count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1]; // 0 at shoulders down to -1.18 at hem
      const t = Math.min(1, Math.max(0, -by / 1.18)); // 0 at top -> 1 at bottom hem
      const t2 = t * t;

      // Cloth billow backward (+Z) + rippling horizontal & vertical cloth waves
      const wave1 = Math.sin(this.capePhase - t * 5.2 + bx * 3.0) * waveAmp * t2;
      const wave2 = Math.cos(this.capePhase * 0.7 - t * 3.6) * (waveAmp * 0.45) * t;
      arr[ix] = bx * (1 + t * 0.22) + wave2 * 0.45;
      arr[ix + 1] = by * (1 - billowBase * 0.16 * t);
      arr[ix + 2] = base[ix + 2] + billowBase * t2 * 1.15 + wave1;
    }
    posAttr.needsUpdate = true;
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

    let torsoRotX = 0;
    let torsoRotY = 0;
    let torsoYOffset = 1.06;
    let rArmX = 0.25;
    let rArmZ = -0.14;
    let lArmX = 0.25;
    let lArmY = 0;
    let lArmZ = 0.15;
    let visualTiltZ = 0;

    if (this.state === 'dodge') {
      torsoRotX = -0.4;
      torsoYOffset = 0.96;
      visualTiltZ = 0.18;
      rArmX = -0.55;
      lArmX = 0.65;
    } else if (this.state === 'hurt') {
      torsoRotX = 0.34;
      rArmX = -0.3;
    } else if (this.state === 'attack') {
      const p = Math.min(1, this.stateTimer / this.stateDuration);
      if (this.attackKind === 'light1' || this.attackKind === 'blade1' || this.attackKind === 'sword1' || this.attackKind === 'sword3') {
        torsoRotY = THREE.MathUtils.lerp(-0.65, 0.75, p);
        rArmX = THREE.MathUtils.lerp(1.5, -0.45, p);
        rArmZ = THREE.MathUtils.lerp(0.95, -0.85, p);
        if (this.attackKind === 'blade1') lArmX = -0.35;
      } else if (this.attackKind === 'light2' || this.attackKind === 'blade2' || this.attackKind === 'sword2' || this.attackKind === 'sword4') {
        torsoRotY = THREE.MathUtils.lerp(0.8, -0.8, p);
        if (this.attackKind === 'blade2') {
          lArmX = THREE.MathUtils.lerp(1.55, -0.4, p);
          lArmZ = THREE.MathUtils.lerp(-0.95, 0.85, p);
          rArmX = -0.25;
        } else {
          rArmX = THREE.MathUtils.lerp(0.7, 1.25, Math.sin(p * Math.PI));
          rArmZ = THREE.MathUtils.lerp(-1.0, 1.0, p);
        }
      } else if (this.attackKind === 'sword_heavy') {
        torsoRotX = -0.25;
        rArmX = 1.65;
        rArmZ = 0;
      } else if (this.attackKind === 'bow_shot') {
        torsoRotY = 0.52;
        lArmX = 1.5;
        rArmX = 1.25;
        rArmZ = -0.4;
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
      torsoRotX = -0.18;
      torsoYOffset = 1.04 + Math.abs(Math.sin(this.walkPhase)) * 0.04;
      rArmX = Math.sin(this.walkPhase) * 0.46 + 0.18;
      lArmX = -Math.sin(this.walkPhase) * 0.38 + 0.18;
    } else {
      // Natural heroic breathing combat posture
      this.walkPhase += dt * 2.4;
      torsoYOffset = 1.06 + Math.sin(this.walkPhase) * 0.018;
      torsoRotY = -0.1;
      rArmX = 0.24 + Math.sin(this.walkPhase) * 0.04;
      lArmX = 0.22 - Math.sin(this.walkPhase) * 0.04;
    }

    this.torsoGroup.position.y = THREE.MathUtils.lerp(this.torsoGroup.position.y, torsoYOffset, lerpRate);
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, torsoRotX, lerpRate);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoRotY, lerpRate);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, lerpRate);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, lerpRate);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, lerpRate);
    this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, lArmY, lerpRate);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lArmZ, lerpRate);
    this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, visualTiltZ, lerpRate);

    const legSwing = this.isMoving ? Math.sin(this.walkPhase) * 0.65 : 0;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, legSwing, lerpRate);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -legSwing, lerpRate);

    // Dynamic Multi-Segment Flowing Cape Animation
    this._animateCape(dt);

    // Glowing axe aura (finisher windup / rage / high-level axe shimmer)
    const executing = this.state === 'attack' && this.attackKind === 'execute';
    const axeDef = this.getActiveAxeDef();
    const lvAura = this.axeLevel >= 4 ? 0.22 + (this.axeLevel - 4) * 0.14 : 0;
    const glowTarget = executing ? 0.95 : this.rageActive ? 0.55 : lvAura;
    this.axeGlowLevel += (glowTarget - this.axeGlowLevel) * Math.min(1, dt * 14);
    this.axeGlowMat.opacity = this.axeGlowLevel;
    this.axeGlowMat.color.setHex(executing ? 0xbff6ff : this.rageActive ? 0xffb347 : axeDef.colorHex);
    this.axeGlow.scale.setScalar(executing ? 2.6 : 1.35 + this.axeLevel * 0.12);
    this.axeGlow.visible = this.axeGlowLevel > 0.03;
  }
}
