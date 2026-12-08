import * as THREE from 'three';
import { BattlegroundWorld, ISLAND_RADIUS } from './world.js';
import { Player, HERO_SKINS } from './player.js';
import { EnemyManager } from './enemies.js';
import { LootManager } from './pickups.js';
import { VFXManager } from './vfx.js';
import { SoundEngine } from './audio.js';
import { Controls } from './controls.js';
import { ENDING_SCENES } from './voidking.js';
import { buildSunlitEnvTexture } from './textures.js';

const _camDir = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _lookAtPt = new THREE.Vector3();
const _gTmpA = new THREE.Vector3();
const _gTmpB = new THREE.Vector3();

const ARMORY_STORAGE_KEY = 'god_of_ash_armory_v1';
const RANK_STORAGE_KEY = 'god_of_ash_rank_v1';
const MAX_ARMORY_LEVEL = 6;
const STREAK_LABELS = {
  2: 'DOUBLE KILL!',
  3: 'TRIPLE KILL!',
  4: 'RAMPAGE!',
  5: 'UNSTOPPABLE!',
  6: 'GODLIKE!'
};

const RANK_TIERS = [
  { name: 'BRONZE', cls: 'bronze', min: 0 },
  { name: 'SILVER', cls: 'silver', min: 300 },
  { name: 'GOLD', cls: 'gold', min: 700 },
  { name: 'PLATINUM', cls: 'platinum', min: 1300 },
  { name: 'HEROIC', cls: 'heroic', min: 2100 },
  { name: 'GRANDMASTER', cls: 'grandmaster', min: 3200 }
];

const MODE_LABELS = {
  royale: 'BATTLE ROYALE',
  horde: 'HORDE GAUNTLET',
  boss: 'BOSS DUEL'
};

/**
 * Core 60 FPS AAA TPS Action Engine:
 *  - Bright golden-daylight island, free visible desktop mouse cursor + mobile multi-touch
 *  - Telegraphed 0.65s attacks, Perfect Dodge 0.25s slow-mo Counter-Slash, Directional Damage Arcs
 *  - Mythic Air-Drops (45s), Destructible Explosive Magma Barrels, Ancient Runic Totems
 *  - Persistent Shadow Panther Companion, 3 Match Modes & Warrior Rank Progression
 */
