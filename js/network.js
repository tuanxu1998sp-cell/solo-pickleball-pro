(() => {
  'use strict';

  const PB = (window.PB = window.PB || {});

  // =========================================================================
  // ONLINE 2-PLAYER P2P ENGINE FACTORY (Zero DOM dependencies!)
  // Dual-Channel PeerJS WebRTC (Reliable control/FX + Unreliable state w/ seq)
  // + BroadcastChannel zero-latency same-browser fallback + 180° Mirroring
  // =========================================================================
  PB.createNetwork = function createNetwork({
    state,
    perspective,
    rules,
    sfx,
    vfx,
    stateMod,
    callbacks,
  }) {
    const { isOnlineHost, isOnlineGuest, getInvertedGuestVector } = perspective;
    const { isBallInSwingReach } = rules;
    const { createEmptyStats } = stateMod;

    const RTC_CONFIG = {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    };

    const MAX_UNAVAILABLE_ID_RETRIES = 2;

    function safeCall(fn) {
      try {
        fn();
      } catch {
        // ignore cleanup/transport errors
      }
    }

    function cleanupOnlineNetwork() {
      const net = state.online;
      if (net.peerFallbackTimer) {
        clearTimeout(net.peerFallbackTimer);
        net.peerFallbackTimer = null;
      }
      if (net.bc) {
        safeCall(() => net.bc.close());
        net.bc = null;
      }
      if (net.stateConn) {
        safeCall(() => net.stateConn.close());
        net.stateConn = null;
      }
      if (net.conn) {
        safeCall(() => net.conn.close());
        net.conn = null;
      }
      if (net.peer) {
        safeCall(() => net.peer.destroy());
        net.peer = null;
      }
      net.role = null;
      net.roomCode = '';
      net.connected = false;
      net.transport = null;
      net.sendSeq = 0;
      net.lastSeq = 0;
      net.matchOverSent = false;
      net.guestInput = { dx: 0, dy: 0, bias: 0, autoChase: false, manualHold: false };
      net.pendingSfx = [];
      net.pendingFx = [];
      net.ballHistory = [];
      net.lastSentInputKey = '';
      net.pingMs = null;
      net.lastPingSentMs = 0;
      net.interp.active = false;
      if (callbacks.onHostRoomHidden) callbacks.onHostRoomHidden();
    }

    function generateRoomCode() {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let out = 'PK';
      for (let i = 0; i < 4; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
      }
      return out;
    }

    function normalizeRoomCode(raw) {
      if (!raw) return '';
      const trimmed = String(raw).trim();
      const roomMatch = trimmed.match(/[?&]room=([A-Za-z0-9_-]{3,16})/i);
      const extracted = roomMatch ? roomMatch[1] : trimmed;
      return extracted.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    }

    function queueNetSfx(kind, args = []) {
      if (!isOnlineHost() || !state.online.connected) return;
      state.online.pendingSfx.push({ k: kind, a: args });
      if (state.online.pendingSfx.length > 8) state.online.pendingSfx.shift();
    }

    function queueNetFx(ev) {
      if (!ev || !isOnlineHost() || !state.online.connected) return;
      state.online.pendingFx.push(ev);
      if (state.online.pendingFx.length > 20) state.online.pendingFx.shift();
    }

    function sendNetMessage(msg, { unreliable = false } = {}) {
      const net = state.online;
      if (net.transport === 'bc' && net.bc) {
        safeCall(() => net.bc.postMessage({ from: net.role, payload: msg }));
      } else if (net.transport === 'peer') {
        const targetConn =
          unreliable && net.stateConn && net.stateConn.open ? net.stateConn : net.conn;
        if (targetConn && targetConn.open) {
          safeCall(() => targetConn.send(msg));
        }
      }
    }

    function applyNetSfxList(sfxList) {
      if (!Array.isArray(sfxList)) return;
      for (const ev of sfxList) {
        if (ev.k === 'paddle') sfx.playPaddleHit(...ev.a);
        else if (ev.k === 'bounce') sfx.playCourtBounce(...ev.a);
        else if (ev.k === 'net') sfx.playNetSound(...ev.a);
        else if (ev.k === 'point') sfx.playPointSound(...ev.a);
        else if (ev.k === 'counter') sfx.playCounterChime();
        else if (ev.k === 'whoosh') sfx.playSwingWhoosh(...ev.a);
        else if (ev.k === 'trollSfx') sfx.playTrollSound(...ev.a);
      }
    }

    function applyNetFxEvents(events) {
      if (!Array.isArray(events) || !vfx) return;
      for (const ev of events) {
        if (!ev || !ev.t) continue;
        if (ev.t === 'impact') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnSkillImpactFX(ev.sk || 'drive', ev.x, ev.y, ev.vx || 0, ev.vy || 0, {
            chargeBoost: ev.cb || 0,
            isMegaSmash: Boolean(ev.ms),
            isMisfire: Boolean(ev.mf),
            char,
            isTopSide: Boolean(ev.top),
          });
        } else if (ev.t === 'bounce') {
          vfx.spawnBounceSkillFX(
            { x: ev.x, y: ev.y, vx: ev.vx || 0, vy: ev.vy || 0, shotType: ev.sk || 'drive' },
            ev.lb || '1/1'
          );
        } else if (ev.t === 'dash') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnDashFX(char, ev.dx || 0, ev.dy || 0);
        } else if (ev.t === 'counter') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnCounterAuraFX(char, false);
        } else if (ev.t === 'slash') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnSliceSlashFX(char, Boolean(ev.top));
        } else if (ev.t === 'swing') {
          const char = ev.top ? state.ai : state.player;
          const dur = ev.dur || 0.23;
          char.swingSkill = ev.sk || 'drive';
          char.swingType = ev.st || ev.sk || 'drive';
          char.swingSide = ev.sd === 'b' || ev.sd === 'backhand' ? 'backhand' : 'forehand';
          char.swingDuration = dur;
          char.swingTimer = dur;
          if (ev.dir) {
            char.swingDir = ev.dir;
            char.handSide = ev.dir;
          }
        } else if (ev.t === 'ripple') {
          vfx.spawnRipple(ev.x, ev.y, ev.c || '#e5ff5c', ev.lb || '');
        } else if (ev.t === 'burst') {
          vfx.spawnParticles(ev.x, ev.y, ev.c || '#ffffff', ev.n || 10, ev.sp || 0.85);
        } else if (ev.t === 'popup' && callbacks.spawnPopup) {
          callbacks.spawnPopup(ev.x, ev.y, ev.tx || '', ev.c || '#ffffff', ev.sc || 1, {
            bouncy: Boolean(ev.bn),
            speaker: ev.sp || null,
            localOnly: true,
          });
        }
      }
    }

    function applyMatchOverPayload(mo) {
      if (!mo) return;
      if (mo.stats) {
        const base = createEmptyStats();
        state.stats = {
          player: { ...base.player, ...(mo.stats.player || {}) },
          ai: { ...base.ai, ...(mo.stats.ai || {}) },
          pointsPlayed: mo.stats.pointsPlayed || 0,
          totalRallySum: mo.stats.totalRallySum || 0,
        };
      }
      const guestWon = mo.winner === 'ai';
      callbacks.triggerMatchOver(
        guestWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI!',
        guestWon ? `${mo.guestName} đã thắng trận Online!` : `${mo.hostName} đã giành chiến thắng!`,
        `Tỉ số chung cuộc: ${mo.guestName} ${mo.guestScore} - ${mo.hostScore} ${mo.hostName}`,
        guestWon
      );
    }

    function onOnlineMatchConnected(peerProfile) {
      const net = state.online;
      net.connected = true;
      net.sendSeq = 0;
      net.lastSeq = 0;
      net.matchOverSent = false;
      if (net.role === 'host') {
        if (peerProfile) net.guestProfile = { ...net.guestProfile, ...peerProfile };
        callbacks.setOnlineStatus(
          `✅ ${callbacks.getGuestDisplayName()} đã vào phòng! Đang bắt đầu trận đấu...`,
          'ok'
        );
        if (callbacks.onMatchConnected) callbacks.onMatchConnected('host');
        callbacks.startGame();
        broadcastHostState(true);
      } else if (net.role === 'guest') {
        if (peerProfile) net.hostProfile = { ...peerProfile };
        callbacks.setOnlineStatus(
          `✅ Đã kết nối với Chủ phòng ${callbacks.getHostDisplayName()}! Kích hoạt Camera Mirror 180°...`,
          'ok'
        );
        if (callbacks.onMatchConnected) callbacks.onMatchConnected('guest');
        callbacks.updateHUD();
      }
    }

    function openHostBroadcastChannel(code) {
      const net = state.online;
      if (net.bc) {
        safeCall(() => net.bc.close());
        net.bc = null;
      }
      if (typeof BroadcastChannel === 'undefined') return;
      const bc = new BroadcastChannel(`solo_pickleball_room_${code}`);
      net.bc = bc;
      bc.onmessage = (ev) => {
        const data = ev.data;
        if (!data || data.from === 'host') return;
        const msg = data.payload;
        if (!msg) return;
        if (msg.t === 'bc_hello') {
          net.transport = 'bc';
          if (net.peer) {
            safeCall(() => net.peer.destroy());
            net.peer = null;
          }
          sendNetMessage({ t: 'bc_welcome', profile: state.playerProfile });
          onOnlineMatchConnected(msg.profile);
          return;
        }
        handleNetMessage(msg);
      };
    }

    function openHostPeer(code, retryCount = 0) {
      const net = state.online;
      if (typeof Peer === 'undefined') return;
      safeCall(() => {
        const peer = new Peer(`sppro-v1-${code}`, RTC_CONFIG);
        net.peer = peer;
        peer.on('open', () => {
          if (!net.connected && net.roomCode === code) {
            callbacks.setOnlineStatus(
              `🟢 Phòng ${code} đã sẵn sàng Online! Chờ Khách (Guest) tham gia...`,
              'ok'
            );
          }
        });
        peer.on('connection', (conn) => {
          const isStateChannel = Boolean(conn.metadata && conn.metadata.channel === 'state');
          if (isStateChannel) {
            if (net.stateConn && net.stateConn !== conn) {
              safeCall(() => net.stateConn.close());
            }
            net.stateConn = conn;
            conn.on('close', () => {
              if (net.stateConn === conn) net.stateConn = null;
            });
            return;
          }

          if (net.connected) {
            safeCall(() => conn.close());
            return;
          }
          net.conn = conn;
          net.transport = 'peer';
          conn.on('open', () => {
            conn.send({ t: 'welcome', profile: state.playerProfile });
          });
          conn.on('data', (msg) => {
            if (msg && msg.t === 'hello') {
              onOnlineMatchConnected(msg.profile);
              return;
            }
            handleNetMessage(msg);
          });
          conn.on('close', () => {
            if (state.gameType === 'online' && net.role === 'host') {
              net.connected = false;
              if (net.stateConn) {
                safeCall(() => net.stateConn.close());
                net.stateConn = null;
              }
              state.mode = 'start';
              callbacks.openOnlineLobby();
              callbacks.setOnlineStatus(
                '⚠️ Khách (Guest) đã thoát phòng. Tạo phòng mới hoặc chờ kết nối lại!',
                'err'
              );
            }
          });
        });
        peer.on('error', (err) => {
          const errType = err && err.type ? err.type : '';
          if (
            errType === 'unavailable-id' &&
            !net.connected &&
            net.role === 'host' &&
            retryCount < MAX_UNAVAILABLE_ID_RETRIES
          ) {
            safeCall(() => peer.destroy());
            if (net.peer === peer) net.peer = null;
            const nextCode = generateRoomCode();
            net.roomCode = nextCode;
            if (callbacks.onHostRoomCreated) callbacks.onHostRoomCreated(nextCode);
            openHostBroadcastChannel(nextCode);
            callbacks.setOnlineStatus(
              `🔄 Mã phòng ${code} bị trùng, đang tự mở phòng mới ${nextCode}...`,
              'info'
            );
            openHostPeer(nextCode, retryCount + 1);
            callbacks.updateHUD();
            return;
          }
          if (errType === 'network' || errType === 'disconnected' || errType === 'server-error') {
            callbacks.setOnlineStatus(
              '⚠️ Mất kết nối máy chủ P2P. Kiểm tra mạng Internet hoặc bấm Tạo Phòng Mới!',
              'err'
            );
            return;
          }
          if (!net.connected) {
            callbacks.setOnlineStatus(
              `📡 Phòng ${net.roomCode} sẵn sàng (chế độ cục bộ / chờ mạng P2P). Chia sẻ mã ${net.roomCode} để vào!`,
              'info'
            );
          }
        });
      });
    }

    function hostCreateRoom() {
      sfx.ensureContext();
      cleanupOnlineNetwork();
      state.gameType = 'online';
      const code = generateRoomCode();
      const net = state.online;
      net.role = 'host';
      net.roomCode = code;

      if (callbacks.onHostRoomCreated) callbacks.onHostRoomCreated(code);
      callbacks.setOnlineStatus(`⏳ Phòng ${code} đang mở! Gửi mã hoặc Copy Link cho đối thủ vào đấu...`);

      // 1. Instant same-browser BroadcastChannel listener
      openHostBroadcastChannel(code);

      // 2. Real cross-device P2P via PeerJS WebRTC DataChannel (dual channel ready)
      openHostPeer(code, 0);

      callbacks.updateHUD();
    }

    function guestJoinRoom(rawCode) {
      sfx.ensureContext();
      const code = normalizeRoomCode(rawCode);
      if (!code || code.length < 3) {
        callbacks.setOnlineStatus('⚠️ Vui lòng nhập mã phòng hợp lệ (VD: PK4829)!', 'err');
        return;
      }

      cleanupOnlineNetwork();
      state.gameType = 'online';
      const net = state.online;
      net.role = 'guest';
      net.roomCode = code;
      callbacks.setOnlineStatus(`🔗 Đang kết nối vào phòng ${code} với góc nhìn Lật Đối Xứng 180°...`);

      let connectedLocally = false;

      // 1. Try instant same-browser BroadcastChannel first
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(`solo_pickleball_room_${code}`);
        net.bc = bc;
        bc.onmessage = (ev) => {
          const data = ev.data;
          if (!data || data.from === 'guest') return;
          const msg = data.payload;
          if (!msg) return;
          if (msg.t === 'bc_welcome') {
            connectedLocally = true;
            net.transport = 'bc';
            if (net.peerFallbackTimer) {
              clearTimeout(net.peerFallbackTimer);
              net.peerFallbackTimer = null;
            }
            if (net.peer) {
              safeCall(() => net.peer.destroy());
              net.peer = null;
            }
            onOnlineMatchConnected(msg.profile);
            return;
          }
          handleNetMessage(msg);
        };
        bc.postMessage({ from: 'guest', payload: { t: 'bc_hello', profile: state.playerProfile } });
      }

      // 2. If not found in same browser after 220ms, connect across the internet via PeerJS dual channels!
      net.peerFallbackTimer = setTimeout(() => {
        if (connectedLocally || net.role !== 'guest' || net.roomCode !== code) return;
        if (typeof Peer === 'undefined') {
          callbacks.setOnlineStatus(`❌ Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã phòng!`, 'err');
          return;
        }
        try {
          const peer = new Peer(undefined, RTC_CONFIG);
          net.peer = peer;
          peer.on('open', () => {
            // Reliable channel for control, handshake, input, actions, FX events, ping & matchOver
            const conn = peer.connect(`sppro-v1-${code}`, {
              reliable: true,
              metadata: { channel: 'reliable' },
            });
            net.conn = conn;
            net.transport = 'peer';

            // Dedicated Unreliable / Unordered channel for low-latency state snapshots!
            safeCall(() => {
              const stateConn = peer.connect(`sppro-v1-${code}`, {
                reliable: false,
                ordered: false,
                metadata: { channel: 'state' },
              });
              net.stateConn = stateConn;
              stateConn.on('data', (msg) => {
                handleNetMessage(msg);
              });
              stateConn.on('close', () => {
                if (net.stateConn === stateConn) net.stateConn = null;
              });
            });

            conn.on('open', () => {
              conn.send({ t: 'hello', profile: state.playerProfile });
            });
            conn.on('data', (msg) => {
              if (msg && msg.t === 'welcome') {
                onOnlineMatchConnected(msg.profile);
                return;
              }
              handleNetMessage(msg);
            });
            conn.on('close', () => {
              if (state.gameType === 'online' && net.role === 'guest') {
                net.connected = false;
                if (net.stateConn) {
                  safeCall(() => net.stateConn.close());
                  net.stateConn = null;
                }
                state.mode = 'start';
                callbacks.openOnlineLobby();
                callbacks.setOnlineStatus('⚠️ Chủ phòng đã đóng kết nối.', 'err');
              }
            });
            conn.on('error', () => {
              callbacks.setOnlineStatus(
                `❌ Không thể kết nối vào phòng ${code}. Kiểm tra lại mã phòng!`,
                'err'
              );
            });
          });
          peer.on('error', (err) => {
            const errType = err && err.type ? err.type : '';
            if (errType === 'peer-unavailable') {
              callbacks.setOnlineStatus(
                `❌ Sai mã phòng ${code} hoặc Chủ phòng đã đóng phòng!`,
                'err'
              );
              return;
            }
            if (errType === 'network' || errType === 'disconnected' || errType === 'server-error') {
              callbacks.setOnlineStatus(
                '⚠️ Lỗi mạng P2P. Hãy kiểm tra kết nối Internet hoặc thử vào lại phòng!',
                'err'
              );
              return;
            }
            if (!net.connected) {
              callbacks.setOnlineStatus(
                `❌ Không tìm thấy phòng ${code}. Hãy chắc chắn Chủ phòng đã tạo phòng!`,
                'err'
              );
            }
          });
        } catch {
          callbacks.setOnlineStatus(`❌ Lỗi khởi tạo kết nối tới phòng ${code}.`, 'err');
        }
      }, 220);

      callbacks.updateHUD();
    }

    function handleNetMessage(msg) {
      if (!msg || typeof msg !== 'object') return;
      const net = state.online;
      if (net.role !== 'host' && net.role !== 'guest') return;

      // Shared messages handled identically for Host and Guest before role branching
      if (msg.t === 'ping') {
        sendNetMessage({ t: 'pong', ts: msg.ts });
        return;
      }
      if (msg.t === 'pong') {
        if (typeof msg.ts === 'number') {
          net.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
          callbacks.updateHUD();
        }
        return;
      }
      if (msg.t === 'profile' && msg.profile) {
        if (net.role === 'host') {
          net.guestProfile = { ...net.guestProfile, ...msg.profile };
        } else {
          net.hostProfile = { ...msg.profile };
        }
        callbacks.updateHUD();
        return;
      }

      if (net.role === 'host') {
        if (msg.t === 'input') {
          // Guest already inverted (dx = -dx, dy = -dy) before sending!
          net.guestInput.dx = Math.max(-1, Math.min(1, Number(msg.dx) || 0));
          net.guestInput.dy = Math.max(-1, Math.min(1, Number(msg.dy) || 0));
          net.guestInput.bias = Math.max(-1, Math.min(1, Number(msg.bias) || 0));
          net.guestInput.autoChase = Boolean(msg.autoChase);
          net.guestInput.manualHold = Boolean(msg.manualHold);
        } else if (msg.t === 'action') {
          if (msg.act === 'begin') {
            callbacks.beginGuestChargeOrSwing(msg.skill, msg.key || 'Space', Number(msg.bias) || 0);
          } else if (msg.act === 'release') {
            callbacks.releaseGuestChargeOrSwing(msg.key || 'Space', Number(msg.bias) || 0);
          }
        } else if (msg.t === 'dash') {
          callbacks.triggerCharDash(state.ai, Number(msg.dx) || 0, Number(msg.dy) || 0, true);
        } else if (msg.t === 'rematch') {
          callbacks.startGame();
          broadcastHostState(true);
        }
        return;
      }

      if (net.role === 'guest') {
        if (msg.t === 'state') {
          applyHostStateSnapshot(msg);
        } else if (msg.t === 'fx') {
          if (msg.ev) applyNetFxEvents(msg.ev);
          if (msg.sfx) applyNetSfxList(msg.sfx);
        } else if (msg.t === 'matchOver' && msg.matchOver) {
          if (typeof msg.playerScore === 'number') state.playerScore = msg.playerScore;
          if (typeof msg.aiScore === 'number') state.aiScore = msg.aiScore;
          if (typeof msg.bestRally === 'number') state.bestRallyThisMatch = msg.bestRally;
          if (state.mode !== 'gameover') {
            applyMatchOverPayload(msg.matchOver);
          }
          callbacks.updateHUD();
        }
      }
    }

    function tickOnlinePing() {
      const net = state.online;
      if (state.gameType !== 'online' || !net.connected) return;
      const now = performance.now();
      if (now - net.lastPingSentMs >= 2000) {
        net.lastPingSentMs = now;
        sendNetMessage({ t: 'ping', ts: now });
      }
    }

    function stepGuestInterpolation(dt) {
      const interp = state.online.interp;
      if (!interp || !interp.active) return;
      const alpha = 1 - Math.exp(-26 * dt);
      const snapDistSq = 135 * 135;

      const b = state.ball;
      const bdx = interp.ballX - b.x;
      const bdy = interp.ballY - b.y;
      if (bdx * bdx + bdy * bdy > snapDistSq) {
        b.x = interp.ballX;
        b.y = interp.ballY;
        b.z = interp.ballZ;
      } else {
        b.x += bdx * alpha;
        b.y += bdy * alpha;
        b.z += (interp.ballZ - b.z) * alpha;
      }

      state.player.x += (interp.playerX - state.player.x) * alpha;
      state.player.y += (interp.playerY - state.player.y) * alpha;
      state.ai.x += (interp.aiX - state.ai.x) * alpha;
      state.ai.y += (interp.aiY - state.ai.y) * alpha;

      // Smoothly advance swing animations & power meter timers at native 60 FPS between Host snapshots
      if (state.player.swingTimer > 0) {
        state.player.swingTimer = Math.max(0, state.player.swingTimer - dt);
      }
      if (state.ai.swingTimer > 0) {
        state.ai.swingTimer = Math.max(0, state.ai.swingTimer - dt);
      }
      if (state.player.lastShotTimer > 0) {
        state.player.lastShotTimer = Math.max(0, state.player.lastShotTimer - dt);
      }
      if (state.ai.lastShotTimer > 0) {
        state.ai.lastShotTimer = Math.max(0, state.ai.lastShotTimer - dt);
      }
      if (state.ai.charging) {
        const rampSec =
          (PB.CONSTANTS && PB.CONSTANTS.POWER_ZONES && PB.CONSTANTS.POWER_ZONES.CHARGE_RAMP_SEC) || 0.82;
        state.ai.chargeAmount = Math.min(1, (state.ai.chargeAmount || 0.06) + dt / rampSec);
      }
    }

    function sendGuestInput(force = false) {
      if (!isOnlineGuest() || !state.online.connected) return;
      const now = performance.now();
      const raw = callbacks.getLocalMoveInput();
      // Automatically invert Guest movement vector (dx = -dx, dy = -dy) before sending to Host!
      const inv = getInvertedGuestVector(raw.dx, raw.dy);
      const localBias = callbacks.getDirectionBias();
      const invBias = localBias === 0 ? 0 : -localBias;

      const manualHold = Boolean(state.analogMove.holding);
      const sig = `${inv.dx},${inv.dy},${invBias},${state.autoChase ? 1 : 0},${manualHold ? 1 : 0}`;
      if (!force && sig === state.online.lastSentInputKey && now - state.online.lastInputSendMs < 110) {
        return;
      }
      if (!force && now - state.online.lastInputSendMs < 24) return;

      state.online.lastSentInputKey = sig;
      state.online.lastInputSendMs = now;
      sendNetMessage({
        t: 'input',
        dx: inv.dx,
        dy: inv.dy,
        bias: invBias,
        autoChase: state.autoChase,
        manualHold,
      });
    }

    function buildHostStateSnapshot() {
      const net = state.online;
      const packChar = (c) => ({
        x: Math.round(c.x * 10) / 10,
        y: Math.round(c.y * 10) / 10,
        vx: Math.round(c.vx),
        vy: Math.round(c.vy),
        stamina: Math.round(c.stamina * 10) / 10,
        walkPhase: Math.round(c.walkPhase * 100) / 100,
        handSide: c.handSide,
        tilt: Math.round(c.tilt * 1000) / 1000,
        charging: c.charging,
        chargeAmount: Math.round((c.chargeAmount || 0) * 100) / 100,
        chargeSkill: c.chargeSkill || 'drive',
        lastShotPower: Math.round((c.lastShotPower || 0) * 100) / 100,
        lastShotZone: c.lastShotZone || '',
        lastShotTimer: Math.round((c.lastShotTimer || 0) * 100) / 100,
        swingTimer: Math.round(c.swingTimer * 1000) / 1000,
        swingDuration: Math.round((c.swingDuration || 0.23) * 1000) / 1000,
        swingDir: c.swingDir,
        swingSkill: c.swingSkill,
        swingType: c.swingType || c.swingSkill || 'drive',
        swingSide: c.swingSide === 'backhand' ? 'backhand' : 'forehand',
        hitFlash: Math.round(c.hitFlash * 100) / 100,
        counterAuraTimer: Math.round((c.counterAuraTimer || 0) * 100) / 100,
        dashTimer: Math.round((c.dashTimer || 0) * 100) / 100,
        dashCooldown: Math.round((c.dashCooldown || 0) * 100) / 100,
      });

      const b = state.ball;
      const snapshot = {
        t: 'state',
        seq: ++net.sendSeq,
        mode: state.mode,
        proRules: state.proRules,
        playerScore: state.playerScore,
        aiScore: state.aiScore,
        server: state.server,
        serveSide: state.serveSide,
        serveTargetBox: state.serveTargetBox,
        rally: state.rally,
        rallyShots: state.rallyShots,
        bestRally: state.bestRallyThisMatch,
        player: packChar(state.player),
        ai: packChar(state.ai),
        guestStrikeRange: isBallInSwingReach(state.ai, true),
        ball: {
          x: Math.round(b.x * 10) / 10,
          y: Math.round(b.y * 10) / 10,
          z: Math.round(b.z * 10) / 10,
          vx: Math.round(b.vx),
          vy: Math.round(b.vy),
          vz: Math.round(b.vz),
          curveAccelX: Math.round(b.curveAccelX),
          sliceSpin: b.sliceSpin,
          isServeBall: b.isServeBall,
          shotType: b.shotType,
          shotPower: Math.round(b.shotPower * 100) / 100,
          rotX: Math.round(b.rotX * 100) / 100,
          rotY: Math.round(b.rotY * 100) / 100,
          phase: b.phase,
          bounces: b.bounces,
          trail: b.trail.map((pt) => [
            Math.round(pt.x),
            Math.round(pt.y),
            Math.round(pt.z),
            pt.type,
            pt.phase,
          ]),
        },
        lastSmartTarget: {
          x: Math.round(state.lastSmartTarget.x),
          y: Math.round(state.lastSmartTarget.y),
          color: state.lastSmartTarget.color,
          alpha: Math.round(state.lastSmartTarget.alpha * 100) / 100,
        },
        netShake: Math.round(state.netShake * 100) / 100,
        netCordFlash: {
          alpha: Math.round(state.netCordFlash.alpha * 100) / 100,
          x: Math.round(state.netCordFlash.x),
        },
        kitchenFaultFlash: Math.round(state.kitchenFaultFlash * 100) / 100,
        screenShake: Math.round(state.screenShake * 10) / 10,
      };
      return snapshot;
    }

    function broadcastHostState(force = false) {
      if (!isOnlineHost() || !state.online.connected) return;
      const net = state.online;

      // 1. Flush FX & SFX events over Reliable channel so impacts/popups/sounds never drop!
      if (net.pendingFx.length > 0 || net.pendingSfx.length > 0) {
        const fxPacket = { t: 'fx' };
        if (net.pendingFx.length > 0) {
          fxPacket.ev = net.pendingFx.splice(0, net.pendingFx.length);
        }
        if (net.pendingSfx.length > 0) {
          fxPacket.sfx = net.pendingSfx.splice(0, net.pendingSfx.length);
        }
        sendNetMessage(fxPacket, { unreliable: false });
      }

      // 2. Send matchOver once over Reliable channel
      if (state.mode === 'gameover' && net.lastMatchOver && !net.matchOverSent) {
        net.matchOverSent = true;
        sendNetMessage(
          {
            t: 'matchOver',
            matchOver: net.lastMatchOver,
            playerScore: state.playerScore,
            aiScore: state.aiScore,
            bestRally: state.bestRallyThisMatch,
          },
          { unreliable: false }
        );
      } else if (state.mode !== 'gameover') {
        net.matchOverSent = false;
      }

      const now = performance.now();
      const minInterval = net.transport === 'bc' ? 16 : 30;
      if (!force && now - net.lastStateBroadcastMs < minInterval) return;
      net.lastStateBroadcastMs = now;

      // 3. Send compact, seq-stamped state snapshot over Unreliable channel!
      const snapshot = buildHostStateSnapshot();
      sendNetMessage(snapshot, { unreliable: true });
    }

    function applyHostStateSnapshot(snap) {
      if (!snap || typeof snap !== 'object') return;
      // Drop stale / out-of-order unreliable snapshots so ball never snaps backwards!
      if (typeof snap.seq === 'number') {
        if (snap.seq <= state.online.lastSeq) return;
        state.online.lastSeq = snap.seq;
      }

      const prevMode = state.mode;
      state.mode = snap.mode;
      state.proRules = Boolean(snap.proRules);
      state.playerScore = snap.playerScore;
      state.aiScore = snap.aiScore;
      state.server = snap.server;
      state.serveSide = snap.serveSide;
      if (snap.serveTargetBox) state.serveTargetBox = snap.serveTargetBox;
      state.rally = snap.rally;
      state.rallyShots = snap.rallyShots;
      state.bestRallyThisMatch = snap.bestRally || 0;
      if (snap.hostProfile) state.online.hostProfile = snap.hostProfile;
      state.online.guestStrikeRange = Boolean(snap.guestStrikeRange);

      const interp = state.online.interp;
      const shouldLerp = interp.active && prevMode === 'playing' && snap.mode === 'playing';

      if (snap.player) {
        const { x, y, ...restP } = snap.player;
        Object.assign(state.player, restP);
        interp.playerX = x;
        interp.playerY = y;
        if (!shouldLerp) {
          state.player.x = x;
          state.player.y = y;
        }
      }
      if (snap.ai) {
        const { x, y, ...restA } = snap.ai;
        Object.assign(state.ai, restA);
        interp.aiX = x;
        interp.aiY = y;
        if (!shouldLerp) {
          state.ai.x = x;
          state.ai.y = y;
        }
      }

      if (snap.ball) {
        const b = state.ball;
        interp.ballX = snap.ball.x;
        interp.ballY = snap.ball.y;
        interp.ballZ = snap.ball.z;
        if (!shouldLerp) {
          b.x = snap.ball.x;
          b.y = snap.ball.y;
          b.z = snap.ball.z;
        }
        b.vx = snap.ball.vx;
        b.vy = snap.ball.vy;
        b.vz = snap.ball.vz;
        b.curveAccelX = snap.ball.curveAccelX;
        b.sliceSpin = snap.ball.sliceSpin;
        b.isServeBall = snap.ball.isServeBall;
        b.shotType = snap.ball.shotType;
        b.shotPower = snap.ball.shotPower;
        b.rotX = snap.ball.rotX;
        b.rotY = snap.ball.rotY;
        b.phase = snap.ball.phase;
        b.bounces = snap.ball.bounces;
        b.inStrikeRange = Boolean(snap.guestStrikeRange);
        b.trail = (snap.ball.trail || []).map((t) => ({
          x: t[0],
          y: t[1],
          z: t[2],
          type: t[3],
          phase: t[4],
        }));
      }
      interp.active = true;

      if (snap.lastSmartTarget) state.lastSmartTarget = snap.lastSmartTarget;
      if (snap.netShake > state.netShake) state.netShake = snap.netShake;
      if (snap.netCordFlash && snap.netCordFlash.alpha > state.netCordFlash.alpha) {
        state.netCordFlash = snap.netCordFlash;
      }
      if (snap.kitchenFaultFlash > state.kitchenFaultFlash) {
        state.kitchenFaultFlash = snap.kitchenFaultFlash;
      }
      if (snap.screenShake > state.screenShake) state.screenShake = snap.screenShake;

      // Support inline ev/sfx if delivered inside a snapshot (backwards-compatible + unit-test friendly)
      if (snap.ev) applyNetFxEvents(snap.ev);
      if (snap.sfx) applyNetSfxList(snap.sfx);

      if (snap.mode !== 'gameover') {
        if (callbacks.onGuestOverlaysReset) callbacks.onGuestOverlaysReset();
      } else if (prevMode !== 'gameover' && snap.matchOver) {
        applyMatchOverPayload(snap.matchOver);
      }

      callbacks.updateHUD();
      callbacks.updateStaminaAndLiveUI();
    }

    return {
      RTC_CONFIG,
      cleanupOnlineNetwork,
      generateRoomCode,
      normalizeRoomCode,
      queueNetSfx,
      queueNetFx,
      sendNetMessage,
      hostCreateRoom,
      guestJoinRoom,
      handleNetMessage,
      tickOnlinePing,
      stepGuestInterpolation,
      sendGuestInput,
      buildHostStateSnapshot,
      broadcastHostState,
      applyHostStateSnapshot,
      applyNetFxEvents,
    };
  };
})();
