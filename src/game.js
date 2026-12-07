import * as THREE from 'three';
import { buildEnvironment, ARENA_RADIUS } from './environment.js';
import { VFXManager } from './vfx.js';
import { Player, HERO_SKINS, AXE_CATALOG, AXE_ORDER, AXE_LEVEL_COSTS, ELEMENTAL_MAGICS, MAGIC_ORDER } from './player.js';
import { EnemyManager } from './enemies.js';
import { SoundEngine } from './audio.js';
import { ControlsManager } from './controls.js';
import { PickupManager } from './pickups.js';
import { SpectralCompanion } from './companion.js';
import { OpenWorldManager, REGIONS, REGION_ORDER, OPEN_WORLD_RADIUS } from './world.js';
import { ENDING_SCENES } from './voidking.js';

const RPG_SAVE_KEY = 'the-last-guardian-save-v1';

const ACHIEVEMENTS = [
  { id: 'first_titan', icon: '👑', title: 'First Titan Slain', desc: 'Defeat the Ignis Frost Titan' },
  { id: 'parry_master', icon: '🛡', title: 'Parry Master', desc: 'Land 10 career Golden Parries' },
  { id: 'max_axe', icon: '⚒', title: 'Master Blacksmith', desc: 'Upgrade your Axe to Level 5' },
  { id: 'godlike_combo', icon: '🔥', title: 'GODLIKE Combo', desc: 'Reach a 28+ hit GODLIKE streak' },
  { id: 'boss_rush_champ', icon: '⚔', title: 'Boss Rush Champion', desc: 'Conquer all 3 bosses in Boss Rush' },
  { id: 'arsenal_collector', icon: '🪓', title: 'Mythic Arsenal', desc: 'Unlock all 4 Legendary Axes' }
];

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

const DIFFICULTIES = {
  mortal: { hp: 0.8, dmg: 0.7, parryWindow: 0.32, scoreMult: 0.85, label: 'MORTAL' },
  warrior: { hp: 1.0, dmg: 1.0, parryWindow: 0.25, scoreMult: 1.0, label: 'WARRIOR' },
  god: { hp: 1.32, dmg: 1.35, parryWindow: 0.2, scoreMult: 1.4, label: 'GOD OF WAR' }
};

const BOSS_RUSH_ORDER = ['executioner', 'valkyrie', 'titan'];
const RECORDS_KEY = 'god-of-ash-records-v1';

function getStyleRankInfo(hits) {
  if (hits >= 28) return { rank: 'GODLIKE', title: 'GOD OF WAR', cls: 'rank-godlike', bonus: 14 };
  if (hits >= 20) return { rank: 'S', title: 'MYTHIC', cls: 'rank-s', bonus: 9 };
  if (hits >= 14) return { rank: 'A', title: 'RELENTLESS', cls: 'rank-a', bonus: 6 };
  if (hits >= 9) return { rank: 'B', title: 'BRUTAL', cls: 'rank-b', bonus: 4 };
  if (hits >= 5) return { rank: 'C', title: 'FIERCE', cls: 'rank-c', bonus: 2 };
  return { rank: 'D', title: 'SAVAGE', cls: 'rank-d', bonus: 0 };
}

export class Game {
  constructor(dom) {
    this.dom = dom;
    this.audio = new SoundEngine();

    // Persistent records & Open-World RPG save
    this.records = this._loadRecords();
    this.rpgSave = this._loadRpgSave();
    this.difficulty = DIFFICULTIES[this.records.difficulty] ? this.records.difficulty : 'warrior';
    this.fightMode = 'rpg'; // 'rpg' | 'campaign' | 'bossrush' | 'endless' | 'training'
    this.hapticsEnabled = this.records.haptics !== false;
    this.dummyAttackOn = false;
    this.drawerTab = 'map';
    this._drawerReturnMode = 'playing';
    this._nearbyInteractable = null;
    this.cutsceneState = { active: false, index: 0, timer: 0, voidKing: null };

    // Renderer configured for crisp high-FPS across integrated laptops & mobile browsers
    const isMobileLike = window.innerWidth <= 900 || ('ontouchstart' in window && navigator.maxTouchPoints > 0);

    // GFX preset: saved preference, else default mobile viewports to smooth GFX: FAST
    let savedGfx = null;
    try {
      savedGfx = window.localStorage.getItem('ember-peak-gfx');
    } catch {
      savedGfx = null;
    }
    this.quality = savedGfx === 'fast' || savedGfx === 'high' ? savedGfx : isMobileLike ? 'fast' : 'high';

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
    this.world = new OpenWorldManager(this.scene);
    this.vfx = new VFXManager(this.scene, dom.worldOverlay);
    this.player = new Player(this.scene, this.vfx, this.audio);
    this.player.setSkin(this.records.equippedSkin || 'spartan');
    this.player.setAxeLoadout(this.records.equippedAxe || 'leviathan', this.records.axeLevel || 1);
    this.player.skillBonuses = { ...this.rpgSave.skills };
    this.player.activeMagicId = this.rpgSave.activeMagic || null;

    this.companion = new SpectralCompanion(this.scene, this.vfx, this.audio);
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
    this.comboMaxTime = 3.6;
    this.comboTimer = 0;
    this.waveBestCombo = 0;
    this.runBestCombo = 0;
    this.runTime = 0;
    this.endlessMode = false;
    this.bossVictoryPending = false;
    this.victorySlowMoTimer = 0;
    this.killCamTimer = 0;
    this._comboKillCamFired = false;
    this._forgeReturnMode = 'menu';
    this._achToastTimer = null;
    this.radarCtx = dom.radarCanvas ? dom.radarCanvas.getContext('2d') : null;
    this.portraitDistExtra = 0;
    this.portraitShoulderScale = 1.0;

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => {
      this._onResize();
      setTimeout(() => this._onResize(), 120);
    });
    this._onResize();
    this._syncRecordsUI();
    this._syncContinueButton();

