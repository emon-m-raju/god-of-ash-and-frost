import { Game } from './game.js';

const dom = {
  container: document.getElementById('game-container'),
  hitVignette: document.getElementById('hit-vignette'),
  rageVignette: document.getElementById('rage-vignette'),
  parryFlash: document.getElementById('parry-flash'),
  rearThreat: document.getElementById('rear-threat-indicator'),
  achToast: document.getElementById('achievement-toast'),
  achToastTitle: document.getElementById('ach-toast-title'),
  achToastDesc: document.getElementById('ach-toast-desc'),
  rotateOverlay: document.getElementById('rotate-overlay'),
  dismissRotateBtn: document.getElementById('btn-dismiss-rotate'),
  worldOverlay: document.getElementById('world-overlay'),
  executePrompt: document.getElementById('execute-prompt'),
  interactPrompt: document.getElementById('interact-prompt'),
  reticle: document.getElementById('reticle'),
  hud: document.getElementById('hud'),

  hpText: document.getElementById('hp-text'),
  hpTrail: document.getElementById('hp-trail'),
  hpFill: document.getElementById('hp-fill'),
  rageLabel: document.getElementById('rage-label'),
  rageText: document.getElementById('rage-text'),
  rageFill: document.getElementById('rage-fill'),
  axeLevelBadge: document.getElementById('axe-level-badge'),
  weaponChip: document.getElementById('weapon-chip'),
  axeChip: document.getElementById('axe-chip'),
  runicChip: document.getElementById('runic-chip'),
  runicChipFill: document.getElementById('runic-chip-fill'),
  runicChipText: document.getElementById('runic-chip-text'),
  summonChip: document.getElementById('summon-chip'),
  summonChipFill: document.getElementById('summon-chip-fill'),
  summonChipText: document.getElementById('summon-chip-text'),
  rageChip: document.getElementById('rage-chip'),
  emberCount: document.getElementById('ember-count'),
  emberCountMobile: document.getElementById('ember-count-mobile'),

  threatRadar: document.getElementById('threat-radar'),
  radarCanvas: document.getElementById('radar-canvas'),

  waveLabel: document.getElementById('wave-label'),
  foesLabel: document.getElementById('foes-label'),
  trainingBar: document.getElementById('training-bar'),
  dummyAtkBtn: document.getElementById('btn-dummy-attack'),
  trainingFillBtn: document.getElementById('btn-training-fill'),
  trainingExitBtn: document.getElementById('btn-training-exit'),

  comboBadge: document.getElementById('combo-badge'),
  comboRank: document.getElementById('combo-rank'),
  comboTitle: document.getElementById('combo-title'),
  comboCount: document.getElementById('combo-count'),
  comboTimerFill: document.getElementById('combo-timer-fill'),

  bossHud: document.getElementById('boss-hud'),
  bossName: document.getElementById('boss-name'),
  bossStatusTag: document.getElementById('boss-status-tag'),
  bossHpTrail: document.getElementById('boss-hp-trail'),
  bossHpFill: document.getElementById('boss-hp-fill'),
  bossStunFill: document.getElementById('boss-stun-fill'),

  rpgMenuBtn: document.getElementById('btn-rpg-menu'),
  forgeHudBtn: document.getElementById('btn-forge-hud'),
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

  touchWeapon: document.getElementById('touch-weapon'),
  touchWeaponIcon: document.getElementById('touch-weapon-icon'),
  touchWeaponLabel: document.getElementById('touch-weapon-label'),
  touchNextAxe: document.getElementById('touch-next-axe'),
  touchSummon: document.getElementById('touch-summon'),
  touchSummonFill: document.getElementById('touch-summon-fill'),
  touchSummonLabel: document.getElementById('touch-summon-label'),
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
  recEndless: document.getElementById('rec-endless'),
  recBossRush: document.getElementById('rec-bossrush'),
  recScore: document.getElementById('rec-score'),
  recKills: document.getElementById('rec-kills'),
  diffBtns: {
    mortal: document.getElementById('diff-mortal'),
    warrior: document.getElementById('diff-warrior'),
    god: document.getElementById('diff-god')
  },
  modeCards: {
    rpg: document.getElementById('mode-rpg'),
    campaign: document.getElementById('mode-campaign'),
    bossrush: document.getElementById('mode-bossrush'),
    endless: document.getElementById('mode-endless'),
    training: document.getElementById('mode-training')
  },
  continueBtn: document.getElementById('btn-continue-rpg'),
  startBtn: document.getElementById('btn-start'),
  openForgeBtn: document.getElementById('btn-open-forge'),
  startTouchBtn: document.getElementById('btn-start-touch'),

  pauseScreen: document.getElementById('pause-screen'),
  sensitivitySlider: document.getElementById('sensitivity-slider'),
  pauseMuteBtn: document.getElementById('btn-pause-mute'),
  pauseTouchBtn: document.getElementById('btn-pause-touch'),
  pauseGfxBtn: document.getElementById('btn-pause-gfx'),
  pauseHapticsBtn: document.getElementById('btn-pause-haptics'),
  pauseTrainingControls: document.getElementById('pause-training-controls'),
  pauseDummyAtkBtn: document.getElementById('btn-pause-dummy-attack'),
  pauseTrainingFillBtn: document.getElementById('btn-pause-training-fill'),
  resumeBtn: document.getElementById('btn-resume'),
  pauseRestartBtn: document.getElementById('btn-pause-restart'),
  pauseMenuBtn: document.getElementById('btn-pause-menu'),

  gameoverScreen: document.getElementById('gameover-screen'),
  statWave: document.getElementById('stat-wave'),
  statKills: document.getElementById('stat-kills'),
  statParries: document.getElementById('stat-parries'),
  statScore: document.getElementById('stat-score'),
  restartBtn: document.getElementById('btn-restart'),
  gameoverMenuBtn: document.getElementById('btn-gameover-menu'),

  victoryScreen: document.getElementById('victory-screen'),
  vicCrest: document.getElementById('vic-crest'),
  vicHeading: document.getElementById('vic-heading'),
  vicSubtitle: document.getElementById('vic-subtitle'),
  vicWaves: document.getElementById('vic-waves'),
  vicParries: document.getElementById('vic-parries'),
  vicTime: document.getElementById('vic-time'),
  vicScore: document.getElementById('vic-score'),
  endlessBtn: document.getElementById('btn-endless'),
  victoryRestartBtn: document.getElementById('btn-victory-restart'),
  victoryMenuBtn: document.getElementById('btn-victory-menu'),

  shrineScreen: document.getElementById('shrine-screen'),
  shrineTitle: document.getElementById('shrine-title'),
  shrineEmbers: document.getElementById('shrine-embers'),
  shrineHp: document.getElementById('shrine-hp'),
  upCards: {
    sharpen: document.getElementById('up-sharpen'),
    armor: document.getElementById('up-armor'),
    runic: document.getElementById('up-runic')
  },
  shrineForgeBtn: document.getElementById('btn-shrine-forge'),
  shrineNextBtn: document.getElementById('btn-shrine-next'),

  forgeScreen: document.getElementById('forge-screen'),
  forgeEmbers: document.getElementById('forge-embers'),
  forgeEquippedAxe: document.getElementById('forge-equipped-axe'),
  forgeAxeLvLabel: document.getElementById('forge-axe-lv-label'),
  forgeAxeLvStats: document.getElementById('forge-axe-lv-stats'),
  forgeAxeLvVisual: document.getElementById('forge-axe-lv-visual'),
  btnUpgradeAxeLevel: document.getElementById('btn-upgrade-axe-level'),
  forgeAxeGrid: document.getElementById('forge-axe-grid'),
  forgeSkinGrid: document.getElementById('forge-skin-grid'),
  forgeAchCount: document.getElementById('forge-ach-count'),
  forgeAchGrid: document.getElementById('forge-achievements-grid'),
  forgeCloseBtn: document.getElementById('btn-forge-close'),

  rpgDrawer: document.getElementById('rpg-drawer'),
  drawerSubtitle: document.getElementById('drawer-subtitle'),
  drawerTabs: {
    map: document.getElementById('tab-map'),
    skills: document.getElementById('tab-skills'),
    quests: document.getElementById('tab-quests'),
    forge: document.getElementById('tab-forge')
  },
  rpgDrawerBody: document.getElementById('rpg-drawer-body'),
  drawerCloseBtn: document.getElementById('btn-drawer-close'),

  cutsceneOverlay: document.getElementById('cutscene-overlay'),
  cutsceneMirrorStage: document.getElementById('cutscene-mirror-stage'),
  cutsceneSpeaker: document.getElementById('cutscene-speaker'),
  cutsceneText: document.getElementById('cutscene-text'),
  cutsceneNextBtn: document.getElementById('btn-cutscene-next'),

  endingBlackScreen: document.getElementById('ending-black-screen'),
  endingFreeRoamBtn: document.getElementById('btn-ending-freeroam'),
  endingNgPlusBtn: document.getElementById('btn-ending-ngplus')
};

