import * as THREE from 'three';
import { createGlowSpriteTexture, createSnowSpriteTexture } from './textures.js';

export const OPEN_WORLD_RADIUS = 27.5;

export const REGIONS = {
  forest: {
    id: 'forest',
    name: 'Whispering Forest',
    coreName: 'Nature Core',
    coreId: 'nature',
    coreColor: 0x4dff88,
    skyZenith: 0x1a3832,
    skyMid: 0x356452,
    skyHorizon: 0x8db88c,
    fogColor: 0x2a453a,
    fogDensity: 0.007,
    groundColor: 0x2c422c,
    accentColor: 0x4be382,
    weather: 'rain',
    npc: {
      name: 'Elder Lyra',
      role: 'Forest Keeper',
      greeting: 'The Nature Core pulses in the deep grove. Claim it—but beware, every Core taken wakes the Void.',
      questId: 'quest_forest',
      questTitle: 'Cleanse the Grove',
      questDesc: 'Defeat 4 Forest Stalkers or the Briar Golem in Whispering Forest.',
      questGoal: 4,
      rewardXp: 120,
      rewardShards: 35,
      rewardOre: 3
    },
    miniBossName: 'BRIAR GOLEM',
    mainBossName: 'SYLVAN GUARDIAN',
    bossVariant: 'titan',
    enemyTheme: 'forest',
    neighbors: ['desert', 'ocean']
  },
  desert: {
    id: 'desert',
    name: 'Scorched Desert',
    coreName: 'Fire Core',
    coreId: 'fire',
    coreColor: 0xff6e24,
    skyZenith: 0x422114,
    skyMid: 0x8f4422,
    skyHorizon: 0xe39b56,
    fogColor: 0x6e4228,
    fogDensity: 0.0082,
    groundColor: 0x8f6638,
    accentColor: 0xff7a2f,
    weather: 'sandstorm',
    npc: {
      name: 'Nomad Tariq',
      role: 'Sun-Temple Seeker',
      greeting: 'The Pyre Pharaoh guards the Fire Core beneath these dunes. Watch for his blinding magma surges!',
      questId: 'quest_desert',
      questTitle: 'Sands of Fury',
      questDesc: 'Slay 5 Dune Raiders or the Magma Scorpion in Scorched Desert.',
      questGoal: 5,
      rewardXp: 160,
      rewardShards: 45,
      rewardOre: 4
    },
    miniBossName: 'MAGMA SCORPION',
    mainBossName: 'PYRE PHARAOH',
    bossVariant: 'executioner',
    enemyTheme: 'desert',
    neighbors: ['forest', 'frozen']
  },
  frozen: {
    id: 'frozen',
    name: 'Frozen Kingdom',
    coreName: 'Ice Core',
    coreId: 'ice',
    coreColor: 0x76ecff,
    skyZenith: 0x12223c,
    skyMid: 0x2d4e78,
    skyHorizon: 0x9ec5e6,
    fogColor: 0x304966,
    fogDensity: 0.0074,
    groundColor: 0x6e859c,
    accentColor: 0x76ecff,
    weather: 'blizzard',
    npc: {
      name: 'Skald Astrid',
      role: 'Citadel Watcher',
      greeting: 'The Jotunn Frost Sovereign sits frozen on his peak. Shatter his armor to claim the Ice Core!',
      questId: 'quest_frozen',
      questTitle: 'Frostbite Purge',
      questDesc: 'Defeat 5 Frost Draugr or the Glacier Yeti in Frozen Kingdom.',
      questGoal: 5,
      rewardXp: 200,
      rewardShards: 55,
      rewardOre: 5
    },
    miniBossName: 'GLACIER YETI',
    mainBossName: 'JOTUNN FROST SOVEREIGN',
    bossVariant: 'valkyrie',
    enemyTheme: 'frozen',
    neighbors: ['desert', 'city']
  },
  city: {
    id: 'city',
    name: 'Abandoned City',
    coreName: 'Shadow Core',
    coreId: 'shadow',
    coreColor: 0xb966ff,
    skyZenith: 0x150e24,
    skyMid: 0x2f1e4a,
    skyHorizon: 0x6b4578,
    fogColor: 0x241838,
    fogDensity: 0.0085,
    groundColor: 0x2d2b38,
    accentColor: 0xb966ff,
    weather: 'ash',
    npc: {
      name: 'Oracle Vex',
      role: 'Whisper of the Ruins',
      greeting: 'Do you feel the mirror watching you, Guardian? The Umbral Archon holds the Shadow Core ahead.',
      questId: 'quest_city',
      questTitle: 'Seal the Umbral Streets',
      questDesc: 'Vanquish 6 Shadow Wraiths or the Cursed Sentinel in Abandoned City.',
      questGoal: 6,
      rewardXp: 240,
      rewardShards: 65,
      rewardOre: 6
    },
    miniBossName: 'CURSED SENTINEL',
    mainBossName: 'UMBRAL ARCHON',
    bossVariant: 'executioner',
    enemyTheme: 'city',
    neighbors: ['frozen', 'ocean']
  },
  ocean: {
    id: 'ocean',
    name: 'Sunken Ocean Coast',
    coreName: 'Water Core',
    coreId: 'water',
    coreColor: 0x38b6ff,
    skyZenith: 0x0e2a42,
    skyMid: 0x1d587a,
    skyHorizon: 0x7bcce0,
    fogColor: 0x204a64,
    fogDensity: 0.0072,
    groundColor: 0x2a566b,
    accentColor: 0x38d9ff,
    weather: 'mist',
    npc: {
      name: 'Tidekeeper Nereus',
      role: 'Reef Temple Sage',
      greeting: 'The Tempest Oracle commands the sunken causeway. Claim the Water Core and unite all five!',
      questId: 'quest_ocean',
      questTitle: 'Calm the Abyss',
      questDesc: 'Defeat 6 Tide Reavers or the Abyssal Leviathan along the Reef.',
      questGoal: 6,
      rewardXp: 260,
      rewardShards: 70,
      rewardOre: 6
    },
    miniBossName: 'ABYSSAL LEVIATHAN',
    mainBossName: 'TEMPEST ORACLE',
    bossVariant: 'valkyrie',
    enemyTheme: 'ocean',
    neighbors: ['city', 'forest']
  },
  endless_realm: {
    id: 'endless_realm',
    name: 'The Endless Realm',
    coreName: 'Void Throne',
    coreId: 'void',
    coreColor: 0xd058ff,
    skyZenith: 0x090412,
    skyMid: 0x1b0b30,
    skyHorizon: 0x4c1759,
    fogColor: 0x160a24,
    fogDensity: 0.0078,
    groundColor: 0x1c1528,
    accentColor: 0xd058ff,
    weather: 'void',
    npc: null,
    miniBossName: 'VOID HERALD',
    mainBossName: 'THE VOID KING',
    bossVariant: 'voidking',
    enemyTheme: 'void',
    neighbors: []
  }
};

