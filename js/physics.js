(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // PHYSICS, MOVEMENT, BALL SIMULATION & EFFECTS FACTORY (Zero DOM dependencies)
  // Deduplicates updatePlayer & updateOnlineGuestOnHost -> updateControlledAthlete
  // =========================================================================
  PB.createPhysics = function createPhysics({
    state,
    C,
    utils,
    perspective,
    rules,
    sfx,
    vfx,
    callbacks,
  }) {
    const {
      LOGICAL_W,
      LOGICAL_H,
      CENTER_X,
      COURT_LEFT,
      COURT_RIGHT,
      COURT_TOP,
      COURT_BOTTOM,
      NET_Y,
      TOP_NVZ_Y,
      BOT_NVZ_Y,
      WALL_BOTTOM,
      WALL_COURT_LEFT,
      WALL_COURT_RIGHT,
      WALL_NVZ_Y,
      WALL_READY_Y,
      GRAVITY,
      BALL_RADIUS,
      GROUND_RESTITUTION,
      GROUND_FRICTION,
      AIR_DRAG,
      MAX_ALLOWED_BOUNCES,
      NET_FAULT_Z,
      NET_CORD_Z,
      MAX_STAMINA,
      STAMINA_REGEN_IDLE,
      STAMINA_DRAIN_RUN,
      STAMINA_REGEN_DELAY,
      PLAYER_BASE_SPEED,
      DASH_STAMINA_COST,
      DASH_MIN_STAMINA,
      DASH_DURATION,
      DASH_COOLDOWN,
      DASH_SPEED_MULT,
      MAX_TRAIL_POINTS,
      SKILLS,
    } = C;

    const { isDuelLike, isOnlineHost } = perspective;
    const {
      getSpeedMultForStamina,
      clampAthletePosition,
      isBallInSwingReach,
      resolveSwingSide,
      isLandingOutOfBounds,
    } = rules;
    const { pushParticle, spawnRipple, spawnParticles, spawnBounceSkillFX, spawnDashFX } = vfx;

    function predictBallLanding(b) {
      if (b.z <= 2 && Math.abs(b.vz) < 20) return null;

      // Step-simulation matching updateBall's exact AIR_DRAG, GRAVITY & curveAccelX decay (without mutating b)
      let x = b.x;
      let y = b.y;
      let z = b.z;
      let vx = b.vx;
      let vy = b.vy;
      let vz = b.vz;
      let curve = b.curveAccelX || 0;

      const speedScale = C.MATCH_SPEED_SCALE || 0.85;
      const stepDt = (1 / 60) * speedScale;
      const maxSteps = 240; // up to ~3.4s sim flight, exact 1-to-1 integration with updateBall(simDt)
      const dragFactor = Math.pow(AIR_DRAG, speedScale);
      const curveDecay = Math.pow(0.97, speedScale);

      let t = 0;
      for (let i = 0; i < maxSteps; i++) {
        const prevX = x;
        const prevY = y;
        const prevZ = z;

        if (curve !== 0) {
          vx += curve * stepDt;
          curve *= curveDecay;
        }
        vx *= dragFactor;
        vy *= dragFactor;
        vz -= GRAVITY * stepDt;

        x += vx * stepDt;
        y += vy * stepDt;
        z += vz * stepDt;
        t += stepDt;

        if (z <= 0) {
          const span = prevZ - z;
          const frac = span > 1e-6 ? Math.max(0, Math.min(1, prevZ / span)) : 1;
          const landT = t - stepDt * (1 - frac);
          if (landT <= 0.02 || landT > 3.5) return null;
          return {
            x: prevX + (x - prevX) * frac,
            y: prevY + (y - prevY) * frac,
            t: landT,
          };
        }
      }
      return null;
    }

    function getOptimalInterceptSpot(char, isTopSide = false) {
      const b = state.ball;
      const landing = predictBallLanding(b);
      const isDuel = isDuelLike();
      let tx = landing ? landing.x : b.x;
      let ty = landing ? landing.y + (isTopSide ? -24 : 24) : b.y + (isTopSide ? -24 : 24);

      if (isDuel) {
        const mustBounce = state.proRules && state.rallyShots < 2 && b.bounces === 0;
        const avoidKitchen = state.proRules && b.bounces === 0;
        if (isTopSide) {
          const maxY = avoidKitchen ? TOP_NVZ_Y - 18 : NET_Y - 46;
          if (mustBounce) ty = Math.min(ty, TOP_NVZ_Y - 36);
          ty = Math.max(32, Math.min(maxY, ty));
        } else {
          const minY = avoidKitchen ? BOT_NVZ_Y + 18 : NET_Y + 46;
          if (mustBounce) ty = Math.max(ty, BOT_NVZ_Y + 36);
          ty = Math.max(minY, Math.min(LOGICAL_H - 34, ty));
        }
        tx = Math.max(COURT_LEFT - 18, Math.min(COURT_RIGHT + 18, tx));
      } else {
        ty = Math.max(WALL_NVZ_Y + 18, Math.min(LOGICAL_H - 34, ty));
        tx = Math.max(WALL_COURT_LEFT - 18, Math.min(WALL_COURT_RIGHT + 18, tx));
      }
      return { x: tx, y: ty, landing };
    }

    function triggerCharDash(char, rawDx = 0, rawDy = 0, isTopSide = false) {
      if (!char || (state.mode !== 'playing' && state.mode !== 'serve_ready')) return false;
      if ((char.dashCooldown || 0) > 0 || (char.dashTimer || 0) > 0) return false;
      if (char.stamina < DASH_MIN_STAMINA) {
        if (!isTopSide) {
          callbacks.spawnPopup(char.x, char.y - 46, 'HẾT THỂ LỰC LƯỚT!', '#fbbf24', 0.88, {
            localOnly: true,
          });
        }
        return false;
      }

      let dx = rawDx;
      let dy = rawDy;
      if (Math.hypot(dx, dy) < 0.15) {
        if (state.mode === 'playing') {
          const spot = getOptimalInterceptSpot(char, isTopSide);
          const vx = spot.x - char.x;
          const vy = spot.y - char.y;
          const dist = Math.hypot(vx, vy);
          if (dist > 10) {
            dx = vx / dist;
            dy = vy / dist;
          }
        }
        if (Math.hypot(dx, dy) < 0.15) {
          dx = char.handSide || 1;
          dy = 0;
        }
      }

      const len = Math.hypot(dx, dy) || 1;
      char.dashDirX = dx / len;
      char.dashDirY = dy / len;
      char.dashTimer = DASH_DURATION;
      char.dashCooldown = DASH_COOLDOWN;
      char.stamina = Math.max(0, char.stamina - DASH_STAMINA_COST);
      char.regenDelay = Math.max(char.regenDelay || 0, STAMINA_REGEN_DELAY);
      char.vx = char.dashDirX * PLAYER_BASE_SPEED * DASH_SPEED_MULT;
      char.vy = char.dashDirY * PLAYER_BASE_SPEED * DASH_SPEED_MULT;

      sfx.playSwingWhoosh('dink');
      // Only queue Host's dash whoosh to Guest (Guest already plays local whoosh immediately on press!)
      if (isOnlineHost() && !isTopSide) callbacks.queueNetSfx('whoosh', ['dink']);
      spawnDashFX(char, char.dashDirX, char.dashDirY);
      if (callbacks.queueNetFx) {
        callbacks.queueNetFx({
          t: 'dash',
          top: Boolean(isTopSide),
          dx: Math.round(char.dashDirX * 100) / 100,
          dy: Math.round(char.dashDirY * 100) / 100,
        });
      }
      return true;
    }

    function applyCharacterMotion(char, moveX, moveY, isAutoChasing, isRecoveryJog, dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      if (!Number.isFinite(moveX)) moveX = 0;
      if (!Number.isFinite(moveY)) moveY = 0;
      if (char.dashCooldown > 0) char.dashCooldown = Math.max(0, char.dashCooldown - dt);

      const speedMult = getSpeedMultForStamina(char.stamina);
      const maxSpeed =
        PLAYER_BASE_SPEED * speedMult * (isRecoveryJog ? 0.58 : isAutoChasing ? 0.94 : 1.0);

      if (char.dashTimer > 0) {
        char.dashTimer = Math.max(0, char.dashTimer - dt);
        const dashSpd = PLAYER_BASE_SPEED * Math.max(0.78, speedMult) * DASH_SPEED_MULT;
        char.vx = char.dashDirX * dashSpd;
        char.vy = char.dashDirY * dashSpd;
      } else if (moveX !== 0 || moveY !== 0) {
        const len = Math.hypot(moveX, moveY);
        if (len > 1e-6) {
          const clampLen = Math.min(1, len);
          const targetVx = (moveX / len) * maxSpeed * clampLen;
          const targetVy = (moveY / len) * maxSpeed * clampLen;

          // Framerate-independent exponential velocity damping: silky 360° analog curves + snappy reversals
          const reverseDot = char.vx * targetVx + char.vy * targetVy;
          const dampRate = reverseDot < -400 ? 28 : 20;
          const alpha = 1 - Math.exp(-dampRate * dt);
          char.vx += (targetVx - char.vx) * alpha;
          char.vy += (targetVy - char.vy) * alpha;
        }
      } else {
        const curSpd = Math.hypot(char.vx, char.vy);
        if (curSpd > 0) {
          const stopAlpha = Math.exp(-22 * dt);
          char.vx *= stopAlpha;
          char.vy *= stopAlpha;
          if (curSpd * stopAlpha < 10) {
            char.vx = 0;
            char.vy = 0;
          }
        }
      }

      char.x += char.vx * dt;
      char.y += char.vy * dt;
    }

    // Unified human-controlled athlete update (replaces updatePlayer + updateOnlineGuestOnHost)
    function updateControlledAthlete(char, input, opts, dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);
      const { isTopSide = false, fallbackSkill = 'drive', onBufferedSwing = null } = opts || {};
      const prevX = char.x;
      const prevY = char.y;

      let moveX = input.dx || 0;
      let moveY = input.dy || 0;
      const expectedPhase = isTopSide ? 'to_opponent' : 'to_player';

      // Smart Stamina-Aware Auto-Chase when enabled and user isn't manually overriding or holding D-Pad
      let isAutoChasing = false;
      let isRecoveryJog = false;
      if (moveX === 0 && moveY === 0 && !input.manualHold && input.autoChase && state.mode === 'playing') {
        const b = state.ball;
        let chaseX = CENTER_X;
        let chaseY = isTopSide
          ? TOP_NVZ_Y - 86
          : isDuelLike()
            ? BOT_NVZ_Y + 86
            : WALL_NVZ_Y + 186;

        if (b.phase === expectedPhase) {
          const spot = getOptimalInterceptSpot(char, isTopSide);
          const clearlyOut = isLandingOutOfBounds(spot.landing, { isTopSide, margin: 26 });

          if (!clearlyOut) {
            chaseX = spot.x;
            chaseY = spot.y;
          } else {
            isRecoveryJog = true;
          }
        } else {
          isRecoveryJog = true;
        }

        const dx = chaseX - char.x;
        const dy = chaseY - char.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 10) {
          const approachScale = Math.min(1, dist / 26);
          moveX = (dx / dist) * approachScale;
          moveY = (dy / dist) * approachScale;
          isAutoChasing = true;
        }
      }

      applyCharacterMotion(char, moveX, moveY, isAutoChasing, isRecoveryJog, dt);

      let clamped = clampAthletePosition(char.x, char.y, isTopSide);
      if (isTopSide) {
        if (state.mode === 'serve_ready' && state.server === 'ai') {
          const minServeX = state.serveSide > 0 ? CENTER_X + 20 : COURT_LEFT + 20;
          const maxServeX = state.serveSide > 0 ? COURT_RIGHT - 20 : CENTER_X - 20;
          const maxServeY = state.proRules ? COURT_TOP - 8 : COURT_TOP + 32;
          clamped = {
            x: Math.max(minServeX, Math.min(maxServeX, clamped.x)),
            y: Math.max(22, Math.min(maxServeY, clamped.y)),
          };
        }
      } else if (state.mode === 'serve_ready' && isDuelLike() && state.server === 'player') {
        const minServeX = state.serveSide > 0 ? CENTER_X + 20 : COURT_LEFT + 20;
        const maxServeX = state.serveSide > 0 ? COURT_RIGHT - 20 : CENTER_X - 20;
        const minServeY = state.proRules ? COURT_BOTTOM + 8 : COURT_BOTTOM - 32;
        clamped = {
          x: Math.max(minServeX, Math.min(maxServeX, clamped.x)),
          y: Math.max(minServeY, Math.min(LOGICAL_H - 22, clamped.y)),
        };
      }
      char.x = clamped.x;
      char.y = clamped.y;

      const actualDist = Math.hypot(char.x - prevX, char.y - prevY);
      const currentSpeed = actualDist / Math.max(dt, 0.004);
      char.walkPhase += actualDist * 0.14;

      if (char.regenDelay > 0) char.regenDelay = Math.max(0, char.regenDelay - dt);

      if (state.mode === 'playing') {
        const isRunning =
          (moveX !== 0 || moveY !== 0) && !isRecoveryJog && char.dashTimer <= 0 && currentSpeed > 80;
        if (isRunning) {
          char.stamina = Math.max(0, char.stamina - STAMINA_DRAIN_RUN * dt);
          char.regenDelay = Math.max(char.regenDelay, 0.2);
        } else if (char.regenDelay <= 0) {
          char.stamina = Math.min(MAX_STAMINA, char.stamina + STAMINA_REGEN_IDLE * dt);
        }
      }

      if (state.ball.phase === expectedPhase && char.swingTimer <= 0) {
        char.swingSide = resolveSwingSide(char, state.ball.x, isTopSide);
        char.handSide = state.ball.x >= char.x ? 1 : -1;
      }

      const targetTilt = Math.max(-0.22, Math.min(0.22, char.vx * 0.0005));
      char.tilt += (targetTilt - char.tilt) * (1 - Math.exp(-16 * dt));

      if (char.charging) {
        const rampSec = (C.POWER_ZONES && C.POWER_ZONES.CHARGE_RAMP_SEC) || 0.82;
        char.chargeAmount = Math.min(1, (char.chargeAmount || 0.06) + dt / rampSec);
      }

      if (char.lastShotTimer > 0) char.lastShotTimer = Math.max(0, char.lastShotTimer - dt);
      if (char.hitFlash > 0) char.hitFlash = Math.max(0, char.hitFlash - dt * 5.5);
      if (char.counterAuraTimer > 0) char.counterAuraTimer = Math.max(0, char.counterAuraTimer - dt);
      if (char.swingTimer > 0) char.swingTimer = Math.max(0, char.swingTimer - dt);
      if (char.swingCooldown > 0) char.swingCooldown = Math.max(0, char.swingCooldown - dt);
      if (char.swingBufferTimer > 0) {
        char.swingBufferTimer = Math.max(0, char.swingBufferTimer - dt);
        if (state.mode === 'playing' && char.swingCooldown <= 0.02 && onBufferedSwing) {
          const bufCharge =
            char.swingBufferCharge !== undefined ? char.swingBufferCharge : char.swingCharge || 0;
          onBufferedSwing(char.swingBufferSkill || fallbackSkill, bufCharge, input.bias || 0);
        }
      }
    }

    // Ring buffer (~150 ms) of authoritative ball positions on Host (recycles objects -> zero GC!)
    function recordBallHistory(nowMs = performance.now()) {
      const hist = state.online.ballHistory;
      if (!hist) return;
      const b = state.ball;
      const cutoff = nowMs - 160;
      let entry = null;
      while (hist.length >= 12 || (hist.length > 2 && hist[0].t < cutoff)) {
        entry = hist.shift();
      }
      if (entry) {
        entry.t = nowMs;
        entry.x = b.x;
        entry.y = b.y;
        entry.z = b.z;
        entry.phase = b.phase;
        entry.bounces = b.bounces;
        hist.push(entry);
      } else {
        hist.push({ t: nowMs, x: b.x, y: b.y, z: b.z, phase: b.phase, bounces: b.bounces });
      }
    }

    function sampleBallHistory(targetMs) {
      const hist = state.online.ballHistory;
      if (!hist || hist.length === 0) return null;
      if (targetMs <= hist[0].t) return hist[0];
      const last = hist[hist.length - 1];
      if (targetMs >= last.t) return last;

      for (let i = hist.length - 1; i >= 1; i--) {
        const a = hist[i - 1];
        const c = hist[i];
        if (targetMs >= a.t && targetMs <= c.t) {
          if (a.phase !== c.phase) return c;
          const span = c.t - a.t;
          const f = span > 1e-4 ? (targetMs - a.t) / span : 1;
          return {
            t: targetMs,
            x: a.x + (c.x - a.x) * f,
            y: a.y + (c.y - a.y) * f,
            z: a.z + (c.z - a.z) * f,
            phase: c.phase,
            bounces: c.bounces,
          };
        }
      }
      return last;
    }

    function updateBall(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);
      const b = state.ball;

      b.prevY = b.y;
      b.prevZ = b.z;
      if (utils && utils.pushBallTrailPoint) {
        utils.pushBallTrailPoint(b.trail, b, MAX_TRAIL_POINTS);
      } else {
        b.trail.push({ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase });
        if (b.trail.length > MAX_TRAIL_POINTS) b.trail.shift();
      }

      // Lightweight throttled in-flight ambient particles
      state.ballFxTimer += dt;
      if (state.ballFxTimer >= 0.032) {
        state.ballFxTimer = 0;
        const elevY = b.y - Math.min(b.z, 300) * 0.42;
        if (b.shotType === 'smash') {
          pushParticle({
            x: b.x + (Math.random() - 0.5) * 10,
            y: elevY + (Math.random() - 0.5) * 8,
            vx: -b.vx * 0.12 + (Math.random() - 0.5) * 40,
            vy: -b.vy * 0.12 + (Math.random() - 0.5) * 40,
            life: 0.24 + Math.random() * 0.16,
            maxLife: 0.4,
            size: 2.2 + Math.random() * 2.6,
            color: Math.random() < 0.5 ? '#fb923c' : '#ef4444',
            kind: 'ember',
            drag: 0.93,
            gravityY: -18,
            rot: Math.random() * Math.PI * 2,
            length: 0,
          });
        } else if (b.shotType === 'dink' && b.z > 6 && Math.random() < 0.45) {
          pushParticle({
            x: b.x + (Math.random() - 0.5) * 10,
            y: elevY + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 18,
            vy: 14 + Math.random() * 14,
            life: 0.44 + Math.random() * 0.24,
            maxLife: 0.68,
            size: 2.0 + Math.random() * 1.8,
            color: Math.random() < 0.5 ? '#38bdf8' : '#e0f2fe',
            kind: 'sparkle',
            drag: 0.95,
            gravityY: 22,
            rot: Math.random() * Math.PI * 2,
            length: 0,
          });
        } else if (b.shotType === 'lob' && b.z > 45 && Math.random() < 0.55) {
          const lobPal = ['#34d399', '#38bdf8', '#a78bfa', '#f472b6', '#fde047'];
          pushParticle({
            x: b.x + (Math.random() - 0.5) * 12,
            y: elevY + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 24,
            vy: -12 + (Math.random() - 0.5) * 18,
            life: 0.36 + Math.random() * 0.22,
            maxLife: 0.58,
            size: 2.2 + Math.random() * 1.8,
            color: lobPal[Math.floor(Math.random() * lobPal.length)],
            kind: 'sparkle',
            drag: 0.95,
            gravityY: 12,
            rot: Math.random() * Math.PI * 2,
            length: 0,
          });
        } else if (b.shotType === 'spin' && Math.random() < 0.5) {
          const orbitAng = state.time * 16;
          pushParticle({
            x: b.x + Math.cos(orbitAng) * 10,
            y: elevY + Math.sin(orbitAng) * 7,
            vx: -Math.sin(orbitAng) * 32,
            vy: Math.cos(orbitAng) * 32,
            life: 0.2 + Math.random() * 0.12,
            maxLife: 0.32,
            size: 1.9 + Math.random() * 1.5,
            color: Math.random() < 0.5 ? '#c084fc' : '#e879f9',
            kind: 'dot',
            drag: 0.92,
            gravityY: 0,
            rot: 0,
            length: 0,
          });
        }
      }

      const dt60 = dt * 60;
      const isUnitStep = Math.abs(dt60 - 1) < 1e-4;
      if (b.curveAccelX !== 0) {
        b.vx += b.curveAccelX * dt;
        b.curveAccelX *= isUnitStep ? 0.97 : Math.pow(0.97, dt60);
      }

      const wasGrounded = b.z <= 0 && b.vz <= 0;
      const dragFactor = isUnitStep ? AIR_DRAG : Math.pow(AIR_DRAG, dt60);
      b.vx *= dragFactor;
      b.vy *= dragFactor;
      if (!wasGrounded) {
        b.vz -= GRAVITY * dt;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.z > 0) {
        b.deadRollTimer = 0;
      }

      b.rotX += b.spinX * dt;
      b.rotY += b.spinY * dt;

      if (isOnlineHost()) {
        recordBallHistory();
      }

      // 1. Net Cord / Net Fault check (Sub-frame linear interpolation at exact y = NET_Y)
      if (isDuelLike() && state.proRules && !b.netCheckedThisFlight) {
        const crossedNet = (b.prevY > NET_Y && b.y <= NET_Y) || (b.prevY < NET_Y && b.y >= NET_Y);
        if (crossedNet && b.x >= COURT_LEFT - 18 && b.x <= COURT_RIGHT + 18) {
          b.netCheckedThisFlight = true;
          const dySpan = b.y - b.prevY;
          const tCross =
            Math.abs(dySpan) > 0.001 ? Math.max(0, Math.min(1, (NET_Y - b.prevY) / dySpan)) : 1;
          const zAtNet = b.prevZ + (b.z - b.prevZ) * tCross;
          if (zAtNet < NET_FAULT_Z) {
            state.netShake = 1.0;
            state.netCordFlash = { alpha: 1, x: b.x };
            b.vy = -b.vy * 0.22;
            b.vz = 40;
            sfx.playNetSound(true);
            callbacks.queueNetSfx('net', [true]);
            spawnParticles(b.x, NET_Y, '#f87171', 14, 0.9);
            if (callbacks.queueNetFx) {
              callbacks.queueNetFx({ t: 'burst', x: Math.round(b.x), y: NET_Y, c: '#f87171', n: 14, sp: 0.9 });
            }
            callbacks.spawnPopup(b.x, NET_Y - 18, 'CHẠM LƯỚI!', '#f87171', 1.12);
            const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
            callbacks.awardDuelPoint(winner, 'Bóng chạm lưới');
            return;
          } else if (zAtNet <= NET_CORD_Z) {
            state.netShake = 0.8;
            state.netCordFlash = { alpha: 1, x: b.x };
            b.vy *= 0.62;
            b.vx *= 0.72;
            b.vz = Math.max(b.vz, 110);
            sfx.playNetSound(false);
            callbacks.queueNetSfx('net', [false]);
            spawnParticles(b.x, NET_Y, '#ffffff', 12, 0.8);
            if (callbacks.queueNetFx) {
              callbacks.queueNetFx({ t: 'burst', x: Math.round(b.x), y: NET_Y, c: '#ffffff', n: 12, sp: 0.8 });
            }
            callbacks.spawnPopup(b.x, NET_Y - 22, '⚡ NET CORD!', '#fde047', 1.08);
          }
        }
      }

      // 2. Strict Player Swing Hit Check (+ Online Guest Hit Check on Host)
      if (state.player.swingTimer > 0) {
        callbacks.trySwingHitForSide('player', 0);
        if (state.mode !== 'playing') return;
      }
      if (isOnlineHost() && state.ai.swingTimer > 0) {
        callbacks.trySwingHitForSide('ai', state.online.guestInput.bias);
        if (state.mode !== 'playing') return;
      }

      b.inStrikeRange = isBallInSwingReach(state.player, false);

      // 3. Wall Mode Rebound
      if (state.gameType === 'wall' && b.y - BALL_RADIUS <= WALL_BOTTOM && b.vy < 0) {
        b.y = WALL_BOTTOM + BALL_RADIUS;
        const rallyScale = Math.min(state.rally * 8.5, 175);
        let returnSpeed;
        if (b.shotType === 'dink' || b.shotType === 'lob') {
          returnSpeed = 270;
        } else if (b.shotType === 'smash') {
          returnSpeed = Math.min(570, Math.abs(b.vy) * 0.68 + 75);
        } else {
          returnSpeed = Math.max(295, Math.min(535, Math.abs(b.vy) * 0.72 + 42 + rallyScale * 0.2));
        }
        b.vy = returnSpeed;

        let nextVx = b.vx * 0.86;
        const estimatedArrivalTime = (WALL_READY_Y - b.y) / returnSpeed;
        const projectedX = b.x + nextVx * estimatedArrivalTime;
        if (projectedX < WALL_COURT_LEFT - 15) {
          nextVx = (WALL_COURT_LEFT - b.x) / Math.max(0.38, estimatedArrivalTime);
        } else if (projectedX > WALL_COURT_RIGHT + 15) {
          nextVx = (WALL_COURT_RIGHT - b.x) / Math.max(0.38, estimatedArrivalTime);
        }
        b.vx = nextVx;
        b.curveAccelX = b.shotType === 'spin' ? -b.curveAccelX * 0.35 : 0;
        b.vz =
          b.shotType === 'lob'
            ? 340
            : b.shotType === 'dink'
              ? 220
              : Math.max(150, Math.min(310, Math.abs(b.vz) * 0.45 + 165));
        b.z = Math.max(42, b.z);
        b.spinY = Math.abs(b.vy) * 0.02;
        b.phase = 'to_player';
        b.bounces = 0;
        b.deadRollTimer = 0;

        const flashColor = (SKILLS[b.shotType] && SKILLS[b.shotType].color) || '#e5ff5c';
        state.wallFlash.alpha = 1;
        state.wallFlash.x = b.x;
        state.wallFlash.color = flashColor;
        state.screenShake = Math.max(state.screenShake, b.shotType === 'smash' ? 6.5 : 4);

        // Wall Drill Bonus Target Zone: consecutive bullseyes build a streak (3+ -> narrower target & +2 bonus!)
        const wt = state.wallTarget;
        if (wt && Math.abs(b.x - wt.x) <= wt.width * 0.5 + BALL_RADIUS) {
          wt.hits += 1;
          wt.streak = (wt.streak || 0) + 1;
          const isHotStreak = wt.streak >= 3;
          const bonusPts = isHotStreak ? 2 : 1;
          state.rally += bonusPts;
          if (state.rally > state.bestRallyThisMatch) state.bestRallyThisMatch = state.rally;
          if (state.rally > state.highScore) {
            state.highScore = state.rally;
            state.newRecordThisRun = true;
            if (utils && utils.saveHighScore) utils.saveHighScore(state.highScore);
          }
          wt.width = isHotStreak ? 74 : 92;
          wt.hitFlash = 1;
          const minTx = WALL_COURT_LEFT + 54;
          const maxTx = WALL_COURT_RIGHT - 54;
          let nextTx = minTx + Math.random() * (maxTx - minTx);
          if (Math.abs(nextTx - wt.x) < 95) {
            nextTx = wt.x >= CENTER_X ? minTx + Math.random() * 110 : maxTx - Math.random() * 110;
          }
          wt.x = Math.max(minTx, Math.min(maxTx, Math.round(nextTx)));
          if (sfx.playTargetHit) sfx.playTargetHit();
          if (utils && utils.triggerHaptic) utils.triggerHaptic(isHotStreak ? [14, 16, 20] : 16);
          spawnParticles(b.x, WALL_BOTTOM + 4, isHotStreak ? '#fb923c' : '#facc15', isHotStreak ? 20 : 16, 1.08);
          callbacks.spawnPopup(
            b.x,
            WALL_BOTTOM + 28,
            isHotStreak ? `🔥 CHUỖI x${wt.streak}! +2 BONUS!` : '🎯 TRÚNG BIA! +1 BONUS!',
            isHotStreak ? '#fb923c' : '#facc15',
            isHotStreak ? 1.16 : 1.12,
            { bouncy: true }
          );
        } else {
          if (wt && wt.streak > 0) {
            wt.streak = 0;
            wt.width = 92;
          }
          sfx.playWallBounce();
          spawnParticles(b.x, WALL_BOTTOM + 4, flashColor, 13, 0.9);
        }
        callbacks.updateHUD();
      }

      // 4. Ground Bounce (max 1 bounce allowed; trigger double bounce immediately on 2nd court contact)
      if (b.z <= 0) {
        b.z = 0;
        const isSecondTouchAfterBounce =
          b.prevZ > 0 &&
          b.bounces >= MAX_ALLOWED_BOUNCES &&
          (isDuelLike() || b.phase === 'to_player');
        if (!wasGrounded && (Math.abs(b.vz) > 45 || isSecondTouchAfterBounce)) {
          const sp = b.slicePower || 0.5;
          const bounceRest = b.sliceSpin ? Math.max(0.34, 0.56 - sp * 0.22) : GROUND_RESTITUTION;
          const bounceFric = b.sliceSpin ? Math.max(0.46, 0.7 - sp * 0.24) : GROUND_FRICTION;
          b.vz = -b.vz * bounceRest;
          b.vx *= bounceFric;
          b.vy *= bounceFric;
          b.sliceSpin = false;
          b.deadRollTimer = 0;

          if (isDuelLike()) {
            b.bounces += 1;
            sfx.playCourtBounce(b.bounces);
            callbacks.queueNetSfx('bounce', [b.bounces]);
            callbacks.updateHUD();

            if (b.bounces === 1) {
              if (state.proRules && b.isServeBall) {
                const serveOwnSide =
                  (b.phase === 'to_opponent' && b.y >= NET_Y) ||
                  (b.phase === 'to_player' && b.y <= NET_Y);
                if (serveOwnSide) {
                  spawnRipple(b.x, b.y, '#f87171', 'CHƯA QUA LƯỚI!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({
                      t: 'ripple',
                      x: Math.round(b.x),
                      y: Math.round(b.y),
                      c: '#f87171',
                      lb: 'CHƯA QUA LƯỚI!',
                    });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Lỗi giao bóng (Chưa qua lưới)');
                  return;
                }
                const outServe =
                  b.x < COURT_LEFT - 4 ||
                  b.x > COURT_RIGHT + 4 ||
                  b.y < COURT_TOP - 4 ||
                  b.y > COURT_BOTTOM + 4;
                if (outServe) {
                  spawnRipple(b.x, b.y, '#f87171', 'LỖI GIAO BÓNG!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({ t: 'ripple', x: Math.round(b.x), y: Math.round(b.y), c: '#f87171', lb: 'LỖI GIAO BÓNG!' });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Lỗi giao bóng (Ra ngoài biên)');
                  return;
                }
                const inOrOnKitchen =
                  (b.phase === 'to_opponent' && b.y >= TOP_NVZ_Y - 3) ||
                  (b.phase === 'to_player' && b.y <= BOT_NVZ_Y + 3);
                if (inOrOnKitchen) {
                  spawnRipple(b.x, b.y, '#f87171', 'LỖI KITCHEN!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({ t: 'ripple', x: Math.round(b.x), y: Math.round(b.y), c: '#f87171', lb: 'LỖI KITCHEN!' });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Lỗi giao bóng (Vào/chạm vạch Kitchen)');
                  return;
                }
                const tBox = state.serveTargetBox;
                const wrongDiagonalBox = b.x < tBox.minX - 3 || b.x > tBox.maxX + 3;
                if (wrongDiagonalBox) {
                  spawnRipple(b.x, b.y, '#f87171', 'SAI Ô CHÉO!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({ t: 'ripple', x: Math.round(b.x), y: Math.round(b.y), c: '#f87171', lb: 'SAI Ô CHÉO!' });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Lỗi giao bóng (Sai ô chéo sân)');
                  return;
                }
              } else {
                const bouncedOwnSide =
                  (b.phase === 'to_opponent' && b.y >= NET_Y) ||
                  (b.phase === 'to_player' && b.y <= NET_Y);
                if (bouncedOwnSide) {
                  spawnRipple(b.x, b.y, '#f87171', 'CHƯA QUA LƯỚI!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({
                      t: 'ripple',
                      x: Math.round(b.x),
                      y: Math.round(b.y),
                      c: '#f87171',
                      lb: 'CHƯA QUA LƯỚI!',
                    });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Bóng chưa qua lưới');
                  return;
                }
                const outSide = b.x < COURT_LEFT - 18 || b.x > COURT_RIGHT + 18;
                const outTop = b.y < COURT_TOP - 18;
                const outBot = b.y > COURT_BOTTOM + 18;
                if (outSide || outTop || outBot) {
                  spawnRipple(b.x, b.y, '#f87171', 'OUT!');
                  if (callbacks.queueNetFx) {
                    callbacks.queueNetFx({ t: 'ripple', x: Math.round(b.x), y: Math.round(b.y), c: '#f87171', lb: 'OUT!' });
                  }
                  const winner = b.phase === 'to_opponent' ? 'ai' : 'player';
                  callbacks.awardDuelPoint(winner, 'Bóng ra ngoài biên');
                  return;
                }
              }
              spawnBounceSkillFX(b, '1/1');
              if (callbacks.queueNetFx) {
                callbacks.queueNetFx({
                  t: 'bounce',
                  sk: b.shotType,
                  x: Math.round(b.x),
                  y: Math.round(b.y),
                  vx: Math.round(b.vx),
                  vy: Math.round(b.vy),
                  lb: '1/1',
                });
              }
            } else if (b.bounces > MAX_ALLOWED_BOUNCES) {
              spawnRipple(b.x, b.y, '#f87171', 'DOUBLE BOUNCE!');
              if (callbacks.queueNetFx) {
                callbacks.queueNetFx({ t: 'ripple', x: Math.round(b.x), y: Math.round(b.y), c: '#f87171', lb: 'DOUBLE BOUNCE!' });
              }
              const winner = b.phase === 'to_opponent' ? 'player' : 'ai';
              callbacks.awardDuelPoint(winner, 'Double Bounce');
              return;
            }
          } else {
            if (b.phase === 'to_player') {
              b.bounces += 1;
              sfx.playCourtBounce(b.bounces);
              callbacks.updateHUD();

              if (b.bounces === 1) {
                spawnBounceSkillFX(b, '1/1');
              } else if (b.bounces > MAX_ALLOWED_BOUNCES) {
                spawnRipple(b.x, b.y, '#f87171', 'DOUBLE BOUNCE!');
                callbacks.triggerMatchOver(
                  'DOUBLE BOUNCE',
                  'Kết thúc lượt!',
                  'Bóng đã nảy lần thứ 2 trước khi bạn kịp bấm đánh!',
                  false
                );
                return;
              }
            } else {
              spawnRipple(b.x, b.y, 'rgba(255,255,255,0.65)', '');
              sfx.playCourtBounce(1);
            }
          }
        } else {
          // Ball has lost vertical bounce and is rolling dead on the court
          b.vz = 0;
          const rollFric = Math.pow(0.92, dt * 60);
          b.vx *= rollFric;
          b.vy *= rollFric;
          b.deadRollTimer = (b.deadRollTimer || 0) + dt;
          if (b.deadRollTimer >= 0.6) {
            b.deadRollTimer = 0;
            if (isDuelLike()) {
              const winner = b.phase === 'to_opponent' ? 'player' : 'ai';
              callbacks.awardDuelPoint(winner, 'Bóng tắt nảy trên sân');
              return;
            } else {
              callbacks.triggerMatchOver(
                'BÓNG TẮT NẢY',
                'Kết thúc lượt!',
                'Bóng đã tắt nảy trên sân trước khi bạn kịp đánh!',
                false
              );
              return;
            }
          }
        }
      }

      // 5. Out of Canvas Bounds
      if (isDuelLike()) {
        if (b.y > LOGICAL_H + 26) {
          const bounced = b.bounces >= 1;
          const winner = bounced ? 'ai' : b.phase === 'to_player' ? 'player' : 'ai';
          callbacks.awardDuelPoint(
            winner,
            bounced ? 'Chạy đỡ không kịp' : `${callbacks.getGuestDisplayName()} đánh quá sâu`
          );
          return;
        }
        if (b.y < -26) {
          const bounced = b.bounces >= 1;
          const winner = bounced ? 'player' : b.phase === 'to_opponent' ? 'ai' : 'player';
          callbacks.awardDuelPoint(
            winner,
            bounced ? `${callbacks.getGuestDisplayName()} đỡ không kịp` : 'Đánh quá sâu'
          );
          return;
        }
        if (b.x < -28 || b.x > LOGICAL_W + 28) {
          const winner =
            b.bounces >= 1
              ? b.phase === 'to_opponent'
                ? 'player'
                : 'ai'
              : b.phase === 'to_opponent'
                ? 'ai'
                : 'player';
          callbacks.awardDuelPoint(winner, 'Bóng ra ngoài');
          return;
        }
      } else {
        if (b.phase === 'to_opponent' && (b.x < 18 || b.x > LOGICAL_W - 18)) {
          callbacks.triggerMatchOver('BÓNG RA NGOÀI BIÊN', 'Kết thúc lượt!', 'Cú đánh bay ra khỏi sân!', false);
          return;
        }
        if (b.y > LOGICAL_H + 26 || b.x < -28 || b.x > LOGICAL_W + 28) {
          callbacks.triggerMatchOver(
            'ĐỠ TRƯỢT BÓNG',
            'Kết thúc lượt!',
            'Nhân vật chạy tới không kịp đỡ bóng.',
            false
          );
          return;
        }
      }
    }

    function swapRemoveAt(arr, idx) {
      const last = arr.length - 1;
      if (idx !== last) arr[idx] = arr[last];
      arr.pop();
    }

    function updateEffects(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);
      if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt * 28);
      if (state.counterFlash > 0) state.counterFlash = Math.max(0, state.counterFlash - dt * 1.45);
      if (state.netShake > 0) state.netShake = Math.max(0, state.netShake - dt * 3.5);
      if (state.netCordFlash.alpha > 0) state.netCordFlash.alpha = Math.max(0, state.netCordFlash.alpha - dt * 3.5);
      if (state.kitchenFaultFlash > 0) state.kitchenFaultFlash = Math.max(0, state.kitchenFaultFlash - dt * 2.4);
      if (state.wallFlash.alpha > 0) state.wallFlash.alpha = Math.max(0, state.wallFlash.alpha - dt * 3.8);
      if (state.wallTarget && state.wallTarget.hitFlash > 0) {
        state.wallTarget.hitFlash = Math.max(0, state.wallTarget.hitFlash - dt * 3.2);
      }
      if (state.lastSmartTarget.alpha > 0) {
        state.lastSmartTarget.alpha = Math.max(0, state.lastSmartTarget.alpha - dt * 1.4);
      }

      const ripples = state.ripples;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        if (r.delay > 0) {
          r.delay = Math.max(0, r.delay - dt);
          continue;
        }
        r.radius += dt * (r.growSpeed !== undefined ? r.growSpeed : 105);
        r.alpha -= dt * (r.fadeSpeed !== undefined ? r.fadeSpeed : 1.45);
        if (r.alpha <= 0) swapRemoveAt(ripples, i);
      }

      const particles = state.particles;
      const effDt60 = dt * 60;
      const isUnitEff = Math.abs(effDt60 - 1) < 1e-4;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.gravityY) pt.vy += pt.gravityY * dt;
        const baseDrag = pt.drag || 0.9;
        const dragPow = isUnitEff ? baseDrag : Math.pow(baseDrag, effDt60);
        pt.vx *= dragPow;
        pt.vy *= dragPow;
        pt.life -= dt;
        if (pt.life <= 0) swapRemoveAt(particles, i);
      }

      for (let i = state.popups.length - 1; i >= 0; i--) {
        const pop = state.popups[i];
        pop.y -= dt * 36;
        pop.life -= dt;
        if (pop.life <= 0) state.popups.splice(i, 1);
      }
    }

    return {
      predictBallLanding,
      getOptimalInterceptSpot,
      triggerCharDash,
      applyCharacterMotion,
      updateControlledAthlete,
      recordBallHistory,
      sampleBallHistory,
      updateBall,
      updateEffects,
    };
  };
})();
