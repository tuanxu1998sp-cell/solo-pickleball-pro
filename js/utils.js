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

  PB.utils = Object.assign(existingUtils, {
    randRange,
    getInvertedGuestVector,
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
