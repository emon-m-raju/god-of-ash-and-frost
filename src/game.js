import * as THREE from 'three';
import { buildEnvironment } from './environment.js';
import { VFXManager } from './vfx.js';
import { Player } from './player.js';
import { EnemyManager } from './enemies.js';
import { SoundEngine } from './audio.js';
import { ControlsManager } from './controls.js';
import { PickupManager } from './pickups.js';

const _proj = new THREE.Vector3();
const _focusPos = new THREE.Vector3();

function shortestAngleDiff(current, target) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Ember Shard shrine economy: cost = base + step * currentLevel
const UPGRADES = {
  sharpen: { base: 8, step: 6, max: 5 },
  armor: { base: 8, step: 6, max: 5 },
  runic: { base: 10, step: 6, max: 5 }
};

const _aimDir = new THREE.Vector3();
const _camPosDesired = new THREE.Vector3();
const _camLookDesired = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();
const _aimTargetOut = new THREE.Vector3();
const _ndcAim = new THREE.Vector2(0, 0.12);
const _raycaster = new THREE.Raycaster();

const WAVE_SUBTITLES = [
  'FIRE-FORGED RAIDERS APPROACH',
  'SHIELD BRUTES JOIN THE ASSAULT',
  'MYTHIC TITAN OF FIRE & FROST',
  'ENDLESS CRUCIBLE — GUARDIANS RISE',
  'THE VOLCANIC PEAKS TREMBLE'
];

