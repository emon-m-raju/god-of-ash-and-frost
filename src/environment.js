import * as THREE from 'three';
import {
  createArenaFloorTextures,
  createColumnTexture,
  createGlowSpriteTexture,
  createSnowSpriteTexture
} from './textures.js';

export const ARENA_RADIUS = 20.6;

/**
 * Builds the Greek Fire Temple arena surrounded by snow-dusted mountain peaks,
 * twilight sky dome, mist layers, flickering braziers, and balanced readable lighting.
 */
export function buildEnvironment(scene) {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // Atmospheric twilight mist fog (readable contrast, never pitch-black)
  scene.fog = new THREE.FogExp2(0x28344c, 0.0062);

  // 1. Gradient Twilight Sky Dome
  const skyGeo = new THREE.SphereGeometry(260, 24, 16);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cZenith = new THREE.Color(0x18233a);
  const cMid = new THREE.Color(0x314568);
  const cHorizon = new THREE.Color(0x7d4c3e);
  const tempColor = new THREE.Color();

  for (let i = 0; i < skyPos.count; i++) {
    const y = skyPos.getY(i);
    const h = THREE.MathUtils.clamp((y + 30) / 230, 0, 1);
    if (h < 0.28) {
      tempColor.lerpColors(cHorizon, cMid, h / 0.28);
    } else {
      tempColor.lerpColors(cMid, cZenith, (h - 0.28) / 0.72);
    }
    skyColors[i * 3] = tempColor.r;
    skyColors[i * 3 + 1] = tempColor.g;
    skyColors[i * 3 + 2] = tempColor.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false
  });
  envGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Balanced Readable Lighting (Warm fire + cool mountain dusk + rim)
  const hemiLight = new THREE.HemisphereLight(0x9cbcf2, 0x7c533c, 1.35);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffdcb0, 1.75);
  keyLight.position.set(22, 34, 18);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 92;
  const sBound = 26;
  keyLight.shadow.camera.left = -sBound;
  keyLight.shadow.camera.right = sBound;
  keyLight.shadow.camera.top = sBound;
  keyLight.shadow.camera.bottom = -sBound;
  keyLight.shadow.bias = -0.0007;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7bb4ff, 0.92);
  rimLight.position.set(-24, 18, -26);
  scene.add(rimLight);

  // 3. Fire Temple Stone Deck & Glowing Ember Curb
  const { map: floorMap, emissiveMap: floorEmissive } = createArenaFloorTextures();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    emissiveMap: floorEmissive,
    emissive: new THREE.Color(0xff6b1f),
    emissiveIntensity: 1.35,
    roughness: 0.82,
    metalness: 0.08
  });

  const floorGeo = new THREE.CylinderGeometry(23.2, 24.4, 2.2, 32);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -1.1;
  floorMesh.receiveShadow = true;
  envGroup.add(floorMesh);

  // Basalt Temple Cliff Pedestal under the deck
  const cliffPedestalMat = new THREE.MeshStandardMaterial({
    color: 0x2b2e3a,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: true
  });
  const pedestalGeo = new THREE.CylinderGeometry(24.2, 19.5, 22, 16);
  const pedestal = new THREE.Mesh(pedestalGeo, cliffPedestalMat);
  pedestal.position.y = -13.1;
  envGroup.add(pedestal);

  // Outer Glowing Lava Channel Ring
  const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff6e1e });
  const lavaRingGeo = new THREE.TorusGeometry(22.1, 0.28, 8, 48);
  const lavaRing = new THREE.Mesh(lavaRingGeo, lavaMat);
  lavaRing.rotation.x = Math.PI / 2;
  lavaRing.position.y = 0.04;
  envGroup.add(lavaRing);

  // Low perimeter stone curb segments (visual boundary with open gaps)
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0x525766,
    roughness: 0.85,
    metalness: 0.1,
    flatShading: true
  });
  const curbGeo = new THREE.BoxGeometry(3.2, 0.45, 0.9);
  for (let i = 0; i < 24; i++) {
    if (i % 4 === 0) continue; // Keep open ceremonial vistas
    const a = (i / 24) * Math.PI * 2;
    const curb = new THREE.Mesh(curbGeo, stoneTrimMat);
    curb.position.set(Math.cos(a) * 22.8, 0.22, Math.sin(a) * 22.8);
    curb.rotation.y = -a + Math.PI / 2;
    curb.castShadow = true;
    curb.receiveShadow = true;
    envGroup.add(curb);
  }

  // 4. Weathered Greek Temple Columns & Broken Architraves
  const colTex = createColumnTexture();
  const colMat = new THREE.MeshStandardMaterial({
    map: colTex,
    roughness: 0.84,
    metalness: 0.06
  });

  const baseGeo = new THREE.BoxGeometry(2.1, 0.65, 2.1);
  const capitalGeo = new THREE.BoxGeometry(2.2, 0.6, 2.2);
  const fullShaftGeo = new THREE.CylinderGeometry(0.72, 0.84, 7.6, 12);
  const brokenShaftGeo = new THREE.CylinderGeometry(0.75, 0.84, 4.2, 12);
  const shortShaftGeo = new THREE.CylinderGeometry(0.78, 0.84, 2.3, 12);
  const lintelGeo = new THREE.BoxGeometry(6.8, 0.95, 1.75);

  const columnCount = 12;
  const colPositions = [];
  for (let i = 0; i < columnCount; i++) {
    const a = (i / columnCount) * Math.PI * 2 + 0.12;
    const r = 23.0;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    colPositions.push({ x, z, a, intact: i % 3 !== 1 });

    const colGroup = new THREE.Group();
    colGroup.position.set(x, 0, z);
    colGroup.rotation.y = -a;

    const plinth = new THREE.Mesh(baseGeo, stoneTrimMat);
    plinth.position.y = 0.32;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    colGroup.add(plinth);

    if (i % 3 === 1) {
      // Broken weathered column stump
      const stump = new THREE.Mesh(i % 2 === 0 ? brokenShaftGeo : shortShaftGeo, colMat);
      const h = i % 2 === 0 ? 4.2 : 2.3;
      stump.position.y = 0.65 + h * 0.5;
      stump.rotation.z = (i % 2 === 0 ? 0.04 : -0.05);
      stump.castShadow = true;
      stump.receiveShadow = true;
      colGroup.add(stump);
    } else {
      const shaft = new THREE.Mesh(fullShaftGeo, colMat);
      shaft.position.y = 0.65 + 3.8;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      colGroup.add(shaft);

      const cap = new THREE.Mesh(capitalGeo, stoneTrimMat);
      cap.position.y = 0.65 + 7.6 + 0.3;
      cap.castShadow = true;
      colGroup.add(cap);
    }

    envGroup.add(colGroup);
  }

  // Connect adjacent intact columns with stone temple architrave beams
  for (let i = 0; i < columnCount; i++) {
    const next = (i + 1) % columnCount;
    if (colPositions[i].intact && colPositions[next].intact) {
      const p1 = colPositions[i];
      const p2 = colPositions[next];
      const midX = (p1.x + p2.x) * 0.5;
      const midZ = (p1.z + p2.z) * 0.5;
      const beam = new THREE.Mesh(lintelGeo, stoneTrimMat);
      beam.position.set(midX, 8.95, midZ);
      beam.rotation.y = Math.atan2(p2.x - p1.x, p2.z - p1.z) + Math.PI / 2;
      beam.castShadow = true;
      envGroup.add(beam);
    }
  }

  // 5. Temple Fire Braziers + Dynamic Flames & Lights
  const glowTex = createGlowSpriteTexture();
  const brazierBowlGeo = new THREE.CylinderGeometry(0.95, 0.55, 0.85, 8);
  const brazierStemGeo = new THREE.CylinderGeometry(0.42, 0.62, 1.3, 8);
  const coalGeo = new THREE.DodecahedronGeometry(0.68, 0);
  const flameGeo = new THREE.ConeGeometry(0.55, 1.65, 7);

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x5c4430,
    roughness: 0.52,
    metalness: 0.65
  });
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff5412 });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2b,
    transparent: true,
    opacity: 0.88
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe488,
    transparent: true,
    opacity: 0.95
  });

  const braziers = [];
  const fireLights = [];
  const brazierCount = 6;
  for (let i = 0; i < brazierCount; i++) {
    const a = (i / brazierCount) * Math.PI * 2 + Math.PI / 6;
    const r = 21.35;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;

    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0, bz);

    const stem = new THREE.Mesh(brazierStemGeo, bronzeMat);
    stem.position.y = 0.65;
    stem.castShadow = true;
    bGroup.add(stem);

    const bowl = new THREE.Mesh(brazierBowlGeo, bronzeMat);
    bowl.position.y = 1.5;
    bowl.castShadow = true;
    bGroup.add(bowl);

    const coals = new THREE.Mesh(coalGeo, coalMat);
    coals.scale.set(1, 0.45, 1);
    coals.position.y = 1.88;
    bGroup.add(coals);

    const flameOuter = new THREE.Mesh(flameGeo, flameOuterMat);
    flameOuter.position.y = 2.6;
    bGroup.add(flameOuter);

    const flameCore = new THREE.Mesh(flameGeo, flameCoreMat);
    flameCore.scale.set(0.55, 0.72, 0.55);
    flameCore.position.y = 2.45;
    bGroup.add(flameCore);

    const spriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff933b,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(spriteMat);
    halo.position.y = 2.55;
    halo.scale.set(4.2, 4.2, 1);
    bGroup.add(halo);

    envGroup.add(bGroup);
    braziers.push({ flameOuter, flameCore, halo, phase: i * 1.37 });

    // Place 3 warm PointLights on alternating braziers for crisp fire illumination + fast mobile FPS
    if (i % 2 === 0) {
      const pLight = new THREE.PointLight(0xff7d29, 42, 30, 1.45);
      pLight.position.set(bx * 0.94, 3.1, bz * 0.94);
      scene.add(pLight);
      fireLights.push({ light: pLight, baseIntensity: 42, phase: i * 1.9 });
    }
  }

  // 6. Surrounding Snow-Dusted Mountain Peaks & Rocky Cliffs
  buildMountainRings(envGroup);

  // 7. Soft Valley Mist Layers around the temple cliffs
  const mistGroup = new THREE.Group();
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0x8eaad6,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mistRing1 = new THREE.Mesh(new THREE.RingGeometry(27, 74, 36), mistMat);
  mistRing1.rotation.x = -Math.PI / 2;
  mistRing1.position.y = -7.5;
  mistGroup.add(mistRing1);

  const mistRing2 = new THREE.Mesh(new THREE.RingGeometry(40, 118, 36), mistMat);
  mistRing2.rotation.x = -Math.PI / 2;
  mistRing2.position.y = -13;
  mistGroup.add(mistRing2);
  envGroup.add(mistGroup);

  // 8. Ambient Rising Fire Embers (lightweight shared Points buffer)
  const emberCount = 72;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberData = [];
  for (let i = 0; i < emberCount; i++) {
    const bIdx = i % brazierCount;
    const a = (bIdx / brazierCount) * Math.PI * 2 + Math.PI / 6;
    const baseR = 21.35 + (Math.random() - 0.5) * 1.4;
    const x = Math.cos(a) * baseR;
    const z = Math.sin(a) * baseR;
    const y = 2.0 + Math.random() * 8.5;
    emberPositions[i * 3] = x;
    emberPositions[i * 3 + 1] = y;
    emberPositions[i * 3 + 2] = z;
    emberData.push({
      bx: Math.cos(a) * 21.35,
      bz: Math.sin(a) * 21.35,
      speed: 1.4 + Math.random() * 1.8,
      driftPhase: Math.random() * Math.PI * 2
    });
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffa63b,
    size: 0.48,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  envGroup.add(emberPoints);

  // 9. Distant falling mountain snow (single lightweight Points buffer)
  const snowCount = 220;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowData = [];
  for (let i = 0; i < snowCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 26 + Math.random() * 70;
    snowPositions[i * 3] = Math.cos(a) * r;
    snowPositions[i * 3 + 1] = 1 + Math.random() * 46;
    snowPositions[i * 3 + 2] = Math.sin(a) * r;
    snowData.push({
      fall: 1.1 + Math.random() * 1.5,
      sway: 0.4 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2
    });
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: createSnowSpriteTexture(),
    color: 0xeef6ff,
    size: 0.72,
    transparent: true,
    opacity: 0.8,
    depthWrite: false
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  envGroup.add(snowPoints);

  // 10. Destructible Ancient Greek Temple Urns (Drop Health Orbs or Bonus Ember Shards!)
  const urnClayMat = new THREE.MeshStandardMaterial({
    color: 0x8b4e34,
    roughness: 0.72,
    metalness: 0.14
  });
  const urnGoldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a046,
    roughness: 0.36,
    metalness: 0.8
  });
  const urnHealGlowMat = new THREE.MeshBasicMaterial({ color: 0x4dff88 });
  const urnEmberGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });

  // Sculpted Amphora Vase Profile via LatheGeometry
  const urnPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.02),
    new THREE.Vector2(0.22, 0.14),
    new THREE.Vector2(0.42, 0.48),
    new THREE.Vector2(0.44, 0.74),
    new THREE.Vector2(0.26, 0.98),
    new THREE.Vector2(0.22, 1.12),
    new THREE.Vector2(0.32, 1.24),
    new THREE.Vector2(0.26, 1.26)
  ];
  const urnBodyGeo = new THREE.LatheGeometry(urnPts, 12);
  const urnBandGeo = new THREE.TorusGeometry(0.43, 0.032, 6, 16);
  const urnHandleGeo = new THREE.TorusGeometry(0.14, 0.025, 6, 10, Math.PI);

  const urns = [];
  const urnCount = 8;
  for (let i = 0; i < urnCount; i++) {
    const a = (i / urnCount) * Math.PI * 2 + 0.38;
    const r = 17.6 + (i % 2) * 1.4;
    const ux = Math.cos(a) * r;
    const uz = Math.sin(a) * r;
    const lootType = i % 2 === 0 ? 'heal' : 'ember';

    const uGroup = new THREE.Group();
    uGroup.position.set(ux, 0, uz);

    const body = new THREE.Mesh(urnBodyGeo, urnClayMat);
    body.castShadow = true;
    body.receiveShadow = true;
    uGroup.add(body);

    const band = new THREE.Mesh(urnBandGeo, lootType === 'heal' ? urnHealGlowMat : urnEmberGlowMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.64;
    uGroup.add(band);

    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(urnHandleGeo, urnGoldTrimMat);
      handle.position.set(side * 0.3, 0.92, 0);
      handle.rotation.z = side * -Math.PI * 0.5;
      uGroup.add(handle);
    }

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: lootType === 'heal' ? 0x52ff92 : 0xffb84d,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 0.72;
    halo.scale.set(1.6, 1.6, 1);
    uGroup.add(halo);

    envGroup.add(uGroup);
    urns.push({
      group: uGroup,
      halo,
      position: uGroup.position,
      lootType,
      intact: true,
      phase: i * 1.15
    });
  }

  function resetUrns() {
    for (const u of urns) {
      u.intact = true;
      u.group.visible = true;
      u.group.scale.setScalar(1);
    }
  }

  function hitUrnsInRadius(pos, radius, onSmash) {
    let smashed = 0;
    const r2 = (radius + 0.62) * (radius + 0.62);
    for (const u of urns) {
      if (!u.intact) continue;
      const dx = u.position.x - pos.x;
      const dz = u.position.z - pos.z;
      if (dx * dx + dz * dz <= r2) {
        u.intact = false;
        u.group.visible = false;
        smashed++;
        onSmash?.(u);
      }
    }
    return smashed;
  }

  let activeEmbers = emberCount;
  let activeSnow = snowCount;

  /**
   * Animates brazier flames, warm fire light flicker, lava rim pulse, and rising embers.
   */
  function update(dt, elapsed) {
    // Lava rim subtle breathing
    floorMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 2.4) * 0.22;

    // Brazier flame animation
    for (let i = 0; i < braziers.length; i++) {
      const b = braziers[i];
      const f1 = Math.sin(elapsed * 11.5 + b.phase) * 0.12;
      const f2 = Math.cos(elapsed * 16.0 + b.phase * 1.7) * 0.09;
      b.flameOuter.scale.set(1 + f2 * 0.7, 1 + f1, 1 - f2 * 0.7);
      b.flameOuter.rotation.y = elapsed * 2.2 + b.phase;
      b.flameCore.scale.set(0.55 - f2 * 0.4, 0.72 + f1 * 0.8, 0.55 + f2 * 0.4);
      b.halo.scale.set(4.1 + f1 * 2.4, 4.1 + f1 * 2.4, 1);
    }

    for (let i = 0; i < fireLights.length; i++) {
      const fl = fireLights[i];
      const flicker =
        Math.sin(elapsed * 9.3 + fl.phase) * 3.8 +
        Math.sin(elapsed * 18.7 + fl.phase * 2.1) * 2.1;
      fl.light.intensity = fl.baseIntensity + flicker;
    }

    // Rising ember sparks
    const posArr = emberGeo.attributes.position.array;
    for (let i = 0; i < activeEmbers; i++) {
      const ed = emberData[i];
      let y = posArr[i * 3 + 1] + ed.speed * dt;
      if (y > 11.5) {
        y = 2.0 + Math.random() * 0.7;
        posArr[i * 3] = ed.bx + (Math.random() - 0.5) * 0.9;
        posArr[i * 3 + 2] = ed.bz + (Math.random() - 0.5) * 0.9;
      } else {
        posArr[i * 3] += Math.sin(elapsed * 3.0 + ed.driftPhase) * 0.45 * dt;
        posArr[i * 3 + 2] += Math.cos(elapsed * 2.7 + ed.driftPhase) * 0.45 * dt;
      }
      posArr[i * 3 + 1] = y;
    }
    emberGeo.attributes.position.needsUpdate = true;

    // Falling mountain snow
    const snowArr = snowGeo.attributes.position.array;
    for (let i = 0; i < activeSnow; i++) {
      const sd = snowData[i];
      let y = snowArr[i * 3 + 1] - sd.fall * dt;
      if (y < 0.5) {
        y = 44 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2;
        const r = 26 + Math.random() * 70;
        snowArr[i * 3] = Math.cos(a) * r;
        snowArr[i * 3 + 2] = Math.sin(a) * r;
      } else {
        snowArr[i * 3] += Math.sin(elapsed * 0.7 + sd.phase) * sd.sway * dt;
        snowArr[i * 3 + 2] += Math.cos(elapsed * 0.6 + sd.phase) * sd.sway * dt;
      }
      snowArr[i * 3 + 1] = y;
    }
    snowGeo.attributes.position.needsUpdate = true;

    mistRing1.rotation.z = elapsed * 0.015;
    mistRing2.rotation.z = -elapsed * 0.01;

    // Gentle glowing pulse on intact temple urns
    for (let i = 0; i < urns.length; i++) {
      const u = urns[i];
      if (!u.intact) continue;
      const pulse = 1.45 + Math.sin(elapsed * 3.4 + u.phase) * 0.25;
      u.halo.scale.set(pulse, pulse, 1);
    }
  }

  /**
   * GFX FAST mode: fewer embers/snow, no mist layers, no shadows, fewer dynamic lights.
   */
  function setQuality(fast) {
    activeEmbers = fast ? 30 : emberCount;
    activeSnow = fast ? 80 : snowCount;
    emberGeo.setDrawRange(0, activeEmbers);
    snowGeo.setDrawRange(0, activeSnow);
    mistGroup.visible = !fast;
    keyLight.castShadow = !fast;
    hemiLight.intensity = fast ? 1.55 : 1.35;
    for (let i = 1; i < fireLights.length; i++) {
      fireLights[i].light.visible = !fast;
    }
  }

  return { update, setQuality, resetUrns, hitUrnsInRadius };
}

