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

  // Responsive mobile viewport helpers (Portrait-first; mobile Landscape removed)
  function isLandscapeOrientation() {
    return false;
  }

  function isMobileLandscape() {
    return false;
  }

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  // Unified safe localStorage JSON helpers (zero duplicated try/catch boilerplate)
  const PREFS_KEY = 'solo_pickleball_prefs_v1';
  const CAREER_KEY = 'solo_pickleball_career_v1';
  const VALID_WIN_SCORES = [7, 11, 15];

  function readStoredJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStoredJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore private browsing / quota errors
    }
  }

  let _cachedPrefs = null;
  function loadPrefs() {
    if (_cachedPrefs) return { ..._cachedPrefs };
    const saved = readStoredJson(PREFS_KEY, {});
    const winScore = VALID_WIN_SCORES.includes(Number(saved.winScore)) ? Number(saved.winScore) : 11;
    const difficulty =
      saved.difficulty === 'easy' || saved.difficulty === 'medium' || saved.difficulty === 'hard'
        ? saved.difficulty
        : 'medium';
    const courtTheme =
      saved.courtTheme === 'pro_blue' || saved.courtTheme === 'clay' || saved.courtTheme === 'night'
        ? saved.courtTheme
        : 'pro_blue';
    _cachedPrefs = {
      winScore,
      difficulty,
      courtTheme,
      hapticEnabled: saved.hapticEnabled !== false,
      autoGestureDash: saved.autoGestureDash !== false,
      soundEnabled: saved.soundEnabled !== false,
      autoChase: typeof saved.autoChase === 'boolean' ? saved.autoChase : null,
      showMovementGuide: saved.showMovementGuide !== false,
    };
    return { ..._cachedPrefs };
  }

  function savePrefs(patch) {
    const next = { ...loadPrefs(), ...patch };
    if (!VALID_WIN_SCORES.includes(Number(next.winScore))) next.winScore = 11;
    _cachedPrefs = next;
    writeStoredJson(PREFS_KEY, next);
    return { ...next };
  }

  function loadCareerStats() {
    const s = readStoredJson(CAREER_KEY, {});
    return {
      wins: Math.max(0, Number(s.wins) || 0),
      losses: Math.max(0, Number(s.losses) || 0),
      streak: Math.max(0, Number(s.streak) || 0),
      bestStreak: Math.max(0, Number(s.bestStreak) || 0),
    };
  }

  function recordCareerResult(won) {
    const cur = loadCareerStats();
    if (won) {
      cur.wins += 1;
      cur.streak += 1;
      if (cur.streak > cur.bestStreak) cur.bestStreak = cur.streak;
    } else {
      cur.losses += 1;
      cur.streak = 0;
    }
    writeStoredJson(CAREER_KEY, cur);
    return cur;
  }

  function resetCareerStats() {
    const empty = { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
    writeStoredJson(CAREER_KEY, empty);
    return empty;
  }

  // Safe haptic vibration helper for mobile game feel (auto-respects user hapticEnabled preference)
  function triggerHaptic(pattern) {
    if (!loadPrefs().hapticEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore browsers/devices without Vibration API support
    }
  }

  // Zero-GC ball trail recorder (recycles evicted point object once cap is reached -> 0 allocs/frame!)
  function pushBallTrailPoint(trail, b, maxLen) {
    if (trail.length >= maxLen) {
      const reused = trail.shift();
      reused.x = b.x;
      reused.y = b.y;
      reused.z = b.z;
      reused.type = b.shotType;
      reused.phase = b.phase;
      trail.push(reused);
    } else {
      trail.push({ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase });
    }
  }

  PB.utils = Object.assign(existingUtils, {
    randRange,
    getInvertedGuestVector,
    pushBallTrailPoint,
    isLandscapeOrientation,
    isMobileLandscape,
    isMobileViewport,
    readStoredJson,
    writeStoredJson,
    loadPrefs,
    savePrefs,
    loadCareerStats,
    recordCareerResult,
    resetCareerStats,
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
