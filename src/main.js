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
  hitMarker: $('hit-marker'),
  killFeed: $('kill-feed'),
  centerBanner: $('center-banner'),
  streakBanner: $('streak-banner'),
  zoneWarning: $('zone-warning'),
  damageVignette: $('damage-vignette'),

  bossHud: $('boss-hud'),
  bossName: $('boss-name'),
  bossHpFill: $('boss-hp-fill'),

  hpFill: $('hp-fill'),
  hpText: $('hp-text'),
  armorFill: $('armor-fill'),
  armorTag: $('armor-tag'),
  medkitCount: $('medkit-count'),

  slot1Ammo: $('slot-1-ammo'),
  slot2Sub: $('slot-2-sub'),
  slot3Sub: $('slot-3-sub'),
  heavyCd: $('heavy-cd'),
  pounceCd: $('pounce-cd'),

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
  pauseOverlay: $('pause-overlay'),
  resultOverlay: $('result-overlay'),
  resultTitle: $('result-title'),
  resultSubtitle: $('result-subtitle'),
  endingOverlay: $('ending-overlay'),
  endingSpeaker: $('ending-speaker'),
  endingText: $('ending-text'),
  mirrorOverlay: $('mirror-overlay'),
  mirrorCard: $('mirror-card'),
  blackEndOverlay: $('black-end-overlay'),
  endStats: $('end-stats'),

  controls: {
    joystickZone: $('touch-joystick'),
    joystickKnob: $('joystick-knob'),
    sprintLockTag: $('sprint-lock-tag'),
    btnAttack: $('btn-attack'),
    btnHeavy: $('btn-heavy'),
    btnPounce: $('btn-pounce'),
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

// Start Match
$('btn-start-match')?.addEventListener('click', () => game.startMatch());

// Hero Skin Selector (Title Screen & Settings Modal)
const skinButtons = document.querySelectorAll('[data-skin]');
skinButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-skin');
    game.setSkin(id);
    skinButtons.forEach((b) => b.classList.toggle('active', b.getAttribute('data-skin') === id));
  });
});

// Top-Right Quick Controls: Upgrade Armory, GFX & Settings
dom.upgradeBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.toggleUpgradeDrawer();
});
$('btn-close-upgrade')?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.toggleUpgradeDrawer(false);
});
dom.gfxBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.setGraphicsFast(!game.fastMode);
});
dom.settingsBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.togglePause(true);
});

// Live Armory Upgrade Cards
dom.upgDamageBtn?.addEventListener('click', () => game.buyArmoryUpgrade('damage'));
dom.upgVitalityBtn?.addEventListener('click', () => game.buyArmoryUpgrade('vitality'));
dom.upgPounceBtn?.addEventListener('click', () => game.buyArmoryUpgrade('pounce'));
dom.upgCritBtn?.addEventListener('click', () => game.buyArmoryUpgrade('crit'));

// Pause / Settings Modal Buttons
$('btn-resume')?.addEventListener('click', () => game.togglePause(false));
$('btn-restart')?.addEventListener('click', () => game.startMatch());

let muted = false;
$('btn-mute')?.addEventListener('click', (e) => {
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
$('btn-retry')?.addEventListener('click', () => game.startMatch());
$('btn-ending-next')?.addEventListener('click', () => game.skipEndingScene());
$('btn-end-replay')?.addEventListener('click', () => game.startMatch());
