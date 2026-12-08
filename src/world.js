import * as THREE from 'three';

export const ISLAND_RADIUS = 68;
const _tmpP = new THREE.Vector3();
const _tmpC = new THREE.Vector3();

/**
 * Bright Golden-Daylight Free Fire / PUBG-inspired Battleground Island:
 * - Clear sky blue dome with fluffy drifting clouds & crisp golden sunlight (zero muddy fog)
 * - Open grassy plains, rocky ridges, ruined stone watchtowers, tactical low cover walls,
 *   wooden bridges, and ancient Greek-mythic temple compounds
 * - Fast, zero-snag smooth sliding collision against all walls, pillars, and boulders
 * - Visible glowing shrinking Safe Zone cylindrical wall
 */
export class BattlegroundWorld {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    // Light subtle sky-blue horizon haze (keeps bright daylight & crystal-clear readability)
    scene.fog = new THREE.Fog(0xa8d8ff, 95, 220);

    this.colliders = []; // { minX, maxX, minZ, maxZ, height, isLowCover }
    this.clouds = [];
    this.lootSpawns = [];
    this.enemySpawns = [];
    this.barrels = [];
    this.totems = [];
    this.launchPads = [];
    this.foliageClusters = [];
    this.birds = [];
    this.dustMotes = [];
    this.waterRipples = [];
    this.ambientDensity = 1.0;
    this.zoneEnabled = true;

    // Shrinking Safe Zone state
    this.zoneCenter = new THREE.Vector3(0, 0, 0);
    this.zoneRadius = 64;
    this.zoneTargetRadius = 64;
    this.zoneStage = 0;
    this.zoneTimer = 28; // seconds until next shrink
    this.zoneShrinking = false;

