import * as THREE from 'three';
import { createGlowSpriteTexture } from './textures.js';

const POOL_SIZE = 64;

/**
 * Pooled collectibles: golden-orange Ember Shards (currency) and green Health Orbs
 * (dropped by finishers). Items pop out, then magnetize/fly toward the player.
 * Shared geometries + materials; zero per-pickup allocations after construction.
 */
export class PickupManager {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.cb = callbacks;

    const glowTex = createGlowSpriteTexture();
    this.shardGeo = new THREE.OctahedronGeometry(0.17, 0);
    this.orbGeo = new THREE.OctahedronGeometry(0.25, 1);
    this.shardMat = new THREE.MeshBasicMaterial({ color: 0xffa530 });
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x5dff8e });
    this.shardHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff9a2e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.orbHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x4dff7a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.haloEnabled = true;
    this.items = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(this.shardGeo, this.shardMat);
      const halo = new THREE.Sprite(this.shardHaloMat);
      halo.scale.set(0.9, 0.9, 1);
      group.add(mesh);
      group.add(halo);
      group.visible = false;
      scene.add(group);
      this.items.push({
        group,
        mesh,
        halo,
        active: false,
        type: 'shard',
        state: 'pop',
        value: 1,
        age: 0,
        delay: 0.6,
        speed: 6,
        vel: new THREE.Vector3()
      });
    }
  }

  setQuality(fast) {
    this.haloEnabled = !fast;
    for (const it of this.items) it.halo.visible = this.haloEnabled;
  }

  _acquire() {
    for (const it of this.items) {
      if (!it.active) return it;
    }
    return null;
  }

  _activate(it, type, pos, value) {
    it.active = true;
    it.type = type;
    it.state = 'pop';
    it.value = value;
    it.age = 0;
    it.speed = type === 'orb' ? 9 : 6;
    it.mesh.geometry = type === 'orb' ? this.orbGeo : this.shardGeo;
    it.mesh.material = type === 'orb' ? this.orbMat : this.shardMat;
    it.halo.material = type === 'orb' ? this.orbHaloMat : this.shardHaloMat;
    it.halo.visible = this.haloEnabled;
    it.halo.scale.set(type === 'orb' ? 1.5 : 0.9, type === 'orb' ? 1.5 : 0.9, 1);
    it.group.position.set(pos.x, Math.max(0.5, pos.y), pos.z);
    it.group.scale.setScalar(1);
    it.group.visible = true;
  }

  spawnShards(pos, count, valueEach = 1) {
    for (let i = 0; i < count; i++) {
      const it = this._acquire();
      if (!it) {
        // Pool exhausted: credit immediately so no currency is ever lost
        this.cb.onShard?.(valueEach);
        continue;
      }
      this._activate(it, 'shard', pos, valueEach);
      const ang = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 3.2;
      it.vel.set(Math.cos(ang) * r, 5 + Math.random() * 4, Math.sin(ang) * r);
      it.delay = 0.55 + Math.random() * 0.3;
    }
  }

  spawnHealthOrbs(pos, count, healEach = 18) {
    for (let i = 0; i < count; i++) {
      const it = this._acquire();
      if (!it) {
        this.cb.onHeal?.(healEach);
        continue;
      }
      this._activate(it, 'orb', pos, healEach);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.8;
      it.vel.set(Math.cos(ang) * 2.4, 7 + Math.random() * 2, Math.sin(ang) * 2.4);
      it.delay = 0.3;
    }
  }

  /** Make every airborne/resting pickup fly to the player immediately. */
  magnetAll() {
    for (const it of this.items) {
      if (it.active && it.state === 'pop') it.delay = 0;
    }
  }

  _collect(it) {
    it.active = false;
    it.group.visible = false;
    if (it.type === 'orb') this.cb.onHeal?.(it.value);
    else this.cb.onShard?.(it.value);
  }

  /** Instantly credit everything still in flight (used when the shrine opens). */
  collectAllInstant() {
    for (const it of this.items) {
      if (it.active) this._collect(it);
    }
  }

  clear() {
    for (const it of this.items) {
      it.active = false;
      it.group.visible = false;
    }
  }

  getActiveShardCount() {
    let n = 0;
    for (const it of this.items) {
      if (it.active && it.type === 'shard') n++;
    }
    return n;
  }

  update(dt, playerPos) {
    const tx = playerPos.x;
    const ty = playerPos.y + 1.15;
    const tz = playerPos.z;

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) continue;
      it.age += dt;
      const g = it.group;

      if (it.state === 'pop') {
        it.vel.y -= 24 * dt;
        g.position.x += it.vel.x * dt;
        g.position.y += it.vel.y * dt;
        g.position.z += it.vel.z * dt;
        if (g.position.y < 0.4) {
          g.position.y = 0.4;
          it.vel.y = Math.abs(it.vel.y) > 1.5 ? -it.vel.y * 0.38 : 0;
          it.vel.x *= 0.7;
          it.vel.z *= 0.7;
        }
        const dx = tx - g.position.x;
        const dz = tz - g.position.z;
        const near = it.age > 0.3 && dx * dx + dz * dz < 4.6 * 4.6;
        if (it.age >= it.delay || near) it.state = 'magnet';
      } else {
        const dx = tx - g.position.x;
        const dy = ty - g.position.y;
        const dz = tz - g.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
        const accel = it.type === 'orb' ? 62 : 74;
        const maxSpeed = it.type === 'orb' ? 34 : 40;
        it.speed = Math.min(maxSpeed, it.speed + accel * dt);
        const step = it.speed * dt;
        if (dist <= step + 0.65) {
          this._collect(it);
          continue;
        }
        g.position.x += (dx / dist) * step;
        g.position.y += (dy / dist) * step;
        g.position.z += (dz / dist) * step;
      }

      it.mesh.rotation.y += 6 * dt;
      it.mesh.rotation.x += 3 * dt;
      const pulse = 1 + Math.sin(it.age * 12) * 0.12;
      g.scale.setScalar(pulse);
    }
  }
}

