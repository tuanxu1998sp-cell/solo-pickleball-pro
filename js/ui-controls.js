(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI CONTROLS & INPUT SUBMODULE
  // Manages keyboard, floating/desktop joystick, skill arc, slide-to-skill
  // & mobile anti-zoom guards
  // =========================================================================
  PB.createUIControls = function createUIControls({
    dom,
    uiCache,
    state,
    C,
    utils,
    perspective,
    rules,
    sfx,
    callbacks,
    peers,
  }) {
    const {
      JOYSTICK_BASE_RADIUS,
      JOYSTICK_KNOB_RADIUS,
      JOYSTICK_MAX_RADIUS,
      JOYSTICK_DEADZONE,
      JOYSTICK_SATURATE_RATIO,
      JOYSTICK_RESPONSE_EXP,
      JOYSTICK_FOLLOW_RATIO,
      DASH_MIN_STAMINA,
      AI_PRESETS,
      SKILLS,
    } = C;

    const { isMobileViewport } = utils;
    const { isOnlineGuest, viewX, viewY, getInvertedGuestVector, getPerspective } = perspective;
    const { isSkillBlockedForServe } = rules;

    const SKILL_IDS = Object.keys(SKILLS);
    const KEY_TO_SKILL = {
      Space: 'drive',
      KeyQ: 'dink',
      KeyW: 'spin',
      KeyE: 'smash',
      KeyR: 'lob',
      KeyF: 'slice',
    };

    // Floating Joystick, Desktop Joystick, Canvas & Dash multi-touch pointer tracking (independent pointerIds!)
    let joystickPointerId = null;
    let lastJoystickEventMs = 0;
    let desktopJoyPointerId = null;
    let canvasMousePointerId = null;
    let dashPointerId = null;
    let listenersBound = false;
    let joystickOriginX = 72;
    let joystickOriginY = 0;

    // Hidden smart Slide/Dash gesture state for #floatingJoystick
    let joyHoldStartMs = 0;
    let joyNeutralExitMs = 0;
    let joyWasInNeutral = true;
    let joyFlickDashFired = false;
    let joyPeakMag = 0;
    let joyPeakDirX = 0;
    let joyPeakDirY = 0;
    let joyLastQuickFlick = { dx: 0, dy: 0, timeMs: 0 };

    // Right-hand multi-touch Skill button pointer tracking (Map<pointerId, { skillId, btnKey, btn }>)
    const activeSkillPointers = new Map();

    // Cached resting anchor & viewport dims for #floatingJoystick (zero layout reads during pointermove!)
    let cachedJoyAnchorX = 0;
    let cachedJoyAnchorY = 0;
    let cachedWinW = window.innerWidth || 390;
    let cachedWinH = window.innerHeight || 844;
    let joyAnchorDirty = true;
    let lastIdleJoyPosKey = '';

    let onlineEscConfirmUntilMs = 0;

    function hasActivePointers() {
      return Boolean(
        joystickPointerId !== null ||
          desktopJoyPointerId !== null ||
          activeSkillPointers.size > 0 ||
          canvasMousePointerId !== null ||
          dashPointerId !== null
      );
    }

    function clearAllSkillPointers(releaseCharge = false) {
      if (activeSkillPointers.size === 0) return;
      const entries = Array.from(activeSkillPointers.values());
      activeSkillPointers.clear();
      for (const entry of entries) {
        entry.btn.classList.remove('pressed');
        if (releaseCharge) {
          callbacks.releaseChargeOrSwing(entry.btnKey);
        }
      }
    }

    function isFloatingJoystickMode(e) {
      if (isMobileViewport()) return true;
      if (e && e.pointerType === 'touch') return true;
      return Boolean(
        window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
      );
    }

    // Compute clamped 2-circle joystick offset & normalized (dx, dy) vector using Math.hypot
    // Tuned deadzone + progressive response curve + early saturation for crisp, stutter-free direction swaps
    function computeJoystickVector(ox, oy) {
      const maxDist = Math.max(
        12,
        JOYSTICK_MAX_RADIUS || (JOYSTICK_BASE_RADIUS - JOYSTICK_KNOB_RADIUS) || 36
      );
      if (!Number.isFinite(ox) || !Number.isFinite(oy)) {
        return { active: false, dx: 0, dy: 0, knobX: 0, knobY: 0, dist: 0, maxDist };
      }
      const deadzone = JOYSTICK_DEADZONE || 0.08;
      const saturate = Math.max(deadzone + 0.1, JOYSTICK_SATURATE_RATIO || 0.88);
      const responseExp = JOYSTICK_RESPONSE_EXP || 0.82;
      const dist = Math.hypot(ox, oy);
      const clampedPx = Math.min(dist, maxDist);
      const nx = dist > 0 ? ox / dist : 0;
      const ny = dist > 0 ? oy / dist : 0;
      const knobX = nx * clampedPx;
      const knobY = ny * clampedPx;

      const normDist = dist / maxDist;
      if (normDist < deadzone) {
        return { active: false, dx: 0, dy: 0, knobX, knobY, dist, maxDist };
      }
      const linearMag = Math.min(1, (normDist - deadzone) / (saturate - deadzone));
      const mag = Math.pow(linearMag, responseExp);
      return { active: true, dx: nx * mag, dy: ny * mag, knobX, knobY, dist, maxDist };
    }

    function positionFloatingJoystickIdle() {
      const { floatingJoystickEl, floatingJoystickKnobEl, joystickAnchorSlotEl } = dom;
      if (!floatingJoystickEl || !floatingJoystickKnobEl) return;
      const shouldShow =
        isFloatingJoystickMode() &&
        !state.paused &&
        (state.mode === 'playing' || state.mode === 'serve_ready' || state.mode === 'point_pause');
      if (!shouldShow) {
        if (joystickPointerId === null) {
          floatingJoystickEl.classList.add('js-hidden');
          floatingJoystickEl.classList.remove('active');
          lastIdleJoyPosKey = '';
        }
        return;
      }
      floatingJoystickEl.classList.remove('js-hidden');
      if (joystickPointerId !== null) return;

      if (joyAnchorDirty || cachedJoyAnchorX === 0) {
        let ax = 74;
        let ay = Math.max(80, window.innerHeight - 98);
        if (joystickAnchorSlotEl) {
          const rect = joystickAnchorSlotEl.getBoundingClientRect();
          if (rect.width > 10 && rect.height > 10) {
            ax = rect.left + rect.width / 2;
            ay = rect.top + rect.height / 2;
            joyAnchorDirty = false;
          }
        }
        cachedJoyAnchorX = Math.round(ax);
        cachedJoyAnchorY = Math.round(ay);
      }

      const posKey = `${cachedJoyAnchorX},${cachedJoyAnchorY}`;
      if (posKey !== lastIdleJoyPosKey || floatingJoystickEl.classList.contains('active')) {
        lastIdleJoyPosKey = posKey;
        floatingJoystickEl.classList.remove('active');
        floatingJoystickEl.style.transform = `translate3d(${cachedJoyAnchorX}px, ${cachedJoyAnchorY}px, 0)`;
        floatingJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      }
    }

    function syncJoystickViewport() {
      cachedWinW = window.innerWidth || cachedWinW;
      cachedWinH = window.innerHeight || cachedWinH;
      joyAnchorDirty = true;
      lastIdleJoyPosKey = '';
      positionFloatingJoystickIdle();
    }

    // Shared movement input state helper (Arrow keys + 360° analog; KeyA/S/D removed to prevent KeyW skill conflict)
    function getMoveState(analogThreshold = 0.28) {
      const leftDigital = Boolean(state.keys['ArrowLeft']);
      const rightDigital = Boolean(state.keys['ArrowRight']);
      const upDigital = Boolean(state.keys['ArrowUp']);
      const downDigital = Boolean(state.keys['ArrowDown']);
      const a = state.analogMove;
      return {
        leftDigital,
        rightDigital,
        upDigital,
        downDigital,
        left: Boolean(leftDigital || (a.active && a.dx < -analogThreshold)),
        right: Boolean(rightDigital || (a.active && a.dx > analogThreshold)),
        up: Boolean(upDigital || (a.active && a.dy < -analogThreshold)),
        down: Boolean(downDigital || (a.active && a.dy > analogThreshold)),
      };
    }

    function getLocalMoveInput() {
      const mv = getMoveState();
      let dx = 0;
      let dy = 0;
      if (mv.leftDigital) dx -= 1;
      if (mv.rightDigital) dx += 1;
      if (mv.upDigital) dy -= 1;
      if (mv.downDigital) dy += 1;

      if (dx === 0 && dy === 0 && state.analogMove.active) {
        dx = state.analogMove.dx;
        dy = state.analogMove.dy;
      }

      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      return {
        dx: Math.round(dx * 100) / 100,
        dy: Math.round(dy * 100) / 100,
      };
    }

    function getDirectionBias() {
      const mv = getMoveState(0.35);
      if (mv.left && !mv.right) return -1;
      if (mv.right && !mv.left) return 1;
      return 0;
    }

    function isTypingInInput() {
      const el = document.activeElement;
      return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
    }

    function updateControlsUI() {
      if (dom.desktopJoystickKnobEl && !isMobileViewport() && !state.analogMove.holding) {
        const mv = getLocalMoveInput();
        const moveSig = `${mv.dx},${mv.dy}`;
        if (moveSig !== uiCache.ctrlMoveSig) {
          uiCache.ctrlMoveSig = moveSig;
          const maxDist = Math.max(12, JOYSTICK_MAX_RADIUS || 36);
          const kx = mv.dx * maxDist;
          const ky = mv.dy * maxDist;
          dom.desktopJoystickKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
          if (dom.desktopJoystickEl) {
            dom.desktopJoystickEl.classList.toggle('active', mv.dx !== 0 || mv.dy !== 0);
          }
        }
      }

      if (state.armedSkill !== uiCache.ctrlArmedSkill) {
        uiCache.ctrlArmedSkill = state.armedSkill;
        for (let i = 0; i < SKILL_IDS.length; i++) {
          const id = SKILL_IDS[i];
          const btn = dom.skillButtons[id];
          if (btn) btn.classList.toggle('armed', state.armedSkill === id);
        }
      }

      if (state.difficulty !== uiCache.ctrlDifficulty) {
        uiCache.ctrlDifficulty = state.difficulty;
        dom.diffButtons.forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
        });
      }

      const targetScore = state.winScore || C.WIN_SCORE || 11;
      if (targetScore !== uiCache.ctrlWinScore) {
        uiCache.ctrlWinScore = targetScore;
        dom.winScoreButtons.forEach((btn) => {
          btn.classList.toggle('active', Number(btn.dataset.score) === targetScore);
        });
      }
    }

    function clearAllMovementInputs() {
      for (const k of Object.keys(state.keys)) {
        state.keys[k] = false;
      }
      const hadSkillOrCanvas = activeSkillPointers.size > 0 || canvasMousePointerId !== null;
      if (
        desktopJoyPointerId !== null &&
        dom.desktopJoystickEl &&
        dom.desktopJoystickEl.releasePointerCapture
      ) {
        try {
          dom.desktopJoystickEl.releasePointerCapture(desktopJoyPointerId);
        } catch {
          // ignore if not captured
        }
      }
      if (dashPointerId !== null && dom.mobileDashBtn && dom.mobileDashBtn.releasePointerCapture) {
        try {
          dom.mobileDashBtn.releasePointerCapture(dashPointerId);
        } catch {
          // ignore if not captured
        }
      }
      joystickPointerId = null;
      lastJoystickEventMs = 0;
      desktopJoyPointerId = null;
      canvasMousePointerId = null;
      dashPointerId = null;
      lastIdleJoyPosKey = '';
      joyFlickDashFired = false;
      joyWasInNeutral = true;
      joyPeakMag = 0;
      clearAllSkillPointers(false);
      if (callbacks.cancelCharge) {
        const { localChar } = getPerspective();
        if (hadSkillOrCanvas || (localChar && localChar.charging)) callbacks.cancelCharge();
      }
      state.analogMove.active = false;
      state.analogMove.holding = false;
      state.analogMove.dx = 0;
      state.analogMove.dy = 0;
      if (dom.desktopJoystickEl) dom.desktopJoystickEl.classList.remove('active');
      if (dom.desktopJoystickKnobEl) {
        dom.desktopJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      }
      if (dom.mobileDashBtn) dom.mobileDashBtn.classList.remove('pressed');
      if (dom.floatingJoystickEl) dom.floatingJoystickEl.classList.remove('active');
      positionFloatingJoystickIdle();
      if (isOnlineGuest()) callbacks.sendGuestInput(true);
      updateControlsUI();
    }

    function triggerPlayerDash(overrideDx = null, overrideDy = null) {
      if (state.mode !== 'playing' && state.mode !== 'serve_ready') return;
      const raw =
        overrideDx !== null || overrideDy !== null
          ? { dx: overrideDx || 0, dy: overrideDy || 0 }
          : getLocalMoveInput();
      if (isOnlineGuest()) {
        if (
          (state.ai.dashTimer || 0) > 0 ||
          (state.ai.dashCooldown || 0) > 0 ||
          state.ai.stamina < DASH_MIN_STAMINA
        ) {
          return;
        }
        const inv = getInvertedGuestVector(raw.dx, raw.dy);
        callbacks.sendNetMessage({ t: 'dash', dx: inv.dx, dy: inv.dy });
        sfx.playSwingWhoosh('dink');
        return;
      }
      callbacks.triggerCharDash(state.player, raw.dx, raw.dy, false);
    }

    function bindInputListeners() {
      if (listenersBound) return;
      listenersBound = true;

      // Hidden Mobile Slide/Dash Gesture Detector on #floatingJoystick:
      // 1) Smart Flick-to-Save: fast full-rim flick toward a far incoming ball triggers a short slide-save!
      // 2) Quick Double-Flick: double-tap/flick in the same direction within 280ms triggers on-demand slide!
      const maybeTriggerHiddenJoystickDash = (res) => {
        if (!state.autoGestureDash || joyFlickDashFired) return;
        if (state.mode !== 'playing') return;

        const maxDist = res.maxDist || 36;
        const normDist = res.dist / maxDist;
        const mag = Math.hypot(res.dx, res.dy);

        if (mag > joyPeakMag && mag > 0.05) {
          joyPeakMag = mag;
          joyPeakDirX = res.dx / mag;
          joyPeakDirY = res.dy / mag;
        }

        const nowMs = performance.now();
        if (normDist < 0.32) {
          joyWasInNeutral = true;
          joyNeutralExitMs = nowMs;
          return;
        }
        if (joyWasInNeutral) {
          joyWasInNeutral = false;
          joyNeutralExitMs = nowMs;
        }

        const { localChar, incomingPhase } = getPerspective();
        if (
          !localChar ||
          (localChar.dashCooldown || 0) > 0 ||
          (localChar.dashTimer || 0) > 0 ||
          localChar.stamina < DASH_MIN_STAMINA
        ) {
          return;
        }

        const dirX = mag > 0.01 ? res.dx / mag : 0;
        const dirY = mag > 0.01 ? res.dy / mag : 0;
        if (dirX === 0 && dirY === 0) return;

        // A) Double-tap / double-flick in the same direction within 280ms
        if (
          normDist >= 0.62 &&
          joyLastQuickFlick.timeMs > 0 &&
          nowMs - joyLastQuickFlick.timeMs <= 280
        ) {
          const sameDirDot = dirX * joyLastQuickFlick.dx + dirY * joyLastQuickFlick.dy;
          if (sameDirDot >= 0.66) {
            joyFlickDashFired = true;
            joyLastQuickFlick.timeMs = 0;
            triggerPlayerDash(dirX, dirY);
            return;
          }
        }

        // B) Fast full-rim flick toward a far incoming ball (auto rescue slide!)
        const fastFromTouch = nowMs - joyHoldStartMs <= 165;
        const fastFromNeutral = nowMs - joyNeutralExitMs <= 140;
        if (normDist >= 0.92 && (fastFromTouch || fastFromNeutral)) {
          const b = state.ball;
          if (b.phase === incomingPhase && !b.inStrikeRange) {
            const toBallX = viewX(b.x) - viewX(localChar.x);
            const toBallY = viewY(b.y) - viewY(localChar.y);
            const ballDist = Math.hypot(toBallX, toBallY);
            if (ballDist > 128) {
              const alignDot = (dirX * toBallX + dirY * toBallY) / ballDist;
              if (alignDot >= 0.58) {
                joyFlickDashFired = true;
                joyLastQuickFlick.timeMs = 0;
                triggerPlayerDash(dirX, dirY);
              }
            }
          }
        }
      };

      // 1. Mobile / Touch Floating Joystick (2 concentric circles, left half of screen, independent pointerId)
      const updateFloatingJoystickFromPointer = (e, forceSend = false) => {
        if (!dom.floatingJoystickKnobEl) return;
        let ox = e.clientX - joystickOriginX;
        let oy = e.clientY - joystickOriginY;
        const maxDist = Math.max(
          12,
          JOYSTICK_MAX_RADIUS || (JOYSTICK_BASE_RADIUS - JOYSTICK_KNOB_RADIUS) || 36
        );
        const followThreshold = maxDist * (JOYSTICK_FOLLOW_RATIO || 1.16);
        const rawDist = Math.hypot(ox, oy);

        // Dynamic origin tether: if thumb over-stretches past rim, gently pull base along
        // so reversing direction immediately crosses center without lag (kept inside left zone!)
        if (rawDist > followThreshold && dom.floatingJoystickEl) {
          const pull = rawDist - followThreshold;
          const maxOriginX = cachedWinW * 0.44;
          const nextOriginX = Math.max(44, Math.min(maxOriginX, joystickOriginX + (ox / rawDist) * pull));
          const nextOriginY = Math.max(
            52,
            Math.min(cachedWinH - 44, joystickOriginY + (oy / rawDist) * pull)
          );
          if (
            Math.abs(nextOriginX - joystickOriginX) >= 0.5 ||
            Math.abs(nextOriginY - joystickOriginY) >= 0.5
          ) {
            joystickOriginX = nextOriginX;
            joystickOriginY = nextOriginY;
            dom.floatingJoystickEl.style.transform = `translate3d(${Math.round(joystickOriginX)}px, ${Math.round(joystickOriginY)}px, 0)`;
            ox = e.clientX - joystickOriginX;
            oy = e.clientY - joystickOriginY;
          }
        }

        const res = computeJoystickVector(ox, oy);
        lastJoystickEventMs = performance.now();
        dom.floatingJoystickKnobEl.style.transform = `translate3d(${res.knobX.toFixed(1)}px, ${res.knobY.toFixed(1)}px, 0)`;
        state.analogMove.active = res.active;
        // Light touch-digitizer noise filter (snaps immediately on reversal or deadzone exit -> zero lag!)
        if (!res.active) {
          state.analogMove.dx = 0;
          state.analogMove.dy = 0;
        } else {
          const prevDx = state.analogMove.dx;
          const prevDy = state.analogMove.dy;
          const isReverse = prevDx * res.dx + prevDy * res.dy < 0;
          const blend = isReverse || (prevDx === 0 && prevDy === 0) ? 1 : 0.62;
          state.analogMove.dx = prevDx + (res.dx - prevDx) * blend;
          state.analogMove.dy = prevDy + (res.dy - prevDy) * blend;
        }
        maybeTriggerHiddenJoystickDash(res);
        if (isOnlineGuest()) callbacks.sendGuestInput(forceSend);
      };

      const endFloatingJoystick = (e) => {
        if (joystickPointerId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== joystickPointerId) return;
        const nowMs = performance.now();
        if (!joyFlickDashFired && joyPeakMag >= 0.62 && nowMs - joyHoldStartMs <= 220) {
          joyLastQuickFlick.dx = joyPeakDirX;
          joyLastQuickFlick.dy = joyPeakDirY;
          joyLastQuickFlick.timeMs = nowMs;
        }
        joystickPointerId = null;
        lastJoystickEventMs = 0;
        joyFlickDashFired = false;
        joyWasInNeutral = true;
        joyPeakMag = 0;
        state.analogMove.holding = false;
        state.analogMove.active = false;
        state.analogMove.dx = 0;
        state.analogMove.dy = 0;
        lastIdleJoyPosKey = '';
        if (dom.floatingJoystickEl) dom.floatingJoystickEl.classList.remove('active');
        positionFloatingJoystickIdle();
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      };

      window.addEventListener(
        'pointerdown',
        (e) => {
          if (!dom.floatingJoystickEl || !dom.floatingJoystickKnobEl) return;
          if (peers.isAnyOverlayVisible()) return;
          if (desktopJoyPointerId !== null) return;
          if (activeSkillPointers.has(e.pointerId)) return;
          if (!isFloatingJoystickMode(e)) return;
          if (
            state.paused ||
            (state.mode !== 'playing' && state.mode !== 'serve_ready' && state.mode !== 'point_pause')
          ) {
            return;
          }
          if (e.pointerType === 'mouse' && e.button !== 0) return;

          const winW = window.innerWidth || cachedWinW;
          cachedWinW = winW;
          cachedWinH = window.innerHeight || cachedWinH;
          if (e.clientX >= winW * 0.5) return;

          const rawTarget = e.target;
          const targetEl =
            rawTarget && rawTarget.nodeType === 1
              ? rawTarget
              : rawTarget && rawTarget.parentElement
                ? rawTarget.parentElement
                : null;
          if (
            targetEl &&
            targetEl.closest &&
            targetEl.closest(
              'button, input, textarea, select, a, label, .hud, .overlay, .overlay-card, .skills-panel, #desktopJoystick'
            )
          ) {
            return;
          }

          const nowMs = performance.now();
          // Safety auto-recovery: if an earlier touch lost its pointerup/pointercancel, reclaim immediately on fresh left-thumb touch!
          if (joystickPointerId !== null) {
            if (
              e.pointerId !== joystickPointerId &&
              (e.isPrimary || nowMs - lastJoystickEventMs > 260)
            ) {
              endFloatingJoystick();
            } else {
              return;
            }
          }

          e.preventDefault();
          sfx.ensureContext();
          joystickPointerId = e.pointerId;
          lastJoystickEventMs = nowMs;
          joystickOriginX = e.clientX;
          joystickOriginY = e.clientY;
          joyHoldStartMs = nowMs;
          joyNeutralExitMs = nowMs;
          joyWasInNeutral = true;
          joyFlickDashFired = false;
          joyPeakMag = 0;
          joyPeakDirX = 0;
          joyPeakDirY = 0;
          state.analogMove.holding = true;
          state.analogMove.active = false;
          state.analogMove.dx = 0;
          state.analogMove.dy = 0;

          dom.floatingJoystickEl.classList.remove('js-hidden');
          dom.floatingJoystickEl.classList.add('active');
          dom.floatingJoystickEl.style.transform = `translate3d(${Math.round(joystickOriginX)}px, ${Math.round(joystickOriginY)}px, 0)`;
          dom.floatingJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
          if (isOnlineGuest()) callbacks.sendGuestInput(true);
          updateControlsUI();
        },
        { capture: true, passive: false }
      );

      // Unified window-level pointer release guard (floating + desktop joystick + canvas + dash + multi-touch skills)
      const finishSkillPointer = (pointerId, isCancel = false) => {
        const entry = activeSkillPointers.get(pointerId);
        if (!entry) return;
        activeSkillPointers.delete(pointerId);
        entry.btn.classList.remove('pressed');
        if (isCancel && callbacks.cancelCharge) {
          callbacks.cancelCharge();
        } else {
          callbacks.releaseChargeOrSwing(entry.btnKey);
        }
      };

      // Slide-to-Skill helper: while holding ĐÁNH (or a skill), sliding thumb onto another .skill-btn switches target seamlessly
      const updateSlideToSkill = (e) => {
        const entry = activeSkillPointers.get(e.pointerId);
        if (!entry) return false;
        if (state.paused || peers.isAnyOverlayVisible()) return true;
        if (e.pointerType === 'mouse' && e.buttons === 0) {
          finishSkillPointer(e.pointerId, false);
          return true;
        }
        e.preventDefault();
        if (!entry.slidable) return true;

        const hitEl = document.elementFromPoint(e.clientX, e.clientY);
        const nextBtn =
          hitEl && hitEl.closest ? hitEl.closest('.skill-btn[data-skill]') : null;
        if (!nextBtn || nextBtn === entry.btn) return true;

        const nextSkillId = nextBtn.dataset.skill;
        if (!SKILLS[nextSkillId] || isSkillBlockedForServe(nextSkillId)) return true;

        entry.btn.classList.remove('pressed');
        nextBtn.classList.add('pressed');
        entry.btn = nextBtn;
        entry.skillId = nextSkillId;
        state.armedSkill = nextSkillId;

        if (isOnlineGuest()) {
          entry.btnKey = `btn-${nextSkillId}`;
          callbacks.beginChargeOrSwing(nextSkillId, entry.btnKey);
        } else {
          const { localChar } = getPerspective();
          if (localChar && localChar.charging && localChar.chargeKeyCode === entry.btnKey) {
            localChar.chargeSkill = nextSkillId;
          } else if (state.mode === 'playing' || state.mode === 'serve_ready') {
            entry.btnKey = `btn-${nextSkillId}`;
            callbacks.beginChargeOrSwing(nextSkillId, entry.btnKey);
          }
        }

        if (utils && utils.triggerHaptic) utils.triggerHaptic(6);
        updateControlsUI();
        return true;
      };

      window.addEventListener(
        'pointermove',
        (e) => {
          if (joystickPointerId !== null && e.pointerId === joystickPointerId) {
            if (peers.isAnyOverlayVisible()) {
              endFloatingJoystick(e);
              return;
            }
            if (e.pointerType === 'mouse' && e.buttons === 0) {
              endFloatingJoystick(e);
              return;
            }
            e.preventDefault();
            updateFloatingJoystickFromPointer(e, false);
            return;
          }
          if (activeSkillPointers.size > 0 && activeSkillPointers.has(e.pointerId)) {
            updateSlideToSkill(e);
          }
        },
        { passive: false }
      );

      // 2. Optional mouse/touch tap on canvas triggers hold-to-charge Drive (Left) or Dink (Right)
      if (dom.canvas) {
        dom.canvas.addEventListener('pointerdown', (e) => {
          if (state.paused || peers.isAnyOverlayVisible()) return;
          if (state.mode !== 'playing' && state.mode !== 'serve_ready') return;
          if (canvasMousePointerId !== null) return;
          if (joystickPointerId !== null && e.pointerId === joystickPointerId) return;
          if (desktopJoyPointerId !== null && e.pointerId === desktopJoyPointerId) return;
          if (activeSkillPointers.size > 0) return;
          if (isFloatingJoystickMode(e) && e.clientX < cachedWinW * 0.5) return;
          // On mobile touch, avoid stealing touches aimed at the top rim of the right-thumb skill arc (Smash/Lob)
          if (
            isFloatingJoystickMode(e) &&
            e.pointerType === 'touch' &&
            e.clientX > cachedWinW - 230 &&
            e.clientY > cachedWinH - 210
          ) {
            return;
          }
          sfx.ensureContext();
          // Prevent accidental palm / second-finger tap on canvas from overwriting an active Skill charge!
          const { localChar } = getPerspective();
          if (localChar.charging || localChar.chargeKeyCode) return;
          if (e.button === 0) {
            canvasMousePointerId = e.pointerId;
            callbacks.beginChargeOrSwing(state.armedSkill, 'mouse-left');
          } else if (e.button === 2) {
            e.preventDefault();
            canvasMousePointerId = e.pointerId;
            callbacks.beginChargeOrSwing('dink', 'mouse-right');
          }
        });
        dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      }

      const endCanvasMousePointer = (e) => {
        if (
          canvasMousePointerId === null ||
          (e && e.pointerId !== undefined && e.pointerId !== canvasMousePointerId)
        ) {
          return;
        }
        canvasMousePointerId = null;
        if (e && e.button === 2) {
          callbacks.releaseChargeOrSwing('mouse-right');
        } else if (e && e.button === 0) {
          callbacks.releaseChargeOrSwing('mouse-left');
        } else {
          callbacks.releaseChargeOrSwing('mouse-left');
          callbacks.releaseChargeOrSwing('mouse-right');
        }
      };

      const endDesktopJoystick = (e) => {
        if (desktopJoyPointerId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== desktopJoyPointerId) return;
        desktopJoyPointerId = null;
        state.analogMove.holding = false;
        state.analogMove.active = false;
        state.analogMove.dx = 0;
        state.analogMove.dy = 0;
        if (dom.desktopJoystickEl) dom.desktopJoystickEl.classList.remove('active');
        if (dom.desktopJoystickKnobEl) {
          dom.desktopJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
        }
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      };

      const finishDashPress = (e) => {
        if (dashPointerId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== dashPointerId) return;
        dashPointerId = null;
        if (dom.mobileDashBtn) dom.mobileDashBtn.classList.remove('pressed');
      };

      const onWindowPointerEnd = (e) => {
        const isCancel = e && e.type === 'pointercancel';
        const isLostCap = e && e.type === 'lostpointercapture';
        if (!isLostCap) {
          endFloatingJoystick(e);
          endCanvasMousePointer(e);
          finishSkillPointer(e.pointerId, isCancel);
        }
        endDesktopJoystick(e);
        finishDashPress(e);
      };
      window.addEventListener('pointerup', onWindowPointerEnd, { capture: true });
      window.addEventListener('pointercancel', onWindowPointerEnd, { capture: true });
      window.addEventListener('lostpointercapture', onWindowPointerEnd, { capture: true });
      document.documentElement.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && e.buttons === 0) {
          onWindowPointerEnd(e);
        }
      });

      // 3. Desktop Left-Panel 2-Circle Virtual Joystick (mouse drag 360° with identical R - r clamp)
      if (dom.desktopJoystickEl && dom.desktopJoystickKnobEl) {
        const updateDesktopJoystick = (e, forceSend = false) => {
          const rect = dom.desktopJoystickEl.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const res = computeJoystickVector(e.clientX - cx, e.clientY - cy);
          dom.desktopJoystickKnobEl.style.transform = `translate3d(${res.knobX.toFixed(1)}px, ${res.knobY.toFixed(1)}px, 0)`;
          state.analogMove.active = res.active;
          state.analogMove.dx = res.dx;
          state.analogMove.dy = res.dy;
          if (isOnlineGuest()) callbacks.sendGuestInput(forceSend);
        };

        dom.desktopJoystickEl.addEventListener('pointerdown', (e) => {
          if (state.paused || peers.isAnyOverlayVisible()) return;
          if (joystickPointerId !== null || desktopJoyPointerId !== null) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          sfx.ensureContext();
          desktopJoyPointerId = e.pointerId;
          state.analogMove.holding = true;
          dom.desktopJoystickEl.classList.add('active');
          try {
            dom.desktopJoystickEl.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          updateDesktopJoystick(e, true);
        });

        dom.desktopJoystickEl.addEventListener('pointermove', (e) => {
          if (desktopJoyPointerId === null || e.pointerId !== desktopJoyPointerId) return;
          if (e.pointerType === 'mouse' && e.buttons === 0) {
            endDesktopJoystick(e);
            return;
          }
          e.preventDefault();
          updateDesktopJoystick(e, false);
        });

        dom.desktopJoystickEl.addEventListener('pointerup', endDesktopJoystick);
        dom.desktopJoystickEl.addEventListener('pointercancel', endDesktopJoystick);
        dom.desktopJoystickEl.addEventListener('lostpointercapture', endDesktopJoystick);
      }

      if (dom.dashBtn) {
        dom.dashBtn.addEventListener('pointerdown', (e) => {
          if (state.paused || peers.isAnyOverlayVisible()) return;
          e.preventDefault();
          e.stopPropagation();
          sfx.ensureContext();
          triggerPlayerDash();
        });
      }
      if (dom.mobileDashBtn) {
        dom.mobileDashBtn.addEventListener('contextmenu', (e) => e.preventDefault());
        dom.mobileDashBtn.addEventListener('pointerdown', (e) => {
          if (state.paused || peers.isAnyOverlayVisible()) return;
          if (joystickPointerId !== null && e.pointerId === joystickPointerId) return;
          e.preventDefault();
          e.stopPropagation();
          if (dashPointerId !== null) return;
          dashPointerId = e.pointerId;
          dom.mobileDashBtn.classList.add('pressed');
          try {
            dom.mobileDashBtn.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          sfx.ensureContext();
          triggerPlayerDash();
        });
        dom.mobileDashBtn.addEventListener('pointerup', finishDashPress);
        dom.mobileDashBtn.addEventListener('pointercancel', finishDashPress);
        dom.mobileDashBtn.addEventListener('lostpointercapture', finishDashPress);
      }

      // 4. Right-Hand Multi-Touch Skill Buttons (Isolated pointerId + unified window release guard!)
      for (const [skillId, btn] of Object.entries(dom.skillButtons)) {
        if (!btn) continue;
        const btnKey = `btn-${skillId}`;
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
        btn.addEventListener(
          'pointerdown',
          (e) => {
            if (state.paused || peers.isAnyOverlayVisible()) return;
            if (desktopJoyPointerId !== null && e.pointerId === desktopJoyPointerId) return;
            // Safety guard: never let a stale joystick pointerId swallow a right-thumb skill press!
            if (joystickPointerId !== null && e.pointerId === joystickPointerId) {
              endFloatingJoystick();
            }
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            sfx.ensureContext();

            // If this skill is blocked on serve while another valid skill is already charging, warn without breaking the active hold!
            if (isSkillBlockedForServe(skillId) && activeSkillPointers.size > 0) {
              callbacks.beginChargeOrSwing(skillId, btnKey);
              return;
            }

            // Cleanly release any lingering right-hand visual press so switching Drive <-> Skill fires on frame 0!
            if (activeSkillPointers.size > 0) {
              clearAllSkillPointers(false);
            }

            activeSkillPointers.set(e.pointerId, {
              skillId,
              btnKey,
              btn,
              slidable: true,
            });
            btn.classList.add('pressed');
            callbacks.beginChargeOrSwing(skillId, btnKey);
          },
          { passive: false }
        );
        btn.addEventListener('pointerup', (e) => {
          finishSkillPointer(e.pointerId, false);
        });
        btn.addEventListener('pointercancel', (e) => {
          finishSkillPointer(e.pointerId, true);
        });
      }

      dom.diffButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const diff = btn.dataset.diff;
          if (AI_PRESETS[diff]) {
            state.difficulty = diff;
            if (utils.savePrefs) utils.savePrefs({ difficulty: diff });
            updateControlsUI();
          }
        });
      });

      dom.winScoreButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const score = Number(btn.dataset.score);
          if (score === 7 || score === 11 || score === 15) {
            state.winScore = score;
            if (utils.savePrefs) utils.savePrefs({ winScore: score });
            updateControlsUI();
            peers.updateHUD();
          }
        });
      });

      window.addEventListener('keydown', (e) => {
        if (isTypingInInput()) return;

        const code = e.code;
        if (
          code === 'Space' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight'
        ) {
          e.preventDefault();
        }

        state.keys[code] = true;

        if (!e.repeat) {
          const sub = peers.isSubViewOpen();

          if (code === 'ShiftLeft' || code === 'ShiftRight') {
            if (!state.paused && (state.mode === 'playing' || state.mode === 'serve_ready')) {
              triggerPlayerDash();
            }
          } else if (
            code === 'ArrowLeft' ||
            code === 'ArrowRight' ||
            code === 'ArrowUp' ||
            code === 'ArrowDown'
          ) {
            const nowMs = performance.now();
            if (
              !state.paused &&
              state.lastMoveTap.code === code &&
              nowMs - state.lastMoveTap.timeMs < 230 &&
              state.mode === 'playing'
            ) {
              const tapDx = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
              const tapDy = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0;
              triggerPlayerDash(tapDx, tapDy);
              state.lastMoveTap.code = null;
            } else {
              state.lastMoveTap.code = code;
              state.lastMoveTap.timeMs = nowMs;
            }
          } else if (code === 'KeyC') {
            state.autoChase = !state.autoChase;
            if (utils.savePrefs) utils.savePrefs({ autoChase: state.autoChase });
            if (isOnlineGuest()) callbacks.sendGuestInput(true);
            peers.updateHUD();
            const { localChar } = getPerspective();
            peers.spawnPopup(
              localChar.x,
              localChar.y - 48,
              state.autoChase ? '🧲 TỰ DI CHUYỂN: BẬT' : '🧲 TỰ DI CHUYỂN: TẮT',
              '#7dd3fc',
              0.92,
              { localOnly: true }
            );
          } else if (code === 'KeyH') {
            state.showMovementGuide = !state.showMovementGuide;
            if (utils.savePrefs) utils.savePrefs({ showMovementGuide: state.showMovementGuide });
            peers.updateHUD();
          } else if (code === 'KeyP') {
            if (!sub.any && state.gameType !== 'online') {
              callbacks.togglePause();
            }
          } else if (code === 'Escape') {
            if (sub.guideOpen) {
              peers.closeGuide();
            } else if (sub.customizerOpen) {
              peers.closeCustomizer();
            } else if (sub.lobbyOpen) {
              peers.closeOnlineLobby();
            } else if (state.mode === 'gameover') {
              onlineEscConfirmUntilMs = 0;
              callbacks.returnToMenu();
            } else if (state.gameType === 'online') {
              if (state.online.connected) {
                const nowMs = performance.now();
                if (nowMs <= onlineEscConfirmUntilMs) {
                  onlineEscConfirmUntilMs = 0;
                  callbacks.returnToMenu();
                } else {
                  onlineEscConfirmUntilMs = nowMs + 2500;
                  const { localChar } = getPerspective();
                  peers.spawnPopup(
                    localChar.x,
                    localChar.y - 56,
                    '⚠️ Nhấn Esc lần nữa trong 2.5s để rời phòng!',
                    '#fbbf24',
                    0.96,
                    { bouncy: true, localOnly: true }
                  );
                }
              } else {
                onlineEscConfirmUntilMs = 0;
                callbacks.returnToMenu();
              }
            } else if (
              state.mode === 'playing' ||
              state.mode === 'serve_ready' ||
              state.mode === 'point_pause'
            ) {
              callbacks.togglePause();
            }
          }

          const mappedSkill = KEY_TO_SKILL[code];
          if (mappedSkill) {
            if (!state.paused && (state.mode === 'playing' || state.mode === 'serve_ready')) {
              callbacks.beginChargeOrSwing(mappedSkill, code);
            } else if (
              !state.paused &&
              code === 'Space' &&
              !sub.any &&
              (state.mode === 'start' ||
                (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35))
            ) {
              peers.restartMatchOrRematch();
            }
          } else if (code === 'Enter' && !sub.any && !state.paused) {
            if (
              state.mode === 'start' ||
              (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35)
            ) {
              peers.restartMatchOrRematch();
            }
          }
        }

        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      });

      window.addEventListener('keyup', (e) => {
        if (isTypingInInput()) return;
        state.keys[e.code] = false;
        if (KEY_TO_SKILL[e.code]) {
          callbacks.releaseChargeOrSwing(e.code);
        }
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      });

      window.addEventListener('blur', () => {
        clearAllMovementInputs();
        if (
          state.gameType !== 'online' &&
          (state.mode === 'playing' || state.mode === 'serve_ready') &&
          !state.paused
        ) {
          callbacks.setPaused(true);
        }
      });
      window.addEventListener('pagehide', () => {
        clearAllMovementInputs();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          clearAllMovementInputs();
          if (
            state.gameType !== 'online' &&
            (state.mode === 'playing' || state.mode === 'serve_ready') &&
            !state.paused
          ) {
            callbacks.setPaused(true);
          }
        }
      });

      // Bind submodule DOM listeners
      if (peers.bindHudListeners) peers.bindHudListeners();
      if (peers.bindOverlayListeners) peers.bindOverlayListeners();
      if (peers.bindLobbyListeners) peers.bindLobbyListeners();

      // Strict Mobile Anti-Zoom Guard (blocks iOS Safari pinch/double-tap zoom while NEVER blocking menu taps, clicks, or modal scroll!)
      const asElement = (target) =>
        target && target.nodeType === 1
          ? target
          : target && target.parentElement
            ? target.parentElement
            : null;

      const isInteractiveTarget = (target) => {
        const el = asElement(target);
        return Boolean(
          el &&
            el.closest &&
            el.closest('button, input, textarea, select, label, a, .hud, .overlay, .overlay-card')
        );
      };

      const preventGestureZoom = (e) => {
        e.preventDefault();
      };
      document.addEventListener('gesturestart', preventGestureZoom, { passive: false });
      document.addEventListener('gesturechange', preventGestureZoom, { passive: false });
      document.addEventListener('gestureend', preventGestureZoom, { passive: false });

      // Block 2+ finger pinch-zoom everywhere; NEVER preventDefault on 1-finger touchmove so button taps & modal scroll never freeze!
      document.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches && e.touches.length > 1) {
            e.preventDefault();
          }
        },
        { passive: false }
      );

      // Safety release: when OS reports 0 active touches on screen, immediately clear any leaked touch pointerIds!
      const resetAllTouchPointersIfIdle = (e, isCancel = false) => {
        if (e.touches && e.touches.length > 0) return;
        if (joystickPointerId !== null) endFloatingJoystick();
        if (desktopJoyPointerId !== null) endDesktopJoystick();
        if (canvasMousePointerId !== null) endCanvasMousePointer();
        if (dashPointerId !== null) finishDashPress();
        if (activeSkillPointers.size > 0) {
          clearAllSkillPointers(!isCancel);
          if (isCancel && callbacks.cancelCharge) callbacks.cancelCharge();
        }
      };

      document.addEventListener(
        'touchcancel',
        (e) => resetAllTouchPointersIfIdle(e, true),
        { passive: true }
      );

      // Block iOS Safari double-tap zoom on non-input gameplay areas without blocking modal taps or button clicks
      let lastGameplayTouchEndMs = 0;
      document.addEventListener(
        'touchend',
        (e) => {
          resetAllTouchPointersIfIdle(e, false);
          if (!e.touches || e.touches.length > 0) return;
          if (peers.isAnyOverlayVisible() || isInteractiveTarget(e.target)) {
            lastGameplayTouchEndMs = 0;
            return;
          }
          const nowMs = performance.now();
          if (nowMs - lastGameplayTouchEndMs <= 320) {
            e.preventDefault();
          }
          lastGameplayTouchEndMs = nowMs;
        },
        { passive: false }
      );

      document.addEventListener(
        'dblclick',
        (e) => {
          if (!peers.isAnyOverlayVisible() && !isTypingInInput() && !isInteractiveTarget(e.target)) {
            e.preventDefault();
          }
        },
        { passive: false }
      );

      peers.syncOrientationUI();
    }

    return {
      hasActivePointers,
      positionFloatingJoystickIdle,
      syncJoystickViewport,
      getMoveState,
      getLocalMoveInput,
      clearAllMovementInputs,
      getDirectionBias,
      triggerPlayerDash,
      updateControlsUI,
      bindInputListeners,
    };
  };
})();