    // Position camera nicely on title backdrop
    this._updateCamera(0.016, true);
  }

  _loadRpgSave() {
    const def = {
      hasStarted: false,
      regionId: 'forest',
      level: 1,
      xp: 0,
      skillPoints: 0,
      skills: { mastery: 0, magic: 0, vitality: 0 },
      ore: 0,
      essence: 0,
      cores: { nature: false, fire: false, ice: false, water: false, shadow: false },
      quests: {},
      openedChests: {},
      worldRestored: false,
      ngPlus: 0,
      activeMagic: null
    };
    try {
      const raw = window.localStorage.getItem(RPG_SAVE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        ...def,
        ...p,
        skills: { ...def.skills, ...(p.skills || {}) },
        cores: { ...def.cores, ...(p.cores || {}) },
        quests: p.quests && typeof p.quests === 'object' ? p.quests : {},
        openedChests: p.openedChests && typeof p.openedChests === 'object' ? p.openedChests : {}
      };
    } catch {
      return def;
    }
  }

  _saveRpgSave() {
    try {
      window.localStorage.setItem(RPG_SAVE_KEY, JSON.stringify(this.rpgSave));
    } catch {
      // ignore storage errors
    }
    this._syncContinueButton();
  }

  _getCollectedCoreCount() {
    return Object.values(this.rpgSave.cores || {}).filter(Boolean).length;
  }

  _syncContinueButton() {
    if (this.dom.continueBtn) {
      this.dom.continueBtn.classList.toggle('hidden', !this.rpgSave.hasStarted);
      const cores = this._getCollectedCoreCount();
      const reg = REGIONS[this.rpgSave.regionId]?.name || 'Whispering Forest';
      this.dom.continueBtn.textContent = `CONTINUE JOURNEY (LV.${this.rpgSave.level} · ${cores}/5 CORES · ${reg.toUpperCase()})`;
    }
  }

  getUnlockedMagics() {
    if (this.fightMode === 'training' || this.fightMode === 'endless') {
      return [...MAGIC_ORDER];
    }
    return MAGIC_ORDER.filter((m) => Boolean(this.rpgSave.cores?.[m]));
  }

  gainXp(amount) {
    if (this.fightMode === 'training') return;
    this.rpgSave.xp = (this.rpgSave.xp || 0) + amount;
    let needed = 100 + (this.rpgSave.level - 1) * 65;
    let leveled = false;
    while (this.rpgSave.xp >= needed) {
      this.rpgSave.xp -= needed;
      this.rpgSave.level++;
      this.rpgSave.skillPoints++;
      needed = 100 + (this.rpgSave.level - 1) * 65;
      leveled = true;
    }
    if (leveled) {
      this.player.hp = this.player.maxHp;
      this.audio.playAchievement();
      this.vfx.spawnRing(this.player.position, { color: 0xffe066, startScale: 0.5, endScale: 5.2, duration: 0.5 });
      this.vfx.spawnCallout(
        this.player.position.clone().add(new THREE.Vector3(0, 2.7, 0)),
        `LEVEL UP! LV.${this.rpgSave.level} (+1 SKILL PT)`,
        'callout-crit',
        1.3
      );
    }
    this._saveRpgSave();
  }

  buySkill(branch) {
    if (!['mastery', 'magic', 'vitality'].includes(branch)) return false;
    if ((this.rpgSave.skillPoints || 0) <= 0) return false;
    if ((this.rpgSave.skills[branch] || 0) >= 5) return false;
    this.rpgSave.skillPoints--;
    this.rpgSave.skills[branch]++;
    this.player.skillBonuses = { ...this.rpgSave.skills };
    if (branch === 'vitality') {
      this.player.maxHp += 20;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
    }
    if (branch === 'magic') {
      this.player.runicMaxCooldown = 10.0 * Math.pow(0.8, this.player.upgrades.runic) * Math.pow(0.9, this.rpgSave.skills.magic);
    }
    this.audio.playUpgrade();
    this._saveRpgSave();
    this._renderRpgDrawer();
    this._syncHud();
    return true;
  }

  selectElementalMagic(magicId) {
    const unlocked = this.getUnlockedMagics();
    if (magicId && !unlocked.includes(magicId)) return false;
    this.rpgSave.activeMagic = magicId;
    this.player.activeMagicId = magicId;
    this._saveRpgSave();
    this._renderRpgDrawer();
    this._syncHud();
    return true;
  }

  _cycleElementalMagic() {
    const unlocked = this.getUnlockedMagics();
    if (!unlocked.length) {
      this.vfx.spawnCallout(this.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'CLAIM DIVINE CORES FOR MAGIC!', 'callout-blocked', 1.0);
      return;
    }
    const idx = unlocked.indexOf(this.player.activeMagicId);
    const next = unlocked[(idx + 1) % unlocked.length];
    this.selectElementalMagic(next);
    const def = ELEMENTAL_MAGICS[next];
    this.vfx.spawnCallout(this.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), `${def.icon} ${def.name.toUpperCase()}`, 'callout-interrupt', 0.9);
  }

  _castElementalMagic(cameraYaw) {
    const p = this.player;
    const mId = p.activeMagicId;
    if (!mId || !ELEMENTAL_MAGICS[mId] || !this.getUnlockedMagics().includes(mId)) {
      return p.triggerRunicSlam(cameraYaw);
    }
    if (!p.isAlive() || p.state === 'dodge' || p.runicCooldown > 0 || p.isExecuting()) return false;

    const def = ELEMENTAL_MAGICS[mId];
    p.runicCooldown = p.runicMaxCooldown * Math.pow(0.9, this.rpgSave.skills.magic || 0);
    p.invulnTimer = Math.max(p.invulnTimer, 0.32);
    const mDmg = Math.round(52 * p.magicMult * (p.rageActive ? 1.4 : 1));

    this.audio.playRunicSlam();
    this.vfx.spawnRing(p.position, { color: def.colorHex, startScale: 0.6, endScale: 6.8, duration: 0.48 });
    this.vfx.spawnBurst(p.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 24, def.particle, 9.5);
    this.vfx.spawnCallout(p.position.clone().add(new THREE.Vector3(0, 2.5, 0)), `${def.icon} ${def.name.toUpperCase()}!`, 'callout-crit', 0.95);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
    this.vibrate([24]);

    if (mId === 'nature') {
      // Healing Vine Aura (+28 HP) + Root-Bind AoE
      p.hp = Math.min(p.maxHp, p.hp + Math.round(28 * p.magicMult));
      this.audio.playHealOrb();
      for (const e of this.enemies.enemies) {
        if (!e.isAlive() || e.position.distanceTo(p.position) > 7.5) continue;
        e.applyChill?.(4.5);
        const res = e.takeHit({ attackerPos: p.position, damage: Math.round(mDmg * 0.75), stagger: 42, breaksGuard: true, knockback: 0.5, isHeavy: true, isRunic: true, audio: this.audio });
        if (res.outcome === 'killed') this._onEnemyKilled(e);
      }
    } else if (mId === 'fire') {
      // Blazing Flame Wave + Heavy Burn DoT
      for (const e of this.enemies.enemies) {
        if (!e.isAlive() || e.position.distanceTo(p.position) > 9.5) continue;
        e.applyBurn?.(4.5, Math.round(16 * p.magicMult));
        const res = e.takeHit({ attackerPos: p.position, damage: Math.round(mDmg * 1.15), stagger: 38, breaksGuard: true, knockback: 3.5, isHeavy: true, isRunic: true, audio: this.audio });
        if (res.outcome === 'killed') this._onEnemyKilled(e);
      }
    } else if (mId === 'ice') {
      // Frost Nova Blast freezing enemies solid!
      for (const e of this.enemies.enemies) {
        if (!e.isAlive() || e.position.distanceTo(p.position) > 8.5) continue;
        e.applyChill?.(5.8);
        const res = e.takeHit({ attackerPos: p.position, damage: mDmg, stagger: 54, breaksGuard: true, knockback: 2.2, isHeavy: true, isRunic: true, audio: this.audio });
        if (res.outcome === 'killed') this._onEnemyKilled(e);
      }
    } else if (mId === 'water') {
      // Tidal Surge Knockback + Cleanse + Heal
      p.hp = Math.min(p.maxHp, p.hp + 12);
      for (const e of this.enemies.enemies) {
        if (!e.isAlive() || e.position.distanceTo(p.position) > 10.0) continue;
        const res = e.takeHit({ attackerPos: p.position, damage: Math.round(mDmg * 0.9), stagger: 48, breaksGuard: true, knockback: 9.0, isHeavy: true, isRunic: true, audio: this.audio });
        if (res.outcome === 'killed') this._onEnemyKilled(e);
      }
    } else if (mId === 'shadow') {
      // Void Blink-Strike behind nearest enemy + dark burst!
      const nearest = this._findNearestEnemy(18);
      if (nearest) {
        const dx = nearest.position.x - p.position.x;
        const dz = nearest.position.z - p.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        p.position.set(nearest.position.x - (dx / dist) * 1.9, 0, nearest.position.z - (dz / dist) * 1.9);
        p.yaw = Math.atan2(-dx, -dz);
        this.vfx.spawnBurst(nearest.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 24, 'amethyst', 9);
        const res = nearest.takeHit({ attackerPos: p.position, damage: Math.round(mDmg * 1.45), stagger: 62, breaksGuard: true, knockback: 1.5, isHeavy: true, isRunic: true, audio: this.audio });
        if (res.outcome === 'killed') this._onEnemyKilled(nearest);
      }
    }
    return true;
  }

  startOpenWorld(isContinue = false) {
    this.fightMode = 'rpg';
    if (!isContinue) {
      this.rpgSave = {
        hasStarted: true,
        regionId: 'forest',
        level: 1,
        xp: 0,
        skillPoints: 0,
        skills: { mastery: 0, magic: 0, vitality: 0 },
        ore: 0,
        essence: 0,
        cores: { nature: false, fire: false, ice: false, water: false, shadow: false },
        quests: {},
        openedChests: {},
        worldRestored: false,
        ngPlus: 0,
        activeMagic: null
      };
    } else {
      this.rpgSave.hasStarted = true;
    }
    this._saveRpgSave();
    this.startNewRun(null);
  }

  startNewGamePlus() {
    this.rpgSave.ngPlus = (this.rpgSave.ngPlus || 0) + 1;
    this.rpgSave.regionId = 'forest';
    this.rpgSave.cores = { nature: false, fire: false, ice: false, water: false, shadow: false };
    this.rpgSave.quests = {};
    this.rpgSave.openedChests = {};
    this.rpgSave.worldRestored = false;
    this._saveRpgSave();
    this.dom.endingBlackScreen?.classList.add('hidden');
    this.dom.cutsceneOverlay?.classList.add('hidden');
    this.fightMode = 'rpg';
    this.startNewRun(null);
    this._showBanner(`NEW GAME+ ${this.rpgSave.ngPlus}`, 'ALL GEAR RETAINED · STRONGER FOES AWAIT');
  }

  continueFreeRoam() {
    this.dom.endingBlackScreen?.classList.add('hidden');
    this.dom.cutsceneOverlay?.classList.add('hidden');
    this.rpgSave.worldRestored = true;
    this.rpgSave.regionId = 'forest';
    this._saveRpgSave();
    this.fightMode = 'rpg';
    this.startNewRun(null);
    this._showBanner('FREE ROAM · WORLD RESTORED', 'BLUE SKIES & PEACE ACROSS ALL FIVE REALMS');
  }

  travelToRegion(regionId) {
    if (regionId === 'endless_realm' && this._getCollectedCoreCount() < 5) return false;
    if (!REGIONS[regionId]) return false;

    this.rpgSave.regionId = regionId;
    this._saveRpgSave();
    this.closeRpgDrawer();

    this.enemies.clearAll();
    this.pickups.clear();
    this.env.resetUrns();
    this.player.position.set(0, 0, 14);
    this.player.yaw = 0;

    const def = REGIONS[regionId];
    const corr = this._getCollectedCoreCount();
    this.world.setEnabled(true);
    this.world.setCorruption(corr, this.rpgSave.worldRestored);
    this.world.loadRegion(regionId, this.rpgSave);

    const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior;
    if (regionId === 'endless_realm') {
      this.enemies.spawnVoidKing(this.player.position, diff, this.rpgSave.ngPlus || 0);
      this._showBanner('THE ENDLESS REALM', 'FINAL MISSION: DEFEAT THE VOID KING');
    } else if (!this.rpgSave.worldRestored) {
      this.enemies.spawnRegionPatrol(def, corr, this.player.position, diff, this.rpgSave.ngPlus || 0);
      this._showBanner(def.name.toUpperCase(), `${def.coreName.toUpperCase()} · CORRUPTION ${corr}/5`);
    } else {
      this._showBanner(def.name.toUpperCase(), 'PEACE RESTORED · FREE ROAM');
    }
    this.audio.playWaveBanner();
    this._syncHud();
    return true;
  }

  _tryInteract() {
    if (this.fightMode !== 'rpg' || !this._nearbyInteractable) return false;
    const item = this._nearbyInteractable;
    if (item.type === 'npc') {
      const npc = item.data;
      const q = this.rpgSave.quests[npc.questId] || { accepted: false, progress: 0, completed: false };
      if (!q.accepted) {
        q.accepted = true;
        this.rpgSave.quests[npc.questId] = q;
        this._saveRpgSave();
        this.audio.playWaveBanner();
        this._showBanner(`${npc.name.toUpperCase()} · SIDE QUEST`, `${npc.questTitle}: ${npc.questDesc}`);
      } else if (!q.completed && q.progress >= npc.questGoal) {
        q.completed = true;
        this.rpgSave.quests[npc.questId] = q;
        this.rpgSave.ore += npc.rewardOre;
        this.records.bankEmbers = (this.records.bankEmbers || 0) + npc.rewardShards;
        this.embers += npc.rewardShards;
        this.gainXp(npc.rewardXp);
        this._saveRecords();
        this._saveRpgSave();
        this.audio.playAchievement();
        this._showBanner('QUEST COMPLETE!', `+${npc.rewardXp} XP · +${npc.rewardShards} EMBERS · +${npc.rewardOre} ORE`);
      } else {
        this._showBanner(npc.name.toUpperCase(), npc.greeting);
      }
      return true;
    }

    if (item.type === 'chest') {
      item.mesh.visible = false;
      this.rpgSave.openedChests[item.data.regionId] = true;
      this.rpgSave.ore += 3;
      this.rpgSave.essence += 2;
      this.records.bankEmbers = (this.records.bankEmbers || 0) + 25;
      this.embers += 25;
      this.gainXp(80);
      this._saveRecords();
      this._saveRpgSave();
      this.audio.playUpgrade();
      this.vfx.spawnBurst(item.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 22, 'gold', 8);
      this._showBanner('TREASURE CHEST OPENED!', '+25 EMBERS · +3 ORE · +2 ESSENCE · +80 XP');
      return true;
    }

    if (item.type === 'boss_beacon') {
      if (this.enemies.getActiveBoss()) return false;
      const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior;
      const corr = this._getCollectedCoreCount();
      this.enemies.spawnNamedBoss(item.data.bossName, item.data.variant, 3 + corr, this.player.position, diff, item.data.coreId, false);
      this.audio.playWaveBanner();
      this._showBanner(item.data.bossName, 'REGION GUARDIAN AWAKENS!');
      return true;
    }

    if (item.type === 'secret_altar') {
      if (this.enemies.getActiveBoss()) return false;
      const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior;
      const corr = this._getCollectedCoreCount();
      this.enemies.spawnNamedBoss(`CORRUPTED ${item.data.miniBossName}`, 'executioner', 4 + corr, this.player.position, diff, null, true);
      this.audio.playBossRedWarning();
      this._showBanner(`SECRET BOSS: CORRUPTED ${item.data.miniBossName}`, 'VOID CORRUPTION SURGES!');
      return true;
    }
    return false;
  }

  openRpgDrawer(tab = 'map') {
    if (this.mode === 'drawer') {
      this.drawerTab = tab;
      this._renderRpgDrawer();
      return;
    }
    this._drawerReturnMode = this.mode;
    this.mode = 'drawer';
    this.drawerTab = tab;
    this.controls.setGameplayActive(false);
    this.audio.setBossDrums(false);
    this.dom.pauseScreen.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this._renderRpgDrawer();
    this.dom.rpgDrawer?.classList.remove('hidden');
  }

  closeRpgDrawer() {
    if (this.mode !== 'drawer') return;
    this.dom.rpgDrawer?.classList.add('hidden');
    const prev = this._drawerReturnMode || 'playing';
    this.mode = prev;
    if (prev === 'playing') {
      this.dom.reticle.classList.remove('hidden');
      this.controls.setGameplayActive(true);
      this.controls.requestPointerLockIfDesktop();
      this.lastTime = performance.now();
    } else if (prev === 'menu') {
      this.dom.startScreen.classList.remove('hidden');
    }
    this._syncHud();
  }

  _renderRpgDrawer() {
    const tab = this.drawerTab || 'map';
    if (this.dom.drawerTabs) {
      for (const [k, btn] of Object.entries(this.dom.drawerTabs)) {
        btn?.classList.toggle('active', k === tab);
      }
    }
    const body = this.dom.rpgDrawerBody;
    if (!body) return;
    const coresCount = this._getCollectedCoreCount();
    if (this.dom.drawerSubtitle) {
      this.dom.drawerSubtitle.textContent = `LV.${this.rpgSave.level} · ${coresCount}/5 CORES · ✦${this.records.bankEmbers || 0} · ⛏${this.rpgSave.ore || 0} ORE · ✧${this.rpgSave.essence || 0} ESSENCE`;
    }

    if (tab === 'map') {
      let html = '<div class="drawer-list">';
      for (const rId of REGION_ORDER) {
        const r = REGIONS[rId];
        const claimed = Boolean(this.rpgSave.cores[r.coreId]);
        const here = this.fightMode === 'rpg' && this.rpgSave.regionId === rId;
        html += `
          <button class="drawer-card ${here ? 'active' : ''}" data-travel="${rId}" type="button">
            <div class="drawer-card-top">
              <strong>${r.name}</strong>
              <span class="drawer-pill ${claimed ? 'done' : ''}">${claimed ? '✓ ' + r.coreName : r.coreName}</span>
            </div>
            <div class="drawer-card-sub">Boss: ${r.mainBossName} · Mini-Boss: ${r.miniBossName}</div>
          </button>`;
      }
      const unlockedVoid = coresCount >= 5;
      html += `
        <button class="drawer-card void-card ${unlockedVoid ? '' : 'locked'}" data-travel="endless_realm" ${unlockedVoid ? '' : 'disabled'} type="button">
          <div class="drawer-card-top">
            <strong>🌌 The Endless Realm (Final Mission)</strong>
            <span class="drawer-pill">${unlockedVoid ? 'PORTAL OPEN!' : `LOCKED (${coresCount}/5 CORES)`}</span>
          </div>
          <div class="drawer-card-sub">Confront The Void King in a 3-Phase cosmic battle.</div>
        </button></div>`;
      body.innerHTML = html;
      body.querySelectorAll('[data-travel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.fightMode !== 'rpg') {
            this.fightMode = 'rpg';
            this.rpgSave.hasStarted = true;
            this.rpgSave.regionId = btn.dataset.travel;
            this._saveRpgSave();
            this.closeRpgDrawer();
            this.startNewRun(null);
          } else {
            this.travelToRegion(btn.dataset.travel);
          }
        });
      });
    } else if (tab === 'skills') {
      const xpNeeded = 100 + (this.rpgSave.level - 1) * 65;
      const sp = this.rpgSave.skillPoints || 0;
      const branches = [
        { id: 'mastery', name: '⚔️ Blade & Axe Mastery', desc: '+12% Weapon Damage per rank' },
        { id: 'magic', name: '✨ Elemental Magic', desc: '+18% Magic Power & -10% Cooldown per rank' },
        { id: 'vitality', name: '🛡 Guardian Vitality', desc: '+20 Max HP & +12% Rage Gain per rank' }
      ];
      let html = `<div class="drawer-xp-box"><strong>GUARDIAN LEVEL ${this.rpgSave.level}</strong> · XP ${this.rpgSave.xp}/${xpNeeded} · <span style="color:#ffd97d">SKILL POINTS: ${sp}</span></div><div class="drawer-list">`;
      for (const b of branches) {
        const rk = this.rpgSave.skills[b.id] || 0;
        html += `
          <button class="drawer-card" data-skill="${b.id}" ${sp <= 0 || rk >= 5 ? 'disabled' : ''} type="button">
            <div class="drawer-card-top">
              <strong>${b.name}</strong>
              <span class="drawer-pill">RANK ${rk}/5</span>
            </div>
            <div class="drawer-card-sub">${b.desc}</div>
          </button>`;
      }
      html += '</div><div class="forge-sec-title" style="margin-top:10px;">5 ELEMENTAL MAGICS (CAST WITH 1 / RUNIC · CYCLE WITH 5 / B)</div><div class="drawer-list">';
      const unlockedMagics = this.getUnlockedMagics();
      for (const mId of MAGIC_ORDER) {
        const m = ELEMENTAL_MAGICS[mId];
        const unlocked = unlockedMagics.includes(mId);
        const eq = this.player.activeMagicId === mId;
        html += `
          <button class="drawer-card ${eq ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-magic="${mId}" ${unlocked ? '' : 'disabled'} type="button">
            <div class="drawer-card-top">
              <strong>${m.icon} ${m.name}</strong>
              <span class="drawer-pill">${eq ? 'EQUIPPED' : unlocked ? 'EQUIP' : 'LOCKED'}</span>
            </div>
            <div class="drawer-card-sub">${m.desc}</div>
          </button>`;
      }
      html += '</div>';
      body.innerHTML = html;
      body.querySelectorAll('[data-skill]').forEach((btn) => btn.addEventListener('click', () => this.buySkill(btn.dataset.skill)));
      body.querySelectorAll('[data-magic]').forEach((btn) => btn.addEventListener('click', () => this.selectElementalMagic(btn.dataset.magic)));
    } else if (tab === 'quests') {
      const mainObj =
        this.rpgSave.worldRestored
          ? 'The Void has been erased. Enjoy Free Roam or begin New Game+!'
          : coresCount >= 5
            ? 'All 5 Divine Cores united! Travel to The Endless Realm via the World Map to defeat The Void King.'
            : `Claim the 5 Divine Cores across the 5 Regions (${coresCount}/5 collected). World Corruption scales with each Core!`;
      let html = `<div class="drawer-xp-box"><strong>MAIN STORY: THE LAST GUARDIAN</strong><div style="margin-top:4px;color:#cdd7e8">${mainObj}</div></div><div class="drawer-list">`;
      for (const rId of REGION_ORDER) {
        const npc = REGIONS[rId].npc;
        const q = this.rpgSave.quests[npc.questId] || { accepted: false, progress: 0, completed: false };
        const status = q.completed ? '✓ COMPLETED' : q.accepted ? `${Math.min(q.progress, npc.questGoal)}/${npc.questGoal}` : 'TALK TO ' + npc.name.toUpperCase();
        html += `
          <div class="drawer-card ${q.completed ? 'active' : ''}">
            <div class="drawer-card-top">
              <strong>${npc.questTitle} (${REGIONS[rId].name})</strong>
              <span class="drawer-pill">${status}</span>
            </div>
            <div class="drawer-card-sub">${npc.questDesc} · Reward: ${npc.rewardXp} XP, ${npc.rewardShards} Embers, ${npc.rewardOre} Ore</div>
          </div>`;
      }
      html += '</div>';
      body.innerHTML = html;
    }
  }

  _startEndingCutscene(voidKing) {
    this.mode = 'cutscene';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.dom.hud.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.cutsceneState = { active: true, index: 0, timer: 0, voidKing };
    this.dom.cutsceneOverlay?.classList.remove('hidden');
    this.dom.cutsceneMirrorStage?.classList.add('hidden');
    this.dom.cutsceneMirrorStage?.classList.remove('smirk');
    this.dom.endingBlackScreen?.classList.add('hidden');
    this._applyCutsceneStep(0);
  }

  _applyCutsceneStep(idx) {
    const step = ENDING_SCENES[idx];
    if (!step) return;
    this.cutsceneState.index = idx;
    this.cutsceneState.timer = 0;

    if (this.dom.cutsceneSpeaker) this.dom.cutsceneSpeaker.textContent = step.speaker || '';
    if (this.dom.cutsceneText) this.dom.cutsceneText.textContent = step.text || '';

    if (step.action === 'shatter_mask') {
      this.cutsceneState.voidKing?.shatterMask?.();
      this.audio.playGuardBreak();
    } else if (step.action === 'restore_world') {
      this.rpgSave.worldRestored = true;
      this._saveRpgSave();
      this.world.setCorruption(0, true);
      this.world.loadRegion('forest', this.rpgSave);
      this.enemies.clearAll();
      this.audio.playBossVictory();
      this.parryFlashTimer = 0.65;
      this.vfx.spawnRing(this.player.position, { color: 0xffe478, startScale: 0.8, endScale: 16, duration: 1.2 });
    } else if (step.action === 'mirror_calm') {
      this.dom.cutsceneMirrorStage?.classList.remove('hidden');
      this.dom.cutsceneMirrorStage?.classList.remove('smirk');
    } else if (step.action === 'mirror_smirk') {
      this.dom.cutsceneMirrorStage?.classList.remove('hidden');
      this.dom.cutsceneMirrorStage?.classList.add('smirk');
      this.audio.playExecutePrompt();
    } else if (step.action === 'cut_to_black') {
      this.cutsceneState.active = false;
      this.dom.cutsceneOverlay?.classList.add('hidden');
      this.dom.endingBlackScreen?.classList.remove('hidden');
    }
  }

  advanceCutscene() {
    if (this.mode !== 'cutscene') return;
    const next = this.cutsceneState.index + 1;
    if (next < ENDING_SCENES.length) {
      this._applyCutsceneStep(next);
    }
  }

  _loadRecords() {
    const fallback = {
      bestEndlessWave: 0,
      bestBossRushTime: null,
      highScore: 0,
      totalKills: 0,
      totalParries: 0,
      bankEmbers: 0,
      axeLevel: 1,
      equippedAxe: 'leviathan',
      unlockedAxes: ['leviathan'],
      equippedSkin: 'spartan',
      unlockedSkins: ['spartan'],
      achievements: {},
      difficulty: 'warrior',
      haptics: true
    };
    try {
      const raw = window.localStorage.getItem(RECORDS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        ...fallback,
        ...parsed,
        unlockedAxes: Array.isArray(parsed.unlockedAxes) && parsed.unlockedAxes.length ? parsed.unlockedAxes : ['leviathan'],
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length ? parsed.unlockedSkins : ['spartan'],
        achievements: parsed.achievements && typeof parsed.achievements === 'object' ? parsed.achievements : {}
      };
    } catch {
      return fallback;
    }
  }

  _saveRecords() {
    try {
      window.localStorage.setItem(RECORDS_KEY, JSON.stringify(this.records));
    } catch {
      // ignore private-mode quota errors
    }
    this._syncRecordsUI();
  }

  _syncRecordsUI() {
    if (this.dom.recEndless) {
      this.dom.recEndless.textContent = `WAVE ${this.records.bestEndlessWave || 0}`;
    }
    if (this.dom.recBossRush) {
      if (this.records.bestBossRushTime) {
        const s = Math.max(1, Math.round(this.records.bestBossRushTime));
        this.dom.recBossRush.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      } else {
        this.dom.recBossRush.textContent = '--:--';
      }
    }
    if (this.dom.recScore) {
      this.dom.recScore.textContent = String(this.records.highScore || 0);
    }
    if (this.dom.recKills) {
      this.dom.recKills.textContent = String(this.records.totalKills || 0);
    }
  }

  vibrate(pattern) {
    if (!this.hapticsEnabled) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // ignore unsupported browsers
    }
  }

  toggleHaptics() {
    this.hapticsEnabled = !this.hapticsEnabled;
    this.records.haptics = this.hapticsEnabled;
    this._saveRecords();
    if (this.hapticsEnabled) this.vibrate([16]);
    this.syncSettingsUI();
  }

  setDifficulty(diffKey) {
    if (!DIFFICULTIES[diffKey]) return;
    this.difficulty = diffKey;
    this.records.difficulty = diffKey;
    this._saveRecords();
    this.syncSettingsUI();
  }

  setFightMode(modeKey) {
    if (!['rpg', 'campaign', 'bossrush', 'endless', 'training'].includes(modeKey)) return;
    this.fightMode = modeKey;
    this.syncSettingsUI();
  }

  returnToMenu() {
    this.mode = 'menu';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.enemies.clearAll();
    this.vfx.clearOverlay();
    this.pickups.clear();
    this.dom.hud.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.pauseScreen.classList.add('hidden');
    this.dom.gameoverScreen.classList.add('hidden');
    this.dom.victoryScreen.classList.add('hidden');
    this.dom.shrineScreen.classList.add('hidden');
    this.dom.forgeScreen?.classList.add('hidden');
    this.dom.rearThreat?.classList.add('hidden');
    this.dom.startScreen.classList.remove('hidden');
    this._syncRecordsUI();
    this.syncSettingsUI();
  }

  // ---------------------------------------------------------------------------
  // Forge & Armory (Axe Lv.1-5, 4 Unlockable Axes, 3 Armor Skins, Achievements)
  // ---------------------------------------------------------------------------

  openForge() {
    if (this.mode === 'forge') return;
    this._forgeReturnMode = this.mode;
    this.mode = 'forge';
    this.controls.setGameplayActive(false);
    this.audio.setBossDrums(false);
    this.dom.startScreen.classList.add('hidden');
    this.dom.shrineScreen.classList.add('hidden');
    this.dom.pauseScreen.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this._renderForgeUI();
    this.dom.forgeScreen?.classList.remove('hidden');
  }

  closeForge() {
    if (this.mode !== 'forge') return;
    this.dom.forgeScreen?.classList.add('hidden');
    const prev = this._forgeReturnMode || 'menu';
    this.mode = prev;
    if (prev === 'menu') {
      this.dom.startScreen.classList.remove('hidden');
      this._syncRecordsUI();
    } else if (prev === 'shrine') {
      this._refreshShrine();
      this.dom.shrineScreen.classList.remove('hidden');
    } else if (prev === 'playing') {
      this.dom.reticle.classList.remove('hidden');
      this.controls.setGameplayActive(true);
      this.controls.requestPointerLockIfDesktop();
      this.lastTime = performance.now();
    } else if (prev === 'paused') {
      this.dom.pauseScreen.classList.remove('hidden');
    }
    this._syncHud();
  }

  _spendBankEmbers(cost) {
    if ((this.records.bankEmbers || 0) < cost) return false;
    this.records.bankEmbers -= cost;
    // Also deduct from current run embers up to available so Shrine & Forge stay harmonious
    this.embers = Math.max(0, Math.min(this.embers, this.records.bankEmbers));
    this._saveRecords();
    return true;
  }

  upgradeAxeLevel() {
    const lv = this.records.axeLevel || 1;
    if (lv >= 5) return false;
    const cost = AXE_LEVEL_COSTS[lv];
    if (!this._spendBankEmbers(cost)) return false;

    this.records.axeLevel = lv + 1;
    this.player.setAxeLoadout(this.records.equippedAxe, this.records.axeLevel);
    this.audio.playUpgrade();
    this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 22, 'gold', 7);
    if (this.records.axeLevel >= 5) {
      this._unlockAchievement('max_axe');
    }
    this._saveRecords();
    this._renderForgeUI();
    this._syncHud();
    return true;
  }

  selectOrBuyAxe(axeId) {
    const def = AXE_CATALOG[axeId];
    if (!def) return false;
    const unlocked = this.records.unlockedAxes.includes(axeId);
    if (!unlocked) {
      if (!this._spendBankEmbers(def.cost)) return false;
      this.records.unlockedAxes.push(axeId);
      this.audio.playUpgrade();
      if (this.records.unlockedAxes.length >= AXE_ORDER.length) {
        this._unlockAchievement('arsenal_collector');
      }
    } else {
      this.audio.playWeaponSwitch(false);
    }
    this.records.equippedAxe = axeId;
    this.player.setAxeLoadout(axeId, this.records.axeLevel || 1);
    this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 18, def.particleKind, 7);
    this._saveRecords();
    this._renderForgeUI();
    this._syncHud();
    return true;
  }

  selectOrBuySkin(skinId) {
    const def = HERO_SKINS[skinId];
    if (!def) return false;
    const unlocked = this.records.unlockedSkins.includes(skinId);
    if (!unlocked) {
      if (!this._spendBankEmbers(def.cost)) return false;
      this.records.unlockedSkins.push(skinId);
      this.audio.playUpgrade();
    } else {
      this.audio.playLockOn();
    }
    this.records.equippedSkin = skinId;
    this.player.setSkin(skinId);
    this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.35, 0)), 20, 'gold', 7);
    this._saveRecords();
    this._renderForgeUI();
    return true;
  }

  _cycleUnlockedAxe() {
    const unlocked = this.records.unlockedAxes || ['leviathan'];
    if (unlocked.length <= 1) {
      this.vfx.spawnCallout(
        this.player.position.clone().add(new THREE.Vector3(0, 2.35, 0)),
        'UNLOCK MORE AXES IN FORGE!',
        'callout-blocked',
        0.95
      );
      return;
    }
    if (this.player.weaponStance === 'blades') {
      this.player.toggleWeaponStance();
    }
    if (this.player.axeState !== 'held') {
      this.player.axeState = 'held';
      this.player.worldAxe.visible = false;
      this.player.recallLine.visible = false;
      this.player.embeddedEnemy = null;
    }
    const idx = unlocked.indexOf(this.records.equippedAxe);
    const nextId = unlocked[(idx + 1) % unlocked.length];
    this.records.equippedAxe = nextId;
    this.player.setAxeLoadout(nextId, this.records.axeLevel || 1);
    this._saveRecords();
    const def = AXE_CATALOG[nextId];
    this.audio.playWeaponSwitch(false);
    this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 16, def.particleKind, 7);
    this.vfx.spawnCallout(
      this.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      `${def.shortName} • LV.${this.player.axeLevel}`,
      'callout-interrupt',
      0.85
    );
  }

  _renderForgeUI() {
    const embers = this.records.bankEmbers || 0;
    const lv = this.records.axeLevel || 1;
    const eqAxe = AXE_CATALOG[this.records.equippedAxe] || AXE_CATALOG.leviathan;

    if (this.dom.forgeEmbers) this.dom.forgeEmbers.textContent = String(embers);
    if (this.dom.forgeEquippedAxe) {
      this.dom.forgeEquippedAxe.textContent = `${eqAxe.shortName} • LV.${lv}`;
    }

    if (this.dom.forgeAxeLvLabel) {
      this.dom.forgeAxeLvLabel.textContent = `AXE LEVEL ${lv} / 5`;
    }
    if (this.dom.forgeAxeLvStats) {
      const dmgPct = (lv - 1) * 18;
      const spdPct = (lv - 1) * 10;
      const stgPct = (lv - 1) * 14;
      this.dom.forgeAxeLvStats.textContent = `+${dmgPct}% DMG · +${spdPct}% THROW · +${stgPct}% STAGGER`;
    }
    const visualDescs = [
      'Next Upgrade (Lv.2): +18% Damage, +10% Throw Speed & Golden Collar Filigree',
      'Next Upgrade (Lv.3): +36% Damage, Wider Crescent Edge & Glowing Rune Channels',
      'Next Upgrade (Lv.4): +54% Damage, Gilded Crown Finial & Twin Rune Gems',
      'Next Upgrade (Lv.5): +72% Damage, Ascended Halo Ring & Intense Elemental Trails',
      'MAXIMUM MYTHIC LEVEL REACHED — Full Ascended Runic Halo & Power!'
    ];
    if (this.dom.forgeAxeLvVisual) {
      this.dom.forgeAxeLvVisual.textContent = visualDescs[Math.min(lv - 1, 4)];
    }
    if (this.dom.btnUpgradeAxeLevel) {
      if (lv >= 5) {
        this.dom.btnUpgradeAxeLevel.textContent = 'MAX LEVEL';
        this.dom.btnUpgradeAxeLevel.disabled = true;
      } else {
        const cost = AXE_LEVEL_COSTS[lv];
        this.dom.btnUpgradeAxeLevel.textContent = `UPGRADE ✦ ${cost}`;
        this.dom.btnUpgradeAxeLevel.disabled = embers < cost;
      }
    }

    // 4 Legendary Axes Grid
    if (this.dom.forgeAxeGrid) {
      this.dom.forgeAxeGrid.innerHTML = '';
      for (const id of AXE_ORDER) {
        const a = AXE_CATALOG[id];
        const unlocked = this.records.unlockedAxes.includes(id);
        const equipped = this.records.equippedAxe === id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `forge-item ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}`;
        const badge = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `UNLOCK ✦ ${a.cost}`;
        btn.innerHTML = `
          <div class="forge-item-top">
            <span class="forge-item-name">${a.name}</span>
            <span class="forge-item-badge">${badge}</span>
          </div>
          <div class="forge-item-desc">${a.desc}</div>
        `;
        btn.disabled = !unlocked && embers < a.cost;
        btn.addEventListener('click', () => this.selectOrBuyAxe(id));
        this.dom.forgeAxeGrid.appendChild(btn);
      }
    }

    // 3 Hero Armor Skins Grid
    if (this.dom.forgeSkinGrid) {
      this.dom.forgeSkinGrid.innerHTML = '';
      for (const s of Object.values(HERO_SKINS)) {
        const unlocked = this.records.unlockedSkins.includes(s.id);
        const equipped = this.records.equippedSkin === s.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `forge-item ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}`;
        const badge = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `UNLOCK ✦ ${s.cost}`;
        btn.innerHTML = `
          <div class="forge-item-top">
            <span class="forge-item-name">${s.name}</span>
            <span class="forge-item-badge">${badge}</span>
          </div>
          <div class="forge-item-desc">${s.desc}</div>
        `;
        btn.disabled = !unlocked && embers < s.cost;
        btn.addEventListener('click', () => this.selectOrBuySkin(s.id));
        this.dom.forgeSkinGrid.appendChild(btn);
      }
    }

    // Career Achievements Grid
    if (this.dom.forgeAchGrid) {
      this.dom.forgeAchGrid.innerHTML = '';
      let count = 0;
      for (const ach of ACHIEVEMENTS) {
        const done = Boolean(this.records.achievements?.[ach.id]);
        if (done) count++;
        const el = document.createElement('div');
        el.className = `ach-item ${done ? 'unlocked' : ''}`;
        el.innerHTML = `
          <span class="ach-item-icon">${done ? ach.icon : '🔒'}</span>
          <div class="ach-item-info">
            <strong>${ach.title}</strong>
            <span>${ach.desc}</span>
          </div>
        `;
        this.dom.forgeAchGrid.appendChild(el);
      }
      if (this.dom.forgeAchCount) {
        this.dom.forgeAchCount.textContent = `${count}/${ACHIEVEMENTS.length}`;
      }
    }
  }

  _unlockAchievement(id) {
    if (!this.records.achievements) this.records.achievements = {};
    if (this.records.achievements[id]) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    this.records.achievements[id] = true;
    this._saveRecords();
    this.audio.playAchievement();
    this.vibrate([20, 24, 34]);

    if (this.dom.achToast) {
      if (this.dom.achToastTitle) this.dom.achToastTitle.textContent = def.title.toUpperCase();
      if (this.dom.achToastDesc) this.dom.achToastDesc.textContent = def.desc;
      this.dom.achToast.classList.remove('hidden');
      clearTimeout(this._achToastTimer);
      this._achToastTimer = setTimeout(() => {
        this.dom.achToast?.classList.add('hidden');
      }, 3600);
    }
  }

  toggleDummyAttack() {
    this.dummyAttackOn = !this.dummyAttackOn;
    this.enemies.setDummyAttack(this.dummyAttackOn);
    if (this.dom.dummyAtkBtn) {
      this.dom.dummyAtkBtn.textContent = this.dummyAttackOn ? 'DUMMY ATK: ON' : 'DUMMY ATK: OFF';
      this.dom.dummyAtkBtn.classList.toggle('active', this.dummyAttackOn);
    }
    if (this.dom.pauseDummyAtkBtn) {
      this.dom.pauseDummyAtkBtn.textContent = this.dummyAttackOn ? 'Dummy Atk: ON' : 'Dummy Atk: OFF';
    }
  }

  fillTrainingResources() {
    if (!this.player.isAlive()) return;
    this.player.hp = this.player.maxHp;
    this.player.rage = this.player.maxRage;
    this.player.runicCooldown = 0;
    this.companion.cooldown = 0;
    this.env.resetUrns();
    this.audio.playHealOrb();
    this.vfx.spawnBurst(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, 'gold', 6);
    this._syncHud();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;

    if (aspect < 1) {
      // Portrait phone framing: widen FOV (66-72 deg) & pull camera slightly back so flanking foes stay visible
      this.baseFov = THREE.MathUtils.clamp(75 - aspect * 10, 66, 72);
      this.portraitDistExtra = THREE.MathUtils.clamp((1 - aspect) * 3.8, 1.1, 2.3);
      this.portraitShoulderScale = 0.6;
    } else {
      // Landscape cinematic over-the-shoulder framing (55-58 deg)
      this.baseFov = aspect > 1.85 ? 55 : 58;
      this.portraitDistExtra = 0;
      this.portraitShoulderScale = 1.0;
    }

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

    const diffConf = DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior;
    this.player.skillBonuses = { ...this.rpgSave.skills };
    this.player.arenaRadius = this.fightMode === 'rpg' ? OPEN_WORLD_RADIUS : ARENA_RADIUS;
    this.player.reset();
    this.player.setSkin(this.records.equippedSkin || 'spartan');
    this.player.setAxeLoadout(this.records.equippedAxe || 'leviathan', this.records.axeLevel || 1);
    this.player.activeMagicId = this.rpgSave.activeMagic || null;
    this.player.baseParryWindow = diffConf.parryWindow;
    this.companion.reset();
    this.env.resetUrns();
    this.world.setEnabled(this.fightMode === 'rpg');
    this.enemies.clearAll();
    this.vfx.clearOverlay();

    this.killCamTimer = 0;
    this._comboKillCamFired = false;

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
    this.waveBestCombo = 0;
    this.runBestCombo = 0;
    this.runTime = 0;
    this.endlessMode = this.fightMode === 'endless';
    this.bossVictoryPending = false;
    this.victorySlowMoTimer = 0;
    this.dummyAttackOn = false;
    if (this.dom.dummyAtkBtn) {
      this.dom.dummyAtkBtn.textContent = 'DUMMY ATK: OFF';
      this.dom.dummyAtkBtn.classList.remove('active');
    }

    this.mode = 'playing';
    this.controls.setGameplayActive(true);
    this.controls.requestPointerLockIfDesktop();

    this.dom.startScreen.classList.add('hidden');
    this.dom.pauseScreen.classList.add('hidden');
    this.dom.gameoverScreen.classList.add('hidden');
    this._resetPhase3State();
    this.dom.victoryScreen.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.trainingBar?.classList.toggle('hidden', this.fightMode !== 'training');
    this.dom.hud.classList.remove('hidden');
    this.dom.reticle.classList.remove('hidden');

    this._updateCamera(0.016, true);
    this._beginWave(1);
    this._syncHud();
  }

  continueEndless() {
    this.audio.unlock();
    this.fightMode = 'endless';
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
    if (this.dom.pauseHapticsBtn) {
      this.dom.pauseHapticsBtn.textContent = this.hapticsEnabled ? 'Haptics: ON' : 'Haptics: OFF';
    }
    if (this.dom.pauseTrainingControls) {
      this.dom.pauseTrainingControls.classList.toggle('hidden', this.fightMode !== 'training');
    }
    if (this.dom.pauseDummyAtkBtn) {
      this.dom.pauseDummyAtkBtn.textContent = this.dummyAttackOn ? 'Dummy Atk: ON' : 'Dummy Atk: OFF';
    }
    if (this.dom.diffBtns) {
      for (const [k, btn] of Object.entries(this.dom.diffBtns)) {
        btn?.classList.toggle('active', k === this.difficulty);
      }
    }
    if (this.dom.modeCards) {
      for (const [k, card] of Object.entries(this.dom.modeCards)) {
        card?.classList.toggle('active', k === this.fightMode);
      }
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
    if (this.fightMode !== 'training') {
      this.records.bankEmbers = (this.records.bankEmbers || 0) + value;
      this._saveRecords();
    }
    const now = performance.now();
    if (now - this._lastShardSfx > 55) {
      this._lastShardSfx = now;
      this.audio.playEmberPickup();
    }
  }

  _onUrnSmashed(urn) {
    this.audio.playUrnSmash();
    const pos = urn.position.clone().add(new THREE.Vector3(0, 0.7, 0));
    this.vfx.spawnBurst(pos, 14, urn.lootType === 'heal' ? 'frost' : 'gold', 6.5, 14);
    this.vfx.spawnRing(urn.position, {
      color: urn.lootType === 'heal' ? 0x52ff92 : 0xffc65a,
      startScale: 0.3,
      endScale: 2.2,
      duration: 0.28
    });
    if (urn.lootType === 'heal') {
      this.pickups.spawnHealthOrbs(pos, 1, 20);
    } else {
      this.pickups.spawnShards(pos, 6, 1);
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

    this._bumpCombo(2);
    this._addScore(500);
    this.player.addRage(18);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.075);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.85);
    this.zoomPulse = Math.max(this.zoomPulse, 1.0);
    this.parryFlashTimer = 0.25;
    this.vibrate([30, 26, 48]);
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
    const headerLabel =
      this.fightMode === 'bossrush'
        ? `BOSS ${this.wave} VANQUISHED`
        : `WAVE ${this.wave} CLEARED`;
    this.dom.shrineTitle.textContent = headerLabel;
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

  _bumpCombo(amount = 1) {
    this.combo += amount;
    this.comboMaxTime = 3.6;
    this.comboTimer = this.comboMaxTime;
    if (this.combo > this.waveBestCombo) this.waveBestCombo = this.combo;
    if (this.combo > this.runBestCombo) this.runBestCombo = this.combo;

    // Cinematic 0.35s slow-mo zoom milestone at 25+ hit combo!
    if (this.combo >= 25 && !this._comboKillCamFired) {
      this._comboKillCamFired = true;
      this.killCamTimer = Math.max(this.killCamTimer, 0.35);
      this.zoomPulse = Math.max(this.zoomPulse, 1.12);
      this.parryFlashTimer = Math.max(this.parryFlashTimer, 0.22);
      this.vfx.spawnCallout(this.player.position.clone().add(new THREE.Vector3(0, 2.6, 0)), '25+ UNSTOPPABLE!', 'callout-crit', 1.0);
    }
    if (this.combo >= 28) {
      this._unlockAchievement('godlike_combo');
    }
  }

  _addScore(pts) {
    const mult = (DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior).scoreMult;
    this.score += Math.round(pts * mult);
    if (this.fightMode !== 'training' && this.score > (this.records.highScore || 0)) {
      this.records.highScore = this.score;
      this._saveRecords();
    }
  }

  _beginWave(waveNum) {
    this.wave = waveNum;
    this.waveBestCombo = 0;
    this.env.resetUrns();
    const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.warrior;

    if (this.fightMode === 'rpg') {
      this.travelToRegion(this.rpgSave.regionId || 'forest');
      return;
    }

    if (this.fightMode === 'training') {
      this.enemies.spawnTrainingDummy(this.player.position);
      this.enemies.setDummyAttack(this.dummyAttackOn);
      this.audio.playWaveBanner();
      this._showBanner('TRAINING ARENA', 'PRACTICE AXE, TWIN BLADES, GRAPPLE & PARRY');
      return;
    }

    if (this.fightMode === 'bossrush') {
      const variant = BOSS_RUSH_ORDER[Math.min(waveNum - 1, BOSS_RUSH_ORDER.length - 1)];
      const boss = this.enemies.spawnBossByVariant(variant, waveNum + 2, this.player.position, diff);
      this.audio.playWaveBanner();
      this._showBanner(`BOSS RUSH · ${waveNum}/3`, `${boss.name} CHALLENGES YOU`);
      return;
    }

    if (this.fightMode === 'endless') {
      if (waveNum - 1 > (this.records.bestEndlessWave || 0)) {
        this.records.bestEndlessWave = waveNum - 1;
        this._saveRecords();
      }
      this.enemies.spawnEndlessWave(waveNum, this.player.position, diff);
      this.audio.playWaveBanner();
      const isMiniBoss = waveNum % 4 === 0;
      const boss = this.enemies.getActiveBoss();
      this._showBanner(
        isMiniBoss ? `ENDLESS WAVE ${waveNum} · BOSS` : `ENDLESS WAVE ${waveNum}`,
        isMiniBoss && boss ? `${boss.name} ENTERS THE CRUCIBLE` : WAVE_SUBTITLES[(waveNum - 1) % WAVE_SUBTITLES.length]
      );
      return;
    }

    // Standard Campaign (3 Waves + Titan Boss)
    this.enemies.spawnWave(waveNum, this.player.position, diff);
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

  _applyAxeElementalPassive(axeId, target, isHeavy, isThrow) {
    if (!target || !target.isAlive()) return;
    if (axeId === 'leviathan') {
      // Leviathan Frost Axe: chills on heavy/throw (-35% speed), shatters chilled foes for +22% bonus!
      if (isHeavy || isThrow) {
        target.applyChill?.(3.8);
        this.vfx.spawnBurst(target.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 10, 'frost', 5.5);
      }
    } else if (axeId === 'vulcan') {
      // Vulcan Magma Greataxe: Burning DoT + Fiery Explosion on Axe Throw!
      target.applyBurn?.(3.5, 12 + this.player.axeLevel * 2);
      if (isThrow) {
        const expPos = target.position.clone().add(new THREE.Vector3(0, 0.8, 0));
        this.vfx.spawnBurst(expPos, 24, 'orange', 9.5, 12);
        this.vfx.spawnRing(target.position, { color: 0xff5a18, startScale: 0.6, endScale: 4.5, duration: 0.36 });
        this.audio.playHeavySlam();
        for (const other of this.enemies.enemies) {
          if (other === target || !other.isAlive()) continue;
          if (other.position.distanceTo(target.position) <= 4.0) {
            const splashRes = other.takeHit({
              attackerPos: target.position,
              damage: Math.round(24 * this.player.axeLevelDamageMult),
              stagger: 22,
              breaksGuard: true,
              knockback: 2.6,
              isHeavy: true,
              audio: this.audio
            });
            other.applyBurn?.(3.5, 12);
            if (splashRes.outcome === 'killed') this._onEnemyKilled(other);
          }
        }
      }
    } else if (axeId === 'stormbreaker') {
      // Stormbreaker Thunder Axe: Chains electric lightning arcs to up to 2 nearby enemies!
      const origin = target.position.clone().add(new THREE.Vector3(0, target.chestY || 1.2, 0));
      let chained = 0;
      for (const other of this.enemies.enemies) {
        if (other === target || !other.isAlive() || chained >= 2) continue;
        if (other.position.distanceTo(target.position) <= 8.0) {
          chained++;
          const dest = other.position.clone().add(new THREE.Vector3(0, other.chestY || 1.2, 0));
          this.vfx.spawnLightningArc(origin, dest, 0x9cf7ff);
          this.vfx.spawnBurst(dest, 10, 'electric', 6);
          const arcRes = other.takeHit({
            attackerPos: target.position,
            damage: Math.round(16 * this.player.axeLevelDamageMult),
            stagger: 26,
            breaksGuard: true,
            knockback: 1.0,
            isHeavy: false,
            audio: this.audio
          });
          if (arcRes.outcome === 'killed') this._onEnemyKilled(other);
        }
      }
      if (chained > 0) this.audio.playLightningChain();
    } else if (axeId === 'obsidian') {
      // Obsidian Soul-Cleaver: Restores +4 HP per melee hit!
      if (!isThrow && this.player.isAlive()) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
      }
    }
  }

  _resolveMeleeStrike(strike) {
    let hitCount = 0;
    let brokeGuard = false;
    const pPos = this.player.position;

    // Smash any destructible temple urns caught in the weapon swing arc!
    const swingCenter = pPos.clone().add(new THREE.Vector3(strike.fwdX * 1.8, 0, strike.fwdZ * 1.8));
    this.env.hitUrnsInRadius(swingCenter, strike.range * 0.65, (u) => this._onUrnSmashed(u));

    for (const enemy of this.enemies.enemies) {
      if (!enemy.isAlive()) continue;
      const dx = enemy.position.x - pPos.x;
      const dz = enemy.position.z - pPos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist > strike.range + enemy.radius) continue;

      const dot = (dx / dist) * strike.fwdX + (dz / dist) * strike.fwdZ;
      if (dot < strike.arcDot && dist > 1.35) continue;

      // Elemental bonus damage modifiers (Frost shatter +22%, Obsidian staggered crit +45%)
      let dmg = strike.dmg;
      if (strike.weapon === 'axe' && strike.axeId === 'leviathan' && enemy.chillTimer > 0) {
        dmg = Math.round(dmg * 1.22);
      } else if (strike.weapon === 'axe' && strike.axeId === 'obsidian' && (enemy.state === 'stunned' || enemy.state === 'stagger')) {
        dmg = Math.round(dmg * 1.45);
      }

      const breaksGuard = strike.heavy || (strike.weapon === 'axe' && strike.axeId === 'stormbreaker');

      const res = enemy.takeHit({
        attackerPos: pPos,
        damage: dmg,
        stagger: strike.stagger,
        breaksGuard,
        knockback: strike.heavy ? 3.1 : 1.4,
        isHeavy: strike.heavy,
        audio: this.audio
      });

      if (res.outcome !== 'ignored') {
        hitCount++;
        if (res.outcome === 'guard_broken') brokeGuard = true;
        if (res.outcome !== 'blocked') {
          this._bumpCombo(1);
          this._addScore(res.damageApplied * (1 + Math.min(4, Math.floor(this.combo / 4))));
          this.player.addRage(strike.heavy ? 12 : 7);
          if (this.player.rageActive) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
          }
          if (strike.weapon === 'axe') {
            this._applyAxeElementalPassive(strike.axeId, enemy, strike.heavy, false);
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
        this.vibrate([22]);
      }
    } else if (strike.heavy) {
      // Heavy ground slam still packs subtle camera punch even on miss
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
      this.zoomPulse = Math.max(this.zoomPulse, 0.55);
    }
  }

  _onEnemyKilled(enemy) {
    this.kills++;
    if (this.fightMode !== 'training') {
      this.records.totalKills = (this.records.totalKills || 0) + 1;
      this._saveRecords();
    }
    this._addScore(enemy.isBoss ? 1200 : enemy.isBrute ? 250 : 120);

    // RPG XP, Crafting Materials, Side-Quest Progress, Divine Cores & Void King Ending!
    if (this.fightMode !== 'training') {
      const xpGain = enemy.isVoidKing ? 500 : enemy.isBoss ? 180 : enemy.isBrute ? 45 : 22;
      this.gainXp(xpGain);
      if (enemy.isBoss) {
        this.rpgSave.essence = (this.rpgSave.essence || 0) + (enemy.isSecretBoss ? 5 : 3);
        this.rpgSave.ore = (this.rpgSave.ore || 0) + 3;
      } else if (Math.random() < 0.45) {
        this.rpgSave.essence = (this.rpgSave.essence || 0) + 1;
      }

      if (this.fightMode === 'rpg') {
        const reg = REGIONS[this.rpgSave.regionId];
        if (reg && reg.npc) {
          const q = this.rpgSave.quests[reg.npc.questId];
          if (q && q.accepted && !q.completed) {
            q.progress = (q.progress || 0) + 1;
            if (q.progress >= reg.npc.questGoal) {
              this._showBanner('QUEST OBJECTIVE READY!', `RETURN TO ${reg.npc.name.toUpperCase()} FOR REWARDS`);
            }
          }
        }

        // Region Main Boss Defeated -> Claim Divine Core & Escalate World Corruption!
        if (enemy.regionCoreId && !this.rpgSave.cores[enemy.regionCoreId]) {
          this.rpgSave.cores[enemy.regionCoreId] = true;
          this.rpgSave.activeMagic = enemy.regionCoreId;
          this.player.activeMagicId = enemy.regionCoreId;
          const totalCores = this._getCollectedCoreCount();
          this.world.setCorruption(totalCores, this.rpgSave.worldRestored);
          this._saveRpgSave();
          const mDef = ELEMENTAL_MAGICS[enemy.regionCoreId];
          this.audio.playAchievement();
          this._showBanner(
            `DIVINE CORE CLAIMED (${totalCores}/5)!`,
            totalCores >= 5
              ? `${mDef.name.toUpperCase()} UNLOCKED · THE ENDLESS REALM PORTAL IS OPEN!`
              : `${mDef.name.toUpperCase()} UNLOCKED · VOID CORRUPTION SPREADS!`
          );
        } else {
          this._saveRpgSave();
        }

        // Defeating Phase 3 of The Void King triggers the Scripted 5-Act Twist Ending Cutscene!
        if (enemy.isVoidKing) {
          this._startEndingCutscene(enemy);
          return;
        }
      }
    }

    // Defeated enemies drop glowing Ember Shards that magnetize to the player
    this.pickups.spawnShards(enemy.position, enemy.isBoss ? 22 : enemy.isBrute ? 6 : 3);

    if (enemy.isBoss) {
      // Brief 0.35s cinematic Kill-Cam zoom on every Boss killing blow!
      this.killCamTimer = Math.max(this.killCamTimer, 0.35);
      this.zoomPulse = Math.max(this.zoomPulse, 1.15);
      if (enemy.variant === 'titan' || enemy.name === 'IGNIS FROST TITAN') {
        this._unlockAchievement('first_titan');
      }
    }

    const isFinalCampaignBoss = this.fightMode === 'campaign' && enemy.isBoss && !this.endlessMode;
    const isFinalBossRush = this.fightMode === 'bossrush' && this.wave >= BOSS_RUSH_ORDER.length && enemy.isBoss;

    if ((isFinalCampaignBoss || isFinalBossRush) && !this.bossVictoryPending) {
      if (isFinalBossRush) {
        this._unlockAchievement('boss_rush_champ');
        if (!this.records.bestBossRushTime || this.runTime < this.records.bestBossRushTime) {
          this.records.bestBossRushTime = this.runTime;
          this._saveRecords();
        }
      }
      this.bossVictoryPending = true;
      this.victorySlowMoTimer = 1.65;
      this.hitStopTimer = 0.06;
      this.zoomPulse = 1.1;
      this.shakeTrauma = 0.72;
      this.vibrate([34, 30, 55]);
      this._showBanner(
        isFinalBossRush ? 'BOSS RUSH CONQUERED' : 'TITAN VANQUISHED',
        'THE SUMMIT IS YOURS'
      );
    } else if (enemy.isBoss) {
      this.victorySlowMoTimer = 0.85;
      this.zoomPulse = 0.9;
      this.shakeTrauma = 0.6;
      this.vibrate([26, 20, 38]);
    }
  }

  _resolveAxeEnemyHit(enemy, mode) {
    const rageBonus = this.player.rageActive ? 1.5 : 1.0;
    const rageStagger = this.player.rageActive ? 1.5 : 1.0;
    const baseDmg = mode === 'throw' ? 34 : mode === 'recall' ? 22 : 16;
    const stagger = Math.round((mode === 'throw' ? 42 : 28) * rageStagger * this.player.axeLevelStaggerMult);

    let dmg = Math.round(baseDmg * rageBonus * this.player.damageMult * this.player.axeLevelDamageMult);
    if (this.player.axeId === 'leviathan' && enemy.chillTimer > 0) dmg = Math.round(dmg * 1.22);
    if (this.player.axeId === 'obsidian' && (enemy.state === 'stunned' || enemy.state === 'stagger')) dmg = Math.round(dmg * 1.45);

    const res = enemy.takeHit({
      attackerPos: this.player.position,
      damage: dmg,
      stagger,
      breaksGuard: true,
      knockback: 2.0,
      isHeavy: mode === 'throw',
      isRangedAxe: true,
      audio: this.audio
    });

    if (res.outcome !== 'ignored') {
      this._bumpCombo(1);
      this._addScore(Math.max(25, res.damageApplied * 2));
      this.player.addRage(8);
      if (this.player.rageActive) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 5);
      }
      this._applyAxeElementalPassive(this.player.axeId, enemy, true, mode === 'throw');
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.042);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
      if (res.outcome === 'killed') {
        this._onEnemyKilled(enemy);
      }
    }
  }

  _resolveCompanionHit(enemy, wolfPos) {
    const res = enemy.takeHit({
      attackerPos: wolfPos,
      damage: Math.round(22 * this.player.damageMult),
      stagger: 32,
      breaksGuard: true,
      knockback: 1.5,
      isHeavy: false,
      audio: this.audio
    });
    if (res.outcome !== 'ignored') {
      this._bumpCombo(1);
      this._addScore(Math.max(20, res.damageApplied));
      this.player.addRage(5);
      if (res.outcome === 'killed') {
        this._onEnemyKilled(enemy);
      }
    }
  }

  _resolveChainEnemyHit(enemy) {
    const rageBonus = this.player.rageActive ? 1.5 : 1.0;
    const res = enemy.takeHit({
      attackerPos: this.player.position,
      damage: Math.round(24 * rageBonus * this.player.damageMult),
      stagger: 34,
      breaksGuard: true,
      knockback: 0,
      isHeavy: true,
      isRangedAxe: true,
      audio: this.audio
    });
    if (res.outcome !== 'ignored') {
      this._bumpCombo(1);
      this._addScore(Math.max(30, res.damageApplied * 2));
      this.player.addRage(10);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.036);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
      this.zoomPulse = Math.max(this.zoomPulse, 0.55);
      this.vibrate([18]);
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
      this._bumpCombo(1);
      this._addScore(Math.max(40, res.damageApplied * 2));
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
    if (this.fightMode !== 'training') {
      this.records.totalParries = (this.records.totalParries || 0) + 1;
      this._saveRecords();
      if (this.records.totalParries >= 10) {
        this._unlockAchievement('parry_master');
      }
    }
    this._bumpCombo(1);
    this._addScore(180);
    this.hitStopTimer = 0.056;
    this.zoomPulse = 1.0;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.parryFlashTimer = 0.22;
    this.vibrate([18, 22, 32]);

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

    const baseDist =
      4.25 + (this.portraitDistExtra || 0) - this.zoomPulse * 0.72 + this.lockDistExtra * this.lockBlend - this.execBlend * 1.8;
    const targetFov = this.baseFov - this.zoomPulse * 6.0 - this.execBlend * 9;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 16));
      this.camera.updateProjectionMatrix();
    }

    // Right shoulder offset (centered slightly more on narrow Portrait phones)
    const rightX = cosY;
    const rightZ = -sinY;
    const shoulderOffset = (0.84 + this.execBlend * 0.5) * (this.portraitShoulderScale || 1.0);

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

    // Axe Level Badge (full name on desktop, ultra-compact LV.X on mobile) + Spectral Companion Summon Cooldown
    const axeDef = p.getActiveAxeDef();
    if (this.dom.axeLevelBadge) {
      const compactMobile = window.innerWidth <= 950 || window.innerHeight <= 540;
      this.dom.axeLevelBadge.textContent = compactMobile
        ? `LV.${p.axeLevel}`
        : `${axeDef.shortName} • LV.${p.axeLevel}`;
    }

    const sumCd = this.companion.cooldown;
    const sumMax = this.companion.maxCooldown;
    const sumReady = sumCd <= 0 && !this.companion.active;
    const sumPct = this.companion.active
      ? Math.round((this.companion.life / this.companion.duration) * 100)
      : sumReady
        ? 100
        : Math.round(((sumMax - sumCd) / sumMax) * 100);
    if (this.dom.summonChip) {
      this.dom.summonChip.classList.toggle('ready', sumReady || this.companion.active);
      if (this.dom.summonChipFill) this.dom.summonChipFill.style.width = `${sumPct}%`;
      if (this.dom.summonChipText) {
        this.dom.summonChipText.textContent = this.companion.active
          ? `WOLF ${Math.ceil(this.companion.life)}s`
          : sumReady
            ? 'WOLF [4/Z]'
            : `WOLF ${Math.ceil(sumCd)}s`;
      }
    }
    if (this.dom.touchSummon) {
      this.dom.touchSummon.classList.toggle('ready', sumReady || this.companion.active);
      this.dom.touchSummon.classList.toggle('on-cd', !sumReady && !this.companion.active);
      if (this.dom.touchSummonFill) this.dom.touchSummonFill.style.setProperty('--cd', `${sumPct}%`);
      if (this.dom.touchSummonLabel) {
        this.dom.touchSummonLabel.textContent = this.companion.active
          ? `${Math.ceil(this.companion.life)}s`
          : sumReady
            ? 'SUMMON'
            : `${Math.ceil(sumCd)}s`;
      }
    }

    // Dual Weapon Stance HUD + Dynamic Throw/Recall/Grapple/Shoot Button
    const st = p.weaponStance;
    const isBlades = st === 'blades';
    const isSword = st === 'sword';
    const isBow = st === 'bow';
    const axeOut = st === 'axe' && p.axeState !== 'held';
    if (this.dom.weaponChip) {
      this.dom.weaponChip.textContent = isBlades ? '🔥 BLADES [2/C]' : isSword ? '⚔️ SWORD [2/C]' : isBow ? '🏹 BOW [2/C]' : '🪓 AXE [2/C]';
      this.dom.weaponChip.classList.toggle('blades-mode', isBlades);
    }
    if (this.dom.touchWeapon) {
      this.dom.touchWeapon.classList.toggle('blades-active', st !== 'axe');
      if (this.dom.touchWeaponIcon) this.dom.touchWeaponIcon.textContent = isBlades ? '⚔️' : isSword ? '🏹' : isBow ? '🪓' : '🔥';
      if (this.dom.touchWeaponLabel) this.dom.touchWeaponLabel.textContent = isBlades ? 'SWORD' : isSword ? 'BOW' : isBow ? 'AXE' : 'BLADES';
    }

    if (isBlades) {
      this.dom.axeChip.textContent = 'CHAIN HOOK [R]';
      this.dom.axeChip.classList.remove('embedded');
      this.dom.touchAxe.classList.remove('recall-ready');
      this.dom.touchAxe.classList.add('grapple-ready');
      if (this.dom.touchAxeIcon) this.dom.touchAxeIcon.textContent = '⛓';
      this.dom.touchAxeLabel.textContent = 'GRAPPLE';
    } else if (isBow) {
      this.dom.axeChip.textContent = 'SPIRIT SHOT [R]';
      this.dom.axeChip.classList.remove('embedded');
      this.dom.touchAxe.classList.remove('grapple-ready', 'recall-ready');
      if (this.dom.touchAxeIcon) this.dom.touchAxeIcon.textContent = '🏹';
      this.dom.touchAxeLabel.textContent = 'SHOOT';
    } else if (isSword) {
      this.dom.axeChip.textContent = 'THRUST [R]';
      this.dom.axeChip.classList.remove('embedded');
      this.dom.touchAxe.classList.remove('grapple-ready', 'recall-ready');
      if (this.dom.touchAxeIcon) this.dom.touchAxeIcon.textContent = '⚔️';
      this.dom.touchAxeLabel.textContent = 'THRUST';
    } else {
      this.dom.axeChip.textContent = axeOut ? 'RECALL AXE [R]' : 'AXE READY [R]';
      this.dom.axeChip.classList.toggle('embedded', axeOut);
      this.dom.touchAxe.classList.remove('grapple-ready');
      this.dom.touchAxe.classList.toggle('recall-ready', axeOut);
      if (this.dom.touchAxeIcon) {
        this.dom.touchAxeIcon.textContent = axeOut ? '🧲' : '🪓';
      }
      this.dom.touchAxeLabel.textContent = axeOut ? 'RECALL' : 'THROW';
    }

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

    // Wave / Mode Header & Style Combo Ranker
    if (this.fightMode === 'rpg') {
      const reg = REGIONS[this.rpgSave.regionId] || REGIONS.forest;
      this.dom.waveLabel.textContent = reg.name.toUpperCase();
      this.dom.foesLabel.textContent = `LV.${this.rpgSave.level} · ${this._getCollectedCoreCount()}/5 CORES`;
    } else if (this.fightMode === 'training') {
      this.dom.waveLabel.textContent = 'TRAINING ARENA';
      this.dom.foesLabel.textContent = this.dummyAttackOn ? 'SPARRING ON' : 'FREE PRACTICE';
    } else if (this.fightMode === 'bossrush') {
      this.dom.waveLabel.textContent = `BOSS RUSH ${this.wave}/3`;
      this.dom.foesLabel.textContent = DIFFICULTIES[this.difficulty].label;
    } else {
      this.dom.waveLabel.textContent = this.fightMode === 'endless' ? `ENDLESS ${this.wave}` : `WAVE ${this.wave}`;
      this.dom.foesLabel.textContent = `${this.enemies.getAliveCount()} FOES`;
    }

    if (this.combo >= 2) {
      const style = getStyleRankInfo(this.combo);
      this.dom.comboBadge.className = `combo-badge ${style.cls}`;
      this.dom.comboCount.textContent = String(this.combo);
      if (this.dom.comboRank) this.dom.comboRank.textContent = style.rank;
      if (this.dom.comboTitle) this.dom.comboTitle.textContent = style.title;
      if (this.dom.comboTimerFill) {
        const timerPct = Math.max(0, Math.min(100, (this.comboTimer / this.comboMaxTime) * 100));
        this.dom.comboTimerFill.style.width = `${timerPct}%`;
      }
    } else {
      this.dom.comboBadge.className = 'combo-badge hidden';
    }

    // Screen Vignettes
    this.dom.hitVignette.style.opacity = this.hitVignetteTimer > 0 ? String(Math.min(1, this.hitVignetteTimer * 3.5)) : '0';
    this.dom.rageVignette.style.opacity = p.rageActive ? '0.88' : '0';
    this.dom.parryFlash.style.opacity = this.parryFlashTimer > 0 ? String(Math.min(1, this.parryFlashTimer * 4.2)) : '0';

    // Phase 3 HUD: embers (desktop chip + inline mobile counter), lock button state, lock reticle, execute prompt
    this.dom.emberCount.textContent = String(this.embers);
    if (this.dom.emberCountMobile) {
      this.dom.emberCountMobile.textContent = String(this.embers);
    }
    this.dom.touchLock.classList.toggle('active', Boolean(this.lockTarget));
    this._updateLockReticle();
    this._updateExecutePrompt();
    this._renderThreatRadar();
  }

  _renderThreatRadar() {
    const ctx = this.radarCtx;
    if (!ctx) return;

    const size = 88;
    const half = size * 0.5;
    const maxRange = 22;
    ctx.clearRect(0, 0, size, size);

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(245, 185, 82, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, 34, 0, Math.PI * 2);
    ctx.stroke();

    // Forward camera view cone (pointing UP on radar)
    ctx.fillStyle = 'rgba(118, 236, 255, 0.09)';
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.arc(half, half, 40, -Math.PI * 0.5 - 0.52, -Math.PI * 0.5 + 0.52);
    ctx.closePath();
    ctx.fill();

    const pPos = this.player.position;
    const cosY = Math.cos(this.cameraYaw);
    const sinY = Math.sin(this.cameraYaw);
    let rearAttackDetected = false;

    for (const e of this.enemies.enemies) {
      if (!e.isAlive()) continue;
      const dx = e.position.x - pPos.x;
      const dz = e.position.z - pPos.z;
      // Transform world offset into camera-aligned radar space (camRight = +X, camForward = -Z -> radar up = -Y)
      const camRight = dx * cosY - dz * sinY;
      const camFwd = -dx * sinY - dz * cosY;

      const normX = THREE.MathUtils.clamp(camRight / maxRange, -1, 1);
      const normY = THREE.MathUtils.clamp(-camFwd / maxRange, -1, 1);
      const len = Math.hypot(normX, normY);
      const clampedScale = len > 0.92 ? 0.92 / len : 1;
      const rx = half + normX * clampedScale * 38;
      const ry = half + normY * clampedScale * 38;

      const windingUp = e.isWindingUp && e.isWindingUp();
      if (windingUp && camFwd < 0.25) {
        rearAttackDetected = true;
      }

      if (windingUp) {
        ctx.strokeStyle = '#ffd56b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx, ry, e.isBoss ? 7 : 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = windingUp ? '#ff3b28' : e.isBoss ? '#ffb84d' : e.isTrainingDummy ? '#76ecff' : '#e6533c';
      ctx.beginPath();
      ctx.arc(rx, ry, e.isBoss ? 4.4 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center player chevron
    ctx.fillStyle = '#76ecff';
    ctx.beginPath();
    ctx.moveTo(half, half - 4.5);
    ctx.lineTo(half - 3.5, half + 3.5);
    ctx.lineTo(half + 3.5, half + 3.5);
    ctx.closePath();
    ctx.fill();

    // Rear threat warning arc on radar rim + HUD alert pill
    if (rearAttackDetected) {
      ctx.strokeStyle = 'rgba(255, 58, 42, 0.95)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(half, half, 41, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
    this.dom.threatRadar?.classList.toggle('rear-alert', rearAttackDetected);
    this.dom.rearThreat?.classList.toggle('hidden', !rearAttackDetected || this.mode !== 'playing');
  }

  _triggerGameOver() {
    if (this.fightMode === 'endless' && this.wave > (this.records.bestEndlessWave || 0)) {
      this.records.bestEndlessWave = this.wave;
    }
    if (this.fightMode !== 'training' && this.score > (this.records.highScore || 0)) {
      this.records.highScore = this.score;
    }
    this._saveRecords();

    this.mode = 'gameover';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.dom.rearThreat?.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');
    this.dom.statWave.textContent = String(this.wave);
    this.dom.statKills.textContent = String(this.kills);
    this.dom.statParries.textContent = String(this.parries);
    this.dom.statScore.textContent = String(this.score);
    this.dom.gameoverScreen.classList.remove('hidden');
  }

  _triggerVictory() {
    if (this.score > (this.records.highScore || 0)) {
      this.records.highScore = this.score;
    }
    this._saveRecords();

    this.mode = 'victory';
    this.controls.setGameplayActive(false);
    this._leaveCombatUI();
    this.dom.rearThreat?.classList.add('hidden');
    this.dom.reticle.classList.add('hidden');
    this.dom.bossHud.classList.add('hidden');

    const isRush = this.fightMode === 'bossrush';
    if (this.dom.vicCrest) {
      this.dom.vicCrest.textContent = isRush ? 'GAUNTLET CONQUERED' : 'TITAN VANQUISHED';
    }
    if (this.dom.vicHeading) {
      this.dom.vicHeading.textContent = isRush ? 'CHAMPION OF BOSS RUSH' : 'VICTORY AT THE SUMMIT';
    }
    if (this.dom.vicSubtitle) {
      this.dom.vicSubtitle.textContent = isRush
        ? 'You defeated the Executioner, Glacier Valkyrie, and Ignis Frost Titan back-to-back!'
        : 'You shattered the Ignis Frost Titan and claimed the Fire Temple peak.';
    }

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

      if (this.mode === 'menu' || this.mode === 'forge') {
        this.elapsed += rawDt;
        this.env.update(rawDt, this.elapsed);
        this.player._animateCharacter(rawDt);
        if (this.mode === 'forge') {
          // Close-up front-facing 3D showcase of the warrior's armor skin, flowing cape & leveled axe!
          const pPos = this.player.position;
          const angle = this.elapsed * 0.45;
          this.camera.position.lerp(
            new THREE.Vector3(pPos.x + Math.sin(angle) * 3.1, pPos.y + 1.55, pPos.z - Math.cos(angle) * 3.1),
            Math.min(1, rawDt * 6)
          );
          this.camera.lookAt(pPos.x, pPos.y + 1.18, pPos.z);
        } else {
          // Gentle idle camera orbit preview on start screen
          this.cameraYaw = Math.sin(this.elapsed * 0.18) * 0.35;
          this._updateCamera(rawDt, false);
        }
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.mode === 'cutscene') {
        this.elapsed += rawDt;
        this.env.update(rawDt, this.elapsed);
        this.world.update(rawDt, this.elapsed);
        this.vfx.update(rawDt, this.camera);
        if (this.cutsceneState.active) {
          this.cutsceneState.timer += rawDt;
          const step = ENDING_SCENES[this.cutsceneState.index];
          if (this.cutsceneState.voidKing && (step.action === 'shatter_mask' || step.action === 'zoom_face')) {
            const vk = this.cutsceneState.voidKing.position;
            this.camera.position.lerp(new THREE.Vector3(vk.x, vk.y + 2.35, vk.z + 3.1), Math.min(1, rawDt * 4));
            this.camera.lookAt(vk.x, vk.y + 2.15, vk.z);
          } else {
            this.cameraYaw += rawDt * 0.25;
            this._updateCamera(rawDt, false);
          }
          if (step && this.cutsceneState.timer >= step.duration) {
            this.advanceCutscene();
          }
        }
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.mode === 'paused' || this.mode === 'drawer') {
        const input = this.controls.consumeFrameInput(rawDt);
        if (input.pause) {
          if (this.mode === 'drawer') this.closeRpgDrawer();
          else this.resume();
        }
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
        if (input.weapon) {
          const newStance = this.player.toggleWeaponStance();
          if (newStance) {
            const axeDef = this.player.getActiveAxeDef();
            const label =
              newStance === 'blades' ? 'TWIN BLADES OF ASH' : newStance === 'sword' ? 'GUARDIAN SWORD' : newStance === 'bow' ? 'SPIRIT BOW' : `${axeDef.shortName} • LV.${this.player.axeLevel}`;
            this.vfx.spawnCallout(
              this.player.position.clone().add(new THREE.Vector3(0, 2.35, 0)),
              label,
              newStance === 'blades' ? 'callout-heavy' : 'callout-interrupt',
              0.75
            );
          }
        }
        if (input.nextAxe) {
          this._cycleUnlockedAxe();
        }
        if (input.nextMagic) {
          this._cycleElementalMagic();
        }
        if (input.summon) {
          if (this.companion.triggerSummon(this.player.position, this.player.yaw)) {
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
            this.vibrate([22]);
          }
        }
        if (input.execute) {
          if (!this._tryExecute()) {
            this._tryInteract();
          }
        } else if (input.dodge) {
          this.player.triggerDodge(input.moveX, input.moveY, this.cameraYaw);
        } else {
          if (input.rage) this.player.activateRage();
          if (input.runic) this._castElementalMagic(this.cameraYaw);
          if (input.axe) {
            const axeOutcome = this.player.triggerAxeAction(this.cameraYaw, aimTarget, this.enemies.enemies);
            if (axeOutcome && axeOutcome.rippedEnemy) {
              this._resolveAxeEnemyHit(axeOutcome.rippedEnemy, 'rip');
            }
          }
          if (input.heavy) this.player.triggerHeavyAttack(this.cameraYaw, aimTarget);
          if (input.light) this.player.triggerLightAttack(this.cameraYaw, aimTarget);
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

      // Dramatic slow-motion finisher impact on Boss defeat, Kill-Cam, or Stun Execute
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
      } else if (this.killCamTimer > 0) {
        this.killCamTimer -= rawDt;
        simDt = rawDt * 0.25;
        this.runTime += rawDt;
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
      this.world.update(simDt, this.elapsed);

      // Open-World Interactable Prompt (NPCs, Hidden Chests, Boss Beacons, Secret Altars)
      if (this.fightMode === 'rpg') {
        this._nearbyInteractable = this.world.findNearbyInteractable(this.player.position, 3.6);
        if (this.dom.interactPrompt) {
          this.dom.interactPrompt.classList.toggle('hidden', !this._nearbyInteractable);
          if (this._nearbyInteractable) {
            this.dom.interactPrompt.textContent = `[E] ${this._nearbyInteractable.label}`;
          }
        }
      } else {
        this._nearbyInteractable = null;
        this.dom.interactPrompt?.classList.add('hidden');
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= simDt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this._comboKillCamFired = false;
        }
      }

      const playerCallbacks = {
        onAxeHitEnemy: (enemy, mode) => this._resolveAxeEnemyHit(enemy, mode),
        onChainHitEnemy: (enemy) => this._resolveChainEnemyHit(enemy),
        onRunicHitEnemy: (enemy) => this._resolveRunicEnemyHit(enemy),
        onArrowHitEnemy: (enemy, arrow) => {
          const res = enemy.takeHit({
            attackerPos: this.player.position,
            damage: arrow.dmg,
            stagger: arrow.stagger,
            breaksGuard: arrow.isHeavy,
            knockback: 1.4,
            isHeavy: arrow.isHeavy,
            isRangedAxe: true,
            audio: this.audio
          });
          if (res.outcome !== 'ignored') {
            this._bumpCombo(1);
            this._addScore(res.damageApplied);
            this.player.addRage(5);
            if (res.outcome === 'killed') this._onEnemyKilled(enemy);
          }
        },
        onAxeMove: (pos) => this.env.hitUrnsInRadius(pos, 0.85, (u) => this._onUrnSmashed(u)),
        onRunicWaveMove: (pos) => this.env.hitUrnsInRadius(pos, 1.9, (u) => this._onUrnSmashed(u))
      };

      input.lockOn = Boolean(this.lockTarget);
      const playerEvents = this.player.update(simDt, input, this.cameraYaw, this.enemies.enemies, playerCallbacks);

      // Dodge rolling through temple urns smashes them!
      if (this.player.state === 'dodge') {
        this.env.hitUrnsInRadius(this.player.position, 1.15, (u) => this._onUrnSmashed(u));
      }

      // Spectral Frost-Fire Direwolf Companion update
      this.companion.update(simDt, this.player.position, this.enemies.enemies, {
        onCompanionHitEnemy: (enemy, wolfPos) => this._resolveCompanionHit(enemy, wolfPos)
      });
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
        this.vibrate([24]);
      }
      if (playerEvents.axeCaught || playerEvents.chainHooked) {
        this.zoomPulse = Math.max(this.zoomPulse, 0.55);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
        this.vibrate([16]);
      }

      const combatCallbacks = {
        audio: this.audio,
        companionPos: this.companion.active ? this.companion.position : null,
        onBurnKill: (enemy) => this._onEnemyKilled(enemy),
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
          this._comboKillCamFired = false;
        }
      };

      this.enemies.update(simDt, this.player, this.camera, combatCallbacks);
      this.pickups.update(simDt, this.player.position);
      this.vfx.update(simDt, this.camera);

      // Rhythmic Boss War-Drum Pulse
      const activeBoss = this.enemies.getActiveBoss();
      this.audio.setBossDrums(Boolean(activeBoss), activeBoss ? 1 - activeBoss.hp / activeBoss.maxHp : 0);

      // Check Game Over (Training Arena auto-refills player HP so practice is never interrupted!)
      if (!this.player.isAlive()) {
        if (this.fightMode === 'training') {
          this.player.hp = this.player.maxHp;
          this.player.state = 'idle';
          this.vfx.spawnCallout(this.player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'TRAINING REVIVE', 'callout-heal');
        } else {
          this._syncHud();
          this._triggerGameOver();
          return;
        }
      }

      // Check Wave Completion -> award Style Rank bonus shards, magnetize Ember Shards & open Upgrade Shrine (Arena modes only; Open-World RPG stays open!)
      if (this.fightMode !== 'training' && this.fightMode !== 'rpg' && !this.bossVictoryPending && this.enemies.getAliveCount() === 0) {
        if (!this.waveClearPending) {
          this.waveClearPending = true;
          this.waveTimer = 1.45;
          this.pickups.magnetAll();
          const rankBonus = getStyleRankInfo(this.waveBestCombo);
          if (rankBonus.bonus > 0) {
            this.embers += rankBonus.bonus;
            this.records.bankEmbers = (this.records.bankEmbers || 0) + rankBonus.bonus;
            this._saveRecords();
          }
          const healAmt = this.fightMode === 'bossrush' ? 35 : 25;
          const bonusTxt = rankBonus.bonus > 0 ? ` · +${rankBonus.bonus} ${rankBonus.rank} RANK EMBERS` : ' · GATHERING EMBERS';
          this._showBanner(
            this.fightMode === 'bossrush' ? `BOSS ${this.wave} DEFEATED` : `WAVE ${this.wave} CLEARED`,
            `+${healAmt} VITALITY${bonusTxt}`
          );
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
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

