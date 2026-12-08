import * as THREE from 'three';
import { BattlegroundWorld, ISLAND_RADIUS } from './world.js';
import { Player, HERO_SKINS } from './player.js';
import { EnemyManager } from './enemies.js';
import { LootManager } from './pickups.js';
import { VFXManager } from './vfx.js';
import { SoundEngine } from './audio.js';
import { Controls } from './controls.js';
import { ENDING_SCENES } from './voidking.js';

const _camDir = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookAtPt = new THREE.Vector3();

const ARMORY_STORAGE_KEY = 'god_of_ash_armory_v1';
const MAX_ARMORY_LEVEL = 6;
const STREAK_LABELS = {
  2: 'DOUBLE KILL!',
  3: 'TRIPLE KILL!',
  4: 'RAMPAGE!',
  5: 'UNSTOPPABLE!',
  6: 'GODLIKE!'
};

/**
 * Core 60 FPS TPS Action Engine:
 * Bright daylight island, Smart Auto-Targeting + Target Ring,
 * Spectral Panther Shadow Pounce, Execute Slow-Mo Finishers,
 * 5-Wave + Mini-Boss + Void King Progression, Gold Shards & Persistent Upgrade Armory.
 */
export class Game {
  constructor(dom) {
    this.dom = dom;
    this.state = 'title'; // title | playing | paused | ending | victory | defeat
    this.fastMode = false;
    this.selectedSkin = 'spartan';
    this.upgradeDrawerOpen = false;

    // Three.js Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: dom.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.12, 260);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.currentFov = 60;
    this.currentCamDist = 4.35;
    this.currentRightOff = 0.72;
    this.currentCamHeight = 1.82;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.hitMarkerTimer = 0;
    this.damageFlashTimer = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;

    // Subsystems
    this.audio = new SoundEngine();
    this.vfx = new VFXManager(this.scene, dom.calloutLayer);
    this.world = new BattlegroundWorld(this.scene);
    this.player = new Player(this.scene, this.vfx, this.audio);
    this.enemies = new EnemyManager(this.scene, this.vfx, this.world, dom.enemyBars);
    this.loot = new LootManager(this.scene, this.vfx);
    this.controls = new Controls(dom.canvas, dom.controls);

    // 3D Glowing Target Ring under Auto-Targeted Enemy
    this._buildTargetRing();

    // Persistent Armory State
    this.armory = this._loadArmory();
    this.player.applyArmoryBonuses(this.armory);

    // Match stats & Wave / Streak Progression
    this.wave = 1;
    this.waveClearTimer = 0;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.elapsed = 0;
    this.zoneDamageTick = 0;
    this.bannerTimer = 0;
    this.streakCount = 0;
    this.streakDecayTimer = 0;
    this.streakBannerTimer = 0;
    this.crosshairOnTarget = false;
    this.autoTarget = null;
    this.autoShotTarget = null;
    this.executeTarget = null;

    // Ending Cutscene state
    this.endingIdx = 0;
    this.endingTimer = 0;

    this.radarCtx = dom.minimapCanvas ? dom.minimapCanvas.getContext('2d') : null;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    // Start title backdrop camera orbit
    this.world.resetZone();
    this.player.reset();
    this.player.setSkin(this.selectedSkin);

    this.lastTime = performance.now();
    this._loop = (now) => {
      requestAnimationFrame(this._loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.tick(dt);
    };
    requestAnimationFrame(this._loop);
  }

  _buildTargetRing() {
    this.targetRing = new THREE.Group();
    this.targetRing.visible = false;

    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x28f5ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.12, 28), this.targetRingMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.08;
    this.targetRing.add(outer);

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.66, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.09;
    this.targetRing.add(inner);

    this.scene.add(this.targetRing);
  }

  _loadArmory() {
    const fallback = { shards: 0, damageLevel: 0, vitalityLevel: 0, pounceLevel: 0, critLevel: 0 };
    try {
      const raw = localStorage.getItem(ARMORY_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        shards: Math.max(0, Number(parsed.shards) || 0),
        damageLevel: Math.min(MAX_ARMORY_LEVEL, Math.max(0, Number(parsed.damageLevel) || 0)),
        vitalityLevel: Math.min(MAX_ARMORY_LEVEL, Math.max(0, Number(parsed.vitalityLevel) || 0)),
        pounceLevel: Math.min(MAX_ARMORY_LEVEL, Math.max(0, Number(parsed.pounceLevel) || 0)),
        critLevel: Math.min(MAX_ARMORY_LEVEL, Math.max(0, Number(parsed.critLevel) || 0))
      };
    } catch {
      return fallback;
    }
  }

