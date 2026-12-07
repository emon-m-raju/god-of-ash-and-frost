/**
 * Hybrid Dual Controls:
 * - Always-accessible On-Screen Fight Buttons & Virtual Joystick (Desktop + Mobile, toggleable UI: FULL / MINIMAL)
 * - Simultaneous Mouse (Pointer Lock + Click-and-Drag fallback) + Keyboard (WASD/Arrows, Q/E orbit, combat keys)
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
    this.touchOverride = true; // true = UI: FULL, false = UI: MINIMAL, null = FULL
    this.touchEnabled = true;

    // One-frame queued action triggers
    this.queuedActions = {
      light: false,
      heavy: false,
      axe: false,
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

    // Touch / Virtual Joystick state
    this.joyPointerId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyMoveX = 0;
    this.joyMoveY = 0;

    this.camPointerId = null;
    this.camLastX = 0;
    this.camLastY = 0;

    this.touchShieldHeld = false;
    this.shieldPointerId = null;

    this._bindKeyboard();
    this._bindMouse();
    this._bindTouchControls();
    this._protectHudButtons();
    this._syncTouchVisibility();
  }

  setGameplayActive(active) {
    this.isGameplayActive = active;
    if (!active) {
      this.keys.clear();
      this.touchShieldHeld = false;
      this._mouseDown = false;
      this._didDrag = false;
      this._resetJoystick();
      this.camPointerId = null;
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
    this._syncTouchVisibility();
    return this.touchEnabled;
  }

  setTouchOverride(val) {
    this.touchOverride = val === null ? true : val;
    this._syncTouchVisibility();
  }

  _syncTouchVisibility() {
    this.touchEnabled = this.touchOverride !== null ? this.touchOverride : true;
    this.el.touchControls.classList.remove('hidden');
    this.el.touchControls.classList.toggle('ui-minimal', !this.touchEnabled);
    this.el.desktopLegend.classList.toggle('hidden', this.isNativeTouch);
    const locked = document.pointerLockElement === this.canvas;
    if (this.el.pointerHint) {
      this.el.pointerHint.classList.toggle('hidden', this.isNativeTouch || locked || !this.isGameplayActive);
    }
    this.el.touchToggleBtn.classList.toggle('active', this.touchEnabled);
    this.el.touchToggleBtn.textContent = this.touchEnabled ? 'UI: FULL' : 'UI: MINIMAL';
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
    // Prevent top-right utility buttons & legend toggle from leaking clicks to the canvas
    const hudBtns = [
      this.el.gfxBtn,
      this.el.muteBtn,
      this.el.touchToggleBtn,
      this.el.pauseBtn,
      this.el.legendToggleBtn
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
      } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.queuedActions.runic = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.queuedActions.dodge = true;
      } else if (e.code === 'KeyG' || e.code === 'KeyX' || e.code === 'KeyC') {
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
      this.touchShieldHeld = false;
      this._mouseDown = false;
      this._didDrag = false;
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

  _bindTouchControls() {
    const joyZone = this.el.joystickZone;
    const joyBase = this.el.joystickBase;
    const joyKnob = this.el.joystickKnob;
    const camZone = this.el.cameraTouchZone;

    const updateStick = (clientX, clientY) => {
      const maxR = (joyBase.clientWidth || 110) * 0.4;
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
      if (mag < 0.12) {
        this.joyMoveX = 0;
        this.joyMoveY = 0;
      } else {
        this.joyMoveX = nx;
        this.joyMoveY = ny;
      }
    };

    for (const evt of ['mousedown', 'touchstart']) {
      joyZone.addEventListener(evt, (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
    }

    joyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      joyZone.setPointerCapture?.(e.pointerId);
      const rect = joyBase.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width * 0.5;
      this.joyOriginY = rect.top + rect.height * 0.5;
      updateStick(e.clientX, e.clientY);
    });

    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this._resetJoystick();
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);

    // Right-side camera swipe zone (for touch screens)
    camZone.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      e.preventDefault();
      if (this.camPointerId !== null) return;
      this.camPointerId = e.pointerId;
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
      camZone.setPointerCapture?.(e.pointerId);
    });

    camZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.camPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.camLastX;
      const dy = e.clientY - this.camLastY;
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
      const scale = 0.0052 * this.sensitivity;
      this.lookDeltaX += dx * scale;
      this.lookDeltaY += dy * scale;
    });

    const endCam = (e) => {
      if (e.pointerId === this.camPointerId) {
        this.camPointerId = null;
      }
    };
    camZone.addEventListener('pointerup', endCam);
    camZone.addEventListener('pointercancel', endCam);

    // Action Buttons — CRITICAL INPUT RULE: stopPropagation + preventDefault on pointerdown/mousedown/touchstart
    const bindTapBtn = (btn, actionKey) => {
      if (!btn) return;
      for (const evt of ['mousedown', 'touchstart']) {
        btn.addEventListener(evt, (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
      }
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('pressed');
        this.queuedActions[actionKey] = true;
      });
      const release = (e) => {
        if (e) e.stopPropagation();
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    };

    bindTapBtn(this.el.touchLight, 'light');
    bindTapBtn(this.el.touchHeavy, 'heavy');
    bindTapBtn(this.el.touchAxe, 'axe');
    bindTapBtn(this.el.touchRunic, 'runic');
    bindTapBtn(this.el.touchDodge, 'dodge');
    bindTapBtn(this.el.touchRage, 'rage');
    bindTapBtn(this.el.touchLock, 'lock');
    bindTapBtn(this.el.touchExecute, 'execute');

    // Shield Hold / Tap Parry Button
    const shieldBtn = this.el.touchShield;
    if (shieldBtn) {
      for (const evt of ['mousedown', 'touchstart']) {
        shieldBtn.addEventListener(evt, (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
      }
      shieldBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.shieldPointerId = e.pointerId;
        shieldBtn.setPointerCapture?.(e.pointerId);
        shieldBtn.classList.add('pressed');
        this.touchShieldHeld = true;
      });

      const endShield = (e) => {
        if (this.shieldPointerId !== null && e.pointerId !== this.shieldPointerId) return;
        this.shieldPointerId = null;
        shieldBtn.classList.remove('pressed');
        this.touchShieldHeld = false;
      };
      shieldBtn.addEventListener('pointerup', endShield);
      shieldBtn.addEventListener('pointercancel', endShield);
    }
  }

  _resetJoystick() {
    this.joyPointerId = null;
    this.joyMoveX = 0;
    this.joyMoveY = 0;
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
    this.queuedActions.runic = false;
    this.queuedActions.lock = false;
    this.queuedActions.execute = false;
    this.queuedActions.dodge = false;
    this.queuedActions.rage = false;
    this.queuedActions.pause = false;

    return frame;
  }
}
