(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // PROCEDURAL WEB AUDIO ENGINE (Zero external audio assets!)
  // Master limiter/compressor anti-clipping + iOS/Android first-touch unlock
  // + Dynamic power-scaled paddle timbre (Dink / Drive / Topspin / Sweet / Smash)
  // =========================================================================
  class SoundFX {
    constructor(skills) {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.outputNode = null;
      this.enabled = true;
      this.skills = skills || {};
      this.unlocked = false;
      this.whooshBuffer = null;
      this.snapBuffer = null;
      this.lastPaddleAt = -1;
      this.lastBounceAt = -1;
      this.installAutoUnlock();
    }

    initOutputChain(c) {
      if (this.outputNode && this.ctx === c) return this.outputNode;
      const master = c.createGain();
      master.gain.setValueAtTime(0.86, c.currentTime);

      if (typeof c.createDynamicsCompressor === 'function') {
        const comp = c.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-10, c.currentTime);
        comp.knee.setValueAtTime(12, c.currentTime);
        comp.ratio.setValueAtTime(8, c.currentTime);
        comp.attack.setValueAtTime(0.003, c.currentTime);
        comp.release.setValueAtTime(0.11, c.currentTime);
        master.connect(comp);
        comp.connect(c.destination);
        this.compressor = comp;
      } else {
        master.connect(c.destination);
        this.compressor = null;
      }

      this.masterGain = master;
      this.outputNode = master;
      if (!this.enabled) {
        master.gain.setValueAtTime(0, c.currentTime);
      }
      return master;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.ctx && this.masterGain) {
        try {
          const now = this.ctx.currentTime;
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(this.enabled ? 0.86 : 0, now);
        } catch {
          // ignore audio context state errors
        }
      }
    }

    getNoiseBuffer(c, kind) {
      if (kind === 'snap') {
        if (this.snapBuffer && this.snapBuffer.sampleRate === c.sampleRate) return this.snapBuffer;
        const len = Math.max(64, Math.floor(c.sampleRate * 0.04));
        const buf = c.createBuffer(1, len, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = 1 - i / len;
          data[i] = (Math.random() * 2 - 1) * env * env;
        }
        this.snapBuffer = buf;
        return buf;
      }

      if (this.whooshBuffer && this.whooshBuffer.sampleRate === c.sampleRate) {
        return this.whooshBuffer;
      }
      const len = Math.max(128, Math.floor(c.sampleRate * 0.08));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      this.whooshBuffer = buf;
      return buf;
    }

    installAutoUnlock() {
      if (typeof window === 'undefined') return;
      const events = ['touchstart', 'pointerdown', 'keydown'];
      const onFirstGesture = () => {
        if (!this.enabled) return;
        const c = this.ensureContext();
        if (!c) return;
        // 1-sample silent buffer unlock required by iOS Safari / WebViews
        if (!this.unlocked) {
          try {
            const silent = c.createBuffer(1, 1, c.sampleRate || 22050);
            const src = c.createBufferSource();
            src.buffer = silent;
            src.connect(this.outputNode || c.destination);
            src.start(0);
          } catch {
            // ignore unlock buffer errors
          }
        }
        if (c.state === 'running') {
          this.unlocked = true;
          for (const ev of events) {
            window.removeEventListener(ev, onFirstGesture, true);
          }
        }
      };
      for (const ev of events) {
        window.addEventListener(ev, onFirstGesture, { capture: true, passive: true });
      }
    }

    ensureContext() {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          this.ctx = new AudioCtx();
          this.initOutputChain(this.ctx);
        } else if (!this.outputNode) {
          this.initOutputChain(this.ctx);
        }
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
          this.ctx.resume().catch(() => {});
        }
        if (this.ctx.state === 'running') {
          this.unlocked = true;
        }
        return this.ctx;
      } catch {
        return null;
      }
    }

    // Procedural Web Audio API Comedy Troll SFX (Boing, Duck Quack, Frying Pan, Slide Whistle, Sad Trombone!)
    playTrollSound(category = 'drive') {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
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
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(gain);
        gain.connect(out);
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
          gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.048, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
          osc.connect(gain);
          gain.connect(out);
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
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(gain);
        gain.connect(out);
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
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(out);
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
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(out);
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
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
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
          gain.gain.setValueAtTime(0.14, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          osc.connect(gain);
          gain.connect(out);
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
          gain.gain.setValueAtTime(0.13, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(out);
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
          gain.gain.setValueAtTime(0.14, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(gain);
          gain.connect(out);
          osc.start(t);
          osc.stop(t + 0.15);
        });
      }
    }

    // Dynamic Pickleball Paddle Impact SFX:
    // - Dink / soft (<28%): warm, soft, deeper hollow pop
    // - Drive / Slice / Lob: smooth power-scaled pitch & volume
    // - Topspin / Sweet Spot: crisp, tight carbon-paddle "crack"
    // - Smash / Mega Smash: heavy sub-thump + warm punchy body + resonant snap
    playPaddleHit(
      isSweetSpot,
      combo,
      skillId = 'drive',
      isAI = false,
      megaSmash = false,
      misfire = false,
      power = null
    ) {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;

      // Rapid-fire anti-clip attenuation when rapid net volleys fire back-to-back
      const dtSinceLast = now - this.lastPaddleAt;
      const rapidDamp = dtSinceLast >= 0 && dtSinceLast < 0.055 ? 0.72 : 1.0;
      this.lastPaddleAt = now;

      const skill = this.skills[skillId] || this.skills.drive || { soundPitch: 460 };
      const inferredPower =
        megaSmash
          ? 0.96
          : skillId === 'smash'
            ? isSweetSpot
              ? 0.86
              : 0.74
            : skillId === 'dink'
              ? 0.28
              : isSweetSpot
                ? 0.78
                : 0.52;
      const p = Math.max(0, Math.min(1, typeof power === 'number' && Number.isFinite(power) ? power : inferredPower));
      const aiPitch = isAI ? 0.91 : 1.0;
      const volScale = (isAI ? 0.85 : 1.0) * rapidDamp;
      const comboLift = Math.min((combo || 0) * 7, 92);

      // 1. Misfire: dull hollow off-center clunk
      if (misfire) {
        const osc = c.createOscillator();
        const filter = c.createBiquadFilter();
        const gain = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180 * aiPitch, now);
        osc.frequency.exponentialRampToValueAtTime(76, now + 0.095);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, now);
        gain.gain.setValueAtTime(0.2 * volScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.11);
        return;
      }

      const isSmash = skillId === 'smash' || megaSmash;
      const isDinkOrSoft = skillId === 'dink' || (!isSmash && !isSweetSpot && p < 0.28);
      const isCrispSpinOrSweet = !isSmash && !isDinkOrSoft && (skillId === 'spin' || isSweetSpot);

      // 2. Dink / Soft Touch: warm, muted, lower-pitched hollow pop
      if (isDinkOrSoft) {
        const bodyFreq = (255 + p * 85 + comboLift * 0.25) * aiPitch;
        const bodyOsc = c.createOscillator();
        const bodyFilter = c.createBiquadFilter();
        const bodyGain = c.createGain();
        bodyOsc.type = 'sine';
        bodyOsc.frequency.setValueAtTime(bodyFreq, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(145, now + 0.068);
        bodyFilter.type = 'lowpass';
        bodyFilter.frequency.setValueAtTime(920, now);
        bodyGain.gain.setValueAtTime((0.15 + p * 0.07) * volScale, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        bodyOsc.connect(bodyFilter);
        bodyFilter.connect(bodyGain);
        bodyGain.connect(out);
        bodyOsc.start(now);
        bodyOsc.stop(now + 0.082);

        const tapOsc = c.createOscillator();
        const tapGain = c.createGain();
        tapOsc.type = 'sine';
        tapOsc.frequency.setValueAtTime((640 + p * 180) * aiPitch, now);
        tapOsc.frequency.exponentialRampToValueAtTime(290, now + 0.024);
        tapGain.gain.setValueAtTime((0.065 + p * 0.035) * volScale, now);
        tapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
        tapOsc.connect(tapGain);
        tapGain.connect(out);
        tapOsc.start(now);
        tapOsc.stop(now + 0.032);
        return;
      }

      // 3. Smash & Mega Smash: deep sub-thump + warm punchy body + resonant impact crack
      if (isSmash) {
        const heavy = megaSmash || (isSweetSpot && p >= 0.72);
        const bodyDur = megaSmash ? 0.145 : heavy ? 0.125 : 0.105;

        // Sub-bass punch (physical weight without muddiness)
        const subOsc = c.createOscillator();
        const subGain = c.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime((megaSmash ? 182 : heavy ? 168 : 154) * aiPitch, now);
        subOsc.frequency.exponentialRampToValueAtTime(48, now + bodyDur);
        subGain.gain.setValueAtTime((megaSmash ? 0.34 : heavy ? 0.28 : 0.22) * volScale, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + bodyDur + 0.015);
        subOsc.connect(subGain);
        subGain.connect(out);
        subOsc.start(now);
        subOsc.stop(now + bodyDur + 0.022);

        // Filtered punchy polymer core
        const coreOsc = c.createOscillator();
        const coreFilter = c.createBiquadFilter();
        const coreGain = c.createGain();
        coreOsc.type = 'sawtooth';
        const coreStart = (540 + p * 165 + (megaSmash ? 120 : isSweetSpot ? 65 : 0) + comboLift) * aiPitch;
        coreOsc.frequency.setValueAtTime(coreStart, now);
        coreOsc.frequency.exponentialRampToValueAtTime(128, now + bodyDur);
        coreFilter.type = 'lowpass';
        coreFilter.frequency.setValueAtTime(megaSmash ? 2600 : 2100, now);
        coreFilter.frequency.exponentialRampToValueAtTime(620, now + bodyDur);
        coreGain.gain.setValueAtTime((megaSmash ? 0.28 : heavy ? 0.24 : 0.2) * volScale, now);
        coreGain.gain.exponentialRampToValueAtTime(0.001, now + bodyDur + 0.01);
        coreOsc.connect(coreFilter);
        coreFilter.connect(coreGain);
        coreGain.connect(out);
        coreOsc.start(now);
        coreOsc.stop(now + bodyDur + 0.018);

        // Crisp high crack
        const crackOsc = c.createOscillator();
        const crackGain = c.createGain();
        crackOsc.type = 'sine';
        crackOsc.frequency.setValueAtTime((megaSmash ? 2120 : heavy ? 1920 : 1680) * aiPitch, now);
        crackOsc.frequency.exponentialRampToValueAtTime(460, now + 0.04);
        crackGain.gain.setValueAtTime((megaSmash ? 0.24 : heavy ? 0.2 : 0.16) * volScale, now);
        crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        crackOsc.connect(crackGain);
        crackGain.connect(out);
        crackOsc.start(now);
        crackOsc.stop(now + 0.05);

        // Short acoustic air-snap transient for Mega / Sweet Smash resonance
        if (heavy) {
          const snap = c.createBufferSource();
          snap.buffer = this.getNoiseBuffer(c, 'snap');
          const snapFilter = c.createBiquadFilter();
          snapFilter.type = 'bandpass';
          snapFilter.frequency.setValueAtTime(megaSmash ? 1950 : 1650, now);
          snapFilter.Q.value = 1.3;
          const snapGain = c.createGain();
          snapGain.gain.setValueAtTime((megaSmash ? 0.22 : 0.16) * volScale, now);
          snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
          snap.connect(snapFilter);
          snapFilter.connect(snapGain);
          snapGain.connect(out);
          snap.start(now);
        }
        return;
      }

      // 4. Topspin & Sweet Spot: crisp, tight, snappy carbon-paddle "CRACK!"
      if (isCrispSpinOrSweet) {
        const basePitch =
          (skill.soundPitch * (0.94 + p * 0.24) + (isSweetSpot ? 75 : 25) + comboLift) * aiPitch;
        const bodyOsc = c.createOscillator();
        const bodyGain = c.createGain();
        bodyOsc.type = 'triangle';
        bodyOsc.frequency.setValueAtTime(basePitch, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(
          skillId === 'lob' ? 520 : 165,
          now + 0.072
        );
        bodyGain.gain.setValueAtTime((0.22 + p * 0.09) * volScale, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        bodyOsc.connect(bodyGain);
        bodyGain.connect(out);
        bodyOsc.start(now);
        bodyOsc.stop(now + 0.088);

        // Tight sweet-spot / topspin harmonic ping
        const pingOsc = c.createOscillator();
        const pingGain = c.createGain();
        pingOsc.type = 'sine';
        const pingStart = (skillId === 'spin' ? 1720 : 1480) + p * 260;
        pingOsc.frequency.setValueAtTime(pingStart * aiPitch, now);
        pingOsc.frequency.exponentialRampToValueAtTime(520, now + 0.028);
        pingGain.gain.setValueAtTime((0.17 + p * 0.07) * volScale, now);
        pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
        pingOsc.connect(pingGain);
        pingGain.connect(out);
        pingOsc.start(now);
        pingOsc.stop(now + 0.036);

        // Micro polymer-brush transient
        const snap = c.createBufferSource();
        snap.buffer = this.getNoiseBuffer(c, 'snap');
        const snapFilter = c.createBiquadFilter();
        snapFilter.type = 'bandpass';
        snapFilter.frequency.setValueAtTime(skillId === 'spin' ? 2450 : 2100, now);
        snapFilter.Q.value = 1.9;
        const snapGain = c.createGain();
        snapGain.gain.setValueAtTime((0.09 + p * 0.05) * volScale, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
        snap.connect(snapFilter);
        snapFilter.connect(snapGain);
        snapGain.connect(out);
        snap.start(now);
        return;
      }

      // 5. Standard Drive / Slice / Lob (power-scaled pitch & volume)
      const basePitch = (skill.soundPitch * (0.86 + p * 0.28) + comboLift) * aiPitch;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = skillId === 'slice' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(basePitch, now);
      osc.frequency.exponentialRampToValueAtTime(
        skillId === 'lob' ? 500 + p * 70 : skillId === 'slice' ? 190 : 140,
        now + 0.082
      );
      gain.gain.setValueAtTime((0.17 + p * 0.11) * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.096);

      const clickOsc = c.createOscillator();
      const clickGain = c.createGain();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime((860 + p * 380) * aiPitch, now);
      clickOsc.frequency.exponentialRampToValueAtTime(380, now + 0.03);
      clickGain.gain.setValueAtTime((0.09 + p * 0.08) * volScale, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);
      clickOsc.connect(clickGain);
      clickGain.connect(out);
      clickOsc.start(now);
      clickOsc.stop(now + 0.038);
    }

    playCounterChime() {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      [660, 880].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    }

    playNetSound(isFault) {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = isFault ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(isFault ? 130 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(isFault ? 60 : 210, now + 0.12);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playWallBounce() {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      const dtSinceLast = now - this.lastBounceAt;
      const damp = dtSinceLast >= 0 && dtSinceLast < 0.05 ? 0.7 : 1.0;
      this.lastBounceAt = now;

      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
      gain.gain.setValueAtTime(0.21 * damp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playCourtBounce(bounceNum) {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      const dtSinceLast = now - this.lastBounceAt;
      if (dtSinceLast >= 0 && dtSinceLast < 0.025) return;
      const damp = dtSinceLast >= 0 && dtSinceLast < 0.06 ? 0.72 : 1.0;
      this.lastBounceAt = now;

      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      const freq = bounceNum === 1 ? 320 : 170;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
      gain.gain.setValueAtTime(0.155 * damp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playSwingWhoosh(skillId = 'drive') {
      const c = this.ensureContext();
      if (!c) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      const noise = c.createBufferSource();
      noise.buffer = this.getNoiseBuffer(c, 'whoosh');

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(skillId === 'smash' ? 960 : skillId === 'dink' ? 520 : 680, now);
      filter.frequency.exponentialRampToValueAtTime(
        skillId === 'smash' ? 2200 : skillId === 'dink' ? 980 : 1520,
        now + 0.075
      );
      filter.Q.value = 1.6;

      const gain = c.createGain();
      gain.gain.setValueAtTime(skillId === 'smash' ? 0.17 : skillId === 'dink' ? 0.07 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);
    }

    // Shared lightweight multi-note synth scheduler (zero duplication across stings & chimes)
    playNotes(notes, { step = 0.09, dur = 0.13, gain = 0.15, type = 'triangle' } = {}) {
      const c = this.ensureContext();
      if (!c || !Array.isArray(notes) || notes.length === 0) return;
      const out = this.outputNode || c.destination;
      const now = c.currentTime;
      for (let idx = 0; idx < notes.length; idx++) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type;
        const t = now + idx * step;
        osc.frequency.setValueAtTime(notes[idx], t);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + dur + 0.015);
      }
    }

    playPointSound(playerWon) {
      this.playNotes(playerWon ? [440, 587, 740] : [310, 235, 175], {
        step: 0.095,
        dur: 0.13,
        gain: 0.16,
        type: 'triangle',
      });
    }

    playMatchOverSound(isWin) {
      this.playNotes(
        isWin ? [523.25, 659.25, 783.99, 1046.5] : [349.23, 311.13, 277.18, 220],
        {
          step: isWin ? 0.085 : 0.115,
          dur: isWin ? 0.22 : 0.24,
          gain: 0.17,
          type: 'triangle',
        }
      );
    }

    playMatchPointSting(isDeuce = false) {
      this.playNotes(isDeuce ? [523.25, 659.25, 587.33] : [493.88, 739.99], {
        step: 0.085,
        dur: 0.19,
        gain: 0.14,
        type: 'triangle',
      });
    }

    playTargetHit() {
      this.playNotes([783.99, 1046.5, 1318.5], {
        step: 0.045,
        dur: 0.11,
        gain: 0.14,
        type: 'sine',
      });
    }
  }

  PB.SoundFX = SoundFX;
})();