export class Game {
  constructor(dom) {
    this.dom = dom;
    this.audio = new SoundEngine();

    // Renderer configured for crisp high-FPS across integrated laptops & mobile browsers
    const isMobileLike = window.innerWidth <= 900 || 'ontouchstart' in window;

    // GFX preset: saved preference, else auto-FAST on low-end mobile hardware
    let savedGfx = null;
    try {
      savedGfx = window.localStorage.getItem('ember-peak-gfx');
    } catch {
      savedGfx = null;
    }
    const lowEnd = isMobileLike && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3);
    this.quality = savedGfx === 'fast' || savedGfx === 'high' ? savedGfx : lowEnd ? 'fast' : 'high';

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobileLike || window.devicePixelRatio <= 1.5,
      powerPreference: 'high-performance'
    });
    this._applyPixelRatio();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    dom.container.appendChild(this.renderer.domElement);

    // Scene & Over-the-Shoulder Camera
    this.scene = new THREE.Scene();
    this.baseFov = 58;
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      window.innerWidth / window.innerHeight,
      0.15,
      360
    );

    this.env = buildEnvironment(this.scene);
    this.vfx = new VFXManager(this.scene, dom.worldOverlay);
    this.player = new Player(this.scene, this.vfx, this.audio);
    this.enemies = new EnemyManager(this.scene, this.vfx, dom.worldOverlay);
    this.controls = new ControlsManager(this.renderer.domElement, dom);

    // Phase 3: pickups (Ember Shards + Health Orbs), lock-on reticle, finisher + shrine state
    this._lastShardSfx = 0;
    this.pickups = new PickupManager(this.scene, {
      onShard: (v) => this._onShardCollected(v),
      onHeal: (v) => this._onHealOrbCollected(v)
    });
    this._buildLockReticle();

    this.embers = 0;
    this.lockEnabled = false;
    this.lockTarget = null;
    this.lockBlend = 0;
    this.lockDistExtra = 0;
    this.finisherTimer = 0;
    this.execTarget = null;
    this.execBlend = 0;
    this._execCand = null;
    this._promptTouchMode = null;

    this.setQuality(this.quality, false);

    // Game State
    this.mode = 'menu'; // menu | playing | paused | gameover
    this.elapsed = 0;
    this.lastTime = performance.now();

    // Camera Rig State (yaw 0 looks toward -Z across arena center)
    this.cameraYaw = 0;
    this.cameraPitch = 0.21;
    this.camPosCurrent = new THREE.Vector3(0.84, 2.5, 11.2);
    this.camLookCurrent = new THREE.Vector3(0.45, 1.4, 2.5);
    this.zoomPulse = 0;
    this.shakeTrauma = 0;
    this.hitStopTimer = 0;

    // Vignette flash timers
    this.hitVignetteTimer = 0;
    this.parryFlashTimer = 0;

    // Progression & Stats
    this.wave = 1;
    this.waveClearPending = false;
    this.waveTimer = 0;
    this.kills = 0;
    this.parries = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.runTime = 0;
    this.endlessMode = false;
    this.bossVictoryPending = false;
    this.victorySlowMoTimer = 0;

    window.addEventListener('resize', () => this._onResize());
    this._onResize();

    // Position camera nicely on title backdrop
    this._updateCamera(0.016, true);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    // Slightly widen FOV on narrow portrait phones so arena & enemies remain easy to track
    this.baseFov = w < h ? 65 : 58;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this._applyPixelRatio();
  }

  // ---------------------------------------------------------------------------
  // Phase 3: Graphics quality (GFX: HIGH / FAST)
  // ---------------------------------------------------------------------------

  _applyPixelRatio() {
    const mobileLike = window.innerWidth <= 900 || 'ontouchstart' in window;
    const cap = this.quality === 'fast' ? 1.0 : mobileLike ? 1.5 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  setQuality(mode, persist = true) {
    this.quality = mode === 'fast' ? 'fast' : 'high';
    const fast = this.quality === 'fast';
    document.body.classList.toggle('gfx-fast', fast);
    this._applyPixelRatio();
    this.env.setQuality(fast);
    this.vfx.setQuality(fast);
    this.pickups.setQuality(fast);
    if (persist) {
      try {
        window.localStorage.setItem('ember-peak-gfx', this.quality);
      } catch {
        // Storage unavailable (private mode) - preference simply won't persist
      }
    }
    this.syncSettingsUI();
  }

  toggleQuality() {
    this.setQuality(this.quality === 'fast' ? 'high' : 'fast');
  }

  startNewRun(forceTouchUI = null) {
    this.audio.unlock();
    if (forceTouchUI !== null) {
      this.controls.setTouchOverride(forceTouchUI);
    }

    this.player.reset();
    this.enemies.clearAll();
    this.vfx.clearOverlay();

    this.cameraYaw = 0;
    this.cameraPitch = 0.21;
    this.zoomPulse = 0;
    this.shakeTrauma = 0;
    this.hitStopTimer = 0;
    this.hitVignetteTimer = 0;
    this.parryFlashTimer = 0;

    this.wave = 1;
    this.waveClearPending = false;
    this.waveTimer = 0;
    this.kills = 0;
    this.parries = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.runTime = 0;
    this.endlessMode = false;
    this.bossVictoryPending = false;
    this.victorySlowMoTimer = 0;

    this.mode = 'playing';
    this.controls.setGameplayActive(true);
    this.controls.requestPointerLockIfDesktop();

    this.dom.startScreen.classList.add('hidden');
    this.dom.pauseScreen.classList.add('hidden');
    this.dom.gameoverScreen.classList.add('hidden');
    this._resetPhase3State();
    this.dom.victoryScreen.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.hud.classList.remove('hidden');
    this.dom.reticle.classList.remove('hidden');

    this._updateCamera(0.016, true);
    this._beginWave(1);
    this._syncHud();
  }

  continueEndless() {
    this.audio.unlock();
    this.endlessMode = true;
    this.bossVictoryPending = false;
    this.victorySlowMoTimer = 0;
    this.waveClearPending = false;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);

    this.dom.victoryScreen.classList.add('hidden');
    this.dom.hud.classList.remove('hidden');
    this.dom.reticle.classList.remove('hidden');

    // Spend Ember Shards at the shrine before the next endless wave begins
    this.openShrine();
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.controls.setGameplayActive(false);
    this.audio.setBossDrums(false);
    this.dom.executePrompt.classList.add('hidden');
    this.dom.pauseScreen.classList.remove('hidden');
    this.syncSettingsUI();
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.dom.pauseScreen.classList.add('hidden');
    this.controls.setGameplayActive(true);
    this.controls.requestPointerLockIfDesktop();
    this.lastTime = performance.now();
  }

  togglePause() {
    if (this.mode === 'playing') this.pause();
    else if (this.mode === 'paused') this.resume();
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.syncSettingsUI();
  }

  toggleTouchUI() {
    this.controls.toggleTouchUI();
    this.syncSettingsUI();
  }

  syncSettingsUI() {
    this.dom.muteBtn.textContent = this.audio.muted ? '🔇' : '🔊';
    const gfxLabel = this.quality === 'fast' ? 'FAST' : 'HIGH';
    if (this.dom.gfxBtn) {
      this.dom.gfxBtn.textContent = `GFX: ${gfxLabel}`;
      this.dom.gfxBtn.classList.toggle('active', this.quality === 'fast');
    }
    if (this.dom.pauseGfxBtn) {
      this.dom.pauseGfxBtn.textContent = `GFX: ${gfxLabel}`;
    }
    if (this.dom.pauseMuteBtn) {
      this.dom.pauseMuteBtn.textContent = this.audio.muted ? 'Sound: OFF' : 'Sound: ON';
    }
    if (this.dom.pauseTouchBtn) {
      this.dom.pauseTouchBtn.textContent = this.controls.touchEnabled ? 'UI: FULL' : 'UI: MINIMAL';
    }
  }

  // ---------------------------------------------------------------------------
  // Phase 3: Lock-On, Execute finisher, pickups, Ember Shrine
  // ---------------------------------------------------------------------------

  _resetPhase3State() {
    this.embers = 0;
    this.pickups.clear();
    this.execBlend = 0;
    this.lockBlend = 0;
    this.lockDistExtra = 0;
    this._leaveCombatUI();
    this.dom.shrineScreen.classList.add('hidden');
  }

  /** Clear transient combat UI/audio state (lock-on, finisher camera, prompts, boss drums). */
  _leaveCombatUI() {
    this.audio.setBossDrums(false);
    this.lockEnabled = false;
    this.lockTarget = null;
    this.finisherTimer = 0;
    this.execTarget = null;
    this._execCand = null;
    this.dom.executePrompt.classList.add('hidden');
    this.dom.touchExecute.classList.add('hidden');
    this.dom.touchLock.classList.remove('active');
    this.lockReticle.visible = false;
    for (const e of this.enemies.enemies) e.lockGlow = false;
  }

  _onShardCollected(value) {
    this.embers += value;
    const now = performance.now();
    if (now - this._lastShardSfx > 55) {
      this._lastShardSfx = now;
      this.audio.playEmberPickup();
    }
  }

  _onHealOrbCollected(value) {
    const p = this.player;
    if (!p.isAlive()) return;
    p.hp = Math.min(p.maxHp, p.hp + value);
    this.audio.playHealOrb();
    this.vfx.spawnCallout(p.position.clone().add(new THREE.Vector3(0, 2.4, 0)), `+${value} HP`, 'callout-heal');
    this.vfx.spawnBurst(p.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 6, 'frost', 4, 6);
  }

  _buildLockReticle() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc94d,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 28), mat);
    const diamond = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 4), mat);
    diamond.rotation.z = Math.PI / 4;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), mat);
    const tickGeo = new THREE.PlaneGeometry(0.09, 0.2);
    const ticks = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, mat);
      tick.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
      tick.rotation.z = a + Math.PI / 2;
      tick.renderOrder = 999;
      group.add(tick);
      ticks.push(tick);
    }
    ring.renderOrder = 999;
    diamond.renderOrder = 999;
    core.renderOrder = 999;
    group.add(ring);
    group.add(diamond);
    group.add(core);
    group.visible = false;
    this.scene.add(group);

    this.lockReticle = group;
    this.lockReticleMat = mat;
    this.lockDiamond = diamond;
    this.lockRing = ring;
  }

  _findNearestEnemy(maxDist = 34) {
    const p = this.player.position;
    let best = null;
    let bestD = maxDist;
    for (const e of this.enemies.enemies) {
      if (!e.isAlive()) continue;
      const d = Math.hypot(e.position.x - p.x, e.position.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  _toggleLock() {
    if (this.lockTarget) {
      this.lockEnabled = false;
      this.lockTarget = null;
      this.audio.playLockOff();
      return;
    }
    const t = this._findNearestEnemy();
    if (t) {
      this.lockEnabled = true;
      this.lockTarget = t;
      this.audio.playLockOn();
    }
  }

  /** Keep the lock valid: auto-retarget the nearest foe when the target dies, drop lock when none remain. */
  _refreshLockTarget() {
    if (this.lockEnabled) {
      const t = this.lockTarget;
      const p = this.player.position;
      const valid = t && t.isAlive() && Math.hypot(t.position.x - p.x, t.position.z - p.z) <= 42;
      if (!valid) {
        const next = this._findNearestEnemy();
        if (next) {
          this.lockTarget = next;
          this.audio.playLockOn();
        } else {
          this.lockEnabled = false;
          this.lockTarget = null;
        }
      }
    } else {
      this.lockTarget = null;
    }
    for (const e of this.enemies.enemies) e.lockGlow = e === this.lockTarget;
  }

  _updateLockReticle() {
    const t = this.lockTarget;
    if (!t || !t.isAlive()) {
      this.lockReticle.visible = false;
      return;
    }
    const r = this.lockReticle;
    r.visible = true;
    r.position.set(t.position.x, t.position.y + (t.chestY || 1.2), t.position.z);
    r.quaternion.copy(this.camera.quaternion);
    const base = t.isBoss ? 2.6 : t.isBrute ? 1.45 : 1.05;
    const executable = t.isExecutable && t.isExecutable();
    const pulse = 1 + Math.sin(this.elapsed * (executable ? 12 : 7)) * (executable ? 0.12 : 0.06);
    r.scale.setScalar(base * pulse);
    this.lockDiamond.rotation.z = Math.PI / 4 + this.elapsed * 1.8;
    this.lockRing.rotation.z = -this.elapsed * 0.6;
    this.lockReticleMat.color.setHex(executable ? 0xfff2c0 : 0xffc94d);
  }

  _findExecuteCandidate() {
    const p = this.player;
    if (!p.isAlive() || p.isExecuting() || this.bossVictoryPending || this.mode !== 'playing') return null;
    let best = null;
    let bestScore = Infinity;
    for (const e of this.enemies.enemies) {
      if (!e.isAlive() || !e.isExecutable || !e.isExecutable()) continue;
      const d = Math.hypot(e.position.x - p.position.x, e.position.z - p.position.z);
      const range = e.isBoss ? 7.2 : e.isBrute ? 5.4 : 4.9;
      if (d > range) continue;
      const score = e === this.lockTarget ? d - 100 : d;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _tryExecute() {
    const cand = this._findExecuteCandidate();
    if (!cand) return false;
    return this._beginExecute(cand);
  }

  _beginExecute(target) {
    if (!this.player.triggerExecute(target)) return false;
    this.execTarget = target;
    this.finisherTimer = 0.6;
    this.zoomPulse = Math.max(this.zoomPulse, 0.6);
    this.dom.executePrompt.classList.add('hidden');
    this.dom.touchExecute.classList.add('hidden');
    this._execCand = null;
    return true;
  }

  _resolveExecuteStrike(target) {
    if (!target || !target.isAlive()) return;
    const res = target.takeFinisher(this.player.position, this.audio, 150);
    if (res.outcome === 'ignored') return;

    this.combo += 2;
    this.comboTimer = 3.6;
    this.score += 500;
    this.player.addRage(18);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.075);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.85);
    this.zoomPulse = Math.max(this.zoomPulse, 1.0);
    this.parryFlashTimer = 0.25;
    // Keep the close-up camera on the impact
    this.finisherTimer = Math.max(this.finisherTimer, 0.3);

    // Two glowing green Health Orbs fly to the player
    const orbPos = new THREE.Vector3(target.position.x, target.position.y + (target.chestY || 1.2), target.position.z);
    this.pickups.spawnHealthOrbs(orbPos, 2, 18);

    if (res.outcome === 'killed') this._onEnemyKilled(target);
  }

  _updateExecutePrompt() {
    const cand = this._findExecuteCandidate();
    const prompt = this.dom.executePrompt;
    if (!cand) {
      prompt.classList.add('hidden');
      this.dom.touchExecute.classList.add('hidden');
      this._execCand = null;
      return;
    }
    if (cand !== this._execCand) {
      this._execCand = cand;
      this.audio.playExecutePrompt();
    }

    const touch = this.controls.touchEnabled;
    this.dom.touchExecute.classList.remove('hidden');
    if (this._promptTouchMode !== touch) {
      this._promptTouchMode = touch;
      prompt.innerHTML = touch ? 'EXECUTE' : '<span class="ex-key">E</span> EXECUTE';
    }

    _proj.set(cand.position.x, cand.position.y + (cand.promptY || 3), cand.position.z).project(this.camera);
    if (_proj.z > 1 || Math.abs(_proj.x) > 1.1 || Math.abs(_proj.y) > 1.1) {
      prompt.classList.add('hidden');
      return;
    }
    prompt.classList.remove('hidden');
    prompt.style.left = `${(_proj.x * 0.5 + 0.5) * window.innerWidth}px`;
    prompt.style.top = `${(-_proj.y * 0.5 + 0.5) * window.innerHeight}px`;
  }

  // ---- Ember Shrine (between-wave upgrades) ----

  upgradeCost(kind) {
    const d = UPGRADES[kind];
    return d.base + d.step * this.player.upgrades[kind];
  }

  openShrine() {
    // Credit any shards still in flight so nothing is lost
    this.pickups.collectAllInstant();
    this._leaveCombatUI();
    this.mode = 'shrine';
    this.controls.setGameplayActive(false);
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.shrineTitle.textContent = `WAVE ${this.wave} CLEARED`;
    this._refreshShrine();
    this.dom.shrineScreen.classList.remove('hidden');
  }

  closeShrine() {
    if (this.mode !== 'shrine') return;
    this.dom.shrineScreen.classList.add('hidden');
    this.dom.reticle.classList.remove('hidden');
    this.mode = 'playing';
    this.controls.setGameplayActive(true);
    this.controls.requestPointerLockIfDesktop();
    this.lastTime = performance.now();
    this._beginWave(this.wave + 1);
    this._syncHud();
  }

  buyUpgrade(kind) {
    if (this.mode !== 'shrine') return false;
    const def = UPGRADES[kind];
    if (!def || this.player.upgrades[kind] >= def.max) return false;
    const cost = this.upgradeCost(kind);
    if (this.embers < cost) return false;
    this.embers -= cost;
    this.player.applyUpgrade(kind);
    this.audio.playUpgrade();
    this._refreshShrine();
    const card = this.dom.upCards[kind];
    card.classList.remove('bought');
    void card.offsetWidth;
    card.classList.add('bought');
    return true;
  }

  _refreshShrine() {
    const p = this.player;
    this.dom.shrineEmbers.textContent = String(this.embers);
    this.dom.shrineHp.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    for (const kind of Object.keys(UPGRADES)) {
      const def = UPGRADES[kind];
      const card = this.dom.upCards[kind];
      const lvl = p.upgrades[kind];
      const maxed = lvl >= def.max;
      const cost = this.upgradeCost(kind);
      card.querySelector('.up-level').textContent = `LV ${lvl}/${def.max}`;
      card.querySelector('.up-cost').textContent = maxed ? 'MAX' : `✦ ${cost}`;
      card.disabled = maxed || this.embers < cost;
      card.classList.toggle('maxed', maxed);
      card.classList.toggle('affordable', !maxed && this.embers >= cost);
    }
  }

  _beginWave(waveNum) {
    this.wave = waveNum;
    this.enemies.spawnWave(waveNum, this.player.position);
    this.audio.playWaveBanner();

    const isBossWave = waveNum === 3 || (waveNum > 3 && waveNum % 3 === 0);
    const title = isBossWave ? `WAVE ${waveNum} · BOSS` : `WAVE ${waveNum}`;
    const sub = isBossWave
      ? 'IGNIS FROST TITAN AWAKENS'
      : WAVE_SUBTITLES[(waveNum - 1) % WAVE_SUBTITLES.length];
    this._showBanner(title, sub);
  }

  _showBanner(title, sub) {
    this.dom.bannerTitle.textContent = title;
    this.dom.bannerSub.textContent = sub;
    this.dom.bannerToast.classList.remove('hidden');
    // Restart CSS fade animation cleanly
    this.dom.bannerToast.style.animation = 'none';
    void this.dom.bannerToast.offsetWidth;
    this.dom.bannerToast.style.animation = '';
    clearTimeout(this._bannerTimeout);
    this._bannerTimeout = setTimeout(() => {
      this.dom.bannerToast.classList.add('hidden');
    }, 2650);
  }

  _computeAimTargetPoint() {
    // Ray starting from camera aimed slightly above center to match reticle (top: 44%)
    _raycaster.setFromCamera(_ndcAim, this.camera);
    const origin = _raycaster.ray.origin;
    _aimDir.copy(_raycaster.ray.direction).normalize();

    // Gentle magnetic aim assist toward enemy closest to reticle ray
    let bestEnemy = null;
    let bestDot = 0.89;
    for (const e of this.enemies.enemies) {
      if (!e.isAlive()) continue;
      const aimY = e.chestY || 1.2;
      _toEnemy.set(e.position.x, e.position.y + aimY, e.position.z).sub(origin);
      const dist = _toEnemy.length();
      if (dist > 30 || dist < 1.0) continue;
      _toEnemy.divideScalar(dist);
      const dot = _toEnemy.dot(_aimDir);
      if (dot > bestDot) {
        bestDot = dot;
        bestEnemy = e;
      }
    }

    if (this.lockTarget && this.lockTarget.isAlive()) bestEnemy = this.lockTarget;
    this.dom.reticle.classList.toggle('target-locked', Boolean(bestEnemy));
    this.dom.reticle.classList.toggle('axe-out', this.player.axeState !== 'held');

    if (bestEnemy) {
      const aimY = bestEnemy.chestY || 1.2;
      return _aimTargetOut.set(bestEnemy.position.x, bestEnemy.position.y + aimY, bestEnemy.position.z);
    }

    // Intersect ground plane y = 0.25 if aiming down, else project 24m ahead
    if (_aimDir.y < -0.05) {
      const t = (0.25 - origin.y) / _aimDir.y;
      if (t > 1 && t < 26) {
        return _aimTargetOut.copy(origin).addScaledVector(_aimDir, t);
      }
    }
    return _aimTargetOut.copy(origin).addScaledVector(_aimDir, 24);
  }

  _resolveMeleeStrike(strike) {
    let hitCount = 0;
    let brokeGuard = false;
    const pPos = this.player.position;

    for (const enemy of this.enemies.enemies) {
      if (!enemy.isAlive()) continue;
      const dx = enemy.position.x - pPos.x;
      const dz = enemy.position.z - pPos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist > strike.range + enemy.radius) continue;

      const dot = (dx / dist) * strike.fwdX + (dz / dist) * strike.fwdZ;
      if (dot < strike.arcDot && dist > 1.35) continue;

      const res = enemy.takeHit({
        attackerPos: pPos,
        damage: strike.dmg,
        stagger: strike.stagger,
        breaksGuard: strike.heavy,
        knockback: strike.heavy ? 3.1 : 1.4,
        isHeavy: strike.heavy,
        audio: this.audio
      });

      if (res.outcome !== 'ignored') {
        hitCount++;
        if (res.outcome === 'guard_broken') brokeGuard = true;
        if (res.outcome !== 'blocked') {
          this.combo++;
          this.comboTimer = 3.2;
          this.score += res.damageApplied * (1 + Math.min(4, Math.floor(this.combo / 4)));
          this.player.addRage(strike.heavy ? 12 : 7);
          if (this.player.rageActive) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
          }
          if (res.outcome === 'killed') {
            this._onEnemyKilled(enemy);
          }
        }
      }
    }

    if (hitCount > 0) {
      this.hitStopTimer = Math.max(this.hitStopTimer, strike.hitStop);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (strike.heavy || brokeGuard ? 0.52 : 0.24));
      if (strike.heavy || brokeGuard) {
        this.zoomPulse = Math.max(this.zoomPulse, 0.85);
      }
    } else if (strike.heavy) {
      // Heavy ground slam still packs subtle camera punch even on miss
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
      this.zoomPulse = Math.max(this.zoomPulse, 0.55);
    }
  }

  _onEnemyKilled(enemy) {
    this.kills++;
    this.score += enemy.isBoss ? 1200 : enemy.isBrute ? 250 : 120;

    // Defeated enemies drop glowing Ember Shards that magnetize to the player
    this.pickups.spawnShards(enemy.position, enemy.isBoss ? 28 : enemy.isBrute ? 6 : 3);
    if (enemy.isBoss && !this.endlessMode && !this.bossVictoryPending) {
      this.bossVictoryPending = true;
      this.victorySlowMoTimer = 1.65;
      this.hitStopTimer = 0.06;
      this.zoomPulse = 1.1;
      this.shakeTrauma = 0.72;
      this._showBanner('TITAN VANQUISHED', 'THE SUMMIT IS YOURS');
    } else if (enemy.isBoss) {
      this.victorySlowMoTimer = 0.85;
      this.zoomPulse = 0.9;
      this.shakeTrauma = 0.6;
    }
  }

  _resolveAxeEnemyHit(enemy, mode) {
    const rageBonus = this.player.rageActive ? 1.5 : 1.0;
    const rageStagger = this.player.rageActive ? 1.5 : 1.0;
    const baseDmg = mode === 'throw' ? 34 : mode === 'recall' ? 22 : 16;
    const stagger = Math.round((mode === 'throw' ? 42 : 28) * rageStagger);

    const res = enemy.takeHit({
      attackerPos: this.player.position,
      damage: Math.round(baseDmg * rageBonus * this.player.damageMult),
      stagger,
      breaksGuard: true,
      knockback: 2.0,
      isHeavy: mode === 'throw',
      isRangedAxe: true,
      audio: this.audio
    });

    if (res.outcome !== 'ignored') {
      this.combo++;
      this.comboTimer = 3.2;
      this.score += Math.max(25, res.damageApplied * 2);
      this.player.addRage(8);
      if (this.player.rageActive) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
      }
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.042);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
      if (res.outcome === 'killed') {
        this._onEnemyKilled(enemy);
      }
    }
  }

  _resolveRunicEnemyHit(enemy) {
    const rageBonus = this.player.rageActive ? 1.55 : 1.0;
    const rageStagger = this.player.rageActive ? 1.5 : 1.0;
    const res = enemy.takeHit({
      attackerPos: this.player.position,
      damage: Math.round(56 * rageBonus),
      stagger: Math.round(44 * rageStagger),
      breaksGuard: true,
      knockback: 4.8,
      isHeavy: true,
      isRunic: true,
      audio: this.audio
    });

    if (res.outcome !== 'ignored') {
      this.combo++;
      this.comboTimer = 3.2;
      this.score += Math.max(40, res.damageApplied * 2);
      this.player.addRage(10);
      if (this.player.rageActive) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
      }
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
      if (res.outcome === 'killed') {
        this._onEnemyKilled(enemy);
      }
    }
  }

  _triggerParryEffects() {
    this.parries++;
    this.combo++;
    this.comboTimer = 3.6;
    this.score += 180;
    this.hitStopTimer = 0.056;
    this.zoomPulse = 1.0;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.parryFlashTimer = 0.22;

    // Area shockwave staggers nearby regular enemies (Boss handles its own parry stagger)
    for (const e of this.enemies.enemies) {
      if (!e.isAlive() || e.isBoss) continue;
      if (e.position.distanceTo(this.player.position) < 3.0) {
        e.applyParryStun();
      }
    }
  }

  _updateCamera(dt, snap = false) {
    const pPos = this.player.position;

    // Over-the-shoulder basis vectors
    const sinY = Math.sin(this.cameraYaw);
    const cosY = Math.cos(this.cameraYaw);
    const cosP = Math.cos(this.cameraPitch);
    const sinP = Math.sin(this.cameraPitch);

    // Subtle camera zoom-in on heavy strikes / parries / catches
    this.zoomPulse = Math.max(0, this.zoomPulse - dt * 3.4);
    // Lock-on / finisher camera blends
    const lt = this.lockTarget;
    this.lockBlend += ((lt ? 1 : 0) - this.lockBlend) * Math.min(1, dt * 5);
    this.execBlend += ((this.finisherTimer > 0 ? 1 : 0) - this.execBlend) * Math.min(1, dt * 12);
    if (lt) {
      const ld = Math.hypot(lt.position.x - pPos.x, lt.position.z - pPos.z);
      const wantExtra = THREE.MathUtils.clamp((ld - 4.5) * 0.3, 0, 3.4) + (lt.isBoss ? 1.6 : 0);
      this.lockDistExtra += (wantExtra - this.lockDistExtra) * Math.min(1, dt * 4);
    }

    const baseDist = 4.25 - this.zoomPulse * 0.72 + this.lockDistExtra * this.lockBlend - this.execBlend * 1.8;
    const targetFov = this.baseFov - this.zoomPulse * 6.0 - this.execBlend * 9;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 16));
      this.camera.updateProjectionMatrix();
    }

    // Right shoulder offset
    const rightX = cosY;
    const rightZ = -sinY;
    const shoulderOffset = 0.84 + this.execBlend * 0.5;

    const backX = sinY * cosP;
    const backZ = cosY * cosP;
    const upY = sinP;

    _camPosDesired.set(
      pPos.x + rightX * shoulderOffset + backX * baseDist,
      pPos.y + 1.62 + upY * baseDist,
      pPos.z + rightZ * shoulderOffset + backZ * baseDist
    );
    _camPosDesired.y = Math.max(0.75, _camPosDesired.y);

    // Look ahead past right shoulder
    _camLookDesired.set(
      pPos.x + rightX * 0.45 - sinY * 4.5,
      pPos.y + 1.48 - sinP * 2.2,
      pPos.z + rightZ * 0.45 - cosY * 4.5
    );

    // Lock-on: frame both the warrior and the locked target
    if (lt && this.lockBlend > 0.01) {
      _focusPos.set(
        (pPos.x + lt.position.x) * 0.5,
        (pPos.y + 1.4 + lt.position.y + (lt.chestY || 1.2)) * 0.5,
        (pPos.z + lt.position.z) * 0.5
      );
      _camLookDesired.lerp(_focusPos, 0.7 * this.lockBlend);
    }
    // Execute finisher: dramatic close-up on the victim
    if (this.execTarget && this.execBlend > 0.01) {
      const et = this.execTarget;
      _focusPos.set(et.position.x, et.position.y + (et.chestY || 1.2), et.position.z);
      _camLookDesired.lerp(_focusPos, 0.6 * this.execBlend);
    }

    const followAlpha = snap ? 1 : 1 - Math.exp(-16 * dt);
    this.camPosCurrent.lerp(_camPosDesired, followAlpha);
    this.camLookCurrent.lerp(_camLookDesired, followAlpha);

    // Trauma Screen Shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.75);
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 0.34;
    const sx = (Math.random() - 0.5) * 2 * shakeMag;
    const sy = (Math.random() - 0.5) * 2 * shakeMag;

    this.camera.position.set(this.camPosCurrent.x + sx, this.camPosCurrent.y + sy, this.camPosCurrent.z);
    this.camera.lookAt(this.camLookCurrent.x + sx * 0.4, this.camLookCurrent.y + sy * 0.4, this.camLookCurrent.z);
  }

  _syncHud() {
    const p = this.player;
    const hpPct = (p.hp / p.maxHp) * 100;
    this.dom.hpFill.style.width = `${hpPct}%`;
    this.dom.hpTrail.style.width = `${hpPct}%`;
    this.dom.hpFill.classList.toggle('low', hpPct < 32);
    this.dom.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    const ragePct = Math.round((p.rage / p.maxRage) * 100);
    this.dom.rageFill.style.width = `${ragePct}%`;
    this.dom.rageFill.classList.toggle('ready', ragePct >= 100 || p.rageActive);
    this.dom.rageLabel.textContent = p.rageActive ? 'RAGE ACTIVE!' : 'SPARTAN RAGE';
    this.dom.rageText.textContent = p.rageActive ? `${Math.ceil(p.rageTimer)}s` : `${ragePct}%`;
    this.dom.rageChip.classList.toggle('hidden', p.rage < p.maxRage || p.rageActive);

    // Rage button: always visible in cluster, pulses fiery gold at 100%
    const rageReady = p.rage >= p.maxRage && !p.rageActive;
    this.dom.touchRage.classList.toggle('ready', rageReady);

    // Runic Slam cooldown HUD (desktop chip + radial ring on button)
    const cd = p.runicCooldown;
    const maxCd = p.runicMaxCooldown;
    const runicReady = cd <= 0;
    const readyPct = runicReady ? 100 : Math.round(((maxCd - cd) / maxCd) * 100);
    this.dom.runicChip.classList.toggle('ready', runicReady);
    this.dom.runicChip.classList.toggle('on-cd', !runicReady);
    this.dom.runicChipFill.style.width = `${readyPct}%`;
    this.dom.runicChipText.textContent = runicReady ? 'RUNIC [1]' : `RUNIC ${Math.ceil(cd)}s`;

    this.dom.touchRunic.classList.toggle('ready', runicReady);
    this.dom.touchRunic.classList.toggle('on-cd', !runicReady);
    this.dom.touchRunicFill.style.setProperty('--cd', `${readyPct}%`);
    this.dom.touchRunicLabel.textContent = runicReady ? 'RUNIC' : `${Math.ceil(cd)}s`;

    // Dodge button cooldown ring
    const dodgeMax = 0.48;
    const dodgePct = p.dodgeCooldown <= 0 ? 100 : Math.round(((dodgeMax - p.dodgeCooldown) / dodgeMax) * 100);
    this.dom.touchDodge.classList.toggle('on-cd', p.dodgeCooldown > 0);
    if (this.dom.touchDodgeFill) {
      this.dom.touchDodgeFill.style.setProperty('--cd', `${dodgePct}%`);
    }

    // Axe Chip + Dynamic Throw/Recall Button
    const axeOut = p.axeState !== 'held';
    this.dom.axeChip.textContent = axeOut ? 'RECALL AXE [R]' : 'AXE READY [R]';
    this.dom.axeChip.classList.toggle('embedded', axeOut);
    this.dom.touchAxe.classList.toggle('recall-ready', axeOut);
    if (this.dom.touchAxeIcon) {
      this.dom.touchAxeIcon.textContent = axeOut ? '🧲' : '🪓';
    }
    this.dom.touchAxeLabel.textContent = axeOut ? 'RECALL' : 'THROW';

    // Boss HUD sync
    const boss = this.enemies.getActiveBoss();
    if (boss) {
      this.dom.bossHud.classList.remove('hidden');
      this.dom.bossName.textContent = boss.name;
      const bHpPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      const bStunPct = Math.max(0, Math.min(100, (boss.stun / boss.maxStun) * 100));
      this.dom.bossHpFill.style.width = `${bHpPct}%`;
      this.dom.bossHpTrail.style.width = `${bHpPct}%`;
      this.dom.bossStunFill.style.width = `${bStunPct}%`;
      const isBossStunned = boss.state === 'stunned';
      this.dom.bossHud.classList.toggle('stunned', isBossStunned);
      this.dom.bossStatusTag.classList.toggle('hidden', !isBossStunned);
    } else {
      this.dom.bossHud.classList.add('hidden');
    }

    // Wave & Combo
    this.dom.waveLabel.textContent = `WAVE ${this.wave}`;
    this.dom.foesLabel.textContent = `${this.enemies.getAliveCount()} FOES`;

    if (this.combo >= 2) {
      this.dom.comboBadge.classList.remove('hidden');
      this.dom.comboCount.textContent = String(this.combo);
    } else {
      this.dom.comboBadge.classList.add('hidden');
    }

    // Screen Vignettes
    this.dom.hitVignette.style.opacity = this.hitVignetteTimer > 0 ? String(Math.min(1, this.hitVignetteTimer * 3.5)) : '0';
    this.dom.rageVignette.style.opacity = p.rageActive ? '0.88' : '0';
    this.dom.parryFlash.style.opacity = this.parryFlashTimer > 0 ? String(Math.min(1, this.parryFlashTimer * 4.2)) : '0';

    // Phase 3 HUD: embers, lock button state, lock reticle, execute prompt
    this.dom.emberCount.textContent = String(this.embers);
    this.dom.touchLock.classList.toggle('active', Boolean(this.lockTarget));
    this._updateLockReticle();
    this._updateExecutePrompt();
  }

  _triggerGameOver() {
    this.mode = 'gameover';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.statWave.textContent = String(this.wave);
    this.dom.statKills.textContent = String(this.kills);
    this.dom.statParries.textContent = String(this.parries);
    this.dom.statScore.textContent = String(this.score);
    this.dom.gameoverScreen.classList.remove('hidden');
  }

  _triggerVictory() {
    this.mode = 'victory';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.vicWaves.textContent = String(this.wave);
    this.dom.vicParries.textContent = String(this.parries);
    const secs = Math.max(1, Math.round(this.runTime));
    const mins = Math.floor(secs / 60);
    const rem = String(secs % 60).padStart(2, '0');
    this.dom.vicTime.textContent = `${mins}:${rem}`;
    this.dom.vicScore.textContent = String(this.score);
    this.dom.victoryScreen.classList.remove('hidden');
  }

  startLoop() {
    const tick = (now) => {
      requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (this.mode === 'menu') {
        this.elapsed += rawDt;
        this.env.update(rawDt, this.elapsed);
        // Gentle idle camera orbit preview on start screen
        this.cameraYaw = Math.sin(this.elapsed * 0.18) * 0.35;
        this._updateCamera(rawDt, false);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.mode === 'paused') {
        const input = this.controls.consumeFrameInput(rawDt);
        if (input.pause) this.resume();
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.mode === 'gameover' || this.mode === 'victory' || this.mode === 'shrine') {
        this.elapsed += rawDt;
        this.env.update(rawDt, this.elapsed);
        this.vfx.update(rawDt, this.camera);
        if (this.mode !== 'shrine') {
          this.player.update(rawDt, { moveX: 0, moveY: 0, shield: false }, this.cameraYaw, this.enemies.enemies);
        }
        this._updateCamera(rawDt, false);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      // Playing mode
      const input = this.controls.consumeFrameInput(rawDt);
      if (input.pause) {
        this.pause();
        return;
      }

      // Lock-on toggle & target refresh
      if (input.lock) {
        this._toggleLock();
      }
      this._refreshLockTarget();

      // Camera rotation: smooth lock-on tracking or manual look
      if (this.lockTarget && this.lockTarget.isAlive()) {
        const dx = this.lockTarget.position.x - this.player.position.x;
        const dz = this.lockTarget.position.z - this.player.position.z;
        const targetYaw = Math.atan2(-dx, -dz);
        this.cameraYaw += shortestAngleDiff(this.cameraYaw, targetYaw) * Math.min(1, rawDt * 8.5);
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + input.lookY * 0.5, 0.08, 0.45);
      } else {
        this.cameraYaw -= input.lookX;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + input.lookY, -0.22, 0.62);
      }

      if (this.hitVignetteTimer > 0) this.hitVignetteTimer = Math.max(0, this.hitVignetteTimer - rawDt);
      if (this.parryFlashTimer > 0) this.parryFlashTimer = Math.max(0, this.parryFlashTimer - rawDt);

      // Process player input triggers immediately so controls never feel dropped during hit-stop
      const aimTarget = this._computeAimTargetPoint();
      if (!this.bossVictoryPending) {
        if (input.execute && this._tryExecute()) {
          // Finisher started
        } else if (input.dodge) {
          this.player.triggerDodge(input.moveX, input.moveY, this.cameraYaw);
        } else {
          if (input.rage) this.player.activateRage();
          if (input.runic) this.player.triggerRunicSlam(this.cameraYaw);
          if (input.axe) {
            const axeOutcome = this.player.triggerAxeAction(this.cameraYaw, aimTarget);
            if (axeOutcome && axeOutcome.rippedEnemy) {
              this._resolveAxeEnemyHit(axeOutcome.rippedEnemy, 'rip');
            }
          }
          if (input.heavy) this.player.triggerHeavyAttack(this.cameraYaw);
          if (input.light) this.player.triggerLightAttack(this.cameraYaw);
        }
      }

      // Hit-stop freeze frame (40-60ms punchy pause on heavy impacts & parries)
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
        this._updateCamera(rawDt, false);
        this._syncHud();
        this.renderer.render(this.scene, this.camera);
        return;
      }

      // Dramatic slow-motion finisher impact on Boss defeat or Stun Execute
      let simDt = rawDt;
      if (this.victorySlowMoTimer > 0) {
        this.victorySlowMoTimer -= rawDt;
        simDt = rawDt * 0.28;
        if (this.victorySlowMoTimer <= 0 && this.bossVictoryPending) {
          this.bossVictoryPending = false;
          this._syncHud();
          this._triggerVictory();
          return;
        }
      } else if (this.finisherTimer > 0) {
        this.finisherTimer -= rawDt;
        simDt = rawDt * 0.45;
        if (this.finisherTimer <= 0) {
          this.execTarget = null;
        }
        this.runTime += rawDt;
      } else {
        this.runTime += rawDt;
      }

      this.elapsed += simDt;
      this.env.update(simDt, this.elapsed);

      if (this.comboTimer > 0) {
        this.comboTimer -= simDt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      const playerCallbacks = {
        onAxeHitEnemy: (enemy, mode) => this._resolveAxeEnemyHit(enemy, mode),
        onRunicHitEnemy: (enemy) => this._resolveRunicEnemyHit(enemy)
      };

      input.lockOn = Boolean(this.lockTarget);
      const playerEvents = this.player.update(simDt, input, this.cameraYaw, this.enemies.enemies, playerCallbacks);
      if (playerEvents.executeStrike) {
        this._resolveExecuteStrike(playerEvents.executeStrike);
      }
      if (playerEvents.meleeStrike) {
        this._resolveMeleeStrike(playerEvents.meleeStrike);
      }
      if (playerEvents.runicSlamFired) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.048);
        this.zoomPulse = Math.max(this.zoomPulse, 0.8);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
      }
      if (playerEvents.axeCaught) {
        this.zoomPulse = Math.max(this.zoomPulse, 0.55);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
      }

      const combatCallbacks = {
        audio: this.audio,
        onParry: () => this._triggerParryEffects(),
        onBlock: () => {
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.2);
        },
        onBossSlam: () => {
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.58);
          this.zoomPulse = Math.max(this.zoomPulse, 0.65);
        },
        onAcolyteFireSound: () => {
          this.audio.playBossProjectile();
        },
        onHurt: () => {
          this.hitVignetteTimer = 0.28;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.44);
          this.combo = 0;
        }
      };

      this.enemies.update(simDt, this.player, this.camera, combatCallbacks);
      this.pickups.update(simDt, this.player.position);
      this.vfx.update(simDt, this.camera);

      // Rhythmic Boss War-Drum Pulse
      const activeBoss = this.enemies.getActiveBoss();
      this.audio.setBossDrums(Boolean(activeBoss), activeBoss ? 1 - activeBoss.hp / activeBoss.maxHp : 0);

      // Check Game Over
      if (!this.player.isAlive()) {
        this._syncHud();
        this._triggerGameOver();
        return;
      }

      // Check Wave Completion -> magnetize Ember Shards & open Upgrade Shrine
      if (!this.bossVictoryPending && this.enemies.getAliveCount() === 0) {
        if (!this.waveClearPending) {
          this.waveClearPending = true;
          this.waveTimer = 1.45;
          this.pickups.magnetAll();
          this._showBanner(`WAVE ${this.wave} CLEARED`, '+25 VITALITY · GATHERING EMBERS');
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 16, 'gold', 6);
        } else {
          this.waveTimer -= simDt;
          if (this.waveTimer <= 0 || (this.waveTimer < 0.9 && this.pickups.getActiveShardCount() === 0)) {
            this.waveClearPending = false;
            this.openShrine();
            return;
          }
        }
      }

      this._updateCamera(rawDt, false);
      this._syncHud();
      this.renderer.render(this.scene, this.camera);
    };

    requestAnimationFrame(tick);
  }
}

