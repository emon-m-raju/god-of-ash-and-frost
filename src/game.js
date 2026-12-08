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

/**
 * Core 60 FPS TPS Battle Royale & God of War Action Engine.
 * Crisp daylight Free Fire / PUBG camera, crosshair targeting, hit-markers,
 * Kill-Feed, 76px Mini-Map Radar, shrinking Safe Zone, and Final Circle Void King + Mirror Epilogue.
 */
export class Game {
  constructor(dom) {
    this.dom = dom;
    this.state = 'title'; // title | playing | paused | ending | victory | defeat
    this.fastMode = false;
    this.selectedSkin = 'spartan';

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
    this.currentCamDist = 4.25;
    this.currentRightOff = 0.78;
    this.currentCamHeight = 1.78;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.hitMarkerTimer = 0;
    this.damageFlashTimer = 0;

    // Subsystems
    this.audio = new SoundEngine();
    this.vfx = new VFXManager(this.scene, dom.calloutLayer);
    this.world = new BattlegroundWorld(this.scene);
    this.player = new Player(this.scene, this.vfx, this.audio);
    this.enemies = new EnemyManager(this.scene, this.vfx, this.world, dom.enemyBars);
    this.loot = new LootManager(this.scene, this.vfx);
    this.controls = new Controls(dom.canvas, dom.controls);

    // Match stats
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.elapsed = 0;
    this.zoneDamageTick = 0;
    this.bannerTimer = 0;
    this.crosshairOnTarget = false;

    // Ending Cutscene state
    this.endingIdx = 0;
    this.endingTimer = 0;

    // Mini-Map Radar context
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
    this.audio.unlock();
    this.audio.setBossDrums(false);
    this.controls.clearAimToggle();

    this.state = 'playing';
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.elapsed = 0;
    this.zoneDamageTick = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.12;

    this.world.resetZone();
    this.player.reset();
    this.player.setSkin(this.selectedSkin);
    this.loot.spawnInitialLoot(this.world.lootSpawns);
    this.enemies.spawnBattleground(this.world.enemySpawns);

    this.dom.titleOverlay?.classList.add('hidden');
    this.dom.pauseOverlay?.classList.add('hidden');
    this.dom.resultOverlay?.classList.add('hidden');
    this.dom.endingOverlay?.classList.add('hidden');
    this.dom.mirrorOverlay?.classList.add('hidden');
    this.dom.blackEndOverlay?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.hud?.classList.remove('hidden');

    if (this.dom.killFeed) this.dom.killFeed.innerHTML = '';
    this.showBanner('DROP ZONE CLEAR · SURVIVE THE RING!', 'gold');
    this.audio.playWaveBanner();
  }

