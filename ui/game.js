import { parseId, fatal, gestureUnlock, homeButton } from '../engine/boot.js';
import { createRender } from '../engine/render.js';
import { createGame } from '../engine/game.js';
import { createSave } from '../engine/save.js';
import { createHud } from '../engine/hud.js';
import { createAudio } from '../engine/audio.js';
import { initSwUpdate } from './sw-update.js';
import { levels, byId } from '../levels/all.js';
import { createNet } from '../engine/net.js';
import { createEntity } from '../engine/entity.js';
import { chunkLayout } from '../world/chunkgen.js';

const $ = id => document.getElementById(id);
const JOY_RADIUS = 58;
const LOOK_SCALE = 1;
const touchPointers = new Map();
const pressedControls = new Set();

function isTouchDevice() {
  return 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
}
function readSettings(save) {
  return typeof save.settings === 'function' ? save.settings() : save.settings || {};
}
function vibrate(save) {
  try { if (readSettings(save).vibration && navigator.vibrate) navigator.vibrate(15); } catch {}
}
function enterFullscreen(doc) {
  try {
    const root = doc.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen || root.msRequestFullscreen;
    if (!request) return;
    const result = request.call(root, { navigationUI: 'hide' });
    result?.catch?.(() => {
      try { request.call(root)?.catch?.(() => {}); } catch {}
    });
  } catch {}
}
function setJoyOrigin(x, y) {
  const joystick = $('joystick');
  if (joystick) {
    joystick.style.left = (x - 63) + 'px';
    joystick.style.top = (y - 63) + 'px';
    joystick.hidden = false;
  }
}
function setKnob(dx, dy) {
  const knob = $('joy-knob');
  if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`;
}
function hideJoy() {
  const joystick = $('joystick'), knob = $('joy-knob');
  if (joystick) joystick.hidden = true;
  if (knob) knob.style.transform = 'translate(0px,0px)';
}
function setupTouch(canvas, input, isBlocked = () => false) {
  const split = () => window.innerWidth / 2;
  canvas.addEventListener('pointerdown', event => {
    if (isBlocked() || event.pointerType !== 'touch') return;
    event.preventDefault();
    const left = event.clientX < split();
    touchPointers.set(event.pointerId, { left, x: event.clientX, y: event.clientY, originX: event.clientX, originY: event.clientY });
    if (left) {
      setJoyOrigin(event.clientX, event.clientY);
      input.setJoystick(0, 0);
    }
  }, { passive: false });
  canvas.addEventListener('pointermove', event => {
    if (isBlocked() || event.pointerType !== 'touch') return;
    const pointer = touchPointers.get(event.pointerId);
    if (!pointer) return;
    event.preventDefault();
    if (pointer.left) {
      const dx = event.clientX - pointer.originX;
      const dy = event.clientY - pointer.originY;
      const length = Math.hypot(dx, dy);
      if (length > 0) {
        const magnitude = Math.min(length, JOY_RADIUS) / JOY_RADIUS;
        const capped = Math.min(length, JOY_RADIUS);
        setKnob(dx / length * capped, dy / length * capped);
        input.setJoystick(dx / length * magnitude, dy / length * magnitude);
      }
    } else {
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      input.addLook(dx * LOOK_SCALE, dy * LOOK_SCALE);
    }
  }, { passive: false });
  const release = event => {
    if (event.pointerType !== 'touch') return;
    const pointer = touchPointers.get(event.pointerId);
    if (pointer?.left) { input.setJoystick(0, 0); hideJoy(); }
    touchPointers.delete(event.pointerId);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
}
function bindPointerDown(element, callback) {
  if (!element) return;
  element.addEventListener('pointerdown', event => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const key = `${element.id}:${event.pointerId ?? 'primary'}`;
    if (pressedControls.has(key)) return;
    pressedControls.add(key);
    try { element.setPointerCapture?.(event.pointerId); } catch {}
    callback(event);
  });
  const release = event => {
    const key = `${element.id}:${event.pointerId ?? 'primary'}`;
    pressedControls.delete(key);
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener('lostpointercapture', release);
}
function bindHoldPointer(element, onStart, onEnd) {
  if (!element) return;
  const pointers = new Set();
  element.addEventListener('pointerdown', event => {
    if (event.button !== undefined && event.button !== 0) return;
    if (element.disabled || pointers.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    pointers.add(event.pointerId);
    try { element.setPointerCapture?.(event.pointerId); } catch {}
    onStart(event);
  });
  const release = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    onEnd(event);
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', () => {
    if (!pointers.size) return;
    pointers.clear();
    onEnd();
  });
}

async function main() {
  try {
    const levelId = parseId(location.search) || levels[0]?.id;
    const level = levelId && byId[levelId];
    if (!level) { fatal(document, new Error('уровень не найден: ' + levelId)); return; }

    const THREE = await import('../vendor/three.module.js');
    const canvas = $('game');
    const save = createSave();
    const settings = readSettings(save);
    const render = createRender(THREE, canvas, { quality: settings.quality || 'medium', adaptive: settings.adaptive !== false });
    const hud = createHud(document);
    const audio = createAudio({ volume: settings.sound === false ? 0 : 0.35 });
    const netParams = new URLSearchParams(location.search);
    const netRoom = netParams.get('room');
    const heroNick = netParams.get('nick') || 'Странник';
    const firstRoom = chunkLayout(level.seed || 1, 0, 0).spawn || { x: 8, z: 8 };
    const initialNetworkSpawn = { x: firstRoom.x + 0.5, z: firstRoom.z + 0.5 };
    const net = netRoom ? createNet() : null;
    const remotePlayers = new Map();
    const remoteTrailPositions = new Map();
    let netMonster = null;
    let joinedMessage = null;
    let networkState = net ? 'connecting' : 'offline';
    let networkSpawnApplied = false;
    let networkStateTimer = 0;
    let diagnosticsTimer = 0;
    let noteOpen = false;
    let toastTimer = 0;
    let sprintOn = false;
    let chatOpen = false;
    let chatUnread = 0;
    const chatHistory = [];

    const showOverlay = (id, show) => { const element = $(id); if (element) element.hidden = !show; };
    document.addEventListener('pointerdown', event => {
      const button = event.target?.closest?.('button');
      if (button && button.id !== 'prompt' && button.id !== 'toast' && button.id !== 'update-toast') audio.click();
    }, true);

    const game = createGame({
      render, save, hud, THREE,
      worldModule: await import('../world/manual.js'),
      onState(state, detail) {
        if (state !== 'play' && chatOpen) closeChat();
        showOverlay('pause', state === 'pause' && !noteOpen);
        const rosterPanel = $('net-roster');
        if (rosterPanel) rosterPanel.hidden = !net || state !== 'pause' || noteOpen;
        showOverlay('death', state === 'death');
        showOverlay('win', state === 'win');
        if (state === 'play') showOverlay('settings', false);
        if (state === 'death') {
          const cause = $('death-cause');
          if (cause) cause.textContent = detail?.cause || '';
        }
        document.body.classList.toggle('ui-open', state !== 'play' || noteOpen);
      }
    });

    document.body.classList.add('ui-open');
    if ($('chat-toggle')) $('chat-toggle').hidden = !net;
    function applyNetworkSpawn() {
      if (!joinedMessage || !game.chunkWorld() || networkSpawnApplied) return;
      networkSpawnApplied = true;
      const spawn = joinedMessage.spawn;
      if (!spawn || !Number.isFinite(Number(spawn.x)) || !Number.isFinite(Number(spawn.z))) return;
      let target = { x: Number(spawn.x), z: Number(spawn.z) };
      // Late joiners get a free neighboring cell instead of stacking exactly on the host.
      if (joinedMessage.id !== joinedMessage.host) {
        const world = game.chunkWorld();
        const idSeed = String(joinedMessage.id || '').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
        const offsets = [];
        for (const radius of [1.2, 1.65, 2.1]) {
          for (let index = 0; index < 8; index++) {
            const angle = (index + (idSeed % 8)) * Math.PI / 4;
            offsets.push({ x: target.x + Math.cos(angle) * radius, z: target.z + Math.sin(angle) * radius });
          }
        }
        target = offsets.find(point => world.isFree(point.x, point.z)) || world.playerPos();
      }
      const accepted = game.setNetworkSpawn(target.x, target.z);
      if (!accepted) showToast('Серверная точка занята; использована безопасная точка комнаты', 'system');
    }

    function makeNameTag(text) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, 0, 256, 64);
      x.font = 'bold 28px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#7fff9f'; x.fillText(String(text).slice(0, 16), 128, 32);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
      sp.scale.set(1.6, 0.4, 1); sp.position.y = 2.1;
      return sp;
    }
    const remoteTargets = new Map();
    let remoteRafAlive = true;
    function interpRemote() {
      if (!remoteRafAlive) return;
      for (const [id, mesh] of remotePlayers) {
        const t = remoteTargets.get(id);
        if (!t) continue;
        mesh.position.x += (t.x - mesh.position.x) * 0.25;
        mesh.position.z += (t.z - mesh.position.z) * 0.25;
        mesh.rotation.y += (t.yaw - mesh.rotation.y) * 0.25;
      }
      requestAnimationFrame(interpRemote);
    }
    requestAnimationFrame(interpRemote);
    function updateNetworkStatus() {
      const panel = $('net-status');
      if (!panel || !net) { if (panel) panel.hidden = true; return; }
      panel.hidden = false;
      const roster = net.roster || [];
      const room = $('net-room-code');
      const count = $('net-player-count');
      const role = $('net-role');
      if (room) room.textContent = net.roomCode || netRoom;
      if (count) count.textContent = roster.length + '/4';
      if (role) {
        role.textContent = networkState === 'offline' ? 'НЕТ СВЯЗИ' : networkState === 'connecting' ? 'СВЯЗЬ…' : (net.isHost ? 'ХОСТ' : 'ИГРОК') + ' · ' + heroNick;
      }
    }

    function updateChatStatus() {
      const roster = net?.roster || [];
      const title = $('chat-title');
      const subtitle = $('chat-subtitle');
      const toggle = $('chat-toggle');
      const unread = $('chat-unread');
      if (title) title.textContent = net?.roomCode || 'КОМНАТА';
      if (subtitle) {
        const status = networkState === 'connected' ? 'СВЯЗЬ УСТАНОВЛЕНА' : networkState === 'connecting' ? 'ПОДКЛЮЧЕНИЕ…' : 'НЕТ СВЯЗИ';
        subtitle.textContent = status + ' · ' + roster.length + '/4';
      }
      if (toggle) {
        toggle.disabled = !net || networkState !== 'connected';
        toggle.classList.toggle('active', chatOpen);
        toggle.setAttribute('aria-pressed', String(chatOpen));
        toggle.setAttribute('aria-label', chatOpen ? 'Закрыть чат' : 'Открыть чат');
      }
      if (unread) {
        unread.hidden = chatUnread < 1;
        unread.textContent = chatUnread > 9 ? '9+' : String(chatUnread);
      }
    }

    function appendChatMessage(message) {
      const list = $('chat-messages');
      if (!list) return;
      const own = !!net && message.id === net.selfId;
      const row = document.createElement('article');
      row.className = 'chat-message' + (own ? ' own' : '') + (message.system ? ' system' : '');
      const meta = document.createElement('div');
      meta.className = 'chat-message-meta';
      const sender = document.createElement('strong');
      sender.textContent = message.system ? 'СИСТЕМА' : (message.name || 'Странник');
      const time = document.createElement('time');
      time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      meta.append(sender, time);
      const body = document.createElement('p');
      body.textContent = String(message.text || '').slice(0, 200);
      row.append(meta, body);
      list.appendChild(row);
      chatHistory.push(row);
      while (chatHistory.length > 60) {
        const old = chatHistory.shift();
        old?.remove();
      }
      list.scrollTop = list.scrollHeight;
      if (!chatOpen && !own && !message.system) chatUnread++;
      updateChatStatus();
    }

    function openChat() {
      if (!net || networkState !== 'connected') return;
      chatOpen = true;
      const panel = $('chat-panel');
      if (panel) panel.hidden = false;
      document.body.classList.add('chat-open');
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch {}
      game.input.reset();
      touchPointers.clear();
      hideJoy();
      chatUnread = 0;
      updateChatStatus();
      $('chat-input')?.focus();
      requestAnimationFrame(() => {
        const list = $('chat-messages');
        if (list) list.scrollTop = list.scrollHeight;
      });
    }

    function closeChat() {
      chatOpen = false;
      const panel = $('chat-panel');
      if (panel) panel.hidden = true;
      $('chat-input')?.blur();
      document.body.classList.remove('chat-open');
      updateChatStatus();
    }

    function sendChatMessage(event) {
      event?.preventDefault?.();
      const input = $('chat-input');
      const message = (input?.value || '').trim();
      if (!message || !net || networkState !== 'connected') return;
      net.chat(message.slice(0, 200));
      input.value = '';
      input.focus();
    }

    function renderNetworkRoster(roster = net?.roster || []) {
      const section = $('net-roster');
      const list = $('net-roster-list');
      const count = $('net-roster-count');
      const closeButton = $('net-close-room');
      if (!section || !list || !net) return;
      const players = Array.isArray(roster) ? roster : [];
      if (count) count.textContent = players.length + '/4';
      if (closeButton) closeButton.hidden = !net.isHost;
      list.textContent = '';
      for (const player of players) {
        const row = document.createElement('div');
        row.className = 'net-player-row';
        const name = document.createElement('span');
        name.className = 'net-player-name';
        name.textContent = player.name || 'Странник';
        if (player.host || player.id === net.hostId) {
          const hostBadge = document.createElement('small');
          hostBadge.textContent = 'ХОСТ';
          name.appendChild(hostBadge);
        } else if (player.id === net.selfId) {
          const selfBadge = document.createElement('small');
          selfBadge.textContent = 'ВЫ';
          name.appendChild(selfBadge);
        }
        row.appendChild(name);
        if (net.isHost && player.id !== net.selfId) {
          const actions = document.createElement('div');
          actions.className = 'net-player-actions';
          const addAction = (label, callback) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', callback);
            actions.appendChild(button);
          };
          addAction(player.muted ? 'UNMUTE' : 'MUTE', () => net.mute(player.id));
          addAction('KICK', () => net.kick(player.id));
          addAction('KILL', () => net.kill(player.id));
          row.appendChild(actions);
        } else if (player.muted) {
          const muted = document.createElement('small');
          muted.className = 'net-player-muted';
          muted.textContent = 'ЧАТ ОТКЛЮЧЁН';
          row.appendChild(muted);
        }
        list.appendChild(row);
      }
      section.hidden = !game.paused;
      updateNetworkStatus();
      updateChatStatus();
    }

    if (net) {
      net.join(netRoom, heroNick, initialNetworkSpawn, netParams.get('private') === '1');
      net.events.on('joined', message => {
        networkState = 'connected';
        joinedMessage = message;
        applyNetworkSpawn();
        renderNetworkRoster(message.roster || []);
        updateNetworkStatus();
        updateChatStatus();
        appendChatMessage({ system: true, text: 'Ты подключился к комнате ' + message.room });
        showToast('Комната ' + message.room + ': ' + (message.id === message.host ? 'ты хост' : 'ты игрок'), 'system');
      });
      net.events.on('state', message => {
        if (message.id === net.selfId) return;
        const previous = remoteTrailPositions.get(message.id);
        if (previous) {
          const travelled = Math.hypot(Number(message.x) - previous.x, Number(message.z) - previous.z);
          if (travelled >= 0.82 && travelled < 3) game.addPresenceTrail(Number(message.x), Number(message.z), Number(message.yaw) || 0, 'remote');
        }
        remoteTrailPositions.set(message.id, { x: Number(message.x) || 0, z: Number(message.z) || 0 });
        let mesh = remotePlayers.get(message.id);
        if (!mesh) {
          mesh = new THREE.Group();
          const bodyGeo = THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.28, 1.1, 4, 8) : new THREE.CylinderGeometry(0.28, 0.28, 1.7, 8);
          const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: '#3a3320', roughness: 0.9 }));
          body.position.y = 0.85;
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#4a4028', roughness: 0.9 }));
          head.position.y = 1.62;
          mesh.add(body, head);
          const rp = (net.roster || []).find(p => p.id === message.id);
mesh.add(makeNameTag(rp?.name || 'Странник'));
render.scene.add(mesh);
          remotePlayers.set(message.id, mesh);
        }
        remoteTargets.set(message.id, { x: Number(message.x) || 0, z: Number(message.z) || 0, yaw: Number(message.yaw) || 0 }); if (!mesh.userData.init) { mesh.userData.init = true; mesh.position.set(Number(message.x) || 0, 0, Number(message.z) || 0); mesh.rotation.y = Number(message.yaw) || 0; }
        // yaw интерполируется в interpRemote
      });
      net.events.on('roster', message => {
        const ids = new Set((message.roster || []).map(player => player.id));
        for (const [id, mesh] of [...remotePlayers]) {
          if (!ids.has(id)) {
            render.scene.remove(mesh);
            mesh.traverse(object => {
              object.geometry?.dispose?.();
              if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) { material.map?.dispose?.(); material.dispose?.(); }
            });
            remotePlayers.delete(id);
            remoteTrailPositions.delete(id);
remoteTargets.delete(id);
          }
        }
        renderNetworkRoster(message.roster || []);
      });
      net.events.on('teleport', message => {
        const nextLevel = byId[message.to];
        if (nextLevel) { loadWithWorld(nextLevel); showToast('Телепорт: ' + (nextLevel.name || message.to), 'system'); }
      });
      net.events.on('closed', message => { networkState = 'offline'; closeChat(); updateChatStatus(); showToast(message.reason || 'Комната закрыта', 'danger'); setTimeout(() => { location.href = './index.html'; }, 2200); });
      net.events.on('kicked', message => { networkState = 'offline'; closeChat(); updateChatStatus(); showToast(message.reason || 'Тебя выгнали', 'danger'); setTimeout(() => { location.href = './index.html'; }, 2200); });
      net.events.on('killed', () => game.die('хост ликвидировал тебя'));
      net.events.on('chat', message => appendChatMessage(message));
      net.events.on('offline', () => {
        networkState = 'offline';
        if (chatOpen) closeChat();
        updateNetworkStatus();
        updateChatStatus();
      });
      net.events.on('monster-spawn', message => {
        if (netMonster) return;
        netMonster = createEntity(THREE, render.scene, { x: message.x, z: message.z, speed: 1.8, onKill: () => game.die('бактерия'), onScream: () => audio.scream?.(), onKnock: () => audio.knock?.() });
sysNotify('Сигнатура движения за спиной', 'danger');
      });
      net.events.on('monster-despawn', () => { if (netMonster) { netMonster.dispose(); netMonster = null; } });
      networkStateTimer = setInterval(() => {
        if (!game.running || game.paused) return;
        const position = game.camera.pos();
        net.state(position.x, position.z, game.camera.yaw);
        if (netMonster) netMonster.update(0.1, position, true, game.presenceTarget());
      }, 100);
      game.events.on('exit', ({ next }) => { if (next) net.exit(next); });
      $('chat-form')?.addEventListener('submit', sendChatMessage);
      bindPointerDown($('chat-toggle'), () => chatOpen ? closeChat() : openChat());
      bindPointerDown($('chat-close'), closeChat);
      bindPointerDown($('net-close-room'), () => { if (net.isHost) net.close(); });
      renderNetworkRoster();
      updateChatStatus();
    }
    bindPointerDown($('pause-save'), () => { vibrate(save); const prev = save.getItem ? save.getItem('session', null) : null; save.setItem('session', { level: game.levelId, name: (prev && prev.name) || heroNick, universe: (prev && prev.universe) || Date.now(), ts: Date.now() }); showToast('Сохранено', 'system'); });
     function showToast(message, kind = 'info') {
      const toast = $('toast');
      const label = $('toast-message');
      if (!toast) return;
      if (label) label.textContent = message;
      else toast.textContent = message;
      toast.dataset.kind = kind;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
    }

    function updateQualityInfo() {
      const info = render.performanceInfo;
      const mode = $('quality-mode');
      const effective = $('quality-effective');
      if (mode) mode.textContent = info.mode;
      if (effective) effective.textContent = info.pixelRatio.toFixed(2) + '×' + (info.adaptiveSteps ? ' · −' + info.adaptiveSteps : '');
    }

    function updateDiagnostics() {
      const current = readSettings(save);
      hud.setDiagnostics({
        fps: render.fps,
        ping: net ? net.pingMs : null,
        showFps: current.fpsShow === true,
        showPing: current.ping === true
      });
      updateQualityInfo();
      updateNetworkStatus();
    }

    function openNote(lore) {
      noteOpen = true;
      const title = lore?.title || 'Записка';
      const text = lore?.text || 'Текст потерян. Гул лампы отвечает не сразу.';
      const titleNode = $('note-title'), textNode = $('note-text');
      if (titleNode) titleNode.textContent = title;
      if (textNode) textNode.textContent = text;
      showOverlay('note', true);
      document.body.classList.add('ui-open');
      game.pause();
    }
    function closeNote() {
      noteOpen = false;
      showOverlay('note', false);
      if (game.paused) game.resume();
    }
    function closeSettings() {
      showOverlay('settings', false);
      showOverlay('pause', true);
    }
    function applySound() {
      audio.setVolume(readSettings(save).sound === false ? 0 : 0.35);
    }

    bindPointerDown($('pause-resume'), () => {
      vibrate(save);
      enterFullscreen(document);
      showOverlay('settings', false);
      game.resume();
    });
    bindPointerDown($('pause-settings'), () => {
      vibrate(save);
      showOverlay('pause', false);
      showOverlay('settings', true);
    });
    bindPointerDown($('settings-close'), () => { vibrate(save); closeSettings(); });
    bindPointerDown($('pause-fullscreen'), () => { vibrate(save); enterFullscreen(document); });
    bindPointerDown($('pause-btn'), () => { vibrate(save); game.pause(); });
    bindPointerDown($('prompt'), () => {
      vibrate(save);
      if (!game.interact()) showToast('Рядом ничего нет');
    });
    bindPointerDown($('note-close'), () => { vibrate(save); closeNote(); });

    const sprintButton = $('sprint-btn');
    game.events.on('sprint', ({ on }) => {
      sprintOn = !!on;
      sprintButton?.classList.toggle('active', sprintOn);
      const label = $('sprint-label');
      if (label) label.textContent = sprintOn ? 'STOP' : 'RUN';
      sprintButton?.setAttribute('aria-pressed', String(sprintOn));
    });
    bindPointerDown(sprintButton, () => { vibrate(save); game.setSprint(!sprintOn); });

    const arrowButton = $('draw-arrow-btn');
    bindHoldPointer(arrowButton, () => {
      vibrate(save);
      arrowButton.classList.add('active');
      game.setArrowDrawing(true);
    }, () => {
      arrowButton.classList.remove('active');
      game.setArrowDrawing(false);
    });

    bindPointerDown($('use-item-btn'), () => {
      if (!game.useActiveItem()) showToast('Выбери курицу в быстром слоте');
    });
    for (let slot = 0; slot < 12; slot++) {
      const slotElement = $('slot-' + slot);
      bindPointerDown(slotElement, () => {
        game.selectSlot(slot);
        if (slot >= 3) hud.setBackpackOpen(true);
      });
    }
    bindPointerDown($('backpack-toggle'), () => {
      const panel = $('backpack-panel');
      hud.setBackpackOpen(!!panel?.hidden);
    });

    const sensitivity = $('sens-range'), sensitivityValue = $('sens-val');
    const currentSensitivity = Math.min(10, Math.max(1, Number(readSettings(save).sens) || 1));
    if (sensitivity) {
      sensitivity.min = '1';
      sensitivity.max = '10';
      sensitivity.step = '0.1';
      sensitivity.value = String(currentSensitivity);
      if (sensitivityValue) sensitivityValue.textContent = currentSensitivity.toFixed(1);
      sensitivity.addEventListener('input', () => {
        const value = Math.min(10, Math.max(1, Number(sensitivity.value) || 1));
        if (sensitivityValue) sensitivityValue.textContent = value.toFixed(1);
        save.setSettings({ sens: value, sensV2: true });
      });
    }

    const qualitySelect = $('quality-select'), qualityValue = $('quality-val'), adaptiveCheck = $('adaptive-check');
    const quality = readSettings(save).quality || 'medium';
    if (qualitySelect) qualitySelect.value = quality;
    if (qualityValue) qualityValue.textContent = quality;
    if (adaptiveCheck) adaptiveCheck.checked = readSettings(save).adaptive !== false;
    updateQualityInfo();
    qualitySelect?.addEventListener('change', () => {
      const value = qualitySelect.value;
      if (qualityValue) qualityValue.textContent = value;
      save.setSettings({ quality: value });
      render.setQuality(value);
      showToast('Качество графики: ' + value, 'system');
    });
    adaptiveCheck?.addEventListener('change', () => {
      save.setSettings({ adaptive: adaptiveCheck.checked });
      render.setAdaptive(adaptiveCheck.checked);
    });
    const soundCheck = $('game-sound-check'), vibrationCheck = $('game-vibration-check');
    const pingCheck = $('ping-check'), fpsCheck = $('fps-check');
    if (pingCheck) pingCheck.checked = readSettings(save).ping === true;
    if (fpsCheck) fpsCheck.checked = readSettings(save).fpsShow === true;
    pingCheck?.addEventListener('change', () => { save.setSettings({ ping: pingCheck.checked }); updateDiagnostics(); });
    fpsCheck?.addEventListener('change', () => { save.setSettings({ fpsShow: fpsCheck.checked }); updateDiagnostics(); });
    if (soundCheck) soundCheck.checked = readSettings(save).sound !== false;
    if (vibrationCheck) vibrationCheck.checked = readSettings(save).vibration !== false;
    soundCheck?.addEventListener('change', () => { save.setSettings({ sound: soundCheck.checked }); applySound(); });
    vibrationCheck?.addEventListener('change', () => save.setSettings({ vibration: vibrationCheck.checked }));
    render.onAdaptive = message => { showToast(message, 'system'); updateQualityInfo(); };
    diagnosticsTimer = setInterval(updateDiagnostics, 300);
    updateDiagnostics();

    // loadWithWorld живёт в boot-секции ниже
bindPointerDown($('death-retry'), () => {
      loadWithWorld(level);
      showOverlay('death', false);
    });
    bindPointerDown($('win-next'), () => {
      const nextId = game.config?.story?.next;
      const nextLevel = nextId && byId[nextId];
      if (nextLevel) {
        showOverlay('win', false);
        loadWithWorld(nextLevel);
      } else location.href = './index.html';
    });
    homeButton(document);

    setupTouch(canvas, game.input, () => chatOpen);
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    canvas.addEventListener('pointerdown', event => {
      if (chatOpen) return;
      if (event.pointerType === 'mouse' && event.button === 2) {
        event.preventDefault();
        game.setArrowDrawing(true);
        return;
      }
      if (event.pointerType === 'mouse' && event.button === 0 && document.pointerLockElement !== canvas) {
        try { const result = canvas.requestPointerLock(); result?.catch?.(() => {}); } catch {}
      }
    });
    window.addEventListener('pointerup', event => {
      if (event.pointerType === 'mouse' && event.button === 2) game.setArrowDrawing(false);
    });
    window.addEventListener('blur', () => game.setArrowDrawing(false));
    canvas.addEventListener('pointermove', event => {
      if (!chatOpen && event.pointerType === 'mouse' && document.pointerLockElement === canvas) game.input.addLook(event.movementX, event.movementY);
    });
    window.addEventListener('keydown', event => {
      const target = event.target;
      const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
      if (chatOpen) {
        if (event.code === 'Escape') { event.preventDefault(); closeChat(); }
        return;
      }
      if (typing) return;
      if (net && networkState === 'connected' && event.code === 'KeyT' && !event.repeat) {
        event.preventDefault();
        openChat();
        return;
      }
      if (event.code === 'Escape') {
        if (noteOpen) closeNote();
        else if (game.paused) game.resume();
        else game.pause();
      }
      if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
        game.selectSlot(Number(event.code.slice(-1)) - 1);
      }
      game.input.setKey(event.code, true, event.repeat);
    });
    window.addEventListener('keyup', event => {
      const target = event.target;
      const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
      if (!chatOpen && !typing) game.input.setKey(event.code, false);
    });

    game.events.on('level-loaded', ({ config }) => {
      audio.startAmbient(config?.ambient);
      hud.setStats(game.state());
    });
    game.events.on('pause', () => audio.stopAmbient());
    game.events.on('resume', () => audio.startAmbient(game.config?.ambient));
    game.events.on('interact', () => audio.click());
    game.events.on('step', ({ surface }) => audio.step(surface));
    game.events.on('item-taken', ({ add, type }) => {
      hud.setStats(game.state());
      if (type === 'spraycan') { audio.spray(); showToast('Стрелы: +' + (add * 10), 'pickup'); }
      else if (type === 'food') { audio.take(); showToast('Курица: +' + add, 'pickup'); }
      else if (type === 'backpack') { audio.backpack(); hud.setBackpackOpen(true); showToast('Рюкзак найден: открыты 9 слотов', 'pickup'); }
      else { audio.take(); showToast(type === 'water' ? 'Вода: +' + add : 'Предмет добавлен', 'pickup'); }
    });
    game.events.on('inventory-full', () => showToast('Инвентарь заполнен', 'danger'));
    game.events.on('note-taken', ({ lore }) => { audio.note(); hud.setStats(game.state()); showToast('Записка найдена', 'paper'); openNote(lore); });
    game.events.on('food-used', () => { audio.eat(); hud.setStats(game.state()); showToast('Выносливость: +35', 'pickup'); });
     game.events.on('camera-used', ({ dir }) => { audio.click(); showToast('Камера: ближайшая цель — ' + dir, 'system'); });
    game.events.on('arrow-placed', () => audio.arrow());
    game.events.on('arrow-empty', () => showToast('Нет стрелок. Найди баллончик', 'danger'));
    game.events.on('door-open', () => { audio.door(); showToast('Дверь открыта', 'door'); });
    game.events.on('noclip-open', () => { audio.noclip(); showToast('Проход открыт', 'door'); });
    game.events.on('win', () => { audio.stopAmbient(); audio.win(); });
    game.events.on('entity-scream', () => { audio.scream(); sysNotify('Бактерия вышла на охоту', 'danger'); });
     game.events.on('entity-knock', () => { audio.knock(); showToast('Ты слышишь стук…', 'danger'); sysNotify('Стук за стеной', 'danger'); });
     game.events.on('die', () => { audio.stopAmbient(); audio.die(); });

    const bootScreen = $('boot-screen'), bootBar = $('boot-bar'), bootStatus = $('boot-status'), bootEnter = $('boot-enter');
let sysFeedTimer = 0;
function sysNotify(text, kind = 'info') {
  const feed = $('sys-feed'), label = $('sys-feed-text');
  if (!feed || !label) return;
  label.textContent = text;
  feed.dataset.kind = kind;
  feed.hidden = false;
  clearTimeout(sysFeedTimer);
  sysFeedTimer = setTimeout(() => { feed.hidden = true; }, 4200);
}
function bootProgress(p, label) {
  if (bootBar) bootBar.style.width = Math.round(p * 100) + '%';
  if (bootStatus && label) bootStatus.textContent = label;
}
async function prepareWorld(lv, interactive) {
  if (bootScreen) bootScreen.hidden = false;
  if (bootEnter) bootEnter.hidden = true;
  bootProgress(0.15, 'Генерация сектора…');
  await new Promise(r => requestAnimationFrame(r));
  const sessionLevel = net ? { ...lv, chunked: true } : lv;
  game.loadLevel(sessionLevel);
  bootProgress(0.55, 'Построение геометрии…');
  await new Promise(r => requestAnimationFrame(r));
  if (sessionLevel.chunked) {
    const CW = await import('../world/chunkworld.js');
    game.attachChunkWorld(new CW.ChunkWorld(THREE, { seed: sessionLevel.seed || 1, chunkSize: 16, viewDistance: 2, biome: sessionLevel.biome || {} }, render.scene));
    applyNetworkSpawn();
  }
  bootProgress(0.8, 'Компиляция шейдеров…');
  await new Promise(r => requestAnimationFrame(r));
  render.render();
  bootProgress(1, 'Сектор готов');
  if (interactive) { if (bootEnter) bootEnter.hidden = false; }
  else { if (bootScreen) bootScreen.hidden = true; game.start(); }
}
async function loadWithWorld(lv) {
  await prepareWorld(lv, false);
  sysNotify('Переход: ' + (lv.name || lv.id), 'system');
}
bindPointerDown(bootEnter, () => {
  audio.unlock();
  applySound();
  enterFullscreen(document);
  if (bootScreen) bootScreen.hidden = true;
  document.body.classList.remove('ui-open');
  const hint = $('touch-hint');
  if (hint && isTouchDevice()) { hint.hidden = false; setTimeout(() => { hint.hidden = true; }, 6000); }
  game.start();
  sysNotify('Сектор загружен. Найди выход.', 'system');
  if (/[?&]intro=1/.test(location.search)) {
    const wake = $('wake');
    if (wake) { wake.hidden = false; setTimeout(() => { wake.hidden = true; openNote({ title: 'Записка', text: 'Проснись. Не беги по коридорам. Ищи зелёный свет. Еда и вода — в секторах. Сохраняйся через паузу.' }); }, 2200); }
  }
});
prepareWorld(level, true);
initSwUpdate(window, document, 'update-toast');
    window.addEventListener('pagehide', () => {
      if (networkStateTimer) clearInterval(networkStateTimer);
      if (diagnosticsTimer) clearInterval(diagnosticsTimer);
      net?.leave?.();
      if (netMonster) { netMonster.dispose(); netMonster = null; }
      for (const mesh of remotePlayers.values()) {
        render.scene.remove(mesh);
        mesh.traverse(object => {
          object.geometry?.dispose?.();
          if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) { material.map?.dispose?.(); material.dispose?.(); }
        });
      }
      remoteRafAlive = false;
remoteTargets.clear();
remotePlayers.clear();
      remoteTrailPositions.clear();
      game.dispose?.();
      audio.dispose?.();
      render.dispose?.();
      touchPointers.clear();
      pressedControls.clear();
    }, { once: true });
    window.__BR_GAME__ = game;
  } catch (error) {
    fatal(document, error);
  }
}

main();
