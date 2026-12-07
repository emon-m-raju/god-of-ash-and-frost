/**
 * Authentic Free Fire / PUBG Hybrid Controls:
 *  - PC / Laptop: WASD, Shift (Sprint), Space (Jump), C (Crouch/Slide), Alt/Q (Dodge),
 *    LMB (Fire/Attack), RMB (ADS Aim Zoom), R (Reload / Axe Throw), H/E (Medkit), 1/2/3 (Weapon Slots),
 *    Mouse Pointer Lock + Click-Drag fallback.
 *  - Mobile Multi-Touch: Independent touch.identifier tracking so Left Thumb steers Virtual Joystick
 *    (with Auto-Sprint Lock when pushed upward) while Right Thumb simultaneously rotates the camera
 *    OR presses Fire, Aim, Jump, Crouch, Dodge, Reload/Throw, Medkit, and Weapon Slots with zero bleed.
 */
export class Controls {
  constructor(canvas, ui = {}) {
    this.canvas = canvas;
    this.ui = ui;

    this.keys = new Set();
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
    this.autoSprint = false;

    this.fireHeld = false;
    this.aimHeld = false;
    this.mobileAimToggle = false;

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.pointerLocked = false;
    this.draggingMouse = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.sensitivity = 1.0;

    // Independent touch identifiers for true simultaneous multi-touch
    this.joyTouchId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyX = 0;
    this.joyY = 0;
    this.cameraTouchId = null;
    this.lastCamTouchX = 0;
    this.lastCamTouchY = 0;

    this.actions = {
      jump: false,
      crouch: false,
      dodge: false,
      reloadOrThrow: false,
      medkit: false,
      slot: 0, // 1, 2, or 3
      pause: false
    };

    this._bindKeyboard();
    this._bindMouse();
    this._bindTouchCamera();
    this._bindVirtualJoystick();
    this._bindButtons();
  }

  setSensitivity(val) {
    this.sensitivity = Math.max(0.4, Math.min(2.4, Number(val) || 1.0));
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat && ['Space', 'KeyC', 'AltLeft', 'AltRight', 'KeyQ', 'KeyR', 'KeyH', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'Escape'].includes(e.code)) {
        return;
      }
      this.keys.add(e.code);

