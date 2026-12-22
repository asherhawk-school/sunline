import {
  nodes,
  edges,
  roads,
  START,
  SPAWN,
  COURSES,
  PRESETS,
  LANE,
  HALF,
  ENTRY,
  NOSE,
  TURN_AT,
  MPH,
  SIGNAL,
  position,
  planTrip,
  makeTurn,
  alongTurn,
  light,
  control,
  turnOf,
  findPath,
  rng,
  clamp,
  rad,
  wrap,
  dist,
  safeName,
  safePlate,
  PLATE,
  district,
  isBusStreet,
  busCenter,
  busDistance,
  BUS_ZONE,
} from './world.js';
import {
  callAmbulance,
  driveAmbulance,
  mayCall,
  approaching,
  claims,
  nearJunction,
  madeWay,
  PULL_LAT,
  PULLED_OVER,
} from './siren.js';

export const STEP = 1 / 60;
export const MAX_DRIVERS = 8;
export const PARK_WIDTH = HALF - 0.98;
export const PARK_LAT = PARK_WIDTH - 0.24;
export const PARK_RANGE = 5;
export const TURN_MPH = 13;
// These are deliberately conservative *practice targets*, separate from
// the regulatory signs. See the handbook's wet-road guidance in the guide.
export const safeLimit = (rain, posted) => (rain ? Math.max(10, posted - 5) : posted);
export const safeGap = (rain) => (rain ? 4 : 3);
const allActions = new Set([
  'belt',
  'gear',
  'park',
  'left',
  'right',
  'recover',
  'retry',
  'course',
  'drive',
  'destination',
  'cancel',
  'paint',
  'plate',
  'name',
  'limiter',
  'assist',
  'away',
  'headlights',
  'reset',
  'share',
  'joinPin',
  'clearPin',
]);
export const validAction = (action) => allActions.has(action);
export const inputKeys = ['gas', 'brake', 'left', 'right', 'lookLeft', 'lookRight'];
// Pedals and steering accept 0–1 from analog triggers and sticks. Keys send
// true, which is full travel. Looking is always on or off.
export const analogKeys = new Set(['gas', 'brake', 'left', 'right']);
export function validInput(v) {
  const input = {};
  for (const k of inputKeys) {
    const raw = v?.[k];
    if (raw === true) input[k] = analogKeys.has(k) ? 1 : true;
    else if (analogKeys.has(k))
      input[k] = typeof raw === 'number' && raw >= 0.02 ? Math.min(1, Math.round(raw * 100) / 100) : 0;
    else input[k] = raw === 1;
  }
  return input;
}
export function parkingAt(e) {
  return e.len * 0.61;
}
export function plannedTurn(p) {
  const e = edges[p.edge],
    next = edges[p.route?.[1]];
  if (next && next.from === e.to) return turnOf(e.d, next.d);
  const options = e.to.links.filter((v) => v && v.to !== e.from);
  return options.length === 1 ? turnOf(e.d, options[0].d) : null;
}
export const isFinal = (p) => p.route?.length === 1 && p.route[0] === p.edge;
export function destinationS(p) {
  return p.destination?.s ?? parkingAt(edges[p.edge]);
}
const blank = () => ({ gas: 0, brake: 0, left: 0, right: 0 });
// A circular red permits an optional right at unsigned junctions. This only
// opens the possibility. Scanning, pedestrians and traffic still gate entry.
export function rightOnRed(p) {
  const e = edges[p.edge];
  return (
    !p.bot &&
    !p.cross &&
    p.light === 'red' &&
    !e.to.noTurnOnRed &&
    p.sig === 1 &&
    !p.pullOver &&
    !p.turnLate &&
    !!e.to.links[(e.d + 1) % 4] &&
    p.didStop
  );
}
export function scanNeeded(p) {
  return (
    !p.cross &&
    p.didStop &&
    p.scan < 3 &&
    ((p.course >= 0 && control(edges[p.edge]) === 'stop') || rightOnRed(p))
  );
}

