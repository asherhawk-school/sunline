import * as T from 'three';
import { Builder, TAU, shade } from './geometry.js';
import { roads, ground, rng, position, isBusStreet, busCenter } from '../../shared/world.js';
import { shops } from './art.js';

const wood = '#9c6452',
  metal = '#314b59',
  ivory = '#fff1d6',
  stone = '#e0d4bc';
const walls = [
  '#f6e7cb',
  '#f69375',
  '#76bfc5',
  '#fff6e7',
  '#f4c887',
  '#d9e3db',
  '#ecc6b3',
  '#e38b71',
  '#f4dbaf',
  '#f9f2db',
  '#a6d3d0',
];
const awnings = ['#427f83', '#df7744', '#f1b52e', '#e16752', '#057b90', '#f4d7a0'];
const pick = (r, list) => list[Math.floor(r() * list.length)];
const randomSign = (r) => (r() < 0.5 ? 1 : -1);

function palm(b, r, variant) {
  const h = variant ? 10 : 8.6,
    bend = variant ? 0.87 : -0.42;
  const trunk = (u) => [bend * u ** 1.65, h * u, 0.17 * Math.sin(u * Math.PI)];
  for (let i = 0; i < 9; i++) {
    b.rod(
      trunk(i / 9),
      trunk((i + 1) / 9),
      0.215 - (0.075 * i) / 9,
      i % 2 ? '#976545' : '#aa7956',
      8,
      0.194 - (0.075 * i) / 9
    );
    if (i % 2 === 0) b.rod(trunk(i / 9), trunk((i + 0.12) / 9), 0.224 - (0.075 * i) / 9, '#6a5343', 8);
  }
  b.ball(bend, h - 0.16, 0, 0.55, 0.72, 0.54, '#665633', 7, 4);
  for (let i = 0; i < 15; i++) {
    const tier = Math.floor(i / 5),
      a = TAU * (i / 5 + tier * 0.28) + r() * 0.18;
    const length = 3.15 + r() * 0.98 - tier * 0.52,
      lift = 0.44 + tier * 0.82;
    const droop = 2.3 - tier * 0.26;
    const c = pick(
      r,
      [
        ['#197956', '#228153', '#14674f'],
        ['#419a58', '#428b46', '#26784b'],
        ['#75b840', '#649f44', '#79ad42'],
      ][tier]
    );
    const v = (s, w = 0, k = 0) => [
      bend + Math.cos(a) * length * s - Math.sin(a) * w,
      h + lift * s + Math.sin(s * 2.9) * 0.82 - droop * s * s + k,
      Math.sin(a) * length * s + Math.cos(a) * w,
    ];
    for (let j = 0; j < 6; j++) {
      const s = j / 6,
        t = (j + 1) / 6,
        wide = 0.15 + 0.52 * Math.sin((s + 0.1) * Math.PI);
      for (const side of [-1, 1]) {
        const col = side === 1 ? c : shade(c, 0.78);
        const l = wide * side;
        b.quad(v(s), v(t), v(t + 0.046, l * 0.79, -0.28), v(s + 0.056, l, -0.19), col);
        if (j < 5)
          b.tri(v(s + 0.07, l * 0.86, -0.19), v(t + 0.097, l * 1.12, -0.58), v(t, l * 0.68, -0.22), col);
      }
    }
  }
}
function broadleaf(b, r, variant) {
  b.cylinder(0, 1.9, 0, 0.3, 3.8, '#725442', 7, 0.174);
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4,
      xx = Math.cos(a),
      zz = Math.sin(a);
    b.rod([0, 1.85, 0], [xx * 1.35, 3.85, zz * 1.35], 0.125, '#75513f', 5, 0.056);
    b.ball(
      xx * 1.3,
      4 + r(),
      zz * 1.3,
      2.1,
      2.12,
      2.06,
      variant ? '#9682bf' : pick(r, ['#70ac50', '#438652', '#59a24d']),
      7,
      4,
      i
    );
  }
  b.ball(0.08, 6.08, 0.2, 2.14, 1.97, 2.27, variant ? '#b897d4' : '#80b648', 7, 4, 5);
}
function pine(b) {
  b.cylinder(0, 1.65, 0, 0.24, 3.3, wood, 6, 0.137);
  for (let i = 0; i < 4; i++)
    b.cylinder(
      0,
      3.53 + i * 1.38,
      0,
      2.07 - i * 0.29,
      3.5,
      ['#205c4d', '#28745b', '#31785f', '#498d5d'][i],
      8,
      0.06
    );
}
function umbrella(b, color) {
  b.cylinder(0, 1.17, 0, 0.045, 2.34, ivory, 7);
  const v = (a, s) => [Math.cos(a) * s, 2.55 - 0.32 * s, Math.sin(a) * s];
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12,
      f = ((i + 1) * TAU) / 12,
      c = i % 2 ? ivory : color;
    b.tri(v(0, 0), v(f, 1.55), v(a, 1.55), c);
    b.quad(
      v(f, 1.55),
      v(a, 1.55),
      [v(a, 1.55)[0], 1.87, v(a, 1.55)[2]],
      [v(f, 1.55)[0], 1.87, v(f, 1.55)[2]],
      c
    );
  }
}
function bench(b) {
  for (const side of [-1, 1]) {
    b.box(0.78 * side, 0.25, 0, 0.086, 0.5, 0.49, metal);
    b.box(0.78 * side, 0.55, -0.24, 0.066, 0.84, 0.09, metal);
  }
  for (let i = 0; i < 4; i++) {
    b.box(0, 0.484, -0.167 + i * 0.12, 2, 0.057, 0.104, wood);
    if (i < 3) b.box(0, 0.653 + i * 0.124, -0.249, 2, 0.102, 0.056, wood);
  }
}
function flowerPot(b, r) {
  b.cylinder(0, 0.305, 0, 0.32, 0.61, '#c66e49', 8, 0.456);
  b.cylinder(0, 0.566, 0, 0.474, 0.12, '#df9166', 8);
  b.ball(0, 0.741, 0, 0.59, 0.35, 0.55, '#388250', 8);
  for (let i = 0; i < 9; i++)
    b.ball(
      (r() - 0.5) * 0.82,
      0.86 + r() * 0.19,
      (r() - 0.5) * 0.75,
      0.108,
      0.076,
      0.098,
      pick(r, ['#ea4169', '#ffc637', '#fff3d5']),
      5,
      2
    );
}
function hydrant(b) {
  b.cylinder(0, 0.393, 0, 0.124, 0.79, '#d84632', 8);
  b.cylinder(0, 0.76, 0, 0.161, 0.056, '#b93228', 8);
  b.ball(0, 0.793, 0, 0.15, 0.135, 0.15, '#e85d32');
  b.rod([-0.205, 0.507, 0], [0.205, 0.507, 0], 0.087, '#d64026', 8, 0.087, true);
  b.cylinder(0, 0.06, 0, 0.176, 0.12, '#a73830', 8);
}
function kiosk(b) {
  b.box(0, 0.87, 0, 0.67, 1.32, 0.49, '#217984');
  b.box(0, 1.63, 0, 0.72, 0.225, 0.54, '#22445b');
  b.panel(0, 1.14, 0.251, 0.51, 0.39, '#c9e6df');
  b.box(0, 0.14, 0, 0.72, 0.28, 0.54, metal);
}
function props(env) {
  const r = rng(45);
  const add = (name, f, d) => {
    const b = new Builder(env.atlas);
    f(b);
    env.model(name, b, d);
  };
  add('palm', (b) => palm(b, r, 0), 295);
  add('palm2', (b) => palm(b, r, 1), 315);
  add('tree', (b) => broadleaf(b, r, 0), 247);
  add('purple', (b) => broadleaf(b, r, 1), 205);
  add('pine', pine, 325);
  add('bench', bench, 113);
  add('pot', (b) => flowerPot(b, r), 86);
  add('hydrant', hydrant, 102);
  add('kiosk', kiosk, 125);
  add('umbrella', (b) => umbrella(b, '#ef5d45'), 171);
  add('shade', (b) => umbrella(b, '#0ba5a1'), 163);
  add(
    'cafe',
    (b) => {
      umbrella(b, '#f4a126');
      b.cylinder(0, 0.829, 0, 0.758, 0.077, ivory, 12);
      for (let i = 0; i < 3; i++)
        b.place(0, 0, 0, (i * TAU) / 3, () => {
          b.cylinder(0, 0.416, 1, 0.31, 0.11, '#108b89', 8);
          b.box(0, 0.72, 1.25, 0.45, 0.54, 0.079, '#14868a');
          b.cylinder(0, 0.2, 1, 0.067, 0.37, metal, 6);
        });
    },
    120
  );
  add(
    'shrub',
    (b) => {
      b.ball(0, 0.696, 0, 1.21, 0.96, 1.15, '#3b8a51', 6, 3);
      b.ball(0.53, 0.54, 0.08, 0.94, 0.79, 0.86, '#84b649', 6, 3);
    },
    123
  );
  add(
    'bin',
    (b) => {
      b.cylinder(0, 0.476, 0, 0.353, 0.96, '#40656b', 10);
      b.cylinder(0, 0.976, 0, 0.381, 0.083, metal, 10);
      b.cylinder(0, 1.025, 0, 0.25, 0.025, '#182938', 10);
    },
    100
  );
}
function facade(b, r, w, h, depth, type, shop, col, baseY, detail) {
  const tall = type === 'office',
    res = type === 'villa',
    store = !res && !tall;
  const floors = Math.max(2, Math.round(h / 3.6)),
    layer = h / floors;
  const trim = pick(r, [ivory, '#faf3de', '#f7ede3', '#dcd6c9']);
  const roof = pick(r, ['#d97558', '#b85b44', '#a94e39', '#678499']);
  const accent = pick(r, awnings);
  b.box(0, (h - baseY) * 0.5, -depth * 0.5, w, h + baseY, depth, col);
  b.box(0, h + 0.11, -depth * 0.5, w + 0.45, 0.28, depth + 0.45, trim, true);
  b.box(0, 0.28, 0.042, w, 0.47, 0.11, shade(col, 0.72));
  if (res) {
    const f = 0.61,
      bk = -depth - 0.61;
    b.quad(
      [-w * 0.54, h + 0.23, f],
      [w * 0.54, h + 0.23, f],
      [w * 0.54, h + 2, -depth * 0.5],
      [-w * 0.54, h + 2, -depth * 0.5],
      roof
    );
    b.quad(
      [w * 0.54, h + 0.23, bk],
      [-w * 0.54, h + 0.23, bk],
      [-w * 0.54, h + 2, -depth * 0.5],
      [w * 0.54, h + 2, -depth * 0.5],
      roof
    );
    for (const s of [-1, 1])
      b.tri(
        [s * w * 0.5, h + 0.23, f],
        [s * w * 0.5, h + 2, -depth * 0.5],
        [s * w * 0.5, h + 0.23, bk],
        col
      );
    b.box(0.27 * w, h + 0.7, -depth * 0.44, 1.26, 3.72, 1.07, trim);
  } else {
    b.box(w * 0.18, h + 0.82, -depth * 0.5, 4.44, 1.49, 3.29, shade(col, 0.88));
    b.box(-w * 0.25, h + 0.61, -depth * 0.72, 2.18, 1.13, 2.35, '#a7b3b2');
  }
  const pattern = Math.floor(r() * 4),
    bays = Math.max(2, Math.round(w / (tall ? 4.32 : 3.95))),
    space = w / bays;
  const balcony = !res && r() > 0.61 && !tall;
  for (let f = 0; f < floors; f++) {
    const y = f * layer,
      groundFloor = !f;
    if (tall) {
      b.panel(0, y + layer * 0.53, 0.037, w - 0.72, layer * 0.77, '#f5ffff', 'glass' + pattern);
      b.panel(0, y + layer * 0.53, -depth - 0.037, w - 0.72, layer * 0.77, '#f5ffff', 'glass' + pattern);
      for (const k of [1, -1])
        b.place(k * (w / 2 + 0.043), 0, -depth / 2, (-k * Math.PI) / 2, () => {
          b.panel(0, y + layer * 0.53, 0, depth - 0.62, layer * 0.77, '#e9fcff', 'glass' + pattern);
        });
      continue;
    }
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * space;
      if (res && groundFloor && i === 0) {
        b.panel(x, 1.34, 0.06, space - 0.18, 2.68, '#fff', 'garage');
        continue;
      }
      if (res && groundFloor && i === 1) {
        b.panel(x, 1.24, 0.09, 1.28, 2.48, accent);
        b.panel(x, 1.7, 0.104, 0.69, 0.88, '#fff', 'glass' + pattern);
        b.box(x + 0.37, 1.08, 0.15, 0.097, 0.104, 0.075, metal);
        continue;
      }
      const retail = groundFloor && store;
      const center = y + layer * (retail ? 0.41 : 0.54),
        height = layer * (retail ? 0.79 : 0.58),
        width = space * (retail ? 0.92 : 0.675);
      b.panel(x, center, 0.061, width + 0.23, height + 0.24, trim);
      b.panel(x, center, 0.085, width, height, '#fff', 'glass' + (pattern + (retail ? 4 : 0)));
      if (!groundFloor && detail) {
        b.box(x, center - height * 0.5 - 0.077, 0.123, width + 0.41, 0.161, 0.32, trim, true);
        if (!balcony && i % 2 === 0 && r() < 0.35)
          b.box(x, center + height * 0.52, 0.37, width + 0.32, 0.13, 0.784, accent, true);
      }
    }
    if (balcony && !groundFloor && detail) {
      b.box(0, y + 0.18, 0.67, w * 0.95, 0.24, 1.47, trim, true);
      b.box(0, y + 1.35, 1.29, w * 0.94, 0.083, 0.08, metal);
      b.box(0, y + 0.53, 1.29, w * 0.94, 0.38, 0.074, shade(trim, 0.85));
      for (let i = 0; i <= bays; i++)
        b.box((i / bays - 0.5) * w * 0.934, y + 0.761, 1.29, 0.075, 1.15, 0.07, metal);
    }
    if (!groundFloor) {
      for (const k of [-1, 1]) {
        b.place(k * (w / 2 + 0.06), 0, -depth / 2, (-k * Math.PI) / 2, () => {
          for (const q of [-0.27, 0, 0.27])
            b.panel(
              q * depth,
              y + layer * 0.53,
              0,
              depth * 0.19,
              layer * 0.56,
              '#fff',
              'glass' + pattern
            );
        });
      }
    }
  }
  if (tall) {
    for (let i = 0; i <= bays; i++)
      b.box((i / bays - 0.5) * (w - 0.54), h * 0.5, 0.05, 0.21, h, 0.36, trim);
    for (const k of [-1, 1])
      for (let i = 0; i < 5; i++)
        b.box(k * w * 0.5, h * 0.5, (-(i + 0.08) * depth) / 4.16, 0.36, h, 0.21, trim);
  }
  if (store) {
    const stripe = shop % 3 === 0 ? 'stripe2' : 'stripe';
    const signWidth = Math.min(w * 0.85, 7.3);
    b.box(0, layer + 0.015, 0.163, w + 0.26, 0.47, 0.77, trim, true);
    b.box(0, layer + 0.03, 0.39, signWidth + 0.18, 1.3, 0.36, shops[shop][1], true);
    b.panel(0, layer + 0.035, 0.586, signWidth, 1.22, '#fff', 'shop' + shop);
    for (let i = 0; i < bays; i++) {
      const x = (i - (bays - 1) / 2) * space,
        hw = space * 0.47;
      const fc = shop % 2 ? '#fff' : accent,
        key = shop % 2 ? stripe : null;
      b.quad(
        [x - hw, 2.7, 1.27],
        [x + hw, 2.7, 1.27],
        [x + hw, 3.19, 0.05],
        [x - hw, 3.19, 0.05],
        fc,
        key
      );
      b.panel(x, 2.565, 1.27, hw * 2, 0.275, fc, key);
      if (i === 0 || i === bays - 1)
        b.box(x + (i === 0 ? -1 : 1) * hw, 1.64, 0.27, 0.29, 3.38, 0.42, trim);
    }
  }
}
function buildings(env, r, approach) {
  const e = approach,
    road = e.road,
    a = e.from,
    b = e.to;
  if (road.bridge) return;
  const center = position(e, e.len / 2, 20);
  if ((center.x < -14 && center.x > -219) || center.z > 532 || center.z < -677) return;
  const ocean = e.name === 'Ocean Drive',
    initial = e.from.key === 25 && e.to.key === 24;
  let start = 25;
  while (start < e.len - 36) {
    const len = e.len - 24 - start;
    const w = len < 34 ? len : Math.min(len, 15 + r() * 10);
    const s = start + w / 2;
    const p = position(e, s, 11.54 + r() * 1.73),
      slope = ground(p.x, p.z);
    start += w + 0.6 + r() * 1.32;
    if (w < 10 || p.x < -409 || p.x > 1001 || p.z < -673 || p.z > 528) continue;
    const park = p.x > 315 && p.x < 626 && p.z < -11 && p.z > -299;
    const school = p.x > 156 && p.x < 293 && p.z < -161 && p.z > -299;
    const cityHall = p.x > 316 && p.x < 447 && p.z > 11 && p.z < 148;
    const hall = p.x > 316 && p.x < 447 && p.z > 340 && p.z < 498;
    const ob = p.x > 819 && p.x < 974 && p.z < -479 && p.z > -644;
    const marina = p.x < -253 && p.x > -381 && p.z > 171 && p.z < 320;
    if (park || school || cityHall || hall || ob || marina) {
      if (r() < 0.55) env.put('tree', p.x, slope, p.z, r() * TAU, 0.85 + r() * 0.42);
      continue;
    }
    const hilly = p.z < -310 || p.x > 695,
      city = p.x > 277 && p.x < 650 && p.z < 290 && p.z > -256;
    const type =
      city && r() < 0.57 ? 'office' : !ocean && (hilly || p.x < 0 || r() < 0.27) ? 'villa' : 'store';
    const h =
      type === 'office'
        ? 18 + Math.floor(r() * 10) * 3.7
        : type === 'villa'
          ? 6.81
          : ocean
            ? initial
              ? 10.7 + (Math.round(s / 22) % 2) * 3.4
              : 7.35 + Math.round(r() * 2) * 3.6
            : 7.33 + Math.floor(r() * 3) * 3.61;
    const depth = type === 'office' ? 17.46 : 10 + r() * 4;
    let shop = Math.floor(r() * 16);
    if (initial) shop = s > 116 ? 9 : s > 96 ? 1 : s > 73 ? 3 : s > 49 ? 2 : 6;
    const col = initial
      ? s > 93
        ? '#99d9cf'
        : s > 73
          ? '#ffe1b0'
          : s > 49
            ? '#f69c7d'
            : '#fff3d7'
      : pick(r, walls);
    const bldg = new Builder(env.atlas);
    bldg.place(p.x, slope + 0.14, p.z, p.h + Math.PI / 2, () => {
      facade(bldg, r, w, h, depth, type, shop, col, hilly ? 3.75 : 0.27, ocean || !hilly);
      bldg.box(0, -0.177, 2.37, w, 0.27, 5.3, stone);
      if (type === 'villa') {
        bldg.box(0, 0.27, 1.73, w * 0.55, 0.6, 0.7, '#589456');
        bldg.box(w * 0.33, 0.4, 1.48, 0.54, 0.9, 0.76, ivory);
      }
    });
    env.add(bldg, null, true, type === 'office' ? 470 : 304);
    if ((type === 'store' && r() < 0.56) || initial) {
      for (const t of [-0.31, 0.31]) {
        const q = position(e, s + t * w, 10.58);
        env.put('pot', q.x, ground(q.x, q.z) + 0.16, q.z, p.h + Math.PI / 2, 1);
      }
      if (initial || r() < 0.44) {
        const q = position(e, s - 0.06 * w, 9.27);
        env.put('cafe', q.x, ground(q.x, q.z) + 0.155, q.z, p.h, 0.86);
      }
    }
    if (hilly || r() < 0.45) {
      const v = position(e, s, 31);
      env.put(hilly ? 'pine' : 'tree', v.x, ground(v.x, v.z), v.z, r() * TAU, 0.93 + r() * 0.68);
    }
  }
}
function sidewalks(env, r, e) {
  if (e.road.bridge) return;
  const coast = e.name === 'Ocean Drive',
    tropical = coast || (e.from.i < 4 && e.from.j >= 2);
  const step = coast ? 17.7 : tropical ? 22 : 26;
  for (let k = 0, s = 17.8 + r() * 3; s < e.len - 14; s += step, k++) {
    if (isBusStreet(e) && e.d === 0 && Math.abs(s - busCenter(e)) < 18) continue;
    let spot = s;
    if (e.from.key === 24 && e.to.key === 25 && s > 65 && s < 75) spot = 79.65;
    if (e.from.key === 25 && e.to.key === 24 && s > 73 && s < 83) spot = 68.6;
    const p = position(e, spot, 7.03);
    const kind = tropical
      ? r() < 0.43
        ? 'palm'
        : 'palm2'
      : p.z < -340 || p.x > 700
        ? 'pine'
        : r() < 0.125
          ? 'purple'
          : 'tree';
    if (Math.abs(s - 21.5) < 1 || (coast && Math.abs(s - 91.5) < 1.6)) continue;
    env.put(kind, p.x, ground(p.x, p.z) + 0.118, p.z, r() * TAU, (coast ? 0.9 : 0.77) + r() * 0.37);
    const q = position(e, s + 5.4, coast && e.d === 2 ? 9.47 : 6.91);
    if (s + 5.4 > e.len - 11) continue;
    const prop =
      coast && e.d === 2
        ? 'bench'
        : k === 0
          ? 'hydrant'
          : r() < 0.27
            ? 'bench'
            : r() < 0.28
              ? 'bin'
              : r() < 0.2
                ? 'kiosk'
                : null;
    if (prop)
      env.put(
        prop,
        q.x,
        ground(q.x, q.z) + 0.15,
        q.z,
        p.h + ((e.d === 2 && coast ? -1 : 1) * Math.PI) / 2,
        1
      );
  }
}
function parkAndLandmarks(env, r) {
  const b = new Builder(env.atlas);
  b.place(457, 0, -150, 0, () => {
    b.flat(0, 0.035, 0, 257, 220, '#94c864');
    b.flat(0, 0.05, 0, 6, 279, '#e3d3ae');
    b.flat(12, 0.064, 0, 299, 6, '#e3d3ae');
    b.cylinder(0, 0.27, 0, 14.5, 0.61, stone, 24);
    b.cylinder(0, 0.65, 0, 13.8, 0.25, '#36afbf', 24);
    b.cylinder(0, 2, 0, 2.5, 3.5, ivory, 12, 1.08);
    b.cylinder(0, 4, 0, 2.2, 0.92, stone, 18, 5.3);
    b.ball(0, 6.55, 0, 1.8, 2.65, 1.8, '#a1eff3', 8, 4);
  });
  for (let i = 0; i < 83; i++) {
    const x = 325 + r() * 291,
      z = -283 + r() * 253;
    if (Math.abs(x - 457) > 9 && Math.abs(z + 150) > 9)
      env.put(r() < 0.17 ? 'purple' : 'tree', x, 0, z, r() * TAU, 0.82 + r() * 0.88);
  }
  b.place(197, 0.1, -256, Math.PI / 2, () => {
    facade(b, r, 72, 7.46, 24, 'store', 17, '#d68358', 0.24, true);
    b.box(0, 9, -6.1, 13.4, 7, 12.48, '#f1bb71');
    b.box(0, 12.6, -6.1, 14, 0.52, 13.1, ivory);
    b.panel(0, 9.3, 0.28, 10, 2.4, '#fff', 'shop17');
    b.box(0, 0.02, 18.8, 9, 0.1, 40, '#e8e2d9');
    for (let i = -1; i <= 1; i += 2) {
      b.box(i * 20, 0.33, 28, 23, 0.73, 1.3, '#72a94c');
      b.cylinder(i * 8, 5, 20, 0.088, 10, steelColor, 6);
      b.panel(i * 8 + 1.7, 8.84, 20, 3.4, 1.78, i < 0 ? '#ffcc23' : '#149697');
    }
  });
  b.place(390, 0, 69, Math.PI, () => {
    b.box(0, 8, 0, 58, 16, 32, '#ebd2ad');
    for (let i = -3; i <= 3; i++) b.cylinder(i * 6.4, 7.61, 19, 0.86, 14.6, '#fff3da', 10, 0.72);
    b.box(0, 15.7, 18, 49, 2.3, 9, ivory);
    b.tri([-25, 16.72, 22.37], [25, 16.72, 22.37], [0, 24.52, 22.37], stone);
    b.panel(0, 18.34, 22.46, 11, 2.2, white, 'shop18');
    for (let i = 0; i < 4; i++) b.box(0, 0.24 + i * 0.38, 19, 49 - i * 0.65, 0.47, 16 - i * 2, stone);
    b.cylinder(0, 19, 0, 8, 12, ivory, 16);
    b.ball(0, 25, 0, 8.67, 9.02, 8.67, '#389c98', 16, 7);
    b.cylinder(0, 34.5, 0, 0.72, 4, '#e6b746', 8, 0.13);
  });
  b.place(388, 0, 403, Math.PI, () => facade(b, r, 85, 8.13, 42, 'store', 19, '#df9b66', 0.29, true));
  env.add(b);
  const o = new Builder(env.atlas);
  const x = 903,
    z = -574,
    y = ground(x, z);
  o.cylinder(x, y + 5, z, 20, 26, '#ffedd9', 24);
  o.ball(x, y + 18, z, 20.51, 20, 20.51, '#bcd2de', 20, 9);
  o.rod([x, y + 22, z], [x + 24, y + 44, z + 20], 3.16, metal, 14, 3.68, true);
  env.add(o, null, true, 560);
}
const steelColor = '#a8b8bd',
  white = '#ffffff';

export function buildTown(env) {
  const r = rng(3402);
  props(env);
  const groundB = new Builder();
  for (const [left, right, top, bottom] of [
    [-12, 1150, -810, 645],
    [-443, -225, 111, 567],
  ]) {
    const xSteps = [left, right],
      zSteps = [top, bottom];
    if (left > -100) {
      for (let x = 644; x < 993; x += 8) xSteps.push(x);
      for (let z = -671; z < -304; z += 8) zSteps.push(z);
    }
    xSteps.sort((a, b) => a - b);
    zSteps.sort((a, b) => a - b);
    for (let i = 1; i < xSteps.length; i++)
      for (let j = 1; j < zSteps.length; j++) {
        const x = xSteps[i - 1],
          x1 = xSteps[i],
          z = zSteps[j - 1],
          z1 = zSteps[j];
        const v = (a, b) => [a, ground(a, b) - 0.14, b];
        groundB.quad(v(x, z1), v(x1, z1), v(x1, z), v(x, z), '#94bf65');
      }
  }
  env.add(groundB, env.plain, false, 9999);
  for (const road of roads)
    for (const e of [road.forward, road.back]) {
      buildings(env, r, e);
      sidewalks(env, r, e);
    }
  parkAndLandmarks(env, r);
}