      if (e.code === 'Space') {
        e.preventDefault();
        this.actions.jump = true;
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.actions.crouch = true;
      } else if (e.code === 'AltLeft' || e.code === 'AltRight' || e.code === 'KeyQ') {
        e.preventDefault();
        this.actions.dodge = true;
      } else if (e.code === 'KeyR') {
        this.actions.reloadOrThrow = true;
      } else if (e.code === 'KeyH' || e.code === 'KeyE') {
        this.actions.medkit = true;
      } else if (e.code === 'Digit1') {
        this.actions.slot = 1;
      } else if (e.code === 'Digit2') {
        this.actions.slot = 2;
      } else if (e.code === 'Digit3') {
        this.actions.slot = 3;
      } else if (e.code === 'Escape') {
        this.actions.pause = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.fireHeld = false;
      this.aimHeld = false;
      this.draggingMouse = false;
    });
  }

  _bindMouse() {
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.fireHeld = true;
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            const p = this.canvas.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Pointer lock may be unavailable or blocked; click-drag fallback handles look
          }
        }
        this.draggingMouse = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      } else if (e.button === 2) {
        this.aimHeld = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.fireHeld = false;
        this.draggingMouse = false;
      } else if (e.button === 2) {
        this.aimHeld = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.lookDeltaX += e.movementX * 0.0024 * this.sensitivity;
        this.lookDeltaY += e.movementY * 0.0021 * this.sensitivity;
      } else if (this.draggingMouse) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.lookDeltaX += dx * 0.0042 * this.sensitivity;
        this.lookDeltaY += dy * 0.0036 * this.sensitivity;
      }
    });
  }

  _bindTouchCamera() {
    this.canvas.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (this.cameraTouchId === null && t.identifier !== this.joyTouchId) {
          this.cameraTouchId = t.identifier;
          this.lastCamTouchX = t.clientX;
          this.lastCamTouchY = t.clientY;
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (this.cameraTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.cameraTouchId) {
          e.preventDefault();
          const dx = t.clientX - this.lastCamTouchX;
          const dy = t.clientY - this.lastCamTouchY;
          this.lastCamTouchX = t.clientX;
          this.lastCamTouchY = t.clientY;
          this.lookDeltaX += dx * 0.0056 * this.sensitivity;
          this.lookDeltaY += dy * 0.0045 * this.sensitivity;
        }
      }
    }, { passive: false });

    const endCam = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.cameraTouchId) {
          this.cameraTouchId = null;
        }
      }
    };
    this.canvas.addEventListener('touchend', endCam, { passive: true });
    this.canvas.addEventListener('touchcancel', endCam, { passive: true });
  }

  _bindVirtualJoystick() {
    const zone = this.ui.joystickZone;
    const knob = this.ui.joystickKnob;
    const sprintTag = this.ui.sprintLockTag;
    if (!zone || !knob) return;

    const maxR = 44;

    const updateStick = (clientX, clientY) => {
      const dx = clientX - this.joyOriginX;
      const dy = clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;

      knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

      const dead = 6;
      if (dist < dead) {
        this.joyX = 0;
        this.joyY = 0;
        this.autoSprint = false;
      } else {
        this.joyX = kx / maxR;
        this.joyY = -ky / maxR; // Up = +1 forward
        // Free Fire / PUBG Auto-Sprint when pushing thumbstick fully forward!
        this.autoSprint = this.joyY > 0.84;
      }
      if (sprintTag) {
        sprintTag.classList.toggle('active', this.autoSprint);
      }
    };

    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.joyTouchId = t.identifier;
      const rect = zone.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width / 2;
      this.joyOriginY = rect.top + rect.height / 2;
      updateStick(t.clientX, t.clientY);
    }, { passive: false });

    zone.addEventListener('touchmove', (e) => {
      if (this.joyTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          e.preventDefault();
          e.stopPropagation();
          updateStick(t.clientX, t.clientY);
        }
      }
    }, { passive: false });

    const releaseStick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.joyX = 0;
          this.joyY = 0;
          this.autoSprint = false;
          knob.style.transform = 'translate3d(0px, 0px, 0)';
          if (sprintTag) sprintTag.classList.remove('active');
        }
      }
    };
    zone.addEventListener('touchend', releaseStick, { passive: true });
    zone.addEventListener('touchcancel', releaseStick, { passive: true });
  }

  _bindHoldButton(el, onDown, onUp) {
    if (!el) return;
    const press = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('pressed');
      onDown();
    };
    const release = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('pressed');
      onUp();
    };
    el.addEventListener('touchstart', press, { passive: false });
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });
    el.addEventListener('mousedown', press);
    el.addEventListener('mouseup', release);
    el.addEventListener('mouseleave', () => {
      if (el.classList.contains('pressed')) {
        el.classList.remove('pressed');
        onUp();
      }
    });
  }

  _bindTapButton(el, onTap) {
    if (!el) return;
    const tap = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('pressed');
      onTap();
      setTimeout(() => el.classList.remove('pressed'), 110);
    };
    el.addEventListener('touchstart', tap, { passive: false });
    el.addEventListener('mousedown', tap);
  }

  _bindButtons() {
    // Primary Right-Side Fire & Left-Side Secondary Fire
    this._bindHoldButton(
      this.ui.btnFire,
      () => { this.fireHeld = true; },
      () => { this.fireHeld = false; }
    );
    this._bindHoldButton(
      this.ui.btnFireLeft,
      () => { this.fireHeld = true; },
      () => { this.fireHeld = false; }
    );

    // ADS Scope Toggle on Mobile / Click
    this._bindTapButton(this.ui.btnAim, () => {
      this.mobileAimToggle = !this.mobileAimToggle;
      if (this.ui.btnAim) {
        this.ui.btnAim.classList.toggle('active', this.mobileAimToggle);
      }
    });

    this._bindTapButton(this.ui.btnJump, () => { this.actions.jump = true; });
    this._bindTapButton(this.ui.btnCrouch, () => { this.actions.crouch = true; });
    this._bindTapButton(this.ui.btnDodge, () => { this.actions.dodge = true; });
    this._bindTapButton(this.ui.btnReload, () => { this.actions.reloadOrThrow = true; });
    this._bindTapButton(this.ui.btnMedkit, () => { this.actions.medkit = true; });

    this._bindTapButton(this.ui.slot1, () => { this.actions.slot = 1; });
    this._bindTapButton(this.ui.slot2, () => { this.actions.slot = 2; });
    this._bindTapButton(this.ui.slot3, () => { this.actions.slot = 3; });
  }

  sample() {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;

    const useJoy = Math.hypot(this.joyX, this.joyY) > 0.05;
    this.moveX = useJoy ? this.joyX : kx;
    this.moveY = useJoy ? this.joyY : ky;

    const mag = Math.hypot(this.moveX, this.moveY);
    if (mag > 1) {
      this.moveX /= mag;
      this.moveY /= mag;
    }

    const kbSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.sprint = (kbSprint && mag > 0.2) || this.autoSprint;

    const out = {
      moveX: this.moveX,
      moveY: this.moveY,
      sprint: this.sprint,
      fireHeld: this.fireHeld,
      aimHeld: this.aimHeld || this.mobileAimToggle,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      jump: this.actions.jump,
      crouch: this.actions.crouch,
      dodge: this.actions.dodge,
      reloadOrThrow: this.actions.reloadOrThrow,
      medkit: this.actions.medkit,
      slot: this.actions.slot,
      pause: this.actions.pause
    };

    // Consume one-shot events & look deltas
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.actions.jump = false;
    this.actions.crouch = false;
    this.actions.dodge = false;
    this.actions.reloadOrThrow = false;
    this.actions.medkit = false;
    this.actions.slot = 0;
    this.actions.pause = false;

    return out;
  }

  clearAimToggle() {
    this.mobileAimToggle = false;
    if (this.ui.btnAim) this.ui.btnAim.classList.remove('active');
  }
}
