// Клиент релея. Если RELAY_URL пуст — connect() возвращает null (одиночный режим).
import { RELAY_URL } from '../net/config.js';
import { bus } from '../core/events.js';
export function createNet() {
  const events = bus();
  let ws = null, room = null, nick = null, priv = false, selfId = null, hostId = null;
  let roster = [], closed = false, retry = 0;
  function connect() {
    if (!RELAY_URL) return null;
    const url = RELAY_URL.replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(room);
    ws = new WebSocket(url);
    ws.onopen = () => { retry = 0; send({ t: 'join', room, nick, private: priv }); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'joined') { selfId = m.id; hostId = m.host; roster = m.roster || []; events.emit('joined', m); }
      else if (m.t === 'roster') { roster = m.roster || []; hostId = m.host; events.emit('roster', m); }
      else if (m.t === 'closed') { closed = true; events.emit('closed', m); }
      else if (m.t === 'kicked') { closed = true; events.emit('kicked', m); }
      else events.emit(m.t, m);
    };
    ws.onclose = () => { if (!closed && retry < 5) { retry++; setTimeout(connect, 1200 * retry); } else events.emit('offline', {}); };
    return api;
  }
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  const api = {
    events,
    get selfId() { return selfId; },
    get hostId() { return hostId; },
    get isHost() { return selfId && selfId === hostId; },
    get roster() { return roster; },
    create(name, isPrivate, nickname) { room = 'R' + Math.random().toString(36).slice(2, 7).toUpperCase(); nick = nickname; priv = !!isPrivate; return connect(); },
    join(code, nickname) { room = String(code).toUpperCase(); nick = nickname; priv = false; return connect(); },
    state(x, z, yaw) { send({ t: 'state', x, z, yaw }); },
    chat(text) { send({ t: 'chat', text }); },
    exit(to) { send({ t: 'exit', to }); },
    ping(x, z) { send({ t: 'ping', x, z }); },
    note(id) { send({ t: 'note', note: id }); },
    kick(id) { send({ t: 'kick', id }); },
    mute(id) { send({ t: 'mute', id }); },
    kill(id) { send({ t: 'kill', id }); },
    close() { send({ t: 'close' }); },
    leave() { closed = true; try { ws?.close(); } catch {} }
  };
  return api;
}
export async function fetchServers() {
  if (!RELAY_URL) return [];
  try { const r = await fetch(RELAY_URL + '/servers'); const d = await r.json(); return d.servers || []; } catch { return []; }
}
