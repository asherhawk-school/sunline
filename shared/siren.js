// An ambulance on a call. It drives down the middle of the road with its siren
// on, and everyone else pulls to the right edge and stops, as California law
// requires. It never touches another car: pulled over or not, every lane leaves
// room beside the center line, so a driver who fails to yield is corrected, not hit.
import {
  nodes,
  edges,
  ENTRY,
  MPH,
  COURSES,
  LANE,
  position,
  makeTurn,
  alongTurn,
  isBusStreet,
} from './world.js';

export const SIREN_LAT = 0;
export const PULLED_OVER = 3.2; // Lane position that counts as the right edge.
export const PULL_LAT = 4;
const HEAR = 190, // How far ahead of the ambulance drivers are warned.
  PASSED = 7,
  LIFETIME = 60,
  GONE = 150;

// Set the ambulance's position. Turns are planned around the lane center, so
// shift sideways to keep it on the center line.
function place(a) {
  const e = edges[a.edge];
  const t = a.cross ? alongTurn(makeTurn(e, edges[a.cross.out]), a.cross.at) : position(e, a.s, LANE);
  a.x = t.x + Math.cos(t.h) * (SIREN_LAT - LANE);
  a.z = t.z + Math.sin(t.h) * (SIREN_LAT - LANE);
  a.h = t.h;
}
const exits = (e) => e.to.links.filter((o) => o && o.to !== e.from);
// Keep the next two streets planned so drivers can be warned around a corner.
function plan(a, rand) {
  let last = edges[a.route.at(-1) ?? a.cross?.out ?? a.edge];
  while (a.route.length < 2) {
    const options = exits(last);
    last = options.find((o) => o.d === last.d) || options[Math.floor(rand() * options.length)];
    a.route.push(last.id);
  }
}
// Walk back along streets that lead to a point, preferring straight ones, to
// find where a vehicle would be `distance` metres earlier.
function backtrack(edge, s, distance) {
  const route = [edge.id];
  let e = edge,
    left = distance,
    at = s;
  while (at - left < ENTRY + 2) {
    left -= at - ENTRY;
    const into = e.from.links
      .filter((o) => o && o.to !== e.to)
      .map((o) => edges.find((i) => i.from === o.to && i.to === o.from));
    const prior = into.find((i) => i.d === e.d) || into[0];
    if (!prior) return null;
    left = Math.max(0, left - makeTurn(prior, e).len);
    e = prior;
    at = e.len - ENTRY;
    route.unshift(e.id);
  }
  return { edge: route[0], s: at - left, route: route.slice(1) };
}
export const reverseOf = (e) => (e.road.forward === e ? e.road.back : e.road.forward);

