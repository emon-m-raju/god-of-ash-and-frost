import * as THREE from 'three';

const _ltTmpA = new THREE.Vector3();
const _ltTmpB = new THREE.Vector3();

const LOOT_DEFS = {
  medkit: {
    label: 'MEDKIT +1',
    color: 0x3ee87a,
    ringColor: 0x2fd66c,
    calloutClass: 'callout-heal'
  },
  ammo: {
    label: 'BOLTS +24',
    color: 0x4fd4ff,
    ringColor: 0x35b8f0,
    calloutClass: 'callout-frost'
  },
  armor1: {
    label: 'LV.1 ARMOR VEST',
    color: 0xe6edf5,
    ringColor: 0xcfdbe8,
    calloutClass: 'callout-gold'
  },
  armor2: {
    label: 'LV.2 SPARTAN ARMOR',
    color: 0x4fa6ff,
    ringColor: 0x3b8ef5,
    calloutClass: 'callout-frost'
  },
  armor3: {
    label: 'LV.3 VALKYRIE ARMOR',
    color: 0xffc83b,
    ringColor: 0xffb319,
    calloutClass: 'callout-gold'
  },
  upgrade: {
    label: 'WEAPON UPGRADE!',
    color: 0xff6b35,
    ringColor: 0xff4f1f,
    calloutClass: 'callout-crit'
  },
  airdrop: {
    label: 'MYTHIC OVERCHARGE!',
    color: 0xffd24a,
    ringColor: 0x28f5ff,
    calloutClass: 'callout-gold'
  },
  gem_frost: {
    label: 'GLACIER FROST GEM!',
    color: 0x3ee8ff,
    ringColor: 0x76f3ff,
    calloutClass: 'callout-frost',
    gemKind: 'frost'
  },
  gem_lightning: {
    label: 'TEMPEST LIGHTNING GEM!',
    color: 0xa8f9ff,
    ringColor: 0x7d6bff,
    calloutClass: 'callout-parry',
    gemKind: 'lightning'
  },
  gem_vampiric: {
    label: 'CRIMSON VAMPIRIC GEM!',
    color: 0xff3658,
    ringColor: 0xff5a7a,
    calloutClass: 'callout-crit',
    gemKind: 'vampiric'
  },
  heal_orb: {
    label: '+60 HP HEALTH ORB!',
    color: 0x3ef58a,
    ringColor: 0x4bff9c,
    calloutClass: 'callout-heal'
  },
  super_storm: {
    label: 'STORM-ARC CANNON (25s)!',
    color: 0x56f0ff,
    ringColor: 0x28d6ff,
    calloutClass: 'callout-parry',
    superWeapon: 'storm_cannon'
  },
  super_solar: {
    label: 'SOLAR GREATSWORD (25s)!',
    color: 0xff6b22,
    ringColor: 0xffd24a,
    calloutClass: 'callout-gold',
    superWeapon: 'solar_greatsword'
  },
  mega_chest: {
    label: 'BOUNTY MEGA CHEST!',
    color: 0xffd24a,
    ringColor: 0xff3b66,
    calloutClass: 'callout-gold'
  }
};

/**
 * Ground Loot & Supply Crates scattered across the Battleground Island:
 * Medkits, Lv.1/2/3 Armor Vests, Arcane Bolt Packs, and Weapon Upgrade Kits.
 */