export class Game {
  constructor(dom) {
    this.dom = dom;
    this.state = 'title'; // title | playing | paused | ending | victory | defeat
    this.fastMode = false;
    this.selectedSkin = 'spartan';
    this.mode = 'royale'; // royale | horde | boss
    this.upgradeDrawerOpen = false;
    this.resScale = 1.0;
    this._shadowFrame = 0;
    this._hudAccum = 0.12;
    this._radarAccum = 0.12;
    this._hudCache = {};

    // Three.js Renderer (60 FPS Mobile Anti-Lag Optimized)
    this.isMobile =
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) ||
      window.innerWidth <= 820;
    this.renderer = new THREE.WebGLRenderer({
      canvas: dom.canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
      stencil: false
    });
    const initParent = dom.canvas?.parentElement;
    const initW = Math.max(1, initParent?.clientWidth || window.innerWidth);
    const initH = Math.max(1, initParent?.clientHeight || window.innerHeight);
    this._viewW = initW;
    this._viewH = initH;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.0 : 1.25));
    this.renderer.setSize(initW, initH, false);
    // Disable heavy real-time shadow maps on mobile (grounded contact shadows used instead);
    // on desktop use crisp PCFShadowMap updated every 3rd frame.
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !this.isMobile;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    // Scene, Sunlit IBL Environment Reflections (Desktop only; lightweight Hemi+Sun on Mobile)
    this.scene = new THREE.Scene();
    this.scene.environment = this.isMobile ? null : buildSunlitEnvTexture(this.renderer);
    this.camera = new THREE.PerspectiveCamera(initW < initH ? 66 : 56, initW / initH, 0.12, 260);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.currentFov = initW < initH ? 66 : 56;
    this.currentCamDist = 4.35;
    this.currentRightOff = 0.72;
    this.currentCamHeight = 1.82;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.hitMarkerTimer = 0;
    this.damageFlashTimer = 0;
    this.damageArcTimer = 0;
    this.damageArcDeg = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;

    // Subsystems
    this.audio = new SoundEngine();
    this.vfx = new VFXManager(this.scene, dom.calloutLayer, this.isMobile);
    this.vfx.setViewportSize(initW, initH);
    this.world = new BattlegroundWorld(this.scene, this.isMobile);
    this.player = new Player(this.scene, this.vfx, this.audio, this.isMobile);
    this.enemies = new EnemyManager(this.scene, this.vfx, this.world, dom.enemyBars, this.isMobile);
    this.loot = new LootManager(this.scene, this.vfx, this.isMobile);
    this.controls = new Controls(dom.canvas, dom.controls);

    // 3D Glowing Target Ring under Auto-Targeted Enemy
    this._buildTargetRing();

    // Persistent Armory & Warrior Rank
    this.armory = this._loadArmory();
    this.rankState = this._loadRank();
    this.player.applyArmoryBonuses(this.armory);

    // Match stats & Progression
    this.wave = 1;
    this.maxStage = 5;
    this.waveClearTimer = 0;
    this.airDropTimer = 45;
    this.kills = 0;
    this.headshots = 0;
    this.perfectDodges = 0;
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

    // Ending Cutscene & Champion Podium / Auto-60 FPS Scaler State
    this.endingIdx = 0;
    this.endingTimer = 0;
    this.perfAvgDt = 1 / 60;
    this.lowFpsTimer = 0;
    this.perfTier = 0;
    this.confettiTimer = 0;

    this.radarCtx = dom.minimapCanvas ? dom.minimapCanvas.getContext('2d') : null;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    // Start title backdrop camera orbit & display Rank Badge
    this.world.resetZone();
    this.world.resetProps();
    this.player.reset();
    this.player.setSkin(this.selectedSkin);
    this._updateRankUI();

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

  _loadRank() {
    const fallback = { rp: 0, wins: 0, matches: 0 };
    try {
      const raw = localStorage.getItem(RANK_STORAGE_KEY);
      if (!raw) return fallback;
      const p = JSON.parse(raw);
      return {
        rp: Math.max(0, Number(p.rp) || 0),
        wins: Math.max(0, Number(p.wins) || 0),
        matches: Math.max(0, Number(p.matches) || 0)
      };
    } catch {
      return fallback;
    }
  }

  _saveRank() {
    try {
      localStorage.setItem(RANK_STORAGE_KEY, JSON.stringify(this.rankState));
    } catch {
      // Ignore storage errors
    }
  }

  _getRankInfo(rp) {
    let idx = 0;
    for (let i = 0; i < RANK_TIERS.length; i++) {
      if (rp >= RANK_TIERS[i].min) idx = i;
    }
    const cur = RANK_TIERS[idx];
    const next = RANK_TIERS[idx + 1] || null;
    const pct = next ? Math.min(100, ((rp - cur.min) / (next.min - cur.min)) * 100) : 100;
    return { tier: cur.name, cls: cur.cls, rp, nextMin: next ? next.min : null, pct };
  }

  _updateRankUI() {
    const info = this._getRankInfo(this.rankState.rp);
    if (this.dom.titleRankTier) {
      this.dom.titleRankTier.textContent = info.tier;
      this.dom.titleRankTier.className = `rank-tier ${info.cls}`;
    }
    if (this.dom.titleRankRp) {
      this.dom.titleRankRp.textContent = info.nextMin ? `${info.rp} / ${info.nextMin} RP` : `${info.rp} RP (MAX TIER)`;
    }
    if (this.dom.titleRankFill) {
      this.dom.titleRankFill.style.width = `${info.pct}%`;
    }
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
    const parent = this.dom.canvas?.parentElement;
    const w = Math.max(1, parent?.clientWidth || window.innerWidth);
    const h = Math.max(1, parent?.clientHeight || window.innerHeight);
    this._viewW = w;
    this._viewH = h;
    this.vfx?.setViewportSize?.(w, h);
    this.controls?.refreshLayout?.();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.fastMode ? 1.0 : this.isMobile ? 1.0 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr) * this.resScale);
    this.renderer.setSize(w, h, false);
  }

  setGraphicsFast(fast) {
    this.fastMode = Boolean(fast);
    const shadowsOn = !this.isMobile && !this.fastMode;
    this.renderer.shadowMap.enabled = shadowsOn;
    if (shadowsOn) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const useContact = !shadowsOn;
    if (this.player?.contactShadow) this.player.contactShadow.visible = useContact;
    if (this.player?.companion?.contactShadow) this.player.companion.contactShadow.visible = useContact;
    if (this.enemies?.enemies) {
      for (const e of this.enemies.enemies) {
        if (e.contactShadow) e.contactShadow.visible = useContact && e.isAlive();
      }
    }
    if (this.enemies?.voidKing?.contactShadow) {
      this.enemies.voidKing.contactShadow.visible = useContact && this.enemies.voidKing.isAlive();
    }
    this.world.setQuality(this.fastMode);
    this.vfx.setQuality(this.fastMode);
    this.resize();
    if (this.dom.gfxBtn) {
      this.dom.gfxBtn.textContent = this.fastMode ? 'GFX: FAST' : 'GFX: HIGH';
    }
  }

  _trackAutoPerfScaler(rawDt) {
    if (this.fastMode || rawDt <= 0 || rawDt > 0.12) return;
    this.perfAvgDt = this.perfAvgDt * 0.94 + rawDt * 0.06;
    if (this.perfAvgDt > 1 / 48) {
      this.lowFpsTimer += rawDt;
      if (this.lowFpsTimer >= 1.8) {
        this.lowFpsTimer = 0;
        if (this.perfTier === 0) {
          this.perfTier = 1;
          this.resScale = 0.85;
          this.world.setShadowResolution(512);
          this.world.setAmbientDensity(0.5);
          this.vfx.setParticleScale(0.6);
          this.resize();
          this.showBanner('⚡ AUTO-SCALED FOR 60 FPS', 'gold');
        } else if (this.perfTier === 1) {
          this.perfTier = 2;
          this.setGraphicsFast(true);
          this.showBanner('⚡ PERFORMANCE MODE ACTIVE · 60 FPS', 'gold');
        }
      }
    } else if (this.perfAvgDt < 1 / 54) {
      this.lowFpsTimer = Math.max(0, this.lowFpsTimer - rawDt * 0.5);
    }
  }

  setSkin(skinId) {
    if (!HERO_SKINS[skinId]) return;
    this.selectedSkin = skinId;
    this.player.setSkin(skinId);
  }

  setMode(modeId) {
    if (!MODE_LABELS[modeId]) return;
    this.mode = modeId;
  }

  setMuted(muted) {
    this.audio.setMuted(muted);
  }

  setSensitivity(val) {
    this.controls.setSensitivity(val);
  }

  startNextRankMatch() {
    const order = ['royale', 'horde', 'boss'];
    const nextIdx = (order.indexOf(this.mode) + 1) % order.length;
    const nextMode = order[nextIdx];
    this.setMode(nextMode);
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mode') === nextMode);
    });
    this.startMatch();
  }

  startMatch() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.audio.unlock();
    this.audio.setBossDrums(false);
    this.audio.setBattleIntensity(0, false);
    this.controls.clearAimToggle();

    this.state = 'playing';
    this.upgradeDrawerOpen = false;
    this.lowFpsTimer = 0;
    this.confettiTimer = 0;
    this.wave = 1;
    this.maxStage = this.mode === 'horde' ? 5 : 3;
    this.waveClearTimer = 0;
    this.airDropTimer = 45;
    this.kills = 0;
    this.headshots = 0;
    this.perfectDodges = 0;
    this.damageDealt = 0;
    this.elapsed = 0;
    this.zoneDamageTick = 0;
    this.damageArcTimer = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.streakCount = 0;
    this.streakDecayTimer = 0;
    this.streakBannerTimer = 0;
    this.bountySpawned = false;
    this.feverHitStreak = 0;
    this.feverHitDecay = 0;
    this.feverKillStreak = 0;
    this.feverKillDecay = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;

    this.world.resetZone();
    this.world.setZoneEnabled(this.mode === 'royale');
    this.world.resetProps();
    this.player.applyArmoryBonuses(this.armory);
    this.player.reset();
    this.player.setSkin(this.selectedSkin);
    this.loot.spawnInitialLoot(this.world.lootSpawns);
    this.enemies.clear();

    if (this.mode === 'royale') {
      const specs = this.world.enemySpawns.slice(0, 10).map((pos, i) => ({
        pos,
        type: i % 4 === 0 ? 'shield' : i % 3 === 0 ? 'marksman' : 'blade'
      }));
      this.enemies.spawnBattleground(specs);
      this.showBanner('BATTLE ROYALE · SURVIVE & CLAIM AIR-DROPS!', 'gold');
    } else if (this.mode === 'horde') {
      this.enemies.spawnWave(1, this.player.position, this.audio);
      this.showBanner('HORDE GAUNTLET · WAVE 1 BEGINS!', 'gold');
    } else {
      this.enemies.spawnBossDuelStage(1, this.player.position, this.audio);
      this.showBanner('BOSS DUEL · SOLAR COLOSSUS AWAKENS!', 'boss');
    }

    this.dom.titleOverlay?.classList.add('hidden');
    this.dom.pauseOverlay?.classList.add('hidden');
    this.dom.resultOverlay?.classList.add('hidden');
    this.dom.endingOverlay?.classList.add('hidden');
    this.dom.mirrorOverlay?.classList.add('hidden');
    this.dom.blackEndOverlay?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.upgradeDrawer?.classList.add('hidden');
    this.dom.damageArc?.classList.remove('active');
    this.dom.hud?.classList.remove('hidden');

    this._hudCache = {};
    this._hudAccum = 0.12;
    this._radarAccum = 0.12;
    this.controls?.refreshLayout?.();

    if (this.dom.killFeed) this.dom.killFeed.innerHTML = '';
    this._updateUpgradeUI();
    this.audio.playWaveBanner();
  }

  togglePause(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
    this.state = nextPaused ? 'paused' : 'playing';
    this.dom.pauseOverlay?.classList.toggle('hidden', !nextPaused);
    if (nextPaused) {
      this.audio.setBattleIntensity(0, false);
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

  _showDamageArc(sourcePos) {
    if (!sourcePos) return;
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const dx = sourcePos.x - px;
    const dz = sourcePos.z - pz;
    if (dx * dx + dz * dz < 0.01) return;

    const sinY = Math.sin(this.cameraYaw);
    const cosY = Math.cos(this.cameraYaw);
    const fwd = dx * -sinY + dz * -cosY;
    const right = dx * cosY + dz * -sinY;
    this.damageArcDeg = Math.atan2(right, fwd) * (180 / Math.PI);
    this.damageArcTimer = 0.68;

    if (this.dom.damageArc) {
      this.dom.damageArc.style.transform = `translate(-50%, -50%) rotate(${this.damageArcDeg.toFixed(1)}deg)`;
      this.dom.damageArc.classList.add('active');
    }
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

      if (dist <= 14.0) {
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
    this._handleEnemyHitResult(target, res, '⚡ FINISHER', true);
    this.player.healOnKill(35);
    this.loot.spawnShards(target.position, 6, 30);
  }

  _handleEnemyHitResult(enemy, res, weaponLabel, isExecute = false) {
    if (!res || res.outcome === 'ignored') return;
    const isPetKill =
      weaponLabel === 'SHADOW PANTHER' ||
      weaponLabel === 'PANTHER FRENZY' ||
      weaponLabel === 'TAG-TEAM FINISHER';
    this.damageDealt += res.damageApplied || 0;
    this.flashHitMarker(Boolean(res.isHeadshot));

    if (res.guardBroken) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.035);
    }

    if (res.outcome !== 'blocked') {
      this.player.addUltCharge?.(weaponLabel === 'TEMPEST ARC' ? 3 : 10);

      // Build Fever Overdrive Streak on hits (10 consecutive hits triggers 10s Fever Overdrive!)
      if (weaponLabel !== 'TEMPEST ARC' && this.player.feverTimer <= 0) {
        this.feverHitStreak = (this.feverHitStreak || 0) + 1;
        this.feverHitDecay = 4.5;
        if (this.feverHitStreak >= 10) {
          this.feverHitStreak = 0;
          this.feverKillStreak = 0;
          this.player.activateFeverOverdrive(10);
          this.showBanner('🔥 FEVER OVERDRIVE! +45% SPD · ZERO CD DRAG!', 'gold');
          this.audio.setBattleIntensity(4, true);
        }
      }

      // Void King Phase Transition -> drop 4 Healing Orbs (+80 HP each) automatically!
      if (enemy.isVoidKing && res.phaseTransitioned) {
        this.loot.spawnHealOrbs(enemy.position, 4);
        if (Array.isArray(this.loot.items)) {
          for (let idx = Math.max(0, this.loot.items.length - 4); idx < this.loot.items.length; idx++) {
            const it = this.loot.items[idx];
            if (it?.type === 'heal_orb' && it.def) {
              it.def = { ...it.def, label: '+80 HP HEALTH ORB!' };
            }
          }
        }
        this.showBanner(`VOID KING PHASE ${res.phaseTransitioned} · 4 HEALTH ORBS (+80 HP) DROPPED!`, 'frost');
      }

      // Apply Socketed Elemental Weapon Gem & Storm-Arc Cannon Chain Lightning effects
      if (this.player.activeGem === 'frost') {
        enemy.applyChill?.(3.5);
        this.vfx.spawnBurst(_gTmpA.set(enemy.position.x, 1.3, enemy.position.z), 4, 'frost', 4.5);
      } else if (this.player.activeGem === 'vampiric' && this.player.isAlive()) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 8);
        this.vfx.spawnBurst(_gTmpA.set(this.player.position.x, 1.2, this.player.position.z), 3, 'crimson', 3.5);
      } else if (
        (this.player.activeGem === 'lightning' || weaponLabel === 'STORM-ARC CANNON') &&
        weaponLabel !== 'TEMPEST ARC' &&
        weaponLabel !== 'MAGMA BARREL'
      ) {
        const isStorm = weaponLabel === 'STORM-ARC CANNON';
        const maxChains = isStorm ? 3 : 2;
        const chainRange = isStorm ? 10.5 : 7.5;
        let chained = 0;
        for (const other of this.enemies.getAliveEnemies()) {
          if (other === enemy) continue;
          const d = other.position.distanceTo(enemy.position);
          if (d <= chainRange && chained < maxChains) {
            chained++;
            this.vfx.spawnLightningArc(
              _gTmpA.set(enemy.position.x, 1.3, enemy.position.z),
              _gTmpB.set(other.position.x, 1.3, other.position.z)
            );
            const arcDmg = Math.max(14, Math.round((res.damageApplied || 40) * (isStorm ? 0.58 : 0.42)));
            const arcRes = other.takeHit({
              attackerPos: enemy.position,
              damage: arcDmg,
              stagger: 12,
              isHeadshot: false,
              isHeavy: false,
              knockback: 0.25,
              audio: this.audio
            });
            this._handleEnemyHitResult(other, arcRes, 'TEMPEST ARC');
          }
        }
        if (chained > 0) this.audio.playLightningChain?.();
      }
    }

    if (res.outcome === 'killed') {
      this.kills++;
      if (res.isHeadshot) this.headshots++;
      this.player.companion?.registerTeamKill?.();
      this.player.healOnKill(isPetKill ? 15 : 35);
      this.player.addUltCharge?.(isPetKill ? 10 : 16);

      // 3 rapid kills triggers Fever Overdrive!
      if (this.player.feverTimer <= 0) {
        this.feverKillStreak = (this.feverKillStreak || 0) + 1;
        this.feverKillDecay = 6.0;
        if (this.feverKillStreak >= 3) {
          this.feverHitStreak = 0;
          this.feverKillStreak = 0;
          this.player.activateFeverOverdrive(10);
          this.showBanner('🔥 FEVER OVERDRIVE! 3x RAPID KILL FURY!', 'gold');
          this.audio.setBattleIntensity(4, true);
        }
      }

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
      const killerPrefix = isPetKill ? '🐾 SHADOW PANTHER' : 'YOU';
      this.pushKillFeed(`${killerPrefix} eliminated ${enemy.name || 'Raider'}${tag}`, Boolean(res.isHeadshot || isExecute));

      if (enemy.isVoidKing) {
        for (const other of this.enemies.enemies) {
          if (other !== enemy && other.isAlive()) {
            other.state = 'dead';
            other.barEl?.classList?.add('hidden');
          }
        }
        this.loot.spawnShards(enemy.position, 14, 150);
        this.audio.setBossDrums(false);
        this.audio.setBattleIntensity(0, false);
        this._startEndingCutscene();
      } else if (enemy.isBounty) {
        this.loot.spawnShards(enemy.position, 10, 80);
        this.loot.spawnMegaChest(enemy.position, this.audio);
        this.showBanner('🏆 BOUNTY ELIMINATED · MEGA CHEST DROPPED!', 'gold');
      } else {
        const isBoss = Boolean(enemy.isRegionBoss || enemy.isMiniBoss);
        const shardVal = enemy.isRegionBoss ? 75 : enemy.isMiniBoss ? 65 : enemy.type === 'shield' ? 25 : 18;
        const shardCount = enemy.isMiniBoss ? 9 : 5;
        this.loot.spawnShards(enemy.position, shardCount, shardVal);
        this.loot.spawnEnemyDrop(enemy.position, isBoss);
      }
    }
  }

  _awardMatchRankAndScorecard(isVictory) {
    const modeLabel = MODE_LABELS[this.mode] || 'BATTLE ROYALE';
    const stageBonus = this.wave * 35;
    const victoryBonus = isVictory ? 120 : 0;
    const earnedRp =
      this.kills * 12 +
      this.headshots * 6 +
      this.perfectDodges * 18 +
      stageBonus +
      victoryBonus;

    this.rankState.rp += earnedRp;
    this.rankState.matches += 1;
    if (isVictory) this.rankState.wins += 1;
    this._saveRank();
    this._updateRankUI();

    const info = this._getRankInfo(this.rankState.rp);
    const scoreTotal = this.kills * 100 + this.perfectDodges * 180 + this.headshots * 60 + (isVictory ? 500 : 0);
    const rating =
      isVictory && scoreTotal >= 1800 ? 'S+ MYTHIC'
        : isVictory || scoreTotal >= 1200 ? 'S LEGENDARY'
          : scoreTotal >= 650 ? 'A HEROIC'
            : 'B WARRIOR';

    const cellsHtml = [
      ['MODE', modeLabel],
      ['ELIMINATIONS', String(this.kills)],
      ['CRITS / HEADSHOTS', String(this.headshots)],
      ['COUNTER DODGES', String(this.perfectDodges)],
      ['TOTAL DAMAGE', String(this.damageDealt)],
      ['RANK POINTS', `+${earnedRp} RP`]
    ].map(([k, v]) => `<div class="score-cell"><span>${k}</span><strong>${v}</strong></div>`).join('');

    const rankLine = `RANK: ${info.tier} (${info.rp} RP${info.nextMin ? ` · NEXT TIER AT ${info.nextMin}` : ' · MAX'})`;

    if (isVictory) {
      if (this.dom.victoryMvp) this.dom.victoryMvp.textContent = `MVP RATING: ${rating}`;
      if (this.dom.endStats) this.dom.endStats.textContent = `${modeLabel} VICTORY · +${earnedRp} RANK POINTS`;
      if (this.dom.victoryScorecard) this.dom.victoryScorecard.innerHTML = cellsHtml;
      if (this.dom.victoryRankText) this.dom.victoryRankText.textContent = rankLine;
    } else {
      if (this.dom.resultMvp) this.dom.resultMvp.textContent = `MVP RATING: ${rating}`;
      if (this.dom.resultSubtitle) {
        this.dom.resultSubtitle.textContent = `${modeLabel} · STAGE ${this.wave}/${this.maxStage} · +${earnedRp} RP`;
      }
      if (this.dom.resultScorecard) this.dom.resultScorecard.innerHTML = cellsHtml;
      if (this.dom.resultRankText) this.dom.resultRankText.textContent = rankLine;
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
      this._enterVictoryPodium();
    }
  }

  _enterVictoryPodium() {
    this.state = 'victory';
    this.confettiTimer = 0;
    this.enemies.clear();
    this.world.setVictoryDaisVisible(true);
    this.player.poseVictory(this.elapsed, this.world.victoryDais.position);
    this.vfx.spawnConfettiBurst(this.world.victoryDais.position, 28);
    this.audio.playBossVictory?.();
    this._awardMatchRankAndScorecard(true);
    this.dom.blackEndOverlay?.classList.remove('hidden');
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
    this.audio.setBattleIntensity(0, false);
    this.dom.hud?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.upgradeDrawer?.classList.add('hidden');
    this.dom.resultOverlay?.classList.remove('hidden');
    if (this.dom.resultTitle) this.dom.resultTitle.textContent = 'ELIMINATED';
    this._awardMatchRankAndScorecard(false);
  }

  tick(rawDt) {
    if (this.state === 'title') {
      this.elapsed += rawDt;
      this.world.update(rawDt, this.elapsed);
      this.player.animateIdle?.(rawDt, this.elapsed);
      const a = this.elapsed * 0.22;
      const p = this.player.position;
      this.camera.position.set(
        p.x + Math.sin(a) * 4.1,
        1.85,
        p.z + Math.cos(a) * 4.1
      );
      this.camera.lookAt(p.x, 1.32, p.z);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'victory') {
      this.elapsed += rawDt;
      this.world.update(rawDt, this.elapsed);
      this.player.poseVictory(this.elapsed, this.world.victoryDais.position);
      this.vfx.update(rawDt, this.camera);
      this.confettiTimer -= rawDt;
      if (this.confettiTimer <= 0) {
        this.confettiTimer = 0.42;
        this.vfx.spawnConfettiBurst(this.world.victoryDais.position, 14);
      }
      const d = this.world.victoryDais.position;
      const a = Math.sin(this.elapsed * 0.4) * 0.45;
      this.camera.position.set(d.x - 0.35 + Math.sin(a) * 4.4, 2.35, d.z + Math.cos(a) * 4.6);
      this.camera.lookAt(d.x - 0.35, 1.45, d.z);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'paused' || this.state === 'defeat') {
      const input = this.controls.sample(rawDt);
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

    if (this.upgradeDrawerOpen) {
      this.audio.setBattleIntensity(0, false);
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

    // Slow-motion Execute & Perfect Dodge Matrix Juice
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
      getActiveBossForSecondWind: () => this.enemies.getActiveBoss(),
      onSecondWind: (boss) => {
        this.showBanner('⚡ GUARDIAN SECOND WIND! +50% HP +150 ARMOR!', 'gold');
        this.triggerShake(0.45, 0.35);
        for (const e of this.enemies.getAliveEnemies()) {
          const dx = e.position.x - this.player.position.x;
          const dz = e.position.z - this.player.position.z;
          const d = Math.hypot(dx, dz) || 0.001;
          if (e === boss || e.isVoidKing || d <= 12) {
            const push = e.isVoidKing || e.isBoss ? 7.5 : 6.0;
            e.position.x += (dx / d) * push;
            e.position.z += (dz / d) * push;
            const r = Math.hypot(e.position.x, e.position.z);
            if (r > ISLAND_RADIUS - 3.5) {
              const s = (ISLAND_RADIUS - 3.5) / r;
              e.position.x *= s;
              e.position.z *= s;
            }
            if (e.isVoidKing) {
              e.state = 'stagger';
              e.stateTimer = 0;
              e.stateDuration = 1.4;
              if (e.telegraphMat) e.telegraphMat.opacity = 0;
              this.vfx.spawnBurst(e.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 22, 'gold', 8);
            }
          }
        }
      },
      onPerfectDodge: () => {
        this.perfectDodges++;
        this.slowMoTimer = 0.25;
        this.slowMoScale = 0.28;
        this.audio.playPerfectDodge?.();
        this.triggerShake(0.14, 0.12);
      },
      onPlayerHurt: (_dmg, sourcePos) => {
        this.damageFlashTimer = 0.34;
        this.triggerShake(0.18, 0.14);
        this._showDamageArc(sourcePos);
      },
      onBossSlam: () => this.triggerShake(0.38, 0.28),
      onBarrelEnemyHit: (enemy, res, label) => {
        this._handleEnemyHitResult(enemy, res, label);
        this.triggerShake(0.28, 0.22);
      },
      onBoltHitEnemy: (enemy, dmg, isHeadshot, _pos, isStormArc) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: isHeadshot || isStormArc ? 16 : 8,
          isHeadshot,
          isHeavy: isHeadshot || isStormArc,
          knockback: 0.4,
          audio: this.audio
        });
        this._handleEnemyHitResult(enemy, res, isStormArc ? 'STORM-ARC CANNON' : 'SPIRIT SHOT');
      },
      onFireWaveHitEnemy: (enemy, dmg) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: 26,
          isHeadshot: true,
          isHeavy: true,
          knockback: 1.15,
          audio: this.audio
        });
        enemy.applyBurn?.(3.0);
        this._handleEnemyHitResult(enemy, res, 'SOLAR GREATSWORD');
        this.triggerShake(0.16, 0.1);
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
      onPantherHitEnemy: (enemy, dmg, isCrit, isFinalClaw) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: isFinalClaw ? 55 : 32,
          isHeadshot: isCrit,
          isHeavy: true,
          breaksGuard: true,
          knockdown: isFinalClaw,
          knockback: isFinalClaw ? 1.5 : 0.7,
          audio: this.audio
        });
        if (res && res.outcome !== 'blocked' && res.outcome !== 'ignored') {
          this.player.applyMeleeLifesteal?.();
        }
        this._handleEnemyHitResult(enemy, res, 'PANTHER FRENZY');
        this.triggerShake(isFinalClaw ? 0.24 : 0.12, 0.14);
      },
      onPantherAllyHit: (enemy, dmg, isCrit) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: enemy.isBoss ? 38 : 28,
          isHeadshot: isCrit,
          isHeavy: Boolean(enemy.isBoss),
          knockback: 0.6,
          audio: this.audio
        });
        if (res && res.outcome !== 'blocked' && res.outcome !== 'ignored') {
          this.player.applyMeleeLifesteal?.();
        }
        this._handleEnemyHitResult(enemy, res, 'SHADOW PANTHER');
      },
      onPantherTagTeamHit: (enemy, dmg) => {
        const res = enemy.takeHit({
          attackerPos: this.player.position,
          damage: dmg,
          stagger: 50,
          isHeadshot: true,
          isHeavy: true,
          breaksGuard: true,
          knockback: 1.5,
          audio: this.audio
        });
        if (res && res.outcome !== 'blocked' && res.outcome !== 'ignored') {
          this.player.applyMeleeLifesteal?.();
        }
        this._handleEnemyHitResult(enemy, res, 'TAG-TEAM FINISHER');
        this.triggerShake(0.24, 0.16);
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
      this.autoShotTarget,
      this.elapsed,
      this.enemies
    );

    if (pEvents.hitStop > 0) {
      this.hitStopTimer = Math.max(this.hitStopTimer, pEvents.hitStop);
    }
    if (pEvents.firedBolt) {
      this.triggerShake(0.055, 0.06);
    }

    // Dynamic 60 FPS Performance Auto-Scaler (steps down shadow resolution / ambient motes if < 42 FPS for > 2s)
    this._trackAutoPerfScaler(rawDt);

    // Resolve Launch Pad Aerial Slam Shockwave
    if (pEvents.aerialSlam) {
      const slam = pEvents.aerialSlam;
      this.world.damageBarrelInArea(slam.pos, slam.range, this.vfx, this.enemies.enemies, this.audio, callbacks.onBarrelEnemyHit);
      for (const e of this.enemies.getAliveEnemies()) {
        const dist = Math.hypot(e.position.x - slam.pos.x, e.position.z - slam.pos.z);
        if (dist <= slam.range + (e.radius || 0.6)) {
          const res = e.takeHit({
            attackerPos: slam.pos,
            damage: slam.dmg,
            stagger: 55,
            isHeadshot: true,
            isHeavy: true,
            breaksGuard: true,
            knockdown: true,
            knockback: 2.0,
            audio: this.audio
          });
          this._handleEnemyHitResult(e, res, 'AERIAL SLAM');
          if (e.isAlive() && (e.state === 'knockdown' || e.state === 'stunned')) {
            this.player.companion?.triggerTagTeamFinisher?.(e, this.player, callbacks);
          }
        }
      }
      this.triggerShake(0.32, 0.25);
    }

    // Resolve God Slayer Wrath Ultimate (14m shockwave + shatters Shield Crystals & shields!)
    if (pEvents.ultimateHit) {
      const uh = pEvents.ultimateHit;
      this.world.damageBarrelInArea(uh.pos, uh.range, this.vfx, this.enemies.enemies, this.audio, callbacks.onBarrelEnemyHit);
      for (const e of this.enemies.getAliveEnemies()) {
        if (e.isVoidKing && e.shieldCrystals?.length) {
          for (const cr of e.shieldCrystals) {
            if (cr.alive) e.hitShieldCrystal(cr, 120, this.audio);
          }
        }
        const dist = Math.hypot(e.position.x - uh.pos.x, e.position.z - uh.pos.z);
        if (dist <= uh.range + (e.radius || 0.6)) {
          const res = e.takeHit({
            attackerPos: uh.pos,
            damage: e.isBoss ? uh.bossDmg : uh.dmg,
            stagger: 68,
            isHeadshot: true,
            isHeavy: true,
            breaksGuard: true,
            knockdown: !e.isBoss,
            knockback: e.isBoss ? 1.0 : 4.2,
            audio: this.audio
          });
          this._handleEnemyHitResult(e, res, 'GOD SLAYER');
        }
      }
      this.triggerShake(0.42, 0.34);
    }

    // Resolve Melee Hits & Destructible Magma Barrels (+ Cleaver Crystal hits + +12 HP Lifesteal)
    if (pEvents.meleeHit) {
      const mh = pEvents.meleeHit;
      const weaponName = mh.isCounter
        ? 'COUNTER-CLEAVE'
        : mh.breaksGuard
          ? 'HEAVY CLEAVE'
          : this.player.activeSlot === 3
            ? 'TWIN BLADES'
            : this.player.activeSlot === 2
              ? 'LEVIATHAN AXE'
              : 'RUNIC CLEAVER';
      let landedHit = false;

      if (this.world.damageBarrelInArea(this.player.position, mh.range, this.vfx, this.enemies.enemies, this.audio, callbacks.onBarrelEnemyHit)) {
        landedHit = true;
      }

      for (const e of this.enemies.getAliveEnemies()) {
        if (e.isVoidKing && e.shieldCrystals?.length) {
          for (const cr of e.shieldCrystals) {
            if (cr.alive && Math.hypot(cr.pos.x - this.player.position.x, cr.pos.z - this.player.position.z) <= mh.range + 1.8) {
              e.hitShieldCrystal(cr, mh.dmg, this.audio);
              landedHit = true;
            }
          }
        }
        const dx = e.position.x - this.player.position.x;
        const dz = e.position.z - this.player.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= mh.range + (e.radius || 0.6)) {
          const dot = dist > 0.01 ? (dx * mh.fwdX + dz * mh.fwdZ) / dist : 1;
          if (dot >= mh.arcDot) {
            landedHit = true;
            this.player.applyMeleeLifesteal?.(); // Passive +12 HP Lifesteal per melee hit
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
            if ((mh.knockdown || mh.breaksGuard) && e.isAlive() && (e.state === 'knockdown' || e.state === 'stunned' || e.state === 'stagger')) {
              this.player.companion?.triggerTagTeamFinisher?.(e, this.player, callbacks);
            }
            this.triggerShake(mh.heavy ? 0.2 : 0.1, 0.11);
          }
        }
      }
      if (landedHit && mh.hitStop > 0) {
        this.hitStopTimer = Math.max(this.hitStopTimer, mh.hitStop);
      }
    }

    // Update World, Safe Zone, Explosive Barrels & Runic Totems
    this.world.update(dt, this.elapsed, (stage) => {
      this.showBanner(`SAFE ZONE SHRINKING · STAGE ${stage}`, 'zone');
      this.audio.playWaveBanner();
    });
    this.world.updateProps(
      dt,
      this.elapsed,
      this.player,
      this.vfx,
      this.enemies.enemies,
      this.audio,
      callbacks.onBarrelEnemyHit,
      (msg) => this.showBanner(msg, 'zone')
    );

    // Outside Safe Zone damage tick (Battle Royale mode)
    const outsideZone = this.mode === 'royale' && this.world.isOutsideZone(this.player.position);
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

    // Fever Overdrive streak decay timers
    if (this.feverHitDecay > 0) {
      this.feverHitDecay -= rawDt;
      if (this.feverHitDecay <= 0) this.feverHitStreak = 0;
    }
    if (this.feverKillDecay > 0) {
      this.feverKillDecay -= rawDt;
      if (this.feverKillDecay <= 0) this.feverKillStreak = 0;
    }

    // Bounty Target Warlord Event (once per match around 16s)
    if (!this.bountySpawned && this.elapsed >= 16) {
      this.bountySpawned = true;
      const bAng = Math.random() * Math.PI * 2;
      const bPos = new THREE.Vector3(
        this.player.position.x + Math.cos(bAng) * 24,
        0,
        this.player.position.z + Math.sin(bAng) * 24
      );
      const rad = Math.hypot(bPos.x, bPos.z);
      if (rad > 54) {
        bPos.x = (bPos.x / rad) * 54;
        bPos.z = (bPos.z / rad) * 54;
      }
      this.world.resolveObstacles(bPos, 1.5);
      this.enemies.spawnBountyWarlord(bPos, this.audio);
      this.showBanner('🎯 BOUNTY TARGET SPOTTED! SLAY FOR MEGA CHEST!', 'boss');
    }

    // Mythic Air-Drop every 45 seconds!
    this.airDropTimer -= dt;
    if (this.airDropTimer <= 0) {
      this.airDropTimer = 45;
      const r = Math.min(26, Math.max(8, this.world.zoneRadius - 8));
      const a = Math.random() * Math.PI * 2;
      const dropPos = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.world.resolveObstacles(dropPos, 1.5);
      this.loot.spawnAirDrop(dropPos, this.audio);
      this.showBanner('MYTHIC AIR-DROP LANDED!', 'gold');
    }

    // Update Enemies, Loot & Adaptive Combat Audio Pulse
    this.enemies.update(dt, this.elapsed, this.player, callbacks);
    const nearbyEngaged = this.enemies.getNearbyEngagedCount(this.player.position, 20);
    this.audio.setBattleIntensity(nearbyEngaged, true);

    let orbsBefore = 0;
    if (Array.isArray(this.loot.items)) {
      for (const it of this.loot.items) {
        if (it?.type === 'heal_orb') orbsBefore++;
      }
    }
    this.loot.update(dt, this.elapsed, this.player, this.audio, {
      onLootToast: (msg) => this.showBanner(msg, 'gold'),
      onShardPickup: (val) => {
        this.armory.shards += val;
        this._saveArmory();
        this._updateUpgradeUI();
      }
    });
    if (orbsBefore > 0 && Array.isArray(this.loot.items) && this.player.isAlive()) {
      let orbsAfter = 0;
      for (const it of this.loot.items) {
        if (it?.type === 'heal_orb') orbsAfter++;
      }
      const collectedOrbs = Math.max(0, orbsBefore - orbsAfter);
      if (collectedOrbs > 0) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20 * collectedOrbs);
      }
    }

    // Mode-Specific Wave / Stage Progression
    const aliveCount = this.enemies.getAliveCount();
    if (this.mode === 'royale') {
      if (this.wave === 1 && aliveCount <= 3) {
        this.wave = 2;
        this.enemies.spawnWave(2, this.player.position, this.audio);
        this.showBanner('REINFORCEMENTS · MINI-BOSS APPROACHING!', 'boss');
        this.audio.playWaveBanner();
      } else if (this.wave === 2 && aliveCount <= 2 && !this.enemies.voidKingSpawned) {
        this.wave = 3;
        const bossPos = new THREE.Vector3(
          this.world.zoneCenter.x + (Math.random() - 0.5) * 6,
          0,
          this.world.zoneCenter.z + (Math.random() - 0.5) * 6
        );
        this.enemies.spawnVoidKing(bossPos, this.audio);
        this.showBanner('FINAL CIRCLE · THE VOID KING DESCENDS!', 'boss');
        this.audio.setBossDrums(true, 0.25);
      }
    } else if (this.mode === 'horde') {
      if (aliveCount === 0 && this.wave < 5) {
        if (this.waveClearTimer <= 0) {
          this.waveClearTimer = 2.8;
          this.armory.shards += 40;
          this._saveArmory();
          this._updateUpgradeUI();
          this.showBanner(`WAVE ${this.wave} CLEARED! +40 SHARDS · PRESS [U] TO UPGRADE!`, 'gold');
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
    } else if (this.mode === 'boss') {
      if (aliveCount === 0 && this.wave < 3) {
        if (this.waveClearTimer <= 0) {
          this.waveClearTimer = 2.6;
          this.armory.shards += 60;
          this._saveArmory();
          this._updateUpgradeUI();
          this.player.healOnKill(60);
          this.showBanner(`BOSS DEFEATED! +60 SHARDS · NEXT CHALLENGER INBOUND!`, 'gold');
          this.audio.playWaveBanner();
        } else {
          this.waveClearTimer -= dt;
          if (this.waveClearTimer <= 0) {
            this.wave++;
            this.enemies.spawnBossDuelStage(this.wave, this.player.position, this.audio);
            if (this.wave === 2) {
              this.showBanner('BOSS DUEL II · FROSTFLAME VALKYRIE!', 'boss');
            } else {
              this.showBanner('FINAL DUEL · THE VOID KING!', 'boss');
              this.audio.setBossDrums(true, 0.25);
            }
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

    // Check Guardian Second Wind or Player Defeat
    if (!this.player.isAlive()) {
      const activeBoss = this.enemies.getActiveBoss();
      if (!this.player.secondWindUsed && activeBoss && activeBoss.isAlive()) {
        this.player.triggerSecondWind(activeBoss, callbacks);
      }
    }
    if (!this.player.isAlive()) {
      this._triggerDefeat();
      return;
    }

    // Update VFX, Enemy Floating Bars, Throttled HUD & 10 Hz Mini-Map Radar
    this.vfx.update(dt, this.camera);
    this.enemies.updateHudProjections(this.camera, this._viewW, this._viewH);
    this._updateHUD(rawDt);

    this._radarAccum += rawDt;
    if (this._radarAccum >= 0.1) {
      this._radarAccum = 0;
      this._drawMiniMap();
    }

    if (this.renderer.shadowMap.enabled) {
      this._shadowFrame = (this._shadowFrame + 1) % 3;
      if (this._shadowFrame === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateTPSCamera(dt, isExecuteZoom) {
    const aspect = this.camera.aspect || (this._viewW / Math.max(1, this._viewH));
    const portraitBlend = THREE.MathUtils.clamp((1.0 - aspect) * 2.2, 0, 1);
    const targetFov = isExecuteZoom ? 48 : 56 + portraitBlend * 12;
    const targetDist = isExecuteZoom ? 3.2 : aspect < 1 ? 5.15 : 4.35;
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
    const c = this._hudCache;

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
      if (!c.damageFlash) {
        c.damageFlash = true;
        this.dom.damageVignette?.classList.add('active');
      }
    } else if (c.damageFlash !== false) {
      c.damageFlash = false;
      this.dom.damageVignette?.classList.remove('active');
    }

    const feverOn = this.player.feverTimer > 0;
    if (c.feverOn !== feverOn) {
      c.feverOn = feverOn;
      this.dom.feverVignette?.classList.toggle('active', feverOn);
    }

    if (this.damageArcTimer > 0) {
      this.damageArcTimer -= dt;
      if (this.damageArcTimer <= 0) {
        this.dom.damageArc?.classList.remove('active');
      }
    }

    if (this.dom.crosshair) {
      if (c.onTarget !== this.crosshairOnTarget) {
        c.onTarget = this.crosshairOnTarget;
        this.dom.crosshair.classList.toggle('on-target', this.crosshairOnTarget);
      }
      if (c.isMoving !== this.player.isMoving) {
        c.isMoving = this.player.isMoving;
        this.dom.crosshair.classList.toggle('moving', this.player.isMoving);
      }
    }

    // Immediate tactile button highlight flags (dirty-checked)
    const counterReady = this.player.counterReady;
    if (c.counterReady !== counterReady) {
      c.counterReady = counterReady;
      this.dom.controls.btnAttack?.classList.toggle('counter-ready', counterReady);
      if (this.dom.attackBtnLabel) {
        this.dom.attackBtnLabel.textContent = counterReady ? 'COUNTER!' : 'ATTACK';
      }
    }

    const ultReady = (this.player.ultCharge || 0) >= (this.player.maxUltCharge || 100);
    if (c.ultReady !== ultReady) {
      c.ultReady = ultReady;
      this.dom.controls.btnUltimate?.classList.toggle('ready', ultReady);
    }

    const execReady = Boolean(this.executeTarget);
    if (c.execReady !== execReady) {
      c.execReady = execReady;
      this.dom.controls.btnExecute?.classList.toggle('ready', execReady);
    }

    const slot = this.player.activeSlot;
    if (c.activeSlot !== slot) {
      c.activeSlot = slot;
      this.dom.controls.slot1?.classList.toggle('active', slot === 1);
      this.dom.controls.slot2?.classList.toggle('active', slot === 2);
      this.dom.controls.slot3?.classList.toggle('active', slot === 3);
    }

    // Throttle numeric / text / bar / buff-pill DOM writes to 10 Hz with strict dirty-checking
    this._hudAccum += dt;
    if (this._hudAccum < 0.1) return;
    this._hudAccum = 0;

    // Top-left stats
    const waveStr = `${this.wave}/${this.maxStage}`;
    if (this.dom.waveCount && c.waveStr !== waveStr) {
      c.waveStr = waveStr;
      this.dom.waveCount.textContent = waveStr;
    }
    const aliveNum = this.enemies.getAliveCount();
    if (this.dom.aliveCount && c.aliveNum !== aliveNum) {
      c.aliveNum = aliveNum;
      this.dom.aliveCount.textContent = String(aliveNum);
    }
    if (this.dom.killsCount && c.killsNum !== this.kills) {
      c.killsNum = this.kills;
      this.dom.killsCount.textContent = String(this.kills);
    }
    if (this.dom.shardsCount && c.shardsNum !== this.armory.shards) {
      c.shardsNum = this.armory.shards;
      this.dom.shardsCount.textContent = String(this.armory.shards);
    }

    // Active Buff Pills (rebuilt only when content string changes)
    if (this.dom.buffBar) {
      const pills = [];
      if (this.player.feverTimer > 0) pills.push(`<span class="buff-pill fever">🔥 FEVER OVERDRIVE ${Math.ceil(this.player.feverTimer)}s</span>`);
      if (this.player.superWeaponTimer > 0) {
        if (this.player.superWeaponType === 'storm_cannon') {
          pills.push(`<span class="buff-pill super-storm">⚡ STORM-ARC ${Math.ceil(this.player.superWeaponTimer)}s</span>`);
        } else if (this.player.superWeaponType === 'solar_greatsword') {
          pills.push(`<span class="buff-pill super-solar">☀ SOLAR BLADE ${Math.ceil(this.player.superWeaponTimer)}s</span>`);
        }
      }
      if (this.player.ultBuffTimer > 0) pills.push(`<span class="buff-pill ult">⚡ GOD SLAYER ${Math.ceil(this.player.ultBuffTimer)}s</span>`);
      if (this.player.warCryTimer > 0) pills.push(`<span class="buff-pill warcry">⚔ WAR CRY ${Math.ceil(this.player.warCryTimer)}s</span>`);
      if (this.player.activeGem === 'frost') pills.push('<span class="buff-pill gem-frost">❄ FROST GEM</span>');
      else if (this.player.activeGem === 'lightning') pills.push('<span class="buff-pill gem-lightning">⚡ TEMPEST GEM</span>');
      else if (this.player.activeGem === 'vampiric') pills.push('<span class="buff-pill gem-vampiric">🩸 VAMPIRIC +8</span>');
      if (this.player.counterTimer > 0) pills.push(`<span class="buff-pill counter">⚡ COUNTER ${this.player.counterTimer.toFixed(1)}s</span>`);
      if (this.player.overchargeTimer > 0) pills.push(`<span class="buff-pill overcharge">✦ OVERCHARGE ${Math.ceil(this.player.overchargeTimer)}s</span>`);
      if (this.player.swiftnessTimer > 0) pills.push(`<span class="buff-pill">💨 SWIFT ${Math.ceil(this.player.swiftnessTimer)}s</span>`);
      if (this.player.furyTimer > 0) pills.push(`<span class="buff-pill fury">🔥 FURY ${Math.ceil(this.player.furyTimer)}s</span>`);
      if (this.player.vitalityBuffTimer > 0) pills.push(`<span class="buff-pill vitality">💚 VITALITY ${Math.ceil(this.player.vitalityBuffTimer)}s</span>`);
      const buffHtml = pills.join('');
      if (c.buffHtml !== buffHtml) {
        c.buffHtml = buffHtml;
        this.dom.buffBar.innerHTML = buffHtml;
      }
    }

    // HP & Armor Bars
    const hpPct = Math.max(0, Math.round((this.player.hp / this.player.maxHp) * 1000) / 10);
    if (this.dom.hpFill && c.hpPct !== hpPct) {
      c.hpPct = hpPct;
      this.dom.hpFill.style.width = `${hpPct}%`;
    }
    const hpStr = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;
    if (this.dom.hpText && c.hpStr !== hpStr) {
      c.hpStr = hpStr;
      this.dom.hpText.textContent = hpStr;
    }

    const armorPct = this.player.maxArmor > 0
      ? Math.max(0, Math.round((this.player.armor / this.player.maxArmor) * 1000) / 10)
      : 0;
    if (this.dom.armorFill) {
      if (c.armorPct !== armorPct) {
        c.armorPct = armorPct;
        this.dom.armorFill.style.width = `${armorPct}%`;
      }
      if (c.armorLv !== this.player.armorLevel) {
        c.armorLv = this.player.armorLevel;
        this.dom.armorFill.className = `armor-fill lv${this.player.armorLevel}`;
      }
    }
    const armorStr = this.player.maxArmor > 0
      ? `SHIELD ${Math.ceil(this.player.armor)} / ${this.player.maxArmor}`
      : 'NO VEST';
    if (this.dom.armorTag && c.armorStr !== armorStr) {
      c.armorStr = armorStr;
      this.dom.armorTag.textContent = armorStr;
    }
    if (this.dom.medkitCount && c.medkits !== this.player.medkits) {
      c.medkits = this.player.medkits;
      this.dom.medkitCount.textContent = String(this.player.medkits);
    }

    // Skill Cooldowns
    if (this.dom.heavyCd) {
      const cd = this.player.heavyCooldown;
      const hidden = cd <= 0.05;
      if (c.heavyHidden !== hidden) {
        c.heavyHidden = hidden;
        this.dom.heavyCd.classList.toggle('hidden', hidden);
      }
      if (!hidden) {
        const str = cd.toFixed(1);
        if (c.heavyStr !== str) {
          c.heavyStr = str;
          this.dom.heavyCd.textContent = str;
        }
      }
    }
    if (this.dom.pounceCd) {
      const cd = this.player.pounceCooldown;
      const hidden = cd <= 0.05;
      if (c.pounceHidden !== hidden) {
        c.pounceHidden = hidden;
        this.dom.pounceCd.classList.toggle('hidden', hidden);
      }
      if (!hidden) {
        const str = cd.toFixed(1);
        if (c.pounceStr !== str) {
          c.pounceStr = str;
          this.dom.pounceCd.textContent = str;
        }
      }
    }
    if (this.dom.grappleCd) {
      const gcd = this.player.grappleCooldown || 0;
      const hidden = gcd <= 0.05;
      if (c.grappleHidden !== hidden) {
        c.grappleHidden = hidden;
        this.dom.grappleCd.classList.toggle('hidden', hidden);
      }
      if (!hidden) {
        const str = gcd.toFixed(1);
        if (c.grappleStr !== str) {
          c.grappleStr = str;
          this.dom.grappleCd.textContent = str;
        }
      }
    }
    if (this.dom.petLevelBadge) {
      const petLv = this.player.companion?.level || 1;
      if (c.petLv !== petLv) {
        c.petLv = petLv;
        this.dom.petLevelBadge.textContent = petLv >= 5 ? '🐾 MAX LV.5' : `🐾 LV.${petLv}`;
        this.dom.petLevelBadge.classList.toggle('evolved', petLv >= 3);
      }
    }
    if (this.dom.warCryCd) {
      const cd = this.player.warCryCooldown;
      const hidden = cd <= 0.05;
      if (c.warCryHidden !== hidden) {
        c.warCryHidden = hidden;
        this.dom.warCryCd.classList.toggle('hidden', hidden);
      }
      if (!hidden) {
        const str = Math.ceil(cd).toString();
        if (c.warCryStr !== str) {
          c.warCryStr = str;
          this.dom.warCryCd.textContent = str;
        }
      }
    }
    const ultNum = Math.floor(this.player.ultCharge || 0);
    if (this.dom.ultPct && c.ultNum !== ultNum) {
      c.ultNum = ultNum;
      this.dom.ultPct.textContent = `${ultNum}%`;
    }

    // 3 Weapon Slot Cards Sublabels
    const slot1Str = `LV.${this.player.weaponTier} 4-HIT`;
    if (this.dom.slot1Ammo && c.slot1Str !== slot1Str) {
      c.slot1Str = slot1Str;
      this.dom.slot1Ammo.textContent = slot1Str;
    }
    const slot2Str = this.player.axeState === 'held' ? `LV.${this.player.weaponTier} AXE` : 'RECALL';
    if (this.dom.slot2Sub && c.slot2Str !== slot2Str) {
      c.slot2Str = slot2Str;
      this.dom.slot2Sub.textContent = slot2Str;
    }
    const slot3Str = `LV.${this.player.weaponTier} DUAL`;
    if (this.dom.slot3Sub && c.slot3Str !== slot3Str) {
      c.slot3Str = slot3Str;
      this.dom.slot3Sub.textContent = slot3Str;
    }

    // Active Boss Bar (Void King or Region Boss / Mini-Boss)
    const boss = this.enemies.getActiveBoss();
    const bossVis = Boolean(boss && boss.isAlive());
    if (c.bossVis !== bossVis) {
      c.bossVis = bossVis;
      this.dom.bossHud?.classList.toggle('hidden', !bossVis);
    }
    if (bossVis) {
      if (this.dom.bossName && c.bossName !== boss.name) {
        c.bossName = boss.name;
        this.dom.bossName.textContent = boss.name;
      }
      const bossPct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 1000) / 10);
      if (this.dom.bossHpFill && c.bossPct !== bossPct) {
        c.bossPct = bossPct;
        this.dom.bossHpFill.style.width = `${bossPct}%`;
      }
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
    if (this.mode === 'royale') {
      const zx = half + this.world.zoneCenter.x * scale;
      const zy = half + this.world.zoneCenter.z * scale;
      ctx.beginPath();
      ctx.arc(zx, zy, this.world.zoneRadius * scale, 0, Math.PI * 2);
      ctx.strokeStyle = '#38d9ff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Magma Barrels & Runic Totems
    for (const p of this.world.getPropBlips()) {
      const x = half + p.x * scale;
      const y = half + p.z * scale;
      if (p.kind === 'barrel') {
        ctx.fillStyle = '#ff4422';
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      } else if (p.kind === 'totem') {
        ctx.fillStyle = `#${p.color.toString(16).padStart(6, '0')}`;
        ctx.beginPath();
        ctx.arc(x, y, 3.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'pad') {
        ctx.fillStyle = '#28f5ff';
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Loot Crates & Mythic Air-Drops
    const lootBlips = this.loot.getRadarBlips();
    for (const l of lootBlips) {
      const lx = half + l.x * scale;
      const ly = half + l.z * scale;
      if (l.type === 'airdrop') {
        ctx.fillStyle = '#ffe54a';
        ctx.beginPath();
        ctx.arc(lx, ly, 4.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (l.type === 'mega_chest') {
        ctx.fillStyle = '#ffd24a';
        ctx.strokeStyle = '#ff3b66';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(lx, ly, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (l.type === 'super_storm' || l.type === 'super_solar') {
        ctx.fillStyle = l.type === 'super_storm' ? '#56f0ff' : '#ff6b22';
        ctx.fillRect(lx - 2.4, ly - 2.4, 4.8, 4.8);
      } else if (l.type && l.type.startsWith('gem_')) {
        ctx.fillStyle = l.type === 'gem_frost' ? '#3ee8ff' : l.type === 'gem_lightning' ? '#a882ff' : '#ff3658';
        ctx.fillRect(lx - 2.0, ly - 2.0, 4, 4);
      } else {
        ctx.fillStyle = l.type === 'medkit' || l.type === 'heal_orb' ? '#49f28a' : l.type === 'upgrade' ? '#ff9933' : '#ffe066';
        ctx.fillRect(lx - 1.5, ly - 1.5, 3, 3);
      }
    }

    // Active Shadow Panther Companion
    if (this.player.companion) {
      const cx = half + this.player.companion.root.position.x * scale;
      const cy = half + this.player.companion.root.position.z * scale;
      ctx.fillStyle = '#28f5ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
      ctx.fill();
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
      } else if (e.kind === 'bounty') {
        const pulse = 4.2 + Math.sin(this.elapsed * 8) * 1.1;
        ctx.fillStyle = '#ff2e4c';
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ex, ey, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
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
