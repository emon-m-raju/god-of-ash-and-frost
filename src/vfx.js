import * as THREE from 'three';

const _proj = new THREE.Vector3();
const _vTmp = new THREE.Vector3();

/**
 * High-FPS pooled particle bursts, expanding shockwaves, weapon slash arcs,
 * and 3D->2D floating combat callouts.
 */
export class VFXManager {
  constructor(scene, overlayEl, isMobile = false) {
    this.scene = scene;
    this.overlayEl = overlayEl;
    this.isMobile = Boolean(isMobile);
    this.viewW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    this.viewH = typeof window !== 'undefined' ? window.innerHeight : 720;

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
    const maxParticles = 70;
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
    this.particleLimit = this.isMobile ? 35 : 70;

    // Pooled expanding shockwave rings
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 16);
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

    // Pooled 0.65s Enemy Telegraph Ground Warning Rings (filling inner disc + outer rim)
    this.warnings = [];
    const warnOuterGeo = new THREE.RingGeometry(0.92, 1.0, 18);
    warnOuterGeo.rotateX(-Math.PI / 2);
    const warnFillGeo = new THREE.CircleGeometry(1.0, 18);
    warnFillGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff2a3a,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xff2a3a,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(warnOuterGeo, outerMat);
      const fill = new THREE.Mesh(warnFillGeo, fillMat);
      fill.scale.setScalar(0.05);
      grp.add(outer, fill);
      grp.visible = false;
      scene.add(grp);
      this.warnings.push({
        grp,
        outerMat,
        fillMat,
        fill,
        active: false,
        life: 0,
        maxLife: 0.65,
        radius: 3.0
      });
    }

    // Pooled Sniper / Projectile Telegraph Warning Laser Lines
    this.warningLines = [];
    const lineGeo = new THREE.BoxGeometry(0.11, 0.04, 1.0);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2846,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(lineGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.warningLines.push({ mesh, mat, active: false, life: 0, maxLife: 0.65 });
    }

    // Pooled towering vertical Lightning Pillars for God Slayer Wrath Ultimate
    this.pillars = [];
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.85, 22, 10, 1, true);
    pillarGeo.translate(0, 11, 0);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x28f5ff : 0xffd24a,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(pillarGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pillars.push({ mesh, mat, active: false, life: 0, maxLife: 0.55 });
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
    for (let i = 0; i < 20; i++) {
      const el = document.createElement('div');
      el.className = 'combat-callout hidden';
      overlayEl.appendChild(el);
      this.callouts.push({
        el,
        active: false,
        life: 0,
        maxLife: 0.75,
        worldPos: new THREE.Vector3(),
        riseSpeed: 1.5,
        lastOp: ''
      });
    }
    this.calloutCursor = 0;
  }

  setViewportSize(w, h) {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
  }

  setQuality(fast) {
    this.fast = Boolean(fast);
    const cap = this.isMobile ? 35 : 70;
    this.particleLimit = this.fast ? Math.max(20, Math.floor(cap * 0.65)) : cap;
    if (this.particleCursor >= this.particleLimit) this.particleCursor = 0;
  }

  setParticleScale(scale = 1.0) {
    const cap = this.isMobile ? 35 : 70;
    const s = Math.max(0.35, Math.min(1.0, scale));
    this.particleLimit = Math.max(20, Math.min(cap, Math.floor(cap * s)));
    if (this.particleCursor >= this.particleLimit) this.particleCursor = 0;
  }

  spawnConfettiBurst(pos, count = 18) {
    const kinds = ['gold', 'cyan', 'crimson', 'amethyst', 'frost'];
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      _vTmp.set(
        pos.x + (Math.random() - 0.5) * 4.5,
        pos.y + Math.random() * 2.5,
        pos.z + (Math.random() - 0.5) * 4.5
      );
      this.spawnBurst(_vTmp, 1, kind, 5.8, 5.5);
    }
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

  spawnWarningRing(pos, { color = 0xff2a3a, radius = 3.0, duration = 0.65 } = {}) {
    const w = this.warnings.find((item) => !item.active) || this.warnings[0];
    w.active = true;
    w.life = 0;
    w.maxLife = duration;
    w.radius = radius;
    w.outerMat.color.setHex(color);
    w.fillMat.color.setHex(color);
    w.outerMat.opacity = 0.92;
    w.fillMat.opacity = 0.25;
    w.fill.scale.setScalar(0.08);
    w.grp.position.set(pos.x, 0.07, pos.z);
    w.grp.scale.setScalar(radius);
    w.grp.visible = true;
  }

  spawnWarningLine(startPos, endPos, { color = 0xff2846, duration = 0.65 } = {}) {
    const wl = this.warningLines.find((item) => !item.active) || this.warningLines[0];
    const dx = endPos.x - startPos.x;
    const dy = (endPos.y || 1.2) - (startPos.y || 1.2);
    const dz = endPos.z - startPos.z;
    const len = Math.max(1.0, Math.hypot(dx, dy, dz));
    wl.active = true;
    wl.life = 0;
    wl.maxLife = duration;
    wl.mat.color.setHex(color);
    wl.mat.opacity = 0.78;
    wl.mesh.position.set(
      (startPos.x + endPos.x) * 0.5,
      ((startPos.y || 1.2) + (endPos.y || 1.2)) * 0.5,
      (startPos.z + endPos.z) * 0.5
    );
    wl.mesh.scale.set(1, 1, len);
    wl.mesh.lookAt(endPos.x, endPos.y || 1.2, endPos.z);
    wl.mesh.visible = true;
  }

  spawnLightningPillar(pos, color = 0x28f5ff, scale = 1.0) {
    const p = this.pillars.find((item) => !item.active) || this.pillars[0];
    p.active = true;
    p.life = 0;
    p.maxLife = 0.55;
    p.mat.color.setHex(color);
    p.mat.opacity = 0.92;
    p.mesh.position.set(pos.x, pos.y, pos.z);
    p.mesh.scale.set(scale, 1, scale);
    p.mesh.visible = true;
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
    c.lastOp = '1.00';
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

    // Update warning rings & sniper lines
    for (let i = 0; i < this.warnings.length; i++) {
      const w = this.warnings[i];
      if (!w.active) continue;
      w.life += dt;
      if (w.life >= w.maxLife) {
        w.active = false;
        w.grp.visible = false;
        continue;
      }
      const p = w.life / w.maxLife;
      w.fill.scale.setScalar(Math.min(1, p));
      w.fillMat.opacity = 0.18 + p * 0.28;
      w.outerMat.opacity = 0.75 + Math.sin(p * Math.PI * 6) * 0.22;
    }

    for (let i = 0; i < this.warningLines.length; i++) {
      const wl = this.warningLines[i];
      if (!wl.active) continue;
      wl.life += dt;
      if (wl.life >= wl.maxLife) {
        wl.active = false;
        wl.mesh.visible = false;
        continue;
      }
      const p = wl.life / wl.maxLife;
      wl.mat.opacity = 0.45 + Math.sin(p * Math.PI * 8) * 0.35;
    }

    // Update God Slayer Lightning Pillars
    for (let i = 0; i < this.pillars.length; i++) {
      const pl = this.pillars[i];
      if (!pl.active) continue;
      pl.life += dt;
      if (pl.life >= pl.maxLife) {
        pl.active = false;
        pl.mesh.visible = false;
        continue;
      }
      const prog = pl.life / pl.maxLife;
      pl.mesh.rotation.y += 12 * dt;
      pl.mat.opacity = (1 - prog) * 0.92;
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

    // Update projected 2D callouts (GPU translate3d - zero layout reflows)
    const w = this.viewW;
    const h = this.viewH;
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
        if (c.lastOp !== '0') {
          c.lastOp = '0';
          c.el.style.opacity = '0';
        }
        continue;
      }
      const sx = ((_proj.x * 0.5 + 0.5) * w).toFixed(1);
      const sy = ((-_proj.y * 0.5 + 0.5) * h).toFixed(1);
      const op = Math.min(1, (1 - c.life / c.maxLife) * 1.6).toFixed(2);
      c.el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      if (op !== c.lastOp) {
        c.lastOp = op;
        c.el.style.opacity = op;
      }
    }
  }

  clearOverlay() {
    for (const c of this.callouts) {
      c.active = false;
      c.el.classList.add('hidden');
    }
  }
}

