import { fetchServers } from '../engine/net.js';
const KEY = 'backrooms.save.v1';
const $ = (doc, id) => doc?.getElementById?.(id) || null;

function fallbackSave(win) {
  const settings = { sens: 1, sensV2: true, quality: 'medium', vibration: true, sound: true, ping: false, fpsShow: false };
  try { Object.assign(settings, JSON.parse(win.localStorage.getItem(KEY) || '{}')); } catch {}
  return {
    settings: () => settings,
    setSettings(patch) { Object.assign(settings, patch); try { win.localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} return settings; },
    progress() { return { unlocked: ['l0'], notes: {}, deaths: 0, wins: 0 }; }
  };
}

const plural = n => {
  const a = n % 100, b = n % 10;
  return a > 10 && a < 15 ? 'уровней' : b === 1 ? 'уровень' : b > 1 && b < 5 ? 'уровня' : 'уровней';
};
const count = value => Array.isArray(value) ? value.length : Number(value) || 0;
const countNotes = value => Array.isArray(value) ? value.length : value && typeof value === 'object'
  ? Object.values(value).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0)
  : count(value);

export function initTerminal(doc = document, win = globalThis, opts = {}) {
  const g = id => $(doc, id);
  const body = doc.body || { classList: { add() {}, remove() {} } };
  let levels = opts.levels ?? [];
  let save = opts.save ?? fallbackSave(win);
  let selectedId = null;
  let selectedCard = null;
  let toastTimer = 0;
  let toastMode = '';
  const toastEl = g('update-toast');
  const listen = (element, event, callback, options) => element?.addEventListener?.(event, callback, options);
  const setText = (id, value) => { const element = g(id); if (element) element.textContent = String(value); };
  const settings = () => {
    const value = typeof save.settings === 'function' ? save.settings() : save.settings;
    return value || {};
  };
  const setSettings = patch => { try { save.setSettings?.(patch); } catch {} };

  function toast(message, duration = 3200, mode = '') {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastMode = mode;
    win.clearTimeout?.(toastTimer);
    toastTimer = (win.setTimeout || setTimeout)(() => { toastEl.hidden = true; }, duration);
  }
  listen(toastEl, 'click', () => {
    if (toastMode === 'update') win.location.reload();
    else toastEl.hidden = true;
  });

  function isOpen(level, index) {
    if (typeof level.locked === 'boolean') return !level.locked;
    if (typeof save.isUnlocked === 'function') {
      try { return !!save.isUnlocked(level.id); } catch {}
    }
    const progress = save.progress?.() || {};
    const unlocked = progress.unlocked;
    if (Array.isArray(unlocked)) return unlocked.includes(level.id) || index === 0 && unlocked.length === 0;
    return index < Math.max(1, Number(unlocked) || 1);
  }

  function renderStats() {
    const progress = save.progress?.() || {};
    setText('stats-unlocked', count(progress.unlocked));
    setText('stats-notes', countNotes(progress.notes));
    setText('stats-deaths', count(progress.deaths));
    setText('level-count', levels.length ? levels.length + ' ' + plural(levels.length) : '0');
  }

  function renderLevels() {
    const grid = g('level-grid');
    const enter = g('enter-btn');
    if (!grid) return;
    grid.textContent = '';
    selectedId = null;
    selectedCard = null;
    if (!levels.length) {
      const empty = doc.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Новые секторы откроются после прохождения Лобби.';
      grid.appendChild(empty);
      if (enter) { enter.disabled = true; enter.textContent = 'НАЧАТЬ'; }
      return;
    }
    if (enter) { enter.disabled = true; enter.textContent = 'НАЧАТЬ'; }
    levels.forEach((level, index) => {
      const open = isOpen(level, index);
      const name = level.name ?? level.title ?? level.id;
      const card = doc.createElement('button');
      card.type = 'button';
      card.className = 'card' + (open ? '' : ' locked');
      if (card.dataset) card.dataset.id = level.id;
      const title = doc.createElement('b');
      title.textContent = name;
      const meta = doc.createElement('small');
      meta.textContent = open ? 'УРОВЕНЬ ' + index : 'ЗАБЛОКИРОВАН';
      card.appendChild(title);
      card.appendChild(meta);
      listen(card, 'click', () => {
        if (!open) { toast('Уровень заблокирован: пройди предыдущий'); return; }
        if (selectedCard) {
          selectedCard.classList.remove('selected');
          selectedCard.querySelector?.('.badge')?.remove?.();
        }
        card.classList.add('selected');
        selectedCard = card;
        selectedId = level.id;
        const badge = doc.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'ВЫБРАН';
        card.appendChild(badge);
        if (enter) { enter.disabled = false; enter.textContent = 'НАЧАТЬ: ' + name; }
      });
      grid.appendChild(card);
    });
  }

  const syncSettings = () => {
    const value = settings();
    const sensitivity = Math.max(1, Math.min(10, Number(value.sens ?? value.sensitivity ?? 1)));
    const sensInput = g('sens-range'), sensOutput = g('sens-val');
    const quality = g('quality-select'), vibration = g('vibration-check'), sound = g('sound-check');
    const ping = g('ping-check'), fpsShow = g('fps-check');
    if (sensInput) sensInput.value = String(sensitivity);
    if (sensOutput) sensOutput.textContent = sensitivity.toFixed(1);
    if (quality) quality.value = value.quality ?? 'medium';
    if (vibration) vibration.checked = value.vibration !== false;
    if (sound) sound.checked = value.sound !== false;
    if (ping) ping.checked = value.ping === true;
    if (fpsShow) fpsShow.checked = value.fpsShow === true;
    paintSound();
  };

  function openPanel(id) {
    ['level-panel', 'settings-panel', 'network-panel'].forEach(panelId => {
      const panel = g(panelId);
      if (panel) panel.hidden = panelId !== id;
    });
    body.classList.add('in-panel');
  }
  function closePanels() {
    ['level-panel', 'settings-panel', 'network-panel'].forEach(panelId => { const panel = g(panelId); if (panel) panel.hidden = true; });
    body.classList.remove('in-panel');
  }

  listen(g('play-btn'), 'click', () => { renderStats(); renderLevels(); openPanel('level-panel'); });
  let mpTab = 'all', mpQuery = '', mpServers = [], mpPing = null;
const mpRead = k => { try { return JSON.parse(win.localStorage.getItem(k) || '[]'); } catch { return []; } };
const mpWrite = (k, v) => { try { win.localStorage.setItem(k, JSON.stringify(v)); } catch {} };
function mpRow(sv) {
  const row = doc.createElement('div'); row.className = 'mp-row'; row.setAttribute('role', 'row');
  const name = doc.createElement('span'); name.className = 'mp-name';
  const flag = doc.createElement('i'); flag.className = 'mp-flag'; flag.textContent = 'RU';
  const title = doc.createElement('b'); title.textContent = sv.name || sv.id;
  const tags = doc.createElement('span'); tags.className = 'mp-tags';
  ['КООП', '4 MAX'].forEach(t => { const b = doc.createElement('em'); b.textContent = t; tags.appendChild(b); });
  if (sv.private) { const l = doc.createElement('em'); l.className = 'lock'; l.textContent = 'ЗАКРЫТ'; tags.appendChild(l); }
  const fav = doc.createElement('button'); fav.type = 'button'; fav.className = 'mp-fav' + (mpRead('br.mp.fav').includes(sv.id) ? ' on' : ''); fav.textContent = '★'; fav.setAttribute('aria-label', 'В избранное');
  listen(fav, 'click', e => { e.stopPropagation(); const f = mpRead('br.mp.fav'); const i = f.indexOf(sv.id); if (i >= 0) f.splice(i, 1); else f.push(sv.id); mpWrite('br.mp.fav', f); mpRender(); });
  name.append(flag, title, tags, fav);
  const mode = doc.createElement('span'); mode.className = 'mp-mode'; mode.textContent = 'ВЫЖИВАНИЕ';
  const players = doc.createElement('span'); players.className = 'mp-players'; players.textContent = (sv.players || 0) + '/4';
  const ping = doc.createElement('span'); ping.className = 'mp-ping';
  const ms = mpPing == null ? 0 : mpPing;
  ping.dataset.q = ms < 80 ? 'good' : ms < 160 ? 'mid' : 'bad';
  ping.title = ms + ' ms';
  for (let i = 0; i < 4; i++) ping.appendChild(doc.createElement('i'));
  row.append(name, mode, players, ping);
  listen(row, 'click', () => {
    const nick = (g('nick-input')?.value || '').trim() || 'Странник';
    const h = mpRead('br.mp.hist'); const hi = h.indexOf(sv.id); if (hi >= 0) h.splice(hi, 1); h.unshift(sv.id);
    mpWrite('br.mp.hist', h.slice(0, 12));
    win.location.href = './game.html?id=l0&room=' + encodeURIComponent(sv.id) + '&nick=' + encodeURIComponent(nick);
  });
  return row;
}
function mpRender() {
  const list = g('server-list'); if (!list) return;
  const fav = mpRead('br.mp.fav'), hist = mpRead('br.mp.hist');
  let rows = mpServers.slice();
  if (mpTab === 'fav') rows = rows.filter(x => fav.includes(x.id));
  if (mpTab === 'hist') rows = hist.map(id => rows.find(x => x.id === id)).filter(Boolean);
  if (mpQuery) rows = rows.filter(x => String(x.name || x.id).toLowerCase().includes(mpQuery));
  rows.sort((a, b) => (b.players || 0) - (a.players || 0));
  list.textContent = '';
  if (!rows.length) { const e = doc.createElement('div'); e.className = 'mp-empty'; e.textContent = mpServers.length ? 'Ничего не найдено.' : 'Активных серверов нет. Создай комнату.'; list.appendChild(e); }
  rows.forEach(sv => list.appendChild(mpRow(sv)));
  setText('mp-servers', mpServers.length);
  setText('mp-online', mpServers.reduce((sum, x) => sum + (x.players || 0), 0));
}
async function mpLoad() {
  const t0 = performance.now();
  mpServers = await fetchServers();
  mpPing = Math.round(performance.now() - t0);
  mpRender();
}
listen(g('network-btn'), 'click', () => { openPanel('network-panel'); mpLoad(); });
['all', 'fav', 'hist'].forEach(t => listen(g('mp-tab-' + t), 'click', () => {
  mpTab = t;
  ['all', 'fav', 'hist'].forEach(k => g('mp-tab-' + k)?.classList.toggle('active', k === t));
  mpRender();
}));
listen(g('mp-search'), 'input', e => { mpQuery = String(e.currentTarget?.value || '').toLowerCase(); mpRender(); });
listen(g('mp-refresh'), 'click', mpLoad);
listen(g('create-room-btn'), 'click', () => {
  const nick = (g('nick-input')?.value || '').trim() || 'Странник';
  const code = 'R' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const priv = g('mp-private')?.checked ? '&private=1' : '';
  win.location.href = './game.html?id=l0&room=' + code + '&nick=' + encodeURIComponent(nick) + priv;
});
listen(g('join-room-btn'), 'click', () => {
  const code = (g('room-code-input')?.value || '').trim().toUpperCase();
  const nick = (g('nick-input')?.value || '').trim() || 'Странник';
  if (code) win.location.href = './game.html?id=l0&room=' + encodeURIComponent(code) + '&nick=' + encodeURIComponent(nick);
});
listen(g('network-back'), 'click', closePanels);
  listen(g('create-room-btn'), 'click', () => { const nick = (g('nick-input')?.value || '').trim() || 'Странник'; const code = 'R' + Math.random().toString(36).slice(2, 7).toUpperCase(); win.location.href = './game.html?id=l0&room=' + code + '&nick=' + encodeURIComponent(nick); });
  listen(g('join-room-btn'), 'click', () => { const code = (g('room-code-input')?.value || '').trim().toUpperCase(); const nick = (g('nick-input')?.value || '').trim() || 'Странник'; if (code) win.location.href = './game.html?id=l0&room=' + encodeURIComponent(code) + '&nick=' + encodeURIComponent(nick); });
  listen(g('settings-btn'), 'click', () => { syncSettings(); openPanel('settings-panel'); });
  listen(g('level-back'), 'click', closePanels);
  listen(g('settings-back'), 'click', closePanels);
  listen(doc, 'keydown', event => { if (event.key === 'Escape') closePanels(); });
  listen(g('enter-btn'), 'click', () => {
    if (selectedId != null) win.location.href = './game.html?id=' + encodeURIComponent(selectedId);
  });
  listen(g('abyss-card'), 'click', () => { win.location.href = './game.html?id=abyss'; });
  listen(g('exit-btn'), 'click', () => { try { win.close?.(); } catch {} toast('Закрой вкладку браузера, чтобы выйти'); });

  let audioContext = null, terminalGain = null, terminalOscillators = [], firstGestureSeen = false;
  function humApply(enabled) {
    if (!firstGestureSeen) return;
    try {
      const AudioContextClass = win.AudioContext || win.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContext) {
        audioContext = new AudioContextClass();
        terminalGain = audioContext.createGain();
        terminalGain.gain.value = 0;
        const lowpass = audioContext.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 205;
        [
          [56, 'sawtooth', 0.18, -3.4],
          [59.3, 'sine', 0.13, 2.7],
          [83.7, 'triangle', 0.035, -5.2]
        ].forEach(([frequency, type, amplitude, detune]) => {
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          oscillator.type = type;
          oscillator.frequency.value = frequency;
          oscillator.detune.value = detune;
          gain.gain.value = amplitude;
          oscillator.connect(gain);
          gain.connect(lowpass);
          oscillator.start();
          terminalOscillators.push(oscillator);
        });
        lowpass.connect(terminalGain);
        terminalGain.connect(audioContext.destination);
      }
      if (audioContext.state === 'suspended') audioContext.resume();
      terminalGain.gain.setTargetAtTime(enabled ? 0.045 : 0, audioContext.currentTime, 0.24);
    } catch {}
  }
  function paintSound() {
    const button = g('sound-btn');
    const on = settings().sound !== false;
    button?.classList.toggle('muted', !on);
    button?.setAttribute('aria-pressed', String(on));
    humApply(on);
  }
  listen(g('sens-range'), 'input', event => {
    const value = Math.max(1, Math.min(10, Number(event.currentTarget?.value ?? g('sens-range')?.value) || 1));
    setText('sens-val', value.toFixed(1));
    setSettings({ sens: value, sensV2: true });
  });
  listen(g('quality-select'), 'change', event => setSettings({ quality: event.currentTarget.value }));
  listen(g('vibration-check'), 'change', event => setSettings({ vibration: !!event.currentTarget.checked }));
  listen(g('sound-check'), 'change', event => { setSettings({ sound: !!event.currentTarget.checked }); paintSound(); });
  listen(g('ping-check'), 'change', event => setSettings({ ping: !!event.currentTarget.checked }));
  listen(g('fps-check'), 'change', event => setSettings({ fpsShow: !!event.currentTarget.checked }));
  listen(g('sound-btn'), 'click', () => {
    const next = settings().sound === false;
    setSettings({ sound: next });
    const checkbox = g('sound-check');
    if (checkbox) checkbox.checked = next;
    paintSound();
  });

  const firstGesture = () => {
    firstGestureSeen = true;
    humApply(settings().sound !== false);
  };
  listen(doc, 'pointerdown', firstGesture, { once: true });
  listen(doc, 'keydown', firstGesture, { once: true });

  const install = g('install-btn');
  let deferredInstall = null;
  listen(win, 'beforeinstallprompt', event => { event.preventDefault(); deferredInstall = event; });
  listen(win, 'appinstalled', () => { if (install) install.hidden = true; });
  listen(install, 'click', async () => {
    if (deferredInstall) {
      try { deferredInstall.prompt(); await deferredInstall.userChoice; } catch {}
      deferredInstall = null;
    } else toast('Меню браузера: Добавить на главный экран', 4500);
  });
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches && install) install.hidden = true;
    win.navigator?.serviceWorker?.getRegistration?.().then(registration => {
      if (!registration) return;
      listen(registration, 'updatefound', () => {
        const worker = registration.installing;
        listen(worker, 'statechange', () => {
          if (worker.state === 'installed' && win.navigator.serviceWorker.controller) toast('Доступно обновление. Нажми, чтобы применить.', 12000, 'update');
        });
      });
    });
  } catch {}

  const rotateGate = g('rotate-gate');
  const isLandscape = () => win.innerWidth > win.innerHeight || /landscape/.test(win.screen?.orientation?.type || '') || !!win.matchMedia?.('(orientation: landscape)').matches;
  const hideRotateGate = () => { if (rotateGate) rotateGate.hidden = true; };
  if (rotateGate) {
    rotateGate.hidden = isLandscape();
    listen(rotateGate, 'click', hideRotateGate);
    listen(g('rotate-skip'), 'click', event => { event.stopPropagation(); hideRotateGate(); });
    const checkOrientation = () => { if (isLandscape()) hideRotateGate(); };
    listen(win, 'resize', checkOrientation);
    listen(win, 'orientationchange', checkOrientation);
    (win.setTimeout || setTimeout)(hideRotateGate, 4000);
  }

  const pointer = { x: 0, y: 0 };
  let pointerFrame = 0;
  listen(win, 'pointermove', event => {
    pointer.x = (event.clientX / Math.max(1, win.innerWidth) - 0.5) * 2;
    pointer.y = (event.clientY / Math.max(1, win.innerHeight) - 0.5) * 2;
    const raf = win.requestAnimationFrame || (callback => (win.setTimeout || setTimeout)(callback, 16));
    if (!pointerFrame) pointerFrame = raf(() => {
      pointerFrame = 0;
      doc.documentElement?.style?.setProperty('--px', pointer.x.toFixed(3));
      doc.documentElement?.style?.setProperty('--py', pointer.y.toFixed(3));
    });
  }, { passive: true });

  startBackground(doc, win, pointer);
  const session = () => (save.getItem ? save.getItem('session', null) : null);
   const contBtn = g('continue-btn'), newBtn = g('newgame-btn'), nameInput = g('hero-name');
   const syncSession = () => { const se = session(); if (contBtn) contBtn.disabled = !se; if (nameInput && se && se.name) nameInput.value = se.name; };
   listen(contBtn, 'click', () => { const se = session(); if (se) win.location.href = './game.html?id=' + encodeURIComponent(se.level || 'l0'); });
   listen(newBtn, 'click', () => { const name = ((nameInput && nameInput.value) || '').trim() || 'Странник'; save.setItem?.('session', { level: 'l0', name, universe: Date.now(), ts: Date.now() }); win.location.href = './game.html?id=l0&intro=1'; });
   const refresh = () => { renderStats(); renderLevels(); syncSettings(); syncSession(); };
  refresh();
  const raf = win.requestAnimationFrame || (callback => (win.setTimeout || setTimeout)(callback, 16));
  raf(() => raf(() => body.classList.add('ready')));

  if (!opts.levels || !opts.save) {
    Promise.all([
      opts.levels ? null : import('../levels/all.js').catch(() => null),
      opts.save ? null : import('../engine/save.js').catch(() => null)
    ]).then(([registry, saveModule]) => {
      if (registry && Array.isArray(registry.levels)) levels = registry.levels;
      if (saveModule && typeof saveModule.createSave === 'function') { try { save = saveModule.createSave(); } catch {} }
      refresh();
    });
  }
  return { refresh, toast, openPanel, closePanels };
}

