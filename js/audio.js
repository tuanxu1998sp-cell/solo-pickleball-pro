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
      if (this.ctx && this.ctx.state === 'running') return this.ctx;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    // Procedural Web Audio API Comedy Troll SFX (Boing, Duck Quack, Frying Pan, Slide Whistle, Sad Trombone!)
    playTrollSound(category = 'drive') {
      const c = this.ensureContext();
      if (!c) return;
      const now = c.currentTime;

      if (category === 'dink') {
        // Bouncy cartoon BOING!
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(175, now);
        osc.frequency.exponentialRampToValueAtTime(510, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
        osc.frequency.exponentialRampToValueAtTime(430, now + 0.24);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      } else if (category === 'smash') {
        // Metallic Frying Pan BONK ("Ăn chảo nè!")
        [310, 585, 920, 1290].forEach((freq, idx) => {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = idx === 0 ? 'triangle' : 'square';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.22);
          gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.055, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(now);
          osc.stop(now + 0.24);
        });
      } else if (category === 'lob') {
        // Cartoon Slide Whistle UP ("Bay lên nóc nhà!")
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.24);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.27);
      } else if (category === 'spin') {
        // Dizzy Cartoon Warble ("Chóng mặt chưa?")
        const osc = c.createOscillator();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        const gain = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.linearRampToValueAtTime(760, now + 0.2);
        lfo.frequency.setValueAtTime(28, now);
        lfoGain.gain.setValueAtTime(95, now);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.23);
        lfo.stop(now + 0.23);
      } else if (category === 'slice') {
        // Crisp Razor Shing ("Cắt ngọt như dao lam!")
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1650, now);
        osc.frequency.exponentialRampToValueAtTime(2850, now + 0.09);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (category === 'drive' || category === 'quack') {
        // Playful Duck Quack ("Quạc!")
        const osc = c.createOscillator();
        const filter = c.createBiquadFilter();
        const gain = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(185, now + 0.13);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, now);
        filter.frequency.exponentialRampToValueAtTime(1550, now + 0.05);
        filter.frequency.exponentialRampToValueAtTime(680, now + 0.13);
        filter.Q.value = 4.2;
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (category === 'counter') {
        // Punchy Victory Counter Ding-Ding!
        [880, 1175, 1568].forEach((freq, i) => {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = 'triangle';
          const t = now + i * 0.04;
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.15, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t);
          osc.stop(t + 0.13);
        });
      } else if (category === 'aiTaunt') {
        // Classic Comedy Sad Trombone ("Wah - Wah - Wah - Waaah!")
        const notes = [311.13, 293.66, 277.18, 261.63];
        notes.forEach((freq, i) => {
          const osc = c.createOscillator();
          const filter = c.createBiquadFilter();
          const gain = c.createGain();
          const t = now + i * 0.13;
          const dur = i === 3 ? 0.34 : 0.12;
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t);
          if (i === 3) {
            osc.frequency.linearRampToValueAtTime(freq * 0.94, t + dur);
          }
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(920, t);
          gain.gain.setValueAtTime(0.14, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(c.destination);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        });
      } else if (category === 'winPoint') {
        // Upbeat Victory Pop Arpeggio ("Đỉnh nóc kịch trần!")
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = 'triangle';
          const t = now + i * 0.055;
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.15, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t);
          osc.stop(t + 0.15);
        });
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
      const freq = bounceNum === 1 ? 320 : 170;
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
