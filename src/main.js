import './style.css';
import './responsive.css';
import { WorldView } from './scene/renderer.js';
import { Simulation, STEP } from '../shared/simulation.js';
import { PRESETS, safeName } from '../shared/world.js';
import { Hud, toolbar } from './hud.js';
import { icon, logo } from './icons.js';
import { Menu } from './menu.js';
import { Sound } from './audio.js';
import { RoomClient } from './network.js';

const storageKey = 'sunline.drive.v1';
function preferences() {
  let base = {
    assist: true,
    limiter: true,
    rain: false,
    low: false,
    color: 0,
    touch: matchMedia('(pointer:coarse)').matches,
    name: 'Driver',
    best: [],
  };
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey));
    if (raw && typeof raw === 'object') {
      for (const k of ['assist', 'limiter', 'low', 'touch', 'rain'])
        if (typeof raw[k] === 'boolean') base[k] = raw[k];
      if (PRESETS[raw.color] && Number.isInteger(raw.color)) base.color = raw.color;
      base.name = safeName(raw.name);
      if (Array.isArray(raw.best))
        base.best = raw.best
          .slice(0, 4)
          .map((n) => (Number.isInteger(n) && n > 0 && n <= 100 ? n : null));
    }
  } catch {}
  return base;
}
const angleCodes = [
  { left: 'KeyZ', right: 'KeyX', rear: 'KeyF' },
  { left: 'KeyN', right: 'KeyM', rear: 'KeyJ' },
];
const actionCodes = {
  Digit1: ['map', 0],
  Digit2: ['map', 1],
  KeyT: ['headlights', 0],
  KeyU: ['headlights', 1],
  KeyB: ['belt', 0],
  KeyQ: ['left', 0],
  KeyE: ['right', 0],
  KeyC: ['camera', 0],
  KeyR: ['gear', 0],
  KeyP: ['park', 0],
  Backspace: ['recover', 0],
  KeyM: ['map', 0],
  KeyG: ['courses', 0],
  KeyH: ['guide', 0],
  KeyV: ['audio', 0],
  Enter: ['belt', 1],
  Comma: ['left', 1],
  Period: ['right', 1],
  KeyK: ['camera', 1],
  Slash: ['gear', 1],
  KeyL: ['park', 1],
};
const movement = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowRight',
  'ArrowLeft',
  'Space',
  'KeyF',
  'KeyZ',
  'KeyX',
  'KeyN',
  'KeyJ',
]);
const stateOf = (sim) => ({
  time: sim.time,
  players: [...sim.players.values()],
  bots: sim.bots,
  walkers: sim.walkers,
  bus: sim.bus,
  rain: sim.rain,
  pin: sim.pin,
});