export function callAmbulance(p, from, rand, id) {
  const e = edges[p.edge];
  const start =
    from === 'behind'
      ? backtrack(e, p.s, 95 + p.v * 2)
      : backtrack(reverseOf(e), e.len - p.s, 172);
  if (!start) return null;
  // Follow a guided driver's own route, so turning off does not dodge it.
  if (from === 'behind') start.route.push(...p.route.slice(1, 3));
  const a = { id, ...start, cross: null, v: 15, target: p.id, from, age: 0, judged: {}, seen: {} };
  plan(a, rand);
  place(a);
  return a;
}
// How far the ambulance still has to drive to reach a car, and from which
// side it is coming. Null when it is not heading along that car's street.
export function approaching(a, c) {
  const own = edges[c.cross ? c.cross.out : c.edge],
    other = reverseOf(own),
    s = c.cross ? ENTRY : c.s;
  const meet = (e, at, offset) => {
    if (e === own) return { d: offset + s - at, from: 'behind' };
    if (e === other) return { d: offset + own.len - s - at, from: 'ahead' };
    return null;
  };
  let e = edges[a.edge],
    offset = 0;
  if (a.cross) offset = -a.cross.at;
  else {
    const now = meet(e, a.s, 0);
    if (now && now.d > -PASSED) return now.d < HEAR ? now : null;
    offset = e.len - ENTRY - a.s;
  }
  for (const id of a.cross ? [a.cross.out, ...a.route] : a.route) {
    const next = edges[id];
    offset += makeTurn(e, next).len;
    if (offset > HEAR) return null;
    const later = meet(next, ENTRY, offset);
    if (later) return later.d < HEAR ? later : null;
    offset += next.len - 2 * ENTRY;
    e = next;
  }
  return null;
}
// Is the ambulance about to use this junction? Drivers on its own street pull
// over behind the line instead, so they are not held here.
export function claims(a, node, e) {
  const own = edges[a.edge];
  if (own.to !== node) return false;
  if (a.cross) return a.cross.at < makeTurn(own, edges[a.cross.out]).len - 3;
  return own !== e && own.len - ENTRY - a.s < a.v * 3.4 + 8;
}
export const nearJunction = (a, node, range = 85) => {
  const e = edges[a.edge];
  return e.to === node && (!!a.cross || e.len - ENTRY - a.s < range);
};
const quiet = (e) => e.road.bridge || e.road.school || isBusStreet(e);
export function mayCall(p) {
  const e = edges[p.edge],
    remain = e.len - ENTRY - p.s;
  if (p.cross || p.away || p.retry || p.completed || p.waiting || !p.belt || p.gear !== 1 || p.pullOut)
    return null;
  const lesson = COURSES[p.course];
  if (lesson) {
    const leg = lesson.path.length - p.route.length;
    const event = lesson.sirens?.find((v) => v.leg === leg);
    if (!event || p.sirenLegs.includes(leg) || p.v < 3 || remain < 60 || remain > 125) return null;
    return event.from;
  }
  return p.v > 5 && remain > 92 && !quiet(e) ? 'any' : null;
}
export function driveAmbulance(a, sim, dt) {
  const e = edges[a.edge],
    out = edges[a.cross ? a.cross.out : a.route[0]],
    path = makeTurn(e, out);
  a.age += dt;
  let goal = e.limit / MPH + 5.6;
  if (a.cross) goal = path.turn ? 6.4 : Math.min(goal, 13);
  else {
    const remain = e.len - ENTRY - a.s;
    let entry = path.turn ? 6.4 : 13;
    // Slow for anyone still inside the junction.
    const busy =
      sim.cars.some((c) => c.cross && edges[c.edge].to === e.to && !c.retry && !c.away && !c.completed) ||
      sim.walkers.some((w) => w.progress >= 0 && nodes[w.node] === e.to);
    if (busy) entry = 3;
    goal = Math.min(goal, Math.sqrt(entry * entry + 8 * Math.max(0, remain - 2)));
  }
  a.v += Math.min(3 * dt, Math.max(-5.5 * dt, goal - a.v));
  if (a.cross) {
    a.cross.at += a.v * dt;
    if (a.cross.at >= path.len) {
      a.s = ENTRY + a.cross.at - path.len;
      a.edge = out.id;
      a.cross = null;
      plan(a, sim.sirenRand);
    }
  } else {
    a.s += a.v * dt;
    if (a.s >= e.len - ENTRY) {
      a.cross = { out: a.route.shift(), at: a.s - e.len + ENTRY };
      a.s = e.len - ENTRY;
      plan(a, sim.sirenRand);
    }
  }
  place(a);
  // Leave once it is out of everyone's sight and nobody is waiting for it.
  const near = [...sim.players.values()].some(
    (p) => Math.hypot(p.x - a.x, p.z - a.z) < GONE || (a.age < 15 && approaching(a, p))
  );
  return near && a.age < LIFETIME;
}
// Distance left before the stop line and whether a right-edge stop is needed.
export const atLine = (c) => !c.cross && edges[c.edge].len - ENTRY - c.s < 24;
export const madeWay = (c) => c.v < 0.3 && (c.lat > PULLED_OVER || atLine(c));
