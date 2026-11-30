// BACKROOMS relay: Cloudflare Worker + Durable Objects. Деплой: wrangler deploy.
// Комната = один Durable Object (до 4 игроков). Реестр = список публичных комнат.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/servers') {
      const reg = env.REGISTRY.get(env.REGISTRY.idFromName('registry'));
      return reg.fetch('https://registry/list');
    }
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || 'LOBBY').toUpperCase().slice(0, 12);
      const obj = env.ROOMS.get(env.ROOMS.idFromName(room));
      return obj.fetch(request);
    }
    return new Response('BACKROOMS relay ok', { status: 200 });
  }
};
export class Registry {
  constructor(state) { this.state = state; this.rooms = new Map(); }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/list') {
      const now = Date.now();
      const list = [...this.rooms.values()].filter(r => now - r.ts < 120000 && !r.private && r.players > 0);
      return Response.json({ servers: list });
    }
    if (url.pathname === '/update') {
      const d = await request.json();
      this.rooms.set(d.id, { ...d, ts: Date.now() });
      return Response.json({ ok: true });
    }
    if (url.pathname === '/remove') {
      const d = await request.json();
      this.rooms.delete(d.id);
      return Response.json({ ok: true });
    }
    return new Response('bad', { status: 400 });
  }
}
export class Room {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.players = new Map(); this.host = null; this.closed = false;
    this.private = false; this.level = 'l0'; this.monster = null; this.name = 'Комната';
  }
  async fetch(request) {
    this.code = new URL(request.url).searchParams.get('room') || this.code || 'ROOM';
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const me = this.players.get(ws);
    if (m.t === 'join') {
      for (const [sock] of [...this.players]) { let alive = true; try { alive = sock.readyState === 1; } catch { alive = false; } if (!alive) this.players.delete(sock); }
      if (this.closed && this.players.size === 0) { this.closed = false; this.host = null; }
      if (this.closed) return this.send(ws, { t: 'closed', reason: 'Комната закрыта' });
      if (this.players.size >= 4) return this.send(ws, { t: 'error', msg: 'Комната заполнена (4/4)' });
      const id = 'p' + Math.random().toString(36).slice(2, 8);
      const isHost = this.players.size === 0;
      if (isHost) { this.host = id; this.private = !!m.private; this.name = String(m.name || 'Комната').slice(0, 24); }
      let spawn = null;
      if (isHost) {
        const sx = m.spawn ? Number(m.spawn.x) : NaN;
        const sz = m.spawn ? Number(m.spawn.z) : NaN;
        // The first client computes this from the shared seed's first room.
        if (Number.isFinite(sx) && Number.isFinite(sz) && sx >= 0 && sx < 16 && sz >= 0 && sz < 16) spawn = { x: sx, z: sz };
      } else {
        const others = [...this.players.values()].filter(player => Number.isFinite(player.x) && Number.isFinite(player.z));
        if (others.length) {
          const nearby = others[Math.floor(Math.random() * others.length)];
          spawn = { x: nearby.x, z: nearby.z };
        }
      }
      this.players.set(ws, { id, name: String(m.nick || 'Странник').slice(0, 16), x: spawn ? spawn.x : null, z: spawn ? spawn.z : null, yaw: 0, muted: false, ws });
      this.send(ws, { t: 'joined', id, host: this.host, room: this.roomId(), level: this.level, spawn, roster: this.roster() });
      this.broadcast({ t: 'roster', roster: this.roster(), host: this.host });
      this.registryUpdate();
      return;
    }
    if (!me) return;
    if (m.t === 'state') { me.x = +m.x || 0; me.z = +m.z || 0; me.yaw = +m.yaw || 0; this.broadcast({ t: 'state', id: me.id, x: me.x, z: me.z, yaw: me.yaw }, ws); this.checkIsolation(); if (!this.lastReg || Date.now() - this.lastReg > 5000) { this.lastReg = Date.now(); this.registryUpdate(); } return; }
    if (m.t === 'chat') { if (!me.muted) this.broadcast({ t: 'chat', id: me.id, name: me.name, text: String(m.text || '').slice(0, 200) }); return; }
    if (m.t === 'exit') { this.level = String(m.to || 'l1'); this.broadcast({ t: 'teleport', to: this.level, by: me.name }); this.registryUpdate(); return; }
    if (m.t === 'ping') {
      if (Number.isFinite(Number(m.ts))) { this.send(ws, { t: 'pong', ts: Number(m.ts) }); return; }
      this.broadcast({ t: 'ping', id: me.id, x: +m.x || 0, z: +m.z || 0 });
      return;
    }
    if (m.t === 'note') { this.broadcast({ t: 'note', id: me.id, note: m.note }); return; }
    if (me.id === this.host) {
      if (m.t === 'kick') this.removePlayer(m.id, 'Тебя выгнал хост');
      else if (m.t === 'mute') { const p = this.byId(m.id); if (p) { p.muted = !p.muted; this.broadcast({ t: 'roster', roster: this.roster(), host: this.host }); } }
      else if (m.t === 'kill') this.sendTo(m.id, { t: 'killed', by: 'host' });
      else if (m.t === 'close') this.close('Создатель закрыл комнату');
    }
  }
  async webSocketClose(ws) {
    const me = this.players.get(ws);
    this.players.delete(ws);
    if (!me) return;
    if (me.id === this.host) { this.close('Создатель вышел из сети'); return; }
    this.broadcast({ t: 'roster', roster: this.roster(), host: this.host });
    this.registryUpdate();
  }
  async webSocketError(ws) { this.webSocketClose(ws); }
  roomId() { return this.code || 'ROOM'; }
  byId(id) { return [...this.players.values()].find(p => p.id === id); }
  roster() { return [...this.players.values()].map(p => ({ id: p.id, name: p.name, muted: p.muted, host: p.id === this.host })); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch {} }
  sendTo(id, m) { const p = this.byId(id); if (p) this.send(p.ws, m); }
  broadcast(m, except) { for (const [ws] of this.players) if (ws !== except) this.send(ws, m); }
  removePlayer(id, reason) { const p = this.byId(id); if (p) { this.send(p.ws, { t: 'kicked', reason }); try { p.ws.close(1000, 'kick'); } catch {} this.players.delete(p.ws); this.broadcast({ t: 'roster', roster: this.roster(), host: this.host }); this.registryUpdate(); } }
  close(reason) { this.closed = true; this.broadcast({ t: 'closed', reason }); for (const [ws] of this.players) { try { ws.close(1000, 'closed'); } catch {} } this.players.clear(); this.registryRemove(); }
  registryUpdate() {
    const reg = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('registry'));
    reg.fetch('https://registry/update', { method: 'POST', body: JSON.stringify({ id: this.roomId(), name: this.name, players: this.players.size, private: this.private, level: this.level }) }).catch(() => {});
  }
  registryRemove() {
    const reg = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('registry'));
    reg.fetch('https://registry/remove', { method: 'POST', body: JSON.stringify({ id: this.roomId() }) }).catch(() => {});
  }
  checkIsolation() {
    const ps = [...this.players.values()].filter(player => Number.isFinite(player.x) && Number.isFinite(player.z));
    for (const p of ps) {
      const near = ps.some(o => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 320);
      if (!near && (!this.monster || this.monster.target !== p.id)) {
        const ang = Math.random() * Math.PI * 2, dist = 16 + Math.random() * 16;
        this.monster = { target: p.id, x: p.x + Math.cos(ang) * dist, z: p.z + Math.sin(ang) * dist, until: Date.now() + 12000 };
        this.send(p.ws, { t: 'monster-spawn', x: this.monster.x, z: this.monster.z });
      }
    }
    if (this.monster && Date.now() > this.monster.until) { this.sendTo(this.monster.target, { t: 'monster-despawn' }); this.monster = null; }
  }
}
