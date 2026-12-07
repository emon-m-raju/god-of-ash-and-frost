import * as THREE from 'three';

export const ISLAND_RADIUS = 68;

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

    // 2. Crisp Golden Daylight Lighting (Zero pitch-black shadows!)
    this.hemiLight = new THREE.HemisphereLight(0xd9f0ff, 0x6f8f54, 1.35);
    this.root.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.85);
    this.sunLight.position.set(48, 72, 34);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    const b = 62;
    this.sunLight.shadow.camera.left = -b;
    this.sunLight.shadow.camera.right = b;
    this.sunLight.shadow.camera.top = b;
    this.sunLight.shadow.camera.bottom = -b;
    this.sunLight.shadow.bias = -0.0006;
    this.root.add(this.sunLight);

    // Subtle cool sky fill light so shaded sides of characters stay super crisp
    const fillLight = new THREE.DirectionalLight(0x9ed4ff, 0.55);
    fillLight.position.set(-40, 28, -42);
    this.root.add(fillLight);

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

    // Lush Sunlit Grassy Battleground Island Floor (Procedural Canvas Texture for rich detail!)
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c9447';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(122,174,78,0.34)' : 'rgba(72,118,52,0.34)';
      ctx.fillRect(x, y, 5 + Math.random() * 8, 5 + Math.random() * 8);
    }
    // Dirt crossroads & tactical stone paths
    ctx.strokeStyle = 'rgba(182, 154, 108, 0.55)';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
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
    }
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
  }

  update(dt, elapsed, onZoneShrinkStart) {
    // Gentle cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].group.position.x += this.clouds[i].speed * dt;
      if (this.clouds[i].group.position.x > 160) this.clouds[i].group.position.x = -160;
    }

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
