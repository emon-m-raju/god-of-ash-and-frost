import * as THREE from 'three';
import { ShadowPantherCompanion } from './companion.js';
import {
  getSkinMaps,
  getMetalMaps,
  getLeatherMaps,
  getFabricMaps,
  getFurMaps,
  getEyeTexture
} from './textures.js';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _pTmp = new THREE.Vector3();
const _pTmp2 = new THREE.Vector3();
const _pTmp3 = new THREE.Vector3();
const _pContactGeo = new THREE.CircleGeometry(0.68, 10);
_pContactGeo.rotateX(-Math.PI / 2);
const _pContactMat = new THREE.MeshBasicMaterial({
  color: 0x09120e,
  transparent: true,
  opacity: 0.42,
  depthWrite: false
});

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function makeLatheGeometry(points, segments = 16, scaleX = 1, scaleZ = 1) {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (scaleX !== 1 || scaleZ !== 1) geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

function makeSculptedSkullGeometry(segsW = 14, segsH = 10) {
  const geo = new THREE.SphereGeometry(0.148, segsW, segsH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Narrow jawline & elongate face naturally downward
    if (y < 0) {
      const jawT = Math.min(1, -y / 0.148);
      x *= 1 - jawT * 0.28;
      y *= 1.14;
      if (z < 0) z *= 1 + jawT * 0.12; // subtle chin forward
    } else {
      y *= 1.06;
    }
    // Subtle cheekbone & temple contouring
    if (z < -0.02 && y > -0.04 && y < 0.04) {
      x *= 1.04;
    }
    // Slight eye-socket brow recession
    if (z < -0.09 && y > -0.01 && y < 0.045 && Math.abs(x) > 0.022 && Math.abs(x) < 0.085) {
      z += 0.014;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export const HERO_SKINS = {
  spartan: {
    id: 'spartan',
    name: 'Runic Huntress',
    skin: 0x8d583a,
    hair: 0x1e1512,
    tunic: 0x4b5d33,
    leather: 0x5c3822,
    boot: 0x4a2c1a,
    bootStrap: 0x2e1a0f,
    pants: 0x2b1e17,
    scarf: 0xb81d24,
    fur: 0xe2dfd7,
    silver: 0xcbd5e0,
    armbandBlue: 0x246494,
    rune: 0x28f5ff,
    eye: 0xd99b26
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie Cyan-Gold',
    skin: 0x9b6647,
    hair: 0x241914,
    tunic: 0x2f5e68,
    leather: 0x4d3424,
    boot: 0x3b2619,
    bootStrap: 0x24160e,
    pants: 0x212936,
    scarf: 0x1e60b8,
    fur: 0xedf2f7,
    silver: 0xf7cd5e,
    armbandBlue: 0x38bdf8,
    rune: 0x62f5ff,
    eye: 0x4fd1ff
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Crimson',
    skin: 0x7c4e38,
    hair: 0x120e0e,
    tunic: 0x262932,
    leather: 0x3b231b,
    boot: 0x291812,
    bootStrap: 0x170e0b,
    pants: 0x161820,
    scarf: 0xd9262e,
    fur: 0xbac2cc,
    silver: 0x9aa4b2,
    armbandBlue: 0x991b1b,
    rune: 0xff5a2a,
    eye: 0xff6b35
  }
};

/**
 * Upgraded Signature Curved Dark-Steel Cleaver / Machete:
 * - Beveled curved ExtrudeGeometry dark-steel blade with spine notch near tip
 * - Brushed metal PBR normal & roughness maps + honed bright steel cutting edge
 * - Turquoise leather criss-cross wrapped grip, crimson guard/pommel ring & flowing cloth tassel
 */
function buildRunicCleaverMesh() {
  const g = new THREE.Group();
  const metalMaps = getMetalMaps();
  const leatherMaps = getLeatherMaps();
  const fabricMaps = getFabricMaps();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x252d38,
    map: metalMaps.map,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.022,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.25,
    metalness: 0.88
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xd0dce8,
    map: metalMaps.map,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.16,
    metalness: 0.94
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x1fd8e4,
    map: leatherMaps.map,
    bumpMap: leatherMaps.bumpMap,
    bumpScale: 0.025,
    roughness: 0.54,
    metalness: 0.12
  });
  const wrapMat = new THREE.MeshStandardMaterial({ color: 0x105d66, roughness: 0.65 });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc41e26,
    map: metalMaps.map,
    roughness: 0.34,
    metalness: 0.42
  });
  const tasselMat = new THREE.MeshStandardMaterial({
    color: 0xd61f2c,
    map: fabricMaps.map,
    bumpMap: fabricMaps.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
    side: THREE.DoubleSide
  });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x28f5ff });

  // Sculpted wrapped grip
  const grip = new THREE.Mesh(
    makeLatheGeometry([[0.025, -0.1], [0.032, 0.02], [0.028, 0.16]], 8),
    gripMat
  );
  g.add(grip);

  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 5, 8), wrapMat);
    band.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.32 : -0.32);
    band.position.y = -0.06 + i * 0.056;
    g.add(band);
  }

  // Beveled crimson guard & metallic pommel ring
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.048, 0.195), redMat);
  guard.position.set(0, 0.18, -0.015);
  g.add(guard);

  const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 10), redMat);
  pommelRing.position.set(0, -0.12, 0);
  g.add(pommelRing);

  // Flowing subdivided crimson cloth tassel
  const tassel = new THREE.Group();
  tassel.position.set(0, -0.145, 0.01);
  const tasselGeoA = new THREE.PlaneGeometry(0.048, 0.28, 2, 6);
  tasselGeoA.translate(0, -0.14, 0);
  const ribbonA = new THREE.Mesh(tasselGeoA, tasselMat);
  const ribbonB = new THREE.Mesh(tasselGeoA, tasselMat);
  ribbonB.scale.set(0.75, 0.84, 1);
  ribbonB.position.set(0.014, 0, 0.012);
  ribbonB.rotation.z = -0.15;
  tassel.add(ribbonA, ribbonB);
  g.add(tassel);

  // Curved Extruded Dark-Steel Cleaver Blade (Shape in X-Y rotated so spine is +Z, sharp belly is -Z!)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.03, 0.19);
  bladeShape.lineTo(-0.11, 0.2);
  bladeShape.quadraticCurveTo(-0.17, 0.56, -0.26, 0.98);
  bladeShape.quadraticCurveTo(-0.27, 1.12, -0.18, 1.19);
  // Distinct curved notch near the tip on the spine
  bladeShape.lineTo(-0.07, 1.07);
  bladeShape.lineTo(-0.11, 1.02);
  bladeShape.lineTo(-0.04, 0.96);
  bladeShape.quadraticCurveTo(0.04, 0.62, 0.03, 0.19);

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 7
  });
  bladeGeo.translate(0, 0, -0.011);
  bladeGeo.rotateY(Math.PI / 2); // Maps shape X -> -Z, depth Z -> X
  bladeGeo.computeVertexNormals();

  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.castShadow = true;
  g.add(blade);

  // Honed bright silver-steel curved cutting edge
  const edgePts = [
    new THREE.Vector3(0, 0.2, -0.112),
    new THREE.Vector3(0, 0.58, -0.178),
    new THREE.Vector3(0, 0.98, -0.262),
    new THREE.Vector3(0, 1.18, -0.182)
  ];
  const edgeCurve = new THREE.CatmullRomCurve3(edgePts);
  const edgeMesh = new THREE.Mesh(new THREE.TubeGeometry(edgeCurve, 10, 0.012, 5, false), edgeMat);
  g.add(edgeMesh);

  // Glowing cyan runic fuller inlay
  const runePts = [
    new THREE.Vector3(0, 0.28, -0.015),
    new THREE.Vector3(0, 0.58, -0.048),
    new THREE.Vector3(0, 0.86, -0.092)
  ];
  const runeCurve = new THREE.CatmullRomCurve3(runePts);
  const runeStrip = new THREE.Mesh(new THREE.TubeGeometry(runeCurve, 8, 0.014, 5, false), runeMat);
  g.add(runeStrip);

  return { group: g, tassel, bladeGeo, runeMat };
}

function buildWristCrossbowMesh() {
  const g = new THREE.Group();
  const metalMaps = getMetalMaps();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x262d3a,
    map: metalMaps.map,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.32,
    metalness: 0.82
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xd2dce6,
    map: metalMaps.map,
    roughness: 0.25,
    metalness: 0.9
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x28f5ff });

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.44), bodyMat);
  stock.position.set(0, 0, -0.16);
  g.add(stock);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.4), glowMat);
  rail.position.set(0, 0.048, -0.2);
  g.add(rail);

  for (const side of [-1, 1]) {
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.048), silverMat);
    limb.position.set(side * 0.13, 0.02, -0.32);
    limb.rotation.y = side * -0.35;
    g.add(limb);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), glowMat);
    tip.position.set(side * 0.24, 0.02, -0.28);
    g.add(tip);
  }
  return g;
}

function buildAxeMesh(scale = 1) {
  const axe = new THREE.Group();
  axe.scale.setScalar(scale);
  const metalMaps = getMetalMaps();
  const leatherMaps = getLeatherMaps();
  const haftMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c24,
    map: leatherMaps.map,
    bumpMap: leatherMaps.bumpMap,
    bumpScale: 0.02,
    roughness: 0.72
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x8d9cb0,
    map: metalMaps.map,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.02,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.26,
    metalness: 0.88
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe0b04e, map: metalMaps.map, roughness: 0.28, metalness: 0.9 });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x6ceeff });

  const haft = new THREE.Mesh(
    makeLatheGeometry([[0.042, -0.18], [0.034, 0.48], [0.046, 1.12]], 10),
    haftMat
  );
  haft.castShadow = true;
  axe.add(haft);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), goldMat);
  collar.position.y = 1.02;
  axe.add(collar);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.46, 0.44), metalMat);
  blade.position.set(0, 1.04, -0.22);
  blade.rotation.x = 0.14;
  blade.castShadow = true;
  axe.add(blade);

  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.54, 0.095), runeMat);
  edge.position.set(0, 1.04, -0.44);
  edge.rotation.x = 0.14;
  axe.add(edge);

  return axe;
}

function buildAshBladeMesh(scale = 1) {
  const b = new THREE.Group();
  b.scale.setScalar(scale);
  const metalMaps = getMetalMaps();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d36,
    map: metalMaps.map,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.28,
    metalness: 0.86
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a448, map: metalMaps.map, roughness: 0.28, metalness: 0.88 });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6e1f });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.3, 10), goldMat);
  grip.position.y = 0.08;
  b.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), goldMat);
  guard.position.y = 0.24;
  b.add(guard);

  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.78, 0.22), darkMat);
  fuller.position.set(0, 0.66, -0.06);
  fuller.castShadow = true;
  b.add(fuller);

  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.82, 0.065), fireMat);
  edge.position.set(0, 0.68, -0.18);
  b.add(edge);

  return b;
}

