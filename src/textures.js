import * as THREE from 'three';

const _cache = {};
const _isMobTex =
  typeof window !== 'undefined' &&
  (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) ||
    window.innerWidth <= 820);
const _TEX_SIZE = _isMobTex ? 128 : 256;
const _DETAIL_MUL = _isMobTex ? 0.35 : 1;

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext('2d') };
}

function finalizeTexture(canvas, isColor = true, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp offscreen PBR Albedo, Bump, and Roughness maps for:
 *  - Realistic Human Skin (pores, natural warmth, knuckles/scar variation)
 *  - Brushed Steel & Dark Iron (micro-scratches & edge wear)
 *  - Stitched Saddle Leather (organic grain + stitch seams)
 *  - Layered Fur Trim & Panther Coat
 *  - Woven Tactical Fabric (olive tunic & crimson cloth)
 *  - Etched Obsidian Plate Armor
 *  - Multi-layered Realistic Eyes (sclera, fibrous iris, pupil)
 */
export function getSkinMaps() {
  if (_cache.skin) return _cache.skin;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);
  const rgh = makeCanvas(size);

  // Neutral-warm base so skin hex tints cleanly
  alb.ctx.fillStyle = '#f7ede6';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#888888'; // ~0.53 roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Subtle subsurface warmth blotches
  const blotches = Math.round(65 * _DETAIL_MUL);
  for (let i = 0; i < blotches; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 12 + Math.random() * 24;
    const g = alb.ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255, 210, 196, 0.14)' : 'rgba(218, 178, 158, 0.12)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    alb.ctx.fillStyle = g;
    alb.ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine organic skin pores
  const pores = Math.round(4800 * _DETAIL_MUL);
  for (let i = 0; i < pores; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const dark = Math.random() < 0.5;
    bmp.ctx.fillStyle = dark ? 'rgba(95,95,95,0.28)' : 'rgba(165,165,165,0.22)';
    bmp.ctx.fillRect(x, y, 1.5, 1.5);
    alb.ctx.fillStyle = dark ? 'rgba(180,145,130,0.06)' : 'rgba(255,245,240,0.06)';
    alb.ctx.fillRect(x, y, 2, 2);
    rgh.ctx.fillStyle = dark ? 'rgba(155,155,155,0.16)' : 'rgba(115,115,115,0.16)';
    rgh.ctx.fillRect(x, y, 2, 2);
  }

  _cache.skin = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false),
    roughnessMap: finalizeTexture(rgh.canvas, false)
  };
  return _cache.skin;
}

export function getMetalMaps() {
  if (_cache.metal) return _cache.metal;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);
  const rgh = makeCanvas(size);

  alb.ctx.fillStyle = '#e6ebf0';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#444444'; // ~0.27 base roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Anisotropic brushed metal strokes
  const strokes = Math.round(1600 * _DETAIL_MUL);
  for (let i = 0; i < strokes; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 18 + Math.random() * 54;
    const bright = Math.random() < 0.5;
    alb.ctx.strokeStyle = bright ? 'rgba(255,255,255,0.14)' : 'rgba(120,130,145,0.16)';
    alb.ctx.lineWidth = 1;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x, y);
    alb.ctx.lineTo(x + len, y + (Math.random() - 0.5) * 2);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = bright ? 'rgba(170,170,170,0.22)' : 'rgba(90,90,90,0.22)';
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + len, y);
    bmp.ctx.stroke();

    rgh.ctx.strokeStyle = bright ? 'rgba(55,55,55,0.25)' : 'rgba(105,105,105,0.25)';
    rgh.ctx.beginPath();
    rgh.ctx.moveTo(x, y);
    rgh.ctx.lineTo(x + len, y);
    rgh.ctx.stroke();
  }

  // Battle nicks & micro-scratches
  for (let i = 0; i < 55; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const ang = Math.random() * Math.PI;
    const len = 8 + Math.random() * 20;
    bmp.ctx.strokeStyle = 'rgba(40,40,40,0.55)';
    bmp.ctx.lineWidth = 1.4;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bmp.ctx.stroke();
    alb.ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    alb.ctx.lineWidth = 1;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x, y + 1);
    alb.ctx.lineTo(x + Math.cos(ang) * len, y + 1 + Math.sin(ang) * len);
    alb.ctx.stroke();
  }

  _cache.metal = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false),
    roughnessMap: finalizeTexture(rgh.canvas, false)
  };
  return _cache.metal;
}