class Sunline {
  constructor() {
    this.saved = preferences();
    this.paused = false;
    this.split = false;
    this.keys = new Set();
    this.touches = new Map();
    this.sound = new Sound();
    this.menu = new Menu(this);
    this.room = null;
    this.pending = null;
    this.scene = new WorldView(document.getElementById('game'));
    this.root = document.getElementById('hud');
    this.startLocal(false);
    this.setQuality();
    this.events();
    this.previous = performance.now();
    this.drawTime = 0;
    this.frame = this.frame.bind(this);
    this.frame(performance.now());
    const code = new URL(location.href).searchParams.get('room')?.trim().toUpperCase();
    if (code && /^[A-Z2-9]{6}$/.test(code) && location.protocol !== 'file:') {
      this.menu.suggestedCode = code;
      this.menu.open('multiplayer');
    }
  }
  save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.saved));
    } catch {}
  }
  setQuality() {
    this.scene.quality = this.saved.low ? 'low' : 'high';
    this.scene.size();
  }
  startLocal(split) {
    this.room?.leave();
    this.room = null;
    this.split = split;
    this.sim = new Simulation({ rain: this.saved.rain });
    const first = this.saved.color;
    this.sim.add('p1', split ? 'Driver 1' : this.saved.name, first);
    if (split) this.sim.add('p2', 'Driver 2', first === 3 ? 1 : 3);
    for (const p of this.sim.players.values()) {
      p.assist = this.saved.assist;
      p.limiter = this.saved.limiter;
    }
    this.state = stateOf(this.sim);
    this.resetViews();
  }
  resetViews() {
    this.resetKeys();
    this.acc = 0;
    this.scene.views = [];
    this.scene.lastShadow = -1;
    this.redraw = true;
    this.root.classList.toggle('split', this.split);
    this.root.classList.toggle('touchmode', this.saved.touch && !this.split);
    this.root.innerHTML = toolbar();
    this.views = (this.split ? [0, 1] : [0]).map((i) => ({
      p: this.person(i),
      camera: 0,
      look: 0,
      hud: new Hud(this.root, i, this.split),
    }));
    this.updateButtons();
  }
  updateButtons() {
    const q = (sel) => this.root.querySelector(sel);
    const p = this.person();
    if (!p) return;
    const label = p.course >= 0 ? 'Lesson ' + (p.course + 1) : p.destination ? 'Route' : 'Free drive';
    if (q('.mode span').textContent !== label) q('.mode span').textContent = label;
    const room = this.room,
      online = !!room,
      players = this.state.players.length;
    const multi = online
      ? 'Room ' + room.code + ' · ' + players
      : this.split
        ? 'Split screen'
        : 'Multiplayer';
    if (q('.multi span').textContent !== multi) q('.multi span').textContent = multi;
    q('.multi').classList.toggle('online', this.split || online);
    const audio = q('[data-do=audio]');
    if (audio.dataset.state !== String(this.sound.enabled)) {
      audio.dataset.state = String(this.sound.enabled);
      audio.setAttribute('aria-pressed', String(this.sound.enabled));
      audio.innerHTML = icon(this.sound.enabled ? 'sound' : 'mute', 20);
    }
  }
  person(i = 0) {
    return this.room ? this.state.players.find((p) => p.id === this.room.id) : this.state.players[i];
  }
  pause(yes) {
    this.paused = yes;
    this.resetKeys();
    this.sound.hush();
    this.previous = performance.now();
    if (this.room) this.room.action('away', yes);
    this.root.inert = yes;
    if (!yes) document.activeElement?.blur?.();
  }
  resetKeys() {
    this.keys.clear();
    this.touches.clear();
    for (const el of this.root?.querySelectorAll('.pressed') || []) el.classList.remove('pressed');
  }
  send(action, i = 0, value = undefined) {
    if (this.room) {
      this.room.action(action, value);
      return;
    }
    const p = this.person(i);
    if (p) {
      this.sim.action(p.id, action, value);
      this.state.pin = this.sim.pin;
    }
  }
  everyone(action, value) {
    this.send(action, 0, value);
    if (this.split) this.send(action, 1, value);
  }
  inputs(i) {
    const k = this.keys,
      check = (code) => k.has(code);
    const touch = (action) => !i && [...this.touches.values()].includes(action);
    const arrows = i || !this.split;
    return {
      gas: !!((arrows && check('ArrowUp')) || (!i && check('KeyW')) || touch('gas')),
      brake: !!(
        (arrows && check('ArrowDown')) ||
        (!i && (check('KeyS') || check('Space'))) ||
        touch('brake')
      ),
      left: !!((arrows && check('ArrowLeft')) || (!i && check('KeyA')) || touch('left')),
      right: !!((arrows && check('ArrowRight')) || (!i && check('KeyD')) || touch('right')),
      lookLeft: check(angleCodes[i].left) || touch('lookLeft'),
      lookRight: check(angleCodes[i].right) || touch('lookRight'),
    };
  }
  knob(i, code) {
    const p = this.person(i);
    if (!p) return;
    if (p.retry || p.completed) {
      if (code === 'belt' || code === 'retry' || code === 'finish')
        this.send(p.completed ? 'cancel' : 'retry', i);
      return;
    }
    if (code === 'camera') {
      const v = this.views[i];
      v.camera = (v.camera + 1) % 3;
      return;
    }
    this.send(code, i);
  }
  async connect(create) {
    const code = create ? '' : this.menu.el.querySelector('#roomcode').value.trim().toUpperCase();
    const name = safeName(this.menu.el.querySelector('#drivername').value);
    this.saved.name = name;
    this.save();
    this.menu.suggestedCode = code;
    if (!create && !/^[A-Z2-9]{6}$/.test(code)) {
      this.menu.error = 'Enter the six-character code from the host.';
      this.menu.render(true);
      return;
    }
    this.abortRoom();
    this.menu.busy = true;
    this.menu.render(true);
    const connection = new RoomClient(() => {
      if (this.room !== connection) return;
      this.startLocal(false);
      this.menu.open('multiplayer');
      this.menu.error =
        'Disconnected from the room. Your solo drive is ready. Rejoin with the code if the room is still open.';
      this.menu.render();
    });
    this.pending = connection;
    try {
      await connection.join(code, {
        name,
        color: this.saved.color,
        assist: this.saved.assist,
        limiter: this.saved.limiter,
        rain: this.saved.rain,
      });
      if (this.pending !== connection) {
        connection.leave();
        return;
      }
      this.pending = null;
      this.room = connection;
      this.sim = null;
      this.split = false;
      this.menu.busy = false;
      this.state = connection.current;
      this.resetViews();
      this.menu.close();
      if (create) this.menu.open('multiplayer');
    } catch (e) {
      if (connection !== this.pending) return;
      this.abortRoom();
      this.menu.busy = false;
      this.menu.error = e.message;
      this.menu.render(true);
    }
  }
  abortRoom() {
    this.pending?.leave();
    this.pending = null;
  }
  async copyInvite() {
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('room', this.room.code);
    const hint = this.menu.el.querySelector('#copyhint');
    try {
      await navigator.clipboard.writeText(u.toString());
      hint.textContent = 'Invite link copied. ' + u.toString();
    } catch {
      hint.textContent = 'Copy this invite link directly. ' + u.toString();
    }
  }
  command(cmd, i = 0, value) {
    const menu = this.menu;
    if (menu.busy && cmd !== 'close') return;
    if (['pause', 'map', 'courses', 'guide', 'multiplayer', 'settings'].includes(cmd)) {
      menu.open(cmd, i);
      return;
    }
    if (cmd === 'close') {
      menu.close();
      return;
    }
    if (menu.special(cmd, value)) return;
    if (cmd === 'audio') {
      this.sound.toggle(!this.sound.enabled);
      this.updateButtons();
      if (menu.tab) menu.render(true);
      return;
    }
    if (cmd === 'split' || cmd === 'solo' || cmd === 'leave') {
      this.startLocal(cmd === 'split');
      menu.close();
      return;
    }
    if (cmd === 'join' || cmd === 'create') {
      this.connect(cmd === 'create');
      return;
    }
    if (cmd === 'copy') {
      this.copyInvite();
      return;
    }
    if (cmd === 'course' || cmd === 'drive') {
      this.everyone(cmd, Number(value));
      menu.close();
      return;
    }
    if (['navigate', 'cancel', 'share', 'joinPin', 'clearPin'].includes(cmd)) {
      this.send(
        cmd === 'navigate' ? 'destination' : cmd,
        menu.player,
        cmd.endsWith('Pin') ? Number(value) : menu.selected
      );
      if (cmd === 'clearPin') menu.render(true);
      else menu.close();
      return;
    }
    if (cmd === 'rain' && !this.room) {
      if (this.sim.setWeather(!this.saved.rain)) {
        this.saved.rain = this.sim.rain;
        this.state.rain = this.sim.rain;
        this.save();
        menu.render(true);
      }
      return;
    }
    if (['assist', 'limiter', 'quality', 'touch', 'paint'].includes(cmd)) {
      if (cmd === 'quality') {
        this.saved.low = !this.saved.low;
        this.setQuality();
      } else if (cmd === 'touch') {
        this.saved.touch = !this.saved.touch;
        this.root.classList.toggle('touchmode', this.saved.touch && !this.split);
      } else if (cmd === 'paint') {
        this.saved.color = Number(value);
        this.send('paint', 0, this.saved.color);
        if (this.room) this.person().color = this.saved.color;
      } else {
        this.saved[cmd] = !this.saved[cmd];
        this.everyone(cmd, this.saved[cmd]);
      }
      this.save();
      menu.render(true);
      return;
    }
    if (cmd === 'recover') {
      this.send(cmd, i);
      if (menu.tab) menu.close();
      return;
    }
    this.knob(i, cmd);
    if (menu.tab === 'settings') menu.render(true);
  }
  key(e, down) {
    const k = e.code;
    if (!down) {
      this.keys.delete(k);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.menu.tab ? this.menu.close() : this.menu.open('pause');
      return;
    }
    if (this.menu.tab) {
      if (
        e.target.tagName !== 'INPUT' &&
        !e.repeat &&
        (['KeyM', 'KeyG', 'KeyH'].includes(k) || (this.split && ['Digit1', 'Digit2'].includes(k)))
      ) {
        const [tab, index] = actionCodes[k];
        if (this.menu.tab === tab && this.menu.player === index) this.menu.close();
        else this.menu.open(tab, index);
      }
      if (k === 'Tab') {
        const focus = [...this.menu.el.querySelectorAll('button:not([disabled]),input,summary,a')];
        if (
          focus.length &&
          (!this.menu.el.contains(document.activeElement) ||
            (e.shiftKey && document.activeElement === focus[0]) ||
            (!e.shiftKey && document.activeElement === focus.at(-1)))
        ) {
          e.preventDefault();
          focus[e.shiftKey ? focus.length - 1 : 0].focus();
        }
      }
      return;
    }
    if (
      e.target.tagName === 'BUTTON' &&
      ['Enter', 'Space'].includes(k) &&
      e.target.matches(':focus-visible')
    )
      return;
    if (!movement.has(k) && !actionCodes[k]) return;
    e.preventDefault();
    this.keys.add(k);
    if (e.repeat) return;
    if (k === 'KeyM' && this.split) return;
    if (k === 'Enter' && !this.split) {
      this.knob(0, 'belt');
      return;
    }
    if (movement.has(k)) {
      const i = this.split && k.startsWith('Arrow') ? 1 : 0;
      if (!this.person(i)?.belt && (k === 'KeyW' || k === 'ArrowUp')) {
        const belt = this.views[i].hud.belt;
        belt.animate?.(
          [
            { transform: 'translateX(0)' },
            { transform: 'translateX(-5px)' },
            { transform: 'translateX(5px)' },
            { transform: 'translateX(0)' },
          ],
          { duration: 210, iterations: 2 }
        );
      }
      return;
    }
    const [cmd, i] = actionCodes[k];
    if (i && !this.split) return;
    this.command(cmd, i);
  }
  events() {
    window.addEventListener('resize', () => {
      this.scene.size();
      this.redraw = true;
      for (const v of this.views) v.hud.mapPoint = null;
      this.menu.updateMap();
    });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => {
      this.resetKeys();
      if (this.room) this.room.input({ brake: true });
      this.sound.hush();
    });
    document.addEventListener('visibilitychange', () => {
      this.resetKeys();
      if (document.hidden && this.views.some((v) => v.p.belt) && !this.paused && !this.menu.tab)
        this.menu.open('pause');
      this.previous = performance.now();
    });
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-do]');
      if (!el || el.disabled) return;
      el.blur();
      this.command(el.dataset.do, Number(el.dataset.i) || 0, el.dataset.value);
    });
    const off = (e) => {
      if (!this.touches.has(e.pointerId)) return;
      this.touches.delete(e.pointerId);
      e.target.closest('[data-press]')?.classList.remove('pressed');
    };
    this.root.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-press]');
      if (!t || this.paused) return;
      e.preventDefault();
      t.setPointerCapture(e.pointerId);
      t.classList.add('pressed');
      const act = t.dataset.press;
      this.touches.set(e.pointerId, act);
      if (act.startsWith('sig')) this.knob(0, act.slice(3));
      else if (act === 'gear' || act === 'park') this.knob(0, act);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      this.root.addEventListener(type, off);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pagehide', () => {
      this.room?.leave();
      this.sound.hush();
    });
  }
  frame(now) {
    const dt = Math.min(0.12, Math.max(0, (now - this.previous) * 0.001));
    this.previous = now;
    if (this.room) {
      if (!this.paused) this.room.input(this.inputs(0));
      this.state = this.room.draw(now);
    }
    if (this.paused && !this.redraw) {
      if (this.room) {
        this.updateButtons();
        this.menu.updateRoster();
        if (this.menu.tab === 'map' && now - this.drawTime > 130) {
          this.menu.updateMap();
          this.drawTime = now;
        }
      }
      requestAnimationFrame(this.frame);
      return;
    }
    this.redraw = false;
    if (!this.room && !this.paused) {
      for (const [i, v] of this.views.entries()) this.sim.input(v.p.id, this.inputs(i));
      this.acc += dt;
      while (this.acc >= STEP) {
        this.sim.step();
        this.acc -= STEP;
      }
      this.state.time = this.sim.time;
    }
    for (const [i, v] of this.views.entries()) {
      const p = (v.p = this.person(i)),
        k = angleCodes[i];
      if (!p) continue;
      const input = this.inputs(i);
      v.look = input.lookLeft
        ? -1.19
        : input.lookRight
          ? 1.19
          : this.keys.has(k.rear) || (!i && [...this.touches.values()].includes('lookBack'))
            ? Math.PI
            : 0;
      if (p.completed && p.score > (this.saved.best[p.course] || 0)) {
        this.saved.best[p.course] = p.score;
        this.save();
      }
    }
    this.scene.render(this.state, this.views, dt);
    for (const v of this.views)
      if (v.p) v.hud.update(v.p, this.state, v, this.saved.touch && !this.split);
    this.updateButtons();
    if (this.person() && !this.paused)
      this.sound.update(this.person(), this.state.time, this.inputs(0).gas);
    requestAnimationFrame(this.frame);
  }
}

const loader = document.getElementById('loading');
loader.innerHTML =
  '<div class="loader"><div class="brand">' +
  logo +
  '</div><div class="loadbar"></div><p>Building Solara Bay…</p></div>';
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    try {
      const app = new Sunline();
      if (import.meta.env.DEV)
        window.demo = {
          app,
          view: app.scene,
          get sim() {
            return app.sim;
          },
          get p() {
            return app.person();
          },
        };
      loader.innerHTML = '';
    } catch (error) {
      console.error(error);
      loader.innerHTML =
        '<section class="loader"><h2>Could not start Sunline</h2><p>Use a current browser with WebGL 2 and hardware acceleration enabled.</p><button class="primary" id="reload">Try again</button></section>';
      document.getElementById('reload').onclick = () => location.reload();
    }
  })
);
