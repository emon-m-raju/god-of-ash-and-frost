import * as THREE from 'three';

const _geoCache = new Map();

function shellGeo(w, h, d) {
  const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
  let g = _geoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    _geoCache.set(key, g);
  }
  return g;
}

/**
 * Dynamic hit-flash / lock-on / stun rim glow for enemies.
 * Uses slightly enlarged BackSide additive shells parented to body parts, sharing one
 * material per entity. Shells are hidden (zero draw cost) whenever the glow is off.
 *
 * entries: [{ parent, w, h, d, x, y, z }]
 */
export function createRim(entries) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff6a2b,
    transparent: true,
    opacity: 0,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const meshes = [];
  for (const e of entries) {
    const mesh = new THREE.Mesh(shellGeo(e.w * 1.2 + 0.05, e.h * 1.12 + 0.05, e.d * 1.3 + 0.05), mat);
    mesh.position.set(e.x || 0, e.y || 0, e.z || 0);
    mesh.visible = false;
    e.parent.add(mesh);
    meshes.push(mesh);
  }

  let current = -1;
  let flashHex = 0xff6a2b;

  const api = {
    mat,
    meshes,
    set(opacity) {
      if (opacity === current) return;
      current = opacity;
      mat.opacity = opacity;
      const visible = opacity > 0.02;
      for (let i = 0; i < meshes.length; i++) meshes[i].visible = visible;
    },
    /** Trigger a hit flash on the owning entity. */
    flash(ent, hex) {
      flashHex = hex;
      ent.rimFlash = 1;
    },
    /** Per-frame: decay flash, blend in lock-on gold and stunned execute-ready pulse. */
    update(dt, ent) {
      ent.rimClock = (ent.rimClock || 0) + dt;
      if (ent.rimFlash > 0) ent.rimFlash = Math.max(0, ent.rimFlash - dt * 4.2);

      const flash = (ent.rimFlash || 0) * 0.92;
      const stun = ent.state === 'stunned' ? 0.42 + Math.sin(ent.rimClock * 9) * 0.14 : 0;
      const lock = ent.lockGlow ? 0.3 + Math.sin(ent.rimClock * 6) * 0.08 : 0;

      let level = flash;
      let hex = flashHex;
      if (stun > level) {
        level = stun;
        hex = 0xffe9a0;
      }
      if (lock > level) {
        level = lock;
        hex = 0xffc24d;
      }
      mat.color.setHex(hex);
      api.set(level < 0.02 ? 0 : level);
    }
  };
  return api;
}

