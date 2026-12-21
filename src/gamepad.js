// Controllers with the browser's standard mapping (Xbox, PlayStation, Switch
// Pro and most USB pads). Triggers and the left stick are analog.
export const BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};
// Labels for the HUD. Same shape as the keyboard binds in hud.js.
export const padBinds = {
  belt: 'A',
  left: 'LB',
  right: 'RB',
  gas: 'RT',
  brake: 'LT',
  steer: 'L-stick',
  camera: 'Y',
  reverse: '▼',
  park: 'X',
  retry: 'A',
  glance: 'R◀ R▶',
  lights: '▲',
  pad: true,
};
// Buttons that act once per press while driving.
export const driveButtons = {
  [BUTTON.A]: 'belt',
  [BUTTON.X]: 'park',
  [BUTTON.Y]: 'camera',
  [BUTTON.LB]: 'left',
  [BUTTON.RB]: 'right',
  [BUTTON.DOWN]: 'gear',
  [BUTTON.UP]: 'headlights',
  [BUTTON.VIEW]: 'map',
  [BUTTON.MENU]: 'pause',
  [BUTTON.LS]: 'photo',
};
const STICK_DEAD = 0.17,
  TRIGGER_DEAD = 0.04,
  LOOK = 0.55;
const shape = (v, dead) => {
  const a = Math.abs(v);
  if (!Number.isFinite(v) || a < dead) return 0;
  // Rescale past the dead zone and round so tiny wobbles are not resent online.
  return Math.sign(v) * Math.round(Math.min(1, (a - dead) / (1 - dead)) * 20) / 20;
};
const value = (pad, i) => {
  const b = pad.buttons[i];
  return b ? (typeof b === 'object' ? b.value || (b.pressed ? 1 : 0) : b) : 0;
};
const held = (pad, i) => {
  const b = pad.buttons[i];
  return !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
};

export function readPad(pad) {
  const stick = shape(pad.axes[0] ?? 0, STICK_DEAD);
  const dpad = (held(pad, BUTTON.RIGHT) ? 1 : 0) - (held(pad, BUTTON.LEFT) ? 1 : 0);
  const steer = dpad || stick;
  const lookX = pad.axes[2] ?? 0,
    lookY = pad.axes[3] ?? 0;
  return {
    gas: Math.max(0, shape(value(pad, BUTTON.RT), TRIGGER_DEAD)),
    brake: Math.max(0, shape(value(pad, BUTTON.LT), TRIGGER_DEAD)),
    left: Math.max(0, -steer),
    right: Math.max(0, steer),
    lookLeft: lookX < -LOOK && Math.abs(lookX) > Math.abs(lookY),
    lookRight: lookX > LOOK && Math.abs(lookX) > Math.abs(lookY),
    lookBack: held(pad, BUTTON.RS) || (lookY > LOOK && lookY > Math.abs(lookX)),
  };
}
// Menu direction from the D-pad or left stick: [dx, dy] or null.
function direction(pad) {
  const x = pad.axes[0] ?? 0,
    y = pad.axes[1] ?? 0;
  if (held(pad, BUTTON.UP)) return [0, -1];
  if (held(pad, BUTTON.DOWN)) return [0, 1];
  if (held(pad, BUTTON.LEFT)) return [-1, 0];
  if (held(pad, BUTTON.RIGHT)) return [1, 0];
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) return null;
  return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)];
}

export class Pads {
  constructor() {
    this.previous = new Map();
    this.repeat = new Map();
  }
  connected() {
    let list = [];
    try {
      list = [...(navigator.getGamepads?.() || [])];
    } catch {}
    return list.filter((p) => p && p.connected && p.buttons.length >= 10);
  }
  // Returns each pad's analog state, newly pressed buttons and menu moves.
  poll(now) {
    const out = [];
    for (const pad of this.connected()) {
      const before = this.previous.get(pad.index) || [];
      const down = pad.buttons.map((_, i) => held(pad, i));
      const pressed = [];
      down.forEach((on, i) => on && !before[i] && pressed.push(i));
      this.previous.set(pad.index, down);
      const dir = direction(pad),
        rep = this.repeat.get(pad.index);
      let move = null;
      const key = dir ? dir.join() : '';
      if (!dir) this.repeat.delete(pad.index);
      else if (!rep || rep.key !== key) {
        move = dir;
        this.repeat.set(pad.index, { key, at: now + 380 });
      } else if (now >= rep.at) {
        move = dir;
        rep.at = now + 140;
      }
      const state = readPad(pad);
      const active =
        pressed.length > 0 ||
        state.gas > 0 ||
        state.brake > 0 ||
        state.left > 0 ||
        state.right > 0 ||
        state.lookLeft ||
        state.lookRight ||
        state.lookBack;
      out.push({ index: pad.index, state, pressed, move, active });
    }
    return out;
  }
  forget(index) {
    this.previous.delete(index);
    this.repeat.delete(index);
  }
  rumble(index, strong = 0.55, weak = 0.35, duration = 180) {
    try {
      const pad = navigator.getGamepads?.()[index];
      pad?.vibrationActuator
        ?.playEffect?.('dual-rumble', {
          duration,
          strongMagnitude: strong,
          weakMagnitude: weak,
        })
        ?.catch?.(() => {});
    } catch {}
  }
}

// Move focus to the nearest control in a direction, the way a TV remote does.
export function moveFocus(scope, [dx, dy]) {
  const items = [...scope.querySelectorAll('button:not([disabled]),summary,a[href],input')].filter(
    (el) => el.offsetParent !== null && !el.closest('[hidden],details:not([open]) > div')
  );
  if (!items.length) return null;
  const current = items.includes(document.activeElement) ? document.activeElement : null;
  if (!current)
    return (
      items.find((el) => el.classList.contains('primary')) ||
      items.find((el) => el.closest('main')) ||
      items[0]
    );
  const a = current.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    score = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const b = el.getBoundingClientRect(),
      bx = b.left + b.width / 2,
      by = b.top + b.height / 2;
    const along = (bx - ax) * dx + (by - ay) * dy,
      across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
    if (along <= 4) continue;
    const s = along + across * 2.2;
    if (s < score) {
      score = s;
      best = el;
    }
  }
  if (best) return best;
  // Wrap around within the list when nothing lies in that direction.
  const i = items.indexOf(current),
    step = dx + dy > 0 ? 1 : -1;
  return items[(i + step + items.length) % items.length];
}
