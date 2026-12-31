(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // GAME STATE FACTORY (Zero DOM dependencies)
  // =========================================================================
  PB.createStateModule = function createStateModule({ C, utils }) {
    function createEmptySideStats() {
      return {
        counters: 0,
        smashes: 0,
        faults: 0,
        maxShotKmh: 0,
      };
    }

    function createEmptyStats() {
      return {
        player: createEmptySideStats(),
        ai: createEmptySideStats(),
        pointsPlayed: 0,
        totalRallySum: 0,
      };
    }

    function createAthleteState({ x, y, extra = null }) {
      const base = {
        x,
        y,
        vx: 0,
        vy: 0,
        stamina: C.MAX_STAMINA,
        regenDelay: 0,
        walkPhase: 0,
        handSide: 1, // +1 right (forehand), -1 left (backhand)
        tilt: 0,
        charging: false,
        chargeStartMs: 0,
        chargeAmount: 0,
        chargeSkill: 'drive',
        chargeKeyCode: null,
        lastShotPower: 0,
        lastShotZone: '',
        lastShotTimer: 0,
        swingTimer: 0,
        swingDuration: 0.23,
        swingActiveWindow: 0.17,
        swingCooldown: 0,
        swingDir: 1,
        swingSkill: 'drive',
        swingType: 'drive',
        swingSide: 'forehand',
        swingCharge: 0,
        swingHitApplied: false,
        swingBufferTimer: 0,
        swingBufferSkill: 'drive',
        swingBufferCharge: 0,
        hitFlash: 0,
        counterAuraTimer: 0,
        dashTimer: 0,
        dashCooldown: 0,
        dashDirX: 0,
        dashDirY: 0,
      };
      return extra ? Object.assign(base, extra) : base;
    }

    function resetAthlete(char, { resetVelocity = false, resetTilt = false, resetChargeKey = true } = {}) {
      if (resetVelocity) {
        char.vx = 0;
        char.vy = 0;
      }
      if (resetTilt) {
        char.tilt = 0;
      }
      char.stamina = C.MAX_STAMINA;
      char.charging = false;
      char.chargeAmount = 0;
      char.lastShotPower = 0;
      char.lastShotZone = '';
      char.lastShotTimer = 0;
      if (resetChargeKey) {
        char.chargeKeyCode = null;
      }
      char.swingTimer = 0;
      char.swingDuration = 0.23;
      char.swingCooldown = 0;
      char.swingSkill = 'drive';
      char.swingType = 'drive';
      char.swingSide = 'forehand';
      char.swingHitApplied = false;
      char.swingBufferTimer = 0;
      char.swingBufferCharge = 0;
      char.hitFlash = 0;
      char.counterAuraTimer = 0;
      char.dashTimer = 0;
      char.dashCooldown = 0;
    }

    function createInitialState({ autoChase = false } = {}) {
      const prefs = utils.loadPrefs ? utils.loadPrefs() : {};
      return {
        gameType: 'duel', // 'duel' | 'wall' | 'online'
        proRules: true,
        winScore: prefs.winScore || C.WIN_SCORE || 11,
        courtTheme: prefs.courtTheme || 'pro_blue',
        hapticEnabled: prefs.hapticEnabled !== false,
        showMobileDashButton: Boolean(C.SHOW_MOBILE_DASH_BUTTON), // false = hidden on mobile; slide/dash runs via smart joystick gesture
        autoGestureDash:
          prefs.autoGestureDash !== undefined
            ? Boolean(prefs.autoGestureDash)
            : C.AUTO_GESTURE_DASH_ENABLED !== false,
        difficulty:
          prefs.difficulty && C.AI_PRESETS && C.AI_PRESETS[prefs.difficulty]
            ? prefs.difficulty
            : 'medium',
        careerStats: utils.loadCareerStats
          ? utils.loadCareerStats()
          : { wins: 0, losses: 0, streak: 0, bestStreak: 0 },
        mode: 'start', // 'start' | 'serve_ready' | 'playing' | 'point_pause' | 'gameover'
        paused: false,
        stats: createEmptyStats(),

        // Scoring
        playerScore: 0,
        aiScore: 0,
        server: 'player',
        serveSide: 1,
        serveTargetBox: {
          minX: C.COURT_LEFT,
          maxX: C.CENTER_X,
          minY: C.COURT_TOP,
          maxY: C.TOP_NVZ_Y,
        },
        rally: 0,
        rallyShots: 0,
        bestRallyThisMatch: 0,
        highScore: utils.loadHighScore(),
        newRecordThisRun: false,

        // Timing & FX
        time: 0,
        gameOverTime: -10,
        pointPauseTimer: 0,
        screenShake: 0,
        hitStopTimer: 0,
        visualHitStopTimer: 0,
        visualHitStopRenderFirst: false,
        counterFlash: 0,
        ballFxTimer: 0,
        netShake: 0,
        netCordFlash: { alpha: 0, x: C.CENTER_X },
        kitchenFaultFlash: 0,
        wallFlash: { alpha: 0, x: C.CENTER_X, color: '#e5ff5c' },
        wallTarget: { x: C.CENTER_X, width: 92, hitFlash: 0, hits: 0, streak: 0 },

        // Input (4 Arrow movement + 360° Floating Joystick + Quick Dash + QWERF + Space + Mobile Auto-Chase)
        keys: Object.create(null),
        analogMove: { active: false, holding: false, dx: 0, dy: 0 },
        lastMoveTap: { code: null, timeMs: 0 },
        autoChase: typeof prefs.autoChase === 'boolean' ? prefs.autoChase : Boolean(autoChase),
        showMovementGuide: prefs.showMovementGuide !== false,
        lastSmartTarget: { x: C.CENTER_X, y: 180, color: '#e5ff5c', alpha: 0 },

        armedSkill: 'drive',
        recommendedCounter: null,
        playerProfile: utils.loadPlayerProfile(),

        // Online 2-Player P2P State (Host authoritative 640x860 + Guest 180° Camera Mirroring)
        online: {
          role: null, // 'host' | 'guest' | null
          roomCode: '',
          lastRoomCode: '',
          connected: false,
          transport: null, // 'bc' | 'peer' | null
          peer: null,
          conn: null,
          stateConn: null,
          bc: null,
          peerFallbackTimer: null,
          sendSeq: 0,
          lastSeq: 0,
          inputSeq: 0,
          lastInputSeq: 0,
          lastSentDx: 0,
          lastSentDy: 0,
          matchOverSent: false,
          localRematchReady: false,
          peerRematchReady: false,
          guestProfile: {
            name: 'Khách',
            jersey: 'crimson',
            headgear: 'black_hair',
            skin: 'medium',
            paddle: 'cyan',
          },
          hostProfile: null,
          guestInput: { dx: 0, dy: 0, bias: 0, autoChase: false, manualHold: false },
          guestStrikeRange: false,
          lastStateBroadcastMs: 0,
          lastInputSendMs: 0,
          lastSentInputKey: '',
          pendingSfx: [],
          pendingFx: [],
          ballHistory: [],
          lastMatchOver: null,
          returnToLobbyFromCustomizer: false,
          pingMs: null,
          lastPingSentMs: 0,
          interp: {
            active: false,
            ballX: C.CENTER_X,
            ballY: 180,
            ballZ: 65,
            ballVx: 0,
            ballVy: 0,
            ballVz: 0,
            ballCurveX: 0,
            playerX: C.CENTER_X + 90,
            playerY: C.COURT_BOTTOM - 20,
            playerVx: 0,
            playerVy: 0,
            aiX: C.CENTER_X - 90,
            aiY: C.COURT_TOP + 22,
            aiVx: 0,
            aiVy: 0,
            extrapTime: 0,
            trailTimer: 0,
          },
        },

        // PLAYER CHARACTER (Bottom half y > 430 on Host authoritative coordinate system)
        player: createAthleteState({
          x: C.CENTER_X + 90,
          y: C.COURT_BOTTOM - 20,
        }),

        // AI / ONLINE GUEST CHARACTER (Top half y < 430 on Host authoritative coordinate system)
        ai: createAthleteState({
          x: C.CENTER_X - 90,
          y: C.COURT_TOP + 22,
          extra: {
            targetX: C.CENTER_X,
            targetY: 165,
            thinkTimer: 0,
          },
        }),

        // Pickleball
        ball: {
          x: C.CENTER_X,
          y: 180,
          prevY: 180,
          prevZ: 65,
          z: 65,
          vx: 0,
          vy: 260,
          vz: 140,
          curveAccelX: 0,
          sliceSpin: false,
          slicePower: 0.5,
          isServeBall: false,
          shotType: 'drive',
          shotPower: 0.5,
          spinX: 0,
          spinY: 0,
          rotX: 0,
          rotY: 0,
          phase: 'to_player', // 'to_player' | 'to_opponent'
          bounces: 0,
          deadRollTimer: 0,
          trail: [],
          lastHitTime: -10,
          inStrikeRange: false,
          netCheckedThisFlight: false,
          heightZone: 'mid',
        },

        ripples: [],
        particles: [],
        popups: [],
      };
    }

    return {
      createEmptyStats,
      createAthleteState,
      createInitialState,
      resetAthlete,
    };
  };
})();
