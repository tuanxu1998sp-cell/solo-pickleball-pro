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
      DASH_MIN_STAMINA,
      MAX_POPUPS,
      PROFILE_PRESETS,
      AI_PRESETS,
      SKILLS,
    } = C;

    const { savePlayerProfile } = utils;
    const {
      isDuelLike,
      isOnlineHost,
      isOnlineGuest,
      isMirroredView,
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
    const ctx = canvas.getContext('2d');

    const modeSubtitleEl = document.getElementById('modeSubtitle');
    const matchScoreCard = document.getElementById('matchScoreCard');
    const matchScoreLabelEl = document.getElementById('matchScoreLabel');
    const rallyLabelEl = document.getElementById('rallyLabel');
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
    const startOverlay = document.getElementById('startOverlay');
    const pauseOverlay = document.getElementById('pauseOverlay');
    const resumeBtn = document.getElementById('resumeBtn');
    const pauseRestartBtn = document.getElementById('pauseRestartBtn');
    const pauseMenuBtn = document.getElementById('pauseMenuBtn');
    const gameOverOverlay = document.getElementById('gameOverOverlay');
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
    const dpadPadEl = document.getElementById('dpadPad');
    const dashBtn = document.getElementById('dashBtn');
    const difficultyBox = document.getElementById('difficultyBox');
    const diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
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

    // Athlete Customizer & Online 2P Lobby UI
    const startMainView = document.getElementById('startMainView');
    const customizerView = document.getElementById('customizerView');
    const onlineLobbyView = document.getElementById('onlineLobbyView');
    const createRoomBtn = document.getElementById('createRoomBtn');
    const hostRoomBox = document.getElementById('hostRoomBox');
    const hostRoomCodeEl = document.getElementById('hostRoomCode');
    const copyInviteLinkBtn = document.getElementById('copyInviteLinkBtn');
    const joinRoomInput = document.getElementById('joinRoomInput');
    const joinRoomBtn = document.getElementById('joinRoomBtn');
    const onlineStatusBox = document.getElementById('onlineStatusBox');
    const closeOnlineLobbyBtn = document.getElementById('closeOnlineLobbyBtn');
    const onlineCustomizerBtn = document.getElementById('onlineCustomizerBtn');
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

    const counterHintTextEl = document.getElementById('counterHintText');
    const armedSkillLabelEl = document.getElementById('armedSkillLabel');

    const missReasonBadge = document.getElementById('missReasonBadge');
    const gameOverTitle = document.getElementById('gameOverTitle');
    const missReasonText = document.getElementById('missReasonText');
    const finalPrimaryLabel = document.getElementById('finalPrimaryLabel');
    const finalRallyEl = document.getElementById('finalRally');
    const finalHighScoreEl = document.getElementById('finalHighScore');
    const newRecordBanner = document.getElementById('newRecordBanner');
    const statCountersEl = document.getElementById('statCounters');
    const statSmashesEl = document.getElementById('statSmashes');
    const statFaultsEl = document.getElementById('statFaults');
    const statAvgRallyEl = document.getElementById('statAvgRally');

    const dpadButtons = {
      up: document.querySelector('[data-move="up"]'),
      down: document.querySelector('[data-move="down"]'),
      left: document.querySelector('[data-move="left"]'),
      right: document.querySelector('[data-move="right"]'),
    };

    const skillButtons = {
      drive: document.getElementById('skillBtnDrive'),
      dink: document.getElementById('skillBtnDink'),
      spin: document.getElementById('skillBtnSpin'),
      smash: document.getElementById('skillBtnSmash'),
      lob: document.getElementById('skillBtnLob'),
      slice: document.getElementById('skillBtnSlice'),
    };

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
      recText: '',
      dashDashing: null,
      dashCooldown: null,
      skills: Object.create(null),
    };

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

    // Shared movement input state helper (Arrow keys + D-Pad + 360° analog; KeyA/S/D removed to prevent KeyW skill conflict)
    function getMoveState(analogThreshold = 0.28) {
      const leftDigital = Boolean(state.virtualMove.left || state.keys['ArrowLeft']);
      const rightDigital = Boolean(state.virtualMove.right || state.keys['ArrowRight']);
      const upDigital = Boolean(state.virtualMove.up || state.keys['ArrowUp']);
      const downDigital = Boolean(state.virtualMove.down || state.keys['ArrowDown']);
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
      state.virtualMove.up = false;
      state.virtualMove.down = false;
      state.virtualMove.left = false;
      state.virtualMove.right = false;
      state.analogMove.active = false;
      state.analogMove.dx = 0;
      state.analogMove.dy = 0;
      if (dpadPadEl) dpadPadEl.classList.remove('sliding');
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
      return { customizerOpen, lobbyOpen, any: customizerOpen || lobbyOpen };
    }

    function isTypingInInput() {
      const el = document.activeElement;
      return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
    }

    // =========================================================================
    // HUD, STAMINA & SKILL RISK UI SYNC
    // =========================================================================
    function updateHUD() {
      const isDuel = isDuelLike();
      const isOnline = state.gameType === 'online';
      const mirrored = isMirroredView();
      const isMobile = window.innerWidth <= 768;

      if (isOnline) {
        const roleTag = state.online.role === 'guest' ? 'KHÁCH • MIRROR 180°' : 'CHỦ PHÒNG';
        const roomTag = state.online.roomCode ? ` #${state.online.roomCode}` : '';
        modeSubtitleEl.textContent = `Online 2P (${roleTag}${roomTag}) • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`;
      } else {
        modeSubtitleEl.textContent = isDuel
          ? state.proRules
            ? '1v1 Đối Kháng • Luật Chuẩn'
            : '1v1 Đối Kháng • Tự Do'
          : 'Chế độ Đánh Tường (Wall Drill)';
      }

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

      rulesToggleBtn.textContent = isMobile
        ? state.proRules
          ? '⚖️ Chuẩn'
          : '⚖️ Tự do'
        : state.proRules
          ? '⚖️ Luật Chuẩn: BẬT'
          : '⚖️ Luật Chuẩn: TẮT';

      restartTopBtn.textContent = isMobile ? '↻' : '↻ Chơi lại';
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

      rulesToggleBtn.classList.toggle('active', state.proRules);
      rulesToggleBtn.setAttribute('aria-pressed', String(state.proRules));
      rulesToggleBtn.classList.toggle('hidden', !isDuel);

      if (pauseBtn) {
        const canPause =
          state.gameType !== 'online' && (state.mode === 'playing' || state.mode === 'serve_ready');
        pauseBtn.classList.toggle('hidden', !canPause);
        pauseBtn.textContent = state.paused ? (isMobile ? '▶' : '▶ Tiếp tục') : '⏸';
        pauseBtn.classList.toggle('active', state.paused);
      }

      if (onlinePingBadge) {
        const showPing = state.gameType === 'online' && state.online.connected;
        onlinePingBadge.classList.toggle('hidden', !showPing);
        if (showPing) {
          const ms = state.online.pingMs;
          onlinePingBadge.textContent = ms !== null ? `📶 ${ms}ms` : '📶 P2P';
          onlinePingBadge.classList.remove('ping-good', 'ping-warn', 'ping-bad');
          if (ms !== null) {
            onlinePingBadge.classList.add(ms < 65 ? 'ping-good' : ms < 145 ? 'ping-warn' : 'ping-bad');
          }
        }
      }

      if (autoChaseBtn) {
        autoChaseBtn.textContent = isMobile
          ? state.autoChase
            ? '🧲 Tự đón: BẬT'
            : '🧲 Tự đón: TẮT'
          : state.autoChase
            ? '🧲 Tự đón (C): BẬT'
            : '🧲 Tự đón (C): TẮT';
        autoChaseBtn.classList.toggle('active', state.autoChase);
        autoChaseBtn.setAttribute('aria-pressed', String(state.autoChase));
      }
      if (moveGuideBtn) {
        moveGuideBtn.textContent = isMobile
          ? state.showMovementGuide
            ? '💡 Chỉ dẫn: BẬT'
            : '💡 Chỉ dẫn: TẮT'
          : state.showMovementGuide
            ? '💡 Chỉ dẫn (H): BẬT'
            : '💡 Chỉ dẫn (H): TẮT';
        moveGuideBtn.classList.toggle('active', state.showMovementGuide);
        moveGuideBtn.setAttribute('aria-pressed', String(state.showMovementGuide));
      }

      matchScoreCard.classList.toggle('hidden', !isDuel);
      difficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
      if (aiStaminaRowEl) aiStaminaRowEl.classList.toggle('hidden', !isDuel);

      pickDuelBtn.classList.toggle('active', state.gameType === 'duel');
      if (pickOnlineBtn) pickOnlineBtn.classList.toggle('active', state.gameType === 'online');
      pickWallBtn.classList.toggle('active', state.gameType === 'wall');

      // Always display YOUR score on the left and OPPONENT score on the right!
      playerScoreValueEl.textContent = String(mirrored ? state.aiScore : state.playerScore);
      aiScoreValueEl.textContent = String(mirrored ? state.playerScore : state.aiScore);
      rallyValueEl.textContent = String(state.rally);
      highScoreValueEl.textContent = String(state.highScore);

      const b = state.ball.bounces;
      bounceDotEls.forEach((dot, idx) => {
        dot.classList.remove('active-1', 'active-2', 'active-fail');
        if (state.mode === 'gameover' && b > MAX_ALLOWED_BOUNCES) {
          dot.classList.add('active-fail');
        } else if (idx === 0 && b >= 1) {
          dot.classList.add(b >= 2 ? 'active-2' : 'active-1');
        } else if (idx === 1 && b >= 2) {
          dot.classList.add('active-2');
        }
      });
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
        if (playerStaminaFillEl) playerStaminaFillEl.style.width = `${pStam}%`;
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
        if (aiStaminaFillEl) aiStaminaFillEl.style.width = `${aiStam}%`;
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
      const recText = rec ? rec.text : 'Chờ giao bóng...';
      if (recText !== uiCache.recText) {
        uiCache.recText = recText;
        if (counterHintTextEl) counterHintTextEl.textContent = recText;
      }

      const ballViewY = viewY(b.y);
      const smashOpp =
        state.mode === 'playing' &&
        b.phase === incomingPhase &&
        zone === 'high' &&
        ballViewY > NET_Y - 120;

      if (dashBtn) {
        const isDashing = (myChar.dashTimer || 0) > 0;
        const isDashCd = (myChar.dashCooldown || 0) > 0 || myChar.stamina < DASH_MIN_STAMINA;
        if (isDashing !== uiCache.dashDashing) {
          uiCache.dashDashing = isDashing;
          dashBtn.classList.toggle('dashing', isDashing);
        }
        if (isDashCd !== uiCache.dashCooldown) {
          uiCache.dashCooldown = isDashCd;
          dashBtn.classList.toggle('cooldown', isDashCd);
        }
      }

      for (const id of Object.keys(SKILLS)) {
        const btn = skillButtons[id];
        if (!btn) continue;
        const skill = SKILLS[id];
        const serveLocked = isSkillBlockedForServe(id);
        const risky = !serveLocked && (myChar.stamina < skill.cost || (pTier === 'exhausted' && skill.cost >= 14));
        const isPick = !serveLocked && Boolean(rec && rec.skill === id && id !== 'drive');
        const isSmashOpp = id === 'smash' && !serveLocked && smashOpp && !risky;
        const sig = `${serveLocked ? 1 : 0}${risky ? 1 : 0}${isPick ? 1 : 0}${isSmashOpp ? 1 : 0}`;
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
      const mv = getMoveState(0.28);

      if (dpadButtons.up) dpadButtons.up.classList.toggle('active', mv.up);
      if (dpadButtons.down) dpadButtons.down.classList.toggle('active', mv.down);
      if (dpadButtons.left) dpadButtons.left.classList.toggle('active', mv.left);
      if (dpadButtons.right) dpadButtons.right.classList.toggle('active', mv.right);

      for (const id of Object.keys(SKILLS)) {
        const btn = skillButtons[id];
        if (btn) btn.classList.toggle('armed', state.armedSkill === id);
      }

      if (armedSkillLabelEl) {
        const activeSkill = SKILLS[state.armedSkill] || SKILLS.drive;
        armedSkillLabelEl.textContent = `${activeSkill.label} (${activeSkill.keyLabel})`;
        armedSkillLabelEl.style.color = activeSkill.color;
      }

      diffButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
      });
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

    function onHostRoomCreated(code) {
      if (hostRoomCodeEl) hostRoomCodeEl.textContent = code;
      if (hostRoomBox) hostRoomBox.classList.remove('hidden');
    }

    function onHostRoomHidden() {
      if (hostRoomBox) hostRoomBox.classList.add('hidden');
    }

    function onMatchConnected(role) {
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      if (role === 'guest') {
        startOverlay.classList.remove('visible');
        gameOverOverlay.classList.remove('visible');
      }
    }

    function onGuestOverlaysReset() {
      gameOverOverlay.classList.remove('visible');
      startOverlay.classList.remove('visible');
    }

    function prefillJoinCode(code) {
      if (joinRoomInput) joinRoomInput.value = code;
    }

    function openOnlineLobby() {
      if (!startOverlay || !onlineLobbyView) return;
      state.gameType = 'online';
      state.mode = 'start';
      startOverlay.classList.add('visible');
      gameOverOverlay.classList.remove('visible');
      if (startMainView) startMainView.classList.add('hidden');
      if (customizerView) customizerView.classList.add('hidden');
      onlineLobbyView.classList.remove('hidden');
      updateHUD();
    }

    function closeOnlineLobby() {
      callbacks.cleanupOnlineNetwork();
      state.gameType = 'duel';
      state.mode = 'start';
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      if (startMainView) startMainView.classList.remove('hidden');
      startOverlay.classList.add('visible');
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
      updateHUD();
      callbacks.renderPreviewCharacter();
    }

    function openCustomizer() {
      if (!startMainView || !customizerView) return;
      startMainView.classList.add('hidden');
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      customizerView.classList.remove('hidden');
      syncCustomizerUI();
    }

    function closeCustomizer() {
      if (!startMainView || !customizerView) return;
      customizerView.classList.add('hidden');
      if (state.online.returnToLobbyFromCustomizer && onlineLobbyView) {
        state.online.returnToLobbyFromCustomizer = false;
        onlineLobbyView.classList.remove('hidden');
      } else {
        startMainView.classList.remove('hidden');
      }
      if (state.online.connected) {
        callbacks.sendNetMessage({ t: 'profile', profile: state.playerProfile });
      }
      updateHUD();
    }

    function showPauseOverlay(visible) {
      if (pauseOverlay) pauseOverlay.classList.toggle('visible', Boolean(visible));
    }

    function showMainMenuOverlays() {
      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      if (gameOverOverlay) gameOverOverlay.classList.remove('visible');
      if (customizerView) customizerView.classList.add('hidden');
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      if (startMainView) startMainView.classList.remove('hidden');
      if (startOverlay) startOverlay.classList.add('visible');
    }

    function hideMatchStartOverlays() {
      startOverlay.classList.remove('visible');
      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      gameOverOverlay.classList.remove('visible');
    }

    function showGameOverUI({ badgeText, titleText, detailText, isWin, stats }) {
      missReasonBadge.textContent = badgeText;
      missReasonBadge.classList.toggle('badge-win', isWin);
      missReasonBadge.classList.toggle('badge-danger', !isWin);
      gameOverTitle.textContent = titleText;
      missReasonText.textContent = detailText;

      finalPrimaryLabel.textContent = isDuelLike() ? 'Rally dài nhất trận' : 'Combo đạt được';
      finalRallyEl.textContent = String(isDuelLike() ? state.bestRallyThisMatch : state.rally);
      finalHighScoreEl.textContent = String(state.highScore);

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

      if (state.newRecordThisRun && state.highScore > 0) {
        newRecordBanner.classList.remove('hidden');
      } else {
        newRecordBanner.classList.add('hidden');
      }

      if (pauseOverlay) pauseOverlay.classList.remove('visible');
      gameOverOverlay.classList.add('visible');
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
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      if (startMainView) startMainView.classList.remove('hidden');
      updateHUD();
      if (state.mode !== 'start') {
        callbacks.startGame();
      }
    }

    function restartMatchOrRematch() {
      if (isOnlineGuest()) {
        callbacks.sendNetMessage({ t: 'rematch' });
        return;
      }
      callbacks.startGame();
      if (isOnlineHost()) callbacks.broadcastHostState(true);
    }

    // =========================================================================
    // INPUT & DOM EVENT LISTENERS
    // =========================================================================
    let onlineEscConfirmUntilMs = 0;

    function bindInputListeners() {
      // Optional mouse/touch tap on canvas triggers hold-to-charge Drive (Left) or Dink (Right)
      canvas.addEventListener('pointerdown', (e) => {
        sfx.ensureContext();
        // Prevent accidental palm / second-finger tap on canvas from overwriting an active Skill charge!
        if (state.player.charging || state.player.chargeKeyCode) return;
        if (e.button === 0) {
          callbacks.beginChargeOrSwing(state.armedSkill, 'mouse-left');
        } else if (e.button === 2) {
          e.preventDefault();
          callbacks.beginChargeOrSwing('dink', 'mouse-right');
        }
      });

      window.addEventListener('pointerup', (e) => {
        if (e.button === 0) {
          callbacks.releaseChargeOrSwing('mouse-left');
        } else if (e.button === 2) {
          callbacks.releaseChargeOrSwing('mouse-right');
        }
      });

      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // On-screen 360° Slide D-Pad + Center Quick-Dash Button
      if (dpadPadEl) {
        let slidePointerId = null;

        const updateAnalogFromPointer = (e) => {
          const rect = dpadPadEl.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const maxR = Math.max(24, Math.min(rect.width, rect.height) * 0.44);
          const rawX = (e.clientX - cx) / maxR;
          const rawY = (e.clientY - cy) / maxR;
          const dist = Math.hypot(rawX, rawY);

          if (dist < 0.16) {
            state.analogMove.active = false;
            state.analogMove.dx = 0;
            state.analogMove.dy = 0;
          } else {
            const clampedDist = Math.min(1, (dist - 0.12) / 0.72);
            state.analogMove.active = true;
            state.analogMove.dx = (rawX / dist) * clampedDist;
            state.analogMove.dy = (rawY / dist) * clampedDist;
          }
          if (isOnlineGuest()) callbacks.sendGuestInput(true);
          updateControlsUI();
        };

        dpadPadEl.addEventListener('pointerdown', (e) => {
          if (dashBtn && (e.target === dashBtn || dashBtn.contains(e.target))) return;
          e.preventDefault();
          sfx.ensureContext();
          slidePointerId = e.pointerId;
          dpadPadEl.classList.add('sliding');
          try {
            dpadPadEl.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          updateAnalogFromPointer(e);
        });

        dpadPadEl.addEventListener('pointermove', (e) => {
          if (slidePointerId === null || e.pointerId !== slidePointerId) return;
          e.preventDefault();
          updateAnalogFromPointer(e);
        });

        const endSlide = (e) => {
          if (slidePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== slidePointerId) {
            return;
          }
          slidePointerId = null;
          dpadPadEl.classList.remove('sliding');
          state.analogMove.active = false;
          state.analogMove.dx = 0;
          state.analogMove.dy = 0;
          state.virtualMove.up = false;
          state.virtualMove.down = false;
          state.virtualMove.left = false;
          state.virtualMove.right = false;
          if (isOnlineGuest()) callbacks.sendGuestInput(true);
          updateControlsUI();
        };

        dpadPadEl.addEventListener('pointerup', endSlide);
        dpadPadEl.addEventListener('pointercancel', endSlide);
        dpadPadEl.addEventListener('lostpointercapture', endSlide);
      }

      if (dashBtn) {
        dashBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          sfx.ensureContext();
          triggerPlayerDash();
        });
      }

      if (autoChaseBtn) {
        autoChaseBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.autoChase = !state.autoChase;
          if (isOnlineGuest()) callbacks.sendGuestInput(true);
          updateHUD();
        });
      }
      if (moveGuideBtn) {
        moveGuideBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.showMovementGuide = !state.showMovementGuide;
          updateHUD();
        });
      }

      for (const [skillId, btn] of Object.entries(skillButtons)) {
        if (!btn) continue;
        const btnKey = `btn-${skillId}`;
        let activePointerId = null;
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          sfx.ensureContext();
          activePointerId = e.pointerId;
          try {
            btn.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic events
          }
          callbacks.beginChargeOrSwing(skillId, btnKey);
        });
        const finishBtnHold = (e) => {
          if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
            return;
          }
          activePointerId = null;
          callbacks.releaseChargeOrSwing(btnKey);
        };
        btn.addEventListener('pointerup', finishBtnHold);
        btn.addEventListener('pointercancel', finishBtnHold);
        btn.addEventListener('lostpointercapture', finishBtnHold);
      }

      diffButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const diff = btn.dataset.diff;
          if (AI_PRESETS[diff]) {
            state.difficulty = diff;
            updateControlsUI();
          }
        });
      });

      pickDuelBtn.addEventListener('click', () => setGameType('duel'));
      if (pickOnlineBtn) pickOnlineBtn.addEventListener('click', () => setGameType('online'));
      pickWallBtn.addEventListener('click', () => setGameType('wall'));
      modeToggleBtn.addEventListener('click', () => {
        if (state.gameType === 'duel') {
          setGameType('online');
        } else if (state.gameType === 'online') {
          setGameType('wall');
        } else {
          setGameType('duel');
        }
      });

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
            if (state.mode === 'playing' || state.mode === 'serve_ready') {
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
            spawnPopup(
              state.player.x,
              state.player.y - 48,
              state.autoChase ? '🧲 TỰ ĐÓN BÓNG: BẬT' : '🧲 TỰ ĐÓN BÓNG: TẮT',
              '#7dd3fc',
              0.92
            );
          } else if (code === 'KeyH') {
            state.showMovementGuide = !state.showMovementGuide;
            updateHUD();
          } else if (code === 'KeyP') {
            if (!sub.any && state.gameType !== 'online') {
              callbacks.togglePause();
            }
          } else if (code === 'Escape') {
            if (sub.customizerOpen) {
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
            if (state.mode === 'playing' || state.mode === 'serve_ready') {
              callbacks.beginChargeOrSwing(mappedSkill, code);
            } else if (
              code === 'Space' &&
              !sub.any &&
              (state.mode === 'start' ||
                (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35))
            ) {
              restartMatchOrRematch();
            }
          } else if (code === 'Enter' && !sub.any) {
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

      startBtn.addEventListener('click', () => {
        if (state.gameType === 'online') {
          openOnlineLobby();
        } else {
          callbacks.startGame();
        }
      });
      playAgainBtn.addEventListener('click', restartMatchOrRematch);
      restartTopBtn.addEventListener('click', restartMatchOrRematch);

      // Online Lobby listeners
      if (createRoomBtn) createRoomBtn.addEventListener('click', callbacks.hostCreateRoom);
      if (joinRoomBtn) {
        joinRoomBtn.addEventListener('click', () => {
          callbacks.guestJoinRoom(joinRoomInput ? joinRoomInput.value : '');
        });
      }
      if (joinRoomInput) {
        joinRoomInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            callbacks.guestJoinRoom(joinRoomInput.value);
          }
        });
      }
      if (copyInviteLinkBtn) {
        copyInviteLinkBtn.addEventListener('click', () => {
          const code = state.online.roomCode;
          if (!code) return;
          const base = `${window.location.origin}${window.location.pathname}`;
          const inviteUrl = `${base}?room=${encodeURIComponent(code)}`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(inviteUrl).then(
              () => setOnlineStatus(`📋 Đã copy link mời: ${inviteUrl}`, 'ok'),
              () => setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok')
            );
          } else {
            setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok');
          }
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

      // Athlete Customizer listeners
      if (closeCustomizerBtn) closeCustomizerBtn.addEventListener('click', closeCustomizer);
      if (customizerStartBtn) {
        customizerStartBtn.addEventListener('click', () => {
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

      soundToggleBtn.addEventListener('click', () => {
        sfx.enabled = !sfx.enabled;
        if (sfx.enabled) {
          sfx.ensureContext();
        }
        soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
        soundToggleBtn.setAttribute('aria-pressed', String(sfx.enabled));
      });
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
      updateHUD,
      updateStaminaAndLiveUI,
      updateControlsUI,
      setOnlineStatus,
      onHostRoomCreated,
      onHostRoomHidden,
      onMatchConnected,
      onGuestOverlaysReset,
      prefillJoinCode,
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
