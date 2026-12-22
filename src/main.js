import './style.css';
import './responsive.css';
import { WorldView } from './scene/renderer.js';
import { Simulation, STEP } from '../shared/simulation.js';
import { PRESETS, COURSES, PLATE, safeName, safePlate } from '../shared/world.js';
import { Hud, toolbar, binds, starsFor, clock } from './hud.js';
import { icon, logo, escapeHTML } from './icons.js';
import { Menu, tabs, tabHome } from './menu.js';
import { Pads, padBinds, driveButtons, BUTTON, moveFocus } from './gamepad.js';
import { Progress, BADGES, lessonRecords } from './progress.js';
import { newErrand, errandStep, stopName } from './errands.js';
import { DailyLog, dailyDrive, dayKey, dayName, skyName, shareText } from './daily.js';
import { drawCard, rank } from './card.js';
import { Voice } from './voice.js';
import { Ghosts, Recorder, ghostAt } from './ghost.js';
import { ACTIONS, keyLabel, loadKeys, rebind, bindsFor } from './keys.js';
import { Sound } from './audio.js';
import { RoomClient } from './network.js';

const storageKey = 'sunline.drive.v1';
function preferences() {
  let base = {
    assist: true,
    limiter: true,
    rain: false,
    low: false,
    timeOfDay: 'day',
    voice: false,
    ghost: true,
    sirens: true,
    color: 0,
    touch: matchMedia('(pointer:coarse)').matches,
    name: 'Driver',
    plate: PLATE,
    best: [],
    stars: [],
    order: COURSES.map((c) => c.name),
  };
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey));
    if (raw && typeof raw === 'object') {
      for (const k of ['assist', 'limiter', 'low', 'touch', 'rain', 'voice', 'ghost', 'sirens'])
        if (typeof raw[k] === 'boolean') base[k] = raw[k];
      // An earlier version stored golden hour as a plain switch.
      if (TIMES.includes(raw.timeOfDay)) base.timeOfDay = raw.timeOfDay;
      else if (raw.dusk === true) base.timeOfDay = 'dusk';
      if (PRESETS[raw.color] && Number.isInteger(raw.color)) base.color = raw.color;
      base.name = safeName(raw.name);
      base.plate = safePlate(raw.plate);
      Object.assign(base, lessonRecords(raw));
      if (raw.keys && typeof raw.keys === 'object') base.keys = loadKeys(raw.keys);
    }
  } catch {}
  return base;
}
export const TIMES = ['day', 'dusk', 'night'];
// Keys with fixed jobs: menus and driver 2. Driver 1's keys come from the
// player's bindings (see keys.js) and are merged in by buildKeys().
const fixedActions = {
  Digit1: ['map', 0],
  Digit2: ['map', 1],
  KeyU: ['headlights', 1],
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
  KeyO: ['photo', 0],
};
const driverOneActions = [
  ['belt', 'belt'],
  ['sigLeft', 'left'],
  ['sigRight', 'right'],
  ['camera', 'camera'],
  ['gear', 'gear'],
  ['park', 'park'],
  ['lights', 'headlights'],
];
const driverTwoLook = { left: 'KeyN', right: 'KeyM', rear: 'KeyJ' };
const stateOf = (sim) => ({
  time: sim.time,
  players: [...sim.players.values()],
  bots: sim.bots,
  walkers: sim.walkers,
  bus: sim.bus,
  rain: sim.rain,
  pin: sim.pin,
  siren: sim.siren,
});