/**
 * Generates two dramatic concentric rings of stylized low-poly snow-dusted mountains.
 */
function buildMountainRings(parent) {
  const mountainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true
  });

  const cRockDark = new THREE.Color(0x283244);
  const cRockMid = new THREE.Color(0x46546b);
  const cSnow = new THREE.Color(0xdce8f7);
  const tmp = new THREE.Color();

  const createPeak = (radius, height, radialSegs, snowThreshold) => {
    const geo = new THREE.ConeGeometry(radius, height, radialSegs, 4);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // Slight organic vertex displacement on sides so peaks feel jagged & natural
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const hNorm = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1);
      if (hNorm > 0.05 && hNorm < 0.95) {
        const jitter = 1 + Math.sin(x * 0.25 + z * 0.19) * 0.16;
        x *= jitter;
        z *= jitter;
        pos.setXYZ(i, x, y, z);
      }

      if (hNorm > snowThreshold) {
        const t = THREE.MathUtils.clamp((hNorm - snowThreshold) / (1 - snowThreshold), 0, 1);
        tmp.lerpColors(cRockMid, cSnow, Math.pow(t, 0.7));
      } else {
        tmp.lerpColors(cRockDark, cRockMid, hNorm / snowThreshold);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };

  // Inner rocky cliffs & foothills
  const innerCount = 16;
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * Math.PI * 2 + (i % 2) * 0.12;
    const dist = 54 + (i % 3) * 7;
    const h = 28 + (i % 4) * 7;
    const r = 16 + (i % 3) * 4;
    const peak = new THREE.Mesh(createPeak(r, h, 7, 0.62), mountainMat);
    peak.position.set(Math.cos(a) * dist, -18 + h * 0.35, Math.sin(a) * dist);
    peak.rotation.y = i * 1.1;
    parent.add(peak);
  }

  // Towering distant snow-capped mountain range
  const outerCount = 22;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + 0.08;
    const dist = 104 + (i % 3) * 16;
    const h = 64 + (i % 5) * 14;
    const r = 32 + (i % 4) * 6;
    const peak = new THREE.Mesh(createPeak(r, h, 8, 0.48), mountainMat);
    peak.position.set(Math.cos(a) * dist, -20 + h * 0.42, Math.sin(a) * dist);
    peak.rotation.y = i * 0.85;
    parent.add(peak);
  }
}

