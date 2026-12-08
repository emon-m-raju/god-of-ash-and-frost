import * as THREE from 'three';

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
  constructor(scene, vfx) {
    this.scene = scene;
    this.vfx = vfx;
    this.items = [];

    this.crateGeo = new THREE.BoxGeometry(0.76, 0.52, 0.76);
    this.crossHGeo = new THREE.BoxGeometry(0.42, 0.1, 0.14);
    this.crossVGeo = new THREE.BoxGeometry(0.14, 0.1, 0.42);
    this.ringGeo = new THREE.RingGeometry(0.62, 0.84, 20);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(0.06, 0.18, 2.2, 8, 1, true);

    // Gold/Ember Shards (auto-magnetize to Hero for Live Armory Upgrades)
    this.shards = [];
    this.shardGeo = new THREE.OctahedronGeometry(0.19, 0);
    this.shardMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
    this.shardGlowGeo = new THREE.OctahedronGeometry(0.27, 0);
    this.shardGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff7b1c,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
  }

  clear() {
    for (const item of this.items) {
      this.scene.remove(item.root);
    }
    this.items = [];
    for (const s of this.shards) {
      this.scene.remove(s.mesh);
    }
    this.shards = [];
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
      this.spawnCrate(pos.clone().add(new THREE.Vector3(1.1, 0, 0)), gem);
      this.spawnCrate(pos.clone().add(new THREE.Vector3(-1.1, 0, 0)), 'armor3');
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
    const def = LOOT_DEFS.mega_chest;
    const root = new THREE.Group();
    root.position.set(pos.x, 0, pos.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    root.add(ring);

    const tallBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.85, 36, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff4a6e,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    tallBeacon.position.y = 18;
    root.add(tallBeacon);

    const crateGroup = new THREE.Group();
    crateGroup.position.y = 0.68;
    const chestBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.86, 1.0),
      new THREE.MeshStandardMaterial({
        color: 0xd99b26,
        emissive: new THREE.Color(0xff5a1f),
        emissiveIntensity: 0.48,
        roughness: 0.26,
        metalness: 0.72
      })
    );
    chestBody.castShadow = true;
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.34, 0.16, 1.06),
      new THREE.MeshBasicMaterial({ color: 0xff4a6e })
    );
    const coreOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe680 })
    );
    coreOrb.position.y = 0.66;
    crateGroup.add(chestBody, trim, coreOrb);
    root.add(crateGroup);
    this.scene.add(root);

    audio?.playAirDropChime?.();
    this.vfx.spawnRing(pos, { color: 0xffd24a, startScale: 0.7, endScale: 5.5, duration: 0.55 });
    this.vfx.spawnBurst(pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 26, 'gold', 9.0);

    this.items.push({
      type: 'mega_chest',
      def,
      root,
      crateGroup,
      ring,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      phase: Math.random() * Math.PI * 2,
      collected: false
    });
  }

  spawnAirDrop(pos, audio) {
    const def = LOOT_DEFS.airdrop;
    const root = new THREE.Group();
    root.position.set(pos.x, 0, pos.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.35, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    root.add(ring);

    // Tall 42m Golden Light Beacon visible across the entire island!
    const tallBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xffdf5c,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const tallBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.82, 42, 12, 1, true), tallBeaconMat);
    tallBeacon.position.y = 21;
    root.add(tallBeacon);

    const crateGroup = new THREE.Group();
    crateGroup.position.y = 30;
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xffc83b,
      emissive: new THREE.Color(0xff9f1c),
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.65
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.8, 1.12), boxMat);
    box.castShadow = true;
    crateGroup.add(box);

    const cyanBand = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.16, 1.18),
      new THREE.MeshBasicMaterial({ color: 0x28f5ff })
    );
    crateGroup.add(cyanBand);

    root.add(crateGroup);
    this.scene.add(root);

    audio?.playAirDropChime?.();
    this.vfx.spawnRing(pos, { color: 0xffd24a, startScale: 0.8, endScale: 5.0, duration: 0.6 });

    this.items.push({
      type: 'airdrop',
      def,
      root,
      crateGroup,
      ring,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      phase: Math.random() * Math.PI * 2,
      dropY: 30,
      landed: false
    });
  }

  spawnHealOrbs(centerPos, count = 3) {
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
      const orbPos = new THREE.Vector3(
        centerPos.x + Math.cos(ang) * 4.4,
        0,
        centerPos.z + Math.sin(ang) * 4.4
      );
      this.spawnCrate(orbPos, 'heal_orb');
    }
  }

  spawnCrate(pos, type = 'medkit') {
    const def = LOOT_DEFS[type] || LOOT_DEFS.medkit;
    const root = new THREE.Group();
    root.position.set(pos.x, 0, pos.z);

    // Ground glow ring (high-contrast daylight readability)
    const ringMat = new THREE.MeshBasicMaterial({
      color: def.ringColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.06;
    root.add(ring);

    // Subtle vertical beacon beam so loot is visible across open fields
    const beamMat = new THREE.MeshBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beam = new THREE.Mesh(this.beamGeo, beamMat);
    beam.position.y = 1.15;
    root.add(beam);

    // Floating bobbing crate body
    const crateGroup = new THREE.Group();
    crateGroup.position.y = 0.55;
    const boxMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: new THREE.Color(def.color),
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.38
    });
    const box = new THREE.Mesh(this.crateGeo, boxMat);
    box.castShadow = true;
    crateGroup.add(box);

    // Accent trim, glowing weapon gem crystal, emerald heal orb, or white cross
    const topMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    if (type === 'heal_orb') {
      crateGroup.clear();
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0x3ef58a })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.035, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      halo.rotation.x = Math.PI / 2;
      crateGroup.add(orb, halo);
    } else if (def.gemKind || def.superWeapon) {
      const gemMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(def.superWeapon ? 0.34 : 0.28, 0),
        new THREE.MeshBasicMaterial({ color: def.color })
      );
      gemMesh.position.y = 0.58;
      crateGroup.add(gemMesh);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.12, 0.8),
        new THREE.MeshBasicMaterial({ color: def.ringColor })
      );
      crateGroup.add(band);
    } else if (type === 'medkit') {
      const h = new THREE.Mesh(this.crossHGeo, topMat);
      h.position.y = 0.27;
      const v = new THREE.Mesh(this.crossVGeo, topMat);
      v.position.y = 0.27;
      crateGroup.add(h, v);
    } else {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), topMat);
      crateGroup.add(band);
    }

    root.add(crateGroup);
    this.scene.add(root);

    this.items.push({
      type,
      def,
      root,
      crateGroup,
      ring,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      phase: Math.random() * Math.PI * 2,
      collected: false
    });
  }

  spawnShards(pos, count = 5, totalValue = 25) {
    const n = Math.max(1, count);
    const baseVal = Math.floor(totalValue / n);
    let rem = totalValue - baseVal * n;
    for (let i = 0; i < n; i++) {
      const value = baseVal + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(this.shardGeo, this.shardMat));
      grp.add(new THREE.Mesh(this.shardGlowGeo, this.shardGlowMat));
      grp.position.set(pos.x, 0.7, pos.z);
      this.scene.add(grp);

      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.7;
      const spd = 2.4 + Math.random() * 2.6;
      this.shards.push({
        mesh: grp,
        pos: grp.position,
        vx: Math.cos(ang) * spd,
        vy: 3.6 + Math.random() * 2.4,
        vz: Math.sin(ang) * spd,
        age: 0,
        value
      });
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
          this.vfx.spawnBurst(item.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 18, 'gold', 7.5);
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
          this.scene.remove(item.root);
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
        this.vfx.spawnBurst(s.pos.clone(), 3, 'gold', 3.5, 6);
        onShardPickup?.(s.value);
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
  }

  _applyLoot(item, player, audio, onLootToast, onShardPickup) {
    const pos = item.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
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
      this.vfx.spawnBurst(pos, 24, 'gold', 8.5);
      this.vfx.spawnBurst(pos, 18, 'cyan', 7.5);
      this.vfx.spawnCallout(pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 'MYTHIC OVERCHARGE + SUPER WEAPON!', 'callout-gold', 1.35);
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
      this.vfx.spawnBurst(pos, 28, 'gold', 9.5);
      this.vfx.spawnCallout(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 'MEGA CHEST! +1 PET LV · FULL ARMOR!', 'callout-gold', 1.45);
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
