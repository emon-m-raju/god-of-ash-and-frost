/**
 * Free-Cursor Smart Hybrid Controls (Desktop Mouse + Keyboard & Mobile Multi-Touch):
 *  - Desktop / Laptop:
 *    Mouse cursor stays visible and free at all times (never uses Pointer Lock).
 *    Click any on-screen Fight Button directly OR use keyboard hotkeys:
 *    WASD / Arrows Move · Shift Sprint · Right-Click Drag or Q / E Rotate Camera ·
 *    Canvas LMB / J Attack · F Heavy Cleave · 1 / V Shadow Pounce · 2 / R Quick Shot ·
 *    Space / Alt Dodge Flip · G / 4 Finisher · H / 3 Medkit · Z / X / C / Tab Weapons · U / B Armory
 *  - Mobile Multi-Touch:
 *    Left Thumb Virtual Joystick (Push Up = Auto-Sprint) · Right Thumb Camera Drag & Fight Buttons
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
    this.canvasAttackHeld = false;
    this.quickShotHeld = false;

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.rightDragging = false;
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
      warCry: false,
      ultimate: false,
      grapple: false,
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
    requestAnimationFrame(() => this._cacheJoystickBounds());
  }

  _cacheJoystickBounds() {
    const zone = this.ui.joystickZone;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.joyOriginX = rect.left + rect.width / 2;
      this.joyOriginY = rect.top + rect.height / 2;
    }
  }

  setSensitivity(val) {
    this.sensitivity = Math.max(0.4, Math.min(2.4, Number(val) || 1.0));
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const noRepeat = [
        'Space', 'KeyJ', 'KeyF', 'KeyV', 'KeyR', 'KeyG', 'KeyT', 'KeyH',
        'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyZ', 'KeyX', 'KeyC',
        'Tab', 'KeyU', 'KeyB', 'Escape'
      ];
      if (e.repeat && noRepeat.includes(e.code)) return;
      this.keys.add(e.code);

      if (e.code === 'KeyJ') {
        this.actions.attackTap = true;
      } else if (e.code === 'KeyF') {
        this.actions.heavy = true;
      } else if (e.code === 'Digit1') {
        e.preventDefault();
        this.actions.pounce = true;
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        this.actions.warCry = true;
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        this.actions.ultimate = true;
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.actions.grapple = true;
      } else if (e.code === 'KeyR' || e.code === 'Digit2') {
        this.actions.quickShotTap = true;
      } else if (e.code === 'Space' || e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault();
        this.actions.dodge = true;
      } else if (e.code === 'Digit4') {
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
      this.canvasAttackHeld = false;
      this.quickShotHeld = false;
      this.rightDragging = false;
      document.body.classList.remove('camera-dragging');
    });
  }

  _bindMouse() {
    window.addEventListener('contextmenu', (e) => {
      if (this.canvas && (e.target === this.canvas || this.rightDragging || e.target?.closest?.('#game-container'))) {
        e.preventDefault();
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2 || e.button === 1) {
        e.preventDefault();
        this.rightDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        document.body.classList.add('camera-dragging');
      } else if (e.button === 0) {
        this.canvasAttackHeld = true;
        this.actions.attackTap = true;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.rightDragging || e.pointerType !== 'mouse') return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.lookDeltaX += dx * 0.0046 * this.sensitivity;
      this.lookDeltaY += dy * 0.0038 * this.sensitivity;
    });

    const endMouse = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (e.button === 0) {
        this.canvasAttackHeld = false;
      }
      if (e.button === 2 || e.button === 1 || e.buttons === 0) {
        this.rightDragging = false;
        document.body.classList.remove('camera-dragging');
      }
    };
    window.addEventListener('pointerup', endMouse);
    window.addEventListener('pointercancel', endMouse);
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
      if (!this.joyOriginX && !this.joyOriginY) {
        this._cacheJoystickBounds();
      }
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

  _bindHoldButton(el, onDown, onUp, onTapFallback) {
    if (!el) return;
    let lastDownAt = 0;
    const press = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      lastDownAt = performance.now();
      el.classList.add('pressed');
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      onDown();
    };
    const release = (e) => {
      e.stopPropagation();
      if (el.classList.contains('pressed')) {
        el.classList.remove('pressed');
        onUp();
      }
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('mouseup', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() - lastDownAt > 350) {
        onTapFallback?.();
      }
    });
  }

  _bindTapButton(el, onTap) {
    if (!el) return;
    let lastTapAt = 0;
    const triggerVisual = () => {
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 120);
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      lastTapAt = performance.now();
      triggerVisual();
      onTap();
    });
    el.addEventListener('pointerup', (e) => e.stopPropagation());
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() - lastTapAt > 350) {
        triggerVisual();
        onTap();
      }
    });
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
      },
      () => {
        this.actions.attackTap = true;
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
      },
      () => {
        this.actions.quickShotTap = true;
      }
    );

    this._bindTapButton(this.ui.btnHeavy, () => { this.actions.heavy = true; });
    this._bindTapButton(this.ui.btnPounce, () => { this.actions.pounce = true; });
    this._bindTapButton(this.ui.btnWarCry, () => { this.actions.warCry = true; });
    this._bindTapButton(this.ui.btnUltimate, () => { this.actions.ultimate = true; });
    this._bindTapButton(this.ui.btnGrapple, () => { this.actions.grapple = true; });
    this._bindTapButton(this.ui.btnDodge, () => { this.actions.dodge = true; });
    this._bindTapButton(this.ui.btnExecute, () => { this.actions.execute = true; });
    this._bindTapButton(this.ui.btnMedkit, () => { this.actions.medkit = true; });

    this._bindTapButton(this.ui.slot1, () => { this.actions.slot = 1; });
    this._bindTapButton(this.ui.slot2, () => { this.actions.slot = 2; });
    this._bindTapButton(this.ui.slot3, () => { this.actions.slot = 3; });
  }

  sample(dt = 1 / 60) {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;

    // Q / E Smooth Desktop Camera Rotation
    if (this.keys.has('KeyQ')) {
      this.lookDeltaX -= 2.2 * this.sensitivity * dt;
    }
    if (this.keys.has('KeyE')) {
      this.lookDeltaX += 2.2 * this.sensitivity * dt;
    }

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
      attack: this.attackHeld || this.canvasAttackHeld || this.actions.attackTap || this.keys.has('KeyJ'),
      heavy: this.actions.heavy,
      pounce: this.actions.pounce,
      warCry: this.actions.warCry,
      ultimate: this.actions.ultimate,
      grapple: this.actions.grapple,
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
    this.actions.warCry = false;
    this.actions.ultimate = false;
    this.actions.grapple = false;
    this.actions.quickShotTap = false;
    this.actions.dodge = false;
    this.actions.execute = false;
    this.actions.medkit = false;
    this.actions.slot = 0;
    this.actions.toggleUpgrade = false;
    this.actions.pause = false;

    return out;
  }

  refreshLayout() {
    this.joyTouchId = null;
    this.cameraTouchId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.autoSprint = false;
    if (this.ui.joystickKnob) {
      this.ui.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    this.ui.sprintLockTag?.classList.remove('active');
    this._cacheJoystickBounds();
  }

  clearAimToggle() {
    this.attackHeld = false;
    this.canvasAttackHeld = false;
    this.quickShotHeld = false;
    this.rightDragging = false;
    document.body.classList.remove('camera-dragging');
  }
}
