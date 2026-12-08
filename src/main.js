import { Game } from './game.js';

const $ = (id) => document.getElementById(id);

const dom = {
  canvas: $('game-canvas'),
  calloutLayer: $('callout-layer'),
  enemyBars: $('enemy-bars'),
  hud: $('hud'),
  minimapCanvas: $('minimap-canvas'),
  waveCount: $('wave-count'),
  aliveCount: $('alive-count'),
  killsCount: $('kills-count'),
  shardsCount: $('shards-count'),
  upgradeBtn: $('btn-upgrade'),
  upgradeBadge: $('upgrade-badge'),
  gfxBtn: $('btn-gfx'),
  settingsBtn: $('btn-settings'),

  crosshair: $('crosshair'),
  damageArc: $('damage-arc'),
  hitMarker: $('hit-marker'),
  killFeed: $('kill-feed'),
  centerBanner: $('center-banner'),
  streakBanner: $('streak-banner'),
  zoneWarning: $('zone-warning'),
  damageVignette: $('damage-vignette'),

  bossHud: $('boss-hud'),
  bossName: $('boss-name'),
  bossHpFill: $('boss-hp-fill'),

  buffBar: $('buff-bar'),
  hpFill: $('hp-fill'),
  hpText: $('hp-text'),
  armorFill: $('armor-fill'),
  armorTag: $('armor-tag'),
  medkitCount: $('medkit-count'),

  slot1Ammo: $('slot-1-ammo'),
  slot2Sub: $('slot-2-sub'),
  slot3Sub: $('slot-3-sub'),
  attackBtnLabel: $('attack-btn-label'),
  heavyCd: $('heavy-cd'),
  pounceCd: $('pounce-cd'),
  warCryCd: $('warcry-cd'),
  ultPct: $('ult-pct'),

  upgradeDrawer: $('upgrade-drawer'),
  drawerShards: $('drawer-shards'),
  upgDamageBtn: $('upg-damage'),
  upgDamageLv: $('upg-damage-lv'),
  upgDamageCost: $('upg-damage-cost'),
  upgVitalityBtn: $('upg-vitality'),
  upgVitalityLv: $('upg-vitality-lv'),
  upgVitalityCost: $('upg-vitality-cost'),
  upgPounceBtn: $('upg-pounce'),
  upgPounceLv: $('upg-pounce-lv'),
  upgPounceCost: $('upg-pounce-cost'),
  upgCritBtn: $('upg-crit'),
  upgCritLv: $('upg-crit-lv'),
  upgCritCost: $('upg-crit-cost'),

  titleOverlay: $('title-overlay'),
  titleRankTier: $('title-rank-tier'),
  titleRankRp: $('title-rank-rp'),
  titleRankFill: $('title-rank-fill'),
  pauseOverlay: $('pause-overlay'),
  resultOverlay: $('result-overlay'),
  resultTitle: $('result-title'),
  resultMvp: $('result-mvp'),
  resultSubtitle: $('result-subtitle'),
  resultScorecard: $('result-scorecard'),
  resultRankText: $('result-rank-text'),
  endingOverlay: $('ending-overlay'),
  endingSpeaker: $('ending-speaker'),
  endingText: $('ending-text'),
  mirrorOverlay: $('mirror-overlay'),
  mirrorCard: $('mirror-card'),
  blackEndOverlay: $('black-end-overlay'),
  victoryMvp: $('victory-mvp'),
  endStats: $('end-stats'),
  victoryScorecard: $('victory-scorecard'),
  victoryRankText: $('victory-rank-text'),

  controls: {
    joystickZone: $('touch-joystick'),
    joystickKnob: $('joystick-knob'),
    sprintLockTag: $('sprint-lock-tag'),
    btnAttack: $('btn-attack'),
    btnHeavy: $('btn-heavy'),
    btnPounce: $('btn-pounce'),
    btnWarCry: $('btn-warcry'),
    btnUltimate: $('btn-ultimate'),
    btnQuickShot: $('btn-quickshot'),
    btnDodge: $('btn-dodge'),
    btnExecute: $('btn-execute'),
    btnMedkit: $('btn-medkit'),
    slot1: $('slot-1'),
    slot2: $('slot-2'),
    slot3: $('slot-3')
  }
};

const game = new Game(dom);

