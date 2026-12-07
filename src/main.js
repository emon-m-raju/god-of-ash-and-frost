import { Game } from './game.js';

const $ = (id) => document.getElementById(id);

const dom = {
  canvas: $('game-canvas'),
  calloutLayer: $('callout-layer'),
  enemyBars: $('enemy-bars'),
  hud: $('hud'),
  minimapCanvas: $('minimap-canvas'),
  aliveCount: $('alive-count'),
  killsCount: $('kills-count'),
  gfxBtn: $('btn-gfx'),
  settingsBtn: $('btn-settings'),

  crosshair: $('crosshair'),
  hitMarker: $('hit-marker'),
  killFeed: $('kill-feed'),
  centerBanner: $('center-banner'),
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
  medkitChannel: $('medkit-channel'),
  medkitFill: $('medkit-fill'),

  slot1Ammo: $('slot-1-ammo'),
  slot2Sub: $('slot-2-sub'),
  slot3Sub: $('slot-3-sub'),
  btnReloadLabel: $('btn-reload-label'),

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
    btnFire: $('btn-fire'),
    btnFireLeft: $('btn-fire-left'),
    btnAim: $('btn-aim'),
    btnJump: $('btn-jump'),
    btnCrouch: $('btn-crouch'),
    btnDodge: $('btn-dodge'),
    btnReload: $('btn-reload'),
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

// Top-Right Quick Controls: GFX & Settings
dom.gfxBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.setGraphicsFast(!game.fastMode);
});
dom.settingsBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.togglePause(true);
});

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
