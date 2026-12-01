// Клиент релея. Если RELAY_URL пуст — connect() возвращает null (одиночный режим).
import { RELAY_URL } from '../net/config.js';
import { bus } from '../core/events.js';

export function createNet() {
  const events = bus();
  let ws = null;
  let room = null;
  let nick = null;
  let priv = false;
  let selfId = null;
  let hostId = null;
  let roster = [];
  let closed = false;
  let retry = 0;
  let pingTimer = 0;
  let pingMs = null;

  function stopPing() {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = 0;
  }

  function send(message) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(message));
  }

  function startPing() {
    stopPing();
    pingMs = null;
    const probe = () => {
      if (!ws || ws.readyState !== 1 || closed) return;
      send({ t: 'ping', ts: Date.now() });
    };
    probe();
    pingTimer = setInterval(probe, 3000);
  }

  function connect() {
    if (!RELAY_URL) return null;
    const url = RELAY_URL.replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(room);
    ws = new WebSocket(url);
    ws.onopen = () => {
      retry = 0;
      send({ t: 'join', room, nick, private: priv, spawn: pendingSpawn });
    };
    ws.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.t === 'joined') {
        selfId = message.id;
        hostId = message.host;
        roster = message.roster || [];
        startPing();
        events.emit('joined', message);
      } else if (message.t === 'roster') {
        roster = message.roster || [];
        hostId = message.host;
        events.emit('roster', message);
      } else if (message.t === 'pong') {
        const sentAt = Number(message.ts);
        if (Number.isFinite(sentAt)) {
          pingMs = Math.max(0, Math.round(Date.now() - sentAt));
          events.emit('ping', { ms: pingMs });
        }
      } else if (message.t === 'closed') {
        closed = true;
        stopPing();
        events.emit('closed', message);
      } else if (message.t === 'kicked') {
        closed = true;
        stopPing();
        events.emit('kicked', message);
      } else {
        events.emit(message.t, message);
      }
    };
    ws.onclose = () => {
      stopPing();
      pingMs = null;
      if (!closed && retry < 5) {
        retry++;
        setTimeout(connect, 1200 * retry);
      } else {
        events.emit('offline', {});
      }
    };
    return api;
  }

  let pendingSpawn = null;
  const api = {
    events,
    get selfId() { return selfId; },
    get hostId() { return hostId; },
    get isHost() { return !!selfId && selfId === hostId; },
    get roster() { return roster; },
    get roomCode() { return room; },
    get pingMs() { return pingMs; },
    create(name, isPrivate, nickname, spawn = null) {
      room = 'R' + Math.random().toString(36).slice(2, 7).toUpperCase();
      nick = nickname;
      priv = !!isPrivate;
      pendingSpawn = spawn;
      return connect();
    },
    join(code, nickname, spawn = null, isPrivate = false) {
      room = String(code).toUpperCase();
      nick = nickname;
      priv = false;
      pendingSpawn = spawn;
      return connect();
    },
    state(x, z, yaw) { send({ t: 'state', x, z, yaw }); },
    chat(text) { send({ t: 'chat', text }); },
    exit(to) { send({ t: 'exit', to }); },
    // Legacy position ping remains supported; timestamp probes are sent internally.
    ping(x, z) { send({ t: 'ping', x, z }); },
    note(id) { send({ t: 'note', note: id }); },
    kick(id) { send({ t: 'kick', id }); },
    mute(id) { send({ t: 'mute', id }); },
    kill(id) { send({ t: 'kill', id }); },
    close() { send({ t: 'close' }); },
    leave() {
      closed = true;
      stopPing();
      try { ws?.close(); } catch {}
    }
  };
  return api;
}

export async function fetchServers() {
  if (!RELAY_URL) return [];
  try {
    const response = await fetch(RELAY_URL + '/servers');
    const data = await response.json();
    return data.servers || [];
  } catch {
    return [];
  }
}