async function startBackground(doc, win, pointer) {
  const canvas = gCanvas(doc);
  if (!canvas || win.__bgLoop) return;
  let renderer = null, animationFrame = 0, world = null, scene = null, camera = null;
  let disposed = false;
  let visible = !doc.hidden;
  const onResize = () => {
    if (!renderer || !camera) return;
    const width = Math.max(1, win.innerWidth), height = Math.max(1, win.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const stop = () => {
    if (animationFrame) win.cancelAnimationFrame?.(animationFrame);
    animationFrame = 0;
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stop();
    win.removeEventListener?.('resize', onResize);
    doc.removeEventListener?.('visibilitychange', onVisibilityChange);
    win.removeEventListener?.('pagehide', dispose);
    try { world?.dispose?.(); } catch {}
    try { renderer?.dispose?.(); } catch {}
    win.__bgLoop = false;
    doc.body?.classList.remove('gl-ok');
  };
  const onVisibilityChange = () => {
    visible = !doc.hidden;
    if (!visible) stop();
    else if (!disposed && !animationFrame) animate();
  };

  try {
    const THREE = await import('../vendor/three.module.js');
    if (disposed) return;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#2f2812');
    scene.fog = new THREE.Fog('#2f2812', 10, 56);
    camera = new THREE.PerspectiveCamera(65, 1, 0.1, 80);
    camera.position.set(0, 1.62, 1.8);
    camera.rotation.order = 'YXZ';
    scene.add(new THREE.HemisphereLight('#f0d47a', '#392b13', 1.15));
    scene.add(new THREE.AmbientLight('#fff0c1', 0.34));
    const keyLight = new THREE.PointLight('#ffdf9a', 1.7, 22, 1.6);
    keyLight.position.set(0, 2.7, -9);
    scene.add(keyLight);

    const manual = await import('../world/manual.js');
    if (disposed) { renderer.dispose(); return; }
    world = manual.createManualWorld(THREE, scene, {
      bounds: { w: 24, d: 40 },
      height: 3,
      palette: { wall: '#e8d27a', floor: '#8a7a3a', ceiling: '#b7a98a' }
    });
    world.floor({ x: 0, z: -16, w: 16, d: 40, type: 'carpet' });
    world.ceiling({ x: 0, z: -16, w: 16, d: 40, type: 'ceiling' });
    world.box({ x: -8, z: -16, w: 0.32, h: 3, d: 40, palette: '#c7b65a' });
    world.box({ x: 8, z: -16, w: 0.32, h: 3, d: 40, palette: '#c7b65a' });
    world.box({ x: -5.25, z: -36, w: 5.5, h: 3, d: 0.32, palette: '#c7b65a' });
    world.box({ x: 5.25, z: -36, w: 5.5, h: 3, d: 0.32, palette: '#c7b65a' });
    world.box({ x: 0, z: 4, w: 16, h: 3, d: 0.32, palette: '#c7b65a' });
    [-6, -15, -24, -33].forEach(z => world.lightPanel({ x: 0, z, w: 1.5, d: 0.72 }));
    world.exit({ id: 'terminal-exit', x: 0, z: -35, color: '#7fff9f', data: { kind: 'frame' } });
    world.spawn({ x: 0, z: 1 });
    world.flush();

    onResize();
    win.addEventListener?.('resize', onResize);
    doc.addEventListener?.('visibilitychange', onVisibilityChange);
    win.addEventListener?.('pagehide', dispose, { once: true });
    win.__bgLoop = true;
    doc.body?.classList.add('gl-ok');
    const clock = new THREE.Clock();
    function animate() {
      if (disposed || !visible) return;
      animationFrame = win.requestAnimationFrame(animate);
      const time = clock.getElapsedTime();
      camera.position.x += (pointer.x * 0.22 - camera.position.x) * 0.045;
      camera.position.y = 1.62 + Math.sin(time * 0.42) * 0.012;
      camera.rotation.y += (-pointer.x * 0.07 - camera.rotation.y) * 0.045;
      camera.rotation.x += (-pointer.y * 0.035 - camera.rotation.x) * 0.045;
      world?.update?.(time);
      renderer.render(scene, camera);
    }
    animate();
  } catch {
    dispose();
    doc.body?.classList.remove('gl-ok');
  }
}

function gCanvas(doc) { return doc?.getElementById?.('bg3d') || null; }

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('level-grid')) initTerminal();