    this._buildDaylightSkyAndSun();
    this._buildIslandTerrain();
    this._buildCompoundsAndCover();
    this._buildLivingWorld();
    this._buildLaunchPads();
    this._buildVictoryDais();
    this._buildMagmaBarrels();
    this._buildRunicTotems();
    this._buildSafeZoneWall();
  }

  _buildDaylightSkyAndSun() {
    // 1. Vibrant Clear Blue Daylight Sky Dome
    const skyGeo = new THREE.SphereGeometry(260, 24, 16);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cZenith = new THREE.Color(0x2d8cff);
    const cMid = new THREE.Color(0x7ac4ff);
    const cHorizon = new THREE.Color(0xdcf0ff);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const h = THREE.MathUtils.clamp((pos.getY(i) + 15) / 180, 0, 1);
      if (h < 0.35) tmp.lerpColors(cHorizon, cMid, h / 0.35);
      else tmp.lerpColors(cMid, cZenith, (h - 0.35) / 0.65);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })
    );
    this.root.add(sky);

    // 2. Crisp Golden Daylight Lighting (Strictly 1 HemisphereLight + 1 DirectionalLight Sun for 60 FPS mobile)
    this.hemiLight = new THREE.HemisphereLight(0xdcf2ff, 0x76945a, 1.55);
    this.root.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 2.0);
    this.sunLight.position.set(48, 72, 34);
    this.sunLight.castShadow = true;
    const isMob = typeof window !== 'undefined' && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 820);
    const shRes = isMob ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shRes, shRes);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    const b = 62;
    this.sunLight.shadow.camera.left = -b;
    this.sunLight.shadow.camera.right = b;
    this.sunLight.shadow.camera.top = b;
    this.sunLight.shadow.camera.bottom = -b;
    this.sunLight.shadow.bias = -0.0006;
    this.root.add(this.sunLight);

    // 3. Fluffy White Daylight Clouds
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.84,
      fog: false
    });
    for (let i = 0; i < 14; i++) {
      const cg = new THREE.Group();
      const ang = (i / 14) * Math.PI * 2;
      const dist = 85 + (i % 3) * 32;
      cg.position.set(Math.cos(ang) * dist, 52 + (i % 4) * 7, Math.sin(ang) * dist);
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(6.5 + (p === 1 ? 3 : 0), 1), cloudMat);
        puff.scale.set(1.6, 0.55, 1.1);
        puff.position.set((p - 1) * 7.5, p === 1 ? 1.5 : 0, (p % 2) * 2.2);
        cg.add(puff);
      }
      this.root.add(cg);
      this.clouds.push({ group: cg, speed: 0.4 + (i % 3) * 0.25 });
    }
  }

  _buildIslandTerrain() {
    // Sparkling Turquoise Ocean surrounding the Battleground Island
    const ocean = new THREE.Mesh(
      new THREE.CircleGeometry(245, 36),
      new THREE.MeshStandardMaterial({ color: 0x1b9ce5, roughness: 0.25, metalness: 0.15 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -1.6;
    this.root.add(ocean);

    // Golden Sandy Beach Ring
    const beach = new THREE.Mesh(
      new THREE.CylinderGeometry(ISLAND_RADIUS + 8, ISLAND_RADIUS + 14, 1.8, 40),
      new THREE.MeshStandardMaterial({ color: 0xe8cf92, roughness: 0.9 })
    );
    beach.position.y = -0.98;
    beach.receiveShadow = true;
    this.root.add(beach);

    // Lush Sunlit Grassy Battleground Island Floor (Compact 256x256 Procedural Texture)
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c9447';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(122,174,78,0.34)' : 'rgba(72,118,52,0.34)';
      ctx.fillRect(x, y, 3 + Math.random() * 4, 3 + Math.random() * 4);
    }
    // Dirt crossroads & tactical stone paths
    ctx.strokeStyle = 'rgba(182, 154, 108, 0.55)';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    const grassTex = new THREE.CanvasTexture(c);
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(6, 6);
    grassTex.colorSpace = THREE.SRGBColorSpace;

    const grassMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(ISLAND_RADIUS + 1.5, ISLAND_RADIUS + 4.5, 1.6, 40),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88, metalness: 0.02 })
    );
    grassMesh.position.y = -0.8;
    grassMesh.receiveShadow = true;
    this.root.add(grassMesh);
  }

  _addBoxObstacle(x, y, z, w, h, d, mat, isLowCover = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    this.colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      height: y + h,
      isLowCover
    });
    return mesh;
  }

  _buildCompoundsAndCover() {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xb08a52, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f5b34, roughness: 0.82 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x868c94, roughness: 0.9, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4628, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8c3b, roughness: 0.8, flatShading: true });

    // 1. Central Ancient Sun-Temple Compound (Open Archways so players fight cleanly inside & out)
    const templeCols = [
      [-8, -8], [8, -8], [-8, 8], [8, 8],
      [-8, 0], [8, 0]
    ];
    for (const [cx, cz] of templeCols) {
      this._addBoxObstacle(cx, 0, cz, 1.5, 6.2, 1.5, stoneMat, false);
    }
    // Overhead Stone Architraves (non-blocking overhead!)
    const beamL = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 17.5), trimMat);
    beamL.position.set(-8, 6.6, 0);
    beamL.castShadow = true;
    this.root.add(beamL);
    const beamR = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 17.5), trimMat);
    beamR.position.set(8, 6.6, 0);
    beamR.castShadow = true;
    this.root.add(beamR);

    // Tactical Low Cover Walls inside & around the Central Temple (perfect for Crouch / Peek!)
    this._addBoxObstacle(0, 0, -5.5, 4.6, 1.25, 0.85, stoneMat, true);
    this._addBoxObstacle(0, 0, 5.5, 4.6, 1.25, 0.85, stoneMat, true);
    this.lootSpawns.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-5, 0, -4), new THREE.Vector3(5, 0, 4));

    // 2. Four Cardinal Ruined Watchtower Compounds & Wooden Bridges (North, South, East, West)
    const compounds = [
      { x: 0, z: -34 },
      { x: 0, z: 34 },
      { x: -34, z: 0 },
      { x: 34, z: 0 }
    ];
    for (const cp of compounds) {
      // Open-sided Ruined Stone Watchtower / Bunker (L-walls + low cover sandbag wall)
      this._addBoxObstacle(cp.x - 4.5, 0, cp.z - 4.5, 4.2, 3.6, 0.9, stoneMat, false);
      this._addBoxObstacle(cp.x - 6.1, 0, cp.z - 2.2, 0.9, 3.6, 4.2, stoneMat, false);
      this._addBoxObstacle(cp.x + 4.5, 0, cp.z + 4.5, 4.2, 3.6, 0.9, stoneMat, false);
      this._addBoxObstacle(cp.x + 6.1, 0, cp.z + 2.2, 0.9, 3.6, 4.2, stoneMat, false);
      // Low tactical wooden barricade
      this._addBoxObstacle(cp.x, 0, cp.z, 3.8, 1.15, 0.75, woodMat, true);

      // Decorative Wooden Bridge / Walkway Deck leading into compound
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 7.5), woodMat);
      bridge.position.set(cp.x * 0.62, 0.07, cp.z * 0.62);
      bridge.rotation.y = Math.abs(cp.x) > 1 ? Math.PI / 2 : 0;
      bridge.receiveShadow = true;
      this.root.add(bridge);

      this.lootSpawns.push(
        new THREE.Vector3(cp.x - 3.2, 0, cp.z - 2.6),
        new THREE.Vector3(cp.x + 3.2, 0, cp.z + 2.6)
      );
      this.enemySpawns.push(
        new THREE.Vector3(cp.x + 2, 0, cp.z - 3),
        new THREE.Vector3(cp.x - 2, 0, cp.z + 3)
      );
    }

    // 3. Four Diagonal Rocky Ridges, Low Cover Walls & Sunlit Pine Trees
    const diagonals = [
      { x: -24, z: -24 },
      { x: 24, z: -24 },
      { x: -24, z: 24 },
      { x: 24, z: 24 },
      { x: -46, z: -26 },
      { x: 46, z: -26 },
      { x: -46, z: 26 },
      { x: 46, z: 26 }
    ];
    for (let i = 0; i < diagonals.length; i++) {
      const d = diagonals[i];
      // Rocky Cover Boulder
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), rockMat);
      rock.scale.set(1.2, 0.85, 1.0);
      rock.position.set(d.x, 1.2, d.z);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.root.add(rock);
      this.colliders.push({
        minX: d.x - 2.3,
        maxX: d.x + 2.3,
        minZ: d.z - 2.0,
        maxZ: d.z + 2.0,
        height: 2.6,
        isLowCover: false
      });

      // Low Stone Cover Wall nearby
      this._addBoxObstacle(d.x + 4.8, 0, d.z - 2.5, 3.6, 1.2, 0.75, stoneMat, true);

      // Sunlit Pine Tree
      const tg = new THREE.Group();
      tg.position.set(d.x - 4.5, 0, d.z + 4.2);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 3.6, 7), trunkMat);
      trunk.position.y = 1.8;
      trunk.castShadow = true;
      tg.add(trunk);
      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.6, 7), leafMat);
      crown1.position.y = 5.0;
      crown1.castShadow = true;
      tg.add(crown1);
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.6, 7), leafMat);
      crown2.position.y = 7.4;
      tg.add(crown2);
      this.root.add(tg);
      this.foliageClusters.push({ mesh: crown1, baseRotZ: 0, phase: i * 1.1, amp: 0.035 });
      this.foliageClusters.push({ mesh: crown2, baseRotZ: 0, phase: i * 1.1 + 0.6, amp: 0.05 });

      this.lootSpawns.push(new THREE.Vector3(d.x + 3.2, 0, d.z + 1.5));
      this.enemySpawns.push(new THREE.Vector3(d.x - 2.2, 0, d.z - 4.5));
    }

    // Extra perimeter trees for lush island silhouette
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.14;
      const r = ISLAND_RADIUS - 3.5;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4.2, 6), trunkMat);
      trunk.position.set(tx, 2.1, tz);
      this.root.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 6), leafMat);
      crown.position.set(tx, 5.6, tz);
      this.root.add(crown);
      this.foliageClusters.push({ mesh: crown, baseRotZ: 0, phase: i * 0.7, amp: 0.04 });
    }
  }

  _buildLivingWorld() {
    // 1. Swaying Stylized Grass Tufts scattered across sunlit plains
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4ca644, roughness: 0.85, side: THREE.DoubleSide });
    const bladeGeo = new THREE.ConeGeometry(0.16, 0.68, 4);
    bladeGeo.translate(0, 0.34, 0);
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (i % 3) * 0.25;
      const r = 10 + (i % 7) * 7.8;
      const grp = new THREE.Group();
      grp.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, grassMat);
        blade.position.set((b - 1) * 0.16, 0, (b % 2) * 0.12);
        blade.rotation.z = (b - 1) * 0.22;
        blade.rotation.y = b * 1.1;
        grp.add(blade);
      }
      this.root.add(grp);
      this.foliageClusters.push({ mesh: grp, baseRotZ: 0, phase: i * 0.55, amp: 0.12 });
    }

    // 2. Shimmering Coastal Water Ripples & Sunlit Reflection Rings
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0x9ae9ff,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const rippleGeo = new THREE.RingGeometry(ISLAND_RADIUS + 8.5, ISLAND_RADIUS + 9.2, 36);
    rippleGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const mat = rippleMat.clone();
      const ring = new THREE.Mesh(rippleGeo, mat);
      ring.position.y = -1.52;
      this.root.add(ring);
      this.waterRipples.push({ mesh: ring, mat, phase: i * 2.1 });
    }

    // 3. Drifting Sunlit Pollen / Golden Dust Motes
    const moteGeo = new THREE.OctahedronGeometry(0.06, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(moteGeo, moteMat);
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 44;
      m.position.set(Math.cos(a) * r, 0.8 + Math.random() * 4.2, Math.sin(a) * r);
      this.root.add(m);
      this.dustMotes.push({
        mesh: m,
        baseY: m.position.y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.8
      });
    }

    // 4. High Circling Distant Island Seabirds
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.55, 0.18);
    for (let i = 0; i < 6; i++) {
      const bg = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeo, birdMat);
      wingL.position.x = -0.28;
      const wingR = new THREE.Mesh(wingGeo, birdMat);
      wingR.position.x = 0.28;
      bg.add(wingL, wingR);
      this.root.add(bg);
      this.birds.push({
        grp: bg,
        wingL,
        wingR,
        orbitR: 48 + (i % 3) * 14,
        orbitH: 28 + (i % 4) * 5,
        angle: (i / 6) * Math.PI * 2,
        speed: 0.12 + (i % 2) * 0.04,
        flapPhase: i * 1.4
      });
    }
  }

  _buildLaunchPads() {
    // 4 Free Fire-Style Ancient Cyan-Gold Runic Jump Pads across island quadrants
    const coords = [
      { x: -15, z: -22, label: 'NW RUNIC LAUNCH PAD' },
      { x: 15, z: -22, label: 'NE RUNIC LAUNCH PAD' },
      { x: -15, z: 22, label: 'SW RUNIC LAUNCH PAD' },
      { x: 15, z: 22, label: 'SE RUNIC LAUNCH PAD' }
    ];
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.65, metalness: 0.25 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xc9963b, roughness: 0.35, metalness: 0.78 });
    const runeMat = new THREE.MeshBasicMaterial({ color: 0x28f5ff, side: THREE.DoubleSide });

    for (const c of coords) {
      const grp = new THREE.Group();
      grp.position.set(c.x, 0, c.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.82, 0.22, 8), stoneMat);
      base.position.y = 0.11;
      base.receiveShadow = true;
      grp.add(base);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.09, 6, 16), bronzeMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.23;
      grp.add(rim);

      const coreMat = runeMat.clone();
      const coreDisc = new THREE.Mesh(new THREE.CircleGeometry(1.18, 16), coreMat);
      coreDisc.rotation.x = -Math.PI / 2;
      coreDisc.position.y = 0.24;
      grp.add(coreDisc);

      const updraftRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.045, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85 })
      );
      updraftRing.rotation.x = Math.PI / 2;
      updraftRing.position.y = 0.55;
      grp.add(updraftRing);

      this.root.add(grp);
      this.launchPads.push({
        grp,
        pos: grp.position,
        updraftRing,
        coreMat,
        label: c.label,
        cooldown: 0
      });
    }
  }

  _buildVictoryDais() {
    this.victoryDais = new THREE.Group();
    this.victoryDais.position.set(0, 0, 12);
    this.victoryDais.visible = false;

    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.55, metalness: 0.1 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc83b, roughness: 0.3, metalness: 0.82 });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.32, 12), marbleMat);
    step1.position.y = 0.16;
    step1.receiveShadow = true;
    this.victoryDais.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.95, 0.38, 12), marbleMat);
    step2.position.y = 0.51;
    step2.receiveShadow = true;
    this.victoryDais.add(step2);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.06, 8, 24), goldMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.7;
    this.victoryDais.add(goldRing);

    this.root.add(this.victoryDais);
  }

  setVictoryDaisVisible(visible) {
    if (this.victoryDais) this.victoryDais.visible = Boolean(visible);
  }

  _buildMagmaBarrels() {
    const barrelPositions = [
      [-12, -12], [12, -12], [-12, 12], [12, 12],
      [0, -24], [0, 24], [-24, 0], [24, 0]
    ];
    const bodyGeo = new THREE.CylinderGeometry(0.48, 0.52, 1.25, 12);
    const bandGeo = new THREE.CylinderGeometry(0.53, 0.53, 0.16, 12);
    const capGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.45 });
    const glowBandMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c });
    const warnRingGeo = new THREE.RingGeometry(0.65, 0.85, 20);
    warnRingGeo.rotateX(-Math.PI / 2);

    for (const [bx, bz] of barrelPositions) {
      const grp = new THREE.Group();
      grp.position.set(bx, 0, bz);

      const body = new THREE.Mesh(bodyGeo, barrelMat);
      body.position.y = 0.62;
      body.castShadow = true;
      grp.add(body);

      const b1 = new THREE.Mesh(bandGeo, glowBandMat);
      b1.position.y = 0.35;
      const b2 = new THREE.Mesh(bandGeo, glowBandMat);
      b2.position.y = 0.9;
      const topCap = new THREE.Mesh(capGeo, glowBandMat);
      topCap.position.y = 1.26;
      grp.add(b1, b2, topCap);

      const ring = new THREE.Mesh(
        warnRingGeo,
        new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.position.y = 0.06;
      grp.add(ring);

      this.root.add(grp);
      this.barrels.push({
        grp,
        pos: grp.position,
        alive: true,
        fuseTimer: 0
      });
    }
  }

  _buildRunicTotems() {
    const specs = [
      { kind: 'swiftness', label: 'TOTEM OF SWIFTNESS', color: 0x28f5ff, x: -16, z: -15 },
      { kind: 'fury', label: 'TOTEM OF FURY', color: 0xff6b2b, x: 16, z: -15 },
      { kind: 'vitality', label: 'TOTEM OF VITALITY', color: 0x3ee87a, x: 0, z: 16 }
    ];
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.72 });
    const ringGeo = new THREE.RingGeometry(1.1, 1.35, 24);
    ringGeo.rotateX(-Math.PI / 2);

    for (const sp of specs) {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0, sp.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.0, 6), stoneMat);
      base.position.y = 0.5;
      base.castShadow = true;
      grp.add(base);

      const crystalMat = new THREE.MeshBasicMaterial({ color: sp.color });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
      crystal.position.y = 1.75;
      grp.add(crystal);

      const ringMat = new THREE.MeshBasicMaterial({
        color: sp.color,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.07;
      grp.add(ring);

      this.root.add(grp);
      this.totems.push({
        kind: sp.kind,
        label: sp.label,
        color: sp.color,
        grp,
        crystal,
        crystalMat,
        ringMat,
        pos: grp.position,
        cooldown: 0
      });
    }
  }

  resetProps() {
    for (const b of this.barrels) {
      b.alive = true;
      b.fuseTimer = 0;
      b.grp.visible = true;
    }
    for (const t of this.totems) {
      t.cooldown = 0;
      t.crystal.visible = true;
      t.crystalMat.color.setHex(t.color);
      t.ringMat.opacity = 0.78;
    }
    for (const lp of this.launchPads) {
      lp.cooldown = 0;
    }
    this.setVictoryDaisVisible(false);
  }

  setZoneEnabled(enabled) {
    this.zoneEnabled = Boolean(enabled);
    this.zoneWall.visible = this.zoneEnabled;
    this.zoneRing.visible = this.zoneEnabled;
  }

  _detonateBarrel(barrel, vfx, enemies, audio, onEnemyHit) {
    if (!barrel.alive) return;
    barrel.alive = false;
    barrel.fuseTimer = 0;
    barrel.grp.visible = false;

    const p = barrel.pos;
    vfx?.spawnBurst?.(_tmpP.set(p.x, 0.9, p.z), 30, 'orange', 11, 14);
    vfx?.spawnBurst?.(_tmpP.set(p.x, 1.0, p.z), 18, 'crimson', 9, 12);
    vfx?.spawnRing?.(p, { color: 0xff5a1f, startScale: 0.6, endScale: 6.8, duration: 0.45 });
    vfx?.spawnCallout?.(_tmpC.set(p.x, 2.2, p.z), 'MAGMA BLAST!', 'callout-crit', 0.95);
    audio?.playExplosion?.();

    // Blast all nearby enemies
    for (const e of enemies) {
      if (!e.isAlive()) continue;
      const dist = Math.hypot(e.position.x - p.x, e.position.z - p.z);
      if (dist <= 6.8 + (e.radius || 0.6)) {
        const dmg = Math.round(108 * Math.max(0.45, 1 - dist / 10));
        const res = e.takeHit({
          attackerPos: p,
          damage: dmg,
          stagger: 55,
          isHeadshot: false,
          isHeavy: true,
          breaksGuard: true,
          knockdown: true,
          knockback: 2.2,
          audio
        });
        e.applyBurn?.(4.0, 14);
        onEnemyHit?.(e, res, 'MAGMA BARREL');
      }
    }

    // Chain-detonate nearby barrels after brief 0.14s fuse!
    for (const other of this.barrels) {
      if (!other.alive || other === barrel) continue;
      const d = Math.hypot(other.pos.x - p.x, other.pos.z - p.z);
      if (d <= 6.8 && other.fuseTimer <= 0) {
        other.fuseTimer = 0.14;
      }
    }
  }

  damageBarrelInArea(origin, radius, vfx, enemies, audio, onEnemyHit) {
    let detonated = false;
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (Math.hypot(b.pos.x - origin.x, b.pos.z - origin.z) <= radius + 0.65) {
        this._detonateBarrel(b, vfx, enemies, audio, onEnemyHit);
        detonated = true;
      }
    }
    return detonated;
  }

  hitBarrelPoint(pos, vfx, enemies, audio, onEnemyHit) {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (pos.y <= 1.75 && Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) <= 0.95) {
        this._detonateBarrel(b, vfx, enemies, audio, onEnemyHit);
        return true;
      }
    }
    return false;
  }

  updateProps(dt, elapsed, player, vfx, enemies, audio, onEnemyHit, onBuffToast) {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (b.fuseTimer > 0) {
        b.fuseTimer -= dt;
        if (b.fuseTimer <= 0) {
          this._detonateBarrel(b, vfx, enemies, audio, onEnemyHit);
        }
      }
    }

    for (const t of this.totems) {
      if (t.cooldown > 0) {
        t.cooldown = Math.max(0, t.cooldown - dt);
        t.crystal.position.y = 1.2;
        t.ringMat.opacity = 0.18;
        t.crystalMat.color.setHex(0x4b5563);
        if (t.cooldown === 0) {
          t.crystalMat.color.setHex(t.color);
          t.ringMat.opacity = 0.78;
        }
      } else {
        t.crystal.rotation.y += dt * 1.9;
        t.crystal.position.y = 1.75 + Math.sin(elapsed * 2.8 + t.pos.x) * 0.18;
        t.ringMat.opacity = 0.68 + Math.sin(elapsed * 4.0) * 0.15;

        if (player.isAlive() && Math.hypot(player.position.x - t.pos.x, player.position.z - t.pos.z) < 2.6) {
          t.cooldown = 40;
          player.activateTotemBuff?.(t.kind, 25);
          audio?.playUpgrade?.();
          vfx?.spawnRing?.(t.pos, { color: t.color, startScale: 0.6, endScale: 4.5, duration: 0.45 });
          vfx?.spawnBurst?.(_tmpP.set(t.pos.x, 1.5, t.pos.z), 18, t.kind === 'fury' ? 'orange' : t.kind === 'vitality' ? 'gold' : 'cyan', 7.5);
          vfx?.spawnCallout?.(_tmpC.set(t.pos.x, 2.5, t.pos.z), `${t.label} (25s)!`, 'callout-frost', 1.2);
          onBuffToast?.(`${t.label} ACTIVE · 25s!`);
        }
      }
    }

    // Ancient Runic Launch Pads
    for (const lp of this.launchPads) {
      if (lp.cooldown > 0) lp.cooldown = Math.max(0, lp.cooldown - dt);
      const ready = lp.cooldown <= 0;
      lp.updraftRing.position.y = ready ? 0.35 + ((elapsed * 1.8) % 1.0) * 1.15 : 0.25;
      lp.updraftRing.scale.setScalar(ready ? 0.85 + Math.sin(elapsed * 6) * 0.14 : 0.65);
      lp.coreMat.color.setHex(ready ? 0x28f5ff : 0x516075);

      if (
        ready &&
        player.isAlive() &&
        player.position.y < 1.0 &&
        !player.launchAirborne &&
        Math.hypot(player.position.x - lp.pos.x, player.position.z - lp.pos.z) <= 2.15
      ) {
        lp.cooldown = 3.5;
        player.triggerLaunchPad?.(lp.pos);
        audio?.playLaunchPad?.();
        vfx?.spawnRing?.(lp.pos, { color: 0x28f5ff, startScale: 0.6, endScale: 4.8, duration: 0.45 });
        vfx?.spawnRing?.(lp.pos, { color: 0xffd24a, startScale: 0.4, endScale: 3.4, duration: 0.38 });
        vfx?.spawnCallout?.(_tmpC.set(lp.pos.x, 2.2, lp.pos.z), 'RUNIC LAUNCH! SLAM [ATK/HEAVY]', 'callout-frost', 1.25);
      }
    }
  }

  getPropBlips() {
    const out = [];
    for (const b of this.barrels) {
      if (b.alive) out.push({ x: b.pos.x, z: b.pos.z, kind: 'barrel' });
    }
    for (const t of this.totems) {
      out.push({ x: t.pos.x, z: t.pos.z, kind: t.cooldown <= 0 ? 'totem' : 'totem_cd', color: t.color });
    }
    for (const lp of this.launchPads) {
      out.push({ x: lp.pos.x, z: lp.pos.z, kind: 'pad' });
    }
    return out;
  }

  _buildSafeZoneWall() {
    // Glowing Blue/Gold Translucent Battle Royale Safe Zone Cylinder
    const geo = new THREE.CylinderGeometry(1, 1, 34, 48, 1, true);
    this.zoneMat = new THREE.MeshBasicMaterial({
      color: 0x38b6ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.zoneWall = new THREE.Mesh(geo, this.zoneMat);
    this.zoneWall.position.y = 17;
    this.root.add(this.zoneWall);

    // Bright Ground Ring marking exact Safe Zone perimeter
    this.zoneRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1.0, 64),
      new THREE.MeshBasicMaterial({ color: 0x76ecff, side: THREE.DoubleSide })
    );
    this.zoneRing.rotation.x = -Math.PI / 2;
    this.zoneRing.position.y = 0.08;
    this.root.add(this.zoneRing);
  }

  resetZone() {
    this.zoneCenter.set(0, 0, 0);
    this.zoneRadius = 64;
    this.zoneTargetRadius = 64;
    this.zoneStage = 0;
    this.zoneTimer = 26;
    this.zoneShrinking = false;
    this._syncZoneVisuals();
  }

  _syncZoneVisuals() {
    this.zoneWall.position.x = this.zoneCenter.x;
    this.zoneWall.position.z = this.zoneCenter.z;
    this.zoneWall.scale.set(this.zoneRadius, 1, this.zoneRadius);
    this.zoneRing.position.x = this.zoneCenter.x;
    this.zoneRing.position.z = this.zoneCenter.z;
    this.zoneRing.scale.setScalar(this.zoneRadius);
  }

  isOutsideZone(pos) {
    const dx = pos.x - this.zoneCenter.x;
    const dz = pos.z - this.zoneCenter.z;
    return dx * dx + dz * dz > this.zoneRadius * this.zoneRadius;
  }

  /**
   * Smooth sliding circle-vs-AABB collision so players & enemies glide cleanly along cover walls!
   */
  resolveObstacles(pos, radius = 0.55) {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (pos.y > c.height - 0.15) continue; // Jumped cleanly over low cover!
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Center inside box -> push out along shortest axis
          const dl = Math.abs(pos.x - c.minX);
          const dr = Math.abs(c.maxX - pos.x);
          const dt = Math.abs(pos.z - c.minZ);
          const db = Math.abs(c.maxZ - pos.z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos.x = c.minX - radius;
          else if (m === dr) pos.x = c.maxX + radius;
          else if (m === dt) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }

    // Clamp cleanly inside island shoreline
    const r = Math.hypot(pos.x, pos.z);
    if (r > ISLAND_RADIUS) {
      const s = ISLAND_RADIUS / r;
      pos.x *= s;
      pos.z *= s;
    }
  }

  /** Checks if a projectile hits any solid wall/boulder. */
  hitObstaclePoint(pos) {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (pos.y <= c.height && pos.x >= c.minX && pos.x <= c.maxX && pos.z >= c.minZ && pos.z <= c.maxZ) {
        return true;
      }
    }
    return false;
  }

  setQuality(fast) {
    this.sunLight.castShadow = !fast;
    this.setAmbientDensity(fast ? 0.35 : 1.0);
  }

  setShadowResolution(res) {
    if (!this.sunLight?.shadow) return;
    if (this.sunLight.shadow.mapSize.width !== res) {
      this.sunLight.shadow.mapSize.set(res, res);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  setAmbientDensity(density = 1.0) {
    this.ambientDensity = Math.max(0.2, Math.min(1.0, density));
    const maxMotes = Math.floor(this.dustMotes.length * this.ambientDensity);
    for (let i = 0; i < this.dustMotes.length; i++) {
      this.dustMotes[i].mesh.visible = i < maxMotes;
    }
    const maxBirds = this.ambientDensity < 0.5 ? 2 : this.birds.length;
    for (let i = 0; i < this.birds.length; i++) {
      this.birds[i].grp.visible = i < maxBirds;
    }
  }

  update(dt, elapsed, onZoneShrinkStart) {
    // Gentle cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].group.position.x += this.clouds[i].speed * dt;
      if (this.clouds[i].group.position.x > 160) this.clouds[i].group.position.x = -160;
    }

    // Living Sunlit World: wind-swaying foliage, shimmering coastal water, drifting pollen, soaring birds
    for (let i = 0; i < this.foliageClusters.length; i++) {
      const f = this.foliageClusters[i];
      f.mesh.rotation.z = f.baseRotZ + Math.sin(elapsed * 1.85 + f.phase) * f.amp;
      f.mesh.rotation.x = Math.cos(elapsed * 1.35 + f.phase * 0.7) * (f.amp * 0.65);
    }
    for (let i = 0; i < this.waterRipples.length; i++) {
      const w = this.waterRipples[i];
      const wave = ((elapsed * 0.28 + w.phase) % 1.0);
      w.mesh.scale.setScalar(1.0 + wave * 0.22);
      w.mat.opacity = (1 - wave) * 0.42;
    }
    for (let i = 0; i < this.dustMotes.length; i++) {
      const m = this.dustMotes[i];
      if (!m.mesh.visible) continue;
      m.mesh.position.y = m.baseY + Math.sin(elapsed * m.speed + m.phase) * 0.65;
      m.mesh.rotation.y += dt * 1.4;
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      if (!b.grp.visible) continue;
      b.angle += b.speed * dt;
      const bx = Math.cos(b.angle) * b.orbitR;
      const bz = Math.sin(b.angle) * b.orbitR;
      b.grp.position.set(bx, b.orbitH + Math.sin(elapsed * 0.9 + b.flapPhase) * 1.4, bz);
      b.grp.rotation.y = -b.angle;
      const flap = Math.sin(elapsed * 7.5 + b.flapPhase) * 0.42;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }

    if (!this.zoneEnabled) return;

    // Safe Zone Shrinking Cycle (64m -> 44m -> 28m -> 16m final circle)
    const radii = [44, 28, 16];
    if (!this.zoneShrinking) {
      if (this.zoneStage < radii.length) {
        this.zoneTimer -= dt;
        if (this.zoneTimer <= 0) {
          this.zoneShrinking = true;
          this.zoneTargetRadius = radii[this.zoneStage];
          this.zoneStage++;
          onZoneShrinkStart?.(this.zoneStage, this.zoneTargetRadius);
        }
      }
    } else {
      const shrinkSpeed = 2.6;
      this.zoneRadius = Math.max(this.zoneTargetRadius, this.zoneRadius - shrinkSpeed * dt);
      if (this.zoneRadius <= this.zoneTargetRadius + 0.05) {
        this.zoneRadius = this.zoneTargetRadius;
        this.zoneShrinking = false;
        this.zoneTimer = 24;
      }
      this._syncZoneVisuals();
    }

    this.zoneMat.opacity = 0.2 + Math.sin(elapsed * 3.0) * 0.04;
  }
}