export class LootManager {
  constructor(scene, vfx, isMobile = false) {
    this.scene = scene;
    this.vfx = vfx;
    this.isMobile = Boolean(isMobile);
    this.items = [];

    this.crateGeo = new THREE.BoxGeometry(0.76, 0.52, 0.76);
    this.bandGeo = new THREE.BoxGeometry(0.8, 0.12, 0.8);
    this.gemGeo = new THREE.OctahedronGeometry(0.3, 0);
    this.crossHGeo = new THREE.BoxGeometry(0.42, 0.1, 0.14);
    this.crossVGeo = new THREE.BoxGeometry(0.14, 0.1, 0.42);
    this.ringGeo = new THREE.RingGeometry(0.62, 0.84, 12);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(0.06, 0.18, 2.2, 6, 1, true);
    this.orbGeo = new THREE.SphereGeometry(0.32, 8, 6);
    this.haloGeo = new THREE.TorusGeometry(0.45, 0.035, 5, 10);
    this.whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x3ef58a });

    // Shared material cache per LOOT_DEFS key (zero per-drop material compilation!)
    this.typeMats = {};
    for (const [k, def] of Object.entries(LOOT_DEFS)) {
      this.typeMats[k] = {
        ringMat: new THREE.MeshBasicMaterial({
          color: def.ringColor,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false
        }),
        beamMat: new THREE.MeshBasicMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false
        }),
        boxMat: new THREE.MeshLambertMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 0.25
        }),
        accentMat: new THREE.MeshBasicMaterial({ color: def.color }),
        bandMat: new THREE.MeshBasicMaterial({ color: def.ringColor })
      };
    }

    // Fixed Object Pool for Standard Supply Crates & Weapon Gems (22 slots)
    this.cratePool = [];
    for (let i = 0; i < 22; i++) {
      const root = new THREE.Group();
      root.visible = false;
      const ring = new THREE.Mesh(this.ringGeo, this.typeMats.medkit.ringMat);
      ring.position.y = 0.06;
      const beam = new THREE.Mesh(this.beamGeo, this.typeMats.medkit.beamMat);
      beam.position.y = 1.15;
      const crateGroup = new THREE.Group();
      crateGroup.position.y = 0.55;
      const box = new THREE.Mesh(this.crateGeo, this.typeMats.medkit.boxMat);
      box.castShadow = !this.isMobile;
      const band = new THREE.Mesh(this.bandGeo, this.whiteMat);
      const gemMesh = new THREE.Mesh(this.gemGeo, this.typeMats.gem_frost.accentMat);
      gemMesh.position.y = 0.56;
      const crossH = new THREE.Mesh(this.crossHGeo, this.whiteMat);
      crossH.position.y = 0.27;
      const crossV = new THREE.Mesh(this.crossVGeo, this.whiteMat);
      crossV.position.y = 0.27;
      crateGroup.add(box, band, gemMesh, crossH, crossV);
      root.add(ring, beam, crateGroup);
      scene.add(root);
      this.cratePool.push({
        type: 'medkit',
        def: LOOT_DEFS.medkit,
        root,
        ring,
        beam,
        crateGroup,
        box,
        band,
        gemMesh,
        crossH,
        crossV,
        pos: new THREE.Vector3(),
        phase: 0,
        active: false,
        poolKind: 'crate'
      });
    }

    // Fixed Object Pool for Healing Orbs (12 slots)
    this.healOrbPool = [];
    for (let i = 0; i < 12; i++) {
      const root = new THREE.Group();
      root.visible = false;
      const ring = new THREE.Mesh(this.ringGeo, this.typeMats.heal_orb.ringMat);
      ring.position.y = 0.06;
      const beam = new THREE.Mesh(this.beamGeo, this.typeMats.heal_orb.beamMat);
      beam.position.y = 1.15;
      const crateGroup = new THREE.Group();
      crateGroup.position.y = 0.55;
      const orb = new THREE.Mesh(this.orbGeo, this.orbMat);
      const halo = new THREE.Mesh(this.haloGeo, this.whiteMat);
      halo.rotation.x = Math.PI / 2;
      crateGroup.add(orb, halo);
      root.add(ring, beam, crateGroup);
      scene.add(root);
      this.healOrbPool.push({
        type: 'heal_orb',
        def: LOOT_DEFS.heal_orb,
        root,
        ring,
        crateGroup,
        pos: new THREE.Vector3(),
        phase: 0,
        active: false,
        poolKind: 'heal_orb'
      });
    }

    // Pre-allocated AirDrop & MegaChest Slots
    this.airDropSlot = this._createAirDropMesh();
    this.megaChestSlot = this._createMegaChestMesh();

    // Fixed Object Pool for Gold/Ember Shards (28 slots)
    this.shards = [];
    this.shardPool = [];
    this.shardGeo = new THREE.OctahedronGeometry(0.19, 0);
    this.shardMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
    this.shardGlowGeo = new THREE.OctahedronGeometry(0.27, 0);
    this.shardGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff7b1c,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    for (let i = 0; i < 28; i++) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(this.shardGeo, this.shardMat));
      grp.add(new THREE.Mesh(this.shardGlowGeo, this.shardGlowMat));
      grp.visible = false;
      scene.add(grp);
      this.shardPool.push({
        mesh: grp,
        pos: grp.position,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        value: 0,
        active: false
      });
    }
  }

  _createAirDropMesh() {
    const root = new THREE.Group();
    root.visible = false;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.35, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const tallBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.82, 42, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffdf5c, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    tallBeacon.position.y = 21;
    const crateGroup = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.8, 1.12),
      new THREE.MeshLambertMaterial({ color: 0xffc83b, emissive: 0xff9f1c, emissiveIntensity: 0.45 })
    );
    box.castShadow = !this.isMobile;
    const cyanBand = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), new THREE.MeshBasicMaterial({ color: 0x28f5ff }));
    crateGroup.add(box, cyanBand);
    root.add(ring, tallBeacon, crateGroup);
    this.scene.add(root);
    return {
      type: 'airdrop',
      def: LOOT_DEFS.airdrop,
      root,
      crateGroup,
      ring,
      pos: new THREE.Vector3(),
      phase: 0,
      dropY: 30,
      landed: false,
      active: false,
      poolKind: 'airdrop'
    };
  }

  _createMegaChestMesh() {
    const root = new THREE.Group();
    root.visible = false;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.5, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const tallBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.85, 36, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff4a6e, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    tallBeacon.position.y = 18;
    const crateGroup = new THREE.Group();
    crateGroup.position.y = 0.68;
    const chestBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.86, 1.0),
      new THREE.MeshLambertMaterial({ color: 0xd99b26, emissive: 0xff5a1f, emissiveIntensity: 0.45 })
    );
    chestBody.castShadow = !this.isMobile;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 1.06), new THREE.MeshBasicMaterial({ color: 0xff4a6e }));
    const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xffe680 }));
    coreOrb.position.y = 0.66;
    crateGroup.add(chestBody, trim, coreOrb);
    root.add(ring, tallBeacon, crateGroup);
    this.scene.add(root);
    return {
      type: 'mega_chest',
      def: LOOT_DEFS.mega_chest,
      root,
      crateGroup,
      ring,
      pos: new THREE.Vector3(),
      phase: 0,
      active: false,
      poolKind: 'mega_chest'
    };
  }

  clear() {
    for (const item of this.items) {
      item.active = false;
      item.root.visible = false;
    }
    this.items.length = 0;
    for (const s of this.shards) {
      s.active = false;
      s.mesh.visible = false;
    }
    this.shards.length = 0;
  }

  spawnInitialLoot(spawnPoints) {
    this.clear();
    const cycle = [
      'medkit',
      'gem_frost',
      'super_storm',
      'armor1',
      'gem_lightning',
      'armor2',
      'super_solar',
      'upgrade',
      'gem_vampiric',
      'armor3'
    ];
    spawnPoints.forEach((sp, idx) => {
      if (!sp) return;
      const pos = sp.pos ? sp.pos : sp;
      const type = sp.type || cycle[idx % cycle.length];
      if (typeof pos.x === 'number' && typeof pos.z === 'number') {
        this.spawnCrate(pos, type);
      }
    });
  }

  spawnEnemyDrop(pos, isBossDrop = false) {
    const gemList = ['gem_frost', 'gem_lightning', 'gem_vampiric'];
    if (isBossDrop) {
      const gem = gemList[Math.floor(Math.random() * gemList.length)];
      this.spawnCrate(_ltTmpA.set(pos.x + 1.1, 0, pos.z), gem);
      this.spawnCrate(_ltTmpA.set(pos.x - 1.1, 0, pos.z), 'armor3');
      return;
    }
    const roll = Math.random();
    let type = 'ammo';
    if (roll < 0.24) type = 'medkit';
    else if (roll < 0.42) type = 'ammo';
    else if (roll < 0.56) type = 'armor2';
    else if (roll < 0.68) type = 'upgrade';
    else if (roll < 0.84) type = gemList[Math.floor(Math.random() * gemList.length)];
    else if (roll < 0.94) type = Math.random() < 0.5 ? 'super_storm' : 'super_solar';
    else type = 'armor3';
    this.spawnCrate(pos, type);
  }

  spawnMegaChest(pos, audio) {
    const mc = this.megaChestSlot;
    mc.def = LOOT_DEFS.mega_chest;
    mc.pos.set(pos.x, 0, pos.z);
    mc.root.position.set(pos.x, 0, pos.z);
    mc.crateGroup.position.y = 0.68;
    mc.phase = Math.random() * Math.PI * 2;
    mc.root.visible = true;
    if (!mc.active) {
      mc.active = true;
      this.items.push(mc);
    }

    audio?.playAirDropChime?.();
    this.vfx.spawnRing(pos, { color: 0xffd24a, startScale: 0.7, endScale: 5.5, duration: 0.55 });
    this.vfx.spawnBurst(_ltTmpB.set(pos.x, pos.y + 1.1, pos.z), 22, 'gold', 9.0);
  }

  spawnAirDrop(pos, audio) {
    const ad = this.airDropSlot;
    ad.def = LOOT_DEFS.airdrop;
    ad.pos.set(pos.x, 0, pos.z);
    ad.root.position.set(pos.x, 0, pos.z);
    ad.dropY = 30;
    ad.landed = false;
    ad.crateGroup.position.y = 30;
    ad.phase = Math.random() * Math.PI * 2;
    ad.root.visible = true;
    if (!ad.active) {
      ad.active = true;
      this.items.push(ad);
    }

    audio?.playAirDropChime?.();
    this.vfx.spawnRing(pos, { color: 0xffd24a, startScale: 0.8, endScale: 5.0, duration: 0.6 });
  }

  spawnHealOrbs(centerPos, count = 3) {
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
      _ltTmpA.set(
        centerPos.x + Math.cos(ang) * 4.4,
        0,
        centerPos.z + Math.sin(ang) * 4.4
      );
      this.spawnCrate(_ltTmpA, 'heal_orb');
    }
  }

  spawnCrate(pos, type = 'medkit') {
    const def = LOOT_DEFS[type] || LOOT_DEFS.medkit;
    if (type === 'heal_orb') {
      const slot = this.healOrbPool.find((o) => !o.active) || this.healOrbPool[0];
      slot.type = 'heal_orb';
      slot.def = LOOT_DEFS.heal_orb;
      slot.pos.set(pos.x, 0, pos.z);
      slot.root.position.set(pos.x, 0, pos.z);
      slot.phase = Math.random() * Math.PI * 2;
      slot.root.visible = true;
      if (!slot.active) {
        slot.active = true;
        this.items.push(slot);
      }
      return;
    }

    const slot = this.cratePool.find((c) => !c.active) || this.cratePool[0];
    const mats = this.typeMats[type] || this.typeMats.medkit;
    slot.type = type;
    slot.def = def;
    slot.pos.set(pos.x, 0, pos.z);
    slot.root.position.set(pos.x, 0, pos.z);
    slot.ring.material = mats.ringMat;
    slot.beam.material = mats.beamMat;
    slot.box.material = mats.boxMat;

    const isGemOrSuper = Boolean(def.gemKind || def.superWeapon);
    const isMedkit = type === 'medkit';
    slot.gemMesh.visible = isGemOrSuper;
    if (isGemOrSuper) {
      slot.gemMesh.material = mats.accentMat;
      slot.gemMesh.scale.setScalar(def.superWeapon ? 1.15 : 0.95);
      slot.band.material = mats.bandMat;
      slot.band.visible = true;
    } else {
      slot.band.material = this.whiteMat;
      slot.band.visible = !isMedkit;
    }
    slot.crossH.visible = isMedkit;
    slot.crossV.visible = isMedkit;
    slot.phase = Math.random() * Math.PI * 2;
    slot.root.visible = true;
    if (!slot.active) {
      slot.active = true;
      this.items.push(slot);
    }
  }

  spawnShards(pos, count = 5, totalValue = 25) {
    const n = Math.max(1, count);
    const baseVal = Math.floor(totalValue / n);
    let rem = totalValue - baseVal * n;
    for (let i = 0; i < n; i++) {
      const value = baseVal + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      const s = this.shardPool.find((sh) => !sh.active) || this.shardPool[0];
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.7;
      const spd = 2.4 + Math.random() * 2.6;
      s.pos.set(pos.x, 0.7, pos.z);
      s.vx = Math.cos(ang) * spd;
      s.vy = 3.6 + Math.random() * 2.4;
      s.vz = Math.sin(ang) * spd;
      s.age = 0;
      s.value = value;
      s.mesh.visible = true;
      if (!s.active) {
        s.active = true;
        this.shards.push(s);
      }
    }
  }

  update(dt, elapsed, player, audio, callbacks) {
    const onLootToast = typeof callbacks === 'function' ? callbacks : callbacks?.onLootToast;
    const onShardPickup = typeof callbacks === 'function' ? null : callbacks?.onShardPickup;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.crateGroup.rotation.y += dt * 1.45;
      if (item.type === 'airdrop' && !item.landed) {
        item.dropY = Math.max(0.65, item.dropY - 22 * dt);
        item.crateGroup.position.y = item.dropY;
        if (item.dropY <= 0.65) {
          item.landed = true;
          this.vfx.spawnRing(item.pos, { color: 0xffd24a, startScale: 0.6, endScale: 4.5, duration: 0.45 });
          this.vfx.spawnBurst(_ltTmpA.set(item.pos.x, item.pos.y + 0.6, item.pos.z), 16, 'gold', 7.5);
        }
      } else {
        item.crateGroup.position.y = (item.type === 'airdrop' || item.type === 'mega_chest' ? 0.68 : 0.54) + Math.sin(elapsed * 2.8 + item.phase) * 0.12;
      }
      item.ring.scale.setScalar(0.95 + Math.sin(elapsed * 3.2 + item.phase) * 0.08);

      if (!player.isAlive()) continue;
      if (item.type === 'airdrop' && !item.landed) continue;
      const dist = Math.hypot(player.position.x - item.pos.x, player.position.z - item.pos.z);
      if (dist < (item.type === 'airdrop' || item.type === 'mega_chest' ? 2.45 : 2.05)) {
        const picked = this._applyLoot(item, player, audio, onLootToast, onShardPickup);
        if (picked) {
          item.active = false;
          item.root.visible = false;
          this.items.splice(i, 1);
        }
      }
    }

    // Update Gold/Ember Shards (pop + auto-magnetize to Hero)
    const tx = player.position.x;
    const ty = player.position.y + 1.05;
    const tz = player.position.z;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      s.mesh.rotation.y += dt * 5.5;

      const dx = tx - s.pos.x;
      const dy = ty - s.pos.y;
      const dz = tz - s.pos.z;
      const dist = Math.hypot(dx, dy, dz) || 0.001;

      if (!player.isAlive() || s.age < 0.22 || (dist > 26 && s.age < 0.75)) {
        s.vy -= 16 * dt;
        s.pos.x += s.vx * dt;
        s.pos.y += s.vy * dt;
        s.pos.z += s.vz * dt;
        if (s.pos.y < 0.28) {
          s.pos.y = 0.28;
          s.vy = Math.abs(s.vy) * 0.35;
        }
        const damp = Math.max(0, 1 - dt * 3.2);
        s.vx *= damp;
        s.vz *= damp;
      } else {
        const spd = Math.min(32, 14 + s.age * 22);
        s.pos.x += (dx / dist) * spd * dt;
        s.pos.y += (dy / dist) * spd * dt;
        s.pos.z += (dz / dist) * spd * dt;
      }

      if (player.isAlive() && dist < 1.05) {
        audio?.playEmberPickup?.();
        this.vfx.spawnBurst(s.pos, 3, 'gold', 3.5, 6);
        onShardPickup?.(s.value);
        s.active = false;
        s.mesh.visible = false;
        this.shards.splice(i, 1);
      }
    }
  }

  _applyLoot(item, player, audio, onLootToast, onShardPickup) {
    const pos = _ltTmpA.set(item.pos.x, item.pos.y + 1.3, item.pos.z);
    if (item.type === 'airdrop') {
      player.activateOvercharge?.(20);
      player.equipArmor(3);
      player.armor = player.maxArmor;
      player.addMedkit(1);
      const sw = Math.random() < 0.5 ? 'storm_cannon' : 'solar_greatsword';
      player.equipSuperWeapon?.(sw, 25);
      onShardPickup?.(60);
      audio?.playAirDropChime?.();
      this.vfx.spawnRing(item.pos, { color: 0xffd24a, startScale: 0.5, endScale: 4.8, duration: 0.48 });
      this.vfx.spawnBurst(pos, 20, 'gold', 8.5);
      this.vfx.spawnBurst(pos, 14, 'cyan', 7.5);
      this.vfx.spawnCallout(_ltTmpB.set(pos.x, pos.y + 0.5, pos.z), 'MYTHIC OVERCHARGE + SUPER WEAPON!', 'callout-gold', 1.35);
      onLootToast?.('MYTHIC OVERCHARGE (20s) + SUPER WEAPON!');
      return true;
    } else if (item.type === 'mega_chest') {
      player.equipArmor(3);
      player.armor = player.maxArmor;
      player.hp = Math.min(player.maxHp, player.hp + 100);
      player.addMedkit(1);
      player.companion?.addLevel?.(1);
      const sw = Math.random() < 0.5 ? 'storm_cannon' : 'solar_greatsword';
      player.equipSuperWeapon?.(sw, 25);
      onShardPickup?.(80);
      audio?.playAirDropChime?.();
      this.vfx.spawnRing(item.pos, { color: 0xffd24a, startScale: 0.6, endScale: 5.5, duration: 0.55 });
      this.vfx.spawnBurst(pos, 24, 'gold', 9.5);
      this.vfx.spawnCallout(_ltTmpB.set(pos.x, pos.y + 0.6, pos.z), 'MEGA CHEST! +1 PET LV · FULL ARMOR!', 'callout-gold', 1.45);
      onLootToast?.('BOUNTY MEGA CHEST! +100 HP · +1 PET LV · SUPER WEAPON!');
      return true;
    } else if (item.def.superWeapon) {
      player.equipSuperWeapon?.(item.def.superWeapon, 25);
    } else if (item.type === 'heal_orb') {
      if (!player.isAlive() || player.hp >= player.maxHp) return false;
      player.hp = Math.min(player.maxHp, player.hp + 60);
      audio?.playHealOrb?.();
      this.vfx.spawnRing(item.pos, { color: 0x3ef58a, startScale: 0.4, endScale: 2.8, duration: 0.35 });
      this.vfx.spawnBurst(pos, 14, 'frost', 6.5);
    } else if (item.type === 'medkit') {
      player.addMedkit(1);
      audio?.playHealOrb?.();
      this.vfx.spawnBurst(pos, 10, 'gold', 5.5);
    } else if (item.type === 'ammo') {
      player.addAmmo(24);
      audio?.playEmberPickup?.();
      this.vfx.spawnBurst(pos, 10, 'frost', 5.5);
    } else if (item.type === 'armor1') {
      if (!player.equipArmor(1)) return false;
      audio?.playUpgrade?.();
      this.vfx.spawnBurst(pos, 14, 'gold', 6.5);
    } else if (item.type === 'armor2') {
      if (!player.equipArmor(2)) return false;
      audio?.playUpgrade?.();
      this.vfx.spawnBurst(pos, 16, 'frost', 7.0);
    } else if (item.type === 'armor3') {
      if (!player.equipArmor(3)) return false;
      audio?.playUpgrade?.();
      this.vfx.spawnBurst(pos, 20, 'gold', 7.5);
    } else if (item.type === 'upgrade') {
      if (player.weaponTier >= 5) {
        player.addAmmo(32);
      } else {
        player.upgradeWeapons();
      }
      audio?.playUpgrade?.();
      this.vfx.spawnBurst(pos, 18, 'orange', 7.5);
    } else if (item.def.gemKind) {
      player.equipGem?.(item.def.gemKind);
      audio?.playUpgrade?.();
      this.vfx.spawnRing(item.pos, { color: item.def.color, startScale: 0.4, endScale: 3.4, duration: 0.42 });
      this.vfx.spawnBurst(pos, 20, item.def.gemKind === 'frost' ? 'frost' : item.def.gemKind === 'lightning' ? 'electric' : 'crimson', 7.5);
    }

    this.vfx.spawnCallout(pos, item.def.label, item.def.calloutClass, 1.0);
    onLootToast?.(item.def.label);
    return true;
  }

  getRadarBlips() {
    return this.items.map((it) => ({
      x: it.pos.x,
      z: it.pos.z,
      type: it.type
    }));
  }
}
