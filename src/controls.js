/**
 * Ultra-Easy Smart Hybrid Controls (Mobile Touch + PC/Laptop Mouse & Keyboard):
 *  - PC / Laptop:
 *    WASD / Arrows Move · Shift Sprint · LMB / J Auto-Target Attack · RMB / F Heavy Cleave ·
 *    Q / 1 Shadow Pounce · R / 2 Quick Shot · Space Dodge Flip · E Execute · H / 3 Medkit ·
 *    Z / X / C / Tab Switch Weapons · U / B Upgrade Armory · Mouse Drag Camera Look
 *  - Mobile Multi-Touch:
 *    Left Thumb Virtual Joystick (Push Up = Auto-Sprint) · Right Thumb Camera Drag & Large Auto-Target Buttons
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

    this.attackHeld = false;
    this.quickShotHeld = false;

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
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
      attackTap: false,
      heavy: false,
      pounce: false,
      quickShotTap: false,
      dodge: false,
      execute: false,
      medkit: false,
      slot: 0, // 1, 2, 3, or -1 (cycle)
      toggleUpgrade: false,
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
      const noRepeat = [
        'Space', 'KeyJ', 'KeyF', 'KeyQ', 'KeyR', 'KeyE', 'KeyH',
        'Digit1', 'Digit2', 'Digit3', 'KeyZ', 'KeyX', 'KeyC',
        'Tab', 'KeyU', 'KeyB', 'Escape'
      ];
      if (e.repeat && noRepeat.includes(e.code)) return;
      this.keys.add(e.code);

      if (e.code === 'KeyJ') {
        this.actions.attackTap = true;
      } else if (e.code === 'KeyF') {
        this.actions.heavy = true;
      } else if (e.code === 'KeyQ' || e.code === 'Digit1') {
        e.preventDefault();
        this.actions.pounce = true;
      } else if (e.code === 'KeyR' || e.code === 'Digit2') {
        this.actions.quickShotTap = true;
      } else if (e.code === 'Space' || e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault();
        this.actions.dodge = true;
      } else if (e.code === 'KeyE') {
        this.actions.execute = true;
      } else if (e.code === 'KeyH' || e.code === 'Digit3') {
        this.actions.medkit = true;
      } else if (e.code === 'KeyZ') {
        this.actions.slot = 1;
      } else if (e.code === 'KeyX') {
        this.actions.slot = 2;
      } else if (e.code === 'KeyC') {
        this.actions.slot = 3;
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.actions.slot = -1;
      } else if (e.code === 'KeyU' || e.code === 'KeyB') {
        this.actions.toggleUpgrade = true;
      } else if (e.code === 'Escape') {
        this.actions.pause = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.attackHeld = false;
      this.quickShotHeld = false;
      this.draggingMouse = false;
    });
  }

  _bindMouse() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.attackHeld = true;
        this.actions.attackTap = true;
        this.draggingMouse = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      } else if (e.button === 2) {
        this.actions.heavy = true;
        this.draggingMouse = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      } else if (e.button === 1) {
        this.draggingMouse = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.attackHeld = false;
      }
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        this.draggingMouse = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.draggingMouse) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.lookDeltaX += dx * 0.0044 * this.sensitivity;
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
        this.joyY = -ky / maxR;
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
    this._bindHoldButton(
      this.ui.btnAttack,
      () => {
        this.attackHeld = true;
        this.actions.attackTap = true;
      },
      () => {
        this.attackHeld = false;
      }
    );

    this._bindHoldButton(
      this.ui.btnQuickShot,
      () => {
        this.quickShotHeld = true;
        this.actions.quickShotTap = true;
      },
      () => {
        this.quickShotHeld = false;
      }
    );

    this._bindTapButton(this.ui.btnHeavy, () => { this.actions.heavy = true; });
    this._bindTapButton(this.ui.btnPounce, () => { this.actions.pounce = true; });
    this._bindTapButton(this.ui.btnDodge, () => { this.actions.dodge = true; });
    this._bindTapButton(this.ui.btnExecute, () => { this.actions.execute = true; });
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
      attack: this.attackHeld || this.actions.attackTap || this.keys.has('KeyJ'),
      heavy: this.actions.heavy,
      pounce: this.actions.pounce,
      quickShot: this.quickShotHeld || this.actions.quickShotTap || this.keys.has('KeyR') || this.keys.has('Digit2'),
      dodge: this.actions.dodge,
      execute: this.actions.execute,
      medkit: this.actions.medkit,
      slot: this.actions.slot,
      toggleUpgrade: this.actions.toggleUpgrade,
      pause: this.actions.pause,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY
    };

    // Consume one-shot events & look deltas
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.actions.attackTap = false;
    this.actions.heavy = false;
    this.actions.pounce = false;
    this.actions.quickShotTap = false;
    this.actions.dodge = false;
    this.actions.execute = false;
    this.actions.medkit = false;
    this.actions.slot = 0;
    this.actions.toggleUpgrade = false;
    this.actions.pause = false;

    return out;
  }

  clearAimToggle() {
    this.attackHeld = false;
    this.quickShotHeld = false;
  }
}