  togglePause(forceState) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
    this.state = nextPaused ? 'paused' : 'playing';
    this.dom.pauseOverlay?.classList.toggle('hidden', !nextPaused);
    if (nextPaused && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  showBanner(text, kind = 'gold') {
    if (!this.dom.centerBanner) return;
    this.dom.centerBanner.textContent = text;
    this.dom.centerBanner.className = `center-banner show ${kind}`;
    this.bannerTimer = 2.8;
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

  /**
   * Computes exact world-space target point under the center crosshair,
   * and returns whether the center crosshair is directly over an alive enemy!
   */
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

      // Closest point on aim ray to enemy vertical axis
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
    return { point: _aimTarget, onEnemy };
  }

  _handleEnemyHitResult(enemy, res, weaponLabel) {
    if (!res || res.outcome === 'ignored') return;
    this.damageDealt += res.damageApplied || 0;
    this.flashHitMarker(Boolean(res.isHeadshot));

    if (res.outcome === 'killed') {
      this.kills++;
      if (res.isHeadshot) this.headshots++;
      this.player.healOnKill(25);

      const tag = res.isHeadshot ? ' • HEADSHOT' : ` • ${weaponLabel}`;
      this.pushKillFeed(`YOU eliminated ${enemy.name || 'Raider'}${tag}`, Boolean(res.isHeadshot));

      if (enemy.isVoidKing) {
        this.audio.setBossDrums(false);
        this._startEndingCutscene();
      } else {
        this.loot.spawnEnemyDrop(enemy.position);
      }
    }
  }

  _startEndingCutscene() {
    this.state = 'ending';
    this.endingIdx = 0;
    this.endingTimer = 0;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.dom.hud?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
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
        this.dom.endStats.textContent = `ELIMINATIONS: ${this.kills} · HEADSHOTS: ${this.headshots} · DAMAGE: ${this.damageDealt}`;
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
    this.audio.setBossDrums(false);
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.dom.hud?.classList.add('hidden');
    this.dom.bossHud?.classList.add('hidden');
    this.dom.resultOverlay?.classList.remove('hidden');
    if (this.dom.resultTitle) this.dom.resultTitle.textContent = 'ELIMINATED';
    if (this.dom.resultSubtitle) {
      const rank = this.enemies.getAliveCount() + 1;
      this.dom.resultSubtitle.textContent = `RANK #${rank} · ${this.kills} KILLS · ${this.headshots} HEADSHOTS · ${this.damageDealt} DMG`;
    }
  }

  tick(dt) {
    if (this.state === 'title') {
      this.elapsed += dt;
      this.world.update(dt, this.elapsed);
      const a = this.elapsed * 0.22;
      this.camera.position.set(
        this.player.position.x + Math.sin(a) * 4.8,
        2.1,
        this.player.position.z + Math.cos(a) * 4.8
      );
      this.camera.lookAt(this.player.position.x, 1.35, this.player.position.z);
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
      this.elapsed += dt;
      this.endingTimer += dt;
      this.vfx.update(dt, this.camera, window.innerWidth, window.innerHeight);
      const vk = this.enemies.voidKing;
      if (vk) {
        vk.update(dt, this.player, this.enemies.enemies, { audio: this.audio });
        const sceneDef = ENDING_SCENES[this.endingIdx];
        const isZoom = sceneDef && sceneDef.action === 'zoom_face';
        const dist = isZoom ? 3.2 : 6.4;
        const h = isZoom ? 2.45 : 3.1;
        const ang = vk.yaw + Math.PI + Math.sin(this.elapsed * 0.45) * 0.35;
        this.camera.position.lerp(
          new THREE.Vector3(vk.position.x - Math.sin(ang) * dist, h, vk.position.z - Math.cos(ang) * dist),
          Math.min(1, dt * 3.5)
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
    this.elapsed += dt;
    const raw = this.controls.sample();
    if (raw.pause) {
      this.togglePause(true);
      return;
    }

    // Camera Look
    this.cameraYaw -= raw.lookDeltaX;
    this.cameraPitch = Math.max(-0.46, Math.min(0.56, this.cameraPitch + raw.lookDeltaY));

    // Weapon slot switching & Reload / Axe Throw & Medkit
    if (raw.slot) this.player.selectSlot(raw.slot);
    if (raw.medkit) this.player.startMedkit();

    // Update camera first so aim ray matches rendered crosshair frame-accurately
    this._updateTPSCamera(dt, raw.aimHeld);
    const { point: aimPt, onEnemy } = this._computeAimTarget();
    this.crosshairOnTarget = onEnemy;

    if (raw.reloadOrThrow) {
      this.player.triggerReloadOrAxe(this.cameraYaw, aimPt);
    }

    // Build player input structure matching src/player.js
    const pInput = {
      moveX: raw.moveX,
      moveY: raw.moveY,
      sprint: raw.sprint,
      fire: raw.fireHeld,
      aim: raw.aimHeld,
      jump: raw.jump,
      crouch: raw.crouch,
      dodge: raw.dodge
    };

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
        this._handleEnemyHitResult(enemy, res, 'SPIRIT CROSSBOW');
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
      }
    };

    const pEvents = this.player.update(
      dt,
      pInput,
      this.cameraYaw,
      aimPt,
      this.world,
      this.enemies.enemies,
      callbacks
    );

    if (pEvents.firedBolt) {
      this.triggerShake(0.055, 0.06);
    }

    // Resolve Melee Hits (Slot 2 Leviathan Axe / Slot 3 Twin Blades)
    if (pEvents.meleeHit) {
      const mh = pEvents.meleeHit;
      const weaponName = this.player.activeSlot === 3 ? 'TWIN BLADES' : 'LEVIATHAN AXE';
      for (const e of this.enemies.getAliveEnemies()) {
        const dx = e.position.x - this.player.position.x;
        const dz = e.position.z - this.player.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= mh.range + (e.radius || 0.6)) {
          const dot = dist > 0.01 ? (dx * mh.fwdX + dz * mh.fwdZ) / dist : 1;
          if (dot >= mh.arcDot) {
            const res = e.takeHit({
              attackerPos: this.player.position,
              damage: mh.dmg,
              stagger: mh.heavy ? 24 : 12,
              isHeadshot: false,
              isHeavy: mh.heavy,
              knockback: mh.heavy ? 1.4 : 0.7,
              audio: this.audio
            });
            this._handleEnemyHitResult(e, res, weaponName);
            this.triggerShake(mh.heavy ? 0.18 : 0.1, 0.1);
          }
        }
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

    // Update Enemies & Loot Crates
    this.enemies.update(dt, this.elapsed, this.player, callbacks);
    this.loot.update(dt, this.elapsed, this.player, this.audio);

    // Check Final Circle Void King Boss arrival when < 3 enemies remain!
    const aliveCount = this.enemies.getAliveCount();
    if (!this.enemies.voidKingSpawned && aliveCount <= 2) {
      const bossPos = new THREE.Vector3(
        this.world.zoneCenter.x + (Math.random() - 0.5) * 6,
        0,
        this.world.zoneCenter.z + (Math.random() - 0.5) * 6
      );
      this.enemies.spawnVoidKing(bossPos, this.audio);
      this.showBanner('FINAL CIRCLE · THE VOID KING DESCENDS!', 'boss');
      this.audio.setBossDrums(true, 0.25);
    }

    if (this.enemies.voidKing && this.enemies.voidKing.isAlive()) {
      const intensity = 1 - this.enemies.voidKing.hp / this.enemies.voidKing.maxHp;
      this.audio.setBossDrums(true, intensity);
    }

    // Check Player Defeat
    if (!this.player.isAlive()) {
      this._triggerDefeat();
      return;
    }

    // Update VFX, Enemy Floating Bars, HUD & Mini-Map Radar
    this.vfx.update(dt, this.camera, window.innerWidth, window.innerHeight);
    this.enemies.updateHudProjections(this.camera, window.innerWidth, window.innerHeight);
    this._updateHUD(dt, raw.aimHeld);
    this._drawMiniMap();

    this.renderer.render(this.scene, this.camera);
  }

  _updateTPSCamera(dt, isAiming) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const targetFov = isAiming ? 38 : isPortrait ? 65 : 60;
    const targetDist = isAiming ? 2.4 : isPortrait ? 4.85 : 4.2;
    const targetRight = isAiming ? 0.62 : 0.78;
    const targetHeight = (this.player.crouching ? 1.38 : 1.78) + (isAiming ? -0.1 : 0);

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

  _updateHUD(dt, isAiming) {
    // Banner fade
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.dom.centerBanner) {
        this.dom.centerBanner.classList.remove('show');
      }
    }

    // Hit marker fade
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0 && this.dom.hitMarker) {
        this.dom.hitMarker.classList.remove('active', 'headshot');
      }
    }

