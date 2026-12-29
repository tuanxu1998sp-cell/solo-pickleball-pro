(() => {
  'use strict';

  // =========================================================================
  // CONSTANTS & COURT GEOMETRY (Logical: 640 x 860)
  // 2 Full Top-Down Characters + Shared Stamina Economy + Q W E R F + Space
  // 4-Arrow Movement + Mouse/Keyboard Aiming + Skill Counter-Play + Pro Rules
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

  // Realistic Paddle Dimensions (8" x 11" blade + 5" handle relative to 20px ball)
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
  const MAX_ALLOWED_BOUNCES = 2;
  const WIN_SCORE = 11;

  // Net & Height Thresholds
  const NET_FAULT_Z = 22;
  const NET_CORD_Z = 36;
  const HEIGHT_SMASH_Z = 66;
  const HEIGHT_LOW_Z = 28;

  // Stamina Economy Constants
  const MAX_STAMINA = 100;
  const STAMINA_REGEN_IDLE = 21; // per sec when standing/recovering
  const STAMINA_DRAIN_RUN = 16; // per sec when actively running
  const STAMINA_REGEN_DELAY = 0.32; // brief delay after burning stamina on a shot or sprint
  const PLAYER_BASE_SPEED = 450;

  const MAX_POPUPS = 3;
  const MAX_PARTICLES = 90; // Hard cap for smooth 60FPS on mobile devices
  const MAX_RIPPLES = 24;
  const MAX_TRAIL_POINTS = 22;

  // Troll Text Popups (Cà khịa cho cả Người chơi & Đối thủ AI!)
  const TROLL_LINES = {
    playerSkill: {
      drive: ['Đỡ hộ cái!', 'Nhẹ nhàng thôi nha!', 'Tập thể dục đi AI!'],
      dink: ['Lêu lêu chạy kịp không?', 'Tặng trái xoài nè!', 'Sát lưới luôn nha cưng!'],
      spin: ['Chóng mặt chưa?', 'Bóng đi đường quyền nè!', 'Lắt léo như con lươn!'],
      smash: ['Ăn chảo nè!', 'Né ra không u đầu!', 'Tắt điện nha AI!'],
      lob: ['Ngước cổ lên trời!', 'Hái sao đi bạn ơi!', 'Bay lên nóc nhà!'],
      slice: ['Xì lốp rồi!', 'Cứa nhẹ cái nè!', 'Bóng lăn như bánh xe!'],
    },
    aiSkill: {
      drive: ['Đỡ hộ cái bạn ơi!', 'Tập thể dục đi bạn!', 'Nhẹ nhàng thôi nha!'],
      dink: ['Lêu lêu chạy kịp không?', 'Tặng trái xoài sát lưới nè!', 'Lên bếp đi cưng!'],
      spin: ['Chóng mặt chưa bạn?', 'Bóng đi đường quyền nè!', 'Lắt léo như con lươn!'],
      smash: ['Ăn chảo nè bạn ơi!', 'Né ra không u đầu!', 'Tắt điện đi nha!'],
      lob: ['Ngước cổ lên trời đi!', 'Hái sao đi bạn ơi!', 'Bay lên nóc nhà luôn!'],
      slice: ['Xì lốp rồi nha!', 'Cứa nhẹ cái nè!', 'Bóng lăn như bánh xe!'],
    },
    playerCounter: ['Bắt bài rồi con trai!', 'Đọc vị 100%!', 'Tuổi gì qua mặt anh!'],
    aiCounter: ['Bắt bài rồi nha bạn!', 'AI đọc vị 100%!', 'Tuổi gì qua mặt AI!'],
    aiTaunt: ['Gà quá bạn ơi!', 'Cần tôi chấp 1 tay không?', 'Về luyện thêm đi!', 'Dễ như ăn kẹo!'],
    playerWinPoint: ['Quá đẳng cấp!', 'AI chỉ là cái tên!', 'Out trình hoàn toàn!'],
  };

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  const HIGH_SCORE_KEY = 'solo_pickleball_2d_high_score_v1';
  const PROFILE_STORAGE_KEY = 'solo_pickleball_profile_v1';

  // Athlete Customization Presets (6 Jerseys, 4 Headgear, 4 Skin Tones, 5 Paddle Face Colors)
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

  // AI Difficulty Presets (AI also has real Stamina + footwork inertia!)
  const AI_PRESETS = {
    easy: {
      speed: 270,
      accel: 1200,
      reactionDelay: 0.14,
      aimError: 50,
      counterIQ: 0.35,
      returnPace: 0.88,
      popUpChance: 0.3,
    },
    medium: {
      speed: 365,
      accel: 1750,
      reactionDelay: 0.08,
      aimError: 24,
      counterIQ: 0.65,
      returnPace: 1.0,
      popUpChance: 0.2,
    },
    hard: {
      speed: 445,
      accel: 2300,
      reactionDelay: 0.03,
      aimError: 10,
      counterIQ: 0.88,
      returnPace: 1.12,
      popUpChance: 0.12,
    },
  };

  // 6 Authentic Pickleball Skills (Q W E R F + Space) — Powered by Stamina (NO MOBA cooldowns!)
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

  // =========================================================================
  // DOM REFERENCES
  // =========================================================================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const modeSubtitleEl = document.getElementById('modeSubtitle');
  const matchScoreCard = document.getElementById('matchScoreCard');
  const matchScoreLabelEl = document.getElementById('matchScoreLabel');
  const rallyLabelEl = document.getElementById('rallyLabel');
  const bouncesLabelEl = document.getElementById('bouncesLabel');
  const playerScoreValueEl = document.getElementById('playerScoreValue');
  const aiScoreValueEl = document.getElementById('aiScoreValue');
  const rallyValueEl = document.getElementById('rallyValue');
  const highScoreValueEl = document.getElementById('highScoreValue');
  const bounceDotEls = Array.from(document.querySelectorAll('.bounce-dot'));

  const modeToggleBtn = document.getElementById('modeToggleBtn');
  const rulesToggleBtn = document.getElementById('rulesToggleBtn');
  const startOverlay = document.getElementById('startOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const startBtn = document.getElementById('startBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const restartTopBtn = document.getElementById('restartTopBtn');
  const soundToggleBtn = document.getElementById('soundToggle');

  const pickDuelBtn = document.getElementById('pickDuelBtn');
  const pickOnlineBtn = document.getElementById('pickOnlineBtn');
  const pickWallBtn = document.getElementById('pickWallBtn');
  const autoChaseBtn = document.getElementById('autoChaseBtn');
  const difficultyBox = document.getElementById('difficultyBox');
  const diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
  const heightZoneBadgeEl = document.getElementById('heightZoneBadge');

  // Stamina UI
  const playerStaminaWhoEl = document.getElementById('playerStaminaWho');
  const playerStaminaNumEl = document.getElementById('playerStaminaNum');
  const playerStaminaFillEl = document.getElementById('playerStaminaFill');
  const playerStaminaStatusEl = document.getElementById('playerStaminaStatus');
  const aiStaminaRowEl = document.getElementById('aiStaminaRow');
  const aiStaminaWhoEl = document.getElementById('aiStaminaWho');
  const aiStaminaNumEl = document.getElementById('aiStaminaNum');
  const aiStaminaFillEl = document.getElementById('aiStaminaFill');

  // Athlete Customizer & Online 2P Lobby UI
  const startMainView = document.getElementById('startMainView');
  const customizerView = document.getElementById('customizerView');
  const onlineLobbyView = document.getElementById('onlineLobbyView');
  const createRoomBtn = document.getElementById('createRoomBtn');
  const hostRoomBox = document.getElementById('hostRoomBox');
  const hostRoomCodeEl = document.getElementById('hostRoomCode');
  const copyInviteLinkBtn = document.getElementById('copyInviteLinkBtn');
  const joinRoomInput = document.getElementById('joinRoomInput');
  const joinRoomBtn = document.getElementById('joinRoomBtn');
  const onlineStatusBox = document.getElementById('onlineStatusBox');
  const closeOnlineLobbyBtn = document.getElementById('closeOnlineLobbyBtn');
  const onlineCustomizerBtn = document.getElementById('onlineCustomizerBtn');
  const openCustomizerBtn = document.getElementById('openCustomizerBtn');
  const customizerBtnNameEl = document.getElementById('customizerBtnName');
  const closeCustomizerBtn = document.getElementById('closeCustomizerBtn');
  const customizerStartBtn = document.getElementById('customizerStartBtn');
  const playerNameInput = document.getElementById('playerNameInput');
  const previewCanvas = document.getElementById('previewCanvas');
  const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
  const jerseyBtns = Array.from(document.querySelectorAll('#jerseySwatches .swatch-btn'));
  const headgearBtns = Array.from(document.querySelectorAll('#headgearOptions .pill-opt'));
  const skinBtns = Array.from(document.querySelectorAll('#skinSwatches .swatch-btn'));
  const paddleBtns = Array.from(document.querySelectorAll('#paddleSwatches .swatch-btn'));

  const counterHintTextEl = document.getElementById('counterHintText');
  const armedSkillLabelEl = document.getElementById('armedSkillLabel');

  const missReasonBadge = document.getElementById('missReasonBadge');
  const gameOverTitle = document.getElementById('gameOverTitle');
  const missReasonText = document.getElementById('missReasonText');
  const finalPrimaryLabel = document.getElementById('finalPrimaryLabel');
  const finalRallyEl = document.getElementById('finalRally');
  const finalHighScoreEl = document.getElementById('finalHighScore');
  const newRecordBanner = document.getElementById('newRecordBanner');

  const dpadButtons = {
    up: document.querySelector('[data-move="up"]'),
    down: document.querySelector('[data-move="down"]'),
    left: document.querySelector('[data-move="left"]'),
    right: document.querySelector('[data-move="right"]'),
  };

  const skillButtons = {
    drive: document.getElementById('skillBtnDrive'),
    dink: document.getElementById('skillBtnDink'),
    spin: document.getElementById('skillBtnSpin'),
    smash: document.getElementById('skillBtnSmash'),
    lob: document.getElementById('skillBtnLob'),
    slice: document.getElementById('skillBtnSlice'),
  };

  // =========================================================================
  // AUDIO ENGINE (Procedural Web Audio API)
  // =========================================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playPaddleHit(isSweetSpot, combo, skillId = 'drive', isAI = false, megaSmash = false, misfire = false) {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const skill = SKILLS[skillId] || SKILLS.drive;

      const osc = c.createOscillator();
      const gain = c.createGain();
      const pitchBoost = Math.min(combo * 9, 130);
      const baseFreq = misfire
        ? 190
        : (isAI ? skill.soundPitch * 0.88 : skill.soundPitch) +
          (megaSmash ? 150 : isSweetSpot ? 90 : 0) +
          pitchBoost;

      osc.type = misfire ? 'sawtooth' : skillId === 'smash' ? 'sawtooth' : skillId === 'slice' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(
        misfire ? 90 : skillId === 'dink' ? 190 : skillId === 'lob' ? 540 : 135,
        now + (megaSmash ? 0.13 : 0.085)
      );

      gain.gain.setValueAtTime(megaSmash ? 0.42 : misfire ? 0.22 : isSweetSpot ? 0.32 : 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (megaSmash ? 0.14 : 0.095));

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + (megaSmash ? 0.15 : 0.1));

      if (!misfire) {
        const clickOsc = c.createOscillator();
        const clickGain = c.createGain();
        clickOsc.type = 'sine';
        clickOsc.frequency.setValueAtTime(
          skillId === 'spin' ? 1650 : megaSmash ? 1850 : isSweetSpot ? 1320 : 950,
          now
        );
        clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
        clickGain.gain.setValueAtTime(megaSmash ? 0.28 : isSweetSpot ? 0.2 : 0.13, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
        clickOsc.connect(clickGain);
        clickGain.connect(c.destination);
        clickOsc.start(now);
        clickOsc.stop(now + 0.042);
      }
    }

    playCounterChime() {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      [660, 880].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    }

    playNetSound(isFault) {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = isFault ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(isFault ? 130 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(isFault ? 60 : 210, now + 0.12);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playWallBounce() {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playCourtBounce(bounceNum) {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      const freq = bounceNum === 1 ? 320 : bounceNum === 2 ? 250 : 170;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
      gain.gain.setValueAtTime(0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playSwingWhoosh(skillId = 'drive') {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const bufferSize = Math.floor(c.sampleRate * 0.08);
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = c.createBufferSource();
      noise.buffer = buffer;

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(skillId === 'smash' ? 960 : 680, now);
      filter.frequency.exponentialRampToValueAtTime(skillId === 'smash' ? 2200 : 1520, now + 0.075);
      filter.Q.value = 1.6;

      const gain = c.createGain();
      gain.gain.setValueAtTime(skillId === 'smash' ? 0.19 : 0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      noise.start(now);
    }

    playPointSound(playerWon) {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const notes = playerWon ? [440, 587, 740] : [310, 235, 175];
      notes.forEach((freq, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.095;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    }
  }

  const sfx = new SoundFX();

  // =========================================================================
  // GAME STATE
  // =========================================================================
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

  const state = {
    gameType: 'duel', // 'duel' | 'wall'
    proRules: true,
    difficulty: 'medium',
    mode: 'start', // 'start' | 'serve_ready' | 'playing' | 'point_pause' | 'gameover'

    // Scoring
    playerScore: 0,
    aiScore: 0,
    server: 'player',
    serveSide: 1,
    serveTargetBox: { minX: COURT_LEFT, maxX: CENTER_X, minY: COURT_TOP, maxY: TOP_NVZ_Y },
    rally: 0,
    rallyShots: 0,
    bestRallyThisMatch: 0,
    highScore: loadHighScore(),
    newRecordThisRun: false,

    // Timing & FX
    time: 0,
    gameOverTime: -10,
    pointPauseTimer: 0,
    screenShake: 0,
    hitStopTimer: 0,
    counterFlash: 0,
    ballFxTimer: 0,
    netShake: 0,
    netCordFlash: { alpha: 0, x: CENTER_X },
    kitchenFaultFlash: 0,
    wallFlash: { alpha: 0, x: CENTER_X, color: '#e5ff5c' },

    // Input (4 Arrow movement + Optional A/D or Arrow angle bias + QWERF + Space + Mobile Auto-Chase)
    keys: Object.create(null),
    virtualMove: { up: false, down: false, left: false, right: false },
    autoChase: window.innerWidth <= 768,
    lastSmartTarget: { x: CENTER_X, y: 180, color: '#e5ff5c', alpha: 0 },

    armedSkill: 'drive',
    recommendedCounter: null,
    playerProfile: loadPlayerProfile(),

    // Online 2-Player P2P State (Host authoritative 640x860 + Guest 180° Camera Mirroring)
    online: {
      role: null, // 'host' | 'guest' | null
      roomCode: '',
      connected: false,
      transport: null, // 'bc' | 'peer' | null
      peer: null,
      conn: null,
      bc: null,
      peerFallbackTimer: null,
      guestProfile: {
        name: 'Khách',
        jersey: 'crimson',
        headgear: 'black_hair',
        skin: 'medium',
        paddle: 'cyan',
      },
      hostProfile: null,
      guestInput: { dx: 0, dy: 0, bias: 0, autoChase: false },
      guestStrikeRange: false,
      lastStateBroadcastMs: 0,
      lastInputSendMs: 0,
      lastSentInputKey: '',
      pendingSfx: [],
      lastMatchOver: null,
      returnToLobbyFromCustomizer: false,
    },

    // PLAYER CHARACTER (Full top-down athlete with Stamina & Forehand/Backhand paddle!)
    player: {
      x: CENTER_X + 90,
      y: COURT_BOTTOM - 20,
      vx: 0,
      vy: 0,
      stamina: MAX_STAMINA,
      regenDelay: 0,
      walkPhase: 0,
      handSide: 1, // +1 right (forehand), -1 left (backhand)
      tilt: 0,
      charging: false,
      chargeStartMs: 0,
      chargeAmount: 0,
      chargeSkill: 'drive',
      chargeKeyCode: null,
      swingTimer: 0,
      swingDuration: 0.23,
      swingActiveWindow: 0.17,
      swingCooldown: 0,
      swingDir: 1,
      swingSkill: 'drive',
      swingCharge: 0,
      swingHitApplied: false,
      swingBufferTimer: 0,
      swingBufferSkill: 'drive',
      hitFlash: 0,
      counterAuraTimer: 0,
    },

    // AI / ONLINE GUEST CHARACTER (Top half y < 430 on Host authoritative coordinate system!)
    ai: {
      x: CENTER_X - 90,
      y: COURT_TOP + 22,
      vx: 0,
      vy: 0,
      stamina: MAX_STAMINA,
      regenDelay: 0,
      walkPhase: 0,
      handSide: 1,
      tilt: 0,
      charging: false,
      chargeStartMs: 0,
      chargeAmount: 0,
      chargeSkill: 'drive',
      chargeKeyCode: null,
      swingTimer: 0,
      swingDuration: 0.23,
      swingActiveWindow: 0.17,
      swingCooldown: 0,
      swingDir: 1,
      swingSkill: 'drive',
      swingCharge: 0,
      swingHitApplied: false,
      swingBufferTimer: 0,
      swingBufferSkill: 'drive',
      hitFlash: 0,
      counterAuraTimer: 0,
      targetX: CENTER_X,
      targetY: 165,
      thinkTimer: 0,
    },

    // Pickleball
    ball: {
      x: CENTER_X,
      y: 180,
      prevY: 180,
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

  // =========================================================================
  // CANVAS HI-DPI SETUP
  // =========================================================================
  function setupCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setupCanvasResolution();
  window.addEventListener('resize', () => {
    setupCanvasResolution();
    updateHUD();
  });

  // =========================================================================
  // HELPERS: STAMINA TIERS, COUNTER MATRIX, AIM TARGET & LANDING PREDICTION
  // =========================================================================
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
    if (z >= HEIGHT_SMASH_Z) return 'high';
    if (z < HEIGHT_LOW_Z) return 'low';
    return 'mid';
  }

  function predictBallLanding(b) {
    if (b.z <= 2 && Math.abs(b.vz) < 20) return null;
    const disc = b.vz * b.vz + 2 * GRAVITY * Math.max(0, b.z);
    if (disc < 0) return null;
    const tLand = (b.vz + Math.sqrt(disc)) / GRAVITY;
    if (tLand <= 0.02 || tLand > 3.5) return null;

    const dragApprox = Math.pow(AIR_DRAG, tLand * 30);
    const landX = b.x + b.vx * dragApprox * tLand + 0.5 * b.curveAccelX * tLand * tLand;
    const landY = b.y + b.vy * dragApprox * tLand;
    return { x: landX, y: landY, t: tLand };
  }

  // Evaluate Skill Counter-Play Matrix!
  // Returns { status: 'counter' | 'mismatch' | 'neutral', label: string }
  function evaluateMatchup(incomingType, incomingPower, chosenSkill, ballZ, opponentNearKitchen) {
    const heightZone = getHeightZone(ballZ);

    // 1. Positive Counters (Khắc chế chuẩn -> hoàn 40% thể lực + độ chuẩn cao!)
    if (chosenSkill === 'smash' && (incomingType === 'lob' || heightZone === 'high')) {
      return { status: 'counter', label: '🔥 KHẮC CHẾ LOB / BÓNG CAO!' };
    }
    if (chosenSkill === 'dink' && (incomingType === 'smash' || (incomingType === 'drive' && incomingPower > 0.65))) {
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

    // 2. Mismatches (Bị khắc chế -> dễ đập lưới, OUT hoặc bật Pop-up!)
    if ((chosenSkill === 'smash' || chosenSkill === 'drive') && incomingType === 'slice' && ballZ < 48) {
      return { status: 'mismatch', label: '⚠️ BỊ SLICE KÉO CHÚI LƯỚI!' };
    }
    if (chosenSkill === 'smash' && (incomingType === 'dink' || heightZone === 'low')) {
      return { status: 'mismatch', label: '⚠️ BÓNG THẤP — KHÓ SMASH!' };
    }
    if (chosenSkill === 'smash' && incomingType === 'smash' && ballZ < HEIGHT_SMASH_Z) {
      return { status: 'mismatch', label: '⚠️ PHẢN SMASH MẤT KIỂM SOÁT!' };
    }

    return { status: 'neutral', label: '' };
  }

  // =========================================================================
  // ONLINE 2-PLAYER & CAMERA MIRRORING HELPERS (180° Point Symmetry for Guest)
  // =========================================================================
  function isDuelLike() {
    return state.gameType === 'duel' || state.gameType === 'online';
  }

  function isOnlineHost() {
    return state.gameType === 'online' && state.online.role === 'host';
  }

  function isOnlineGuest() {
    return state.gameType === 'online' && state.online.role === 'guest';
  }

  function isMirroredView() {
    return isOnlineGuest();
  }

  // 180-degree point symmetry transform on 640x860 court:
  // mirrorX = 640 - x, mirrorY = 860 - y
  function viewX(x) {
    return isMirroredView() ? LOGICAL_W - x : x;
  }

  function viewY(y) {
    return isMirroredView() ? LOGICAL_H - y : y;
  }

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

  function getLocalMoveInput() {
    let dx = 0;
    let dy = 0;
    if (state.virtualMove.left || state.keys['ArrowLeft'] || state.keys['KeyA']) dx -= 1;
    if (state.virtualMove.right || state.keys['ArrowRight'] || state.keys['KeyD']) dx += 1;
    if (state.virtualMove.up || state.keys['ArrowUp']) dy -= 1;
    if (state.virtualMove.down || state.keys['ArrowDown'] || state.keys['KeyS']) dy += 1;
    return { dx, dy };
  }

  // Automatic Guest input vector inversion (dx = -dx, dy = -dy) before sending to Host!
  function getInvertedGuestVector(rawDx, rawDy) {
    return {
      dx: rawDx === 0 ? 0 : -rawDx,
      dy: rawDy === 0 ? 0 : -rawDy,
    };
  }

  function getRecommendedCounterForPlayer() {
    const b = state.ball;
    const mirrored = isMirroredView();
    const incomingPhase = mirrored ? 'to_opponent' : 'to_player';
    if (state.mode !== 'playing' || b.phase !== incomingPhase) return null;

    if (b.z >= HEIGHT_SMASH_Z || b.shotType === 'lob') {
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
      ? state.player.y < BOT_NVZ_Y + 35
      : isDuelLike() && state.ai.y > TOP_NVZ_Y - 35;
    if (b.shotType === 'dink' || oppNearKitchen) {
      return { skill: 'lob', text: 'R Lob Bổng (Qua đầu đối thủ)' };
    }
    return { skill: 'drive', text: 'Space / Q W E R F tự do' };
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function getDirectionBias() {
    const left = Boolean(state.keys['ArrowLeft'] || state.keys['KeyA'] || state.virtualMove.left);
    const right = Boolean(state.keys['ArrowRight'] || state.keys['KeyD'] || state.virtualMove.right);
    if (left && !right) return -1;
    if (right && !left) return 1;
    return 0;
  }

  // Smart Auto-Target per Skill (Always guaranteed IN-BOUNDS for clean shots!)
  // Optional bias: holding A / ArrowLeft or D / ArrowRight biases landing left or right wing.
  function getSmartAutoTarget(skillId, chargeBoost = 0) {
    const isDuel = isDuelLike();
    const bias = getDirectionBias();

    if (!isDuel) {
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

    const oppHeight = NET_Y - COURT_TOP; // 376 px
    let targetX = CENTER_X;
    let targetY = COURT_TOP + 135;

    if (skillId === 'drive') {
      // Đánh Thường (Space): Random deep into the back 2/3 of opponent's court
      const maxDriveY = COURT_TOP + oppHeight * 0.65;
      const minDriveY = COURT_TOP + 22;
      targetY = Math.max(minDriveY, randRange(minDriveY + 12, maxDriveY) - chargeBoost * 36);
      if (bias < 0) {
        targetX = randRange(COURT_LEFT + 22, CENTER_X - 24);
      } else if (bias > 0) {
        targetX = randRange(CENTER_X + 24, COURT_RIGHT - 22);
      } else {
        targetX = randRange(COURT_LEFT + 26, COURT_RIGHT - 26);
      }
    } else if (skillId === 'dink') {
      // Bỏ Nhỏ Dink (Q): Drops near the net inside Kitchen at left or right corner
      const side = bias !== 0 ? bias : Math.random() < 0.5 ? -1 : 1;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 22, COURT_LEFT + 128)
          : randRange(COURT_RIGHT - 128, COURT_RIGHT - 22);
      targetY = randRange(TOP_NVZ_Y + 14, NET_Y - 28);
    } else if (skillId === 'spin') {
      // Bóng Xoáy (W): Hugs left or right sideline with unpredictable curve
      const side = bias !== 0 ? bias : Math.random() < 0.5 ? -1 : 1;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 18, COURT_LEFT + 62)
          : randRange(COURT_RIGHT - 62, COURT_RIGHT - 18);
      targetY = randRange(COURT_TOP + 46, TOP_NVZ_Y - 22);
    } else if (skillId === 'smash') {
      // Đập Smash (E): Automatically attacks the open corner farthest from AI!
      const farthestSide = state.ai.x >= CENTER_X ? -1 : 1;
      const side = bias !== 0 ? bias : farthestSide;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 22, COURT_LEFT + 76)
          : randRange(COURT_RIGHT - 76, COURT_RIGHT - 22);
      targetY = randRange(COURT_TOP + 42, TOP_NVZ_Y - 28);
    } else if (skillId === 'lob') {
      // Lob Bổng (R): Deep near the top baseline to push AI back
      targetY = randRange(COURT_TOP + 16, COURT_TOP + 52);
      if (bias < 0) {
        targetX = randRange(COURT_LEFT + 26, CENTER_X - 24);
      } else if (bias > 0) {
        targetX = randRange(CENTER_X + 24, COURT_RIGHT - 26);
      } else {
        targetX = randRange(COURT_LEFT + 30, COURT_RIGHT - 30);
      }
    } else if (skillId === 'slice') {
      // Cắt Slice (F): Mid-court zone with low skidding bounce
      targetY = randRange(TOP_NVZ_Y - 92, TOP_NVZ_Y + 6);
      if (bias < 0) {
        targetX = randRange(COURT_LEFT + 28, CENTER_X - 20);
      } else if (bias > 0) {
        targetX = randRange(CENTER_X + 20, COURT_RIGHT - 28);
      } else {
        targetX = randRange(COURT_LEFT + 34, COURT_RIGHT - 34);
      }
    }

    // Strictly guarantee target stays inside valid opponent court boundaries
    targetX = Math.max(COURT_LEFT + 18, Math.min(COURT_RIGHT - 18, targetX));
    targetY = Math.max(COURT_TOP + 16, Math.min(NET_Y - 26, targetY));

    return { x: targetX, y: targetY };
  }

  // Symmetric Smart Auto-Target for Online Guest (shooting downward toward Host's half y > NET_Y)
  // Note: worldBias is already inverted from Guest's screen perspective so Guest holding Left aims
  // toward world Right (+1), which renders on Guest's visual Left!
  function getSmartAutoTargetForGuest(skillId, chargeBoost = 0, worldBias = 0) {
    const oppHeight = COURT_BOTTOM - NET_Y; // 376 px
    let targetX = CENTER_X;
    let targetY = COURT_BOTTOM - 135;

    if (skillId === 'drive') {
      const minDriveY = COURT_BOTTOM - oppHeight * 0.65;
      const maxDriveY = COURT_BOTTOM - 22;
      targetY = Math.min(maxDriveY, randRange(minDriveY, maxDriveY - 12) + chargeBoost * 36);
      if (worldBias < 0) {
        targetX = randRange(COURT_LEFT + 22, CENTER_X - 24);
      } else if (worldBias > 0) {
        targetX = randRange(CENTER_X + 24, COURT_RIGHT - 22);
      } else {
        targetX = randRange(COURT_LEFT + 26, COURT_RIGHT - 26);
      }
    } else if (skillId === 'dink') {
      const side = worldBias !== 0 ? worldBias : Math.random() < 0.5 ? -1 : 1;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 22, COURT_LEFT + 128)
          : randRange(COURT_RIGHT - 128, COURT_RIGHT - 22);
      targetY = randRange(NET_Y + 28, BOT_NVZ_Y - 14);
    } else if (skillId === 'spin') {
      const side = worldBias !== 0 ? worldBias : Math.random() < 0.5 ? -1 : 1;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 18, COURT_LEFT + 62)
          : randRange(COURT_RIGHT - 62, COURT_RIGHT - 18);
      targetY = randRange(BOT_NVZ_Y + 22, COURT_BOTTOM - 46);
    } else if (skillId === 'smash') {
      const farthestSide = state.player.x >= CENTER_X ? -1 : 1;
      const side = worldBias !== 0 ? worldBias : farthestSide;
      targetX =
        side < 0
          ? randRange(COURT_LEFT + 22, COURT_LEFT + 76)
          : randRange(COURT_RIGHT - 76, COURT_RIGHT - 22);
      targetY = randRange(BOT_NVZ_Y + 28, COURT_BOTTOM - 42);
    } else if (skillId === 'lob') {
      targetY = randRange(COURT_BOTTOM - 52, COURT_BOTTOM - 16);
      if (worldBias < 0) {
        targetX = randRange(COURT_LEFT + 26, CENTER_X - 24);
      } else if (worldBias > 0) {
        targetX = randRange(CENTER_X + 24, COURT_RIGHT - 26);
      } else {
        targetX = randRange(COURT_LEFT + 30, COURT_RIGHT - 30);
      }
    } else if (skillId === 'slice') {
      targetY = randRange(BOT_NVZ_Y - 6, BOT_NVZ_Y + 92);
      if (worldBias < 0) {
        targetX = randRange(COURT_LEFT + 28, CENTER_X - 20);
      } else if (worldBias > 0) {
        targetX = randRange(CENTER_X + 20, COURT_RIGHT - 28);
      } else {
        targetX = randRange(COURT_LEFT + 34, COURT_RIGHT - 34);
      }
    }

    targetX = Math.max(COURT_LEFT + 18, Math.min(COURT_RIGHT - 18, targetX));
    targetY = Math.max(NET_Y + 26, Math.min(COURT_BOTTOM - 16, targetY));
    return { x: targetX, y: targetY };
  }

  function getPlayerBounds() {
    if (isDuelLike()) {
      return {
        minX: 46,
        maxX: LOGICAL_W - 46,
        minY: NET_Y + 36,
        maxY: LOGICAL_H - 28,
      };
    }
    return {
      minX: 46,
      maxX: LOGICAL_W - 46,
      minY: WALL_BOTTOM + 44,
      maxY: LOGICAL_H - 28,
    };
  }

  function clampPlayerPosition(x, y) {
    const b = getPlayerBounds();
    return {
      x: Math.max(b.minX, Math.min(b.maxX, x)),
      y: Math.max(b.minY, Math.min(b.maxY, y)),
    };
  }

  function clampGuestPosition(x, y) {
    return {
      x: Math.max(46, Math.min(LOGICAL_W - 46, x)),
      y: Math.max(28, Math.min(NET_Y - 36, y)),
    };
  }

  // =========================================================================
  // HUD, STAMINA & SKILL RISK UI SYNC
  // =========================================================================
  function updateHUD() {
    const isDuel = isDuelLike();
    const isOnline = state.gameType === 'online';
    const mirrored = isMirroredView();
    const isMobile = window.innerWidth <= 768;

    if (isOnline) {
      const roleTag = state.online.role === 'guest' ? 'KHÁCH • MIRROR 180°' : 'CHỦ PHÒNG';
      const roomTag = state.online.roomCode ? ` #${state.online.roomCode}` : '';
      modeSubtitleEl.textContent = `Online 2P (${roleTag}${roomTag}) • ${state.proRules ? 'Luật Chuẩn' : 'Tự Do'}`;
    } else {
      modeSubtitleEl.textContent = isDuel
        ? state.proRules
          ? '1v1 Đối Kháng • Luật Chuẩn'
          : '1v1 Đối Kháng • Tự Do'
        : 'Chế độ Đánh Tường (Wall Drill)';
    }

    modeToggleBtn.textContent = isMobile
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

    rulesToggleBtn.textContent = isMobile
      ? state.proRules
        ? '⚖️ Chuẩn'
        : '⚖️ Tự do'
      : state.proRules
        ? '⚖️ Luật Chuẩn: BẬT'
        : '⚖️ Luật Chuẩn: TẮT';

    restartTopBtn.textContent = isMobile ? '↻' : '↻ Chơi lại';

    const localName = (state.playerProfile.name || 'Bạn').trim() || 'Bạn';
    const oppName = isOnline
      ? mirrored
        ? getHostDisplayName()
        : getGuestDisplayName()
      : 'AI';

    if (matchScoreLabelEl) {
      matchScoreLabelEl.textContent = isMobile
        ? 'TỈ SỐ'
        : `TỈ SỐ (${localName.toUpperCase()} - ${oppName.toUpperCase()})`;
    }
    if (playerStaminaWhoEl) {
      playerStaminaWhoEl.textContent = `⚡ ${localName.toUpperCase()}`;
    }
    if (aiStaminaWhoEl) {
      aiStaminaWhoEl.textContent = isOnline
        ? `👤 ${oppName.toUpperCase()}`
        : '🤖 ĐỐI THỦ AI';
    }
    if (customizerBtnNameEl) {
      customizerBtnNameEl.textContent = localName;
    }
    if (rallyLabelEl) rallyLabelEl.textContent = isMobile ? 'RALLY' : 'RALLY / COMBO';
    if (bouncesLabelEl) bouncesLabelEl.textContent = isMobile ? 'NẢY' : 'LẦN NẢY';

    rulesToggleBtn.classList.toggle('active', state.proRules);
    rulesToggleBtn.setAttribute('aria-pressed', String(state.proRules));
    rulesToggleBtn.classList.toggle('hidden', !isDuel);

    if (autoChaseBtn) {
      autoChaseBtn.textContent = isMobile
        ? state.autoChase
          ? '🧲 Tự đón: BẬT'
          : '🧲 Tự đón: TẮT'
        : state.autoChase
          ? '🧲 Tự đón bóng: BẬT'
          : '🧲 Tự đón bóng: TẮT';
      autoChaseBtn.classList.toggle('active', state.autoChase);
      autoChaseBtn.setAttribute('aria-pressed', String(state.autoChase));
    }

    matchScoreCard.classList.toggle('hidden', !isDuel);
    difficultyBox.classList.toggle('hidden', state.gameType !== 'duel');
    if (aiStaminaRowEl) aiStaminaRowEl.classList.toggle('hidden', !isDuel);

    pickDuelBtn.classList.toggle('active', state.gameType === 'duel');
    if (pickOnlineBtn) pickOnlineBtn.classList.toggle('active', state.gameType === 'online');
    pickWallBtn.classList.toggle('active', state.gameType === 'wall');

    // Always display YOUR score on the left and OPPONENT score on the right!
    playerScoreValueEl.textContent = String(mirrored ? state.aiScore : state.playerScore);
    aiScoreValueEl.textContent = String(mirrored ? state.playerScore : state.aiScore);
    rallyValueEl.textContent = String(state.rally);
    highScoreValueEl.textContent = String(state.highScore);

    const b = state.ball.bounces;
    bounceDotEls.forEach((dot, idx) => {
      dot.classList.remove('active-1', 'active-2', 'active-fail');
      if (state.mode === 'gameover' && b > MAX_ALLOWED_BOUNCES) {
        dot.classList.add('active-fail');
      } else if (idx === 0 && b >= 1) {
        dot.classList.add(b >= 2 ? 'active-2' : 'active-1');
      } else if (idx === 1 && b >= 2) {
        dot.classList.add('active-2');
      }
    });
  }

  function updateStaminaAndLiveUI() {
    const mirrored = isMirroredView();
    const myChar = mirrored ? state.ai : state.player;
    const oppChar = mirrored ? state.player : state.ai;
    const pStam = Math.round(myChar.stamina);
    const aiStam = Math.round(oppChar.stamina);
    const pTier = getStaminaTier(myChar.stamina);
    const aiTier = getStaminaTier(oppChar.stamina);

    if (playerStaminaNumEl) playerStaminaNumEl.textContent = `${pStam}%`;
    if (playerStaminaFillEl) {
      playerStaminaFillEl.style.width = `${pStam}%`;
      playerStaminaFillEl.classList.toggle('low', pTier === 'low');
      playerStaminaFillEl.classList.toggle('exhausted', pTier === 'exhausted');
    }
    if (playerStaminaStatusEl) {
      playerStaminaStatusEl.classList.remove('low', 'exhausted');
      if (pTier === 'exhausted') {
        playerStaminaStatusEl.textContent = 'Kiệt sức! 50% tốc độ • Dễ hỏng skill';
        playerStaminaStatusEl.classList.add('exhausted');
      } else if (pTier === 'low') {
        playerStaminaStatusEl.textContent = 'Đuối sức • 76% tốc độ • Dùng Q hồi nhịp';
        playerStaminaStatusEl.classList.add('low');
      } else {
        playerStaminaStatusEl.textContent = 'Sung sức • 100% tốc độ';
      }
    }

    if (aiStaminaNumEl) aiStaminaNumEl.textContent = `${aiStam}%`;
    if (aiStaminaFillEl) {
      aiStaminaFillEl.style.width = `${aiStam}%`;
      aiStaminaFillEl.classList.toggle('low', aiTier === 'low');
      aiStaminaFillEl.classList.toggle('exhausted', aiTier === 'exhausted');
    }

    // Height sensor UI
    const b = state.ball;
    const zone = getHeightZone(b.z);
    b.heightZone = zone;
    if (heightZoneBadgeEl) {
      heightZoneBadgeEl.classList.remove('zone-high', 'zone-low');
      if (zone === 'high') {
        heightZoneBadgeEl.textContent = 'CAO • SMASH!';
        heightZoneBadgeEl.classList.add('zone-high');
      } else if (zone === 'low') {
        heightZoneBadgeEl.textContent = 'THẤP • DINK/SLICE';
        heightZoneBadgeEl.classList.add('zone-low');
      } else {
        heightZoneBadgeEl.textContent = 'TRUNG • DRIVE';
      }
    }

    // Live Counter suggestion + Low-Stamina risk highlights on each skill button
    const rec = getRecommendedCounterForPlayer();
    state.recommendedCounter = rec;
    if (counterHintTextEl) {
      counterHintTextEl.textContent = rec ? rec.text : 'Chờ giao bóng...';
    }

    const incomingPhase = mirrored ? 'to_opponent' : 'to_player';
    const ballViewY = viewY(b.y);
    const smashOpp =
      state.mode === 'playing' &&
      b.phase === incomingPhase &&
      zone === 'high' &&
      ballViewY > NET_Y - 120;

    for (const id of Object.keys(SKILLS)) {
      const btn = skillButtons[id];
      if (!btn) continue;
      const skill = SKILLS[id];
      const serveLocked = isSkillBlockedForServe(id);
      const risky = !serveLocked && (myChar.stamina < skill.cost || (pTier === 'exhausted' && skill.cost >= 14));
      btn.classList.toggle('serve-locked', serveLocked);
      btn.classList.toggle('low-stamina-risk', risky);
      btn.classList.toggle('counter-pick', !serveLocked && Boolean(rec && rec.skill === id && id !== 'drive'));
      if (id === 'smash') {
        btn.classList.toggle('smash-opportunity', !serveLocked && smashOpp && !risky);
      }
    }
  }

  function updateControlsUI() {
    const upActive = Boolean(state.virtualMove.up || state.keys['ArrowUp']);
    const downActive = Boolean(state.virtualMove.down || state.keys['ArrowDown'] || state.keys['KeyS']);
    const leftActive = Boolean(state.virtualMove.left || state.keys['ArrowLeft'] || state.keys['KeyA']);
    const rightActive = Boolean(state.virtualMove.right || state.keys['ArrowRight'] || state.keys['KeyD']);

    if (dpadButtons.up) dpadButtons.up.classList.toggle('active', upActive);
    if (dpadButtons.down) dpadButtons.down.classList.toggle('active', downActive);
    if (dpadButtons.left) dpadButtons.left.classList.toggle('active', leftActive);
    if (dpadButtons.right) dpadButtons.right.classList.toggle('active', rightActive);

    for (const id of Object.keys(SKILLS)) {
      const btn = skillButtons[id];
      if (btn) btn.classList.toggle('armed', state.armedSkill === id);
    }

    if (armedSkillLabelEl) {
      const activeSkill = SKILLS[state.armedSkill] || SKILLS.drive;
      armedSkillLabelEl.textContent = `${activeSkill.label} (${activeSkill.keyLabel})`;
      armedSkillLabelEl.style.color = activeSkill.color;
    }

    diffButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
    });
  }

  function isSkillBlockedForServe(skillId, forGuestOnHost = false) {
    if (!isDuelLike() || state.mode !== 'serve_ready' || !state.proRules) return false;
    if (state.gameType === 'online') {
      const isGuestServing = state.server === 'ai';
      if (forGuestOnHost && !isGuestServing) return false;
      if (!forGuestOnHost && isMirroredView() && !isGuestServing) return false;
      if (!forGuestOnHost && !isMirroredView() && isGuestServing) return false;
    }
    return skillId === 'smash' || skillId === 'dink';
  }

  // =========================================================================
  // SERVE & MATCH LIFECYCLE (Official Even-Right / Odd-Left + Underhand Serve!)
  // =========================================================================
  function setupNextServe() {
    const b = state.ball;
    const p = state.player;
    const ai = state.ai;

    // Restore 100% stamina for BOTH players on every new point!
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
    ai.counterAuraTimer = 0;
    b.trail = [];
    b.bounces = 0;
    b.curveAccelX = 0;
    b.sliceSpin = false;
    b.isServeBall = true;
    b.shotType = 'drive';
    b.shotPower = 0.5;
    b.lastHitTime = -10;
    b.inStrikeRange = false;
    b.netCheckedThisFlight = false;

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

        // Ensure armed skill isn't locked for Pro Rules underhand serve
        if (state.proRules && (state.armedSkill === 'smash' || state.armedSkill === 'dink')) {
          state.armedSkill = 'drive';
        }

        // Host behind bottom baseline, Opponent diagonally opposite behind top baseline
        p.x = CENTER_X + state.serveSide * 90;
        p.y = COURT_BOTTOM + 14;
        ai.x = CENTER_X - state.serveSide * 92;
        ai.y = COURT_TOP - 8;

        b.x = p.x + p.handSide * 14;
        b.prevY = COURT_BOTTOM + 2;
        b.y = COURT_BOTTOM + 2;
        b.z = 28; // Underhand serve contact height (< 42)
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.phase = 'to_player';

        const sideText = state.serveSide > 0 ? 'Ô PHẢI (ĐIỂM CHẴN)' : 'Ô TRÁI (ĐIỂM LẺ)';
        const hostLabel = state.gameType === 'online' ? getHostDisplayName().toUpperCase() : 'BẠN';
        spawnPopup(CENTER_X, NET_Y + 90, `LƯỢT ${hostLabel} GIAO DƯỚI TAY • ${sideText}`, '#e5ff5c', 1.0);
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
        p.x = CENTER_X - state.serveSide * 92;
        p.y = COURT_BOTTOM + 8;

        b.x = ai.x + ai.handSide * 14;
        b.prevY = COURT_TOP - 2;
        b.y = COURT_TOP - 2;
        b.z = 28;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.phase = 'to_opponent';

        const guestSideText = state.aiScore % 2 === 0 ? 'Ô PHẢI (ĐIỂM CHẴN)' : 'Ô TRÁI (ĐIỂM LẺ)';
        spawnPopup(
          CENTER_X,
          NET_Y - 90,
          `LƯỢT ${getGuestDisplayName().toUpperCase()} GIAO DƯỚI TAY • ${guestSideText}`,
          '#e5ff5c',
          1.0
        );
      } else {
        state.mode = 'playing';
        // AI faces DOWN: AI's right = screen LEFT (-1) on even score; AI's left = screen RIGHT (+1) on odd score
        state.serveSide = state.aiScore % 2 === 0 ? -1 : 1;
        state.serveTargetBox = {
          minX: state.serveSide > 0 ? COURT_LEFT : CENTER_X,
          maxX: state.serveSide > 0 ? CENTER_X : COURT_RIGHT,
          minY: BOT_NVZ_Y,
          maxY: COURT_BOTTOM,
        };

        // AI stands strictly behind top baseline; Player diagonally opposite behind bottom baseline
        ai.x = CENTER_X + state.serveSide * 86;
        ai.y = COURT_TOP - 10;
        ai.swingDir = -state.serveSide;
        ai.swingTimer = ai.swingDuration;
        ai.swingSkill = 'drive';
        ai.hitFlash = 0.8;

        p.x = CENTER_X - state.serveSide * 86;
        p.y = COURT_BOTTOM + 10;

        // Underhand serve (z = 30 < 42) arcing diagonally past Player's Kitchen line!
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
        spawnPopup(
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
      p.y = 580;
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
      spawnPopup(CENTER_X, WALL_NVZ_Y + 70, 'SẴN SÀNG ĐỠ BÓNG!', '#e5ff5c', 1.1);
    }

    updateHUD();
    updateControlsUI();
    updateStaminaAndLiveUI();
  }

  function launchPlayerServe(chargeAmt = 0, skillId = 'drive') {
    if (state.mode !== 'serve_ready') return;
    const p = state.player;
    const b = state.ball;
    let chosenId = SKILLS[skillId] ? skillId : 'drive';
    // Enforce Official Underhand Serve under Pro Rules (No Smash E or Kitchen Dink Q!)
    if (state.proRules && (chosenId === 'smash' || chosenId === 'dink')) {
      chosenId = 'drive';
    }
    const skill = SKILLS[chosenId];

    state.mode = 'playing';
    p.charging = false;
    p.chargeAmount = 0;
    p.chargeKeyCode = null;
    p.swingTimer = p.swingDuration;
    p.swingCooldown = 0.22;
    p.swingDir = -state.serveSide;
    p.swingSkill = chosenId;
    p.swingHitApplied = true;
    p.hitFlash = 1;

    const baseServeCost = Math.max(4, Math.round(skill.cost * 0.75));
    const serveCost = baseServeCost + Math.round(baseServeCost * 0.45 * chargeAmt);
    p.stamina = Math.max(0, p.stamina - serveCost);
    p.regenDelay = STAMINA_REGEN_DELAY;

    // Contact strictly behind baseline & below waist height (Underhand Serve: z = 30 < 42!)
    const startX = p.x;
    const startY = Math.max(COURT_BOTTOM + 2, Math.min(LOGICAL_H - 22, p.y));
    const contactZ = 30;

    // Valid diagonal service box on AI's side (strictly past TOP_NVZ_Y!)
    const tBox = state.serveTargetBox;
    const targetLeft = tBox.minX + 20;
    const targetRight = tBox.maxX - 20;
    const midBoxX = (targetLeft + targetRight) / 2;
    const bias = getDirectionBias();

    let aimX;
    if (bias < 0) {
      aimX = randRange(targetLeft, midBoxX - 8);
    } else if (bias > 0) {
      aimX = randRange(midBoxX + 8, targetRight);
    } else if (chosenId === 'smash' || chosenId === 'spin') {
      aimX = state.serveSide > 0 ? randRange(targetLeft, targetLeft + 46) : randRange(targetRight - 46, targetRight);
    } else {
      aimX = randRange(targetLeft + 10, targetRight - 10);
    }

    let targetY;
    let serveSpeed;
    let curveAccelX = 0;

    if (chosenId === 'dink') {
      targetY = randRange(TOP_NVZ_Y - 46, TOP_NVZ_Y - 18);
      serveSpeed = 345 + chargeAmt * 95;
    } else if (chosenId === 'spin') {
      targetY = COURT_TOP + 88 - chargeAmt * 46;
      serveSpeed = 445 + chargeAmt * 195;
      const curveDir = state.serveSide > 0 ? -1 : 1;
      curveAccelX = curveDir * (340 + chargeAmt * 340);
    } else if (chosenId === 'smash') {
      targetY = COURT_TOP + 62 - chargeAmt * 34;
      serveSpeed = 525 + chargeAmt * 245;
    } else if (chosenId === 'lob') {
      targetY = COURT_TOP + 54 - chargeAmt * 30;
      serveSpeed = 330 + chargeAmt * 75;
    } else if (chosenId === 'slice') {
      targetY = TOP_NVZ_Y - 40 - chargeAmt * 48;
      serveSpeed = 435 + chargeAmt * 165;
      curveAccelX = (state.serveSide > 0 ? 1 : -1) * (120 + chargeAmt * 130);
    } else {
      targetY = COURT_TOP + 132 - chargeAmt * 88;
      serveSpeed = 445 + chargeAmt * 230;
    }

    targetY = Math.max(COURT_TOP + 20, Math.min(TOP_NVZ_Y - 18, targetY));

    const distY = Math.max(240, startY - targetY);
    const flightTime = distY / serveSpeed;
    const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

    // Upward underhand arc from contactZ = 30 (< 42) clearly over net!
    let vz;
    if (chosenId === 'lob') {
      vz = Math.max(585 + chargeAmt * 130, (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime);
    } else {
      vz = (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
      const rawTNet = Math.max(0.14, (startY - NET_Y) / serveSpeed);
      const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
      const zAtNet = contactZ + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
      const minNetZ = chosenId === 'slice' ? 48 : chosenId === 'smash' ? 46 : 54;
      if (zAtNet < minNetZ) {
        vz = (minNetZ - contactZ + 0.5 * GRAVITY * tNet * tNet) / tNet;
      }
    }

    b.x = startX;
    b.prevY = startY;
    b.y = startY - 10;
    b.z = contactZ;
    b.vx = Math.max(
      -420,
      Math.min(420, (aimX - b.x - 0.42 * curveAccelX * flightTime * flightTime) / Math.max(0.25, flightTime * dragApprox))
    );
    b.vy = -serveSpeed;
    b.vz = Math.max(150, Math.min(740, vz));
    b.curveAccelX = curveAccelX;
    b.sliceSpin = chosenId === 'slice';
    b.slicePower = 0.45 + chargeAmt * 0.55;
    b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : b.vx * 0.022;
    b.spinY = b.sliceSpin ? serveSpeed * 0.04 : -serveSpeed * 0.022;
    b.phase = 'to_opponent';
    b.bounces = 0;
    b.isServeBall = true;
    b.shotType = chosenId;
    b.shotPower = Math.min(1, 0.4 + chargeAmt * 0.6);
    b.netCheckedThisFlight = false;
    b.lastHitTime = state.time;
    state.rallyShots = 0;

    state.lastSmartTarget = { x: aimX, y: targetY, color: skill.color, alpha: 0.78 };
    state.screenShake = chosenId === 'smash' ? 5 + chargeAmt * 6 : chargeAmt > 0.7 ? 4 : 1.5;

    sfx.playPaddleHit(chargeAmt > 0.5, 0, chosenId, false, chosenId === 'smash' && chargeAmt > 0.7);
    b.trail = [{ x: b.x, y: b.y, z: b.z, type: chosenId, phase: b.phase }];
    spawnSkillImpactFX(chosenId, b.x, b.y, b.vx, b.vy, {
      chargeBoost: chargeAmt,
      isMegaSmash: chosenId === 'smash' && chargeAmt > 0.7,
      char: p,
      isTopSide: false,
    });

    const powerPct = Math.round(chargeAmt * 100);
    const serveLabels = {
      drive: chargeAmt > 0.7 ? `⚡ GIAO BÓNG MAX (${powerPct}%)!` : '⚡ GIAO BÓNG!',
      dink: chargeAmt > 0.6 ? `🪶 GIAO NGẮN SÁT BẾP (${powerPct}%)` : '🪶 GIAO BÓNG MỀM!',
      spin: chargeAmt > 0.6 ? `🌀 GIAO XOÁY CỰC CONG (${powerPct}%)!` : '🌀 GIAO BÓNG XOÁY!',
      smash: chargeAmt > 0.6 ? `🔥 GIAO ACE SẤM SÉT (${powerPct}%)!` : '🔥 GIAO BÓNG MẠNH!',
      lob: chargeAmt > 0.6 ? `🌈 GIAO BỔNG SÂU (${powerPct}%)!` : '🌈 GIAO BÓNG BỔNG!',
      slice: chargeAmt > 0.6 ? `🔪 GIAO SLICE SÁT LƯỚI (${powerPct}%)!` : '🔪 GIAO BÓNG CẮT!',
    };
    spawnPopup(b.x, b.y - 26, serveLabels[chosenId] || 'GIAO BÓNG!', skill.color, 1.05 + chargeAmt * 0.12);
    if (Math.random() < 0.7 && TROLL_LINES.playerSkill[chosenId]) {
      spawnPopup(p.x, p.y - 54, pickRandom(TROLL_LINES.playerSkill[chosenId]), '#ffffff', 1.04, {
        bouncy: true,
        speaker: 'player',
      });
    }
    queueNetSfx('paddle', [chargeAmt > 0.5, 0, chosenId, false, chosenId === 'smash' && chargeAmt > 0.7, false]);
    updateHUD();
    updateStaminaAndLiveUI();
  }

  // Symmetric Underhand Serve launched by Online Guest (top half -> downward into Host's diagonal box)
  function launchGuestServe(chargeAmt = 0, skillId = 'drive', worldBias = 0) {
    if (state.mode !== 'serve_ready' || state.server !== 'ai' || !isOnlineHost()) return;
    const g = state.ai;
    const b = state.ball;
    let chosenId = SKILLS[skillId] ? skillId : 'drive';
    if (state.proRules && (chosenId === 'smash' || chosenId === 'dink')) {
      chosenId = 'drive';
    }
    const skill = SKILLS[chosenId];

    state.mode = 'playing';
    g.charging = false;
    g.chargeAmount = 0;
    g.chargeKeyCode = null;
    g.swingTimer = g.swingDuration;
    g.swingCooldown = 0.22;
    g.swingDir = -state.serveSide;
    g.swingSkill = chosenId;
    g.swingHitApplied = true;
    g.hitFlash = 1;

    const baseServeCost = Math.max(4, Math.round(skill.cost * 0.75));
    const serveCost = baseServeCost + Math.round(baseServeCost * 0.45 * chargeAmt);
    g.stamina = Math.max(0, g.stamina - serveCost);
    g.regenDelay = STAMINA_REGEN_DELAY;

    const startX = g.x;
    const startY = Math.min(COURT_TOP - 2, Math.max(22, g.y));
    const contactZ = 30;

    const tBox = state.serveTargetBox;
    const targetLeft = tBox.minX + 20;
    const targetRight = tBox.maxX - 20;
    const midBoxX = (targetLeft + targetRight) / 2;

    let aimX;
    if (worldBias < 0) {
      aimX = randRange(targetLeft, midBoxX - 8);
    } else if (worldBias > 0) {
      aimX = randRange(midBoxX + 8, targetRight);
    } else if (chosenId === 'smash' || chosenId === 'spin') {
      aimX = state.serveSide > 0 ? randRange(targetLeft, targetLeft + 46) : randRange(targetRight - 46, targetRight);
    } else {
      aimX = randRange(targetLeft + 10, targetRight - 10);
    }

    let targetY;
    let serveSpeed;
    let curveAccelX = 0;

    if (chosenId === 'dink') {
      targetY = randRange(BOT_NVZ_Y + 18, BOT_NVZ_Y + 46);
      serveSpeed = 345 + chargeAmt * 95;
    } else if (chosenId === 'spin') {
      targetY = COURT_BOTTOM - 88 + chargeAmt * 46;
      serveSpeed = 445 + chargeAmt * 195;
      const curveDir = state.serveSide > 0 ? -1 : 1;
      curveAccelX = curveDir * (340 + chargeAmt * 340);
    } else if (chosenId === 'smash') {
      targetY = COURT_BOTTOM - 62 + chargeAmt * 34;
      serveSpeed = 525 + chargeAmt * 245;
    } else if (chosenId === 'lob') {
      targetY = COURT_BOTTOM - 54 + chargeAmt * 30;
      serveSpeed = 330 + chargeAmt * 75;
    } else if (chosenId === 'slice') {
      targetY = BOT_NVZ_Y + 40 + chargeAmt * 48;
      serveSpeed = 435 + chargeAmt * 165;
      curveAccelX = (state.serveSide > 0 ? 1 : -1) * (120 + chargeAmt * 130);
    } else {
      targetY = COURT_BOTTOM - 132 + chargeAmt * 88;
      serveSpeed = 445 + chargeAmt * 230;
    }

    targetY = Math.max(BOT_NVZ_Y + 18, Math.min(COURT_BOTTOM - 20, targetY));

    const distY = Math.max(240, targetY - startY);
    const flightTime = distY / serveSpeed;
    const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

    let vz;
    if (chosenId === 'lob') {
      vz = Math.max(585 + chargeAmt * 130, (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime);
    } else {
      vz = (0 - contactZ + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
      const rawTNet = Math.max(0.14, (NET_Y - startY) / serveSpeed);
      const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
      const zAtNet = contactZ + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
      const minNetZ = chosenId === 'slice' ? 48 : chosenId === 'smash' ? 46 : 54;
      if (zAtNet < minNetZ) {
        vz = (minNetZ - contactZ + 0.5 * GRAVITY * tNet * tNet) / tNet;
      }
    }

    b.x = startX;
    b.prevY = startY;
    b.y = startY + 10;
    b.z = contactZ;
    b.vx = Math.max(
      -420,
      Math.min(420, (aimX - b.x - 0.42 * curveAccelX * flightTime * flightTime) / Math.max(0.25, flightTime * dragApprox))
    );
    b.vy = serveSpeed;
    b.vz = Math.max(150, Math.min(740, vz));
    b.curveAccelX = curveAccelX;
    b.sliceSpin = chosenId === 'slice';
    b.slicePower = 0.45 + chargeAmt * 0.55;
    b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : b.vx * 0.022;
    b.spinY = b.sliceSpin ? -serveSpeed * 0.04 : serveSpeed * 0.022;
    b.phase = 'to_player';
    b.bounces = 0;
    b.isServeBall = true;
    b.shotType = chosenId;
    b.shotPower = Math.min(1, 0.4 + chargeAmt * 0.6);
    b.netCheckedThisFlight = false;
    b.lastHitTime = state.time;
    state.rallyShots = 0;

    state.lastSmartTarget = { x: aimX, y: targetY, color: skill.color, alpha: 0.78 };
    state.screenShake = chosenId === 'smash' ? 5 + chargeAmt * 6 : chargeAmt > 0.7 ? 4 : 1.5;

    sfx.playPaddleHit(chargeAmt > 0.5, 0, chosenId, true, chosenId === 'smash' && chargeAmt > 0.7);
    queueNetSfx('paddle', [chargeAmt > 0.5, 0, chosenId, false, chosenId === 'smash' && chargeAmt > 0.7, false]);
    b.trail = [{ x: b.x, y: b.y, z: b.z, type: chosenId, phase: b.phase }];
    spawnSkillImpactFX(chosenId, b.x, b.y, b.vx, b.vy, {
      chargeBoost: chargeAmt,
      isMegaSmash: chosenId === 'smash' && chargeAmt > 0.7,
      char: g,
      isTopSide: true,
    });

    const powerPct = Math.round(chargeAmt * 100);
    spawnPopup(
      b.x,
      b.y + 26,
      chargeAmt > 0.65 ? `⚡ ${getGuestDisplayName().toUpperCase()} GIAO MAX (${powerPct}%)!` : `⚡ ${getGuestDisplayName().toUpperCase()} GIAO BÓNG!`,
      skill.color,
      1.04
    );
    if (Math.random() < 0.7 && TROLL_LINES.playerSkill[chosenId]) {
      spawnPopup(g.x, g.y - 44, pickRandom(TROLL_LINES.playerSkill[chosenId]), '#ffffff', 1.04, {
        bouncy: true,
        speaker: 'ai',
      });
    }
    updateHUD();
    updateStaminaAndLiveUI();
  }

  function startGame() {
    sfx.ensureContext();
    state.playerScore = 0;
    state.aiScore = 0;
    state.server = 'player';
    state.rally = 0;
    state.rallyShots = 0;
    state.bestRallyThisMatch = 0;
    state.newRecordThisRun = false;
    state.screenShake = 0;
    state.hitStopTimer = 0;
    state.counterFlash = 0;
    state.ballFxTimer = 0;
    state.netShake = 0;
    state.kitchenFaultFlash = 0;
    state.ripples = [];
    state.particles = [];
    state.popups = [];
    state.armedSkill = 'drive';

    const p = state.player;
    p.stamina = MAX_STAMINA;
    p.tilt = 0;
    p.charging = false;
    p.chargeAmount = 0;
    p.swingTimer = 0;
    p.swingCooldown = 0;
    p.swingHitApplied = false;
    p.swingBufferTimer = 0;
    p.hitFlash = 0;
    p.counterAuraTimer = 0;

    state.ai.stamina = MAX_STAMINA;
    state.ai.charging = false;
    state.ai.chargeAmount = 0;
    state.ai.chargeKeyCode = null;
    state.ai.swingTimer = 0;
    state.ai.swingCooldown = 0;
    state.ai.swingHitApplied = false;
    state.ai.swingBufferTimer = 0;
    state.ai.hitFlash = 0;
    state.ai.counterAuraTimer = 0;
    state.online.lastMatchOver = null;

    startOverlay.classList.remove('visible');
    gameOverOverlay.classList.remove('visible');

    setupNextServe();
    updateHUD();
    updateControlsUI();
  }

  function awardDuelPoint(winner, reasonTitle) {
    if (state.mode !== 'playing') return;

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

    const hostName = getHostDisplayName();
    const guestName = getGuestDisplayName();
    sfx.playPointSound(playerWon);
    queueNetSfx('point', [!playerWon]);

    spawnPopup(
      CENTER_X,
      NET_Y - 18,
      playerWon
        ? `+1 ĐIỂM CHO ${hostName.toUpperCase()}! (${reasonTitle})`
        : `+1 ĐIỂM CHO ${guestName.toUpperCase()}! (${reasonTitle})`,
      playerWon ? '#e5ff5c' : '#fb7185',
      1.05
    );

    // Character Troll Popup on Point Won / Lost!
    if (playerWon) {
      spawnPopup(
        state.player.x,
        state.player.y - 52,
        pickRandom(TROLL_LINES.playerWinPoint),
        '#fde047',
        1.16,
        { bouncy: true, speaker: 'player' }
      );
    } else {
      spawnPopup(
        state.ai.x,
        state.ai.y - 44,
        pickRandom(TROLL_LINES.aiTaunt),
        '#fda4af',
        1.14,
        { bouncy: true, speaker: 'ai' }
      );
    }

    updateHUD();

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
      };
      triggerMatchOver(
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

  function triggerMatchOver(badgeText, titleText, detailText, isWin = false) {
    state.mode = 'gameover';
    state.gameOverTime = state.time;
    state.player.charging = false;
    state.player.chargeAmount = 0;
    state.ai.charging = false;
    state.ai.chargeAmount = 0;
    sfx.playPointSound(isWin);

    missReasonBadge.textContent = badgeText;
    missReasonBadge.classList.toggle('badge-win', isWin);
    missReasonBadge.classList.toggle('badge-danger', !isWin);
    gameOverTitle.textContent = titleText;
    missReasonText.textContent = detailText;

    finalPrimaryLabel.textContent = isDuelLike() ? 'Rally dài nhất trận' : 'Combo đạt được';
    finalRallyEl.textContent = String(isDuelLike() ? state.bestRallyThisMatch : state.rally);
    finalHighScoreEl.textContent = String(state.highScore);

    if (state.newRecordThisRun && state.highScore > 0) {
      newRecordBanner.classList.remove('hidden');
    } else {
      newRecordBanner.classList.add('hidden');
    }

    gameOverOverlay.classList.add('visible');
    updateHUD();
  }

  // =========================================================================
  // VISUAL FX HELPERS (Capped for silky 60FPS on Desktop & Mobile!)
  // =========================================================================
  function pushRipple(r) {
    if (state.ripples.length >= MAX_RIPPLES) {
      const nonScorchIdx = state.ripples.findIndex((item) => item.kind !== 'scorch');
      state.ripples.splice(nonScorchIdx >= 0 ? nonScorchIdx : 0, 1);
    }
    state.ripples.push(r);
  }

  function pushParticle(pt) {
    if (state.particles.length >= MAX_PARTICLES) {
      state.particles.shift();
    }
    state.particles.push(pt);
  }

  function spawnRipple(x, y, color, label, opts = {}) {
    pushRipple({
      x,
      y,
      radius: opts.radius !== undefined ? opts.radius : 7,
      maxRadius: opts.maxRadius || 72,
      growSpeed: opts.growSpeed !== undefined ? opts.growSpeed : 105,
      alpha: opts.alpha !== undefined ? opts.alpha : 0.95,
      maxAlpha: opts.alpha !== undefined ? opts.alpha : 0.95,
      fadeSpeed: opts.fadeSpeed !== undefined ? opts.fadeSpeed : 1.45,
      color,
      secondaryColor: opts.secondaryColor || '',
      label: label || '',
      kind: opts.kind || 'ring', // 'ring' | 'water' | 'shockwave' | 'scorch' | 'counter_aura' | 'slash'
      angle: opts.angle || 0,
      sweep: opts.sweep || 1.5,
      lineWidth: opts.lineWidth || 2.6,
      delay: opts.delay || 0,
    });
  }

  function spawnParticles(x, y, color, count, speedScale = 1, opts = {}) {
    const safeCount = Math.min(count, 26);
    const kind = opts.kind || 'dot';
    const baseAngle = opts.baseAngle;
    const spread = opts.spread !== undefined ? opts.spread : Math.PI * 2;
    const drag = opts.drag !== undefined ? opts.drag : 0.9;
    const gravityY = opts.gravityY || 0;
    const lifeMin = opts.lifeMin !== undefined ? opts.lifeMin : 0.24;
    const lifeRange = opts.lifeRange !== undefined ? opts.lifeRange : 0.22;
    const sizeMin = opts.sizeMin !== undefined ? opts.sizeMin : 2;
    const sizeRange = opts.sizeRange !== undefined ? opts.sizeRange : 3.2;
    const palette = opts.palette || null;

    for (let i = 0; i < safeCount; i++) {
      const angle =
        baseAngle !== undefined
          ? baseAngle + (Math.random() - 0.5) * spread
          : Math.random() * Math.PI * 2;
      const speed = (60 + Math.random() * 190) * speedScale;
      const maxLife = lifeMin + Math.random() * lifeRange;
      const chosenColor = palette ? palette[i % palette.length] : color;
      pushParticle({
        x: x + (opts.jitter ? (Math.random() - 0.5) * opts.jitter : 0),
        y: y + (opts.jitter ? (Math.random() - 0.5) * opts.jitter : 0),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: sizeMin + Math.random() * sizeRange,
        color: chosenColor,
        kind,
        drag,
        gravityY,
        rot: Math.random() * Math.PI * 2,
        length: opts.length ? opts.length * (0.75 + Math.random() * 0.5) : 0,
      });
    }
  }

  function spawnSliceSlashFX(char, isTopSide = false) {
    if (!char) return;
    const side = char.handSide || 1;
    const fxX = char.x + side * 12;
    const fxY = char.y + (isTopSide ? 24 : -24);
    const baseAng = (isTopSide ? Math.PI * 0.5 : -Math.PI * 0.5) + side * 0.18;
    spawnRipple(fxX, fxY, '#f472b6', '', {
      kind: 'slash',
      secondaryColor: '#fdf2f8',
      radius: 36,
      growSpeed: 46,
      alpha: 0.96,
      fadeSpeed: 4.2,
      angle: baseAng,
      sweep: 1.58,
      lineWidth: 8,
    });
    spawnParticles(fxX, fxY, '#f472b6', 5, 0.85, {
      kind: 'ray',
      baseAngle: baseAng,
      spread: 1.2,
      palette: ['#f472b6', '#fbcfe8', '#ffffff'],
      length: 14,
      lifeMin: 0.16,
      lifeRange: 0.12,
      sizeMin: 1.6,
      sizeRange: 1.4,
      jitter: 10,
    });
  }

  function spawnCounterAuraFX(char, triggerHitStop = true) {
    if (!char) return;
    char.counterAuraTimer = 0.52;
    state.counterFlash = 0.24;
    if (triggerHitStop) {
      state.hitStopTimer = 0.055;
    }

    spawnRipple(char.x, char.y, '#fde047', '', {
      kind: 'counter_aura',
      secondaryColor: '#f59e0b',
      radius: 18,
      growSpeed: 158,
      alpha: 1.0,
      fadeSpeed: 2.05,
      lineWidth: 5.2,
    });
    spawnRipple(char.x, char.y, '#fef08a', '', {
      kind: 'counter_aura',
      secondaryColor: '#fbbf24',
      radius: 10,
      growSpeed: 118,
      alpha: 0.92,
      fadeSpeed: 1.75,
      lineWidth: 3.0,
      delay: 0.045,
    });

    spawnParticles(char.x, char.y, '#fde047', 10, 1.35, {
      kind: 'ray',
      palette: ['#fde047', '#fbbf24', '#ffffff'],
      length: 24,
      lifeMin: 0.24,
      lifeRange: 0.18,
      sizeMin: 2.2,
      sizeRange: 1.8,
      drag: 0.89,
    });
    spawnParticles(char.x, char.y, '#fef08a', 8, 0.78, {
      kind: 'star',
      palette: ['#fef08a', '#fde047', '#f59e0b', '#ffffff'],
      lifeMin: 0.36,
      lifeRange: 0.26,
      sizeMin: 3.0,
      sizeRange: 2.8,
      drag: 0.93,
      gravityY: -22,
      jitter: 18,
    });
  }

  function spawnSkillImpactFX(skillId, x, y, vx, vy, opts = {}) {
    const {
      chargeBoost = 0,
      isMegaSmash = false,
      isMisfire = false,
      char = null,
      isTopSide = false,
    } = opts;

    if (isMisfire) {
      spawnParticles(x, y, '#f87171', 8, 0.75, { kind: 'dot', lifeMin: 0.2, lifeRange: 0.16 });
      spawnRipple(x, y, '#f87171', '', { growSpeed: 85, fadeSpeed: 1.8 });
      return;
    }

    const dirAngle = Math.atan2(vy || (isTopSide ? 1 : -1), vx || 0);

    if (skillId === 'drive') {
      // 1. Drive (Space): Lime-yellow light rays bursting from paddle contact!
      const rayCount = 9 + Math.round(chargeBoost * 5);
      spawnParticles(x, y, '#e5ff5c', rayCount, 1.15 + chargeBoost * 0.45, {
        kind: 'ray',
        baseAngle: dirAngle,
        spread: Math.PI * 0.92,
        palette: ['#e5ff5c', '#f7ffad', '#ffffff'],
        length: 19 + chargeBoost * 11,
        lifeMin: 0.2,
        lifeRange: 0.16,
        sizeMin: 2.0,
        sizeRange: 1.8,
        drag: 0.88,
      });
      spawnParticles(x, y, '#e5ff5c', 5, 0.75, {
        kind: 'dot',
        palette: ['#e5ff5c', '#f7ffad'],
        lifeMin: 0.22,
        lifeRange: 0.18,
      });
      spawnRipple(x, y, '#e5ff5c', '', { growSpeed: 120, fadeSpeed: 1.8, lineWidth: 2.8 });
    } else if (skillId === 'dink') {
      // 2. Dink (Q): Ice-blue water ripples at paddle contact + slow-falling sparkles!
      spawnRipple(x, y, '#38bdf8', '', {
        kind: 'water',
        secondaryColor: '#bae6fd',
        radius: 6,
        growSpeed: 58,
        alpha: 0.92,
        fadeSpeed: 1.45,
        lineWidth: 2.1,
      });
      spawnRipple(x, y, '#7dd3fc', '', {
        kind: 'water',
        secondaryColor: '#e0f2fe',
        radius: 5,
        growSpeed: 50,
        alpha: 0.78,
        fadeSpeed: 1.32,
        lineWidth: 1.6,
        delay: 0.08,
      });
      spawnParticles(x, y, '#38bdf8', 8, 0.42, {
        kind: 'sparkle',
        palette: ['#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
        drag: 0.94,
        gravityY: 26,
        lifeMin: 0.46,
        lifeRange: 0.3,
        sizeMin: 2.3,
        sizeRange: 2.4,
        jitter: 14,
      });
    } else if (skillId === 'spin') {
      // 3. Spin (W): Swirling purple energy burst!
      spawnParticles(x, y, '#c084fc', 10 + Math.round(chargeBoost * 4), 1.0 + chargeBoost * 0.3, {
        kind: 'ray',
        palette: ['#c084fc', '#e879f9', '#f5d0fe'],
        length: 15 + chargeBoost * 6,
        lifeMin: 0.22,
        lifeRange: 0.18,
        sizeMin: 2.0,
        sizeRange: 1.6,
      });
      spawnRipple(x, y, '#c084fc', '', { growSpeed: 125, fadeSpeed: 1.75, lineWidth: 2.8 });
      spawnRipple(x, y, '#e879f9', '', { growSpeed: 96, fadeSpeed: 1.65, lineWidth: 1.9, delay: 0.055 });
    } else if (skillId === 'smash') {
      // 4. Smash (E): Massive fiery orange-red explosion & shockwave!
      const rayCount = isMegaSmash ? 14 : 10 + Math.round(chargeBoost * 4);
      const emberCount = isMegaSmash ? 10 : 8;
      spawnParticles(x, y, '#fb923c', rayCount, isMegaSmash ? 1.75 : 1.38 + chargeBoost * 0.35, {
        kind: 'ray',
        palette: ['#fb923c', '#ef4444', '#fde047'],
        length: isMegaSmash ? 28 : 22 + chargeBoost * 6,
        lifeMin: 0.22,
        lifeRange: 0.18,
        sizeMin: 2.4,
        sizeRange: 2.2,
        drag: 0.87,
      });
      spawnParticles(x, y, '#ef4444', emberCount, isMegaSmash ? 1.35 : 1.05, {
        kind: 'ember',
        palette: ['#ef4444', '#fb923c', '#fde047'],
        drag: 0.92,
        gravityY: -18,
        lifeMin: 0.34,
        lifeRange: 0.24,
        sizeMin: 2.6,
        sizeRange: 3.2,
        jitter: 10,
      });
      spawnRipple(x, y, '#fb923c', '', {
        kind: 'shockwave',
        secondaryColor: '#ef4444',
        radius: 10,
        growSpeed: isMegaSmash ? 210 : 175,
        alpha: 0.98,
        fadeSpeed: 2.3,
        lineWidth: 4.2,
      });
    } else if (skillId === 'lob') {
      // 5. Lob (R): Emerald & rainbow soaring rays + floating shimmer!
      spawnParticles(x, y, '#34d399', 8, 0.95 + chargeBoost * 0.25, {
        kind: 'ray',
        baseAngle: dirAngle,
        spread: 1.15,
        palette: ['#34d399', '#6ee7b7', '#38bdf8', '#fde047'],
        length: 18,
        lifeMin: 0.24,
        lifeRange: 0.18,
        sizeMin: 2.0,
        sizeRange: 1.6,
      });
      spawnParticles(x, y, '#34d399', 8, 0.52, {
        kind: 'sparkle',
        palette: ['#34d399', '#38bdf8', '#a78bfa', '#f472b6', '#fde047'],
        drag: 0.94,
        gravityY: -22,
        lifeMin: 0.42,
        lifeRange: 0.28,
        sizeMin: 2.3,
        sizeRange: 2.3,
        jitter: 12,
      });
      spawnRipple(x, y, '#34d399', '', { growSpeed: 108, fadeSpeed: 1.55, lineWidth: 2.6 });
    } else if (skillId === 'slice') {
      // 6. Slice (F): Neon-pink crescent slash right at contact + razor streaks!
      if (char) {
        spawnSliceSlashFX(char, isTopSide);
      } else {
        spawnRipple(x, y, '#f472b6', '', {
          kind: 'slash',
          secondaryColor: '#fdf2f8',
          radius: 36,
          growSpeed: 46,
          alpha: 0.96,
          fadeSpeed: 4.2,
          angle: dirAngle,
          sweep: 1.55,
          lineWidth: 8,
        });
      }
      spawnParticles(x, y, '#f472b6', 9, 1.3 + chargeBoost * 0.3, {
        kind: 'ray',
        baseAngle: dirAngle,
        spread: 0.72,
        palette: ['#f472b6', '#fbcfe8', '#ffffff'],
        length: 22,
        lifeMin: 0.18,
        lifeRange: 0.14,
        sizeMin: 1.7,
        sizeRange: 1.5,
        drag: 0.87,
      });
      spawnRipple(x, y, '#f472b6', '', { growSpeed: 132, fadeSpeed: 2.0, lineWidth: 2.2 });
    }
  }

  function spawnBounceSkillFX(b, label = '1/2') {
    const shot = b.shotType || 'drive';
    if (shot === 'dink') {
      // Concentric ice-blue water ripples + slow-falling sparkles at landing spot near net!
      const nearNet = !isDuelLike() || Math.abs(b.y - NET_Y) <= NVZ_DEPTH + 48;
      spawnRipple(b.x, b.y, '#38bdf8', label, {
        kind: 'water',
        secondaryColor: '#bae6fd',
        radius: 6,
        growSpeed: 54,
        alpha: 0.95,
        fadeSpeed: 1.2,
        lineWidth: 2.3,
      });
      spawnRipple(b.x, b.y, '#7dd3fc', '', {
        kind: 'water',
        secondaryColor: '#e0f2fe',
        radius: 5,
        growSpeed: 46,
        alpha: 0.82,
        fadeSpeed: 1.12,
        lineWidth: 1.8,
        delay: 0.085,
      });
      if (nearNet) {
        spawnRipple(b.x, b.y, '#38bdf8', '', {
          kind: 'water',
          secondaryColor: '#ffffff',
          radius: 4,
          growSpeed: 38,
          alpha: 0.68,
          fadeSpeed: 1.05,
          lineWidth: 1.4,
          delay: 0.17,
        });
      }
      spawnParticles(b.x, b.y, '#38bdf8', nearNet ? 9 : 6, 0.38, {
        kind: 'sparkle',
        palette: ['#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
        drag: 0.94,
        gravityY: 26,
        lifeMin: 0.5,
        lifeRange: 0.32,
        sizeMin: 2.3,
        sizeRange: 2.5,
        jitter: 12,
      });
    } else if (shot === 'spin') {
      // Purple spark burst when Spin ball bounces!
      const spinDir = b.curveAccelX !== 0 ? Math.sign(b.curveAccelX) : b.spinX >= 0 ? 1 : -1;
      spawnRipple(b.x, b.y, '#c084fc', label, { growSpeed: 118, fadeSpeed: 1.55, lineWidth: 2.8 });
      spawnParticles(b.x, b.y, '#c084fc', 10, 1.08, {
        kind: 'ray',
        baseAngle: spinDir > 0 ? 0 : Math.PI,
        spread: Math.PI * 1.4,
        palette: ['#c084fc', '#e879f9', '#f5d0fe', '#ffffff'],
        length: 16,
        lifeMin: 0.22,
        lifeRange: 0.18,
        sizeMin: 1.9,
        sizeRange: 1.7,
      });
      spawnParticles(b.x, b.y, '#e879f9', 4, 0.72, {
        kind: 'dot',
        palette: ['#c084fc', '#f5d0fe'],
        lifeMin: 0.24,
        lifeRange: 0.16,
      });
    } else if (shot === 'smash') {
      // Scorch mark + fiery shockwave + sparks + impact screen shake!
      spawnRipple(b.x, b.y, '#fb923c', '', {
        kind: 'scorch',
        secondaryColor: '#ef4444',
        radius: 24,
        growSpeed: 5,
        alpha: 0.9,
        fadeSpeed: 0.42,
      });
      spawnRipple(b.x, b.y, '#fb923c', label, {
        kind: 'shockwave',
        secondaryColor: '#ef4444',
        radius: 10,
        growSpeed: 190,
        alpha: 0.98,
        fadeSpeed: 2.1,
        lineWidth: 4.2,
      });
      spawnParticles(b.x, b.y, '#fb923c', 10, 1.25, {
        kind: 'ember',
        palette: ['#ef4444', '#fb923c', '#fde047'],
        drag: 0.9,
        gravityY: -14,
        lifeMin: 0.3,
        lifeRange: 0.22,
        sizeMin: 2.5,
        sizeRange: 3.0,
      });
      state.screenShake = Math.max(state.screenShake, 5.8);
    } else if (shot === 'lob') {
      spawnRipple(b.x, b.y, '#34d399', label, { growSpeed: 105, fadeSpeed: 1.45, lineWidth: 2.6 });
      spawnParticles(b.x, b.y, '#34d399', 7, 0.55, {
        kind: 'sparkle',
        palette: ['#34d399', '#38bdf8', '#fde047', '#f472b6'],
        drag: 0.93,
        gravityY: -18,
        lifeMin: 0.36,
        lifeRange: 0.24,
        sizeMin: 2.2,
        sizeRange: 2.2,
      });
    } else if (shot === 'slice') {
      const skidAng = Math.atan2(b.vy, b.vx);
      spawnRipple(b.x, b.y, '#f472b6', label, { growSpeed: 120, fadeSpeed: 1.65, lineWidth: 2.4 });
      spawnParticles(b.x, b.y, '#f472b6', 8, 1.05, {
        kind: 'ray',
        baseAngle: skidAng,
        spread: 0.85,
        palette: ['#f472b6', '#fbcfe8', '#ffffff'],
        length: 17,
        lifeMin: 0.18,
        lifeRange: 0.14,
        sizeMin: 1.6,
        sizeRange: 1.4,
      });
    } else {
      spawnRipple(b.x, b.y, '#e5ff5c', label, { growSpeed: 105, fadeSpeed: 1.45, lineWidth: 2.6 });
      spawnParticles(b.x, b.y, '#e5ff5c', 5, 0.65, {
        kind: 'ray',
        palette: ['#e5ff5c', '#f7ffad'],
        length: 11,
        lifeMin: 0.18,
        lifeRange: 0.12,
        sizeMin: 1.6,
        sizeRange: 1.4,
      });
    }
  }

  function spawnPopup(x, y, text, color = '#ffffff', scale = 1, options = {}) {
    // Hard limit: keep max 3 popups on screen simultaneously so ball stays 100% clear!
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
  }

  // =========================================================================
  // INPUT HANDLING: 4 ARROWS MOVE + Q W E R F + SPACE SKILLS
  // =========================================================================
  const KEY_TO_SKILL = {
    Space: 'drive',
    KeyQ: 'dink',
    KeyW: 'spin',
    KeyE: 'smash',
    KeyR: 'lob',
    KeyF: 'slice',
  };

  function beginChargeOrSwing(skillOverride, sourceKey = 'Space') {
    const chosenSkill = SKILLS[skillOverride] ? skillOverride : state.armedSkill || 'drive';

    // Online Guest forwards skill press directly to Host (with inverted wing bias!)
    if (isOnlineGuest()) {
      if (isSkillBlockedForServe(chosenSkill)) {
        sfx.playNetSound(true);
        return;
      }
      state.armedSkill = chosenSkill;
      updateControlsUI();
      if (state.mode === 'playing' || (state.mode === 'serve_ready' && state.server === 'ai')) {
        const localBias = getDirectionBias();
        sendNetMessage({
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
    if (isOnlineHost() && state.mode === 'serve_ready' && state.server === 'ai') {
      state.armedSkill = chosenSkill;
      updateControlsUI();
      return;
    }

    // Rule 3: Official Underhand Serve (Pro Rules) — disallow Smash (E) & Kitchen Dink (Q) on serve!
    if (isSkillBlockedForServe(chosenSkill)) {
      sfx.playNetSound(true);
      spawnPopup(
        state.player.x,
        state.player.y - 52,
        '⚠️ GIAO DƯỚI TAY: Không dùng Smash (E) / Bỏ nhỏ (Q)!',
        '#fbbf24',
        0.96,
        { bouncy: true, speaker: 'player' }
      );
      return;
    }

    state.armedSkill = chosenSkill;
    updateControlsUI();

    if (state.mode === 'serve_ready') {
      state.player.charging = true;
      state.player.chargeStartMs = performance.now();
      state.player.chargeAmount = 0.06;
      state.player.chargeSkill = chosenSkill;
      state.player.chargeKeyCode = sourceKey;
      return;
    }
    if (state.mode !== 'playing') return;

    // If ball is already inside strike reach, swing IMMEDIATELY (zero latency!)
    if (isBallInPlayerSwingReach()) {
      const carryCharge = state.player.charging ? state.player.chargeAmount : 0;
      state.player.charging = false;
      state.player.chargeAmount = 0;
      state.player.chargeKeyCode = null;
      requestSwing(chosenSkill, carryCharge);
    } else {
      // Ball is approaching -> hold to charge this specific skill's power!
      state.player.charging = true;
      state.player.chargeStartMs = performance.now();
      state.player.chargeAmount = 0.06;
      state.player.chargeSkill = chosenSkill;
      state.player.chargeKeyCode = sourceKey;
    }
  }

  function releaseChargeOrSwing(sourceKey) {
    if (isOnlineGuest()) {
      const localBias = getDirectionBias();
      sendNetMessage({
        t: 'action',
        act: 'release',
        key: sourceKey,
        bias: localBias === 0 ? 0 : -localBias,
      });
      return;
    }

    const p = state.player;
    if (!p.charging) return;
    if (sourceKey && p.chargeKeyCode && sourceKey !== p.chargeKeyCode) return;

    const chargeVal = p.chargeAmount;
    const skillToUse = p.chargeSkill || state.armedSkill || 'drive';
    p.charging = false;
    p.chargeAmount = 0;
    p.chargeKeyCode = null;

    if (state.mode === 'serve_ready') {
      launchPlayerServe(chargeVal, skillToUse);
    } else if (state.mode === 'playing') {
      requestSwing(skillToUse, chargeVal);
    }
  }

  function requestSwing(skillOverride, chargePower = 0) {
    if (state.mode !== 'playing') return;
    const p = state.player;
    const chosenSkill = skillOverride || state.armedSkill || 'drive';

    if (p.swingCooldown > 0.05) {
      p.swingBufferTimer = 0.13;
      p.swingBufferSkill = chosenSkill;
      p.swingCharge = chargePower;
      return;
    }
    executeSwing(chosenSkill, chargePower);
  }

  function executeSwing(skillId = 'drive', chargePower = 0) {
    const p = state.player;
    const b = state.ball;
    const exhaustedSlow = getStaminaTier(p.stamina) === 'exhausted' ? 1.28 : 1.0;

    p.swingTimer = p.swingDuration * exhaustedSlow;
    p.swingCooldown = 0.2 * exhaustedSlow;
    p.swingHitApplied = false;
    p.swingBufferTimer = 0;
    p.swingSkill = skillId;
    p.swingCharge = chargePower;

    p.swingDir = b.x >= p.x ? 1 : -1;
    p.handSide = p.swingDir;
    sfx.playSwingWhoosh(skillId);
    if (skillId === 'slice') {
      spawnSliceSlashFX(p, false);
    }

    tryPlayerSwingHit();
  }

  // Optional mouse/touch tap on canvas triggers hold-to-charge Drive (Left) or Dink (Right)
  canvas.addEventListener('pointerdown', (e) => {
    sfx.ensureContext();
    if (e.button === 0) {
      beginChargeOrSwing(state.armedSkill, 'mouse-left');
    } else if (e.button === 2) {
      e.preventDefault();
      beginChargeOrSwing('dink', 'mouse-right');
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) {
      releaseChargeOrSwing('mouse-left');
    } else if (e.button === 2) {
      releaseChargeOrSwing('mouse-right');
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // On-screen 4-Direction D-Pad (Multi-touch safe with pointer capture!)
  for (const [dir, btn] of Object.entries(dpadButtons)) {
    if (!btn) continue;
    let activePointerId = null;
    const startHold = (e) => {
      e.preventDefault();
      sfx.ensureContext();
      activePointerId = e.pointerId;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      state.virtualMove[dir] = true;
      if (isOnlineGuest()) sendGuestInput(true);
      updateControlsUI();
    };
    const endHold = (e) => {
      if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      activePointerId = null;
      state.virtualMove[dir] = false;
      if (isOnlineGuest()) sendGuestInput(true);
      updateControlsUI();
    };
    btn.addEventListener('pointerdown', startHold);
    btn.addEventListener('pointerup', endHold);
    btn.addEventListener('pointercancel', endHold);
    btn.addEventListener('lostpointercapture', endHold);
  }

  // Smart Auto-Chase Toggle (great for relaxed one-thumb mobile play!)
  if (autoChaseBtn) {
    autoChaseBtn.addEventListener('click', () => {
      sfx.ensureContext();
      state.autoChase = !state.autoChase;
      updateHUD();
    });
  }

  // On-screen Skill Buttons: instant pointerdown response + multi-touch Hold-to-Charge + sfx unlock!
  for (const [skillId, btn] of Object.entries(skillButtons)) {
    if (!btn) continue;
    const btnKey = `btn-${skillId}`;
    let activePointerId = null;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sfx.ensureContext();
      activePointerId = e.pointerId;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      beginChargeOrSwing(skillId, btnKey);
    });
    const finishBtnHold = (e) => {
      if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      activePointerId = null;
      releaseChargeOrSwing(btnKey);
    };
    btn.addEventListener('pointerup', finishBtnHold);
    btn.addEventListener('pointercancel', finishBtnHold);
    btn.addEventListener('lostpointercapture', finishBtnHold);
  }

  // AI Difficulty, Mode & Rules toggles
  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const diff = btn.dataset.diff;
      if (AI_PRESETS[diff]) {
        state.difficulty = diff;
        updateControlsUI();
      }
    });
  });

  function setGameType(type) {
    if (type !== 'duel' && type !== 'wall' && type !== 'online') return;
    if (type !== 'online' && state.online.role) {
      cleanupOnlineNetwork();
    }
    state.gameType = type;
    if (type === 'online') {
      openOnlineLobby();
      updateHUD();
      return;
    }
    if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
    if (startMainView) startMainView.classList.remove('hidden');
    updateHUD();
    if (state.mode !== 'start') {
      startGame();
    }
  }

  pickDuelBtn.addEventListener('click', () => setGameType('duel'));
  if (pickOnlineBtn) pickOnlineBtn.addEventListener('click', () => setGameType('online'));
  pickWallBtn.addEventListener('click', () => setGameType('wall'));
  modeToggleBtn.addEventListener('click', () => {
    if (state.gameType === 'duel') {
      setGameType('online');
    } else if (state.gameType === 'online') {
      setGameType('wall');
    } else {
      setGameType('duel');
    }
  });

  rulesToggleBtn.addEventListener('click', () => {
    if (isOnlineGuest()) return; // Host controls rules in Online 2P
    state.proRules = !state.proRules;
    updateHUD();
    updateStaminaAndLiveUI();
    if (state.mode === 'serve_ready' && !state.proRules && state.gameType === 'duel') {
      state.server = 'ai';
      setupNextServe();
    }
    if (isOnlineHost()) broadcastHostState(true);
  });

  // Keyboard Controls: 4 Arrow Keys (+ A/D/S) for Movement, Q W E R F + Space for Skills!
  function isTypingInInput() {
    const el = document.activeElement;
    return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
  }

  function restartMatchOrRematch() {
    if (isOnlineGuest()) {
      sendNetMessage({ t: 'rematch' });
      return;
    }
    startGame();
    if (isOnlineHost()) broadcastHostState(true);
  }

  window.addEventListener('keydown', (e) => {
    if (isTypingInInput()) return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    state.keys[code] = true;

    if (!e.repeat) {
      const mappedSkill = KEY_TO_SKILL[code];
      const customizerOpen = customizerView && !customizerView.classList.contains('hidden');
      const lobbyOpen = onlineLobbyView && !onlineLobbyView.classList.contains('hidden');
      if (mappedSkill) {
        if (state.mode === 'playing' || state.mode === 'serve_ready') {
          beginChargeOrSwing(mappedSkill, code);
        } else if (
          code === 'Space' &&
          !customizerOpen &&
          !lobbyOpen &&
          (state.mode === 'start' ||
            (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35))
        ) {
          restartMatchOrRematch();
        }
      } else if (code === 'Enter' && !customizerOpen && !lobbyOpen) {
        if (
          state.mode === 'start' ||
          (state.mode === 'gameover' && state.time - state.gameOverTime > 0.35)
        ) {
          restartMatchOrRematch();
        }
      }
    }

    if (isOnlineGuest()) sendGuestInput(true);
    updateControlsUI();
  });

  window.addEventListener('keyup', (e) => {
    if (isTypingInInput()) return;
    state.keys[e.code] = false;
    if (KEY_TO_SKILL[e.code]) {
      releaseChargeOrSwing(e.code);
    }
    if (isOnlineGuest()) sendGuestInput(true);
    updateControlsUI();
  });

  startBtn.addEventListener('click', () => {
    if (state.gameType === 'online') {
      openOnlineLobby();
    } else {
      startGame();
    }
  });
  playAgainBtn.addEventListener('click', restartMatchOrRematch);
  restartTopBtn.addEventListener('click', restartMatchOrRematch);

  // =========================================================================
  // ONLINE 2-PLAYER P2P ENGINE (Host Authoritative + Guest 180° Mirroring)
  // Supports both PeerJS WebRTC (cross-device internet) & BroadcastChannel
  // (instant zero-latency same-browser multi-tab testing/play)
  // =========================================================================
  function setOnlineStatus(msg, tone = 'info') {
    if (!onlineStatusBox) return;
    onlineStatusBox.textContent = msg;
    onlineStatusBox.classList.remove('status-ok', 'status-err');
    if (tone === 'ok') onlineStatusBox.classList.add('status-ok');
    if (tone === 'err') onlineStatusBox.classList.add('status-err');
  }

  function cleanupOnlineNetwork() {
    const net = state.online;
    if (net.peerFallbackTimer) {
      clearTimeout(net.peerFallbackTimer);
      net.peerFallbackTimer = null;
    }
    if (net.bc) {
      try {
        net.bc.close();
      } catch {
        // ignore
      }
      net.bc = null;
    }
    if (net.conn) {
      try {
        net.conn.close();
      } catch {
        // ignore
      }
      net.conn = null;
    }
    if (net.peer) {
      try {
        net.peer.destroy();
      } catch {
        // ignore
      }
      net.peer = null;
    }
    net.role = null;
    net.roomCode = '';
    net.connected = false;
    net.transport = null;
    net.guestInput = { dx: 0, dy: 0, bias: 0, autoChase: false };
    net.pendingSfx = [];
    net.lastSentInputKey = '';
    if (hostRoomBox) hostRoomBox.classList.add('hidden');
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'PK';
    for (let i = 0; i < 4; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function normalizeRoomCode(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    const roomMatch = trimmed.match(/[?&]room=([A-Za-z0-9_-]{3,16})/i);
    const extracted = roomMatch ? roomMatch[1] : trimmed;
    return extracted.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
  }

  function queueNetSfx(kind, args = []) {
    if (!isOnlineHost() || !state.online.connected) return;
    state.online.pendingSfx.push({ k: kind, a: args });
    if (state.online.pendingSfx.length > 8) state.online.pendingSfx.shift();
  }

  function sendNetMessage(msg) {
    const net = state.online;
    if (net.transport === 'bc' && net.bc) {
      try {
        net.bc.postMessage({ from: net.role, payload: msg });
      } catch {
        // ignore
      }
    } else if (net.transport === 'peer' && net.conn && net.conn.open) {
      try {
        net.conn.send(msg);
      } catch {
        // ignore
      }
    }
  }

  function openOnlineLobby() {
    if (!startOverlay || !onlineLobbyView) return;
    state.gameType = 'online';
    state.mode = 'start';
    startOverlay.classList.add('visible');
    gameOverOverlay.classList.remove('visible');
    if (startMainView) startMainView.classList.add('hidden');
    if (customizerView) customizerView.classList.add('hidden');
    onlineLobbyView.classList.remove('hidden');
    updateHUD();
  }

  function closeOnlineLobby() {
    cleanupOnlineNetwork();
    state.gameType = 'duel';
    state.mode = 'start';
    if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
    if (startMainView) startMainView.classList.remove('hidden');
    startOverlay.classList.add('visible');
    updateHUD();
  }

  function onOnlineMatchConnected(peerProfile) {
    const net = state.online;
    net.connected = true;
    if (net.role === 'host') {
      if (peerProfile) net.guestProfile = { ...net.guestProfile, ...peerProfile };
      setOnlineStatus(`✅ ${getGuestDisplayName()} đã vào phòng! Đang bắt đầu trận đấu...`, 'ok');
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      startGame();
      broadcastHostState(true);
    } else if (net.role === 'guest') {
      if (peerProfile) net.hostProfile = { ...peerProfile };
      setOnlineStatus(
        `✅ Đã kết nối với Chủ phòng ${getHostDisplayName()}! Kích hoạt Camera Mirror 180°...`,
        'ok'
      );
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      startOverlay.classList.remove('visible');
      gameOverOverlay.classList.remove('visible');
      updateHUD();
    }
  }

  function hostCreateRoom() {
    sfx.ensureContext();
    cleanupOnlineNetwork();
    state.gameType = 'online';
    const code = generateRoomCode();
    const net = state.online;
    net.role = 'host';
    net.roomCode = code;

    if (hostRoomCodeEl) hostRoomCodeEl.textContent = code;
    if (hostRoomBox) hostRoomBox.classList.remove('hidden');
    setOnlineStatus(`⏳ Phòng ${code} đang mở! Gửi mã hoặc Copy Link cho đối thủ vào đấu...`);

    // 1. Instant same-browser BroadcastChannel listener
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`solo_pickleball_room_${code}`);
      net.bc = bc;
      bc.onmessage = (ev) => {
        const data = ev.data;
        if (!data || data.from === 'host') return;
        const msg = data.payload;
        if (!msg) return;
        if (msg.t === 'bc_hello') {
          net.transport = 'bc';
          if (net.peer) {
            try {
              net.peer.destroy();
            } catch {
              // ignore
            }
            net.peer = null;
          }
          sendNetMessage({ t: 'bc_welcome', profile: state.playerProfile });
          onOnlineMatchConnected(msg.profile);
          return;
        }
        handleNetMessage(msg);
      };
    }

    // 2. Real cross-device P2P via PeerJS WebRTC DataChannel
    if (typeof Peer !== 'undefined') {
      try {
        const peer = new Peer(`sppro-v1-${code}`, {
          debug: 0,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          },
        });
        net.peer = peer;
        peer.on('open', () => {
          if (!net.connected) {
            setOnlineStatus(`🟢 Phòng ${code} đã sẵn sàng Online! Chờ Khách (Guest) tham gia...`, 'ok');
          }
        });
        peer.on('connection', (conn) => {
          if (net.connected) {
            conn.close();
            return;
          }
          net.conn = conn;
          net.transport = 'peer';
          conn.on('open', () => {
            conn.send({ t: 'welcome', profile: state.playerProfile });
          });
          conn.on('data', (msg) => {
            if (msg && msg.t === 'hello') {
              onOnlineMatchConnected(msg.profile);
              return;
            }
            handleNetMessage(msg);
          });
          conn.on('close', () => {
            if (state.gameType === 'online' && net.role === 'host') {
              net.connected = false;
              state.mode = 'start';
              openOnlineLobby();
              setOnlineStatus('⚠️ Khách (Guest) đã thoát phòng. Tạo phòng mới hoặc chờ kết nối lại!', 'err');
            }
          });
        });
        peer.on('error', () => {
          if (!net.connected) {
            setOnlineStatus(
              `📡 Phòng ${code} sẵn sàng (chế độ cục bộ / chờ mạng P2P). Chia sẻ mã ${code} để vào!`,
              'info'
            );
          }
        });
      } catch {
        // Fallback smoothly to BroadcastChannel
      }
    }

    updateHUD();
  }

  function guestJoinRoom(rawCode) {
    sfx.ensureContext();
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 3) {
      setOnlineStatus('⚠️ Vui lòng nhập mã phòng hợp lệ (VD: PK4829)!', 'err');
      return;
    }

    cleanupOnlineNetwork();
    state.gameType = 'online';
    const net = state.online;
    net.role = 'guest';
    net.roomCode = code;
    setOnlineStatus(`🔗 Đang kết nối vào phòng ${code} với góc nhìn Lật Đối Xứng 180°...`);

    let connectedLocally = false;

    // 1. Try instant same-browser BroadcastChannel first
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`solo_pickleball_room_${code}`);
      net.bc = bc;
      bc.onmessage = (ev) => {
        const data = ev.data;
        if (!data || data.from === 'guest') return;
        const msg = data.payload;
        if (!msg) return;
        if (msg.t === 'bc_welcome') {
          connectedLocally = true;
          net.transport = 'bc';
          if (net.peerFallbackTimer) {
            clearTimeout(net.peerFallbackTimer);
            net.peerFallbackTimer = null;
          }
          if (net.peer) {
            try {
              net.peer.destroy();
            } catch {
              // ignore
            }
            net.peer = null;
          }
          onOnlineMatchConnected(msg.profile);
          return;
        }
        handleNetMessage(msg);
      };
      bc.postMessage({ from: 'guest', payload: { t: 'bc_hello', profile: state.playerProfile } });
    }

    // 2. If not found in same browser after 220ms, connect across the internet via PeerJS!
    net.peerFallbackTimer = setTimeout(() => {
      if (connectedLocally || net.role !== 'guest' || net.roomCode !== code) return;
      if (typeof Peer === 'undefined') {
        setOnlineStatus(`❌ Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã phòng!`, 'err');
        return;
      }
      try {
        const peer = new Peer(undefined, {
          debug: 0,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          },
        });
        net.peer = peer;
        peer.on('open', () => {
          const conn = peer.connect(`sppro-v1-${code}`, { reliable: true });
          net.conn = conn;
          net.transport = 'peer';
          conn.on('open', () => {
            conn.send({ t: 'hello', profile: state.playerProfile });
          });
          conn.on('data', (msg) => {
            if (msg && msg.t === 'welcome') {
              onOnlineMatchConnected(msg.profile);
              return;
            }
            handleNetMessage(msg);
          });
          conn.on('close', () => {
            if (state.gameType === 'online' && net.role === 'guest') {
              net.connected = false;
              state.mode = 'start';
              openOnlineLobby();
              setOnlineStatus('⚠️ Chủ phòng đã đóng kết nối.', 'err');
            }
          });
          conn.on('error', () => {
            setOnlineStatus(`❌ Không thể kết nối vào phòng ${code}. Kiểm tra lại mã phòng!`, 'err');
          });
        });
        peer.on('error', () => {
          if (!net.connected) {
            setOnlineStatus(`❌ Không tìm thấy phòng ${code}. Hãy chắc chắn Chủ phòng đã tạo phòng!`, 'err');
          }
        });
      } catch {
        setOnlineStatus(`❌ Lỗi khởi tạo kết nối tới phòng ${code}.`, 'err');
      }
    }, 220);

    updateHUD();
  }

  function handleNetMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const net = state.online;

    if (net.role === 'host') {
      if (msg.t === 'input') {
        // Guest already inverted (dx = -dx, dy = -dy) before sending!
        net.guestInput.dx = Math.max(-1, Math.min(1, Number(msg.dx) || 0));
        net.guestInput.dy = Math.max(-1, Math.min(1, Number(msg.dy) || 0));
        net.guestInput.bias = Math.max(-1, Math.min(1, Number(msg.bias) || 0));
        net.guestInput.autoChase = Boolean(msg.autoChase);
      } else if (msg.t === 'action') {
        if (msg.act === 'begin') {
          beginGuestChargeOrSwing(msg.skill, msg.key || 'Space', Number(msg.bias) || 0);
        } else if (msg.act === 'release') {
          releaseGuestChargeOrSwing(msg.key || 'Space', Number(msg.bias) || 0);
        }
      } else if (msg.t === 'rematch') {
        startGame();
        broadcastHostState(true);
      } else if (msg.t === 'profile' && msg.profile) {
        net.guestProfile = { ...net.guestProfile, ...msg.profile };
        updateHUD();
      }
      return;
    }

    if (net.role === 'guest') {
      if (msg.t === 'state') {
        applyHostStateSnapshot(msg);
      }
    }
  }

  function sendGuestInput(force = false) {
    if (!isOnlineGuest() || !state.online.connected) return;
    const now = performance.now();
    const raw = getLocalMoveInput();
    // REQUIREMENT 3: Automatically invert Guest movement vector (dx = -dx, dy = -dy) before sending to Host!
    const inv = getInvertedGuestVector(raw.dx, raw.dy);
    const localBias = getDirectionBias();
    const invBias = localBias === 0 ? 0 : -localBias;

    const sig = `${inv.dx},${inv.dy},${invBias},${state.autoChase ? 1 : 0}`;
    if (!force && sig === state.online.lastSentInputKey && now - state.online.lastInputSendMs < 110) {
      return;
    }
    if (!force && now - state.online.lastInputSendMs < 24) return;

    state.online.lastSentInputKey = sig;
    state.online.lastInputSendMs = now;
    sendNetMessage({
      t: 'input',
      dx: inv.dx,
      dy: inv.dy,
      bias: invBias,
      autoChase: state.autoChase,
    });
  }

  function broadcastHostState(force = false) {
    if (!isOnlineHost() || !state.online.connected) return;
    const now = performance.now();
    const minInterval = state.online.transport === 'bc' ? 16 : 30;
    if (!force && now - state.online.lastStateBroadcastMs < minInterval) return;
    state.online.lastStateBroadcastMs = now;

    const packChar = (c) => ({
      x: Math.round(c.x * 10) / 10,
      y: Math.round(c.y * 10) / 10,
      vx: Math.round(c.vx),
      vy: Math.round(c.vy),
      stamina: Math.round(c.stamina * 10) / 10,
      walkPhase: Math.round(c.walkPhase * 100) / 100,
      handSide: c.handSide,
      tilt: Math.round(c.tilt * 1000) / 1000,
      charging: c.charging,
      chargeAmount: Math.round((c.chargeAmount || 0) * 100) / 100,
      chargeSkill: c.chargeSkill || 'drive',
      swingTimer: Math.round(c.swingTimer * 1000) / 1000,
      swingDuration: c.swingDuration,
      swingDir: c.swingDir,
      swingSkill: c.swingSkill,
      hitFlash: Math.round(c.hitFlash * 100) / 100,
      counterAuraTimer: Math.round((c.counterAuraTimer || 0) * 100) / 100,
    });

    const b = state.ball;
    const snapshot = {
      t: 'state',
      mode: state.mode,
      proRules: state.proRules,
      playerScore: state.playerScore,
      aiScore: state.aiScore,
      server: state.server,
      serveSide: state.serveSide,
      serveTargetBox: state.serveTargetBox,
      rally: state.rally,
      rallyShots: state.rallyShots,
      bestRally: state.bestRallyThisMatch,
      hostProfile: state.playerProfile,
      guestProfile: state.online.guestProfile,
      player: packChar(state.player),
      ai: packChar(state.ai),
      guestStrikeRange: isBallInGuestSwingReach(),
      ball: {
        x: Math.round(b.x * 10) / 10,
        y: Math.round(b.y * 10) / 10,
        z: Math.round(b.z * 10) / 10,
        vx: Math.round(b.vx),
        vy: Math.round(b.vy),
        vz: Math.round(b.vz),
        curveAccelX: Math.round(b.curveAccelX),
        sliceSpin: b.sliceSpin,
        isServeBall: b.isServeBall,
        shotType: b.shotType,
        shotPower: Math.round(b.shotPower * 100) / 100,
        rotX: Math.round(b.rotX * 100) / 100,
        rotY: Math.round(b.rotY * 100) / 100,
        phase: b.phase,
        bounces: b.bounces,
        inStrikeRange: b.inStrikeRange,
        trail: b.trail.map((pt) => [
          Math.round(pt.x),
          Math.round(pt.y),
          Math.round(pt.z),
          pt.type,
          pt.phase,
        ]),
      },
      lastSmartTarget: {
        x: Math.round(state.lastSmartTarget.x),
        y: Math.round(state.lastSmartTarget.y),
        color: state.lastSmartTarget.color,
        alpha: Math.round(state.lastSmartTarget.alpha * 100) / 100,
      },
      netShake: Math.round(state.netShake * 100) / 100,
      netCordFlash: {
        alpha: Math.round(state.netCordFlash.alpha * 100) / 100,
        x: Math.round(state.netCordFlash.x),
      },
      kitchenFaultFlash: Math.round(state.kitchenFaultFlash * 100) / 100,
      screenShake: Math.round(state.screenShake * 10) / 10,
      counterFlash: Math.round(state.counterFlash * 100) / 100,
      ripples: state.ripples.slice(0, 18).map((r) => ({
        x: Math.round(r.x),
        y: Math.round(r.y),
        radius: Math.round(r.radius),
        alpha: Math.round(r.alpha * 100) / 100,
        maxAlpha: r.maxAlpha || 0.95,
        color: r.color,
        secondaryColor: r.secondaryColor || '',
        label: r.label,
        kind: r.kind || 'ring',
        angle: r.angle ? Math.round(r.angle * 100) / 100 : 0,
        sweep: r.sweep || 1.5,
        lineWidth: r.lineWidth || 2.6,
        delay: r.delay ? Math.round(r.delay * 100) / 100 : 0,
      })),
      particles: state.particles.slice(0, 48).map((pt) => ({
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        vx: Math.round(pt.vx || 0),
        vy: Math.round(pt.vy || 0),
        life: Math.round(pt.life * 100) / 100,
        maxLife: pt.maxLife,
        size: pt.size,
        color: pt.color,
        kind: pt.kind || 'dot',
        rot: pt.rot ? Math.round(pt.rot * 100) / 100 : 0,
        length: pt.length ? Math.round(pt.length) : 0,
      })),
      popups: state.popups.map((pop) => ({
        x: Math.round(pop.x),
        y: Math.round(pop.y),
        baseY: Math.round(pop.baseY !== undefined ? pop.baseY : pop.y),
        speaker: pop.speaker || null,
        text: pop.text,
        color: pop.color,
        scale: pop.scale,
        bouncy: pop.bouncy,
        life: Math.round(pop.life * 100) / 100,
        maxLife: pop.maxLife,
      })),
      sfx: state.online.pendingSfx.splice(0, state.online.pendingSfx.length),
      matchOver: state.mode === 'gameover' ? state.online.lastMatchOver : null,
    };

    sendNetMessage(snapshot);
  }

  function applyHostStateSnapshot(snap) {
    const prevMode = state.mode;
    state.mode = snap.mode;
    state.proRules = Boolean(snap.proRules);
    state.playerScore = snap.playerScore;
    state.aiScore = snap.aiScore;
    state.server = snap.server;
    state.serveSide = snap.serveSide;
    if (snap.serveTargetBox) state.serveTargetBox = snap.serveTargetBox;
    state.rally = snap.rally;
    state.rallyShots = snap.rallyShots;
    state.bestRallyThisMatch = snap.bestRally || 0;
    if (snap.hostProfile) state.online.hostProfile = snap.hostProfile;
    state.online.guestStrikeRange = Boolean(snap.guestStrikeRange);

    if (snap.player) Object.assign(state.player, snap.player);
    if (snap.ai) Object.assign(state.ai, snap.ai);

    if (snap.ball) {
      const b = state.ball;
      b.x = snap.ball.x;
      b.y = snap.ball.y;
      b.z = snap.ball.z;
      b.vx = snap.ball.vx;
      b.vy = snap.ball.vy;
      b.vz = snap.ball.vz;
      b.curveAccelX = snap.ball.curveAccelX;
      b.sliceSpin = snap.ball.sliceSpin;
      b.isServeBall = snap.ball.isServeBall;
      b.shotType = snap.ball.shotType;
      b.shotPower = snap.ball.shotPower;
      b.rotX = snap.ball.rotX;
      b.rotY = snap.ball.rotY;
      b.phase = snap.ball.phase;
      b.bounces = snap.ball.bounces;
      b.inStrikeRange = Boolean(snap.guestStrikeRange);
      b.trail = (snap.ball.trail || []).map((t) => ({
        x: t[0],
        y: t[1],
        z: t[2],
        type: t[3],
        phase: t[4],
      }));
    }

    if (snap.lastSmartTarget) state.lastSmartTarget = snap.lastSmartTarget;
    state.netShake = snap.netShake || 0;
    if (snap.netCordFlash) state.netCordFlash = snap.netCordFlash;
    state.kitchenFaultFlash = snap.kitchenFaultFlash || 0;
    state.screenShake = snap.screenShake || 0;
    state.counterFlash = snap.counterFlash || 0;
    state.ripples = snap.ripples || [];
    state.particles = snap.particles || [];
    state.popups = snap.popups || [];

    if (Array.isArray(snap.sfx)) {
      for (const ev of snap.sfx) {
        if (ev.k === 'paddle') sfx.playPaddleHit(...ev.a);
        else if (ev.k === 'bounce') sfx.playCourtBounce(...ev.a);
        else if (ev.k === 'net') sfx.playNetSound(...ev.a);
        else if (ev.k === 'point') sfx.playPointSound(...ev.a);
        else if (ev.k === 'counter') sfx.playCounterChime();
        else if (ev.k === 'whoosh') sfx.playSwingWhoosh(...ev.a);
      }
    }

    if (snap.mode !== 'gameover') {
      gameOverOverlay.classList.remove('visible');
      startOverlay.classList.remove('visible');
    } else if (prevMode !== 'gameover' && snap.matchOver) {
      const mo = snap.matchOver;
      const guestWon = mo.winner === 'ai';
      triggerMatchOver(
        guestWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI!',
        guestWon ? `${mo.guestName} đã thắng trận Online!` : `${mo.hostName} đã giành chiến thắng!`,
        `Tỉ số chung cuộc: ${mo.guestName} ${mo.guestScore} - ${mo.hostScore} ${mo.hostName}`,
        guestWon
      );
    }

    updateHUD();
    updateStaminaAndLiveUI();
  }

  if (createRoomBtn) createRoomBtn.addEventListener('click', hostCreateRoom);
  if (joinRoomBtn) {
    joinRoomBtn.addEventListener('click', () => {
      guestJoinRoom(joinRoomInput ? joinRoomInput.value : '');
    });
  }
  if (joinRoomInput) {
    joinRoomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        guestJoinRoom(joinRoomInput.value);
      }
    });
  }
  if (copyInviteLinkBtn) {
    copyInviteLinkBtn.addEventListener('click', () => {
      const code = state.online.roomCode;
      if (!code) return;
      const base = `${window.location.origin}${window.location.pathname}`;
      const inviteUrl = `${base}?room=${encodeURIComponent(code)}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(inviteUrl).then(
          () => setOnlineStatus(`📋 Đã copy link mời: ${inviteUrl}`, 'ok'),
          () => setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok')
        );
      } else {
        setOnlineStatus(`🔗 Link mời phòng ${code}: ${inviteUrl}`, 'ok');
      }
    });
  }
  if (closeOnlineLobbyBtn) closeOnlineLobbyBtn.addEventListener('click', closeOnlineLobby);
  if (onlineCustomizerBtn) {
    onlineCustomizerBtn.addEventListener('click', () => {
      state.online.returnToLobbyFromCustomizer = true;
      if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
      openCustomizer();
    });
  }

  // =========================================================================
  // ATHLETE CUSTOMIZER (Name, Jersey, Headgear, Skin, Paddle + Live Preview)
  // =========================================================================
  function syncCustomizerUI() {
    const prof = state.playerProfile;
    if (playerNameInput && document.activeElement !== playerNameInput) {
      playerNameInput.value = prof.name;
    }
    jerseyBtns.forEach((b) => b.classList.toggle('active', b.dataset.jersey === prof.jersey));
    headgearBtns.forEach((b) => b.classList.toggle('active', b.dataset.headgear === prof.headgear));
    skinBtns.forEach((b) => b.classList.toggle('active', b.dataset.skin === prof.skin));
    paddleBtns.forEach((b) => b.classList.toggle('active', b.dataset.paddle === prof.paddle));
    updateHUD();
    renderPreviewCharacter();
  }

  function openCustomizer() {
    if (!startMainView || !customizerView) return;
    startMainView.classList.add('hidden');
    if (onlineLobbyView) onlineLobbyView.classList.add('hidden');
    customizerView.classList.remove('hidden');
    syncCustomizerUI();
  }

  function closeCustomizer() {
    if (!startMainView || !customizerView) return;
    customizerView.classList.add('hidden');
    if (state.online.returnToLobbyFromCustomizer && onlineLobbyView) {
      state.online.returnToLobbyFromCustomizer = false;
      onlineLobbyView.classList.remove('hidden');
    } else {
      startMainView.classList.remove('hidden');
    }
    updateHUD();
  }

  if (openCustomizerBtn) openCustomizerBtn.addEventListener('click', openCustomizer);
  if (closeCustomizerBtn) closeCustomizerBtn.addEventListener('click', closeCustomizer);
  if (customizerStartBtn) {
    customizerStartBtn.addEventListener('click', () => {
      closeCustomizer();
      startGame();
    });
  }

  if (playerNameInput) {
    playerNameInput.addEventListener('input', () => {
      const raw = playerNameInput.value.slice(0, 16);
      state.playerProfile.name = raw.trim().length > 0 ? raw.trim() : 'Bạn';
      savePlayerProfile(state.playerProfile);
      updateHUD();
      renderPreviewCharacter();
    });
  }

  jerseyBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.jersey;
      if (PROFILE_PRESETS.jersey[val]) {
        state.playerProfile.jersey = val;
        savePlayerProfile(state.playerProfile);
        syncCustomizerUI();
      }
    });
  });

  headgearBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.headgear;
      if (PROFILE_PRESETS.headgear.includes(val)) {
        state.playerProfile.headgear = val;
        savePlayerProfile(state.playerProfile);
        syncCustomizerUI();
      }
    });
  });

  skinBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.skin;
      if (PROFILE_PRESETS.skin[val]) {
        state.playerProfile.skin = val;
        savePlayerProfile(state.playerProfile);
        syncCustomizerUI();
      }
    });
  });

  paddleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.paddle;
      if (PROFILE_PRESETS.paddle[val]) {
        state.playerProfile.paddle = val;
        savePlayerProfile(state.playerProfile);
        syncCustomizerUI();
      }
    });
  });

  soundToggleBtn.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    soundToggleBtn.textContent = sfx.enabled ? '🔊' : '🔇';
    soundToggleBtn.setAttribute('aria-pressed', String(sfx.enabled));
  });

  // =========================================================================
  // PLAYER HIT DETECTION, STAMINA CONSUMPTION, COUNTER MATRIX & MISFIRE PHYSICS
  // =========================================================================
  function isBallInPlayerSwingReach() {
    const p = state.player;
    const b = state.ball;
    if (b.phase !== 'to_player') return false;
    if (b.z > 168) return false;

    // Realistic character + extended arm + 52px paddle reach
    const dx = b.x - p.x;
    const dy = b.y - p.y;

    const reachX = 66;
    const reachYFront = 70;
    const reachYBack = 40;

    if (Math.abs(dx) > reachX) return false;
    if (dy < -reachYFront || dy > reachYBack) return false;

    const normX = dx / reachX;
    const normY = dy < 0 ? dy / reachYFront : dy / reachYBack;
    return normX * normX + normY * normY <= 1.08;
  }

  function tryPlayerSwingHit() {
    const p = state.player;
    const b = state.ball;

    if (p.swingHitApplied) return false;
    const elapsedSwing = p.swingDuration - p.swingTimer;
    if (p.swingTimer <= 0 || elapsedSwing > p.swingActiveWindow) return false;
    if (state.time - b.lastHitTime < 0.17) return false;
    if (!isBallInPlayerSwingReach()) return false;

    // 1. Pro Rules Check (Double-Bounce Rule & Kitchen Foot Fault)
    if (isDuelLike() && state.proRules) {
      if (state.rallyShots < 2 && b.bounces === 0) {
        p.swingHitApplied = true;
        sfx.playNetSound(true);
        queueNetSfx('net', [true]);
        const turnMsg =
          state.rallyShots === 0
            ? '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng giao nảy 1 lần!'
            : '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng trả giao nảy 1 lần!';
        spawnPopup(CENTER_X, BOT_NVZ_Y + 52, turnMsg, '#f87171', 0.98, { bouncy: true });
        awardDuelPoint('ai', 'Lỗi vô-lê sớm (Luật Nảy 2 Lần)');
        return true;
      }

      // Authentic rule: Foot Fault when PLAYER'S FEET step inside the Kitchen during a Volley!
      if (b.bounces === 0 && p.y - 10 < BOT_NVZ_Y) {
        p.swingHitApplied = true;
        state.kitchenFaultFlash = 1.0;
        sfx.playNetSound(true);
        queueNetSfx('net', [true]);
        spawnPopup(CENTER_X, BOT_NVZ_Y + 52, '⚠️ KITCHEN FAULT! (Chân dẫm bếp khi Volley)', '#f87171', 1.0);
        awardDuelPoint('ai', 'Lỗi chân dẫm Kitchen');
        return true;
      }
    }

    const skillId = SKILLS[p.swingSkill] ? p.swingSkill : 'drive';
    const skill = SKILLS[skillId];
    const chargeBoost = Math.max(0, Math.min(1, p.swingCharge || 0));

    p.swingHitApplied = true;
    p.hitFlash = 1;
    b.lastHitTime = state.time;

    // 2. Evaluate Counter-Play Matchup BEFORE spending stamina!
    const aiNearKitchen = isDuelLike() && state.ai.y > TOP_NVZ_Y - 40;
    const matchup = evaluateMatchup(b.shotType, b.shotPower, skillId, b.z, aiNearKitchen);

    // 3. Calculate Stamina Cost (scales cleanly with Hold-to-Charge for ALL 6 skills!)
    let totalCost = skill.cost + Math.round(skill.cost * 0.42 * chargeBoost);
    if (matchup.status === 'mismatch') {
      totalCost = Math.round(totalCost * 1.35);
    }

    const staminaBefore = p.stamina;
    const deficit = totalCost > 0 ? Math.max(0, (totalCost - staminaBefore) / totalCost) : 0;
    const isExhausted = getStaminaTier(staminaBefore) === 'exhausted';
    // Physics-based misfire severity (0 = crisp & clean, > 0.28 = noticeable misfire!)
    const fatigueSeverity =
      skillId === 'dink'
        ? deficit * 0.35 // Dink stays very forgiving as a recovery tool!
        : Math.min(1, deficit + (isExhausted ? 0.42 : 0));
    const isMisfire = fatigueSeverity >= 0.32;

    // Deduct stamina (refund 40% on a clean Counter!)
    let actualSpend = totalCost;
    if (matchup.status === 'counter' && !isMisfire) {
      actualSpend = Math.round(totalCost * 0.6);
      sfx.playCounterChime();
    }
    p.stamina = Math.max(0, p.stamina - actualSpend);
    p.regenDelay = STAMINA_REGEN_DELAY;

    // 4. Compute Smart Auto-Target for this Skill (+ optional A/D or ←/→ wing bias!)
    const aim = getSmartAutoTarget(skillId, chargeBoost);
    let targetX = aim.x;
    let targetY = aim.y;

    const isVolley = b.bounces === 0;
    const isSweetSpot = !isMisfire && elapsedSwing < 0.09;
    const isMegaSmash = skillId === 'smash' && matchup.status === 'counter' && !isMisfire;

    // Update Rally & High Score
    state.rally += 1;
    state.rallyShots += 1;
    if (state.rally > state.bestRallyThisMatch) state.bestRallyThisMatch = state.rally;
    if (state.rally > state.highScore) {
      state.highScore = state.rally;
      state.newRecordThisRun = true;
      saveHighScore(state.highScore);
    }

    // 5. Compute Speed & Ballistic Trajectory scaled strongly by Hold-to-Charge for EACH skill!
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

    let forwardSpeed = Math.max(
      290,
      Math.min(940, (465 + rallyPace + (isSweetSpot ? 40 : 0)) * chargeMult * skillSpeedMult)
    );

    // Charge also sharpens Lob depth to baseline & Dink/Slice bite
    if (skillId === 'lob' && chargeBoost > 0.25 && isDuelLike()) {
      targetY = Math.max(COURT_TOP + 16, targetY - chargeBoost * 24);
    }

    // Apply Realistic Physics Penalties for Misfire (Low Stamina) or Counter Mismatch!
    let forceLowNet = false;
    let forcePopUp = false;
    let misfireTag = '';

    if (isMisfire) {
      // Deterministic-feeling physical breakdown when exhausted
      const sprayDir = (Math.random() < 0.5 ? -1 : 1) * (65 + fatigueSeverity * 95);
      if (skillId === 'smash') {
        if (Math.random() < 0.55) {
          forceLowNet = true; // Wrist collapses -> slams into net!
          misfireTag = '💨 HỤT HƠI! SMASH LỖI LƯỚI!';
        } else {
          targetX += sprayDir;
          targetY -= 65; // Sprays deep OUT
          misfireTag = '💨 HỤT HƠI! SMASH LỆCH NGOÀI!';
        }
        forwardSpeed *= 0.84;
      } else if (skillId === 'lob') {
        // Short lob mid-court -> AI Smashes it!
        targetY = TOP_NVZ_Y - 10;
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
        forceLowNet = true; // Slice backspin drags flat drive/smash down into the net!
      } else if (skillId === 'smash') {
        targetX += (Math.random() < 0.5 ? -1 : 1) * 75;
        forceLowNet = Math.random() < 0.5;
      }
    }

    // Calculate ballistic (vx, vy, vz) straight to (targetX, targetY)
    let curveAccelX = 0;
    if (skillId === 'spin' && !isMisfire) {
      // Holding W longer increases Magnus bend up to 1.75x!
      const curveDir = Math.random() < 0.5 ? 1 : -1;
      curveAccelX = curveDir * skill.curveAccel * (1 + chargeBoost * 0.75);
    } else if (skillId === 'slice' && !isMisfire) {
      const curveDir = targetX >= b.x ? -1 : 1;
      curveAccelX = curveDir * skill.curveAccel * (1 + chargeBoost * 0.65);
    }

    let vz;
    let vx;
    if (isDuelLike()) {
      const distY = Math.max(120, b.y - targetY);
      const flightTime = distY / forwardSpeed;
      const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

      // Compensate initial vx for Magnus curve & air drag so clean shots land strictly IN bounds!
      vx =
        (targetX - b.x - 0.42 * curveAccelX * flightTime * flightTime) /
        Math.max(0.25, flightTime * dragApprox);
      vx = Math.max(-440, Math.min(440, vx));

      // Brief subtle flash showing where Smart Auto-Target placed the shot
      if (!isMisfire && !forceLowNet) {
        state.lastSmartTarget = {
          x: Math.max(COURT_LEFT + 16, Math.min(COURT_RIGHT - 16, targetX)),
          y: Math.max(COURT_TOP + 16, Math.min(NET_Y - 22, targetY)),
          color: skill.color,
          alpha: 0.78,
        };
      }

      if (forceLowNet) {
        const distToNet = Math.max(40, b.y - NET_Y);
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
        const rawTNet = Math.max(0.14, (b.y - NET_Y) / forwardSpeed);
        const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
        vz = (48 - b.z + 0.5 * GRAVITY * tNet * tNet) / tNet;
      } else {
        vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.24, flightTime);
        const distToNet = Math.max(40, b.y - NET_Y);
        const tNet = distToNet / forwardSpeed;
        const zAtNet = b.z + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
        const minNetZ = isMegaSmash ? 44 : 50;
        if (zAtNet < minNetZ) {
          vz = (minNetZ - b.z + 0.5 * GRAVITY * tNet * tNet) / Math.max(0.14, tNet);
        }
      }
    } else {
      // Wall mode
      const distY = Math.max(80, b.y - WALL_BOTTOM);
      const flightTime = distY / forwardSpeed;
      vx = (targetX - b.x) / Math.max(0.25, flightTime);
      vx = Math.max(-360, Math.min(360, vx));
      const wallZ = skillId === 'lob' ? 185 : skillId === 'slice' ? 42 : skillId === 'dink' ? 92 : 76;
      vz = (wallZ - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.22, flightTime);
    }

    b.vx = vx;
    b.vy = -forwardSpeed;
    b.vz = Math.max(90, Math.min(720, vz));
    b.curveAccelX = curveAccelX;
    b.shotType = forcePopUp ? 'lob' : skillId;
    b.shotPower = Math.min(1, forwardSpeed / 780);
    b.sliceSpin = skillId === 'slice' && !isMisfire;
    b.slicePower = 0.45 + chargeBoost * 0.55;
    b.isServeBall = false;
    b.netCheckedThisFlight = false;
    b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : vx * 0.025;
    b.spinY = b.sliceSpin ? forwardSpeed * 0.04 : -forwardSpeed * 0.024;
    b.phase = 'to_opponent';
    b.bounces = 0;

    // Audio & Visual Callouts (highlighting Charged Skill strength!)
    const isHighCharge = chargeBoost >= 0.6;
    const pctTag = isHighCharge ? ` ${Math.round(chargeBoost * 100)}%` : '';
    sfx.playPaddleHit(isSweetSpot || isHighCharge, state.rally, skillId, false, isMegaSmash || (skillId === 'smash' && isHighCharge), isMisfire);
    queueNetSfx('paddle', [isSweetSpot || isHighCharge, state.rally, skillId, true, isMegaSmash || (skillId === 'smash' && isHighCharge), isMisfire]);
    state.screenShake =
      isMegaSmash || (skillId === 'smash' && isHighCharge)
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
      char: p,
      isTopSide: false,
    });
    if (matchup.status === 'counter' && !isMisfire) {
      spawnCounterAuraFX(p, true);
    }

    if (isMisfire) {
      spawnPopup(b.x, b.y - 26, misfireTag, '#f87171', 1.04);
      // Opponent taunts right above opponent's head when player misfires!
      if (isDuelLike()) {
        spawnPopup(state.ai.x, state.ai.y - 44, pickRandom(TROLL_LINES.aiTaunt), '#fda4af', 1.12, {
          bouncy: true,
          speaker: 'ai',
        });
      }
    } else if (matchup.status === 'counter') {
      queueNetSfx('counter', []);
      // Prominent golden bouncy Counter Troll Popup right above Player's head!
      spawnPopup(
        p.x,
        p.y - 54,
        pickRandom(TROLL_LINES.playerCounter),
        '#fde047',
        1.24,
        { bouncy: true, speaker: 'player' }
      );
      spawnPopup(b.x, b.y - 22, `${matchup.label}${pctTag} (+40%⚡)`, '#4ade80', 1.0);
    } else if (matchup.status === 'mismatch') {
      spawnPopup(b.x, b.y - 26, matchup.label, '#fbbf24', 1.02);
      if (isDuelLike() && Math.random() < 0.7) {
        spawnPopup(state.ai.x, state.ai.y - 44, pickRandom(TROLL_LINES.aiTaunt), '#fda4af', 1.08, {
          bouncy: true,
          speaker: 'ai',
        });
      }
    } else {
      // Skill callout + 70% chance Player Skill Troll Popup above player's head!
      if (skillId === 'smash') {
        spawnPopup(b.x, b.y - 24, isHighCharge ? `🔥 MAX SMASH${pctTag}!!` : '🔥 SMASH!', '#fb923c', isHighCharge ? 1.2 : 1.1);
      } else if (skillId === 'lob') {
        spawnPopup(b.x, b.y - 24, isHighCharge ? `🌈 SKY LOB${pctTag}!` : '🌈 LOB BỔNG!', '#34d399', 1.08);
      } else if (skillId === 'slice') {
        spawnPopup(b.x, b.y - 22, isHighCharge ? `🔪 RAZOR SLICE${pctTag}!` : '🔪 CẮT SLICE!', '#f472b6', 1.06);
      } else if (skillId === 'spin') {
        spawnPopup(b.x, b.y - 24, isHighCharge ? `🌀 SUPER XOÁY${pctTag}!` : '🌀 BÓNG XOÁY!', '#c084fc', 1.08);
      } else if (skillId === 'dink') {
        spawnPopup(b.x, b.y - 22, isHighCharge ? `🪶 DINK SẮC${pctTag}!` : '🪶 BỎ NHỎ!', '#38bdf8', 1.04);
      } else if (isHighCharge) {
        spawnPopup(b.x, b.y - 24, `⚡ POWER DRIVE${pctTag}!`, '#fde047', 1.1);
      } else if (isVolley) {
        spawnPopup(b.x, b.y - 20, 'VOLLEY!', '#7dd3fc', 0.94);
      }

      if (Math.random() < 0.7 && TROLL_LINES.playerSkill[skillId]) {
        spawnPopup(p.x, p.y - 54, pickRandom(TROLL_LINES.playerSkill[skillId]), skill.color, 1.06, {
          bouncy: true,
          speaker: 'player',
        });
      }
    }

    updateHUD();
    updateStaminaAndLiveUI();
    return true;
  }

  // =========================================================================
  // UPDATE PLAYER CHARACTER (4-Arrow Movement + Stamina Speed Scaling + Inertia)
  // =========================================================================
  function updatePlayer(dt) {
    const p = state.player;
    const prevX = p.x;
    const prevY = p.y;

    const rawMove = getLocalMoveInput();
    let moveX = rawMove.dx;
    let moveY = rawMove.dy;

    // Smart Auto-Chase when enabled and user isn't manually overriding via D-Pad / Arrow keys
    let isAutoChasing = false;
    if (moveX === 0 && moveY === 0 && state.autoChase && state.mode === 'playing') {
      const b = state.ball;
      let chaseX = CENTER_X;
      let chaseY = isDuelLike() ? BOT_NVZ_Y + 92 : WALL_NVZ_Y + 190;

      if (b.phase === 'to_player') {
        const landing = predictBallLanding(b);
        chaseX = landing ? landing.x : b.x;
        chaseY = landing ? landing.y + 18 : b.y + 20;

        if (isDuelLike()) {
          // Smartly stay behind Kitchen line until ball bounces (avoids Kitchen Fault!)
          const avoidKitchen = state.proRules && b.bounces === 0;
          const minChaseY = avoidKitchen ? BOT_NVZ_Y + 16 : NET_Y + 46;
          chaseY = Math.max(minChaseY, Math.min(LOGICAL_H - 36, chaseY));
          chaseX = Math.max(COURT_LEFT - 20, Math.min(COURT_RIGHT + 20, chaseX));
        } else {
          chaseY = Math.max(WALL_NVZ_Y + 16, Math.min(LOGICAL_H - 36, chaseY));
          chaseX = Math.max(WALL_COURT_LEFT - 20, Math.min(WALL_COURT_RIGHT + 20, chaseX));
        }
      }

      const dx = chaseX - p.x;
      const dy = chaseY - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        moveX = dx / dist;
        moveY = dy / dist;
        isAutoChasing = true;
      }
    }

    const speedMult = getSpeedMultForStamina(p.stamina);
    const maxSpeed = PLAYER_BASE_SPEED * speedMult * (isAutoChasing ? 0.92 : 1.0);
    const accel = 2600;
    const decel = 2400;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      const targetVx = (moveX / len) * maxSpeed;
      const targetVy = (moveY / len) * maxSpeed;
      p.vx += (targetVx - p.vx) * Math.min(1, (accel * dt) / Math.max(120, maxSpeed));
      p.vy += (targetVy - p.vy) * Math.min(1, (accel * dt) / Math.max(120, maxSpeed));
    } else {
      const curSpd = Math.hypot(p.vx, p.vy);
      if (curSpd > 0) {
        const drop = Math.min(curSpd, decel * dt);
        p.vx -= (p.vx / curSpd) * drop;
        p.vy -= (p.vy / curSpd) * drop;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    let clamped = clampPlayerPosition(p.x, p.y);
    if (state.mode === 'serve_ready' && isDuelLike() && state.server === 'player') {
      const minServeX = state.serveSide > 0 ? CENTER_X + 20 : COURT_LEFT + 20;
      const maxServeX = state.serveSide > 0 ? COURT_RIGHT - 20 : CENTER_X - 20;
      // Rule 1: Under Pro Rules, lock server strictly behind the baseline (COURT_BOTTOM)!
      const minServeY = state.proRules ? COURT_BOTTOM + 8 : COURT_BOTTOM - 32;
      clamped = {
        x: Math.max(minServeX, Math.min(maxServeX, clamped.x)),
        y: Math.max(minServeY, Math.min(LOGICAL_H - 22, clamped.y)),
      };
    }
    p.x = clamped.x;
    p.y = clamped.y;

    const actualDist = Math.hypot(p.x - prevX, p.y - prevY);
    const currentSpeed = actualDist / Math.max(dt, 0.004);
    p.walkPhase += actualDist * 0.14;

    // Stamina drain when running fast; regenerate when standing still / slow!
    if (p.regenDelay > 0) p.regenDelay = Math.max(0, p.regenDelay - dt);

    if (state.mode === 'playing') {
      const isRunning = (moveX !== 0 || moveY !== 0) && currentSpeed > 60;
      if (isRunning) {
        p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN_RUN * dt);
        p.regenDelay = Math.max(p.regenDelay, 0.22);
      } else if (p.regenDelay <= 0) {
        p.stamina = Math.min(MAX_STAMINA, p.stamina + STAMINA_REGEN_IDLE * dt);
      }
    }

    // Naturally switch Forehand / Backhand side toward incoming ball
    if (state.ball.phase === 'to_player' && p.swingTimer <= 0) {
      p.handSide = state.ball.x >= p.x ? 1 : -1;
    }

    const targetTilt = Math.max(-0.22, Math.min(0.22, p.vx * 0.0005));
    p.tilt += (targetTilt - p.tilt) * (1 - Math.exp(-16 * dt));

    // Charge power meter (smooth progressive 0.62s ramp so short/mid/full holds feel clearly distinct!)
    if (p.charging) {
      const elapsedSec = Math.max(0, (performance.now() - p.chargeStartMs) / 1000);
      p.chargeAmount = Math.min(1, 0.06 + elapsedSec / 0.62);
    }

    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5.5);
    if (p.counterAuraTimer > 0) p.counterAuraTimer = Math.max(0, p.counterAuraTimer - dt);
    if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
    if (p.swingCooldown > 0) p.swingCooldown = Math.max(0, p.swingCooldown - dt);
    if (p.swingBufferTimer > 0) {
      p.swingBufferTimer = Math.max(0, p.swingBufferTimer - dt);
      if (p.swingCooldown <= 0.02) {
        executeSwing(p.swingBufferSkill || state.armedSkill, p.swingCharge || 0);
      }
    }
  }

  // =========================================================================
  // HOST-AUTHORITATIVE ONLINE GUEST SIMULATION (Top half y < 430 on 640x860)
  // Receives inverted (dx, dy) from Guest and runs identical physics + rules!
  // =========================================================================
  function isBallInGuestSwingReach() {
    const g = state.ai;
    const b = state.ball;
    if (b.phase !== 'to_opponent') return false;
    if (b.z > 168) return false;

    const dx = b.x - g.x;
    const dy = b.y - g.y;
    const reachX = 66;
    const reachYFront = 70; // toward net (+y)
    const reachYBack = 40; // behind guest (-y)

    if (Math.abs(dx) > reachX) return false;
    if (dy > reachYFront || dy < -reachYBack) return false;

    const normX = dx / reachX;
    const normY = dy > 0 ? dy / reachYFront : dy / reachYBack;
    return normX * normX + normY * normY <= 1.08;
  }

  function beginGuestChargeOrSwing(skillOverride, sourceKey = 'Space', worldBias = 0) {
    if (!isOnlineHost()) return;
    const g = state.ai;
    const chosenSkill = SKILLS[skillOverride] ? skillOverride : 'drive';

    if (state.mode === 'serve_ready' && state.server === 'ai') {
      if (isSkillBlockedForServe(chosenSkill, true)) {
        sfx.playNetSound(true);
        queueNetSfx('net', [true]);
        spawnPopup(
          g.x,
          g.y - 44,
          '⚠️ GIAO DƯỚI TAY: Không dùng Smash (E) / Bỏ nhỏ (Q)!',
          '#fbbf24',
          0.96,
          { bouncy: true, speaker: 'ai' }
        );
        return;
      }
      g.charging = true;
      g.chargeStartMs = performance.now();
      g.chargeAmount = 0.06;
      g.chargeSkill = chosenSkill;
      g.chargeKeyCode = sourceKey;
      return;
    }

    if (state.mode !== 'playing') return;

    if (isBallInGuestSwingReach()) {
      const carryCharge = g.charging ? g.chargeAmount : 0;
      g.charging = false;
      g.chargeAmount = 0;
      g.chargeKeyCode = null;
      requestGuestSwing(chosenSkill, carryCharge, worldBias);
    } else {
      g.charging = true;
      g.chargeStartMs = performance.now();
      g.chargeAmount = 0.06;
      g.chargeSkill = chosenSkill;
      g.chargeKeyCode = sourceKey;
    }
  }

  function releaseGuestChargeOrSwing(sourceKey, worldBias = 0) {
    if (!isOnlineHost()) return;
    const g = state.ai;
    if (!g.charging) return;
    if (sourceKey && g.chargeKeyCode && sourceKey !== g.chargeKeyCode) return;

    const chargeVal = g.chargeAmount;
    const skillToUse = g.chargeSkill || 'drive';
    g.charging = false;
    g.chargeAmount = 0;
    g.chargeKeyCode = null;

    if (state.mode === 'serve_ready' && state.server === 'ai') {
      launchGuestServe(chargeVal, skillToUse, worldBias);
    } else if (state.mode === 'playing') {
      requestGuestSwing(skillToUse, chargeVal, worldBias);
    }
  }

  function requestGuestSwing(skillOverride, chargePower = 0, worldBias = 0) {
    if (state.mode !== 'playing') return;
    const g = state.ai;
    const chosenSkill = skillOverride || 'drive';

    if (g.swingCooldown > 0.05) {
      g.swingBufferTimer = 0.13;
      g.swingBufferSkill = chosenSkill;
      g.swingCharge = chargePower;
      return;
    }
    executeGuestSwing(chosenSkill, chargePower, worldBias);
  }

  function executeGuestSwing(skillId = 'drive', chargePower = 0, worldBias = 0) {
    const g = state.ai;
    const b = state.ball;
    const exhaustedSlow = getStaminaTier(g.stamina) === 'exhausted' ? 1.28 : 1.0;

    g.swingTimer = g.swingDuration * exhaustedSlow;
    g.swingCooldown = 0.2 * exhaustedSlow;
    g.swingHitApplied = false;
    g.swingBufferTimer = 0;
    g.swingSkill = skillId;
    g.swingCharge = chargePower;

    g.swingDir = b.x >= g.x ? 1 : -1;
    g.handSide = g.swingDir;
    sfx.playSwingWhoosh(skillId);
    queueNetSfx('whoosh', [skillId]);
    if (skillId === 'slice') {
      spawnSliceSlashFX(g, true);
    }

    tryGuestSwingHit(worldBias);
  }

  function tryGuestSwingHit(worldBias = 0) {
    const g = state.ai;
    const b = state.ball;

    if (g.swingHitApplied) return false;
    const elapsedSwing = g.swingDuration - g.swingTimer;
    if (g.swingTimer <= 0 || elapsedSwing > g.swingActiveWindow) return false;
    if (state.time - b.lastHitTime < 0.17) return false;
    if (!isBallInGuestSwingReach()) return false;

    // 1. Pro Rules Check (Double-Bounce Rule & Kitchen Foot Fault for Guest)
    if (state.proRules) {
      if (state.rallyShots < 2 && b.bounces === 0) {
        g.swingHitApplied = true;
        sfx.playNetSound(true);
        queueNetSfx('net', [true]);
        const turnMsg =
          state.rallyShots === 0
            ? '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng giao nảy 1 lần!'
            : '⚠️ LỖI NẢY 2 LẦN: Phải chờ bóng trả giao nảy 1 lần!';
        spawnPopup(CENTER_X, TOP_NVZ_Y - 52, turnMsg, '#f87171', 0.98, { bouncy: true });
        awardDuelPoint('player', 'Lỗi vô-lê sớm (Luật Nảy 2 Lần)');
        return true;
      }

      if (b.bounces === 0 && g.y + 10 > TOP_NVZ_Y) {
        g.swingHitApplied = true;
        state.kitchenFaultFlash = 1.0;
        sfx.playNetSound(true);
        queueNetSfx('net', [true]);
        spawnPopup(CENTER_X, TOP_NVZ_Y - 52, '⚠️ KITCHEN FAULT! (Chân dẫm bếp khi Volley)', '#f87171', 1.0);
        awardDuelPoint('player', 'Lỗi chân dẫm Kitchen');
        return true;
      }
    }

    const skillId = SKILLS[g.swingSkill] ? g.swingSkill : 'drive';
    const skill = SKILLS[skillId];
    const chargeBoost = Math.max(0, Math.min(1, g.swingCharge || 0));

    g.swingHitApplied = true;
    g.hitFlash = 1;
    b.lastHitTime = state.time;

    const hostNearKitchen = state.player.y < BOT_NVZ_Y + 40;
    const matchup = evaluateMatchup(b.shotType, b.shotPower, skillId, b.z, hostNearKitchen);

    let totalCost = skill.cost + Math.round(skill.cost * 0.42 * chargeBoost);
    if (matchup.status === 'mismatch') totalCost = Math.round(totalCost * 1.35);

    const staminaBefore = g.stamina;
    const deficit = totalCost > 0 ? Math.max(0, (totalCost - staminaBefore) / totalCost) : 0;
    const isExhausted = getStaminaTier(staminaBefore) === 'exhausted';
    const fatigueSeverity =
      skillId === 'dink' ? deficit * 0.35 : Math.min(1, deficit + (isExhausted ? 0.42 : 0));
    const isMisfire = fatigueSeverity >= 0.32;

    let actualSpend = totalCost;
    if (matchup.status === 'counter' && !isMisfire) {
      actualSpend = Math.round(totalCost * 0.6);
      sfx.playCounterChime();
      queueNetSfx('counter', []);
    }
    g.stamina = Math.max(0, g.stamina - actualSpend);
    g.regenDelay = STAMINA_REGEN_DELAY;

    const aim = getSmartAutoTargetForGuest(skillId, chargeBoost, worldBias);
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

    let forwardSpeed = Math.max(
      290,
      Math.min(940, (465 + rallyPace + (isSweetSpot ? 40 : 0)) * chargeMult * skillSpeedMult)
    );

    if (skillId === 'lob' && chargeBoost > 0.25) {
      targetY = Math.min(COURT_BOTTOM - 16, targetY + chargeBoost * 24);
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
          targetY += 65;
          misfireTag = '💨 HỤT HƠI! SMASH LỆCH NGOÀI!';
        }
        forwardSpeed *= 0.84;
      } else if (skillId === 'lob') {
        targetY = BOT_NVZ_Y + 10;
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
      const curveDir = Math.random() < 0.5 ? 1 : -1;
      curveAccelX = curveDir * skill.curveAccel * (1 + chargeBoost * 0.75);
    } else if (skillId === 'slice' && !isMisfire) {
      const curveDir = targetX >= b.x ? -1 : 1;
      curveAccelX = curveDir * skill.curveAccel * (1 + chargeBoost * 0.65);
    }

    const distY = Math.max(120, targetY - b.y);
    const flightTime = distY / forwardSpeed;
    const dragApprox = Math.pow(AIR_DRAG, flightTime * 30);

    let vx =
      (targetX - b.x - 0.42 * curveAccelX * flightTime * flightTime) /
      Math.max(0.25, flightTime * dragApprox);
    vx = Math.max(-440, Math.min(440, vx));

    if (!isMisfire && !forceLowNet) {
      state.lastSmartTarget = {
        x: Math.max(COURT_LEFT + 16, Math.min(COURT_RIGHT - 16, targetX)),
        y: Math.max(NET_Y + 22, Math.min(COURT_BOTTOM - 16, targetY)),
        color: skill.color,
        alpha: 0.78,
      };
    }

    let vz;
    if (forceLowNet) {
      const distToNet = Math.max(40, NET_Y - b.y);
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
      const rawTNet = Math.max(0.14, (NET_Y - b.y) / forwardSpeed);
      const tNet = rawTNet / Math.pow(AIR_DRAG, rawTNet * 30);
      vz = (48 - b.z + 0.5 * GRAVITY * tNet * tNet) / tNet;
    } else {
      vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.24, flightTime);
      const distToNet = Math.max(40, NET_Y - b.y);
      const tNet = distToNet / forwardSpeed;
      const zAtNet = b.z + vz * tNet - 0.5 * GRAVITY * tNet * tNet;
      const minNetZ = isMegaSmash ? 44 : 50;
      if (zAtNet < minNetZ) {
        vz = (minNetZ - b.z + 0.5 * GRAVITY * tNet * tNet) / Math.max(0.14, tNet);
      }
    }

    b.vx = vx;
    b.vy = forwardSpeed;
    b.vz = Math.max(90, Math.min(720, vz));
    b.curveAccelX = curveAccelX;
    b.shotType = forcePopUp ? 'lob' : skillId;
    b.shotPower = Math.min(1, forwardSpeed / 780);
    b.sliceSpin = skillId === 'slice' && !isMisfire;
    b.slicePower = 0.45 + chargeBoost * 0.55;
    b.isServeBall = false;
    b.netCheckedThisFlight = false;
    b.spinX = curveAccelX !== 0 ? Math.sign(curveAccelX) * 24 : vx * 0.025;
    b.spinY = b.sliceSpin ? -forwardSpeed * 0.04 : forwardSpeed * 0.024;
    b.phase = 'to_player';
    b.bounces = 0;

    const isHighCharge = chargeBoost >= 0.6;
    const pctTag = isHighCharge ? ` ${Math.round(chargeBoost * 100)}%` : '';
    sfx.playPaddleHit(isSweetSpot || isHighCharge, state.rally, skillId, true, isMegaSmash || (skillId === 'smash' && isHighCharge), isMisfire);
    queueNetSfx('paddle', [isSweetSpot || isHighCharge, state.rally, skillId, false, isMegaSmash || (skillId === 'smash' && isHighCharge), isMisfire]);

    state.screenShake =
      isMegaSmash || (skillId === 'smash' && isHighCharge)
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
      char: g,
      isTopSide: true,
    });
    if (matchup.status === 'counter' && !isMisfire) {
      spawnCounterAuraFX(g, true);
    }

    if (isMisfire) {
      spawnPopup(b.x, b.y + 26, misfireTag, '#f87171', 1.04);
      spawnPopup(state.player.x, state.player.y - 52, pickRandom(TROLL_LINES.playerWinPoint), '#fde047', 1.1, {
        bouncy: true,
        speaker: 'player',
      });
    } else if (matchup.status === 'counter') {
      spawnPopup(g.x, g.y - 44, pickRandom(TROLL_LINES.playerCounter), '#fde047', 1.24, {
        bouncy: true,
        speaker: 'ai',
      });
      spawnPopup(b.x, b.y + 22, `${matchup.label}${pctTag} (+40%⚡)`, '#4ade80', 1.0);
    } else if (matchup.status === 'mismatch') {
      spawnPopup(b.x, b.y + 26, matchup.label, '#fbbf24', 1.02);
    } else {
      if (skillId === 'smash') {
        spawnPopup(b.x, b.y + 24, isHighCharge ? `🔥 MAX SMASH${pctTag}!!` : '🔥 SMASH!', '#fb923c', isHighCharge ? 1.2 : 1.1);
      } else if (skillId === 'lob') {
        spawnPopup(b.x, b.y + 24, isHighCharge ? `🌈 SKY LOB${pctTag}!` : '🌈 LOB BỔNG!', '#34d399', 1.08);
      } else if (skillId === 'slice') {
        spawnPopup(b.x, b.y + 22, isHighCharge ? `🔪 RAZOR SLICE${pctTag}!` : '🔪 CẮT SLICE!', '#f472b6', 1.06);
      } else if (skillId === 'spin') {
        spawnPopup(b.x, b.y + 24, isHighCharge ? `🌀 SUPER XOÁY${pctTag}!` : '🌀 BÓNG XOÁY!', '#c084fc', 1.08);
      } else if (skillId === 'dink') {
        spawnPopup(b.x, b.y + 22, isHighCharge ? `🪶 DINK SẮC${pctTag}!` : '🪶 BỎ NHỎ!', '#38bdf8', 1.04);
      } else if (isHighCharge) {
        spawnPopup(b.x, b.y + 24, `⚡ POWER DRIVE${pctTag}!`, '#fde047', 1.1);
      } else if (isVolley) {
        spawnPopup(b.x, b.y + 20, 'VOLLEY!', '#7dd3fc', 0.94);
      }

      if (Math.random() < 0.7 && TROLL_LINES.playerSkill[skillId]) {
        spawnPopup(g.x, g.y - 44, pickRandom(TROLL_LINES.playerSkill[skillId]), skill.color, 1.06, {
          bouncy: true,
          speaker: 'ai',
        });
      }
    }

    updateHUD();
    updateStaminaAndLiveUI();
    return true;
  }

  function updateOnlineGuestOnHost(dt) {
    if (!isOnlineHost()) return;
    const g = state.ai;
    const prevX = g.x;
    const prevY = g.y;
    const gIn = state.online.guestInput;

    let moveX = gIn.dx;
    let moveY = gIn.dy;
    let isAutoChasing = false;

    if (moveX === 0 && moveY === 0 && gIn.autoChase && state.mode === 'playing') {
      const b = state.ball;
      let chaseX = CENTER_X;
      let chaseY = TOP_NVZ_Y - 92;

      if (b.phase === 'to_opponent') {
        const landing = predictBallLanding(b);
        chaseX = landing ? landing.x : b.x;
        chaseY = landing ? landing.y - 18 : b.y - 20;
        const avoidKitchen = state.proRules && b.bounces === 0;
        const maxChaseY = avoidKitchen ? TOP_NVZ_Y - 16 : NET_Y - 46;
        chaseY = Math.max(36, Math.min(maxChaseY, chaseY));
        chaseX = Math.max(COURT_LEFT - 20, Math.min(COURT_RIGHT + 20, chaseX));
      }

      const dx = chaseX - g.x;
      const dy = chaseY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        moveX = dx / dist;
        moveY = dy / dist;
        isAutoChasing = true;
      }
    }

    const speedMult = getSpeedMultForStamina(g.stamina);
    const maxSpeed = PLAYER_BASE_SPEED * speedMult * (isAutoChasing ? 0.92 : 1.0);
    const accel = 2600;
    const decel = 2400;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      const targetVx = (moveX / len) * maxSpeed;
      const targetVy = (moveY / len) * maxSpeed;
      g.vx += (targetVx - g.vx) * Math.min(1, (accel * dt) / Math.max(120, maxSpeed));
      g.vy += (targetVy - g.vy) * Math.min(1, (accel * dt) / Math.max(120, maxSpeed));
    } else {
      const curSpd = Math.hypot(g.vx, g.vy);
      if (curSpd > 0) {
        const drop = Math.min(curSpd, decel * dt);
        g.vx -= (g.vx / curSpd) * drop;
        g.vy -= (g.vy / curSpd) * drop;
      }
    }

    g.x += g.vx * dt;
    g.y += g.vy * dt;

    let clamped = clampGuestPosition(g.x, g.y);
    if (state.mode === 'serve_ready' && state.server === 'ai') {
      const minServeX = state.serveSide > 0 ? CENTER_X + 20 : COURT_LEFT + 20;
      const maxServeX = state.serveSide > 0 ? COURT_RIGHT - 20 : CENTER_X - 20;
      // Under Pro Rules, lock Guest server strictly behind top baseline (COURT_TOP)!
      const maxServeY = state.proRules ? COURT_TOP - 8 : COURT_TOP + 32;
      clamped = {
        x: Math.max(minServeX, Math.min(maxServeX, clamped.x)),
        y: Math.max(22, Math.min(maxServeY, clamped.y)),
      };
    }
    g.x = clamped.x;
    g.y = clamped.y;

    const actualDist = Math.hypot(g.x - prevX, g.y - prevY);
    const currentSpeed = actualDist / Math.max(dt, 0.004);
    g.walkPhase += actualDist * 0.14;

    if (g.regenDelay > 0) g.regenDelay = Math.max(0, g.regenDelay - dt);
    if (state.mode === 'playing') {
      const isRunning = (moveX !== 0 || moveY !== 0) && currentSpeed > 60;
      if (isRunning) {
        g.stamina = Math.max(0, g.stamina - STAMINA_DRAIN_RUN * dt);
        g.regenDelay = Math.max(g.regenDelay, 0.22);
      } else if (g.regenDelay <= 0) {
        g.stamina = Math.min(MAX_STAMINA, g.stamina + STAMINA_REGEN_IDLE * dt);
      }
    }

    if (state.ball.phase === 'to_opponent' && g.swingTimer <= 0) {
      g.handSide = state.ball.x >= g.x ? 1 : -1;
    }

    const targetTilt = Math.max(-0.22, Math.min(0.22, g.vx * 0.0005));
    g.tilt += (targetTilt - g.tilt) * (1 - Math.exp(-16 * dt));

    if (g.charging) {
      const elapsedSec = Math.max(0, (performance.now() - g.chargeStartMs) / 1000);
      g.chargeAmount = Math.min(1, 0.06 + elapsedSec / 0.62);
    }

    if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt * 5.5);
    if (g.counterAuraTimer > 0) g.counterAuraTimer = Math.max(0, g.counterAuraTimer - dt);
    if (g.swingTimer > 0) g.swingTimer = Math.max(0, g.swingTimer - dt);
    if (g.swingCooldown > 0) g.swingCooldown = Math.max(0, g.swingCooldown - dt);
    if (g.swingBufferTimer > 0) {
      g.swingBufferTimer = Math.max(0, g.swingBufferTimer - dt);
      if (g.swingCooldown <= 0.02) {
        executeGuestSwing(g.swingBufferSkill || 'drive', g.swingCharge || 0, gIn.bias);
      }
    }
  }

  // =========================================================================
  // AI OPPONENT CHARACTER (Real Stamina + Tactical Counter-Play + Footwork Inertia!)
  // =========================================================================
  function updateAI(dt) {
    if (state.gameType !== 'duel') return;

    const ai = state.ai;
    const b = state.ball;
    const preset = AI_PRESETS[state.difficulty] || AI_PRESETS.medium;

    if (ai.hitFlash > 0) ai.hitFlash = Math.max(0, ai.hitFlash - dt * 5);
    if (ai.counterAuraTimer > 0) ai.counterAuraTimer = Math.max(0, ai.counterAuraTimer - dt);
    if (ai.swingTimer > 0) ai.swingTimer = Math.max(0, ai.swingTimer - dt);
    if (ai.swingCooldown > 0) ai.swingCooldown = Math.max(0, ai.swingCooldown - dt);
    if (ai.regenDelay > 0) ai.regenDelay = Math.max(0, ai.regenDelay - dt);

    if (state.mode !== 'playing') return;

    ai.thinkTimer -= dt;
    if (ai.thinkTimer <= 0) {
      ai.thinkTimer = preset.reactionDelay;

      if (b.phase === 'to_opponent' && b.vy < 0) {
        const landing = predictBallLanding(b);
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
      } else {
        // AI advances near Kitchen on Dink rallies -> creates authentic Lob opportunities!
        const aggroY = b.shotType === 'dink' ? TOP_NVZ_Y - 20 : 195;
        ai.targetX = CENTER_X + (state.player.x - CENTER_X) * 0.25;
        ai.targetY = aggroY;
      }
    }

    // Footwork inertia + Stamina speed scaling!
    const speedMult = getSpeedMultForStamina(ai.stamina);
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

    const prevX = ai.x;
    const prevY = ai.y;
    ai.x += ai.vx * dt;
    ai.y += ai.vy * dt;

    ai.x = Math.max(COURT_LEFT - 32, Math.min(COURT_RIGHT + 32, ai.x));
    ai.y = Math.max(COURT_TOP + 16, Math.min(NET_Y - 44, ai.y));

    const moved = Math.hypot(ai.x - prevX, ai.y - prevY);
    const aiSpeed = moved / Math.max(dt, 0.004);
    ai.walkPhase += moved * 0.14;

    // AI Stamina drain / regen
    if (aiSpeed > 95) {
      ai.stamina = Math.max(0, ai.stamina - STAMINA_DRAIN_RUN * 0.92 * dt);
      ai.regenDelay = Math.max(ai.regenDelay, 0.22);
    } else if (ai.regenDelay <= 0) {
      ai.stamina = Math.min(MAX_STAMINA, ai.stamina + STAMINA_REGEN_IDLE * 0.92 * dt);
    }

    if (b.phase === 'to_opponent' && ai.swingTimer <= 0) {
      ai.handSide = b.x >= ai.x ? 1 : -1;
    }

    const targetTilt = Math.max(-0.22, Math.min(0.22, ai.vx * 0.0005));
    ai.tilt += (targetTilt - ai.tilt) * (1 - Math.exp(-15 * dt));

    // AI Swing Check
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

  function executeAIShot(preset) {
    const ai = state.ai;
    const b = state.ball;

    // Tactical AI skill selection (responds to player's shot & manages AI's own stamina!)
    const aiTired = ai.stamina < 28;
    const isPopUp = aiTired ? Math.random() < 0.36 : Math.random() < preset.popUpChance;
    let aiSkillId = 'drive';

    if (aiTired) {
      // Tired AI favors low-cost Dink or defensive Lob to recover stamina!
      aiSkillId = Math.random() < 0.65 ? 'dink' : 'lob';
    } else if (!isPopUp && Math.random() < preset.counterIQ) {
      // Smart Counter-Play by AI!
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
    ai.stamina = Math.max(0, ai.stamina - skill.cost * (aiMatchup.status === 'counter' ? 0.55 : 0.9));
    ai.regenDelay = STAMINA_REGEN_DELAY;

    ai.swingTimer = ai.swingDuration;
    ai.swingCooldown = 0.34;
    ai.swingDir = b.x >= ai.x ? 1 : -1;
    ai.handSide = ai.swingDir;
    ai.swingSkill = aiSkillId;
    ai.hitFlash = 1;
    b.lastHitTime = state.time;
    state.rallyShots += 1;

    const openSide = state.player.x < CENTER_X ? 1 : -1;
    let aimX = CENTER_X + openSide * (55 + Math.random() * 90) + (Math.random() - 0.5) * 60;
    aimX = Math.max(COURT_LEFT + 30, Math.min(COURT_RIGHT - 30, aimX));
    if (aiMisfire) {
      aimX += (Math.random() < 0.5 ? -1 : 1) * 95; // Tired AI can spray OUT!
    }

    const targetLandY = isPopUp
      ? BOT_NVZ_Y + 60
      : aiSkillId === 'dink'
        ? BOT_NVZ_Y - 26
        : aiSkillId === 'lob'
          ? COURT_BOTTOM - 38
          : aiSkillId === 'smash'
            ? COURT_BOTTOM - 54
            : COURT_BOTTOM - 120;

    const rallyBoost = Math.min(state.rally * 7, 130);
    const forwardSpeed = isPopUp
      ? 295
      : Math.max(
          285,
          Math.min(
            630,
            (395 + rallyBoost) *
              preset.returnPace *
              (aiSkillId === 'dink' || aiSkillId === 'lob'
                ? 0.68
                : aiSkillId === 'smash'
                  ? 1.28
                  : 1.0)
          )
        );

    const distY = Math.max(150, targetLandY - b.y);
    const flightTime = distY / forwardSpeed;

    b.vx = Math.max(-320, Math.min(320, (aimX - b.x) / Math.max(0.35, flightTime)));
    b.vy = forwardSpeed;

    let vz = (0 - b.z + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.28, flightTime);
    if (isPopUp || aiSkillId === 'lob') {
      vz = Math.max(460, vz * 1.15);
    } else if (aiSkillId === 'slice') {
      const distToNet = Math.max(40, NET_Y - b.y);
      const tNet = distToNet / forwardSpeed;
      vz = (44 - b.z + 0.5 * GRAVITY * tNet * tNet) / Math.max(0.14, tNet);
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

    sfx.playPaddleHit(aiSkillId === 'smash', state.rally, aiSkillId, true, false, aiMisfire);
    b.trail = [{ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase }];
    if (aiSkillId === 'smash' && !aiMisfire) {
      state.screenShake = Math.max(state.screenShake, 6.5);
    }
    spawnSkillImpactFX(b.shotType, b.x, b.y, b.vx, b.vy, {
      chargeBoost: aiSkillId === 'smash' ? 0.55 : 0.25,
      isMegaSmash: aiSkillId === 'smash' && aiMatchup.status === 'counter' && !aiMisfire,
      isMisfire: aiMisfire,
      char: ai,
      isTopSide: true,
    });
    if (aiMatchup.status === 'counter' && !aiMisfire && !isPopUp) {
      spawnCounterAuraFX(ai, true);
    }
    if (aiMisfire) {
      spawnPopup(ai.x, ai.y + 38, 'AI HỤT HƠI!', '#fbbf24', 0.95);
    } else if (isPopUp) {
      spawnPopup(ai.x, ai.y + 38, 'BÓNG CAO! BẤM E SMASH!', '#fb923c', 0.94);
    } else if (aiMatchup.status === 'counter') {
      // AI Counter Troll Popup right above AI's head!
      spawnPopup(
        ai.x,
        ai.y - 44,
        pickRandom(TROLL_LINES.aiCounter),
        '#fde047',
        1.2,
        { bouncy: true }
      );
    } else {
      // AI Skill Troll Popup (70% chance) right above AI's head!
      if (Math.random() < 0.7 && TROLL_LINES.aiSkill[aiSkillId]) {
        spawnPopup(
          ai.x,
          ai.y - 44,
          pickRandom(TROLL_LINES.aiSkill[aiSkillId]),
          '#fda4af',
          1.04,
          { bouncy: true }
        );
      } else if (aiSkillId === 'smash') {
        spawnPopup(ai.x, ai.y + 38, 'AI SMASH! (Bấm Q Reset)', '#fb7185', 0.96);
      } else if (aiSkillId === 'slice') {
        spawnPopup(ai.x, ai.y + 38, 'AI SLICE! (Bấm W Phá)', '#f472b6', 0.94);
      } else if (aiSkillId === 'spin') {
        spawnPopup(ai.x, ai.y + 38, 'AI XOÁY! (Bấm F Cắt)', '#c084fc', 0.94);
      } else if (aiSkillId === 'dink') {
        spawnPopup(ai.x, ai.y + 38, 'AI BỎ NHỎ!', '#38bdf8', 0.92);
      }
    }

    updateHUD();
  }

  // =========================================================================
  // BALL PHYSICS UPDATE
  // =========================================================================
  function updateBall(dt) {
    const b = state.ball;

    b.prevY = b.y;
    b.trail.push({ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase });
    if (b.trail.length > MAX_TRAIL_POINTS) b.trail.shift();

    // Lightweight throttled in-flight ambient particles (capped by MAX_PARTICLES for 60FPS!)
    state.ballFxTimer += dt;
    if (state.ballFxTimer >= 0.032) {
      state.ballFxTimer = 0;
      const elevY = b.y - Math.min(b.z, 300) * 0.42;
      if (b.shotType === 'smash') {
        pushParticle({
          x: b.x + (Math.random() - 0.5) * 10,
          y: elevY + (Math.random() - 0.5) * 8,
          vx: -b.vx * 0.12 + (Math.random() - 0.5) * 40,
          vy: -b.vy * 0.12 + (Math.random() - 0.5) * 40,
          life: 0.24 + Math.random() * 0.16,
          maxLife: 0.4,
          size: 2.2 + Math.random() * 2.6,
          color: Math.random() < 0.5 ? '#fb923c' : '#ef4444',
          kind: 'ember',
          drag: 0.93,
          gravityY: -18,
          rot: Math.random() * Math.PI * 2,
          length: 0,
        });
      } else if (b.shotType === 'dink' && b.z > 6 && Math.random() < 0.45) {
        pushParticle({
          x: b.x + (Math.random() - 0.5) * 10,
          y: elevY + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 18,
          vy: 14 + Math.random() * 14,
          life: 0.44 + Math.random() * 0.24,
          maxLife: 0.68,
          size: 2.0 + Math.random() * 1.8,
          color: Math.random() < 0.5 ? '#38bdf8' : '#e0f2fe',
          kind: 'sparkle',
          drag: 0.95,
          gravityY: 22,
          rot: Math.random() * Math.PI * 2,
          length: 0,
        });
      } else if (b.shotType === 'lob' && b.z > 45 && Math.random() < 0.55) {
        const lobPal = ['#34d399', '#38bdf8', '#a78bfa', '#f472b6', '#fde047'];
        pushParticle({
          x: b.x + (Math.random() - 0.5) * 12,
          y: elevY + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 24,
          vy: -12 + (Math.random() - 0.5) * 18,
          life: 0.36 + Math.random() * 0.22,
          maxLife: 0.58,
          size: 2.2 + Math.random() * 1.8,
          color: lobPal[Math.floor(Math.random() * lobPal.length)],
          kind: 'sparkle',
          drag: 0.95,
          gravityY: 12,
          rot: Math.random() * Math.PI * 2,
          length: 0,
        });
      } else if (b.shotType === 'spin' && Math.random() < 0.5) {
        const orbitAng = state.time * 16;
        pushParticle({
          x: b.x + Math.cos(orbitAng) * 10,
          y: elevY + Math.sin(orbitAng) * 7,
          vx: -Math.sin(orbitAng) * 32,
          vy: Math.cos(orbitAng) * 32,
          life: 0.2 + Math.random() * 0.12,
          maxLife: 0.32,
          size: 1.9 + Math.random() * 1.5,
          color: Math.random() < 0.5 ? '#c084fc' : '#e879f9',
          kind: 'dot',
          drag: 0.92,
          gravityY: 0,
          rot: 0,
          length: 0,
        });
      }
    }

    if (b.curveAccelX !== 0) {
      b.vx += b.curveAccelX * dt;
      b.curveAccelX *= Math.pow(0.97, dt * 60);
    }

    const dragFactor = Math.pow(AIR_DRAG, dt * 60);
    b.vx *= dragFactor;
    b.vy *= dragFactor;
    b.vz -= GRAVITY * dt;

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    b.rotX += b.spinX * dt;
    b.rotY += b.spinY * dt;

    // 1. Net Cord / Net Fault check
    if (isDuelLike() && state.proRules && !b.netCheckedThisFlight) {
      const crossedNet = (b.prevY > NET_Y && b.y <= NET_Y) || (b.prevY < NET_Y && b.y >= NET_Y);
      if (crossedNet && b.x >= COURT_LEFT - 18 && b.x <= COURT_RIGHT + 18) {
        b.netCheckedThisFlight = true;
        if (b.z < NET_FAULT_Z) {
          state.netShake = 1.0;
          state.netCordFlash = { alpha: 1, x: b.x };
          b.vy = -b.vy * 0.22;
          b.vz = 40;
          sfx.playNetSound(true);
          queueNetSfx('net', [true]);
          spawnParticles(b.x, NET_Y, '#f87171', 14, 0.9);
          spawnPopup(b.x, NET_Y - 18, 'CHẠM LƯỚI!', '#f87171', 1.12);
          const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
          awardDuelPoint(winner, 'Bóng chạm lưới');
          return;
        } else if (b.z <= NET_CORD_Z) {
          state.netShake = 0.8;
          state.netCordFlash = { alpha: 1, x: b.x };
          b.vy *= 0.62;
          b.vx *= 0.72;
          b.vz = Math.max(b.vz, 110);
          sfx.playNetSound(false);
          queueNetSfx('net', [false]);
          spawnParticles(b.x, NET_Y, '#ffffff', 12, 0.8);
          spawnPopup(b.x, NET_Y - 22, '⚡ NET CORD!', '#fde047', 1.08);
        }
      }
    }

    // 2. Strict Player Swing Hit Check (+ Online Guest Hit Check on Host!)
    if (state.player.swingTimer > 0) {
      tryPlayerSwingHit();
    }
    if (isOnlineHost() && state.ai.swingTimer > 0) {
      tryGuestSwingHit(state.online.guestInput.bias);
    }

    b.inStrikeRange = isBallInPlayerSwingReach();

    // 3. Wall Mode Rebound
    if (state.gameType === 'wall' && b.y - BALL_RADIUS <= WALL_BOTTOM && b.vy < 0) {
      b.y = WALL_BOTTOM + BALL_RADIUS;
      const rallyScale = Math.min(state.rally * 8.5, 175);
      let returnSpeed;
      if (b.shotType === 'dink' || b.shotType === 'lob') {
        returnSpeed = 270;
      } else if (b.shotType === 'smash') {
        returnSpeed = Math.min(570, Math.abs(b.vy) * 0.68 + 75);
      } else {
        returnSpeed = Math.max(295, Math.min(535, Math.abs(b.vy) * 0.72 + 42 + rallyScale * 0.2));
      }
      b.vy = returnSpeed;

      let nextVx = b.vx * 0.86;
      const estimatedArrivalTime = (580 - b.y) / returnSpeed;
      const projectedX = b.x + nextVx * estimatedArrivalTime;
      if (projectedX < WALL_COURT_LEFT - 15) {
        nextVx = (WALL_COURT_LEFT - b.x) / Math.max(0.38, estimatedArrivalTime);
      } else if (projectedX > WALL_COURT_RIGHT + 15) {
        nextVx = (WALL_COURT_RIGHT - b.x) / Math.max(0.38, estimatedArrivalTime);
      }
      b.vx = nextVx;
      b.curveAccelX = b.shotType === 'spin' ? -b.curveAccelX * 0.35 : 0;
      b.vz =
        b.shotType === 'lob'
          ? 340
          : b.shotType === 'dink'
            ? 220
            : Math.max(150, Math.min(310, Math.abs(b.vz) * 0.45 + 165));
      b.z = Math.max(42, b.z);
      b.spinY = Math.abs(b.vy) * 0.02;
      b.phase = 'to_player';
      b.bounces = 0;

      const flashColor = (SKILLS[b.shotType] && SKILLS[b.shotType].color) || '#e5ff5c';
      state.wallFlash.alpha = 1;
      state.wallFlash.x = b.x;
      state.wallFlash.color = flashColor;
      state.screenShake = Math.max(state.screenShake, b.shotType === 'smash' ? 6.5 : 4);
      sfx.playWallBounce();
      spawnParticles(b.x, WALL_BOTTOM + 4, flashColor, 13, 0.9);
      updateHUD();
    }

    // 4. Ground Bounce
    if (b.z <= 0) {
      b.z = 0;
      if (Math.abs(b.vz) > 45) {
        const sp = b.slicePower || 0.5;
        const bounceRest = b.sliceSpin ? Math.max(0.34, 0.56 - sp * 0.22) : GROUND_RESTITUTION;
        const bounceFric = b.sliceSpin ? Math.max(0.46, 0.7 - sp * 0.24) : GROUND_FRICTION;
        b.vz = -b.vz * bounceRest;
        b.vx *= bounceFric;
        b.vy *= bounceFric;
        b.sliceSpin = false;
      } else {
        b.vz = 0;
      }

      if (isDuelLike()) {
        b.bounces += 1;
        sfx.playCourtBounce(b.bounces);
        queueNetSfx('bounce', [b.bounces]);
        updateHUD();

        if (b.bounces === 1) {
          // Rule 2: Official Serve Landing Validation (Diagonal Box + Past Kitchen Line + In-Bounds)
          if (state.proRules && b.isServeBall) {
            const outServe =
              b.x < COURT_LEFT - 4 ||
              b.x > COURT_RIGHT + 4 ||
              b.y < COURT_TOP - 4 ||
              b.y > COURT_BOTTOM + 4;
            if (outServe) {
              spawnRipple(b.x, b.y, '#f87171', 'LỖI GIAO BÓNG!');
              const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
              awardDuelPoint(winner, 'Lỗi giao bóng (Ra ngoài biên)');
              return;
            }
            // Touching Kitchen line or landing inside Kitchen is a Serve Fault!
            const inOrOnKitchen =
              (b.phase === 'to_opponent' && b.y >= TOP_NVZ_Y - 3) ||
              (b.phase === 'to_player' && b.y <= BOT_NVZ_Y + 3);
            if (inOrOnKitchen) {
              spawnRipple(b.x, b.y, '#f87171', 'LỖI KITCHEN!');
              const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
              awardDuelPoint(winner, 'Lỗi giao bóng (Vào/chạm vạch Kitchen)');
              return;
            }
            // Must land inside the opposite diagonal service box!
            const tBox = state.serveTargetBox;
            const wrongDiagonalBox = b.x < tBox.minX - 3 || b.x > tBox.maxX + 3;
            if (wrongDiagonalBox) {
              spawnRipple(b.x, b.y, '#f87171', 'SAI Ô CHÉO!');
              const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
              awardDuelPoint(winner, 'Lỗi giao bóng (Sai ô chéo sân)');
              return;
            }
          } else {
            const outSide = b.x < COURT_LEFT - 18 || b.x > COURT_RIGHT + 18;
            const outTop = b.y < COURT_TOP - 18;
            const outBot = b.y > COURT_BOTTOM + 18;
            if (outSide || outTop || outBot) {
              spawnRipple(b.x, b.y, '#f87171', 'OUT!');
              const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
              awardDuelPoint(winner, 'Bóng ra ngoài biên');
              return;
            }
          }
          spawnBounceSkillFX(b, '1/2');
        } else if (b.bounces === 2) {
          spawnRipple(b.x, b.y, '#fbbf24', '2/2!');
          if (b.shotType === 'spin') {
            spawnParticles(b.x, b.y, '#c084fc', 6, 0.85, {
              kind: 'ray',
              palette: ['#c084fc', '#e879f9', '#ffffff'],
              length: 12,
              lifeMin: 0.16,
              lifeRange: 0.14,
            });
          }
          if (b.phase === 'to_player') {
            spawnPopup(b.x, b.y - 22, 'NẢY LẦN 2!', '#fbbf24', 0.92);
          }
        } else if (b.bounces > MAX_ALLOWED_BOUNCES) {
          spawnRipple(b.x, b.y, '#f87171', 'QUÁ 2 LẦN!');
          const winner = b.phase === 'to_opponent' ? 'player' : 'ai';
          awardDuelPoint(winner, 'Nảy quá 2 lần');
          return;
        }
      } else {
        if (b.phase === 'to_player') {
          b.bounces += 1;
          sfx.playCourtBounce(b.bounces);
          updateHUD();

          if (b.bounces === 1) {
            spawnBounceSkillFX(b, '1/2');
          } else if (b.bounces === 2) {
            spawnRipple(b.x, b.y, '#fbbf24', '2/2!');
            spawnPopup(b.x, b.y - 22, 'NẢY LẦN 2!', '#fbbf24', 0.92);
          } else if (b.bounces > MAX_ALLOWED_BOUNCES) {
            spawnRipple(b.x, b.y, '#f87171', 'QUÁ 2 LẦN!');
            triggerMatchOver(
              'NẢY QUÁ 2 LẦN',
              'Kết thúc lượt!',
              'Bóng đã nảy lần thứ 3 trước khi bạn kịp bấm đánh!',
              false
            );
            return;
          }
        } else {
          spawnRipple(b.x, b.y, 'rgba(255,255,255,0.65)', '');
          sfx.playCourtBounce(1);
        }
      }
    }

    // 5. Out of Canvas Bounds
    if (isDuelLike()) {
      if (b.y > LOGICAL_H + 26) {
        awardDuelPoint('ai', 'Chạy đỡ không kịp');
        return;
      }
      if (b.y < -26) {
        awardDuelPoint(
          b.bounces >= 1 ? 'player' : 'ai',
          b.bounces >= 1 ? `${getGuestDisplayName()} đỡ không kịp` : 'Đánh quá sâu'
        );
        return;
      }
      if (b.x < -28 || b.x > LOGICAL_W + 28) {
        const winner =
          b.bounces >= 1
            ? b.phase === 'to_opponent'
              ? 'player'
              : 'ai'
            : b.phase === 'to_opponent'
              ? 'ai'
              : 'player';
        awardDuelPoint(winner, 'Bóng ra ngoài');
        return;
      }
    } else {
      if (b.phase === 'to_opponent' && (b.x < 18 || b.x > LOGICAL_W - 18)) {
        triggerMatchOver('BÓNG RA NGOÀI BIÊN', 'Kết thúc lượt!', 'Cú đánh bay ra khỏi sân!', false);
        return;
      }
      if (b.y > LOGICAL_H + 26 || b.x < -28 || b.x > LOGICAL_W + 28) {
        triggerMatchOver('ĐỠ TRƯỢT BÓNG', 'Kết thúc lượt!', 'Nhân vật chạy tới không kịp đỡ bóng.', false);
        return;
      }
    }
  }

  function updateEffects(dt) {
    if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt * 28);
    if (state.counterFlash > 0) state.counterFlash = Math.max(0, state.counterFlash - dt * 1.45);
    if (state.netShake > 0) state.netShake = Math.max(0, state.netShake - dt * 3.5);
    if (state.netCordFlash.alpha > 0) state.netCordFlash.alpha = Math.max(0, state.netCordFlash.alpha - dt * 3.5);
    if (state.kitchenFaultFlash > 0) state.kitchenFaultFlash = Math.max(0, state.kitchenFaultFlash - dt * 2.4);
    if (state.wallFlash.alpha > 0) state.wallFlash.alpha = Math.max(0, state.wallFlash.alpha - dt * 3.8);
    if (state.lastSmartTarget.alpha > 0) {
      state.lastSmartTarget.alpha = Math.max(0, state.lastSmartTarget.alpha - dt * 1.4);
    }

    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const r = state.ripples[i];
      if (r.delay > 0) {
        r.delay = Math.max(0, r.delay - dt);
        continue;
      }
      r.radius += dt * (r.growSpeed !== undefined ? r.growSpeed : 105);
      r.alpha -= dt * (r.fadeSpeed !== undefined ? r.fadeSpeed : 1.45);
      if (r.alpha <= 0) state.ripples.splice(i, 1);
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.gravityY) pt.vy += pt.gravityY * dt;
      const dragPow = Math.pow(pt.drag || 0.9, dt * 60);
      pt.vx *= dragPow;
      pt.vy *= dragPow;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.y -= dt * 36;
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  // =========================================================================
  // RENDERING — COURTS, AIM RETICLE, LANDING PREDICTOR & ALTITUDE GAUGE
  // =========================================================================
  function drawDuelCourt() {
    const apronGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    apronGrad.addColorStop(0, '#164738');
    apronGrad.addColorStop(0.5, '#1e5b47');
    apronGrad.addColorStop(1, '#154435');
    ctx.fillStyle = apronGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    for (let y = 0; y < LOGICAL_H; y += 24) ctx.fillRect(0, y, LOGICAL_W, 12);

    const courtGrad = ctx.createLinearGradient(0, COURT_TOP, 0, COURT_BOTTOM);
    courtGrad.addColorStop(0, '#1a5d98');
    courtGrad.addColorStop(0.5, '#1f70b5');
    courtGrad.addColorStop(1, '#1a5d98');
    ctx.fillStyle = courtGrad;
    ctx.fillRect(COURT_LEFT, COURT_TOP, COURT_W, COURT_H);

    ctx.fillStyle = '#144b7c';
    ctx.fillRect(COURT_LEFT, TOP_NVZ_Y, COURT_W, NVZ_DEPTH * 2);

    // Diagonal Serve Target Highlight (180° mirrored automatically for Online Guest!)
    const mirrored = isMirroredView();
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
        // Server's own box always renders at the BOTTOM half of the server's screen!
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
        const oppName = mirrored ? getHostDisplayName() : getGuestDisplayName();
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
    const localChar = mirrored ? state.ai : state.player;
    const incomingPhase = mirrored ? 'to_opponent' : 'to_player';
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

    // Standard Court Lines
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
    const apronGrad = ctx.createLinearGradient(0, WALL_BOTTOM, 0, LOGICAL_H);
    apronGrad.addColorStop(0, '#1e5b47');
    apronGrad.addColorStop(1, '#154435');
    ctx.fillStyle = apronGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    const courtGrad = ctx.createLinearGradient(0, WALL_BOTTOM, 0, WALL_COURT_BOTTOM);
    courtGrad.addColorStop(0, '#1f6fb2');
    courtGrad.addColorStop(1, '#1a5d98');
    ctx.fillStyle = courtGrad;
    ctx.fillRect(WALL_COURT_LEFT, WALL_BOTTOM, WALL_COURT_W, WALL_COURT_BOTTOM - WALL_BOTTOM);

    ctx.fillStyle = '#144c7c';
    ctx.fillRect(WALL_COURT_LEFT, WALL_BOTTOM, WALL_COURT_W, WALL_NVZ_Y - WALL_BOTTOM);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NON-VOLLEY ZONE  •  KITCHEN', CENTER_X, WALL_BOTTOM + (WALL_NVZ_Y - WALL_BOTTOM) * 0.52);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#f4f8fc';
    ctx.lineWidth = 4;
    ctx.strokeRect(WALL_COURT_LEFT, WALL_BOTTOM, WALL_COURT_W, WALL_COURT_BOTTOM - WALL_BOTTOM);
    ctx.beginPath();
    ctx.moveTo(WALL_COURT_LEFT, WALL_NVZ_Y);
    ctx.lineTo(WALL_COURT_RIGHT, WALL_NVZ_Y);
    ctx.moveTo(CENTER_X, WALL_NVZ_Y);
    ctx.lineTo(CENTER_X, WALL_COURT_BOTTOM);
    ctx.stroke();
    ctx.restore();

    const shadowGrad = ctx.createLinearGradient(0, WALL_BOTTOM, 0, WALL_BOTTOM + 20);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(0, WALL_BOTTOM, LOGICAL_W, 20);

    ctx.fillStyle = '#0d1826';
    ctx.fillRect(0, 0, LOGICAL_W, WALL_TOP);
    const wallGrad = ctx.createLinearGradient(0, WALL_TOP, 0, WALL_BOTTOM);
    wallGrad.addColorStop(0, '#334861');
    wallGrad.addColorStop(1, '#1b293a');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, WALL_TOP, LOGICAL_W, WALL_HEIGHT);

    ctx.fillStyle = '#e5ff5c';
    ctx.fillRect(WALL_COURT_LEFT, WALL_BOTTOM - 7, WALL_COURT_W, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TƯỜNG DỘI BÓNG  •  REBOUND WALL', CENTER_X, WALL_TOP + WALL_HEIGHT * 0.44);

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

  // Subtle fading pulse where Smart Auto-Target launched your shot (mirrored on Guest!)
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

  function drawLandingIndicator() {
    if (state.mode !== 'playing') return;
    const b = state.ball;
    const mirrored = isMirroredView();
    const incomingPhase = mirrored ? 'to_opponent' : 'to_player';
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

  // =========================================================================
  // RENDERING — 2 FULL ATHLETE CHARACTERS + CUSTOM SKIN/HAIR/PADDLE + PREVIEW
  // =========================================================================
  function drawRealisticPaddleSprite(
    c,
    accentColor,
    isHitFlash,
    flipVertical = false,
    bladePalette = PROFILE_PRESETS.paddle.carbon
  ) {
    const bw = PADDLE_BLADE_W;
    const bh = PADDLE_BLADE_H;
    const hw = PADDLE_HANDLE_W;
    const hh = PADDLE_HANDLE_H;

    c.save();
    if (flipVertical) c.scale(1, -1);

    // Shadow
    c.save();
    c.translate(4, 7);
    c.fillStyle = 'rgba(0, 0, 0, 0.28)';
    c.beginPath();
    c.roundRect(-bw / 2, -bh / 2, bw, bh, 11);
    c.fill();
    c.restore();

    // Handle
    c.fillStyle = '#1e293b';
    c.strokeStyle = '#09101d';
    c.lineWidth = 1.4;
    c.beginPath();
    c.roundRect(-hw / 2, bh / 2 - 1, hw, hh, 3);
    c.fill();
    c.stroke();

    // Custom Blade Face Color (Synced with playerProfile.paddle!)
    const pal = bladePalette || PROFILE_PRESETS.paddle.carbon;
    const faceGrad = c.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
    faceGrad.addColorStop(0, pal.top);
    faceGrad.addColorStop(0.5, pal.mid);
    faceGrad.addColorStop(1, pal.bot);
    c.fillStyle = faceGrad;
    c.beginPath();
    c.roundRect(-bw / 2, -bh / 2, bw, bh, 11);
    c.fill();

    // Edge Guard
    c.strokeStyle = isHitFlash ? '#ffffff' : accentColor;
    c.lineWidth = 2.6;
    c.beginPath();
    c.roundRect(-bw / 2, -bh / 2, bw, bh, 11);
    c.stroke();

    // Sweet spot emblem
    c.fillStyle = pal.dot || accentColor;
    c.beginPath();
    c.arc(0, 0, 2.7, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawHeadgear(c, headgear, isPlayer, visorColor) {
    const facing = isPlayer ? -1 : 1;

    if (headgear === 'black_hair') {
      // Styled athletic black hair
      c.fillStyle = '#111827';
      c.beginPath();
      c.arc(0, -facing * 1.2, 10.4, 0, Math.PI * 2);
      c.fill();
      // Subtle hair shine
      c.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(-2, -facing * 2, 6, Math.PI * 1.1, Math.PI * 1.75);
      c.stroke();
      return;
    }

    if (headgear === 'blonde_hair') {
      // Golden athletic blonde hair
      c.fillStyle = '#facc15';
      c.strokeStyle = '#a16207';
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(0, -facing * 1.2, 10.4, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = 'rgba(254, 249, 195, 0.75)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(-2, -facing * 2, 5.8, Math.PI * 1.05, Math.PI * 1.75);
      c.stroke();
      return;
    }

    if (headgear === 'headband') {
      // Dark hair + vivid athletic headband + streaming tails!
      c.fillStyle = '#18181b';
      c.beginPath();
      c.arc(0, -facing * 0.8, 10.2, 0, Math.PI * 2);
      c.fill();

      // Headband wrap across forehead
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      if (isPlayer) {
        c.arc(0, 0.5, 9.6, Math.PI * 1.12, Math.PI * 1.88);
      } else {
        c.arc(0, -0.5, 9.6, Math.PI * 0.12, Math.PI * 0.88);
      }
      c.stroke();

      // Little headband ribbons at back of head
      c.strokeStyle = '#e5ff5c';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-2, -facing * 9.5);
      c.lineTo(-5, -facing * 14.5);
      c.moveTo(2, -facing * 9.5);
      c.lineTo(5, -facing * 14);
      c.stroke();
      return;
    }

    if (headgear === 'white_cap') {
      // Crisp white athletic cap + visor pointing toward net
      c.fillStyle = '#f8fafc';
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 1.2;
      c.beginPath();
      if (isPlayer) {
        c.arc(0, 1, 10.2, -Math.PI * 0.12, Math.PI * 1.12);
      } else {
        c.arc(0, -1, 10.2, Math.PI * 0.88, Math.PI * 2.12);
      }
      c.fill();
      c.stroke();

      // Visor brim
      c.fillStyle = '#e2e8f0';
      c.beginPath();
      if (isPlayer) {
        c.ellipse(0, -7.2, 8.2, 4.6, 0, Math.PI, Math.PI * 2);
      } else {
        c.ellipse(0, 7.2, 8.2, 4.6, 0, 0, Math.PI);
      }
      c.fill();
      c.stroke();

      // Top cap button
      c.fillStyle = '#cbd5e1';
      c.beginPath();
      c.arc(0, 0, 1.8, 0, Math.PI * 2);
      c.fill();
      return;
    }

    // Default AI dark cap with colored visor
    c.fillStyle = '#1e293b';
    c.beginPath();
    if (isPlayer) {
      c.arc(0, 1, 10, -Math.PI * 0.12, Math.PI * 1.12);
    } else {
      c.arc(0, -1, 10, Math.PI * 0.88, Math.PI * 2.12);
    }
    c.fill();

    c.fillStyle = visorColor;
    c.beginPath();
    if (isPlayer) {
      c.ellipse(0, -7, 8, 4.5, 0, Math.PI, Math.PI * 2);
    } else {
      c.ellipse(0, 7, 8, 4.5, 0, 0, Math.PI);
    }
    c.fill();
  }

  function drawAthleteCharacter(char, options, targetCtx = ctx, isPreview = false) {
    const c = targetCtx;
    const {
      isPlayer,
      jerseyColor,
      jerseyStroke,
      jerseyStripe = 'rgba(255, 255, 255, 0.82)',
      skinColor = '#fcd3b6',
      headgear = 'ai_cap',
      visorColor = '#fb7185',
      paddleAccent,
      paddlePalette = PROFILE_PRESETS.paddle.carbon,
      tagText,
    } = options;

    const facing = isPlayer ? -1 : 1;
    let swingArc = 0;
    let swingProgress = 0;
    if (!isPreview && char.swingTimer > 0) {
      swingProgress = 1 - char.swingTimer / char.swingDuration;
      swingArc = Math.sin(swingProgress * Math.PI);
    }

    // 1. Curved Stamina Ring right around character's feet (court only)
    if (!isPreview) {
      const stamPct = Math.max(0, Math.min(1, char.stamina / MAX_STAMINA));
      const stamTier = getStaminaTier(char.stamina);
      const stamColor =
        stamTier === 'exhausted'
          ? Math.sin(state.time * 18) > 0
            ? '#ef4444'
            : '#fca5a5'
          : stamTier === 'low'
            ? '#fbbf24'
            : isPlayer
              ? '#4ade80'
              : '#fb7185';

      c.save();
      c.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(char.x, char.y, 28, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = stamColor;
      c.lineWidth = 3.5;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(char.x, char.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamPct);
      c.stroke();
      c.restore();

      // Player strike-ready ring & charge arc
      if (isPlayer) {
        if (state.mode === 'playing' && state.ball.inStrikeRange) {
          const highOpp = state.ball.heightZone === 'high';
          c.save();
          c.strokeStyle = highOpp ? '#fb923c' : paddleAccent;
          c.globalAlpha = 0.82;
          c.lineWidth = highOpp ? 2.8 : 2.2;
          c.setLineDash([5, 4]);
          c.beginPath();
          c.ellipse(char.x, char.y - 10, 62, 54, 0, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        if (char.charging && char.chargeAmount > 0.03) {
          c.save();
          const chSkill = SKILLS[char.chargeSkill] || SKILLS.drive;
          const isMax = char.chargeAmount >= 0.96;
          const radius = 43;
          const startA = Math.PI * 0.72;
          const maxSpan = Math.PI * 1.56;

          c.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          c.lineWidth = 6;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(char.x, char.y, radius, startA, startA + maxSpan);
          c.stroke();

          const arcColor = isMax && Math.sin(state.time * 24) > 0 ? '#ffffff' : chSkill.color;
          c.strokeStyle = arcColor;
          c.lineWidth = isMax ? 7 : 6;
          c.beginPath();
          c.arc(char.x, char.y, radius, startA, startA + maxSpan * char.chargeAmount);
          c.stroke();

          const pct = Math.round(char.chargeAmount * 100);
          const prefix = state.mode === 'serve_ready' ? 'GIAO DƯỚI TAY ' : '';
          c.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 3.2;
          c.strokeStyle = 'rgba(8, 15, 26, 0.92)';
          const label = `${prefix}${chSkill.label.toUpperCase()} • ${pct}%${isMax ? ' MAX!' : ''}`;
          c.strokeText(label, char.x, char.y - radius - 10);
          c.fillStyle = arcColor;
          c.fillText(label, char.x, char.y - radius - 10);
          c.restore();
        }
      }

      // 1b. Radiant Golden Counter Aura around Character (matchup.status === 'counter')
      if (char.counterAuraTimer > 0) {
        const auraP = Math.min(1, char.counterAuraTimer / 0.52);
        const pulse = 1 + Math.sin(state.time * 32) * 0.08;
        c.save();
        c.translate(char.x, char.y);

        // Soft golden inner radiance
        c.fillStyle = `rgba(253, 224, 71, ${0.26 * auraP})`;
        c.beginPath();
        c.arc(0, 0, 38 * pulse, 0, Math.PI * 2);
        c.fill();

        // Outer golden ring
        c.strokeStyle = '#fde047';
        c.globalAlpha = auraP * 0.95;
        c.lineWidth = 4.2 * auraP + 1.2;
        c.beginPath();
        c.arc(0, 0, (34 + (1 - auraP) * 14) * pulse, 0, Math.PI * 2);
        c.stroke();

        // Crisp white-gold inner flare ring
        c.strokeStyle = '#ffffff';
        c.globalAlpha = auraP * 0.78;
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(0, 0, 29 * pulse, 0, Math.PI * 2);
        c.stroke();

        // 6 rotating golden energy flare spokes
        c.rotate(state.time * 5.5);
        c.strokeStyle = '#fbbf24';
        c.globalAlpha = auraP * 0.85;
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          c.beginPath();
          c.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
          c.lineTo(Math.cos(a) * (42 + auraP * 10), Math.sin(a) * (42 + auraP * 10));
          c.stroke();
        }
        c.restore();
      }

      // 2. Swing Swoosh Arc (Skill-Styled: Razor Crescent for Slice, Flame for Smash, Rays for Drive!)
      if (char.swingTimer > 0 && swingProgress < 0.78) {
        c.save();
        const swooshAlpha = (1 - swingProgress / 0.78) * 0.78;
        const arcX = char.x;
        const arcY = isPlayer ? char.y - 8 : char.y + 8;
        const startA = isPlayer ? Math.PI * 1.1 : Math.PI * 0.1;
        const endA = isPlayer ? Math.PI * 1.9 : Math.PI * 0.9;

        if (char.swingSkill === 'slice') {
          // Razor-sharp neon-pink crescent blade right in front of the paddle!
          const dir = isPlayer ? -1 : 1;
          const bladeR = 48 + swingProgress * 8;
          c.globalAlpha = swooshAlpha * 0.4;
          c.strokeStyle = '#f472b6';
          c.lineWidth = 14 * (1 - swingProgress * 0.45);
          c.lineCap = 'round';
          c.beginPath();
          c.arc(arcX, arcY, bladeR, startA, endA);
          c.stroke();

          // Geometric crescent shape (two offset arcs forming razor tips)
          c.globalAlpha = Math.min(1, swooshAlpha * 1.15);
          c.fillStyle = '#f472b6';
          c.beginPath();
          c.arc(arcX, arcY, bladeR + 4, startA, endA, false);
          c.arc(arcX, arcY - dir * 7.5, bladeR - 1, endA, startA, true);
          c.closePath();
          c.fill();

          // White-hot gleaming razor edge
          c.strokeStyle = '#fdf2f8';
          c.lineWidth = 2.4 * (1 - swingProgress * 0.35);
          c.beginPath();
          c.arc(arcX, arcY, bladeR + 3, startA + 0.08, endA - 0.08);
          c.stroke();
        } else if (char.swingSkill === 'smash') {
          c.globalAlpha = swooshAlpha * 0.72;
          c.strokeStyle = '#ef4444';
          c.lineWidth = 19 * (1 - swingProgress * 0.42);
          c.lineCap = 'round';
          c.beginPath();
          c.arc(arcX, arcY, 50, startA, endA);
          c.stroke();

          c.globalAlpha = swooshAlpha * 0.92;
          c.strokeStyle = '#fb923c';
          c.lineWidth = 11 * (1 - swingProgress * 0.45);
          c.beginPath();
          c.arc(arcX, arcY, 50, startA + 0.06, endA - 0.06);
          c.stroke();

          c.strokeStyle = '#fde047';
          c.lineWidth = 4 * (1 - swingProgress * 0.45);
          c.beginPath();
          c.arc(arcX, arcY, 50, startA + 0.14, endA - 0.14);
          c.stroke();
        } else {
          c.strokeStyle = paddleAccent;
          c.globalAlpha = swooshAlpha * 0.8;
          c.lineWidth = 11 * (1 - swingProgress * 0.45);
          c.lineCap = 'round';
          c.beginPath();
          c.arc(arcX, arcY, 47, startA, endA);
          c.stroke();

          if (char.swingSkill === 'drive') {
            c.strokeStyle = '#f7ffad';
            c.globalAlpha = swooshAlpha * 0.7;
            c.lineWidth = 3.2 * (1 - swingProgress * 0.4);
            c.beginPath();
            c.arc(arcX, arcY, 49, startA + 0.1, endA - 0.1);
            c.stroke();
          }
        }
        c.restore();
      }
    }

    c.save();
    c.translate(char.x, char.y);

    // 3. Body Drop Shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.3)';
    c.beginPath();
    c.ellipse(4, 7, 22, 14, 0, 0, Math.PI * 2);
    c.fill();

    // 4. Animated Running Feet / Sneakers
    const stride = isPreview ? 0 : Math.sin(char.walkPhase) * 6.5;
    c.fillStyle = '#f8fafc';
    c.strokeStyle = '#0f172a';
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(-9, stride * facing, 5.5, 8.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(9, -stride * facing, 5.5, 8.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 5. Paddle Arm (Skin Tone) + Realistic Custom Pickleball Paddle
    const side = isPreview ? 1 : char.handSide || 1;
    const chargePull = !isPreview && isPlayer && char.charging ? char.chargeAmount * 10 : 0;
    const armX = side * 24;
    const armY = facing * (18 + swingArc * 15 - chargePull);

    c.strokeStyle = skinColor;
    c.lineWidth = 6.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(side * 16, facing * 2);
    c.lineTo(armX, armY - facing * 10);
    c.stroke();

    c.save();
    c.translate(armX, armY);
    const rotSwing = isPlayer
      ? side * (-0.2 + swingArc * 0.6)
      : side * (0.2 - swingArc * 0.6);
    c.rotate((isPreview ? 0 : char.tilt) + rotSwing);
    drawRealisticPaddleSprite(c, paddleAccent, !isPreview && char.hitFlash > 0.1, !isPlayer, paddlePalette);
    c.restore();

    // 6. Torso / Shoulders + Head + Custom Hair/Cap/Headband
    c.save();
    c.rotate((isPreview ? 0 : char.tilt * 0.6) + side * swingArc * 0.25 * (isPlayer ? 1 : -1));

    c.fillStyle = jerseyColor;
    c.strokeStyle = jerseyStroke;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 0, 21, 12.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = jerseyStripe;
    c.fillRect(-15, -2.5, 6.5, 5);
    c.fillRect(8.5, -2.5, 6.5, 5);

    // Head (Custom Skin Tone)
    c.fillStyle = skinColor;
    c.beginPath();
    c.arc(0, facing * 1, 10, 0, Math.PI * 2);
    c.fill();

    // Custom Headgear (Black Hair / Blonde Hair / White Cap / Headband)
    drawHeadgear(c, headgear, isPlayer, visorColor);
    c.restore();

    // 7. Visual Sweat Droplets when Tired (< 24% Stamina)
    if (!isPreview && char.stamina < 24) {
      const dropY = ((state.time * 28) % 14) - 4;
      c.fillStyle = '#7dd3fc';
      c.beginPath();
      c.arc(-16, -10 + dropY * 0.5, 2.4, 0, Math.PI * 2);
      c.arc(17, -6 + (14 - dropY) * 0.5, 2.1, 0, Math.PI * 2);
      c.fill();
    }

    // 8. Sleek Upright Translucent Nameplate Pill (NEVER upside down even when mirrored!)
    if (isPlayer) {
      c.save();
      c.font = '800 10px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const pillW = Math.max(38, c.measureText(tagText).width + 14);
      const pillH = 16;
      const pillX = isPreview
        ? 0
        : Math.max(pillW / 2 + 6 - char.x, Math.min(LOGICAL_W - pillW / 2 - 6 - char.x, 0));
      const pillY = isPreview ? 32 : Math.min(34, LOGICAL_H - pillH / 2 - 4 - char.y);

      c.fillStyle = 'rgba(9, 17, 28, 0.8)';
      c.strokeStyle = 'rgba(229, 255, 92, 0.56)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, 8);
      c.fill();
      c.stroke();

      c.fillStyle = '#f8fafc';
      c.fillText(tagText, pillX, pillY + 0.5);
      c.restore();
    } else {
      c.save();
      c.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const pillW = Math.max(32, c.measureText(tagText).width + 12);
      const pillH = 15;
      const pillX = Math.max(pillW / 2 + 6 - char.x, Math.min(LOGICAL_W - pillW / 2 - 6 - char.x, 0));
      const pillY = Math.max(-34, pillH / 2 + 4 - char.y);

      c.fillStyle = 'rgba(9, 17, 28, 0.72)';
      c.strokeStyle = 'rgba(251, 113, 133, 0.52)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.roundRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, 7.5);
      c.fill();
      c.stroke();

      c.fillStyle = '#ffe4e6';
      c.fillText(tagText, pillX, pillY + 0.5);
      c.restore();
    }

    c.restore();
  }

  function getProfileRenderOptions(prof, char, isBottomSide, useArmedSkill = false) {
    const safeProf = prof || getDefaultProfile();
    const jersey = PROFILE_PRESETS.jersey[safeProf.jersey] || PROFILE_PRESETS.jersey.blue;
    const skin = PROFILE_PRESETS.skin[safeProf.skin] || PROFILE_PRESETS.skin.medium;
    const paddlePal = PROFILE_PRESETS.paddle[safeProf.paddle] || PROFILE_PRESETS.paddle.carbon;
    const activeSkillId =
      char && char.swingTimer > 0
        ? char.swingSkill
        : char && char.charging
          ? char.chargeSkill
          : useArmedSkill
            ? state.armedSkill
            : 'drive';
    const pSkill = SKILLS[activeSkillId] || SKILLS.drive;
    const displayName = (safeProf.name || (isBottomSide ? 'Bạn' : 'Khách')).trim() || 'Bạn';

    return {
      isPlayer: isBottomSide,
      jerseyColor: jersey.fill,
      jerseyStroke: jersey.stroke,
      jerseyStripe: jersey.stripe,
      skinColor: skin,
      headgear: safeProf.headgear || 'white_cap',
      visorColor: isBottomSide ? '#e5ff5c' : '#fb7185',
      paddleAccent: char && (char.swingTimer > 0 || char.charging) ? pSkill.color : paddlePal.mid,
      paddlePalette: paddlePal,
      tagText: displayName,
    };
  }

  function getPlayerRenderOptions() {
    return getProfileRenderOptions(state.playerProfile, state.player, true, true);
  }

  function drawPlayer(targetCtx = ctx) {
    drawAthleteCharacter(state.player, getPlayerRenderOptions(), targetCtx, false);
  }

  function renderPreviewCharacter() {
    if (!previewCtx || !previewCanvas) return;
    const w = previewCanvas.width;
    const h = previewCanvas.height;
    previewCtx.clearRect(0, 0, w, h);

    // Subtle court lines inside preview box
    previewCtx.save();
    previewCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    previewCtx.lineWidth = 2;
    previewCtx.beginPath();
    previewCtx.moveTo(0, h * 0.5);
    previewCtx.lineTo(w, h * 0.5);
    previewCtx.moveTo(w * 0.5, 0);
    previewCtx.lineTo(w * 0.5, h);
    previewCtx.stroke();

    previewCtx.translate(w * 0.48, h * 0.52);
    previewCtx.scale(1.18, 1.18);
    drawAthleteCharacter(
      { x: 0, y: 0, stamina: 100, walkPhase: 0, handSide: 1, tilt: 0, swingTimer: 0, hitFlash: 0 },
      getPlayerRenderOptions(),
      previewCtx,
      true
    );
    previewCtx.restore();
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
        // Smash ground scorch mark: dark charred crater + cooling orange-red ember cracks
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
            ctx.lineTo(rx + Math.cos(a + 0.12) * r.radius * 0.62, ry + Math.sin(a + 0.12) * r.radius * 0.62);
            ctx.lineTo(rx + Math.cos(a - 0.08) * r.radius * 0.96, ry + Math.sin(a - 0.08) * r.radius * 0.96);
            ctx.stroke();
          }
        }
      } else if (r.kind === 'water') {
        // Dink ice-blue delicate water ripple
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
        // Smash circular fiery shockwave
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
        // Counter radiant golden aura ring on court around character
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

        // 8 golden sunburst rays protruding from the ring
        ctx.strokeStyle = r.secondaryColor || '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + state.time * 2.5;
          ctx.beginPath();
          ctx.moveTo(rx + Math.cos(a) * (r.radius * 0.88), ry + Math.sin(a) * (r.radius * 0.88));
          ctx.lineTo(rx + Math.cos(a) * (r.radius + 11 * alpha), ry + Math.sin(a) * (r.radius + 11 * alpha));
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

    // Neon-pink Slice Crescent Slashes right in front of the paddle!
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

      // Outer neon-pink glow band
      ctx.globalAlpha = alpha * 0.36;
      ctx.strokeStyle = r.color || '#f472b6';
      ctx.lineWidth = (r.lineWidth || 8) * 1.75;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rad, -halfSweep, halfSweep);
      ctx.stroke();

      // Razor-sharp crescent silhouette (two offset arcs meeting at pointed tips)
      ctx.globalAlpha = Math.min(1, alpha * 1.05);
      ctx.fillStyle = r.color || '#f472b6';
      ctx.beginPath();
      ctx.arc(0, 0, rad + 4, -halfSweep, halfSweep, false);
      ctx.arc(-8.5, 0, rad - 1, halfSweep, -halfSweep, true);
      ctx.closePath();
      ctx.fill();

      // White-hot neon inner blade edge
      ctx.strokeStyle = r.secondaryColor || '#fdf2f8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, rad + 3, -halfSweep * 0.88, halfSweep * 0.88);
      ctx.stroke();

      ctx.restore();
    }

    // Subtle golden rim flash during Counter Hit-Stop / Counter Burst!
    if (state.counterFlash > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${Math.min(0.45, state.counterFlash * 1.4)})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, LOGICAL_W - 10, LOGICAL_H - 10);
      ctx.restore();
    }
  }

  function drawBallAndShadow() {
    const b = state.ball;
    const mirrored = isMirroredView();
    const zone = getHeightZone(b.z);
    const shot = b.shotType || 'drive';
    const isLobBall = shot === 'lob';
    const isSmashBall = shot === 'smash';
    const isSpinBall = shot === 'spin';
    const isSliceBall = shot === 'slice';
    const isDinkBall = shot === 'dink';

    const bx = viewX(b.x);
    const by = viewY(b.y);
    // Lob Bổng (R): Enhanced 3D altitude lift & zoom scale for genuine height sensation!
    const visualZ = Math.min(b.z, isLobBall ? 340 : 270);
    const scale = 1 + visualZ * (isLobBall ? 0.0088 : 0.0066);
    const r = BALL_RADIUS * scale;
    const drawX = bx;
    const drawY = Math.max(16 + r, by - visualZ * (isLobBall ? 0.48 : 0.42));

    const shadowX = bx + visualZ * (isLobBall ? 0.2 : 0.16);
    const shadowY = by + visualZ * (isLobBall ? 0.14 : 0.12);
    const heightNorm = Math.min(1, visualZ / (isLobBall ? 280 : 220));
    const shadowRx = BALL_RADIUS * (1.05 + heightNorm * (isLobBall ? 1.15 : 0.72));
    const shadowRy = BALL_RADIUS * (0.76 + heightNorm * (isLobBall ? 0.82 : 0.52));
    const shadowAlpha = Math.max(0.05, 0.48 * Math.pow(1 - heightNorm * 0.82, 1.3));

    ctx.save();
    // Soft feathered outer shadow (creates realistic 3D fading blur as Lob rises high!)
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha * 0.42})`;
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, shadowRx * 1.32, shadowRy * 1.32, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical Altitude Stem connecting ground position to elevated ball
    if (b.z > 10) {
      const stemColor = isLobBall
        ? 'rgba(52, 211, 153, 0.72)'
        : zone === 'high' || isSmashBall
          ? 'rgba(251, 146, 60, 0.72)'
          : zone === 'low' || isDinkBall
            ? 'rgba(56, 189, 248, 0.55)'
            : 'rgba(229, 255, 92, 0.45)';
      ctx.strokeStyle = stemColor;
      ctx.lineWidth = isLobBall || zone === 'high' ? 2.1 : 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(drawX, drawY + r * 0.75);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = stemColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // =========================================================================
    // SKILL-SPECIFIC BALL TRAILS (Zero shadowBlur -> Silky 60FPS on Mobile!)
    // =========================================================================
    if (b.trail.length > 2) {
      const pts = [];
      for (let i = 0; i < b.trail.length; i++) {
        const pt = b.trail[i];
        if (pt.phase !== b.phase) continue;
        const ptLob = pt.type === 'lob';
        const vzClamped = Math.min(pt.z, ptLob ? 340 : 270);
        const tScale = 1 + vzClamped * (ptLob ? 0.0086 : 0.0064);
        const tx = viewX(pt.x);
        const ty = viewY(pt.y);
        const tDrawY = Math.max(16, ty - vzClamped * (ptLob ? 0.48 : 0.42));
        pts.push({ x: tx, y: tDrawY, scale: tScale, type: pt.type });
      }
      // Connect smoothly right up to the live ball center
      pts.push({ x: drawX, y: drawY, scale, type: shot });

      const n = pts.length;
      if (n >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (isSmashBall) {
          // 4. SMASH (E): Extended blazing red-orange-yellow fire tail!
          for (let i = 1; i < n; i++) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const ratio = i / (n - 1);
            const flicker = Math.sin(i * 1.9 + state.time * 38) * 3.4 * (1 - ratio * 0.65);

            // Outer crimson flame
            ctx.globalAlpha = ratio * 0.48;
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = Math.max(2, BALL_RADIUS * p1.scale * ratio * 2.1);
            ctx.beginPath();
            ctx.moveTo(p0.x + flicker, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            // Mid blazing orange flame
            ctx.globalAlpha = ratio * 0.72;
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = Math.max(1.5, BALL_RADIUS * p1.scale * ratio * 1.32);
            ctx.beginPath();
            ctx.moveTo(p0.x + flicker * 0.5, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            // Hot yellow core
            if (ratio > 0.25) {
              ctx.globalAlpha = ratio * 0.85;
              ctx.strokeStyle = '#fde047';
              ctx.lineWidth = Math.max(1, BALL_RADIUS * p1.scale * ratio * 0.56);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          }
        } else if (isSpinBall) {
          // 3. SPIN (W): Helical double-strand purple energy wave trail!
          // Soft purple center glow
          for (let i = 1; i < n; i++) {
            const ratio = i / (n - 1);
            ctx.globalAlpha = ratio * 0.22;
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = Math.max(2, BALL_RADIUS * pts[i].scale * ratio * 1.2);
            ctx.beginPath();
            ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
            ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
          }

          // Two intertwined helical strands
          const strandA = [];
          const strandB = [];
          for (let i = 0; i < n; i++) {
            const prev = pts[Math.max(0, i - 1)];
            const next = pts[Math.min(n - 1, i + 1)];
            const dx = next.x - prev.x;
            const dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const ratio = i / (n - 1);
            const wave = Math.sin(i * 0.92 - state.time * 22) * (4.5 + 8.5 * ratio);
            strandA.push({ x: pts[i].x + nx * wave, y: pts[i].y + ny * wave });
            strandB.push({ x: pts[i].x - nx * wave, y: pts[i].y - ny * wave });
          }

          for (let i = 1; i < n; i++) {
            const ratio = i / (n - 1);
            ctx.globalAlpha = ratio * 0.88;
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 1.4 + ratio * 2.2;
            ctx.beginPath();
            ctx.moveTo(strandA[i - 1].x, strandA[i - 1].y);
            ctx.lineTo(strandA[i].x, strandA[i].y);
            ctx.stroke();

            ctx.globalAlpha = ratio * 0.78;
            ctx.strokeStyle = '#f0abfc';
            ctx.lineWidth = 1.1 + ratio * 1.8;
            ctx.beginPath();
            ctx.moveTo(strandB[i - 1].x, strandB[i - 1].y);
            ctx.lineTo(strandB[i].x, strandB[i].y);
            ctx.stroke();
          }
        } else if (isLobBall) {
          // 5. LOB (R): Luminous emerald + soaring rainbow light ribbon!
          const rainbow = ['#34d399', '#38bdf8', '#a78bfa', '#f472b6', '#fde047'];
          for (let i = 1; i < n; i++) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const ratio = i / (n - 1);
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            // Emerald glowing halo band
            ctx.globalAlpha = ratio * 0.34;
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = Math.max(3, BALL_RADIUS * p1.scale * ratio * 1.75);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            // 5 delicate parallel spectral rainbow strands
            const bandStep = (2.1 + p1.scale * 1.35) * ratio;
            for (let k = 0; k < rainbow.length; k++) {
              const offset = (k - 2) * bandStep;
              ctx.globalAlpha = ratio * (k === 0 ? 0.75 : 0.48);
              ctx.strokeStyle = rainbow[k];
              ctx.lineWidth = 1.5 + ratio * 1.2;
              ctx.beginPath();
              ctx.moveTo(p0.x + nx * offset * 0.85, p0.y + ny * offset * 0.85);
              ctx.lineTo(p1.x + nx * offset, p1.y + ny * offset);
              ctx.stroke();
            }
          }
        } else if (isSliceBall) {
          // 6. SLICE (F): Razor-thin sharp aerodynamic slipstream lines!
          for (let i = 1; i < n; i++) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const ratio = i / (n - 1);
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const wingOff = BALL_RADIUS * p1.scale * 0.74 * ratio;

            // Two razor-thin flanking aerodynamic slipstream lines
            ctx.globalAlpha = ratio * 0.68;
            ctx.strokeStyle = '#f472b6';
            ctx.lineWidth = 0.8 + ratio * 1.1;
            ctx.beginPath();
            ctx.moveTo(p0.x + nx * wingOff * 0.85, p0.y + ny * wingOff * 0.85);
            ctx.lineTo(p1.x + nx * wingOff, p1.y + ny * wingOff);
            ctx.moveTo(p0.x - nx * wingOff * 0.85, p0.y - ny * wingOff * 0.85);
            ctx.lineTo(p1.x - nx * wingOff, p1.y - ny * wingOff);
            ctx.stroke();

            // Center sharp neon-pink & white needle streak
            ctx.globalAlpha = ratio * 0.52;
            ctx.strokeStyle = '#f472b6';
            ctx.lineWidth = 1.2 + ratio * 3.0;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            ctx.globalAlpha = ratio * 0.92;
            ctx.strokeStyle = '#fdf2f8';
            ctx.lineWidth = 0.7 + ratio * 1.1;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        } else if (isDinkBall) {
          // 2. DINK (Q): Gentle ice-blue misty ribbon + frosty glints
          for (let i = 1; i < n; i++) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const ratio = i / (n - 1);
            ctx.globalAlpha = ratio * 0.34;
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = Math.max(1.5, BALL_RADIUS * p1.scale * ratio * 1.25);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            ctx.globalAlpha = ratio * 0.65;
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = Math.max(0.8, BALL_RADIUS * p1.scale * ratio * 0.36);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        } else {
          // 1. DRIVE (Space): Smooth tapered lime-yellow (#e5ff5c) light stream!
          for (let i = 1; i < n; i++) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const ratio = i / (n - 1);
            ctx.globalAlpha = ratio * 0.36;
            ctx.strokeStyle = '#e5ff5c';
            ctx.lineWidth = Math.max(2, BALL_RADIUS * p1.scale * ratio * 1.48);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            ctx.globalAlpha = ratio * 0.78;
            ctx.strokeStyle = '#f7ffad';
            ctx.lineWidth = Math.max(1, BALL_RADIUS * p1.scale * ratio * 0.52);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // =========================================================================
    // IN-FLIGHT SKILL AURAS AROUND THE BALL
    // =========================================================================
    ctx.save();
    if (isSmashBall && state.mode === 'playing') {
      // Blazing fire corona enveloping Smash ball!
      const flamePulse = 1 + Math.sin(state.time * 42) * 0.14;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 1.72 * flamePulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(251, 146, 60, 0.56)';
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 1.32 * flamePulse, 0, Math.PI * 2);
      ctx.fill();
    } else if (isLobBall && b.z > 25 && state.mode === 'playing') {
      // Radiant emerald sky halo on high Lob
      ctx.fillStyle = `rgba(52, 211, 153, ${0.14 + heightNorm * 0.22})`;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 1.48, 0, Math.PI * 2);
      ctx.fill();
    } else if (isDinkBall && state.mode === 'playing') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r + 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ball Body
    const incomingPhase = mirrored ? 'to_opponent' : 'to_player';
    const showSmashCue =
      state.mode === 'playing' && b.phase === incomingPhase && zone === 'high' && by > NET_Y - 80;

    if (showSmashCue) {
      const pulse = 1 + Math.sin(state.time * 16) * 0.14;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drawX, drawY, (r + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillStyle = '#fed7aa';
      ctx.strokeText('▲ SMASH! (E)', drawX, drawY - r - 13);
      ctx.fillText('▲ SMASH! (E)', drawX, drawY - r - 13);
    } else if (state.mode === 'playing' && b.inStrikeRange) {
      ctx.strokeStyle = zone === 'low' ? '#38bdf8' : '#e5ff5c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const ballGrad = ctx.createRadialGradient(
      drawX - r * 0.32,
      drawY - r * 0.34,
      r * 0.12,
      drawX,
      drawY,
      r
    );
    if (isSmashBall && state.mode === 'playing') {
      ballGrad.addColorStop(0, '#fef9c3');
      ballGrad.addColorStop(0.5, '#fb923c');
      ballGrad.addColorStop(1, '#dc2626');
    } else {
      ballGrad.addColorStop(0, showSmashCue ? '#fff5b8' : '#fcff9e');
      ballGrad.addColorStop(0.55, showSmashCue ? '#facc15' : '#d9f93b');
      ballGrad.addColorStop(1, showSmashCue ? '#ea580c' : '#93b80c');
    }

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating 3D Pickleball Holes
    ctx.save();
    ctx.beginPath();
    ctx.arc(drawX, drawY, r - 0.5, 0, Math.PI * 2);
    ctx.clip();

    const cosX = Math.cos(b.rotX);
    const sinX = Math.sin(b.rotX);
    const cosY = Math.cos(b.rotY);
    const sinY = Math.sin(b.rotY);

    for (const h of PICKLEBALL_HOLES) {
      const x1 = h.x * cosX - h.z * sinX;
      const z1 = h.x * sinX + h.z * cosX;
      const y2 = h.y * cosY - z1 * sinY;
      const z2 = h.y * sinY + z1 * cosY;

      if (z2 > 0.14) {
        const hx = drawX + x1 * r * 0.85;
        const hy = drawY + y2 * r * 0.85;
        const holeRadius = r * 0.155 * Math.pow(z2, 0.55);

        ctx.fillStyle = isSmashBall
          ? `rgba(124, 25, 12, ${0.42 + z2 * 0.35})`
          : `rgba(42, 62, 12, ${0.45 + z2 * 0.38})`;
        ctx.beginPath();
        ctx.ellipse(
          hx,
          hy,
          holeRadius,
          holeRadius * Math.max(0.45, z2),
          Math.atan2(y2, x1),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.strokeStyle = isSmashBall ? 'rgba(254, 240, 138, 0.85)' : 'rgba(55, 78, 12, 0.55)';
    ctx.lineWidth = isSmashBall ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.beginPath();
    ctx.ellipse(drawX - r * 0.3, drawY - r * 0.32, r * 0.25, r * 0.14, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Foreground in-flight energy overlays (Spin purple vortex rings + Slice aero bow shock!)
    if (isSpinBall && state.mode === 'playing') {
      // 3. SPIN (W): Rotating purple energy vortex rings whirling around the ball!
      const spinRot = state.time * 15;
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.rotate(spinRot * (k === 0 ? 1 : -1.25) + k * 1.1);
        ctx.strokeStyle = k === 0 ? '#c084fc' : '#f0abfc';
        ctx.globalAlpha = k === 0 ? 0.92 : 0.78;
        ctx.lineWidth = k === 0 ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (1.58 + k * 0.22), r * 0.88, 0, 0, Math.PI * 1.25);
        ctx.stroke();

        // Bright leading energy orb on the vortex tip
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(r * (1.58 + k * 0.22), 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (isSliceBall && state.mode === 'playing') {
      // 6. SLICE (F): Sharp neon-pink aerodynamic bow shock at ball's leading edge!
      const mvx = mirrored ? -b.vx : b.vx;
      const mvy = mirrored ? -b.vy : b.vy;
      if (Math.hypot(mvx, mvy) > 40) {
        const flyAng = Math.atan2(mvy, mvx);
        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(flyAng);
        ctx.strokeStyle = '#f472b6';
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r + 4.5, -0.82, 0.82);
        ctx.stroke();

        ctx.strokeStyle = '#fdf2f8';
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4.5, -0.5, 0.5);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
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

      // Elastic bouncy pop-in animation during the first 0.24s for Counter / Troll lines!
      let bounceScale = 1;
      if (pop.bouncy && elapsed < 0.24) {
        const t = elapsed / 0.24;
        bounceScale = 0.65 + Math.sin(t * Math.PI * 0.85) * 0.58;
      }

      // Always keep Troll Popups UPRIGHT & floating UPWARD even on Guest's 180° mirrored screen!
      const px = Math.max(118, Math.min(LOGICAL_W - 118, viewX(pop.x)));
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

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      ctx.scale(bounceScale, bounceScale);
      ctx.font = `800 ${Math.round(15.5 * pop.scale)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = '#000000';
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
      drawRipples();

      if (isMirroredView()) {
        // ONLINE GUEST VIEW: 180° Point Symmetry (mirrorX = 640 - x, mirrorY = 860 - y)!
        // Host (world bottom) renders at TOP facing DOWN; Guest (world top) renders at BOTTOM facing UP!
        const mirroredHost = {
          ...state.player,
          x: LOGICAL_W - state.player.x,
          y: LOGICAL_H - state.player.y,
          handSide: -(state.player.handSide || 1),
          tilt: -(state.player.tilt || 0),
        };
        const mirroredGuest = {
          ...state.ai,
          x: LOGICAL_W - state.ai.x,
          y: LOGICAL_H - state.ai.y,
          handSide: -(state.ai.handSide || 1),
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
        // HOST / 1v1 vs AI VIEW: standard 640x860 coordinates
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
      drawRipples();
      drawPlayer();
      drawBallAndShadow();
      drawAltitudeGauge();
    }

    drawForegroundEffects();
    drawParticlesAndPopups();
    ctx.restore();
  }

  // =========================================================================
  // MAIN ANIMATION LOOP
  // =========================================================================
  let lastTimestamp = 0;

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    state.time += dt;

    if (isOnlineGuest()) {
      // Guest streams inverted controls (dx = -dx, dy = -dy) to Host & renders mirrored Host snapshots!
      if (state.online.connected) {
        sendGuestInput(false);
      }
      if (state.mode === 'start') {
        state.ball.rotX += dt * 1.4;
        state.ball.rotY += dt * 1.1;
        state.ball.z = 56 + Math.sin(state.time * 3.2) * 38;
        state.ball.x = CENTER_X + Math.sin(state.time * 1.3) * 80;
        state.ball.y = NET_Y;
      }
      updateStaminaAndLiveUI();
    } else if (state.mode === 'playing') {
      if (state.hitStopTimer > 0) {
        // Crisp ~0.05s Counter Hit-Stop: freeze physics for dramatic impact while FX pulse softly!
        state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
        updateEffects(dt * 0.25);
        if (isOnlineHost()) broadcastHostState(false);
      } else {
        updatePlayer(dt);
        if (isOnlineHost()) {
          updateOnlineGuestOnHost(dt);
        } else {
          updateAI(dt);
        }
        updateBall(dt);
        updateEffects(dt);
        updateStaminaAndLiveUI();
        if (isOnlineHost()) broadcastHostState(false);
      }
    } else if (state.mode === 'serve_ready') {
      updatePlayer(dt);
      if (isOnlineHost()) updateOnlineGuestOnHost(dt);
      updateEffects(dt);
      if (state.gameType === 'online' && state.server === 'ai') {
        state.ball.x = state.ai.x + state.ai.handSide * 14;
        state.ball.y = state.proRules ? COURT_TOP - 2 : Math.max(COURT_TOP + 22, state.ai.y + 24);
      } else {
        state.ball.x = state.player.x + state.player.handSide * 14;
        state.ball.y = state.proRules ? COURT_BOTTOM + 2 : Math.min(COURT_BOTTOM - 22, state.player.y - 24);
      }
      // Keep ball strictly below waist height (z < 42) for official Underhand Serve!
      state.ball.z = 22 + Math.abs(Math.sin(state.time * 4.5)) * 14;
      state.ball.rotX += dt * 1.2;
      updateStaminaAndLiveUI();
      if (isOnlineHost()) broadcastHostState(false);
    } else if (state.mode === 'point_pause') {
      updatePlayer(dt);
      if (isOnlineHost()) updateOnlineGuestOnHost(dt);
      updateEffects(dt);
      state.pointPauseTimer -= dt;
      if (state.pointPauseTimer <= 0) {
        setupNextServe();
      }
      updateStaminaAndLiveUI();
      if (isOnlineHost()) broadcastHostState(false);
    } else {
      updateEffects(dt);
      if (state.mode === 'start') {
        state.ball.rotX += dt * 1.4;
        state.ball.rotY += dt * 1.1;
        state.ball.z = 56 + Math.sin(state.time * 3.2) * 38;
        state.ball.x = CENTER_X + Math.sin(state.time * 1.3) * 80;
        state.ball.y = NET_Y;
        updateStaminaAndLiveUI();
      }
      if (isOnlineHost() && state.mode === 'gameover') {
        broadcastHostState(false);
      }
    }

    render();
    requestAnimationFrame(loop);
  }

  // Debug / inspection hook
  window.__PICKLEBALL_GAME__ = {
    getState: () => ({
      gameType: state.gameType,
      proRules: state.proRules,
      difficulty: state.difficulty,
      mode: state.mode,
      playerScore: state.playerScore,
      aiScore: state.aiScore,
      server: state.server,
      rally: state.rally,
      highScore: state.highScore,
      armedSkill: state.armedSkill,
      online: {
        role: state.online.role,
        roomCode: state.online.roomCode,
        connected: state.online.connected,
        transport: state.online.transport,
        mirroredView: isMirroredView(),
        guestInput: { ...state.online.guestInput },
      },
      player: {
        x: state.player.x,
        y: state.player.y,
        viewX: viewX(state.player.x),
        viewY: viewY(state.player.y),
        stamina: state.player.stamina,
      },
      ai: {
        x: state.ai.x,
        y: state.ai.y,
        viewX: viewX(state.ai.x),
        viewY: viewY(state.ai.y),
        stamina: state.ai.stamina,
      },
      ball: {
        x: state.ball.x,
        y: state.ball.y,
        viewX: viewX(state.ball.x),
        viewY: viewY(state.ball.y),
        z: state.ball.z,
        phase: state.ball.phase,
        shotType: state.ball.shotType,
        bounces: state.ball.bounces,
        inStrikeRange: state.ball.inStrikeRange,
      },
    }),
    isMirroredView,
    viewX,
    viewY,
    getInvertedGuestVector,
    hostCreateRoom,
    guestJoinRoom,
    startGame,
    launchPlayerServe,
    requestSwing,
    setGameType,
  };

  updateHUD();
  updateControlsUI();
  updateStaminaAndLiveUI();
  syncCustomizerUI();

  // Auto-open Online Lobby & join as Guest if opened via an Invite Link (?room=CODE)
  try {
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      const cleanCode = normalizeRoomCode(urlRoom);
      if (cleanCode.length >= 3) {
        openOnlineLobby();
        if (joinRoomInput) joinRoomInput.value = cleanCode;
        guestJoinRoom(cleanCode);
      }
    }
  } catch {
    // ignore URL parsing errors
  }

  requestAnimationFrame(loop);
})();
