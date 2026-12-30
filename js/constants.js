(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // CONSTANTS & COURT GEOMETRY (Logical: 640 x 860)
  // =========================================================================
  const LOGICAL_W = 640;
  const LOGICAL_H = 860;
  const CENTER_X = LOGICAL_W / 2; // 320

  // Full 1v1 Court
  const COURT_W = 396;
  const COURT_LEFT = (LOGICAL_W - COURT_W) / 2; // 122
  const COURT_RIGHT = COURT_LEFT + COURT_W; // 518
  const COURT_TOP = 54;
  const COURT_BOTTOM = 806;
  const COURT_H = COURT_BOTTOM - COURT_TOP; // 752
  const NET_Y = (COURT_TOP + COURT_BOTTOM) / 2; // 430
  const NVZ_DEPTH = 120; // 7 ft Non-Volley Zone (Kitchen) each side of net
  const TOP_NVZ_Y = NET_Y - NVZ_DEPTH; // 310
  const BOT_NVZ_Y = NET_Y + NVZ_DEPTH; // 550

  // Wall Drill mode
  const WALL_TOP = 18;
  const WALL_HEIGHT = 56;
  const WALL_BOTTOM = WALL_TOP + WALL_HEIGHT; // 74
  const WALL_COURT_W = 460;
  const WALL_COURT_LEFT = (LOGICAL_W - WALL_COURT_W) / 2; // 90
  const WALL_COURT_RIGHT = WALL_COURT_LEFT + WALL_COURT_W; // 550
  const WALL_COURT_BOTTOM = 670;
  const WALL_NVZ_Y = WALL_BOTTOM + 186; // 260
  const WALL_READY_Y = 580;

  // Tactical AI ready-position Y anchors
  const AI_READY_Y = 185;
  const AI_HOME_Y = 195;

  // Realistic Paddle Dimensions
  const PADDLE_BLADE_W = 38;
  const PADDLE_BLADE_H = 52;
  const PADDLE_HANDLE_W = 8.5;
  const PADDLE_HANDLE_H = 22;

  // Physics & Rules
  const GRAVITY = 1240;
  const BALL_RADIUS = 10;
  const GROUND_RESTITUTION = 0.72;
  const GROUND_FRICTION = 0.94;
  const AIR_DRAG = 0.996;
  const MAX_ALLOWED_BOUNCES = 1;
  const WIN_SCORE = 11;

  // Net & Height Thresholds
  const NET_FAULT_Z = 22;
  const NET_CORD_Z = 36;
  const HEIGHT_SMASH_Z = 66;
  const HEIGHT_LOW_Z = 28;

  // Stamina & Movement Economy
  const MAX_STAMINA = 100;
  const STAMINA_REGEN_IDLE = 21;
  const STAMINA_DRAIN_RUN = 16;
  const STAMINA_REGEN_DELAY = 0.32;
  const PLAYER_BASE_SPEED = 450;
  const MOVE_ACCEL = 5400;
  const MOVE_REVERSE_ACCEL = 8400;
  const MOVE_DECEL = 5800;
  const DPAD_DEADZONE = 0.1;
  const DPAD_SATURATE_RANGE = 0.5;
  const JOYSTICK_BASE_RADIUS = 60;
  const JOYSTICK_KNOB_RADIUS = 24;
  const JOYSTICK_MAX_RADIUS = JOYSTICK_BASE_RADIUS - JOYSTICK_KNOB_RADIUS;
  const JOYSTICK_DEADZONE = 0.08;
  const JOYSTICK_SATURATE_RATIO = 0.88;
  const JOYSTICK_RESPONSE_EXP = 0.82;
  const JOYSTICK_FOLLOW_RATIO = 1.16;
  const DASH_STAMINA_COST = 12;
  const DASH_MIN_STAMINA = 14;
  const DASH_DURATION = 0.15;
  const DASH_COOLDOWN = 0.55;
  const DASH_SPEED_MULT = 1.88;
  const SHOW_MOBILE_DASH_BUTTON = false;
  const AUTO_GESTURE_DASH_ENABLED = true;

  // VFX Caps (60FPS Mobile Budget)
  const MAX_POPUPS = 3;
  const MAX_PARTICLES = 90;
  const MAX_RIPPLES = 24;
  const MAX_TRAIL_POINTS = 22;

  const HIGH_SCORE_KEY = 'solo_pickleball_2d_high_score_v1';
  const PROFILE_STORAGE_KEY = 'solo_pickleball_profile_v1';

  // Expanded Vietnamese Troll Taunts (5–6 unique lines per category, never repeats back-to-back!)
  const TROLL_LINES = {
    playerSkill: {
      drive: [
        'Đỡ hộ cái!',
        'Nhẹ nhàng tình cảm nha!',
        'Tập thể dục đi bạn ơi!',
        'Bóng tới kìa, đừng ngủ!',
        'Giao lưu nhẹ cái nè!',
      ],
      dink: [
        'Lêu lêu chạy kịp không?',
        'Tặng trái xoài sát lưới!',
        'Cúi xuống nhặt bóng đi cưng!',
        'Nhẹ tựa lông hồng!',
        'Hụt hơi chưa?',
      ],
      spin: [
        'Chóng mặt chưa?',
        'Bóng đi đường quyền nè!',
        'Lắt léo như con lươn!',
        'Đoán xem bóng rẽ đâu?',
        'Tiền đình chưa bạn ơi?',
      ],
      smash: [
        'Ăn chảo nè!',
        'Né ra không u đầu!',
        'Tắt điện nha AI!',
        'Dán mặt xuống sân đi!',
        'Uy lực 1000 công lực!',
      ],
      lob: [
        'Ngước cổ lên trời!',
        'Hái sao đi bạn ơi!',
        'Bay lên nóc nhà!',
        'Mỏi cổ chưa?',
        'Chào tạm biệt quả bóng!',
      ],
      slice: [
        'Xì lốp rồi!',
        'Cứa nhẹ cái nè!',
        'Bóng lăn sát đất luôn!',
        'Cắt ngọt như dao lam!',
        'Nảy được mới lạ!',
      ],
    },
    aiSkill: {
      drive: [
        'Đỡ hộ cái bạn ơi!',
        'Nhẹ nhàng tình cảm nha!',
        'Tập thể dục đi bạn ơi!',
        'Bóng tới kìa, đừng ngủ!',
        'Giao lưu nhẹ cái nè!',
      ],
      dink: [
        'Lêu lêu chạy kịp không?',
        'Tặng trái xoài sát lưới!',
        'Cúi xuống nhặt bóng đi cưng!',
        'Nhẹ tựa lông hồng!',
        'Hụt hơi chưa?',
      ],
      spin: [
        'Chóng mặt chưa?',
        'Bóng đi đường quyền nè!',
        'Lắt léo như con lươn!',
        'Đoán xem bóng rẽ đâu?',
        'Tiền đình chưa bạn ơi?',
      ],
      smash: [
        'Ăn chảo nè bạn ơi!',
        'Né ra không u đầu!',
        'Tắt điện đi nha!',
        'Dán mặt xuống sân đi!',
        'Uy lực 1000 công lực!',
      ],
      lob: [
        'Ngước cổ lên trời!',
        'Hái sao đi bạn ơi!',
        'Bay lên nóc nhà!',
        'Mỏi cổ chưa?',
        'Chào tạm biệt quả bóng!',
      ],
      slice: [
        'Xì lốp rồi!',
        'Cứa nhẹ cái nè!',
        'Bóng lăn sát đất luôn!',
        'Cắt ngọt như dao lam!',
        'Nảy được mới lạ!',
      ],
    },
    playerCounter: [
      'Bắt bài rồi con trai!',
      'Đọc vị 100%!',
      'Tuổi gì qua mặt anh!',
      'Đi guốc trong bụng nha!',
      'Phản đòn cực gắt!',
    ],
    aiCounter: [
      'Bắt bài rồi nha bạn!',
      'Đọc vị 100%!',
      'Tuổi gì qua mặt AI!',
      'Đi guốc trong bụng nha!',
      'Phản đòn cực gắt!',
    ],
    aiTaunt: [
      'Gà quá bạn ơi!',
      'Cần chấp 1 tay không?',
      'Về luyện thêm đi!',
      'Dễ như ăn kẹo!',
      'Mạng lag hay tại tay?',
      'Ngủ gật à?',
    ],
    playerWinPoint: [
      'Quá đẳng cấp!',
      'Out trình hoàn toàn!',
      'Khóc đi AI ơi!',
      'Cho xin cái tuổi!',
      'Đỉnh nóc kịch trần!',
    ],
  };

  // Athlete Customization Presets
  const PROFILE_PRESETS = {
    jersey: {
      neon_green: { fill: '#22c55e', stroke: '#15803d', stripe: 'rgba(255, 255, 255, 0.85)' },
      crimson: { fill: '#b91c1c', stroke: '#7f1d1d', stripe: 'rgba(255, 255, 255, 0.85)' },
      blue: { fill: '#0284c7', stroke: '#075985', stripe: 'rgba(255, 255, 255, 0.85)' },
      orange: { fill: '#ea580c', stroke: '#9a3412', stripe: 'rgba(255, 255, 255, 0.85)' },
      white: { fill: '#f1f5f9', stroke: '#94a3b8', stripe: 'rgba(15, 23, 42, 0.55)' },
      black: { fill: '#18181b', stroke: '#52525b', stripe: 'rgba(229, 255, 92, 0.88)' },
    },
    skin: {
      light: '#fde2c8',
      medium: '#f1c29b',
      tan: '#c98a5b',
      deep: '#8d5524',
    },
    headgear: ['black_hair', 'blonde_hair', 'white_cap', 'headband'],
    paddle: {
      lime: { top: '#ecff70', mid: '#d8f83d', bot: '#9cc210', dot: '#0f172a' },
      cyan: { top: '#7dd3fc', mid: '#38bdf8', bot: '#0284c7', dot: '#ffffff' },
      pink: { top: '#f9a8d4', mid: '#f472b6', bot: '#db2777', dot: '#ffffff' },
      carbon: { top: '#0f172a', mid: '#1e334d', bot: '#0c1524', dot: '#e5ff5c' },
      purple: { top: '#c084fc', mid: '#a855f7', bot: '#7e22ce', dot: '#ffffff' },
    },
  };

  // AI Difficulty Presets (Distinct Playstyles: Easy Safe, Medium Tactical, Hard Pro)
  const AI_PRESETS = {
    easy: {
      speed: 262,
      accel: 1180,
      reactionDelay: 0.16,
      onsetReactionMin: 0.2,
      onsetReactionMax: 0.32,
      postShotHold: 0.18,
      aimError: 48,
      counterIQ: 0.28,
      returnPace: 0.86,
      popUpChance: 0.28,
      canDash: false,
      openSpaceWeight: 0.22,
      edgeMargin: 76,
      netAggro: 0.15,
      dinkNearNetChance: 0.16,
      deepDriveBias: 0.2,
      topspinBias: 0.1,
      smashHeightZ: 74,
      errorScale: 1.0,
      wideMissChance: 0.14,
      recoveryY: 172,
      shadowPlayerX: 0.1,
    },
    medium: {
      speed: 368,
      accel: 1780,
      reactionDelay: 0.09,
      onsetReactionMin: 0.11,
      onsetReactionMax: 0.19,
      postShotHold: 0.13,
      aimError: 22,
      counterIQ: 0.65,
      returnPace: 1.0,
      popUpChance: 0.16,
      canDash: false,
      openSpaceWeight: 0.72,
      edgeMargin: 44,
      netAggro: 0.5,
      dinkNearNetChance: 0.34,
      deepDriveBias: 0.68,
      topspinBias: 0.32,
      smashHeightZ: 66,
      errorScale: 0.52,
      wideMissChance: 0.03,
      recoveryY: 196,
      shadowPlayerX: 0.24,
    },
    hard: {
      speed: 448,
      accel: 2350,
      reactionDelay: 0.045,
      onsetReactionMin: 0.055,
      onsetReactionMax: 0.105,
      postShotHold: 0.09,
      aimError: 10,
      counterIQ: 0.88,
      returnPace: 1.12,
      popUpChance: 0.08,
      canDash: true,
      openSpaceWeight: 0.94,
      edgeMargin: 24,
      netAggro: 0.9,
      dinkNearNetChance: 0.36,
      deepDriveBias: 0.86,
      topspinBias: 0.62,
      smashHeightZ: 56,
      errorScale: 0.22,
      wideMissChance: 0,
      recoveryY: 222,
      shadowPlayerX: 0.34,
    },
  };

  // Realistic Power Meter Zones (0-25% Weak/Net, 25-75% Safe, 75-90% Sweet Spot, 90-100% Overpower/Out)
  // Set SHOW_POWER_BAR_UI = true to reveal the right-side vertical debug/training meter.
  const SHOW_POWER_BAR_UI = false;
  const POWER_ZONES = {
    WEAK_MAX: 0.25,
    SAFE_MAX: 0.75,
    SWEET_MAX: 0.9,
    DEFAULT_TAP_POWER: 0.5,
    DINK_TAP_POWER: 0.36,
    CHARGE_RAMP_SEC: 0.82,
  };

  // Distinct swing animation durations (seconds) per skill & counter
  const SWING_DURATIONS = {
    drive: 0.23,
    dink: 0.24,
    spin: 0.26,
    smash: 0.25,
    lob: 0.34,
    slice: 0.27,
    counter: 0.19,
  };

  // 6 Authentic Pickleball Skills (Q W E R F + Space)
  const SKILLS = {
    drive: {
      id: 'drive',
      keyLabel: 'Space',
      label: 'Đánh Thường',
      color: '#e5ff5c',
      cost: 8,
      speedMult: 1.0,
      curveAccel: 0,
      soundPitch: 460,
    },
    dink: {
      id: 'dink',
      keyLabel: 'Q',
      label: 'Bỏ Nhỏ (Dink)',
      color: '#38bdf8',
      cost: 4,
      speedMult: 0.64,
      curveAccel: 0,
      soundPitch: 350,
    },
    spin: {
      id: 'spin',
      keyLabel: 'W',
      label: 'Bóng Xoáy',
      color: '#c084fc',
      cost: 18,
      speedMult: 1.06,
      curveAccel: 490,
      soundPitch: 540,
    },
    smash: {
      id: 'smash',
      keyLabel: 'E',
      label: 'Đập Smash',
      color: '#fb923c',
      cost: 28,
      speedMult: 1.44,
      curveAccel: 0,
      soundPitch: 660,
    },
    lob: {
      id: 'lob',
      keyLabel: 'R',
      label: 'Lob Bổng',
      color: '#34d399',
      cost: 18,
      speedMult: 0.62,
      curveAccel: 0,
      soundPitch: 390,
    },
    slice: {
      id: 'slice',
      keyLabel: 'F',
      label: 'Cắt Slice',
      color: '#f472b6',
      cost: 14,
      speedMult: 0.94,
      curveAccel: 140,
      soundPitch: 510,
    },
  };

  // Precomputed 3D unit-sphere holes
  const PICKLEBALL_HOLES = (() => {
    const dirs = [];
    const count = 26;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      dirs.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }
    return dirs;
  })();

  const lastTauntByList = new WeakMap();

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  // Remembers the previous pick per list so the exact same taunt NEVER appears twice in a row!
  function pickRandomTaunt(list) {
    if (!Array.isArray(list) || list.length === 0) return '';
    if (list.length === 1) return list[0];
    const prevIdx = lastTauntByList.get(list);
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prevIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    lastTauntByList.set(list, idx);
    return list[idx];
  }

  function getDefaultProfile() {
    return {
      name: 'Bạn',
      jersey: 'blue',
      headgear: 'white_cap',
      skin: 'medium',
      paddle: 'carbon',
    };
  }

  function loadPlayerProfile() {
    const def = getDefaultProfile();
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      const cleanName =
        typeof parsed.name === 'string' && parsed.name.trim().length > 0
          ? parsed.name.trim().slice(0, 16)
          : def.name;
      return {
        name: cleanName,
        jersey: PROFILE_PRESETS.jersey[parsed.jersey] ? parsed.jersey : def.jersey,
        headgear: PROFILE_PRESETS.headgear.includes(parsed.headgear) ? parsed.headgear : def.headgear,
        skin: PROFILE_PRESETS.skin[parsed.skin] ? parsed.skin : def.skin,
        paddle: PROFILE_PRESETS.paddle[parsed.paddle] ? parsed.paddle : def.paddle,
      };
    } catch {
      return def;
    }
  }

  function savePlayerProfile(profile) {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore storage restrictions
    }
  }

  function loadHighScore() {
    try {
      const val = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  function saveHighScore(score) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(score));
    } catch {
      // ignore
    }
  }

  PB.CONSTANTS = {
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
    WALL_COURT_W,
    WALL_COURT_LEFT,
    WALL_COURT_RIGHT,
    WALL_COURT_BOTTOM,
    WALL_NVZ_Y,
    WALL_READY_Y,
    AI_READY_Y,
    AI_HOME_Y,
    PADDLE_BLADE_W,
    PADDLE_BLADE_H,
    PADDLE_HANDLE_W,
    PADDLE_HANDLE_H,
    GRAVITY,
    BALL_RADIUS,
    GROUND_RESTITUTION,
    GROUND_FRICTION,
    AIR_DRAG,
    MAX_ALLOWED_BOUNCES,
    WIN_SCORE,
    NET_FAULT_Z,
    NET_CORD_Z,
    HEIGHT_SMASH_Z,
    HEIGHT_LOW_Z,
    MAX_STAMINA,
    STAMINA_REGEN_IDLE,
    STAMINA_DRAIN_RUN,
    STAMINA_REGEN_DELAY,
    PLAYER_BASE_SPEED,
    MOVE_ACCEL,
    MOVE_REVERSE_ACCEL,
    MOVE_DECEL,
    DPAD_DEADZONE,
    DPAD_SATURATE_RANGE,
    JOYSTICK_BASE_RADIUS,
    JOYSTICK_KNOB_RADIUS,
    JOYSTICK_MAX_RADIUS,
    JOYSTICK_DEADZONE,
    JOYSTICK_SATURATE_RATIO,
    JOYSTICK_RESPONSE_EXP,
    JOYSTICK_FOLLOW_RATIO,
    DASH_STAMINA_COST,
    DASH_MIN_STAMINA,
    DASH_DURATION,
    DASH_COOLDOWN,
    DASH_SPEED_MULT,
    SHOW_MOBILE_DASH_BUTTON,
    AUTO_GESTURE_DASH_ENABLED,
    MAX_POPUPS,
    MAX_PARTICLES,
    MAX_RIPPLES,
    MAX_TRAIL_POINTS,
    TROLL_LINES,
    PROFILE_PRESETS,
    AI_PRESETS,
    SHOW_POWER_BAR_UI,
    POWER_ZONES,
    SWING_DURATIONS,
    SKILLS,
    PICKLEBALL_HOLES,
  };

  PB.utils = {
    pickRandom,
    pickRandomTaunt,
    getDefaultProfile,
    loadPlayerProfile,
    savePlayerProfile,
    loadHighScore,
    saveHighScore,
  };
})();
