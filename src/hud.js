import { icon, key, logo, escapeHTML } from './icons.js';
import { stopName } from './errands.js';
import { drawMap } from './map.js';
import {
  MPH,
  FEET,
  edges,
  control,
  COURSES,
  TURN_AT,
  NOSE,
  ENTRY,
  SIGNAL,
  dist,
  PRESETS,
} from '../shared/world.js';
import {
  plannedTurn,
  parkingAt,
  isFinal,
  destinationS,
  PARK_RANGE,
  scanNeeded,
  safeLimit,
  safeGap,
  rightOnRed,
} from '../shared/simulation.js';
import { madeWay, PULLED_OVER } from '../shared/siren.js';

export const binds = [
  {
    belt: 'B',
    left: 'Q',
    right: 'E',
    gas: 'W',
    brake: 'S',
    steer: 'A D',
    camera: 'C',
    reverse: 'R',
    park: 'P',
    retry: '↵',
    glance: 'Z X',
    rear: 'F',
    lights: 'T',
  },
  {
    belt: '↵',
    left: ',',
    right: '.',
    gas: '↑',
    brake: '↓',
    steer: '← →',
    camera: 'K',
    reverse: '/',
    park: 'L',
    retry: '↵',
    glance: 'N M',
    rear: 'J',
    lights: 'U',
  },
];
const setText = (el, value) => {
  if (el.textContent !== String(value)) el.textContent = value;
};
const feet = (d) => Math.max(0, Math.round(d * FEET)) + ' ft';
const tdesc = (n) => (n < 0 ? 'left' : n > 0 ? 'right' : 'straight');
function gauge() {
  const point = (v, r) => {
    const a = ((-126 + v * 4.2) * Math.PI) / 180;
    return [110 + Math.sin(a) * r, 110 - Math.cos(a) * r];
  };
  const arc = (r) =>
    'M' + point(0, r).join(' ') + ' A ' + r + ' ' + r + ' 0 1 1 ' + point(60, r).join(' ');
  let ticks = '';
  for (let v = 0; v <= 60; v += 2) {
    const [x, y] = point(v, 94),
      major = v % 10 === 0,
      [u, w] = point(v, major ? 82 : 88);
    const [tx, ty] = point(v, 69);
    ticks +=
      '<line x1="' +
      x +
      '" y1="' +
      y +
      '" x2="' +
      u +
      '" y2="' +
      w +
      '" stroke="' +
      (major ? '#fff' : '#82909c') +
      '" stroke-width="' +
      (major ? 2.6 : 1.5) +
      '"/>';
    if (major)
      ticks +=
        '<text x="' +
        tx +
        '" y="' +
        ty +
        '" dy=".35em" font-size="12.5" font-weight="800" text-anchor="middle" fill="#e3e8ed">' +
        v +
        '</text>';
  }
  return `<svg class="gaugeface" viewBox="0 0 220 220" aria-hidden="true">
    <circle cx="110" cy="110" r="108" fill="#112030" fill-opacity=".86" stroke="#ffffff" stroke-opacity=".21" stroke-width="1.5"/>
    <path d="${arc(99)}" fill="none" stroke="#8b97aa" stroke-opacity=".28" stroke-width="4.2" stroke-linecap="round"/>
    <path class="dial" d="${arc(99)}" pathLength="60" fill="none" stroke="#ffda33" stroke-width="5.5" stroke-linecap="round"/>
    ${ticks}
    <g class="needle"><path d="M106 4H114L110 24Z" fill="#ffde37"/></g>
    <g class="turnleft"><path d="M54 164h15v8H54v6l-13-10 13-10Z" /></g>
    <g class="turnright"><path d="M166 164h-15v8h15v6l13-10-13-10Z"/></g>
    </svg>
    <div class="digits"><b>0</b><small>MPH</small></div>
    <div class="gear">P</div>`;
}
const tool = (id, text, symbol, extra = '') =>
  `<button type="button" title="${text}" aria-label="${text}" data-do="${id}" class="tool ${extra}">${icon(symbol, 21)}</button>`;
