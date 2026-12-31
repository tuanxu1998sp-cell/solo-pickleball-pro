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
    const { isBallInSwingReach, getSpeedMultForStamina, clampAthletePosition } = rules;
    const { createEmptyStats } = stateMod;
    const C = PB.CONSTANTS || {};

    const STUN_SERVERS = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];

    // Cấu hình TURN server (Metered.ca Asia Relay) để vượt NAT/4G nghiêm ngặt:
    const TURN_SERVERS = [
      {
        urls: 'turn:asia.relay.metered.ca:80',
        username: 'a5b9706b27aa5b2bed96d60c',
        credential: 'Jcx/75wnhGTwIwa3',
      },
      {
        urls: 'turn:asia.relay.metered.ca:80?transport=tcp',
        username: 'a5b9706b27aa5b2bed96d60c',
        credential: 'Jcx/75wnhGTwIwa3',
      },
      {
        urls: 'turn:asia.relay.metered.ca:443',
        username: 'a5b9706b27aa5b2bed96d60c',
        credential: 'Jcx/75wnhGTwIwa3',
      },
      {
        urls: 'turns:asia.relay.metered.ca:443?transport=tcp',
        username: 'a5b9706b27aa5b2bed96d60c',
        credential: 'Jcx/75wnhGTwIwa3',
      },
    ];

    const validTurnServers = TURN_SERVERS.filter(
      (s) =>
        s &&
        typeof s === 'object' &&
        (typeof s.urls === 'string'
          ? s.urls.trim().length > 0
          : Array.isArray(s.urls) && s.urls.some((u) => typeof u === 'string' && u.trim().length > 0))
    );

    const RTC_CONFIG = {
      debug: 0,
      config: {
        iceServers: [...STUN_SERVERS, ...validTurnServers],
      },
    };

    const MAX_UNAVAILABLE_ID_RETRIES = 2;
    const PING_INTERVAL_MS = 1600;
    const PING_STALE_MS = 4800;
    const ICE_RECONNECT_GRACE_MS = 8000;
    const HANDSHAKE_TIMEOUT_MS = 12000;

    let iceReconnectTimer = null;
    let handshakeTimer = null;
    let helloRetryTimer = null;
    let peerScriptWaitTimer = null;
    let monitoredIcePc = null;
    let monitoredIceHandler = null;
    const lastReliableSwingMs = { player: 0, ai: 0 };

    function waitForPeerLibrary(onReady, onMissing, maxWaitMs = 4500) {
      if (typeof Peer !== 'undefined') {
        onReady();
        return;
      }
      const startMs = performance.now();
      const poll = () => {
        peerScriptWaitTimer = null;
        if (typeof Peer !== 'undefined') {
          onReady();
          return;
        }
        if (performance.now() - startMs >= maxWaitMs) {
          onMissing();
          return;
        }
        peerScriptWaitTimer = setTimeout(poll, 120);
      };
      peerScriptWaitTimer = setTimeout(poll, 120);
    }

    function safeCall(fn) {
      try {
        fn();
      } catch {
        // ignore cleanup/transport errors
      }
    }

    function clearHandshakeTimers() {
      if (handshakeTimer) {
        clearTimeout(handshakeTimer);
        handshakeTimer = null;
      }
      if (helloRetryTimer) {
        clearTimeout(helloRetryTimer);
        helloRetryTimer = null;
      }
      if (peerScriptWaitTimer) {
        clearTimeout(peerScriptWaitTimer);
        peerScriptWaitTimer = null;
      }
    }

    function getConnIceState(conn) {
      if (!conn) return 'none';
      try {
        const pc = conn.peerConnection;
        return pc && pc.iceConnectionState ? pc.iceConnectionState : 'init';
      } catch {
        return 'unknown';
      }
    }

    function clearIceReconnectTimer() {
      if (iceReconnectTimer) {
        clearTimeout(iceReconnectTimer);
        iceReconnectTimer = null;
      }
    }

    function detachIceGraceMonitor() {
      if (monitoredIcePc && monitoredIceHandler) {
        safeCall(() => {
          monitoredIcePc.removeEventListener('iceconnectionstatechange', monitoredIceHandler);
        });
      }
      monitoredIcePc = null;
      monitoredIceHandler = null;
    }

    function attachIceGraceMonitor(conn, expectedRole, disconnectMsg) {
      if (!conn || state.online.transport !== 'peer' || state.online.conn !== conn) return;
      let pc = null;
      try {
        pc = conn.peerConnection;
      } catch {
        pc = null;
      }
      if (!pc || typeof pc.addEventListener !== 'function') return;
      if (monitoredIcePc === pc) return;

      detachIceGraceMonitor();
      clearIceReconnectTimer();

      let hasIceConnected = Boolean(
        state.online.connected ||
          conn.open ||
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
      );

      const onIceStateChange = () => {
        const net = state.online;
        if (
          state.gameType !== 'online' ||
          net.transport !== 'peer' ||
          net.role !== expectedRole ||
          net.conn !== conn
        ) {
          clearIceReconnectTimer();
          return;
        }
        const iceState = pc.iceConnectionState;
        if (iceState === 'new' || iceState === 'checking') {
          return;
        }
        if (iceState === 'connected' || iceState === 'completed') {
          hasIceConnected = true;
          if (iceReconnectTimer) {
            clearIceReconnectTimer();
            net.pingStale = false;
            net.lastPongMs = performance.now();
            if (callbacks.updatePingBadge) callbacks.updatePingBadge();
            callbacks.setOnlineStatus('✅ Kết nối đã ổn định trở lại!', 'ok');
            if (state.mode !== 'start' && callbacks.spawnPopup) {
              callbacks.spawnPopup(
                C.CENTER_X || 320,
                (C.NET_Y || 430) - 28,
                '✅ Kết nối đã ổn định trở lại!',
                '#4ade80',
                0.96,
                { localOnly: true }
              );
            }
          }
          return;
        }

        const wasConnected = hasIceConnected && net.connected;
        if (iceState === 'disconnected') {
          if (!wasConnected) return;
          if (!iceReconnectTimer) {
            net.pingStale = true;
            if (callbacks.updatePingBadge) callbacks.updatePingBadge();
            callbacks.setOnlineStatus('⚠️ Mạng chập chờn, đang thử kết nối lại...', 'err');
            if (state.mode !== 'start' && callbacks.spawnPopup) {
              callbacks.spawnPopup(
                C.CENTER_X || 320,
                (C.NET_Y || 430) - 28,
                '⚠️ Mạng chập chờn, đang thử kết nối lại...',
                '#fbbf24',
                0.94,
                { localOnly: true }
              );
            }
            iceReconnectTimer = setTimeout(() => {
              iceReconnectTimer = null;
              if (
                state.gameType !== 'online' ||
                net.transport !== 'peer' ||
                net.role !== expectedRole ||
                net.conn !== conn
              ) {
                return;
              }
              const curState = pc.iceConnectionState;
              if (curState === 'connected' || curState === 'completed') return;
              handlePeerDisconnect(expectedRole, disconnectMsg);
            }, ICE_RECONNECT_GRACE_MS);
          }
        } else if (iceState === 'failed' || iceState === 'closed') {
          clearIceReconnectTimer();
          if (wasConnected) {
            handlePeerDisconnect(expectedRole, disconnectMsg);
          } else if (iceState === 'failed' && expectedRole === 'guest' && !net.connected) {
            detachIceGraceMonitor();
            callbacks.setOnlineStatus(
              '❌ Kết nối P2P bị chặn (NAT/4G). Hãy thử lại hoặc cấu hình TURN server!',
              'err'
            );
          }
        }
      };

      monitoredIcePc = pc;
      monitoredIceHandler = onIceStateChange;
      safeCall(() => pc.addEventListener('iceconnectionstatechange', onIceStateChange));
    }

    function cleanupOnlineNetwork() {
      const net = state.online;
      clearHandshakeTimers();
      clearIceReconnectTimer();
      detachIceGraceMonitor();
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
      net.inputSeq = 0;
      net.lastInputSeq = 0;
      net.lastSentDx = 0;
      net.lastSentDy = 0;
      net.matchOverSent = false;
      net.localRematchReady = false;
      net.peerRematchReady = false;
      net.guestInput = { dx: 0, dy: 0, bias: 0, autoChase: false, manualHold: false };
      net.pendingSfx = [];
      net.pendingFx = [];
      net.ballHistory = [];
      net.lastSentInputKey = '';
      net.pingMs = null;
      net.lastPingSentMs = 0;
      net.lastPongMs = 0;
      net.pingStale = false;
      net.interp.active = false;
      net.interp.extrapTime = 0;
      net.interp.trailTimer = 0;
      if (callbacks.onHostRoomHidden) callbacks.onHostRoomHidden();
      if (callbacks.updatePingBadge) callbacks.updatePingBadge();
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
      let trimmed = String(raw).trim();
      try {
        if (trimmed.includes('%')) trimmed = decodeURIComponent(trimmed);
      } catch {
        // keep original string if malformed percent-encoding
      }
      const roomMatch = trimmed.match(/[?&#]room=([A-Za-z0-9_-]{3,16})/i);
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

    function isConnReady(c) {
      return Boolean(c && c.open && (!c.dataChannel || c.dataChannel.readyState === 'open'));
    }

    function sendNetMessage(msg, { unreliable = false } = {}) {
      const net = state.online;
      if (net.transport === 'bc' && net.bc) {
        safeCall(() => net.bc.postMessage({ from: net.role, payload: msg }));
      } else if (net.transport === 'peer') {
        const useStateChan = Boolean(unreliable && isConnReady(net.stateConn));
        const targetConn = useStateChan ? net.stateConn : net.conn;
        if (isConnReady(targetConn)) {
          // Backpressure guard on unreliable channel: drop single state/input frame instead of queuing stale lag!
          if (
            unreliable &&
            targetConn.dataChannel &&
            targetConn.dataChannel.bufferedAmount > 16384
          ) {
            return;
          }
          safeCall(() => targetConn.send(msg));
        }
      }
    }

    const SFX_DISPATCH = {
      paddle: (a) => sfx.playPaddleHit(...a),
      bounce: (a) => sfx.playCourtBounce(...a),
      net: (a) => sfx.playNetSound(...a),
      point: (a) => sfx.playPointSound(...a),
      counter: () => sfx.playCounterChime(),
      whoosh: (a) => sfx.playSwingWhoosh(...a),
      trollSfx: (a) => sfx.playTrollSound(...a),
      matchPoint: (a) => sfx.playMatchPointSting && sfx.playMatchPointSting(...a),
    };

    function applyNetSfxList(sfxList) {
      if (!Array.isArray(sfxList)) return;
      const maxSfx = Math.min(sfxList.length, 8);
      for (let i = 0; i < maxSfx; i++) {
        const ev = sfxList[i];
        if (!ev || typeof ev.k !== 'string' || !Object.prototype.hasOwnProperty.call(SFX_DISPATCH, ev.k)) {
          continue;
        }
        const fn = SFX_DISPATCH[ev.k];
        const args = Array.isArray(ev.a) ? ev.a : [];
        safeCall(() => fn(args));
      }
    }

    function applyNetFxEvents(events) {
      if (!Array.isArray(events) || !vfx) return;
      const maxEv = Math.min(events.length, 24);
      for (let i = 0; i < maxEv; i++) {
        const ev = events[i];
        if (!ev || typeof ev.t !== 'string') continue;
        const hasXY = Number.isFinite(ev.x) && Number.isFinite(ev.y);
        if (ev.t === 'impact') {
          if (!hasXY) continue;
          const char = ev.top ? state.ai : state.player;
          vfx.spawnSkillImpactFX(
            ev.sk || 'drive',
            ev.x,
            ev.y,
            Number.isFinite(ev.vx) ? ev.vx : 0,
            Number.isFinite(ev.vy) ? ev.vy : 0,
            {
              chargeBoost: Number.isFinite(ev.cb) ? ev.cb : 0,
              isMegaSmash: Boolean(ev.ms),
              isMisfire: Boolean(ev.mf),
              char,
              isTopSide: Boolean(ev.top),
            }
          );
          // Pure visual hit-stop on Guest for finishing Mega Smash / Sweet-Spot Smash (zero physics drift!)
          if (!ev.mf && Number.isFinite(ev.hs) && ev.hs > 0 && state.mode === 'playing') {
            const hsSec = Math.min(0.045, Math.max(0.025, ev.hs / 1000));
            state.visualHitStopTimer = Math.max(state.visualHitStopTimer || 0, hsSec);
            state.visualHitStopRenderFirst = true;
          }
          // Tactile feedback for Online Guest synced with Mega Smash / Sweet-Spot Smash hit-stop
          if (ev.top && !ev.mf && PB.utils && PB.utils.triggerHaptic) {
            if (ev.ms) {
              PB.utils.triggerHaptic([26, 16, 36]);
            } else if (ev.sk === 'smash' && ev.ss) {
              PB.utils.triggerHaptic([20, 14, 28]);
            } else if (ev.sk === 'smash') {
              PB.utils.triggerHaptic(26);
            } else if (ev.ss) {
              PB.utils.triggerHaptic(14);
            }
          }
        } else if (ev.t === 'bounce') {
          if (!hasXY) continue;
          vfx.spawnBounceSkillFX(
            {
              x: ev.x,
              y: ev.y,
              vx: Number.isFinite(ev.vx) ? ev.vx : 0,
              vy: Number.isFinite(ev.vy) ? ev.vy : 0,
              shotType: ev.sk || 'drive',
            },
            ev.lb || '1/1'
          );
        } else if (ev.t === 'dash') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnDashFX(
            char,
            Number.isFinite(ev.dx) ? ev.dx : 0,
            Number.isFinite(ev.dy) ? ev.dy : 0
          );
        } else if (ev.t === 'counter') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnCounterAuraFX(char, false);
          if (ev.top && PB.utils && PB.utils.triggerHaptic) {
            PB.utils.triggerHaptic([12, 16, 16]);
          }
        } else if (ev.t === 'slash') {
          const char = ev.top ? state.ai : state.player;
          vfx.spawnSliceSlashFX(char, Boolean(ev.top));
        } else if (ev.t === 'swing') {
          const char = ev.top ? state.ai : state.player;
          const dur = Number.isFinite(ev.dur) && ev.dur > 0.02 ? Math.min(1, ev.dur) : 0.23;
          char.swingSkill = ev.sk || 'drive';
          char.swingType = ev.st || ev.sk || 'drive';
          char.swingSide = ev.sd === 'b' || ev.sd === 'backhand' ? 'backhand' : 'forehand';
          char.swingDuration = dur;
          char.swingTimer = dur;
          lastReliableSwingMs[ev.top ? 'ai' : 'player'] = performance.now();
          if (ev.dir === 1 || ev.dir === -1) {
            char.swingDir = ev.dir;
            char.handSide = ev.dir;
          }
        } else if (ev.t === 'ripple') {
          if (!hasXY) continue;
          vfx.spawnRipple(ev.x, ev.y, ev.c || '#e5ff5c', ev.lb || '');
        } else if (ev.t === 'burst') {
          if (!hasXY) continue;
          vfx.spawnParticles(
            ev.x,
            ev.y,
            ev.c || '#ffffff',
            Number.isFinite(ev.n) ? ev.n : 10,
            Number.isFinite(ev.sp) ? ev.sp : 0.85
          );
        } else if (ev.t === 'popup' && callbacks.spawnPopup) {
          if (!hasXY) continue;
          callbacks.spawnPopup(
            ev.x,
            ev.y,
            typeof ev.tx === 'string' ? ev.tx : '',
            ev.c || '#ffffff',
            Number.isFinite(ev.sc) ? ev.sc : 1,
            {
              bouncy: Boolean(ev.bn),
              speaker: ev.sp || null,
              localOnly: true,
            }
          );
        }
      }
    }

    function applyMatchOverPayload(mo) {
      if (!mo || typeof mo !== 'object') return;
      if (mo.stats && typeof mo.stats === 'object') {
        const base = createEmptyStats();
        state.stats = {
          player: { ...base.player, ...(mo.stats.player || {}) },
          ai: { ...base.ai, ...(mo.stats.ai || {}) },
          pointsPlayed: Number.isFinite(mo.stats.pointsPlayed) ? mo.stats.pointsPlayed : 0,
          totalRallySum: Number.isFinite(mo.stats.totalRallySum) ? mo.stats.totalRallySum : 0,
        };
      }
      const guestWon = mo.winner === 'ai';
      const guestName = typeof mo.guestName === 'string' && mo.guestName ? mo.guestName : 'Khách';
      const hostName = typeof mo.hostName === 'string' && mo.hostName ? mo.hostName : 'Chủ phòng';
      const guestScore = Number.isFinite(mo.guestScore) ? mo.guestScore : state.aiScore;
      const hostScore = Number.isFinite(mo.hostScore) ? mo.hostScore : state.playerScore;
      callbacks.triggerMatchOver(
        guestWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI!',
        guestWon ? `${guestName} đã thắng trận Online!` : `${hostName} đã giành chiến thắng!`,
        `Tỉ số chung cuộc: ${guestName} ${guestScore} - ${hostScore} ${hostName}`,
        guestWon
      );
    }

    function onOnlineMatchConnected(peerProfile) {
      const net = state.online;
      clearHandshakeTimers();
      if (net.connected) return;
      net.connected = true;
      net.sendSeq = 0;
      net.lastSeq = 0;
      net.inputSeq = 0;
      net.lastInputSeq = 0;
      net.lastSentDx = 0;
      net.lastSentDy = 0;
      net.matchOverSent = false;
      net.localRematchReady = false;
      net.peerRematchReady = false;
      net.pingMs = null;
      net.lastPingSentMs = 0;
      net.lastPongMs = performance.now();
      net.pingStale = false;
      if (net.role === 'host') {
        if (peerProfile) net.guestProfile = { ...net.guestProfile, ...peerProfile };
        callbacks.setOnlineStatus(
          `✅ ${callbacks.getGuestDisplayName()} đã vào phòng! Đang bắt đầu trận đấu...`,
          'ok'
        );
        if (callbacks.onMatchConnected) callbacks.onMatchConnected('host');
        callbacks.startGame();
        broadcastHostState(true);
        tickOnlinePing();
      } else if (net.role === 'guest') {
        if (peerProfile) net.hostProfile = { ...peerProfile };
        callbacks.setOnlineStatus(
          `✅ [4/4] Đã kết nối với Chủ phòng ${callbacks.getHostDisplayName()}! Kích hoạt Camera Mirror 180°...`,
          'ok'
        );
        if (callbacks.onMatchConnected) callbacks.onMatchConnected('guest');
        callbacks.updateHUD();
        tickOnlinePing();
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
        if (net.bc !== bc) return;
        const data = ev.data;
        if (!data || data.from === 'host') return;
        const msg = data.payload;
        if (!msg) return;
        if (msg.t === 'bc_hello') {
          clearIceReconnectTimer();
          detachIceGraceMonitor();
          net.conn = null;
          net.stateConn = null;
          net.transport = 'bc';
          if (net.peer) {
            const oldPeer = net.peer;
            net.peer = null;
            safeCall(() => oldPeer.destroy());
          }
          sendNetMessage({ t: 'bc_welcome', profile: state.playerProfile });
          onOnlineMatchConnected(msg.profile);
          return;
        }
        handleNetMessage(msg);
      };
    }

    function handlePeerDisconnect(expectedRole, statusMsg) {
      const net = state.online;
      clearHandshakeTimers();
      clearIceReconnectTimer();
      detachIceGraceMonitor();
      if (state.gameType !== 'online' || net.role !== expectedRole) return;
      if (!net.connected && !net.conn) return;
      const prevCode = net.roomCode || net.lastRoomCode || '';
      net.connected = false;
      net.conn = null;
      if (net.stateConn) {
        safeCall(() => net.stateConn.close());
        net.stateConn = null;
      }
      net.pingMs = null;
      net.pingStale = false;
      net.localRematchReady = false;
      net.peerRematchReady = false;
      net.guestInput = { dx: 0, dy: 0, bias: 0, autoChase: false, manualHold: false };
      net.interp.active = false;
      state.player.charging = false;
      state.player.chargeAmount = 0;
      state.player.chargeKeyCode = null;
      state.ai.charging = false;
      state.ai.chargeAmount = 0;
      state.ai.chargeKeyCode = null;
      state.mode = 'start';
      if (callbacks.updatePingBadge) callbacks.updatePingBadge();
      callbacks.openOnlineLobby();
      if (expectedRole === 'guest' && prevCode && callbacks.onGuestDisconnected) {
        callbacks.onGuestDisconnected(prevCode);
      }
      callbacks.setOnlineStatus(statusMsg, 'err');
    }

    function openHostPeer(code, retryCount = 0) {
      const net = state.online;
      if (typeof Peer === 'undefined') {
        callbacks.setOnlineStatus(
          `⏳ [1/3] Phòng ${code}: Đang tải thư viện P2P Online...`,
          'info'
        );
        waitForPeerLibrary(
          () => {
            if (net.role === 'host' && net.roomCode === code && !net.connected && !net.peer) {
              openHostPeer(code, retryCount);
            }
          },
          () => {
            if (net.role === 'host' && net.roomCode === code && !net.connected) {
              callbacks.setOnlineStatus(
                `⚠️ Không tải được thư viện PeerJS. Phòng ${code} chỉ chạy cục bộ (2 tab cùng máy).`,
                'err'
              );
            }
          }
        );
        return;
      }
      safeCall(() => {
        callbacks.setOnlineStatus(
          `⏳ [1/3] Phòng ${code}: Đang kết nối máy chủ P2P...`,
          'info'
        );
        const peer = new Peer(`sppro-v1-${code}`, RTC_CONFIG);
        net.peer = peer;

        clearHandshakeTimers();
        handshakeTimer = setTimeout(() => {
          handshakeTimer = null;
          if (net.peer !== peer || net.connected || net.role !== 'host' || net.roomCode !== code) {
            return;
          }
          if (!peer.open) {
            callbacks.setOnlineStatus(
              `❌ Hết thời gian kết nối máy chủ P2P (12s) cho phòng ${code}. Kiểm tra mạng hoặc bấm Tạo Phòng lại!`,
              'err'
            );
          }
        }, HANDSHAKE_TIMEOUT_MS);

        peer.on('open', () => {
          if (net.peer !== peer) return;
          clearHandshakeTimers();
          if (!net.connected && net.roomCode === code) {
            callbacks.setOnlineStatus(
              `🟢 [2/3] Phòng ${code} đã sẵn sàng Online! Gửi mã hoặc Link cho Khách tham gia...`,
              'ok'
            );
          }
        });
        peer.on('disconnected', () => {
          if (net.peer !== peer || peer.destroyed || net.connected) return;
          callbacks.setOnlineStatus(
            `🔄 Tín hiệu máy chủ P2P chập chờn, đang tự kết nối lại phòng ${code}...`,
            'info'
          );
          safeCall(() => peer.reconnect());
        });
        peer.on('connection', (conn) => {
          if (net.peer !== peer) {
            safeCall(() => conn.close());
            return;
          }
          const isStateChannel = Boolean(conn.metadata && conn.metadata.channel === 'state');
          if (isStateChannel) {
            if (net.stateConn && net.stateConn !== conn) {
              safeCall(() => net.stateConn.close());
            }
            net.stateConn = conn;
            conn.on('data', (msg) => {
              if (net.transport !== 'peer' || net.stateConn !== conn) return;
              handleNetMessage(msg);
            });
            conn.on('close', () => {
              if (net.stateConn === conn) net.stateConn = null;
            });
            conn.on('error', () => {
              if (net.stateConn === conn) net.stateConn = null;
            });
            return;
          }

          if (net.connected) {
            safeCall(() => conn.close());
            return;
          }
          if (net.conn && net.conn !== conn) {
            const staleConn = net.conn;
            net.conn = null;
            safeCall(() => staleConn.close());
          }
          const hostDisconnectMsg =
            '⚠️ Khách (Guest) đã thoát phòng. Tạo phòng mới hoặc chờ kết nối lại!';
          net.conn = conn;
          net.transport = 'peer';
          let welcomeSent = false;
          const sendWelcomeNow = () => {
            if (welcomeSent || net.transport !== 'peer' || net.conn !== conn) return;
            welcomeSent = true;
            safeCall(() => conn.send({ t: 'welcome', profile: state.playerProfile }));
          };

          callbacks.setOnlineStatus(
            `🔗 [3/3] Khách đang vào phòng ${code}, đang mở kênh P2P...`,
            'info'
          );
          attachIceGraceMonitor(conn, 'host', hostDisconnectMsg);

          clearHandshakeTimers();
          handshakeTimer = setTimeout(() => {
            handshakeTimer = null;
            if (net.transport !== 'peer' || net.conn !== conn || net.connected) return;
            const iceSt = getConnIceState(conn);
            callbacks.setOnlineStatus(
              `❌ Khách vào phòng ${code} bị treo quá 12s (ICE: ${iceSt}). Thử vào lại phòng hoặc kiểm tra Wi-Fi/NAT!`,
              'err'
            );
            net.conn = null;
            detachIceGraceMonitor();
            safeCall(() => conn.close());
          }, HANDSHAKE_TIMEOUT_MS);

          if (conn.open) {
            callbacks.setOnlineStatus(
              `🤝 [3/3] Kênh P2P đã mở, đang bắt tay với Khách...`,
              'info'
            );
            sendWelcomeNow();
          }
          conn.on('open', () => {
            if (net.transport !== 'peer' || net.conn !== conn) return;
            attachIceGraceMonitor(conn, 'host', hostDisconnectMsg);
            callbacks.setOnlineStatus(
              `🤝 [3/3] Kênh P2P đã mở, đang bắt tay (welcome/hello)...`,
              'info'
            );
            sendWelcomeNow();
          });
          conn.on('data', (msg) => {
            if (net.transport !== 'peer' || net.conn !== conn) return;
            if (msg && msg.t === 'hello') {
              attachIceGraceMonitor(conn, 'host', hostDisconnectMsg);
              sendWelcomeNow();
              onOnlineMatchConnected(msg.profile);
              return;
            }
            handleNetMessage(msg);
          });
          conn.on('close', () => {
            if (net.transport !== 'peer' || net.conn !== conn) return;
            if (net.connected) {
              handlePeerDisconnect('host', hostDisconnectMsg);
            } else {
              clearHandshakeTimers();
              clearIceReconnectTimer();
              detachIceGraceMonitor();
              net.conn = null;
              callbacks.setOnlineStatus(
                `⚠️ Kênh kết nối với Khách bị đóng trước khi vào trận. Phòng ${code} vẫn đang mở, Khách có thể bấm Vào lại!`,
                'err'
              );
            }
          });
          conn.on('error', (err) => {
            if (net.transport !== 'peer' || net.conn !== conn) return;
            const detail = err && (err.type || err.message) ? ` (${err.type || err.message})` : '';
            if (net.connected) {
              handlePeerDisconnect(
                'host',
                `⚠️ Lỗi kết nối với Khách (Guest)${detail}. Tạo phòng mới hoặc chờ kết nối lại!`
              );
            } else {
              clearHandshakeTimers();
              clearIceReconnectTimer();
              detachIceGraceMonitor();
              net.conn = null;
              callbacks.setOnlineStatus(
                `⚠️ Lỗi mở kênh với Khách${detail}. Phòng ${code} vẫn đang mở!`,
                'err'
              );
            }
          });
        });
        peer.on('error', (err) => {
          if (net.peer !== peer) return;
          const errType = err && err.type ? err.type : '';
          const detail = errType || (err && err.message) || 'unknown';
          if (
            errType === 'unavailable-id' &&
            !net.connected &&
            net.role === 'host' &&
            retryCount < MAX_UNAVAILABLE_ID_RETRIES
          ) {
            clearHandshakeTimers();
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
          clearHandshakeTimers();
          if (errType === 'network' || errType === 'disconnected' || errType === 'server-error') {
            callbacks.setOnlineStatus(
              `⚠️ Mất kết nối máy chủ P2P (${detail}). Kiểm tra mạng Internet hoặc bấm Tạo Phòng Mới!`,
              'err'
            );
            return;
          }
          if (!net.connected) {
            callbacks.setOnlineStatus(
              `⚠️ Lỗi máy chủ P2P (${detail}). Phòng ${net.roomCode} hiện chỉ dùng được 2 tab cùng máy.`,
              'err'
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
      net.lastRoomCode = code;
      callbacks.setOnlineStatus(`⏳ [1/4] Đang tìm phòng ${code} (cục bộ / P2P)...`);

      let connectedLocally = false;

      // 1. Try instant same-browser BroadcastChannel first
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(`solo_pickleball_room_${code}`);
        net.bc = bc;
        bc.onmessage = (ev) => {
          if (net.bc !== bc) return;
          const data = ev.data;
          if (!data || data.from === 'guest') return;
          const msg = data.payload;
          if (!msg) return;
          if (msg.t === 'bc_welcome') {
            connectedLocally = true;
            clearHandshakeTimers();
            clearIceReconnectTimer();
            detachIceGraceMonitor();
            net.conn = null;
            net.stateConn = null;
            net.transport = 'bc';
            if (net.peerFallbackTimer) {
              clearTimeout(net.peerFallbackTimer);
              net.peerFallbackTimer = null;
            }
            if (net.peer) {
              const oldPeer = net.peer;
              net.peer = null;
              safeCall(() => oldPeer.destroy());
            }
            onOnlineMatchConnected(msg.profile);
            return;
          }
          handleNetMessage(msg);
        };
        bc.postMessage({ from: 'guest', payload: { t: 'bc_hello', profile: state.playerProfile } });
      }

      // 2. If not found in same browser after 220ms, connect across the internet via PeerJS!
      // Primary reliable channel opens and completes hello/welcome FIRST; secondary unreliable stateConn
      // opens lazily AFTER primary handshake succeeds so it NEVER collides with or blocks room entry!
      const startGuestPeerConnect = () => {
        if (connectedLocally || net.role !== 'guest' || net.roomCode !== code) return;
        if (typeof Peer === 'undefined') {
          callbacks.setOnlineStatus(`⏳ [1/4] Đang tải thư viện P2P cho phòng ${code}...`);
          waitForPeerLibrary(
            () => {
              if (!connectedLocally && net.role === 'guest' && net.roomCode === code && !net.peer) {
                startGuestPeerConnect();
              }
            },
            () => {
              if (!connectedLocally && net.role === 'guest' && net.roomCode === code) {
                callbacks.setOnlineStatus(
                  `❌ Không tải được thư viện PeerJS để vào phòng ${code}. Hãy kiểm tra mạng Internet!`,
                  'err'
                );
                if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
              }
            }
          );
          return;
        }
        try {
          let handshakeStage = 'open_peer';
          callbacks.setOnlineStatus(`⏳ [1/4] Đang kết nối máy chủ P2P cho phòng ${code}...`);
          const peer = new Peer(undefined, RTC_CONFIG);
          net.peer = peer;

          clearHandshakeTimers();
          handshakeTimer = setTimeout(() => {
            handshakeTimer = null;
            if (net.peer !== peer || net.connected || connectedLocally || net.role !== 'guest') {
              return;
            }
            const iceSt = getConnIceState(net.conn);
            const stageText =
              handshakeStage === 'open_peer'
                ? '1/4 Mở kết nối máy chủ P2P'
                : handshakeStage === 'connecting'
                  ? '2/4 Mở kênh WebRTC tới Chủ phòng'
                  : '3/4 Bắt tay hello/welcome';
            clearIceReconnectTimer();
            detachIceGraceMonitor();
            if (net.conn) {
              const timedOutConn = net.conn;
              net.conn = null;
              safeCall(() => timedOutConn.close());
            }
            callbacks.setOnlineStatus(
              `❌ Hết thời gian kết nối (12s) tại bước [${stageText}] (ICE: ${iceSt}). Thử bấm "Vào lại phòng" hoặc kiểm tra Wi-Fi/NAT!`,
              'err'
            );
            if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
          }, HANDSHAKE_TIMEOUT_MS);

          const openSecondaryStateChannel = () => {
            if (
              net.peer !== peer ||
              net.transport !== 'peer' ||
              !net.connected ||
              net.stateConn ||
              peer.destroyed
            ) {
              return;
            }
            safeCall(() => {
              const stateConn = peer.connect(`sppro-v1-${code}`, {
                reliable: false,
                metadata: { channel: 'state' },
              });
              net.stateConn = stateConn;
              stateConn.on('data', (msg) => {
                if (net.transport !== 'peer' || net.stateConn !== stateConn) return;
                handleNetMessage(msg);
              });
              stateConn.on('close', () => {
                if (net.stateConn === stateConn) net.stateConn = null;
              });
              stateConn.on('error', () => {
                if (net.stateConn === stateConn) net.stateConn = null;
              });
            });
          };

          peer.on('open', () => {
            if (net.peer !== peer || connectedLocally || net.role !== 'guest' || net.roomCode !== code) {
              return;
            }
            handshakeStage = 'connecting';
            callbacks.setOnlineStatus(
              `🔗 [2/4] Đã vào máy chủ P2P, đang gọi phòng ${code}...`
            );
            // Primary Reliable channel opens FIRST for rock-solid cross-device handshake!
            const guestDisconnectMsg = `⚠️ Mất kết nối phòng ${code}. Bấm "Vào lại phòng" để kết nối lại nhanh!`;
            const conn = peer.connect(`sppro-v1-${code}`, {
              reliable: true,
              metadata: { channel: 'reliable' },
            });
            net.conn = conn;
            net.transport = 'peer';
            attachIceGraceMonitor(conn, 'guest', guestDisconnectMsg);

            const sendHelloAndArmRetry = () => {
              if (net.transport !== 'peer' || net.conn !== conn || net.connected) return;
              safeCall(() => conn.send({ t: 'hello', profile: state.playerProfile }));
              if (helloRetryTimer) clearTimeout(helloRetryTimer);
              helloRetryTimer = setTimeout(() => {
                helloRetryTimer = null;
                if (net.transport !== 'peer' || net.conn !== conn || net.connected) return;
                if (conn.open) {
                  safeCall(() => conn.send({ t: 'hello', profile: state.playerProfile }));
                }
              }, 1800);
            };

            const onPrimaryOpen = () => {
              if (net.transport !== 'peer' || net.conn !== conn) return;
              handshakeStage = 'handshake';
              attachIceGraceMonitor(conn, 'guest', guestDisconnectMsg);
              callbacks.setOnlineStatus(
                `🤝 [3/4] Đã mở kênh P2P phòng ${code}, đang bắt tay (hello/welcome)...`
              );
              sendHelloAndArmRetry();
            };

            if (conn.open) {
              onPrimaryOpen();
            }
            conn.on('open', onPrimaryOpen);
            conn.on('data', (msg) => {
              if (net.transport !== 'peer' || net.conn !== conn) return;
              if (msg && msg.t === 'welcome') {
                attachIceGraceMonitor(conn, 'guest', guestDisconnectMsg);
                onOnlineMatchConnected(msg.profile);
                // Lazily open secondary unreliable state channel AFTER primary match is already live!
                setTimeout(openSecondaryStateChannel, 250);
                return;
              }
              handleNetMessage(msg);
            });
            conn.on('close', () => {
              if (net.transport !== 'peer' || net.conn !== conn) return;
              if (net.connected) {
                handlePeerDisconnect('guest', guestDisconnectMsg);
              } else {
                clearHandshakeTimers();
                clearIceReconnectTimer();
                detachIceGraceMonitor();
                net.conn = null;
                callbacks.setOnlineStatus(
                  `❌ Kênh vào phòng ${code} bị đóng trước khi bắt tay xong. Bấm "Vào lại phòng" để thử lại!`,
                  'err'
                );
                if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
              }
            });
            conn.on('error', (err) => {
              if (net.transport !== 'peer' || net.conn !== conn) return;
              const detail = err && (err.type || err.message) ? ` (${err.type || err.message})` : '';
              if (net.connected) {
                handlePeerDisconnect('guest', `${guestDisconnectMsg}${detail}`);
              } else {
                clearHandshakeTimers();
                clearIceReconnectTimer();
                detachIceGraceMonitor();
                callbacks.setOnlineStatus(
                  `❌ Lỗi kênh kết nối vào phòng ${code}${detail}. Kiểm tra lại mã phòng hoặc thử lại!`,
                  'err'
                );
                if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
              }
            });
          });
          peer.on('error', (err) => {
            if (net.peer !== peer) return;
            clearHandshakeTimers();
            const errType = err && err.type ? err.type : '';
            const detail = errType || (err && err.message) || 'unknown';
            if (errType === 'peer-unavailable') {
              callbacks.setOnlineStatus(
                `❌ Sai mã phòng ${code} hoặc Chủ phòng đã đóng phòng!`,
                'err'
              );
              if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
              return;
            }
            if (errType === 'network' || errType === 'disconnected' || errType === 'server-error') {
              callbacks.setOnlineStatus(
                `⚠️ Lỗi mạng P2P (${detail}). Kiểm tra kết nối Internet hoặc bấm "Vào lại phòng"!`,
                'err'
              );
              if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
              return;
            }
            if (!net.connected) {
              callbacks.setOnlineStatus(
                `❌ Không thể vào phòng ${code} (${detail}). Đảm bảo Chủ phòng đã tạo phòng và bấm thử lại!`,
                'err'
              );
              if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
            }
          });
        } catch (err) {
          clearHandshakeTimers();
          const detail = err && err.message ? ` (${err.message})` : '';
          callbacks.setOnlineStatus(`❌ Lỗi khởi tạo kết nối tới phòng ${code}${detail}.`, 'err');
          if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(code);
        }
      };
      net.peerFallbackTimer = setTimeout(startGuestPeerConnect, 220);

      callbacks.updateHUD();
    }

    function reconnectLastRoom() {
      const code = normalizeRoomCode(state.online && state.online.lastRoomCode);
      if (!code || code.length < 3) return false;
      guestJoinRoom(code);
      return true;
    }

    function handleNetMessage(msg) {
      if (!msg || typeof msg !== 'object') return;
      const net = state.online;
      if (net.role !== 'host' && net.role !== 'guest') return;

      // Shared messages handled identically for Host and Guest before role branching
      if (msg.t === 'ping') {
        if (typeof msg.ts === 'number' && Number.isFinite(msg.ts)) {
          sendNetMessage({ t: 'pong', ts: msg.ts }, { unreliable: true });
        }
        return;
      }
      if (msg.t === 'pong') {
        if (typeof msg.ts === 'number' && Number.isFinite(msg.ts)) {
          const now = performance.now();
          const rawRtt = Math.max(1, Math.min(999, Math.round(now - msg.ts)));
          net.pingMs =
            net.pingMs === null ? rawRtt : Math.round(net.pingMs * 0.35 + rawRtt * 0.65);
          net.lastPongMs = now;
          net.pingStale = false;
          if (callbacks.updatePingBadge) callbacks.updatePingBadge();
          else callbacks.updateHUD();
        }
        return;
      }
      if (msg.t === 'profile' && msg.profile && typeof msg.profile === 'object') {
        if (net.role === 'host') {
          net.guestProfile = { ...net.guestProfile, ...msg.profile };
        } else {
          net.hostProfile = { ...msg.profile };
        }
        callbacks.updateHUD();
        return;
      }
      if (msg.t === 'rematch_ready') {
        net.peerRematchReady = true;
        if (net.role === 'host' && net.localRematchReady && state.mode === 'gameover') {
          net.localRematchReady = false;
          net.peerRematchReady = false;
          callbacks.startGame();
          broadcastHostState(true);
        } else if (callbacks.updateRematchUI) {
          callbacks.updateRematchUI();
        }
        return;
      }
      if (msg.t === 'emote' && msg.id && callbacks.onPeerEmote) {
        callbacks.onPeerEmote(msg.id);
        return;
      }

      if (net.role === 'host') {
        if (msg.t === 'input') {
          // Drop stale out-of-order unreliable movement packets
          if (typeof msg.seq === 'number' && Number.isFinite(msg.seq)) {
            if (msg.seq <= net.lastInputSeq) return;
            net.lastInputSeq = msg.seq;
          }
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
          } else if (msg.act === 'cancel') {
            if (callbacks.cancelGuestCharge) callbacks.cancelGuestCharge();
          }
        } else if (msg.t === 'dash') {
          callbacks.triggerCharDash(state.ai, Number(msg.dx) || 0, Number(msg.dy) || 0, true);
        } else if (msg.t === 'rematch') {
          // Backwards-compatible fallback: treat Guest rematch as ready handshake on gameover
          net.peerRematchReady = true;
          if (net.localRematchReady || state.mode !== 'gameover') {
            net.localRematchReady = false;
            net.peerRematchReady = false;
            callbacks.startGame();
            broadcastHostState(true);
          } else if (callbacks.updateRematchUI) {
            callbacks.updateRematchUI();
          }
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
      if (net.lastPingSentMs === 0 || now - net.lastPingSentMs >= PING_INTERVAL_MS) {
        net.lastPingSentMs = now;
        sendNetMessage({ t: 'ping', ts: Math.round(now) }, { unreliable: true });
      }
      if (net.lastPongMs > 0 && now - net.lastPongMs > PING_STALE_MS && !net.pingStale) {
        net.pingStale = true;
        if (callbacks.updatePingBadge) callbacks.updatePingBadge();
        else callbacks.updateHUD();
      }
    }

    function stepGuestInterpolation(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);
      const interp = state.online.interp;
      if (!interp || !interp.active) return;

      const b = state.ball;
      const gravity = C.GRAVITY || 1240;
      const airDrag = C.AIR_DRAG || 0.996;
      const baseSpeed = C.PLAYER_BASE_SPEED || 450;
      const maxTrail = C.MAX_TRAIL_POINTS || 22;
      const speedScale = C.MATCH_SPEED_SCALE || 0.85;
      const simDt = dt * speedScale;

      // Adaptive capped extrapolation window (<= 90ms) eliminates stutter during mobile jitter
      // without ever overshooting wildly on packet drops!
      const pingSec = Math.min(0.16, Math.max(0.02, (state.online.pingMs || 40) / 1000));
      const maxBallExtrap = Math.min(0.09, Math.max(0.055, pingSec * 0.65));
      const prevExtrap = interp.extrapTime || 0;
      interp.extrapTime = prevExtrap + dt;

      if (state.mode === 'playing' && prevExtrap < maxBallExtrap) {
        const stepDt = Math.min(dt, maxBallExtrap - prevExtrap) * speedScale;
        const dragScale = Math.pow(airDrag, stepDt * 60);
        if (interp.ballCurveX) {
          interp.ballVx += interp.ballCurveX * stepDt;
          interp.ballCurveX *= Math.pow(0.97, stepDt * 60);
        }
        interp.ballVx *= dragScale;
        interp.ballVy *= dragScale;
        interp.ballVz -= gravity * stepDt;

        interp.ballX += interp.ballVx * stepDt;
        interp.ballY += interp.ballVy * stepDt;
        interp.ballZ += interp.ballVz * stepDt;
        if (interp.ballZ < 0) {
          interp.ballZ = 0;
          if (interp.ballVz < 0) {
            interp.ballVz = -interp.ballVz * (C.GROUND_RESTITUTION || 0.72);
          }
        }

        // Smooth Host character velocity dead-reckoning (capped at 65ms)
        if (prevExtrap < 0.065) {
          const charDt = Math.min(dt, 0.065 - prevExtrap) * speedScale;
          const nextHost = clampAthletePosition(
            interp.playerX + (interp.playerVx || 0) * charDt,
            interp.playerY + (interp.playerVy || 0) * charDt,
            false
          );
          interp.playerX = nextHost.x;
          interp.playerY = nextHost.y;

          const nextGuest = clampAthletePosition(
            interp.aiX + (interp.aiVx || 0) * charDt,
            interp.aiY + (interp.aiVy || 0) * charDt,
            true
          );
          interp.aiX = nextGuest.x;
          interp.aiY = nextGuest.y;
        }
      }

      // 1. Smoothly blend ball toward physics-extrapolated target (snap only on teleport / serve reset)
      const ballAlpha = 1 - Math.exp(-22 * dt);
      const snapDistSq = 155 * 155;
      const bdx = interp.ballX - b.x;
      const bdy = interp.ballY - b.y;
      if (bdx * bdx + bdy * bdy > snapDistSq) {
        b.x = interp.ballX;
        b.y = interp.ballY;
        b.z = interp.ballZ;
        b.trail.length = 0;
      } else {
        b.x += bdx * ballAlpha;
        b.y += bdy * ballAlpha;
        b.z += (interp.ballZ - b.z) * ballAlpha;
      }

      if (state.mode === 'playing') {
        b.rotX += (b.vx * 0.025) * dt;
        b.rotY += (b.vy * 0.025) * dt;
        // Native 60FPS local ball trail on Guest (recycles point objects -> zero GC!)
        interp.trailTimer = (interp.trailTimer || 0) + dt;
        if (interp.trailTimer >= 0.015) {
          interp.trailTimer = 0;
          if (PB.utils && PB.utils.pushBallTrailPoint) {
            PB.utils.pushBallTrailPoint(b.trail, b, maxTrail);
          } else {
            b.trail.push({ x: b.x, y: b.y, z: b.z, type: b.shotType, phase: b.phase });
            if (b.trail.length > maxTrail) b.trail.shift();
          }
        }
      }

      // 2. Smoothly blend Host character
      const hostAlpha = 1 - Math.exp(-20 * dt);
      const prevHostX = state.player.x;
      const prevHostY = state.player.y;
      state.player.x += (interp.playerX - state.player.x) * hostAlpha;
      state.player.y += (interp.playerY - state.player.y) * hostAlpha;
      state.player.walkPhase += Math.hypot(state.player.x - prevHostX, state.player.y - prevHostY) * 0.14;

      // 3. Local Guest character (state.ai): subtle first-frame input prediction + smooth Host reconciliation
      // Eliminates perceived joystick input lag on mobile while keeping Host 100% authoritative!
      const prevAiX = state.ai.x;
      const prevAiY = state.ai.y;
      if ((state.mode === 'playing' || state.mode === 'serve_ready') && callbacks.getLocalMoveInput) {
        const raw = callbacks.getLocalMoveInput();
        if (raw.dx !== 0 || raw.dy !== 0) {
          const inv = getInvertedGuestVector(raw.dx, raw.dy);
          const speedMult = getSpeedMultForStamina(state.ai.stamina);
          const predSpeed = baseSpeed * speedMult * 0.88;
          let predX = state.ai.x + inv.dx * predSpeed * simDt;
          let predY = state.ai.y + inv.dy * predSpeed * simDt;
          const clamped = clampAthletePosition(predX, predY, true);
          predX = clamped.x;
          predY = clamped.y;
          if (state.mode === 'serve_ready' && state.server === 'ai') {
            const minServeX = state.serveSide > 0 ? C.CENTER_X + 20 : C.COURT_LEFT + 20;
            const maxServeX = state.serveSide > 0 ? C.COURT_RIGHT - 20 : C.CENTER_X - 20;
            const maxServeY = state.proRules ? C.COURT_TOP - 8 : C.COURT_TOP + 32;
            predX = Math.max(minServeX, Math.min(maxServeX, predX));
            predY = Math.max(22, Math.min(maxServeY, predY));
          }
          state.ai.x = predX;
          state.ai.y = predY;
        }
      }

      const aiErrX = interp.aiX - state.ai.x;
      const aiErrY = interp.aiY - state.ai.y;
      const aiErrSq = aiErrX * aiErrX + aiErrY * aiErrY;
      if (aiErrSq > 85 * 85) {
        state.ai.x = interp.aiX;
        state.ai.y = interp.aiY;
      } else {
        const reconcileAlpha = 1 - Math.exp(-(aiErrSq > 28 * 28 ? 22 : 14) * dt);
        state.ai.x += aiErrX * reconcileAlpha;
        state.ai.y += aiErrY * reconcileAlpha;
      }
      state.ai.walkPhase += Math.hypot(state.ai.x - prevAiX, state.ai.y - prevAiY) * 0.14;

      // Smoothly advance swing animations & charge timers at native 60 FPS between Host snapshots (scaled to match speed)
      if (state.player.swingTimer > 0) {
        state.player.swingTimer = Math.max(0, state.player.swingTimer - simDt);
      }
      if (state.ai.swingTimer > 0) {
        state.ai.swingTimer = Math.max(0, state.ai.swingTimer - simDt);
      }
      if (state.player.lastShotTimer > 0) {
        state.player.lastShotTimer = Math.max(0, state.player.lastShotTimer - simDt);
      }
      if (state.ai.lastShotTimer > 0) {
        state.ai.lastShotTimer = Math.max(0, state.ai.lastShotTimer - simDt);
      }
      if (state.ai.charging) {
        const rampSec = (C.POWER_ZONES && C.POWER_ZONES.CHARGE_RAMP_SEC) || 0.82;
        state.ai.chargeAmount = Math.min(1, (state.ai.chargeAmount || 0.06) + simDt / rampSec);
      }
    }

    function quantizeAxis(v) {
      if (!Number.isFinite(v) || Math.abs(v) < 0.03) return 0;
      if (Math.abs(v) >= 0.96) return Math.sign(v);
      return Math.round(v * 20) / 20;
    }

    function sendGuestInput(force = false) {
      if (!isOnlineGuest() || !state.online.connected) return;
      const net = state.online;
      const now = performance.now();
      const raw = callbacks.getLocalMoveInput();
      // Automatically invert Guest movement vector (dx = -dx, dy = -dy) before sending to Host!
      const rawInv = getInvertedGuestVector(raw.dx, raw.dy);
      const invDx = quantizeAxis(rawInv.dx);
      const invDy = quantizeAxis(rawInv.dy);
      const localBias = callbacks.getDirectionBias();
      const invBias = localBias === 0 ? 0 : -localBias;
      const manualHold = Boolean(state.analogMove.holding);

      const isIdle = invDx === 0 && invDy === 0 && !manualHold;
      const wasMoving = net.lastSentDx !== 0 || net.lastSentDy !== 0;
      const stoppedNow = wasMoving && invDx === 0 && invDy === 0;
      const reversedNow =
        (net.lastSentDx !== 0 && invDx !== 0 && net.lastSentDx * invDx < 0) ||
        (net.lastSentDy !== 0 && invDy !== 0 && net.lastSentDy * invDy < 0);

      const sig = `${invDx},${invDy},${invBias},${state.autoChase ? 1 : 0},${manualHold ? 1 : 0}`;
      const elapsed = now - net.lastInputSendMs;

      // Zero bandwidth waste while holding steady on #floatingJoystick or standing idle!
      if (!force && !stoppedNow && !reversedNow) {
        if (sig === net.lastSentInputKey) {
          if (isIdle || elapsed < 280) return;
        } else if (elapsed < 33) {
          return;
        }
      }

      net.lastSentInputKey = sig;
      net.lastInputSendMs = now;
      net.lastSentDx = invDx;
      net.lastSentDy = invDy;

      // Continuous joystick drags travel over unreliable channel (zero HOL blocking!);
      // Stop / forced transitions travel over reliable channel so character never gets stuck moving!
      const useUnreliable = !force && !stoppedNow;
      sendNetMessage(
        {
          t: 'input',
          seq: ++net.inputSeq,
          dx: invDx,
          dy: invDy,
          bias: invBias,
          autoChase: state.autoChase,
          manualHold,
        },
        { unreliable: useUnreliable }
      );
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
        winScore: state.winScore || C.WIN_SCORE || 11,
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
      if (typeof snap.seq === 'number' && Number.isFinite(snap.seq)) {
        if (snap.seq <= state.online.lastSeq) return;
        state.online.lastSeq = snap.seq;
      }

      const prevMode = state.mode;
      if (typeof snap.mode === 'string') state.mode = snap.mode;
      state.proRules = Boolean(snap.proRules);
      if (typeof snap.winScore === 'number' && Number.isFinite(snap.winScore) && snap.winScore > 0) {
        state.winScore = snap.winScore;
      }
      if (Number.isFinite(snap.playerScore)) state.playerScore = snap.playerScore;
      if (Number.isFinite(snap.aiScore)) state.aiScore = snap.aiScore;
      if (snap.server === 'player' || snap.server === 'ai') state.server = snap.server;
      if (snap.serveSide === 1 || snap.serveSide === -1) state.serveSide = snap.serveSide;
      if (
        snap.serveTargetBox &&
        typeof snap.serveTargetBox === 'object' &&
        Number.isFinite(snap.serveTargetBox.minX) &&
        Number.isFinite(snap.serveTargetBox.maxX) &&
        Number.isFinite(snap.serveTargetBox.minY) &&
        Number.isFinite(snap.serveTargetBox.maxY)
      ) {
        state.serveTargetBox = snap.serveTargetBox;
      }
      if (Number.isFinite(snap.rally)) state.rally = snap.rally;
      if (Number.isFinite(snap.rallyShots)) state.rallyShots = snap.rallyShots;
      state.bestRallyThisMatch = Number.isFinite(snap.bestRally) ? snap.bestRally : 0;
      if (snap.hostProfile) state.online.hostProfile = snap.hostProfile;
      state.online.guestStrikeRange = Boolean(snap.guestStrikeRange);

      const interp = state.online.interp;
      const shouldLerpBall = interp.active && prevMode === 'playing' && snap.mode === 'playing';
      const shouldLerpChars =
        interp.active &&
        ((prevMode === 'playing' && snap.mode === 'playing') ||
          (prevMode === 'serve_ready' && snap.mode === 'serve_ready'));
      interp.extrapTime = 0;

      const nowMs = performance.now();
      if (snap.player && Number.isFinite(snap.player.x) && Number.isFinite(snap.player.y)) {
        const { x, y, ...restP } = snap.player;
        const keepPlayerSwing =
          state.player.swingTimer > 0 &&
          (restP.swingTimer || 0) <= 0 &&
          nowMs - lastReliableSwingMs.player < 140;
        const prevPlayerSwing = state.player.swingTimer;
        const prevPlayerSwingDur = state.player.swingDuration;
        Object.assign(state.player, restP);
        if (keepPlayerSwing) {
          state.player.swingTimer = prevPlayerSwing;
          state.player.swingDuration = prevPlayerSwingDur;
        }
        interp.playerX = x;
        interp.playerY = y;
        interp.playerVx = Number.isFinite(restP.vx) ? restP.vx : 0;
        interp.playerVy = Number.isFinite(restP.vy) ? restP.vy : 0;
        if (!shouldLerpChars) {
          state.player.x = x;
          state.player.y = y;
        }
      }
      if (snap.ai && Number.isFinite(snap.ai.x) && Number.isFinite(snap.ai.y)) {
        const { x, y, ...restA } = snap.ai;
        const keepAiSwing =
          state.ai.swingTimer > 0 &&
          (restA.swingTimer || 0) <= 0 &&
          nowMs - lastReliableSwingMs.ai < 140;
        const prevAiSwing = state.ai.swingTimer;
        const prevAiSwingDur = state.ai.swingDuration;
        const smoothAiCharge =
          state.ai.charging &&
          restA.charging &&
          restA.chargeSkill === state.ai.chargeSkill &&
          state.ai.chargeAmount > (restA.chargeAmount || 0) &&
          state.ai.chargeAmount - (restA.chargeAmount || 0) < 0.18;
        const prevAiCharge = state.ai.chargeAmount;
        Object.assign(state.ai, restA);
        if (keepAiSwing) {
          state.ai.swingTimer = prevAiSwing;
          state.ai.swingDuration = prevAiSwingDur;
        }
        if (smoothAiCharge) {
          state.ai.chargeAmount = prevAiCharge;
        }
        interp.aiX = x;
        interp.aiY = y;
        interp.aiVx = Number.isFinite(restA.vx) ? restA.vx : 0;
        interp.aiVy = Number.isFinite(restA.vy) ? restA.vy : 0;
        if (!shouldLerpChars) {
          state.ai.x = x;
          state.ai.y = y;
        }
      }

      if (
        snap.ball &&
        Number.isFinite(snap.ball.x) &&
        Number.isFinite(snap.ball.y) &&
        Number.isFinite(snap.ball.z)
      ) {
        const b = state.ball;
        const prevPhase = b.phase;
        interp.ballX = snap.ball.x;
        interp.ballY = snap.ball.y;
        interp.ballZ = snap.ball.z;
        interp.ballVx = Number.isFinite(snap.ball.vx) ? snap.ball.vx : 0;
        interp.ballVy = Number.isFinite(snap.ball.vy) ? snap.ball.vy : 0;
        interp.ballVz = Number.isFinite(snap.ball.vz) ? snap.ball.vz : 0;
        interp.ballCurveX = Number.isFinite(snap.ball.curveAccelX) ? snap.ball.curveAccelX : 0;
        if (!shouldLerpBall) {
          b.x = snap.ball.x;
          b.y = snap.ball.y;
          b.z = snap.ball.z;
          b.trail.length = 0;
        }
        b.vx = interp.ballVx;
        b.vy = interp.ballVy;
        b.vz = interp.ballVz;
        b.curveAccelX = interp.ballCurveX;
        b.sliceSpin = snap.ball.sliceSpin;
        b.isServeBall = snap.ball.isServeBall;
        b.shotType = snap.ball.shotType;
        b.shotPower = snap.ball.shotPower;
        b.rotX = snap.ball.rotX;
        b.rotY = snap.ball.rotY;
        b.phase = snap.ball.phase;
        b.bounces = snap.ball.bounces;
        b.inStrikeRange = Boolean(snap.guestStrikeRange);
        if (prevPhase !== b.phase) {
          b.trail.length = 0;
        } else if (Array.isArray(snap.ball.trail)) {
          b.trail = snap.ball.trail
            .filter((t) => Array.isArray(t) && Number.isFinite(t[0]) && Number.isFinite(t[1]))
            .slice(-22)
            .map((t) => ({
              x: t[0],
              y: t[1],
              z: Number.isFinite(t[2]) ? t[2] : 0,
              type: t[3] || 'drive',
              phase: t[4] || b.phase,
            }));
        }
      }
      interp.active = true;

      if (
        snap.lastSmartTarget &&
        typeof snap.lastSmartTarget === 'object' &&
        Number.isFinite(snap.lastSmartTarget.x) &&
        Number.isFinite(snap.lastSmartTarget.y) &&
        Number.isFinite(snap.lastSmartTarget.alpha)
      ) {
        state.lastSmartTarget = snap.lastSmartTarget;
      }
      if (Number.isFinite(snap.netShake) && snap.netShake > state.netShake) {
        state.netShake = snap.netShake;
      }
      if (
        snap.netCordFlash &&
        typeof snap.netCordFlash === 'object' &&
        Number.isFinite(snap.netCordFlash.alpha) &&
        Number.isFinite(snap.netCordFlash.x) &&
        snap.netCordFlash.alpha > state.netCordFlash.alpha
      ) {
        state.netCordFlash = snap.netCordFlash;
      }
      if (Number.isFinite(snap.kitchenFaultFlash) && snap.kitchenFaultFlash > state.kitchenFaultFlash) {
        state.kitchenFaultFlash = snap.kitchenFaultFlash;
      }
      if (Number.isFinite(snap.screenShake) && snap.screenShake > state.screenShake) {
        state.screenShake = snap.screenShake;
      }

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
      reconnectLastRoom,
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