class Sunline {
  constructor() {
    this.saved = preferences();
    this.paused = false;
    this.split = false;
    this.keys = new Set();
    this.touches = new Map();
    this.sound = new Sound();
    this.pads = new Pads();
    this.ghosts = new Ghosts();
    this.dailies = new DailyLog();
    this.daily = null;
    this.keymap = loadKeys(this.saved.keys);
    this.buildKeys();
    this.voice = new Voice();
    this.voice.set(this.saved.voice);
    this.progress = new Progress();
    this.progress.onUnlock((badge) => this.notice({ ...badge, label: 'Badge earned' }));
    this.unlocks = [];
    this.padInput = [null, null];
    this.padOwner = [null, null];
    this.menu = new Menu(this);
    this.room = null;
    this.pending = null;
    this.scene = new WorldView(document.getElementById('game'));
    this.root = document.getElementById('hud');
    this.startLocal(false);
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
    this.scene.timeOfDay = this.daily?.sky ?? this.saved.timeOfDay;
    this.scene.size();
  }
  // `daily` replaces the player's own weather, light and traffic for one drive.
  startLocal(split, daily = null) {
    this.room?.leave();
    this.room = null;
    this.split = split;
    this.daily = daily;
    this.sim = new Simulation({
      rain: daily ? daily.rain : this.saved.rain,
      sirens: this.saved.sirens,
      ...(daily && { seed: daily.seed }),
    });
    const first = this.saved.color;
    this.sim.add('p1', split ? 'Driver 1' : this.saved.name, first).plate = this.saved.plate;
    if (split) this.sim.add('p2', 'Driver 2', first === 3 ? 1 : 3);
    for (const p of this.sim.players.values()) {
      p.assist = this.saved.assist;
      p.limiter = this.saved.limiter;
    }
    this.state = stateOf(this.sim);
    this.resetViews();
    this.setQuality();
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
    this.views[0].hud.useBinds(this.binds0);
    // Directions are read aloud for one driver only.
    if (!this.split) this.views[0].hud.voice = this.voice;
    this.photo = false;
    this.updateButtons();
  }
  updateButtons() {
    const q = (sel) => this.root.querySelector(sel);
    const p = this.person();
    if (!p) return;
    const label =
      p.course >= 0
        ? 'Lesson ' + (p.course + 1)
        : this.views[0].errand?.daily
          ? 'Daily drive'
          : p.destination
            ? 'Route'
            : 'Free drive';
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
    if (yes) {
      this.setPhoto(false);
      this.voice.stop();
    }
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
    const pad = this.padInput[i],
      km = this.keymap;
    // Keys and touch buttons are full travel. A controller adds analog travel.
    const pedal = (digital, analog) => Math.max(digital ? 1 : 0, analog || 0);
    return {
      gas: pedal((arrows && check('ArrowUp')) || (!i && check(km.gas)) || touch('gas'), pad?.gas),
      brake: pedal(
        (arrows && check('ArrowDown')) || (!i && (check(km.brake) || check('Space'))) || touch('brake'),
        pad?.brake
      ),
      left: pedal((arrows && check('ArrowLeft')) || (!i && check(km.left)) || touch('left'), pad?.left),
      right: pedal((arrows && check('ArrowRight')) || (!i && check(km.right)) || touch('right'), pad?.right),
      lookLeft: check(this.angleCodes[i].left) || touch('lookLeft') || !!pad?.lookLeft,
      lookRight: check(this.angleCodes[i].right) || touch('lookRight') || !!pad?.lookRight,
    };
  }
  setInputMode(i, pad) {
    const v = this.views[i];
    if (!v || v.pad === pad) return;
    v.pad = pad;
    v.hud.useBinds(pad ? padBinds : this.bindsOf(i));
  }
  bindsOf(i) {
    return i ? binds[1] : this.binds0;
  }
  // Rebuild key lookups from driver 1's bindings.
  buildKeys() {
    const km = this.keymap;
    this.actionCodes = { ...fixedActions };
    for (const [id, cmd] of driverOneActions) this.actionCodes[km[id]] = [cmd, 0];
    this.movement = new Set([
      km.gas,
      km.brake,
      km.left,
      km.right,
      km.lookLeft,
      km.lookRight,
      km.lookBack,
      'ArrowUp',
      'ArrowDown',
      'ArrowRight',
      'ArrowLeft',
      'Space',
      driverTwoLook.left,
      driverTwoLook.rear,
    ]);
    this.angleCodes = [{ left: km.lookLeft, right: km.lookRight, rear: km.lookBack }, driverTwoLook];
    this.binds0 = bindsFor(km);
    for (const [i, v] of (this.views || []).entries()) if (!v.pad) v.hud.useBinds(this.bindsOf(i));
  }
  // Called with the next key pressed while a Settings key button is listening.
  assignKey(code) {
    const id = this.menu.rebinding,
      result = rebind(this.keymap, id, code);
    // A refused key keeps the button listening so the player can try another.
    if (result.error) this.menu.keyNote = result.error;
    else {
      this.menu.rebinding = null;
      this.keymap = result.keys;
      this.saved.keys = result.keys;
      this.save();
      this.buildKeys();
      const name = (a) => ACTIONS.find(([x]) => x === a)[1];
      this.menu.keyNote = result.swapped
        ? name(result.swapped) + ' moved to ' + keyLabel(result.keys[result.swapped]) + '.'
        : name(id) + ' set to ' + keyLabel(code) + '.';
    }
    this.menu.render(true);
  }
  pollPads(now) {
    const pads = this.pads.poll(now);
    this.padInput = [null, null];
    for (const [n, pad] of pads.entries()) {
      const i = this.split ? Math.min(n, 1) : 0,
        prior = this.padInput[i];
      this.padInput[i] = prior
        ? Object.fromEntries(
            Object.entries(pad.state).map(([k, v]) => [
              k,
              typeof v === 'number' ? Math.max(v, prior[k]) : v || prior[k],
            ])
          )
        : pad.state;
      if (pad.active) {
        this.padOwner[i] = pad.index;
        this.setInputMode(i, true);
      }
      if (pad.pressed.length || pad.move) this.padButtons(i, pad);
    }
  }
  padButtons(i, pad) {
    const menu = this.menu,
      pressed = (b) => pad.pressed.includes(b);
    if (menu.tab) {
      if (pressed(BUTTON.B) || pressed(BUTTON.MENU)) return menu.close();
      if (menu.busy) return;
      if (pressed(BUTTON.LB) || pressed(BUTTON.RB)) {
        const order = tabs.map(([t]) => t),
          at = order.indexOf(tabHome[menu.tab] ?? menu.tab);
        const next = order[(at + (pressed(BUTTON.RB) ? 1 : order.length - 1)) % order.length];
        return menu.open(next, menu.player);
      }
      if (pressed(BUTTON.VIEW)) return menu.tab === 'map' ? menu.close() : menu.open('map', i);
      if (pressed(BUTTON.A)) return this.padPress(menu.el);
      if (pad.move) this.padMove(menu.el, pad.move);
      return;
    }
    const p = this.person(i);
    if (!p) return;
    if (pressed(BUTTON.MENU)) return this.command('pause', i);
    if (this.photo && pressed(BUTTON.A)) return this.snap();
    const card = (p.retry || p.completed) && this.views[i]?.hud.result;
    if (card) {
      if (pressed(BUTTON.A)) {
        if (card.contains(document.activeElement)) this.padPress(card);
        else this.knob(i, 'belt');
      } else if (pad.move) this.padMove(card, pad.move);
      return;
    }
    for (const b of pad.pressed) {
      const cmd = driveButtons[b];
      if (!cmd) continue;
      this.command(cmd, i);
      if (this.menu.tab) return;
    }
  }
  padFocus(el) {
    if (!el) return;
    document.body.classList.add('padnav');
    // A class as well as focus, so the ring shows even without window focus.
    for (const old of document.querySelectorAll('.padfocus')) old.classList.remove('padfocus');
    el.classList.add('padfocus');
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
  }
  padMove(scope, dir) {
    this.padFocus(moveFocus(scope, dir));
  }
  padPress(scope) {
    const el = document.activeElement;
    if (!el || el === scope || !scope.contains(el)) return this.padMove(scope, [0, 1]);
    const mark = el.dataset.do + '|' + (el.dataset.value ?? '');
    el.click();
    // Menus redraw after most choices. Keep the cursor on the same control.
    const again = [...scope.querySelectorAll('[data-do]')].find(
      (x) => !x.disabled && x.dataset.do + '|' + (x.dataset.value ?? '') === mark
    );
    if (again) this.padFocus(again);
  }
  knob(i, code) {
    const p = this.person(i);
    if (!p) return;
    if (p.retry || p.completed) {
      if (code === 'belt' || code === 'retry' || code === 'finish') {
        // After a solo lesson, the primary action moves on to the next one.
        const next = p.completed && code !== 'finish' && !this.split && COURSES[p.course + 1];
        if (next) this.command('course', i, next.id);
        else this.send(p.completed ? 'cancel' : 'retry', i);
      }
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
        plate: this.saved.plate,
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
      this.daily = null;
      this.menu.busy = false;
      this.state = connection.current;
      this.resetViews();
      this.setQuality();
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
    if (['pause', 'map', 'courses', 'guide', 'multiplayer', 'settings', 'daily', 'card'].includes(cmd)) {
      menu.open(cmd, i);
      return;
    }
    if (cmd === 'close') {
      menu.close();
      return;
    }
    if (cmd === 'errand' || cmd === 'errandEnd') {
      const who = menu.tab ? menu.player : i;
      if (cmd === 'errand') this.startErrand(who);
      else this.endErrand(who);
      menu.close();
      return;
    }
    if (cmd === 'dailyStart') {
      if (this.room) return;
      menu.close();
      this.startDaily();
      return;
    }
    if (cmd === 'dailyCopy') {
      this.copyDaily();
      return;
    }
    if (cmd === 'cardSave') {
      this.saveCard();
      return;
    }
    if (cmd === 'rules') {
      menu.open('guide', i);
      menu.sub = 'rules';
      menu.render();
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
      // A new drive returns to the player's own weather and light.
      if (this.daily) this.startLocal(this.split);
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
    if (cmd === 'rain' && !this.room && !this.daily) {
      if (this.sim.setWeather(!this.saved.rain)) {
        this.saved.rain = this.sim.rain;
        this.state.rain = this.sim.rain;
        this.save();
        menu.render(true);
      }
      return;
    }
    if (cmd === 'photo') return this.setPhoto(!this.photo);
    if (cmd === 'rebind') {
      menu.rebinding = menu.rebinding === value ? null : value;
      menu.keyNote = menu.rebinding ? 'Press a key, or Esc to cancel.' : '';
      menu.render(true);
      return;
    }
    if (cmd === 'keysReset') {
      this.keymap = loadKeys(null);
      delete this.saved.keys;
      this.save();
      this.buildKeys();
      menu.rebinding = null;
      menu.keyNote = 'Keys reset to the defaults.';
      menu.render(true);
      return;
    }
    if (cmd === 'photoOpen') {
      menu.close();
      return this.setPhoto(true);
    }
    if (['assist', 'limiter', 'quality', 'touch', 'paint', 'timeOfDay', 'voice', 'ghost', 'sirens'].includes(cmd)) {
      if (cmd === 'ghost') {
        this.saved.ghost = !this.saved.ghost;
      } else if (cmd === 'sirens') {
        this.saved.sirens = !this.saved.sirens;
        if (this.sim) this.sim.sirens = this.saved.sirens;
      } else if (cmd === 'timeOfDay') {
        if (TIMES.includes(value)) this.saved.timeOfDay = value;
        this.setQuality();
      } else if (cmd === 'voice') {
        this.saved.voice = !this.saved.voice;
        this.voice.set(this.saved.voice);
        if (this.saved.voice) this.voice.say('Spoken directions on.');
      } else if (cmd === 'quality') {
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
    if (this.menu.rebinding) {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'Escape') {
        this.menu.rebinding = null;
        this.menu.keyNote = '';
        this.menu.render(true);
      } else this.assignKey(k);
      return;
    }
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
        const [tab, index] = this.actionCodes[k];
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
    if (!this.movement.has(k) && !this.actionCodes[k]) return;
    e.preventDefault();
    this.keys.add(k);
    const second =
      this.split &&
      (k.startsWith('Arrow') || Object.values(driverTwoLook).includes(k) || this.actionCodes[k]?.[1] === 1);
    this.setInputMode(second ? 1 : 0, false);
    if (e.repeat) return;
    if (k === 'KeyM' && this.split) return;
    if (this.photo && (k === 'Enter' || k === 'Space')) {
      this.snap();
      return;
    }
    if (k === 'Enter' && !this.split) {
      this.knob(0, 'belt');
      return;
    }
    if (this.movement.has(k)) {
      const i = this.split && k.startsWith('Arrow') ? 1 : 0;
      if (!this.person(i)?.belt && (k === this.keymap.gas || k === 'ArrowUp')) {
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
    const [cmd, i] = this.actionCodes[k];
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
      if (document.hidden) this.progress.flush();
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
    for (const type of ['keydown', 'pointerdown'])
      window.addEventListener(type, () => document.body.classList.remove('padnav'), true);
    window.addEventListener('gamepadconnected', () => {
      const p = this.person();
      this.setInputMode(0, true);
      if (this.sim && p && !p.message)
        this.sim.notify(p, 'Controller connected', 'RT gas · LT brake · LB / RB signals · ☰ menu', 'good', 4);
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      this.pads.forget(e.gamepad.index);
      const lost = this.padOwner.indexOf(e.gamepad.index);
      if (lost < 0) return;
      this.padOwner[lost] = null;
      this.setInputMode(lost, false);
      // Stop the car safely rather than leave it rolling without a driver.
      if (!this.menu.tab && this.views.some((v) => v.p?.belt)) this.menu.open('pause');
    });
    window.addEventListener('pagehide', () => this.progress.flush());
    window.addEventListener('pagehide', () => {
      this.room?.leave();
      this.sound.hush();
    });
  }
  // Show badges and errand results one at a time above the HUD and menus.
  notice(item) {
    if (item) this.unlocks.push(item);
    if (this.unlockTimer || !this.unlocks.length) return;
    const next = this.unlocks.shift();
    if (!this.unlockEl) {
      this.unlockEl = document.createElement('div');
      this.unlockEl.className = 'unlock';
      this.unlockEl.setAttribute('role', 'status');
      document.body.append(this.unlockEl);
    }
    this.unlockEl.innerHTML =
      '<span class="unlock-icon">' +
      icon(next.icon, 22) +
      '</span><div><small>' +
      escapeHTML(next.label) +
      '</small><b>' +
      escapeHTML(next.name) +
      '</b><span>' +
      escapeHTML(next.desc) +
      '</span></div>';
    this.unlockEl.classList.remove('show');
    void this.unlockEl.offsetWidth;
    this.unlockEl.classList.add('show');
    this.unlockEl.classList.toggle('sad', !!next.sad);
    if (!next.sad) this.sound.chime();
    const owner = this.views.findIndex((v) => v.pad);
    if (owner >= 0) this.pads.rumble(this.padOwner[owner], 0.15, 0.45, 220);
    this.unlockTimer = setTimeout(() => {
      this.unlockEl.classList.remove('show');
      this.unlockTimer = setTimeout(() => {
        this.unlockTimer = null;
        this.notice();
      }, 450);
    }, 4200);
  }
  // Replay the saved best run of the first driver's current lesson.
  placeGhost() {
    const v = this.views[0],
      p = v?.p;
    const g = this.saved.ghost && p && p.course >= 0 && !p.completed && this.ghosts.get(p.course);
    const at = g && ghostAt(g.frames, this.state.time - p.startedAt, v.ghostHint);
    if (at) v.ghostHint = at.index;
    this.scene.ghost = at ? { x: at.x, z: at.z, h: at.h, color: g.color } : null;
    this.state.ghost = at ? { x: at.x, z: at.z, label: 'Best run · ' + g.score } : null;
  }
  setPhoto(on) {
    if (this.photo === on) return;
    this.photo = on;
    this.root.classList.toggle('photo', on);
    if (on) {
      const pad = this.views.some((v) => v.pad);
      this.notice({
        icon: 'camera',
        label: 'Photo mode',
        name: 'Interface hidden',
        desc: pad ? 'A saves a picture · L3 shows the interface' : 'Enter saves a picture · O shows the interface',
      });
    }
  }
  snap() {
    this.snapPending = true;
    this.redraw = true;
  }
  // The WebGL buffer is only readable in the frame it was drawn, so this runs
  // right after rendering.
  savePhoto() {
    this.snapPending = false;
    this.download(this.scene.canvas, 'sunline-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
    document.body.classList.remove('shutter');
    void document.body.offsetWidth;
    document.body.classList.add('shutter');
    this.sound.tone(1600, 0.04, 0.12);
    this.sound.tone(900, 0.06, 0.1, 0.05);
  }
  download(canvas, name) {
    try {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = name + '.png';
      document.body.append(a);
      a.click();
      a.remove();
    } catch {}
  }
  setPlate(text) {
    this.saved.plate = safePlate(text);
    this.save();
    this.send('plate', 0, this.saved.plate);
    if (this.room) this.person().plate = this.saved.plate;
    this.redraw = true;
  }
  setName(text) {
    this.saved.name = safeName(text);
    this.save();
    // Rooms keep the name a driver joined with.
    if (!this.room && !this.split) this.person().name = this.saved.name;
  }
  // A picture of the driver's car, taken from behind. The WebGL buffer is only
  // readable right after drawing, so copy it before returning.
  carPhoto() {
    const p = this.person(),
      light = this.scene.timeOfDay;
    this.scene.timeOfDay = light === 'night' ? 'dusk' : light;
    this.scene.render(this.state, [{ p, camera: 0, look: 0 }], 0);
    this.scene.timeOfDay = light;
    const from = this.scene.canvas,
      copy = document.createElement('canvas');
    copy.width = from.width;
    copy.height = from.height;
    copy.getContext('2d').drawImage(from, 0, 0);
    this.redraw = true;
    return { photo: copy, car: this.scene.locate(p, 0) };
  }
  paintCard(canvas) {
    const { best, stars } = this.saved,
      d = this.progress.data,
      lessons = best.filter((n) => n).length,
      total = stars.reduce((a, n) => a + (n || 0), 0),
      most = COURSES.length * 3;
    drawCard(
      canvas,
      {
        name: this.saved.name,
        plate: this.saved.plate,
        issued: dayName(dayKey()) + ', ' + new Date().getFullYear(),
        rank: rank({ lessons, passed: COURSES.some((c, i) => c.exam && best[i]), stars: total, most }),
        stats: [
          [d.miles.toFixed(1) + ' mi', 'Driven'],
          [lessons + ' / ' + COURSES.length, 'Lessons'],
          [total + ' / ' + most, 'Stars'],
          [this.progress.earned + ' / ' + BADGES.length, 'Badges'],
          [this.dailies.best + (this.dailies.best === 1 ? ' day' : ' days'), 'Best daily streak'],
        ],
      },
      this.cardPhoto
    );
  }
  saveCard() {
    const canvas = this.menu.el.querySelector('.drivercard');
    if (canvas) this.download(canvas, 'sunline-driver-card');
  }
  startDaily() {
    const daily = dailyDrive(dayKey());
    this.startLocal(false, daily);
    const v = this.views[0];
    v.errand = newErrand(v.p, this.state.time, Math.random, daily.stops);
    v.errand.daily = daily;
    this.notice({
      icon: 'sun',
      label: 'Daily drive · ' + dayName(daily.key),
      name: 'First stop · ' + stopName(v.errand),
      desc: skyName[daily.sky] + (daily.rain ? ' in the rain' : '') + '. Clean driving counts before speed.',
    });
  }
  async copyDaily() {
    const text = this.menu.dailyText(),
      hint = this.menu.el.querySelector('#dailyhint');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (hint) hint.textContent = 'Result copied.';
    } catch {
      if (hint) hint.textContent = 'Select the text above to copy it.';
    }
  }
  startErrand(i) {
    const p = this.person(i),
      v = this.views[i];
    if (!p || !v || p.retry || p.completed) return;
    v.errand = newErrand(p, this.state.time);
    this.notice({
      icon: 'flag',
      label: 'Errand run',
      name: 'First stop · ' + stopName(v.errand),
      desc: 'Follow the map to ' + v.errand.stops.length + ' landmarks. The clock is running.',
    });
  }
  endErrand(i) {
    const v = this.views[i];
    if (!v?.errand) return;
    v.errand = null;
    this.send('cancel', i);
  }
  runErrand(i, v, p) {
    const ev = v.errand && errandStep(v.errand, p, this.state.time);
    if (!ev) return;
    if (ev.type === 'route') this.send('destination', i, ev.pin);
    else if (ev.type === 'arrived') {
      this.sound.tone(784, 0.16, 0.12);
      this.sound.tone(1046, 0.2, 0.1, 0.09);
    } else if (ev.type === 'abort') {
      const daily = v.errand.daily;
      v.errand = null;
      this.notice({
        icon: 'alert',
        label: daily ? 'Daily drive ended' : 'Errand run ended',
        name: ev.reason,
        desc: daily ? 'Start it again from Lessons.' : 'Start another from the map.',
        sad: true,
      });
    } else if (ev.type === 'done' && v.errand.daily) {
      const { daily, legs } = v.errand;
      v.errand = null;
      const result = this.dailies.finish(daily.key, ev.seconds, legs);
      this.menu.dailyResult = { drive: daily, ...result };
      this.sound.chime();
      this.menu.open('daily', i);
      this.progress.daily(this.dailies.streakOn(daily.key));
    } else if (ev.type === 'done') {
      const count = v.errand.stops.length;
      v.errand = null;
      const before = this.progress.data.errandBest;
      const record = !before ? 'First errand run' : ev.seconds < before ? 'New best · was ' + clock(before) : 'Best ' + clock(before);
      this.notice({
        icon: 'flag',
        label: 'Errands complete · ' + record,
        name: clock(ev.seconds) + ' · ' + count + ' stops',
        desc:
          'Last stop: ' +
          ev.name +
          '. ' +
          (ev.corrections ? ev.corrections + ' correction' + (ev.corrections === 1 ? '' : 's') + '.' : 'No corrections.'),
      });
      // Record after queuing the result so any new badge appears second.
      this.progress.errand(ev.seconds);
    }
  }
  // Record personal bests once per finished lesson and give controller feedback.
  track(i, v, p) {
    const run = p.completed ? p.course + '@' + p.startedAt : null;
    if (run && v.finished !== run) {
      v.finished = run;
      v.previousBest = this.saved.best[p.course] || 0;
      if (p.score > v.previousBest) this.saved.best[p.course] = p.score;
      const stars = starsFor(p);
      if (stars > (this.saved.stars[p.course] || 0)) this.saved.stars[p.course] = stars;
      this.save();
      this.progress.lesson(p, stars, this.saved.stars);
      const rec = v.recorder;
      v.ghostSaved =
        !!rec &&
        rec.run === p.course + '@' + p.startedAt &&
        this.ghosts.offer(p.course, {
          score: p.score,
          seconds: p.finishedAt - p.startedAt,
          color: p.color,
          frames: [...rec.frames, +(p.finishedAt - p.startedAt).toFixed(2), +p.x.toFixed(2), +p.z.toFixed(2), +p.h.toFixed(3)],
        });
      if (v.pad) this.pads.rumble(this.padOwner[i], 0.2, 0.55, 260);
    }
    if (!this.paused) {
      this.progress.drive((v.stats ??= {}), p, this.state.players.length > 1);
      this.runErrand(i, v, p);
      if (p.course >= 0 && !p.completed && p.startedAt != null)
        (v.recorder ??= new Recorder()).add(p.course + '@' + p.startedAt, this.state.time - p.startedAt, p);
    }
    const seq = p.message?.seq ?? -1;
    if (seq !== v.lastSeq) {
      if (v.pad && v.lastSeq !== undefined && (p.message?.type === 'bad' || p.retry))
        this.pads.rumble(this.padOwner[i]);
      v.lastSeq = seq;
    }
  }
  frame(now) {
    const dt = Math.min(0.12, Math.max(0, (now - this.previous) * 0.001));
    this.previous = now;
    this.pollPads(now);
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
      this.state.siren = this.sim.siren;
    }
    for (const [i, v] of this.views.entries()) {
      const p = (v.p = this.person(i)),
        k = this.angleCodes[i];
      if (!p) continue;
      const input = this.inputs(i);
      v.look = input.lookLeft
        ? -1.19
        : input.lookRight
          ? 1.19
          : this.keys.has(k.rear) ||
              this.padInput[i]?.lookBack ||
              (!i && [...this.touches.values()].includes('lookBack'))
            ? Math.PI
            : 0;
      this.track(i, v, p);
      // A correction or a finished lesson needs the HUD, so leave photo mode.
      if (this.photo && (p.retry || p.completed)) this.setPhoto(false);
    }
    this.placeGhost();
    this.scene.render(this.state, this.views, dt);
    if (this.snapPending) this.savePhoto();
    for (const v of this.views)
      if (v.p) v.hud.update(v.p, this.state, v, this.saved.touch && !this.split);
    this.updateButtons();
    if (this.person() && !this.paused)
      this.sound.update(this.person(), this.state.time, this.inputs(0).gas, this.state.siren);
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