export function toolbar() {
  return `<header>
    <div class="top-left">
      <button class="brand" data-do="pause" aria-label="Sunline menu">${logo}</button>
      <button type="button" class="mode" data-do="courses" title="Choose a guided drive (G)"><span>Free drive</span>${icon('down', 14)}</button>
    </div>
    <div class="top-right">
      <button type="button" class="tool multi" data-do="multiplayer" title="Play together">${icon('group', 20)}<span>Multiplayer</span></button>
      ${tool('audio', 'Sound (V)', 'mute')}${tool('camera', 'Change camera (C)', 'camera')}${tool('pause', 'Menu (Esc)', 'pause')}
    </div>
  </header>`;
}
function controls(k, split) {
  const group = (ch, text) => '<span>' + ch.split(' ').map(key).join('') + text + '</span>';
  return (
    group(k.gas, 'Gas') +
    group(k.brake, 'Brake') +
    group(k.steer, 'Steer') +
    group(k.left + ' ' + k.right, 'Signals') +
    (split ? '' : k.pad ? group('☰', 'Menu') : group('H', 'Help'))
  );
}
function touch() {
  const press = (id, content, label, cls = '') =>
    `<button class="touchbtn ${cls}" data-press="${id}" aria-label="${label}">${content}</button>`;
  return `<div class="touch">
    <div class="lookbuttons">${press('lookLeft', '‹ L', 'Look left')}${press('lookBack', 'Rear', 'Look behind')}${press('lookRight', 'R ›', 'Look right')}</div>
    <div class="touchleft">
    <div>${press('sigleft', icon('left', 19), 'Signal left', 'tsl')}${press('sigright', icon('right', 19), 'Signal right', 'tsr')}</div>
    <div>${press('left', '◀', 'Steer left')}${press('right', '▶', 'Steer right')}</div></div>
    <div class="touchright"><div>${press('gear', 'R', 'Shift reverse', 'tg')}${press('park', 'P', 'Parking brake', 'tp')}</div>
    <div>${press('brake', 'BRAKE', 'Brake', 'tbr')}${press('gas', 'GAS', 'Accelerate', 'tgas')}</div></div></div>`;
}
function signalIcon(c) {
  if (c === 'stop') return '<span class="stop-oct">STOP</span>';
  if (c === 'yield') return '<span class="yield-tri">YIELD</span>';
  if (['red', 'yellow', 'green'].includes(c))
    return '<span class="light-icon ' + c + '"><i></i><i></i><i></i></span>';
  return icon(c, 25);
}
// Steps for making way when a siren is approaching.
function makeWay(p, r, stopD, signalAction, holdBrake) {
  const title = p.siren.from === 'behind' ? 'Siren behind you' : 'Siren ahead';
  if (p.cross || (!p.block && r < stopD + 4 && p.v > 2))
    return ['siren', title, 'Clear the intersection first, then pull over to the right.', 'bad'];
  if (madeWay(p)) return ['siren', 'Stay stopped', 'Wait until the ambulance has passed.', 'good'];
  if (p.lat > PULLED_OVER) return ['siren', 'Stop at the right edge', holdBrake + '.', 'bad'];
  if (p.pullOver)
    return [
      'siren',
      title + ' · Ease right',
      p.assist ? 'Roll forward gently, then stop at the right edge.' : 'Steer to the right edge and stop.',
      'bad',
    ];
  return ['siren', title + ' · Pull over', signalAction(1) + ', then stop at the right edge.', 'bad'];
}
function coach(p, k, touchMode) {
  const e = edges[p.edge],
    r = e.len - p.s - ENTRY,
    final = isFinal(p),
    park = p.course >= 0 && final;
  const guided = p.route?.length > 0,
    wanted = plannedTurn(p),
    sig = p.sig,
    turn = guided ? wanted : sig || wanted;
  const next = edges[p.route?.[1]] ?? e.to.links[(e.d + 4 + (turn || 0)) % 4];
  const stopD = (p.v * p.v) / (p.rain ? 9.4 : 13.25),
    brakeNow = r <= stopD + p.v * 0.78 + 2;
  const timely = p.sigGrace || e.len - p.s - TURN_AT - NOSE >= SIGNAL;
  const signalAction = (side) =>
    touchMode
      ? 'Tap ' + tdesc(side) + ' signal'
      : 'Press ' + (side === 1 ? k.right : k.left) + ' to signal ' + tdesc(side);
  const holdBrake = touchMode ? 'Hold BRAKE' : 'Hold ' + k.brake + ' to brake';
  if (!p.belt) return null;
  if (p.waiting)
    return ['car', 'Waiting for space', 'You will start as soon as the lane is clear.', 'info'];
  if (p.rain && !p.headlights)
    return ['alert', 'Wet road', 'Switch on low beams and wipers before driving.', 'warn'];
  if (p.gear === 0) return ['park', 'Parking brake set', 'Use ' + k.park + ' to release it.', 'good'];
  const tight = p.gap !== null && p.gap < Math.max(4, stopD + 2.3) && p.v > 1;
  if (p.siren && !tight) return makeWay(p, r, stopD, signalAction, holdBrake);
  if (scanNeeded(p)) {
    const d = p.scan === 1 ? 'right' : 'left',
      btn = k.glance.split(' ')[p.scan % 2];
    if (rightOnRed(p))
      return [
        'red',
        'Right on red · Look ' + d + ' (' + (p.scan + 1) + '/3)',
        (k.pad
          ? 'Push the right stick ' + d
          : 'Hold ' + (touchMode ? (p.scan === 1 ? 'R ›' : '‹ L') : btn)) +
          ' to check. You can wait for green.',
        'warn',
      ];
    return [
      d,
      'Look ' + d + '  ·  ' + (p.scan + 1) + ' of 3',
      touchMode
        ? 'Hold the ' + (p.scan === 1 ? 'R ›' : '‹ L') + ' view button while stopped.'
        : k.pad
          ? 'Hold the right stick ' + d + ' to check for traffic while stopped.'
          : 'Hold ' + btn + ' to check for traffic while stopped.',
      'info',
    ];
  }
  if (p.pullOut && p.gear > 0)
    return [
      'left',
      'Pulling away',
      p.sig === -1
        ? 'Check for traffic. Proceed only when clear.'
        : signalAction(-1) + ' before moving.',
      'info',
    ];
  if (p.gear < 0)
    return ['alert', 'Reverse', 'Check behind you. Stop and shift to Drive to continue.', 'warn'];
  if (p.gap !== null && p.headway !== null && p.headway < safeGap(p.rain) + 0.1 && p.v > 3)
    return [
      'car',
      'Increase following distance',
      p.headway.toFixed(1) + ' s gap · Ease back to ' + safeGap(p.rain) + ' s.',
      'warn',
    ];
  if (tight)
    return ['car', 'Brake for traffic', 'Leave space behind the vehicle ahead.', 'bad'];
  if (p.bus && p.bus.d < 56) {
    const { stage, d } = p.bus;
    if (stage === 'amber')
      return ['school', 'School bus ahead', 'Yellow flashers · Slow down and prepare to stop.', 'warn'];
    if (d < 6 && p.v === 0)
      return [
        'stop',
        'School bus stopped',
        'Wait until the red lights stop flashing and everyone is clear.',
        'warn',
      ];
    const now = d < stopD + p.v * 0.87 + 1.6 && p.v > 0;
    return [
      'stop',
      (now ? 'Brake now' : 'Stop for school bus') + ' · ' + feet(d),
      'Flashing red · Both directions must stop. ',
      now ? 'bad' : 'warn',
    ];
  }
  if (p.cross) {
    if (p.cross.turn)
      return [
        tdesc(p.cross.turn),
        'Turn ' + tdesc(p.cross.turn),
        p.assist
          ? 'Turn assist is steering. Control your speed.'
          : 'Steer into the right lane of ' + edges[p.cross.out].name + '.',
        'info',
      ];
    if (p.v < 0.1) return ['up', 'Keep the crossing clear', 'Move forward when safe.', 'warn'];
    return null;
  }
  if (park) {
    const gap = parkingAt(e) - p.s;
    if (p.sig !== 1)
      return ['park', 'Park on the right', signalAction(1) + ' before pulling over.', 'info'];
    if (gap < -PARK_RANGE)
      return ['park', 'Stop and reverse carefully', 'Return to the marked box at walking pace.', 'warn'];
    if (Math.abs(gap) <= PARK_RANGE && p.v === 0 && p.lat > 4.17)
      return [
        'park',
        'Set the parking brake',
        (touchMode ? 'Tap P' : 'Press ' + k.park) + ' to finish this drive.',
        'good',
      ];
    if (gap < stopD + p.v * 0.8 + 3)
      return ['park', 'Stop in the box', holdBrake + ' · ' + feet(gap) + ' to center.', 'warn'];
    return [
      'park',
      'Pull over in ' + feet(gap),
      'Slow below 10 mph. Parking assist will move to the curb.',
      'info',
    ];
  }
  if (p.gap !== null && p.gap < 5.8 && p.v < 0.5)
    return ['car', 'Leave a gap', 'Wait for traffic to move, then approach the line.', 'info'];
  if (p.lat < 1.48 || p.lat > 4.28)
    return [
      'wheel',
      p.lat < 1.48 ? 'Keep right' : 'Watch the curb',
      'Gently center the car in your lane.',
      'warn',
    ];
  if (final && p.destination)
    return ['pin', e.name, feet(destinationS(p) - p.s) + ' to your destination.', 'info'];
  const late = sig && p.turnLate;
  if (late)
    return [
      'alert',
      'Signal earlier',
      'Allow 100 ft. Retry the approach or cancel and go straight.',
      'warn',
    ];
  if (sig && !next)
    return ['alert', 'No road there', 'Cancel the signal or choose another turn.', 'warn'];
  if (!turn && !next && !sig && r < 87) {
    if (!timely)
      return ['reset', 'Missed the signal point', 'Retry this approach. The road ends here.', 'warn'];
    return [
      'alert',
      'Road ends in ' + feet(r),
      'Signal left or right at least 100 ft before your turn.',
      'warn',
    ];
  }
  if (turn && (!sig || sig !== turn) && r < 86 && r > 19 && timely)
    return [
      tdesc(turn),
      'Turn ' + tdesc(turn) + ' in ' + feet(r + ENTRY - TURN_AT),
      signalAction(turn) + ' now.',
      'info',
    ];
  if (turn && (!sig || sig !== turn) && !timely && (!e.to.links[e.d] || p.course >= 0))
    return [
      'reset',
      'Missed the signal point',
      'Retry the approach and signal 100 ft before turning.',
      'warn',
    ];
  if (!p.block && sig && r < 68 && p.v * MPH > 13)
    return [tdesc(sig), 'Slow for the turn', 'Practice target · 13 mph or less at entry.', 'warn'];
  const near = r < Math.max(61, p.v * 5.75);
  const at = r <= 3.5 && p.v === 0;
  if (near && p.block) {
    if (['stop', 'red', 'yellow'].includes(p.block)) {
      const text = p.block === 'stop' ? 'Stop sign' : p.block === 'red' ? 'Red light' : 'Yellow light';
      if (at && p.block === 'stop')
        return ['stop', 'Hold your stop', 'Stay still until the stop registers.', 'warn'];
      if (at)
        return [
          p.block,
          'Wait for green',
          e.to.noTurnOnRed
            ? 'No turn on red at this intersection.'
            : 'Check the intersection before you enter.',
          'warn',
        ];
      const detail =
        brakeNow && p.v > 1
          ? holdBrake + ' · Stop behind the line.'
          : r < 3.5
            ? 'Come to a complete stop.'
            : r < 14 && p.v < 0.25
              ? 'Edge closer and stop just behind the line.'
              : 'Stop at the white line.';
      return [
        p.block,
        (brakeNow && p.v > 1 ? 'Brake now' : text) + '  ·  ' + feet(r),
        detail,
        brakeNow && p.v > 1 ? 'bad' : 'info',
      ];
    }
    if (p.block === 'walk')
      return [
        'person',
        'Pedestrian crossing',
        at ? 'Wait until the person is clear.' : 'Stop before the line and let the person cross.',
        'warn',
      ];
    if (p.block === 'siren')
      return [
        'siren',
        'Ambulance crossing',
        at ? 'Wait until it has cleared the junction.' : 'Stop behind the line and let it through.',
        'bad',
      ];
    return [
      'yield',
      p.block === 'oncoming'
        ? 'Yield to oncoming traffic'
        : p.block === 'grid'
          ? 'Keep the junction clear'
          : 'Yield to traffic',
      at ? 'Wait for a safe gap.' : 'Slow down. Wait behind the white line if needed.',
      'warn',
    ];
  }
  if (rightOnRed(p))
    return [
      'red',
      'Right on red · Yield first',
      'Turn only if clear, or wait for green. Check your right blind spot.',
      'warn',
    ];
  if (near && (p.didStop || p.light === 'green' || p.light === 'yellow' || control(e) === 'yield')) {
    if (p.light === 'yellow')
      return ['yellow', 'Yellow light', 'Continue cautiously if you cannot stop safely.', 'warn'];
    if (p.didStop && p.release)
      return [
        'up',
        'Lift off the gas',
        'Release the accelerator, check traffic, then press again.',
        'info',
      ];
    if (p.didStop)
      return [
        turn ? tdesc(turn) : 'up',
        'Proceed when safe',
        'Check both ways. ' +
          (sig ? 'Turn ' + tdesc(sig) + ' onto ' + next?.name + '.' : 'Continue straight.'),
        'good',
      ];
    if (control(e) === 'yield')
      return ['yield', 'Yield in ' + feet(r), 'Slow down and look for cross traffic.', 'info'];
    return [
      'green',
      'Green light  ·  ' + feet(r),
      'Check for pedestrians and traffic before entering.',
      'good',
    ];
  }
  if (next?.limit < e.limit && r < 83)
    return ['alert', next.limit + ' mph ahead', 'Slow down before entering ' + next.name + '.', 'warn'];
  if (turn && sig === turn)
    return [
      tdesc(turn),
      tdesc(turn) === 'left' ? 'Left turn signaled' : 'Right turn signaled',
      next?.name + ' · ' + feet(r + ENTRY - TURN_AT),
      'info',
    ];
  if (guided || turn)
    return [
      turn ? tdesc(turn) : 'up',
      (turn ? 'Turn ' + tdesc(turn) : 'Continue straight') + '  ·  ' + feet(r + ENTRY - TURN_AT),
      next?.name || e.name,
      'info',
    ];
  if (p.rain)
    return [
      'car',
      'Rain target · ' + safeLimit(true, e.limit) + ' mph',
      'Leave four seconds and brake gently.',
      'info',
    ];
  if (e.road.school)
    return ['school', 'School zone', '15 mph posted · Watch for people crossing.', 'warn'];
  return null;
}
const formatCard = ([symbol, title, detail]) =>
  `<div class="card-icon">${signalIcon(symbol)}</div><div><b>${escapeHTML(title)}</b><small>${escapeHTML(detail)}</small></div>`;