  _saveArmory() {
    try {
      localStorage.setItem(ARMORY_STORAGE_KEY, JSON.stringify(this.armory));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  _getUpgradeCost(kind) {
    const base = kind === 'damage' || kind === 'vitality' ? 30 : 35;
    const lv = this.armory[`${kind}Level`] || 0;
    if (lv >= MAX_ARMORY_LEVEL) return Infinity;
    return base + lv * 20;
  }

  buyArmoryUpgrade(kind) {
    const key = `${kind}Level`;
    if (!(key in this.armory)) return false;
    const cost = this._getUpgradeCost(kind);
    if (!Number.isFinite(cost) || this.armory.shards < cost) return false;

    this.armory.shards -= cost;
    this.armory[key] += 1;
    this._saveArmory();
    this.player.applyArmoryBonuses(this.armory);
    this.audio.playUpgrade();
    this.vfx.spawnRing(this.player.position, { color: 0x28f5ff, startScale: 0.4, endScale: 3.4, duration: 0.4 });
    this.vfx.spawnCallout(this.player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'ARMORY UPGRADED!', 'callout-frost', 1.0);
    this._updateUpgradeUI();
    return true;
  }

  toggleUpgradeDrawer(forceState) {
    if (this.state !== 'playing') return;
    this.upgradeDrawerOpen = typeof forceState === 'boolean' ? forceState : !this.upgradeDrawerOpen;
    this.dom.upgradeDrawer?.classList.toggle('hidden', !this.upgradeDrawerOpen);
    if (this.upgradeDrawerOpen) {
      this._updateUpgradeUI();
    }
  }

  _updateUpgradeUI() {
    const s = this.armory.shards;
    if (this.dom.shardsCount) this.dom.shardsCount.textContent = String(s);
    if (this.dom.drawerShards) this.dom.drawerShards.textContent = String(s);

    const entries = [
      { kind: 'damage', btn: this.dom.upgDamageBtn, lvEl: this.dom.upgDamageLv, costEl: this.dom.upgDamageCost },
      { kind: 'vitality', btn: this.dom.upgVitalityBtn, lvEl: this.dom.upgVitalityLv, costEl: this.dom.upgVitalityCost },
      { kind: 'pounce', btn: this.dom.upgPounceBtn, lvEl: this.dom.upgPounceLv, costEl: this.dom.upgPounceCost },
      { kind: 'crit', btn: this.dom.upgCritBtn, lvEl: this.dom.upgCritLv, costEl: this.dom.upgCritCost }
    ];

    let canBuyAny = false;
    for (const item of entries) {
      const lv = this.armory[`${item.kind}Level`] || 0;
      const cost = this._getUpgradeCost(item.kind);
      const isMax = !Number.isFinite(cost);
      const affordable = !isMax && s >= cost;
      if (affordable) canBuyAny = true;

      if (item.lvEl) item.lvEl.textContent = isMax ? 'MAX' : `LV.${lv}`;
      if (item.costEl) item.costEl.textContent = isMax ? 'MAXED' : String(cost);
      if (item.btn) {
        item.btn.classList.toggle('affordable', affordable);
        item.btn.classList.toggle('disabled', !affordable);
      }
    }
    this.dom.upgradeBadge?.classList.toggle('hidden', !canBuyAny);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.fastMode ? 1.15 : 1.75));
    this.renderer.setSize(w, h);
  }

  setGraphicsFast(fast) {
    this.fastMode = Boolean(fast);
    this.renderer.shadowMap.enabled = !this.fastMode;
    this.world.setQuality(this.fastMode);
    this.vfx.setQuality(this.fastMode);
    this.resize();
    if (this.dom.gfxBtn) {
      this.dom.gfxBtn.textContent = this.fastMode ? 'GFX: FAST' : 'GFX: HIGH';
    }
  }

  setSkin(skinId) {
    if (!HERO_SKINS[skinId]) return;
    this.selectedSkin = skinId;
    this.player.setSkin(skinId);
  }

  setMuted(muted) {
    this.audio.setMuted(muted);
  }

  setSensitivity(val) {
    this.controls.setSensitivity(val);
  }

  startMatch() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.audio.unlock();
    this.audio.setBossDrums(false);
    this.controls.clearAimToggle();

    this.state = 'playing';
    this.upgradeDrawerOpen = false;
    this.wave = 1;
    this.waveClearTimer = 0;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.elapsed = 0;
    this.zoneDamageTick = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.streakCount = 0;
    this.streakDecayTimer = 0;
    this.streakBannerTimer = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;

    this.world.resetZone();
    this.player.applyArmoryBonuses(this.armory);
    this.player.reset();
    this.player.setSkin(this.selectedSkin);
    this.loot.spawnInitialLoot(this.world.lootSpawns);
    this.enemies.clear();
    this.enemies.spawnWave(1, this.player.position, this.audio);

    this.dom.titleOverlay?.classList.add('hidden');
    this.dom.pauseOverlay?.classList.add('hidden');
    this.dom.resultOverlay?.classList.add('hidden');
    this.dom.endingOverlay?.classList.add('hidden');
    this.dom.mirrorOverlay?.classList.add('hidden');
    this.dom.blackEndOverlay?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.upgradeDrawer?.classList.add('hidden');
    this.dom.hud?.classList.remove('hidden');

