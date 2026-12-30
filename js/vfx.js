(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // MODULAR VFX SYSTEM (Capped 60FPS Mobile Budget: Particles, Ripples, Auras)
  // =========================================================================
  PB.createVFX = function createVFX(state, C, isDuelLike) {
    let particleEvictIdx = 0;

    function pushRipple(r) {
      if (state.ripples.length >= C.MAX_RIPPLES) {
        const nonScorchIdx = state.ripples.findIndex((item) => item.kind !== 'scorch');
        state.ripples.splice(nonScorchIdx >= 0 ? nonScorchIdx : 0, 1);
      }
      state.ripples.push(r);
    }

    function pushParticle(pt) {
      const arr = state.particles;
      if (arr.length >= C.MAX_PARTICLES) {
        particleEvictIdx %= arr.length;
        arr[particleEvictIdx] = pt;
        particleEvictIdx += 1;
        return;
      }
      arr.push(pt);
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
        kind: opts.kind || 'ring',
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
      if (!char) return { hitStop: 0 };
      char.counterAuraTimer = 0.52;
      state.counterFlash = 0.24;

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

      return { hitStop: triggerHitStop ? 0.055 : 0 };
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

    function spawnBounceSkillFX(b, label = '1/1') {
      const shot = b.shotType || 'drive';
      if (shot === 'dink') {
        const nearNet = !isDuelLike() || Math.abs(b.y - C.NET_Y) <= C.NVZ_DEPTH + 48;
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

    function spawnDashFX(char, dirX, dirY) {
      if (!char) return;
      const backAng = Math.atan2(-dirY, -dirX);
      spawnParticles(char.x, char.y + 8, '#7dd3fc', 7, 0.95, {
        kind: 'ray',
        baseAngle: backAng,
        spread: 0.72,
        palette: ['#7dd3fc', '#e5ff5c', '#ffffff'],
        length: 16,
        lifeMin: 0.16,
        lifeRange: 0.12,
        sizeMin: 1.8,
        sizeRange: 1.4,
        jitter: 10,
      });
      spawnRipple(char.x, char.y + 6, '#7dd3fc', '', {
        radius: 10,
        growSpeed: 95,
        alpha: 0.65,
        fadeSpeed: 2.8,
        lineWidth: 2.0,
      });
    }

    return {
      pushRipple,
      pushParticle,
      spawnRipple,
      spawnParticles,
      spawnSliceSlashFX,
      spawnCounterAuraFX,
      spawnSkillImpactFX,
      spawnBounceSkillFX,
      spawnDashFX,
    };
  };
})();
