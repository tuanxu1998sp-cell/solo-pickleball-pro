(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // AI OPPONENT FACTORY (Zero DOM dependencies)
  // Real Stamina + Tactical Counter-Play + Footwork Inertia + Hard Quick Dash
  // =========================================================================
  PB.createAI = function createAI({ state, C, utils, rules, physics, sfx, vfx, callbacks }) {
    const {
      CENTER_X,
      COURT_LEFT,
      COURT_RIGHT,
      COURT_TOP,
      COURT_BOTTOM,
      NET_Y,
      TOP_NVZ_Y,
      BOT_NVZ_Y,
      AI_READY_Y,
      AI_HOME_Y,
      GRAVITY,
      HEIGHT_SMASH_Z,
      MAX_STAMINA,
      STAMINA_REGEN_IDLE,
      STAMINA_DRAIN_RUN,
      STAMINA_REGEN_DELAY,
      AI_PRESETS,
      SKILLS,
      TROLL_LINES,
    } = C;

    const { pickRandomTaunt } = utils;
    const { getSpeedMultForStamina, evaluateMatchup, resolveSwingSide, evaluatePowerZone, isLandingOutOfBounds } = rules;
    const { predictBallLanding, triggerCharDash } = physics;
    const { spawnSkillImpactFX, spawnCounterAuraFX } = vfx;

    function executeAIShot(preset) {
      const ai = state.ai;
      const b = state.ball;

      const aiTired = ai.stamina < 28;
      const isPopUp = aiTired ? Math.random() < 0.36 : Math.random() < preset.popUpChance;
      let aiSkillId = 'drive';

      if (aiTired) {
        aiSkillId = Math.random() < 0.65 ? 'dink' : 'lob';
      } else if (!isPopUp && Math.random() < preset.counterIQ) {
        if (b.z >= HEIGHT_SMASH_Z || b.shotType === 'lob') {
          aiSkillId = 'smash';
        } else if (b.shotType === 'smash') {
          aiSkillId = 'dink';
        } else if (b.shotType === 'slice') {
          aiSkillId = 'spin';
        } else if (b.shotType === 'spin') {
          aiSkillId = 'slice';
        } else if (b.shotType === 'dink') {
          aiSkillId = Math.random() < 0.55 ? 'dink' : 'lob';
        }
      } else if (!isPopUp) {
        const roll = Math.random();
        if (roll < 0.25) aiSkillId = 'dink';
        else if (roll < 0.45) aiSkillId = 'spin';
        else if (roll < 0.62) aiSkillId = 'slice';
      }

      const skill = SKILLS[aiSkillId];
      const playerNearKitchen = state.player.y < BOT_NVZ_Y + 42;
      const aiMatchup = evaluateMatchup(b.shotType, b.shotPower, aiSkillId, b.z, playerNearKitchen);
      const aiMisfire = ai.stamina < skill.cost && aiSkillId !== 'dink';
      ai.stamina = Math.max(
        0,
        ai.stamina - skill.cost * (aiMatchup.status === 'counter' ? 0.55 : 0.9)
      );
      ai.regenDelay = STAMINA_REGEN_DELAY;

      const aiSwingSide = resolveSwingSide(ai, b.x, true);
      const isBackhand = aiSwingSide === 'backhand';
      const aiSwingType =
        aiMatchup.status === 'counter' && !aiMisfire && aiSkillId === 'dink' ? 'counter' : aiSkillId;
      const aiSwingDur = ((C.SWING_DURATIONS && C.SWING_DURATIONS[aiSwingType]) || 0.23) * (isBackhand ? 0.92 : 1.0);
      ai.swingDuration = aiSwingDur;
      ai.swingTimer = aiSwingDur;
      ai.swingCooldown = isBackhand ? 0.3 : 0.34;
      ai.swingDir = b.x >= ai.x ? 1 : -1;
      ai.handSide = ai.swingDir;
      ai.swingSkill = aiSkillId;
      ai.swingType = aiSwingType;
      ai.swingSide = aiSwingSide;
      ai.hitFlash = 1;
      b.lastHitTime = state.time;
      state.rallyShots += 1;

      const openSide = state.player.x < CENTER_X ? 1 : -1;
      let aimX = CENTER_X + openSide * (55 + Math.random() * 90) + (Math.random() - 0.5) * 60;
      aimX = Math.max(COURT_LEFT + 30, Math.min(COURT_RIGHT - 30, aimX));
      if (aiMisfire) {
        aimX += (Math.random() < 0.5 ? -1 : 1) * 95;
      }

      // AI selects realistic power on the same 4-zone scale (smart enough to stay mostly Safe/Sweet, occasional human error on Easy/tired)
      let aiPower;
      if (aiSkillId === 'dink') {
        aiPower = 0.28 + Math.random() * 0.24;
      } else if (state.difficulty === 'hard') {
        aiPower = aiTired ? 0.34 + Math.random() * 0.38 : 0.64 + Math.random() * 0.25;
      } else if (state.difficulty === 'easy') {
        const errRoll = Math.random();
        if (errRoll < 0.06) aiPower = 0.16 + Math.random() * 0.07; // occasional weak net error
        else if (errRoll > 0.94) aiPower = 0.92 + Math.random() * 0.06; // occasional overpower out
        else aiPower = 0.34 + Math.random() * 0.38;
      } else {
        const errRoll = Math.random();
        if (aiTired && errRoll < 0.05) aiPower = 0.18 + Math.random() * 0.06;
        else if (errRoll > 0.97) aiPower = 0.91 + Math.random() * 0.05;
        else aiPower = 0.44 + Math.random() * 0.42;
      }
      const aiDistToNet = Math.max(40, NET_Y - b.y);
      const aiPowerEval = evaluatePowerZone(aiPower, aiSkillId, {
        distToNet: aiDistToNet,
        ballZ: b.z,
        isServe: false,
      });
      ai.lastShotPower = aiPower;
      ai.lastShotZone = aiPowerEval.zone;
      ai.lastShotTimer = 0.95;

      let targetLandY = isPopUp
        ? BOT_NVZ_Y + 60
        : aiSkillId === 'dink'
          ? BOT_NVZ_Y - 26
          : aiSkillId === 'lob'
            ? COURT_BOTTOM - 38
            : aiSkillId === 'smash'
              ? COURT_BOTTOM - 54
              : COURT_BOTTOM - 120;

      if (!isPopUp && aiPowerEval.zone === 'sweet' && aiSkillId !== 'dink') {
        targetLandY = Math.max(targetLandY, COURT_BOTTOM - 36);
      } else if (!isPopUp && aiPowerEval.zone === 'overpower' && aiPowerEval.overshootPx > 0) {
        targetLandY = COURT_BOTTOM + aiPowerEval.overshootPx;
      }

      const rallyBoost = Math.min(state.rally * 7, 130);
      const backhandPaceMult =
        isBackhand && (aiSkillId === 'drive' || aiSkillId === 'smash' || aiSkillId === 'spin') ? 0.95 : 1.0;
      const forwardSpeed = isPopUp
        ? 295
        : Math.max(
            265,
            Math.min(
              670,
              (395 + rallyBoost) *
                preset.returnPace *
                aiPowerEval.speedMult *
                backhandPaceMult *
                (aiSkillId === 'dink' || aiSkillId === 'lob'
                  ? 0.68
                  : aiSkillId === 'smash'
                    ? 1.24
                    : 1.0)
            )
          );

      const distY = Math.max(150, targetLandY - b.y);
      const flightTime = distY / forwardSpeed;

      b.vx = Math.max(-320, Math.min(320, (aimX - b.x) / Math.max(0.35, flightTime)));
      b.vy = forwardSpeed;

      let vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.28, flightTime);
      if (!isPopUp && aiPowerEval.forceNetClip) {
        const tNet = Math.max(0.14, aiDistToNet / forwardSpeed);
        vz = (aiPowerEval.netTargetZ - b.z + 0.5 * GRAVITY * tNet * tNet) / tNet;
      } else if (isPopUp || aiSkillId === 'lob') {
        vz = Math.max(460, vz * 1.15);
      } else if (aiSkillId === 'slice') {
        const tNet = Math.max(0.14, aiDistToNet / forwardSpeed);
        vz = ((aiPowerEval.netTargetZ || 44) - b.z + 0.5 * GRAVITY * tNet * tNet) / tNet;
      }

      b.vz = Math.max(165, Math.min(590, vz));
      b.shotType = isPopUp ? 'lob' : aiSkillId;
      b.shotPower = Math.min(1, forwardSpeed / 650);
      b.sliceSpin = aiSkillId === 'slice';
      b.isServeBall = false;
      b.netCheckedThisFlight = false;
      b.curveAccelX = aiSkillId === 'spin' ? openSide * 310 : 0;
      b.spinX = b.vx * 0.024;
      b.spinY = b.vy * 0.024;
      b.phase = 'to_player';
      b.bounces = 0;
      b.deadRollTimer = 0;

      sfx.playPaddleHit(aiSkillId === 'smash', state.rally, aiSkillId, true, false, aiMisfire);
      b.trail = [{ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase }];
      if (aiSkillId === 'smash' && !aiMisfire) {
        state.screenShake = Math.max(state.screenShake, 6.5);
      }
      spawnSkillImpactFX(b.shotType, b.x, b.y, b.vx, b.vy, {
        chargeBoost: aiPower,
        isMegaSmash: aiSkillId === 'smash' && aiMatchup.status === 'counter' && !aiMisfire,
        isMisfire: aiMisfire,
        char: ai,
        isTopSide: true,
      });
      if (aiSkillId === 'smash' && !aiMisfire && !isPopUp) {
        state.stats.ai.smashes += 1;
      }
      if (aiMatchup.status === 'counter' && !aiMisfire && !isPopUp) {
        state.stats.ai.counters += 1;
        const fxRes = spawnCounterAuraFX(ai, true);
        if (fxRes && fxRes.hitStop > 0) {
          state.hitStopTimer = Math.max(state.hitStopTimer, fxRes.hitStop);
        }
      }
      if (aiMisfire) {
        callbacks.spawnPopup(ai.x, ai.y + 38, 'AI HỤT HƠI!', '#fbbf24', 0.95);
      } else if (isPopUp) {
        callbacks.spawnPopup(ai.x, ai.y + 38, 'BÓNG CAO! BẤM E SMASH!', '#fb923c', 0.94);
      } else if (aiMatchup.status === 'counter') {
        callbacks.spawnTrollPopup(
          ai.x,
          ai.y - 44,
          pickRandomTaunt(TROLL_LINES.aiCounter),
          '#fde047',
          1.2,
          true,
          'counter'
        );
      } else {
        if (Math.random() < 0.7 && TROLL_LINES.aiSkill[aiSkillId]) {
          callbacks.spawnTrollPopup(
            ai.x,
            ai.y - 44,
            pickRandomTaunt(TROLL_LINES.aiSkill[aiSkillId]),
            '#fda4af',
            1.04,
            true,
            aiSkillId
          );
        } else if (aiSkillId === 'smash') {
          callbacks.spawnPopup(ai.x, ai.y + 38, 'AI SMASH! (Bấm Q Reset)', '#fb7185', 0.96);
        } else if (aiSkillId === 'slice') {
          callbacks.spawnPopup(ai.x, ai.y + 38, 'AI SLICE! (Bấm W Phá)', '#f472b6', 0.94);
        } else if (aiSkillId === 'spin') {
          callbacks.spawnPopup(ai.x, ai.y + 38, 'AI XOÁY! (Bấm F Cắt)', '#c084fc', 0.94);
        } else if (aiSkillId === 'dink') {
          callbacks.spawnPopup(ai.x, ai.y + 38, 'AI BỎ NHỎ!', '#38bdf8', 0.92);
        }
      }

      callbacks.updateHUD();
    }

    function updateAI(dt) {
      if (state.gameType !== 'duel') return;

      const ai = state.ai;
      const b = state.ball;
      const preset = AI_PRESETS[state.difficulty] || AI_PRESETS.medium;

      if (ai.hitFlash > 0) ai.hitFlash = Math.max(0, ai.hitFlash - dt * 5);
      if (ai.counterAuraTimer > 0) ai.counterAuraTimer = Math.max(0, ai.counterAuraTimer - dt);
      if (ai.dashCooldown > 0) ai.dashCooldown = Math.max(0, ai.dashCooldown - dt);
      if (ai.swingTimer > 0) ai.swingTimer = Math.max(0, ai.swingTimer - dt);
      if (ai.swingCooldown > 0) ai.swingCooldown = Math.max(0, ai.swingCooldown - dt);
      if (ai.regenDelay > 0) ai.regenDelay = Math.max(0, ai.regenDelay - dt);

      if (state.mode !== 'playing') return;

      ai.thinkTimer -= dt;
      if (ai.thinkTimer <= 0) {
        ai.thinkTimer = preset.reactionDelay;

        if (b.phase === 'to_opponent' && b.vy < 0) {
          const landing = predictBallLanding(b);
          const clearlyOut = isLandingOutOfBounds(landing, { isTopSide: true, margin: 26 });

          if (clearlyOut) {
            ai.targetX = CENTER_X;
            ai.targetY = AI_READY_Y;
          } else {
            let targetX = landing ? landing.x : b.x;
            let targetY = landing ? landing.y - 18 : 175;

            const mustWaitBounce = state.proRules && state.rallyShots < 2 && b.bounces === 0;
            if (mustWaitBounce && landing) {
              targetY = Math.min(TOP_NVZ_Y - 14, landing.y - 22);
            } else if (state.proRules && b.bounces === 0 && targetY > TOP_NVZ_Y - 12) {
              targetY = TOP_NVZ_Y - 14;
            }

            const jitter = (Math.random() - 0.5) * preset.aimError;
            ai.targetX = Math.max(COURT_LEFT - 20, Math.min(COURT_RIGHT + 20, targetX + jitter));
            ai.targetY = Math.max(COURT_TOP + 18, Math.min(NET_Y - 46, targetY));

            if (
              preset.canDash &&
              ai.stamina > 34 &&
              ai.dashCooldown <= 0 &&
              ai.dashTimer <= 0 &&
              Math.hypot(ai.targetX - ai.x, ai.targetY - ai.y) > 138
            ) {
              triggerCharDash(ai, ai.targetX - ai.x, ai.targetY - ai.y, true);
            }
          }
        } else {
          const aggroY = b.shotType === 'dink' ? TOP_NVZ_Y - 20 : AI_HOME_Y;
          ai.targetX = CENTER_X + (state.player.x - CENTER_X) * 0.25;
          ai.targetY = aggroY;
        }
      }

      const speedMult = getSpeedMultForStamina(ai.stamina);
      if (ai.dashTimer > 0) {
        ai.dashTimer = Math.max(0, ai.dashTimer - dt);
        const dashSpd = preset.speed * Math.max(0.8, speedMult) * 1.75;
        ai.vx = ai.dashDirX * dashSpd;
        ai.vy = ai.dashDirY * dashSpd;
      } else {
        const maxAiSpeed = preset.speed * speedMult;
        const dx = ai.targetX - ai.x;
        const dy = ai.targetY - ai.y;
        const dist = Math.hypot(dx, dy);

        let desiredVx = 0;
        let desiredVy = 0;
        if (dist > 6) {
          const slowFactor = Math.min(1, dist / 45);
          desiredVx = (dx / dist) * maxAiSpeed * slowFactor;
          desiredVy = (dy / dist) * maxAiSpeed * slowFactor;
        }

        const dvx = desiredVx - ai.vx;
        const dvy = desiredVy - ai.vy;
        const dvLen = Math.hypot(dvx, dvy);
        const maxDv = preset.accel * dt;
        if (dvLen > maxDv && dvLen > 0) {
          ai.vx += (dvx / dvLen) * maxDv;
          ai.vy += (dvy / dvLen) * maxDv;
        } else {
          ai.vx = desiredVx;
          ai.vy = desiredVy;
        }
      }

      const prevX = ai.x;
      const prevY = ai.y;
      ai.x += ai.vx * dt;
      ai.y += ai.vy * dt;

      ai.x = Math.max(COURT_LEFT - 32, Math.min(COURT_RIGHT + 32, ai.x));
      ai.y = Math.max(COURT_TOP + 16, Math.min(NET_Y - 44, ai.y));

      const moved = Math.hypot(ai.x - prevX, ai.y - prevY);
      const aiSpeed = moved / Math.max(dt, 0.004);
      ai.walkPhase += moved * 0.14;

      if (aiSpeed > 95) {
        ai.stamina = Math.max(0, ai.stamina - STAMINA_DRAIN_RUN * 0.92 * dt);
        ai.regenDelay = Math.max(ai.regenDelay, 0.22);
      } else if (ai.regenDelay <= 0) {
        ai.stamina = Math.min(MAX_STAMINA, ai.stamina + STAMINA_REGEN_IDLE * 0.92 * dt);
      }

      if (b.phase === 'to_opponent' && ai.swingTimer <= 0) {
        ai.swingSide = resolveSwingSide(ai, b.x, true);
        ai.handSide = b.x >= ai.x ? 1 : -1;
      }

      const targetTilt = Math.max(-0.22, Math.min(0.22, ai.vx * 0.0005));
      ai.tilt += (targetTilt - ai.tilt) * (1 - Math.exp(-15 * dt));

      const aiMustBounce = state.proRules && state.rallyShots < 2 && b.bounces === 0;
      const aiKitchenBlock = state.proRules && b.bounces === 0 && ai.y > TOP_NVZ_Y + 4;
      if (
        b.phase === 'to_opponent' &&
        !aiMustBounce &&
        !aiKitchenBlock &&
        ai.swingCooldown <= 0 &&
        state.time - b.lastHitTime > 0.22 &&
        b.y < NET_Y - 12 &&
        b.z <= 125
      ) {
        const ballDx = b.x - ai.x;
        const ballDy = b.y - ai.y;
        if (Math.abs(ballDx) <= 52 && ballDy >= -24 && ballDy <= 56) {
          executeAIShot(preset);
        }
      }
    }

    return {
      updateAI,
      executeAIShot,
    };
  };
})();
