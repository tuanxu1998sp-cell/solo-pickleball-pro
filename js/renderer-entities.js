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
    perspective,
    rules,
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

    const _poseScratch = { ...READY_POSE };

    function computeSwingPose(swingType, progress, out = _poseScratch, swingSide = 'forehand') {
      const p = Math.max(0, Math.min(1, progress));
      const isBackhand = swingSide === 'backhand';
      const table = isBackhand ? SWING_PROFILES_BACKHAND : SWING_PROFILES;
      const prof = table[swingType] || table.drive;
      const restPose = isBackhand ? READY_POSE_BACKHAND : READY_POSE;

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
        b = {
          armX: restPose.armX,
          armY: restPose.armY,
          elbowX: restPose.elbowX,
          elbowY: restPose.elbowY,
          paddleRot: restPose.paddleRot,
          sx: restPose.paddleScaleX,
          sy: restPose.paddleScaleY,
          torso: restPose.torsoRot,
          bf: restPose.bodyForward,
          bs: restPose.bodyScale,
        };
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
            c.setLineDash([5, 4]);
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

          c.fillStyle = `rgba(253, 224, 71, ${0.26 * auraP})`;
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
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            c.beginPath();
            c.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
            c.lineTo(Math.cos(a) * (42 + auraP * 10), Math.sin(a) * (42 + auraP * 10));
            c.stroke();
          }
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

      // 3. Body Drop Shadow (stays grounded while character crouches/leaps!)
      c.fillStyle = 'rgba(0, 0, 0, 0.3)';
      c.beginPath();
      c.ellipse(4, 7 + bodyOffsetY * 0.35, 22, 14, 0, 0, Math.PI * 2);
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

      // Helper to render right-handed 2-segment arm + 3D scaled/rotated paddle (forehand right wing OR cross-body backhand!)
      const drawArmAndPaddle = () => {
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
        c.rotate((isPreview ? 0 : char.tilt) + rotSwing);
        if (pose.paddleScaleX !== 1 || pose.paddleScaleY !== 1) {
          c.scale(pose.paddleScaleX, pose.paddleScaleY);
        }
        drawRealisticPaddleSprite(
          c,
          paddleAccent,
          !isPreview && char.hitFlash > 0.1,
          !isPlayer,
          paddlePalette
        );
        c.restore();
      };

      // 5. Paddle Arm & Paddle (underneath torso for groundstrokes; drawn OVER torso/head when raised overhead on Smash/Lob!)
      if (!pose.overHead) {
        drawArmAndPaddle();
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
        drawArmAndPaddle();
      }

      // 7. Visual Sweat Droplets when Tired (< 24% Stamina)
      if (!isPreview && char.stamina < 24) {
        const dropY = ((state.time * 28) % 14) - 4;
        c.fillStyle = '#7dd3fc';
        c.beginPath();
        c.arc(-16, -10 + dropY * 0.5, 2.4, 0, Math.PI * 2);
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
      const pillW = Math.max(isPlayer ? 38 : 32, c.measureText(tagText).width + (isPlayer ? 14 : 12));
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

      return {
        isPlayer: isBottomSide,
        jerseyColor: jersey.fill,
        jerseyStroke: jersey.stroke,
        jerseyStripe: jersey.stripe,
        skinColor: skin,
        headgear: safeProf.headgear || 'white_cap',
        visorColor: isBottomSide ? '#e5ff5c' : '#fb7185',
        paddleAccent:
          char && char.swingTimer > 0 && char.swingType === 'counter'
            ? '#fde047'
            : char && (char.swingTimer > 0 || char.charging)
              ? pSkill.color
              : paddlePal.mid,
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
      ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(shadowX, shadowY, shadowRx * 1.32, shadowRy * 1.32, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
      ctx.beginPath();
      ctx.ellipse(shadowX, shadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
      ctx.fill();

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

      // Skill-specific ball trails (zero shadowBlur -> silky 60FPS on mobile!)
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
        pts.push({ x: drawX, y: drawY, scale, type: shot });

        const n = pts.length;
        if (n >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          if (isSmashBall) {
            for (let i = 1; i < n; i++) {
              const p0 = pts[i - 1];
              const p1 = pts[i];
              const ratio = i / (n - 1);
              const flicker = Math.sin(i * 1.9 + state.time * 38) * 3.4 * (1 - ratio * 0.65);

              ctx.globalAlpha = ratio * 0.48;
              ctx.strokeStyle = '#ef4444';
              ctx.lineWidth = Math.max(2, BALL_RADIUS * p1.scale * ratio * 2.1);
              ctx.beginPath();
              ctx.moveTo(p0.x + flicker, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

              ctx.globalAlpha = ratio * 0.72;
              ctx.strokeStyle = '#fb923c';
              ctx.lineWidth = Math.max(1.5, BALL_RADIUS * p1.scale * ratio * 1.32);
              ctx.beginPath();
              ctx.moveTo(p0.x + flicker * 0.5, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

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

              ctx.globalAlpha = ratio * 0.34;
              ctx.strokeStyle = '#34d399';
              ctx.lineWidth = Math.max(3, BALL_RADIUS * p1.scale * ratio * 1.75);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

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

              ctx.globalAlpha = ratio * 0.68;
              ctx.strokeStyle = '#f472b6';
              ctx.lineWidth = 0.8 + ratio * 1.1;
              ctx.beginPath();
              ctx.moveTo(p0.x + nx * wingOff * 0.85, p0.y + ny * wingOff * 0.85);
              ctx.lineTo(p1.x + nx * wingOff, p1.y + ny * wingOff);
              ctx.moveTo(p0.x - nx * wingOff * 0.85, p0.y - ny * wingOff * 0.85);
              ctx.lineTo(p1.x - nx * wingOff, p1.y - ny * wingOff);
              ctx.stroke();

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
