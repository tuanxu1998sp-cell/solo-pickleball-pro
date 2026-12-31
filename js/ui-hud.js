(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // UI HUD SUBMODULE
  // Manages score HUD, stamina bars, ping badge, popups/emotes & orientation
  // =========================================================================
  PB.createUIHud = function createUIHud({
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
      LOGICAL_W,
      LOGICAL_H,
      NET_Y,
      MAX_ALLOWED_BOUNCES,
      DASH_MIN_STAMINA,
      MAX_POPUPS,
      SKILLS,
    } = C;

    const { isMobileViewport } = utils;
    const { isDuelLike, isOnlineHost, isOnlineGuest, isMirroredView, viewY, getPerspective } =
      perspective;
    const {
      getStaminaTier,
      getHeightZone,
      getRecommendedCounterForPlayer,
      isSkillBlockedForServe,
    } = rules;

    const SKILL_IDS = Object.keys(SKILLS);

    const QUICK_EMOTES = {
      gg: { text: '👍 Hay quá!', color: '#7dd3fc' },
      fire: { text: '🔥 Đỉnh thật!', color: '#fb923c' },
      phew: { text: '😅 Hú hồn!', color: '#fde047' },
    };
    let lastEmoteSentMs = 0;

    function syncOrientationUI() {
      if (peers.syncJoystickViewport) peers.syncJoystickViewport();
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

    function syncToggleBtn(btn, isOn, onText, offText) {
      if (!btn) return;
      btn.textContent = isOn ? onText : offText;
      btn.classList.toggle('active', Boolean(isOn));
      btn.setAttribute('aria-pressed', String(Boolean(isOn)));
    }

    function updatePingBadge() {
      const { onlinePingBadge, onlinePingTextEl } = dom;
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

    function updateHUD() {
      const isDuel = isDuelLike();
      const isOnline = state.gameType === 'online';
      const mirrored = isMirroredView();
      const isMobile = isMobileViewport();
      const targetScore = state.winScore || C.WIN_SCORE || 11;

      if (dom.modeSubtitleEl) {
        if (isOnline) {
          const roleTag = state.online.role === 'guest' ? 'KHÁCH • MIRROR 180°' : 'CHỦ PHÒNG';
          const roomTag = state.online.roomCode ? ` #${state.online.roomCode}` : '';
          dom.modeSubtitleEl.textContent = `Online 2P (${roleTag}${roomTag}) • ${targetScore}đ • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`;
        } else {
          dom.modeSubtitleEl.textContent = isDuel
            ? `1v1 Đối Kháng • ${targetScore}đ • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`
            : 'Chế độ Đánh Tường (Wall Drill)';
        }
      }

      if (dom.modeToggleBtn) {
        dom.modeToggleBtn.textContent = isMobile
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

      if (dom.rulesToggleBtn) {
        dom.rulesToggleBtn.textContent = isMobile
          ? state.proRules
            ? '⚖️ Chuẩn'
            : '⚖️ Tự do'
          : state.proRules
            ? '⚖️ Luật Chuẩn: BẬT'
            : '⚖️ Luật Chuẩn: TẮT';
      }

      if (dom.restartTopBtn) dom.restartTopBtn.textContent = isMobile ? '↻' : '↻ Chơi lại';
      if (dom.menuTopBtn) dom.menuTopBtn.textContent = isMobile ? '🏠' : '🏠 Menu';

      const localName = (state.playerProfile.name || 'Bạn').trim() || 'Bạn';
      const oppName = isOnline
        ? mirrored
          ? peers.getHostDisplayName()
          : peers.getGuestDisplayName()
        : 'AI';

      if (dom.matchScoreLabelEl) {
        dom.matchScoreLabelEl.textContent = isMobile
          ? 'TỈ SỐ'
          : `TỈ SỐ (${localName.toUpperCase()} - ${oppName.toUpperCase()})`;
      }
      if (dom.playerStaminaWhoEl) {
        dom.playerStaminaWhoEl.textContent = `⚡ ${localName.toUpperCase()}`;
      }
      if (dom.aiStaminaWhoEl) {
        dom.aiStaminaWhoEl.textContent = isOnline
          ? `👤 ${oppName.toUpperCase()}`
          : '🤖 ĐỐI THỦ AI';
      }
      if (dom.customizerBtnNameEl) {
        dom.customizerBtnNameEl.textContent = localName;
      }
      if (dom.rallyLabelEl) dom.rallyLabelEl.textContent = isMobile ? 'RALLY' : 'RALLY / COMBO';
      if (dom.bouncesLabelEl) dom.bouncesLabelEl.textContent = isMobile ? 'NẢY' : 'LẦN NẢY';

      if (dom.rulesToggleBtn) {
        dom.rulesToggleBtn.classList.toggle('active', state.proRules);
        dom.rulesToggleBtn.setAttribute('aria-pressed', String(state.proRules));
        dom.rulesToggleBtn.classList.toggle('hidden', !isDuel);
      }

      if (dom.pauseBtn) {
        const canPause =
          state.gameType !== 'online' && (state.mode === 'playing' || state.mode === 'serve_ready');
        dom.pauseBtn.classList.toggle('hidden', !canPause);
        dom.pauseBtn.textContent = state.paused ? (isMobile ? '▶' : '▶ Tiếp tục') : '⏸';
        dom.pauseBtn.classList.toggle('active', state.paused);
      }

      updatePingBadge();

      if (dom.emoteWrapEl) {
        const showEmote = state.gameType === 'online' && state.online.connected && state.mode !== 'start';
        dom.emoteWrapEl.classList.toggle('hidden', !showEmote);
        if (!showEmote && dom.emoteMenuEl) dom.emoteMenuEl.classList.add('hidden');
      }

      syncToggleBtn(dom.autoChaseBtn, state.autoChase, '🧲 Tự di chuyển: BẬT', '🧲 Tự di chuyển: TẮT');
      syncToggleBtn(dom.guideAutoChaseBtn, state.autoChase, '🧲 Tự di chuyển: BẬT', '🧲 Tự di chuyển: TẮT');
      syncToggleBtn(dom.moveGuideBtn, state.showMovementGuide, '💡 Chỉ dẫn sân: BẬT', '💡 Chỉ dẫn sân: TẮT');
      syncToggleBtn(dom.hapticToggleBtn, state.hapticEnabled, '📳 Rung: BẬT', '📳 Rung: TẮT');
      syncToggleBtn(dom.gestureDashToggleBtn, state.autoGestureDash, '⚡ Trượt ẩn: BẬT', '⚡ Trượt ẩn: TẮT');
      if (dom.soundToggleBtn) {
        dom.soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
        dom.soundToggleBtn.setAttribute('aria-pressed', String(Boolean(sfx.enabled)));
      }

      if (dom.matchScoreCard) dom.matchScoreCard.classList.toggle('hidden', !isDuel);
      if (dom.difficultyBox) dom.difficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
      if (dom.menuDifficultyBox) dom.menuDifficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
      if (dom.menuWinScoreBox) dom.menuWinScoreBox.classList.toggle('hidden', !isDuel);
      if (dom.aiStaminaRowEl) dom.aiStaminaRowEl.classList.toggle('hidden', !isDuel);

      if (dom.pickDuelBtn) dom.pickDuelBtn.classList.toggle('active', state.gameType === 'duel');
      if (dom.pickOnlineBtn) dom.pickOnlineBtn.classList.toggle('active', state.gameType === 'online');
      if (dom.pickWallBtn) dom.pickWallBtn.classList.toggle('active', state.gameType === 'wall');

      // Always display YOUR score on the left and OPPONENT score on the right!
      if (dom.playerScoreValueEl) dom.playerScoreValueEl.textContent = String(mirrored ? state.aiScore : state.playerScore);
      if (dom.aiScoreValueEl) dom.aiScoreValueEl.textContent = String(mirrored ? state.playerScore : state.aiScore);
      if (dom.rallyValueEl) dom.rallyValueEl.textContent = String(state.rally);
      if (dom.statRallyCard) dom.statRallyCard.classList.toggle('rally-hot', state.rally >= 8);
      if (dom.highScoreValueEl) dom.highScoreValueEl.textContent = String(state.highScore);

      const b = state.ball.bounces;
      dom.bounceDotEls.forEach((dot, idx) => {
        dot.classList.remove('active-1', 'active-2', 'active-fail');
        if (b > MAX_ALLOWED_BOUNCES) {
          dot.classList.add('active-fail');
        } else if (idx < b) {
          dot.classList.add('active-1');
        }
      });

      if (dom.skillsPanelEl) {
        dom.skillsPanelEl.classList.toggle('show-mobile-dash', Boolean(state.showMobileDashButton));
      }

      peers.syncOverlayBodyClass();
      peers.positionFloatingJoystickIdle();
    }

    function updateStaminaAndLiveUI() {
      const { localChar: myChar, oppChar, incomingPhase } = getPerspective();
      const pStam = Math.round(myChar.stamina);
      const aiStam = Math.round(oppChar.stamina);
      const pTier = getStaminaTier(myChar.stamina);
      const aiTier = getStaminaTier(oppChar.stamina);

      if (pStam !== uiCache.pStam) {
        uiCache.pStam = pStam;
        if (dom.playerStaminaNumEl) dom.playerStaminaNumEl.textContent = `${pStam}%`;
        if (dom.playerStaminaFillEl) {
          dom.playerStaminaFillEl.style.transform = `scaleX(${(pStam / 100).toFixed(2)})`;
        }
      }
      if (pTier !== uiCache.pTier) {
        uiCache.pTier = pTier;
        if (dom.playerStaminaFillEl) {
          dom.playerStaminaFillEl.classList.toggle('low', pTier === 'low');
          dom.playerStaminaFillEl.classList.toggle('exhausted', pTier === 'exhausted');
        }
        if (dom.playerStaminaStatusEl) {
          dom.playerStaminaStatusEl.classList.remove('low', 'exhausted');
          if (pTier === 'exhausted') {
            dom.playerStaminaStatusEl.textContent = 'Kiệt sức! 50% tốc độ • Dễ hỏng skill';
            dom.playerStaminaStatusEl.classList.add('exhausted');
          } else if (pTier === 'low') {
            dom.playerStaminaStatusEl.textContent = 'Đuối sức • 76% tốc độ • Dùng Q hồi nhịp';
            dom.playerStaminaStatusEl.classList.add('low');
          } else {
            dom.playerStaminaStatusEl.textContent = 'Sung sức • 100% tốc độ';
          }
        }
      }

      if (aiStam !== uiCache.aiStam) {
        uiCache.aiStam = aiStam;
        if (dom.aiStaminaNumEl) dom.aiStaminaNumEl.textContent = `${aiStam}%`;
        if (dom.aiStaminaFillEl) {
          dom.aiStaminaFillEl.style.transform = `scaleX(${(aiStam / 100).toFixed(2)})`;
        }
      }
      if (aiTier !== uiCache.aiTier) {
        uiCache.aiTier = aiTier;
        if (dom.aiStaminaFillEl) {
          dom.aiStaminaFillEl.classList.toggle('low', aiTier === 'low');
          dom.aiStaminaFillEl.classList.toggle('exhausted', aiTier === 'exhausted');
        }
      }

      const b = state.ball;
      const zone = getHeightZone(b.z);
      b.heightZone = zone;
      if (zone !== uiCache.zone) {
        uiCache.zone = zone;
        if (dom.heightZoneBadgeEl) {
          dom.heightZoneBadgeEl.classList.remove('zone-high', 'zone-low');
          if (zone === 'high') {
            dom.heightZoneBadgeEl.textContent = 'CAO • SMASH!';
            dom.heightZoneBadgeEl.classList.add('zone-high');
          } else if (zone === 'low') {
            dom.heightZoneBadgeEl.textContent = 'THẤP • DINK/SLICE';
            dom.heightZoneBadgeEl.classList.add('zone-low');
          } else {
            dom.heightZoneBadgeEl.textContent = 'TRUNG • DRIVE';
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

      if (dom.dashBtn || dom.mobileDashBtn) {
        const isDashing = (myChar.dashTimer || 0) > 0;
        const isDashCd = (myChar.dashCooldown || 0) > 0 || myChar.stamina < DASH_MIN_STAMINA;
        if (isDashing !== uiCache.dashDashing) {
          uiCache.dashDashing = isDashing;
          if (dom.dashBtn) dom.dashBtn.classList.toggle('dashing', isDashing);
          if (dom.mobileDashBtn) dom.mobileDashBtn.classList.toggle('dashing', isDashing);
        }
        if (isDashCd !== uiCache.dashCooldown) {
          uiCache.dashCooldown = isDashCd;
          if (dom.dashBtn) dom.dashBtn.classList.toggle('cooldown', isDashCd);
          if (dom.mobileDashBtn) dom.mobileDashBtn.classList.toggle('cooldown', isDashCd);
        }
      }

      for (let i = 0; i < SKILL_IDS.length; i++) {
        const id = SKILL_IDS[i];
        const btn = dom.skillButtons[id];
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

    function bindHudListeners() {
      const toggleAutoChase = () => {
        sfx.ensureContext();
        state.autoChase = !state.autoChase;
        if (utils.savePrefs) utils.savePrefs({ autoChase: state.autoChase });
        if (isOnlineGuest()) callbacks.sendGuestInput(true);
        updateHUD();
      };
      if (dom.autoChaseBtn) dom.autoChaseBtn.addEventListener('click', toggleAutoChase);
      if (dom.guideAutoChaseBtn) dom.guideAutoChaseBtn.addEventListener('click', toggleAutoChase);
      if (dom.moveGuideBtn) {
        dom.moveGuideBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.showMovementGuide = !state.showMovementGuide;
          if (utils.savePrefs) utils.savePrefs({ showMovementGuide: state.showMovementGuide });
          updateHUD();
        });
      }
      if (dom.hapticToggleBtn) {
        dom.hapticToggleBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.hapticEnabled = !state.hapticEnabled;
          if (utils.savePrefs) utils.savePrefs({ hapticEnabled: state.hapticEnabled });
          if (state.hapticEnabled && utils.triggerHaptic) utils.triggerHaptic(14);
          updateHUD();
        });
      }
      if (dom.gestureDashToggleBtn) {
        dom.gestureDashToggleBtn.addEventListener('click', () => {
          sfx.ensureContext();
          state.autoGestureDash = !state.autoGestureDash;
          if (utils.savePrefs) utils.savePrefs({ autoGestureDash: state.autoGestureDash });
          updateHUD();
        });
      }

      if (dom.pickDuelBtn) dom.pickDuelBtn.addEventListener('click', () => peers.setGameType('duel'));
      if (dom.pickOnlineBtn) dom.pickOnlineBtn.addEventListener('click', () => peers.setGameType('online'));
      if (dom.pickWallBtn) dom.pickWallBtn.addEventListener('click', () => peers.setGameType('wall'));
      if (dom.modeToggleBtn) {
        dom.modeToggleBtn.addEventListener('click', () => {
          if (state.gameType === 'duel') {
            peers.setGameType('online');
          } else if (state.gameType === 'online') {
            peers.setGameType('wall');
          } else {
            peers.setGameType('duel');
          }
        });
      }

      if (dom.rulesToggleBtn) {
        dom.rulesToggleBtn.addEventListener('click', () => {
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

      if (dom.pauseBtn) dom.pauseBtn.addEventListener('click', callbacks.togglePause);
      if (dom.menuTopBtn) {
        let menuExitConfirmUntilMs = 0;
        dom.menuTopBtn.addEventListener('click', () => {
          if (
            state.gameType === 'online' &&
            state.online.connected &&
            (state.mode === 'playing' || state.mode === 'serve_ready' || state.mode === 'point_pause')
          ) {
            const nowMs = performance.now();
            if (nowMs > menuExitConfirmUntilMs) {
              menuExitConfirmUntilMs = nowMs + 2500;
              const { localChar } = getPerspective();
              spawnPopup(
                localChar.x,
                localChar.y - 56,
                '⚠️ Chạm 🏠 Menu lần nữa trong 2.5s để rời phòng!',
                '#fbbf24',
                0.96,
                { bouncy: true, localOnly: true }
              );
              return;
            }
          }
          menuExitConfirmUntilMs = 0;
          callbacks.returnToMenu();
        });
      }
      if (dom.restartTopBtn) dom.restartTopBtn.addEventListener('click', peers.restartMatchOrRematch);

      if (dom.emoteToggleBtn && dom.emoteMenuEl) {
        dom.emoteToggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.ensureContext();
          dom.emoteMenuEl.classList.toggle('hidden');
        });
        dom.emoteButtons.forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.emote;
            dom.emoteMenuEl.classList.add('hidden');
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
          if (
            !dom.emoteMenuEl.classList.contains('hidden') &&
            dom.emoteWrapEl &&
            !dom.emoteWrapEl.contains(e.target)
          ) {
            dom.emoteMenuEl.classList.add('hidden');
          }
        });
      }

      if (dom.soundToggleBtn) {
        dom.soundToggleBtn.addEventListener('click', () => {
          const nextEnabled = !sfx.enabled;
          if (sfx.setEnabled) sfx.setEnabled(nextEnabled);
          else sfx.enabled = nextEnabled;
          if (utils.savePrefs) utils.savePrefs({ soundEnabled: sfx.enabled });
          if (sfx.enabled) {
            sfx.ensureContext();
          }
          dom.soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
          dom.soundToggleBtn.setAttribute('aria-pressed', String(sfx.enabled));
        });
      }
    }

    return {
      syncOrientationUI,
      tryLockPortraitOrientation,
      updateHUD,
      updatePingBadge,
      updateStaminaAndLiveUI,
      spawnPopup,
      spawnTrollPopup,
      showEmotePopup,
      bindHudListeners,
    };
  };
})();
