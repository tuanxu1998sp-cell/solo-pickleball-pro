(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // Preserve existing PB.utils from js/constants.js and add pure math/vector helpers
  const existingUtils = PB.utils || {};

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  // Automatic Guest input vector inversion (dx = -dx, dy = -dy) before sending to Host
  function getInvertedGuestVector(rawDx, rawDy) {
    return {
      dx: rawDx === 0 ? 0 : -rawDx,
      dy: rawDy === 0 ? 0 : -rawDy,
    };
  }

  // Responsive mobile viewport & orientation helpers (1-to-1 parity with style.css @media queries)
  function isLandscapeOrientation() {
    const w =
      window.innerWidth ||
      (document.documentElement && document.documentElement.clientWidth) ||
      0;
    const h =
      window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) ||
      0;
    if (w > 0 && h > 0 && w > h) return true;
    const mqlLand = Boolean(
      window.matchMedia && window.matchMedia('(orientation: landscape)').matches
    );
    if (mqlLand && w >= h) return true;
    const scrType =
      window.screen && window.screen.orientation && window.screen.orientation.type;
    if (typeof scrType === 'string' && scrType.startsWith('landscape') && w >= h) return true;
    return false;
  }

  function isMobileLandscape() {
    if (!isLandscapeOrientation()) return false;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (h <= 540 && w <= 1024) return true;
    const isCoarse = Boolean(
      window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
    );
    return isCoarse && h <= 640 && w <= 1280;
  }

  function isMobileViewport() {
    return window.innerWidth <= 768 || isMobileLandscape();
  }

  // Safe haptic vibration helper for mobile game feel (never throws on unsupported browsers)
  function triggerHaptic(pattern) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore browsers/devices without Vibration API support
    }
  }

  PB.utils = Object.assign(existingUtils, {
    randRange,
    getInvertedGuestVector,
    isLandscapeOrientation,
    isMobileLandscape,
    isMobileViewport,
    triggerHaptic,
  });

  // =========================================================================
  // PERSPECTIVE & 180° ONLINE CAMERA MIRRORING FACTORY
  // =========================================================================
  PB.createPerspective = function createPerspective({ state, C }) {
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
      return isMirroredView() ? C.LOGICAL_W - x : x;
    }

    function viewY(y) {
      return isMirroredView() ? C.LOGICAL_H - y : y;
    }

    function getPerspective() {
      const mirrored = isMirroredView();
      return {
        mirrored,
        localChar: mirrored ? state.ai : state.player,
        oppChar: mirrored ? state.player : state.ai,
        incomingPhase: mirrored ? 'to_opponent' : 'to_player',
      };
    }

    return {
      isDuelLike,
      isOnlineHost,
      isOnlineGuest,
      isMirroredView,
      viewX,
      viewY,
      getInvertedGuestVector,
      getPerspective,
      randRange,
    };
  };
})();