    if (this.dom.killFeed) this.dom.killFeed.innerHTML = '';
    this._updateUpgradeUI();
    this.showBanner('WAVE 1 · HUNT THE RAIDERS!', 'gold');
    this.audio.playWaveBanner();
  }

  togglePause(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
    this.state = nextPaused ? 'paused' : 'playing';
    this.dom.pauseOverlay?.classList.toggle('hidden', !nextPaused);
    if (nextPaused) {
      this.upgradeDrawerOpen = false;
      this.dom.upgradeDrawer?.classList.add('hidden');
    }
  }

  showBanner(text, kind = 'gold') {
    if (!this.dom.centerBanner) return;
    this.dom.centerBanner.textContent = text;
    this.dom.centerBanner.className = `center-banner show ${kind}`;
    this.bannerTimer = 2.8;
  }

  _showStreakBanner(count) {
    if (!this.dom.streakBanner || count < 2) return;
    const label = STREAK_LABELS[Math.min(6, count)] || `${count}x GODLIKE!`;
    this.dom.streakBanner.textContent = `🔥 ${label}`;
    this.dom.streakBanner.classList.add('show');
    this.streakBannerTimer = 2.4;
    this.audio.playKillStreak?.(count);
  }

  pushKillFeed(text, isHeadshot = false) {
    if (!this.dom.killFeed) return;
    const row = document.createElement('div');
    row.className = `kill-toast${isHeadshot ? ' headshot' : ''}`;
    row.textContent = text;
    this.dom.killFeed.prepend(row);
    while (this.dom.killFeed.children.length > 4) {
      this.dom.killFeed.lastElementChild.remove();
    }
    setTimeout(() => {
      row.classList.add('fade');
      setTimeout(() => row.remove(), 350);
    }, 3600);
  }

  triggerShake(intensity = 0.16, duration = 0.14) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  flashHitMarker(isHeadshot = false) {
    this.hitMarkerTimer = 0.16;
    if (this.dom.hitMarker) {
      this.dom.hitMarker.classList.add('active');
      this.dom.hitMarker.classList.toggle('headshot', isHeadshot);
    }
    this.audio.playHitMarker(isHeadshot);
  }

  _updateAutoTarget() {
    const alive = this.enemies.getAliveEnemies();
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const camFwdX = -Math.sin(this.cameraYaw);
    const camFwdZ = -Math.cos(this.cameraYaw);

    let bestMelee = null;
    let bestMeleeScore = Infinity;
    let bestShot = null;
    let bestShotScore = Infinity;
    let bestExec = null;
    let bestExecDist = Infinity;

    for (const e of alive) {
      const dx = e.position.x - px;
      const dz = e.position.z - pz;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dot = (dx / dist) * camFwdX + (dz / dist) * camFwdZ;
      const anglePenalty = (1 - dot) * 2.8;

      if (dist <= 13.5) {
        const s = dist + anglePenalty;
        if (s < bestMeleeScore) {
          bestMeleeScore = s;
          bestMelee = e;
        }
      }
      if (dist <= 32) {
        const s = dist + anglePenalty * 1.4;
        if (s < bestShotScore) {
          bestShotScore = s;
          bestShot = e;
        }
      }
      if (dist <= 10.5 && e.isExecuteReady?.() && dist < bestExecDist) {
        bestExecDist = dist;
        bestExec = e;
      }
    }

    this.autoTarget = bestMelee;
    this.autoShotTarget = bestShot;
    this.executeTarget = bestExec;

    const ringTarget = bestExec || bestMelee || bestShot;
    if (ringTarget && ringTarget.isAlive()) {
      this.targetRing.visible = true;
      this.targetRing.position.set(ringTarget.position.x, ringTarget.position.y, ringTarget.position.z);
      const scale = ringTarget.isBoss ? 1.8 : ringTarget.isMiniBoss ? 1.45 : 1.05;
      this.targetRing.scale.setScalar(scale * (1 + Math.sin(this.elapsed * 7) * 0.06));
      this.targetRing.rotation.y += 0.04;
      this.targetRingMat.color.setHex(bestExec ? 0xffd24a : 0x28f5ff);
    } else {
      this.targetRing.visible = false;
    }
  }

  _computeAimTarget() {
    this.camera.getWorldPosition(_camOrigin);
    this.camera.getWorldDirection(_camDir);

    let bestDist = 75;
    let onEnemy = false;
    const alive = this.enemies.getAliveEnemies();

    for (const e of alive) {
      const targetCenterY = e.position.y + (e.isBoss ? 2.2 : 1.25);
      _toEnemy.set(
        e.position.x - _camOrigin.x,
        targetCenterY - _camOrigin.y,
        e.position.z - _camOrigin.z
      );
      const proj = _toEnemy.dot(_camDir);
      if (proj < 1.5 || proj > bestDist) continue;

      const cx = _camOrigin.x + _camDir.x * proj;
      const cy = _camOrigin.y + _camDir.y * proj;
      const cz = _camOrigin.z + _camDir.z * proj;

      const radial = Math.hypot(cx - e.position.x, cz - e.position.z);
      const hitR = e.isBoss ? 1.65 : 0.92;
      const minY = e.position.y;
      const maxY = e.position.y + (e.isBoss ? 4.3 : 2.35);

      if (radial <= hitR && cy >= minY && cy <= maxY) {
        bestDist = proj;
        onEnemy = true;
      }
    }

    _aimTarget.copy(_camOrigin).addScaledVector(_camDir, bestDist);
    return { point: _aimTarget, onEnemy: onEnemy || Boolean(this.autoTarget || this.autoShotTarget) };
  }

  _performExecute(target) {
    if (!target || !target.isAlive()) return;
    this.player.triggerExecute(target);
    this.audio.playFinisher();
    this.slowMoTimer = 0.38;
    this.slowMoScale = 0.28;
    this.triggerShake(0.32, 0.28);

    const execDmg = Math.max(target.hp + 50, 999);
    const res = target.takeHit({
      attackerPos: this.player.position,
      damage: execDmg,
      stagger: 100,
      isHeadshot: true,
      isHeavy: true,
      breaksGuard: true,
      knockback: 1.5,
      audio: this.audio
    });
    this._handleEnemyHitResult(target, res, '⚡ EXECUTE', true);
    this.player.healOnKill(35);
    this.loot.spawnShards(target.position, 6, 30);
  }

  _handleEnemyHitResult(enemy, res, weaponLabel, isExecute = false) {
    if (!res || res.outcome === 'ignored') return;
    this.damageDealt += res.damageApplied || 0;
    this.flashHitMarker(Boolean(res.isHeadshot));

    if (res.guardBroken) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.035);
    }

    if (res.outcome === 'killed') {
      this.kills++;
      if (res.isHeadshot) this.headshots++;
      this.player.healOnKill(25);

      // Kill-streak counter
      this.streakCount++;
      this.streakDecayTimer = 8.5;
      if (this.streakCount >= 2) {
        this._showStreakBanner(this.streakCount);
        const bonusShards = this.streakCount * 5;
        this.armory.shards += bonusShards;
        this._saveArmory();
        this._updateUpgradeUI();
      }

      const tag = isExecute ? ' • EXECUTED' : res.isHeadshot ? ' • CRITICAL' : ` • ${weaponLabel}`;
      this.pushKillFeed(`YOU eliminated ${enemy.name || 'Raider'}${tag}`, Boolean(res.isHeadshot || isExecute));

      if (enemy.isVoidKing) {
        this.loot.spawnShards(enemy.position, 14, 150);
        this.audio.setBossDrums(false);
        this._startEndingCutscene();
      } else {
        const shardVal = enemy.isMiniBoss ? 65 : enemy.type === 'shield' ? 25 : 18;
        const shardCount = enemy.isMiniBoss ? 9 : 5;
        this.loot.spawnShards(enemy.position, shardCount, shardVal);
        this.loot.spawnEnemyDrop(enemy.position);
      }
    }
  }

  _startEndingCutscene() {
    this.state = 'ending';
    this.endingIdx = 0;
    this.endingTimer = 0;
    this.targetRing.visible = false;
    this.dom.hud?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.upgradeDrawer?.classList.add('hidden');
    this.dom.endingOverlay?.classList.remove('hidden');
    this._applyEndingScene(ENDING_SCENES[0]);
  }

  _applyEndingScene(sceneDef) {
    if (!sceneDef) return;
    if (this.dom.endingSpeaker) this.dom.endingSpeaker.textContent = sceneDef.speaker || '';
    if (this.dom.endingText) this.dom.endingText.textContent = sceneDef.text || '';

    if (sceneDef.action === 'shatter_mask') {
      this.enemies.voidKing?.shatterMask();
      this.audio.playGuardBreak();
      this.triggerShake(0.35, 0.35);
    } else if (sceneDef.action === 'restore_world') {
      this.audio.playBossVictory();
      if (this.enemies.voidKing) {
        this.vfx.spawnRing(this.enemies.voidKing.position, { color: 0xffdf78, startScale: 1, endScale: 24, duration: 1.4 });
      }
    } else if (sceneDef.action === 'mirror_calm') {
      this.dom.mirrorOverlay?.classList.remove('hidden');
      this.dom.mirrorCard?.classList.remove('smirk');
    } else if (sceneDef.action === 'mirror_smirk') {
      this.dom.mirrorCard?.classList.add('smirk');
      this.audio.playBossRedWarning();
    } else if (sceneDef.action === 'cut_to_black') {
      this.dom.endingOverlay?.classList.add('hidden');
      this.dom.mirrorOverlay?.classList.add('hidden');
      this.dom.blackEndOverlay?.classList.remove('hidden');
      if (this.dom.endStats) {
        this.dom.endStats.textContent = `ELIMINATIONS: ${this.kills} · SHARDS: ${this.armory.shards} · DAMAGE: ${this.damageDealt}`;
      }
      this.state = 'victory';
    }
  }

  skipEndingScene() {
    if (this.state !== 'ending') return;
    this.endingIdx++;
    this.endingTimer = 0;
    if (this.endingIdx >= ENDING_SCENES.length) {
      this._applyEndingScene(ENDING_SCENES[ENDING_SCENES.length - 1]);
    } else {
      this._applyEndingScene(ENDING_SCENES[this.endingIdx]);
    }
  }

  _triggerDefeat() {
    this.state = 'defeat';
    this.targetRing.visible = false;
    this.audio.setBossDrums(false);
    this.dom.hud?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.upgradeDrawer?.classList.add('hidden');
    this.dom.resultOverlay?.classList.remove('hidden');
    if (this.dom.resultTitle) this.dom.resultTitle.textContent = 'ELIMINATED';
    if (this.dom.resultSubtitle) {
      this.dom.resultSubtitle.textContent = `WAVE ${this.wave}/5 · ${this.kills} KILLS · ${this.damageDealt} DMG · ${this.armory.shards} SHARDS SAVED`;
    }
  }

  tick(rawDt) {
    if (this.state === 'title') {
      this.elapsed += rawDt;
      this.world.update(rawDt, this.elapsed);
      const a = this.elapsed * 0.22;
      this.camera.position.set(
        this.player.position.x + Math.sin(a) * 4.6,
        2.05,
        this.player.position.z + Math.cos(a) * 4.6
      );
      this.camera.lookAt(this.player.position.x, 1.32, this.player.position.z);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'paused' || this.state === 'victory' || this.state === 'defeat') {
      const input = this.controls.sample();
      if (this.state === 'paused' && input.pause) {
        this.togglePause(false);
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'ending') {
      this.elapsed += rawDt;
      this.endingTimer += rawDt;
      this.vfx.update(rawDt, this.camera);
      const vk = this.enemies.voidKing;
      if (vk) {
        vk.update(rawDt, this.player, this.enemies.enemies, { audio: this.audio });
        const sceneDef = ENDING_SCENES[this.endingIdx];
        const isZoom = sceneDef && sceneDef.action === 'zoom_face';
        const dist = isZoom ? 3.2 : 6.4;
        const h = isZoom ? 2.45 : 3.1;
        const ang = vk.yaw + Math.PI + Math.sin(this.elapsed * 0.45) * 0.35;
        this.camera.position.lerp(
          new THREE.Vector3(vk.position.x - Math.sin(ang) * dist, h, vk.position.z - Math.cos(ang) * dist),
          Math.min(1, rawDt * 3.5)
        );
        this.camera.lookAt(vk.position.x, isZoom ? 2.15 : 1.6, vk.position.z);
        if (sceneDef && this.endingTimer >= sceneDef.duration) {
          this.skipEndingScene();
        }
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // ---- PLAYING STATE ----
    const raw = this.controls.sample(rawDt);
    if (raw.pause) {
      if (this.upgradeDrawerOpen) {
        this.toggleUpgradeDrawer(false);
      } else {
        this.togglePause(true);
      }
      return;
    }
    if (raw.toggleUpgrade) {
      this.toggleUpgradeDrawer();
    }

    // Pause simulation cleanly while Upgrade Armory drawer is open
    if (this.upgradeDrawerOpen) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Hit-stop impact freeze (35ms)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.cameraYaw -= raw.lookDeltaX;
      this.cameraPitch = Math.max(-0.42, Math.min(0.56, this.cameraPitch + raw.lookDeltaY));
      this._updateTPSCamera(rawDt, false);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Slow-motion Execute juice
    let dt = rawDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      dt = rawDt * this.slowMoScale;
      if (this.slowMoTimer <= 0) this.slowMoScale = 1.0;
    }

    this.elapsed += dt;

    // Camera Look
    this.cameraYaw -= raw.lookDeltaX;
    this.cameraPitch = Math.max(-0.42, Math.min(0.56, this.cameraPitch + raw.lookDeltaY));

    // Weapon slot switching & Instant Medkit
    if (raw.slot) this.player.selectSlot(raw.slot);
    if (raw.medkit) this.player.useMedkit();

    // Update Auto-Targets & Camera
    this._updateAutoTarget();
    this._updateTPSCamera(rawDt, this.slowMoTimer > 0);
    const { point: aimPt, onEnemy } = this._computeAimTarget();
    this.crosshairOnTarget = onEnemy;

    // One-tap Finisher / Execute
    if (raw.execute) {
      if (this.executeTarget) {
        this._performExecute(this.executeTarget);
      } else if (this.autoTarget) {
        this.vfx.spawnCallout(
          this.autoTarget.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
          'WEAKEN FOE TO FINISH!',
          'callout-gold',
          0.7
        );
        raw.attack = true;
      }
    }

    const callbacks = {
      audio: this.audio,
      onPlayerHurt: () => {
        this.damageFlashTimer = 0.32;
        this.triggerShake(0.22, 0.16);
      },
      onBossSlam: () => this.triggerShake(0.38, 0.28),
      onBoltHitEnemy: (enemy, dmg, isHeadshot) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: isHeadshot ? 16 : 8,
          isHeadshot,
          isHeavy: isHeadshot,
          knockback: 0.4,
          audio: this.audio
        });
        this._handleEnemyHitResult(enemy, res, 'SPIRIT SHOT');
      },
      onAxeHitEnemy: (enemy, dmg) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: 28,
          isHeadshot: false,
          isHeavy: true,
          knockback: 1.2,
          audio: this.audio
        });
        this._handleEnemyHitResult(enemy, res, 'LEVIATHAN AXE');
        this.triggerShake(0.18, 0.12);
      },
      onPantherHitEnemy: (enemy, dmg, isCrit) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: 48,
          isHeadshot: isCrit,
          isHeavy: true,
          breaksGuard: true,
          knockdown: true,
          knockback: 1.4,
          audio: this.audio
        });
        this._handleEnemyHitResult(enemy, res, 'SHADOW POUNCE');
        this.triggerShake(0.24, 0.18);
      }
    };

    const pEvents = this.player.update(
      dt,
      raw,
      this.cameraYaw,
      aimPt,
      this.world,
      this.enemies.enemies,
      callbacks,
      this.autoTarget,
      this.autoShotTarget
    );

    if (pEvents.hitStop > 0) {
      this.hitStopTimer = Math.max(this.hitStopTimer, pEvents.hitStop);
    }
    if (pEvents.firedBolt) {
      this.triggerShake(0.055, 0.06);
    }

    // Resolve Melee Hits (4-hit Cleaver / Heavy Spinning Cleave / Leviathan / Twin Blades)
    if (pEvents.meleeHit) {
      const mh = pEvents.meleeHit;
      const weaponName = mh.breaksGuard
        ? 'HEAVY CLEAVE'
        : this.player.activeSlot === 3
          ? 'TWIN BLADES'
          : this.player.activeSlot === 2
            ? 'LEVIATHAN AXE'
            : 'RUNIC CLEAVER';
      let landedHit = false;
      for (const e of this.enemies.getAliveEnemies()) {
        const dx = e.position.x - this.player.position.x;
        const dz = e.position.z - this.player.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= mh.range + (e.radius || 0.6)) {
          const dot = dist > 0.01 ? (dx * mh.fwdX + dz * mh.fwdZ) / dist : 1;
          if (dot >= mh.arcDot) {
            landedHit = true;
            const res = e.takeHit({
              attackerPos: this.player.position,
              damage: mh.dmg,
              stagger: mh.breaksGuard ? 42 : mh.heavy ? 24 : 14,
              isHeadshot: mh.isCrit,
              isHeavy: mh.heavy,
              breaksGuard: mh.breaksGuard,
              knockdown: mh.knockdown,
              knockback: mh.heavy ? 1.4 : 0.7,
              audio: this.audio
            });
            this._handleEnemyHitResult(e, res, weaponName);
            this.triggerShake(mh.heavy ? 0.2 : 0.1, 0.11);
          }
        }
      }
      if (landedHit && mh.hitStop > 0) {
        this.hitStopTimer = Math.max(this.hitStopTimer, mh.hitStop);
      }
    }

    // Update World & Shrinking Safe Zone
    this.world.update(dt, this.elapsed, (stage) => {
      this.showBanner(`SAFE ZONE SHRINKING · STAGE ${stage}`, 'zone');
      this.audio.playWaveBanner();
    });

    // Outside Safe Zone damage tick
    const outsideZone = this.world.isOutsideZone(this.player.position);
    this.dom.zoneWarning?.classList.toggle('hidden', !outsideZone);
    if (outsideZone && this.player.isAlive()) {
      this.zoneDamageTick += dt;
      if (this.zoneDamageTick >= 1.0) {
        this.zoneDamageTick -= 1.0;
        this.player.hp = Math.max(0, this.player.hp - 6);
        this.damageFlashTimer = 0.25;
      }
    } else {
      this.zoneDamageTick = 0;
    }

    // Update Enemies & Loot/Shards
    this.enemies.update(dt, this.elapsed, this.player, callbacks);
    this.loot.update(dt, this.elapsed, this.player, this.audio, {
      onShardPickup: (val) => {
        this.armory.shards += val;
        this._saveArmory();
        this._updateUpgradeUI();
      }
    });

    // Wave Progression (Waves 1 -> 5 Void King)
    const aliveCount = this.enemies.getAliveCount();
    if (aliveCount === 0 && this.wave < 5) {
      if (this.waveClearTimer <= 0) {
        this.waveClearTimer = 2.8;
        this.armory.shards += 40;
        this._saveArmory();
        this._updateUpgradeUI();
        this.showBanner(`WAVE ${this.wave} CLEARED! +40 SHARDS · CHECK UPGRADES!`, 'gold');
        this.audio.playWaveBanner();
      } else {
        this.waveClearTimer -= dt;
        if (this.waveClearTimer <= 0) {
          this.wave++;
          this.enemies.spawnWave(this.wave, this.player.position, this.audio);
          if (this.wave === 5) {
            this.showBanner('FINAL WAVE · THE VOID KING DESCENDS!', 'boss');
            this.audio.setBossDrums(true, 0.25);
          } else if (this.wave === 2 || this.wave === 4) {
            this.showBanner(`WAVE ${this.wave} · MINI-BOSS APPROACHING!`, 'boss');
            this.audio.playWaveBanner();
          } else {
            this.showBanner(`WAVE ${this.wave} · INCOMING RAIDERS!`, 'gold');
            this.audio.playWaveBanner();
          }
        }
      }
    }

    if (this.enemies.voidKing && this.enemies.voidKing.isAlive()) {
      const intensity = 1 - this.enemies.voidKing.hp / this.enemies.voidKing.maxHp;
      this.audio.setBossDrums(true, intensity);
    }

    // Decay Kill Streak
    if (this.streakDecayTimer > 0) {
      this.streakDecayTimer -= dt;
      if (this.streakDecayTimer <= 0) this.streakCount = 0;
    }

    // Check Player Defeat
    if (!this.player.isAlive()) {
      this._triggerDefeat();
      return;
    }

    // Update VFX, Enemy Floating Bars, HUD & Mini-Map Radar
    this.vfx.update(dt, this.camera);
    this.enemies.updateHudProjections(this.camera, window.innerWidth, window.innerHeight);
    this._updateHUD(rawDt);
    this._drawMiniMap();

    this.renderer.render(this.scene, this.camera);
  }

  _updateTPSCamera(dt, isExecuteZoom) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const targetFov = isExecuteZoom ? 48 : isPortrait ? 65 : 60;
    const targetDist = isExecuteZoom ? 3.2 : isPortrait ? 5.0 : 4.35;
    const targetRight = isExecuteZoom ? 0.55 : 0.72;
    const targetHeight = (this.player.crouching ? 1.42 : 1.82) + (isExecuteZoom ? -0.1 : 0);

    const k = Math.min(1, dt * 12);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, k);
    this.currentCamDist = THREE.MathUtils.lerp(this.currentCamDist, targetDist, k);
    this.currentRightOff = THREE.MathUtils.lerp(this.currentRightOff, targetRight, k);
    this.currentCamHeight = THREE.MathUtils.lerp(this.currentCamHeight, targetHeight, k);

    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const sinY = Math.sin(this.cameraYaw);
    const cosY = Math.cos(this.cameraYaw);
    const cosP = Math.cos(this.cameraPitch);
    const sinP = Math.sin(this.cameraPitch);

    const p = this.player.position;
    const pivotX = p.x + cosY * this.currentRightOff;
    const pivotY = p.y + this.currentCamHeight;
    const pivotZ = p.z - sinY * this.currentRightOff;

    _desiredCamPos.set(
      pivotX + sinY * cosP * this.currentCamDist,
      Math.max(0.55, pivotY + sinP * this.currentCamDist),
      pivotZ + cosY * cosP * this.currentCamDist
    );

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const s = this.shakeIntensity * (this.shakeTimer / 0.2);
      _desiredCamPos.x += (Math.random() - 0.5) * s;
      _desiredCamPos.y += (Math.random() - 0.5) * s;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.lerp(_desiredCamPos, Math.min(1, dt * 18));

    _lookAtPt.set(
      pivotX - sinY * cosP * 28,
      pivotY - sinP * 28,
      pivotZ - cosY * cosP * 28
    );
    this.camera.lookAt(_lookAtPt);
  }

  _updateHUD(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.dom.centerBanner) {
        this.dom.centerBanner.classList.remove('show');
      }
    }

    if (this.streakBannerTimer > 0) {
      this.streakBannerTimer -= dt;
      if (this.streakBannerTimer <= 0 && this.dom.streakBanner) {
        this.dom.streakBanner.classList.remove('show');
      }
    }

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0 && this.dom.hitMarker) {
        this.dom.hitMarker.classList.remove('active', 'headshot');
      }
    }

    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer -= dt;
      this.dom.damageVignette?.classList.add('active');
    } else {
      this.dom.damageVignette?.classList.remove('active');
    }

    if (this.dom.crosshair) {
      this.dom.crosshair.classList.toggle('on-target', this.crosshairOnTarget);
      this.dom.crosshair.classList.toggle('moving', this.player.isMoving);
    }

    // Top-left stats
    if (this.dom.waveCount) this.dom.waveCount.textContent = `${this.wave}/5`;
    if (this.dom.aliveCount) this.dom.aliveCount.textContent = String(this.enemies.getAliveCount());
    if (this.dom.killsCount) this.dom.killsCount.textContent = String(this.kills);
    if (this.dom.shardsCount) this.dom.shardsCount.textContent = String(this.armory.shards);

    // HP & Armor Bars
    if (this.dom.hpFill) {
      this.dom.hpFill.style.width = `${Math.max(0, (this.player.hp / this.player.maxHp) * 100)}%`;
    }
    if (this.dom.hpText) {
      this.dom.hpText.textContent = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;
    }
    if (this.dom.armorFill) {
      const armorPct = this.player.maxArmor > 0 ? (this.player.armor / this.player.maxArmor) * 100 : 0;
      this.dom.armorFill.style.width = `${Math.max(0, armorPct)}%`;
      this.dom.armorFill.className = `armor-fill lv${this.player.armorLevel}`;
    }
    if (this.dom.armorTag) {
      this.dom.armorTag.textContent =
        this.player.maxArmor > 0 ? `SHIELD ${Math.ceil(this.player.armor)} / ${this.player.maxArmor}` : 'NO VEST';
    }
    if (this.dom.medkitCount) {
      this.dom.medkitCount.textContent = String(this.player.medkits);
    }

    // Skill Cooldowns & Execute Prompt
    if (this.dom.heavyCd) {
      const cd = this.player.heavyCooldown;
      this.dom.heavyCd.classList.toggle('hidden', cd <= 0.05);
      if (cd > 0.05) this.dom.heavyCd.textContent = cd.toFixed(1);
    }
    if (this.dom.pounceCd) {
      const cd = this.player.pounceCooldown;
      this.dom.pounceCd.classList.toggle('hidden', cd <= 0.05);
      if (cd > 0.05) this.dom.pounceCd.textContent = cd.toFixed(1);
    }
    this.dom.controls.btnExecute?.classList.toggle('ready', Boolean(this.executeTarget));

    // 3 Weapon Slot Cards
    const slot = this.player.activeSlot;
    this.dom.controls.slot1?.classList.toggle('active', slot === 1);
    this.dom.controls.slot2?.classList.toggle('active', slot === 2);
    this.dom.controls.slot3?.classList.toggle('active', slot === 3);

    if (this.dom.slot1Ammo) {
      this.dom.slot1Ammo.textContent = `LV.${this.player.weaponTier} 4-HIT`;
    }
    if (this.dom.slot2Sub) {
      this.dom.slot2Sub.textContent = this.player.axeState === 'held' ? `LV.${this.player.weaponTier} AXE` : 'RECALL';
    }
    if (this.dom.slot3Sub) {
      this.dom.slot3Sub.textContent = `LV.${this.player.weaponTier} DUAL`;
    }

    // Void King Boss Bar
    const vk = this.enemies.voidKing;
    if (vk && vk.isAlive()) {
      this.dom.bossHud?.classList.remove('hidden');
      if (this.dom.bossName) this.dom.bossName.textContent = vk.name;
      if (this.dom.bossHpFill) {
        this.dom.bossHpFill.style.width = `${Math.max(0, (vk.hp / vk.maxHp) * 100)}%`;
      }
    } else {
      this.dom.bossHud?.classList.add('hidden');
    }
  }

  _drawMiniMap() {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const size = this.dom.minimapCanvas.width;
    const half = size / 2;
    const scale = (half - 4) / ISLAND_RADIUS;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(20, 48, 72, 0.85)';
    ctx.fillRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(half, half, ISLAND_RADIUS * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(72, 118, 62, 0.88)';
    ctx.fill();

    // Shrinking Safe Zone Ring
    const zx = half + this.world.zoneCenter.x * scale;
    const zy = half + this.world.zoneCenter.z * scale;
    ctx.beginPath();
    ctx.arc(zx, zy, this.world.zoneRadius * scale, 0, Math.PI * 2);
    ctx.strokeStyle = '#38d9ff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Loot Crates
    const lootBlips = this.loot.getRadarBlips();
    for (const l of lootBlips) {
      const lx = half + l.x * scale;
      const ly = half + l.z * scale;
      ctx.fillStyle = l.type === 'medkit' ? '#49f28a' : l.type === 'upgrade' ? '#ff9933' : '#ffe066';
      ctx.fillRect(lx - 1.5, ly - 1.5, 3, 3);
    }

    // Enemy & Gunfire Blips
    const eBlips = this.enemies.getRadarBlips(this.elapsed);
    for (const e of eBlips) {
      const ex = half + e.x * scale;
      const ey = half + e.z * scale;
      if (e.kind === 'boss') {
        ctx.fillStyle = '#d058ff';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'firing') {
        ctx.fillStyle = '#ff2a44';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 138, 60, 0.9)';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player Dot + Directional Camera Cone
    const px = half + this.player.position.x * scale;
    const py = half + this.player.position.z * scale;
    const lookAng = Math.atan2(-Math.cos(this.cameraYaw), -Math.sin(this.cameraYaw));
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 10, lookAng - 0.45, lookAng + 0.45);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 224, 102, 0.35)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, 3.0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffbf36';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }
}
