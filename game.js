(() => {
  'use strict';

  // =========================================================================
  // SOLO PICKLEBALL PRO — BOOTSTRAP, MATCH LIFECYCLE & MAIN LOOP
  // Modules: constants, utils, state, rules, audio, court-cache, vfx,
  //          physics, shot-logic, ai, network, renderer-entities, renderer, ui
  // =========================================================================
  const PB = window.PB;
  const C = PB.CONSTANTS;
  const { LOGICAL_W, LOGICAL_H, CENTER_X, COURT_TOP, COURT_BOTTOM, NET_Y, SKILLS } = C;

  // 1. Core Audio, State, Perspective, Rules, Court Cache & VFX
  const sfx = new PB.SoundFX(SKILLS);
  const stateMod = PB.createStateModule({ C, utils: PB.utils });
  const { createEmptyStats, resetAthlete } = stateMod;
  const state = stateMod.createInitialState({ autoChase: PB.utils.isMobileViewport() });

  const perspective = PB.createPerspective({ state, C });
  const { isDuelLike, isOnlineHost, isOnlineGuest, isMirroredView, viewX, viewY, getInvertedGuestVector } =
    perspective;

  const rules = PB.createRules({ state, C, perspective });
  const courtCache = PB.createCourtCache(C);
  const vfx = PB.createVFX(state, C, isDuelLike);

  // Lazy-bound module handles for clean acyclic composition
  let shotLogic = null;
  let physics = null;
  let network = null;
  let rendererEntities = null;

  // 2. UI, DOM Refs & Input Controller
  const ui = PB.createUI({
    state,
    C,
    utils: PB.utils,
    perspective,
    rules,
    sfx,
    callbacks: {
      sendGuestInput: (f) => network.sendGuestInput(f),
      sendNetMessage: (m) => network.sendNetMessage(m),
      queueNetSfx: (k, a) => network.queueNetSfx(k, a),
      queueNetFx: (ev) => network.queueNetFx(ev),
      broadcastHostState: (f) => network.broadcastHostState(f),
      cleanupOnlineNetwork: () => network.cleanupOnlineNetwork(),
      hostCreateRoom: () => network.hostCreateRoom(),
      guestJoinRoom: (c) => network.guestJoinRoom(c),
      triggerCharDash: (...a) => physics.triggerCharDash(...a),
      setupNextServe: () => shotLogic.setupNextServe(),
      beginChargeOrSwing: (sk, key) => shotLogic.beginSideChargeOrSwing('player', sk, key, 0),
      releaseChargeOrSwing: (key) => shotLogic.releaseSideChargeOrSwing('player', key, 0),
      renderPreviewCharacter: () => rendererEntities.renderPreviewCharacter(),
      startGame: () => startGame(),
      returnToMenu: () => returnToMenu(),
      setPaused: (v) => setPaused(v),
      togglePause: () => togglePause(),
      onOrientationChange: () => handleViewportChange(),
    },
  });

  // 3. Physics, Shot Logic & AI
  physics = PB.createPhysics({
    state,
    C,
    perspective,
    rules,
    sfx,
    vfx,
    callbacks: {
      spawnPopup: (...a) => ui.spawnPopup(...a),
      queueNetSfx: (...a) => network.queueNetSfx(...a),
      queueNetFx: (ev) => network.queueNetFx(ev),
      trySwingHitForSide: (...a) => shotLogic.trySwingHitForSide(...a),
      awardDuelPoint: (...a) => shotLogic.awardDuelPoint(...a),
      triggerMatchOver: (...a) => triggerMatchOver(...a),
      getGuestDisplayName: () => ui.getGuestDisplayName(),
      updateHUD: () => ui.updateHUD(),
    },
  });

  shotLogic = PB.createShotLogic({
    state,
    C,
    utils: PB.utils,
    perspective,
    rules,
    sfx,
    vfx,
    callbacks: {
      getDirectionBias: () => ui.getDirectionBias(),
      getHostDisplayName: () => ui.getHostDisplayName(),
      getGuestDisplayName: () => ui.getGuestDisplayName(),
      sendNetMessage: (...a) => network.sendNetMessage(...a),
      queueNetSfx: (...a) => network.queueNetSfx(...a),
      queueNetFx: (ev) => network.queueNetFx(ev),
      sampleBallHistory: (ts) => physics.sampleBallHistory(ts),
      spawnPopup: (...a) => ui.spawnPopup(...a),
      spawnTrollPopup: (...a) => ui.spawnTrollPopup(...a),
      triggerMatchOver: (...a) => triggerMatchOver(...a),
      updateHUD: () => ui.updateHUD(),
      updateControlsUI: () => ui.updateControlsUI(),
      updateStaminaAndLiveUI: () => ui.updateStaminaAndLiveUI(),
    },
  });

  const aiMod = PB.createAI({
    state,
    C,
    utils: PB.utils,
    rules,
    physics,
    sfx,
    vfx,
    callbacks: {
      spawnPopup: (...a) => ui.spawnPopup(...a),
      spawnTrollPopup: (...a) => ui.spawnTrollPopup(...a),
      updateHUD: () => ui.updateHUD(),
    },
  });

  // 4. Online P2P Network (Zero DOM access)
  network = PB.createNetwork({
    state,
    perspective,
    rules,
    sfx,
    vfx,
    stateMod,
    callbacks: {
      setOnlineStatus: (...a) => ui.setOnlineStatus(...a),
      onHostRoomCreated: (code) => ui.onHostRoomCreated(code),
      onHostRoomHidden: () => ui.onHostRoomHidden(),
      onMatchConnected: (role) => ui.onMatchConnected(role),
      onGuestOverlaysReset: () => ui.onGuestOverlaysReset(),
      openOnlineLobby: () => ui.openOnlineLobby(),
      spawnPopup: (...a) => ui.spawnPopup(...a),
      getHostDisplayName: () => ui.getHostDisplayName(),
      getGuestDisplayName: () => ui.getGuestDisplayName(),
      getLocalMoveInput: () => ui.getLocalMoveInput(),
      getDirectionBias: () => ui.getDirectionBias(),
      beginGuestChargeOrSwing: (sk, key, b) => shotLogic.beginSideChargeOrSwing('ai', sk, key, b),
      releaseGuestChargeOrSwing: (key, b) => shotLogic.releaseSideChargeOrSwing('ai', key, b),
      triggerCharDash: (...a) => physics.triggerCharDash(...a),
      startGame: () => startGame(),
      triggerMatchOver: (...a) => triggerMatchOver(...a),
      updateHUD: () => ui.updateHUD(),
      updatePingBadge: () => ui.updatePingBadge(),
      updateStaminaAndLiveUI: () => ui.updateStaminaAndLiveUI(),
    },
  });

  // 5. Canvas Hi-DPI Setup, Responsive Landscape Camera & Pure Renderers
  // Cap DPR to 1.5 on mobile viewports -> ~44% fewer pixels for silky 60FPS!
  function getTargetDpr() {
    const cap = PB.utils.isMobileViewport() ? 1.5 : 2;
    return Math.min(window.devicePixelRatio || 1, cap);
  }
  let currentDpr = getTargetDpr();

  const camera = {
    isLandscape: false,
    viewW: LOGICAL_W,
    viewH: LOGICAL_H,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  rendererEntities = PB.createRendererEntities({
    ctx: ui.ctx,
    previewCanvas: ui.previewCanvas,
    previewCtx: ui.previewCtx,
    state,
    C,
    utils: PB.utils,
    courtCache,
    getCurrentDpr: () => currentDpr,
    perspective,
    rules,
    camera,
  });

  const renderer = PB.createRenderer({
    ctx: ui.ctx,
    state,
    C,
    courtCache,
    perspective,
    rules,
    physics,
    entities: rendererEntities,
    getCurrentDpr: () => currentDpr,
    camera,
    callbacks: {
      getHostDisplayName: () => ui.getHostDisplayName(),
      getGuestDisplayName: () => ui.getGuestDisplayName(),
    },
  });

  function setupCanvasResolution() {
    currentDpr = getTargetDpr();
    const landscape = PB.utils.isMobileLandscape();
    const frameEl = ui.canvas.parentElement;

    if (landscape) {
      const rect = frameEl ? frameEl.getBoundingClientRect() : null;
      const cssW = Math.max(320, Math.round((rect && rect.width) || window.innerWidth));
      const cssH = Math.max(200, Math.round((rect && rect.height) || window.innerHeight));
      const padY = 4;
      const availH = Math.max(180, cssH - padY * 2);
      const scale = Math.min(availH / LOGICAL_H, cssW / LOGICAL_W);
      const offsetX = (cssW - LOGICAL_W * scale) * 0.5;
      const offsetY = (cssH - LOGICAL_H * scale) * 0.5;

      camera.isLandscape = true;
      camera.viewW = cssW;
      camera.viewH = cssH;
      camera.scale = scale;
      camera.offsetX = offsetX;
      camera.offsetY = offsetY;

      ui.canvas.width = Math.round(cssW * currentDpr);
      ui.canvas.height = Math.round(cssH * currentDpr);
      ui.ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);

      if (frameEl) {
        const pmLeft = Math.round(offsetX + C.COURT_RIGHT * scale + 10);
        frameEl.style.setProperty('--landscape-pm-left', `${pmLeft}px`);
      }
    } else {
      camera.isLandscape = false;
      camera.viewW = LOGICAL_W;
      camera.viewH = LOGICAL_H;
      camera.scale = 1;
      camera.offsetX = 0;
      camera.offsetY = 0;

      ui.canvas.width = Math.round(LOGICAL_W * currentDpr);
      ui.canvas.height = Math.round(LOGICAL_H * currentDpr);
      ui.ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);

      if (frameEl) {
        frameEl.style.removeProperty('--landscape-pm-left');
      }
    }

    courtCache.ensure(currentDpr);
  }

  let orientationSettleTimer1 = null;
  let orientationSettleTimer2 = null;

  function handleViewportChange() {
    setupCanvasResolution();
    ui.syncOrientationUI();
    ui.updateHUD();
  }

  function scheduleOrientationSync() {
    handleViewportChange();
    requestAnimationFrame(handleViewportChange);
    if (orientationSettleTimer1) clearTimeout(orientationSettleTimer1);
    if (orientationSettleTimer2) clearTimeout(orientationSettleTimer2);
    orientationSettleTimer1 = setTimeout(handleViewportChange, 120);
    orientationSettleTimer2 = setTimeout(handleViewportChange, 320);
  }

  handleViewportChange();
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', scheduleOrientationSync);

  if (window.matchMedia) {
    const landscapeMql = window.matchMedia('(orientation: landscape)');
    if (typeof landscapeMql.addEventListener === 'function') {
      landscapeMql.addEventListener('change', scheduleOrientationSync);
    } else if (typeof landscapeMql.addListener === 'function') {
      landscapeMql.addListener(scheduleOrientationSync);
    }
  }
  try {
    if (
      window.screen &&
      window.screen.orientation &&
      typeof window.screen.orientation.addEventListener === 'function'
    ) {
      window.screen.orientation.addEventListener('change', scheduleOrientationSync);
    }
  } catch {
    // Ignore unsupported screen.orientation listeners
  }
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', handleViewportChange);
  }

  // =========================================================================
  // MATCH LIFECYCLE (Start, Pause, Menu, Match Over)
  // =========================================================================
  function setPaused(pausedVal) {
    if (state.gameType === 'online') return; // Online 2P stays live
    if (pausedVal && state.mode !== 'playing' && state.mode !== 'serve_ready') return;
    state.paused = Boolean(pausedVal);
    if (state.paused) {
      ui.clearAllMovementInputs();
    }
    ui.showPauseOverlay(state.paused);
    ui.updateHUD();
  }

  function togglePause() {
    setPaused(!state.paused);
  }

  function returnToMenu() {
    if (
      state.gameType === 'online' ||
      state.online.role ||
      state.online.peer ||
      state.online.conn ||
      state.online.bc
    ) {
      network.cleanupOnlineNetwork();
      state.gameType = 'duel';
    }

    state.mode = 'start';
    state.paused = false;
    state.playerScore = 0;
    state.aiScore = 0;
    state.rally = 0;
    state.rallyShots = 0;
    state.bestRallyThisMatch = 0;
    state.newRecordThisRun = false;
    state.stats = createEmptyStats();
    state.pointPauseTimer = 0;
    state.hitStopTimer = 0;
    state.visualHitStopTimer = 0;
    state.visualHitStopRenderFirst = false;
    state.screenShake = 0;
    state.counterFlash = 0;
    state.netShake = 0;
    state.kitchenFaultFlash = 0;
    state.ripples = [];
    state.particles = [];
    state.popups = [];
    state.ball.trail = [];
    state.online.lastMatchOver = null;
    state.online.matchOverSent = false;
    state.online.ballHistory = [];

    resetAthlete(state.player, { resetVelocity: true });
    resetAthlete(state.ai, { resetVelocity: true });
    accumulator = 0;
    ui.clearAllMovementInputs();
    ui.showMainMenuOverlays();

    ui.updateHUD();
    ui.updateControlsUI();
    ui.updateStaminaAndLiveUI();
  }

  function startGame() {
    sfx.ensureContext();
    state.paused = false;
    state.stats = createEmptyStats();
    state.playerScore = 0;
    state.aiScore = 0;
    state.server = 'player';
    state.rally = 0;
    state.rallyShots = 0;
    state.bestRallyThisMatch = 0;
    state.newRecordThisRun = false;
    state.screenShake = 0;
    state.hitStopTimer = 0;
    state.visualHitStopTimer = 0;
    state.visualHitStopRenderFirst = false;
    state.counterFlash = 0;
    state.ballFxTimer = 0;
    state.netShake = 0;
    state.kitchenFaultFlash = 0;
    state.ripples = [];
    state.particles = [];
    state.popups = [];
    state.armedSkill = 'drive';

    resetAthlete(state.player, { resetTilt: true, resetChargeKey: false });
    resetAthlete(state.ai, { resetChargeKey: true });
    accumulator = 0;
    state.online.lastMatchOver = null;
    state.online.matchOverSent = false;
    state.online.ballHistory = [];

    ui.clearAllMovementInputs();
    ui.hideMatchStartOverlays();
    shotLogic.setupNextServe();
    ui.updateHUD();
    ui.updateControlsUI();
  }

  function triggerMatchOver(badgeText, titleText, detailText, isWin = false) {
    state.mode = 'gameover';
    state.gameOverTime = state.time;
    state.player.charging = false;
    state.player.chargeAmount = 0;
    state.ai.charging = false;
    state.ai.chargeAmount = 0;
    sfx.playPointSound(isWin);

    state.paused = false;
    ui.showGameOverUI({
      badgeText,
      titleText,
      detailText,
      isWin,
      stats: state.stats || createEmptyStats(),
    });
    ui.updateHUD();
  }

  function stepLocalAthletes(dt) {
    const rawMove = ui.getLocalMoveInput();
    physics.updateControlledAthlete(
      state.player,
      {
        dx: rawMove.dx,
        dy: rawMove.dy,
        autoChase: state.autoChase,
        manualHold: state.analogMove.holding,
        bias: 0,
      },
      {
        isTopSide: false,
        fallbackSkill: state.armedSkill,
        onBufferedSwing: (sk, ch) => shotLogic.executeSideSwing('player', sk, ch, 0),
      },
      dt
    );
    if (isOnlineHost()) {
      physics.updateControlledAthlete(
        state.ai,
        state.online.guestInput,
        {
          isTopSide: true,
          fallbackSkill: 'drive',
          onBufferedSwing: (sk, ch, b) => shotLogic.executeSideSwing('ai', sk, ch, b),
        },
        dt
      );
    }
  }

  // =========================================================================
  // MAIN ANIMATION LOOP (Fixed-Timestep 1/60s Simulation + Native-Hz Render/Interp)
  // =========================================================================
  const FIXED_DT = 1 / 60;
  const MAX_STEPS_PER_FRAME = 5;
  let lastTimestamp = 0;
  let accumulator = 0;

  function stepSimulation(dt) {
    state.time += dt;

    if (state.mode === 'playing') {
      if (state.hitStopTimer > 0) {
        state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
        physics.updateEffects(dt * 0.25);
      } else {
        stepLocalAthletes(dt);
        if (!isOnlineHost()) aiMod.updateAI(dt);
        physics.updateBall(dt);
        physics.updateEffects(dt);
      }
    } else if (state.mode === 'serve_ready') {
      stepLocalAthletes(dt);
      physics.updateEffects(dt);
      if (state.gameType === 'online' && state.server === 'ai') {
        state.ball.x = state.ai.x - 14;
        state.ball.y = state.proRules ? COURT_TOP - 2 : Math.max(COURT_TOP + 22, state.ai.y + 24);
      } else {
        state.ball.x = state.player.x + 14;
        state.ball.y = state.proRules ? COURT_BOTTOM + 2 : Math.min(COURT_BOTTOM - 22, state.player.y - 24);
      }
      state.ball.z = 22 + Math.abs(Math.sin(state.time * 4.5)) * 14;
      state.ball.rotX += dt * 1.2;
    } else if (state.mode === 'point_pause') {
      stepLocalAthletes(dt);
      physics.updateEffects(dt);
      state.pointPauseTimer -= dt;
      if (state.pointPauseTimer <= 0) {
        shotLogic.setupNextServe();
      }
    } else {
      physics.updateEffects(dt);
      if (state.mode === 'start') {
        state.ball.rotX += dt * 1.4;
        state.ball.rotY += dt * 1.1;
        state.ball.z = 56 + Math.sin(state.time * 3.2) * 38;
        state.ball.x = CENTER_X + Math.sin(state.time * 1.3) * 80;
        state.ball.y = NET_Y;
      }
    }
  }

  function renderWithVisualHitStop(dt) {
    if (state.mode !== 'playing') {
      state.visualHitStopTimer = 0;
      state.visualHitStopRenderFirst = false;
      renderer.render();
      return;
    }
    if (state.visualHitStopTimer > 0) {
      if (state.visualHitStopRenderFirst) {
        state.visualHitStopRenderFirst = false;
        renderer.render();
        return;
      }
      state.visualHitStopTimer = Math.max(0, state.visualHitStopTimer - dt);
      return;
    }
    renderer.render();
  }

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = Math.max(0, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    if (state.paused && state.gameType !== 'online') {
      accumulator = 0;
      state.visualHitStopTimer = 0;
      state.visualHitStopRenderFirst = false;
      renderer.render();
      requestAnimationFrame(loop);
      return;
    }

    network.tickOnlinePing();

    if (isOnlineGuest()) {
      state.time += dt;
      if (state.online.connected) {
        network.sendGuestInput(false);
        network.stepGuestInterpolation(dt);
      }
      // Run local particles, ripples & popups smoothly at 60 FPS fixed-timestep on Guest!
      accumulator += dt;
      let fxSteps = 0;
      while (accumulator >= FIXED_DT - 1e-9 && fxSteps < MAX_STEPS_PER_FRAME) {
        physics.updateEffects(FIXED_DT);
        accumulator -= FIXED_DT;
        fxSteps += 1;
      }
      if (fxSteps >= MAX_STEPS_PER_FRAME && accumulator > FIXED_DT) {
        accumulator = 0;
      }
      ui.updateStaminaAndLiveUI();
      renderWithVisualHitStop(dt);
      requestAnimationFrame(loop);
      return;
    }

    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_DT - 1e-9 && steps < MAX_STEPS_PER_FRAME) {
      stepSimulation(FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps >= MAX_STEPS_PER_FRAME && accumulator > FIXED_DT) {
      accumulator = 0;
    }

    if (steps > 0) {
      ui.updateStaminaAndLiveUI();
      if (isOnlineHost()) network.broadcastHostState(false);
    }

    renderWithVisualHitStop(dt);
    requestAnimationFrame(loop);
  }

  // =========================================================================
  // PUBLIC DEBUG / INSPECTION API (100% Backwards-Compatible!)
  // =========================================================================
  window.__PICKLEBALL_GAME__ = {
    getState: () => {
      const localStats = isMirroredView() ? state.stats.ai : state.stats.player;
      return {
        gameType: state.gameType,
        proRules: state.proRules,
        difficulty: state.difficulty,
        mode: state.mode,
        paused: state.paused,
        stats: {
          counters: localStats.counters,
          smashes: localStats.smashes,
          faults: localStats.faults,
          pointsPlayed: state.stats.pointsPlayed,
          totalRallySum: state.stats.totalRallySum,
          player: { ...state.stats.player },
          ai: { ...state.stats.ai },
        },
        playerScore: state.playerScore,
        aiScore: state.aiScore,
        server: state.server,
        rally: state.rally,
        highScore: state.highScore,
        armedSkill: state.armedSkill,
        online: {
          role: state.online.role,
          roomCode: state.online.roomCode,
          connected: state.online.connected,
          transport: state.online.transport,
          mirroredView: isMirroredView(),
          guestInput: { ...state.online.guestInput },
        },
        player: {
          x: state.player.x,
          y: state.player.y,
          viewX: viewX(state.player.x),
          viewY: viewY(state.player.y),
          stamina: state.player.stamina,
          swingSkill: state.player.swingSkill,
          swingType: state.player.swingType,
          swingSide: state.player.swingSide,
          swingTimer: state.player.swingTimer,
          swingDuration: state.player.swingDuration,
        },
        ai: {
          x: state.ai.x,
          y: state.ai.y,
          viewX: viewX(state.ai.x),
          viewY: viewY(state.ai.y),
          stamina: state.ai.stamina,
          swingSkill: state.ai.swingSkill,
          swingType: state.ai.swingType,
          swingSide: state.ai.swingSide,
          swingTimer: state.ai.swingTimer,
          swingDuration: state.ai.swingDuration,
        },
        ball: {
          x: state.ball.x,
          y: state.ball.y,
          viewX: viewX(state.ball.x),
          viewY: viewY(state.ball.y),
          z: state.ball.z,
          phase: state.ball.phase,
          shotType: state.ball.shotType,
          bounces: state.ball.bounces,
          inStrikeRange: state.ball.inStrikeRange,
        },
      };
    },
    isMirroredView,
    viewX,
    viewY,
    getInvertedGuestVector,
    hostCreateRoom: () => network.hostCreateRoom(),
    guestJoinRoom: (code) => network.guestJoinRoom(code),
    startGame,
    returnToMenu,
    togglePause,
    setPaused,
    launchPlayerServe: (chargeAmt = 0.5, skillId = 'drive') =>
      shotLogic.launchServeForSide('player', chargeAmt, skillId, ui.getDirectionBias()),
    requestSwing: (skillOverride, chargePower = 0.5) =>
      shotLogic.requestSideSwing('player', skillOverride, chargePower, 0),
    setGameType: (type) => ui.setGameType(type),
    setShowPowerBarUI: (enabled) => {
      state.showPowerBarUI = Boolean(enabled);
      ui.updateStaminaAndLiveUI();
    },
    setShowMobileDashButton: (enabled) => {
      state.showMobileDashButton = Boolean(enabled);
      ui.updateHUD();
    },
    setAutoGestureDash: (enabled) => {
      state.autoGestureDash = Boolean(enabled);
    },
    getCameraLayout: () => {
      const frameRect = ui.canvas.getBoundingClientRect();
      const sx = camera.isLandscape ? camera.scale : frameRect.width / LOGICAL_W;
      const sy = camera.isLandscape ? camera.scale : frameRect.height / LOGICAL_H;
      const ox = frameRect.left + (camera.isLandscape ? camera.offsetX : 0);
      const oy = frameRect.top + (camera.isLandscape ? camera.offsetY : 0);
      return {
        isLandscape: camera.isLandscape,
        viewW: camera.viewW,
        viewH: camera.viewH,
        scale: sx,
        offsetX: camera.offsetX,
        offsetY: camera.offsetY,
        logicalRect: {
          left: ox,
          top: oy,
          right: ox + LOGICAL_W * sx,
          bottom: oy + LOGICAL_H * sy,
          width: LOGICAL_W * sx,
          height: LOGICAL_H * sy,
        },
        courtRect: {
          left: ox + C.COURT_LEFT * sx,
          top: oy + C.COURT_TOP * sy,
          right: ox + C.COURT_RIGHT * sx,
          bottom: oy + C.COURT_BOTTOM * sy,
          width: C.COURT_W * sx,
          height: C.COURT_H * sy,
        },
      };
    },
  };

  // =========================================================================
  // INITIALIZE UI, AUTO-JOIN INVITE LINK (?room=CODE) & PWA SW
  // =========================================================================
  ui.bindInputListeners();
  ui.updateHUD();
  ui.updateControlsUI();
  ui.updateStaminaAndLiveUI();
  ui.syncCustomizerUI();

  let joinedViaInviteLink = false;
  try {
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      const cleanCode = network.normalizeRoomCode(urlRoom);
      if (cleanCode.length >= 3) {
        joinedViaInviteLink = true;
        ui.openOnlineLobby();
        ui.prefillJoinCode(cleanCode);
        network.guestJoinRoom(cleanCode);
      }
    }
  } catch {
    // ignore URL parsing errors
  }
  if (!joinedViaInviteLink && ui.maybeShowFirstTimeGuide) {
    ui.maybeShowFirstTimeGuide();
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  requestAnimationFrame(loop);
})();
