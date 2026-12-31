(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI ONLINE LOBBY & CUSTOMIZER SUBMODULE
  // Manages Online 1v1 room code/invite/rematch & athlete/court customizer
  // =========================================================================
  PB.createUILobby = function createUILobby({
    dom,
    state,
    C,
    utils,
    perspective,
    callbacks,
    peers,
  }) {
    const { PROFILE_PRESETS } = C;
    const { savePlayerProfile, isMobileViewport } = utils;
    const { isOnlineGuest } = perspective;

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

    function setOnlineStatus(msg, tone = 'info') {
      if (!dom.onlineStatusBox) return;
      dom.onlineStatusBox.textContent = msg;
      dom.onlineStatusBox.classList.remove('status-ok', 'status-err');
      if (tone === 'ok') dom.onlineStatusBox.classList.add('status-ok');
      if (tone === 'err') dom.onlineStatusBox.classList.add('status-err');
    }

    function buildInviteUrl(code) {
      const cleanCode = String(code || '').trim().toUpperCase();
      if (!cleanCode) return '';
      const base = window.location.href.split(/[?#]/)[0];
      return `${base}?room=${encodeURIComponent(cleanCode)}`;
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

    function copyTextToClipboard(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
      }
      return fallbackCopyText(text);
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
      if (dom.hostRoomCodeEl) dom.hostRoomCodeEl.textContent = code;
      if (dom.hostInviteUrlEl) {
        const inviteUrl = buildInviteUrl(code);
        dom.hostInviteUrlEl.textContent = inviteUrl;
        dom.hostInviteUrlEl.title = inviteUrl;
      }
      if (dom.shareInviteLinkBtn) {
        const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
        dom.shareInviteLinkBtn.classList.toggle('hidden', !canShare);
      }
      if (dom.hostRoomBox) dom.hostRoomBox.classList.remove('hidden');
    }

    function onHostRoomHidden() {
      if (dom.hostRoomBox) dom.hostRoomBox.classList.add('hidden');
      if (dom.hostInviteUrlEl) dom.hostInviteUrlEl.textContent = '';
    }

    function hideReconnectButton() {
      if (dom.reconnectRoomBtn) dom.reconnectRoomBtn.classList.add('hidden');
    }

    function onGuestDisconnected(code) {
      const targetCode = code || (state.online && state.online.lastRoomCode) || '';
      if (!targetCode) return;
      state.online.lastRoomCode = targetCode;
      if (dom.joinRoomInput) dom.joinRoomInput.value = targetCode;
      if (dom.reconnectRoomBtn) {
        dom.reconnectRoomBtn.dataset.room = targetCode;
        dom.reconnectRoomBtn.textContent = `🔄 Vào lại phòng ${targetCode}`;
        dom.reconnectRoomBtn.disabled = false;
        dom.reconnectRoomBtn.classList.remove('hidden');
      }
    }

    function onMatchConnected(role) {
      hideReconnectButton();
      if (dom.onlineLobbyView) dom.onlineLobbyView.classList.add('hidden');
      if (dom.guideView) dom.guideView.classList.add('hidden');
      if (role === 'guest') {
        if (dom.startOverlay) dom.startOverlay.classList.remove('visible');
        if (dom.gameOverOverlay) dom.gameOverOverlay.classList.remove('visible');
      }
      peers.syncOverlayBodyClass();
    }

    function onGuestOverlaysReset() {
      if (dom.gameOverOverlay) dom.gameOverOverlay.classList.remove('visible');
      if (dom.startOverlay) dom.startOverlay.classList.remove('visible');
      peers.syncOverlayBodyClass();
    }

    function prefillJoinCode(code) {
      if (dom.joinRoomInput) dom.joinRoomInput.value = code;
    }

    function openOnlineLobby() {
      if (!dom.startOverlay || !dom.onlineLobbyView) return;
      state.gameType = 'online';
      state.mode = 'start';
      dom.startOverlay.classList.add('visible');
      if (dom.gameOverOverlay) dom.gameOverOverlay.classList.remove('visible');
      peers.showStartView(dom.onlineLobbyView);
      peers.updateHUD();
    }

    function closeOnlineLobby() {
      hideReconnectButton();
      callbacks.cleanupOnlineNetwork();
      state.gameType = 'duel';
      state.mode = 'start';
      peers.showStartView(dom.startMainView);
      if (dom.startOverlay) dom.startOverlay.classList.add('visible');
      peers.updateHUD();
    }

    function updateRematchUI() {
      if (!dom.playAgainBtn) return;
      const isOnlineOver = state.gameType === 'online' && state.online.connected && state.mode === 'gameover';
      if (!isOnlineOver) {
        dom.playAgainBtn.textContent = '↻ Chơi lại';
        dom.playAgainBtn.disabled = false;
        if (dom.rematchNoticeEl) dom.rematchNoticeEl.classList.add('hidden');
        return;
      }
      const localReady = Boolean(state.online.localRematchReady);
      const peerReady = Boolean(state.online.peerRematchReady);
      if (localReady && !peerReady) {
        dom.playAgainBtn.textContent = '⏳ Đang chờ đối thủ...';
        if (dom.rematchNoticeEl) {
          dom.rematchNoticeEl.textContent = '✅ Bạn đã sẵn sàng tái đấu! Đang chờ đối thủ xác nhận...';
          dom.rematchNoticeEl.classList.remove('hidden');
        }
      } else if (peerReady && !localReady) {
        dom.playAgainBtn.textContent = '🔥 Đồng ý tái đấu ngay!';
        if (dom.rematchNoticeEl) {
          dom.rematchNoticeEl.textContent = '🔥 Đối thủ muốn tái đấu! Bấm nút bên dưới để bắt đầu ngay!';
          dom.rematchNoticeEl.classList.remove('hidden');
        }
      } else {
        dom.playAgainBtn.textContent = '↻ Tái đấu Online';
        if (dom.rematchNoticeEl) dom.rematchNoticeEl.classList.add('hidden');
      }
    }

    function syncCustomizerUI() {
      const prof = state.playerProfile;
      if (dom.playerNameInput && document.activeElement !== dom.playerNameInput) {
        dom.playerNameInput.value = prof.name;
      }
      dom.jerseyBtns.forEach((b) => b.classList.toggle('active', b.dataset.jersey === prof.jersey));
      dom.headgearBtns.forEach((b) => b.classList.toggle('active', b.dataset.headgear === prof.headgear));
      dom.skinBtns.forEach((b) => b.classList.toggle('active', b.dataset.skin === prof.skin));
      dom.paddleBtns.forEach((b) => b.classList.toggle('active', b.dataset.paddle === prof.paddle));
      dom.courtThemeBtns.forEach((b) =>
        b.classList.toggle('active', b.dataset.theme === (state.courtTheme || 'pro_blue'))
      );
      const cStats = state.careerStats || { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
      const totalMatches = cStats.wins + cStats.losses;
      const winRate = totalMatches > 0 ? Math.round((cStats.wins / totalMatches) * 100) : 0;
      if (dom.careerWinsEl) dom.careerWinsEl.textContent = `${cStats.wins}/${totalMatches}`;
      if (dom.careerRateEl) dom.careerRateEl.textContent = `${winRate}%`;
      if (dom.careerBestStreakEl) dom.careerBestStreakEl.textContent = String(cStats.bestStreak || 0);
      if (dom.resetCareerBtn) {
        dom.resetCareerBtn.classList.toggle('hidden', totalMatches === 0);
      }
      peers.updateHUD();
      callbacks.renderPreviewCharacter();
    }

    function openCustomizer() {
      if (!dom.startMainView || !dom.customizerView) return;
      peers.showStartView(dom.customizerView);
      syncCustomizerUI();
    }

    function closeCustomizer() {
      if (!dom.startMainView || !dom.customizerView) return;
      if (state.online.returnToLobbyFromCustomizer && dom.onlineLobbyView) {
        state.online.returnToLobbyFromCustomizer = false;
        peers.showStartView(dom.onlineLobbyView);
      } else {
        peers.showStartView(dom.startMainView);
      }
      if (state.online.connected) {
        callbacks.sendNetMessage({ t: 'profile', profile: state.playerProfile });
      }
      peers.updateHUD();
    }

    function normalizeRoomInput(raw) {
      if (!raw) return '';
      let trimmed = String(raw).trim();
      try {
        if (trimmed.includes('%')) trimmed = decodeURIComponent(trimmed);
      } catch {
        // keep original string if malformed percent-encoding
      }
      const match = trimmed.match(/[?&#]room=([A-Za-z0-9_-]{3,16})/i);
      const extracted = match ? match[1] : trimmed;
      return extracted.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    }

    function bindLobbyListeners() {
      const submitJoinRoom = () => {
        hideReconnectButton();
        const cleanCode = normalizeRoomInput(dom.joinRoomInput ? dom.joinRoomInput.value : '');
        if (dom.joinRoomInput) {
          if (cleanCode) dom.joinRoomInput.value = cleanCode;
          if (typeof dom.joinRoomInput.blur === 'function') dom.joinRoomInput.blur();
        }
        callbacks.guestJoinRoom(cleanCode);
      };

      if (dom.createRoomBtn) dom.createRoomBtn.addEventListener('click', callbacks.hostCreateRoom);
      if (dom.joinRoomBtn) dom.joinRoomBtn.addEventListener('click', submitJoinRoom);
      if (dom.reconnectRoomBtn) {
        dom.reconnectRoomBtn.addEventListener('click', () => {
          const fallbackCode = normalizeRoomInput(
            dom.reconnectRoomBtn.dataset.room || (dom.joinRoomInput ? dom.joinRoomInput.value : '')
          );
          hideReconnectButton();
          if (callbacks.reconnectLastRoom && callbacks.reconnectLastRoom()) {
            return;
          }
          if (fallbackCode) callbacks.guestJoinRoom(fallbackCode);
        });
      }

      if (dom.joinRoomInput) {
        const extractRoomFromInput = () => {
          const val = dom.joinRoomInput.value || '';
          if (/[?&#]room=/i.test(val)) {
            const clean = normalizeRoomInput(val);
            if (clean) dom.joinRoomInput.value = clean;
          }
        };
        dom.joinRoomInput.addEventListener('input', extractRoomFromInput);
        dom.joinRoomInput.addEventListener('paste', () => {
          setTimeout(extractRoomFromInput, 0);
        });
        dom.joinRoomInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitJoinRoom();
          }
        });
      }

      const handleCopyRoomCode = () => {
        const code = state.online.roomCode;
        if (!code) return;
        copyTextToClipboard(code).then(
          () => {
            flashButtonCopied(dom.copyRoomCodeBtn, '✅ Đã copy!');
            setOnlineStatus(`📋 Đã copy mã phòng ${code}! Gửi cho bạn bè để vào đấu ngay.`, 'ok');
          },
          () => setOnlineStatus(`🔑 Mã phòng của bạn: ${code}`, 'ok')
        );
      };
      if (dom.copyRoomCodeBtn) dom.copyRoomCodeBtn.addEventListener('click', handleCopyRoomCode);
      if (dom.hostRoomCodeEl) dom.hostRoomCodeEl.addEventListener('click', handleCopyRoomCode);

      if (dom.copyInviteLinkBtn) {
        dom.copyInviteLinkBtn.addEventListener('click', () => {
          const code = state.online.roomCode;
          if (!code) return;
          const inviteUrl = buildInviteUrl(code);
          copyTextToClipboard(inviteUrl).then(
            () => {
              flashButtonCopied(dom.copyInviteLinkBtn, '✅ Đã copy!');
              setOnlineStatus(
                `🔗 Đã copy link mời phòng ${code}! Dán vào Zalo / Messenger để bạn bấm vào là chơi ngay.`,
                'ok'
              );
            },
            () => setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok')
          );
        });
      }
      if (dom.shareInviteLinkBtn) {
        dom.shareInviteLinkBtn.addEventListener('click', () => {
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
      if (dom.closeOnlineLobbyBtn) dom.closeOnlineLobbyBtn.addEventListener('click', closeOnlineLobby);
      if (dom.onlineCustomizerBtn) {
        dom.onlineCustomizerBtn.addEventListener('click', () => {
          state.online.returnToLobbyFromCustomizer = true;
          if (dom.onlineLobbyView) dom.onlineLobbyView.classList.add('hidden');
          openCustomizer();
        });
      }

      // Athlete Customizer listeners
      if (dom.openCustomizerBtn) dom.openCustomizerBtn.addEventListener('click', openCustomizer);
      if (dom.closeCustomizerBtn) dom.closeCustomizerBtn.addEventListener('click', closeCustomizer);
      if (dom.customizerStartBtn) {
        dom.customizerStartBtn.addEventListener('click', () => {
          if (isMobileViewport()) {
            peers.tryLockPortraitOrientation();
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

      if (dom.playerNameInput) {
        dom.playerNameInput.addEventListener('input', () => {
          const raw = dom.playerNameInput.value.slice(0, 16);
          state.playerProfile.name = raw.trim().length > 0 ? raw.trim() : 'Bạn';
          savePlayerProfile(state.playerProfile);
          peers.updateHUD();
          callbacks.renderPreviewCharacter();
        });
      }

      dom.jerseyBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.jersey;
          if (PROFILE_PRESETS.jersey[val]) {
            state.playerProfile.jersey = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      dom.headgearBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.headgear;
          if (PROFILE_PRESETS.headgear.includes(val)) {
            state.playerProfile.headgear = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      dom.skinBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.skin;
          if (PROFILE_PRESETS.skin[val]) {
            state.playerProfile.skin = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      dom.paddleBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.paddle;
          if (PROFILE_PRESETS.paddle[val]) {
            state.playerProfile.paddle = val;
            savePlayerProfile(state.playerProfile);
            syncCustomizerUI();
          }
        });
      });

      dom.courtThemeBtns.forEach((btn) => {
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

      if (dom.resetCareerBtn) {
        let resetConfirmUntil = 0;
        let resetConfirmTimer = null;
        dom.resetCareerBtn.addEventListener('click', () => {
          const nowMs = performance.now();
          if (nowMs <= resetConfirmUntil) {
            resetConfirmUntil = 0;
            if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
            state.careerStats = utils.resetCareerStats
              ? utils.resetCareerStats()
              : { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
            dom.resetCareerBtn.textContent = '↺ Đặt lại thành tích';
            dom.resetCareerBtn.classList.remove('confirming');
            syncCustomizerUI();
            return;
          }
          resetConfirmUntil = nowMs + 2500;
          dom.resetCareerBtn.textContent = '⚠️ Bấm lần nữa để xóa';
          dom.resetCareerBtn.classList.add('confirming');
          if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
          resetConfirmTimer = setTimeout(() => {
            resetConfirmUntil = 0;
            dom.resetCareerBtn.textContent = '↺ Đặt lại thành tích';
            dom.resetCareerBtn.classList.remove('confirming');
          }, 2600);
        });
      }
    }

    return {
      getHostDisplayName,
      getGuestDisplayName,
      setOnlineStatus,
      onHostRoomCreated,
      onHostRoomHidden,
      onMatchConnected,
      onGuestOverlaysReset,
      onGuestDisconnected,
      prefillJoinCode,
      openOnlineLobby,
      closeOnlineLobby,
      updateRematchUI,
      syncCustomizerUI,
      openCustomizer,
      closeCustomizer,
      bindLobbyListeners,
    };
  };
})();
