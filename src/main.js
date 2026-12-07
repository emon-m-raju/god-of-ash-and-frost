import { Game } from './game.js';

const dom = {
  container: document.getElementById('game-container'),
  hitVignette: document.getElementById('hit-vignette'),
  rageVignette: document.getElementById('rage-vignette'),
  parryFlash: document.getElementById('parry-flash'),
  worldOverlay: document.getElementById('world-overlay'),
  executePrompt: document.getElementById('execute-prompt'),
  reticle: document.getElementById('reticle'),
  hud: document.getElementById('hud'),

  hpText: document.getElementById('hp-text'),
  hpTrail: document.getElementById('hp-trail'),
  hpFill: document.getElementById('hp-fill'),
  rageLabel: document.getElementById('rage-label'),
  rageText: document.getElementById('rage-text'),
  rageFill: document.getElementById('rage-fill'),
  axeChip: document.getElementById('axe-chip'),
  runicChip: document.getElementById('runic-chip'),
  runicChipFill: document.getElementById('runic-chip-fill'),
  runicChipText: document.getElementById('runic-chip-text'),
  rageChip: document.getElementById('rage-chip'),
  emberCount: document.getElementById('ember-count'),

  waveLabel: document.getElementById('wave-label'),
  foesLabel: document.getElementById('foes-label'),
  comboBadge: document.getElementById('combo-badge'),
  comboCount: document.getElementById('combo-count'),

  bossHud: document.getElementById('boss-hud'),
  bossName: document.getElementById('boss-name'),
  bossStatusTag: document.getElementById('boss-status-tag'),
  bossHpTrail: document.getElementById('boss-hp-trail'),
  bossHpFill: document.getElementById('boss-hp-fill'),
  bossStunFill: document.getElementById('boss-stun-fill'),

  gfxBtn: document.getElementById('btn-gfx'),
  muteBtn: document.getElementById('btn-mute'),
  touchToggleBtn: document.getElementById('btn-touch-toggle'),
  pauseBtn: document.getElementById('btn-pause'),

  bannerToast: document.getElementById('banner-toast'),
  bannerTitle: document.getElementById('banner-title'),
  bannerSub: document.getElementById('banner-sub'),
  pointerHint: document.getElementById('pointer-hint'),

  desktopLegend: document.getElementById('desktop-legend'),
  legendToggleBtn: document.getElementById('btn-legend-toggle'),
  legendBody: document.getElementById('legend-body'),

  touchControls: document.getElementById('touch-controls'),
  cameraTouchZone: document.getElementById('camera-touch-zone'),
  joystickZone: document.getElementById('joystick-zone'),
  joystickBase: document.getElementById('joystick-base'),
  joystickKnob: document.getElementById('joystick-knob'),

  touchRage: document.getElementById('touch-rage'),
  touchExecute: document.getElementById('touch-execute'),
  touchLock: document.getElementById('touch-lock'),
  touchRunic: document.getElementById('touch-runic'),
  touchRunicFill: document.getElementById('touch-runic-fill'),
  touchRunicLabel: document.getElementById('touch-runic-label'),
  touchAxe: document.getElementById('touch-axe'),
  touchAxeIcon: document.getElementById('touch-axe-icon'),
  touchAxeLabel: document.getElementById('touch-axe-label'),
  touchHeavy: document.getElementById('touch-heavy'),
  touchShield: document.getElementById('touch-shield'),
  touchDodge: document.getElementById('touch-dodge'),
  touchDodgeFill: document.getElementById('touch-dodge-fill'),
  touchLight: document.getElementById('touch-light'),

  startScreen: document.getElementById('start-screen'),
  startBtn: document.getElementById('btn-start'),
  startTouchBtn: document.getElementById('btn-start-touch'),

  pauseScreen: document.getElementById('pause-screen'),
  sensitivitySlider: document.getElementById('sensitivity-slider'),
  pauseMuteBtn: document.getElementById('btn-pause-mute'),
  pauseTouchBtn: document.getElementById('btn-pause-touch'),
  pauseGfxBtn: document.getElementById('btn-pause-gfx'),
  resumeBtn: document.getElementById('btn-resume'),
  pauseRestartBtn: document.getElementById('btn-pause-restart'),

  gameoverScreen: document.getElementById('gameover-screen'),
  statWave: document.getElementById('stat-wave'),
  statKills: document.getElementById('stat-kills'),
  statParries: document.getElementById('stat-parries'),
  statScore: document.getElementById('stat-score'),
  restartBtn: document.getElementById('btn-restart'),

  victoryScreen: document.getElementById('victory-screen'),
  vicWaves: document.getElementById('vic-waves'),
  vicParries: document.getElementById('vic-parries'),
  vicTime: document.getElementById('vic-time'),
  vicScore: document.getElementById('vic-score'),
  endlessBtn: document.getElementById('btn-endless'),
  victoryRestartBtn: document.getElementById('btn-victory-restart'),

  shrineScreen: document.getElementById('shrine-screen'),
  shrineTitle: document.getElementById('shrine-title'),
  shrineEmbers: document.getElementById('shrine-embers'),
  shrineHp: document.getElementById('shrine-hp'),
  upCards: {
    sharpen: document.getElementById('up-sharpen'),
    armor: document.getElementById('up-armor'),
    runic: document.getElementById('up-runic')
  },
  shrineNextBtn: document.getElementById('btn-shrine-next')
};

const game = new Game(dom);

// Start / Restart Controls
dom.startBtn.addEventListener('click', () => {
  game.startNewRun(true);
  game.syncSettingsUI();
});

dom.startTouchBtn.addEventListener('click', () => {
  game.startNewRun(false);
  game.syncSettingsUI();
});

dom.restartBtn.addEventListener('click', () => {
  game.startNewRun(null);
  game.syncSettingsUI();
});

dom.endlessBtn.addEventListener('click', () => {
  game.continueEndless();
  game.syncSettingsUI();
});

dom.victoryRestartBtn.addEventListener('click', () => {
  game.startNewRun(null);
  game.syncSettingsUI();
});

// HUD Utility Buttons
dom.gfxBtn.addEventListener('click', () => game.toggleQuality());
dom.muteBtn.addEventListener('click', () => game.toggleMute());
dom.touchToggleBtn.addEventListener('click', () => game.toggleTouchUI());
dom.pauseBtn.addEventListener('click', () => game.togglePause());

// Shrine Upgrade Cards & Continue
for (const [kind, btn] of Object.entries(dom.upCards)) {
  btn.addEventListener('click', () => game.buyUpgrade(kind));
}
dom.shrineNextBtn.addEventListener('click', () => game.closeShrine());

dom.legendToggleBtn.addEventListener('click', () => {
  const collapsed = dom.legendBody.classList.toggle('collapsed');
  dom.legendToggleBtn.textContent = collapsed ? '+' : '–';
});

// Pause Modal Controls
dom.resumeBtn.addEventListener('click', () => game.resume());
dom.pauseRestartBtn.addEventListener('click', () => {
  game.startNewRun(null);
  game.syncSettingsUI();
});
dom.pauseMuteBtn.addEventListener('click', () => game.toggleMute());
dom.pauseTouchBtn.addEventListener('click', () => game.toggleTouchUI());
dom.pauseGfxBtn.addEventListener('click', () => game.toggleQuality());
dom.sensitivitySlider.addEventListener('input', (e) => {
  game.controls.setSensitivity(parseFloat(e.target.value));
});

game.syncSettingsUI();
game.startLoop();

