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
  }

  clear() {
    for (const item of this.items) {
      this.scene.remove(item.root);
    }
    this.items = [];
  }

  spawnInitialLoot(spawnPoints) {
    this.clear();
    const cycle = ['medkit', 'armor1', 'ammo', 'armor2', 'medkit', 'upgrade', 'ammo', 'armor3'];
    spawnPoints.forEach((sp, idx) => {
      if (!sp) return;
      const pos = sp.pos ? sp.pos : sp;
      const type = sp.type || cycle[idx % cycle.length];
      if (typeof pos.x === 'number' && typeof pos.z === 'number') {
        this.spawnCrate(pos, type);
      }
    });
  }

  spawnEnemyDrop(pos) {
    const roll = Math.random();
    let type = 'ammo';
    if (roll < 0.36) type = 'medkit';
    else if (roll < 0.64) type = 'ammo';
    else if (roll < 0.82) type = 'armor2';
    else if (roll < 0.93) type = 'upgrade';
    else type = 'armor3';
    this.spawnCrate(pos, type);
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

    // Accent trim or white cross on top
    const topMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    if (type === 'medkit') {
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

  update(dt, elapsed, player, audio, onLootToast) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.crateGroup.rotation.y += dt * 1.45;
      item.crateGroup.position.y = 0.54 + Math.sin(elapsed * 2.8 + item.phase) * 0.12;
      item.ring.scale.setScalar(0.95 + Math.sin(elapsed * 3.2 + item.phase) * 0.08);

      if (!player.isAlive()) continue;
      const dist = Math.hypot(player.position.x - item.pos.x, player.position.z - item.pos.z);
      if (dist < 2.05) {
        const picked = this._applyLoot(item, player, audio, onLootToast);
        if (picked) {
          this.scene.remove(item.root);
          this.items.splice(i, 1);
        }
      }
    }
  }

  _applyLoot(item, player, audio, onLootToast) {
    const pos = item.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
    if (item.type === 'medkit') {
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
