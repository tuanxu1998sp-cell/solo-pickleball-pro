(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // OFFSCREEN COURT & STATIC SPRITE CACHE
  // Pre-renders static courts, net, landscape backdrop, altitude gauge,
  // standard drop shadows, scorch smudge & ball base spheres -> 60FPS mobile!
  // =========================================================================
  PB.createCourtCache = function createCourtCache(C) {
    let duelCanvas = null;
    let wallCanvas = null;
    let netCache = null;
    let gaugeCache = null;
    let ballShadowPenumbra = null;
    let ballShadowUmbra = null;
    let bodyShadowSprite = null;
    let scorchSprite = null;
    let ballSprites = null;
    let builtDpr = 0;

    // Landscape backdrop cache (reuses single canvas, rebuilt only on resize/mode/dpr change)
    let landscapeCanvas = null;
    let landscapeDpr = 0;
    let landscapeIsDuel = null;
    let landscapeW = 0;
    let landscapeH = 0;
    let landscapeScale = 0;
    let landscapeOffsetX = 0;
    let landscapeOffsetY = 0;

    function createOrResizeCanvas(existing, w, h) {
      const cv = existing || document.createElement('canvas');
      if (cv.width !== w) cv.width = w;
      if (cv.height !== h) cv.height = h;
      return cv;
    }

    function buildDuelStatic(dpr) {
      const cv = createOrResizeCanvas(
        duelCanvas,
        Math.round(C.LOGICAL_W * dpr),
        Math.round(C.LOGICAL_H * dpr)
      );
      const c = cv.getContext('2d', { alpha: false }) || cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      const apronGrad = c.createLinearGradient(0, 0, 0, C.LOGICAL_H);
      apronGrad.addColorStop(0, '#164738');
      apronGrad.addColorStop(0.5, '#1e5b47');
      apronGrad.addColorStop(1, '#154435');
      c.fillStyle = apronGrad;
      c.fillRect(0, 0, C.LOGICAL_W, C.LOGICAL_H);

      c.fillStyle = 'rgba(255, 255, 255, 0.02)';
      for (let y = 0; y < C.LOGICAL_H; y += 24) c.fillRect(0, y, C.LOGICAL_W, 12);

      const courtGrad = c.createLinearGradient(0, C.COURT_TOP, 0, C.COURT_BOTTOM);
      courtGrad.addColorStop(0, '#1a5d98');
      courtGrad.addColorStop(0.5, '#1f70b5');
      courtGrad.addColorStop(1, '#1a5d98');
      c.fillStyle = courtGrad;
      c.fillRect(C.COURT_LEFT, C.COURT_TOP, C.COURT_W, C.COURT_H);

      c.fillStyle = '#144b7c';
      c.fillRect(C.COURT_LEFT, C.TOP_NVZ_Y, C.COURT_W, C.NVZ_DEPTH * 2);

      // Baked Kitchen diagonal hatch stripes (eliminates per-frame clip + ~36 strokes!)
      c.save();
      c.beginPath();
      c.rect(C.COURT_LEFT, C.TOP_NVZ_Y, C.COURT_W, C.NVZ_DEPTH * 2);
      c.clip();
      c.strokeStyle = 'rgba(255, 255, 255, 0.038)';
      c.lineWidth = 7;
      c.beginPath();
      for (let x = C.COURT_LEFT - 260; x < C.COURT_RIGHT + 260; x += 26) {
        c.moveTo(x, C.TOP_NVZ_Y);
        c.lineTo(x + C.NVZ_DEPTH * 2, C.BOT_NVZ_Y);
      }
      c.stroke();
      c.restore();

      // Static top KITCHEN (NVZ) label (bottom label stays dynamic for foot-fault warning)
      c.fillStyle = 'rgba(255, 255, 255, 0.13)';
      c.font = '800 13px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('KITCHEN (NVZ)', C.CENTER_X, C.TOP_NVZ_Y + C.NVZ_DEPTH * 0.5);

      // Standard Court Lines
      c.strokeStyle = '#f4f8fc';
      c.lineWidth = 4;
      c.lineCap = 'square';
      c.strokeRect(C.COURT_LEFT, C.COURT_TOP, C.COURT_W, C.COURT_H);
      c.beginPath();
      c.moveTo(C.COURT_LEFT, C.TOP_NVZ_Y);
      c.lineTo(C.COURT_RIGHT, C.TOP_NVZ_Y);
      c.moveTo(C.COURT_LEFT, C.BOT_NVZ_Y);
      c.lineTo(C.COURT_RIGHT, C.BOT_NVZ_Y);
      c.moveTo(C.CENTER_X, C.COURT_TOP);
      c.lineTo(C.CENTER_X, C.TOP_NVZ_Y);
      c.moveTo(C.CENTER_X, C.BOT_NVZ_Y);
      c.lineTo(C.CENTER_X, C.COURT_BOTTOM);
      c.stroke();

      return cv;
    }

    function buildWallStatic(dpr) {
      const cv = createOrResizeCanvas(
        wallCanvas,
        Math.round(C.LOGICAL_W * dpr),
        Math.round(C.LOGICAL_H * dpr)
      );
      const c = cv.getContext('2d', { alpha: false }) || cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      const apronGrad = c.createLinearGradient(0, C.WALL_BOTTOM, 0, C.LOGICAL_H);
      apronGrad.addColorStop(0, '#1e5b47');
      apronGrad.addColorStop(1, '#154435');
      c.fillStyle = apronGrad;
      c.fillRect(0, 0, C.LOGICAL_W, C.LOGICAL_H);

      const courtGrad = c.createLinearGradient(0, C.WALL_BOTTOM, 0, C.WALL_COURT_BOTTOM);
      courtGrad.addColorStop(0, '#1f6fb2');
      courtGrad.addColorStop(1, '#1a5d98');
      c.fillStyle = courtGrad;
      c.fillRect(C.WALL_COURT_LEFT, C.WALL_BOTTOM, C.WALL_COURT_W, C.WALL_COURT_BOTTOM - C.WALL_BOTTOM);

      c.fillStyle = '#144c7c';
      c.fillRect(C.WALL_COURT_LEFT, C.WALL_BOTTOM, C.WALL_COURT_W, C.WALL_NVZ_Y - C.WALL_BOTTOM);

      c.fillStyle = 'rgba(255, 255, 255, 0.14)';
      c.font = '800 16px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('NON-VOLLEY ZONE  •  KITCHEN', C.CENTER_X, C.WALL_BOTTOM + (C.WALL_NVZ_Y - C.WALL_BOTTOM) * 0.52);

      c.strokeStyle = '#f4f8fc';
      c.lineWidth = 4;
      c.strokeRect(C.WALL_COURT_LEFT, C.WALL_BOTTOM, C.WALL_COURT_W, C.WALL_COURT_BOTTOM - C.WALL_BOTTOM);
      c.beginPath();
      c.moveTo(C.WALL_COURT_LEFT, C.WALL_NVZ_Y);
      c.lineTo(C.WALL_COURT_RIGHT, C.WALL_NVZ_Y);
      c.moveTo(C.CENTER_X, C.WALL_NVZ_Y);
      c.lineTo(C.CENTER_X, C.WALL_COURT_BOTTOM);
      c.stroke();

      const shadowGrad = c.createLinearGradient(0, C.WALL_BOTTOM, 0, C.WALL_BOTTOM + 20);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = shadowGrad;
      c.fillRect(0, C.WALL_BOTTOM, C.LOGICAL_W, 20);

      c.fillStyle = '#0d1826';
      c.fillRect(0, 0, C.LOGICAL_W, C.WALL_TOP);
      const wallGrad = c.createLinearGradient(0, C.WALL_TOP, 0, C.WALL_BOTTOM);
      wallGrad.addColorStop(0, '#334861');
      wallGrad.addColorStop(1, '#1b293a');
      c.fillStyle = wallGrad;
      c.fillRect(0, C.WALL_TOP, C.LOGICAL_W, C.WALL_HEIGHT);

      c.fillStyle = '#e5ff5c';
      c.fillRect(C.WALL_COURT_LEFT, C.WALL_BOTTOM - 7, C.WALL_COURT_W, 5);
      c.fillStyle = 'rgba(255, 255, 255, 0.28)';
      c.font = '800 11px "Segoe UI", system-ui, sans-serif';
      c.fillText('TƯỜNG DỘI BÓNG  •  REBOUND WALL', C.CENTER_X, C.WALL_TOP + C.WALL_HEIGHT * 0.44);

      return cv;
    }

    // Resting Center Net sprite (1 blit instead of ~42 individual mesh stroke calls/frame!)
    function buildNetStatic(dpr) {
      const originX = C.COURT_LEFT - 26;
      const originY = C.NET_Y - 12;
      const w = C.COURT_W + 52;
      const h = 30;
      const cv = createOrResizeCanvas(
        netCache ? netCache.canvas : null,
        Math.round(w * dpr),
        Math.round(h * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);

      const ny = C.NET_Y - originY;
      const leftX = C.COURT_LEFT - originX;
      const rightX = C.COURT_RIGHT - originX;

      c.fillStyle = 'rgba(0, 0, 0, 0.32)';
      c.fillRect(leftX - 14, ny + 3, C.COURT_W + 28, 12);
      c.fillStyle = 'rgba(15, 23, 42, 0.75)';
      c.fillRect(leftX - 14, ny - 5, C.COURT_W + 28, 10);

      c.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      c.lineWidth = 1;
      c.beginPath();
      for (let nx = leftX - 10; nx <= rightX + 10; nx += 10) {
        c.moveTo(nx, ny - 5);
        c.lineTo(nx, ny + 5);
      }
      c.stroke();

      c.fillStyle = '#ffffff';
      c.fillRect(leftX - 14, ny - 2.5, C.COURT_W + 28, 4.5);

      c.fillStyle = '#0f172a';
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(leftX - 16, ny, 6.5, 0, Math.PI * 2);
      c.moveTo(rightX + 16 + 6.5, ny);
      c.arc(rightX + 16, ny, 6.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      return { canvas: cv, x: originX, y: originY, w, h };
    }

    // Static Altitude Gauge chassis (1 blit + 1 marker dot per frame!)
    function buildAltitudeGaugeStatic(dpr) {
      const gx = C.LOGICAL_W - 24;
      const gyTop = 515;
      const gyHeight = 220;
      const gyBot = gyTop + gyHeight;
      const maxZ = 180;
      const originX = gx - 14;
      const originY = gyTop - 24;
      const w = 28;
      const h = gyHeight + 38;

      const cv = createOrResizeCanvas(
        gaugeCache ? gaugeCache.canvas : null,
        Math.round(w * dpr),
        Math.round(h * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);

      const lx = gx - originX;
      const topY = gyTop - originY;
      const botY = gyBot - originY;
      const smashSplitY = botY - (C.HEIGHT_SMASH_Z / maxZ) * gyHeight;
      const lowSplitY = botY - (C.HEIGHT_LOW_Z / maxZ) * gyHeight;

      c.fillStyle = 'rgba(9, 17, 28, 0.72)';
      c.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(lx - 12, topY - 22, 24, gyHeight + 34, 10);
      c.fill();
      c.stroke();

      c.fillStyle = 'rgba(251, 146, 60, 0.55)';
      c.fillRect(lx - 4, topY, 8, smashSplitY - topY);
      c.fillStyle = 'rgba(216, 248, 61, 0.45)';
      c.fillRect(lx - 4, smashSplitY, 8, lowSplitY - smashSplitY);
      c.fillStyle = 'rgba(56, 189, 248, 0.55)';
      c.fillRect(lx - 4, lowSplitY, 8, botY - lowSplitY);

      c.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(lx - 7, smashSplitY);
      c.lineTo(lx + 7, smashSplitY);
      c.moveTo(lx - 7, lowSplitY);
      c.lineTo(lx + 7, lowSplitY);
      c.stroke();

      c.fillStyle = '#e2edf8';
      c.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('CAO', lx, topY - 9);
      c.fillStyle = '#9eb2c9';
      c.fillText('ĐẤT', lx, botY + 9);

      return { canvas: cv, x: originX, y: originY, w, h };
    }

    // Standard soft penumbra shadow disc (unit disc scaled smoothly per height via drawImage)
    function buildBallShadowPenumbra(dpr) {
      const size = 64;
      const cv = createOrResizeCanvas(
        ballShadowPenumbra,
        Math.round(size * dpr),
        Math.round(size * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);

      const half = size * 0.5;
      const r = half - 2;
      const g = c.createRadialGradient(half, half, r * 0.52, half, half, r);
      g.addColorStop(0, 'rgba(0, 0, 0, 1)');
      g.addColorStop(0.76, 'rgba(0, 0, 0, 0.86)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(half, half, r, 0, Math.PI * 2);
      c.fill();
      return cv;
    }

    // Standard crisp umbra shadow core (stays razor-sharp right before 1-bounce on Landscape!)
    function buildBallShadowUmbra(dpr) {
      const size = 64;
      const cv = createOrResizeCanvas(
        ballShadowUmbra,
        Math.round(size * dpr),
        Math.round(size * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);

      const half = size * 0.5;
      const r = half - 2;
      const g = c.createRadialGradient(half, half, r * 0.78, half, half, r);
      g.addColorStop(0, 'rgba(4, 10, 18, 1)');
      g.addColorStop(0.9, 'rgba(4, 10, 18, 0.94)');
      g.addColorStop(1, 'rgba(4, 10, 18, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(half, half, r, 0, Math.PI * 2);
      c.fill();
      return cv;
    }

    // Standard athlete body drop shadow (22 x 14 ellipse centered at 28, 20)
    function buildBodyShadowSprite(dpr) {
      const w = 56;
      const h = 40;
      const cv = createOrResizeCanvas(
        bodyShadowSprite,
        Math.round(w * dpr),
        Math.round(h * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);

      c.fillStyle = 'rgba(0, 0, 0, 0.3)';
      c.beginPath();
      c.ellipse(28, 20, 22, 14, 0, 0, Math.PI * 2);
      c.fill();
      return cv;
    }

    // Pre-rendered Smash scorch radial smudge (eliminates per-frame createRadialGradient in drawRipples!)
    function buildScorchSprite(dpr) {
      const size = 64;
      const cv = createOrResizeCanvas(
        scorchSprite,
        Math.round(size * dpr),
        Math.round(size * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);

      const half = size * 0.5;
      const r = half - 1;
      const g = c.createRadialGradient(half, half, 2, half, half, r);
      g.addColorStop(0, 'rgba(15, 10, 8, 0.72)');
      g.addColorStop(0.55, 'rgba(38, 18, 12, 0.46)');
      g.addColorStop(1, 'rgba(38, 18, 12, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(half, half, r, 0, Math.PI * 2);
      c.fill();
      return cv;
    }

    // Pre-rendered ball base radial-gradient spheres (eliminates per-frame createRadialGradient!)
    function buildBallBaseSprite(existing, dpr, stop0, stopMid, stopEnd, midPos) {
      const size = 64;
      const cv = createOrResizeCanvas(
        existing,
        Math.round(size * dpr),
        Math.round(size * dpr)
      );
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);

      const half = size * 0.5;
      const r = half - 1;
      const g = c.createRadialGradient(
        half - r * 0.32,
        half - r * 0.34,
        r * 0.12,
        half,
        half,
        r
      );
      g.addColorStop(0, stop0);
      g.addColorStop(midPos, stopMid);
      g.addColorStop(1, stopEnd);
      c.fillStyle = g;
      c.beginPath();
      c.arc(half, half, r, 0, Math.PI * 2);
      c.fill();
      return cv;
    }

    function buildBallSprites(dpr) {
      const prev = ballSprites || {};
      return {
        normal: buildBallBaseSprite(prev.normal, dpr, '#fcff9e', '#d9f93b', '#93b80c', 0.55),
        smashCue: buildBallBaseSprite(prev.smashCue, dpr, '#fff5b8', '#facc15', '#ea580c', 0.55),
        smashBall: buildBallBaseSprite(prev.smashBall, dpr, '#fef9c3', '#fb923c', '#dc2626', 0.5),
      };
    }

    // Pre-rendered Mobile Landscape Backdrop (eliminates 3-4 gradients + ~38 fillRects every frame!)
    function getLandscapeBackdropCanvas(dpr, isDuel, viewW, viewH, scale, offsetX, offsetY) {
      if (
        landscapeCanvas &&
        landscapeDpr === dpr &&
        landscapeIsDuel === isDuel &&
        landscapeW === viewW &&
        landscapeH === viewH &&
        landscapeScale === scale &&
        landscapeOffsetX === offsetX &&
        landscapeOffsetY === offsetY
      ) {
        return landscapeCanvas;
      }

      landscapeDpr = dpr;
      landscapeIsDuel = isDuel;
      landscapeW = viewW;
      landscapeH = viewH;
      landscapeScale = scale;
      landscapeOffsetX = offsetX;
      landscapeOffsetY = offsetY;

      const pw = Math.max(1, Math.round(viewW * dpr));
      const ph = Math.max(1, Math.round(viewH * dpr));
      landscapeCanvas = createOrResizeCanvas(landscapeCanvas, pw, ph);
      const c = landscapeCanvas.getContext('2d', { alpha: false }) || landscapeCanvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      const courtVisH = C.LOGICAL_H * scale;
      if (isDuel) {
        const apronGrad = c.createLinearGradient(0, offsetY, 0, offsetY + courtVisH);
        apronGrad.addColorStop(0, '#164738');
        apronGrad.addColorStop(0.5, '#1e5b47');
        apronGrad.addColorStop(1, '#154435');
        c.fillStyle = apronGrad;
        c.fillRect(0, 0, viewW, viewH);

        c.fillStyle = 'rgba(255, 255, 255, 0.02)';
        const stripeStep = 24 * scale;
        const stripeH = 12 * scale;
        if (stripeStep >= 2) {
          for (let y = offsetY; y < viewH; y += stripeStep) {
            c.fillRect(0, y, viewW, stripeH);
          }
        }
      } else {
        const wallTopY = offsetY + C.WALL_TOP * scale;
        const wallBotY = offsetY + C.WALL_BOTTOM * scale;
        const apronGrad = c.createLinearGradient(0, wallBotY, 0, offsetY + courtVisH);
        apronGrad.addColorStop(0, '#1e5b47');
        apronGrad.addColorStop(1, '#154435');
        c.fillStyle = apronGrad;
        c.fillRect(0, 0, viewW, viewH);

        c.fillStyle = '#0d1826';
        c.fillRect(0, 0, viewW, Math.max(0, wallTopY));
        const wallGrad = c.createLinearGradient(0, wallTopY, 0, wallBotY);
        wallGrad.addColorStop(0, '#2a3d54');
        wallGrad.addColorStop(1, '#172332');
        c.fillStyle = wallGrad;
        c.fillRect(0, wallTopY, viewW, Math.max(0, wallBotY - wallTopY));
      }

      const leftEdge = Math.max(0, offsetX + 14 * scale);
      const rightStart = Math.min(viewW, offsetX + (C.LOGICAL_W - 14) * scale);
      if (leftEdge > 24) {
        const lg = c.createLinearGradient(0, 0, leftEdge, 0);
        lg.addColorStop(0, 'rgba(7, 15, 26, 0.44)');
        lg.addColorStop(0.75, 'rgba(7, 15, 26, 0.18)');
        lg.addColorStop(1, 'rgba(7, 15, 26, 0)');
        c.fillStyle = lg;
        c.fillRect(0, 0, leftEdge, viewH);
      }
      if (viewW - rightStart > 24) {
        const rg = c.createLinearGradient(rightStart, 0, viewW, 0);
        rg.addColorStop(0, 'rgba(7, 15, 26, 0)');
        rg.addColorStop(0.25, 'rgba(7, 15, 26, 0.18)');
        rg.addColorStop(1, 'rgba(7, 15, 26, 0.44)');
        c.fillStyle = rg;
        c.fillRect(rightStart, 0, viewW - rightStart, viewH);
      }

      return landscapeCanvas;
    }

    function ensure(dpr) {
      if (builtDpr === dpr && duelCanvas && wallCanvas && netCache && gaugeCache && ballSprites) {
        return;
      }
      builtDpr = dpr;
      duelCanvas = buildDuelStatic(dpr);
      wallCanvas = buildWallStatic(dpr);
      netCache = buildNetStatic(dpr);
      gaugeCache = buildAltitudeGaugeStatic(dpr);
      ballShadowPenumbra = buildBallShadowPenumbra(dpr);
      ballShadowUmbra = buildBallShadowUmbra(dpr);
      bodyShadowSprite = buildBodyShadowSprite(dpr);
      scorchSprite = buildScorchSprite(dpr);
      ballSprites = buildBallSprites(dpr);
    }

    return {
      ensure,
      getDuelCanvas: (dpr) => {
        ensure(dpr);
        return duelCanvas;
      },
      getWallCanvas: (dpr) => {
        ensure(dpr);
        return wallCanvas;
      },
      getNetCanvas: (dpr) => {
        ensure(dpr);
        return netCache;
      },
      getAltitudeGaugeCanvas: (dpr) => {
        ensure(dpr);
        return gaugeCache;
      },
      getLandscapeBackdropCanvas,
      getBallShadowPenumbra: (dpr) => {
        ensure(dpr);
        return ballShadowPenumbra;
      },
      getBallShadowUmbra: (dpr) => {
        ensure(dpr);
        return ballShadowUmbra;
      },
      getBodyShadowSprite: (dpr) => {
        ensure(dpr);
        return bodyShadowSprite;
      },
      getScorchSprite: (dpr) => {
        ensure(dpr);
        return scorchSprite;
      },
      getBallSprite: (variant, dpr) => {
        ensure(dpr);
        return ballSprites[variant] || ballSprites.normal;
      },
    };
  };
})();