    // Red damage vignette
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer -= dt;
      this.dom.damageVignette?.classList.add('active');
    } else {
      this.dom.damageVignette?.classList.remove('active');
    }

    // Dynamic Center Crosshair (RED over enemies + spread bloom)
    if (this.dom.crosshair) {
      this.dom.crosshair.classList.toggle('on-target', this.crosshairOnTarget);
      this.dom.crosshair.classList.toggle('aiming', Boolean(isAiming));
      this.dom.crosshair.classList.toggle('moving', this.player.isMoving && !isAiming);
    }

    // Alive & Kills Counter
    const aliveTotal = this.enemies.getAliveCount() + 1; // Enemies + Player
    if (this.dom.aliveCount) this.dom.aliveCount.textContent = String(aliveTotal);
    if (this.dom.killsCount) this.dom.killsCount.textContent = String(this.kills);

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
      this.dom.armorTag.textContent = this.player.armorLevel > 0 ? `LV.${this.player.armorLevel}` : 'NO VEST';
    }

    // Medkit Button & Channel Progress
    if (this.dom.medkitCount) {
      this.dom.medkitCount.textContent = String(this.player.medkits);
    }
    if (this.dom.medkitChannel) {
      const channeling = this.player.medkitTimer > 0;
      this.dom.medkitChannel.classList.toggle('hidden', !channeling);
      if (channeling && this.dom.medkitFill) {
        const dur = this.player.medkitDuration || 0.8;
        const pct = ((dur - this.player.medkitTimer) / dur) * 100;
        this.dom.medkitFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      }
    }

    // 3 Weapon Slot Cards
    const slot = this.player.activeSlot;
    this.dom.controls.slot1?.classList.toggle('active', slot === 1);
    this.dom.controls.slot2?.classList.toggle('active', slot === 2);
    this.dom.controls.slot3?.classList.toggle('active', slot === 3);

    if (this.dom.slot1Ammo) {
      this.dom.slot1Ammo.textContent =
        this.player.reloadTimer > 0 ? 'RELOAD...' : `${this.player.ammo} / ${this.player.reserveAmmo}`;
    }
    if (this.dom.slot2Sub) {
      this.dom.slot2Sub.textContent =
        this.player.axeState === 'held' ? `LV.${this.player.weaponTier} READY` : 'RECALL [R]';
    }
    if (this.dom.slot3Sub) {
      this.dom.slot3Sub.textContent = `LV.${this.player.weaponTier} 4-HIT`;
    }
    if (this.dom.btnReloadLabel) {
      if (slot === 1) this.dom.btnReloadLabel.textContent = 'RELOAD';
      else if (slot === 2) this.dom.btnReloadLabel.textContent = this.player.axeState === 'held' ? 'THROW' : 'RECALL';
      else this.dom.btnReloadLabel.textContent = 'SLASH';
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

    // Circular radar background (ocean + grassy island)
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

    // Loot Crates (tiny green/gold squares)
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
        // Bright red pulsing gunfire indicator!
        ctx.fillStyle = '#ff2a44';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Subtle orange radar dot when within 28m
        const d = Math.hypot(e.x - this.player.position.x, e.z - this.player.position.z);
        if (d < 28) {
          ctx.fillStyle = 'rgba(255, 138, 60, 0.85)';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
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
    ctx.strokeStyle = '#ffbf36';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }
}