export const REGION_ORDER = ['forest', 'desert', 'frozen', 'city', 'ocean'];

/**
 * Manages the 5-Region Open World props, Day-Night lighting modulation, Dynamic Weather,
 * World Corruption Sky Rifts & Tendrils, Interactive NPCs, Hidden Chests, Secret Boss Altars & Boss Sanctums.
 */
export class OpenWorldManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    this.regionProps = new THREE.Group();
    this.root.add(this.regionProps);

    this.corruptionGroup = new THREE.Group();
    this.root.add(this.corruptionGroup);

    this.glowTex = createGlowSpriteTexture();
    this.snowTex = createSnowSpriteTexture();

    this.currentRegionId = 'forest';
    this.corruptionLevel = 0; // 0..5
    this.worldRestored = false;
    this.dayTime = 0.28; // 0..1 continuous day-night cycle

    // Interactive world points in current region
    this.interactables = []; // { type: 'npc'|'chest'|'boss_beacon'|'secret_altar'|'portal', pos, label, data, mesh }

    // Day-Night dynamic sun light (layered cleanly over base environment)
    this.worldSun = new THREE.DirectionalLight(0xfff0d4, 0.55);
    this.worldSun.position.set(18, 28, 12);
    this.root.add(this.worldSun);

    // Region ground overlay disc (re-tinted per biome so arena seamlessly transforms into Forest/Desert/Frozen/City/Ocean/Endless Realm!)
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0x2c422c,
      roughness: 0.88,
      metalness: 0.08
    });
    this.groundDisc = new THREE.Mesh(new THREE.CylinderGeometry(OPEN_WORLD_RADIUS + 2.4, OPEN_WORLD_RADIUS + 3.2, 0.14, 36), this.groundMat);
    this.groundDisc.position.y = -0.04;
    this.groundDisc.receiveShadow = true;
    this.root.add(this.groundDisc);

    // Dynamic Weather Particle System (Rain / Sandstorm / Blizzard / Ash / Mist / Void)
    this.weatherCount = 160;
    const wPos = new Float32Array(this.weatherCount * 3);
    this.weatherData = [];
    for (let i = 0; i < this.weatherCount; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 56;
      wPos[i * 3 + 1] = Math.random() * 24;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 56;
      this.weatherData.push({
        speed: 4 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2
      });
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    this.weatherMat = new THREE.PointsMaterial({
      map: this.snowTex,
      color: 0xcbeeff,
      size: 0.42,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.root.add(this.weatherPoints);

    this._buildCorruptionMeshes();
  }

  _buildCorruptionMeshes() {
    // 5 Sky Void Rifts + Dark Creeping Tendrils that appear progressively as Divine Cores (1/5 -> 5/5) are collected!
    this.voidRifts = [];
    this.voidTendrils = [];
    const riftMat = new THREE.MeshBasicMaterial({
      color: 0x9b2eff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const riftCoreMat = new THREE.MeshBasicMaterial({
      color: 0x12051f,
      side: THREE.DoubleSide
    });
    const tendrilMat = new THREE.MeshStandardMaterial({
      color: 0x1a0b26,
      emissive: new THREE.Color(0x7c1eff),
      emissiveIntensity: 0.9,
      roughness: 0.4
    });

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * 42, 22 + (i % 2) * 5, Math.sin(a) * 42);
      g.lookAt(0, 14, 0);
      const outer = new THREE.Mesh(new THREE.RingGeometry(2.6, 5.2, 6), riftMat);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(2.6, 6), riftCoreMat);
      g.add(outer, inner);
      g.visible = false;
      this.corruptionGroup.add(g);
      this.voidRifts.push(g);

      // Creeping Void Tendril spires around perimeter
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.65, 6.2, 5), tendrilMat);
      t.position.set(Math.cos(a + 0.3) * 23.5, 2.5, Math.sin(a + 0.3) * 23.5);
      t.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.25;
      t.visible = false;
      this.corruptionGroup.add(t);
      this.voidTendrils.push(t);
    }
  }

  setEnabled(enabled) {
    this.root.visible = Boolean(enabled);
  }

  setCorruption(level, restored = false) {
    this.corruptionLevel = Math.max(0, Math.min(5, level));
    this.worldRestored = Boolean(restored);
    const activeCount = this.worldRestored ? 0 : this.corruptionLevel;
    for (let i = 0; i < this.voidRifts.length; i++) {
      const show = i < activeCount || this.currentRegionId === 'endless_realm';
      this.voidRifts[i].visible = show && !this.worldRestored;
      this.voidTendrils[i].visible = show && !this.worldRestored;
    }
  }

  loadRegion(regionId, saveState = {}) {
    const def = REGIONS[regionId] || REGIONS.forest;
    this.currentRegionId = def.id;

    // Clear previous biome props
    while (this.regionProps.children.length > 0) {
      this.regionProps.remove(this.regionProps.children[0]);
    }
    this.interactables = [];

    // Update ground biome color & atmospheric fog
    this.groundMat.color.setHex(this.worldRestored && def.id !== 'endless_realm' ? 0x3b6344 : def.groundColor);
    const fogHex = this.worldRestored ? 0x5c8ab5 : this.corruptionLevel >= 3 && def.id !== 'endless_realm' ? 0x261838 : def.fogColor;
    this.scene.fog = new THREE.FogExp2(fogHex, this.worldRestored ? 0.0045 : def.fogDensity);

    // Configure dynamic weather look
    const wColors = {
      rain: 0x9ce2ff,
      sandstorm: 0xffcf7d,
      blizzard: 0xf0f8ff,
      ash: 0xc27bff,
      mist: 0x9ef0ff,
      void: 0xd066ff
    };
    this.weatherMat.color.setHex(this.worldRestored ? 0xfff5cc : (wColors[def.weather] || 0xffffff));
    this.weatherMat.size = def.weather === 'sandstorm' || def.weather === 'mist' ? 0.85 : 0.42;

    // Build Region-Specific 3D Landmarks around the perimeter
    this._buildBiomeScenery(def);

    // Add Interactive NPC at Region Camp (Near +Z South-West Outpost)
    if (def.npc) {
      const npcPos = new THREE.Vector3(-8.5, 0, 12.5);
      const npcMesh = this._buildNpcMesh(def.accentColor);
      npcMesh.position.copy(npcPos);
      npcMesh.rotation.y = Math.PI * 0.25;
      this.regionProps.add(npcMesh);
      this.interactables.push({
        type: 'npc',
        pos: npcPos,
        label: `TALK: ${def.npc.name.toUpperCase()}`,
        data: def.npc,
        mesh: npcMesh
      });
    }

    // Add Hidden Glowing Treasure Chest (if not already opened in this save!)
    const chestOpened = Boolean(saveState.openedChests?.[def.id]);
    if (def.id !== 'endless_realm' && !chestOpened) {
      const chestPos = new THREE.Vector3(14.5, 0, 8.5);
      const chestMesh = this._buildChestMesh();
      chestMesh.position.copy(chestPos);
      this.regionProps.add(chestMesh);
      this.interactables.push({
        type: 'chest',
        pos: chestPos,
        label: 'OPEN HIDDEN CHEST',
        data: { regionId: def.id },
        mesh: chestMesh
      });
    }

    // Add Main Boss Sanctum Beacon (if this region's Divine Core isn't claimed yet, or always available for rematch!)
    if (def.id !== 'endless_realm') {
      const coreClaimed = Boolean(saveState.cores?.[def.coreId]);
      const bossPos = new THREE.Vector3(0, 0, -18.5);
      const beaconMesh = this._buildBeaconMesh(def.coreColor, coreClaimed ? 0.35 : 0.9);
      beaconMesh.position.copy(bossPos);
      this.regionProps.add(beaconMesh);
      this.interactables.push({
        type: 'boss_beacon',
        pos: bossPos,
        label: coreClaimed ? `REMATCH: ${def.mainBossName}` : `CHALLENGE ${def.mainBossName}`,
        data: { regionId: def.id, bossName: def.mainBossName, variant: def.bossVariant, coreId: def.coreId },
        mesh: beaconMesh
      });

      // Secret Corrupted Boss Altar (Awakens when World Corruption >= 1!)
      if (this.corruptionLevel >= 1 && !this.worldRestored) {
        const altarPos = new THREE.Vector3(-16.5, 0, -8.5);
        const altarMesh = this._buildBeaconMesh(0xc94cff, 0.85);
        altarMesh.position.copy(altarPos);
        this.regionProps.add(altarMesh);
        this.interactables.push({
          type: 'secret_altar',
          pos: altarPos,
          label: `AWAKEN SECRET BOSS: CORRUPTED ${def.miniBossName}`,
          data: { regionId: def.id, miniBossName: def.miniBossName },
          mesh: altarMesh
        });
      }
    }

    this.setCorruption(this.corruptionLevel, this.worldRestored);
  }

  _buildBiomeScenery(def) {
    const count = 14;
    if (def.id === 'forest') {
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4c3422, roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x265c34, roughness: 0.85, flatShading: true });
      const floraMat = new THREE.MeshBasicMaterial({ color: 0x5dff9b });
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.15;
        const r = 22.8 + (i % 2) * 3.2;
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 6.2, 7), trunkMat);
        trunk.position.y = 3.1;
        g.add(trunk);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6.5, 7), leafMat);
        crown.position.y = 7.2;
        g.add(crown);
        const flora = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), floraMat);
        flora.position.set(1.1, 0.5, 0.4);
        g.add(flora);
        this.regionProps.add(g);
      }
    } else if (def.id === 'desert') {
      const sandStoneMat = new THREE.MeshStandardMaterial({ color: 0xc29355, roughness: 0.84, flatShading: true });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.2;
        const r = 23.0 + (i % 2) * 2.8;
        const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.15, 7.8 + (i % 3) * 2, 4), sandStoneMat);
        obelisk.position.set(Math.cos(a) * r, 3.8, Math.sin(a) * r);
        obelisk.rotation.y = a;
        this.regionProps.add(obelisk);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), goldMat);
        cap.position.set(Math.cos(a) * r, 8.2 + (i % 3) * 2, Math.sin(a) * r);
        this.regionProps.add(cap);
      }
    } else if (def.id === 'frozen') {
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x8be9ff,
        emissive: new THREE.Color(0x1f6891),
        emissiveIntensity: 0.45,
        roughness: 0.2,
        flatShading: true
      });
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const r = 22.8 + (i % 2) * 3.0;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.3, 8.5 + (i % 3) * 2.5, 5), iceMat);
        spire.position.set(Math.cos(a) * r, 4.0, Math.sin(a) * r);
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
        this.regionProps.add(spire);
      }
    } else if (def.id === 'city') {
      const ruinMat = new THREE.MeshStandardMaterial({ color: 0x3a3748, roughness: 0.88, flatShading: true });
      const lanternMat = new THREE.MeshBasicMaterial({ color: 0xc266ff });
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.1;
        const r = 23.0 + (i % 2) * 2.4;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5 + (i % 3) * 2.2, 1.1), ruinMat);
        wall.position.set(Math.cos(a) * r, 2.8, Math.sin(a) * r);
        wall.rotation.y = -a + Math.PI / 2;
        this.regionProps.add(wall);
        if (i % 2 === 0) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lanternMat);
          orb.position.set(Math.cos(a) * (r - 1.2), 3.6, Math.sin(a) * (r - 1.2));
          this.regionProps.add(orb);
        }
      }
    } else if (def.id === 'ocean') {
      const coralMat = new THREE.MeshStandardMaterial({ color: 0x26758f, roughness: 0.55, flatShading: true });
      const seaGlowMat = new THREE.MeshBasicMaterial({ color: 0x4ceeff });
      // Shimmering Ocean Plane around reef platform
      const sea = new THREE.Mesh(
        new THREE.RingGeometry(OPEN_WORLD_RADIUS + 1.5, 110, 32),
        new THREE.MeshBasicMaterial({ color: 0x165b7d, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -0.35;
      this.regionProps.add(sea);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const r = 22.8 + (i % 2) * 2.6;
        const arch = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.2, 6), coralMat);
        arch.position.set(Math.cos(a) * r, 3.0, Math.sin(a) * r);
        this.regionProps.add(arch);
        const pearl = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), seaGlowMat);
        pearl.position.set(Math.cos(a) * (r - 0.8), 4.6, Math.sin(a) * (r - 0.8));
        this.regionProps.add(pearl);
      }
    } else if (def.id === 'endless_realm') {
      // Cosmic Void Arena: Floating Shattered Islands & Swirling Abyssal Ring
      const voidStoneMat = new THREE.MeshStandardMaterial({
        color: 0x1c142a,
        emissive: new THREE.Color(0x56168a),
        emissiveIntensity: 0.55,
        flatShading: true
      });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = 30 + (i % 3) * 6;
        const island = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (i % 2) * 1.4, 0), voidStoneMat);
        island.position.set(Math.cos(a) * r, 4 + (i % 4) * 3.5, Math.sin(a) * r);
        this.regionProps.add(island);
      }
      const abyssRing = new THREE.Mesh(
        new THREE.TorusGeometry(26, 0.45, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xc24dff })
      );
      abyssRing.rotation.x = Math.PI / 2;
      abyssRing.position.y = 0.25;
      this.regionProps.add(abyssRing);
    }
  }

  _buildNpcMesh(accentColor) {
    const g = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x303647, roughness: 0.72 });
    const trimMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.45, 10), robeMat);
    body.position.y = 0.72;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd9bfa8, roughness: 0.7 }));
    head.position.y = 1.62;
    g.add(head);
    const halo = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), trimMat);
    halo.position.y = 2.25;
    g.add(halo);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 20),
      new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    return g;
  }

  _buildChestMesh() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.65, metalness: 0.35 })
    );
    box.position.y = 0.36;
    g.add(box);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.14, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf0be54, roughness: 0.3, metalness: 0.85 })
    );
    trim.position.y = 0.56;
    g.add(trim);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffd268,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glow.position.y = 0.85;
    glow.scale.set(2.4, 2.4, 1);
    g.add(glow);
    return g;
  }

  _buildBeaconMesh(colorHex, opacity = 0.85) {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.72, 16, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: opacity * 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    beam.position.y = 8;
    g.add(beam);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.2, 1.75, 24),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    return g;
  }

  findNearbyInteractable(playerPos, maxDist = 3.4) {
    let best = null;
    let bestD = maxDist;
    for (const item of this.interactables) {
      if (!item.mesh.visible) continue;
      const d = Math.hypot(item.pos.x - playerPos.x, item.pos.z - playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  update(dt, elapsed) {
    if (!this.root.visible) return;

    // Gentle Day-Night Cycle (full cycle ~180s)
    this.dayTime = (this.dayTime + dt / 180) % 1;
    const sunAngle = this.dayTime * Math.PI * 2;
    this.worldSun.position.set(Math.cos(sunAngle) * 32, Math.max(8, Math.sin(sunAngle) * 32 + 12), Math.sin(sunAngle) * 18);
    const dayFactor = 0.5 + 0.5 * Math.sin(sunAngle);
    this.worldSun.intensity = this.currentRegionId === 'endless_realm' ? 0.3 : 0.35 + dayFactor * 0.5;

    // Animate Weather Particles
    const def = REGIONS[this.currentRegionId] || REGIONS.forest;
    const arr = this.weatherGeo.attributes.position.array;
    const isSand = def.weather === 'sandstorm';
    const isRain = def.weather === 'rain';
    for (let i = 0; i < this.weatherCount; i++) {
      const wd = this.weatherData[i];
      if (isSand) {
        arr[i * 3] += wd.speed * 1.9 * dt;
        arr[i * 3 + 1] -= wd.speed * 0.25 * dt;
      } else {
        arr[i * 3] += Math.sin(elapsed + wd.phase) * (isRain ? 0.3 : 1.1) * dt;
        arr[i * 3 + 1] -= wd.speed * (isRain ? 2.4 : 0.75) * dt;
      }
      if (arr[i * 3 + 1] < 0.2 || arr[i * 3] > 28) {
        arr[i * 3] = (Math.random() - 0.5) * 54;
        arr[i * 3 + 1] = 18 + Math.random() * 6;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 54;
      }
    }
    this.weatherGeo.attributes.position.needsUpdate = true;

    // Rotate Sky Void Rifts when corrupted
    for (let i = 0; i < this.voidRifts.length; i++) {
      const rift = this.voidRifts[i];
      if (rift.visible) {
        rift.rotation.z = elapsed * (0.45 + i * 0.08);
      }
    }
  }
}