const game = new Game(dom);

// Difficulty & 4 Fighting Mode Selectors
for (const [diffKey, btn] of Object.entries(dom.diffBtns)) {
  btn.addEventListener('click', () => game.setDifficulty(diffKey));
}

for (const [modeKey, card] of Object.entries(dom.modeCards)) {
  card.addEventListener('click', () => game.setFightMode(modeKey));
  card.addEventListener('dblclick', () => {
    game.setFightMode(modeKey);
    game.startNewRun(true);
    game.syncSettingsUI();
  });
}

// Start / Continue / Restart / Menu Controls
dom.continueBtn.addEventListener('click', () => {
  game.startOpenWorld(true);
  game.syncSettingsUI();
});

dom.startBtn.addEventListener('click', () => {
  if (game.fightMode === 'rpg') {
    game.startOpenWorld(false);
  } else {
    game.startNewRun(true);
  }
  game.syncSettingsUI();
});

// HUD Interact Prompt & Compact RPG Slide-Out Drawer
dom.interactPrompt.addEventListener('click', (e) => {
  e.stopPropagation();
  game._tryInteract();
});
dom.rpgMenuBtn.addEventListener('click', () => game.openRpgDrawer('map'));
dom.drawerCloseBtn.addEventListener('click', () => game.closeRpgDrawer());
dom.drawerTabs.map.addEventListener('click', () => game.openRpgDrawer('map'));
dom.drawerTabs.skills.addEventListener('click', () => game.openRpgDrawer('skills'));
dom.drawerTabs.quests.addEventListener('click', () => game.openRpgDrawer('quests'));
dom.drawerTabs.forge.addEventListener('click', () => {
  game.closeRpgDrawer();
  game.openForge();
});

