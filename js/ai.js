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
    const {
      getSpeedMultForStamina,
      evaluateMatchup,
      resolveSwingSide,
      evaluatePowerZone,
      isLandingOutOfBounds,
    } = rules;
    const { predictBallLanding, triggerCharDash } = physics;
    const { spawnSkillImpactFX, spawnCounterAuraFX } = vfx;

    // Private per-rally AI tactical state (kept out of state.ai -> zero impact on Online 1v1 sync!)
    const brain = {
      trackedShotTime: -999,
      reactionHoldTimer: 0,
      postShotHoldTimer: 0,
      shotJitterX: 0,
      shotJitterY: 0,
      wideWhiffCheckedForShot: -999,
      lastAimSide: 0,
      lastSkill: 'drive',
      readyTargetX: CENTER_X,
      readyTargetY: AI_HOME_Y,
    };

    function resetBrain() {
      brain.trackedShotTime = -999;
      brain.reactionHoldTimer = 0;
      brain.postShotHoldTimer = 0;
      brain.shotJitterX = 0;
      brain.shotJitterY = 0;
      brain.wideWhiffCheckedForShot = -999;
    }

    function randBetween(min, max) {
      return min + Math.random() * (max - min);
    }

    // Measure how much defensive pressure the AI is under at the moment of impact (0..1)
    function computeShotPressure(ai, b) {
      const incomingSpeed = Math.hypot(b.vx, b.vy);
      const deepFactor = b.y < COURT_TOP + 72 ? Math.min(1, (COURT_TOP + 72 - b.y) / 68) : 0;
      const paceFactor = incomingSpeed > 490 ? Math.min(1, (incomingSpeed - 490) / 310) : 0;
      const stretchFactor =
        Math.abs(b.x - ai.x) > 30 ? Math.min(1, (Math.abs(b.x - ai.x) - 30) / 24) : 0;
      const runSpeed = Math.hypot(ai.vx, ai.vy);
      const balanceFactor = runSpeed > 205 ? Math.min(1, (runSpeed - 205) / 230) : 0;
      const sidelineFactor =
        b.x < COURT_LEFT + 34 || b.x > COURT_RIGHT - 34 ? 0.55 : 0;
      const fatigueFactor = ai.stamina < 34 ? (34 - ai.stamina) / 34 : 0;

      return Math.min(
        1,
        deepFactor * 0.32 +
          paceFactor * 0.34 +
          stretchFactor * 0.28 +
          balanceFactor * 0.22 +
          sidelineFactor * 0.24 +
          fatigueFactor * 0.32
      );
    }

    // Choose skill according to difficulty personality + live court geometry
    function chooseAISkill(preset, ai, b, pressure, isPopUp) {
      const diff = state.difficulty;
      const aiTired = ai.stamina < 28;
      const aiNearKitchen = ai.y > TOP_NVZ_Y - 62;
      const playerNearKitchen = state.player.y < BOT_NVZ_Y + 46;
      const playerDeep = state.player.y > COURT_BOTTOM - 108;
      const highSmashBall = b.z >= (preset.smashHeightZ || HEIGHT_SMASH_Z) || b.shotType === 'lob';

      if (isPopUp) return 'drive';

      if (aiTired) {
        return Math.random() < 0.62 ? 'dink' : 'lob';
      }

      // 1. Tactical counter-play scaled by difficulty counterIQ
      if (Math.random() < preset.counterIQ) {
        if (highSmashBall && pressure < 0.72) {
          // Easy only smashes very obvious high lobs; Medium & Hard punish high balls decisively
          if (diff !== 'easy' || b.z >= HEIGHT_SMASH_Z + 14) {
            return 'smash';
          }
        }
        if (b.shotType === 'smash') {
          return 'dink';
        }
        if (b.shotType === 'slice') {
          return diff === 'easy' ? 'drive' : 'spin';
        }
        if (b.shotType === 'spin') {
          return diff === 'easy' ? 'drive' : 'slice';
        }
        if (b.shotType === 'dink') {
          if (diff === 'hard') {
            return playerNearKitchen && Math.random() < 0.58 ? 'lob' : 'dink';
          }
          if (diff === 'medium') {
            return Math.random() < 0.55 ? 'dink' : 'lob';
          }
          return Math.random() < 0.5 ? 'dink' : 'drive';
        }
      }

      // 2. Proactive style-driven choices per difficulty
      if (diff === 'hard') {
        // Hard / Pro: punish any floaty mid-high ball near the net with Smash
        if (b.z >= 52 && aiNearKitchen && b.shotType !== 'slice' && Math.random() < 0.78) {
          return 'smash';
        }
        // Punish a player hugging the Kitchen with a surprise Lob
        if (playerNearKitchen && !aiNearKitchen && Math.random() < 0.34) {
          return 'lob';
        }
        // Near-net dink pressure when player is deep or in a Kitchen duel
        if (aiNearKitchen && Math.random() < (playerDeep ? 0.44 : preset.dinkNearNetChance)) {
          return 'dink';
        }
        // Deep Topspin pressure from mid/back court
        if (Math.random() < preset.topspinBias) {
          return 'spin';
        }
        return Math.random() < 0.42 ? 'slice' : 'drive';
      }

      if (diff === 'medium') {
        // Medium: occasionally drops a smart Dink near the net or when player stays deep
        if ((aiNearKitchen || playerDeep) && Math.random() < preset.dinkNearNetChance) {
          return 'dink';
        }
        const roll = Math.random();
        if (roll < preset.topspinBias) return 'spin';
        if (roll < preset.topspinBias + 0.18) return 'slice';
        if (playerNearKitchen && roll < preset.topspinBias + 0.28) return 'lob';
        return 'drive';
      }

      // Easy: predominantly safe drives with occasional gentle dink / lob
      const easyRoll = Math.random();
      if (easyRoll < 0.64) return 'drive';
      if (easyRoll < 0.82) return 'dink';
      if (easyRoll < 0.93) return 'lob';
      return 'slice';
    }

    // Compute natural tactical ready position to recover to after hitting
    function computeReadyPosition(preset, aiSkillId) {
      const diff = state.difficulty;
      const playerDeep = state.player.y > COURT_BOTTOM - 95;
      const playerOffset = (state.player.x - CENTER_X) * (preset.shadowPlayerX || 0.2);

      let readyY = preset.recoveryY || AI_HOME_Y;
      if (diff === 'hard') {
        // Pro AI steps forward to command the Kitchen line after Dinks, Lobs, or deep pressure Topspin
        if (aiSkillId === 'dink' || (aiSkillId === 'spin' && playerDeep) || aiSkillId === 'smash') {
          readyY = TOP_NVZ_Y - 22;
        } else if (aiSkillId === 'lob') {
          readyY = TOP_NVZ_Y - 42;
        } else {
          readyY = preset.recoveryY || 222;
        }
      } else if (diff === 'medium') {
        if (aiSkillId === 'dink') {
          readyY = TOP_NVZ_Y - 36;
        } else {
          readyY = preset.recoveryY || AI_HOME_Y;
        }
      } else {
        // Easy drifts calmly back toward safe mid-back center
        readyY = preset.recoveryY || 172;
      }

      // Respect 2-bounce rule: stay well back until both return bounces complete
      if (state.proRules && state.rallyShots < 2) {
        readyY = Math.min(readyY, AI_READY_Y - 10);
      }

      const readyX = Math.max(
        COURT_LEFT + 72,
        Math.min(COURT_RIGHT - 72, CENTER_X + playerOffset)
      );
      return { x: readyX, y: Math.max(COURT_TOP + 54, Math.min(TOP_NVZ_Y - 18, readyY)) };
    }

    function executeAIShot(preset) {
      const ai = state.ai;
      const b = state.ball;
      const diff = state.difficulty;
      const pressure = computeShotPressure(ai, b);
      const aiTired = ai.stamina < 28;
      const popUpProb = Math.min(
        0.55,
        (aiTired ? preset.popUpChance + 0.16 : preset.popUpChance) +
          pressure * (diff === 'hard' ? 0.08 : diff === 'medium' ? 0.14 : 0.2)
      );
      const isPopUp = Math.random() < popUpProb;
      const aiSkillId = chooseAISkill(preset, ai, b, pressure, isPopUp);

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
      const aiSwingDur =
        ((C.SWING_DURATIONS && C.SWING_DURATIONS[aiSwingType]) || 0.23) * (isBackhand ? 0.92 : 1.0);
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

      // Directional aiming by difficulty personality (open space, angles, safe center)
      const openSide = state.player.x < CENTER_X - 14 ? 1 : state.player.x > CENTER_X + 14 ? -1 : brain.lastAimSide !== 0 ? -brain.lastAimSide : Math.random() < 0.5 ? 1 : -1;
      const edgePad = preset.edgeMargin || 40;
      let aimX = CENTER_X;

      if (diff === 'easy') {
        // Easy: aims safely into center corridor, minimal corner-hunting
        const mildBias = Math.random() < preset.openSpaceWeight ? openSide * randBetween(20, 56) : 0;
        aimX = CENTER_X + mildBias + (Math.random() - 0.5) * 86;
      } else if (diff === 'medium') {
        // Medium: steers toward open half away from player, varies depth & angles
        const useOpen = Math.random() < preset.openSpaceWeight;
        const chosenSide = useOpen ? openSide : Math.random() < 0.5 ? -1 : 1;
        aimX =
          CENTER_X +
          chosenSide * randBetween(64, 134) +
          (Math.random() - 0.5) * (44 + pressure * 28);
      } else {
        // Hard / Pro: sharp sideline angles + occasional wrong-footing when player sprints across
        const playerSprintingSide = Math.abs(state.player.vx) > 220 ? Math.sign(state.player.vx) : 0;
        const wrongFoot = playerSprintingSide !== 0 && Math.random() < 0.28;
        const targetSide = wrongFoot ? -playerSprintingSide : openSide;
        if (aiSkillId === 'smash' || aiSkillId === 'spin') {
          aimX =
            targetSide > 0
              ? randBetween(COURT_RIGHT - 62, COURT_RIGHT - edgePad)
              : randBetween(COURT_LEFT + edgePad, COURT_LEFT + 62);
        } else if (aiSkillId === 'dink') {
          aimX =
            targetSide > 0
              ? randBetween(COURT_RIGHT - 108, COURT_RIGHT - 28)
              : randBetween(COURT_LEFT + 28, COURT_LEFT + 108);
        } else {
          aimX =
            CENTER_X +
            targetSide * randBetween(96, 158) +
            (Math.random() - 0.5) * (24 + pressure * 36);
        }
      }

      // Apply sideline inaccuracy if stretched under heavy pressure or misfiring
      if (aiMisfire) {
        aimX += (Math.random() < 0.5 ? -1 : 1) * 95;
      } else if (pressure > 0.65 && Math.random() < pressure * 0.26 * (preset.errorScale || 0.5)) {
        aimX += (Math.random() < 0.5 ? -1 : 1) * (36 + pressure * 44);
      } else {
        aimX = Math.max(COURT_LEFT + edgePad, Math.min(COURT_RIGHT - edgePad, aimX));
      }
      brain.lastAimSide = aimX >= CENTER_X ? 1 : -1;
      brain.lastSkill = aiSkillId;

      // Realistic 4-zone power selection reusing POWER_ZONES & evaluatePowerZone() from rules/shot-logic!
      // Under high pressure (deep/fast/stretched/tired), AI can naturally dip into Weak (net) or Overpower (out).
      const PZ = C.POWER_ZONES || { WEAK_MAX: 0.25, SAFE_MAX: 0.75, SWEET_MAX: 0.9 };
      const errScale = preset.errorScale !== undefined ? preset.errorScale : 0.5;
      const weakErrChance = (0.04 + pressure * 0.14 + (aiTired ? 0.06 : 0)) * errScale;
      const overErrChance = (0.03 + pressure * 0.12) * errScale;
      const errRoll = Math.random();
      let aiPower;

      if (aiSkillId === 'dink') {
        if (errRoll < weakErrChance * 0.6) {
          aiPower = 0.08 + Math.random() * 0.05; // slightly too soft on dink
        } else if (errRoll > 1 - overErrChance * 0.6) {
          aiPower = 0.91 + Math.random() * 0.06; // slightly popped dink
        } else {
          aiPower = diff === 'hard' ? randBetween(0.26, 0.48) : randBetween(0.28, 0.54);
        }
      } else if (errRoll < weakErrChance) {
        // Natural under-hit error (Weak zone < 25% -> prone to clipping net!)
        aiPower = randBetween(0.14, PZ.WEAK_MAX - 0.02);
      } else if (errRoll > 1 - overErrChance) {
        // Natural over-hit error under pressure (Overpower > 90% -> prone to sailing Out!)
        aiPower = randBetween(PZ.SWEET_MAX + 0.015, 0.975);
      } else if (diff === 'hard') {
        if (aiSkillId === 'smash' || aiSkillId === 'spin') {
          aiPower = aiTired ? randBetween(0.46, 0.74) : randBetween(0.75, 0.89); // surgical Sweet Spot!
        } else {
          aiPower = aiTired ? randBetween(0.38, 0.68) : randBetween(0.62, 0.88);
        }
      } else if (diff === 'medium') {
        aiPower = aiTired ? randBetween(0.34, 0.66) : randBetween(0.46, 0.84);
      } else {
        // Easy: comfortable mid-safe range with softer returns
        aiPower = randBetween(0.3, 0.64);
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

      // Target depth tailored by difficulty & skill
      let targetLandY;
      if (isPopUp) {
        targetLandY = BOT_NVZ_Y + randBetween(42, 78);
      } else if (aiSkillId === 'dink') {
        targetLandY = diff === 'hard' ? randBetween(NET_Y + 34, BOT_NVZ_Y - 18) : randBetween(NET_Y + 48, BOT_NVZ_Y - 10);
      } else if (aiSkillId === 'lob') {
        targetLandY = diff === 'hard' ? randBetween(COURT_BOTTOM - 44, COURT_BOTTOM - 18) : randBetween(COURT_BOTTOM - 68, COURT_BOTTOM - 28);
      } else if (aiSkillId === 'smash') {
        targetLandY = diff === 'hard' ? randBetween(BOT_NVZ_Y + 54, COURT_BOTTOM - 36) : randBetween(BOT_NVZ_Y + 72, COURT_BOTTOM - 52);
      } else if (aiSkillId === 'spin') {
        // Topspin drives deep to push player behind baseline
        targetLandY =
          diff === 'hard'
            ? randBetween(COURT_BOTTOM - 58, COURT_BOTTOM - 20)
            : randBetween(COURT_BOTTOM - 96, COURT_BOTTOM - 42);
      } else if (aiSkillId === 'slice') {
        targetLandY = randBetween(BOT_NVZ_Y + 8, BOT_NVZ_Y + 95);
      } else {
        // Drive depth scales by deepDriveBias
        const goDeep = Math.random() < (preset.deepDriveBias || 0.5);
        targetLandY = goDeep
          ? randBetween(COURT_BOTTOM - 76, COURT_BOTTOM - 28)
          : randBetween(BOT_NVZ_Y + 62, COURT_BOTTOM - 96);
      }

      if (!isPopUp && aiPowerEval.zone === 'sweet' && aiSkillId !== 'dink') {
        targetLandY = Math.max(targetLandY, randBetween(COURT_BOTTOM - 46, COURT_BOTTOM - 20));
      } else if (!isPopUp && aiPowerEval.zone === 'overpower' && aiPowerEval.overshootPx > 0) {
        targetLandY = COURT_BOTTOM + aiPowerEval.overshootPx;
      } else if (!isPopUp && aiSkillId === 'dink' && aiPowerEval.depthBonus > 0) {
        targetLandY = Math.min(COURT_BOTTOM - 24, targetLandY + aiPowerEval.depthBonus);
      }

      const rallyBoost = Math.min(state.rally * 7, 130);
      const backhandPaceMult =
        isBackhand && (aiSkillId === 'drive' || aiSkillId === 'smash' || aiSkillId === 'spin') ? 0.95 : 1.0;
      const forwardSpeed = isPopUp
        ? 295
        : Math.max(
            265,
            Math.min(
              710,
              (395 + rallyBoost) *
                preset.returnPace *
                aiPowerEval.speedMult *
                backhandPaceMult *
                (aiSkillId === 'dink' || aiSkillId === 'lob'
                  ? 0.68
                  : aiSkillId === 'smash'
                    ? diff === 'hard'
                      ? 1.3
                      : 1.24
                    : aiSkillId === 'spin'
                      ? 1.05
                      : 1.0)
            )
          );

      const distY = Math.max(145, targetLandY - b.y);
      const flightTime = distY / forwardSpeed;
      const spinCurve =
        aiSkillId === 'spin' && !aiMisfire && !isPopUp
          ? brain.lastAimSide * (diff === 'hard' ? 380 : 300)
          : aiSkillId === 'slice' && !aiMisfire && !isPopUp
            ? (aimX >= b.x ? -1 : 1) * 120
            : 0;

      b.vx = Math.max(
        -360,
        Math.min(
          360,
          (aimX - b.x - 0.38 * spinCurve * flightTime * flightTime) / Math.max(0.32, flightTime)
        )
      );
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

      if (!Number.isFinite(vz)) vz = 240;
      const minAiVz =
        !isPopUp && (aiPowerEval.forceNetClip || aiSkillId === 'smash' || b.z >= HEIGHT_SMASH_Z)
          ? -220
          : 120;
      b.vz = Math.max(minAiVz, Math.min(610, vz));
      b.shotType = isPopUp ? 'lob' : aiSkillId;
      b.shotPower = Math.min(1, forwardSpeed / 650);
      b.sliceSpin = aiSkillId === 'slice' && !isPopUp;
      b.slicePower = 0.45 + aiPower * 0.55;
      b.isServeBall = false;
      b.netCheckedThisFlight = false;
      b.curveAccelX = spinCurve;
      b.spinX = spinCurve !== 0 ? Math.sign(spinCurve) * 22 : b.vx * 0.024;
      b.spinY = b.sliceSpin ? -b.vy * 0.036 : b.vy * 0.024;
      b.phase = 'to_player';
      b.bounces = 0;
      b.deadRollTimer = 0;

      // Schedule natural post-shot follow-through beat, then smoothly recover to tactical ready spot
      const readySpot = computeReadyPosition(preset, aiSkillId);
      brain.readyTargetX = readySpot.x;
      brain.readyTargetY = readySpot.y;
      brain.postShotHoldTimer = preset.postShotHold || 0.12;
      brain.trackedShotTime = b.lastHitTime;

      sfx.playPaddleHit(aiSkillId === 'smash', state.rally, aiSkillId, true, false, aiMisfire);
      b.trail = [{ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase }];
      if (aiSkillId === 'smash' && !aiMisfire) {
        state.screenShake = Math.max(state.screenShake, diff === 'hard' ? 7.5 : 6.2);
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
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);

      const ai = state.ai;
      const b = state.ball;
      const preset = AI_PRESETS[state.difficulty] || AI_PRESETS.medium;
      const diff = state.difficulty;

      if (ai.hitFlash > 0) ai.hitFlash = Math.max(0, ai.hitFlash - dt * 5);
      if (ai.lastShotTimer > 0) ai.lastShotTimer = Math.max(0, ai.lastShotTimer - dt);
      if (ai.counterAuraTimer > 0) ai.counterAuraTimer = Math.max(0, ai.counterAuraTimer - dt);
      if (ai.dashCooldown > 0) ai.dashCooldown = Math.max(0, ai.dashCooldown - dt);
      if (ai.swingTimer > 0) ai.swingTimer = Math.max(0, ai.swingTimer - dt);
      if (ai.swingCooldown > 0) ai.swingCooldown = Math.max(0, ai.swingCooldown - dt);
      if (ai.regenDelay > 0) ai.regenDelay = Math.max(0, ai.regenDelay - dt);

      if (state.mode !== 'playing') {
        resetBrain();
        return;
      }

      if (brain.postShotHoldTimer > 0) {
        brain.postShotHoldTimer = Math.max(0, brain.postShotHoldTimer - dt);
      }

      // Detect brand-new incoming shot from player -> apply natural human onset reaction delay!
      if (b.phase === 'to_opponent' && b.vy < 0 && b.lastHitTime !== brain.trackedShotTime) {
        brain.trackedShotTime = b.lastHitTime;
        const surpriseExtra =
          b.shotType === 'dink' || b.shotType === 'spin' || b.shotType === 'smash' ? 0.03 : 0;
        brain.reactionHoldTimer =
          randBetween(preset.onsetReactionMin || 0.08, preset.onsetReactionMax || 0.16) +
          surpriseExtra;
        // Lock per-shot positioning jitter once per incoming ball (eliminates robotic micro-wobble)
        brain.shotJitterX = (Math.random() - 0.5) * preset.aimError;
        brain.shotJitterY = (Math.random() - 0.5) * (preset.aimError * 0.45);
        ai.thinkTimer = 0;
      }

      if (brain.reactionHoldTimer > 0) {
        brain.reactionHoldTimer = Math.max(0, brain.reactionHoldTimer - dt);
      }

      ai.thinkTimer -= dt;
      if (ai.thinkTimer <= 0) {
        ai.thinkTimer = preset.reactionDelay;

        if (b.phase === 'to_opponent' && b.vy < 0) {
          if (brain.reactionHoldTimer > 0) {
            // Brief natural split-step / reaction pause before breaking toward the new shot
            ai.targetX = ai.x;
            ai.targetY = ai.y;
          } else {
            const landing = predictBallLanding(b);
            const clearlyOut = isLandingOutOfBounds(landing, { isTopSide: true, margin: 26 });

            if (clearlyOut) {
              ai.targetX = CENTER_X;
              ai.targetY = preset.recoveryY || AI_READY_Y;
            } else {
              let targetX = landing ? landing.x : b.x;
              let targetY = landing ? landing.y - 18 : 175;

              const mustWaitBounce = state.proRules && state.rallyShots < 2 && b.bounces === 0;
              if (mustWaitBounce && landing) {
                targetY = Math.min(TOP_NVZ_Y - 14, landing.y - 24);
              } else if (diff === 'hard' && !mustWaitBounce) {
                // Hard / Pro proactively steps up to the Kitchen line on short, soft, or floaty balls!
                const isShortOrFloaty =
                  b.shotType === 'dink' ||
                  b.shotType === 'lob' ||
                  (landing && landing.y > TOP_NVZ_Y - 68);
                if (isShortOrFloaty && b.bounces === 0) {
                  targetY = Math.max(targetY, TOP_NVZ_Y - 16);
                }
                if (state.proRules && b.bounces === 0 && targetY > TOP_NVZ_Y - 12) {
                  targetY = TOP_NVZ_Y - 14;
                }
              } else if (state.proRules && b.bounces === 0 && targetY > TOP_NVZ_Y - 12) {
                targetY = TOP_NVZ_Y - 14;
              }

              // Slightly reduce jitter once the ball gets close so AI doesn't weirdly step away at contact
              const distToBall = Math.hypot(b.x - ai.x, b.y - ai.y);
              const jitterScale = distToBall < 110 ? 0.45 : 1.0;
              ai.targetX = Math.max(
                COURT_LEFT - 20,
                Math.min(COURT_RIGHT + 20, targetX + brain.shotJitterX * jitterScale)
              );
              ai.targetY = Math.max(
                COURT_TOP + 18,
                Math.min(NET_Y - 46, targetY + brain.shotJitterY * jitterScale)
              );

              if (
                preset.canDash &&
                ai.stamina > 34 &&
                ai.dashCooldown <= 0 &&
                ai.dashTimer <= 0 &&
                Math.hypot(ai.targetX - ai.x, ai.targetY - ai.y) > 134
              ) {
                triggerCharDash(ai, ai.targetX - ai.x, ai.targetY - ai.y, true);
              }
            }
          }
        } else if (brain.postShotHoldTimer > 0) {
          // Natural follow-through pause right after striking before recovering to ready position
          ai.targetX = ai.x;
          ai.targetY = ai.y;
        } else {
          // Smoothly recover to tactical ready position (adapts dynamically to player's lateral shade)
          const liveShade = (state.player.x - CENTER_X) * (preset.shadowPlayerX || 0.2);
          ai.targetX = Math.max(
            COURT_LEFT + 72,
            Math.min(COURT_RIGHT - 72, CENTER_X + liveShade)
          );
          ai.targetY = brain.readyTargetY || preset.recoveryY || AI_HOME_Y;
        }
      }

      const speedMult = getSpeedMultForStamina(ai.stamina);
      const isRecovering = b.phase !== 'to_opponent';
      if (ai.dashTimer > 0) {
        ai.dashTimer = Math.max(0, ai.dashTimer - dt);
        const dashSpd = preset.speed * Math.max(0.8, speedMult) * 1.75;
        ai.vx = ai.dashDirX * dashSpd;
        ai.vy = ai.dashDirY * dashSpd;
      } else {
        // Slightly calmer jog when recovering to ready spot so movement looks natural & preserves stamina
        const recoverySpeedFactor = isRecovering ? (diff === 'hard' ? 0.86 : 0.74) : 1.0;
        const maxAiSpeed = preset.speed * speedMult * recoverySpeedFactor;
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
      ai.y = Math.max(28, Math.min(NET_Y - 44, ai.y));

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
          // Easy (and very rarely Medium) can slightly whiff extreme wide sideline balls when fully stretched
          const isExtremeWideStretch =
            preset.wideMissChance > 0 &&
            (b.x < COURT_LEFT + 34 || b.x > COURT_RIGHT - 34) &&
            Math.abs(ballDx) > 34 &&
            brain.wideWhiffCheckedForShot !== b.lastHitTime;
          if (isExtremeWideStretch) {
            brain.wideWhiffCheckedForShot = b.lastHitTime;
            if (Math.random() < preset.wideMissChance) {
              ai.swingDuration = 0.22;
              ai.swingTimer = 0.22;
              ai.swingCooldown = 0.42;
              ai.swingSkill = 'drive';
              ai.swingType = 'drive';
              ai.swingDir = ballDx >= 0 ? 1 : -1;
              sfx.playSwingWhoosh('drive');
              callbacks.spawnPopup(ai.x, ai.y + 38, 'AI VỚI HỤT BIÊN!', '#fbbf24', 0.92);
              return;
            }
          }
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
