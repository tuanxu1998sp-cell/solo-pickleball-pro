(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // ENTITY RENDERER FACTORY (Paddles, Headgear, Athletes, Preview, Ball & Trails)
  // Pure read-only canvas drawing — never mutates gameplay state!
  // =========================================================================
  PB.createRendererEntities = function createRendererEntities({
    ctx,
    previewCanvas,
    previewCtx,
    state,
    C,
    utils,
    courtCache,
    getCurrentDpr,
    perspective,
    rules,
    camera,
  }) {
    const {
      LOGICAL_W,
      LOGICAL_H,
      NET_Y,
      PADDLE_BLADE_W,
      PADDLE_BLADE_H,
      PADDLE_HANDLE_W,
      PADDLE_HANDLE_H,
      BALL_RADIUS,
      MAX_STAMINA,
      DASH_DURATION,
      PROFILE_PRESETS,
      SKILLS,
      PICKLEBALL_HOLES,
    } = C;

    const { getDefaultProfile } = utils;
    const { isMirroredView, viewX, viewY } = perspective;
    const { getStaminaTier, getHeightZone } = rules;

    // Reusable constants & zero-GC scratch buffers (eliminates per-frame allocations)
    const DASH_EMPTY = [];
    const DASH_4_3 = [4, 3];
    const DASH_5_4 = [5, 4];
    const LOB_RAINBOW = ['#34d399', '#38bdf8', '#a78bfa', '#f472b6', '#fde047'];
    const PREVIEW_CHAR = {
      x: 0,
      y: 0,
      stamina: 100,
      walkPhase: 0,
      handSide: 1,
      tilt: 0,
      swingTimer: 0,
      hitFlash: 0,
    };

    const MAX_TRAIL_BUF = (C.MAX_TRAIL_POINTS || 22) + 4;
    const _trailX = new Float32Array(MAX_TRAIL_BUF);
    const _trailY = new Float32Array(MAX_TRAIL_BUF);
    const _trailScale = new Float32Array(MAX_TRAIL_BUF);
    const _trailNX = new Float32Array(MAX_TRAIL_BUF);
    const _trailNY = new Float32Array(MAX_TRAIL_BUF);
    const _strandAX = new Float32Array(MAX_TRAIL_BUF);
    const _strandAY = new Float32Array(MAX_TRAIL_BUF);
    const _strandBX = new Float32Array(MAX_TRAIL_BUF);
    const _strandBY = new Float32Array(MAX_TRAIL_BUF);

    const HOLE_COUNT = PICKLEBALL_HOLES.length;
    const _holeX = new Float32Array(HOLE_COUNT);
    const _holeY = new Float32Array(HOLE_COUNT);
    const _holeRx = new Float32Array(HOLE_COUNT);
    const _holeRy = new Float32Array(HOLE_COUNT);
    const _holeRot = new Float32Array(HOLE_COUNT);
    const _holeStartX = new Float32Array(HOLE_COUNT);
    const _holeStartY = new Float32Array(HOLE_COUNT);
    const _holeTier = new Uint8Array(HOLE_COUNT);

    const _optBottom = {};
    const _optTop = {};

    const nameWidthCache = Object.create(null);
    let nameWidthCacheCount = 0;

    // Offscreen Paddle Sprite Cache (eliminates 2x createLinearGradient + 8x roundRect every frame!)
    const PADDLE_SPRITE_W = 56;
    const PADDLE_SPRITE_H = 86;
    const PADDLE_ORIGIN_X = 26;
    const PADDLE_ORIGIN_Y = 32;
    const paddleSpriteCache = new Map();
    let paddleSpriteDpr = 0;

    function getSpriteDpr() {
      return getCurrentDpr ? getCurrentDpr() : 1.5;
    }

    function getPaddleSprite(edgeColor, pal, dpr) {
      const spriteDpr = Math.max(1.5, dpr);
      if (paddleSpriteDpr !== spriteDpr) {
        paddleSpriteCache.clear();
        paddleSpriteDpr = spriteDpr;
      }
      const key = `${pal.top}|${pal.mid}|${pal.bot}|${pal.dot || ''}|${edgeColor}`;
      let cv = paddleSpriteCache.get(key);
      if (cv) return cv;

      if (paddleSpriteCache.size >= 36) {
        const oldestKey = paddleSpriteCache.keys().next().value;
        paddleSpriteCache.delete(oldestKey);
      }

      const bw = PADDLE_BLADE_W;
      const bh = PADDLE_BLADE_H;
      const hw = PADDLE_HANDLE_W;
      const hh = PADDLE_HANDLE_H;

      cv = document.createElement('canvas');
      cv.width = Math.round(PADDLE_SPRITE_W * spriteDpr);
      cv.height = Math.round(PADDLE_SPRITE_H * spriteDpr);
      const sc = cv.getContext('2d');
      sc.setTransform(spriteDpr, 0, 0, spriteDpr, 0, 0);
      sc.translate(PADDLE_ORIGIN_X, PADDLE_ORIGIN_Y);

      // Shadow
      sc.fillStyle = 'rgba(0, 0, 0, 0.28)';
      sc.beginPath();
      sc.roundRect(-bw / 2 + 4, -bh / 2 + 7, bw, bh, 11);
      sc.fill();

      // Handle
      sc.fillStyle = '#1e293b';
      sc.strokeStyle = '#09101d';
      sc.lineWidth = 1.4;
      sc.beginPath();
      sc.roundRect(-hw / 2, bh / 2 - 1, hw, hh, 3);
      sc.fill();
      sc.stroke();

      // Custom Blade Face Color (Synced with playerProfile.paddle!)
      const faceGrad = sc.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
      faceGrad.addColorStop(0, pal.top);
      faceGrad.addColorStop(0.5, pal.mid);
      faceGrad.addColorStop(1, pal.bot);
      sc.fillStyle = faceGrad;
      sc.beginPath();
      sc.roundRect(-bw / 2, -bh / 2, bw, bh, 11);
      sc.fill();

      // Edge Guard
      sc.strokeStyle = edgeColor;
      sc.lineWidth = 2.6;
      sc.beginPath();
      sc.roundRect(-bw / 2, -bh / 2, bw, bh, 11);
      sc.stroke();

      // Sweet spot emblem
      sc.fillStyle = pal.dot || edgeColor;
      sc.beginPath();
      sc.arc(0, 0, 2.7, 0, Math.PI * 2);
      sc.fill();

      paddleSpriteCache.set(key, cv);
      return cv;
    }

    function drawRealisticPaddleSprite(
      c,
      accentColor,
      isHitFlash,
      flipVertical = false,
      bladePalette = PROFILE_PRESETS.paddle.carbon
    ) {
      const pal = bladePalette || PROFILE_PRESETS.paddle.carbon;
      const edgeColor = isHitFlash ? '#ffffff' : accentColor;
      const sprite = getPaddleSprite(edgeColor, pal, getSpriteDpr());

      if (flipVertical) {
        c.save();
        c.scale(1, -1);
        c.drawImage(sprite, -PADDLE_ORIGIN_X, -PADDLE_ORIGIN_Y, PADDLE_SPRITE_W, PADDLE_SPRITE_H);
        c.restore();
      } else {
        c.drawImage(sprite, -PADDLE_ORIGIN_X, -PADDLE_ORIGIN_Y, PADDLE_SPRITE_W, PADDLE_SPRITE_H);
      }
    }

    function drawHeadgear(c, headgear, isPlayer, visorColor) {
      const facing = isPlayer ? -1 : 1;

      if (headgear === 'black_hair') {
        c.fillStyle = '#111827';
        c.beginPath();
        c.arc(0, -facing * 1.2, 10.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(-2, -facing * 2, 6, Math.PI * 1.1, Math.PI * 1.75);
        c.stroke();
        return;
      }

      if (headgear === 'blonde_hair') {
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
        c.fillStyle = '#18181b';
        c.beginPath();
        c.arc(0, -facing * 0.8, 10.2, 0, Math.PI * 2);
        c.fill();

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

        c.fillStyle = '#e2e8f0';
        c.beginPath();
        if (isPlayer) {
          c.ellipse(0, -7.2, 8.2, 4.6, 0, Math.PI, Math.PI * 2);
        } else {
          c.ellipse(0, 7.2, 8.2, 4.6, 0, 0, Math.PI);
        }
        c.fill();
        c.stroke();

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

    // =========================================================================
    // PURE READ-ONLY PER-SKILL FOREHAND & BACKHAND SWING POSE ENGINE
    // Right-handed anatomical coordinates (100% invariant under Online Mirror 180°!):
    //   rightSide = isPlayer ? +1 : -1 (ALWAYS the athlete's anatomical RIGHT hand!)
    //   +armX = athlete's RIGHT (forehand wing) | -armX = athlete's LEFT (cross-body backhand)
    //   +armY = forward toward net (multiplied by `facing`)
    //   +paddleRot = blade tip tilted toward athlete's LEFT  (multiplied by `facing * rightSide = -1`)
    //   +torsoRot  = right shoulder driven forward toward net (multiplied by `facing * rightSide = -1`)
    // =========================================================================
    const READY_POSE = {
      armX: 24,
      armY: 18,
      elbowX: 21,
      elbowY: 7,
      paddleRot: 0.2,
      paddleScaleX: 1,
      paddleScaleY: 1,
      torsoRot: 0,
      bodyForward: 0,
      bodyScale: 1,
      overHead: false,
    };

    // Subtle cross-chest ready guard when incoming ball approaches the athlete's Backhand side
    const READY_POSE_BACKHAND = {
      armX: -8,
      armY: 20,
      elbowX: 6,
      elbowY: 11,
      paddleRot: 0.52,
      paddleScaleX: 1,
      paddleScaleY: 1,
      torsoRot: 0.14,
      bodyForward: 0,
      bodyScale: 1,
      overHead: false,
    };

    // Forehand profiles: right arm swings on right wing -> sweeps inward toward center/left
    const SWING_PROFILES = {
      drive: {
        tImpact: 0.28,
        tFollow: 0.62,
        wind:   { armX: 29, armY: 8,   elbowX: 24, elbowY: 0,  paddleRot: -0.48, sx: 1.00, sy: 1.00, torso: -0.16, bf: -1.0, bs: 1.00 },
        impact: { armX: 25, armY: 28,  elbowX: 23, elbowY: 12, paddleRot:  0.18, sx: 1.04, sy: 1.04, torso:  0.14, bf:  2.5, bs: 1.01 },
        follow: { armX: 11, armY: 32,  elbowX: 18, elbowY: 15, paddleRot:  0.58, sx: 1.02, sy: 1.02, torso:  0.28, bf:  3.0, bs: 1.00 },
      },
      spin: {
        tImpact: 0.26,
        tFollow: 0.64,
        wind:   { armX: 32, armY: 0,   elbowX: 25, elbowY: -4, paddleRot: -0.92, sx: 0.86, sy: 0.84, torso: -0.36, bf: -2.0, bs: 0.95 },
        impact: { armX: 24, armY: 27,  elbowX: 23, elbowY: 11, paddleRot:  0.22, sx: 1.04, sy: 1.04, torso:  0.16, bf:  3.0, bs: 1.02 },
        follow: { armX: -6, armY: 34,  elbowX: 12, elbowY: 18, paddleRot:  1.38, sx: 0.92, sy: 1.18, torso:  0.48, bf:  4.5, bs: 1.05 },
      },
      slice: {
        tImpact: 0.28,
        tFollow: 0.72,
        wind:   { armX: 35, armY: 5,   elbowX: 27, elbowY: 1,  paddleRot: -0.78, sx: 1.16, sy: 0.92, torso: -0.30, bf: -1.5, bs: 1.03 },
        impact: { armX: 22, armY: 33,  elbowX: 23, elbowY: 15, paddleRot:  0.15, sx: 1.06, sy: 0.76, torso:  0.18, bf:  4.5, bs: 0.98 },
        follow: { armX: 4,  armY: 41,  elbowX: 16, elbowY: 21, paddleRot:  0.42, sx: 0.90, sy: 0.70, torso:  0.32, bf:  6.5, bs: 0.95 },
      },
      smash: {
        tImpact: 0.22,
        tFollow: 0.60,
        wind:   { armX: 12, armY: -14, elbowX: 17, elbowY: -7, paddleRot: -1.02, sx: 1.34, sy: 1.36, torso: -0.44, bf: -5.5, bs: 1.07 },
        impact: { armX: 19, armY: 41,  elbowX: 21, elbowY: 18, paddleRot:  0.28, sx: 1.22, sy: 1.18, torso:  0.34, bf:  8.5, bs: 1.04 },
        follow: { armX: -10, armY: 30, elbowX: 10, elbowY: 16, paddleRot:  1.08, sx: 0.90, sy: 0.88, torso:  0.56, bf:  7.0, bs: 0.94 },
      },
      lob: {
        tImpact: 0.34,
        tFollow: 0.74,
        wind:   { armX: 25, armY: 11,  elbowX: 22, elbowY: 3,  paddleRot: -0.34, sx: 0.88, sy: 0.80, torso: -0.18, bf: -3.0, bs: 0.93 },
        impact: { armX: 18, armY: 31,  elbowX: 20, elbowY: 14, paddleRot:  0.24, sx: 1.12, sy: 0.76, torso:  0.14, bf:  2.5, bs: 1.00 },
        follow: { armX: 7,  armY: 36,  elbowX: 15, elbowY: 19, paddleRot:  0.52, sx: 1.24, sy: 0.68, torso:  0.26, bf:  3.5, bs: 1.05 },
      },
      dink: {
        tImpact: 0.32,
        tFollow: 0.66,
        wind:   { armX: 22, armY: 16,  elbowX: 21, elbowY: 7,  paddleRot: -0.14, sx: 0.96, sy: 0.84, torso: -0.06, bf: -0.5, bs: 0.95 },
        impact: { armX: 17, armY: 28,  elbowX: 19, elbowY: 14, paddleRot:  0.16, sx: 1.05, sy: 0.78, torso:  0.08, bf:  2.5, bs: 0.97 },
        follow: { armX: 13, armY: 31,  elbowX: 17, elbowY: 16, paddleRot:  0.26, sx: 1.08, sy: 0.76, torso:  0.12, bf:  3.0, bs: 0.98 },
      },
      counter: {
        tImpact: 0.20,
        tFollow: 0.52,
        wind:   { armX: 13, armY: 19,  elbowX: 18, elbowY: 9,  paddleRot:  0.58, sx: 1.00, sy: 0.92, torso:  0.00, bf:  0.0, bs: 0.96 },
        impact: { armX: 8,  armY: 32,  elbowX: 15, elbowY: 16, paddleRot:  0.74, sx: 1.08, sy: 0.96, torso:  0.08, bf:  3.0, bs: 0.99 },
        follow: { armX: 9,  armY: 29,  elbowX: 16, elbowY: 14, paddleRot:  0.62, sx: 1.04, sy: 0.94, torso:  0.06, bf:  2.0, bs: 0.98 },
      },
    };

    // Backhand profiles: right arm crosses in front of body to the LEFT (-armX) -> sweeps INSIDE-OUT from LEFT to RIGHT (+armX)!
    const SWING_PROFILES_BACKHAND = {
      drive: {
        tImpact: 0.26,
        tFollow: 0.62,
        wind:   { armX: -24, armY: 10, elbowX: -2, elbowY: 8,  paddleRot:  0.82, sx: 0.98, sy: 0.98, torso:  0.28, bf: -1.0, bs: 0.99 },
        impact: { armX: -15, armY: 29, elbowX:  3, elbowY: 16, paddleRot:  0.06, sx: 1.04, sy: 1.02, torso: -0.06, bf:  2.5, bs: 1.00 },
        follow: { armX:  14, armY: 31, elbowX: 18, elbowY: 15, paddleRot: -0.58, sx: 1.02, sy: 1.02, torso: -0.24, bf:  3.0, bs: 1.00 },
      },
      spin: {
        tImpact: 0.25,
        tFollow: 0.64,
        wind:   { armX: -26, armY: 2,  elbowX: -4, elbowY: 4,  paddleRot:  1.08, sx: 0.85, sy: 0.84, torso:  0.38, bf: -2.0, bs: 0.94 },
        impact: { armX: -14, armY: 27, elbowX:  3, elbowY: 15, paddleRot: -0.10, sx: 1.04, sy: 1.04, torso: -0.08, bf:  3.0, bs: 1.01 },
        follow: { armX:  22, armY: 34, elbowX: 22, elbowY: 17, paddleRot: -1.18, sx: 0.92, sy: 1.18, torso: -0.40, bf:  4.5, bs: 1.05 },
      },
      slice: {
        tImpact: 0.27,
        tFollow: 0.72,
        wind:   { armX: -25, armY: 6,  elbowX: -3, elbowY: 6,  paddleRot:  0.94, sx: 1.16, sy: 0.90, torso:  0.34, bf: -1.5, bs: 1.03 },
        impact: { armX: -12, armY: 34, elbowX:  5, elbowY: 18, paddleRot: -0.08, sx: 1.06, sy: 0.74, torso: -0.10, bf:  4.5, bs: 0.98 },
        follow: { armX:  18, armY: 41, elbowX: 20, elbowY: 22, paddleRot: -0.52, sx: 0.90, sy: 0.70, torso: -0.30, bf:  6.5, bs: 0.95 },
      },
      smash: {
        tImpact: 0.22,
        tFollow: 0.60,
        wind:   { armX: -12, armY: -12, elbowX: 0, elbowY: -3, paddleRot:  1.02, sx: 1.32, sy: 1.34, torso:  0.40, bf: -5.0, bs: 1.07 },
        impact: { armX: -10, armY: 40,  elbowX: 5, elbowY: 19, paddleRot: -0.14, sx: 1.20, sy: 1.16, torso: -0.18, bf:  8.0, bs: 1.04 },
        follow: { armX:  22, armY: 28,  elbowX: 21, elbowY: 14, paddleRot: -1.04, sx: 0.90, sy: 0.88, torso: -0.46, bf:  6.5, bs: 0.94 },
      },
      lob: {
        tImpact: 0.34,
        tFollow: 0.74,
        wind:   { armX: -20, armY: 11, elbowX: -1, elbowY: 7,  paddleRot:  0.62, sx: 0.88, sy: 0.80, torso:  0.22, bf: -3.0, bs: 0.93 },
        impact: { armX: -10, armY: 31, elbowX:  5, elbowY: 16, paddleRot: -0.06, sx: 1.12, sy: 0.76, torso: -0.06, bf:  2.5, bs: 1.00 },
        follow: { armX:  11, armY: 36, elbowX: 18, elbowY: 19, paddleRot: -0.46, sx: 1.24, sy: 0.68, torso: -0.22, bf:  3.5, bs: 1.05 },
      },
      dink: {
        tImpact: 0.30,
        tFollow: 0.66,
        wind:   { armX: -16, armY: 17, elbowX:  2, elbowY: 10, paddleRot:  0.48, sx: 0.96, sy: 0.84, torso:  0.14, bf: -0.5, bs: 0.95 },
        impact: { armX: -10, armY: 29, elbowX:  6, elbowY: 16, paddleRot:  0.08, sx: 1.05, sy: 0.78, torso:  0.02, bf:  2.5, bs: 0.97 },
        follow: { armX:   2, armY: 31, elbowX: 13, elbowY: 16, paddleRot: -0.18, sx: 1.08, sy: 0.76, torso: -0.08, bf:  3.0, bs: 0.98 },
      },
      counter: {
        tImpact: 0.19,
        tFollow: 0.50,
        wind:   { armX: -12, armY: 20, elbowX:  4, elbowY: 11, paddleRot:  0.38, sx: 1.00, sy: 0.92, torso:  0.10, bf:  0.0, bs: 0.96 },
        impact: { armX:  -6, armY: 33, elbowX:  8, elbowY: 17, paddleRot:  0.12, sx: 1.08, sy: 0.96, torso:  0.00, bf:  3.0, bs: 0.99 },
        follow: { armX:  -3, armY: 30, elbowX: 10, elbowY: 15, paddleRot:  0.18, sx: 1.04, sy: 0.94, torso:  0.02, bf:  2.0, bs: 0.98 },
      },
    };

    const REST_KEYFRAME_FH = {
      armX: READY_POSE.armX,
      armY: READY_POSE.armY,
      elbowX: READY_POSE.elbowX,
      elbowY: READY_POSE.elbowY,
      paddleRot: READY_POSE.paddleRot,
      sx: READY_POSE.paddleScaleX,
      sy: READY_POSE.paddleScaleY,
      torso: READY_POSE.torsoRot,
      bf: READY_POSE.bodyForward,
      bs: READY_POSE.bodyScale,
    };

    const REST_KEYFRAME_BH = {
      armX: READY_POSE_BACKHAND.armX,
      armY: READY_POSE_BACKHAND.armY,
      elbowX: READY_POSE_BACKHAND.elbowX,
      elbowY: READY_POSE_BACKHAND.elbowY,
      paddleRot: READY_POSE_BACKHAND.paddleRot,
      sx: READY_POSE_BACKHAND.paddleScaleX,
      sy: READY_POSE_BACKHAND.paddleScaleY,
      torso: READY_POSE_BACKHAND.torsoRot,
      bf: READY_POSE_BACKHAND.bodyForward,
      bs: READY_POSE_BACKHAND.bodyScale,
    };

    const _poseScratch = { ...READY_POSE };

    function computeSwingPose(swingType, progress, out = _poseScratch, swingSide = 'forehand') {
      const p = Math.max(0, Math.min(1, progress));
      const isBackhand = swingSide === 'backhand';
      const table = isBackhand ? SWING_PROFILES_BACKHAND : SWING_PROFILES;
      const prof = table[swingType] || table.drive;

      let a;
      let b;
      let u;
      if (p < prof.tImpact) {
        a = prof.wind;
        b = prof.impact;
        const raw = p / prof.tImpact;
        // Fast snappy acceleration into impact
        u = swingType === 'smash' || swingType === 'counter' ? 1 - (1 - raw) * (1 - raw) : raw * raw * (3 - 2 * raw);
      } else if (p < prof.tFollow) {
        a = prof.impact;
        b = prof.follow;
        const raw = (p - prof.tImpact) / (prof.tFollow - prof.tImpact);
        // Lob lingers gracefully near high finish; Spin/Smash whip crisply through follow-through
        u = swingType === 'lob' ? Math.sin(raw * Math.PI * 0.5) : 1 - (1 - raw) * (1 - raw);
      } else {
        a = prof.follow;
        b = isBackhand ? REST_KEYFRAME_BH : REST_KEYFRAME_FH;
        const raw = (p - prof.tFollow) / Math.max(0.001, 1 - prof.tFollow);
        u = raw * raw * (3 - 2 * raw);
      }

      out.armX = a.armX + (b.armX - a.armX) * u;
      out.armY = a.armY + (b.armY - a.armY) * u;
      out.elbowX = a.elbowX + (b.elbowX - a.elbowX) * u;
      out.elbowY = a.elbowY + (b.elbowY - a.elbowY) * u;
      out.paddleRot = a.paddleRot + (b.paddleRot - a.paddleRot) * u;
      out.paddleScaleX = a.sx + (b.sx - a.sx) * u;
      out.paddleScaleY = a.sy + (b.sy - a.sy) * u;
      out.torsoRot = a.torso + (b.torso - a.torso) * u;
      out.bodyForward = a.bf + (b.bf - a.bf) * u;
      out.bodyScale = a.bs + (b.bs - a.bs) * u;
      out.overHead =
        (swingType === 'smash' && p < 0.34) ||
        (swingType === 'lob' && p >= 0.42 && p <= 0.86);
      return out;
    }

    function computeChargePose(chargeSkill, chargeAmt, out = _poseScratch, swingSide = 'forehand') {
      const ch = Math.max(0, Math.min(1, chargeAmt));
      const isBackhand = swingSide === 'backhand';
      const base = isBackhand ? READY_POSE_BACKHAND : READY_POSE;
      out.armX = base.armX;
      out.armY = base.armY;
      out.elbowX = base.elbowX;
      out.elbowY = base.elbowY;
      out.paddleRot = base.paddleRot;
      out.paddleScaleX = 1;
      out.paddleScaleY = 1;
      out.torsoRot = base.torsoRot;
      out.bodyForward = 0;
      out.bodyScale = 1;
      out.overHead = false;

      if (isBackhand) {
        if (chargeSkill === 'smash') {
          out.armX = -8 - ch * 6;
          out.armY = 20 - ch * 28;
          out.elbowX = 6 - ch * 6;
          out.elbowY = 11 - ch * 14;
          out.paddleRot = 0.52 + ch * 0.52;
          out.paddleScaleX = 1 + ch * 0.28;
          out.paddleScaleY = 1 + ch * 0.3;
          out.torsoRot = 0.14 + ch * 0.26;
          out.bodyForward = -ch * 4;
          out.bodyScale = 1 + ch * 0.05;
          out.overHead = ch > 0.35;
        } else if (chargeSkill === 'slice') {
          out.armX = -8 - ch * 16;
          out.armY = 20 - ch * 12;
          out.elbowX = 6 - ch * 9;
          out.elbowY = 11 - ch * 5;
          out.paddleRot = 0.52 + ch * 0.42;
          out.paddleScaleX = 1 + ch * 0.14;
          out.paddleScaleY = 1 - ch * 0.08;
          out.torsoRot = 0.14 + ch * 0.2;
        } else if (chargeSkill === 'spin') {
          out.armX = -8 - ch * 17;
          out.armY = 20 - ch * 17;
          out.elbowX = 6 - ch * 10;
          out.elbowY = 11 - ch * 7;
          out.paddleRot = 0.52 + ch * 0.55;
          out.paddleScaleX = 1 - ch * 0.12;
          out.paddleScaleY = 1 - ch * 0.14;
          out.torsoRot = 0.14 + ch * 0.24;
          out.bodyScale = 1 - ch * 0.04;
        } else if (chargeSkill === 'lob') {
          out.armX = -8 - ch * 11;
          out.armY = 20 - ch * 9;
          out.elbowX = 6 - ch * 7;
          out.paddleRot = 0.52 + ch * 0.14;
          out.paddleScaleX = 1 - ch * 0.08;
          out.paddleScaleY = 1 - ch * 0.18;
          out.torsoRot = 0.14 + ch * 0.1;
          out.bodyForward = -ch * 2.5;
          out.bodyScale = 1 - ch * 0.06;
        } else if (chargeSkill === 'dink') {
          out.armX = -8 - ch * 6;
          out.armY = 20 - ch * 2;
          out.paddleScaleY = 1 - ch * 0.14;
          out.bodyScale = 1 - ch * 0.04;
        } else {
          out.armX = -8 - ch * 14;
          out.armY = 20 - ch * 10;
          out.elbowX = 6 - ch * 8;
          out.paddleRot = 0.52 + ch * 0.3;
          out.torsoRot = 0.14 + ch * 0.14;
        }
        return out;
      }

      if (chargeSkill === 'smash') {
        out.armX = 24 - ch * 10;
        out.armY = 18 - ch * 26;
        out.elbowX = 21 - ch * 3;
        out.elbowY = 7 - ch * 12;
        out.paddleRot = 0.2 - ch * 1.05;
        out.paddleScaleX = 1 + ch * 0.28;
        out.paddleScaleY = 1 + ch * 0.3;
        out.torsoRot = -ch * 0.34;
        out.bodyForward = -ch * 4;
        out.bodyScale = 1 + ch * 0.05;
        out.overHead = ch > 0.35;
      } else if (chargeSkill === 'slice') {
        out.armX = 24 + ch * 10;
        out.armY = 18 - ch * 11;
        out.elbowX = 21 + ch * 5;
        out.elbowY = 7 - ch * 5;
        out.paddleRot = 0.2 - ch * 0.85;
        out.paddleScaleX = 1 + ch * 0.14;
        out.paddleScaleY = 1 - ch * 0.08;
        out.torsoRot = -ch * 0.24;
      } else if (chargeSkill === 'spin') {
        out.armX = 24 + ch * 7;
        out.armY = 18 - ch * 16;
        out.elbowX = 21 + ch * 3;
        out.elbowY = 7 - ch * 10;
        out.paddleRot = 0.2 - ch * 0.95;
        out.paddleScaleX = 1 - ch * 0.12;
        out.paddleScaleY = 1 - ch * 0.14;
        out.torsoRot = -ch * 0.3;
        out.bodyScale = 1 - ch * 0.04;
      } else if (chargeSkill === 'lob') {
        out.armX = 24 + ch * 2;
        out.armY = 18 - ch * 8;
        out.elbowY = 7 - ch * 4;
        out.paddleRot = 0.2 - ch * 0.45;
        out.paddleScaleX = 1 - ch * 0.08;
        out.paddleScaleY = 1 - ch * 0.18;
        out.torsoRot = -ch * 0.14;
        out.bodyForward = -ch * 2.5;
        out.bodyScale = 1 - ch * 0.06;
      } else if (chargeSkill === 'dink') {
        out.armX = 24 - ch * 3;
        out.armY = 18 - ch * 2;
        out.paddleRot = 0.2 - ch * 0.24;
        out.paddleScaleY = 1 - ch * 0.14;
        out.bodyScale = 1 - ch * 0.04;
      } else {
        out.armX = 24 + ch * 4;
        out.armY = 18 - ch * 10;
        out.elbowY = 7 - ch * 6;
        out.paddleRot = 0.2 - ch * 0.55;
        out.torsoRot = -ch * 0.16;
      }
      return out;
    }

    // Hoisted helper (zero per-frame closure allocation in drawAthleteCharacter!)
    function drawArmAndPaddle(
      c,
      pose,
      facing,
      rightSide,
      bodyOffsetY,
      skinColor,
      paddleAccent,
      paddlePalette,
      isPlayer,
      isPreview,
      charTilt,
      isHitFlash
    ) {
      const armX = rightSide * pose.armX;
      const armY = bodyOffsetY + facing * pose.armY;
      const elbowX = rightSide * pose.elbowX;
      const elbowY = bodyOffsetY + facing * pose.elbowY;
      const shoulderX = rightSide * 16;
      const shoulderY = bodyOffsetY + facing * 2;

      c.strokeStyle = skinColor;
      c.lineWidth = 6.4;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(shoulderX, shoulderY);
      c.lineTo(elbowX, elbowY);
      c.lineTo(armX, armY);
      c.stroke();

      c.save();
      c.translate(armX, armY);
      const rotSwing = facing * rightSide * pose.paddleRot;
      c.rotate((isPreview ? 0 : charTilt) + rotSwing);
      if (pose.paddleScaleX !== 1 || pose.paddleScaleY !== 1) {
        c.scale(pose.paddleScaleX, pose.paddleScaleY);
      }
      drawRealisticPaddleSprite(c, paddleAccent, isHitFlash, !isPlayer, paddlePalette);
      c.restore();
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
      const rightSide = isPlayer ? 1 : -1; // Always anatomical RIGHT hand (180°-mirror invariant!)
      const activeSwingType = char.swingType || char.swingSkill || 'drive';
      const activeSwingSide = !isPreview && char.swingSide === 'backhand' ? 'backhand' : 'forehand';
      const isBackhand = activeSwingSide === 'backhand';
      const swooshWing = isBackhand ? -rightSide : rightSide;
      const dur = char.swingDuration > 0.01 ? char.swingDuration : 0.23;
      let swingProgress = 0;
      const isSwinging = !isPreview && char.swingTimer > 0;
      if (isSwinging) {
        swingProgress = Math.max(0, Math.min(1, 1 - char.swingTimer / dur));
      }

      const pose = isSwinging
        ? computeSwingPose(activeSwingType, swingProgress, _poseScratch, activeSwingSide)
        : !isPreview && isPlayer && char.charging && char.chargeAmount > 0.03
          ? computeChargePose(char.chargeSkill || 'drive', char.chargeAmount, _poseScratch, activeSwingSide)
          : isBackhand && !isPreview && state.mode === 'playing'
            ? READY_POSE_BACKHAND
            : READY_POSE;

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
            c.setLineDash(DASH_5_4);
            c.beginPath();
            c.ellipse(char.x, char.y - 10, 62, 54, 0, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }

          if (char.charging && char.chargeAmount > 0.03) {
            c.save();
            const chSkill = SKILLS[char.chargeSkill] || SKILLS.drive;
            const PZ = C.POWER_ZONES || { WEAK_MAX: 0.25, SAFE_MAX: 0.75, SWEET_MAX: 0.9 };
            const amt = Math.max(0, Math.min(1, char.chargeAmount));
            const isWeak = chSkill.id !== 'dink' && amt < PZ.WEAK_MAX;
            const isOver = amt > PZ.SWEET_MAX;
            const isSweet =
              chSkill.id === 'dink'
                ? amt >= 0.22 && amt <= 0.52
                : amt >= PZ.SAFE_MAX && amt <= PZ.SWEET_MAX;

            // Compact underfoot color feedback: Green (charging/safe) -> Yellow (sweet spot) -> Red (overpower OUT!)
            const zoneColor = isOver ? '#ef4444' : isSweet ? '#facc15' : '#22c55e';
            const pulseFast = isOver && Math.sin(state.time * 24) > 0;
            const arcColor = pulseFast ? '#fca5a5' : zoneColor;

            // 1) Subtle flat underfoot glow disc (zero shadowBlur for 60 FPS mobile)
            c.fillStyle = zoneColor;
            c.globalAlpha = isOver ? (pulseFast ? 0.34 : 0.24) : isSweet ? 0.2 : isWeak ? 0.08 : 0.14;
            c.beginPath();
            c.arc(char.x, char.y, 33, 0, Math.PI * 2);
            c.fill();

            // 2) Slim underfoot energy arc right around the stamina ring
            const radius = 35;
            const startA = Math.PI * 0.72;
            const maxSpan = Math.PI * 1.56;
            const endA = startA + maxSpan * amt;

            c.globalAlpha = 1;
            c.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            c.lineWidth = 2.6;
            c.lineCap = 'round';
            c.beginPath();
            c.arc(char.x, char.y, radius, startA, startA + maxSpan);
            c.stroke();

            c.strokeStyle = arcColor;
            c.globalAlpha = isWeak ? 0.72 : 1;
            c.lineWidth = isOver ? 3.8 : isSweet ? 3.4 : 3.0;
            c.beginPath();
            c.arc(char.x, char.y, radius, startA, endA);
            c.stroke();

            // Crisp tip marker for quick peripheral read
            c.globalAlpha = 1;
            c.fillStyle = '#ffffff';
            c.beginPath();
            c.arc(char.x + Math.cos(endA) * radius, char.y + Math.sin(endA) * radius, 2.2, 0, Math.PI * 2);
            c.fill();

            // Overpower danger outer pulse ring (>90% OUT threshold)
            if (isOver) {
              c.strokeStyle = '#ef4444';
              c.globalAlpha = pulseFast ? 0.85 : 0.42;
              c.lineWidth = 1.6;
              c.beginPath();
              c.arc(char.x, char.y, radius + 4.5, 0, Math.PI * 2);
              c.stroke();
            }

            // Verbose numeric label shown only when debug/training side bar flag is turned on
            if (state.showPowerBarUI) {
              c.globalAlpha = 1;
              const pct = Math.round(amt * 100);
              const zoneTag = isOver ? ' OUT!' : isSweet ? ' ★SWEET!' : isWeak ? ' LƯỚI!' : '';
              const prefix = state.mode === 'serve_ready' ? 'GIAO ' : '';
              c.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
              c.textAlign = 'center';
              c.lineWidth = 3.2;
              c.strokeStyle = 'rgba(8, 15, 26, 0.92)';
              const label = `${prefix}${chSkill.label.toUpperCase()} • ${pct}%${zoneTag}`;
              c.strokeText(label, char.x, char.y - radius - 14);
              c.fillStyle = arcColor;
              c.fillText(label, char.x, char.y - radius - 14);
            }
            c.restore();
          }
        }

        // 1a. Crisp Quick-Dash Wind Ring while Lunge-Dashing
        if (char.dashTimer > 0) {
          const dashP = Math.min(1, char.dashTimer / DASH_DURATION);
          c.save();
          c.strokeStyle = '#7dd3fc';
          c.globalAlpha = 0.82 * dashP;
          c.lineWidth = 3.2;
          c.beginPath();
          c.arc(char.x, char.y, 32 + (1 - dashP) * 10, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        // 1b. Radiant Golden Counter Aura around Character (matchup.status === 'counter')
        if (char.counterAuraTimer > 0) {
          const auraP = Math.min(1, char.counterAuraTimer / 0.52);
          const pulse = 1 + Math.sin(state.time * 32) * 0.08;
          c.save();
          c.translate(char.x, char.y);

          c.fillStyle = '#fde047';
          c.globalAlpha = 0.26 * auraP;
          c.beginPath();
          c.arc(0, 0, 38 * pulse, 0, Math.PI * 2);
          c.fill();

          c.strokeStyle = '#fde047';
          c.globalAlpha = auraP * 0.95;
          c.lineWidth = 4.2 * auraP + 1.2;
          c.beginPath();
          c.arc(0, 0, (34 + (1 - auraP) * 14) * pulse, 0, Math.PI * 2);
          c.stroke();

          c.strokeStyle = '#ffffff';
          c.globalAlpha = auraP * 0.78;
          c.lineWidth = 1.8;
          c.beginPath();
          c.arc(0, 0, 29 * pulse, 0, Math.PI * 2);
          c.stroke();

          c.rotate(state.time * 5.5);
          c.strokeStyle = '#fbbf24';
          c.globalAlpha = auraP * 0.85;
          c.lineWidth = 2.4;
          c.lineCap = 'round';
          const rayOut = 42 + auraP * 10;
          c.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            c.moveTo(ca * 26, sa * 26);
            c.lineTo(ca * rayOut, sa * rayOut);
          }
          c.stroke();
          c.restore();
        }

        // 2. Swing Swoosh Arc (Skill-Styled & Pose-Matched for All 7 Swing Types!)
        if (isSwinging && swingProgress < 0.82) {
          c.save();
          const swooshAlpha = (1 - swingProgress / 0.82) * 0.8;
          const arcX = char.x;
          const arcY = isPlayer ? char.y - 8 : char.y + 8;
          const startA = isPlayer ? Math.PI * 1.1 : Math.PI * 0.1;
          const endA = isPlayer ? Math.PI * 1.9 : Math.PI * 0.9;

          if (activeSwingType === 'slice') {
            const dir = isPlayer ? -1 : 1;
            const bladeR = 49 + swingProgress * 9;
            c.globalAlpha = swooshAlpha * 0.4;
            c.strokeStyle = '#f472b6';
            c.lineWidth = 14 * (1 - swingProgress * 0.45);
            c.lineCap = 'round';
            c.beginPath();
            c.arc(arcX + swooshWing * 4, arcY + dir * 4, bladeR, startA, endA);
            c.stroke();

            c.globalAlpha = Math.min(1, swooshAlpha * 1.15);
            c.fillStyle = '#f472b6';
            c.beginPath();
            c.arc(arcX + swooshWing * 4, arcY + dir * 4, bladeR + 4, startA, endA, false);
            c.arc(arcX + swooshWing * 4, arcY - dir * 3.5, bladeR - 1, endA, startA, true);
            c.closePath();
            c.fill();

            c.strokeStyle = '#fdf2f8';
            c.lineWidth = 2.4 * (1 - swingProgress * 0.35);
            c.beginPath();
            c.arc(arcX + swooshWing * 4, arcY + dir * 4, bladeR + 3, startA + 0.08, endA - 0.08);
            c.stroke();
          } else if (activeSwingType === 'smash') {
            // Dramatic vertical-forward overhead slam trail + flame arc (follows forehand/backhand wing!)
            const slamY0 = char.y + facing * (-8);
            const slamY1 = char.y + facing * (46 + swingProgress * 10);
            c.globalAlpha = swooshAlpha * 0.72;
            c.strokeStyle = '#ef4444';
            c.lineWidth = 19 * (1 - swingProgress * 0.42);
            c.lineCap = 'round';
            c.beginPath();
            c.moveTo(char.x + swooshWing * 12, slamY0);
            c.lineTo(char.x + swooshWing * 14, slamY1);
            c.stroke();

            c.beginPath();
            c.arc(arcX, arcY + facing * 4, 52, startA + 0.08, endA - 0.08);
            c.stroke();

            c.globalAlpha = swooshAlpha * 0.92;
            c.strokeStyle = '#fb923c';
            c.lineWidth = 11 * (1 - swingProgress * 0.45);
            c.beginPath();
            c.moveTo(char.x + swooshWing * 12, slamY0);
            c.lineTo(char.x + swooshWing * 14, slamY1);
            c.stroke();

            c.strokeStyle = '#fde047';
            c.lineWidth = 4 * (1 - swingProgress * 0.45);
            c.beginPath();
            c.arc(arcX, arcY + facing * 4, 52, startA + 0.16, endA - 0.16);
            c.stroke();
          } else if (activeSwingType === 'spin') {
            // Forehand: right-to-left wiper | Backhand: inside-out left-to-right upward spiral!
            c.lineCap = 'round';
            c.globalAlpha = swooshAlpha * 0.78;
            c.strokeStyle = '#c084fc';
            c.lineWidth = 11 * (1 - swingProgress * 0.42);
            c.beginPath();
            c.moveTo(char.x + swooshWing * 28, char.y + facing * 2);
            c.quadraticCurveTo(
              char.x + swooshWing * 20,
              char.y + facing * 34,
              char.x - swooshWing * (isBackhand ? 22 : 8),
              char.y + facing * 38
            );
            c.stroke();

            c.globalAlpha = swooshAlpha * 0.9;
            c.strokeStyle = '#f5d0fe';
            c.lineWidth = 3.2 * (1 - swingProgress * 0.35);
            c.beginPath();
            c.moveTo(char.x + swooshWing * 25, char.y + facing * 8);
            c.quadraticCurveTo(
              char.x + swooshWing * 16,
              char.y + facing * 33,
              char.x - swooshWing * (isBackhand ? 18 : 6),
              char.y + facing * 36
            );
            c.stroke();
          } else if (activeSwingType === 'lob') {
            // Soft, wide rising emerald scoop arc
            c.lineCap = 'round';
            c.globalAlpha = swooshAlpha * 0.62;
            c.strokeStyle = '#34d399';
            c.lineWidth = 10 * (1 - swingProgress * 0.35);
            c.beginPath();
            c.arc(arcX, arcY + facing * 6, 44 + swingProgress * 6, startA + 0.14, endA - 0.14);
            c.stroke();

            c.globalAlpha = swooshAlpha * 0.75;
            c.strokeStyle = '#a7f3d0';
            c.lineWidth = 3;
            c.beginPath();
            c.arc(arcX, arcY + facing * 6, 48 + swingProgress * 6, startA + 0.2, endA - 0.2);
            c.stroke();
          } else if (activeSwingType === 'counter') {
            // Compact, sharp chest-level guard/punch shield flash (no wide backswing!)
            c.lineCap = 'round';
            const guardY = char.y + facing * (32 + swingProgress * 8);
            c.globalAlpha = swooshAlpha * 0.9;
            c.strokeStyle = '#fde047';
            c.lineWidth = 7 * (1 - swingProgress * 0.45);
            c.beginPath();
            c.moveTo(char.x - 16, guardY);
            c.quadraticCurveTo(char.x, guardY + facing * 8, char.x + 16, guardY);
            c.stroke();

            c.globalAlpha = swooshAlpha * 0.85;
            c.strokeStyle = '#38bdf8';
            c.lineWidth = 3;
            c.beginPath();
            c.moveTo(char.x - 12, guardY + facing * 4);
            c.quadraticCurveTo(char.x, guardY + facing * 11, char.x + 12, guardY + facing * 4);
            c.stroke();
          } else if (activeSwingType === 'dink') {
            // Short, delicate cyan touch arc right in front
            c.lineCap = 'round';
            c.globalAlpha = swooshAlpha * 0.65;
            c.strokeStyle = '#38bdf8';
            c.lineWidth = 6.5 * (1 - swingProgress * 0.4);
            c.beginPath();
            c.arc(arcX + swooshWing * 6, arcY + facing * 2, 34, startA + 0.22, endA - 0.22);
            c.stroke();
          } else {
            // Normal Drive: clean hip-level sweep (forehand right->center or backhand left->right)
            c.strokeStyle = paddleAccent;
            c.globalAlpha = swooshAlpha * 0.8;
            c.lineWidth = 10 * (1 - swingProgress * 0.45);
            c.lineCap = 'round';
            c.beginPath();
            c.arc(arcX + swooshWing * 3, arcY, 46, startA, endA);
            c.stroke();

            c.strokeStyle = '#f7ffad';
            c.globalAlpha = swooshAlpha * 0.7;
            c.lineWidth = 3.0 * (1 - swingProgress * 0.4);
            c.beginPath();
            c.arc(arcX + swooshWing * 3, arcY, 48, startA + 0.1, endA - 0.1);
            c.stroke();
          }
          c.restore();
        }
      }

      c.save();
      c.translate(char.x, char.y);

      const bodyOffsetY = facing * pose.bodyForward;
      const bodyScale = pose.bodyScale;

      // 3. Body Drop Shadow (cached standard shadow sprite — stays grounded while crouching/leaping!)
      const bodyShadowY = 7 + bodyOffsetY * 0.35;
      if (courtCache) {
        c.drawImage(
          courtCache.getBodyShadowSprite(getSpriteDpr()),
          4 - 28,
          bodyShadowY - 20,
          56,
          40
        );
      } else {
        c.fillStyle = 'rgba(0, 0, 0, 0.3)';
        c.beginPath();
        c.ellipse(4, bodyShadowY, 22, 14, 0, 0, Math.PI * 2);
        c.fill();
      }

      // 4. Animated Running Feet / Sneakers
      const stride = isPreview ? 0 : Math.sin(char.walkPhase) * 6.5;
      c.fillStyle = '#f8fafc';
      c.strokeStyle = '#0f172a';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(-9, stride * facing, 5.5, 8.5, 0, 0, Math.PI * 2);
      c.moveTo(14.5, -stride * facing);
      c.ellipse(9, -stride * facing, 5.5, 8.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      const isHitFlash = !isPreview && char.hitFlash > 0.1;

      // 5. Paddle Arm & Paddle (underneath torso for groundstrokes; drawn OVER torso/head when raised overhead on Smash/Lob!)
      if (!pose.overHead) {
        drawArmAndPaddle(
          c,
          pose,
          facing,
          rightSide,
          bodyOffsetY,
          skinColor,
          paddleAccent,
          paddlePalette,
          isPlayer,
          isPreview,
          char.tilt,
          isHitFlash
        );
      }

      // 6. Torso / Shoulders + Head + Custom Hair/Cap/Headband
      c.save();
      c.translate(0, bodyOffsetY);
      if (bodyScale !== 1) {
        c.scale(bodyScale, bodyScale);
      }
      c.rotate((isPreview ? 0 : char.tilt * 0.6) + facing * rightSide * pose.torsoRot);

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

      c.fillStyle = skinColor;
      c.beginPath();
      c.arc(0, facing * 1, 10, 0, Math.PI * 2);
      c.fill();

      drawHeadgear(c, headgear, isPlayer, visorColor);
      c.restore();

      if (pose.overHead) {
        drawArmAndPaddle(
          c,
          pose,
          facing,
          rightSide,
          bodyOffsetY,
          skinColor,
          paddleAccent,
          paddlePalette,
          isPlayer,
          isPreview,
          char.tilt,
          isHitFlash
        );
      }

      // 7. Visual Sweat Droplets when Tired (< 24% Stamina)
      if (!isPreview && char.stamina < 24) {
        const dropY = ((state.time * 28) % 14) - 4;
        c.fillStyle = '#7dd3fc';
        c.beginPath();
        c.arc(-16, -10 + dropY * 0.5, 2.4, 0, Math.PI * 2);
        c.moveTo(19.1, -6 + (14 - dropY) * 0.5);
        c.arc(17, -6 + (14 - dropY) * 0.5, 2.1, 0, Math.PI * 2);
        c.fill();
      }

      // 8. Unified Sleek Upright Translucent Nameplate Pill (NEVER upside down even when mirrored!)
      c.save();
      c.font = isPlayer
        ? '800 10px "Segoe UI", system-ui, sans-serif'
        : '800 9.5px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const nameKey = (isPlayer ? '1:' : '0:') + tagText;
      let textW = nameWidthCache[nameKey];
      if (textW === undefined) {
        if (nameWidthCacheCount >= 32) {
          for (const k in nameWidthCache) delete nameWidthCache[k];
          nameWidthCacheCount = 0;
        }
        textW = c.measureText(tagText).width;
        nameWidthCache[nameKey] = textW;
        nameWidthCacheCount += 1;
      }
      const pillW = Math.max(isPlayer ? 38 : 32, textW + (isPlayer ? 14 : 12));
      const pillH = isPlayer ? 16 : 15;
      const pillX =
        isPlayer && isPreview
          ? 0
          : Math.max(pillW / 2 + 6 - char.x, Math.min(LOGICAL_W - pillW / 2 - 6 - char.x, 0));
      const pillY = isPlayer
        ? isPreview
          ? 32
          : Math.min(34, LOGICAL_H - pillH / 2 - 4 - char.y)
        : Math.max(-34, pillH / 2 + 4 - char.y);

      c.fillStyle = isPlayer ? 'rgba(9, 17, 28, 0.8)' : 'rgba(9, 17, 28, 0.72)';
      c.strokeStyle = isPlayer ? 'rgba(229, 255, 92, 0.56)' : 'rgba(251, 113, 133, 0.52)';
      c.lineWidth = isPlayer ? 1.2 : 1.1;
      c.beginPath();
      c.roundRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
      c.fill();
      c.stroke();

      c.fillStyle = isPlayer ? '#f8fafc' : '#ffe4e6';
      c.fillText(tagText, pillX, pillY + 0.5);
      c.restore();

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

      const out = isBottomSide ? _optBottom : _optTop;
      out.isPlayer = isBottomSide;
      out.jerseyColor = jersey.fill;
      out.jerseyStroke = jersey.stroke;
      out.jerseyStripe = jersey.stripe;
      out.skinColor = skin;
      out.headgear = safeProf.headgear || 'white_cap';
      out.visorColor = isBottomSide ? '#e5ff5c' : '#fb7185';
      out.paddleAccent =
        char && char.swingTimer > 0 && char.swingType === 'counter'
          ? '#fde047'
          : char && (char.swingTimer > 0 || char.charging)
            ? pSkill.color
            : paddlePal.mid;
      out.paddlePalette = paddlePal;
      out.tagText = displayName;
      return out;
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
      drawAthleteCharacter(PREVIEW_CHAR, getPlayerRenderOptions(), previewCtx, true);
      previewCtx.restore();
    }

    // Compute smooth per-vertex normals for ribbon trails (Spin, Lob, Slice) in-place (zero GC)
    function computeTrailNormals(n) {
      for (let i = 0; i < n; i++) {
        const prevIdx = i > 0 ? i - 1 : 0;
        const nextIdx = i < n - 1 ? i + 1 : n - 1;
        const dx = _trailX[nextIdx] - _trailX[prevIdx];
        const dy = _trailY[nextIdx] - _trailY[prevIdx];
        const len = Math.hypot(dx, dy) || 1;
        _trailNX[i] = -dy / len;
        _trailNY[i] = dx / len;
      }
    }

    // Stroke a continuous polyline in tapered bands -> 5x-7x fewer GPU draw calls, smooth joins!
    function strokeBandedTrail(xs, ys, n, bands, color, alphaMult, widthMult, minWidth) {
      ctx.strokeStyle = color;
      const last = n - 1;
      for (let band = 0; band < bands; band++) {
        const i0 = Math.floor((band * last) / bands);
        const i1 = Math.floor(((band + 1) * last) / bands);
        if (i1 <= i0) continue;
        const ratio = (i0 + i1) / (2 * last);
        ctx.globalAlpha = ratio * alphaMult;
        ctx.lineWidth = Math.max(minWidth, BALL_RADIUS * _trailScale[i1] * ratio * widthMult);
        ctx.beginPath();
        ctx.moveTo(xs[i0], ys[i0]);
        for (let i = i0 + 1; i <= i1; i++) {
          ctx.lineTo(xs[i], ys[i]);
        }
        ctx.stroke();
      }
    }

    function strokeBandedLinear(xs, ys, n, bands, color, alphaMult, baseWidth, widthSlope) {
      ctx.strokeStyle = color;
      const last = n - 1;
      for (let band = 0; band < bands; band++) {
        const i0 = Math.floor((band * last) / bands);
        const i1 = Math.floor(((band + 1) * last) / bands);
        if (i1 <= i0) continue;
        const ratio = (i0 + i1) / (2 * last);
        ctx.globalAlpha = ratio * alphaMult;
        ctx.lineWidth = baseWidth + ratio * widthSlope;
        ctx.beginPath();
        ctx.moveTo(xs[i0], ys[i0]);
        for (let i = i0 + 1; i <= i1; i++) {
          ctx.lineTo(xs[i], ys[i]);
        }
        ctx.stroke();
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
      const dpr = getSpriteDpr();

      const isCompactLandscape = Boolean(camera && camera.isLandscape);
      const bx = viewX(b.x);
      const by = viewY(b.y);
      const visualZ = Math.min(b.z, isLobBall ? 340 : 270);
      const scale = 1 + visualZ * (isLobBall ? 0.0088 : 0.0066);
      const r = BALL_RADIUS * scale;
      const drawX = bx;
      const drawY = Math.max(16 + r, by - visualZ * (isLobBall ? 0.48 : 0.42));

      const shadowX = bx + visualZ * (isLobBall ? 0.2 : 0.16);
      const shadowY = by + visualZ * (isLobBall ? 0.14 : 0.12);
      const heightNorm = Math.min(1, visualZ / (isLobBall ? 280 : 220));
      const proximity = 1 - heightNorm; // 1.0 right on court surface -> 0.0 at peak apex

      // Height-responsive shadow scaling:
      // - Outer penumbra widens & softens as ball rises
      // - Inner umbra contracts & sharpens tightly as ball approaches the court for 1-bounce timing
      const penumbraScale = isCompactLandscape
        ? 1.18 + heightNorm * (isLobBall ? 1.48 : 1.08)
        : 1.14 + heightNorm * (isLobBall ? 1.32 : 0.92);
      const shadowRx = BALL_RADIUS * penumbraScale;
      const shadowRy = BALL_RADIUS * (0.76 + heightNorm * (isLobBall ? 1.0 : 0.68));
      const coreScale = 0.88 + heightNorm * (isLobBall ? 0.45 : 0.28);
      const coreRx = BALL_RADIUS * coreScale;
      const coreRy = BALL_RADIUS * (0.62 + heightNorm * (isLobBall ? 0.3 : 0.18));

      const penumbraAlpha = Math.max(
        isCompactLandscape ? 0.14 : 0.07,
        (isCompactLandscape ? 0.38 : 0.3) * Math.pow(0.28 + proximity * 0.72, 1.25)
      );
      const coreAlpha = Math.max(
        isCompactLandscape ? 0.22 : 0.12,
        (isCompactLandscape ? 0.68 : 0.56) * Math.pow(0.22 + proximity * 0.78, 1.35)
      );
      const rimAlpha = Math.max(
        isCompactLandscape ? 0.16 : 0.08,
        (isCompactLandscape ? 0.42 : 0.24) * proximity
      );

      ctx.save();
      if (courtCache) {
        // 1. Soft outer penumbra shadow (cached GPU sprite blit — zero string parse, zero path tessellation!)
        ctx.globalAlpha = penumbraAlpha;
        ctx.drawImage(
          courtCache.getBallShadowPenumbra(dpr),
          shadowX - shadowRx,
          shadowY - shadowRy,
          shadowRx * 2,
          shadowRy * 2
        );

        // 2. Crisp inner umbra core (darkest & tightest right before bounce!)
        ctx.globalAlpha = coreAlpha;
        ctx.drawImage(
          courtCache.getBallShadowUmbra(dpr),
          shadowX - coreRx,
          shadowY - coreRy,
          coreRx * 2,
          coreRy * 2
        );
      } else {
        ctx.fillStyle = '#000000';
        ctx.globalAlpha = penumbraAlpha;
        ctx.beginPath();
        ctx.ellipse(shadowX, shadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#040a12';
        ctx.globalAlpha = coreAlpha;
        ctx.beginPath();
        ctx.ellipse(shadowX, shadowY, coreRx, coreRy, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Subtle contrast rim around shadow so it stays legible on both blue court & dark Kitchen
      ctx.globalAlpha = rimAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isCompactLandscape ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.ellipse(shadowX, shadowY, coreRx * 1.06, coreRy * 1.06, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 4. Ground-contact ring & vertical altitude drop-stem for effortless 1-bounce depth reading
      if (b.z > 8) {
        const isIncomingLocal = b.phase === (mirrored ? 'to_opponent' : 'to_player');
        const hasOneBounce = state.mode === 'playing' && isIncomingLocal && b.bounces === 1;
        const stemColor = hasOneBounce
          ? 'rgba(251, 191, 36, 0.92)'
          : isLobBall
            ? isCompactLandscape
              ? 'rgba(52, 211, 153, 0.9)'
              : 'rgba(52, 211, 153, 0.74)'
            : zone === 'high' || isSmashBall
              ? isCompactLandscape
                ? 'rgba(251, 146, 60, 0.9)'
                : 'rgba(251, 146, 60, 0.74)'
              : zone === 'low' || isDinkBall
                ? isCompactLandscape
                  ? 'rgba(56, 189, 248, 0.82)'
                  : 'rgba(56, 189, 248, 0.6)'
                : isCompactLandscape
                  ? 'rgba(229, 255, 92, 0.78)'
                  : 'rgba(229, 255, 92, 0.52)';

        // Vertical drop-line connecting exact court spot (bx, by) to airborne ball
        ctx.strokeStyle = stemColor;
        ctx.lineWidth = isCompactLandscape
          ? isLobBall || zone === 'high' || hasOneBounce
            ? 2.8
            : 2.2
          : isLobBall || zone === 'high'
            ? 2.1
            : 1.5;
        ctx.setLineDash(DASH_4_3);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(drawX, drawY + r * 0.75);
        ctx.stroke();
        ctx.setLineDash(DASH_EMPTY);

        // Height-shrinking ground target ring: tightens smoothly onto (bx, by) as ball drops to bounce!
        const groundRingR =
          (isCompactLandscape ? 5.6 : 4.8) + heightNorm * (isCompactLandscape ? 12.5 : 9.5);
        ctx.lineWidth = isCompactLandscape ? (hasOneBounce ? 2.8 : 2.3) : 1.7;
        ctx.beginPath();
        ctx.arc(bx, by, groundRingR, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp center dot marking exact vertical projection on court floor
        ctx.fillStyle = stemColor;
        ctx.beginPath();
        ctx.arc(bx, by, isCompactLandscape ? 2.8 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Skill-specific ball trails (zero-GC typed buffers + banded polyline batching -> silky 60FPS!)
      const rawTrailLen = b.trail.length;
      if (rawTrailLen > 2) {
        let n = 0;
        const maxCopy = MAX_TRAIL_BUF - 1;
        for (let i = 0; i < rawTrailLen && n < maxCopy; i++) {
          const pt = b.trail[i];
          if (pt.phase !== b.phase) continue;
          const ptLob = pt.type === 'lob';
          const vzClamped = Math.min(pt.z, ptLob ? 340 : 270);
          _trailX[n] = viewX(pt.x);
          _trailY[n] = Math.max(16, viewY(pt.y) - vzClamped * (ptLob ? 0.48 : 0.42));
          _trailScale[n] = 1 + vzClamped * (ptLob ? 0.0086 : 0.0064);
          n += 1;
        }
        _trailX[n] = drawX;
        _trailY[n] = drawY;
        _trailScale[n] = scale;
        n += 1;

        if (n >= 2) {
          const bands = Math.min(4, n - 1);
          const last = n - 1;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          if (isSmashBall) {
            const tFlick = state.time * 38;
            for (let i = 0; i < n; i++) {
              const ratio = i / last;
              const flicker = i < last ? Math.sin(i * 1.9 + tFlick) * 3.4 * (1 - ratio * 0.65) : 0;
              _strandAX[i] = _trailX[i] + flicker;
              _strandBX[i] = _trailX[i] + flicker * 0.5;
            }
            strokeBandedTrail(_strandAX, _trailY, n, bands, '#ef4444', 0.48, 2.1, 2);
            strokeBandedTrail(_strandBX, _trailY, n, bands, '#fb923c', 0.72, 1.32, 1.5);

            // Bright yellow hot core (starts past 25% of trail)
            ctx.strokeStyle = '#fde047';
            for (let band = 0; band < bands; band++) {
              const i0 = Math.floor((band * last) / bands);
              const i1 = Math.floor(((band + 1) * last) / bands);
              if (i1 <= i0) continue;
              const ratio = (i0 + i1) / (2 * last);
              if (ratio <= 0.22) continue;
              ctx.globalAlpha = ratio * 0.85;
              ctx.lineWidth = Math.max(1, BALL_RADIUS * _trailScale[i1] * ratio * 0.56);
              ctx.beginPath();
              ctx.moveTo(_trailX[i0], _trailY[i0]);
              for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(_trailX[i], _trailY[i]);
              ctx.stroke();
            }
          } else if (isSpinBall) {
            computeTrailNormals(n);
            const tWave = state.time * 22;
            for (let i = 0; i < n; i++) {
              const ratio = i / last;
              const wave = Math.sin(i * 0.92 - tWave) * (4.5 + 8.5 * ratio);
              const ox = _trailNX[i] * wave;
              const oy = _trailNY[i] * wave;
              _strandAX[i] = _trailX[i] + ox;
              _strandAY[i] = _trailY[i] + oy;
              _strandBX[i] = _trailX[i] - ox;
              _strandBY[i] = _trailY[i] - oy;
            }
            strokeBandedTrail(_trailX, _trailY, n, bands, '#c084fc', 0.22, 1.2, 2);
            strokeBandedLinear(_strandAX, _strandAY, n, bands, '#c084fc', 0.88, 1.4, 2.2);
            strokeBandedLinear(_strandBX, _strandBY, n, bands, '#f0abfc', 0.78, 1.1, 1.8);
          } else if (isLobBall) {
            computeTrailNormals(n);
            strokeBandedTrail(_trailX, _trailY, n, bands, '#34d399', 0.34, 1.75, 3);

            const lobBands = Math.min(3, last);
            for (let k = 0; k < LOB_RAINBOW.length; k++) {
              const kOff = k - 2;
              const alphaK = k === 0 ? 0.75 : 0.48;
              ctx.strokeStyle = LOB_RAINBOW[k];
              for (let band = 0; band < lobBands; band++) {
                const i0 = Math.floor((band * last) / lobBands);
                const i1 = Math.floor(((band + 1) * last) / lobBands);
                if (i1 <= i0) continue;
                const midRatio = (i0 + i1) / (2 * last);
                ctx.globalAlpha = midRatio * alphaK;
                ctx.lineWidth = 1.5 + midRatio * 1.2;
                ctx.beginPath();
                for (let i = i0; i <= i1; i++) {
                  const rI = i / last;
                  const off = kOff * (2.1 + _trailScale[i] * 1.35) * rI;
                  const px = _trailX[i] + _trailNX[i] * off;
                  const py = _trailY[i] + _trailNY[i] * off;
                  if (i === i0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                }
                ctx.stroke();
              }
            }
          } else if (isSliceBall) {
            computeTrailNormals(n);
            for (let i = 0; i < n; i++) {
              const rI = i / last;
              const wingOff = BALL_RADIUS * _trailScale[i] * 0.74 * rI;
              const ox = _trailNX[i] * wingOff;
              const oy = _trailNY[i] * wingOff;
              _strandAX[i] = _trailX[i] + ox;
              _strandAY[i] = _trailY[i] + oy;
              _strandBX[i] = _trailX[i] - ox;
              _strandBY[i] = _trailY[i] - oy;
            }
            // Batch both pink wing trails together in each band (4 strokes instead of 22!)
            ctx.strokeStyle = '#f472b6';
            for (let band = 0; band < bands; band++) {
              const i0 = Math.floor((band * last) / bands);
              const i1 = Math.floor(((band + 1) * last) / bands);
              if (i1 <= i0) continue;
              const ratio = (i0 + i1) / (2 * last);
              ctx.globalAlpha = ratio * 0.68;
              ctx.lineWidth = 0.8 + ratio * 1.1;
              ctx.beginPath();
              ctx.moveTo(_strandAX[i0], _strandAY[i0]);
              for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(_strandAX[i], _strandAY[i]);
              ctx.moveTo(_strandBX[i0], _strandBY[i0]);
              for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(_strandBX[i], _strandBY[i]);
              ctx.stroke();
            }
            strokeBandedLinear(_trailX, _trailY, n, bands, '#f472b6', 0.52, 1.2, 3.0);
            strokeBandedLinear(_trailX, _trailY, n, bands, '#fdf2f8', 0.92, 0.7, 1.1);
          } else if (isDinkBall) {
            strokeBandedTrail(_trailX, _trailY, n, bands, '#38bdf8', 0.34, 1.25, 1.5);
            strokeBandedTrail(_trailX, _trailY, n, bands, '#e0f2fe', 0.65, 0.36, 0.8);
          } else {
            strokeBandedTrail(_trailX, _trailY, n, bands, '#e5ff5c', 0.36, 1.48, 2);
            strokeBandedTrail(_trailX, _trailY, n, bands, '#f7ffad', 0.78, 0.52, 1);
          }
          ctx.restore();
        }
      }

      // In-flight skill auras around the ball
      ctx.save();
      if (isSmashBall && state.mode === 'playing') {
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
        ctx.fillStyle = '#34d399';
        ctx.globalAlpha = 0.14 + heightNorm * 0.22;
        ctx.beginPath();
        ctx.arc(drawX, drawY, r * 1.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (isDinkBall && state.mode === 'playing') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(drawX, drawY, r + 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }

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

      // Pre-rendered ball base radial-gradient sprite (zero createRadialGradient per frame!)
      if (courtCache) {
        const ballVariant =
          isSmashBall && state.mode === 'playing'
            ? 'smashBall'
            : showSmashCue
              ? 'smashCue'
              : 'normal';
        const sprite = courtCache.getBallSprite(ballVariant, dpr);
        // Sprite radius is 31/32 of half-width -> pad by 32/31 so sphere edge matches exact `r`
        const padR = r * (32 / 31);
        ctx.drawImage(sprite, drawX - padR, drawY - padR, padR * 2, padR * 2);
      } else {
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
      }

      // Rotating 3D Pickleball Holes (zero ctx.clip(), zero rgba string alloc, 2 batched fill() calls!)
      const cosX = Math.cos(b.rotX);
      const sinX = Math.sin(b.rotX);
      const cosY = Math.cos(b.rotY);
      const sinY = Math.sin(b.rotY);
      const rScale = r * 0.85;
      const holeBase = r * 0.155;

      let visCount = 0;
      let hasRimTier = false;
      let hasFrontTier = false;
      for (let i = 0; i < HOLE_COUNT; i++) {
        const h = PICKLEBALL_HOLES[i];
        const x1 = h.x * cosX - h.z * sinX;
        const z1 = h.x * sinX + h.z * cosX;
        const y2 = h.y * cosY - z1 * sinY;
        const z2 = h.y * sinY + z1 * cosY;

        if (z2 > 0.14) {
          const hx = drawX + x1 * rScale;
          const hy = drawY + y2 * rScale;
          const holeRadius = holeBase * Math.pow(z2, 0.55);
          const holeRy = holeRadius * (z2 > 0.45 ? z2 : 0.45);
          const radLen = Math.hypot(x1, y2);
          const rot = radLen > 1e-5 ? Math.atan2(y2, x1) : 0;
          const cosR = radLen > 1e-5 ? x1 / radLen : 1;
          const sinR = radLen > 1e-5 ? y2 / radLen : 0;
          const tier = z2 >= 0.55 ? 1 : 0;

          _holeX[visCount] = hx;
          _holeY[visCount] = hy;
          _holeRx[visCount] = holeRadius;
          _holeRy[visCount] = holeRy;
          _holeRot[visCount] = rot;
          _holeStartX[visCount] = hx + holeRadius * cosR;
          _holeStartY[visCount] = hy + holeRadius * sinR;
          _holeTier[visCount] = tier;
          if (tier === 1) hasFrontTier = true;
          else hasRimTier = true;
          visCount += 1;
        }
      }

      if (visCount > 0) {
        ctx.fillStyle = isSmashBall ? '#7c190c' : '#2a3e0c';
        if (hasRimTier) {
          ctx.globalAlpha = isSmashBall ? 0.54 : 0.57;
          ctx.beginPath();
          for (let i = 0; i < visCount; i++) {
            if (_holeTier[i] !== 0) continue;
            ctx.moveTo(_holeStartX[i], _holeStartY[i]);
            ctx.ellipse(_holeX[i], _holeY[i], _holeRx[i], _holeRy[i], _holeRot[i], 0, Math.PI * 2);
          }
          ctx.fill();
        }
        if (hasFrontTier) {
          ctx.globalAlpha = isSmashBall ? 0.72 : 0.76;
          ctx.beginPath();
          for (let i = 0; i < visCount; i++) {
            if (_holeTier[i] !== 1) continue;
            ctx.moveTo(_holeStartX[i], _holeStartY[i]);
            ctx.ellipse(_holeX[i], _holeY[i], _holeRx[i], _holeRy[i], _holeRot[i], 0, Math.PI * 2);
          }
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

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

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(r * (1.58 + k * 0.22), 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (isSliceBall && state.mode === 'playing') {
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

    return {
      computeSwingPose,
      computeChargePose,
      drawRealisticPaddleSprite,
      drawHeadgear,
      drawAthleteCharacter,
      getProfileRenderOptions,
      getPlayerRenderOptions,
      drawPlayer,
      renderPreviewCharacter,
      drawBallAndShadow,
    };
  };
})();
