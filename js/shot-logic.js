(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // SHOT LOGIC, SERVE, SWING & SCORING FACTORY (Zero DOM dependencies)
  // Deduplicates Player (bottom) and Online Guest (top) shot/serve/swing paths
  // =========================================================================
  PB.createShotLogic = function createShotLogic({
    state,
    C,
    utils,
    perspective,
    rules,
    sfx,
    vfx,
    callbacks,
  }) {
    const {
      CENTER_X,
      COURT_LEFT,
      COURT_RIGHT,
      COURT_TOP,
      COURT_BOTTOM,
      NET_Y,
      TOP_NVZ_Y,
      BOT_NVZ_Y,
      WALL_BOTTOM,
      WALL_COURT_LEFT,
      WALL_COURT_RIGHT,
      WALL_NVZ_Y,
      WALL_READY_Y,
      GRAVITY,
      BALL_RADIUS,
      AIR_DRAG,
      WIN_SCORE,
      MAX_STAMINA,
      STAMINA_REGEN_DELAY,
      TROLL_LINES,
      SKILLS,
    } = C;

    const { pickRandomTaunt, saveHighScore } = utils;
    const { isDuelLike, isOnlineHost, isOnlineGuest, randRange } = perspective;
    const {
      getStaminaTier,
      evaluateMatchup,
      isSkillBlockedForServe,
      isBallInSwingReach,
      resolveSwingSide,
    } = rules;
    const { spawnSliceSlashFX, spawnCounterAuraFX, spawnSkillImpactFX } = vfx;

    // Unified Smart Auto-Target for BOTH Player (isTopSide=false) and Online Guest (isTopSide=true)
    // Note: For Guest, worldBias is already inverted from Guest's screen perspective.
    function getSmartAutoTarget(skillId, chargeBoost = 0, { isTopSide = false, bias = 0 } = {}) {
      if (!isTopSide && !isDuelLike()) {
        // Wall Drill mode: smart spread along the top rebound wall
        let wallX;
        if (bias < 0) {
          wallX = randRange(WALL_COURT_LEFT + 34, CENTER_X - 24);
        } else if (bias > 0) {
          wallX = randRange(CENTER_X + 24, WALL_COURT_RIGHT - 34);
        } else {
          wallX = randRange(WALL_COURT_LEFT + 40, WALL_COURT_RIGHT - 40);
        }
        return { x: wallX, y: WALL_BOTTOM };
      }

      const oppHeight = isTopSide ? COURT_BOTTOM - NET_Y : NET_Y - COURT_TOP; // 376 px
      let targetX = CENTER_X;
      let targetY = isTopSide ? COURT_BOTTOM - 135 : COURT_TOP + 135;

      if (skillId === 'drive') {
        if (isTopSide) {
          const minDriveY = COURT_BOTTOM - oppHeight * 0.65;
          const maxDriveY = COURT_BOTTOM - 22;
          targetY = Math.min(maxDriveY, randRange(minDriveY, maxDriveY - 12) + chargeBoost * 36);
        } else {
          const maxDriveY = COURT_TOP + oppHeight * 0.65;
          const minDriveY = COURT_TOP + 22;
          targetY = Math.max(minDriveY, randRange(minDriveY + 12, maxDriveY) - chargeBoost * 36);
        }
        if (bias < 0) {
          targetX = randRange(COURT_LEFT + 22, CENTER_X - 24);
        } else if (bias > 0) {
          targetX = randRange(CENTER_X + 24, COURT_RIGHT - 22);
        } else {
          targetX = randRange(COURT_LEFT + 26, COURT_RIGHT - 26);
        }
      } else if (skillId === 'dink') {
        const side = bias !== 0 ? bias : Math.random() < 0.5 ? -1 : 1;
        targetX =
          side < 0
            ? randRange(COURT_LEFT + 22, COURT_LEFT + 128)
            : randRange(COURT_RIGHT - 128, COURT_RIGHT - 22);
        targetY = isTopSide
          ? randRange(NET_Y + 28, BOT_NVZ_Y - 14)
          : randRange(TOP_NVZ_Y + 14, NET_Y - 28);
      } else if (skillId === 'spin') {
        const side = bias !== 0 ? bias : Math.random() < 0.5 ? -1 : 1;
        targetX =
          side < 0
            ? randRange(COURT_LEFT + 18, COURT_LEFT + 62)
            : randRange(COURT_RIGHT - 62, COURT_RIGHT - 18);
        targetY = isTopSide
          ? randRange(BOT_NVZ_Y + 22, COURT_BOTTOM - 46)
          : randRange(COURT_TOP + 46, TOP_NVZ_Y - 22);
      } else if (skillId === 'smash') {
        const oppX = isTopSide ? state.player.x : state.ai.x;
        const farthestSide = oppX >= CENTER_X ? -1 : 1;
        const side = bias !== 0 ? bias : farthestSide;
        targetX =
          side < 0
            ? randRange(COURT_LEFT + 22, COURT_LEFT + 76)
            : randRange(COURT_RIGHT - 76, COURT_RIGHT - 22);
        targetY = isTopSide
          ? randRange(BOT_NVZ_Y + 28, COURT_BOTTOM - 42)
          : randRange(COURT_TOP + 42, TOP_NVZ_Y - 28);
      } else if (skillId === 'lob') {
        targetY = isTopSide
          ? randRange(COURT_BOTTOM - 52, COURT_BOTTOM - 16)
          : randRange(COURT_TOP + 16, COURT_TOP + 52);
        if (bias < 0) {
          targetX = randRange(COURT_LEFT + 26, CENTER_X - 24);
        } else if (bias > 0) {
          targetX = randRange(CENTER_X + 24, COURT_RIGHT - 26);
        } else {
          targetX = randRange(COURT_LEFT + 30, COURT_RIGHT - 30);
        }
      } else if (skillId === 'slice') {
        targetY = isTopSide
          ? randRange(BOT_NVZ_Y - 6, BOT_NVZ_Y + 92)
          : randRange(TOP_NVZ_Y - 92, TOP_NVZ_Y + 6);
        if (bias < 0) {
          targetX = randRange(COURT_LEFT + 28, CENTER_X - 20);
        } else if (bias > 0) {
          targetX = randRange(CENTER_X + 20, COURT_RIGHT - 28);
        } else {
          targetX = randRange(COURT_LEFT + 34, COURT_RIGHT - 34);
        }
      }

      targetX = Math.max(COURT_LEFT + 18, Math.min(COURT_RIGHT - 18, targetX));
      targetY = isTopSide
        ? Math.max(NET_Y + 26, Math.min(COURT_BOTTOM - 16, targetY))
        : Math.max(COURT_TOP + 16, Math.min(NET_Y - 26, targetY));

      return { x: targetX, y: targetY };
    }

    function setupNextServe() {
      const b = state.ball;
      const p = state.player;
      const ai = state.ai;

      p.stamina = MAX_STAMINA;
      p.regenDelay = 0;
      p.charging = false;
      p.chargeAmount = 0;
      p.chargeKeyCode = null;
      p.vx = 0;
      p.vy = 0;

      ai.stamina = MAX_STAMINA;
      ai.regenDelay = 0;
      ai.vx = 0;
      ai.vy = 0;

      state.rally = 0;
      state.rallyShots = 0;
      state.hitStopTimer = 0;
      state.counterFlash = 0;
      state.ballFxTimer = 0;
      p.counterAuraTimer = 0;
      p.dashTimer = 0;
      p.dashCooldown = 0;
      ai.counterAuraTimer = 0;
      ai.dashTimer = 0;
      ai.dashCooldown = 0;
      b.trail = [];
      b.bounces = 0;
      b.deadRollTimer = 0;
      b.curveAccelX = 0;
      b.sliceSpin = false;
      b.isServeBall = true;
      b.shotType = 'drive';
      b.shotPower = 0.5;
      b.lastHitTime = -10;
      b.inStrikeRange = false;
      b.netCheckedThisFlight = false;
      if (state.online && state.online.ballHistory) {
        state.online.ballHistory.length = 0;
      }

      if (isDuelLike()) {
        if (state.server === 'player') {
          state.mode = 'serve_ready';
          // Host/Player faces UP: Even score -> Right court (+1), Odd score -> Left court (-1)
          state.serveSide = state.playerScore % 2 === 0 ? 1 : -1;
          state.serveTargetBox = {
            minX: state.serveSide > 0 ? COURT_LEFT : CENTER_X,
            maxX: state.serveSide > 0 ? CENTER_X : COURT_RIGHT,
            minY: COURT_TOP,
            maxY: TOP_NVZ_Y,
          };

          if (state.proRules && (state.armedSkill === 'smash' || state.armedSkill === 'dink')) {
            state.armedSkill = 'drive';
          }

          p.x = CENTER_X + state.serveSide * 90;
          p.y = COURT_BOTTOM + 14;
          p.swingSide = 'forehand';
          p.handSide = 1;
          ai.x = CENTER_X - state.serveSide * 92;
          ai.y = COURT_TOP - 8;
          ai.swingSide = 'forehand';
          ai.handSide = -1;

          b.x = p.x + p.handSide * 14;
          b.prevY = COURT_BOTTOM + 2;
          b.y = COURT_BOTTOM + 2;
          b.z = 28;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.phase = 'to_player';

          const sideText = state.serveSide > 0 ? 'Ô PHẢI (ĐIỂM CHẴN)' : 'Ô TRÁI (ĐIỂM LẺ)';
          const hostLabel =
            state.gameType === 'online' ? callbacks.getHostDisplayName().toUpperCase() : 'BẠN';
          callbacks.spawnPopup(
            CENTER_X,
            NET_Y + 90,
            `LƯỢT ${hostLabel} GIAO DƯỚI TAY • ${sideText}`,
            '#e5ff5c',
            1.0
          );
        } else if (state.gameType === 'online') {
          // Online 2P: Guest's turn to serve from top baseline (mirrored to Guest's bottom baseline!)
          state.mode = 'serve_ready';
          // Guest faces DOWN in world coords: Even score -> Guest's Right = world LEFT (-1)
          // On Guest's 180° mirrored screen, world LEFT (-1) becomes screen RIGHT (+1)!
          state.serveSide = state.aiScore % 2 === 0 ? -1 : 1;
          state.serveTargetBox = {
            minX: state.serveSide > 0 ? COURT_LEFT : CENTER_X,
            maxX: state.serveSide > 0 ? CENTER_X : COURT_RIGHT,
            minY: BOT_NVZ_Y,
            maxY: COURT_BOTTOM,
          };

          ai.charging = false;
          ai.chargeAmount = 0;
          ai.chargeKeyCode = null;
          ai.x = CENTER_X + state.serveSide * 90;
          ai.y = COURT_TOP - 14;
          ai.swingSide = 'forehand';
          ai.handSide = -1;
          p.x = CENTER_X - state.serveSide * 92;
          p.y = COURT_BOTTOM + 8;
          p.swingSide = 'forehand';
          p.handSide = 1;

          b.x = ai.x + ai.handSide * 14;
          b.prevY = COURT_TOP - 2;
          b.y = COURT_TOP - 2;
          b.z = 28;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.phase = 'to_opponent';

          const guestSideText = state.aiScore % 2 === 0 ? 'Ô PHẢI (ĐIỂM CHẴN)' : 'Ô TRÁI (ĐIỂM LẺ)';
          callbacks.spawnPopup(
            CENTER_X,
            NET_Y - 90,
            `LƯỢT ${callbacks.getGuestDisplayName().toUpperCase()} GIAO DƯỚI TAY • ${guestSideText}`,
            '#e5ff5c',
            1.0
          );
        } else {
          state.mode = 'playing';
          state.serveSide = state.aiScore % 2 === 0 ? -1 : 1;
          state.serveTargetBox = {
            minX: state.serveSide > 0 ? COURT_LEFT : CENTER_X,
            maxX: state.serveSide > 0 ? CENTER_X : COURT_RIGHT,
            minY: BOT_NVZ_Y,
            maxY: COURT_BOTTOM,
          };

          ai.x = CENTER_X + state.serveSide * 86;
          ai.y = COURT_TOP - 10;
          ai.swingDir = -state.serveSide;
          ai.handSide = -1;
          ai.swingDuration = (C.SWING_DURATIONS && C.SWING_DURATIONS.drive) || 0.23;
          ai.swingTimer = ai.swingDuration;
          ai.swingSkill = 'drive';
          ai.swingType = 'drive';
          ai.swingSide = 'forehand';
          ai.hitFlash = 0.8;

          p.x = CENTER_X - state.serveSide * 86;
          p.y = COURT_BOTTOM + 10;

          b.x = ai.x;
          b.prevY = COURT_TOP + 2;
          b.y = COURT_TOP + 2;
          b.z = 30;
          const tBox = state.serveTargetBox;
          const targetX = randRange(tBox.minX + 26, tBox.maxX - 26);
          const targetY = randRange(BOT_NVZ_Y + 42, COURT_BOTTOM - 36);
          const flightTime = 1.28;
          b.vx = (targetX - b.x) / flightTime;
          b.vy = (targetY - b.y) / flightTime;
          b.vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
          b.spinX = b.vx * 0.02;
          b.spinY = b.vy * 0.02;
          b.phase = 'to_player';

          sfx.playPaddleHit(false, 0, 'drive', true);
          const aiSideText = state.aiScore % 2 === 0 ? 'Ô PHẢI AI' : 'Ô TRÁI AI';
          callbacks.spawnPopup(
            CENTER_X,
            NET_Y + 80,
            state.proRules
              ? `AI GIAO DƯỚI TAY (${aiSideText}) • CHỜ NẢY 1 LẦN!`
              : 'ĐỐI THỦ GIAO BÓNG!',
            '#e5ff5c',
            1.0
          );
        }
      } else {
        state.mode = 'playing';
        b.isServeBall = false;
        p.x = CENTER_X;
        p.y = WALL_READY_Y;
        b.x = CENTER_X + (Math.random() - 0.5) * 80;
        b.prevY = WALL_BOTTOM + BALL_RADIUS + 4;
        b.y = WALL_BOTTOM + BALL_RADIUS + 4;
        b.z = 78;
        b.vx = (CENTER_X - b.x) * 0.45 + (Math.random() - 0.5) * 36;
        b.vy = 285;
        b.vz = 195;
        b.spinX = 2.5;
        b.spinY = 4.5;
        b.phase = 'to_player';

        state.wallFlash.alpha = 0.7;
        state.wallFlash.x = b.x;
        state.wallFlash.color = '#e5ff5c';
        callbacks.spawnPopup(CENTER_X, WALL_NVZ_Y + 70, 'SẴN SÀNG ĐỠ BÓNG!', '#e5ff5c', 1.1);
      }

      callbacks.updateHUD();
      callbacks.updateControlsUI();
      callbacks.updateStaminaAndLiveUI();
    }

    // Unified Underhand Serve for BOTH Host/Player ('player') and Online Guest ('ai')
    function launchServeForSide(side, chargeAmt = 0, skillId = 'drive', bias = 0) {
      const isTop = side === 'ai';
      if (state.mode !== 'serve_ready') return;
      if (isTop && (state.server !== 'ai' || !isOnlineHost())) return;

      const char = isTop ? state.ai : state.player;
      const b = state.ball;
      let chosenId = SKILLS[skillId] ? skillId : 'drive';
      if (state.proRules && (chosenId === 'smash' || chosenId === 'dink')) {
        chosenId = 'drive';
      }
      const skill = SKILLS[chosenId];

      const serveDur = (C.SWING_DURATIONS && C.SWING_DURATIONS[chosenId]) || 0.23;
      state.mode = 'playing';
      char.charging = false;
      char.chargeAmount = 0;
      char.chargeKeyCode = null;
      char.swingDuration = serveDur;
      char.swingTimer = serveDur;
      char.swingCooldown = 0.22;
      char.swingDir = -state.serveSide;
      char.handSide = isTop ? -1 : 1;
      char.swingSkill = chosenId;
      char.swingType = chosenId;
      char.swingSide = 'forehand';
      char.swingHitApplied = true;
      char.hitFlash = 1;
      if (callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'swing',
          top: isTop,
          sk: chosenId,
          st: chosenId,
          sd: 'f',
          dur: Math.round(serveDur * 1000) / 1000,
          dir: char.swingDir,
        });
      }

      const baseServeCost = Math.max(4, Math.round(skill.cost * 0.75));
      const serveCost = baseServeCost + Math.round(baseServeCost * 0.45 * chargeAmt);
      char.stamina = Math.max(0, char.stamina - serveCost);
      char.regenDelay = STAMINA_REGEN_DELAY;

      const startX = char.x;
      const startY = isTop
        ? Math.min(COURT_TOP - 2, Math.max(22, char.y))
        : Math.max(COURT_BOTTOM + 2, Math.min(C.LOGICAL_H - 22, char.y));
      const contactZ = 30;

      const tBox = state.serveTargetBox;
      const targetLeft = tBox.minX + 20;
      const targetRight = tBox.maxX - 20;
      const midBoxX = (targetLeft + targetRight) / 2;

      let aimX;
      if (bias < 0) {
        aimX = randRange(targetLeft, midBoxX - 8);
      } else if (bias > 0) {
        aimX = randRange(midBoxX + 8, targetRight);
      } else if (chosenId === 'smash' || chosenId === 'spin') {
        aimX =
          state.serveSide > 0
            ? randRange(targetLeft, targetLeft + 46)
            : randRange(targetRight - 46, targetRight);
      } else {
        aimX = randRange(targetLeft + 10, targetRight - 10);
      }

      let targetY;
      let serveSpeed;
      let curveAccelX = 0;

      if (chosenId === 'dink') {
        targetY = isTop
          ? randRange(BOT_NVZ_Y + 18, BOT_NVZ_Y + 46)
          : randRange(TOP_NVZ_Y - 46, TOP_NVZ_Y - 18);
        serveSpeed = 345 + chargeAmt * 95;
      } else if (chosenId === 'spin') {
        targetY = isTop ? COURT_BOTTOM - 88 + chargeAmt * 46 : COURT_TOP + 88 - chargeAmt * 46;
        serveSpeed = 445 + chargeAmt * 195;
        curveAccelX = (state.serveSide > 0 ? -1 : 1) * (340 + chargeAmt * 340);
      } else if (chosenId === 'smash') {
        targetY = isTop ? COURT_BOTTOM - 62 + chargeAmt * 34 : COURT_TOP + 62 - chargeAmt * 34;
        serveSpeed = 525 + chargeAmt * 245;
      } else if (chosenId === 'lob') {
        targetY = isTop ? COURT_BOTTOM - 54 + chargeAmt * 30 : COURT_TOP + 54 - chargeAmt * 30;
        serveSpeed = 330 + chargeAmt * 75;
      } else if (chosenId === 'slice') {
        targetY = isTop ? BOT_NVZ_Y + 40 + chargeAmt * 48 : TOP_NVZ_Y - 40 - chargeAmt * 48;
        serveSpeed = 435 + chargeAmt * 165;
        curveAccelX = (state.serveSide > 0 ? 1 : -1) * (120 + chargeAmt * 130);
      } else {
        targetY = isTop ? COURT_BOTTOM - 132 + chargeAmt * 88 : COURT_TOP + 132 - chargeAmt * 88;
        serveSpeed = 445 + chargeAmt * 230;
      }

      targetY = isTop
        ? Math.max(BOT_NVZ_Y + 18, Math.min(COURT_BOTTOM - 20, targetY))
        : Math.max(COURT_TOP + 20, Math.min(TOP_NVZ_Y - 18, targetY));

      const distY = Math.max(240, isTop ? targetY - startY : startY - targetY);
      const flightTime = distY / serveSpeed;
      const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

      let vz;
      if (chosenId === 'lob') {
        vz = Math.max(
          585 + chargeAmt * 130,
          (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime
        );
      } else {
        vz = (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
        const rawTNet = Math.max(0.14, (isTop ? NET_Y - startY : startY - NET_Y) / serveSpeed);
        const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
        const zAtNet = contactZ + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
        const minNetZ = chosenId === 'slice' ? 48 : chosenId === 'smash' ? 46 : 54;
        if (zAtNet < minNetZ) {
          vz = (minNetZ - contactZ + 0.5 * GRAVITY * tNet * tNet) / tNet;
        }
      }

      b.x = startX;
      b.prevY = startY;
      b.prevZ = contactZ;
      b.y = startY + (isTop ? 10 : -10);
      b.z = contactZ;
      b.vx = Math.max(
        -420,
        Math.min(
          420,
          (aimX - b.x - 0.42 * curveAccelX * flightTime * flightTime) /
            Math.max(0.25, flightTime * dragApprox)
        )
      );
      b.vy = isTop ? serveSpeed : -serveSpeed;
      b.vz = Math.max(150, Math.min(740, vz));
      b.curveAccelX = curveAccelX;
      b.sliceSpin = chosenId === 'slice';
      b.slicePower = 0.45 + chargeAmt * 0.55;
      b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : b.vx * 0.022;
      b.spinY = b.sliceSpin
        ? (isTop ? -serveSpeed : serveSpeed) * 0.04
        : (isTop ? serveSpeed : -serveSpeed) * 0.022;
      b.phase = isTop ? 'to_player' : 'to_opponent';
      b.bounces = 0;
      b.deadRollTimer = 0;
      if (state.online && state.online.ballHistory) {
        state.online.ballHistory.length = 0;
      }
      b.isServeBall = true;
      b.shotType = chosenId;
      b.shotPower = Math.min(1, 0.4 + chargeAmt * 0.6);
      b.netCheckedThisFlight = false;
      b.lastHitTime = state.time;
      state.rallyShots = 0;

      state.lastSmartTarget = { x: aimX, y: targetY, color: skill.color, alpha: 0.78 };
      state.screenShake = chosenId === 'smash' ? 5 + chargeAmt * 6 : chargeAmt > 0.7 ? 4 : 1.5;

      sfx.playPaddleHit(chargeAmt > 0.5, 0, chosenId, isTop, chosenId === 'smash' && chargeAmt > 0.7);
      callbacks.queueNetSfx('paddle', [
        chargeAmt > 0.5,
        0,
        chosenId,
        false,
        chosenId === 'smash' && chargeAmt > 0.7,
        false,
      ]);
      b.trail = [{ x: b.x, y: b.y, z: b.z, type: chosenId, phase: b.phase }];
      spawnSkillImpactFX(chosenId, b.x, b.y, b.vx, b.vy, {
        chargeBoost: chargeAmt,
        isMegaSmash: chosenId === 'smash' && chargeAmt > 0.7,
        char,
        isTopSide: isTop,
      });
      if (callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'impact',
          sk: chosenId,
          x: Math.round(b.x),
          y: Math.round(b.y),
          vx: Math.round(b.vx),
          vy: Math.round(b.vy),
          cb: Math.round(chargeAmt * 100) / 100,
          ms: chosenId === 'smash' && chargeAmt > 0.7,
          mf: false,
          top: isTop,
        });
      }

      const powerPct = Math.round(chargeAmt * 100);
      if (isTop) {
        callbacks.spawnPopup(
          b.x,
          b.y + 26,
          chargeAmt > 0.65
            ? `⚡ ${callbacks.getGuestDisplayName().toUpperCase()} GIAO MAX (${powerPct}%)!`
            : `⚡ ${callbacks.getGuestDisplayName().toUpperCase()} GIAO BÓNG!`,
          skill.color,
          1.04
        );
      } else {
        const serveLabels = {
          drive: chargeAmt > 0.7 ? `⚡ GIAO BÓNG MAX (${powerPct}%)!` : '⚡ GIAO BÓNG!',
          dink: chargeAmt > 0.6 ? `🪶 GIAO NGẮN SÁT BẾP (${powerPct}%)` : '🪶 GIAO BÓNG MỀM!',
          spin: chargeAmt > 0.6 ? `🌀 GIAO XOÁY CỰC CONG (${powerPct}%)!` : '🌀 GIAO BÓNG XOÁY!',
          smash: chargeAmt > 0.6 ? `🔥 GIAO ACE SẤM SÉT (${powerPct}%)!` : '🔥 GIAO BÓNG MẠNH!',
          lob: chargeAmt > 0.6 ? `🌈 GIAO BỔNG SÂU (${powerPct}%)!` : '🌈 GIAO BÓNG BỔNG!',
          slice: chargeAmt > 0.6 ? `🔪 GIAO SLICE SÁT LƯỚI (${powerPct}%)!` : '🔪 GIAO BÓNG CẮT!',
        };
        callbacks.spawnPopup(
          b.x,
          b.y - 26,
          serveLabels[chosenId] || 'GIAO BÓNG!',
          skill.color,
          1.05 + chargeAmt * 0.12
        );
      }

      if (Math.random() < 0.7 && TROLL_LINES.playerSkill[chosenId]) {
        callbacks.spawnTrollPopup(
          char.x,
          char.y - (isTop ? 44 : 54),
          pickRandomTaunt(TROLL_LINES.playerSkill[chosenId]),
          '#ffffff',
          1.04,
          isTop,
          chosenId
        );
      }
      callbacks.updateHUD();
      callbacks.updateStaminaAndLiveUI();
    }

    // Fair lag-compensated reach check for Online Guest (caps rewind at 80 ms = pingMs / 2)
    function isSideBallInReach(char, isTop) {
      if (isBallInSwingReach(char, isTop)) return true;
      if (!isTop || !isOnlineHost() || !callbacks.sampleBallHistory) return false;
      const lagMs = Math.min(80, Math.max(0, (state.online.pingMs || 0) / 2));
      if (lagMs <= 0) return false;
      const histBall = callbacks.sampleBallHistory(performance.now() - lagMs);
      if (!histBall || histBall.phase !== 'to_opponent') return false;
      return isBallInSwingReach(char, true, histBall);
    }

    // Unified Charge / Swing Chain for BOTH Player ('player') and Online Guest ('ai')
    function beginSideChargeOrSwing(side, skillOverride, sourceKey = 'Space', worldBias = 0) {
      const isTop = side === 'ai';
      if (isTop && !isOnlineHost()) return;

      const fallbackSkill = isTop ? 'drive' : state.armedSkill || 'drive';
      const chosenSkill = SKILLS[skillOverride] ? skillOverride : fallbackSkill;

      // Online Guest forwards skill press directly to Host (with inverted wing bias!)
      if (!isTop && isOnlineGuest()) {
        if (isSkillBlockedForServe(chosenSkill)) {
          sfx.playNetSound(true);
          return;
        }
        state.armedSkill = chosenSkill;
        callbacks.updateControlsUI();
        if (state.mode === 'playing' || (state.mode === 'serve_ready' && state.server === 'ai')) {
          const localBias = callbacks.getDirectionBias();
          callbacks.sendNetMessage({
            t: 'action',
            act: 'begin',
            skill: chosenSkill,
            key: sourceKey,
            bias: localBias === 0 ? 0 : -localBias,
          });
        }
        return;
      }

      // Online Host cannot serve during Guest's serve turn
      if (!isTop && isOnlineHost() && state.mode === 'serve_ready' && state.server === 'ai') {
        state.armedSkill = chosenSkill;
        callbacks.updateControlsUI();
        return;
      }

      const char = isTop ? state.ai : state.player;
      const isServeTurn = isTop
        ? state.mode === 'serve_ready' && state.server === 'ai'
        : state.mode === 'serve_ready';

      if (isServeTurn) {
        if (isSkillBlockedForServe(chosenSkill, isTop)) {
          sfx.playNetSound(true);
          if (isTop) callbacks.queueNetSfx('net', [true]);
          callbacks.spawnPopup(
            char.x,
            char.y - (isTop ? 44 : 52),
            '⚠️ GIAO DƯỚI TAY: Không dùng Smash (E) / Bỏ nhỏ (Q)!',
            '#fbbf24',
            0.96,
            { bouncy: true, speaker: isTop ? 'ai' : 'player' }
          );
          return;
        }
        if (!isTop) {
          state.armedSkill = chosenSkill;
          callbacks.updateControlsUI();
        }
        char.charging = true;
        char.chargeStartMs = performance.now();
        char.chargeAmount = 0.06;
        char.chargeSkill = chosenSkill;
        char.chargeKeyCode = sourceKey;
        return;
      }

      if (!isTop) {
        state.armedSkill = chosenSkill;
        callbacks.updateControlsUI();
      }
      if (state.mode !== 'playing') return;

      if (isSideBallInReach(char, isTop)) {
        const carryCharge = char.charging ? char.chargeAmount : 0;
        char.charging = false;
        char.chargeAmount = 0;
        char.chargeKeyCode = null;
        requestSideSwing(side, chosenSkill, carryCharge, worldBias);
      } else {
        char.charging = true;
        char.chargeStartMs = performance.now();
        char.chargeAmount = 0.06;
        char.chargeSkill = chosenSkill;
        char.chargeKeyCode = sourceKey;
      }
    }

    function releaseSideChargeOrSwing(side, sourceKey, worldBias = 0) {
      const isTop = side === 'ai';
      if (isTop && !isOnlineHost()) return;

      if (!isTop && isOnlineGuest()) {
        const localBias = callbacks.getDirectionBias();
        callbacks.sendNetMessage({
          t: 'action',
          act: 'release',
          key: sourceKey,
          bias: localBias === 0 ? 0 : -localBias,
        });
        return;
      }

      const char = isTop ? state.ai : state.player;
      if (!char.charging) return;
      if (sourceKey && char.chargeKeyCode && sourceKey !== char.chargeKeyCode) return;

      const chargeVal = char.chargeAmount;
      const skillToUse = char.chargeSkill || (isTop ? 'drive' : state.armedSkill || 'drive');
      char.charging = false;
      char.chargeAmount = 0;
      char.chargeKeyCode = null;

      if (isTop ? state.mode === 'serve_ready' && state.server === 'ai' : state.mode === 'serve_ready') {
        const serveBias = isTop ? worldBias : callbacks.getDirectionBias();
        launchServeForSide(side, chargeVal, skillToUse, serveBias);
      } else if (state.mode === 'playing') {
        requestSideSwing(side, skillToUse, chargeVal, worldBias);
      }
    }

    function requestSideSwing(side, skillOverride, chargePower = 0, worldBias = 0) {
      if (state.mode !== 'playing') return;
      const isTop = side === 'ai';
      const char = isTop ? state.ai : state.player;
      const chosenSkill = skillOverride || (isTop ? 'drive' : state.armedSkill || 'drive');

      if (char.swingCooldown > 0.05) {
        char.swingBufferTimer = 0.13;
        char.swingBufferSkill = chosenSkill;
        char.swingCharge = chargePower;
        return;
      }
      executeSideSwing(side, chosenSkill, chargePower, worldBias);
    }

    function executeSideSwing(side, skillId = 'drive', chargePower = 0, worldBias = 0) {
      const isTop = side === 'ai';
      const char = isTop ? state.ai : state.player;
      const b = state.ball;
      const validSkill = SKILLS[skillId] ? skillId : 'drive';
      const swingSide = resolveSwingSide(char, b.x, isTop);
      const isBackhand = swingSide === 'backhand';
      const exhaustedSlow = getStaminaTier(char.stamina) === 'exhausted' ? 1.28 : 1.0;
      const baseDur =
        ((C.SWING_DURATIONS && C.SWING_DURATIONS[validSkill]) || 0.23) * (isBackhand ? 0.92 : 1.0);

      char.swingDuration = baseDur * exhaustedSlow;
      char.swingTimer = char.swingDuration;
      char.swingCooldown = (isBackhand ? 0.175 : 0.2) * exhaustedSlow;
      char.swingHitApplied = false;
      char.swingBufferTimer = 0;
      char.swingSkill = validSkill;
      char.swingType = validSkill;
      char.swingSide = swingSide;
      char.swingCharge = chargePower;

      char.swingDir = b.x >= char.x ? 1 : -1;
      char.handSide = char.swingDir;
      sfx.playSwingWhoosh(validSkill);
      if (isTop) callbacks.queueNetSfx('whoosh', [validSkill]);
      if (callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'swing',
          top: isTop,
          sk: validSkill,
          st: validSkill,
          sd: isBackhand ? 'b' : 'f',
          dur: Math.round(char.swingDuration * 1000) / 1000,
          dir: char.swingDir,
        });
      }
      if (validSkill === 'slice') {
        spawnSliceSlashFX(char, isTop);
        if (callbacks.queueNetFx) {
          callbacks.queueNetFx({ t: 'slash', top: isTop });
        }
      }

      trySwingHitForSide(side, worldBias);
    }

    function trySwingHitForSide(side, worldBias = 0) {
      const isTop = side === 'ai';
      const char = isTop ? state.ai : state.player;
      const opp = isTop ? state.player : state.ai;
      const b = state.ball;

      if (char.swingHitApplied) return false;
      const elapsedSwing = char.swingDuration - char.swingTimer;
      if (char.swingTimer <= 0 || elapsedSwing > char.swingActiveWindow) return false;
      if (state.time - b.lastHitTime < 0.17) return false;
      if (!isSideBallInReach(char, isTop)) return false;

      const faultWinner = isTop ? 'player' : 'ai';
      const faultPopupY = isTop ? TOP_NVZ_Y - 52 : BOT_NVZ_Y + 52;

      if ((isTop || isDuelLike()) && state.proRules) {
        if (state.rallyShots < 2 && b.bounces === 0) {
          char.swingHitApplied = true;
          sfx.playNetSound(true);
          callbacks.queueNetSfx('net', [true]);
          const turnMsg =
            state.rallyShots === 0
              ? '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng giao nảy 1 lần!'
              : '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng trả giao nảy 1 lần!';
          callbacks.spawnPopup(CENTER_X, faultPopupY, turnMsg, '#f87171', 0.98, { bouncy: true });
          awardDuelPoint(faultWinner, 'Lỗi vô-lê sớm (Luật Nảy 2 Lần)');
          return true;
        }

        const steppedInKitchen = isTop ? char.y + 10 > TOP_NVZ_Y : char.y - 10 < BOT_NVZ_Y;
        if (b.bounces === 0 && steppedInKitchen) {
          char.swingHitApplied = true;
          state.kitchenFaultFlash = 1.0;
          sfx.playNetSound(true);
          callbacks.queueNetSfx('net', [true]);
          callbacks.spawnPopup(
            CENTER_X,
            faultPopupY,
            '⚠️ KITCHEN FAULT! (Chân dẫm bếp khi Volley)',
            '#f87171',
            1.0
          );
          awardDuelPoint(faultWinner, 'Lỗi chân dẫm Kitchen');
          return true;
        }
      }

      const skillId = SKILLS[char.swingSkill] ? char.swingSkill : 'drive';
      const skill = SKILLS[skillId];
      const chargeBoost = Math.max(0, Math.min(1, char.swingCharge || 0));

      // Lock Forehand/Backhand at actual impact coordinates
      const impactSwingSide = resolveSwingSide(char, b.x, isTop);
      const isBackhandImpact = impactSwingSide === 'backhand';
      if (char.swingSide !== impactSwingSide) {
        char.swingSide = impactSwingSide;
        if (callbacks.queueNetFx) {
          callbacks.queueNetFx({
            t: 'swing',
            top: isTop,
            sk: skillId,
            st: char.swingType || skillId,
            sd: isBackhandImpact ? 'b' : 'f',
            dur: Math.round((char.swingDuration || 0.23) * 1000) / 1000,
            dir: char.swingDir,
          });
        }
      }

      char.swingHitApplied = true;
      char.hitFlash = 1;
      b.lastHitTime = state.time;

      const oppNearKitchen = isTop
        ? opp.y < BOT_NVZ_Y + 40
        : isDuelLike() && opp.y > TOP_NVZ_Y - 40;
      const matchup = evaluateMatchup(b.shotType, b.shotPower, skillId, b.z, oppNearKitchen);

      let totalCost = skill.cost + Math.round(skill.cost * 0.42 * chargeBoost);
      if (matchup.status === 'mismatch') totalCost = Math.round(totalCost * 1.35);

      const staminaBefore = char.stamina;
      const deficit = totalCost > 0 ? Math.max(0, (totalCost - staminaBefore) / totalCost) : 0;
      const isExhausted = getStaminaTier(staminaBefore) === 'exhausted';
      const fatigueSeverity =
        skillId === 'dink' ? deficit * 0.35 : Math.min(1, deficit + (isExhausted ? 0.42 : 0));
      const isMisfire = fatigueSeverity >= 0.32;

      const sideStats = isTop ? state.stats.ai : state.stats.player;
      let actualSpend = totalCost;
      if (matchup.status === 'counter' && !isMisfire) {
        actualSpend = Math.round(totalCost * 0.6);
        sfx.playCounterChime();
        callbacks.queueNetSfx('counter', []);
        sideStats.counters += 1;
        if (skillId === 'dink') {
          const counterDur =
            ((C.SWING_DURATIONS && C.SWING_DURATIONS.counter) || 0.19) *
            (isBackhandImpact ? 0.92 : 1.0) *
            (isExhausted ? 1.28 : 1.0);
          char.swingType = 'counter';
          char.swingDuration = counterDur;
          char.swingTimer = counterDur;
          if (callbacks.queueNetFx) {
            callbacks.queueNetFx({
              t: 'swing',
              top: isTop,
              sk: skillId,
              st: 'counter',
              sd: isBackhandImpact ? 'b' : 'f',
              dur: Math.round(counterDur * 1000) / 1000,
              dir: char.swingDir,
            });
          }
        }
      }
      if (skillId === 'smash' && !isMisfire) {
        sideStats.smashes += 1;
      }
      char.stamina = Math.max(0, char.stamina - actualSpend);
      char.regenDelay = STAMINA_REGEN_DELAY;

      const aim = getSmartAutoTarget(skillId, chargeBoost, {
        isTopSide: isTop,
        bias: isTop ? worldBias : callbacks.getDirectionBias(),
      });
      let targetX = aim.x;
      let targetY = aim.y;

      const isVolley = b.bounces === 0;
      const isSweetSpot = !isMisfire && elapsedSwing < 0.09;
      const isMegaSmash = skillId === 'smash' && matchup.status === 'counter' && !isMisfire;

      state.rally += 1;
      state.rallyShots += 1;
      if (state.rally > state.bestRallyThisMatch) state.bestRallyThisMatch = state.rally;
      if (state.rally > state.highScore) {
        state.highScore = state.rally;
        state.newRecordThisRun = true;
        saveHighScore(state.highScore);
      }

      const rallyPace = Math.min(state.rally * 8, 150);
      const chargeSpeedGain =
        skillId === 'drive'
          ? 0.42
          : skillId === 'smash'
            ? 0.36
            : skillId === 'spin'
              ? 0.28
              : skillId === 'slice'
                ? 0.24
                : skillId === 'dink'
                  ? 0.16
                  : 0.14;
      const chargeMult = 1 + chargeBoost * chargeSpeedGain;
      let skillSpeedMult = skill.speedMult;
      if (isMegaSmash) skillSpeedMult = 1.54;
      if (matchup.status === 'counter' && !isMisfire) skillSpeedMult *= 1.07;

      const backhandPaceMult =
        isBackhandImpact && (skillId === 'drive' || skillId === 'smash' || skillId === 'spin') ? 0.95 : 1.0;
      let forwardSpeed = Math.max(
        290,
        Math.min(
          940,
          (465 + rallyPace + (isSweetSpot ? 40 : 0)) * chargeMult * skillSpeedMult * backhandPaceMult
        )
      );

      if (skillId === 'lob' && chargeBoost > 0.25 && (isTop || isDuelLike())) {
        targetY = isTop
          ? Math.min(COURT_BOTTOM - 16, targetY + chargeBoost * 24)
          : Math.max(COURT_TOP + 16, targetY - chargeBoost * 24);
      }

      let forceLowNet = false;
      let forcePopUp = false;
      let misfireTag = '';

      if (isMisfire) {
        const sprayDir = (Math.random() < 0.5 ? -1 : 1) * (65 + fatigueSeverity * 95);
        if (skillId === 'smash') {
          if (Math.random() < 0.55) {
            forceLowNet = true;
            misfireTag = '💨 HỤT HƠI! SMASH LỖI LƯỚI!';
          } else {
            targetX += sprayDir;
            targetY += isTop ? 65 : -65;
            misfireTag = '💨 HỤT HƠI! SMASH LỆCH NGOÀI!';
          }
          forwardSpeed *= 0.84;
        } else if (skillId === 'lob') {
          targetY = isTop ? BOT_NVZ_Y + 10 : TOP_NVZ_Y - 10;
          forcePopUp = true;
          misfireTag = '💨 THIẾU SỨC — LOB NON!';
        } else if (skillId === 'spin' || skillId === 'slice') {
          forcePopUp = true;
          targetX += sprayDir * 0.55;
          misfireTag = '💨 HỤT HƠI — BÓNG BẬT CAO!';
        } else {
          targetX += sprayDir * 0.65;
          forwardSpeed *= 0.82;
          misfireTag = '💨 KIỆT SỨC — ĐÁNH YẾU!';
        }
      } else if (matchup.status === 'mismatch') {
        if (b.shotType === 'slice') {
          forceLowNet = true;
        } else if (skillId === 'smash') {
          targetX += (Math.random() < 0.5 ? -1 : 1) * 75;
          forceLowNet = Math.random() < 0.5;
        }
      }

      let curveAccelX = 0;
      if (skillId === 'spin' && !isMisfire) {
        curveAccelX = (Math.random() < 0.5 ? 1 : -1) * skill.curveAccel * (1 + chargeBoost * 0.75);
      } else if (skillId === 'slice' && !isMisfire) {
        curveAccelX = (targetX >= b.x ? -1 : 1) * skill.curveAccel * (1 + chargeBoost * 0.65);
      }

      let vz;
      let vx;
      if (isTop || isDuelLike()) {
        const distY = Math.max(120, isTop ? targetY - b.y : b.y - targetY);
        const flightTime = distY / forwardSpeed;
        const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

        vx =
          (targetX - b.x - 0.42 * curveAccelX * flightTime * flightTime) /
          Math.max(0.25, flightTime * dragApprox);
        vx = Math.max(-440, Math.min(440, vx));

        if (!isMisfire && !forceLowNet) {
          state.lastSmartTarget = {
            x: Math.max(COURT_LEFT + 16, Math.min(COURT_RIGHT - 16, targetX)),
            y: isTop
              ? Math.max(NET_Y + 22, Math.min(COURT_BOTTOM - 16, targetY))
              : Math.max(COURT_TOP + 16, Math.min(NET_Y - 22, targetY)),
            color: skill.color,
            alpha: 0.78,
          };
        }

        const distToNet = Math.max(40, isTop ? NET_Y - b.y : b.y - NET_Y);
        if (forceLowNet) {
          const tNet = distToNet / forwardSpeed;
          vz = (18 - b.z + 0.5 * GRAVITY * tNet * tNet) / Math.max(0.14, tNet);
        } else if (forcePopUp) {
          vz = 470;
          forwardSpeed *= 0.72;
        } else if (skillId === 'lob') {
          vz = Math.max(
            590 + chargeBoost * 135,
            (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.55, flightTime)
          );
        } else if (skillId === 'slice') {
          const rawTNet = Math.max(0.14, distToNet / forwardSpeed);
          const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
          vz = (48 - b.z + 0.5 * GRAVITY * tNet * tNet) / tNet;
        } else {
          vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.24, flightTime);
          const tNet = distToNet / forwardSpeed;
          const zAtNet = b.z + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
          const minNetZ = isMegaSmash ? 44 : 50;
          if (zAtNet < minNetZ) {
            vz = (minNetZ - b.z + 0.5 * GRAVITY * tNet * tNet) / Math.max(0.14, tNet);
          }
        }
      } else {
        const distY = Math.max(80, b.y - WALL_BOTTOM);
        const flightTime = distY / forwardSpeed;
        vx = Math.max(-360, Math.min(360, (targetX - b.x) / Math.max(0.25, flightTime)));
        const wallZ = skillId === 'lob' ? 185 : skillId === 'slice' ? 42 : skillId === 'dink' ? 92 : 76;
        vz = (wallZ - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.22, flightTime);
      }

      b.vx = vx;
      b.vy = isTop ? forwardSpeed : -forwardSpeed;
      b.vz = Math.max(90, Math.min(720, vz));
      b.curveAccelX = curveAccelX;
      b.shotType = forcePopUp ? 'lob' : skillId;
      b.shotPower = Math.min(1, forwardSpeed / 780);
      b.sliceSpin = skillId === 'slice' && !isMisfire;
      b.slicePower = 0.45 + chargeBoost * 0.55;
      b.isServeBall = false;
      b.netCheckedThisFlight = false;
      b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : vx * 0.025;
      b.spinY = b.sliceSpin
        ? (isTop ? -forwardSpeed : forwardSpeed) * 0.04
        : (isTop ? forwardSpeed : -forwardSpeed) * 0.024;
      b.phase = isTop ? 'to_player' : 'to_opponent';
      b.bounces = 0;
      b.deadRollTimer = 0;
      if (state.online && state.online.ballHistory) {
        state.online.ballHistory.length = 0;
      }

      const isHighCharge = chargeBoost >= 0.6;
      const pctTag = isHighCharge ? ` ${Math.round(chargeBoost * 100)}%` : '';
      const isBigSmash = isMegaSmash || (skillId === 'smash' && isHighCharge);
      sfx.playPaddleHit(isSweetSpot || isHighCharge, state.rally, skillId, isTop, isBigSmash, isMisfire);
      callbacks.queueNetSfx('paddle', [
        isSweetSpot || isHighCharge,
        state.rally,
        skillId,
        !isTop,
        isBigSmash,
        isMisfire,
      ]);

      state.screenShake = isBigSmash
        ? 12.5
        : skillId === 'smash'
          ? 8
          : isHighCharge
            ? 6.5
            : isSweetSpot
              ? 4.5
              : 2.5;

      b.trail = [{ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase }];
      spawnSkillImpactFX(skillId, b.x, b.y, b.vx, b.vy, {
        chargeBoost,
        isMegaSmash,
        isMisfire,
        char,
        isTopSide: isTop,
      });
      if (callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'impact',
          sk: skillId,
          x: Math.round(b.x),
          y: Math.round(b.y),
          vx: Math.round(b.vx),
          vy: Math.round(b.vy),
          cb: Math.round(chargeBoost * 100) / 100,
          ms: isMegaSmash,
          mf: isMisfire,
          top: isTop,
        });
      }
      if (matchup.status === 'counter' && !isMisfire) {
        const fxRes = spawnCounterAuraFX(char, true);
        if (fxRes && fxRes.hitStop > 0) {
          state.hitStopTimer = Math.max(state.hitStopTimer, fxRes.hitStop);
        }
        if (callbacks.queueNetFx) {
          callbacks.queueNetFx({ t: 'counter', top: isTop });
        }
      }

      const popYOff = isTop ? 24 : -24;
      const headYOff = isTop ? -44 : -54;

      if (isMisfire) {
        callbacks.spawnPopup(b.x, b.y + popYOff, misfireTag, '#f87171', 1.04);
        if (isTop) {
          callbacks.spawnTrollPopup(
            state.player.x,
            state.player.y - 52,
            pickRandomTaunt(TROLL_LINES.playerWinPoint),
            '#fde047',
            1.1,
            false,
            'winPoint'
          );
        } else if (isDuelLike()) {
          callbacks.spawnTrollPopup(
            state.ai.x,
            state.ai.y - 44,
            pickRandomTaunt(TROLL_LINES.aiTaunt),
            '#fda4af',
            1.12,
            true,
            'quack'
          );
        }
      } else if (matchup.status === 'counter') {
        callbacks.spawnTrollPopup(
          char.x,
          char.y + headYOff,
          pickRandomTaunt(TROLL_LINES.playerCounter),
          '#fde047',
          1.24,
          isTop,
          'counter'
        );
        callbacks.spawnPopup(
          b.x,
          b.y + (isTop ? 22 : -22),
          `${matchup.label}${pctTag} (+40%⚡)`,
          '#4ade80',
          1.0
        );
      } else if (matchup.status === 'mismatch') {
        callbacks.spawnPopup(b.x, b.y + popYOff, matchup.label, '#fbbf24', 1.02);
        if (!isTop && isDuelLike() && Math.random() < 0.7) {
          callbacks.spawnTrollPopup(
            state.ai.x,
            state.ai.y - 44,
            pickRandomTaunt(TROLL_LINES.aiTaunt),
            '#fda4af',
            1.08,
            true,
            'quack'
          );
        }
      } else {
        if (skillId === 'smash') {
          callbacks.spawnPopup(
            b.x,
            b.y + popYOff,
            isHighCharge ? `🔥 MAX SMASH${pctTag}!!` : '🔥 SMASH!',
            '#fb923c',
            isHighCharge ? 1.2 : 1.1
          );
        } else if (skillId === 'lob') {
          callbacks.spawnPopup(
            b.x,
            b.y + popYOff,
            isHighCharge ? `🌈 SKY LOB${pctTag}!` : '🌈 LOB BỔNG!',
            '#34d399',
            1.08
          );
        } else if (skillId === 'slice') {
          callbacks.spawnPopup(
            b.x,
            b.y + (isTop ? 22 : -22),
            isHighCharge ? `🔪 RAZOR SLICE${pctTag}!` : '🔪 CẮT SLICE!',
            '#f472b6',
            1.06
          );
        } else if (skillId === 'spin') {
          callbacks.spawnPopup(
            b.x,
            b.y + popYOff,
            isHighCharge ? `🌀 SUPER XOÁY${pctTag}!` : '🌀 BÓNG XOÁY!',
            '#c084fc',
            1.08
          );
        } else if (skillId === 'dink') {
          callbacks.spawnPopup(
            b.x,
            b.y + (isTop ? 22 : -22),
            isHighCharge ? `🪶 DINK SẮC${pctTag}!` : '🪶 BỎ NHỎ!',
            '#38bdf8',
            1.04
          );
        } else if (isHighCharge) {
          callbacks.spawnPopup(b.x, b.y + popYOff, `⚡ POWER DRIVE${pctTag}!`, '#fde047', 1.1);
        } else if (isVolley) {
          callbacks.spawnPopup(b.x, b.y + (isTop ? 20 : -20), 'VOLLEY!', '#7dd3fc', 0.94);
        }

        if (Math.random() < 0.7 && TROLL_LINES.playerSkill[skillId]) {
          callbacks.spawnTrollPopup(
            char.x,
            char.y + headYOff,
            pickRandomTaunt(TROLL_LINES.playerSkill[skillId]),
            skill.color,
            1.06,
            isTop,
            skillId
          );
        }
      }

      callbacks.updateHUD();
      callbacks.updateStaminaAndLiveUI();
      return true;
    }

    function awardDuelPoint(winner, reasonTitle) {
      if (state.mode !== 'playing') return;

      state.stats.pointsPlayed += 1;
      state.stats.totalRallySum += state.rally;
      if (/Kitchen|lưới|giao bóng|vô-lê/i.test(reasonTitle)) {
        const faultSide = winner === 'player' ? state.stats.ai : state.stats.player;
        faultSide.faults += 1;
      }

      const playerWon = winner === 'player';
      if (playerWon) {
        state.playerScore += 1;
        state.server = 'player';
      } else {
        state.aiScore += 1;
        state.server = 'ai';
      }

      state.player.charging = false;
      state.player.chargeAmount = 0;
      state.ai.charging = false;
      state.ai.chargeAmount = 0;

      const hostName = callbacks.getHostDisplayName();
      const guestName = callbacks.getGuestDisplayName();
      sfx.playPointSound(playerWon);
      callbacks.queueNetSfx('point', [!playerWon]);

      callbacks.spawnPopup(
        CENTER_X,
        NET_Y - 18,
        playerWon
          ? `+1 ĐIỂM CHO ${hostName.toUpperCase()}! (${reasonTitle})`
          : `+1 ĐIỂM CHO ${guestName.toUpperCase()}! (${reasonTitle})`,
        playerWon ? '#e5ff5c' : '#fb7185',
        1.05
      );

      if (playerWon) {
        callbacks.spawnTrollPopup(
          state.player.x,
          state.player.y - 52,
          pickRandomTaunt(TROLL_LINES.playerWinPoint),
          '#fde047',
          1.16,
          false,
          'winPoint'
        );
      } else {
        callbacks.spawnTrollPopup(
          state.ai.x,
          state.ai.y - 44,
          pickRandomTaunt(TROLL_LINES.aiTaunt),
          '#fda4af',
          1.14,
          true,
          'aiTaunt'
        );
      }

      callbacks.updateHUD();

      const diff = Math.abs(state.playerScore - state.aiScore);
      if ((state.playerScore >= WIN_SCORE || state.aiScore >= WIN_SCORE) && diff >= 2) {
        const wonMatch = state.playerScore > state.aiScore;
        const winnerName = wonMatch ? hostName : guestName;
        state.online.lastMatchOver = {
          winner: wonMatch ? 'player' : 'ai',
          hostScore: state.playerScore,
          guestScore: state.aiScore,
          bestRally: state.bestRallyThisMatch,
          hostName,
          guestName,
          stats: {
            player: { ...state.stats.player },
            ai: { ...state.stats.ai },
            pointsPlayed: state.stats.pointsPlayed,
            totalRallySum: state.stats.totalRallySum,
          },
        };
        callbacks.triggerMatchOver(
          wonMatch ? 'CHIẾN THẮNG!' : 'THẤT BẠI!',
          `${winnerName} đã thắng trận 1v1!`,
          `Tỉ số chung cuộc: ${hostName} ${state.playerScore} - ${state.aiScore} ${guestName}`,
          wonMatch
        );
        return;
      }

      state.mode = 'point_pause';
      state.pointPauseTimer = 1.25;
    }

    return {
      getSmartAutoTarget,
      launchServeForSide,
      beginSideChargeOrSwing,
      releaseSideChargeOrSwing,
      requestSideSwing,
      executeSideSwing,
      trySwingHitForSide,
      setupNextServe,
      awardDuelPoint,
    };
  };
})();
