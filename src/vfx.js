import * as THREE from 'three';

const _proj = new THREE.Vector3();

/**
 * High-FPS pooled particle bursts, expanding shockwaves, weapon slash arcs,
 * and 3D->2D floating combat callouts.
 */
export class VFXManager {
  constructor(scene, overlayEl) {
    this.scene = scene;
    this.overlayEl = overlayEl;

    // Shared particle geometries & materials (no per-hit allocations)
    const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.particleMats = {
      gold: new THREE.MeshBasicMaterial({ color: 0xffdf78 }),
      orange: new THREE.MeshBasicMaterial({ color: 0xff7b29 }),
      frost: new THREE.MeshBasicMaterial({ color: 0x76ecff }),
      electric: new THREE.MeshBasicMaterial({ color: 0x9cf9ff }),
      amethyst: new THREE.MeshBasicMaterial({ color: 0xc96bff }),
      crimson: new THREE.MeshBasicMaterial({ color: 0xff4242 }),
      cyan: new THREE.MeshBasicMaterial({ color: 0x28f5ff }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x6d28d9 }),
      dust: new THREE.MeshBasicMaterial({ color: 0x9aa2b2 })
    };

    this.particles = [];
    const maxParticles = 140;
    for (let i = 0; i < maxParticles; i++) {
      const mesh = new THREE.Mesh(shardGeo, this.particleMats.gold);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.4,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 16,
        baseScale: 1
      });
    }
    this.particleCursor = 0;
    this.fast = false;
    this.particleLimit = this.particles.length;

    // Pooled expanding shockwave rings
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.35,
        startScale: 0.5,
        endScale: 3.5
      });
    }

    // Pooled curved energy slash arcs (centered around -Y so +90deg X tilt faces -Z forward)
    this.slashes = [];
    const slashGeo = new THREE.RingGeometry(1.15, 1.95, 16, 1, -Math.PI / 2 - Math.PI * 0.42, Math.PI * 0.84);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x80ecff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.slashes.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.18,
        spinSpeed: 8
      });
    }

    // Pooled jagged Chain Lightning Arcs (for Stormbreaker Thunder Axe)
    this.lightningArcs = [];
    for (let i = 0; i < 6; i++) {
      const pts = [];
      for (let k = 0; k < 7; k++) pts.push(new THREE.Vector3());
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x9cf7ff,
        transparent: true,
        opacity: 0.95
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      scene.add(line);
      this.lightningArcs.push({ line, geo, mat, active: false, life: 0, maxLife: 0.22 });
    }

    // Pooled DOM floating combat text
    this.callouts = [];
    for (let i = 0; i < 24; i++) {
      const el = document.createElement('div');
      el.className = 'combat-callout hidden';
      overlayEl.appendChild(el);
      this.callouts.push({
        el,
        active: false,
        life: 0,
        maxLife: 0.75,
        worldPos: new THREE.Vector3(),
        riseSpeed: 1.5
      });
    }
    this.calloutCursor = 0;
  }

  setQuality(fast) {
    this.fast = Boolean(fast);
    this.particleLimit = this.fast ? 56 : this.particles.length;
    if (this.particleCursor >= this.particleLimit) this.particleCursor = 0;
  }

  spawnBurst(pos, count = 12, kind = 'orange', speed = 6.5, gravity = 14) {
    const mat = this.particleMats[kind] || this.particleMats.orange;
    const total = this.fast ? Math.max(1, Math.ceil(count * 0.5)) : count;
    for (let i = 0; i < total; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particleLimit;

      p.active = true;
      p.life = 0;
      p.maxLife = 0.25 + Math.random() * 0.28;
      p.gravity = gravity;
      p.baseScale = 0.6 + Math.random() * 0.9;

      p.mesh.material = mat;
      p.mesh.position.copy(pos);
      p.mesh.scale.setScalar(p.baseScale);
      p.mesh.visible = true;

      const theta = Math.random() * Math.PI * 2;
      const up = 0.25 + Math.random() * 0.85;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vx = Math.cos(theta) * spd;
      p.vy = up * spd;
      p.vz = Math.sin(theta) * spd;
    }
  }

  spawnRing(pos, { color = 0xffc857, startScale = 0.5, endScale = 3.8, duration = 0.34, yOffset = 0.08 } = {}) {
    const r = this.rings.find((item) => !item.active) || this.rings[0];
    r.active = true;
    r.life = 0;
    r.maxLife = duration;
    r.startScale = startScale;
    r.endScale = endScale;
    r.mat.color.setHex(color);
    r.mat.opacity = 0.92;
    r.mesh.position.set(pos.x, pos.y + yOffset, pos.z);
    r.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
    r.mesh.scale.setScalar(startScale);
    r.mesh.visible = true;
  }

  spawnSlashArc(origin, yaw, tiltRoll, color = 0x76ecff, scale = 1.0, reverse = false) {
    const s = this.slashes.find((item) => !item.active) || this.slashes[0];
    s.active = true;
    s.life = 0;
    s.maxLife = 0.19;
    s.spinSpeed = reverse ? -9.5 : 9.5;
    s.mat.color.setHex(color);
    s.mat.opacity = 0.88;
    s.mesh.position.set(origin.x, origin.y + 1.18, origin.z);
    s.mesh.rotation.set(Math.PI / 2, 0, 0);
    s.mesh.rotation.order = 'YXZ';
    s.mesh.rotation.y = yaw;
    s.mesh.rotation.x = Math.PI / 2 + tiltRoll;
    s.mesh.rotation.z = reverse ? 0.5 : -0.5;
    s.mesh.scale.setScalar(scale);
    s.mesh.visible = true;
  }

  spawnLightningArc(fromPos, toPos, color = 0x9cf7ff) {
    const arc = this.lightningArcs.find((a) => !a.active) || this.lightningArcs[0];
    arc.active = true;
    arc.life = 0;
    arc.maxLife = 0.22;
    arc.mat.color.setHex(color);
    arc.mat.opacity = 1.0;

    const arr = arc.geo.attributes.position.array;
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : 0.42;
      arr[i * 3] = THREE.MathUtils.lerp(fromPos.x, toPos.x, t) + (Math.random() - 0.5) * jitter;
      arr[i * 3 + 1] = THREE.MathUtils.lerp(fromPos.y, toPos.y, t) + (Math.random() - 0.5) * jitter + (i > 0 && i < segs ? 0.2 : 0);
      arr[i * 3 + 2] = THREE.MathUtils.lerp(fromPos.z, toPos.z, t) + (Math.random() - 0.5) * jitter;
    }
    arc.geo.attributes.position.needsUpdate = true;
    arc.line.visible = true;
  }

  spawnCallout(worldPos, text, styleClass = 'callout-dmg', duration = 0.78) {
    const c = this.callouts[this.calloutCursor];
    this.calloutCursor = (this.calloutCursor + 1) % this.callouts.length;

    c.active = true;
    c.life = 0;
    c.maxLife = duration;
    c.worldPos.copy(worldPos);
    c.worldPos.x += (Math.random() - 0.5) * 0.45;
    c.worldPos.y += 0.25;
    c.riseSpeed = styleClass === 'callout-parry' || styleClass === 'callout-break' ? 1.85 : 1.35;

    c.el.textContent = text;
    c.el.className = `combat-callout ${styleClass}`;
    c.el.style.opacity = '1';
  }

  update(dt, camera) {
    // Update particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vy *= -0.35;
      }
      p.mesh.rotation.x += 9 * dt;
      p.mesh.rotation.y += 7 * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(p.baseScale * t);
    }

    // Update shockwave rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - p, 2);
      const s = THREE.MathUtils.lerp(r.startScale, r.endScale, ease);
      r.mesh.scale.setScalar(s);
      r.mat.opacity = 0.9 * (1 - p);
    }

    // Update slash arcs
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.life / s.maxLife;
      s.mesh.rotation.z += s.spinSpeed * dt;
      s.mat.opacity = 0.9 * (1 - p);
    }

    // Update chain lightning arcs
    for (let i = 0; i < this.lightningArcs.length; i++) {
      const arc = this.lightningArcs[i];
      if (!arc.active) continue;
      arc.life += dt;
      if (arc.life >= arc.maxLife) {
        arc.active = false;
        arc.line.visible = false;
        continue;
      }
      arc.mat.opacity = 1 - arc.life / arc.maxLife;
    }

    // Update projected 2D callouts
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < this.callouts.length; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        c.el.classList.add('hidden');
        continue;
      }
      c.worldPos.y += c.riseSpeed * dt;
      _proj.copy(c.worldPos).project(camera);
      if (_proj.z > 1) {
        c.el.style.opacity = '0';
        continue;
      }
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      const alpha = Math.min(1, (1 - c.life / c.maxLife) * 1.6);
      c.el.style.left = `${sx}px`;
      c.el.style.top = `${sy}px`;
      c.el.style.opacity = String(alpha);
    }
  }

  clearOverlay() {
    for (const c of this.callouts) {
      c.active = false;
      c.el.classList.add('hidden');
    }
  }
}

