(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI OVERLAYS SUBMODULE
  // Manages start menu, pause, game over, first-time guide & overlay-open
  // =========================================================================
  PB.createUIOverlays = function createUIOverlays({
    dom,
    state,
    utils,
    perspective,
    callbacks,
    peers,
  }) {
    const { isMobileViewport } = utils;
    const { isDuelLike, isOnlineHost, isOnlineGuest, isMirroredView, getPerspective } = perspective;

    const GUIDE_SEEN_KEY = 'solo_pickleball_guide_seen_v1';
    const startSubViews = [
      dom.startMainView,
      dom.guideView,
      dom.customizerView,
      dom.onlineLobbyView,
    ];

    function showStartView(activeView) {
      for (let i = 0; i < startSubViews.length; i++) {
        const el = startSubViews[i];
        if (el) el.classList.toggle('hidden', el !== activeView);
      }
    }

    function isSubViewOpen() {
      const customizerOpen = Boolean(dom.customizerView && !dom.customizerView.classList.contains('hidden'));
      const lobbyOpen = Boolean(dom.onlineLobbyView && !dom.onlineLobbyView.classList.contains('hidden'));
      const guideOpen = Boolean(dom.guideView && !dom.guideView.classList.contains('hidden'));
      return { customizerOpen, lobbyOpen, guideOpen, any: customizerOpen || lobbyOpen || guideOpen };
    }

    function isOverlayShown(el) {
      if (!el) return false;
      if (el.classList.contains('visible')) return true;
      const d = el.style && el.style.display;
      return Boolean(d && d !== 'none' && !el.classList.contains('hidden'));
    }

    function isAnyOverlayVisible() {
      return Boolean(
        isOverlayShown(dom.startOverlay) ||
          isOverlayShown(dom.pauseOverlay) ||
          isOverlayShown(dom.gameOverOverlay)
      );
    }

    function syncOverlayBodyClass() {
      const overlayOpen = isAnyOverlayVisible();
      if (document.body) {
        document.body.classList.toggle('overlay-open', overlayOpen);
      }
      if (overlayOpen && peers.hasActivePointers && peers.hasActivePointers()) {
        peers.clearAllMovementInputs();
      }
    }

    function markGuideSeen() {
      try {
        localStorage.setItem(GUIDE_SEEN_KEY, '1');
      } catch {
        // ignore storage restrictions
      }
    }

    function openGuide() {
      if (!dom.startOverlay || !dom.guideView) return;
      dom.startOverlay.classList.add('visible');
      showStartView(dom.guideView);
      syncOverlayBodyClass();
      peers.updateHUD();
    }

    function closeGuide() {
      markGuideSeen();
      showStartView(dom.startMainView);
      if (dom.startOverlay && state.mode === 'start') dom.startOverlay.classList.add('visible');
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

    function showPauseOverlay(visible) {
      if (dom.pauseOverlay) dom.pauseOverlay.classList.toggle('visible', Boolean(visible));
      syncOverlayBodyClass();
    }

    function showMainMenuOverlays() {
      if (dom.pauseOverlay) dom.pauseOverlay.classList.remove('visible');
      if (dom.gameOverOverlay) dom.gameOverOverlay.classList.remove('visible');
      showStartView(dom.startMainView);
      if (dom.startOverlay) dom.startOverlay.classList.add('visible');
      syncOverlayBodyClass();
    }

    function hideMatchStartOverlays() {
      if (dom.guideView) dom.guideView.classList.add('hidden');
      if (dom.startOverlay) dom.startOverlay.classList.remove('visible');
      if (dom.pauseOverlay) dom.pauseOverlay.classList.remove('visible');
      if (dom.gameOverOverlay) dom.gameOverOverlay.classList.remove('visible');
      syncOverlayBodyClass();
    }

    function showGameOverUI({ badgeText, titleText, detailText, isWin, stats }) {
      if (dom.missReasonBadge) {
        dom.missReasonBadge.textContent = badgeText;
        dom.missReasonBadge.classList.toggle('badge-win', isWin);
        dom.missReasonBadge.classList.toggle('badge-danger', !isWin);
      }
      if (dom.gameOverTitle) dom.gameOverTitle.textContent = titleText;
      if (dom.missReasonText) dom.missReasonText.textContent = detailText;

      if (dom.finalPrimaryLabel) {
        dom.finalPrimaryLabel.textContent = isDuelLike() ? 'Rally dài nhất trận' : 'Combo đạt được';
      }
      if (dom.finalRallyEl) {
        dom.finalRallyEl.textContent = String(isDuelLike() ? state.bestRallyThisMatch : state.rally);
      }
      if (dom.finalHighScoreEl) dom.finalHighScoreEl.textContent = String(state.highScore);

      const localSideStats = (isMirroredView() ? stats.ai : stats.player) || stats;
      const avgRally =
        stats.pointsPlayed > 0
          ? (stats.totalRallySum / stats.pointsPlayed).toFixed(1)
          : String(state.rally);
      if (dom.statCountersEl) dom.statCountersEl.textContent = String(localSideStats.counters || 0);
      if (dom.statSmashesEl) dom.statSmashesEl.textContent = String(localSideStats.smashes || 0);
      if (dom.statFaultsEl) dom.statFaultsEl.textContent = String(localSideStats.faults || 0);
      if (dom.statAvgRallyEl) dom.statAvgRallyEl.textContent = avgRally;
      if (dom.maxShotSpeedBannerEl) {
        const peakKmh = localSideStats.maxShotKmh || 0;
        if (peakKmh > 0) {
          dom.maxShotSpeedBannerEl.textContent = `🚀 Cú nhanh nhất của bạn: ${peakKmh} km/h`;
          dom.maxShotSpeedBannerEl.classList.remove('hidden');
        } else {
          dom.maxShotSpeedBannerEl.classList.add('hidden');
        }
      }

      if (dom.newRecordBanner) {
        if (state.newRecordThisRun && state.highScore > 0) {
          dom.newRecordBanner.classList.remove('hidden');
        } else {
          dom.newRecordBanner.classList.add('hidden');
        }
      }

      if (dom.streakBannerEl) {
        const streak = (state.careerStats && state.careerStats.streak) || 0;
        if (isWin && isDuelLike() && streak >= 2) {
          dom.streakBannerEl.textContent = `🔥 CHUỖI ${streak} TRẬN THẮNG LIÊN TIẾP!`;
          dom.streakBannerEl.classList.remove('hidden');
        } else {
          dom.streakBannerEl.classList.add('hidden');
        }
      }

      peers.updateRematchUI();
      if (dom.startOverlay) dom.startOverlay.classList.remove('visible');
      if (dom.pauseOverlay) dom.pauseOverlay.classList.remove('visible');
      if (dom.gameOverOverlay) dom.gameOverOverlay.classList.add('visible');
      peers.clearAllMovementInputs();
      syncOverlayBodyClass();
    }

    function setGameType(type) {
      if (type !== 'duel' && type !== 'wall' && type !== 'online') return;
      if (type !== 'online' && state.online.role) {
        callbacks.cleanupOnlineNetwork();
      }
      state.gameType = type;
      if (type === 'online') {
        peers.openOnlineLobby();
        peers.updateHUD();
        return;
      }
      showStartView(dom.startMainView);
      peers.updateHUD();
      if (state.mode !== 'start') {
        callbacks.startGame();
      }
    }

    function restartMatchOrRematch() {
      if (state.gameType === 'online' && !state.online.connected) {
        peers.openOnlineLobby();
        return;
      }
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
            peers.updateRematchUI();
          }
          return;
        }
        if (isOnlineGuest()) {
          const { localChar } = getPerspective();
          peers.spawnPopup(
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

    function bindOverlayListeners() {
      if (dom.resumeBtn) dom.resumeBtn.addEventListener('click', () => callbacks.setPaused(false));
      if (dom.pauseRestartBtn) {
        dom.pauseRestartBtn.addEventListener('click', () => {
          callbacks.setPaused(false);
          restartMatchOrRematch();
        });
      }
      if (dom.gameOverMenuBtn) dom.gameOverMenuBtn.addEventListener('click', callbacks.returnToMenu);
      if (dom.pauseMenuBtn) dom.pauseMenuBtn.addEventListener('click', callbacks.returnToMenu);

      if (dom.startBtn) {
        dom.startBtn.addEventListener('click', () => {
          if (isMobileViewport()) {
            peers.tryLockPortraitOrientation();
          }
          if (state.gameType === 'online') {
            peers.openOnlineLobby();
          } else {
            callbacks.startGame();
          }
        });
      }
      if (dom.playAgainBtn) dom.playAgainBtn.addEventListener('click', restartMatchOrRematch);

      if (dom.openGuideBtn) dom.openGuideBtn.addEventListener('click', openGuide);
      if (dom.closeGuideBtn) dom.closeGuideBtn.addEventListener('click', closeGuide);
      if (dom.guideStartBtn) {
        dom.guideStartBtn.addEventListener('click', () => {
          closeGuide();
          if (isMobileViewport()) {
            peers.tryLockPortraitOrientation();
          }
          if (state.gameType === 'online') {
            peers.openOnlineLobby();
          } else {
            callbacks.startGame();
          }
        });
      }
    }

    return {
      showStartView,
      isSubViewOpen,
      isAnyOverlayVisible,
      syncOverlayBodyClass,
      openGuide,
      closeGuide,
      maybeShowFirstTimeGuide,
      showPauseOverlay,
      showMainMenuOverlays,
      hideMatchStartOverlays,
      showGameOverUI,
      setGameType,
      restartMatchOrRematch,
      bindOverlayListeners,
    };
  };
})();
