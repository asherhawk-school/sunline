// Remappable keyboard controls for the solo driver (driver 1 in split screen).
// Menu shortcuts, driver 2's keys and browser keys keep their fixed jobs.
export const ACTIONS = [
  ['gas', 'Accelerate', 'KeyW'],
  ['brake', 'Brake', 'KeyS'],
  ['left', 'Steer left', 'KeyA'],
  ['right', 'Steer right', 'KeyD'],
  ['sigLeft', 'Signal left', 'KeyQ'],
  ['sigRight', 'Signal right', 'KeyE'],
  ['belt', 'Buckle up · continue', 'KeyB'],
  ['gear', 'Drive / reverse at rest', 'KeyR'],
  ['park', 'Parking brake', 'KeyP'],
  ['camera', 'Change camera', 'KeyC'],
  ['lookLeft', 'Look left', 'KeyZ'],
  ['lookRight', 'Look right', 'KeyX'],
  ['lookBack', 'Look behind', 'KeyF'],
  ['lights', 'Low beams and wipers', 'KeyT'],
];
export const RESERVED = new Set([
  'Escape',
  'Tab',
  'Enter',
  'NumpadEnter',
  'Space',
  'Backspace',
  'KeyM',
  'KeyG',
  'KeyH',
  'KeyV',
  'KeyO',
  'Digit1',
  'Digit2',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Comma',
  'Period',
  'Slash',
  'KeyN',
  'KeyJ',
  'KeyK',
  'KeyL',
  'KeyU',
  'MetaLeft',
  'MetaRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'CapsLock',
  'ContextMenu',
  'F5',
  'F11',
  'F12',
]);
const symbols = {
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  IntlBackslash: '\\',
};
// A short label with no spaces, so the HUD can show it as one key cap.
export function keyLabel(code) {
  if (symbols[code]) return symbols[code];
  let m = /^Key([A-Z])$/.exec(code) || /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  if ((m = /^Numpad(\d)$/.exec(code))) return 'Num' + m[1];
  if ((m = /^F(\d{1,2})$/.exec(code))) return 'F' + m[1];
  return code.replace(/^(Numpad|Intl)/, '').slice(0, 7);
}
const valid = (code) => typeof code === 'string' && /^[A-Za-z0-9]{2,20}$/.test(code) && !RESERVED.has(code);
export function defaultKeys() {
  return Object.fromEntries(ACTIONS.map(([id, , code]) => [id, code]));
}
// Saved bindings are kept only if every one is usable and no key repeats.
export function loadKeys(raw) {
  const keys = defaultKeys();
  if (!raw || typeof raw !== 'object') return keys;
  for (const [id] of ACTIONS) if (valid(raw[id])) keys[id] = raw[id];
  return new Set(Object.values(keys)).size === ACTIONS.length ? keys : defaultKeys();
}
// Assign a key. A key already in use swaps places with the old one.
export function rebind(keys, id, code) {
  if (!ACTIONS.some(([a]) => a === id)) return { error: 'Unknown control.' };
  if (!valid(code))
    return {
      error: RESERVED.has(code)
        ? keyLabel(code) + ' is kept for menus or driver 2. Choose another key.'
        : 'That key cannot be used. Choose another key.',
    };
  const next = { ...keys },
    other = Object.keys(next).find((k) => k !== id && next[k] === code);
  if (other) next[other] = keys[id];
  next[id] = code;
  return { keys: next, swapped: other || null };
}
// The HUD and guide labels for driver 1. Same shape as hud.js binds.
export function bindsFor(keys) {
  const l = (id) => keyLabel(keys[id]);
  return {
    belt: l('belt'),
    left: l('sigLeft'),
    right: l('sigRight'),
    gas: l('gas'),
    brake: l('brake'),
    steer: l('left') + ' ' + l('right'),
    camera: l('camera'),
    reverse: l('gear'),
    park: l('park'),
    retry: '↵',
    glance: l('lookLeft') + ' ' + l('lookRight'),
    rear: l('lookBack'),
    lights: l('lights'),
  };
}
