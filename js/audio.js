(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // PROCEDURAL WEB AUDIO ENGINE (Zero external audio assets!)
  // =========================================================================
  class SoundFX {
    constructor(skills, trollConfig = {}) {
      this.ctx = null;
      this.enabled = true;
      this.skills = skills || {};
      this.enTrollLines = trollConfig.enTrollLines || (PB.CONSTANTS && PB.CONSTANTS.EN_TROLL_LINES) || {};
      this.viTrollLines = trollConfig.viTrollLines || (PB.CONSTANTS && PB.CONSTANTS.TROLL_LINES) || {};
      this.speechUnlocked = false;
      this.viVoice = null;
      this.enVoice = null;
      this._viToCategory = this._buildViToCategoryMap();
      this._initVoices();
    }

    _buildViToCategoryMap() {
      const map = Object.create(null);
      const vi = this.viTrollLines;
      if (!vi) return map;
      const skillIds = ['drive', 'dink', 'spin', 'smash', 'lob', 'slice'];
      for (const id of skillIds) {
        for (const line of (vi.playerSkill && vi.playerSkill[id]) || []) map[line] = id;
        for (const line of (vi.aiSkill && vi.aiSkill[id]) || []) map[line] = id;
      }
      for (const line of vi.playerCounter || []) map[line] = 'counter';
      for (const line of vi.aiCounter || []) map[line] = 'counter';
      for (const line of vi.playerWinPoint || []) map[line] = 'winPoint';
      for (const line of vi.aiTaunt || []) map[line] = 'aiTaunt';
      return map;
    }

    _pickVoices() {
      if (!('speechSynthesis' in window)) return;
      try {
        const voices = window.speechSynthesis.getVoices() || [];
        // Tier 1: Strictly match a real Vietnamese voice (voice.lang.includes('vi'))
        const viVoices = voices.filter((v) => v && v.lang && v.lang.toLowerCase().includes('vi'));
        this.viVoice =
          viVoices.find((v) => /HoaiMy|NamMinh|Google|Natural|Online/i.test(v.name || '')) ||
          viVoices[0] ||
          null;

        // Tier 2: Crisp English voice for fallback when no vi-VN voice exists
        const enVoices = voices.filter((v) => v && v.lang && v.lang.toLowerCase().startsWith('en'));
        this.enVoice =
          enVoices.find((v) => /en-US/i.test(v.lang) && /Google|Natural|Aria|Guy|Zira|David/i.test(v.name || '')) ||
          enVoices.find((v) => /en-US/i.test(v.lang)) ||
          enVoices[0] ||
          null;
      } catch {
        this.viVoice = null;
        this.enVoice = null;
      }
    }

    _initVoices() {
      if (!('speechSynthesis' in window)) return;
      this._pickVoices();
      try {
        window.speechSynthesis.onvoiceschanged = () => this._pickVoices();
        if (typeof window.speechSynthesis.addEventListener === 'function') {
          window.speechSynthesis.addEventListener('voiceschanged', () => this._pickVoices());
        }
      } catch {
        // ignore
      }
    }

    _resolveEnglishFallback(viText, isAI, category) {
      const cat = category || this._viToCategory[viText] || (isAI ? 'aiTaunt' : 'drive');
      const pool = this.enTrollLines[cat] || (isAI ? ['Noob!', 'Try harder!'] : ['Take that!', 'Nice try!']);
      return pool[Math.floor(Math.random() * pool.length)];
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
      // Unlock Web Speech API on iOS/Android during the user's Start/tap gesture
      if (
        !this.speechUnlocked &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        try {
          this._pickVoices();
          const unlock = new SpeechSynthesisUtterance('');
          unlock.lang = this.viVoice ? 'vi-VN' : 'en-US';
          unlock.volume = 0;
          window.speechSynthesis.speak(unlock);
          this.speechUnlocked = true;
        } catch {
          // ignore browser speech restrictions
        }
      }
      return this.ctx;
    }

    stopSpeech() {
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    }

    speakTroll(text, isAI = false, category = null) {
      if (!this.enabled || !text) return;
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
      try {
        // Always refresh voice list if viVoice hasn't been found yet (handles async voice loading)
        if (!this.viVoice) this._pickVoices();

        window.speechSynthesis.cancel();

        let utterance;
        if (this.viVoice) {
          // Tier 1: Authentic Vietnamese voice found -> speak Vietnamese troll line directly!
          utterance = new SpeechSynthesisUtterance(String(text));
          utterance.voice = this.viVoice;
          utterance.lang = 'vi-VN';
        } else {
          // Tier 2: NO Vietnamese voice installed -> NEVER mangle Vietnamese with an English voice!
          // Automatically speak the matching funny English troll line instead.
          const enLine = this._resolveEnglishFallback(String(text), isAI, category);
          utterance = new SpeechSynthesisUtterance(enLine);
          if (this.enVoice) utterance.voice = this.enVoice;
          utterance.lang = 'en-US';
        }

        utterance.rate = 1.25;
        utterance.pitch = isAI ? 0.85 : 1.15;
        utterance.volume = 0.85;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore speech synthesis restrictions
      }
    }

    playPaddleHit(isSweetSpot, combo, skillId = 'drive', isAI = false, megaSmash = false, misfire = false) {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const skill = this.skills[skillId] || this.skills.drive || { soundPitch: 460 };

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

  PB.SoundFX = SoundFX;
})();