export function getLeatherMaps() {
  if (_cache.leather) return _cache.leather;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);
  const rgh = makeCanvas(size);

  alb.ctx.fillStyle = '#ebdfd7';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#787878';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#a4a4a4'; // ~0.64 leather roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Organic pebble leather cells
  const cells = Math.round(2400 * _DETAIL_MUL);
  for (let i = 0; i < cells; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.8 + Math.random() * 3.4;
    bmp.ctx.fillStyle = 'rgba(170,170,170,0.34)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r, 0, Math.PI * 2);
    bmp.ctx.fill();

    alb.ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,245,235,0.08)' : 'rgba(85,55,35,0.12)';
    alb.ctx.beginPath();
    alb.ctx.arc(x, y, r, 0, Math.PI * 2);
    alb.ctx.fill();
  }

  // Border stitched seams
  const drawStitch = (yPos) => {
    bmp.ctx.strokeStyle = '#303030';
    bmp.ctx.lineWidth = 2;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(0, yPos);
    bmp.ctx.lineTo(size, yPos);
    bmp.ctx.stroke();

    for (let x = 6; x < size; x += 14) {
      alb.ctx.fillStyle = '#d8be98';
      alb.ctx.fillRect(x, yPos - 1.5, 7, 3);
      bmp.ctx.fillStyle = '#e8e8e8';
      bmp.ctx.fillRect(x, yPos - 1.5, 7, 3);
    }
  };
  drawStitch(16);
  drawStitch(size - 16);

  _cache.leather = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false),
    roughnessMap: finalizeTexture(rgh.canvas, false)
  };
  return _cache.leather;
}

export function getFabricMaps() {
  if (_cache.fabric) return _cache.fabric;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);

  alb.ctx.fillStyle = '#ececec';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  // Fine tactical twill cross-weave
  for (let y = 0; y < size; y += 4) {
    alb.ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,40,40,0.08)';
    alb.ctx.fillRect(0, y, size, 2);
    bmp.ctx.fillStyle = y % 8 === 0 ? 'rgba(195,195,195,0.32)' : 'rgba(65,65,65,0.32)';
    bmp.ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    alb.ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(40,40,40,0.06)';
    alb.ctx.fillRect(x, 0, 2, size);
    bmp.ctx.fillStyle = x % 8 === 0 ? 'rgba(185,185,185,0.28)' : 'rgba(75,75,75,0.28)';
    bmp.ctx.fillRect(x, 0, 2, size);
  }

  // Subtle fabric fold shadows
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    const g = alb.ctx.createLinearGradient(x, 0, x + 28, size);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    alb.ctx.fillStyle = g;
    alb.ctx.fillRect(0, 0, size, size);
  }

  _cache.fabric = {
    map: finalizeTexture(alb.canvas, true, 2),
    bumpMap: finalizeTexture(bmp.canvas, false, 2)
  };
  return _cache.fabric;
}

export function getFurMaps() {
  if (_cache.fur) return _cache.fur;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);

  alb.ctx.fillStyle = '#e5e2dc';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#707070';
  bmp.ctx.fillRect(0, 0, size, size);

  const strands = Math.round(2200 * _DETAIL_MUL);
  for (let i = 0; i < strands; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 10 + Math.random() * 18;
    const tilt = (Math.random() - 0.5) * 4;
    const light = Math.random() < 0.55;
    alb.ctx.strokeStyle = light ? 'rgba(255,255,255,0.28)' : 'rgba(110,105,98,0.28)';
    alb.ctx.lineWidth = 1.4;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x, y);
    alb.ctx.lineTo(x + tilt, y + len);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = light ? 'rgba(215,215,215,0.4)' : 'rgba(45,45,45,0.4)';
    bmp.ctx.lineWidth = 1.4;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + tilt, y + len);
    bmp.ctx.stroke();
  }

  _cache.fur = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false)
  };
  return _cache.fur;
}

export function getObsidianMaps() {
  if (_cache.obsidian) return _cache.obsidian;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);
  const rgh = makeCanvas(size);

  alb.ctx.fillStyle = '#dcd7e6';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#787878';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#484848';
  rgh.ctx.fillRect(0, 0, size, size);

  // Etched Damascus / runic filigree lines
  for (let i = 0; i < 28; i++) {
    const y0 = i * 9;
    bmp.ctx.strokeStyle = i % 3 === 0 ? 'rgba(215,215,215,0.45)' : 'rgba(45,45,45,0.45)';
    bmp.ctx.lineWidth = 1.8;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(0, y0);
    for (let x = 0; x <= size; x += 16) {
      bmp.ctx.lineTo(x, y0 + Math.sin(x * 0.06 + i) * 5);
    }
    bmp.ctx.stroke();

    alb.ctx.strokeStyle = i % 3 === 0 ? 'rgba(220,185,255,0.16)' : 'rgba(25,20,35,0.22)';
    alb.ctx.lineWidth = 1.5;
    alb.ctx.beginPath();
    alb.ctx.moveTo(0, y0);
    for (let x = 0; x <= size; x += 16) {
      alb.ctx.lineTo(x, y0 + Math.sin(x * 0.06 + i) * 5);
    }
    alb.ctx.stroke();
  }

  _cache.obsidian = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false),
    roughnessMap: finalizeTexture(rgh.canvas, false)
  };
  return _cache.obsidian;
}

