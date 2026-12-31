(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI, HUD, CUSTOMIZER, ONLINE LOBBY & INPUT FACTORY
  // Owns all DOM references, uiCache dirty-checking, popups & event listeners
  // =========================================================================
  PB.createUI = function createUI({ state, C, utils, perspective, rules, sfx, callbacks }) {
    const {
      LOGICAL_W,
      LOGICAL_H,
      NET_Y,
      MAX_ALLOWED_BOUNCES,
      JOYSTICK_BASE_RADIUS,
      JOYSTICK_KNOB_RADIUS,
      JOYSTICK_MAX_RADIUS,
      JOYSTICK_DEADZONE,
      JOYSTICK_SATURATE_RATIO,
      JOYSTICK_RESPONSE_EXP,
      JOYSTICK_FOLLOW_RATIO,
      DASH_MIN_STAMINA,
      MAX_POPUPS,
      PROFILE_PRESETS,
      AI_PRESETS,
      SKILLS,
    } = C;

    const { savePlayerProfile, isMobileViewport } = utils;
    const {
      isDuelLike,
      isOnlineHost,
      isOnlineGuest,
      isMirroredView,
      viewX,
      viewY,
      getInvertedGuestVector,
      getPerspective,
    } = perspective;
    const {
      getStaminaTier,
      getHeightZone,
      getRecommendedCounterForPlayer,
      isSkillBlockedForServe,
    } = rules;

    // =========================================================================
    // DOM REFERENCES
    // =========================================================================
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas ? canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d') : null;

    const modeSubtitleEl = document.getElementById('modeSubtitle');
    const matchScoreCard = document.getElementById('matchScoreCard');
    const matchScoreLabelEl = document.getElementById('matchScoreLabel');
    const rallyLabelEl = document.getElementById('rallyLabel');
    const statRallyCard = document.querySelector('.stat-rally');
    const bouncesLabelEl = document.getElementById('bouncesLabel');
    const playerScoreValueEl = document.getElementById('playerScoreValue');
    const aiScoreValueEl = document.getElementById('aiScoreValue');
    const rallyValueEl = document.getElementById('rallyValue');
    const highScoreValueEl = document.getElementById('highScoreValue');
    const bounceDotEls = Array.from(document.querySelectorAll('.bounce-dot'));

    const modeToggleBtn = document.getElementById('modeToggleBtn');
    const rulesToggleBtn = document.getElementById('rulesToggleBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const onlinePingBadge = document.getElementById('onlinePingBadge');
    const onlinePingTextEl = document.getElementById('onlinePingText');
    const emoteWrapEl = document.getElementById('emoteWrap');
    const emoteToggleBtn = document.getElementById('emoteToggleBtn');
    const emoteMenuEl = document.getElementById('emoteMenu');
    const emoteButtons = Array.from(document.querySelectorAll('.emote-opt[data-emote]'));
    const reconnectRoomBtn = document.getElementById('reconnectRoomBtn');
    const startOverlay = document.getElementById('startOverlay');
    const pauseOverlay = document.getElementById('pauseOverlay');
    const resumeBtn = document.getElementById('resumeBtn');
    const pauseRestartBtn = document.getElementById('pauseRestartBtn');
    const pauseMenuBtn = document.getElementById('pauseMenuBtn');
    const gameOverOverlay = document.getElementById('gameOverOverlay');

    // Portal modal overlays directly to <body> so mobile .stage-wrap container-type: size NEVER traps position: fixed or corrupts Game Over hit-testing!
    if (document.body) {
      for (const ov of [startOverlay, pauseOverlay, gameOverOverlay]) {
        if (ov && ov.parentElement !== document.body) {
          document.body.appendChild(ov);
        }
      }
    }
    const startBtn = document.getElementById('startBtn');
    const playAgainBtn = document.getElementById('playAgainBtn');
    const gameOverMenuBtn = document.getElementById('gameOverMenuBtn');
    const restartTopBtn = document.getElementById('restartTopBtn');
    const menuTopBtn = document.getElementById('menuTopBtn');
    const soundToggleBtn = document.getElementById('soundToggle');

    const pickDuelBtn = document.getElementById('pickDuelBtn');
    const pickOnlineBtn = document.getElementById('pickOnlineBtn');
    const pickWallBtn = document.getElementById('pickWallBtn');
    const autoChaseBtn = document.getElementById('autoChaseBtn');
    const moveGuideBtn = document.getElementById('moveGuideBtn');
    const desktopJoystickEl = document.getElementById('desktopJoystick');
    const desktopJoystickKnobEl = document.getElementById('desktopJoystickKnob');
    const dashBtn = document.getElementById('dashBtn');
    const mobileDashBtn = document.getElementById('mobileDashBtn');
    const skillsPanelEl = document.querySelector('.skills-panel');
    const joystickAnchorSlotEl = document.getElementById('joystickAnchorSlot');
    const floatingJoystickEl = document.getElementById('floatingJoystick');
    const floatingJoystickKnobEl = document.getElementById('floatingJoystickKnob');
    const difficultyBox = document.getElementById('difficultyBox');
    const menuDifficultyBox = document.getElementById('menuDifficultyBox');
    const diffButtons = Array.from(document.querySelectorAll('.diff-btn[data-diff]'));
    const menuWinScoreBox = document.getElementById('menuWinScoreBox');
    const winScoreButtons = Array.from(document.querySelectorAll('.winscore-btn[data-score]'));
    const heightZoneBadgeEl = document.getElementById('heightZoneBadge');

    // Stamina UI
    const playerStaminaWhoEl = document.getElementById('playerStaminaWho');
    const playerStaminaNumEl = document.getElementById('playerStaminaNum');
    const playerStaminaFillEl = document.getElementById('playerStaminaFill');
    const playerStaminaStatusEl = document.getElementById('playerStaminaStatus');
    const aiStaminaRowEl = document.getElementById('aiStaminaRow');
    const aiStaminaWhoEl = document.getElementById('aiStaminaWho');
    const aiStaminaNumEl = document.getElementById('aiStaminaNum');
    const aiStaminaFillEl = document.getElementById('aiStaminaFill');

    // Athlete Customizer, Guide & Online 2P Lobby UI
    const startMainView = document.getElementById('startMainView');
    const guideView = document.getElementById('guideView');
    const openGuideBtn = document.getElementById('openGuideBtn');
    const closeGuideBtn = document.getElementById('closeGuideBtn');
    const guideStartBtn = document.getElementById('guideStartBtn');
    const guideAutoChaseBtn = document.getElementById('guideAutoChaseBtn');
    const hapticToggleBtn = document.getElementById('hapticToggleBtn');
    const gestureDashToggleBtn = document.getElementById('gestureDashToggleBtn');
    const careerWinsEl = document.getElementById('careerWins');
    const careerRateEl = document.getElementById('careerRate');
    const careerBestStreakEl = document.getElementById('careerBestStreak');
    const resetCareerBtn = document.getElementById('resetCareerBtn');
    const customizerView = document.getElementById('customizerView');
    const onlineLobbyView = document.getElementById('onlineLobbyView');
    const createRoomBtn = document.getElementById('createRoomBtn');
    const hostRoomBox = document.getElementById('hostRoomBox');
    const hostRoomCodeEl = document.getElementById('hostRoomCode');
    const hostInviteUrlEl = document.getElementById('hostInviteUrl');
    const copyRoomCodeBtn = document.getElementById('copyRoomCodeBtn');
    const copyInviteLinkBtn = document.getElementById('copyInviteLinkBtn');
    const shareInviteLinkBtn = document.getElementById('shareInviteLinkBtn');
    const joinRoomInput = document.getElementById('joinRoomInput');
    const joinRoomBtn = document.getElementById('joinRoomBtn');
    const onlineStatusBox = document.getElementById('onlineStatusBox');
    const closeOnlineLobbyBtn = document.getElementById('closeOnlineLobbyBtn');
    const onlineCustomizerBtn = document.getElementById('onlineCustomizerBtn');
    const openCustomizerBtn = document.getElementById('openCustomizerBtn');
    const customizerBtnNameEl = document.getElementById('customizerBtnName');
    const closeCustomizerBtn = document.getElementById('closeCustomizerBtn');
    const customizerStartBtn = document.getElementById('customizerStartBtn');
    const playerNameInput = document.getElementById('playerNameInput');
    const previewCanvas = document.getElementById('previewCanvas');
    const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
    const jerseyBtns = Array.from(document.querySelectorAll('#jerseySwatches .swatch-btn'));
    const headgearBtns = Array.from(document.querySelectorAll('#headgearOptions .pill-opt'));
    const skinBtns = Array.from(document.querySelectorAll('#skinSwatches .swatch-btn'));
    const paddleBtns = Array.from(document.querySelectorAll('#paddleSwatches .swatch-btn'));
    const courtThemeBtns = Array.from(document.querySelectorAll('#courtThemeOptions .pill-opt'));

    const missReasonBadge = document.getElementById('missReasonBadge');
    const gameOverTitle = document.getElementById('gameOverTitle');
    const missReasonText = document.getElementById('missReasonText');
    const finalPrimaryLabel = document.getElementById('finalPrimaryLabel');
    const finalRallyEl = document.getElementById('finalRally');
    const finalHighScoreEl = document.getElementById('finalHighScore');
    const newRecordBanner = document.getElementById('newRecordBanner');
    const streakBannerEl = document.getElementById('streakBanner');
    const rematchNoticeEl = document.getElementById('rematchNotice');
    const statCountersEl = document.getElementById('statCounters');
    const statSmashesEl = document.getElementById('statSmashes');
    const statFaultsEl = document.getElementById('statFaults');
    const statAvgRallyEl = document.getElementById('statAvgRally');
    const maxShotSpeedBannerEl = document.getElementById('maxShotSpeedBanner');

    const skillButtons = {
      drive: document.getElementById('skillBtnDrive'),
      dink: document.getElementById('skillBtnDink'),
      spin: document.getElementById('skillBtnSpin'),
      smash: document.getElementById('skillBtnSmash'),
      lob: document.getElementById('skillBtnLob'),
      slice: document.getElementById('skillBtnSlice'),
    };
    const SKILL_IDS = Object.keys(SKILLS);

    const KEY_TO_SKILL = {
      Space: 'drive',
      KeyQ: 'dink',
      KeyW: 'spin',
      KeyE: 'smash',
      KeyR: 'lob',
      KeyF: 'slice',
    };

    // Dirty-check cache so 60FPS loop performs ZERO redundant DOM writes!
    const uiCache = {
      pStam: -1,
      pTier: '',
      aiStam: -1,
      aiTier: '',
      zone: '',
      dashDashing: null,
      dashCooldown: null,
      skills: Object.create(null),
      ctrlMoveSig: '',
      ctrlArmedSkill: '',
      ctrlDifficulty: '',
      ctrlWinScore: 0,
      pingSig: '',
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

    // Cached resting anchor & viewport dims for #floatingJoystick (zero layout reads during pointermove!)
    let cachedJoyAnchorX = 0;
    let cachedJoyAnchorY = 0;
    let cachedWinW = window.innerWidth || 390;
    let cachedWinH = window.innerHeight || 844;
    let joyAnchorDirty = true;
    let lastIdleJoyPosKey = '';

    function syncOrientationUI() {
      cachedWinW = window.innerWidth || cachedWinW;
      cachedWinH = window.innerHeight || cachedWinH;
      joyAnchorDirty = true;
      lastIdleJoyPosKey = '';
      positionFloatingJoystickIdle();
    }

    function tryLockPortraitOrientation() {
      try {
        if (
          window.screen &&
          window.screen.orientation &&
          typeof window.screen.orientation.lock === 'function'
        ) {
          window.screen.orientation.lock('portrait').catch(() => {});
        }
      } catch {
        // Safely ignore on iOS Safari or browsers without orientation lock support
      }
    }

    function positionFloatingJoystickIdle() {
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

    // =========================================================================
    // DISPLAY & SHARED INPUT HELPERS
    // =========================================================================
    function getHostDisplayName() {
      if (isOnlineGuest() && state.online.hostProfile && state.online.hostProfile.name) {
        return state.online.hostProfile.name.trim() || 'Chủ phòng';
      }
      return (state.playerProfile.name || 'Bạn').trim() || 'Bạn';
    }

    function getGuestDisplayName() {
      if (isOnlineGuest()) {
        return (state.playerProfile.name || 'Khách').trim() || 'Khách';
      }
      if (state.gameType === 'online' && state.online.guestProfile && state.online.guestProfile.name) {
        return state.online.guestProfile.name.trim() || 'Khách';
      }
      return 'AI';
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

    function clearAllMovementInputs() {
      for (const k of Object.keys(state.keys)) {
        state.keys[k] = false;
      }
      const hadSkillOrCanvas = activeSkillPointers.size > 0 || canvasMousePointerId !== null;
      if (desktopJoyPointerId !== null && desktopJoystickEl && desktopJoystickEl.releasePointerCapture) {
        try {
          desktopJoystickEl.releasePointerCapture(desktopJoyPointerId);
        } catch {
          // ignore if not captured
        }
      }
      if (dashPointerId !== null && mobileDashBtn && mobileDashBtn.releasePointerCapture) {
        try {
          mobileDashBtn.releasePointerCapture(dashPointerId);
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
      if (desktopJoystickEl) desktopJoystickEl.classList.remove('active');
      if (desktopJoystickKnobEl) desktopJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      if (mobileDashBtn) mobileDashBtn.classList.remove('pressed');
      if (floatingJoystickEl) floatingJoystickEl.classList.remove('active');
      positionFloatingJoystickIdle();
      if (isOnlineGuest()) callbacks.sendGuestInput(true);
      updateControlsUI();
    }

    function getDirectionBias() {
      const mv = getMoveState(0.35);
      if (mv.left && !mv.right) return -1;
      if (mv.right && !mv.left) return 1;
      return 0;
    }

    function isSubViewOpen() {
      const customizerOpen = Boolean(customizerView && !customizerView.classList.contains('hidden'));
      const lobbyOpen = Boolean(onlineLobbyView && !onlineLobbyView.classList.contains('hidden'));
      const guideOpen = Boolean(guideView && !guideView.classList.contains('hidden'));
      return { customizerOpen, lobbyOpen, guideOpen, any: customizerOpen || lobbyOpen || guideOpen };
    }

    function isTypingInInput() {
      const el = document.activeElement;
      return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
    }

    // =========================================================================
    // HUD, STAMINA & SKILL RISK UI SYNC
    // =========================================================================
    const QUICK_EMOTES = {
      gg: { text: '👍 Hay quá!', color: '#7dd3fc' },
      fire: { text: '🔥 Đỉnh thật!', color: '#fb923c' },
      phew: { text: '😅 Hú hồn!', color: '#fde047' },
    };
    let lastEmoteSentMs = 0;

    function showEmotePopup(id, fromPeer = false) {
      const em = QUICK_EMOTES[id];
      if (!em) return;
      const { localChar, oppChar } = getPerspective();
      const speakerChar = fromPeer ? oppChar : localChar;
      if (!speakerChar) return;
      const speakerRole = speakerChar === state.ai ? 'ai' : 'player';
      spawnPopup(speakerChar.x, speakerChar.y - 54, em.text, em.color, 1.08, {
        bouncy: true,
        localOnly: true,
        speaker: speakerRole,
      });
      if (fromPeer && sfx.playTargetHit) sfx.playTargetHit();
    }

    function onGuestDisconnected(code) {
      if (!code) return;
      if (joinRoomInput) joinRoomInput.value = code;
      if (reconnectRoomBtn) {
        reconnectRoomBtn.dataset.room = code;
        reconnectRoomBtn.textContent = `🔄 Vào lại phòng ${code}`;
        reconnectRoomBtn.classList.remove('hidden');
      }
    }

    function hideReconnectButton() {
      if (reconnectRoomBtn) reconnectRoomBtn.classList.add('hidden');
    }

    function updatePingBadge() {
      if (!onlinePingBadge) return;
      const net = state.online;
      const showPing = state.gameType === 'online' && net.connected && state.mode !== 'start';
      const ms = net.pingMs;
      const stale = Boolean(net.pingStale);
      const tier = !showPing
        ? 'hide'
        : stale
          ? 'bad'
          : ms === null
            ? 'wait'
            : ms < 70
              ? 'good'
              : ms < 150
                ? 'warn'
                : 'bad';
      const text = !showPing
        ? ''
        : stale
          ? ms !== null
            ? `${ms}ms!`
            : 'Lag'
          : ms !== null
            ? `${ms}ms`
            : '...ms';
      const sig = `${showPing ? 1 : 0}|${tier}|${text}`;
      if (sig === uiCache.pingSig) return;
      uiCache.pingSig = sig;

      onlinePingBadge.classList.toggle('hidden', !showPing);
      if (!showPing) return;

      if (onlinePingTextEl) {
        onlinePingTextEl.textContent = text;
      } else {
        onlinePingBadge.textContent = text;
      }
      onlinePingBadge.classList.remove('ping-good', 'ping-warn', 'ping-bad');
      if (tier === 'good') onlinePingBadge.classList.add('ping-good');
      else if (tier === 'warn') onlinePingBadge.classList.add('ping-warn');
      else if (tier === 'bad') onlinePingBadge.classList.add('ping-bad');

      const qualityLabel =
        tier === 'good'
          ? 'Mượt'
          : tier === 'warn'
            ? 'Trung bình'
            : tier === 'bad'
              ? stale
                ? 'Mạng chậm / mất gói'
                : 'Ping cao'
              : 'Đang đo';
      onlinePingBadge.title =
        ms !== null
          ? `Độ trễ mạng Online: ${ms}ms (${qualityLabel})`
          : `Độ trễ mạng Online (${qualityLabel})`;
    }

    function syncToggleBtn(btn, isOn, onText, offText) {
      if (!btn) return;
      btn.textContent = isOn ? onText : offText;
      btn.classList.toggle('active', Boolean(isOn));
      btn.setAttribute('aria-pressed', String(Boolean(isOn)));
    }

    const startSubViews = [startMainView, guideView, customizerView, onlineLobbyView];
    function showStartView(activeView) {
      for (let i = 0; i < startSubViews.length; i++) {
        const el = startSubViews[i];
        if (el) el.classList.toggle('hidden', el !== activeView);
      }
    }

    function isOverlayShown(el) {
      if (!el) return false;
      if (el.classList.contains('visible')) return true;
      const d = el.style && el.style.display;
      return Boolean(d && d !== 'none' && !el.classList.contains('hidden'));
    }

    function isAnyOverlayVisible() {
      return Boolean(
        isOverlayShown(startOverlay) ||
          isOverlayShown(pauseOverlay) ||
          isOverlayShown(gameOverOverlay)
      );
    }

    function syncOverlayBodyClass() {
      const overlayOpen = isAnyOverlayVisible();
      if (document.body) {
        document.body.classList.toggle('overlay-open', overlayOpen);
      }
      if (
        overlayOpen &&
        (joystickPointerId !== null ||
          desktopJoyPointerId !== null ||
          activeSkillPointers.size > 0 ||
          canvasMousePointerId !== null ||
          dashPointerId !== null)
      ) {
        clearAllMovementInputs();
      }
    }

    function updateHUD() {
      const isDuel = isDuelLike();
      const isOnline = state.gameType === 'online';
      const mirrored = isMirroredView();
      const isMobile = isMobileViewport();
      const targetScore = state.winScore || C.WIN_SCORE || 11;

      if (modeSubtitleEl) {
        if (isOnline) {
          const roleTag = state.online.role === 'guest' ? 'KHÁCH • MIRROR 180°' : 'CHỦ PHÒNG';
          const roomTag = state.online.roomCode ? ` #${state.online.roomCode}` : '';
          modeSubtitleEl.textContent = `Online 2P (${roleTag}${roomTag}) • ${targetScore}đ • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`;
        } else {
          modeSubtitleEl.textContent = isDuel
            ? `1v1 Đối Kháng • ${targetScore}đ • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`
            : 'Chế độ Đánh Tường (Wall Drill)';
        }
      }

      if (modeToggleBtn) {
        modeToggleBtn.textContent = isMobile
          ? isOnline
            ? '🌐 2P'
            : isDuel
              ? '⚔️ 1v1'
              : '🧱 Tường'
          : isOnline
            ? `🌐 Online (${state.online.role === 'guest' ? 'Guest' : 'Host'})`
            : isDuel
              ? '⚔️ 1v1 vs AI'
              : '🧱 Đánh Tường';
      }

      if (rulesToggleBtn) {
        rulesToggleBtn.textContent = isMobile
          ? state.proRules
            ? '⚖️ Chuẩn'
            : '⚖️ Tự do'
          : state.proRules
            ? '⚖️ Luật Chuẩn: BẬT'
            : '⚖️ Luật Chuẩn: TẮT';
      }

      if (restartTopBtn) restartTopBtn.textContent = isMobile ? '↻' : '↻ Chơi lại';
      if (menuTopBtn) menuTopBtn.textContent = isMobile ? '🏠' : '🏠 Menu';

      const localName = (state.playerProfile.name || 'Bạn').trim() || 'Bạn';
      const oppName = isOnline
        ? mirrored
          ? getHostDisplayName()
          : getGuestDisplayName()
        : 'AI';

      if (matchScoreLabelEl) {
        matchScoreLabelEl.textContent = isMobile
          ? 'TỈ SỐ'
          : `TỈ SỐ (${localName.toUpperCase()} - ${oppName.toUpperCase()})`;
      }
      if (playerStaminaWhoEl) {
        playerStaminaWhoEl.textContent = `⚡ ${localName.toUpperCase()}`;
      }
      if (aiStaminaWhoEl) {
        aiStaminaWhoEl.textContent = isOnline
          ? `👤 ${oppName.toUpperCase()}`
          : '🤖 ĐỐI THỦ AI';
      }
      if (customizerBtnNameEl) {
        customizerBtnNameEl.textContent = localName;
      }
      if (rallyLabelEl) rallyLabelEl.textContent = isMobile ? 'RALLY' : 'RALLY / COMBO';
      if (bouncesLabelEl) bouncesLabelEl.textContent = isMobile ? 'NẢY' : 'LẦN NẢY';

      if (rulesToggleBtn) {
        rulesToggleBtn.classList.toggle('active', state.proRules);
        rulesToggleBtn.setAttribute('aria-pressed', String(state.proRules));
        rulesToggleBtn.classList.toggle('hidden', !isDuel);
      }

      if (pauseBtn) {
        const canPause =
          state.gameType !== 'online' && (state.mode === 'playing' || state.mode === 'serve_ready');
        pauseBtn.classList.toggle('hidden', !canPause);
        pauseBtn.textContent = state.paused ? (isMobile ? '▶' : '▶ Tiếp tục') : '⏸';
        pauseBtn.classList.toggle('active', state.paused);
      }

      updatePingBadge();

      if (emoteWrapEl) {
        const showEmote = state.gameType === 'online' && state.online.connected && state.mode !== 'start';
        emoteWrapEl.classList.toggle('hidden', !showEmote);
        if (!showEmote && emoteMenuEl) emoteMenuEl.classList.add('hidden');
      }

      syncToggleBtn(autoChaseBtn, state.autoChase, '🧲 Tự di chuyển: BẬT', '🧲 Tự di chuyển: TẮT');
      syncToggleBtn(guideAutoChaseBtn, state.autoChase, '🧲 Tự di chuyển: BẬT', '🧲 Tự di chuyển: TẮT');
      syncToggleBtn(moveGuideBtn, state.showMovementGuide, '💡 Chỉ dẫn sân: BẬT', '💡 Chỉ dẫn sân: TẮT');
      syncToggleBtn(hapticToggleBtn, state.hapticEnabled, '📳 Rung: BẬT', '📳 Rung: TẮT');
      syncToggleBtn(gestureDashToggleBtn, state.autoGestureDash, '⚡ Trượt ẩn: BẬT', '⚡ Trượt ẩn: TẮT');
      if (soundToggleBtn) {
        soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
        soundToggleBtn.setAttribute('aria-pressed', String(Boolean(sfx.enabled)));
      }

      if (matchScoreCard) matchScoreCard.classList.toggle('hidden', !isDuel);
      if (difficultyBox) difficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
      if (menuDifficultyBox) menuDifficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
      if (menuWinScoreBox) menuWinScoreBox.classList.toggle('hidden', !isDuel);
      if (aiStaminaRowEl) aiStaminaRowEl.classList.toggle('hidden', !isDuel);

      if (pickDuelBtn) pickDuelBtn.classList.toggle('active', state.gameType === 'duel');
      if (pickOnlineBtn) pickOnlineBtn.classList.toggle('active', state.gameType === 'online');
      if (pickWallBtn) pickWallBtn.classList.toggle('active', state.gameType === 'wall');

      // Always display YOUR score on the left and OPPONENT score on the right!
      if (playerScoreValueEl) playerScoreValueEl.textContent = String(mirrored ? state.aiScore : state.playerScore);
      if (aiScoreValueEl) aiScoreValueEl.textContent = String(mirrored ? state.playerScore : state.aiScore);
      if (rallyValueEl) rallyValueEl.textContent = String(state.rally);
      if (statRallyCard) statRallyCard.classList.toggle('rally-hot', state.rally >= 8);
      if (highScoreValueEl) highScoreValueEl.textContent = String(state.highScore);

      const b = state.ball.bounces;
      bounceDotEls.forEach((dot, idx) => {
        dot.classList.remove('active-1', 'active-2', 'active-fail');
        if (b > MAX_ALLOWED_BOUNCES) {
          dot.classList.add('active-fail');
        } else if (idx < b) {
          dot.classList.add('active-1');
        }
      });

      if (skillsPanelEl) {
        skillsPanelEl.classList.toggle('show-mobile-dash', Boolean(state.showMobileDashButton));
      }

      syncOverlayBodyClass();
      positionFloatingJoystickIdle();
    }

    function updateStaminaAndLiveUI() {
      const { localChar: myChar, oppChar, incomingPhase } = getPerspective();
      const pStam = Math.round(myChar.stamina);
      const aiStam = Math.round(oppChar.stamina);
      const pTier = getStaminaTier(myChar.stamina);
      const aiTier = getStaminaTier(oppChar.stamina);

      if (pStam !== uiCache.pStam) {
        uiCache.pStam = pStam;
        if (playerStaminaNumEl) playerStaminaNumEl.textContent = `${pStam}%`;
        if (playerStaminaFillEl) {
          playerStaminaFillEl.style.transform = `scaleX(${(pStam / 100).toFixed(2)})`;
        }
      }
      if (pTier !== uiCache.pTier) {
        uiCache.pTier = pTier;
        if (playerStaminaFillEl) {
          playerStaminaFillEl.classList.toggle('low', pTier === 'low');
          playerStaminaFillEl.classList.toggle('exhausted', pTier === 'exhausted');
        }
        if (playerStaminaStatusEl) {
          playerStaminaStatusEl.classList.remove('low', 'exhausted');
          if (pTier === 'exhausted') {
            playerStaminaStatusEl.textContent = 'Kiệt sức! 50% tốc độ • Dễ hỏng skill';
            playerStaminaStatusEl.classList.add('exhausted');
          } else if (pTier === 'low') {
            playerStaminaStatusEl.textContent = 'Đuối sức • 76% tốc độ • Dùng Q hồi nhịp';
            playerStaminaStatusEl.classList.add('low');
          } else {
            playerStaminaStatusEl.textContent = 'Sung sức • 100% tốc độ';
          }
        }
      }

      if (aiStam !== uiCache.aiStam) {
        uiCache.aiStam = aiStam;
        if (aiStaminaNumEl) aiStaminaNumEl.textContent = `${aiStam}%`;
        if (aiStaminaFillEl) {
          aiStaminaFillEl.style.transform = `scaleX(${(aiStam / 100).toFixed(2)})`;
        }
      }
      if (aiTier !== uiCache.aiTier) {
        uiCache.aiTier = aiTier;
        if (aiStaminaFillEl) {
          aiStaminaFillEl.classList.toggle('low', aiTier === 'low');
          aiStaminaFillEl.classList.toggle('exhausted', aiTier === 'exhausted');
        }
      }

      const b = state.ball;
      const zone = getHeightZone(b.z);
      b.heightZone = zone;
      if (zone !== uiCache.zone) {
        uiCache.zone = zone;
        if (heightZoneBadgeEl) {
          heightZoneBadgeEl.classList.remove('zone-high', 'zone-low');
          if (zone === 'high') {
            heightZoneBadgeEl.textContent = 'CAO • SMASH!';
            heightZoneBadgeEl.classList.add('zone-high');
          } else if (zone === 'low') {
            heightZoneBadgeEl.textContent = 'THẤP • DINK/SLICE';
            heightZoneBadgeEl.classList.add('zone-low');
          } else {
            heightZoneBadgeEl.textContent = 'TRUNG • DRIVE';
          }
        }
      }

      const rec = getRecommendedCounterForPlayer();
      state.recommendedCounter = rec;

      const ballViewY = viewY(b.y);
      const smashOpp =
        state.mode === 'playing' &&
        b.phase === incomingPhase &&
        zone === 'high' &&
        ballViewY > NET_Y - 120;

      if (dashBtn || mobileDashBtn) {
        const isDashing = (myChar.dashTimer || 0) > 0;
        const isDashCd = (myChar.dashCooldown || 0) > 0 || myChar.stamina < DASH_MIN_STAMINA;
        if (isDashing !== uiCache.dashDashing) {
          uiCache.dashDashing = isDashing;
          if (dashBtn) dashBtn.classList.toggle('dashing', isDashing);
          if (mobileDashBtn) mobileDashBtn.classList.toggle('dashing', isDashing);
        }
        if (isDashCd !== uiCache.dashCooldown) {
          uiCache.dashCooldown = isDashCd;
          if (dashBtn) dashBtn.classList.toggle('cooldown', isDashCd);
          if (mobileDashBtn) mobileDashBtn.classList.toggle('cooldown', isDashCd);
        }
      }

      for (let i = 0; i < SKILL_IDS.length; i++) {
        const id = SKILL_IDS[i];
        const btn = skillButtons[id];
        if (!btn) continue;
        const skill = SKILLS[id];
        const serveLocked = isSkillBlockedForServe(id);
        const risky = !serveLocked && (myChar.stamina < skill.cost || (pTier === 'exhausted' && skill.cost >= 14));
        const isPick = !serveLocked && Boolean(rec && rec.skill === id && id !== 'drive');
        const isSmashOpp = id === 'smash' && !serveLocked && smashOpp && !risky;
        const sig = (serveLocked ? 1 : 0) | (risky ? 2 : 0) | (isPick ? 4 : 0) | (isSmashOpp ? 8 : 0);
        if (uiCache.skills[id] !== sig) {
          uiCache.skills[id] = sig;
          btn.classList.toggle('serve-locked', serveLocked);
          btn.classList.toggle('low-stamina-risk', risky);
          btn.classList.toggle('counter-pick', isPick);
          if (id === 'smash') btn.classList.toggle('smash-opportunity', isSmashOpp);
        }
      }
    }

    function updateControlsUI() {
      if (desktopJoystickKnobEl && !isMobileViewport() && !state.analogMove.holding) {
        const mv = getLocalMoveInput();
        const moveSig = `${mv.dx},${mv.dy}`;
        if (moveSig !== uiCache.ctrlMoveSig) {
          uiCache.ctrlMoveSig = moveSig;
          const maxDist = Math.max(12, JOYSTICK_MAX_RADIUS || 36);
          const kx = mv.dx * maxDist;
          const ky = mv.dy * maxDist;
          desktopJoystickKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
          if (desktopJoystickEl) {
            desktopJoystickEl.classList.toggle('active', mv.dx !== 0 || mv.dy !== 0);
          }
        }
      }

      if (state.armedSkill !== uiCache.ctrlArmedSkill) {
        uiCache.ctrlArmedSkill = state.armedSkill;
        for (let i = 0; i < SKILL_IDS.length; i++) {
          const id = SKILL_IDS[i];
          const btn = skillButtons[id];
          if (btn) btn.classList.toggle('armed', state.armedSkill === id);
        }
      }

      if (state.difficulty !== uiCache.ctrlDifficulty) {
        uiCache.ctrlDifficulty = state.difficulty;
        diffButtons.forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
        });
      }

      const targetScore = state.winScore || C.WIN_SCORE || 11;
      if (targetScore !== uiCache.ctrlWinScore) {
        uiCache.ctrlWinScore = targetScore;
        winScoreButtons.forEach((btn) => {
          btn.classList.toggle('active', Number(btn.dataset.score) === targetScore);
        });
      }
    }

    // =========================================================================
    // OVERLAY, POPUP, LOBBY & CUSTOMIZER HELPERS
    // =========================================================================
    function setOnlineStatus(msg, tone = 'info') {
      if (!onlineStatusBox) return;
      onlineStatusBox.textContent = msg;
      onlineStatusBox.classList.remove('status-ok', 'status-err');
      if (tone === 'ok') onlineStatusBox.classList.add('status-ok');
      if (tone === 'err') onlineStatusBox.classList.add('status-err');
    }

    function buildInviteUrl(code) {
      const cleanCode = String(code || '').trim().toUpperCase();
      if (!cleanCode) return '';
      const base = window.location.href.split(/[?#]/)[0];
      return `${base}?room=${encodeURIComponent(cleanCode)}`;
    }

    function copyTextToClipboard(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
      }
      return fallbackCopyText(text);
    }

    function fallbackCopyText(text) {
      return new Promise((resolve, reject) => {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-9999px';
          ta.style.left = '-9999px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ta.setSelectionRange(0, text.length);
          const ok = document.execCommand && document.execCommand('copy');
          document.body.removeChild(ta);
          if (ok) resolve();
          else reject(new Error('copy_failed'));
        } catch (err) {
          reject(err);
        }
      });
    }

    const copiedBtnTimers = new WeakMap();
    function flashButtonCopied(btn, copiedLabel) {
      if (!btn) return;
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      const prevTimer = copiedBtnTimers.get(btn);
      if (prevTimer) clearTimeout(prevTimer);
      btn.textContent = copiedLabel;
      btn.classList.add('copied');
      if (utils && utils.triggerHaptic) utils.triggerHaptic(12);
      const timer = setTimeout(() => {
        btn.textContent = btn.dataset.origLabel || btn.textContent;
        btn.classList.remove('copied');
        copiedBtnTimers.delete(btn);
      }, 1800);
      copiedBtnTimers.set(btn, timer);
    }

    function onHostRoomCreated(code) {
      if (hostRoomCodeEl) hostRoomCodeEl.textContent = code;
      if (hostInviteUrlEl) {
        const inviteUrl = buildInviteUrl(code);
        hostInviteUrlEl.textContent = inviteUrl;
        hostInviteUrlEl.title = inviteUrl;
      }
      if (shareInviteLinkBtn) {
        const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
        shareInviteLinkBtn.classList.toggle('hidden', !canShare);
      }
      if (hostRoomBox) hostRoomBox.classList.remove('hidden');
    }

    function onHostRoomHidden() {
      if (hostRoomBox) hostRoomBox.classList.add('hidden');
      if (hostInviteUrlEl) hostInviteUrlEl.textContent = '';
    }

    const GUIDE_SEEN_KEY = 'solo_pickleball_guide_seen_v1';

    function markGuideSeen() {
      try {
        localStorage.setItem(GUIDE_SEEN_KEY, '1');
      } catch {
        // ignore storage restrictions
      }
    }

    function openGuide() {
      if (!startOverlay || !guideView) return;
      startOverlay.classList.add('visible');
      showStartView(guideView);
      syncOverlayBodyClass();
      updateHUD();
    }

    function closeGuide() {
      markGuideSeen();
      showStartView(startMainView);
      if (startOverlay && state.mode === 'start') startOverlay.classList.add('visible');
      syncOverlayBodyClass();
    }

    function maybeShowFirstTimeGuide() {
      try {
        if (localStorage.getItem(GUIDE_SEEN_KEY) === '1') return;
      } catch {
        return;
      }
      if (state.mode === 'start') {
        openGuide();
      }
    }

    function onMatchConnected(role) {
      hideReconnectButton();
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      if (guideView) guideView.classList.add('hidden');
      if (role === 'guest') {
        if (startOverlay) startOverlay.classList.remove('visible');
        if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      }
      syncOverlayBodyClass();
    }

    function onGuestOverlaysReset() {
      if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      if (startOverlay) startOverlay.classList.remove('visible');
      syncOverlayBodyClass();
    }

    function prefillJoinCode(code) {
      if (joinRoomInput) joinRoomInput.value = code;
    }

    function openOnlineLobby() {
      if (!startOverlay || !onlineLobbyView) return;
      state.gameType = 'online';
      state.mode = 'start';
      startOverlay.classList.add('visible');
      if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      showStartView(onlineLobbyView);
      updateHUD();
    }

    function closeOnlineLobby() {
      hideReconnectButton();
      callbacks.cleanupOnlineNetwork();
      state.gameType = 'duel';
      state.mode = 'start';
      showStartView(startMainView);
      if (startOverlay) startOverlay.classList.add('visible');
      updateHUD();
    }

    function syncCustomizerUI() {
      const prof = state.playerProfile;
      if (playerNameInput && document.activeElement !== playerNameInput) {
        playerNameInput.value = prof.name;
      }
      jerseyBtns.forEach((b) => b.classList.toggle('active', b.dataset.jersey === prof.jersey));
      headgearBtns.forEach((b) => b.classList.toggle('active', b.dataset.headgear === prof.headgear));
      skinBtns.forEach((b) => b.classList.toggle('active', b.dataset.skin === prof.skin));
      paddleBtns.forEach((b) => b.classList.toggle('active', b.dataset.paddle === prof.paddle));
      courtThemeBtns.forEach((b) =>
        b.classList.toggle('active', b.dataset.theme === (state.courtTheme || 'pro_blue'))
      );
      const cStats = state.careerStats || { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
      const totalMatches = cStats.wins + cStats.losses;
      const winRate = totalMatches > 0 ? Math.round((cStats.wins / totalMatches) * 100) : 0;
      if (careerWinsEl) careerWinsEl.textContent = `${cStats.wins}/${totalMatches}`;
      if (careerRateEl) careerRateEl.textContent = `${winRate}%`;
      if (careerBestStreakEl) careerBestStreakEl.textContent = String(cStats.bestStreak || 0);
      if (resetCareerBtn) {
        resetCareerBtn.classList.toggle('hidden', totalMatches === 0);
      }
      updateHUD();
      callbacks.renderPreviewCharacter();
    }

    function openCustomizer() {
      if (!startMainView || !customizerView) return;
      showStartView(customizerView);
      syncCustomizerUI();
    }

    function closeCustomizer() {
      if (!startMainView || !customizerView) return;
      if (state.online.returnToLobbyFromCustomizer && onlineLobbyView) {
        state.online.returnToLobbyFromCustomizer = false;
        showStartView(onlineLobbyView);
      } else {
        showStartView(startMainView);
      }
      if (state.online.connected) {
        callbacks.sendNetMessage({ t: 'profile', profile: state.playerProfile });
      }
      updateHUD();
    }

    function showPauseOverlay(visible) {
      if (pauseOverlay) pauseOverlay.classList.toggle('visible', Boolean(visible));
      syncOverlayBodyClass();
    }

    function showMainMenuOverlays() {
      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      showStartView(startMainView);
      if (startOverlay) startOverlay.classList.add('visible');
      syncOverlayBodyClass();
    }

    function updateRematchUI() {
      if (!playAgainBtn) return;
      const isOnlineOver = state.gameType === 'online' && state.online.connected && state.mode === 'gameover';
      if (!isOnlineOver) {
        playAgainBtn.textContent = '↻ Chơi lại';
        playAgainBtn.disabled = false;
        if (rematchNoticeEl) rematchNoticeEl.classList.add('hidden');
        return;
      }
      const localReady = Boolean(state.online.localRematchReady);
      const peerReady = Boolean(state.online.peerRematchReady);
      if (localReady && !peerReady) {
        playAgainBtn.textContent = '⏳ Đang chờ đối thủ...';
        if (rematchNoticeEl) {
          rematchNoticeEl.textContent = '✅ Bạn đã sẵn sàng tái đấu! Đang chờ đối thủ xác nhận...';
          rematchNoticeEl.classList.remove('hidden');
        }
      } else if (peerReady && !localReady) {
        playAgainBtn.textContent = '🔥 Đồng ý tái đấu ngay!';
        if (rematchNoticeEl) {
          rematchNoticeEl.textContent = '🔥 Đối thủ muốn tái đấu! Bấm nút bên dưới để bắt đầu ngay!';
          rematchNoticeEl.classList.remove('hidden');
        }
      } else {
        playAgainBtn.textContent = '↻ Tái đấu Online';
        if (rematchNoticeEl) rematchNoticeEl.classList.add('hidden');
      }
    }

    function hideMatchStartOverlays() {
      if (guideView) guideView.classList.add('hidden');
      if (startOverlay) startOverlay.classList.remove('visible');
      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      syncOverlayBodyClass();
    }

    function showGameOverUI({ badgeText, titleText, detailText, isWin, stats }) {
      if (missReasonBadge) {
        missReasonBadge.textContent = badgeText;
        missReasonBadge.classList.toggle('badge-win', isWin);
        missReasonBadge.classList.toggle('badge-danger', !isWin);
      }
      if (gameOverTitle) gameOverTitle.textContent = titleText;
      if (missReasonText) missReasonText.textContent = detailText;

      if (finalPrimaryLabel) finalPrimaryLabel.textContent = isDuelLike() ? 'Rally dài nhất trận' : 'Combo đạt được';
      if (finalRallyEl) finalRallyEl.textContent = String(isDuelLike() ? state.bestRallyThisMatch : state.rally);
      if (finalHighScoreEl) finalHighScoreEl.textContent = String(state.highScore);

      const localSideStats =
        (isMirroredView() ? stats.ai : stats.player) || stats;
      const avgRally =
        stats.pointsPlayed > 0
          ? (stats.totalRallySum / stats.pointsPlayed).toFixed(1)
          : String(state.rally);
      if (statCountersEl) statCountersEl.textContent = String(localSideStats.counters || 0);
      if (statSmashesEl) statSmashesEl.textContent = String(localSideStats.smashes || 0);
      if (statFaultsEl) statFaultsEl.textContent = String(localSideStats.faults || 0);
      if (statAvgRallyEl) statAvgRallyEl.textContent = avgRally;
      if (maxShotSpeedBannerEl) {
        const peakKmh = localSideStats.maxShotKmh || 0;
        if (peakKmh > 0) {
          maxShotSpeedBannerEl.textContent = `🚀 Cú nhanh nhất của bạn: ${peakKmh} km/h`;
          maxShotSpeedBannerEl.classList.remove('hidden');
        } else {
          maxShotSpeedBannerEl.classList.add('hidden');
        }
      }

      if (newRecordBanner) {
        if (state.newRecordThisRun && state.highScore > 0) {
          newRecordBanner.classList.remove('hidden');
        } else {
          newRecordBanner.classList.add('hidden');
        }
      }

      if (streakBannerEl) {
        const streak = (state.careerStats && state.careerStats.streak) || 0;
        if (isWin && isDuelLike() && streak >= 2) {
          streakBannerEl.textContent = `🔥 CHUỖI ${streak} TRẬN THẮNG LIÊN TIẾP!`;
          streakBannerEl.classList.remove('hidden');
        } else {
          streakBannerEl.classList.add('hidden');
        }
      }

      updateRematchUI();
      if (startOverlay) startOverlay.classList.remove('visible');
      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      if (gameOverOverlay) gameOverOverlay.classList.add('visible');
      clearAllMovementInputs();
      syncOverlayBodyClass();
    }

    function spawnPopup(x, y, text, color = '#ffffff', scale = 1, options = {}) {
      while (state.popups.length >= MAX_POPUPS) {
        state.popups.shift();
      }

      const clampedX = Math.max(125, Math.min(LOGICAL_W - 125, x));
      let adjustedY = y;
      for (let pass = 0; pass < 3; pass++) {
        let shifted = false;
        for (const existing of state.popups) {
          if (Math.abs(existing.x - clampedX) < 195 && Math.abs(existing.y - adjustedY) < 30) {
            adjustedY += adjustedY >= NET_Y ? -32 : 32;
            shifted = true;
          }
        }
        if (!shifted) break;
      }
      adjustedY = Math.max(46, Math.min(LOGICAL_H - 36, adjustedY));
      state.popups.push({
        x: clampedX,
        y: adjustedY,
        baseY: adjustedY,
        speaker: options.speaker || null,
        text,
        color,
        scale,
        bouncy: Boolean(options.bouncy),
        life: 1.1,
        maxLife: 1.1,
      });
      if (isOnlineHost() && !options.localOnly && callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'popup',
          x: Math.round(clampedX),
          y: Math.round(adjustedY),
          tx: text,
          c: color,
          sc: Math.round(scale * 100) / 100,
          bn: Boolean(options.bouncy),
          sp: options.speaker || null,
        });
      }
    }

    function spawnTrollPopup(x, y, text, color = '#ffffff', scale = 1.06, isAI = false, category = 'drive') {
      spawnPopup(x, y, text, color, scale, {
        bouncy: true,
        speaker: isAI ? 'ai' : 'player',
      });
      sfx.playTrollSound(category);
      callbacks.queueNetSfx('trollSfx', [category]);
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

    function setGameType(type) {
      if (type !== 'duel' && type !== 'wall' && type !== 'online') return;
      if (type !== 'online' && state.online.role) {
        callbacks.cleanupOnlineNetwork();
      }
      state.gameType = type;
      if (type === 'online') {
        openOnlineLobby();
        updateHUD();
        return;
      }
      showStartView(startMainView);
      updateHUD();
      if (state.mode !== 'start') {
        callbacks.startGame();
      }
    }

    function restartMatchOrRematch() {
      if (state.gameType === 'online' && state.online.connected) {
        if (state.mode === 'gameover') {
          if (!state.online.localRematchReady) {
            state.online.localRematchReady = true;
            callbacks.sendNetMessage({ t: 'rematch_ready' });
          }
          if (isOnlineHost() && state.online.peerRematchReady) {
            state.online.localRematchReady = false;
            state.online.peerRematchReady = false;
            callbacks.startGame();
            callbacks.broadcastHostState(true);
          } else {
            updateRematchUI();
          }
          return;
        }
        if (isOnlineGuest()) {
          const { localChar } = getPerspective();
          spawnPopup(
            localChar.x,
            localChar.y - 48,
            'Chỉ Chủ phòng có thể khởi động lại giữa trận!',
            '#fbbf24',
            0.9,
            { localOnly: true }
          );
          return;
        }
      }
      callbacks.startGame();
      if (isOnlineHost()) callbacks.broadcastHostState(true);
    }

    // =========================================================================
    // INPUT & DOM EVENT LISTENERS
    // =========================================================================
    let onlineEscConfirmUntilMs = 0;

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
        if (!floatingJoystickKnobEl) return;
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
        if (rawDist > followThreshold && floatingJoystickEl) {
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
            floatingJoystickEl.style.transform = `translate3d(${Math.round(joystickOriginX)}px, ${Math.round(joystickOriginY)}px, 0)`;
            ox = e.clientX - joystickOriginX;
            oy = e.clientY - joystickOriginY;
          }
        }

        const res = computeJoystickVector(ox, oy);
        lastJoystickEventMs = performance.now();
        floatingJoystickKnobEl.style.transform = `translate3d(${res.knobX.toFixed(1)}px, ${res.knobY.toFixed(1)}px, 0)`;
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
        if (floatingJoystickEl) floatingJoystickEl.classList.remove('active');
        positionFloatingJoystickIdle();
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      };

      window.addEventListener(
        'pointerdown',
        (e) => {
          if (!floatingJoystickEl || !floatingJoystickKnobEl) return;
          if (isAnyOverlayVisible()) return;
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

          floatingJoystickEl.classList.remove('js-hidden');
          floatingJoystickEl.classList.add('active');
          floatingJoystickEl.style.transform = `translate3d(${Math.round(joystickOriginX)}px, ${Math.round(joystickOriginY)}px, 0)`;
          floatingJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
          if (isOnlineGuest()) callbacks.sendGuestInput(true);
          updateControlsUI();
        },
        { capture: true, passive: false }
      );

      // Slide-to-Skill helper: while holding ĐÁNH (or a skill), sliding thumb onto another .skill-btn switches target seamlessly
      const updateSlideToSkill = (e) => {
        const entry = activeSkillPointers.get(e.pointerId);
        if (!entry) return false;
        if (state.paused || isAnyOverlayVisible()) return true;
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
            if (isAnyOverlayVisible()) {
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
      if (canvas) {
        canvas.addEventListener('pointerdown', (e) => {
          if (state.paused || isAnyOverlayVisible()) return;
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
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      }

      const endCanvasMousePointer = (e) => {
        if (canvasMousePointerId === null || (e && e.pointerId !== undefined && e.pointerId !== canvasMousePointerId)) {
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
        if (desktopJoystickEl) desktopJoystickEl.classList.remove('active');
        if (desktopJoystickKnobEl) desktopJoystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateControlsUI();
      };

      const finishDashPress = (e) => {
        if (dashPointerId === null) return;
        if (e && e.pointerId !== undefined && e.pointerId !== dashPointerId) return;
        dashPointerId = null;
        if (mobileDashBtn) mobileDashBtn.classList.remove('pressed');
      };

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

      const onWindowPointerEnd = (e) => {
        const isCancel = e && e.type === 'pointercancel';
        endFloatingJoystick(e);
        endDesktopJoystick(e);
        endCanvasMousePointer(e);
        finishDashPress(e);
        finishSkillPointer(e.pointerId, isCancel);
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
      if (desktopJoystickEl && desktopJoystickKnobEl) {
        const updateDesktopJoystick = (e, forceSend = false) => {
          const rect = desktopJoystickEl.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const res = computeJoystickVector(e.clientX - cx, e.clientY - cy);
          desktopJoystickKnobEl.style.transform = `translate3d(${res.knobX.toFixed(1)}px, ${res.knobY.toFixed(1)}px, 0)`;
          state.analogMove.active = res.active;
          state.analogMove.dx = res.dx;
          state.analogMove.dy = res.dy;
          if (isOnlineGuest()) callbacks.sendGuestInput(forceSend);
        };

        desktopJoystickEl.addEventListener('pointerdown', (e) => {
          if (state.paused || isAnyOverlayVisible()) return;
          if (joystickPointerId !== null || desktopJoyPointerId !== null) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          sfx.ensureContext();
          desktopJoyPointerId = e.pointerId;
          state.analogMove.holding = true;
          desktopJoystickEl.classList.add('active');
          try {
            desktopJoystickEl.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          updateDesktopJoystick(e, true);
        });

        desktopJoystickEl.addEventListener('pointermove', (e) => {
          if (desktopJoyPointerId === null || e.pointerId !== desktopJoyPointerId) return;
          if (e.pointerType === 'mouse' && e.buttons === 0) {
            endDesktopJoystick(e);
            return;
          }
          e.preventDefault();
          updateDesktopJoystick(e, false);
        });

        desktopJoystickEl.addEventListener('pointerup', endDesktopJoystick);
        desktopJoystickEl.addEventListener('pointercancel', endDesktopJoystick);
        desktopJoystickEl.addEventListener('lostpointercapture', endDesktopJoystick);
      }

      if (dashBtn) {
        dashBtn.addEventListener('pointerdown', (e) => {
          if (state.paused || isAnyOverlayVisible()) return;
          e.preventDefault();
          e.stopPropagation();
          sfx.ensureContext();
          triggerPlayerDash();
        });
      }
      if (mobileDashBtn) {
        mobileDashBtn.addEventListener('contextmenu', (e) => e.preventDefault());
        mobileDashBtn.addEventListener('pointerdown', (e) => {
          if (state.paused || isAnyOverlayVisible()) return;
          if (joystickPointerId !== null && e.pointerId === joystickPointerId) return;
          e.preventDefault();
          e.stopPropagation();
          if (dashPointerId !== null) return;
          dashPointerId = e.pointerId;
          mobileDashBtn.classList.add('pressed');
          try {
            mobileDashBtn.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          sfx.ensureContext();
          triggerPlayerDash();
        });
        mobileDashBtn.addEventListener('pointerup', finishDashPress);
        mobileDashBtn.addEventListener('pointercancel', finishDashPress);
        mobileDashBtn.addEventListener('lostpointercapture', finishDashPress);
      }

      const toggleAutoChase = () => {
        sfx.ensureContext();
        state.autoChase = !state.autoChase;
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateHUD();
      };
      if (autoChaseBtn) autoChaseBtn.addEventListener('click', toggleAutoChase);
      if (guideAutoChaseBtn) guideAutoChaseBtn.addEventListener('click', toggleAutoChase);
      if (moveGuideBtn) {
        moveGuideBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.showMovementGuide = !state.showMovementGuide;
          updateHUD();
        });
      }
      if (hapticToggleBtn) {
        hapticToggleBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.hapticEnabled = !state.hapticEnabled;
          if (utils.savePrefs) utils.savePrefs({ hapticEnabled: state.hapticEnabled });
          if (state.hapticEnabled && utils.triggerHaptic) utils.triggerHaptic(14);
          updateHUD();
        });
      }
      if (gestureDashToggleBtn) {
        gestureDashToggleBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.autoGestureDash = !state.autoGestureDash;
          if (utils.savePrefs) utils.savePrefs({ autoGestureDash: state.autoGestureDash });
          updateHUD();
        });
      }

      // 4. Right-Hand Multi-Touch Skill Buttons (Isolated pointerId + unified window release guard!)
      for (const [skillId, btn] of Object.entries(skillButtons)) {
        if (!btn) continue;
        const btnKey = `btn-${skillId}`;
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
        btn.addEventListener(
          'pointerdown',
          (e) => {
            if (state.paused || isAnyOverlayVisible()) return;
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

      diffButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const diff = btn.dataset.diff;
          if (AI_PRESETS[diff]) {
            state.difficulty = diff;
            if (utils.savePrefs) utils.savePrefs({ difficulty: diff });
            updateControlsUI();
          }
        });
      });

      winScoreButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const score = Number(btn.dataset.score);
          if (score === 7 || score === 11 || score === 15) {
            state.winScore = score;
            if (utils.savePrefs) utils.savePrefs({ winScore: score });
            updateControlsUI();
            updateHUD();
          }
        });
      });

      if (pickDuelBtn) pickDuelBtn.addEventListener('click', () => setGameType('duel'));
      if (pickOnlineBtn) pickOnlineBtn.addEventListener('click', () => setGameType('online'));
      if (pickWallBtn) pickWallBtn.addEventListener('click', () => setGameType('wall'));
      if (modeToggleBtn) {
        modeToggleBtn.addEventListener('click', () => {
          if (state.gameType === 'duel') {
            setGameType('online');
          } else if (state.gameType === 'online') {
            setGameType('wall');
          } else {
            setGameType('duel');
          }
        });
      }

      if (rulesToggleBtn) {
        rulesToggleBtn.addEventListener('click', () => {
          if (isOnlineGuest()) return; // Host controls rules in Online 2P
          state.proRules = !state.proRules;
          updateHUD();
          updateStaminaAndLiveUI();
          if (state.mode === 'serve_ready' && !state.proRules && state.gameType === 'duel') {
            callbacks.setupNextServe();
          }
          if (isOnlineHost()) callbacks.broadcastHostState(true);
        });
      }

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
          const sub = isSubViewOpen();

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
            if (isOnlineGuest()) callbacks.sendGuestInput(true);
            updateHUD();
            const { localChar } = getPerspective();
            spawnPopup(
              localChar.x,
              localChar.y - 48,
              state.autoChase ? '🧲 TỰ DI CHUYỂN: BẬT' : '🧲 TỰ DI CHUYỂN: TẮT',
              '#7dd3fc',
              0.92,
              { localOnly: true }
            );
          } else if (code === 'KeyH') {
            state.showMovementGuide = !state.showMovementGuide;
            updateHUD();
          } else if (code === 'KeyP') {
            if (!sub.any && state.gameType !== 'online') {
              callbacks.togglePause();
            }
          } else if (code === 'Escape') {
            if (sub.guideOpen) {
              closeGuide();
            } else if (sub.customizerOpen) {
              closeCustomizer();
            } else if (sub.lobbyOpen) {
              closeOnlineLobby();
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
                  spawnPopup(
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
              restartMatchOrRematch();
            }
          } else if (code === 'Enter' && !sub.any && !state.paused) {
            if (
              state.mode === 'start' ||
              (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35)
            ) {
              restartMatchOrRematch();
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
        if (state.gameType !== 'online' && state.mode === 'playing' && !state.paused) {
          callbacks.setPaused(true);
        }
      });
      window.addEventListener('pagehide', () => {
        clearAllMovementInputs();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          clearAllMovementInputs();
          if (state.gameType !== 'online' && state.mode === 'playing' && !state.paused) {
            callbacks.setPaused(true);
          }
        }
      });

      if (pauseBtn) pauseBtn.addEventListener('click', callbacks.togglePause);
      if (resumeBtn) resumeBtn.addEventListener('click', () => callbacks.setPaused(false));
      if (pauseRestartBtn) {
        pauseRestartBtn.addEventListener('click', () => {
          callbacks.setPaused(false);
          restartMatchOrRematch();
        });
      }
      if (menuTopBtn) menuTopBtn.addEventListener('click', callbacks.returnToMenu);
      if (gameOverMenuBtn) gameOverMenuBtn.addEventListener('click', callbacks.returnToMenu);
      if (pauseMenuBtn) pauseMenuBtn.addEventListener('click', callbacks.returnToMenu);

      if (startBtn) {
        startBtn.addEventListener('click', () => {
          if (isMobileViewport()) {
            tryLockPortraitOrientation();
          }
          if (state.gameType === 'online') {
            openOnlineLobby();
          } else {
            callbacks.startGame();
          }
        });
      }
      if (playAgainBtn) playAgainBtn.addEventListener('click', restartMatchOrRematch);
      if (restartTopBtn) restartTopBtn.addEventListener('click', restartMatchOrRematch);

      // Online Lobby listeners
      if (createRoomBtn) createRoomBtn.addEventListener('click', callbacks.hostCreateRoom);
      if (joinRoomBtn) {
        joinRoomBtn.addEventListener('click', () => {
          hideReconnectButton();
          callbacks.guestJoinRoom(joinRoomInput ? joinRoomInput.value : '');
        });
      }
      if (reconnectRoomBtn) {
        reconnectRoomBtn.addEventListener('click', () => {
          const code = reconnectRoomBtn.dataset.room || (joinRoomInput ? joinRoomInput.value : '');
          hideReconnectButton();
          if (code) callbacks.guestJoinRoom(code);
        });
      }
      if (emoteToggleBtn && emoteMenuEl) {
        emoteToggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.ensureContext();
          emoteMenuEl.classList.toggle('hidden');
        });
        emoteButtons.forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.emote;
            emoteMenuEl.classList.add('hidden');
            const nowMs = performance.now();
            if (!QUICK_EMOTES[id] || nowMs - lastEmoteSentMs < 1500) return;
            lastEmoteSentMs = nowMs;
            showEmotePopup(id, false);
            if (state.online.connected) {
              callbacks.sendNetMessage({ t: 'emote', id });
            }
          });
        });
        document.addEventListener('pointerdown', (e) => {
          if (!emoteMenuEl.classList.contains('hidden') && emoteWrapEl && !emoteWrapEl.contains(e.target)) {
            emoteMenuEl.classList.add('hidden');
          }
        });
      }
      if (joinRoomInput) {
        const extractRoomFromInput = () => {
          const val = joinRoomInput.value || '';
          const match = val.match(/[?&#]room=([A-Za-z0-9_-]{3,16})/i);
          if (match) {
            joinRoomInput.value = match[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
          }
        };
        joinRoomInput.addEventListener('input', extractRoomFromInput);
        joinRoomInput.addEventListener('paste', () => {
          setTimeout(extractRoomFromInput, 0);
        });
        joinRoomInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            callbacks.guestJoinRoom(joinRoomInput.value);
          }
        });
      }
      const handleCopyRoomCode = () => {
        const code = state.online.roomCode;
        if (!code) return;
        copyTextToClipboard(code).then(
          () => {
            flashButtonCopied(copyRoomCodeBtn, '✅ Đã copy!');
            setOnlineStatus(`📋 Đã copy mã phòng ${code}! Gửi cho bạn bè để vào đấu ngay.`, 'ok');
          },
          () => setOnlineStatus(`🔑 Mã phòng của bạn: ${code}`, 'ok')
        );
      };
      if (copyRoomCodeBtn) copyRoomCodeBtn.addEventListener('click', handleCopyRoomCode);
      if (hostRoomCodeEl) hostRoomCodeEl.addEventListener('click', handleCopyRoomCode);

      if (copyInviteLinkBtn) {
        copyInviteLinkBtn.addEventListener('click', () => {
          const code = state.online.roomCode;
          if (!code) return;
          const inviteUrl = buildInviteUrl(code);
          copyTextToClipboard(inviteUrl).then(
            () => {
              flashButtonCopied(copyInviteLinkBtn, '✅ Đã copy!');
              setOnlineStatus(
                `🔗 Đã copy link mời phòng ${code}! Dán vào Zalo / Messenger để bạn bấm vào là chơi ngay.`,
                'ok'
              );
            },
            () => setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok')
          );
        });
      }
      if (shareInviteLinkBtn) {
        shareInviteLinkBtn.addEventListener('click', () => {
          const code = state.online.roomCode;
          if (!code || !navigator.share) return;
          const inviteUrl = buildInviteUrl(code);
          navigator
            .share({
              title: 'Solo Pickleball Pro — Đấu 1v1 Online',
              text: `Vào phòng ${code} đấu Pickleball 1v1 với mình nhé!`,
              url: inviteUrl,
            })
            .then(() => {
              setOnlineStatus(`📤 Đã gửi lời mời phòng ${code}! Đang chờ đối thủ vào...`, 'ok');
            })
            .catch(() => {
              // User cancelled native share sheet
            });
        });
      }
      if (closeOnlineLobbyBtn) closeOnlineLobbyBtn.addEventListener('click', closeOnlineLobby);
      if (onlineCustomizerBtn) {
        onlineCustomizerBtn.addEventListener('click', () => {
          state.online.returnToLobbyFromCustomizer = true;
          if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
          openCustomizer();
        });
      }

      // Guide modal listeners
      if (openGuideBtn) openGuideBtn.addEventListener('click', openGuide);
      if (closeGuideBtn) closeGuideBtn.addEventListener('click', closeGuide);
      if (guideStartBtn) {
        guideStartBtn.addEventListener('click', () => {
          closeGuide();
          if (isMobileViewport()) {
            tryLockPortraitOrientation();
          }
          if (state.gameType === 'online') {
            openOnlineLobby();
          } else {
            callbacks.startGame();
          }
        });
      }

      // Athlete Customizer listeners
      if (openCustomizerBtn) openCustomizerBtn.addEventListener('click', openCustomizer);
      if (closeCustomizerBtn) closeCustomizerBtn.addEventListener('click', closeCustomizer);
      if (customizerStartBtn) {
        customizerStartBtn.addEventListener('click', () => {
          if (isMobileViewport()) {
            tryLockPortraitOrientation();
          }
          if (state.gameType === 'online') {
            if (!state.online.connected) {
              state.online.returnToLobbyFromCustomizer = true;
              closeCustomizer();
              openOnlineLobby();
            } else {
              closeCustomizer();
            }
            return;
          }
          closeCustomizer();
          callbacks.startGame();
        });
      }

      if (playerNameInput) {
        playerNameInput.addEventListener('input', () => {
          const raw = playerNameInput.value.slice(0, 16);
          state.playerProfile.name = raw.trim().length > 0 ? raw.trim() : 'Bạn';
          savePlayerProfile(state.playerProfile);
          updateHUD();
          callbacks.renderPreviewCharacter();
        });
      }

      jerseyBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.jersey;
          if (PROFILE_PRESETS.jersey[val]) {
            state.playerProfile.jersey = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      headgearBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.headgear;
          if (PROFILE_PRESETS.headgear.includes(val)) {
            state.playerProfile.headgear = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      skinBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.skin;
          if (PROFILE_PRESETS.skin[val]) {
            state.playerProfile.skin = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      paddleBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.paddle;
          if (PROFILE_PRESETS.paddle[val]) {
            state.playerProfile.paddle = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      courtThemeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const themeId = btn.dataset.theme;
          if (themeId === 'pro_blue' || themeId === 'clay' || themeId === 'night') {
            state.courtTheme = themeId;
            if (utils.savePrefs) utils.savePrefs({ courtTheme: themeId });
            if (callbacks.onCourtThemeChange) callbacks.onCourtThemeChange(themeId);
            syncCustomizerUI();
          }
        });
      });

      if (resetCareerBtn) {
        let resetConfirmUntil = 0;
        let resetConfirmTimer = null;
        resetCareerBtn.addEventListener('click', () => {
          const nowMs = performance.now();
          if (nowMs <= resetConfirmUntil) {
            resetConfirmUntil = 0;
            if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
            state.careerStats = utils.resetCareerStats
              ? utils.resetCareerStats()
              : { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
            resetCareerBtn.textContent = '↺ Đặt lại thành tích';
            resetCareerBtn.classList.remove('confirming');
            syncCustomizerUI();
            return;
          }
          resetConfirmUntil = nowMs + 2500;
          resetCareerBtn.textContent = '⚠️ Bấm lần nữa để xóa';
          resetCareerBtn.classList.add('confirming');
          if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
          resetConfirmTimer = setTimeout(() => {
            resetConfirmUntil = 0;
            resetCareerBtn.textContent = '↺ Đặt lại thành tích';
            resetCareerBtn.classList.remove('confirming');
          }, 2600);
        });
      }

      if (soundToggleBtn) {
        soundToggleBtn.addEventListener('click', () => {
          sfx.enabled = !sfx.enabled;
          if (utils.savePrefs) utils.savePrefs({ soundEnabled: sfx.enabled });
          if (sfx.enabled) {
            sfx.ensureContext();
          }
          soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
          soundToggleBtn.setAttribute('aria-pressed', String(sfx.enabled));
        });
      }

      // Strict Mobile Anti-Zoom Guard (blocks iOS Safari pinch/double-tap zoom while NEVER blocking menu taps, clicks, or modal scroll!)
      const asElement = (target) =>
        target && target.nodeType === 1
          ? target
          : target && target.parentElement
            ? target.parentElement
            : null;

      const isInsideScrollableModal = (target) => {
        const el = asElement(target);
        return Boolean(
          el &&
            el.closest &&
            el.closest('.overlay, .overlay-card, .guide-card, .customizer-card, .online-card')
        );
      };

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
          if (isAnyOverlayVisible() || isInteractiveTarget(e.target)) {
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
          if (!isAnyOverlayVisible() && !isTypingInInput() && !isInteractiveTarget(e.target)) {
            e.preventDefault();
          }
        },
        { passive: false }
      );

      syncOrientationUI();
    }

    return {
      canvas,
      ctx,
      previewCanvas,
      previewCtx,
      uiCache,
      getHostDisplayName,
      getGuestDisplayName,
      getMoveState,
      getLocalMoveInput,
      clearAllMovementInputs,
      getDirectionBias,
      isSubViewOpen,
      syncOrientationUI,
      tryLockPortraitOrientation,
      updateHUD,
      updatePingBadge,
      updateRematchUI,
      updateStaminaAndLiveUI,
      updateControlsUI,
      setOnlineStatus,
      onHostRoomCreated,
      onHostRoomHidden,
      onMatchConnected,
      onGuestOverlaysReset,
      onGuestDisconnected,
      showEmotePopup,
      prefillJoinCode,
      openGuide,
      closeGuide,
      maybeShowFirstTimeGuide,
      openOnlineLobby,
      closeOnlineLobby,
      syncCustomizerUI,
      openCustomizer,
      closeCustomizer,
      showPauseOverlay,
      showMainMenuOverlays,
      hideMatchStartOverlays,
      showGameOverUI,
      spawnPopup,
      spawnTrollPopup,
      triggerPlayerDash,
      setGameType,
      restartMatchOrRematch,
      bindInputListeners,
    };
  };
})();