function locate(c) {
  const e = edges[c.edge];
  let t;
  if (c.cross) {
    const data = c.cross;
    t = alongTurn(makeTurn(e, edges[data.out]), data.at);
    t.x += Math.cos(t.h) * (c.lat - LANE);
    t.z += Math.sin(t.h) * (c.lat - LANE);
  } else t = position(e, c.s, c.lat);
  c.x = t.x;
  c.z = t.z;
  c.h = t.h + c.yaw;
}
function resetApproach(c) {
  c.didStop = false;
  c.holdTime = 0;
  c.stoppedAt = null;
  c.light = null;
  c.yellowClear = false;
  c.scan = 0;
  c.scanTime = 0;
  c.dwell = 0;
  c.inJunction = 0;
  c.block = '';
  c.turnLate = false;
  c.sig = 0;
  c.sigAt = 0;
  c.followTime = 0;
  c.headway = null;
  c.gap = null;
  c.parkIntent = false;
  c.pullOver = false;
  c.sigGrace = false;
  c.sirenHold = '';
}
function moveTo(c, e, s) {
  c.edge = e.id;
  c.s = s;
  c.cross = null;
  c.lat = LANE;
  c.yaw = 0;
  c.steer = 0;
  c.v = 0;
  c.gear = 1;
  c.braking = true;
  c.input = blank();
  c.release = true;
  c.pullOut = false;
  resetApproach(c);
  locate(c);
}
function newCar(id, name, color, bot = false) {
  return {
    id,
    name: safeName(name),
    color,
    plate: PLATE,
    bot,
    belt: bot,
    headlights: true,
    limiter: true,
    assist: true,
    away: false,
    score: 100,
    miles: 0,
    clean: 0,
    streak: 0,
    errors: 0,
    history: [],
    seq: 0,
    message: null,
    lock: 0,
    retry: null,
    course: -1,
    route: [],
    completed: false,
    destination: null,
    cooldowns: {},
    visited: [],
    siren: null,
    sirenLegs: [],
    yields: 0,
    input: blank(),
  };
}
// Helpers for a simulated stop-controlled intersection. Time ties yield to the right.
function goesFirst(a, b) {
  if (a.stoppedAt == null) return false;
  if (b.stoppedAt == null) return true;
  const diff = a.stoppedAt - b.stoppedAt;
  if (Math.abs(diff) > 0.22) return diff < 0;
  const turn = turnOf(edges[b.edge].d, edges[a.edge].d);
  if (Math.abs(turn) === 1) return turn === -1;
  if (a.sig === -1 && b.sig !== -1) return false;
  if (b.sig === -1 && a.sig !== -1) return true;
  return diff < 0 || (diff === 0 && a.id < b.id);
}
function unoccupied(c) {
  return c.retry || c.away || c.completed || c.waiting;
}
export class Simulation {
  constructor({ traffic = 30, seed = 3301, rain = false, sirens = true } = {}) {
    this.rain = !!rain;
    this.pin = null;
    this.pinSerial = 0;
    this.time = 0;
    this.rand = rng(seed);
    this.players = new Map();
    this.bots = [];
    this.cars = [];
    this.walkers = [];
    this.bus = { start: -100, stage: 'off', t: 0 };
    // Ambulances use their own random sequence, so traffic stays the same
    // whether or not they visit during free drives.
    this.sirens = sirens;
    this.siren = null;
    this.sirenSerial = 0;
    this.sirenRand = rng(seed + 977);
    this.nextSiren = 40 + this.sirenRand() * 40;
    this.populate(traffic);
  }
  populate(count) {
    const available = edges.filter(
      (e) => e.road !== START.road && e.road.id !== START.to.links[0].road.id
    );
    for (let i = 0; i < count; i++) {
      const e =
        i === 0
          ? START.road.forward
          : i === 1
            ? START.to.links[0].road.forward
            : available.splice(Math.floor(this.rand() * available.length), 1)[0];
      if (!e) break;
      const b = newCar('t' + i, 'Traffic', i === 0 ? 2 : Math.floor(this.rand() * PRESETS.length), true);
      moveTo(b, e, i === 0 ? 33 : i === 1 ? 76 : e.len * (0.18 + this.rand() * 0.5));
      b.v = 6;
      b.cruise = 0.7 + this.rand() * 0.2;
      this.chooseExit(b);
      this.bots.push(b);
    }
    this.cars = [...this.bots];
    for (const n of nodes) {
      if (![24, 22, 32, 33, 42, 52, 54, 55, 6, 41, 46, 67, 72, 74, 83, 16, 26, 43].includes(n.key))
        continue;
      const legs = n.links.filter(Boolean);
      const side = n.key === 24 ? 2 : n.key === 32 ? 2 : legs[Math.floor(this.rand() * legs.length)].d;
      this.walkers.push({
        node: n.id,
        side,
        wait: n.key === 24 ? 5.6 : this.rand() * 14,
        progress: -1,
        dir: this.rand() < 0.5 ? -1 : 1,
        x: n.x,
        z: n.z,
        h: 0,
        speed: 1.25 + this.rand() * 0.42,
      });
    }
    this.walk(0);
  }
  chooseExit(b) {
    const e = edges[b.edge],
      options = e.to.links.filter((t) => t && t.to !== e.from);
    let out = e.to.links[e.d];
    if (!out || this.rand() < 0.37) out = options[Math.floor(this.rand() * options.length)];
    b.out = out.id;
    b.plan = turnOf(e.d, out.d);
  }
  freePoint(e, s, except, initial = false) {
    const clear = (k, spacing = 7.8) => {
      const point = position(e, k);
      return this.cars.every(
        (c) =>
          c === except ||
          c.waiting ||
          dist(c, point) > (edges[c.edge].road === e.road && c.edge !== e.id && !c.cross ? 3.4 : spacing)
      );
    };
    if (initial && this.cars.some((c) => !c.bot && c !== except && c.edge === e.id)) {
      // Prefer at least a three-second gap at 25 mph when two friends set off.
      let best = -1,
        candidate = null;
      for (let k = ENTRY + 7; k <= e.len - ENTRY - 42; k += 1) {
        if (!clear(k)) continue;
        const q = position(e, k);
        const spacing = Math.min(
          ...this.cars.filter((c) => !c.bot && c !== except).map((c) => dist(c, q))
        );
        const score = Math.min(spacing, 42) - Math.abs(s - k) * 0.003;
        if (score > best) {
          best = score;
          candidate = k;
        }
      }
      if (candidate !== null) return candidate;
    }
    if (clear(s)) return s;
    for (let j = 1; j < 16; j++) {
      for (const k of [s - j * 10, s + j * 10])
        if (k > ENTRY + 4 && k < e.len - ENTRY - 36 && clear(k)) return k;
    }
    // A full room starting the shortest lessons can fill every coarse space.
    // Check for a safe opening between cars, keeping room to signal in time.
    let best = 0,
      candidate = null;
    for (let k = ENTRY + 3; k <= e.len - ENTRY - 34; k += 0.25) {
      if (!clear(k, 5.6)) continue;
      const q = position(e, k);
      const gap = Math.min(
        ...this.cars.filter((c) => c !== except && c.edge === e.id).map((c) => dist(c, q))
      );
      if (gap > best) {
        best = gap;
        candidate = k;
      }
    }
    return candidate;
  }
  add(id, name = 'Driver', color = 0) {
    if (this.players.size >= MAX_DRIVERS || this.players.has(id)) return;
    const p = newCar(id, name, Number.isInteger(color) && PRESETS[color] ? color : 0);
    p.rain = this.rain;
    p.headlights = !this.rain;
    this.players.set(id, p);
    this.start(p, -1);
    this.cars.push(p);
    return p;
  }
  setWeather(rain) {
    if ([...this.players.values()].some((p) => p.v > 0 || p.cross)) return false;
    this.rain = !!rain;
    for (const p of this.players.values()) {
      p.rain = this.rain;
      p.headlights = !this.rain;
    }
    return true;
  }
  remove(id) {
    if (this.pin?.owner === id) this.pin = null;
    this.players.delete(id);
    this.cars = [...this.bots, ...this.players.values()];
  }
  start(p, course) {
    const c = COURSES[course];
    const e = c ? edges[c.path[0]] : START;
    const s = this.freePoint(e, e.len - (c ? c.start : SPAWN), p, true);
    Object.assign(p, {
      score: 100,
      miles: 0,
      clean: 0,
      streak: 0,
      errors: 0,
      history: [],
      retry: null,
      lock: 0,
      cooldowns: {},
      completed: false,
      course,
      route: c ? [...c.path] : [],
      destination: null,
      message: null,
      visited: [],
      siren: null,
      sirenLegs: [],
      yields: 0,
      startedAt: this.time,
      finishedAt: null,
    });
    if (this.siren?.target === p.id) this.siren = null;
    moveTo(p, e, s ?? ENTRY + 3);
    p.release = false;
    p.waiting = s === null;
    p.visited.push(district(p));
    if (c) this.notify(p, c.name, c.desc, 'info', 4);
  }
  notify(p, title, detail, type = 'info', seconds = 3) {
    p.message = { title, detail, type, until: this.time + seconds, seq: ++p.seq };
  }
  fault(p, reason, detail, points = 10, redo = false) {
    if (p.bot || p.retry || p.completed || p.cooldowns[reason] > this.time) return;
    p.cooldowns[reason] = this.time + 3.5;
    p.score = Math.max(0, p.score - points);
    p.errors++;
    p.streak = 0;
    p.history.unshift({ reason, detail, points, road: edges[p.edge].name });
    p.history.length = Math.min(8, p.history.length);
    this.notify(p, reason + '  −' + points, detail, 'bad', 4.5);
    if (redo || p.course >= 0 || p.score === 0) {
      const full = !!COURSES[p.course]?.exam || p.score === 0;
      p.retry = { reason, detail, full, points };
      p.v = 0;
      p.input = blank();
      p.braking = true;
      p.message = null;
    }
  }
  halt(p, reason, detail, points = 10, redo = false) {
    p.v = 0;
    p.braking = true;
    p.release = true;
    p.lock = this.time + 0.5;
    this.fault(p, reason, detail, points, redo);
  }
  recover(p, penalty = false) {
    if (p.retry?.full) {
      this.start(p, p.course);
      return;
    }
    if (penalty && p.course >= 0 && !p.retry) {
      this.fault(p, 'Approach reset', 'Repeat this leg from a safe position.', 2, true);
      return;
    }
    // Repeating a leg calls a fresh ambulance if this driver still needs one.
    if (this.siren?.target === p.id) this.siren = null;
    p.siren = null;
    const e = edges[p.edge];
    const s = this.freePoint(e, Math.max(ENTRY + 5, e.len - Math.min(100, e.len * 0.67)), p);
    moveTo(p, e, s ?? ENTRY + 3);
    p.waiting = s === null;
    p.retry = null;
    p.message = null;
    p.lock = 0;
    p.cooldowns = {};
    this.notify(p, 'Ready to try again', 'Check your surroundings before you move.', 'info', 3);
  }
  action(id, action, value) {
    const p = this.players.get(id);
    if (!p || !validAction(action)) return;
    if (action === 'away') {
      if (
        p.away &&
        !value &&
        !p.retry &&
        !p.completed &&
        this.cars.some(
          (c) =>
            c !== p &&
            !unoccupied(c) &&
            (dist(p, c) < 7 || (p.cross && c.cross && edges[p.edge].to === edges[c.edge].to))
        )
      ) {
        this.recover(p);
      }
      p.away = !!value;
      p.input = blank();
      p.v = 0;
      p.release = true;
      return;
    }
    if (action === 'name') {
      p.name = safeName(value);
      return;
    }
    if (action === 'plate') {
      p.plate = safePlate(value);
      return;
    }
    if (action === 'paint') {
      if (Number.isInteger(value) && PRESETS[value]) p.color = value;
      return;
    }
    if (action === 'headlights') {
      if (p.rain && !p.headlights) {
        p.headlights = true;
        this.notify(
          p,
          'Low beams and wipers on',
          'Use a four-second practice gap. Brake earlier in the rain.',
          'good',
          4
        );
      }
      return;
    }
    if (action === 'limiter' || action === 'assist') {
      p[action] = !!value;
      return;
    }
    if (action === 'course' && Number.isInteger(value) && COURSES[value]) {
      this.start(p, value);
      return;
    }
    if (action === 'drive' || action === 'reset') {
      this.start(p, -1);
      return;
    }
    if (action === 'retry' && p.retry) {
      this.recover(p);
      return;
    }
    if (action === 'recover' && !p.completed) {
      this.recover(p, true);
      return;
    }
    if (action === 'clearPin') {
      if (this.pin?.owner === p.id && this.pin.id === value) this.pin = null;
      return;
    }
    if (action === 'cancel') {
      if (p.retry) return;
      p.route = [];
      p.destination = null;
      p.course = -1;
      p.retry = null;
      p.completed = false;
      p.parkIntent = false;
      return;
    }
    if (p.retry || p.completed) return;
    if (action === 'destination' || action === 'share' || action === 'joinPin') {
      if (action === 'joinPin' && (!this.pin || this.pin.id !== value)) {
        this.notify(p, 'Meeting point changed', 'Check the map for the latest location.', 'info');
        return;
      }
      const point = action === 'joinPin' ? this.pin : value;
      const trip = planTrip(p, point);
      if (!trip) return;
      const r = roads[trip.destination.road];
      if (action === 'share') {
        if (this.pin && this.pin.owner !== p.id) {
          this.notify(
            p,
            'There is already a meeting point',
            'Join it from the map or start your own route.',
            'info'
          );
          return;
        }
        const s =
          trip.destination.edge === r.forward.id ? trip.destination.s : r.len - trip.destination.s;
        this.pin = { road: r.id, s, id: ++this.pinSerial, owner: p.id, name: p.name };
        // Invitations never replace someone else's lesson or directions.
        for (const friend of this.players.values()) {
          if (friend !== p && !friend.retry && !friend.completed && friend.course < 0 && !friend.message)
            this.notify(
              friend,
              'Meet on ' + r.name,
              p.name + ' shared a meeting point. Open the map to join.',
              'info',
              5
            );
        }
      }
      if (action !== 'destination') trip.destination.pin = this.pin.id;
      p.course = -1;
      p.route = trip.route;
      p.parkIntent = false;
      p.destination = trip.destination;
      // Directions can arrive right before a junction, such as at the end of an
      // errand stop. The first signal is then not counted as late.
      const e = edges[p.edge];
      if (!p.cross && e.len - p.s - TURN_AT - NOSE < SIGNAL + 12) p.sigGrace = true;
      if (action === 'share') {
        this.notify(p, 'Meeting point shared', 'Other drivers can join from their maps.', 'good', 3.5);
        return;
      }
      this.notify(p, 'Route set', r.name + '  ·  Follow the directions on your map.', 'info', 2);
      return;
    }
    if (action === 'belt') {
      if (!p.belt) {
        p.belt = true;
        p.release = false;
        this.notify(p, 'Seat belt on', 'Check your mirrors and blind spots before moving.', 'good', 2.8);
      } else if (p.gear === 0 && p.v === 0) {
        p.belt = false;
      } else this.notify(p, 'Keep your belt on', 'Set the parking brake before unbuckling.', 'info');
      return;
    }
    if (!p.belt) return;
    if (action === 'gear' || action === 'park') {
      if (Math.abs(p.v) > 0.04 || p.cross) {
        this.notify(p, 'Stop first', 'Come to a complete stop outside the intersection.', 'warn');
        return;
      }
      if (action === 'gear') {
        p.gear = p.gear === -1 ? 1 : -1;
        p.release = true;
        this.notify(
          p,
          p.gear === -1 ? 'Reverse' : 'Drive',
          p.gear === -1
            ? 'Check behind you. Use the gas gently to back up.'
            : 'Check traffic before moving forward.'
        );
        return;
      }
      if (p.gear === 0) {
        p.gear = 1;
        p.release = true;
        p.pullOut = true;
        this.notify(p, 'Check for traffic', 'Signal left before moving away from the curb.');
        return;
      }
      const e = edges[p.edge];
      if (p.sig !== 1) {
        this.notify(p, 'Signal right to park', 'Let other drivers know you are pulling over.', 'warn');
        return;
      }
      if (
        e.road.bridge ||
        p.s < 19 ||
        p.s > e.len - 19 ||
        Math.abs(p.yaw) > 0.11 ||
        p.lat < PARK_WIDTH - 0.4572 ||
        Math.abs(e.from.y - e.to.y) > 0.5
      ) {
        this.notify(
          p,
          'Find a safe curb',
          'Park parallel within 18 in of a flat curb, away from bridges and crossings.',
          'warn',
          4
        );
        return;
      }
      if (p.course >= 0) {
        if (!isFinal(p) || Math.abs(p.s - parkingAt(e)) > PARK_RANGE) {
          this.notify(
            p,
            'Use the marked spot',
            'Follow the route and stop inside the final curbside box.',
            'warn'
          );
          return;
        }
        if (!p.parkIntent || p.sig !== 1) {
          this.fault(p, 'Parking signal', 'Signal right before pulling over to park.', 5, true);
          return;
        }
        p.completed = true;
        p.finishedAt = this.time;
        p.message = null;
      }
      p.gear = 0;
      p.sig = 0;
      p.parkIntent = false;
      p.braking = true;
      this.notify(p, 'Parking brake set', 'Press Park again to select Drive.', 'good');
      return;
    }
    if (action === 'left' || action === 'right') {
      if (p.cross) {
        this.notify(p, 'Finish crossing first', 'Choose your next signal once you exit the junction.');
        return;
      }
      const e = edges[p.edge],
        sign = action === 'left' ? -1 : 1;
      p.sig = p.sig === sign ? 0 : sign;
      p.sigAt = p.s;
      if (p.pullOut) {
        p.message = null;
        return;
      }
      // Signaling right for a siren means pulling over, not turning.
      p.pullOver = !!(p.siren && p.sig === 1);
      if (p.pullOver) {
        p.turnLate = false;
        p.message = null;
        return;
      }
      p.parkIntent = !!(p.course >= 0 && isFinal(p) && p.sig === 1);
      p.turnLate = !!(p.sig && !p.parkIntent && !p.sigGrace && e.len - p.s - TURN_AT - NOSE < SIGNAL);
      if (p.turnLate)
        this.notify(
          p,
          'Late turn signal',
          'Signal for the last 100 ft. Cancel to continue straight or retry this approach.',
          'warn',
          4
        );
      else if (p.sig && !p.parkIntent && !e.to.links[(e.d + p.sig + 4) % 4])
        this.notify(p, 'No road there', 'Cancel the signal or choose an open street.', 'warn', 3);
      else p.message = null;
    }
  }
  input(id, data) {
    const p = this.players.get(id);
    if (p && !p.retry && !p.away) {
      p.input = validInput(data);
      if (!p.input.gas) p.release = false;
    }
  }
  walk(dt) {
    for (const w of this.walkers) {
      const n = nodes[w.node],
        arm = n.links[w.side];
      const siren = this.siren && nearJunction(this.siren, n);
      if (w.progress < 0) {
        w.wait -= dt;
        if (w.wait <= 0) {
          const clear = !this.cars.some((c) => {
            if (unoccupied(c)) return false;
            if (c.cross && edges[c.edge].to === n) return true;
            if (edges[c.edge].to !== n) return false;
            const gap = edges[c.edge].len - c.s - ENTRY;
            return c.v > 1 && gap < c.v * 0.8 + (c.v * c.v) / 9 + 2;
          });
          const phase =
            n.kind !== 'light' ||
            (light(n, w.side, this.time) === 'red' &&
              light(n, w.side + 1, this.time) === 'green' &&
              light(n, w.side + 1, this.time + 7) === 'green');
          if (clear && phase && !siren) w.progress = 0;
        }
      } else {
        // People hurry the rest of the way when they hear a siren.
        w.progress += dt * w.speed * (siren ? 2.3 : 1);
        if (w.progress > 13) {
          w.progress = -1;
          w.wait = 13 + this.rand() * 16;
          w.dir *= -1;
        }
      }
      const k = w.dir * (Math.max(0, w.progress) - 6.5);
      w.x = n.x + arm.dx * 7.5 - arm.dz * k;
      w.z = n.z + arm.dz * 7.5 + arm.dx * k;
      w.h = rad(w.side + w.dir);
    }
  }
  schoolBus() {
    const bus = this.bus;
    let t = this.time - bus.start;
    if (t > 37) {
      const trigger = [...this.players.values()].some((c) => {
        const e = edges[c.edge];
        if (!isBusStreet(e) || c.cross || unoccupied(c) || c.v < 0.3) return false;
        const d = busDistance(e, c.s);
        return d > 23 && d < 55;
      });
      // Do not unfold the stop arm across a vehicle already passing the bus.
      if (
        trigger &&
        !this.cars.some(
          (c) =>
            isBusStreet(edges[c.edge]) &&
            !c.cross &&
            !unoccupied(c) &&
            Math.abs(busCenter(edges[c.edge]) - c.s) < BUS_ZONE + 17
        )
      ) {
        bus.start = this.time;
        t = 0;
      }
    }
    bus.stage = t < 2.7 ? 'amber' : t < 17.2 ? 'red' : 'off';
    bus.t = bus.stage === 'off' ? 0 : t;
  }
  // Compute hazards on the current lane and the intended exit. Player and
  // traffic cars use this same predicate, including the phases of the lights.
  hazards(c, out) {
    const e = edges[c.edge],
      n = e.to,
      kind = control(e);
    const turn = out ? turnOf(e.d, out.d) : 0;
    c.gap = null;
    c.headway = null;
    c.block = '';
    c.bus = null;
    if (isBusStreet(e) && !c.cross && this.bus.stage !== 'off' && busDistance(e, c.s) >= -0.001)
      c.bus = { stage: this.bus.stage, d: Math.max(0, busDistance(e, c.s)) };
    const remain = e.len - c.s - ENTRY;
    if (c.cross) return;
    if (kind === 'light') {
      const phase = light(n, e.d, this.time);
      if (phase === 'yellow' && c.light !== 'yellow')
        c.yellowClear = c.v > 1 && remain < c.v * 0.75 + (c.v * c.v) / (this.rain ? 6.8 : 9);
      if (phase !== 'yellow') c.yellowClear = false;
      c.light = phase;
      if ((phase === 'red' && !rightOnRed(c)) || (phase === 'yellow' && !c.yellowClear)) c.block = phase;
    }
    if (kind === 'stop' && !c.didStop) c.block = 'stop';
    // Everyone waits while an ambulance takes the junction, whatever the
    // signal shows. A car too close to stop safely may finish crossing.
    if (this.siren && claims(this.siren, n, e)) {
      if (!c.sirenHold) c.sirenHold = c.v > 1 && remain < c.v * 0.9 + (c.v * c.v) / 9 ? 'clear' : 'wait';
      if (c.sirenHold === 'wait') c.block = c.block || 'siren';
    } else c.sirenHold = '';
    if (
      remain < 75 &&
      this.walkers.some(
        (w) => w.node === n.id && w.progress >= 0 && (w.side === (e.d + 2) % 4 || w.side === out?.d)
      )
    )
      c.block = c.block || 'walk';
    for (const other of this.cars) {
      if (c === other || unoccupied(other)) continue;
      const ee = edges[other.edge];
      if (ee === e) {
        const lead = other.cross ? e.len - ENTRY + other.cross.at : other.s;
        const gap = lead - c.s - 2 * NOSE;
        if (lead > c.s && Math.abs(other.lat - c.lat) < 2.03 && gap < (c.gap ?? 100)) {
          c.gap = Math.max(0, gap);
          c.headway = c.v > 1 ? c.gap / c.v : null;
        }
      }
      if (remain > 75 || c.block) continue;
      if (out && ee === out && other.s < ENTRY + 6 && Math.abs(other.lat - LANE) < 2.05) {
        c.block = 'grid';
        continue;
      }
      if (ee.to !== n || ee === e) continue;
      const opposite = (e.d + 2) % 4 === ee.d;
      const otherTurn = other.cross ? other.cross.turn : other.bot ? other.plan : other.sig;
      if (other.cross) {
        if (!(opposite && turn !== -1 && otherTurn !== -1)) c.block = 'traffic';
        continue;
      }
      const otherGap = ee.len - other.s - ENTRY;
      if (rightOnRed(c) && !opposite && otherGap < Math.max(46, other.v * 4.6 + 5)) {
        c.block = 'priority';
        continue;
      }
      if (otherGap > 72) continue;
      if (kind === 'stop') {
        if (goesFirst(other, c) && this.time - other.stoppedAt < 6.5) c.block = 'priority';
        continue;
      }
      if (
        (kind === 'yield' && control(ee) === 'through') ||
        (turn === -1 && opposite && otherTurn !== -1)
      ) {
        if (other.v > 0.35 && otherGap < other.v * 3.5 + 3)
          c.block = turn === -1 && opposite ? 'oncoming' : 'priority';
      }
      if (
        kind === 'yield' &&
        control(ee) === 'yield' &&
        otherGap < 3 &&
        otherGap < remain &&
        other.v > 0.5
      )
        c.block = 'priority';
    }
  }
  recordStop(c, dt, remain) {
    if (c.v === 0 && remain < 3.5 && remain > -0.1) {
      c.holdTime += dt;
      if (c.holdTime > 0.25 && !c.didStop) {
        c.didStop = true;
        c.stoppedAt = this.time;
        if (
          !c.bot &&
          control(edges[c.edge]) === 'stop' &&
          c.lock < this.time &&
          !c.retry &&
          !c.message
        ) {
          this.notify(
            c,
            'Full stop',
            'Check left, right, then left again. Yield before moving.',
            'good',
            1.6
          );
        }
      }
    } else c.holdTime = 0;
    if (remain > 4) {
      c.didStop = false;
      c.stoppedAt = null;
      c.scan = 0;
      c.scanTime = 0;
    }
  }
  startCross(c, out, extra = 0) {
    const e = edges[c.edge],
      path = makeTurn(e, out);
    c.cross = { out: out.id, turn: path.turn, at: extra };
    c.s = e.len - ENTRY;
    c.lat = clamp(c.lat, LANE - 1.25, LANE + 1.25);
    c.block = '';
    c.gap = null;
    c.headway = null;
    c.light = null;
  }
  finishCross(c, extra) {
    const out = edges[c.cross.out],
      turn = c.cross.turn;
    c.edge = out.id;
    c.s = ENTRY + extra;
    c.cross = null;
    resetApproach(c);
    if (c.bot) {
      this.chooseExit(c);
      return;
    }
    c.clean++;
    c.streak++;
    c.score = Math.min(100, c.score + 2);
    if (c.route.length > 0) {
      if (c.route[1] === out.id) c.route.shift();
      else if (c.destination) {
        c.route = findPath(out, c.destination.road, c.destination.edge) || [];
        this.notify(c, 'Route updated', 'Follow your new directions.', 'info', 2);
      }
    }
    if (!c.message && c.course >= 0)
      this.notify(
        c,
        turn ? 'Turn complete' : 'Junction clear',
        'Continue on ' + out.name + '.',
        'good',
        1.7
      );
  }
  botStep(b, dt) {
    const e = edges[b.edge],
      out = edges[b.out],
      remain = e.len - b.s - ENTRY;
    if (remain < 49) b.sig = b.plan;
    this.hazards(b, out);
    this.recordStop(b, dt, remain);
    let goal = ((b.cross ? Math.min(out.limit, e.limit) : e.limit) * b.cruise) / MPH;
    if (this.rain) goal *= 0.8;
    if (b.cross && b.plan) goal = Math.min(goal, 4.6);
    if (!b.cross) {
      if (b.block || (b.didStop && control(e) === 'stop' && this.time - b.stoppedAt < 0.75))
        goal = Math.min(goal, Math.sqrt(6.9 * Math.max(0, remain - 0.62)));
      if (b.plan || out.limit < e.limit)
        goal = Math.min(
          goal,
          Math.sqrt((b.plan ? 4.4 : out.limit / MPH) ** 2 + 5 * Math.max(0, remain))
        );
      if (b.bus) goal = Math.min(goal, Math.sqrt(6.2 * Math.max(0, b.bus.d - 1)));
      if (b.gap != null) goal = Math.min(goal, Math.max(0, (b.gap - 2.2) / safeGap(this.rain)));
      // Traffic makes way too: ease to the right edge, stop, then rejoin.
      const call = this.siren && approaching(this.siren, b);
      // Never stop just past a junction, where it would block the exit.
      const yielding =
        call &&
        call.d < (call.from === 'ahead' ? 115 : 80) &&
        b.s > ENTRY + 13 &&
        (remain > 16 || b.v < 0.5);
      if (yielding) {
        const slow = b.lat > PULLED_OVER + 0.2 ? 0 : 3.1;
        goal = Math.min(goal, Math.max(slow, b.v - 3 * dt));
      }
      const lane = yielding ? PULL_LAT - 0.2 : LANE;
      if (b.lat !== lane) b.lat += clamp(lane - b.lat, -0.21 * b.v * dt, 0.21 * b.v * dt);
    }
    b.braking = goal < b.v - 0.25 || b.v < 0.1;
    b.v += clamp(goal - b.v, -7 * dt, 2.05 * dt);
    if (b.v < 0.06 && goal < 0.06) b.v = 0;
    if (b.cross) {
      const path = makeTurn(e, out);
      b.cross.at += b.v * dt;
      if (b.cross.at >= path.len) this.finishCross(b, b.cross.at - path.len);
    } else {
      b.s += b.v * dt;
      if (b.s >= e.len - ENTRY) {
        if (b.block) {
          b.s = e.len - ENTRY;
          b.v = 0;
        } else this.startCross(b, out, b.s - e.len + ENTRY);
      }
    }
    locate(b);
  }
  beforeEntry(p, e, out) {
    if (p.block) {
      const [reason, message] = {
        red: [
          'Red light',
          e.to.noTurnOnRed
            ? 'Stop behind the line. This intersection has a NO TURN ON RED sign.'
            : 'Stop behind the line. A right on red requires a full stop and a safe gap.',
        ],
        yellow: ['Yellow light', 'You had room to stop safely. Brake as the light changes.'],
        stop: ['Rolling stop', 'Brake to zero before the white line, then check all directions.'],
        walk: ['Pedestrian crossing', 'Wait behind the line until the person finishes crossing.'],
        grid: ['Blocked exit', 'Wait outside the junction until there is room beyond it.'],
        priority: ['Give way', 'Let the driver with priority clear the intersection first.'],
        oncoming: ['Unsafe left turn', 'Wait for a clear gap in oncoming traffic before turning left.'],
        traffic: ['Junction occupied', 'Wait for the other driver to clear your path.'],
        siren: ['Emergency vehicle crossing', 'Wait behind the line until the ambulance has cleared.'],
      }[p.block];
      p.s = e.len - ENTRY;
      this.halt(p, reason, message, p.block === 'walk' || p.block === 'red' ? 20 : 12);
      return false;
    }
    if (!out || p.turnLate || (p.course >= 0 && p.route[1] !== out.id)) {
      const mandatory = !e.to.links[e.d];
      let reason = 'Missed the turn',
        message = 'Follow the directions. Signal at least 100 ft before your turn.';
      if (p.turnLate) {
        reason = 'Late turn signal';
        message = 'Signal continuously for the last 100 ft before turning.';
      } else if (mandatory && !p.sig) {
        reason = 'Turn signal required';
        message = 'The road ends here. Signal a legal turn at least 100 ft in advance.';
      } else if (!out) {
        reason = 'No road there';
        message = 'Check the map and signal toward an open street.';
      }
      this.halt(p, reason, message, 7, true);
      return false;
    }
    if (p.sig && !p.pullOver && p.v * MPH > TURN_MPH + 0.01) {
      this.halt(
        p,
        'Turn too fast',
        'Slow before turning. This course uses a 13 mph practice cap for turns.',
        6,
        true
      );
      return false;
    }
    if (out.limit < e.limit && p.v * MPH > safeLimit(p.rain, out.limit) + 0.1) {
      this.halt(p, 'Lower speed ahead', 'Brake before the new posted speed takes effect.', 6, true);
      return false;
    }
    if (p.lat > LANE + 1.4 || p.lat < 1.04 || Math.abs(p.yaw) > 0.38) {
      this.halt(
        p,
        'Poor approach',
        'Line up in the right lane before entering the intersection.',
        5,
        true
      );
      return false;
    }
    return true;
  }
  playerStep(p, dt) {
    if (p.message && p.message.until <= this.time) p.message = null;
    if (p.away || p.retry || p.completed) return;
    if (p.waiting) {
      if (this.time < (p.checkLaneAt ?? 0)) return;
      p.checkLaneAt = this.time + 0.35;
      const e = edges[p.edge],
        s = this.freePoint(e, ENTRY + 7, p, true);
      if (s === null) return;
      moveTo(p, e, s);
      p.waiting = false;
      return;
    }
    const e = edges[p.edge],
      remain = e.len - p.s - ENTRY;
    // While pulling over for a siren, the right signal does not mean a turn.
    const out = p.cross ? edges[p.cross.out] : e.to.links[(e.d + 4 + (p.pullOver ? 0 : p.sig)) % 4];
    this.hazards(p, out);
    if (!p.belt || p.gear === 0 || (p.rain && !p.headlights)) return;
    const input = p.input,
      pedal = +input.brake || 0,
      braking = pedal > 0;
    const throttle = !p.release && !braking && p.lock <= this.time ? +input.gas || 0 : 0,
      gas = throttle > 0;
    const steer = (+input.right || 0) - (+input.left || 0);
    if (!p.cross) this.recordStop(p, dt, remain);
    if (p.lock > this.time) return;
    if (
      !p.cross &&
      p.holdTime > 0 &&
      !p.didStop &&
      gas &&
      (control(e) === 'stop' || p.light === 'red')
    ) {
      // Do not misclassify a stationary car as rolling during stop detection.
      p.release = true;
      p.braking = true;
      return;
    }
    if (!p.cross && p.didStop && ((p.course >= 0 && control(e) === 'stop') || rightOnRed(p))) {
      // Register a glance only after the player has actually held the view.
      if (p.scan >= 3 && this.time - p.scanTime > 12 && p.v === 0) p.scan = 0;
      if (scanNeeded(p)) {
        const looking =
          p.scan === 1 ? input.lookRight && !input.lookLeft : input.lookLeft && !input.lookRight;
        p.dwell = looking && p.v === 0 ? p.dwell + dt : 0;
        if (p.dwell >= 0.22) {
          p.scan++;
          p.dwell = 0;
          p.scanTime = this.time;
        }
        if (gas || p.v > 0) {
          p.release = true;
          p.braking = true;
          p.v = 0;
          if (gas && p.scan < 3) {
            if (COURSES[p.course]?.exam)
              this.fault(
                p,
                'Check before moving',
                'Look left, right, then left again before you move.',
                8,
                true
              );
            else
              this.notify(
                p,
                'Check both ways',
                'Look left, right, then left again before you move.',
                'warn',
                1.5
              );
          }
          return;
        }
      }
    }
    if (p.cross) {
      p.inJunction = p.v < 0.15 ? p.inJunction + dt : 0;
      if (p.inJunction > 8) {
        this.halt(
          p,
          'Junction blocked',
          'Enter only with a clear path. Finish crossing before you stop.',
          8,
          true
        );
        return;
      }
    }
    if (p.pullOut && gas && p.gear === 1 && p.sig !== -1) {
      if (!p.message)
        this.notify(p, 'Signal left', 'Check for traffic before moving away from the curb.', 'warn');
      return;
    }
    if (p.pullOut && p.gear === 1 && p.lat < LANE + 0.28) {
      p.pullOut = false;
      p.sig = 0;
      p.turnLate = false;
    }
    if (
      p.pullOut &&
      p.gear === 1 &&
      gas &&
      this.cars.some(
        (o) =>
          o !== p && !unoccupied(o) && o.edge === p.edge && o.s < p.s && p.s - o.s < Math.max(9, o.v * 3)
      )
    ) {
      p.braking = true;
      p.v = 0;
      if (!p.message) this.notify(p, 'Wait for a gap', 'Let the traffic behind you go by.', 'warn');
      return;
    }
    const prevSpeed = p.v;
    p.braking = braking;
    if (braking) {
      let force = (p.rain ? 4.45 : 6.35) + p.v * 0.055;
      // A held brake in assist mode is progressive at the stop line. Releasing
      // the brake cancels this aid. The final assessment uses unassisted braking.
      if (
        !p.cross &&
        p.gear === 1 &&
        p.assist &&
        !COURSES[p.course]?.exam &&
        p.block &&
        p.v > 1 &&
        remain > 1 &&
        remain < (p.v * p.v) / (2 * force) + 8 &&
        p.gap == null
      ) {
        force = clamp((p.v * p.v) / (2 * (remain - 0.86)), 2.1, force);
      }
      // A light squeeze of an analog trigger still slows the car noticeably.
      p.v = Math.max(0, p.v - force * (0.2 + 0.8 * Math.min(1, pedal)) * dt);
    } else {
      const coast = 0.55 + p.v * p.v * 0.004;
      if (gas)
        p.v = Math.max(0, p.v + (Math.max(1.45, 3.63 - p.v * 0.14) * throttle - coast * (1 - throttle)) * dt);
      else p.v = Math.max(0, p.v - coast * dt);
    }
    if (!gas && p.v < 0.055) p.v = 0;
    const onTurn = p.cross?.turn;
    const posted = p.cross ? Math.min(e.limit, out.limit) : e.limit;
    const limit = p.gear < 0 ? 5 : safeLimit(p.rain, posted);
    const assisted = p.limiter && !COURSES[p.course]?.exam;
    // The learner's limiter is optional. The mandatory turn cap is a game
    // exercise, not a statutory speed limit for all California turns.
    if (assisted || p.gear < 0 || onTurn) {
      let ceiling = (onTurn ? Math.min(limit, 11.8) : limit - 0.1) / MPH;
      if (assisted && !p.cross && out?.limit < posted) {
        ceiling = Math.min(
          ceiling,
          Math.sqrt(((safeLimit(p.rain, out.limit) - 0.15) / MPH) ** 2 + 6.5 * Math.max(0, remain - 1))
        );
      }
      if (assisted && !p.cross && p.sig && !p.parkIntent) {
        ceiling = Math.min(ceiling, Math.sqrt((11.5 / MPH) ** 2 + 6.5 * Math.max(0, remain - 1)));
      }
      if (prevSpeed > ceiling + 0.07) p.braking = true;
      p.v = Math.min(p.v, Math.max(ceiling, prevSpeed - 5.5 * dt));
    }
    if (p.v * MPH > limit + 0.35) {
      p.v = (limit - 0.15) / MPH;
      p.release = true;
      p.braking = true;
      if (p.rain)
        this.fault(
          p,
          'Wet road speed',
          'In this rain drill, stay at or below ' + limit + ' mph. The sign shows the dry maximum.',
          6
        );
      else
        this.fault(
          p,
          'Speed limit',
          'Observe the ' + limit + ' mph sign. Ease off the gas before the limit.',
          6
        );
      if (p.retry) return;
    }
    if (p.gear === 1 && p.gap != null) {
      if (p.v > 3.5 && p.headway !== null && p.headway < safeGap(p.rain) - 0.05) p.followTime += dt;
      else p.followTime = 0;
      if (p.followTime > 1.15) {
        this.fault(
          p,
          'Following too closely',
          p.rain
            ? 'Allow four seconds in the rain drill.'
            : 'Leave at least three seconds behind the vehicle ahead.',
          5
        );
        p.release = true;
        p.followTime = 0;
      }
      if (p.v > 0 && p.gap < Math.max(1.7, (p.v * p.v) / (p.rain ? 10.8 : 15) + 1.4)) {
        this.halt(p, 'Emergency braking', 'Look farther ahead and brake sooner for traffic.', 10);
      }
    } else p.followTime = 0;
    if (p.retry) return;
    if (p.gear === -1 && p.v > 0) {
      if (
        p.s < ENTRY + 1 ||
        this.cars.some(
          (o) => o !== p && !unoccupied(o) && o.edge === p.edge && o.s < p.s && p.s - o.s < 7
        )
      ) {
        this.halt(p, 'Unsafe reverse', 'Check behind you. Never back into traffic or a crosswalk.', 8);
        return;
      }
    }
    if (p.bus && p.gear === 1 && p.v > 0 && p.v * dt >= p.bus.d) {
      p.s += p.bus.d;
      locate(p);
      this.halt(
        p,
        'School bus stop',
        'Stop in both directions while the bus flashes red. Wait for people to clear and the flashing lights to turn off.',
        18
      );
      return;
    }
    const travel = p.v * p.gear * dt;
    const inParking = p.course >= 0 && isFinal(p);
    const remaining = inParking ? parkingAt(e) - p.s : Infinity;
    let target = LANE;
    if (p.parkIntent && remaining < 30 && p.v < 5.6) target = PARK_LAT;
    if (p.pullOver) target = PULL_LAT;
    if (p.gear < 0 && p.lat > 3.4) target = PARK_LAT;
    p.steer += (steer - p.steer) * (1 - Math.exp(-dt * 9));
    const autoTurn = p.cross?.turn && p.assist;
    const align = (p.assist && (!steer || autoTurn)) || p.parkIntent;
    // Kinematic bicycle steering. Driver assist gently damps the heading and
    // tracks a signaled, tangent quarter-circle through tight junctions.
    const steerAngle = 0.62 / (1 + Math.pow(p.v / 6.25, 1.65));
    if (align) {
      const goal = clamp((target - p.lat) * 0.23, -0.24, 0.24);
      p.yaw += (goal - p.yaw) * (1 - Math.exp(-Math.abs(travel) * 0.6));
      if (p.gear < 0) p.yaw *= Math.exp(-Math.abs(travel) * 0.55);
    } else {
      p.yaw += (travel * Math.tan(p.steer * steerAngle)) / 2.7;
      if (!steer && !p.cross) p.yaw *= Math.exp(-Math.abs(travel) * 0.15);
    }
    if (p.parkIntent && p.lat > LANE + 0.18 && remaining > 0 && p.sigAt >= p.s - 0.2) {
      this.fault(p, 'Signal before parking', 'Signal right before moving toward the curb.', 5, true);
      return;
    }
    p.lat += Math.sin(p.yaw) * travel;
    let advance = travel * Math.cos(p.yaw);
    if (p.cross) {
      const path = makeTurn(e, out);
      const prior = alongTurn(path, p.cross.at);
      p.cross.at += advance;
      if (!p.assist && path.turn) {
        const now = alongTurn(path, p.cross.at);
        p.yaw -= wrap(now.h - prior.h);
      }
      if (p.cross.at >= path.len) this.finishCross(p, p.cross.at - path.len);
    } else {
      p.s += advance;
      if (p.s >= e.len - ENTRY && p.v > 0 && p.gear === 1) {
        if (this.beforeEntry(p, e, out)) this.startCross(p, out, p.s - e.len + ENTRY);
        else {
          p.s = e.len - ENTRY;
          locate(p);
          return;
        }
      }
    }
    p.miles += Math.abs(travel) / 1609.344;
    if (p.lat < 0.97 || p.lat > PARK_WIDTH + 0.08 || Math.abs(p.yaw) > 1.12) {
      const unsignaled = p.cross && !p.cross.turn && Math.abs(p.yaw) > 0.36;
      const reason = unsignaled
        ? 'Unsignaled turn'
        : p.lat < 0.97
          ? 'Center line crossed'
          : p.lat > PARK_WIDTH
            ? 'Curb strike'
            : 'Unsafe angle';
      const detail = unsignaled
        ? 'Signal in advance to make a turn. Stay in your lane going straight.'
        : p.lat < 0.97
          ? 'Stay to the right of the double yellow lines.'
          : 'Stay on the pavement and steer gently.';
      p.lat = clamp(p.lat, 1.03, PARK_WIDTH);
      this.halt(p, reason, detail, 8, !!p.cross);
      p.yaw = 0;
      p.steer = 0;
    }
    if (isBusStreet(e) && e.d === 0 && Math.abs(busCenter(e) - p.s) < 7.25 && p.lat > 2.69) {
      this.halt(
        p,
        'Bus clearance',
        'Leave room for the school bus. Stay near the middle of your lane.',
        9,
        true
      );
      p.lat = 2.65;
    }
    locate(p);
    if (p.retry) return;
    const area = district(p);
    if (!p.visited.includes(area)) {
      p.visited.push(area);
      if (!p.message && p.course === -1)
        this.notify(p, area, p.visited.length + ' of 7 districts explored', 'good', 2.4);
    }
    if (p.destination && isFinal(p) && p.s >= p.destination.s - 4 && p.s <= p.destination.s + 12) {
      p.destination = null;
      p.route = [];
      this.notify(
        p,
        'Destination reached',
        'Keep driving or choose another street on the map.',
        'good',
        3
      );
    }
    if (inParking && remaining < -PARK_RANGE - 6)
      this.halt(
        p,
        'Missed parking space',
        'Signal right, slow to walking pace and stop in the marked box.',
        5,
        true
      );
  }
  // Send an ambulance to a lesson that asks for one, or now and then to someone
  // on a free drive. Only one is on a call at a time.
  emergency(dt) {
    if (this.siren) {
      if (driveAmbulance(this.siren, this, dt)) return;
      this.siren = null;
      this.nextSiren = this.time + 70 + this.sirenRand() * 70;
      for (const p of this.players.values()) p.siren = null;
      return;
    }
    const due = this.sirens && this.time >= this.nextSiren;
    for (const p of this.players.values()) {
      const want = mayCall(p);
      if (!want || (want === 'any' && !due)) continue;
      const from = want === 'any' ? (this.sirenRand() < 0.68 ? 'behind' : 'ahead') : want;
      this.siren = callAmbulance(p, from, this.sirenRand, ++this.sirenSerial);
      if (this.siren) return;
    }
  }
  // Tell a driver about an approaching siren and judge how they made way.
  makeWay(p) {
    const a = this.siren;
    const active =
      a && p.belt && p.gear !== 0 && !p.waiting && !p.away && !p.retry && !p.completed && !a.judged[p.id];
    const call = active ? approaching(a, p) : null;
    if (!call) {
      p.siren = null;
      if (p.pullOver) this.rejoin(p);
      return;
    }
    // A turn signal that was already on now shows where the car is pulling to.
    if (!p.siren && p.sig === 1 && !p.cross && !p.parkIntent) p.pullOver = true;
    // Seconds of warning. Time in a junction is left out, since a driver has to
    // clear it before pulling over.
    if (!p.cross) a.seen[p.id] = (a.seen[p.id] || 0) + STEP;
    p.siren = { d: Math.max(0, call.d), from: call.from };
    if (call.d > 1.5 || p.cross) return;
    a.judged[p.id] = true;
    p.siren = null;
    // The approach was interrupted, so the next turn signal is not late.
    p.sigGrace = true;
    const lesson = p.course >= 0,
      leg = lesson ? COURSES[p.course].path.length - p.route.length : -1;
    const warned = a.seen[p.id] || 0;
    if (madeWay(p)) {
      p.yields++;
      if (lesson) p.sirenLegs.push(leg);
      this.rejoin(p);
      this.notify(
        p,
        'You made way',
        'Check your mirrors and rejoin when clear. Stay at least 300 ft behind.',
        'good',
        4
      );
      return;
    }
    this.rejoin(p);
    if (p.v < 0.3) {
      const detail = 'Stop as close to the right edge as you can, so the middle of the road is clear.';
      if (lesson && warned > 4.5) this.fault(p, 'Pull farther right', detail, 5, true);
      else this.notify(p, 'Pull farther right', detail, 'warn', 4);
    } else if (warned > 4.5)
      this.fault(
        p,
        'Failed to make way',
        'When you hear a siren, pull to the right edge and stop until it has passed.',
        15
      );
  }
  // Undo a pull-over. A right turn on the route keeps its signal.
  rejoin(p) {
    if (!p.pullOver) return;
    p.pullOver = false;
    p.sigGrace = true;
    if (!(p.route.length > 1 && plannedTurn(p) === 1)) p.sig = 0;
  }
  step(dt = STEP) {
    this.time += dt;
    this.emergency(dt);
    this.walk(dt);
    this.schoolBus();
    for (const b of this.bots) this.botStep(b, dt);
    for (const p of this.players.values()) {
      this.makeWay(p);
      this.playerStep(p, dt);
    }
  }
  snapshot() {
    // Omit inputs, timers and private bookkeeping from network snapshots.
    const players = [...this.players.values()].map((p) => {
      const { input, cooldowns, followTime, holdTime, stoppedAt, lock, sirenLegs, sirenHold, ...rest } = p;
      return rest;
    });
    const bots = this.bots.map((b) => [
      b.id,
      b.color,
      +b.x.toFixed(3),
      +b.z.toFixed(3),
      +b.h.toFixed(4),
      +b.v.toFixed(2),
      b.sig,
      +b.braking,
    ]);
    const walkers = this.walkers.map((w) => [
      +w.x.toFixed(2),
      +w.z.toFixed(2),
      +w.h.toFixed(3),
      +w.progress.toFixed(2),
    ]);
    const a = this.siren;
    const siren = a && {
      id: a.id,
      x: +a.x.toFixed(3),
      z: +a.z.toFixed(3),
      h: +a.h.toFixed(4),
      v: +a.v.toFixed(2),
    };
    return { time: this.time, players, bots, walkers, bus: this.bus, rain: this.rain, pin: this.pin, siren };
  }
}