export class Player {
  constructor(scene, vfx, audio, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.audio = audio;
    this.isMobile = Boolean(isMobile);

    this.root = new THREE.Group();
    scene.add(this.root);

    this.contactShadow = new THREE.Mesh(_pContactGeo, _pContactMat);
    this.contactShadow.position.y = 0.03;
    this.contactShadow.visible = this.isMobile;
    this.root.add(this.contactShadow);

    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this.skinId = 'spartan';
    this._buildWarriorModel();
    this.companion = new ShadowPantherCompanion(scene, vfx, audio, this.isMobile);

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

    const grappleGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.grappleLine = new THREE.Line(
      grappleGeo,
      new THREE.LineBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.92 })
    );
    this.grappleLine.visible = false;
    scene.add(this.grappleLine);

    // Fixed Object Pool for Crossbow Bolts (20 slots - zero per-shot mesh creation!)
    this.bolts = [];
    this.boltPool = [];
    const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.95, 5);
    boltGeo.rotateX(Math.PI / 2);
    this.boltMats = {
      default: new THREE.MeshBasicMaterial({ color: 0x28f5ff }),
      storm: new THREE.MeshBasicMaterial({ color: 0x8cf4ff }),
      frost: new THREE.MeshBasicMaterial({ color: 0x3ee8ff }),
      lightning: new THREE.MeshBasicMaterial({ color: 0xa882ff }),
      vampiric: new THREE.MeshBasicMaterial({ color: 0xff3658 })
    };
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(boltGeo, this.boltMats.default);
      mesh.visible = false;
      scene.add(mesh);
      this.boltPool.push({
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        dmg: 0,
        isCrit: false,
        isStormArc: false,
        target: null,
        life: 0,
        active: false
      });
    }

    // Fixed Object Pool for Solar Inferno Fire Waves (6 slots)
    this.fireWaves = [];
    this.fireWavePool = [];
    const waveOuterGeo = new THREE.TorusGeometry(1.15, 0.14, 5, 10, Math.PI * 0.82);
    waveOuterGeo.rotateX(Math.PI / 2);
    waveOuterGeo.rotateZ(-Math.PI * 0.91);
    const waveCoreGeo = new THREE.TorusGeometry(1.05, 0.07, 4, 9, Math.PI * 0.72);
    waveCoreGeo.rotateX(Math.PI / 2);
    waveCoreGeo.rotateZ(-Math.PI * 0.86);
    const waveOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7722, transparent: true, opacity: 0.92 });
    const waveCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(waveOuterGeo, waveOuterMat), new THREE.Mesh(waveCoreGeo, waveCoreMat));
      grp.visible = false;
      scene.add(grp);
      this.fireWavePool.push({
        mesh: grp,
        pos: grp.position,
        vel: new THREE.Vector3(),
        dmg: 0,
        life: 0,
        hitSet: new Set(),
        active: false
      });
    }

    this.armory = { damageLevel: 0, vitalityLevel: 0, pounceLevel: 0, critLevel: 0 };
    this.reset();
  }

  _buildWarriorModel() {
    const s = HERO_SKINS[this.skinId];
    const skinMaps = getSkinMaps();
    const metalMaps = getMetalMaps();
    const leatherMaps = getLeatherMaps();
    const fabricMaps = getFabricMaps();
    const furMaps = getFurMaps();

    this.matSkin = new THREE.MeshStandardMaterial({
      color: s.skin,
      map: skinMaps.map,
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.014,
      roughnessMap: skinMaps.roughnessMap,
      roughness: 0.52,
      metalness: 0.04
    });
    this.matHair = new THREE.MeshStandardMaterial({
      color: s.hair,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.028,
      roughness: 0.56,
      metalness: 0.08
    });
    this.matTunic = new THREE.MeshStandardMaterial({
      color: s.tunic,
      map: fabricMaps.map,
      bumpMap: fabricMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.84,
      metalness: 0.03,
      side: THREE.DoubleSide
    });
    this.matLeather = new THREE.MeshStandardMaterial({
      color: s.leather,
      map: leatherMaps.map,
      bumpMap: leatherMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: leatherMaps.roughnessMap,
      roughness: 0.64,
      metalness: 0.06
    });
    this.matBoot = new THREE.MeshStandardMaterial({
      color: s.boot,
      map: leatherMaps.map,
      bumpMap: leatherMaps.bumpMap,
      bumpScale: 0.026,
      roughnessMap: leatherMaps.roughnessMap,
      roughness: 0.62,
      metalness: 0.06
    });
    this.matBootStrap = new THREE.MeshStandardMaterial({
      color: s.bootStrap,
      map: leatherMaps.map,
      roughness: 0.72
    });
    this.matPants = new THREE.MeshStandardMaterial({
      color: s.pants,
      map: fabricMaps.map,
      bumpMap: fabricMaps.bumpMap,
      bumpScale: 0.018,
      roughness: 0.85
    });
    this.matScarf = new THREE.MeshStandardMaterial({
      color: s.scarf,
      map: fabricMaps.map,
      bumpMap: fabricMaps.bumpMap,
      bumpScale: 0.022,
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    this.matFur = new THREE.MeshStandardMaterial({
      color: s.fur,
      map: furMaps.map,
      bumpMap: furMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.92
    });
    this.matSilver = new THREE.MeshStandardMaterial({
      color: s.silver,
      map: metalMaps.map,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: metalMaps.roughnessMap,
      roughness: 0.24,
      metalness: 0.9
    });
    this.matArmbandBlue = new THREE.MeshStandardMaterial({
      color: s.armbandBlue,
      map: fabricMaps.map,
      roughness: 0.78
    });
    this.matRune = new THREE.MeshBasicMaterial({ color: s.rune });
    this.matEyeIris = new THREE.MeshStandardMaterial({
      map: getEyeTexture(s.eye),
      roughness: 0.22,
      metalness: 0.05
    });
    this.matCornea = this.isMobile
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.04,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          transparent: true,
          opacity: 0.2
        });
    const matLash = new THREE.MeshStandardMaterial({ color: 0x160f0c, roughness: 0.7 });
    const matLip = new THREE.MeshStandardMaterial({ color: 0x6b382c, roughness: 0.48 });

    // 1. Seamless Athletic Female Torso (Continuous LatheGeometry from hips -> waist -> chest -> shoulders -> neck!)
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 1.06;
    this.visual.add(this.torsoGroup);

    const tunicGeo = makeLatheGeometry([
      [0.215, -0.34],
      [0.195, -0.22],
      [0.172, -0.1],
      [0.22, 0.08],
      [0.242, 0.22],
      [0.22, 0.31],
      [0.12, 0.36]
    ], 12, 1.06, 0.74);
    const tunic = new THREE.Mesh(tunicGeo, this.matTunic);
    tunic.castShadow = !this.isMobile;
    this.torsoGroup.add(tunic);

    // Subtle anatomical upper chest contour & trapezius blend into neck
    const bust = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), this.matTunic);
    bust.scale.set(1.24, 0.68, 0.72);
    bust.position.set(0, 0.14, -0.075);
    this.torsoGroup.add(bust);

    const neckCollarSkin = new THREE.Mesh(
      makeLatheGeometry([
        [0.135, 0.31],
        [0.085, 0.38],
        [0.068, 0.48],
        [0.072, 0.56]
      ], 10, 1.02, 0.92),
      this.matSkin
    );
    neckCollarSkin.castShadow = !this.isMobile;
    this.torsoGroup.add(neckCollarSkin);

    // Crossed curved stitched leather chest straps + silver studs
    for (const side of [-1, 1]) {
      const strapPts = [
        new THREE.Vector3(side * 0.21, 0.28, 0.08),
        new THREE.Vector3(side * 0.12, 0.16, -0.155),
        new THREE.Vector3(0, 0.0, -0.175),
        new THREE.Vector3(-side * 0.16, -0.18, -0.15),
        new THREE.Vector3(-side * 0.2, -0.24, 0.08)
      ];
      const strapMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strapPts), 10, 0.028, 6, false),
        this.matLeather
      );
      strapMesh.scale.set(1, 1, 0.78);
      this.torsoGroup.add(strapMesh);

      const silverClasp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8), this.matSilver);
      silverClasp.rotation.x = Math.PI / 2;
      silverClasp.position.set(side * 0.13, 0.22, -0.145);
      this.torsoGroup.add(silverClasp);
    }

    // Crimson cloth waist sash + sculpted metallic silver buckle + cyan gem
    const beltGeo = makeLatheGeometry([
      [0.218, -0.34],
      [0.208, -0.27],
      [0.204, -0.22]
    ], 12, 1.07, 0.77);
    const belt = new THREE.Mesh(beltGeo, this.matScarf);
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.095, 0.044), this.matSilver);
    buckle.position.set(0, -0.28, -0.165);
    this.torsoGroup.add(buckle);

    const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), this.matRune);
    buckleGem.scale.set(1, 1.2, 0.5);
    buckleGem.position.set(0, -0.28, -0.188);
    this.torsoGroup.add(buckleGem);

    // Tapered front brown leather waist-tasset inlaid with cyan runic plate
    const tassetShape = new THREE.Shape();
    tassetShape.moveTo(-0.105, 0);
    tassetShape.lineTo(0.105, 0);
    tassetShape.lineTo(0.072, -0.32);
    tassetShape.lineTo(0, -0.36);
    tassetShape.lineTo(-0.072, -0.32);
    tassetShape.closePath();
    const tassetGeo = new THREE.ExtrudeGeometry(tassetShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2
    });
    const frontTasset = new THREE.Mesh(tassetGeo, this.matLeather);
    frontTasset.position.set(0, -0.33, -0.165);
    frontTasset.rotation.x = -0.1;
    frontTasset.castShadow = true;
    this.torsoGroup.add(frontTasset);

    const tassetRim = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.2, 0.02), this.matSilver);
    tassetRim.position.set(0, -0.49, -0.16);
    tassetRim.rotation.x = -0.1;
    this.torsoGroup.add(tassetRim);

    const tassetRune = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.15, 0.018), this.matRune);
    tassetRune.position.set(0, -0.49, -0.17);
    tassetRune.rotation.x = -0.1;
    this.torsoGroup.add(tassetRune);

    // Split Flowing Olive-Green Warrior Coat-Tails (Subdivided curved fabric!)
    const makeCoatTail = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.145, -0.31, 0.1);
      const clothGeo = new THREE.PlaneGeometry(0.24, 0.56, 4, 8);
      clothGeo.translate(0, -0.28, 0);
      const pos = clothGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const t = Math.min(1, -py / 0.56);
        pos.setX(i, px * (1 + t * 0.28));
        pos.setZ(i, Math.sin(px * 12) * 0.018 * t + t * t * 0.09);
      }
      clothGeo.computeVertexNormals();
      const tail = new THREE.Mesh(clothGeo, this.matTunic);
      tail.rotation.set(0.12, side * -0.24, side * -0.06);
      tail.castShadow = true;
      pivot.add(tail);
      this.torsoGroup.add(pivot);
      return pivot;
    };
    this.coatTailL = makeCoatTail(-1);
    this.coatTailR = makeCoatTail(1);

    // Draped, Folded Crimson Cloth Neck Scarf with realistic fabric creases
    const scarfGeo = new THREE.TorusGeometry(0.142, 0.048, 8, 14);
    const sPos = scarfGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const y = sPos.getY(i);
      const z = sPos.getZ(i);
      const crease = Math.sin(Math.atan2(y, x) * 7) * 0.008;
      sPos.setXYZ(i, x * (1 + crease), y * (1 + crease), z + Math.sin(x * 18) * 0.009);
    }
    scarfGeo.computeVertexNormals();
    const scarfWrap = new THREE.Mesh(scarfGeo, this.matScarf);
    scarfWrap.rotation.x = Math.PI / 2;
    scarfWrap.position.set(0, 0.365, -0.01);
    this.torsoGroup.add(scarfWrap);

    const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), this.matScarf);
    scarfKnot.scale.set(1.15, 0.9, 1.0);
    scarfKnot.position.set(-0.145, 0.355, 0.045);
    this.torsoGroup.add(scarfKnot);

    this.scarfTail = new THREE.Group();
    this.scarfTail.position.set(-0.155, 0.34, 0.075);
    const sTailGeo = new THREE.PlaneGeometry(0.1, 0.44, 2, 5);
    sTailGeo.translate(0, -0.22, 0);
    const stPos = sTailGeo.attributes.position;
    for (let i = 0; i < stPos.count; i++) {
      const py = stPos.getY(i);
      const t = Math.min(1, -py / 0.44);
      stPos.setX(i, stPos.getX(i) * (1 - t * 0.2));
      stPos.setZ(i, Math.sin(t * 7) * 0.02 + t * 0.08);
    }
    sTailGeo.computeVertexNormals();
    const sTail1 = new THREE.Mesh(sTailGeo, this.matScarf);
    sTail1.rotation.set(0.22, 0.25, -0.16);
    const sTail2 = new THREE.Mesh(sTailGeo, this.matScarf);
    sTail2.scale.set(0.8, 0.76, 1);
    sTail2.rotation.set(0.18, -0.1, -0.32);
    this.scarfTail.add(sTail1, sTail2);
    this.torsoGroup.add(this.scarfTail);

    // Fur-Trimmed Stitched Brown Leather Pauldrons + Glowing Cyan Runic Plates
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Group();
      pauldron.position.set(side * 0.32, 0.26, 0);
      pauldron.rotation.z = side * -0.42;

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        this.matLeather
      );
      cap.scale.set(1.08, 0.88, 1.12);
      cap.castShadow = !this.isMobile;
      pauldron.add(cap);

      // Multi-layered soft fur collar trim
      for (let f = -2; f <= 2; f++) {
        const furTuft = new THREE.Mesh(new THREE.SphereGeometry(0.056 - Math.abs(f) * 0.005, 7, 5), this.matFur);
        furTuft.scale.set(1.25, 0.68, 1.35);
        furTuft.position.set(side * -0.02, 0.135, f * 0.055);
        pauldron.add(furTuft);
      }

      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.092, 0.132), this.matSilver);
      bezel.position.set(side * 0.155, 0.025, 0);
      pauldron.add(bezel);

      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.062, 0.098), this.matRune);
      rune.position.set(side * 0.168, 0.025, 0);
      pauldron.add(rune);

      this.torsoGroup.add(pauldron);
    }

    // 2. Sculpted Realistic Female Head, Facial Features, Multi-Layered Eyes & Layered Wavy Hair
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.57, -0.02);
    this.torsoGroup.add(this.headGroup);

    const cranium = new THREE.Mesh(makeSculptedSkullGeometry(this.isMobile ? 12 : 16, this.isMobile ? 10 : 12), this.matSkin);
    cranium.castShadow = !this.isMobile;
    this.headGroup.add(cranium);

    // Sculpted nose bridge & tip
    const noseBridge = new THREE.Mesh(
      makeLatheGeometry([[0.018, -0.028], [0.013, 0.0], [0.01, 0.032]], 8, 0.85, 1.2),
      this.matSkin
    );
    noseBridge.position.set(0, -0.002, -0.145);
    noseBridge.rotation.x = -0.22;
    this.headGroup.add(noseBridge);

    // Sculpted lips
    const upperLip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), matLip);
    upperLip.scale.set(1.45, 0.36, 0.65);
    upperLip.position.set(0, -0.068, -0.138);
    const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), matLip);
    lowerLip.scale.set(1.28, 0.38, 0.65);
    lowerLip.position.set(0, -0.08, -0.135);
    this.headGroup.add(upperLip, lowerLip);

    // Ears & Multi-Layered Eyes (Sclera+Iris+Pupil + Glossy Cornea Dome)
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), this.matSkin);
      ear.scale.set(0.45, 1.35, 0.8);
      ear.position.set(side * 0.138, -0.01, 0.01);
      ear.rotation.y = side * 0.28;
      this.headGroup.add(ear);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.011, 0.018), this.matHair);
      brow.position.set(side * 0.048, 0.044, -0.132);
      brow.rotation.set(0, side * 0.18, side * -0.16);
      this.headGroup.add(brow);

      const lash = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.007, 0.015), matLash);
      lash.position.set(side * 0.048, 0.029, -0.132);
      this.headGroup.add(lash);

      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), this.matEyeIris);
      eyeBall.position.set(side * 0.048, 0.019, -0.125);
      // Orient textured iris (+Y / front UV) cleanly forward toward -Z
      eyeBall.rotation.y = -Math.PI / 2;
      this.headGroup.add(eyeBall);

      const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.0215, 8, 6), this.matCornea);
      cornea.position.copy(eyeBall.position);
      this.headGroup.add(cornea);
    }

    // Natural layered wavy/curly dark hair strands sculpted around crown, temples & swept to the side
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), this.matHair);
    hairCap.position.set(0.01, 0.022, 0.012);
    hairCap.rotation.x = 0.22;
    this.headGroup.add(hairCap);

    const strandPaths = [
      [[0.0, 0.16, -0.03], [0.06, 0.17, -0.07], [0.12, 0.11, -0.11], [0.15, 0.03, -0.09]],
      [[-0.03, 0.16, -0.02], [0.04, 0.16, -0.09], [0.1, 0.09, -0.125]],
      [[-0.05, 0.15, 0.0], [-0.11, 0.11, -0.06], [-0.145, 0.04, -0.04]],
      [[0.04, 0.15, 0.04], [0.11, 0.1, 0.06], [0.135, 0.01, 0.08]],
      [[-0.04, 0.15, 0.04], [-0.11, 0.1, 0.07], [-0.13, 0.01, 0.08]],
      [[0.0, 0.14, 0.08], [0.02, 0.06, 0.145], [0.04, -0.03, 0.135]],
      [[0.06, 0.13, 0.06], [0.09, 0.05, 0.13], [0.08, -0.03, 0.12]],
      [[-0.06, 0.13, 0.06], [-0.09, 0.04, 0.13], [-0.07, -0.03, 0.12]]
    ];
    for (const pts of strandPaths) {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.032, 5, false), this.matHair);
      lock.castShadow = !this.isMobile;
      this.headGroup.add(lock);
    }
    const curlNodes = [
      [0.09, 0.14, -0.06, 0.048], [0.13, 0.07, -0.07, 0.042], [0.04, 0.16, -0.08, 0.045],
      [-0.1, 0.11, -0.04, 0.042], [0.0, 0.09, 0.13, 0.055], [0.08, 0.04, 0.12, 0.045],
      [-0.08, 0.04, 0.12, 0.044], [0.0, 0.0, 0.14, 0.048]
    ];
    for (const [cx, cy, cz, r] of curlNodes) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), this.matHair);
      c.position.set(cx, cy, cz);
      this.headGroup.add(c);
    }

    // 3. Articulated Muscular Arms (Upper Arm -> Elbow Forearm Pivot -> Sculpted Hand + Articulated Fingers)
    const armSleeveGeo = makeLatheGeometry([[0.078, 0.0], [0.082, -0.09], [0.072, -0.19]], 8);
    const armBicepGeo = makeLatheGeometry([[0.066, -0.24], [0.062, -0.28], [0.058, -0.31]], 8);
    const armBracerGeo = makeLatheGeometry([[0.062, -0.02], [0.066, -0.11], [0.052, -0.22]], 8);
    const fingerGeo = new THREE.CylinderGeometry(0.01, 0.009, 0.048, 5);
    const buildArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.34, 0.25, 0);
      this.torsoGroup.add(arm);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 6), this.matTunic);
      arm.add(shoulderCap);

      const sleeve = new THREE.Mesh(armSleeveGeo, this.matTunic);
      sleeve.castShadow = !this.isMobile;
      arm.add(sleeve);

      // Blue-and-brown woven patterned armband
      const bandBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.073, 0.045, 8), this.matArmbandBlue);
      bandBlue.position.y = -0.205;
      arm.add(bandBlue);

      const bandBrown = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.068, 0.032, 8), this.matLeather);
      bandBrown.position.y = -0.238;
      arm.add(bandBrown);

      const bicepSkin = new THREE.Mesh(armBicepGeo, this.matSkin);
      arm.add(bicepSkin);

      // Articulated Elbow / Forearm Pivot
      const forearm = new THREE.Group();
      forearm.position.set(0, -0.3, 0);
      arm.add(forearm);

      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 6), this.matSkin);
      forearm.add(elbowCap);

      // Stitched Leather Forearm Bracer + Glowing Cyan Runic Plate
      const bracer = new THREE.Mesh(armBracerGeo, this.matLeather);
      bracer.castShadow = !this.isMobile;
      forearm.add(bracer);

      const bracerRim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.135, 0.068), this.matSilver);
      bracerRim.position.set(side * 0.058, -0.12, 0);
      forearm.add(bracerRim);

      const bracerRune = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.105, 0.044), this.matRune);
      bracerRune.position.set(side * 0.066, -0.12, 0);
      forearm.add(bracerRune);

      // Sculpted Palm + Articulated Thumb & 4 Curled Fingers
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.255, 0);
      forearm.add(handGroup);

      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.05, 8), this.matSkin);
      wrist.position.y = 0.02;
      handGroup.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, 0.072), this.matSkin);
      palm.position.y = -0.015;
      handGroup.add(palm);

      const thumb = new THREE.Mesh(fingerGeo, this.matSkin);
      thumb.position.set(-side * 0.032, -0.02, -0.028);
      thumb.rotation.set(0.6, 0, side * 0.45);
      handGroup.add(thumb);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(fingerGeo, this.matSkin);
        finger.position.set(side * 0.024, -0.048, -0.026 + f * 0.017);
        finger.rotation.z = side * 0.85;
        handGroup.add(finger);
      }

      return { arm, forearm, handGroup };
    };

    const rArmBuilt = buildArm(1);
    const lArmBuilt = buildArm(-1);
    this.rightArm = rArmBuilt.arm;
    this.rightForearm = rArmBuilt.forearm;
    this.leftArm = lArmBuilt.arm;
    this.leftForearm = lArmBuilt.forearm;

    // Slot 1 Primary: Curved Dark-Steel Cleaver in Right Hand + Wrist Crossbow on Left Forearm
    const cleaverData = buildRunicCleaverMesh();
    this.cleaverMesh = cleaverData.group;
    this.cleaverTassel = cleaverData.tassel;
    this.cleaverRuneMat = cleaverData.runeMat;
    this.cleaverMesh.position.set(0, -0.28, -0.04);
    this.cleaverMesh.rotation.x = -Math.PI * 0.44;
    this.cleaverAuraMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.cleaverAura = new THREE.Mesh(cleaverData.bladeGeo, this.cleaverAuraMat);
    this.cleaverAura.scale.set(2.2, 1.03, 1.12);
    this.cleaverAura.visible = false;
    this.cleaverMesh.add(this.cleaverAura);

    // Socketed Elemental Gem on Cleaver Guard
    this.gemSocketMat = new THREE.MeshBasicMaterial({ color: 0x3ee8ff });
    this.cleaverGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), this.gemSocketMat);
    this.cleaverGem.position.set(0, 0.19, -0.04);
    this.cleaverGem.visible = false;
    this.cleaverMesh.add(this.cleaverGem);

    this.rightForearm.add(this.cleaverMesh);

    this.crossbowMesh = buildWristCrossbowMesh();
    this.crossbowMesh.position.set(-0.075, -0.15, -0.14);
    this.crossbowMesh.rotation.x = Math.PI * 0.46;
    this.crossbowGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), this.gemSocketMat);
    this.crossbowGem.position.set(0, 0.04, -0.22);
    this.crossbowGem.visible = false;
    this.crossbowMesh.add(this.crossbowGem);
    this.leftForearm.add(this.crossbowMesh);

    // Slot 2: Leviathan Frost-Fire Axe
    this.axeInHand = buildAxeMesh(1.0);
    this.axeInHand.position.set(0, -0.28, -0.06);
    this.axeInHand.rotation.x = -Math.PI * 0.46;
    this.axeInHand.visible = false;
    this.rightForearm.add(this.axeInHand);

    // Slot 3: Twin Blades
    this.bladeRight = buildAshBladeMesh(0.95);
    this.bladeRight.position.set(0, -0.26, -0.06);
    this.bladeRight.rotation.x = -Math.PI * 0.46;
    this.bladeRight.visible = false;
    this.rightForearm.add(this.bladeRight);

    this.bladeLeft = buildAshBladeMesh(0.95);
    this.bladeLeft.position.set(0, -0.26, -0.06);
    this.bladeLeft.rotation.x = -Math.PI * 0.46;
    this.bladeLeft.visible = false;
    this.leftForearm.add(this.bladeLeft);

    // Super Weapon: Solar Inferno Greatsword (25s temporary radiant blade)
    this.solarBladeMesh = new THREE.Group();
    const solarGuard = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.068, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd98b26, metalness: 0.85, roughness: 0.25 })
    );
    solarGuard.position.set(0, -0.04, 0);
    const solarBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 1.38, 0.028),
      new THREE.MeshStandardMaterial({
        color: 0xff6a1a,
        emissive: 0xff4500,
        emissiveIntensity: 0.65,
        metalness: 0.72,
        roughness: 0.22
      })
    );
    solarBlade.position.set(0, -0.74, 0);
    const solarCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 1.24, 0.036),
      new THREE.MeshBasicMaterial({ color: 0xffe484 })
    );
    solarCore.position.set(0, -0.72, 0);
    const solarTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.26, 4),
      new THREE.MeshBasicMaterial({ color: 0xffb347 })
    );
    solarTip.rotation.x = Math.PI;
    solarTip.position.set(0, -1.54, 0);
    this.solarBladeMesh.add(solarGuard, solarBlade, solarCore, solarTip);
    this.solarBladeMesh.position.set(0, -0.3, -0.06);
    this.solarBladeMesh.rotation.x = -Math.PI * 0.46;
    this.solarBladeMesh.visible = false;
    this.rightForearm.add(this.solarBladeMesh);

    // 4. Articulated Legs: Seamless Lathe Thighs -> Knee Pivot -> Tall Strapped Boots with Upturned Toes
    const bootFootShape = new THREE.Shape();
    bootFootShape.moveTo(-0.04, 0);
    bootFootShape.lineTo(0.06, 0);
    bootFootShape.lineTo(0.16, 0.015);
    bootFootShape.quadraticCurveTo(0.21, 0.045, 0.19, 0.075); // upturned curved boot toe!
    bootFootShape.lineTo(0.09, 0.068);
    bootFootShape.lineTo(0.03, 0.11);
    bootFootShape.lineTo(-0.05, 0.1);
    bootFootShape.closePath();
    const bootFootGeo = new THREE.ExtrudeGeometry(bootFootShape, {
      depth: 0.115,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2
    });
    bootFootGeo.translate(0, 0, -0.0575);
    bootFootGeo.rotateY(Math.PI / 2); // Maps shape X -> -Z forward!
    bootFootGeo.computeVertexNormals();

    const thighGeo = makeLatheGeometry([[0.108, 0.0], [0.1, -0.15], [0.08, -0.34]], 10);
    const bootShaftGeo = makeLatheGeometry([[0.084, -0.02], [0.088, -0.14], [0.068, -0.33]], 10);
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.145, 0.74, 0);

      const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), this.matPants);
      hipCap.scale.set(1.0, 0.9, 1.0);
      leg.add(hipCap);

      const thigh = new THREE.Mesh(thighGeo, this.matPants);
      thigh.castShadow = !this.isMobile;
      leg.add(thigh);

      // Side-thigh leather armor plate + glowing cyan runic plate
      const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.21, 0.145), this.matLeather);
      thighPlate.position.set(side * 0.092, -0.15, 0);
      leg.add(thighPlate);

      const thighRune = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.125, 0.07), this.matRune);
      thighRune.position.set(side * 0.106, -0.15, 0);
      leg.add(thighRune);

      // Articulated Knee & Shin Pivot
      const shin = new THREE.Group();
      shin.position.set(0, -0.35, 0);
      leg.add(shin);

      const kneeGuard = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), this.matLeather);
      kneeGuard.scale.set(0.95, 1.05, 0.88);
      kneeGuard.position.set(0, 0, -0.038);
      shin.add(kneeGuard);

      const kneeRim = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.022, 0.08), this.matSilver);
      kneeRim.position.set(0, 0.042, -0.052);
      shin.add(kneeRim);

      // Tall strapped brown leather boot calf
      const bootShaft = new THREE.Mesh(bootShaftGeo, this.matBoot);
      bootShaft.castShadow = !this.isMobile;
      shin.add(bootShaft);

      for (let b = 0; b < 3; b++) {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.087 - b * 0.005, 0.087 - b * 0.005, 0.024, 8), this.matBootStrap);
        strap.position.y = -0.08 - b * 0.088;
        shin.add(strap);

        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.028, 0.024), this.matSilver);
        clasp.position.set(side * 0.082, -0.08 - b * 0.088, -0.02);
        shin.add(clasp);
      }

      const bootFoot = new THREE.Mesh(bootFootGeo, this.matBoot);
      bootFoot.position.set(0, -0.39, 0.01);
      bootFoot.castShadow = true;
      shin.add(bootFoot);

      return { leg, shin };
    };

    const lLegBuilt = makeLeg(-1);
    const rLegBuilt = makeLeg(1);
    this.leftLeg = lLegBuilt.leg;
    this.leftShin = lLegBuilt.shin;
    this.rightLeg = rLegBuilt.leg;
    this.rightShin = rLegBuilt.shin;
    this.visual.add(this.leftLeg, this.rightLeg);

    this.clothPhase = 0;
  }

  setSkin(skinId) {
    const s = HERO_SKINS[skinId] || HERO_SKINS.spartan;
    this.skinId = s.id;
    this.matSkin.color.setHex(s.skin);
    this.matHair.color.setHex(s.hair);
    this.matTunic.color.setHex(s.tunic);
    this.matLeather.color.setHex(s.leather);
    this.matBoot.color.setHex(s.boot);
    this.matBootStrap.color.setHex(s.bootStrap);
    this.matPants.color.setHex(s.pants);
    this.matScarf.color.setHex(s.scarf);
    this.matFur.color.setHex(s.fur);
    this.matSilver.color.setHex(s.silver);
    this.matArmbandBlue.color.setHex(s.armbandBlue);
    this.matRune.color.setHex(s.rune);
    this.matEyeIris.map = getEyeTexture(s.eye);
    this.matEyeIris.needsUpdate = true;
  }

  applyArmoryBonuses({ damageLevel = 0, vitalityLevel = 0, pounceLevel = 0, critLevel = 0 } = {}) {
    const prevMaxHp = this.maxHp || 650;
    const prevMaxArmor = this.maxArmor || 250;

    this.armory = { damageLevel, vitalityLevel, pounceLevel, critLevel };
    this.dmgMult = 1 + damageLevel * 0.15;
    this.pounceDmgMult = 1 + pounceLevel * 0.15;
    this.pounceMaxCooldown = Math.max(1.95, (7.0 - pounceLevel * 0.65) * 0.65);
    this.critChance = Math.min(0.78, 0.14 + critLevel * 0.06);

    const newMaxHp = 650 + vitalityLevel * 40;
    const newMaxArmor = 250 + vitalityLevel * 25;
    if (newMaxHp > prevMaxHp) {
      this.hp = Math.min(newMaxHp, this.hp + (newMaxHp - prevMaxHp));
    }
    if (newMaxArmor > prevMaxArmor) {
      this.armor = Math.min(newMaxArmor, this.armor + (newMaxArmor - prevMaxArmor));
    }
    this.maxHp = newMaxHp;
    this.maxArmor = newMaxArmor;
  }

  rollDamage(baseDmg) {
    const bonusCrit = this.furyTimer > 0 ? 0.18 : 0;
    const isCrit = Math.random() < Math.min(0.9, this.critChance + bonusCrit);
    return {
      dmg: Math.round(baseDmg * (isCrit ? 2.2 : 1.0)),
      isCrit
    };
  }

  addUltCharge(amount = 0) {
    const scaled = amount > 0 ? amount * (1 / 0.65) : amount;
    this.ultCharge = Math.min(this.maxUltCharge, Math.max(0, (this.ultCharge || 0) + scaled));
  }

  applyMeleeLifesteal(amount = 12) {
    if (!this.isAlive()) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  triggerUltimate(autoTarget, cameraYaw) {
    if (!this.isAlive() || this.ultCharge < this.maxUltCharge) return null;
    this.ultCharge = 0;
    this.ultBuffTimer = 6.0; // 6s Super Armor + Rapid Attack Speed
    this.ultAnimTimer = 0.65;
    this.invulnTimer = Math.max(this.invulnTimer, 0.95);
    this.crouching = false;

    // Magnet rotate & leap toward nearest enemy or Void King within 14m
    this._faceAndLunge(autoTarget, cameraYaw, 5.2);
    this.vy = 9.5;
    this.isGrounded = false;
    this.audio.playGodSlayer?.();

    const p = this.root.position;
    this.vfx.spawnLightningPillar?.(_pTmp.set(p.x - 1.2, 0, p.z - 0.8), 0x28f5ff, 1.15);
    this.vfx.spawnLightningPillar?.(_pTmp.set(p.x + 1.2, 0, p.z + 0.8), 0xffd24a, 1.15);
    this.vfx.spawnRing(p, { color: 0x28f5ff, startScale: 0.8, endScale: 14.0, duration: 0.62 });
    this.vfx.spawnRing(p, { color: 0xffd24a, startScale: 0.6, endScale: 11.5, duration: 0.52 });
    this.vfx.spawnBurst(_pTmp.set(p.x, 1.4, p.z), 32, 'gold', 11.5);
    this.vfx.spawnBurst(_pTmp.set(p.x, 1.6, p.z), 24, 'cyan', 10.5);
    this.vfx.spawnCallout(_pTmp2.set(p.x, 2.8, p.z), 'GOD SLAYER WRATH!', 'callout-parry', 1.45);

    const buffDmgMul = (this.overchargeTimer > 0 ? 1.25 : 1.0) * (this.furyTimer > 0 ? 1.35 : 1.0) * (this.warCryTimer > 0 ? 1.3 : 1.0);
    const tierMul = this.dmgMult * buffDmgMul * (1 + (this.weaponTier - 1) * 0.2);
    return {
      pos: p.clone(),
      range: 14.0,
      dmg: Math.round(462 * tierMul),
      bossDmg: Math.round(594 * tierMul)
    };
  }

  activateOvercharge(duration = 20) {
    this.overchargeTimer = Math.max(this.overchargeTimer, duration);
  }

  activateTotemBuff(kind, duration = 25) {
    if (kind === 'swiftness') this.swiftnessTimer = Math.max(this.swiftnessTimer, duration);
    else if (kind === 'fury') this.furyTimer = Math.max(this.furyTimer, duration);
    else if (kind === 'vitality') this.vitalityBuffTimer = Math.max(this.vitalityBuffTimer, duration);
  }

  equipGem(gemKind) {
    if (!['frost', 'lightning', 'vampiric'].includes(gemKind)) return;
    this.activeGem = gemKind;
    const gemColors = { frost: 0x3ee8ff, lightning: 0xa882ff, vampiric: 0xff3658 };
    const col = gemColors[gemKind];
    if (this.gemSocketMat) this.gemSocketMat.color.setHex(col);
    if (this.cleaverRuneMat) this.cleaverRuneMat.color.setHex(col);
    if (this.cleaverGem) this.cleaverGem.visible = true;
    if (this.crossbowGem) this.crossbowGem.visible = true;
  }

  triggerWarCry() {
    if (!this.isAlive() || this.warCryCooldown > 0) return false;
    this.warCryCooldown = this.warCryMaxCooldown;
    this.warCryTimer = 8.0;
    this.warCryAnimTimer = 0.72;
    this.companion?.triggerRoar?.();
    this.audio.playWarCry?.();
    this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.5, endScale: 6.2, duration: 0.48 });
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 22, 'gold', 8.5);
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'WAR CRY! +40% SPD / +30% DMG', 'callout-gold', 1.3);
    return true;
  }

  triggerLaunchPad(padPos) {
    if (!this.isAlive()) return false;
    this.vy = 18.2;
    this.isGrounded = false;
    this.crouching = false;
    this.launchAirborne = true;
    this.aerialSlamArmed = false;
    const tx = -this.root.position.x * 0.45 - Math.sin(this.yaw);
    const tz = -this.root.position.z * 0.45 - Math.cos(this.yaw);
    const len = Math.hypot(tx, tz) || 1;
    this.launchVel.set((tx / len) * 16.5, 0, (tz / len) * 16.5);
    if (padPos) {
      this.vfx.spawnBurst(padPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 18, 'cyan', 8.0);
    }
    this.companion?.triggerLaunchJump?.();
    return true;
  }

  equipSuperWeapon(kind, duration = 25) {
    if (!['storm_cannon', 'solar_greatsword'].includes(kind)) return false;
    this.superWeaponType = kind;
    this.superWeaponTimer = Math.max(this.superWeaponTimer, duration);
    this._syncWeaponMeshes();
    this.audio.playUpgrade?.();
    const isStorm = kind === 'storm_cannon';
    this.vfx.spawnRing(this.root.position, { color: isStorm ? 0x28f5ff : 0xff7722, startScale: 0.6, endScale: 5.5, duration: 0.48 });
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 22, isStorm ? 'electric' : 'gold', 8.5);
    this.vfx.spawnCallout(
      this.root.position.clone().add(new THREE.Vector3(0, 2.55, 0)),
      isStorm ? '⚡ STORM-ARC CANNON (25s)!' : '🔥 SOLAR INFERNO GREATSWORD (25s)!',
      isStorm ? 'callout-parry' : 'callout-gold',
      1.35
    );
    return true;
  }

  activateFeverOverdrive(duration = 10) {
    if (!this.isAlive()) return false;
    const fresh = this.feverTimer <= 0;
    this.feverTimer = Math.max(this.feverTimer, duration);
    this.heavyCooldown = 0;
    this.pounceCooldown = 0;
    this.dodgeCooldown = 0;
    this.grappleCooldown = Math.min(this.grappleCooldown, 0.4);
    this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.6, endScale: 6.5, duration: 0.45 });
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 24, 'gold', 9.0);
    if (fresh) {
      this.audio.playWarCry?.();
      this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.65, 0)), '🔥 FEVER OVERDRIVE!', 'callout-gold', 1.35);
    }
    return true;
  }

  triggerGrapple(target, aimTargetPoint, world, cameraYaw) {
    if (!this.isAlive() || this.grappleCooldown > 0 || this.grappleTimer > 0) return false;
    const p = this.root.position;
    let ax = null;
    let az = null;
    let anchorY = 2.2;

    if (target && target.isAlive()) {
      const dx = target.position.x - p.x;
      const dz = target.position.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 22.0 && dist > 1.8) {
        const stop = target.isBoss ? 2.6 : 1.75;
        const moveD = Math.max(0.5, dist - stop);
        ax = p.x + (dx / dist) * moveD;
        az = p.z + (dz / dist) * moveD;
        anchorY = target.isBoss ? 2.4 : 1.45;
      }
    }

    if (ax === null && world?.colliders) {
      const fwdX = -Math.sin(cameraYaw);
      const fwdZ = -Math.cos(cameraYaw);
      let bestScore = Infinity;
      for (const c of world.colliders) {
        const dx = c.x - p.x;
        const dz = c.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 4.5 || d > 22.0) continue;
        const dot = (dx * fwdX + dz * fwdZ) / d;
        if (dot < 0.32) continue;
        const score = d - dot * 7.0;
        if (score < bestScore) {
          bestScore = score;
          const stop = Math.max(0.5, d - (c.r || 1.2) - 0.85);
          ax = p.x + (dx / d) * stop;
          az = p.z + (dz / d) * stop;
          anchorY = 2.8;
        }
      }
    }

    if (ax === null) {
      const dist = 16.5;
      ax = p.x - Math.sin(cameraYaw) * dist;
      az = p.z - Math.cos(cameraYaw) * dist;
      const rad = Math.hypot(ax, az);
      if (rad > 60) {
        ax = (ax / rad) * 60;
        az = (az / rad) * 60;
      }
    }

    this.grappleCooldown = 8.0;
    this.grappleTimer = 0.34;
    this.grappleStart.copy(p);
    this.grappleEnd.set(ax, 0, az);
    this.grappleAnchorY = anchorY;
    this.grappleArcH = 4.6;
    this.crouching = false;
    this.launchAirborne = false;
    this.shadowDashTimer = 0;
    this.dodgeTimer = 0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);

    const gdx = ax - p.x;
    const gdz = az - p.z;
    if (gdx * gdx + gdz * gdz > 0.01) {
      this.yaw = Math.atan2(-gdx, -gdz);
      this.root.rotation.y = this.yaw;
    }

    const posAttr = this.grappleLine.geometry.attributes.position;
    posAttr.setXYZ(0, p.x, p.y + 1.35, p.z);
    posAttr.setXYZ(1, ax, anchorY, az);
    posAttr.needsUpdate = true;
    this.grappleLine.visible = true;

    this.audio.playAxeThrow?.();
    this.vfx.spawnBurst(p.clone().add(new THREE.Vector3(0, 1.25, 0)), 10, 'gold', 6.5);
    this.vfx.spawnRing(new THREE.Vector3(ax, 0.15, az), { color: 0xffd24a, startScale: 0.4, endScale: 2.8, duration: 0.34 });
    return true;
  }

  poseVictory(elapsed, daisPos) {
    this.root.position.set(daisPos.x + 0.45, 0.7, daisPos.z);
    this.yaw = 0;
    this.root.rotation.y = 0;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.meleeTimer = 0;
    this.warCryAnimTimer = 0;
    this.crouching = false;
    this.isGrounded = true;
    this.activeSlot = 1;
    this._syncWeaponMeshes();
    this.animateIdle(0.016, elapsed);
    // Proud ceremonial blade-ready victory stance
    this.rightArm.rotation.x = 1.05 + Math.sin(elapsed * 1.8) * 0.05;
    this.rightForearm.rotation.x = 0.25;
    this.companion?.poseVictory?.(elapsed, daisPos);
  }

  get counterReady() {
    return this.counterTimer > 0;
  }

  reset() {
    this.root.position.set(0, 0, 22);
    this.yaw = 0;
    this.root.rotation.y = 0;

    const vit = this.armory?.vitalityLevel || 0;
    this.maxHp = 650 + vit * 40;
    this.hp = this.maxHp;
    this.armorLevel = 2;
    this.maxArmor = 250 + vit * 25;
    this.armor = this.maxArmor;
    this.secondWindUsed = false;
    this.medkits = 3;
    this.medkitDuration = 0.8;
    this.medkitTimer = 0;
    this.weaponTier = 1;
    this.ultCharge = 50;
    this.maxUltCharge = 100;
    this.ultBuffTimer = 0;
    this.ultAnimTimer = 0;

    this.dmgMult = 1 + (this.armory?.damageLevel || 0) * 0.15;
    this.pounceDmgMult = 1 + (this.armory?.pounceLevel || 0) * 0.15;
    this.pounceMaxCooldown = Math.max(1.95, (7.0 - (this.armory?.pounceLevel || 0) * 0.65) * 0.65);
    this.critChance = Math.min(0.75, 0.12 + (this.armory?.critLevel || 0) * 0.06);

    this.vy = 0;
    this.isGrounded = true;
    this.crouching = false;
    this.slideTimer = 0;
    this.slideDir = new THREE.Vector3();
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3();
    this.flipTimer = 0;
    this.invulnTimer = 0;
    this.damageCooldown = 0;
    this.damageGraceTimer = 0;

    this.lungeTimer = 0;
    this.lungeDir = new THREE.Vector3();
    this.lungeSpeed = 0;
    this.lungeTarget = null;
    this.shadowDashTimer = 0;
    this.shadowDashDir = new THREE.Vector3();

    this.heavyCooldown = 0;
    this.heavyMaxCooldown = 1.4;
    this.pounceCooldown = 0;
    this.warCryCooldown = 0;
    this.warCryMaxCooldown = 14.3;
    this.warCryTimer = 0;
    this.warCryAnimTimer = 0;
    this.activeGem = null;
    if (this.cleaverRuneMat) this.cleaverRuneMat.color.setHex(0x28f5ff);
    if (this.cleaverGem) this.cleaverGem.visible = false;
    if (this.crossbowGem) this.crossbowGem.visible = false;
    this.launchAirborne = false;
    this.launchVel = new THREE.Vector3();
    this.aerialSlamArmed = false;
    this.grappleCooldown = 0;
    this.grappleTimer = 0;
    this.grappleStart = new THREE.Vector3();
    this.grappleEnd = new THREE.Vector3();
    this.grappleAnchorY = 2.0;
    this.grappleArcH = 4.6;
    if (this.grappleLine) this.grappleLine.visible = false;
    this.superWeaponType = null;
    this.superWeaponTimer = 0;
    this.feverTimer = 0;
    this.lastAttackedTarget = null;
    this.counterTimer = 0;
    this.overchargeTimer = 0;
    this.swiftnessTimer = 0;
    this.furyTimer = 0;
    this.vitalityBuffTimer = 0;
    this.regenTick = 0;
    this.stepSign = 1;

    this.activeSlot = 1;
    this.magSize = 99;
    this.ammo = 99;
    this.reserveAmmo = 999;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    this.meleeTimer = 0;
    this.meleeDuration = 0;
    this.meleeHitFired = false;
    this.meleeStep = 0;
    this.meleeResetTimer = 0;
    this.meleeKind = 'light';

    this.axeState = 'held';
    this.axePos = new THREE.Vector3();
    this.axeVel = new THREE.Vector3();
    this.axeFlyTime = 0;
    this.axeHitSet = new Set();
    this.worldAxe.visible = false;
    this.recallLine.visible = false;
    this.cleaverAura.visible = false;

    this.companion?.reset(this.root.position);

    this._clearBolts();
    this._clearFireWaves();
    this.walkPhase = 0;
    this.breathPhase = 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this._syncWeaponMeshes();
  }

  _clearBolts() {
    for (const b of this.bolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    this.bolts.length = 0;
  }

  _clearFireWaves() {
    for (const w of this.fireWaves) {
      w.active = false;
      w.mesh.visible = false;
    }
    this.fireWaves.length = 0;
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
    this.reserveAmmo = Math.min(999, this.reserveAmmo + count);
  }

  upgradeWeapons() {
    this.weaponTier = Math.min(5, this.weaponTier + 1);
  }

  selectSlot(slot) {
    let target = slot;
    if (slot === -1) {
      target = (this.activeSlot % 3) + 1;
    }
    if (![1, 2, 3].includes(target) || this.activeSlot === target) return;
    this.activeSlot = target;
    this.reloadTimer = 0;
    this.meleeStep = 0;
    this.audio.playWeaponSwitch(target === 3);
    this._syncWeaponMeshes();
  }

  _syncWeaponMeshes() {
    const hasSolar = this.superWeaponType === 'solar_greatsword' && this.superWeaponTimer > 0;
    const hasStorm = this.superWeaponType === 'storm_cannon' && this.superWeaponTimer > 0;
    this.cleaverMesh.visible = !hasSolar && this.activeSlot === 1;
    this.crossbowMesh.visible = this.activeSlot === 1 || hasStorm;
    this.axeInHand.visible = !hasSolar && this.activeSlot === 2 && this.axeState === 'held';
    this.bladeRight.visible = !hasSolar && this.activeSlot === 3;
    this.bladeLeft.visible = !hasSolar && this.activeSlot === 3;
    if (this.solarBladeMesh) this.solarBladeMesh.visible = hasSolar;
  }

  equipArmor(level) {
    const vitBonus = (this.armory?.vitalityLevel || 0) * 25;
    const caps = [0, 150 + vitBonus, 250 + vitBonus, 340 + vitBonus];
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

  useMedkit() {
    if (!this.isAlive() || this.medkits <= 0 || this.hp >= this.maxHp) return false;
    this.medkits = Math.max(0, this.medkits - 1);
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + 120);
    const healed = Math.round(this.hp - prev);
    this.medkitTimer = 0;
    this.audio.playHealOrb();
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 16, 'frost', 6.0);
    this.vfx.spawnRing(this.root.position, { color: 0x4ff28a, startScale: 0.4, endScale: 2.8, duration: 0.35 });
    this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.35, 0)), `+${healed} HP MEDKIT`, 'callout-heal');
    return true;
  }

  startMedkit() {
    return this.useMedkit();
  }

  healOnKill(amount = 35) {
    if (!this.isAlive()) return;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = Math.round(this.hp - prev);
    if (gained > 0) {
      this.vfx.spawnBurst(_pTmp.set(this.root.position.x, 1.2, this.root.position.z), 10, 'frost', 4.5);
      this.vfx.spawnCallout(_pTmp2.set(this.root.position.x, 2.25, this.root.position.z), `+${gained} HP`, 'callout-heal');
    }
  }

  triggerReloadOrAxe(cameraYaw, aimTargetPoint) {
    if (!this.isAlive()) return;
    if (this.activeSlot === 2) {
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

  triggerExecute(target) {
    if (!target) return;
    const dx = target.position.x - this.root.position.x;
    const dz = target.position.z - this.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    this.yaw = Math.atan2(-dx, -dz);
    this.root.rotation.y = this.yaw;
    if (dist > 2.2) {
      const stopDist = target.isBoss ? 2.6 : 1.7;
      const moveD = Math.max(0, dist - stopDist);
      this.root.position.x += (dx / dist) * moveD;
      this.root.position.z += (dz / dist) * moveD;
    }
    this.invulnTimer = Math.max(this.invulnTimer, 0.75);
    this.meleeKind = 'heavy';
    this.meleeDuration = 0.34;
    this.meleeTimer = 0.34;
    this.meleeHitFired = true;
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.2, 0xffd24a, 1.9, false);
    this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.25, 0xff2e4c, 1.9, true);
    this.vfx.spawnRing(target.position, { color: 0xffd24a, startScale: 0.6, endScale: 4.5, duration: 0.35 });
  }

  triggerShadowPounce(target, cameraYaw, world) {
    if (!this.isAlive() || this.pounceCooldown > 0) return false;

    this.pounceCooldown = this.pounceMaxCooldown;
    this.invulnTimer = Math.max(this.invulnTimer, 0.48);
    this.crouching = false;

    let endX;
    let endZ;
    if (target && target.isAlive()) {
      const dx = target.position.x - this.root.position.x;
      const dz = target.position.z - this.root.position.z;
      const dist = Math.hypot(dx, dz) || 1;
      this.yaw = Math.atan2(-dx, -dz);
      const stopDist = target.isBoss ? 2.2 : 1.3;
      const travel = Math.min(20, Math.max(2.5, dist - stopDist));
      endX = this.root.position.x + (dx / dist) * travel;
      endZ = this.root.position.z + (dz / dist) * travel;
    } else {
      this.yaw = cameraYaw;
      endX = this.root.position.x - Math.sin(this.yaw) * 8.5;
      endZ = this.root.position.z - Math.cos(this.yaw) * 8.5;
    }

    const endPos = new THREE.Vector3(endX, 0, endZ);
    world.resolveObstacles(endPos, 0.65);

    this.companion?.triggerFrenzy(target, endPos, this.yaw);

    this.shadowDashTimer = 0.24;
    const dx = endPos.x - this.root.position.x;
    const dz = endPos.z - this.root.position.z;
    const len = Math.hypot(dx, dz) || 1;
    this.shadowDashDir.set(dx / len, 0, dz / len);
    this.shadowDashSpeed = Math.min(34, len / 0.24);

    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, 'cyan', 6.5);
    this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 10, 'shadow', 5.5);
    this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.16, 0x28f5ff, 1.75, false);
    this.audio.playPantherPounce();
    return true;
  }

  _hasIncomingThreat(enemies, enemyManager) {
    const px = this.root.position.x;
    const pz = this.root.position.z;
    for (const e of enemies) {
      if (!e.isAlive()) continue;
      const d = Math.hypot(e.position.x - px, e.position.z - pz);
      if (e.isWindingUp?.() && (d <= 6.2 || ((e.type === 'marksman' || e.isVoidKing || e.isRegionBoss) && d <= 28))) {
        return true;
      }
      if (e.isVoidKing) {
        for (const p of e.projectiles || []) {
          if (Math.hypot(p.pos.x - px, p.pos.z - pz) <= 5.5) return true;
        }
        for (const m of e.meteors || []) {
          if (Math.hypot(m.pos.x - px, m.pos.z - pz) <= 4.5) return true;
        }
      }
    }
    for (const b of enemyManager?.enemyBolts || []) {
      if (Math.hypot(b.pos.x - px, b.pos.z - pz) <= 5.5) return true;
    }
    return false;
  }

  triggerSecondWind(boss = null, callbacks = null) {
    if (this.secondWindUsed) return false;
    this.secondWindUsed = true;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.5));
    const capArmor = Math.max(this.maxArmor || 250, 250);
    this.armor = Math.min(capArmor, this.armor + 150);
    this.invulnTimer = Math.max(this.invulnTimer, 2.2);
    this.damageGraceTimer = Math.max(this.damageGraceTimer, 2.2);
    this.damageCooldown = Math.max(this.damageCooldown, 2.2);

    const p = this.root.position;
    this.vfx.spawnRing(p, { color: 0xffd24a, startScale: 0.8, endScale: 12.0, duration: 0.65 });
    this.vfx.spawnRing(p, { color: 0xfff0a0, startScale: 0.5, endScale: 8.5, duration: 0.45 });
    this.vfx.spawnBurst(_pTmp.set(p.x, 1.4, p.z), 36, 'gold', 11.0, 14);
    this.vfx.spawnCallout(_pTmp2.set(p.x, 2.75, p.z), 'GUARDIAN SECOND WIND! +50% HP +150 ARMOR!', 'callout-gold', 1.8);
    this.audio?.playGodSlayer?.();
    this.audio?.playHealOrb?.();
    callbacks?.onSecondWind?.(boss);
    return true;
  }

  receiveDamage(rawDmg, callbacks, sourcePos = null, opts = {}) {
    if (!this.isAlive()) return false;
    if (this.dodgeTimer > 0.04) {
      if (this.counterTimer <= 0) {
        this.counterTimer = 3.2;
        callbacks?.onPerfectDodge?.();
      }
      return 'dodged';
    }
    if (this.invulnTimer > 0 || this.damageCooldown > 0 || this.damageGraceTimer > 0) return false;
    let dmg = this.vitalityBuffTimer > 0 ? Math.round(rawDmg * 0.85) : rawDmg;
    if (this.ultBuffTimer > 0) dmg = Math.round(dmg * 0.6); // 6s Super Armor protection
    const vkCap = opts?.isVoidKing ? Math.min(55, Math.max(1, Math.floor(this.maxHp * 0.15))) : Infinity;
    dmg = Math.min(vkCap, dmg);
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.round(dmg * 0.55));
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    dmg = Math.min(vkCap, dmg);
    this.hp = Math.max(0, this.hp - dmg);
    this.damageGraceTimer = 1.2;
    this.damageCooldown = 1.2;
    this.addUltCharge(14);
    this.audio.playPlayerHurt();
    this.vfx.spawnBurst(_pTmp.set(this.root.position.x, 1.2, this.root.position.z), 8, 'crimson', 5.5);
    callbacks?.onPlayerHurt?.(dmg, sourcePos);

    if (this.hp <= 0 && !this.secondWindUsed) {
      const activeBoss = opts?.bossRef || callbacks?.getActiveBossForSecondWind?.();
      if (activeBoss && (!activeBoss.isAlive || activeBoss.isAlive())) {
        this.triggerSecondWind(activeBoss, callbacks);
        return 'second_wind';
      }
    }
    return true;
  }

  _faceAndLunge(autoTarget, cameraYaw, maxStep = 2.4) {
    if (autoTarget && autoTarget.isAlive()) {
      const dx = autoTarget.position.x - this.root.position.x;
      const dz = autoTarget.position.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 14.0 && dist > 0.001) {
        this.yaw = Math.atan2(-dx, -dz);
        const desiredGap = autoTarget.isBoss ? 2.6 : 1.75;
        if (dist > desiredGap) {
          const step = Math.min(maxStep, dist - desiredGap);
          this.lungeDir.set(dx / dist, 0, dz / dist);
          this.lungeSpeed = step / 0.14;
          this.lungeTimer = 0.14;
          this.lungeTarget = autoTarget;
        }
        return;
      }
    }
    this.yaw = cameraYaw;
    this.lungeDir.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    this.lungeSpeed = 6.5;
    this.lungeTimer = 0.12;
    this.lungeTarget = null;
  }

  _fireQuickBolt(cameraYaw, aimTargetPoint, autoShotTarget) {
    const isStorm = this.superWeaponType === 'storm_cannon' && this.superWeaponTimer > 0;
    const feverMul = this.feverTimer > 0 ? 1.45 : 1.0;
    const atkSpdMul =
      (this.overchargeTimer > 0 ? 1.5 : 1.0) *
      (this.warCryTimer > 0 ? 1.4 : 1.0) *
      (this.ultBuffTimer > 0 ? 1.35 : 1.0) *
      (isStorm ? 1.55 : 1.0) *
      feverMul;
    this.fireCooldown = 0.24 / atkSpdMul;

    let targetPos = aimTargetPoint;
    let lockTarget = null;
    if (autoShotTarget && autoShotTarget.isAlive()) {
      const dx = autoShotTarget.position.x - this.root.position.x;
      const dz = autoShotTarget.position.z - this.root.position.z;
      if (Math.hypot(dx, dz) <= 32) {
        this.yaw = Math.atan2(-dx, -dz);
        lockTarget = autoShotTarget;
        this.lastAttackedTarget = autoShotTarget;
        // If Void King has orbiting Shield Crystals in Phase 2, lock onto the active crystal!
        const activeCrystal = autoShotTarget.getNearestCrystal?.(this.root.position);
        if (activeCrystal) {
          targetPos = activeCrystal.pos;
        } else {
          targetPos = _pTmp.set(
            autoShotTarget.position.x,
            autoShotTarget.position.y + (autoShotTarget.isBoss ? 2.2 : 1.28),
            autoShotTarget.position.z
          );
        }
      } else {
        this.yaw = cameraYaw;
      }
    } else {
      this.yaw = cameraYaw;
    }

    const muzzle = _pTmp3.set(
      this.root.position.x - Math.cos(this.yaw) * 0.36 - Math.sin(this.yaw) * 0.55,
      this.root.position.y + (this.crouching ? 1.0 : 1.38),
      this.root.position.z + Math.sin(this.yaw) * 0.36 - Math.cos(this.yaw) * 0.55
    );
    const dir = _toTarget.subVectors(targetPos, muzzle).normalize();

    const matKey = isStorm
      ? 'storm'
      : this.activeGem === 'frost'
        ? 'frost'
        : this.activeGem === 'lightning'
          ? 'lightning'
          : this.activeGem === 'vampiric'
            ? 'vampiric'
            : 'default';
    const slot = this.boltPool.find((b) => !b.active) || this.boltPool[0];
    slot.mesh.material = this.boltMats[matKey];
    slot.mesh.scale.set(isStorm ? 1.55 : 1, isStorm ? 1.55 : 1, isStorm ? 1.24 : 1);
    slot.pos.copy(muzzle);
    slot.vel.copy(dir).multiplyScalar(isStorm ? 94 : 82);
    slot.mesh.position.copy(muzzle);
    slot.mesh.lookAt(_pTmp2.copy(muzzle).add(dir));
    slot.mesh.visible = true;

    const buffDmgMul =
      (this.overchargeTimer > 0 ? 1.25 : 1.0) *
      (this.furyTimer > 0 ? 1.35 : 1.0) *
      (this.warCryTimer > 0 ? 1.3 : 1.0) *
      (isStorm ? 1.38 : 1.0);
    const baseDmg = 129 * this.dmgMult * buffDmgMul * (1 + (this.weaponTier - 1) * 0.2);
    const { dmg, isCrit } = this.rollDamage(baseDmg);
    slot.dmg = dmg;
    slot.isCrit = isCrit;
    slot.isStormArc = isStorm;
    slot.target = lockTarget;
    slot.life = 1.25;
    if (!slot.active) {
      slot.active = true;
      this.bolts.push(slot);
    }
    this.audio.playRifleShot?.();
    this.vfx.spawnBurst(muzzle, isStorm ? 7 : 5, isStorm ? 'electric' : 'cyan', 4.5, 2);
    return true;
  }

  animateIdle(dt, elapsed) {
    this.isMoving = false;
    this.isSprinting = false;
    this._animate(dt, false, null, elapsed);
  }

  update(dt, input, cameraYaw, aimTargetPoint, world, enemies, callbacks, autoTarget = null, autoShotTarget = null, elapsed = 0, enemyManager = null) {
    const events = { firedBolt: false, meleeHit: null, aerialSlam: null, ultimateHit: null, axeCaught: false, hitStop: 0 };
    if (!this.isAlive()) {
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, Math.PI * 0.46, dt * 8);
      this.companion?.update(dt, elapsed, this, world, enemies, callbacks);
      return events;
    }

    this.addUltCharge(dt * 1.4);
    const feverCdMul = this.feverTimer > 0 ? 3.5 : 1.0;
    if (this.fireCooldown > 0) this.fireCooldown -= dt * (this.feverTimer > 0 ? 1.4 : 1.0);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt * feverCdMul);
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.damageCooldown > 0) this.damageCooldown -= dt;
    if (this.damageGraceTimer > 0) this.damageGraceTimer = Math.max(0, this.damageGraceTimer - dt);
    if (this.meleeResetTimer > 0) this.meleeResetTimer -= dt;
    if (this.heavyCooldown > 0) this.heavyCooldown = Math.max(0, this.heavyCooldown - dt * feverCdMul);
    if (this.pounceCooldown > 0) this.pounceCooldown = Math.max(0, this.pounceCooldown - dt * feverCdMul);
    if (this.grappleCooldown > 0) this.grappleCooldown = Math.max(0, this.grappleCooldown - dt * feverCdMul);
    if (this.warCryCooldown > 0) this.warCryCooldown = Math.max(0, this.warCryCooldown - dt * feverCdMul);
    if (this.warCryTimer > 0) this.warCryTimer = Math.max(0, this.warCryTimer - dt);
    if (this.warCryAnimTimer > 0) this.warCryAnimTimer = Math.max(0, this.warCryAnimTimer - dt);
    if (this.ultBuffTimer > 0) this.ultBuffTimer = Math.max(0, this.ultBuffTimer - dt);
    if (this.ultAnimTimer > 0) this.ultAnimTimer = Math.max(0, this.ultAnimTimer - dt);
    if (this.counterTimer > 0) this.counterTimer = Math.max(0, this.counterTimer - dt);
    if (this.overchargeTimer > 0) this.overchargeTimer = Math.max(0, this.overchargeTimer - dt);
    if (this.swiftnessTimer > 0) this.swiftnessTimer = Math.max(0, this.swiftnessTimer - dt);
    if (this.furyTimer > 0) this.furyTimer = Math.max(0, this.furyTimer - dt);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.superWeaponTimer > 0) {
      this.superWeaponTimer = Math.max(0, this.superWeaponTimer - dt);
      if (this.superWeaponTimer <= 0) {
        this.superWeaponType = null;
        this._syncWeaponMeshes();
      }
    }
    if (this.vitalityBuffTimer > 0) {
      this.vitalityBuffTimer = Math.max(0, this.vitalityBuffTimer - dt);
      this.regenTick += dt;
      if (this.regenTick >= 1.0) {
        this.regenTick -= 1.0;
        this.hp = Math.min(this.maxHp, this.hp + 8);
      }
    } else {
      this.regenTick = 0;
    }

    // Glowing Weapon Aura from Mythic Overcharge or Socketed Elemental Gem
    const gemCol =
      this.activeGem === 'frost'
        ? 0x3ee8ff
        : this.activeGem === 'lightning'
          ? 0xa882ff
          : this.activeGem === 'vampiric'
            ? 0xff3658
            : 0xffd24a;
    const hasSolar = this.superWeaponType === 'solar_greatsword' && this.superWeaponTimer > 0;
    const hasAura = this.overchargeTimer > 0 || this.feverTimer > 0 || hasSolar || Boolean(this.activeGem);
    this.cleaverAura.visible = hasAura && this.activeSlot === 1 && !hasSolar;
    if (hasAura) {
      this.cleaverAuraMat.color.setHex(this.feverTimer > 0 || (this.overchargeTimer > 0 && !this.activeGem) ? 0xffd24a : gemCol);
      this.cleaverAuraMat.opacity = 0.34 + Math.sin(elapsed * 14) * 0.14;
      if (Math.random() < (this.feverTimer > 0 ? 0.55 : 0.3)) {
        const sparkKind =
          hasSolar
            ? 'gold'
            : this.activeGem === 'frost'
              ? 'frost'
              : this.activeGem === 'lightning'
                ? 'electric'
                : this.activeGem === 'vampiric'
                  ? 'crimson'
                  : 'gold';
        this.vfx.spawnBurst(_pTmp.set(this.root.position.x, this.root.position.y + 1.35, this.root.position.z), 1, sparkKind, 2.8, 2);
      }
    }

    const pantherHitStop = this.companion?.update(dt, elapsed, this, world, enemies, callbacks) || 0;
    if (pantherHitStop > 0) events.hitStop = Math.max(events.hitStop, pantherHitStop);

    // Movement vector relative to camera
    _fwd.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    _move.set(0, 0, 0).addScaledVector(_fwd, input.moveY).addScaledVector(_right, input.moveX);
    const hasMove = _move.lengthSq() > 0.01;
    if (hasMove) _move.normalize();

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

    if (input.dodge && this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
      const swiftCd = this.swiftnessTimer > 0 ? 0.75 : 1.0;
      this.dodgeTimer = 0.34;
      this.flipTimer = 0.34;
      this.dodgeCooldown = 0.55 * swiftCd;
      this.invulnTimer = Math.max(this.invulnTimer, 0.42);
      this.crouching = false;
      this.dodgeDir.copy(hasMove ? _move : _fwd);
      this.yaw = Math.atan2(-this.dodgeDir.x, -this.dodgeDir.z);
      this.audio.playDodge();
      this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 10, 'cyan', 5.0);

      if (this._hasIncomingThreat(enemies, enemyManager)) {
        this.counterTimer = 3.2;
        this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.4, endScale: 3.4, duration: 0.35 });
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.3, 0)), '⚡ PERFECT DODGE · COUNTER!', 'callout-parry', 1.15);
        callbacks?.onPerfectDodge?.();
      }
    }

    if (input.jump && this.isGrounded) {
      this.vy = 8.8;
      this.isGrounded = false;
      this.crouching = false;
      this.audio.playDodge();
    }

    this.isMoving = hasMove;
    this.isSprinting = Boolean(input.sprint) && hasMove && !this.crouching;

    if (this.grappleTimer > 0) {
      this.grappleTimer = Math.max(0, this.grappleTimer - dt);
      const t = 1 - this.grappleTimer / 0.34;
      this.root.position.lerpVectors(this.grappleStart, this.grappleEnd, t);
      this.root.position.y = Math.sin(t * Math.PI) * this.grappleArcH;
      this.vy = 0;
      this.isGrounded = false;
      const posAttr = this.grappleLine.geometry.attributes.position;
      posAttr.setXYZ(0, this.root.position.x, this.root.position.y + 1.35, this.root.position.z);
      posAttr.setXYZ(1, this.grappleEnd.x, this.grappleAnchorY, this.grappleEnd.z);
      posAttr.needsUpdate = true;
      if (Math.random() < 0.7) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 1, 'gold', 5.0, 2);
      }
      if (this.grappleTimer <= 0) {
        this.root.position.y = 0;
        this.isGrounded = true;
        this.grappleLine.visible = false;
        const slamMul =
          this.dmgMult *
          (this.overchargeTimer > 0 ? 1.25 : 1.0) *
          (this.warCryTimer > 0 ? 1.3 : 1.0) *
          (this.feverTimer > 0 ? 1.2 : 1.0) *
          (1 + (this.weaponTier - 1) * 0.2);
        const slamDmg = Math.round(223 * slamMul);
        this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.6, endScale: 6.2, duration: 0.44 });
        this.vfx.spawnRing(this.root.position, { color: 0x28f5ff, startScale: 0.4, endScale: 5.0, duration: 0.36 });
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 22, 'gold', 8.5);
        this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.25, 0)), 'GRAPPLE METEOR SLAM!', 'callout-parry', 1.05);
        this.audio.playHeavySlam?.();
        events.aerialSlam = { range: 6.2, dmg: slamDmg, pos: this.root.position.clone() };
        events.hitStop = Math.max(events.hitStop, 0.04);
      }
    } else if (this.launchAirborne) {
      this.root.position.addScaledVector(this.launchVel, dt);
      if (hasMove) this.root.position.addScaledVector(_move, 5.2 * dt);
      this.yaw += shortestAngleDiff(this.yaw, Math.atan2(-this.launchVel.x, -this.launchVel.z)) * Math.min(1, dt * 8);
      if (Math.random() < 0.7) {
        this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 1, 'cyan', 4.5, 2);
      }
      if ((input.attack || input.heavy) && !this.aerialSlamArmed) {
        this.aerialSlamArmed = true;
        this.vy = Math.min(this.vy, -26);
        this.audio.playSwing(3, true);
      }
    } else if (this.shadowDashTimer > 0) {
      this.shadowDashTimer -= dt;
      this.root.position.addScaledVector(this.shadowDashDir, this.shadowDashSpeed * dt);
    } else if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.root.position.addScaledVector(this.dodgeDir, 16.5 * dt);
    } else if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      this.root.position.addScaledVector(this.slideDir, 13.5 * dt);
      if (this.slideTimer <= 0) this.crouching = false;
    } else if (this.lungeTimer > 0) {
      this.lungeTimer -= dt;
      let canStep = true;
      if (this.lungeTarget && this.lungeTarget.isAlive()) {
        const gap = Math.hypot(
          this.lungeTarget.position.x - this.root.position.x,
          this.lungeTarget.position.z - this.root.position.z
        );
        if (gap <= (this.lungeTarget.isBoss ? 2.4 : 1.65)) canStep = false;
      }
      if (canStep) {
        this.root.position.addScaledVector(this.lungeDir, this.lungeSpeed * dt);
      }
    } else if (hasMove) {
      const swiftMul = (this.swiftnessTimer > 0 ? 1.28 : 1.0) * (this.feverTimer > 0 ? 1.45 : 1.0);
      const spd = (this.isSprinting ? 10.6 : this.crouching ? 4.8 : 8.2) * swiftMul;
      this.root.position.addScaledVector(_move, spd * dt);
      const faceTarget = this.meleeTimer > 0 || input.quickShot;
      if (!faceTarget) {
        const targetYaw = Math.atan2(-_move.x, -_move.z);
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * Math.min(1, dt * 16);
      }
    }

    if (this.grappleTimer <= 0) {
      this.vy -= 22.0 * dt;
      this.root.position.y += this.vy * dt;
      if (this.root.position.y <= 0) {
        this.root.position.y = 0;
        this.vy = 0;
        this.isGrounded = true;
        if (this.launchAirborne) {
          this.launchAirborne = false;
          const slamMul = this.dmgMult * (this.overchargeTimer > 0 ? 1.25 : 1.0) * (this.warCryTimer > 0 ? 1.3 : 1.0) * (1 + (this.weaponTier - 1) * 0.2);
          const slamDmg = Math.round((this.aerialSlamArmed ? 223 : 152) * slamMul);
          this.aerialSlamArmed = false;
          this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.6, endScale: 6.2, duration: 0.44 });
          this.vfx.spawnRing(this.root.position, { color: 0x28f5ff, startScale: 0.4, endScale: 5.0, duration: 0.36 });
          this.vfx.spawnBurst(this.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 22, 'cyan', 8.5);
          this.vfx.spawnCallout(this.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'AERIAL METEOR SLAM!', 'callout-parry', 1.05);
          this.audio.playHeavySlam?.();
          events.aerialSlam = { range: 6.2, dmg: slamDmg, pos: this.root.position.clone() };
          events.hitStop = Math.max(events.hitStop, 0.04);
        }
      }
    }

    world.resolveObstacles(this.root.position, 0.55);
    this.root.rotation.y = this.yaw;

    if (input.ultimate) {
      const uRes = this.triggerUltimate(autoTarget || autoShotTarget, cameraYaw);
      if (uRes) {
        events.ultimateHit = uRes;
        events.hitStop = Math.max(events.hitStop, 0.06);
      }
    }

    if (input.grapple && this.grappleCooldown <= 0 && this.dodgeTimer <= 0 && this.grappleTimer <= 0) {
      this.triggerGrapple(autoTarget || autoShotTarget, aimTargetPoint, world, cameraYaw);
    }

    if (input.warCry && this.warCryCooldown <= 0) {
      this.triggerWarCry();
    }

    if (input.pounce && this.pounceCooldown <= 0) {
      this.triggerShadowPounce(autoTarget || autoShotTarget, cameraYaw, world);
    }

    if (input.quickShot && this.fireCooldown <= 0 && this.dodgeTimer <= 0) {
      events.firedBolt = this._fireQuickBolt(cameraYaw, aimTargetPoint, autoShotTarget || autoTarget);
    }

    const atkSpeedMul =
      (this.overchargeTimer > 0 ? 1.5 : 1.0) *
      (this.warCryTimer > 0 ? 1.4 : 1.0) *
      (this.ultBuffTimer > 0 ? 1.35 : 1.0) *
      (this.feverTimer > 0 ? 1.45 : 1.0);

    if (input.heavy && this.heavyCooldown <= 0 && this.dodgeTimer <= 0) {
      this.heavyCooldown = this.heavyMaxCooldown / atkSpeedMul;
      this._faceAndLunge(autoTarget, cameraYaw, 2.2);
      this.meleeKind = 'heavy';
      this.meleeStep = 4;
      this.meleeDuration = 0.4 / atkSpeedMul;
      this.meleeTimer = this.meleeDuration;
      this.meleeHitFired = false;
      this.audio.playSwing(3, true);
    } else if (input.attack && this.counterTimer > 0 && this.dodgeTimer <= 0) {
      this.counterTimer = 0;
      this._faceAndLunge(autoTarget, cameraYaw, 4.5);
      this.meleeKind = 'counter';
      this.meleeStep = 4;
      this.meleeDuration = 0.28 / atkSpeedMul;
      this.meleeTimer = this.meleeDuration;
      this.meleeHitFired = false;
      this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      this.audio.playBladeClang?.();
      this.audio.playSwing(3, true);
    } else if (input.attack && this.meleeTimer <= 0 && this.dodgeTimer <= 0) {
      if (this.activeSlot === 2 && this.axeState !== 'held') {
        this.axeState = 'returning';
        this.axeHitSet.clear();
        this.recallLine.visible = true;
        this.audio.playAxeRecall();
      } else {
        this._faceAndLunge(autoTarget, cameraYaw, 1.85);
        const maxSteps = this.activeSlot === 2 ? 3 : 4;
        this.meleeKind = 'light';
        this.meleeStep = this.meleeResetTimer > 0 ? (this.meleeStep % maxSteps) + 1 : 1;
        const baseDur = this.activeSlot === 2 ? 0.32 : this.meleeStep === 4 ? 0.3 : 0.22;
        this.meleeDuration = baseDur / atkSpeedMul;
        this.meleeTimer = this.meleeDuration;
        this.meleeHitFired = false;
        this.meleeResetTimer = 0.85;
        this.audio.playSwing(this.meleeStep, this.meleeStep === 4);
      }
    }

    if (this.ultAnimTimer > 0) {
      const up = 1 - this.ultAnimTimer / 0.65;
      visRotY = up * Math.PI * 2;
      torsoX = THREE.MathUtils.lerp(0.35, -0.45, up);
      rArmX = THREE.MathUtils.lerp(2.7, -0.85, up);
      rForeX = 0.1;
      rArmZ = -0.65;
      lArmX = THREE.MathUtils.lerp(2.2, -0.4, up);
    } else if (this.warCryAnimTimer > 0 && this.meleeTimer <= 0) {
      const wp = Math.sin((this.warCryAnimTimer / 0.72) * Math.PI);
      torsoX = 0.22 * wp;
      headLookX = 0.35 * wp;
      rArmX = 2.65 * wp;
      rForeX = 0.14;
      rArmZ = -0.35;
      lArmX = 1.15 * wp;
    } else if (this.meleeTimer > 0) {
      this.meleeTimer -= dt;
      if (!this.meleeHitFired && this.meleeTimer <= this.meleeDuration * 0.62) {
        this.meleeHitFired = true;
        if (autoTarget && autoTarget.isAlive()) this.lastAttackedTarget = autoTarget;
        const isSolar = this.superWeaponType === 'solar_greatsword' && this.superWeaponTimer > 0;
        const buffDmgMul =
          (this.overchargeTimer > 0 ? 1.25 : 1.0) *
          (this.furyTimer > 0 ? 1.35 : 1.0) *
          (this.warCryTimer > 0 ? 1.3 : 1.0) *
          (isSolar ? 1.45 : 1.0);
        const tierMul = this.dmgMult * buffDmgMul * (1 + (this.weaponTier - 1) * 0.2);
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);

        if (this.meleeKind === 'counter') {
          this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.16, 0xffd24a, 2.05, false);
          this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.2, 0x28f5ff, 2.05, true);
          this.vfx.spawnRing(this.root.position, { color: 0xffd24a, startScale: 0.6, endScale: 4.8, duration: 0.36 });
          this.vfx.spawnCallout(_pTmp.set(this.root.position.x, 2.35, this.root.position.z), 'COUNTER-CLEAVE!', 'callout-parry', 0.9);
          events.meleeHit = {
            dmg: Math.round(333 * tierMul * 1.65),
            isCrit: true,
            isCounter: true,
            range: isSolar ? 5.5 : 5.0,
            arcDot: -1.0,
            heavy: true,
            breaksGuard: true,
            knockdown: true,
            hitStop: 0.045,
            fwdX,
            fwdZ
          };
          if (isSolar) this._spawnFireWave(fwdX, fwdZ, Math.round(173 * tierMul));
        } else if (this.meleeKind === 'heavy') {
          this.vfx.spawnSlashArc(this.root.position, this.yaw, 0.14, isSolar ? 0xff7722 : 0x28f5ff, 1.85, false);
          this.vfx.spawnSlashArc(this.root.position, this.yaw, -0.18, isSolar ? 0xffd24a : 0xff2e4c, 1.85, true);
          this.vfx.spawnRing(this.root.position, { color: isSolar ? 0xff7722 : 0x28f5ff, startScale: 0.6, endScale: 4.4, duration: 0.32 });
          const { dmg, isCrit } = this.rollDamage(228 * tierMul);
          events.meleeHit = {
            dmg,
            isCrit,
            range: isSolar ? 5.3 : 4.6,
            arcDot: -1.0,
            heavy: true,
            breaksGuard: true,
            knockdown: true,
            hitStop: 0.035,
            fwdX,
            fwdZ
          };
          if (isSolar) this._spawnFireWave(fwdX, fwdZ, Math.round(152 * tierMul));
        } else {
          const isSlot1 = this.activeSlot === 1;
          const isBlades = this.activeSlot === 3;
          const table = isSlot1 ? [119, 129, 145, 188] : isBlades ? [114, 119, 129, 168] : [173, 188, 233];
          const base = table[Math.min(table.length - 1, Math.max(0, this.meleeStep - 1))];
          const isFinisherStep = this.meleeStep === (isSlot1 || isBlades ? 4 : 3);
          const color = isSolar
            ? (this.meleeStep % 2 === 0 ? 0xff5522 : 0xffd24a)
            : this.overchargeTimer > 0 || this.ultBuffTimer > 0
              ? 0xffd24a
              : this.meleeStep % 2 === 0
                ? 0xff2e4c
                : 0x28f5ff;

          this.vfx.spawnSlashArc(
            this.root.position,
            this.yaw,
            this.meleeStep % 2 === 0 ? -0.24 : 0.24,
            color,
            (isFinisherStep ? 1.65 : 1.38) * (isSolar ? 1.2 : 1.0),
            this.meleeStep % 2 === 0
          );
          if (isFinisherStep) {
            this.vfx.spawnRing(this.root.position, { color: isSolar ? 0xff7722 : 0x28f5ff, startScale: 0.4, endScale: 3.0, duration: 0.26 });
          }
          const { dmg, isCrit } = this.rollDamage(base * tierMul);
          events.meleeHit = {
            dmg,
            isCrit,
            range: isSolar ? 5.1 : isBlades ? 4.1 : isSlot1 ? 3.9 : 3.8,
            arcDot: -0.35,
            heavy: isFinisherStep || !isSlot1,
            breaksGuard: false,
            knockdown: isFinisherStep,
            hitStop: isFinisherStep ? 0.035 : 0,
            fwdX,
            fwdZ
          };
          if (isSolar) this._spawnFireWave(fwdX, fwdZ, Math.round(129 * tierMul));
        }
      }
    }

    this._updateBolts(dt, world, enemies, callbacks);
    this._updateFireWaves(dt, world, enemies, callbacks);
    events.axeCaught = this._updateWorldAxe(dt, world, enemies, callbacks);
    this._animate(dt, input.quickShot, autoTarget || autoShotTarget, elapsed);

    return events;
  }

  _updateBolts(dt, world, enemies, callbacks) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;

      if (b.target && b.target.isAlive()) {
        const desired = _toTarget.set(
          b.target.position.x - b.pos.x,
          b.target.position.y + (b.target.isBoss ? 2.2 : 1.28) - b.pos.y,
          b.target.position.z - b.pos.z
        ).normalize().multiplyScalar(82);
        b.vel.lerp(desired, Math.min(1, dt * 10));
        b.mesh.lookAt(_pTmp2.copy(b.pos).add(b.vel));
      }

      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      let hit = b.life <= 0 || b.pos.y < 0.05 || world.hitObstaclePoint(b.pos);
      if (hit && b.life > 0) {
        this.vfx.spawnBurst(b.pos, 5, 'dust', 4, 12);
      }

      if (!hit && world.hitBarrelPoint?.(b.pos, this.vfx, enemies, this.audio, callbacks?.onBarrelEnemyHit)) {
        hit = true;
      }

      if (!hit) {
        // Prioritize shattering Void King Phase 2 Shield Crystals with Bolts!
        for (const e of enemies) {
          if (!e.isAlive() || !e.isVoidKing || !e.shieldCrystals?.length) continue;
          for (const cr of e.shieldCrystals) {
            if (!cr.alive) continue;
            if (cr.pos.distanceTo(b.pos) < 1.25) {
              const broke = e.hitShieldCrystal(cr, b.dmg, this.audio);
              hit = true;
              if (broke) this.vfx.spawnBurst(b.pos, 18, 'amethyst', 8.5);
              break;
            }
          }
          if (hit) break;
        }
      }

      if (!hit) {
        for (const e of enemies) {
          if (!e.isAlive()) continue;
          const dx = e.position.x - b.pos.x;
          const dz = e.position.z - b.pos.z;
          const hitR = e.isBoss ? 1.65 : (e.radius || 0.72) + 0.42;
          if (dx * dx + dz * dz < hitR * hitR && b.pos.y >= e.position.y && b.pos.y <= e.position.y + (e.isBoss ? 4.3 : 2.5)) {
            const headMinY = e.position.y + (e.isBoss ? 3.05 : 1.52);
            const isHeadshot = b.pos.y >= headMinY;
            this.lastAttackedTarget = e;
            callbacks?.onBoltHitEnemy?.(e, b.dmg * (isHeadshot ? 2.2 : 1), isHeadshot || b.isCrit, b.pos, Boolean(b.isStormArc));
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        b.active = false;
        b.mesh.visible = false;
        this.bolts.splice(i, 1);
      }
    }
  }

  _spawnFireWave(fwdX, fwdZ, dmg) {
    const slot = this.fireWavePool.find((w) => !w.active) || this.fireWavePool[0];
    slot.pos.set(this.root.position.x + fwdX * 1.1, 0.38, this.root.position.z + fwdZ * 1.1);
    slot.mesh.rotation.y = Math.atan2(-fwdX, -fwdZ);
    slot.mesh.scale.set(1, 1, 1);
    slot.vel.set(fwdX * 22, 0, fwdZ * 22);
    slot.dmg = dmg;
    slot.life = 0.68;
    slot.hitSet.clear();
    slot.mesh.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.fireWaves.push(slot);
    }
  }

  _updateFireWaves(dt, world, enemies, callbacks) {
    for (let i = this.fireWaves.length - 1; i >= 0; i--) {
      const w = this.fireWaves[i];
      w.life -= dt;
      w.pos.addScaledVector(w.vel, dt);
      const scale = 1.0 + (0.68 - w.life) * 1.35;
      w.mesh.scale.set(scale, 1, scale);
      if (Math.random() < 0.55) {
        this.vfx.spawnBurst(w.pos, 1, 'gold', 3.5, 2);
      }

      world.hitBarrelPoint?.(w.pos, this.vfx, enemies, this.audio, callbacks?.onBarrelEnemyHit);
      for (const e of enemies) {
        if (!e.isAlive() || w.hitSet.has(e)) continue;
        const dx = e.position.x - w.pos.x;
        const dz = e.position.z - w.pos.z;
        const hitR = (e.isBoss ? 2.5 : 1.75) * scale;
        if (dx * dx + dz * dz <= hitR * hitR) {
          w.hitSet.add(e);
          this.lastAttackedTarget = e;
          callbacks?.onFireWaveHitEnemy?.(e, w.dmg, w.pos);
        }
      }

      if (w.life <= 0) {
        w.active = false;
        w.mesh.visible = false;
        this.fireWaves.splice(i, 1);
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

      if (world.hitBarrelPoint?.(this.axePos, this.vfx, enemies, this.audio, callbacks?.onBarrelEnemyHit)) {
        this.axeState = 'returning';
        this.recallLine.visible = true;
        return false;
      }

      for (const e of enemies) {
        if (e.isAlive() && e.isVoidKing && e.shieldCrystals?.length) {
          let hitCrystal = false;
          for (const cr of e.shieldCrystals) {
            if (cr.alive && cr.pos.distanceTo(this.axePos) < 1.35) {
              e.hitShieldCrystal(cr, 95, this.audio);
              this.axeState = 'returning';
              this.recallLine.visible = true;
              hitCrystal = true;
              break;
            }
          }
          if (hitCrystal) return false;
        }
        if (!e.isAlive() || this.axeHitSet.has(e)) continue;
        const dx = e.position.x - this.axePos.x;
        const dz = e.position.z - this.axePos.z;
        const hitR = e.isBoss ? 1.8 : 1.05;
        if (dx * dx + dz * dz < hitR * hitR && Math.abs(this.axePos.y - (e.position.y + 1.3)) < 1.8) {
          this.axeHitSet.add(e);
          const buffDmgMul = (this.overchargeTimer > 0 ? 1.25 : 1.0) * (this.furyTimer > 0 ? 1.35 : 1.0) * (this.warCryTimer > 0 ? 1.3 : 1.0);
          const dmg = Math.round(248 * this.dmgMult * buffDmgMul * (1 + (this.weaponTier - 1) * 0.2));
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
          const returnDmg = Math.round(162 * this.dmgMult * (1 + (this.weaponTier - 1) * 0.2));
          callbacks?.onAxeHitEnemy?.(e, returnDmg, this.axePos);
        }
      }
    }
    return false;
  }

  _animate(dt, isShooting, lookTarget = null, elapsed = 0) {
    const k = Math.min(1, dt * 18);
    this.breathPhase = (this.breathPhase || 0) + dt * 2.4;
    const breath = Math.sin(this.breathPhase);

    // Subtle idle breathing & stride bob
    let bobY = 0;
    if (this.flipTimer > 0) {
      this.flipTimer = Math.max(0, this.flipTimer - dt);
      const fp = 1 - this.flipTimer / 0.34;
      this.visual.position.y = Math.sin(fp * Math.PI) * 0.78;
      this.visual.rotation.x = -fp * Math.PI * 2;
      this.visual.rotation.z = 0;
    } else {
      if (this.isMoving && this.isGrounded) {
        const swiftStepMul = this.swiftnessTimer > 0 ? 1.25 : 1.0;
        this.walkPhase += dt * (this.isSprinting ? 14 : 9.5) * swiftStepMul;
        const s = Math.sin(this.walkPhase);
        if ((this.stepSign > 0 && s < 0) || (this.stepSign < 0 && s > 0)) {
          this.stepSign = -this.stepSign;
          this.audio.playFootstep?.(this.isSprinting);
        }
        bobY = Math.abs(Math.cos(this.walkPhase)) * (this.isSprinting ? 0.055 : 0.032);
      } else {
        bobY = breath * 0.012;
      }
      const crouchY = this.crouching ? -0.34 : 0;
      this.visual.position.y = THREE.MathUtils.lerp(this.visual.position.y, crouchY + bobY, k);
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, 0, k);
      this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, 0, k);
    }

    // Weight-shifted combat stance & torso breathing
    const stride = this.isMoving && this.isGrounded ? Math.sin(this.walkPhase) * (this.isSprinting ? 0.72 : 0.5) : 0;
    let torsoX = this.crouching ? -0.26 : this.isSprinting ? -0.2 : -0.05 + breath * 0.015;
    let torsoY = this.isMoving ? -stride * 0.22 : 0.14; // Counter-rotating shoulders vs hips!
    let torsoZ = this.isMoving ? Math.cos(this.walkPhase) * 0.04 : 0.035;
    let visRotY = 0;

    // Right & Left Articulated Arm / Forearm targets
    let rArmX = this.isMoving ? -stride * 0.58 + 0.15 : 0.28 + breath * 0.03;
    let rForeX = this.isMoving ? 0.65 : 0.52;
    let rArmZ = -0.14;
    let lArmX = isShooting ? 1.4 : this.isMoving ? stride * 0.58 + 0.12 : 0.22 - breath * 0.025;
    let lForeX = isShooting ? 0.15 : 0.58;

    // Head look-at tracking toward locked enemy
    let headLookY = -torsoY * 0.6;
    let headLookX = 0.02 + breath * 0.015;
    if (lookTarget && lookTarget.isAlive() && this.meleeTimer <= 0) {
      const dx = lookTarget.position.x - this.root.position.x;
      const dz = lookTarget.position.z - this.root.position.z;
      const tYaw = Math.atan2(-dx, -dz);
      headLookY = THREE.MathUtils.clamp(shortestAngleDiff(this.yaw, tYaw), -0.58, 0.58);
    }

    if (this.ultAnimTimer > 0) {
      const up = 1 - this.ultAnimTimer / 0.65;
      visRotY = up * Math.PI * 2;
      torsoX = THREE.MathUtils.lerp(0.35, -0.45, up);
      rArmX = THREE.MathUtils.lerp(2.7, -0.85, up);
      rForeX = 0.1;
      rArmZ = -0.65;
      lArmX = THREE.MathUtils.lerp(2.2, -0.4, up);
    } else if (this.warCryAnimTimer > 0 && this.meleeTimer <= 0) {
      const wp = Math.sin((this.warCryAnimTimer / 0.72) * Math.PI);
      torsoX = 0.22 * wp;
      headLookX = 0.35 * wp;
      rArmX = 2.65 * wp;
      rForeX = 0.14;
      rArmZ = -0.35;
      lArmX = 1.15 * wp;
    } else if (this.meleeTimer > 0) {
      const p = 1 - this.meleeTimer / this.meleeDuration;
      if (this.meleeKind === 'heavy' || this.meleeKind === 'counter') {
        visRotY = p * Math.PI * 2;
        rArmX = 1.45;
        rForeX = 0.12;
        rArmZ = -1.1;
      } else {
        torsoY = this.meleeStep % 2 === 0 ? THREE.MathUtils.lerp(0.85, -0.85, p) : THREE.MathUtils.lerp(-0.85, 0.85, p);
        rArmX = THREE.MathUtils.lerp(1.65, -0.55, p);
        rForeX = THREE.MathUtils.lerp(0.7, 0.12, p);
        rArmZ = THREE.MathUtils.lerp(0.85, -0.85, p);
      }
    }

    this.visual.rotation.y = ((this.meleeKind === 'heavy' || this.meleeKind === 'counter') && this.meleeTimer > 0) || this.ultAnimTimer > 0
      ? visRotY
      : THREE.MathUtils.lerp(this.visual.rotation.y, 0, k);

    this.torsoGroup.position.y = 1.06 + breath * 0.01;
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, torsoX, k);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, torsoY, k);
    this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, torsoZ, k);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, headLookY, k);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, headLookX, k);

    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, k);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, k);
    this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, rForeX, k);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, k);
    this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, lForeX, k);

    // Articulated Knee Bend & Stance Weight Shift
    const lLegTarget = this.isMoving && this.isGrounded ? stride : 0.12;
    const rLegTarget = this.isMoving && this.isGrounded ? -stride : -0.14;
    const lShinTarget = this.isMoving && this.isGrounded ? Math.max(0, -stride * 1.15) : -0.14;
    const rShinTarget = this.isMoving && this.isGrounded ? Math.max(0, stride * 1.15) : -0.06;

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, lLegTarget, k);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, rLegTarget, k);
    this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, -Math.abs(lShinTarget), k);
    this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, -Math.abs(rShinTarget), k);

    // Secondary Cloth Dynamics (Scarf, Coat-Tails & Cleaver Crimson Tassel)
    this.clothPhase += dt * (this.isSprinting ? 13 : this.isMoving ? 9 : 3.2);
    const wave = Math.sin(this.clothPhase) * (this.isSprinting ? 0.28 : this.isMoving ? 0.16 : 0.06);
    const airLift = !this.isGrounded ? 0.45 : this.isSprinting ? 0.36 : this.isMoving ? 0.2 : 0.05;
    this.coatTailL.rotation.x = airLift + wave;
    this.coatTailR.rotation.x = airLift - wave;
    this.scarfTail.rotation.x = airLift * 1.15 + Math.cos(this.clothPhase * 1.2) * 0.18;
    if (this.cleaverTassel) {
      const swingKick = this.meleeTimer > 0 ? 0.55 : 0;
      this.cleaverTassel.rotation.x = 0.22 + swingKick + Math.sin(this.clothPhase * 1.45) * 0.28;
      this.cleaverTassel.rotation.z = Math.cos(this.clothPhase * 1.15) * 0.22;
    }
  }
}
