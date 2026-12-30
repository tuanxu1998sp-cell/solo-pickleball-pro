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

  // Responsive mobile viewport helpers (1-to-1 parity with style.css @media queries)
  function isMobileLandscape() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= h) return false;
    if (h <= 540 && w <= 1024) return true;
    const isCoarse = Boolean(
      window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches
    );
    return isCoarse && h <= 620 && w <= 1180;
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
