(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // COURT, GUIDES, VFX & SCENE RENDERER FACTORY
  // Pure read-only canvas rendering — never mutates gameplay state!
  // =========================================================================
  PB.createRenderer = function createRenderer({
    ctx,
    state,
    C,
    courtCache,
    perspective,
    rules,
    physics,
    entities,
    getCurrentDpr,
    callbacks,
  }) {
    const {
      LOGICAL_W,
      LOGICAL_H,
      CENTER_X,
      COURT_W,
      COURT_LEFT,
      COURT_RIGHT,
      COURT_TOP,
      COURT_BOTTOM,
      COURT_H,
      NET_Y,
      NVZ_DEPTH,
      TOP_NVZ_Y,
      BOT_NVZ_Y,
      WALL_TOP,
      WALL_HEIGHT,
      WALL_BOTTOM,
      WALL_NVZ_Y,
      HEIGHT_SMASH_Z,
      HEIGHT_LOW_Z,
      DASH_MIN_STAMINA,
      PROFILE_PRESETS,
      SKILLS,
    } = C;

    const { isDuelLike, isMirroredView, viewX, viewY, getPerspective } = perspective;
    const { getHeightZone, isLandingOutOfBounds } = rules;
    const { predictBallLanding, getOptimalInterceptSpot } = physics;
    const { drawAthleteCharacter, getProfileRenderOptions, drawPlayer, drawBallAndShadow } = entities;

    function drawDuelCourt() {
      // 1 single GPU blit for static apron, blue court, Kitchen fill & white lines!
      ctx.drawImage(courtCache.getDuelCanvas(getCurrentDpr()), 0, 0, LOGICAL_W, LOGICAL_H);

      // Diagonal Serve Target Highlight (180° mirrored automatically for Online Guest!)
      const { mirrored, localChar, incomingPhase } = getPerspective();
      if (state.mode === 'serve_ready') {
        const pulse = 0.2 + Math.sin(state.time * 6) * 0.08;
        const myTurnToServe = mirrored ? state.server === 'ai' : state.server === 'player';
        const box = state.serveTargetBox;
        const tMinX = Math.min(viewX(box.minX), viewX(box.maxX));
        const tMaxX = Math.max(viewX(box.minX), viewX(box.maxX));
        const tMinY = Math.min(viewY(box.minY), viewY(box.maxY));
        const tMaxY = Math.max(viewY(box.minY), viewY(box.maxY));
        const tW = tMaxX - tMinX;
        const tH = tMaxY - tMinY;

        ctx.fillStyle = `rgba(216, 248, 61, ${pulse})`;
        ctx.fillRect(tMinX + 3, tMinY + 3, tW - 6, tH - 6);

        ctx.save();
        ctx.strokeStyle = '#e5ff5c';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(tMinX + 5, tMinY + 5, tW - 10, tH - 10);
        ctx.fillStyle = '#e5ff5c';
        ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        const targetLabelY = tMaxY <= NET_Y ? tMaxY - 30 : tMinY + 30;
        ctx.fillText('Ô GIAO BÓNG ĐÍCH', (tMinX + tMaxX) / 2, targetLabelY);
        ctx.restore();

        if (myTurnToServe) {
          const myScore = mirrored ? state.aiScore : state.playerScore;
          const ownRight = myScore % 2 === 0;
          const ownLeft = ownRight ? CENTER_X : COURT_LEFT;

          ctx.save();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(ownLeft + 3, BOT_NVZ_Y + 3, COURT_W / 2 - 6, COURT_BOTTOM - BOT_NVZ_Y - 6);

          if (state.proRules) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(ownLeft, COURT_BOTTOM);
            ctx.lineTo(ownLeft + COURT_W / 2, COURT_BOTTOM);
            ctx.stroke();

            const parityLabel = ownRight
              ? `ĐIỂM CHẴN (${myScore}) → Ô PHẢI`
              : `ĐIỂM LẺ (${myScore}) → Ô TRÁI`;
            ctx.fillStyle = '#bae6fd';
            ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(parityLabel, ownLeft + COURT_W / 4, COURT_BOTTOM - 22);
          }

          ctx.fillStyle = '#e5ff5c';
          ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            state.proRules
              ? 'GIAO DƯỚI TAY: ĐÈ GIỮ SPACE / W / R / F ĐỂ NẠP LỰC!'
              : 'ĐÈ GIỮ SPACE hoặc Q W E R F ĐỂ NẠP LỰC GIAO BÓNG!',
            CENTER_X,
            BOT_NVZ_Y + 86
          );
          ctx.restore();
        } else {
          const oppName = mirrored ? callbacks.getHostDisplayName() : callbacks.getGuestDisplayName();
          ctx.save();
          ctx.fillStyle = '#bae6fd';
          ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            `⏳ ĐANG CHỜ ${oppName.toUpperCase()} GIAO BÓNG...`,
            CENTER_X,
            BOT_NVZ_Y + 86
          );
          ctx.restore();
        }
      }

      // Kitchen foot-fault proactive warning (always checked for the LOCAL player at the bottom!)
      const localInKitchen = mirrored
        ? localChar.y + 10 > TOP_NVZ_Y
        : localChar.y - 10 < BOT_NVZ_Y;
      const inKitchenWarning =
        state.proRules &&
        state.mode === 'playing' &&
        state.ball.phase === incomingPhase &&
        state.ball.bounces === 0 &&
        localInKitchen;

      if (inKitchenWarning || state.kitchenFaultFlash > 0) {
        const alpha = state.kitchenFaultFlash > 0 ? state.kitchenFaultFlash * 0.45 : 0.22;
        ctx.fillStyle = `rgba(248, 113, 113, ${alpha})`;
        ctx.fillRect(COURT_LEFT, NET_Y, COURT_W, NVZ_DEPTH);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(COURT_LEFT, TOP_NVZ_Y, COURT_W, NVZ_DEPTH * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.038)';
      ctx.lineWidth = 7;
      for (let x = COURT_LEFT - 260; x < COURT_RIGHT + 260; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, TOP_NVZ_Y);
        ctx.lineTo(x + NVZ_DEPTH * 2, BOT_NVZ_Y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
      ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KITCHEN (NVZ)', CENTER_X, TOP_NVZ_Y + NVZ_DEPTH * 0.5);

      if (inKitchenWarning) {
        ctx.fillStyle = '#fecaca';
        ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('⚠️ CHÂN TRONG KITCHEN • CHỜ BÓNG NẢY!', CENTER_X, NET_Y + NVZ_DEPTH * 0.5);
      } else {
        ctx.fillText('KITCHEN (NVZ)', CENTER_X, NET_Y + NVZ_DEPTH * 0.5);
      }

      if (
        state.proRules &&
        state.mode === 'playing' &&
        state.rallyShots < 2 &&
        state.ball.phase === incomingPhase &&
        state.ball.bounces === 0
      ) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.font = '800 11.5px "Segoe UI", system-ui, sans-serif';
        const dbText =
          state.rallyShots === 0
            ? 'LUẬT NẢY 2 LẦN (1/2) • CHỜ BÓNG GIAO NẢY 1 LẦN!'
            : 'LUẬT NẢY 2 LẦN (2/2) • CHỜ BÓNG TRẢ NẢY 1 LẦN!';
        ctx.fillText(dbText, CENTER_X, BOT_NVZ_Y + 26);
      }
      ctx.restore();

      // Standard Court Lines: already baked into courtCache; only redraw on top when a semi-transparent overlay covers the court
      const hasCourtOverlay =
        state.mode === 'serve_ready' || inKitchenWarning || state.kitchenFaultFlash > 0;
      if (hasCourtOverlay) {
        ctx.save();
        ctx.strokeStyle = '#f4f8fc';
        ctx.lineWidth = 4;
        ctx.lineCap = 'square';
        ctx.strokeRect(COURT_LEFT, COURT_TOP, COURT_W, COURT_H);
        ctx.beginPath();
        ctx.moveTo(COURT_LEFT, TOP_NVZ_Y);
        ctx.lineTo(COURT_RIGHT, TOP_NVZ_Y);
        ctx.moveTo(COURT_LEFT, BOT_NVZ_Y);
        ctx.lineTo(COURT_RIGHT, BOT_NVZ_Y);
        ctx.moveTo(CENTER_X, COURT_TOP);
        ctx.lineTo(CENTER_X, TOP_NVZ_Y);
        ctx.moveTo(CENTER_X, BOT_NVZ_Y);
        ctx.lineTo(CENTER_X, COURT_BOTTOM);
        ctx.stroke();
        ctx.restore();
      }

      // Center Net
      ctx.save();
      const netOffset = state.netShake > 0 ? Math.sin(state.time * 65) * state.netShake * 4.5 : 0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(COURT_LEFT - 14, NET_Y + 3, COURT_W + 28, 12);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(COURT_LEFT - 14, NET_Y - 5 + netOffset, COURT_W + 28, 10);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      for (let nx = COURT_LEFT - 10; nx <= COURT_RIGHT + 10; nx += 10) {
        ctx.beginPath();
        ctx.moveTo(nx, NET_Y - 5 + netOffset);
        ctx.lineTo(nx, NET_Y + 5 + netOffset);
        ctx.stroke();
      }

      ctx.fillStyle = state.netCordFlash.alpha > 0.2 ? '#fde047' : '#ffffff';
      ctx.fillRect(COURT_LEFT - 14, NET_Y - 2.5 + netOffset, COURT_W + 28, 4.5);

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(COURT_LEFT - 16, NET_Y, 6.5, 0, Math.PI * 2);
      ctx.arc(COURT_RIGHT + 16, NET_Y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawWallCourt() {
      ctx.drawImage(courtCache.getWallCanvas(getCurrentDpr()), 0, 0, LOGICAL_W, LOGICAL_H);

      if (state.wallFlash.alpha > 0) {
        const fx = state.wallFlash.x;
        ctx.save();
        ctx.globalAlpha = state.wallFlash.alpha * 0.85;
        const g = ctx.createRadialGradient(fx, WALL_BOTTOM, 4, fx, WALL_BOTTOM, 95);
        g.addColorStop(0, state.wallFlash.color || '#e5ff5c');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(fx - 100, WALL_TOP, 200, WALL_HEIGHT + 40);
        ctx.restore();
      }
    }

    function drawSmartTargetFlash() {
      if (!isDuelLike()) return;
      const t = state.lastSmartTarget;
      if (t.alpha <= 0.02) return;

      const tx = viewX(t.x);
      const ty = viewY(t.y);
      ctx.save();
      ctx.globalAlpha = t.alpha * 0.65;
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(tx, ty, 10 + (1 - t.alpha) * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const guideTextWidthCache = Object.create(null);
    let guideTextWidthCacheCount = 0;

    function drawGuidePill(x, y, text, borderColor = 'rgba(229, 255, 92, 0.65)', textColor = '#f8fafc') {
      ctx.save();
      ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let textW = guideTextWidthCache[text];
      if (textW === undefined) {
        if (guideTextWidthCacheCount >= 64) {
          for (const k of Object.keys(guideTextWidthCache)) delete guideTextWidthCache[k];
          guideTextWidthCacheCount = 0;
        }
        textW = ctx.measureText(text).width;
        guideTextWidthCache[text] = textW;
        guideTextWidthCacheCount += 1;
      }
      const w = Math.min(LOGICAL_W - 24, textW + 20);
      const h = 22;
      const cx = Math.max(w / 2 + 10, Math.min(LOGICAL_W - w / 2 - 10, x));
      const cy = Math.max(h / 2 + 8, Math.min(LOGICAL_H - h / 2 - 6, y));

      ctx.fillStyle = 'rgba(9, 17, 28, 0.84)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.fillText(text, cx, cy + 0.5);
      ctx.restore();
    }

    function drawMovementGuide() {
      if (!state.showMovementGuide) return;
      if (state.mode !== 'playing' && state.mode !== 'serve_ready') return;

      const { mirrored, localChar: myChar, incomingPhase } = getPerspective();
      const px = viewX(myChar.x);
      const py = viewY(myChar.y);
      const b = state.ball;
      const isDuel = isDuelLike();

      if (state.mode === 'serve_ready') {
        const myTurnToServe = mirrored ? state.server === 'ai' : state.server === 'player';
        if (myTurnToServe && isDuel) {
          const minX = state.serveSide > 0 ? CENTER_X + 16 : COURT_LEFT + 16;
          const maxX = state.serveSide > 0 ? COURT_RIGHT - 16 : CENTER_X - 16;
          const vLeft = Math.min(viewX(minX), viewX(maxX));
          const vRight = Math.max(viewX(minX), viewX(maxX));
          const railY = COURT_BOTTOM + 14;
          const pulse = 0.55 + Math.sin(state.time * 6) * 0.25;

          ctx.save();
          ctx.strokeStyle = `rgba(229, 255, 92, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(vLeft, railY);
          ctx.lineTo(vRight, railY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = `rgba(229, 255, 92, ${pulse + 0.15})`;
          ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('◀', px - 42, py);
          ctx.fillText('▶', px + 42, py);
          ctx.restore();

          drawGuidePill(
            CENTER_X,
            COURT_BOTTOM - 22,
            '◀ ▶ Di chuyển chọn góc giao  •  Giữ SPACE (hoặc W / R / F) để giao bóng',
            'rgba(229, 255, 92, 0.72)',
            '#f7ffad'
          );
        } else if (isDuel) {
          drawGuidePill(
            CENTER_X,
            COURT_BOTTOM - 22,
            '⏳ Đối thủ đang giao bóng — Sẵn sàng đón bóng sau khi nảy 1 lần!',
            'rgba(56, 189, 248, 0.6)',
            '#bae6fd'
          );
        }
        return;
      }

      const isIncoming = b.phase === incomingPhase;
      const mustWaitBounce = isDuel && state.proRules && state.rallyShots < 2 && b.bounces === 0;
      const inKitchenBeforeBounce =
        isDuel && state.proRules && isIncoming && b.bounces === 0 && py - 10 < BOT_NVZ_Y;

      if (inKitchenBeforeBounce) {
        const warnPulse = 0.5 + 0.5 * Math.sin(state.time * 18);
        ctx.save();
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 + warnPulse * 0.45})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(COURT_LEFT, BOT_NVZ_Y);
        ctx.lineTo(COURT_RIGHT, BOT_NVZ_Y);
        ctx.stroke();
        ctx.restore();

        drawGuidePill(
          px,
          py + 46,
          '⚠️ TRONG VÙNG BẾP — LÙI RA HOẶC CHỜ BÓNG NẢY!',
          'rgba(248, 113, 113, 0.85)',
          '#fecaca'
        );
      }

      if (isIncoming) {
        const spot = getOptimalInterceptSpot(myChar, mirrored);
        const sx = viewX(spot.x);
        const sy = viewY(spot.y);
        const isClearlyOut = isLandingOutOfBounds(spot.landing, { isTopSide: mirrored, margin: 20 });

        if (isClearlyOut) {
          drawGuidePill(
            px,
            Math.min(LOGICAL_H - 22, py + 46),
            '🚫 BÓNG BAY OUT — ĐỨNG YÊN BỎ QUA!',
            'rgba(248, 113, 113, 0.88)',
            '#fecaca'
          );
          return;
        }

        const dx = sx - px;
        const dy = sy - py;
        const dist = Math.hypot(dx, dy);

        if (b.inStrikeRange) {
          if (mustWaitBounce) {
            drawGuidePill(
              px,
              py + 46,
              '⏳ LUẬT 2 NẢY — CHỜ BÓNG NẢY 1 LẦN RỒI ĐÁNH!',
              'rgba(251, 191, 36, 0.8)',
              '#fde68a'
            );
          } else if (!inKitchenBeforeBounce) {
            const rec = state.recommendedCounter;
            const recSkill = rec && rec.skill !== 'drive' ? SKILLS[rec.skill] : null;
            const strikeText = recSkill
              ? `✓ TẦM ĐÁNH — BẤM ${recSkill.keyLabel.toUpperCase()} (${recSkill.label})!`
              : '✓ ĐÚNG TẦM ĐÁNH — BẤM SKILL!';
            drawGuidePill(
              px,
              py + 46,
              strikeText,
              recSkill ? recSkill.color : 'rgba(74, 222, 128, 0.82)',
              recSkill ? recSkill.color : '#86efac'
            );
          }
        } else if (dist > 28) {
          const isDinkShot = b.shotType === 'dink';
          const isHighBall = b.shotType === 'lob' || b.z >= HEIGHT_SMASH_Z;
          const guideColor = isDinkShot ? '#38bdf8' : isHighBall ? '#fb923c' : '#e5ff5c';
          const ang = Math.atan2(dy, dx);

          ctx.save();
          ctx.strokeStyle = guideColor;
          ctx.globalAlpha = 0.56;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([7, 6]);
          ctx.lineDashOffset = -state.time * 52;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(ang) * 32, py + Math.sin(ang) * 32);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.setLineDash([]);

          const arrowDist = 38;
          const ax = px + Math.cos(ang) * arrowDist;
          const ay = py + Math.sin(ang) * arrowDist;
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = guideColor;
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-5, -6.5);
          ctx.lineTo(-2.5, 0);
          ctx.lineTo(-5, 6.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          const pulseR = 13 + Math.sin(state.time * 10) * 2.5;
          ctx.save();
          ctx.strokeStyle = guideColor;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          const canDashHint =
            dist > 142 &&
            myChar.stamina >= DASH_MIN_STAMINA &&
            (myChar.dashCooldown || 0) <= 0;
          const moveLabel = canDashHint
            ? '⚡ BẤM SHIFT / LƯỚT ĐỂ CỨU!'
            : isDinkShot
              ? '▲ LAO LÊN ĐÓN BỎ NHỎ!'
              : mustWaitBounce
                ? '⏳ ĐÓN SAU KHI BÓNG NẢY'
                : 'CHẠY TỚI ĐÂY';
          drawGuidePill(sx, sy + 24, moveLabel, guideColor, guideColor);
        }
      } else {
        const readyY = isDuel ? BOT_NVZ_Y + 86 : WALL_NVZ_Y + 186;
        const distHome = Math.hypot(px - CENTER_X, py - readyY);
        if (distHome > 118 && !state.autoChase) {
          const ang = Math.atan2(readyY - py, CENTER_X - px);
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 6]);
          ctx.lineDashOffset = -state.time * 28;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(ang) * 32, py + Math.sin(ang) * 32);
          ctx.lineTo(CENTER_X, readyY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(CENTER_X, readyY, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(203, 213, 225, 0.6)';
          ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('VỀ GIỮA SÂN', CENTER_X, readyY + 19);
          ctx.restore();
        }
      }
    }

    function drawLandingIndicator() {
      if (state.mode !== 'playing') return;
      const b = state.ball;
      const { incomingPhase } = getPerspective();
      if (b.phase !== incomingPhase || b.z < 10) return;

      const landing = predictBallLanding(b);
      if (!landing) return;
      const lx = viewX(landing.x);
      const ly = viewY(landing.y);
      if (lx < 10 || lx > LOGICAL_W - 10 || ly < 20 || ly > LOGICAL_H - 10) return;

      const isDuel = isDuelLike();
      const isOut =
        isDuel &&
        b.bounces === 0 &&
        (lx < COURT_LEFT - 14 || lx > COURT_RIGHT + 14 || ly > COURT_BOTTOM + 14);

      const progress = Math.max(0.25, Math.min(1, landing.t / 1.1));
      const ringR = 11 + progress * 16;

      ctx.save();
      ctx.strokeStyle = isOut ? 'rgba(248, 113, 113, 0.72)' : 'rgba(229, 255, 92, 0.58)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(lx, ly, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isOut ? 'rgba(248, 113, 113, 0.75)' : 'rgba(229, 255, 92, 0.65)';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();

      if (isOut) {
        ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('OUT?', lx, ly - ringR - 5);
      }
      ctx.restore();
    }

    function drawAltitudeGauge() {
      if (state.mode !== 'playing' && state.mode !== 'serve_ready') return;

      const gx = LOGICAL_W - 24;
      const gyTop = 515;
      const gyHeight = 220;
      const gyBot = gyTop + gyHeight;
      const maxZ = 180;

      const zClamped = Math.max(0, Math.min(maxZ, state.ball.z));
      const smashSplitY = gyBot - (HEIGHT_SMASH_Z / maxZ) * gyHeight;
      const lowSplitY = gyBot - (HEIGHT_LOW_Z / maxZ) * gyHeight;
      const markerY = gyBot - (zClamped / maxZ) * gyHeight;

      ctx.save();
      ctx.fillStyle = 'rgba(9, 17, 28, 0.72)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(gx - 12, gyTop - 22, 24, gyHeight + 34, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.fillRect(gx - 4, gyTop, 8, smashSplitY - gyTop);
      ctx.fillStyle = 'rgba(216, 248, 61, 0.45)';
      ctx.fillRect(gx - 4, smashSplitY, 8, lowSplitY - smashSplitY);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.fillRect(gx - 4, lowSplitY, 8, gyBot - lowSplitY);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx - 7, smashSplitY);
      ctx.lineTo(gx + 7, smashSplitY);
      ctx.moveTo(gx - 7, lowSplitY);
      ctx.lineTo(gx + 7, lowSplitY);
      ctx.stroke();

      ctx.fillStyle = '#e2edf8';
      ctx.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAO', gx, gyTop - 9);
      ctx.fillStyle = '#9eb2c9';
      ctx.fillText('ĐẤT', gx, gyBot + 9);

      const zone = getHeightZone(state.ball.z);
      const dotColor = zone === 'high' ? '#fb923c' : zone === 'low' ? '#38bdf8' : '#e5ff5c';
      ctx.fillStyle = dotColor;
      ctx.strokeStyle = '#09111c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, markerY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawRipples() {
      for (const r of state.ripples) {
        if (r.delay > 0 || r.kind === 'slash') continue;
        const rx = viewX(r.x);
        const ry = viewY(r.y);
        const alpha = Math.max(0, r.alpha);
        if (alpha <= 0.01) continue;

        ctx.save();
        if (r.kind === 'scorch') {
          const scorchGrad = ctx.createRadialGradient(rx, ry, 2, rx, ry, r.radius * 1.18);
          scorchGrad.addColorStop(0, `rgba(15, 10, 8, ${0.72 * alpha})`);
          scorchGrad.addColorStop(0.55, `rgba(38, 18, 12, ${0.46 * alpha})`);
          scorchGrad.addColorStop(1, 'rgba(38, 18, 12, 0)');
          ctx.fillStyle = scorchGrad;
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius * 1.18, 0, Math.PI * 2);
          ctx.fill();

          const heatAlpha = Math.max(0, (alpha - 0.18) / 0.72);
          if (heatAlpha > 0.02) {
            ctx.globalAlpha = heatAlpha * 0.85;
            ctx.strokeStyle = r.color || '#fb923c';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(rx, ry, r.radius * 0.56, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = r.secondaryColor || '#ef4444';
            ctx.lineWidth = 1.6;
            for (let k = 0; k < 6; k++) {
              const a = k * 1.047 + 0.35;
              ctx.beginPath();
              ctx.moveTo(rx + Math.cos(a) * 4, ry + Math.sin(a) * 4);
              ctx.lineTo(
                rx + Math.cos(a + 0.12) * r.radius * 0.62,
                ry + Math.sin(a + 0.12) * r.radius * 0.62
              );
              ctx.lineTo(
                rx + Math.cos(a - 0.08) * r.radius * 0.96,
                ry + Math.sin(a - 0.08) * r.radius * 0.96
              );
              ctx.stroke();
            }
          }
        } else if (r.kind === 'water') {
          ctx.globalAlpha = alpha * 0.12;
          ctx.fillStyle = r.color || '#38bdf8';
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha * 0.9;
          ctx.strokeStyle = r.color || '#38bdf8';
          ctx.lineWidth = r.lineWidth || 2.1;
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = alpha * 0.6;
          ctx.strokeStyle = r.secondaryColor || '#bae6fd';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(rx, ry, Math.max(2, r.radius * 0.72), 0, Math.PI * 2);
          ctx.stroke();
        } else if (r.kind === 'shockwave') {
          ctx.globalAlpha = alpha * 0.14;
          ctx.fillStyle = r.color || '#fb923c';
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha * 0.95;
          ctx.strokeStyle = r.secondaryColor || '#ef4444';
          ctx.lineWidth = (r.lineWidth || 4.0) * (0.45 + 0.55 * alpha);
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = alpha * 0.88;
          ctx.strokeStyle = r.color || '#fb923c';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(rx, ry, Math.max(3, r.radius * 0.85), 0, Math.PI * 2);
          ctx.stroke();
        } else if (r.kind === 'counter_aura') {
          ctx.globalAlpha = alpha * 0.18;
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = r.color || '#fde047';
          ctx.lineWidth = (r.lineWidth || 4.8) * (0.5 + 0.5 * alpha);
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(rx, ry, Math.max(4, r.radius * 0.84), 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = r.secondaryColor || '#f59e0b';
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4 + state.time * 2.5;
            ctx.beginPath();
            ctx.moveTo(rx + Math.cos(a) * (r.radius * 0.88), ry + Math.sin(a) * (r.radius * 0.88));
            ctx.lineTo(
              rx + Math.cos(a) * (r.radius + 11 * alpha),
              ry + Math.sin(a) * (r.radius + 11 * alpha)
            );
            ctx.stroke();
          }
        } else {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = r.lineWidth || 2.6;
          ctx.beginPath();
          ctx.arc(rx, ry, r.radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (r.label) {
          ctx.globalAlpha = Math.min(1, alpha * 1.15);
          ctx.fillStyle = r.color;
          ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, rx, ry - r.radius * 0.55 - 8);
        }
        ctx.restore();
      }
    }

    function drawForegroundEffects() {
      const mirrored = isMirroredView();

      for (const r of state.ripples) {
        if (r.delay > 0 || r.kind !== 'slash') continue;
        const alpha = Math.max(0, r.alpha);
        if (alpha <= 0.01) continue;

        const rx = viewX(r.x);
        const ry = viewY(r.y);
        const ang = mirrored ? (r.angle || 0) + Math.PI : r.angle || 0;
        const halfSweep = (r.sweep || 1.55) * 0.5;
        const rad = r.radius;

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(ang);

        ctx.globalAlpha = alpha * 0.36;
        ctx.strokeStyle = r.color || '#f472b6';
        ctx.lineWidth = (r.lineWidth || 8) * 1.75;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, rad, -halfSweep, halfSweep);
        ctx.stroke();

        ctx.globalAlpha = Math.min(1, alpha * 1.05);
        ctx.fillStyle = r.color || '#f472b6';
        ctx.beginPath();
        ctx.arc(0, 0, rad + 4, -halfSweep, halfSweep, false);
        ctx.arc(-8.5, 0, rad - 1, halfSweep, -halfSweep, true);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = r.secondaryColor || '#fdf2f8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, rad + 3, -halfSweep * 0.88, halfSweep * 0.88);
        ctx.stroke();

        ctx.restore();
      }

      if (state.counterFlash > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${Math.min(0.45, state.counterFlash * 1.4)})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, LOGICAL_W - 10, LOGICAL_H - 10);
        ctx.restore();
      }
    }

    function drawParticlesAndPopups() {
      const mirrored = isMirroredView();

      ctx.save();
      for (const pt of state.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        if (alpha <= 0.01) continue;
        const px = viewX(pt.x);
        const py = viewY(pt.y);
        const kind = pt.kind || 'dot';

        if (kind === 'ray') {
          const mvx = mirrored ? -(pt.vx || 0) : pt.vx || 0;
          const mvy = mirrored ? -(pt.vy || 0) : pt.vy || 0;
          const ang = Math.atan2(mvy, mvx);
          const len = (pt.length || 14) * (0.45 + 0.55 * alpha);
          const tx = px - Math.cos(ang) * len;
          const ty = py - Math.sin(ang) * len;

          ctx.globalAlpha = alpha * 0.92;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.2, pt.size * alpha);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(0.8, pt.size * 0.35 * alpha);
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(ang) * len * 0.55, py - Math.sin(ang) * len * 0.55);
          ctx.lineTo(px, py);
          ctx.stroke();
        } else if (kind === 'sparkle' || kind === 'star') {
          const twinkle =
            kind === 'star'
              ? 0.72 + 0.28 * Math.sin(state.time * 24 + (pt.rot || 0))
              : 0.55 + 0.45 * Math.sin(state.time * 18 + (pt.rot || 0));
          const rad = pt.size * (0.45 + 0.65 * alpha) * (kind === 'star' ? 1.45 : 1.25);
          ctx.globalAlpha = alpha * twinkle;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(px, py - rad);
          ctx.lineTo(px + rad * 0.28, py - rad * 0.28);
          ctx.lineTo(px + rad, py);
          ctx.lineTo(px + rad * 0.28, py + rad * 0.28);
          ctx.lineTo(px, py + rad);
          ctx.lineTo(px - rad * 0.28, py + rad * 0.28);
          ctx.lineTo(px - rad, py);
          ctx.lineTo(px - rad * 0.28, py - rad * 0.28);
          ctx.closePath();
          ctx.fill();

          ctx.globalAlpha = alpha * twinkle * 0.9;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.8, rad * 0.24), 0, Math.PI * 2);
          ctx.fill();
        } else if (kind === 'ember') {
          const rad = Math.max(1, pt.size * (0.4 + 0.6 * alpha));
          ctx.globalAlpha = alpha * 0.42;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(px, py, rad * 1.65, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha * 0.95;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(px, py, rad * 0.68, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rad = Math.max(0.9, pt.size * alpha);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      for (const pop of state.popups) {
        const elapsed = Math.max(0, pop.maxLife - pop.life);
        const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.8);

        let bounceScale = 1;
        if (pop.bouncy && elapsed < 0.24) {
          const t = elapsed / 0.24;
          bounceScale = 0.65 + Math.sin(t * Math.PI * 0.85) * 0.58;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `800 ${Math.round(15.5 * pop.scale)}px "Segoe UI", system-ui, sans-serif`;
        const halfW = Math.min(LOGICAL_W * 0.45, ctx.measureText(pop.text).width * 0.5 * bounceScale);
        const px = Math.max(halfW + 14, Math.min(LOGICAL_W - halfW - 14, viewX(pop.x)));
        let py;
        if (mirrored) {
          if (pop.speaker === 'player') {
            py = viewY(state.player.y) - 46 - elapsed * 36;
          } else if (pop.speaker === 'ai') {
            py = viewY(state.ai.y) - 54 - elapsed * 36;
          } else {
            const base = pop.baseY !== undefined ? pop.baseY : pop.y;
            py = viewY(base) - elapsed * 36;
          }
          py = Math.max(34, Math.min(LOGICAL_H - 28, py));
        } else {
          py = pop.y;
        }

        ctx.translate(px, py);
        ctx.scale(bounceScale, bounceScale);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.lineWidth = 4.8;
        ctx.strokeStyle = 'rgba(7, 13, 22, 0.96)';
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      }
    }

    function render() {
      ctx.save();
      if (state.screenShake > 0.1) {
        const sx = (Math.random() - 0.5) * state.screenShake;
        const sy = (Math.random() - 0.5) * state.screenShake;
        ctx.translate(sx, sy);
      }

      if (isDuelLike()) {
        drawDuelCourt();
        drawSmartTargetFlash();
        drawLandingIndicator();
        drawMovementGuide();
        drawRipples();

        if (isMirroredView()) {
          // ONLINE GUEST VIEW: 180° Point Symmetry (mirrorX = 640 - x, mirrorY = 860 - y)!
          // Host (world bottom) renders at TOP facing DOWN; Guest (world top) renders at BOTTOM facing UP!
          const mirroredHost = {
            ...state.player,
            x: LOGICAL_W - state.player.x,
            y: LOGICAL_H - state.player.y,
            handSide: -(state.player.handSide || 1),
            swingDir: -(state.player.swingDir || 1),
            tilt: -(state.player.tilt || 0),
          };
          const mirroredGuest = {
            ...state.ai,
            x: LOGICAL_W - state.ai.x,
            y: LOGICAL_H - state.ai.y,
            handSide: -(state.ai.handSide || 1),
            swingDir: -(state.ai.swingDir || 1),
            tilt: -(state.ai.tilt || 0),
          };

          const hostProf = state.online.hostProfile || {
            name: 'Chủ phòng',
            jersey: 'blue',
            headgear: 'white_cap',
            skin: 'medium',
            paddle: 'carbon',
          };
          drawAthleteCharacter(
            mirroredHost,
            getProfileRenderOptions(hostProf, mirroredHost, false, false)
          );
          drawAthleteCharacter(
            mirroredGuest,
            getProfileRenderOptions(state.playerProfile, mirroredGuest, true, true)
          );
        } else {
          if (state.gameType === 'online') {
            drawAthleteCharacter(
              state.ai,
              getProfileRenderOptions(state.online.guestProfile, state.ai, false, false)
            );
          } else {
            drawAthleteCharacter(state.ai, {
              isPlayer: false,
              jerseyColor: '#e11d48',
              jerseyStroke: '#881337',
              skinColor: '#fcd3b6',
              headgear: 'ai_cap',
              visorColor: '#fb7185',
              paddleAccent: '#fb7185',
              paddlePalette: PROFILE_PRESETS.paddle.carbon,
              tagText: 'AI',
            });
          }
          drawPlayer();
        }

        drawBallAndShadow();
        drawAltitudeGauge();
      } else {
        drawWallCourt();
        drawLandingIndicator();
        drawMovementGuide();
        drawRipples();
        drawPlayer();
        drawBallAndShadow();
        drawAltitudeGauge();
      }

      drawForegroundEffects();
      drawParticlesAndPopups();
      ctx.restore();
    }

    return {
      drawDuelCourt,
      drawWallCourt,
      drawSmartTargetFlash,
      drawGuidePill,
      drawMovementGuide,
      drawLandingIndicator,
      drawAltitudeGauge,
      drawRipples,
      drawForegroundEffects,
      drawParticlesAndPopups,
      render,
    };
  };
})();