export class Hud {
  constructor(root, i, split) {
    this.index = i;
    this.k = binds[i];
    this.split = split;
    const k = this.k;
    const el = document.createElement('div');
    el.className = 'view player' + i;
    root.append(el);
    this.el = el;
    el.innerHTML = `
      <div class="score glass">
        <span class="shield">${icon('shield', 26)}</span>
        <div><span class="scorelabel">${split ? 'DRIVER ' + (i + 1) : 'DRIVE SCORE'}</span><div class="scoretrack"><i></i></div></div>
        <b>100</b>
        <div class="errandbar glass" hidden></div>
      </div>
      <div class="nav-card instruction" hidden></div>
      <div class="names"></div><span class="looklabel" hidden></span>
      <button class="minimap" aria-label="Map and destinations" data-do="map" data-i="${i}" title="Open map (${split ? i + 1 : 'M'})">
        <canvas></canvas>
        <span class="mapshortcut">${key(split ? i + 1 : 'M')}</span>
        <span class="meetflag" hidden>${icon('flag', 15)}</span>
        <span class="location">${icon('pin', 17)}<b></b></span>
      </button>
      <div class="speedbox">
        <div class="rain-target" hidden></div><div class="limit"><span>SPEED<br>LIMIT</span><b>25</b></div>
        <div class="speed">${gauge()}</div>
      </div>
      <div class="bottomcenter">
        <div class="toast" aria-live="polite" hidden></div>
        <button class="belt" data-do="belt" data-i="${i}">${icon('belt', 24)}<span>Buckle up to drive</span>${key(k.belt)}</button>
        <button hidden class="belt lampbtn" data-do="headlights" data-i="${i}">${icon('light', 22)}<span>Low beams &amp; wipers</span>${key(k.lights)}</button>
        <button class="keys" data-do="guide" aria-label="View controls">${controls(k, split)}</button>
      </div>
      <div class="result" hidden></div>
      ${touch()}`;
    const get = (s) => el.querySelector(s);
    this.gauge = get('.digits b');
    this.dial = get('.dial');
    this.needle = get('.needle');
    this.gear = get('.gear');
    this.limit = get('.limit b');
    this.arrows = [get('.turnleft'), get('.turnright')];
    this.signalButtons = [get('.tsl'), get('.tsr')];
    this.gearButton = get('.tg');
    this.score = get('.score b');
    this.track = get('.scoretrack i');
    this.scorelabel = get('.scorelabel');
    this.map = get('.minimap canvas');
    this.location = get('.location b');
    this.meetflag = get('.meetflag');
    this.belt = get('.belt');
    this.lamps = get('.lampbtn');
    this.target = get('.rain-target');
    this.instruction = get('.instruction');
    this.toast = get('.toast');
    this.names = get('.names');
    this.looklabel = get('.looklabel');
    this.result = get('.result');
    this.errandbar = get('.errandbar');
    this.errandKey = '';
    this.lastMap = -2;
    this.mapPoint = null;
    this.resultKey = '';
    this.instructionKey = '';
    this.toastKey = '';
    this.speed = -1;
  }
  update(p, state, view, touchMode) {
    const e = edges[p.edge],
      v = p.v * MPH;
    const current = p.cross ? Math.min(e.limit, edges[p.cross.out].limit) : e.limit;
    const mph = v > 0 ? Math.max(1, Math.round(v)) : 0;
    if (this.speed !== mph) {
      this.gauge.textContent = mph;
      this.speed = mph;
    }
    if (v !== this.lastRaw) {
      this.dial.style.strokeDasharray = Math.min(v, 60) + ' 61';
      this.needle.setAttribute('transform', 'rotate(' + (-126 + Math.min(v, 60) * 4.2) + ' 110 110)');
      this.lastRaw = v;
    }
    setText(this.gear, !p.belt || p.gear === 0 ? 'P' : p.gear < 0 ? 'R' : 'D');
    setText(this.gearButton, p.gear === -1 ? 'D' : 'R');
    setText(this.limit, current);
    this.limit.parentElement.classList.toggle('warning', v > current);
    for (let i = 0; i < 2; i++) {
      const active = p.sig === i * 2 - 1;
      this.arrows[i].classList.toggle('on', active && state.time % 0.82 < 0.41);
      this.signalButtons[i].classList.toggle('on', active);
    }
    setText(this.score, p.score);
    this.track.style.width = p.score + '%';
    this.el.classList.toggle('low', p.score < 80);
    this.belt.hidden = p.belt;
    this.lamps.hidden = !p.belt || !p.rain || p.headlights;
    this.target.hidden = !p.rain;
    if (p.rain) setText(this.target, 'WET · ' + safeLimit(true, current) + ' MPH');
    this.looklabel.hidden = !view.look;
    if (view.look)
      setText(
        this.looklabel,
        view.look === Math.PI ? 'Rear view' : view.look < 0 ? 'Looking left' : 'Looking right'
      );
    this.el.classList.toggle('scan', scanNeeded(p));
    this.el.classList.toggle('ready', !p.belt || !this.lamps.hidden);
    if (p.course >= 0) {
      const c = COURSES[p.course];
      setText(
        this.scorelabel,
        (this.split ? 'P' + (this.index + 1) + ' · ' : '') +
          'LEG ' +
          (c.path.length - p.route.length + 1) +
          ' / ' +
          c.path.length
      );
    } else setText(this.scorelabel, this.split ? 'DRIVER ' + (this.index + 1) : 'DRIVE SCORE');
    this.el.classList.toggle('drivercam', view.camera === 1);
    if (!this.mapPoint || Math.abs(state.time - this.lastMap) > 0.075 || dist(p, this.mapPoint) > 2) {
      setText(this.location, e.name);
      this.meetflag.hidden = !state.pin || state.pin.id === p.destination?.pin;
      drawMap(this.map, p, state);
      this.lastMap = state.time;
      this.mapPoint = { x: p.x, z: p.z };
    }
    const machine = coach(p, this.k, touchMode);
    const message = p.message && p.message.until > state.time ? p.message : null;
    const msg = message
      ? [
          message.type === 'bad' ? 'alert' : message.type === 'good' ? 'check' : 'info',
          message.title,
          message.detail,
          message.type,
        ]
      : null;
    this.card('instruction', p.retry || p.completed ? null : machine);
    this.card('toast', p.retry || p.completed || !p.belt || !this.lamps.hidden ? null : msg);
    this.updateResult(p, view);
    this.updateErrand(view.errand, state.time);
    if ((state.players.length > 1 || state.ghost) && view.project) {
      let html = '';
      if (state.ghost && dist(p, state.ghost) > 3.2 && dist(p, state.ghost) < 132) {
        const q = view.project(state.ghost, 2.18);
        if (q.visible)
          html += `<span class="ghosttag" style="left:${q.x}px;top:${q.y}px">${escapeHTML(state.ghost.label)}</span>`;
      }
      for (const other of state.players) {
        if (
          p === other ||
          p.id === other.id ||
          other.away ||
          other.completed ||
          other.retry ||
          other.waiting ||
          dist(p, other) > 132
        )
          continue;
        const q = view.project(other, 2.18);
        if (q.visible)
          html +=
            '<span style="left:' +
            q.x +
            'px;top:' +
            q.y +
            'px"><i style="background:' +
            PRESETS[other.color] +
            '"></i>' +
            escapeHTML(other.name) +
            '</span>';
      }
      this.names.innerHTML = html;
    } else if (this.names.childNodes.length) this.names.textContent = '';
  }
  card(type, data) {
    // The voice keeps its own memory of what it said, so give it every frame.
    this.voice?.card(data, type);
    const k = data ? data.join('|') : '';
    if (this[type + 'Key'] === k) return;
    this[type + 'Key'] = k;
    const el = this[type];
    el.hidden = !data;
    if (data) {
      el.dataset.tone = data[3];
      el.innerHTML = formatCard(data);
    }
  }
  updateErrand(run, time) {
    const key = run ? [run.at, run.stops.length, Math.floor(time - run.startedAt)].join() : '';
    if (key === this.errandKey) return;
    this.errandKey = key;
    this.errandbar.hidden = !run;
    if (!run) return;
    const name = stopName(run);
    this.errandbar.innerHTML = `${icon(run.daily ? 'sun' : 'flag', 16)}<span><small>${run.daily ? 'Daily' : 'Errand'} ${run.at + 1} of ${run.stops.length}</small><b>${escapeHTML(name)}</b></span><time>${clock(time - run.startedAt)}</time>`;
  }
  useBinds(k) {
    if (this.k === k) return;
    this.k = k;
    this.el.querySelector('.keys').innerHTML = controls(k, this.split);
    this.belt.querySelector('kbd').textContent = k.belt;
    this.lamps.querySelector('kbd').textContent = k.lights;
    // Redraw cards so their key hints match the new controls.
    this.instructionKey = '';
    this.resultKey = '';
  }
  updateResult(p, view = {}) {
    const keyName =
      p.retry?.reason ||
      (p.completed ? ['win', p.course, p.score, view.previousBest ?? ''].join(':') : '');
    if (keyName === this.resultKey) return;
    this.resultKey = keyName;
    this.result.hidden = !keyName;
    if (!keyName) return;
    const hint = key(this.k.pad ? 'A' : this.split && !this.index ? this.k.belt : '↵');
    if (p.completed) {
      this.result.innerHTML = this.report(p, view, hint);
      return;
    }
    const redo = p.retry.full;
    const subtitle = p.course >= 0 ? 'Driving school' : 'Free drive';
    const label = redo ? 'Restart drive' : 'Retry approach';
    this.result.innerHTML = `<section><div class="result-icon">${icon('alert', 33)}</div>
      <div class="eyebrow">${subtitle} · −${p.retry.points} POINTS</div>
      <h2>${escapeHTML(p.retry.reason)}</h2><p>${escapeHTML(p.retry.detail)}</p>
      <button data-i="${this.index}" data-do="retry" class="primary">${label} ${hint}</button></section>`;
  }
  // A lesson debrief: stars, personal best, time and what to review.
  report(p, view, hint) {
    const c = COURSES[p.course],
      solo = !this.split,
      next = solo ? COURSES[p.course + 1] : null;
    const earned = starsFor(p),
      prev = view.previousBest || 0;
    const time = p.finishedAt != null && p.startedAt != null ? clock(p.finishedAt - p.startedAt) : '–';
    const badge = !prev
      ? ['first', 'First pass']
      : p.score > prev
        ? ['best', 'New best · was ' + prev]
        : ['', 'Your best · ' + prev];
    const title = c.exam ? 'Test passed' : p.errors ? 'Drive complete' : 'Perfect drive';
    const button = (cmd, label, cls = 'secondary', value = '') =>
      `<button data-i="${this.index}" data-do="${cmd}" ${value !== '' ? 'data-value="' + value + '"' : ''} class="${cls}">${label}</button>`;
    const log = p.history.length
      ? `<ul class="reportlog">${p.history
          .slice(0, 3)
          .map(
            (t) =>
              `<li><strong>−${t.points}</strong><span><b>${escapeHTML(t.reason)}</b><small>${escapeHTML(t.road)}</small></span></li>`
          )
          .join('')}</ul>${p.errors > 3 ? '<small class="more">+' + (p.errors - 3) + ' more in the drive log</small>' : ''}`
      : `<p>Parked safely with no corrections. ${next ? 'Ready for the next lesson.' : 'You have finished every lesson.'}</p>`;
    const extras = solo
      ? [
          button('course', c.exam ? 'Retake test' : 'Retry lesson', 'secondary', p.course),
          p.errors ? button('rules', 'Review rules') : '',
          next ? button('finish', 'Free drive') : '',
          button('courses', 'All lessons'),
        ].filter(Boolean)
      : [];
    return `<section class="report"><div class="result-icon win">${icon('trophy', 30)}</div>
      <div class="eyebrow">Lesson ${p.course + 1} · ${escapeHTML(c.name)}</div>
      <h2>${title}</h2>
      <div class="stars" role="img" aria-label="${earned} of 3 stars">${[1, 2, 3].map((n) => `<i class="${n <= earned ? 'on' : ''}">${icon('star', 26)}</i>`).join('')}</div>
      <span class="badge ${badge[0]}">${badge[1]}</span>${view.ghostSaved ? '<span class="badge ghostbadge">Ghost saved</span>' : ''}
      <div class="reportstats">
        <div><b>${p.score}</b><small>Score</small></div>
        <div><b>${time}</b><small>Time</small></div>
        <div><b>${p.clean}</b><small>Junctions</small></div>
        <div><b>${p.errors}</b><small>Corrections</small></div>
      </div>
      ${log}
      ${next ? button('course', 'Next: ' + escapeHTML(next.name) + ' ' + hint, 'primary', p.course + 1) : button('finish', 'Continue driving ' + hint, 'primary')}
      ${extras.length ? '<div class="reportactions">' + extras.join('') + '</div>' : ''}</section>`;
  }
}
// Three stars for no corrections, two for a strong recovery, one for finishing.
export const starsFor = (p) => (!p.errors ? 3 : p.score >= 85 ? 2 : 1);
export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
