/**
 * Hybrid Dual Controls + True Simultaneous Mobile Multi-Touch:
 * - Independent touch.identifier tracking so Left Thumb (Joystick), Right Thumb (Camera Swipe),
 *   and Fight Button taps/holds operate simultaneously with zero cross-talk or canvas bleed.
 * - Full Desktop Mouse (Pointer Lock + Click-and-Drag fallback) + Keyboard (WASD/Arrows, Q/E, 1/2/C/R/F/G/E/Shift/Space).
 */
export class ControlsManager {
  constructor(canvas, elements) {
    this.canvas = canvas;
    this.el = elements;

    this.keys = new Set();
    this.sensitivity = 1.0;
    this.isGameplayActive = false;

    this.isNativeTouch =
      ('ontouchstart' in window && navigator.maxTouchPoints > 0) ||
      window.matchMedia('(pointer: coarse)').matches;

    // Default to FULL UI on both desktop and mobile so on-screen fight buttons are always accessible
    let savedUi = null;
    try {
      savedUi = window.localStorage.getItem('god-of-ash-ui-full');
    } catch {
      savedUi = null;
    }
    this.touchOverride = savedUi === 'false' ? false : true;
    this.touchEnabled = this.touchOverride;

    // One-frame queued action triggers
    this.queuedActions = {
      light: false,
      heavy: false,
      axe: false,
      weapon: false,
      nextAxe: false,
      summon: false,
      runic: false,
      lock: false,
      execute: false,
      dodge: false,
      rage: false,
      pause: false
    };

    // Continuous camera delta accumulated per frame
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    // Desktop click-and-drag fallback state when Pointer Lock is not active
    this._mouseDown = false;
    this._mouseBtn = -1;
    this._dragStartX = 0;
    this._dragStartY = 0;
    this._dragLastX = 0;
    this._dragLastY = 0;
    this._didDrag = false;

    // Multi-touch independent identifiers (Touch API) + Desktop Mouse Joystick fallback
    this.joyTouchId = null;
    this.joyPointerId = null; // non-touch mouse drag on virtual stick
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyMoveX = 0;
    this.joyMoveY = 0;

    this.camTouchId = null;
    this.camLastX = 0;
    this.camLastY = 0;

    this.shieldTouchIds = new Set();
    this.shieldMouseHeld = false;
    this.touchShieldHeld = false;

    // Portrait orientation overlay state
    this._rotateDismissed = false;

    this._bindKeyboard();
    this._bindMouse();
    this._bindMultiTouchControls();
    this._protectHudButtons();
    this._bindOrientationCheck();
    this._syncTouchVisibility();
  }

  setGameplayActive(active) {
    this.isGameplayActive = active;
    if (!active) {
      this.keys.clear();
      this.shieldTouchIds.clear();
      this.shieldMouseHeld = false;
      this.touchShieldHeld = false;
      this.el.touchShield?.classList.remove('pressed');
      this._mouseDown = false;
      this._didDrag = false;
      this._resetJoystick();
      this.camTouchId = null;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    }
    this._syncTouchVisibility();
  }

  setSensitivity(val) {
    this.sensitivity = val;
  }

  toggleTouchUI() {
    this.touchOverride = !this.touchEnabled;
    try {
      window.localStorage.setItem('god-of-ash-ui-full', String(this.touchOverride));
    } catch {
      // ignore storage errors
    }
    this._syncTouchVisibility();
    return this.touchEnabled;
  }

  setTouchOverride(val) {
    this.touchOverride = val === null ? true : Boolean(val);
    try {
      window.localStorage.setItem('god-of-ash-ui-full', String(this.touchOverride));
    } catch {
      // ignore storage errors
    }
    this._syncTouchVisibility();
  }

