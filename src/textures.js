import * as THREE from 'three';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Generates radial cracked-stone arena floor albedo & emissive glow maps.
 * Keeps center tiles bright & legible while outer ring glows with volcanic fissures.
 */
export function createArenaFloorTextures() {
  const size = 512;
  const colorCanvas = makeCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');

  const emissiveCanvas = makeCanvas(size, size);
  const eCtx = emissiveCanvas.getContext('2d');

  const cx = size / 2;
  const cy = size / 2;

  // Base stone gradient (readable mid-slate volcanic basalt, lighter near center)
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.5);
  bg.addColorStop(0, '#5a6070');
  bg.addColorStop(0.55, '#464b58');
  bg.addColorStop(0.84, '#363945');
  bg.addColorStop(1, '#27242c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle stone grain speckle
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 3;
    const v = 50 + Math.floor(rand() * 55);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.16)`;
    ctx.fillRect(x, y, s, s);
  }

  // Concentric Greek/temple stone paver rings
  const ringRadii = [48, 96, 146, 196, 232];
  ctx.strokeStyle = 'rgba(20, 22, 28, 0.72)';
  ctx.lineWidth = 2.5;
  ringRadii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Radial stone slab seams
    const count = 8 + idx * 4;
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2 + (idx % 2) * 0.18;
      const inner = idx === 0 ? 18 : ringRadii[idx - 1];
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  });

  // Carved golden-bronze temple ring inlay near center
  ctx.strokeStyle = 'rgba(218, 165, 86, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  // Cracked fissures radiating near the outer ring + scattered stone cracks
  const drawCrack = (startX, startY, angle, steps, stepLen, glowing) => {
    let x = startX;
    let y = startY;
    let a = angle;

    ctx.strokeStyle = 'rgba(15, 13, 18, 0.88)';
    ctx.lineWidth = glowing ? 3.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);

    if (glowing) {
      eCtx.strokeStyle = '#ff6a18';
      eCtx.lineWidth = 3.5;
      eCtx.shadowColor = '#ff9830';
      eCtx.shadowBlur = 8;
      eCtx.beginPath();
      eCtx.moveTo(x, y);
    }

    for (let s = 0; s < steps; s++) {
      a += (rand() - 0.5) * 0.85;
      x += Math.cos(a) * stepLen;
      y += Math.sin(a) * stepLen;
      ctx.lineTo(x, y);
      if (glowing) eCtx.lineTo(x, y);
    }
    ctx.stroke();

    if (glowing) {
      eCtx.stroke();
      eCtx.strokeStyle = '#ffd166';
      eCtx.lineWidth = 1.2;
      eCtx.shadowBlur = 0;
      eCtx.stroke();
    }
  };

  // Edge ember cracks
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const r = 248;
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;
    drawCrack(sx, sy, a + Math.PI + (rand() - 0.5) * 0.45, 5 + Math.floor(rand() * 4), 10, true);
  }

  // Subtle dark stone surface cracks inside arena
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const r = 40 + rand() * 145;
    drawCrack(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rand() * Math.PI * 2, 4, 9, false);
  }

  // Outer molten lava perimeter ring
  eCtx.strokeStyle = '#ff5a14';
  eCtx.lineWidth = 10;
  eCtx.shadowColor = '#ff7b1c';
  eCtx.shadowBlur = 12;
  eCtx.beginPath();
  eCtx.arc(cx, cy, 245, 0, Math.PI * 2);
  eCtx.stroke();
  eCtx.shadowBlur = 0;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

/**
 * Generates vertical fluted temple column stone texture.
 */
export function createColumnTexture() {
  const w = 256;
  const h = 256;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#6c707c';
  ctx.fillRect(0, 0, w, h);

  // Fluted vertical grooves
  const flutes = 16;
  const fw = w / flutes;
  for (let i = 0; i < flutes; i++) {
    const grad = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
    grad.addColorStop(0, '#4d525f');
    grad.addColorStop(0.5, '#7e8390');
    grad.addColorStop(1, '#4d525f');
    ctx.fillStyle = grad;
    ctx.fillRect(i * fw, 0, fw, h);
  }

  // Horizontal weathered mortar rings & ash scorch at bottom
  ctx.fillStyle = 'rgba(22, 20, 26, 0.35)';
  for (let y = 32; y < h; y += 64) {
    ctx.fillRect(0, y, w, 3);
  }

  const bottomScorch = ctx.createLinearGradient(0, h * 0.65, 0, h);
  bottomScorch.addColorStop(0, 'rgba(30, 20, 15, 0)');
  bottomScorch.addColorStop(1, 'rgba(32, 18, 12, 0.55)');
  ctx.fillStyle = bottomScorch;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates circular rune pattern for the hero's guardian shield.
 */
export function createShieldTexture() {
  const size = 256;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 10, c, c, c);
  grad.addColorStop(0, '#e3b35c');
  grad.addColorStop(0.32, '#9b6b2f');
  grad.addColorStop(0.75, '#59422b');
  grad.addColorStop(0.92, '#d89b44');
  grad.addColorStop(1, '#4a3520');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, 94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(c, c, 64, 0, Math.PI * 2);
  ctx.stroke();

  // Geometric Spartan/Nordic spokes
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.72)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30);
    ctx.lineTo(c + Math.cos(a) * 94, c + Math.sin(a) * 94);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft glowing radial particle sprite for embers, sparks, and flames.
 */
export function createGlowSpriteTexture() {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.3, 'rgba(255, 230, 175, 0.85)');
  g.addColorStop(0.7, 'rgba(255, 120, 35, 0.32)');
  g.addColorStop(1, 'rgba(255, 80, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/**
 * Soft white flake sprite for distant falling mountain snow.
 */
export function createSnowSpriteTexture() {
  const size = 32;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.45, 'rgba(235, 245, 255, 0.7)');
  g.addColorStop(1, 'rgba(220, 235, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
