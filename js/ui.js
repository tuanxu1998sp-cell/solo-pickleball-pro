(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI FACADE FACTORY
  // Owns shared DOM references & uiCache; composes ui-hud, ui-overlays,
  // ui-lobby & ui-controls while preserving 100% of PB.createUI's API.
  // =========================================================================
  PB.createUI = function createUI({ state, C, utils, perspective, rules, sfx, callbacks }) {
    // =========================================================================
    // SHARED DOM REFERENCES
    // =========================================================================
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas ? canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d') : null;
    const previewCanvas = document.getElementById('previewCanvas');
    const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;

    const startOverlay = document.getElementById('startOverlay');
    const pauseOverlay = document.getElementById('pauseOverlay');
    const gameOverOverlay = document.getElementById('gameOverOverlay');

    // Portal modal overlays directly to <body> so mobile .stage-wrap container-type: size NEVER traps position: fixed or corrupts Game Over hit-testing!
    if (document.body) {
      for (const ov of [startOverlay, pauseOverlay, gameOverOverlay]) {
        if (ov && ov.parentElement !== document.body) {
          document.body.appendChild(ov);
        }
      }
    }

    const dom = {
      canvas,
      ctx,
      previewCanvas,
      previewCtx,

      // HUD
      modeSubtitleEl: document.getElementById('modeSubtitle'),
      matchScoreCard: document.getElementById('matchScoreCard'),
      matchScoreLabelEl: document.getElementById('matchScoreLabel'),
      rallyLabelEl: document.getElementById('rallyLabel'),
      statRallyCard: document.querySelector('.stat-rally'),
      bouncesLabelEl: document.getElementById('bouncesLabel'),
      playerScoreValueEl: document.getElementById('playerScoreValue'),
      aiScoreValueEl: document.getElementById('aiScoreValue'),
      rallyValueEl: document.getElementById('rallyValue'),
      highScoreValueEl: document.getElementById('highScoreValue'),
      bounceDotEls: Array.from(document.querySelectorAll('.bounce-dot')),

      modeToggleBtn: document.getElementById('modeToggleBtn'),
      rulesToggleBtn: document.getElementById('rulesToggleBtn'),
      pauseBtn: document.getElementById('pauseBtn'),
      onlinePingBadge: document.getElementById('onlinePingBadge'),
      onlinePingTextEl: document.getElementById('onlinePingText'),
      emoteWrapEl: document.getElementById('emoteWrap'),
      emoteToggleBtn: document.getElementById('emoteToggleBtn'),
      emoteMenuEl: document.getElementById('emoteMenu'),
      emoteButtons: Array.from(document.querySelectorAll('.emote-opt[data-emote]')),
      reconnectRoomBtn: document.getElementById('reconnectRoomBtn'),
      restartTopBtn: document.getElementById('restartTopBtn'),
      menuTopBtn: document.getElementById('menuTopBtn'),
      soundToggleBtn: document.getElementById('soundToggle'),

      // Overlays & Menu
      startOverlay,
      pauseOverlay,
      resumeBtn: document.getElementById('resumeBtn'),
      pauseRestartBtn: document.getElementById('pauseRestartBtn'),
      pauseMenuBtn: document.getElementById('pauseMenuBtn'),
      gameOverOverlay,
      startBtn: document.getElementById('startBtn'),
      playAgainBtn: document.getElementById('playAgainBtn'),
      gameOverMenuBtn: document.getElementById('gameOverMenuBtn'),

      // Controls, Mode & Settings
      pickDuelBtn: document.getElementById('pickDuelBtn'),
      pickOnlineBtn: document.getElementById('pickOnlineBtn'),
      pickWallBtn: document.getElementById('pickWallBtn'),
      autoChaseBtn: document.getElementById('autoChaseBtn'),
      moveGuideBtn: document.getElementById('moveGuideBtn'),
      desktopJoystickEl: document.getElementById('desktopJoystick'),
      desktopJoystickKnobEl: document.getElementById('desktopJoystickKnob'),
      dashBtn: document.getElementById('dashBtn'),
      mobileDashBtn: document.getElementById('mobileDashBtn'),
      skillsPanelEl: document.querySelector('.skills-panel'),
      joystickAnchorSlotEl: document.getElementById('joystickAnchorSlot'),
      floatingJoystickEl: document.getElementById('floatingJoystick'),
      floatingJoystickKnobEl: document.getElementById('floatingJoystickKnob'),
      difficultyBox: document.getElementById('difficultyBox'),
      menuDifficultyBox: document.getElementById('menuDifficultyBox'),
      diffButtons: Array.from(document.querySelectorAll('.diff-btn[data-diff]')),
      menuWinScoreBox: document.getElementById('menuWinScoreBox'),
      winScoreButtons: Array.from(document.querySelectorAll('.winscore-btn[data-score]')),
      heightZoneBadgeEl: document.getElementById('heightZoneBadge'),

      // Stamina UI
      playerStaminaWhoEl: document.getElementById('playerStaminaWho'),
      playerStaminaNumEl: document.getElementById('playerStaminaNum'),
      playerStaminaFillEl: document.getElementById('playerStaminaFill'),
      playerStaminaStatusEl: document.getElementById('playerStaminaStatus'),
      aiStaminaRowEl: document.getElementById('aiStaminaRow'),
      aiStaminaWhoEl: document.getElementById('aiStaminaWho'),
      aiStaminaNumEl: document.getElementById('aiStaminaNum'),
      aiStaminaFillEl: document.getElementById('aiStaminaFill'),

      // Guide, Customizer & Online Lobby
      startMainView: document.getElementById('startMainView'),
      guideView: document.getElementById('guideView'),
      openGuideBtn: document.getElementById('openGuideBtn'),
      closeGuideBtn: document.getElementById('closeGuideBtn'),
      guideStartBtn: document.getElementById('guideStartBtn'),
      guideAutoChaseBtn: document.getElementById('guideAutoChaseBtn'),
      hapticToggleBtn: document.getElementById('hapticToggleBtn'),
      gestureDashToggleBtn: document.getElementById('gestureDashToggleBtn'),
      careerWinsEl: document.getElementById('careerWins'),
      careerRateEl: document.getElementById('careerRate'),
      careerBestStreakEl: document.getElementById('careerBestStreak'),
      resetCareerBtn: document.getElementById('resetCareerBtn'),
      customizerView: document.getElementById('customizerView'),
      onlineLobbyView: document.getElementById('onlineLobbyView'),
      createRoomBtn: document.getElementById('createRoomBtn'),
      hostRoomBox: document.getElementById('hostRoomBox'),
      hostRoomCodeEl: document.getElementById('hostRoomCode'),
      hostInviteUrlEl: document.getElementById('hostInviteUrl'),
      copyRoomCodeBtn: document.getElementById('copyRoomCodeBtn'),
      copyInviteLinkBtn: document.getElementById('copyInviteLinkBtn'),
      shareInviteLinkBtn: document.getElementById('shareInviteLinkBtn'),
      joinRoomInput: document.getElementById('joinRoomInput'),
      joinRoomBtn: document.getElementById('joinRoomBtn'),
      onlineStatusBox: document.getElementById('onlineStatusBox'),
      closeOnlineLobbyBtn: document.getElementById('closeOnlineLobbyBtn'),
      onlineCustomizerBtn: document.getElementById('onlineCustomizerBtn'),
      openCustomizerBtn: document.getElementById('openCustomizerBtn'),
      customizerBtnNameEl: document.getElementById('customizerBtnName'),
      closeCustomizerBtn: document.getElementById('closeCustomizerBtn'),
      customizerStartBtn: document.getElementById('customizerStartBtn'),
      playerNameInput: document.getElementById('playerNameInput'),
      jerseyBtns: Array.from(document.querySelectorAll('#jerseySwatches .swatch-btn')),
      headgearBtns: Array.from(document.querySelectorAll('#headgearOptions .pill-opt')),
      skinBtns: Array.from(document.querySelectorAll('#skinSwatches .swatch-btn')),
      paddleBtns: Array.from(document.querySelectorAll('#paddleSwatches .swatch-btn')),
      courtThemeBtns: Array.from(document.querySelectorAll('#courtThemeOptions .pill-opt')),

      // Game Over Stats
      missReasonBadge: document.getElementById('missReasonBadge'),
      gameOverTitle: document.getElementById('gameOverTitle'),
      missReasonText: document.getElementById('missReasonText'),
      finalPrimaryLabel: document.getElementById('finalPrimaryLabel'),
      finalRallyEl: document.getElementById('finalRally'),
      finalHighScoreEl: document.getElementById('finalHighScore'),
      newRecordBanner: document.getElementById('newRecordBanner'),
      streakBannerEl: document.getElementById('streakBanner'),
      rematchNoticeEl: document.getElementById('rematchNotice'),
      statCountersEl: document.getElementById('statCounters'),
      statSmashesEl: document.getElementById('statSmashes'),
      statFaultsEl: document.getElementById('statFaults'),
      statAvgRallyEl: document.getElementById('statAvgRally'),
      maxShotSpeedBannerEl: document.getElementById('maxShotSpeedBanner'),

      // Skills
      skillButtons: {
        drive: document.getElementById('skillBtnDrive'),
        dink: document.getElementById('skillBtnDink'),
        spin: document.getElementById('skillBtnSpin'),
        smash: document.getElementById('skillBtnSmash'),
        lob: document.getElementById('skillBtnLob'),
        slice: document.getElementById('skillBtnSlice'),
      },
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

    // Late-bound peer bridge shared across the 4 submodules
    const peers = {};
    const sharedCtx = {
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
    };

    const hud = PB.createUIHud(sharedCtx);
    const overlays = PB.createUIOverlays(sharedCtx);
    const lobby = PB.createUILobby(sharedCtx);
    const controls = PB.createUIControls(sharedCtx);

    Object.assign(peers, hud, overlays, lobby, controls);

    return {
      canvas,
      ctx,
      previewCanvas,
      previewCtx,
      uiCache,
      getHostDisplayName: lobby.getHostDisplayName,
      getGuestDisplayName: lobby.getGuestDisplayName,
      getMoveState: controls.getMoveState,
      getLocalMoveInput: controls.getLocalMoveInput,
      clearAllMovementInputs: controls.clearAllMovementInputs,
      getDirectionBias: controls.getDirectionBias,
      isSubViewOpen: overlays.isSubViewOpen,
      syncOrientationUI: hud.syncOrientationUI,
      tryLockPortraitOrientation: hud.tryLockPortraitOrientation,
      updateHUD: hud.updateHUD,
      updatePingBadge: hud.updatePingBadge,
      updateRematchUI: lobby.updateRematchUI,
      updateStaminaAndLiveUI: hud.updateStaminaAndLiveUI,
      updateControlsUI: controls.updateControlsUI,
      setOnlineStatus: lobby.setOnlineStatus,
      onHostRoomCreated: lobby.onHostRoomCreated,
      onHostRoomHidden: lobby.onHostRoomHidden,
      onMatchConnected: lobby.onMatchConnected,
      onGuestOverlaysReset: lobby.onGuestOverlaysReset,
      onGuestDisconnected: lobby.onGuestDisconnected,
      showEmotePopup: hud.showEmotePopup,
      prefillJoinCode: lobby.prefillJoinCode,
      openGuide: overlays.openGuide,
      closeGuide: overlays.closeGuide,
      maybeShowFirstTimeGuide: overlays.maybeShowFirstTimeGuide,
      openOnlineLobby: lobby.openOnlineLobby,
      closeOnlineLobby: lobby.closeOnlineLobby,
      syncCustomizerUI: lobby.syncCustomizerUI,
      openCustomizer: lobby.openCustomizer,
      closeCustomizer: lobby.closeCustomizer,
      showPauseOverlay: overlays.showPauseOverlay,
      showMainMenuOverlays: overlays.showMainMenuOverlays,
      hideMatchStartOverlays: overlays.hideMatchStartOverlays,
      showGameOverUI: overlays.showGameOverUI,
      spawnPopup: hud.spawnPopup,
      spawnTrollPopup: hud.spawnTrollPopup,
      triggerPlayerDash: controls.triggerPlayerDash,
      setGameType: overlays.setGameType,
      restartMatchOrRematch: overlays.restartMatchOrRematch,
      bindInputListeners: controls.bindInputListeners,
    };
  };
})();