export function getPantherFurMaps() {
  if (_cache.panther) return _cache.panther;
  const size = _TEX_SIZE;
  const alb = makeCanvas(size);
  const bmp = makeCanvas(size);

  alb.ctx.fillStyle = '#1b1630';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#757575';
  bmp.ctx.fillRect(0, 0, size, size);

  const hairs = Math.round(2000 * _DETAIL_MUL);
  for (let i = 0; i < hairs; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 14;
    const cyan = Math.random() < 0.12;
    alb.ctx.strokeStyle = cyan ? 'rgba(40, 245, 255, 0.28)' : 'rgba(65, 52, 118, 0.35)';
    alb.ctx.lineWidth = 1.2;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x, y);
    alb.ctx.lineTo(x + (Math.random() - 0.5) * 3, y + len);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = Math.random() < 0.5 ? 'rgba(185,185,185,0.35)' : 'rgba(55,55,55,0.35)';
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x, y + len);
    bmp.ctx.stroke();
  }

  _cache.panther = {
    map: finalizeTexture(alb.canvas, true),
    bumpMap: finalizeTexture(bmp.canvas, false)
  };
  return _cache.panther;
}

export function getEyeTexture(irisHex = 0xf5b841) {
  const key = `eye_${irisHex}`;
  if (_cache[key]) return _cache[key];
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);

  // Soft realistic sclera background
  ctx.fillStyle = '#f3efea';
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const scleraGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.52);
  scleraGrad.addColorStop(0, 'rgba(255,255,255,0)');
  scleraGrad.addColorStop(0.7, 'rgba(220,185,175,0.22)');
  scleraGrad.addColorStop(1, 'rgba(140,85,80,0.45)');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Limbal dark ring
  const irisR = size * 0.24;
  ctx.fillStyle = '#121010';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Fibrous colored iris
  const c = new THREE.Color(irisHex);
  const irisCss = `rgb(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)})`;
  ctx.fillStyle = irisCss;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  for (let a = 0; a < 36; a++) {
    const ang = (a / 36) * Math.PI * 2;
    ctx.strokeStyle = a % 2 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (irisR * 0.35), cy + Math.sin(ang) * (irisR * 0.35));
    ctx.lineTo(cx + Math.cos(ang) * irisR, cy + Math.sin(ang) * irisR);
    ctx.stroke();
  }

  // Deep black pupil
  ctx.fillStyle = '#060608';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Glossy cornea specular catchlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.32, cy - irisR * 0.34, irisR * 0.16, 0, Math.PI * 2);
  ctx.fill();

  _cache[key] = finalizeTexture(canvas, true);
  return _cache[key];
}

/**
 * Generates an offline sunlit sky + warm horizon + lush earth PMREM environment map
 * so steel blades, armor trim, leather, and corneas show crisp realistic reflections.
 */
export function buildSunlitEnvTexture(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 12, 8);
  const pos = skyGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cZenith = new THREE.Color(0x4aa8ff);
  const cHorizon = new THREE.Color(0xfff0d4);
  const cGround = new THREE.Color(0x3b5830);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 20;
    if (y >= 0) tmp.lerpColors(cHorizon, cZenith, Math.pow(y, 0.65));
    else tmp.lerpColors(cHorizon, cGround, Math.min(1, -y * 2.2));
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const skyMesh = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  envScene.add(skyMesh);

  // Bright Sun Specular Hotspot + Cool Sky Bounce Card
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff8e0 })
  );
  sunDisc.position.set(10, 13, 8);
  envScene.add(sunDisc);

  const coolBounce = new THREE.Mesh(
    new THREE.SphereGeometry(4, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x80d4ff })
  );
  coolBounce.position.set(-12, 7, -10);
  envScene.add(coolBounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  skyGeo.dispose();
  skyMesh.material.dispose();
  sunDisc.geometry.dispose();
  sunDisc.material.dispose();
  coolBounce.geometry.dispose();
  coolBounce.material.dispose();
  pmrem.dispose();

  return rt.texture;
}