  _syncTouchVisibility() {
    this.touchEnabled = this.touchOverride !== null ? this.touchOverride : true;
    this.el.touchControls.classList.remove('hidden');
    this.el.touchControls.classList.toggle('ui-minimal', !this.touchEnabled);
    this.el.desktopLegend.classList.toggle('hidden', this.isNativeTouch || window.innerWidth <= 900);
    const locked = document.pointerLockElement === this.canvas;
    if (this.el.pointerHint) {
      this.el.pointerHint.classList.toggle('hidden', this.isNativeTouch || locked || !this.isGameplayActive);
    }
    if (this.el.touchToggleBtn) {
      this.el.touchToggleBtn.classList.toggle('active', this.touchEnabled);
      this.el.touchToggleBtn.textContent = this.touchEnabled ? 'UI: FULL' : 'UI: MINIMAL';
    }
  }

  _bindOrientationCheck() {
    const checkOrientation = () => {
      this._syncTouchVisibility();
      if (!this.el.rotateOverlay) return;
      const isPortrait = window.innerHeight > window.innerWidth * 1.05;
      const isPhoneSized = window.innerWidth <= 900 && (this.isNativeTouch || window.innerWidth <= 620);
      if (!isPortrait) {
        // Auto-hide in landscape
        this.el.rotateOverlay.classList.add('hidden');
      } else if (isPhoneSized && !this._rotateDismissed) {
        this.el.rotateOverlay.classList.remove('hidden');
      } else {
        this.el.rotateOverlay.classList.add('hidden');
      }
    };

    if (this.el.dismissRotateBtn) {
      for (const evt of ['pointerdown', 'mousedown', 'touchstart']) {
        this.el.dismissRotateBtn.addEventListener(evt, (e) => e.stopPropagation());
      }
      this.el.dismissRotateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._rotateDismissed = true;
        this.el.rotateOverlay?.classList.add('hidden');
      });
    }

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    checkOrientation();
  }

  requestPointerLockIfDesktop() {
    if (this.isNativeTouch || !this.isGameplayActive) return;
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Ignore browsers/iframes blocking pointer lock; click-and-drag fallback handles camera
      }
    }
  }

  _protectHudButtons() {
    // Prevent utility buttons, training bar buttons & status chips from leaking clicks to canvas
    const hudBtns = [
      this.el.gfxBtn,
      this.el.muteBtn,
      this.el.touchToggleBtn,
      this.el.forgeHudBtn,
      this.el.pauseBtn,
      this.el.legendToggleBtn,
      this.el.weaponChip,
      this.el.axeLevelBadge,
      this.el.dummyAtkBtn,
      this.el.trainingFillBtn,
      this.el.trainingExitBtn
    ];
    for (const btn of hudBtns) {
      if (!btn) continue;
      for (const evt of ['pointerdown', 'mousedown', 'touchstart']) {
        btn.addEventListener(evt, (e) => {
          e.stopPropagation();
        });
      }
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && this.isGameplayActive) e.preventDefault();
      if (e.repeat) {
        this.keys.add(e.code);
        return;
      }
      this.keys.add(e.code);

      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.queuedActions.pause = true;
        return;
      }

      if (!this.isGameplayActive) return;

      if (e.code === 'KeyF') {
        this.queuedActions.heavy = true;
      } else if (e.code === 'KeyR') {
        this.queuedActions.axe = true;
      } else if (e.code === 'Digit2' || e.code === 'Numpad2' || e.code === 'KeyC') {
        this.queuedActions.weapon = true;
      } else if (e.code === 'Digit3' || e.code === 'Numpad3' || e.code === 'KeyV') {
        this.queuedActions.nextAxe = true;
      } else if (e.code === 'Digit4' || e.code === 'Numpad4' || e.code === 'KeyZ') {
        this.queuedActions.summon = true;
      } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.queuedActions.runic = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.queuedActions.dodge = true;
      } else if (e.code === 'KeyG' || e.code === 'KeyX') {
        this.queuedActions.rage = true;
      } else if (e.code === 'Tab') {
        this.queuedActions.lock = true;
      } else if (e.code === 'KeyE') {
        this.queuedActions.execute = true;
      } else if (e.code === 'KeyH') {
        this.el.legendBody?.classList.toggle('collapsed');
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.shieldTouchIds.clear();
      this.shieldMouseHeld = false;
      this.touchShieldHeld = false;
      this.el.touchShield?.classList.remove('pressed');
      this._mouseDown = false;
      this._didDrag = false;
      this._resetJoystick();
      this.camTouchId = null;
    });
  }

  _bindMouse() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('auxclick', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.isGameplayActive) return;
      if (e.button === 0) {
        this._mouseDown = true;
        this._mouseBtn = 0;
        this._dragStartX = e.clientX;
        this._dragStartY = e.clientY;
        this._dragLastX = e.clientX;
        this._dragLastY = e.clientY;
        this._didDrag = false;

        if (document.pointerLockElement === this.canvas) {
          this.queuedActions.light = true;
        } else {
          this.requestPointerLockIfDesktop();
        }
      } else if (e.button === 1) {
        e.preventDefault();
        this.queuedActions.lock = true;
      } else if (e.button === 2) {
        e.preventDefault();
        this.queuedActions.heavy = true;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isGameplayActive) return;
      if (document.pointerLockElement === this.canvas) {
        const scale = 0.0024 * this.sensitivity;
        this.lookDeltaX += e.movementX * scale;
        this.lookDeltaY += e.movementY * scale;
      } else if (this._mouseDown && this._mouseBtn === 0) {
        const totalDist = Math.hypot(e.clientX - this._dragStartX, e.clientY - this._dragStartY);
        if (totalDist > 5) {
          this._didDrag = true;
        }
        if (this._didDrag) {
          const dx = e.clientX - this._dragLastX;
          const dy = e.clientY - this._dragLastY;
          const scale = 0.0045 * this.sensitivity;
          this.lookDeltaX += dx * scale;
          this.lookDeltaY += dy * scale;
        }
        this._dragLastX = e.clientX;
        this._dragLastY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this._mouseDown && e.button === 0) {
        if (this.isGameplayActive && document.pointerLockElement !== this.canvas && !this._didDrag) {
          this.queuedActions.light = true;
        }
        this._mouseDown = false;
        this._didDrag = false;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (this.el.pointerHint) {
        this.el.pointerHint.classList.toggle('hidden', locked || this.isNativeTouch || !this.isGameplayActive);
      }
    });
  }

  _bindMultiTouchControls() {
    const joyZone = this.el.joystickZone;
    const joyBase = this.el.joystickBase;
    const joyKnob = this.el.joystickKnob;
    const camZone = this.el.cameraTouchZone;

    const updateStick = (clientX, clientY) => {
      const maxR = (joyBase.clientWidth || 110) * 0.42;
      let dx = clientX - this.joyOriginX;
      let dy = clientY - this.joyOriginY;
      const len = Math.hypot(dx, dy);
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

      const nx = dx / maxR;
      const ny = -dy / maxR; // screen up = forward (+1)
      const mag = Math.hypot(nx, ny);
      if (mag < 0.1) {
        this.joyMoveX = 0;
        this.joyMoveY = 0;
      } else {
        this.joyMoveX = nx;
        this.joyMoveY = ny;
      }
    };

    // --- 1. Virtual Thumbstick: True Touch-Identifier Tracking + Desktop Mouse Drag ---
    joyZone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.joyTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.joyTouchId = t.identifier;
        const rect = joyBase.getBoundingClientRect();
        this.joyOriginX = rect.left + rect.width * 0.5;
        this.joyOriginY = rect.top + rect.height * 0.5;
        joyBase.classList.add('active');
        updateStick(t.clientX, t.clientY);
      },
      { passive: false }
    );

    // Desktop mouse drag support on virtual joystick
    joyZone.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    joyZone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return; // Handled cleanly by touchstart
      e.preventDefault();
      e.stopPropagation();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      joyZone.setPointerCapture?.(e.pointerId);
      const rect = joyBase.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width * 0.5;
      this.joyOriginY = rect.top + rect.height * 0.5;
      joyBase.classList.add('active');
      updateStick(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    const endMouseJoy = (e) => {
      if (e.pointerType === 'touch' || e.pointerId !== this.joyPointerId) return;
      this._resetJoystick();
    };
    joyZone.addEventListener('pointerup', endMouseJoy);
    joyZone.addEventListener('pointercancel', endMouseJoy);

    // --- 2. Right-Side Camera Swipe Zone (Independent touch.identifier) ---
    const startCamTouch = (e) => {
      if (!this.isGameplayActive) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) continue;
        if (this.camTouchId === null) {
          e.preventDefault();
          this.camTouchId = t.identifier;
          this.camLastX = t.clientX;
          this.camLastY = t.clientY;
          break;
        }
      }
    };

    camZone.addEventListener('touchstart', startCamTouch, { passive: false });
    // Also allow swiping directly on canvas on touch screens (e.g., if UI: MINIMAL is toggled on mobile/tablet)
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.isGameplayActive) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joyTouchId) continue;
          if (this.camTouchId === null) {
            e.preventDefault();
            this.camTouchId = t.identifier;
            this.camLastX = t.clientX;
            this.camLastY = t.clientY;
            break;
          }
        }
      },
      { passive: false }
    );

    // Global window touchmove/touchend/touchcancel resolves BOTH joyTouchId and camTouchId simultaneously!
    window.addEventListener(
      'touchmove',
      (e) => {
        let handled = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joyTouchId) {
            updateStick(t.clientX, t.clientY);
            handled = true;
          } else if (t.identifier === this.camTouchId) {
            const dx = t.clientX - this.camLastX;
            const dy = t.clientY - this.camLastY;
            this.camLastX = t.clientX;
            this.camLastY = t.clientY;
            const scale = 0.0054 * this.sensitivity;
            this.lookDeltaX += dx * scale;
            this.lookDeltaY += dy * scale;
            handled = true;
          }
        }
        if (handled && this.isGameplayActive) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    const endGlobalTouches = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          this._resetJoystick();
        }
        if (t.identifier === this.camTouchId) {
          this.camTouchId = null;
        }
        if (this.shieldTouchIds.has(t.identifier)) {
          this.shieldTouchIds.delete(t.identifier);
          this._syncShieldHeldState();
        }
      }
    };
    window.addEventListener('touchend', endGlobalTouches, { passive: true });
    window.addEventListener('touchcancel', endGlobalTouches, { passive: true });

    // --- 3. On-Screen Fight Buttons (Multi-touch safe + Desktop mouse safe, zero canvas bleed) ---
    const bindTapBtn = (btn, actionKey) => {
      if (!btn) return;
      btn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          btn.classList.add('pressed');
          this.queuedActions[actionKey] = true;
        },
        { passive: false }
      );
      const endTouchBtn = (e) => {
        e.stopPropagation();
        btn.classList.remove('pressed');
      };
      btn.addEventListener('touchend', endTouchBtn, { passive: false });
      btn.addEventListener('touchcancel', endTouchBtn, { passive: false });

      btn.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return; // Handled by touchstart
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('pressed');
        this.queuedActions[actionKey] = true;
      });
      const releaseMouse = (e) => {
        if (e && e.pointerType === 'touch') return;
        if (e) e.stopPropagation();
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', releaseMouse);
      btn.addEventListener('pointercancel', releaseMouse);
      btn.addEventListener('pointerleave', releaseMouse);
    };

    bindTapBtn(this.el.touchLight, 'light');
    bindTapBtn(this.el.touchHeavy, 'heavy');
    bindTapBtn(this.el.touchAxe, 'axe');
    bindTapBtn(this.el.touchWeapon, 'weapon');
    bindTapBtn(this.el.touchNextAxe, 'nextAxe');
    bindTapBtn(this.el.touchSummon, 'summon');
    bindTapBtn(this.el.touchRunic, 'runic');
    bindTapBtn(this.el.touchDodge, 'dodge');
    bindTapBtn(this.el.touchRage, 'rage');
    bindTapBtn(this.el.touchLock, 'lock');
    bindTapBtn(this.el.touchExecute, 'execute');

    // Also allow clicking the top-left weapon chip & axe badge to switch weapon / cycle unlocked axes!
    if (this.el.weaponChip) {
      this.el.weaponChip.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isGameplayActive) this.queuedActions.weapon = true;
      });
    }
    if (this.el.axeLevelBadge) {
      this.el.axeLevelBadge.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isGameplayActive) this.queuedActions.nextAxe = true;
      });
    }

    // --- 4. Shield Hold / Tap Parry Button (tracks specific touch.identifier) ---
    const shieldBtn = this.el.touchShield;
    if (shieldBtn) {
      shieldBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          for (let i = 0; i < e.changedTouches.length; i++) {
            this.shieldTouchIds.add(e.changedTouches[i].identifier);
          }
          this._syncShieldHeldState();
        },
        { passive: false }
      );
      const endShieldTouch = (e) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          this.shieldTouchIds.delete(e.changedTouches[i].identifier);
        }
        this._syncShieldHeldState();
      };
      shieldBtn.addEventListener('touchend', endShieldTouch, { passive: false });
      shieldBtn.addEventListener('touchcancel', endShieldTouch, { passive: false });

      shieldBtn.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      shieldBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.preventDefault();
        e.stopPropagation();
        shieldBtn.setPointerCapture?.(e.pointerId);
        this.shieldMouseHeld = true;
        this._syncShieldHeldState();
      });
      const endShieldMouse = (e) => {
        if (e.pointerType === 'touch') return;
        this.shieldMouseHeld = false;
        this._syncShieldHeldState();
      };
      shieldBtn.addEventListener('pointerup', endShieldMouse);
      shieldBtn.addEventListener('pointercancel', endShieldMouse);
    }
  }

  _syncShieldHeldState() {
    this.touchShieldHeld = this.shieldTouchIds.size > 0 || this.shieldMouseHeld;
    this.el.touchShield?.classList.toggle('pressed', this.touchShieldHeld);
  }

  _resetJoystick() {
    this.joyTouchId = null;
    this.joyPointerId = null;
    this.joyMoveX = 0;
    this.joyMoveY = 0;
    this.el.joystickBase?.classList.remove('active');
    if (this.el.joystickKnob) {
      this.el.joystickKnob.style.transform = 'translate(-50%, -50%)';
    }
  }

  consumeFrameInput(dt) {
    // WASD + Arrow Keys Movement + Virtual Thumbstick
    let moveX = this.joyMoveX;
    let moveY = this.joyMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    // Q / E keyboard camera orbit
    const keyTurnSpeed = 2.25 * this.sensitivity;
    if (this.keys.has('KeyQ')) {
      this.lookDeltaX -= keyTurnSpeed * dt;
    }
    if (this.keys.has('KeyE')) {
      this.lookDeltaX += keyTurnSpeed * dt;
    }

    const frame = {
      moveX,
      moveY,
      lookX: this.lookDeltaX,
      lookY: this.lookDeltaY,
      shield: this.touchShieldHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      light: this.queuedActions.light,
      heavy: this.queuedActions.heavy,
      axe: this.queuedActions.axe,
      weapon: this.queuedActions.weapon,
      nextAxe: this.queuedActions.nextAxe,
      summon: this.queuedActions.summon,
      runic: this.queuedActions.runic,
      lock: this.queuedActions.lock,
      execute: this.queuedActions.execute,
      dodge: this.queuedActions.dodge,
      rage: this.queuedActions.rage,
      pause: this.queuedActions.pause
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.queuedActions.light = false;
    this.queuedActions.heavy = false;
    this.queuedActions.axe = false;
    this.queuedActions.weapon = false;
    this.queuedActions.nextAxe = false;
    this.queuedActions.summon = false;
    this.queuedActions.runic = false;
    this.queuedActions.lock = false;
    this.queuedActions.execute = false;
    this.queuedActions.dodge = false;
    this.queuedActions.rage = false;
    this.queuedActions.pause = false;

    return frame;
  }
}
