// Coordinates in metres. Heading 0 is north (-Z), increasing clockwise.
export const X = [-392, -241, 0, 146, 304, 458, 638, 807, 985];
export const Z = [-655, -468, -310, -150, 0, 160, 330, 510];
export const NS = [
  'Jetty Road',
  'Marina Way',
  'Ocean Drive',
  'Palm Avenue',
  'Mission Street',
  'Market Street',
  'Grove Avenue',
  'Summit Drive',
  'Canyon Road',
];
export const EW = [
  'Vista Road',
  'Cypress Lane',
  'Luna Street',
  'Pacific Avenue',
  'Sunset Boulevard',
  'Harbor Road',
  'Coral Street',
  'Bridge Street',
];
export const N = 0,
  E = 1,
  S = 2,
  W = 3;
export const DX = [0, 1, 0, -1],
  DZ = [-1, 0, 1, 0];
export const HALF = 5.6,
  LANE = 2.3,
  LINE = 9.9,
  NOSE = 2.16,
  ENTRY = LINE + NOSE + 0.23;
export const TURN_AT = 8.25,
  MPH = 2.23693629,
  FEET = 3.280839895,
  SIGNAL = 100 / FEET;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, f) => a + (b - a) * f;
export const rad = (d) => (Math.PI * d) / 2;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const turnOf = (a, b) => ((b - a + 5) % 4) - 1;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function rng(seed = 713) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const slope = (x, a, b, h) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return h * k * k * (3 - 2 * k);
};
export function ground(x, z) {
  // Gradients flatten out at junctions so signs, crosswalks and turns share a plane.
  return (
    slope(x, 657, 788, 10) + slope(x, 826, 965, 9) + slope(-z, 330, 449, 9) + slope(-z, 487, 636, 12)
  );
}
export const nodes = [],
  roads = [],
  edges = [],
  grid = new Map();
export function at(i, j) {
  return grid.get(i * 10 + j);
}
// Two bridges serve an island, the hillside has wide blocks, and a large park
// replaces one downtown crossing. Offsets are stable across network clients.
for (let i = 0; i < X.length; i++)
  for (let j = 0; j < Z.length; j++) {
    if (i < 2 && j < 5) continue;
    if ([30, 31, 60, 70, 81, 77, 36, 53].includes(i * 10 + j)) continue;
    const n = {
      i,
      j,
      x: X[i],
      z: Z[j],
      id: nodes.length,
      links: [null, null, null, null],
      key: i * 10 + j,
    };
    grid.set(n.key, n);
    nodes.push(n);
  }
