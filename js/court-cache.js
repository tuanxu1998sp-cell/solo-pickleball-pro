(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // OFFSCREEN COURT CACHE (Pre-renders static courts once -> Huge 60FPS boost!)
  // =========================================================================
  PB.createCourtCache = function createCourtCache(C) {
    let duelCanvas = null;
    let wallCanvas = null;
    let builtDpr = 0;

    function buildDuelStatic(dpr) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(C.LOGICAL_W * dpr);
      cv.height = Math.round(C.LOGICAL_H * dpr);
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
      const cv = document.createElement('canvas');
      cv.width = Math.round(C.LOGICAL_W * dpr);
      cv.height = Math.round(C.LOGICAL_H * dpr);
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

    function ensure(dpr) {
      if (builtDpr === dpr && duelCanvas && wallCanvas) return;
      builtDpr = dpr;
      duelCanvas = buildDuelStatic(dpr);
      wallCanvas = buildWallStatic(dpr);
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
    };
  };
})();
