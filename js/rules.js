(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // GAMEPLAY RULES, BOUNDS, REACH & COUNTER MATRIX FACTORY (Zero DOM access)
  // =========================================================================
  PB.createRules = function createRules({ state, C, perspective }) {
    function getStaminaTier(stamina) {
      if (stamina < 15) return 'exhausted'; // 50% speed, high misfire risk
      if (stamina < 35) return 'low'; // 76% speed, mild fatigue
      return 'fresh'; // 100% speed
    }

    function getSpeedMultForStamina(stamina) {
      const tier = getStaminaTier(stamina);
      if (tier === 'exhausted') return 0.5;
      if (tier === 'low') return 0.76;
      return 1.0;
    }

    function getHeightZone(z) {
      if (z >= C.HEIGHT_SMASH_Z) return 'high';
      if (z < C.HEIGHT_LOW_Z) return 'low';
      return 'mid';
    }

    // Evaluate Skill Counter-Play Matrix
    // Returns { status: 'counter' | 'mismatch' | 'neutral', label: string }
    function evaluateMatchup(incomingType, incomingPower, chosenSkill, ballZ, opponentNearKitchen) {
      const heightZone = getHeightZone(ballZ);

      // 1. Positive Counters (Khắc chế chuẩn -> hoàn 40% thể lực + độ chuẩn cao)
      if (chosenSkill === 'smash' && (incomingType === 'lob' || heightZone === 'high')) {
        return { status: 'counter', label: '🔥 KHẮC CHẾ LOB / BÓNG CAO!' };
      }
      if (
        chosenSkill === 'dink' &&
        (incomingType === 'smash' || (incomingType === 'drive' && incomingPower > 0.65))
      ) {
        return { status: 'counter', label: '🛡️ RESET SMASH CHUẨN!' };
      }
      if (chosenSkill === 'spin' && incomingType === 'slice') {
        return { status: 'counter', label: '🌀 TOPSPIN PHÁ SLICE!' };
      }
      if (chosenSkill === 'slice' && incomingType === 'spin') {
        return { status: 'counter', label: '🔪 SLICE CẮT XOÁY!' };
      }
      if (chosenSkill === 'lob' && (incomingType === 'dink' || opponentNearKitchen)) {
        return { status: 'counter', label: '🌈 LOB VƯỢT ĐẦU LƯỚI!' };
      }

      // 2. Mismatches (Bị khắc chế -> dễ đập lưới, OUT hoặc bật Pop-up)
      if ((chosenSkill === 'smash' || chosenSkill === 'drive') && incomingType === 'slice' && ballZ < 48) {
        return { status: 'mismatch', label: '⚠️ BỊ SLICE KÉO CHÚI LƯỚI!' };
      }
      if (chosenSkill === 'smash' && (incomingType === 'dink' || heightZone === 'low')) {
        return { status: 'mismatch', label: '⚠️ BÓNG THẤP — KHÓ SMASH!' };
      }
      if (chosenSkill === 'smash' && incomingType === 'smash' && ballZ < C.HEIGHT_SMASH_Z) {
        return { status: 'mismatch', label: '⚠️ PHẢN SMASH MẤT KIỂM SOÁT!' };
      }

      return { status: 'neutral', label: '' };
    }

    function getRecommendedCounterForPlayer() {
      const b = state.ball;
      const { mirrored, incomingPhase } = perspective.getPerspective();
      if (state.mode !== 'playing' || b.phase !== incomingPhase) return null;

      if (b.z >= C.HEIGHT_SMASH_Z || b.shotType === 'lob') {
        return { skill: 'smash', text: 'E Đập Smash (Bóng cao!)' };
      }
      if (b.shotType === 'smash') {
        return { skill: 'dink', text: 'Q Bỏ Nhỏ (Reset Smash)' };
      }
      if (b.shotType === 'slice') {
        return { skill: 'spin', text: 'W Bóng Xoáy (Phá Slice)' };
      }
      if (b.shotType === 'spin') {
        return { skill: 'slice', text: 'F Cắt Slice (Đè Xoáy)' };
      }
      const oppNearKitchen = mirrored
        ? state.player.y < C.BOT_NVZ_Y + 35
        : perspective.isDuelLike() && state.ai.y > C.TOP_NVZ_Y - 35;
      if (b.shotType === 'dink' || oppNearKitchen) {
        return { skill: 'lob', text: 'R Lob Bổng (Qua đầu đối thủ)' };
      }
      return { skill: 'drive', text: 'Space / Q W E R F tự do' };
    }

    function isSkillBlockedForServe(skillId, forGuestOnHost = false) {
      if (!perspective.isDuelLike() || state.mode !== 'serve_ready' || !state.proRules) return false;
      if (state.gameType === 'online') {
        const isGuestServing = state.server === 'ai';
        if (forGuestOnHost && !isGuestServing) return false;
        if (!forGuestOnHost && perspective.isMirroredView() && !isGuestServing) return false;
        if (!forGuestOnHost && !perspective.isMirroredView() && isGuestServing) return false;
      }
      return skillId === 'smash' || skillId === 'dink';
    }

    function getAthleteBounds(isTopSide = false) {
      if (isTopSide) {
        return {
          minX: 46,
          maxX: C.LOGICAL_W - 46,
          minY: 28,
          maxY: C.NET_Y - 36,
        };
      }
      if (perspective.isDuelLike()) {
        return {
          minX: 46,
          maxX: C.LOGICAL_W - 46,
          minY: C.NET_Y + 36,
          maxY: C.LOGICAL_H - 28,
        };
      }
      return {
        minX: 46,
        maxX: C.LOGICAL_W - 46,
        minY: C.WALL_BOTTOM + 44,
        maxY: C.LOGICAL_H - 28,
      };
    }

    function clampAthletePosition(x, y, isTopSide = false) {
      const b = getAthleteBounds(isTopSide);
      return {
        x: Math.max(b.minX, Math.min(b.maxX, x)),
        y: Math.max(b.minY, Math.min(b.maxY, y)),
      };
    }

    // Unified paddle swing reach check for both bottom player (isTopSide=false) and top guest (isTopSide=true)
    // Optional ballOverride allows Host lag-compensated reach check from ballHistory without widening hitbox
    function isBallInSwingReach(char, isTopSide = false, ballOverride = null) {
      const b = ballOverride || state.ball;
      const expectedPhase = isTopSide ? 'to_opponent' : 'to_player';
      if (b.phase !== expectedPhase) return false;
      if (b.z > 168) return false;
      // Prevent reaching across the net plane to strike before the ball enters striker's half
      if (perspective.isDuelLike()) {
        if (isTopSide ? b.y > C.NET_Y - 4 : b.y < C.NET_Y + 4) return false;
      }

      const dx = b.x - char.x;
      const dy = b.y - char.y;
      const reachX = 66;
      const reachYFront = 70; // toward net
      const reachYBack = 40; // behind athlete

      if (Math.abs(dx) > reachX) return false;
      // Forward is +dy for top side (toward NET_Y), -dy for bottom side (toward NET_Y)
      const forwardDy = isTopSide ? dy : -dy;
      if (forwardDy > reachYFront || forwardDy < -reachYBack) return false;

      const normX = dx / reachX;
      const normY = forwardDy > 0 ? forwardDy / reachYFront : forwardDy / reachYBack;
      return normX * normX + normY * normY <= 1.08;
    }

    // Evaluate realistic Power Meter zone & physical modifiers for a shot/serve.
    // Zones:
    //   0%  - 25%  ('weak')      : low speed & lift -> prone to hitting net (except Dink or standing near net)
    //   25% - 75%  ('safe')      : reliable net clearance & steady control
    //   75% - 90%  ('sweet')     : crisp pace & deep inside baseline
    //   90% - 100% ('overpower') : high pace & depth overshoot -> prone to sailing OUT (mitigated by Topspin dip & high Smash)
    function evaluatePowerZone(power, skillId = 'drive', opts = {}) {
      const PZ = C.POWER_ZONES || { WEAK_MAX: 0.25, SAFE_MAX: 0.75, SWEET_MAX: 0.9 };
      const p = Math.max(0, Math.min(1, Number(power) || 0));
      const distToNet = opts.distToNet !== undefined ? opts.distToNet : 260;
      const ballZ = opts.ballZ !== undefined ? opts.ballZ : 45;
      const isServe = Boolean(opts.isServe);
      const nearNet = !isServe && distToNet <= 155;

      // Dink / Drop is tuned for low-to-mid touch; low power stays soft & safe near net
      if (skillId === 'dink') {
        if (p < 0.12 && !nearNet) {
          return {
            zone: 'weak',
            label: '⚠️ QUÁ NHẸ',
            color: '#f87171',
            speedMult: 0.78,
            forceNetClip: true,
            netTargetZ: 15 + p * 40,
            overshootPx: 0,
            depthBonus: 0,
          };
        }
        if (p > PZ.SWEET_MAX) {
          const overRatio = (p - PZ.SWEET_MAX) / Math.max(0.01, 1 - PZ.SWEET_MAX);
          return {
            zone: 'overpower',
            label: '⚠️ BỎ NHỎ QUÁ TAY',
            color: '#ef4444',
            speedMult: 1.24 + overRatio * 0.18,
            forceNetClip: false,
            netTargetZ: 54,
            overshootPx: 0,
            depthBonus: 95 + overRatio * 75, // pops way past Kitchen line
          };
        }
        const isDinkSweet = p >= 0.22 && p <= 0.52;
        return {
          zone: isDinkSweet ? 'sweet' : 'safe',
          label: isDinkSweet ? '★ DINK CHUẨN' : '✓ AN TOÀN',
          color: isDinkSweet ? '#facc15' : '#22c55e',
          speedMult: 0.94 + p * 0.18,
          forceNetClip: false,
          netTargetZ: 46,
          overshootPx: 0,
          depthBonus: Math.max(0, (p - 0.52) * 85),
        };
      }

      // 1. Weak Zone (0% - 25%): under-powered -> hits net from mid/back court or serve
      if (p < PZ.WEAK_MAX) {
        const weakRatio = p / Math.max(0.01, PZ.WEAK_MAX); // 0..1 inside weak band
        if (nearNet && p >= 0.12) {
          return {
            zone: 'weak',
            label: '⚠️ NHẸ TAY',
            color: '#fb7185',
            speedMult: 0.8 + weakRatio * 0.12,
            forceNetClip: false,
            netTargetZ: 34 + weakRatio * 12,
            overshootPx: 0,
            depthBonus: -45,
          };
        }
        return {
          zone: 'weak',
          label: '⚠️ QUÁ NHẸ (RÚC LƯỚI)',
          color: '#f87171',
          speedMult: 0.72 + weakRatio * 0.16,
          forceNetClip: true,
          // 0% -> zAtNet=11, 20% -> zAtNet=19 (< NET_FAULT_Z=22!), 24% -> zAtNet=21..24 (net fault / lucky cord!)
          netTargetZ: 11 + weakRatio * 10.5,
          overshootPx: 0,
          depthBonus: -80,
        };
      }

      // 2. Safe Zone (25% - 75%): reliable clearance & steady control
      if (p < PZ.SAFE_MAX) {
        const u = (p - PZ.WEAK_MAX) / Math.max(0.01, PZ.SAFE_MAX - PZ.WEAK_MAX);
        return {
          zone: 'safe',
          label: '✓ AN TOÀN',
          color: '#22c55e',
          speedMult: 0.92 + u * 0.16,
          forceNetClip: false,
          netTargetZ: skillId === 'slice' ? 46 : 52,
          overshootPx: 0,
          depthBonus: u * 44,
        };
      }

      // 3. Sweet Spot (75% - 90%): crisp velocity & deep inside baseline
      if (p <= PZ.SWEET_MAX) {
        const u = (p - PZ.SAFE_MAX) / Math.max(0.01, PZ.SWEET_MAX - PZ.SAFE_MAX);
        return {
          zone: 'sweet',
          label: '★ SWEET SPOT!',
          color: '#facc15',
          speedMult: 1.16 + u * 0.08,
          forceNetClip: false,
          netTargetZ: skillId === 'slice' ? 44 : 49,
          overshootPx: 0,
          depthBonus: 62 + u * 20,
        };
      }

      // 4. Overpower Zone (90% - 100%): excessive speed & depth -> prone to sailing OUT!
      const overRatio = (p - PZ.SWEET_MAX) / Math.max(0.01, 1 - PZ.SWEET_MAX);
      let overshootPx = isServe ? 14 + overRatio * 48 : 26 + overRatio * 68;

      // Standing near net with full power leaves less distance to drop -> flies further OUT
      const isOverheadSmash = skillId === 'smash' && ballZ >= C.HEIGHT_SMASH_Z;
      if (nearNet && !isOverheadSmash) {
        overshootPx *= 1.38;
      }
      // Topspin Magnus dip helps pull high-power shots down inside the baseline (still outs near 97-100% or near net)
      if (skillId === 'spin') {
        overshootPx *= 0.44;
      }
      // High overhead Smash drives downward into court -> forgiving on Out
      if (isOverheadSmash) {
        overshootPx *= 0.22;
      }
      // Slice stays flatter so moderate overpower can float long
      if (skillId === 'slice') {
        overshootPx *= 0.85;
      }

      return {
        zone: 'overpower',
        label: '⚠️ QUÁ LỰC (DỄ OUT!)',
        color: '#ef4444',
        speedMult: 1.26 + overRatio * 0.16,
        forceNetClip: false,
        netTargetZ: skillId === 'slice' ? 48 : 56,
        overshootPx,
        depthBonus: 72,
      };
    }

    function getPowerZoneColor(zone) {
      if (zone === 'weak') return '#dc2626';
      if (zone === 'safe') return '#22c55e';
      if (zone === 'sweet') return '#facc15';
      if (zone === 'overpower') return '#ef4444';
      return '#94a3b8';
    }

    // Resolve Forehand vs Backhand for a right-handed athlete facing the net.
    // Bottom athlete (isTopSide=false, facing UP): right is +X (ballX > char.x -> forehand).
    // Top athlete (isTopSide=true, facing DOWN): right is -X (ballX < char.x -> forehand).
    // Near body center (|relRight| <= 12): flexibly favors backhand block when jammed or moving right.
    function resolveSwingSide(char, ballX, isTopSide = false) {
      const relRight = isTopSide ? char.x - ballX : ballX - char.x;
      if (relRight > 12) return 'forehand';
      if (relRight < -12) return 'backhand';
      const relVx = isTopSide ? -(char.vx || 0) : char.vx || 0;
      if (relVx > 35) return 'backhand';
      if (relVx < -35) return 'forehand';
      return relRight <= 4 ? 'backhand' : 'forehand';
    }

    // Unified predicted landing out-of-bounds check (world coordinates)
    function isLandingOutOfBounds(landing, { isTopSide = false, margin = 26 } = {}) {
      if (!landing || !perspective.isDuelLike() || state.ball.bounces !== 0) return false;
      if (landing.x < C.COURT_LEFT - margin || landing.x > C.COURT_RIGHT + margin) return true;
      return isTopSide
        ? landing.y < C.COURT_TOP - margin
        : landing.y > C.COURT_BOTTOM + margin;
    }

    return {
      getStaminaTier,
      getSpeedMultForStamina,
      getHeightZone,
      evaluateMatchup,
      getRecommendedCounterForPlayer,
      isSkillBlockedForServe,
      getAthleteBounds,
      clampAthletePosition,
      isBallInSwingReach,
      resolveSwingSide,
      evaluatePowerZone,
      getPowerZoneColor,
      isLandingOutOfBounds,
    };
  };
})();