let _rotT1 = null;
let _rotT2 = null;
const syncViewportAndControls = () => {
  game.resize();
  game.controls.refreshLayout?.();
  clearTimeout(_rotT1);
  clearTimeout(_rotT2);
  _rotT1 = setTimeout(() => {
    game.resize();
    game.controls.refreshLayout?.();
  }, 120);
  _rotT2 = setTimeout(() => {
    game.resize();
    game.controls.refreshLayout?.();
  }, 350);
};
window.addEventListener('resize', syncViewportAndControls);
window.addEventListener('orientationchange', syncViewportAndControls);
window.visualViewport?.addEventListener('resize', syncViewportAndControls);

const stopDown = (el) => {
  el?.addEventListener('pointerdown', (e) => e.stopPropagation());
};

// Start Match
stopDown($('btn-start-match'));
$('btn-start-match')?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.startMatch();
});

// Match Mode Selector (Battle Royale Island / Horde Gauntlet / Boss Duel)
const modeButtons = document.querySelectorAll('[data-mode]');
modeButtons.forEach((btn) => {
  stopDown(btn);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = btn.getAttribute('data-mode');
    game.setMode(id);
    modeButtons.forEach((b) => b.classList.toggle('active', b.getAttribute('data-mode') === id));
  });
});

// Hero Skin Selector (Title Screen & Settings Modal)
const skinButtons = document.querySelectorAll('[data-skin]');
skinButtons.forEach((btn) => {
  stopDown(btn);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = btn.getAttribute('data-skin');
    game.setSkin(id);
    skinButtons.forEach((b) => b.classList.toggle('active', b.getAttribute('data-skin') === id));
  });
});

// Top-Right Quick Controls: Upgrade Armory, GFX & Settings
stopDown(dom.upgradeBtn);
dom.upgradeBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.toggleUpgradeDrawer();
});
stopDown($('btn-close-upgrade'));
$('btn-close-upgrade')?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.toggleUpgradeDrawer(false);
});
stopDown(dom.gfxBtn);
dom.gfxBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.setGraphicsFast(!game.fastMode);
});
stopDown(dom.settingsBtn);
dom.settingsBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.togglePause(true);
});

// Live Armory Upgrade Cards
stopDown(dom.upgDamageBtn);
stopDown(dom.upgVitalityBtn);
stopDown(dom.upgPounceBtn);
stopDown(dom.upgCritBtn);
dom.upgDamageBtn?.addEventListener('click', (e) => { e.stopPropagation(); game.buyArmoryUpgrade('damage'); });
dom.upgVitalityBtn?.addEventListener('click', (e) => { e.stopPropagation(); game.buyArmoryUpgrade('vitality'); });
dom.upgPounceBtn?.addEventListener('click', (e) => { e.stopPropagation(); game.buyArmoryUpgrade('pounce'); });
dom.upgCritBtn?.addEventListener('click', (e) => { e.stopPropagation(); game.buyArmoryUpgrade('crit'); });

// Pause / Settings Modal Buttons
stopDown($('btn-resume'));
stopDown($('btn-restart'));
stopDown($('btn-mute'));
$('btn-resume')?.addEventListener('click', (e) => { e.stopPropagation(); game.togglePause(false); });
$('btn-restart')?.addEventListener('click', (e) => { e.stopPropagation(); game.startMatch(); });

let muted = false;
$('btn-mute')?.addEventListener('click', (e) => {
  e.stopPropagation();
  muted = !muted;
  game.setMuted(muted);
  e.currentTarget.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
});

$('sens-slider')?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  game.setSensitivity(val);
  const label = $('sens-value');
  if (label) label.textContent = `${val.toFixed(1)}x`;
});

// Defeat / Ending Restart Buttons
stopDown($('btn-retry'));
stopDown($('btn-ending-next'));
stopDown($('btn-end-replay'));
stopDown($('btn-next-rank'));
$('btn-retry')?.addEventListener('click', (e) => { e.stopPropagation(); game.startMatch(); });
$('btn-ending-next')?.addEventListener('click', (e) => { e.stopPropagation(); game.skipEndingScene(); });
$('btn-end-replay')?.addEventListener('click', (e) => { e.stopPropagation(); game.startMatch(); });
$('btn-next-rank')?.addEventListener('click', (e) => { e.stopPropagation(); game.startNextRankMatch(); });
