(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // PROCEDURAL WEB AUDIO ENGINE (Zero external audio assets!)
  // =========================================================================
  class SoundFX {
    constructor(skills) {
      this.ctx = null;
      this.enabled = true;
      this.skills = skills || {};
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
      return this.ctx;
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