// Ending Cutscene & Black Screen Actions
dom.cutsceneNextBtn.addEventListener('click', () => game.advanceCutscene());
dom.endingFreeRoamBtn.addEventListener('click', () => game.continueFreeRoam());
dom.endingNgPlusBtn.addEventListener('click', () => game.startNewGamePlus());

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && game.mode === 'playing') {
    game.openRpgDrawer('map');
  } else if (e.code === 'KeyM' && game.mode === 'drawer') {
    game.closeRpgDrawer();
  }
});

dom.startTouchBtn.addEventListener('click', () => {
  game.startNewRun(false);
  game.syncSettingsUI();
});

dom.restartBtn.addEventListener('click', () => {
  game.startNewRun(null);
  game.syncSettingsUI();
});

dom.gameoverMenuBtn.addEventListener('click', () => game.returnToMenu());

dom.endlessBtn.addEventListener('click', () => {
  game.continueEndless();
  game.syncSettingsUI();
});

dom.victoryRestartBtn.addEventListener('click', () => {
  game.startNewRun(null);
  game.syncSettingsUI();
});

dom.victoryMenuBtn.addEventListener('click', () => game.returnToMenu());

// Training Arena Toolbar
dom.dummyAtkBtn.addEventListener('click', () => game.toggleDummyAttack());
dom.trainingFillBtn.addEventListener('click', () => game.fillTrainingResources());
dom.trainingExitBtn.addEventListener('click', () => game.returnToMenu());

// HUD Utility Buttons
dom.forgeHudBtn.addEventListener('click', () => game.openForge());
dom.gfxBtn.addEventListener('click', () => game.toggleQuality());
dom.muteBtn.addEventListener('click', () => game.toggleMute());
dom.touchToggleBtn.addEventListener('click', () => game.toggleTouchUI());
dom.pauseBtn.addEventListener('click', () => game.togglePause());

// Forge & Armory Controls (Title Screen, Shrine, HUD)
dom.openForgeBtn.addEventListener('click', () => game.openForge());
dom.shrineForgeBtn.addEventListener('click', () => game.openForge());
dom.btnUpgradeAxeLevel.addEventListener('click', () => game.upgradeAxeLevel());
dom.forgeCloseBtn.addEventListener('click', () => game.closeForge());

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
dom.pauseMenuBtn.addEventListener('click', () => game.returnToMenu());
dom.pauseMuteBtn.addEventListener('click', () => game.toggleMute());
dom.pauseTouchBtn.addEventListener('click', () => game.toggleTouchUI());
dom.pauseGfxBtn.addEventListener('click', () => game.toggleQuality());
dom.pauseHapticsBtn.addEventListener('click', () => game.toggleHaptics());
dom.pauseDummyAtkBtn.addEventListener('click', () => game.toggleDummyAttack());
dom.pauseTrainingFillBtn.addEventListener('click', () => {
  game.fillTrainingResources();
  game.resume();
});
dom.sensitivitySlider.addEventListener('input', (e) => {
  game.controls.setSensitivity(parseFloat(e.target.value));
});

game.syncSettingsUI();
game.startLoop();