function connect(a, b, d) {
  const horizontal = d === E,
    index = horizontal ? a.j : a.i;
  const bridge = horizontal && a.i === 1 && b.i === 2;
  const school = (horizontal && index === 2 && a.i === 3) || (!horizontal && index === 3 && a.j === 2);
  const limit = school
    ? 15
    : bridge
      ? 35
      : horizontal && index === 4 && a.i >= 3 && b.i <= 7
        ? 35
        : !horizontal && index === 5 && a.j >= 4
          ? 30
          : 25;
  const name = horizontal ? EW[a.j] : NS[a.i];
  const road = { id: roads.length, a, b, d, len: dist(a, b), name, limit, bridge, school, horizontal };
  roads.push(road);
  const add = (from, to, dir) => {
    const e = {
      id: edges.length,
      road,
      from,
      to,
      d: dir,
      dx: DX[dir],
      dz: DZ[dir],
      len: road.len,
      limit,
      name,
    };
    from.links[dir] = e;
    edges.push(e);
    return e;
  };
  road.forward = add(a, b, d);
  road.back = add(b, a, (d + 2) % 4);
}
for (const a of nodes) {
  for (const d of [E, S]) {
    if (d === E && a.i === 1 && a.j === 6) continue;
    if (d === S && a.i === 7 && a.j === 0) continue;
    if (d === S && a.i === 3 && a.j === 5) continue;
    if (d === E && a.i === 4 && a.j === 3) continue;
    if (d === S && a.i === 5 && a.j === 2) continue;
    for (let k = 1; k < 4; k++) {
      if (a.i + k * DX[d] >= X.length || a.j + k * DZ[d] >= Z.length) break;
      const b = at(a.i + k * DX[d], a.j + k * DZ[d]);
      if (b) {
        connect(a, b, d);
        break;
      }
    }
  }
}
for (const n of nodes) {
  const degree = n.links.filter(Boolean).length;
  if (degree < 2) throw new Error('Dead end at ' + n.key);
  const bend = degree === 2;
  n.kind = bend
    ? 'bend'
    : [23, 34, 44, 54, 64, 74, 42, 45, 55, 56, 65, 27, 25, 62].includes(n.key)
      ? 'light'
      : [21, 32, 46, 63, 75, 16, 51, 86, 71, 57].includes(n.key)
        ? 'yield'
        : 'stop';
  n.noTurnOnRed = n.kind === 'light' && ![27, 34, 54, 56, 65].includes(n.key);
  n.priority =
    n.links[N] && n.links[S] && (!n.links[E] || !n.links[W] || n.i === 2 || n.i === 4) ? 0 : 1;
  n.y = ground(n.x, n.z);
}
export function control(e) {
  const n = e.to;
  return n.kind === 'yield' && e.d % 2 === n.priority ? 'through' : n.kind;
}
export function light(n, axis, time) {
  const t = (time + n.key * 3.71 + (axis % 2) * 15) % 30;
  return t < 10.5 ? 'green' : t < 14 ? 'yellow' : 'red';
}
export function position(e, s, lat = LANE) {
  return { x: e.from.x + e.dx * s - e.dz * lat, z: e.from.z + e.dz * s + e.dx * lat, h: rad(e.d) };
}
export function project(e, p) {
  const x = p.x - e.from.x,
    z = p.z - e.from.z;
  return { s: x * e.dx + z * e.dz, lat: -x * e.dz + z * e.dx };
}
export function edge(a, b) {
  const e = grid.get(a)?.links.find((v) => v?.to.key === b);
  if (!e) throw new Error('No street from ' + a + ' to ' + b);
  return e;
}
export function nearestRoad(x, z) {
  let best,
    score = Infinity;
  for (const r of roads) {
    const e = r.forward,
      t = project(e, { x, z }),
      s = clamp(t.s, 0, e.len),
      p = position(e, s, 0);
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < score) {
      score = d;
      best = { road: r, s, lat: t.lat, d };
    }
  }
  return best;
}
// A path over directed streets. Reversals are excluded, so route guidance never
// asks the learner for a U-turn or a turn onto a missing street.
export function findPath(start, target, side = null) {
  const queue = [{ e: start, path: [start.id], cost: 0 }],
    done = new Set();
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const { e, path, cost } = queue.shift();
    if (done.has(e.id)) continue;
    if (e.road.id === target && (side == null || e.id === side)) return path;
    done.add(e.id);
    for (const out of e.to.links) {
      if (!out || out.to === e.from || done.has(out.id)) continue;
      queue.push({ e: out, path: [...path, out.id], cost: cost + out.len + (out.d === e.d ? 0 : 24) });
    }
  }
  return null;
}
// A map pin uses distance along a road's forward direction. A driver may
// approach the pin on either side. Keep the preview and the active GPS in sync.
export function planTrip(p, point) {
  const road = Number.isInteger(point?.road) && roads[point.road];
  if (!road) return null;
  const start = edges[p.cross?.out ?? p.edge];
  const distance = clamp(Number.isFinite(point.s) ? point.s : road.len * 0.5, 22, road.len - 22);
  let path = findPath(start, road.id);
  if (!path) return null;
  let s = edges[path.at(-1)] === road.back ? road.len - distance : distance;
  if (path.length === 1 && !p.cross && s < p.s - 3) {
    const other = start === road.forward ? road.back : road.forward;
    path = findPath(start, road.id, other.id);
    if (!path) return null;
    s = road.len - s;
  }
  return {
    route: p.cross ? [p.edge, ...path] : path,
    destination: { road: road.id, s, edge: path.at(-1) },
  };
}
export function makeTurn(e, out) {
  const turn = turnOf(e.d, out.d);
  const r = TURN_AT - turn * LANE,
    pad = ENTRY - TURN_AT;
  return { e, out, turn, r, pad, len: turn ? pad * 2 + (r * Math.PI) / 2 : 2 * ENTRY };
}
export function alongTurn(path, s) {
  const { e, out, turn, r, pad, len } = path;
  if (!turn || s <= pad) return position(e, e.len - ENTRY + s);
  if (s >= len - pad) return position(out, ENTRY + s - len);
  const a = (s - pad) / r;
  return positionOnArc(e, turn, r, a);
}
function positionOnArc(e, turn, r, a) {
  const p = position(e, e.len - TURN_AT + r * Math.sin(a), LANE + turn * r * (1 - Math.cos(a)));
  p.h += a * turn;
  return p;
}
export function district(p) {
  return p.x < -110
    ? 'Marina Keys'
    : p.z < -360
      ? 'Vista Heights'
      : p.x > 700
        ? 'Canyon Hills'
        : p.x < 82
          ? 'Sunset Beach'
          : p.z > 230
            ? 'Harbor Point'
            : p.x < 280
              ? 'Palm Village'
              : 'Downtown';
}
export const DISTRICTS = [
  'Sunset Beach',
  'Palm Village',
  'Downtown',
  'Vista Heights',
  'Canyon Hills',
  'Harbor Point',
  'Marina Keys',
];
export const landmarks = [
  { name: 'Sunset Pier', icon: 'wheel', x: -55, z: -53, near: [24, 23] },
  { name: 'Beacon Point', icon: 'light', x: -28, z: -296, near: [23, 22] },
  { name: 'Palm School', icon: 'school', x: 196, z: -263, near: [33, 32] },
  { name: 'City Hall', icon: 'hall', x: 398, z: 62, near: [44, 54] },
  { name: 'Grove Park', icon: 'tree', x: 536, z: -132, near: [44, 43] },
  { name: 'Marina Keys', icon: 'sail', x: -316, z: 214, near: [15, 5] },
  { name: 'Observatory', icon: 'star', x: 890, z: -601, near: [80, 82] },
  { name: 'Harbor Market', icon: 'shop', x: 355, z: 410, near: [46, 56] },
];
export function landmarkPin(i) {
  const place = landmarks[i];
  if (!place) return null;
  const e = edge(...place.near);
  // Place the destination opposite the landmark, set back from the crosswalk.
  return { road: e.road.id, s: clamp(project(e.road.forward, place).s, 24, e.len - 24), landmark: i };
}
export const START = edge(25, 24);
export const SPAWN = 88; // distance from first intersection
export const COURSES = [
  {
    name: 'Coastal basics',
    desc: 'Stop at Sunset, wait for the light and turn right onto Pacific.',
    nodes: [25, 24, 23, 33],
    start: 88,
    skill: 'Stops & right turns',
  },
  {
    name: 'School run',
    desc: 'Watch for people crossing and slow to the posted school limit.',
    nodes: [43, 33, 32, 42, 52],
    start: 112,
    skill: 'Crosswalks & speed',
  },
  {
    name: 'Island crossing',
    desc: 'Cross the bridge, adapt to speed changes and yield in the marina.',
    nodes: [35, 25, 15, 16, 17, 27, 37],
    start: 111,
    skill: 'Speed & priority',
  },
  {
    name: 'Harbor loop',
    desc: 'Circle Harbor Market. Yield, try a right on red and make a signaled left at a light.',
    nodes: [45, 46, 47, 57, 56, 66, 65, 55],
    start: 104,
    skill: 'Yields & signals',
  },
  {
    name: 'Canyon climb',
    desc: 'Climb into Canyon Hills, take a run of ridge stop signs and park on the hillside.',
    nodes: [64, 74, 84, 83, 82, 72, 73],
    start: 116,
    skill: 'Hills & stop signs',
  },
  {
    name: 'Siren response',
    desc: 'Make way for an ambulance coming up behind you, then for one heading toward you.',
    nodes: [40, 50, 51, 41, 42, 43],
    start: 110,
    skill: 'Emergency vehicles',
    // An ambulance arrives on these legs of the route, counting from zero.
    sirens: [
      { leg: 1, from: 'behind' },
      { leg: 3, from: 'ahead' },
    ],
  },
  {
    name: 'Downtown test',
    desc: 'Complete the city route in one clean drive. Speed assist is off for this test.',
    nodes: [35, 34, 44, 54, 55, 45, 44, 43, 33],
    start: 108,
    skill: 'Final assessment',
    exam: true,
  },
].map((c, i) => ({ ...c, id: i, path: c.nodes.slice(1).map((b, j) => edge(c.nodes[j], b).id) }));
export const PRESETS = [
  '#ffb516',
  '#ef4a3f',
  '#36ccbc',
  '#2872ff',
  '#f4f3ee',
  '#a48bff',
  '#354157',
  '#ff73ad',
];
export const safeName = (s) =>
  typeof s === 'string'
    ? s
        .replace(/[^a-zA-Z0-9 _-]/g, '')
        .trim()
        .slice(0, 14) || 'Driver'
    : 'Driver';
// License plates hold up to seven letters, digits and single spaces.
export const PLATE = 'SUNLINE';
export const safePlate = (s) =>
  typeof s === 'string'
    ? s
        .toUpperCase()
        .replace(/[^A-Z0-9 ]/g, '')
        .replace(/ +/g, ' ')
        .trim()
        .slice(0, 7)
        .trim() || PLATE
    : PLATE;

// A pullout beside Palm School. The whole street is undivided.
export const BUS_EDGE = edge(33, 32);
export const BUS_POS = position(BUS_EDGE, 78, 5.04);
export const BUS_HALF = 4.42;
export const BUS_ZONE = BUS_HALF + NOSE + 3.65;
export const isBusStreet = (e) => e.road === BUS_EDGE.road;
export const busCenter = (e) => (e === BUS_EDGE ? 78 : e.len - 78);
export const busDistance = (e, s) => busCenter(e) - s - BUS_ZONE;
