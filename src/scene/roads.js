import * as T from 'three';
import { Builder } from './geometry.js';
import { asphaltMap } from './art.js';
import {
  roads,
  nodes,
  ground,
  rad,
  position,
  HALF,
  LINE,
  NS,
  EW,
  control,
  light,
  isBusStreet,
  busCenter,
} from '../../shared/world.js';

const white = '#fffdf3',
  yellow = '#ffbe21',
  metal = '#435768',
  steel = '#adb6b9',
  curb = '#ccc7c1',
  black = '#182937';
const sw = 10.9,
  asphalt = '#6b7180',
  shoulder = '#777b82';
function strip(b, e, s0, s1, l, r, height, color, key = null) {
  const p = (s, x) => {
    const q = position(e, s, x);
    return [q.x, ground(q.x, q.z) + height, q.z];
  };
  b.quad(p(s0, l), p(s0, r), p(s1, r), p(s1, l), color, key);
}
function reverseFace(b, x, y, z, w, h, key) {
  // A gray metal backing keeps regulatory signs legible only from the approach.
  const polygon = (n, a, r) => {
    const point = (i) => [
      x + w * Math.cos(a + (i * 2 * Math.PI) / n) * r,
      y + h * Math.sin(a + (i * 2 * Math.PI) / n) * r,
      z,
    ];
    for (let i = 0; i < n; i++) b.tri([x, y, z], point(i + 1), point(i), steel);
  };
  if (key === 'stop') polygon(8, Math.PI / 8, 0.536);
  else if (key === 'yield')
    b.tri([x - w / 2, y + h * 0.48, z], [x + w / 2, y + h * 0.48, z], [x, y - h * 0.5, z], steel);
  else if (key === 'bend') polygon(4, 0, 0.5);
  else b.panel(x, y, z, -w, h, steel);
}
function signpost(b, x, z, h, text, w, d, y = 2.28) {
  b.cylinder(x, h / 2, z, 0.044, h, steel, 7);
  b.panel(x, y, z + 0.072, w, d, white, text);
  reverseFace(b, x, y, z + 0.045, w, d, text);
}
function speedSign(b, e, s) {
  const p = position(e, s, HALF + 0.73);
  b.place(p.x, ground(p.x, p.z) + 0.15, p.z, p.h, () => {
    signpost(b, 0, 0, 2.62, 'limit' + e.limit, 0.95, 1.21, 2.2);
    if (e.road.school) {
      b.panel(0, 3, 0.064, 0.99, 0.29, white, 'school');
      reverseFace(b, 0, 3, 0.03, 0.99, 0.29);
    }
  });
}
function lamp(b, side) {
  b.cylinder(0, 0.26, 0, 0.135, 0.52, metal, 8, 0.1);
  b.cylinder(0, 3.49, 0, 0.083, 6.5, metal, 8, 0.063);
  b.rod([0, 6.69, 0], [-side * 0.54, 7.34, 0], 0.072, metal);
  b.rod([-side * 0.54, 7.34, 0], [-side * 2.12, 7.56, 0], 0.062, metal);
  b.box(-side * 2.17, 7.49, 0, 0.95, 0.135, 0.4, metal, true);
  b.box(-side * 2.2, 7.407, 0, 0.74, 0.065, 0.32, '#fff5cb', true);
}
function bridgeRail(b, s0, s1) {
  for (const side of [-1, 1]) {
    const x = side * (sw - 0.5),
      len = s1 - s0;
    b.box(x, -1, -(s0 + s1) / 2, 0.57, 2.84, len, '#ddd7c9');
    for (let i = s0; i < s1; i += 3.5) {
      b.box(x, 0.87, -i, 0.13, 1.13, 0.15, metal);
    }
    for (const y of [0.64, 1, 1.41]) b.box(x, y, -(s0 + s1) / 2, 0.13, 0.095, len, metal);
    for (const z of [-51, -183]) {
      b.box(side * 7.65, 11, z, 1.36, 26, 2, '#d95236');
      for (const y of [18.4, 22.4]) b.box(0, y, z, 15.4, 1.17, 1.48, '#df6241');
      b.box(side * 7.65, 24.3, z, 1.58, 0.72, 2.3, '#f8e8bb');
      b.box(side * 7.65, -2, z, 4, 5.4, 4.5, curb);
    }
    let prev;
    for (let z = 12; z <= 222; z += 3) {
      const y =
        z < 51
          ? 1.7 + (z - 12) * 0.56
          : z > 183
            ? 23.54 - (z - 183) * 0.56
            : 4 + 19.54 * ((z - 117) / 66) ** 2;
      const p = [side * 7.65, y, -z];
      if (prev) b.rod(prev, p, 0.14, '#c54435', 6);
      if (z % 6 === 0) b.rod([side * 7.65, 0.18, -z], p, 0.038, '#ec8461', 4);
      prev = p;
    }
  }
}
function junction(b, n, signals) {
  // Each approach is built in the driver's frame. Signs face approaching traffic.
  for (let d = 0; d < 4; d++) {
    const arm = n.links[d];
    if (!arm) {
      b.place(n.x, n.y, n.z, rad(d), () => {
        b.flat(0, 0.146, -(HALF + sw) * 0.5, 2 * HALF, sw - HALF, curb);
        b.box(0, 0.063, -HALF - 0.115, HALF * 2, 0.17, 0.23, '#e9e2d5');
        if (n.links[(d + 1) % 4] && n.links[(d + 3) % 4])
          for (const x of [-0.129, 0.129]) b.flat(0, 0.021, x, HALF * 2, 0.109, yellow);
      });
      continue;
    }
    const e = arm.road.forward === arm ? arm.road.back : arm.road.forward;
    const kind = control(e),
      h = rad(e.d);
    b.place(n.x, n.y, n.z, h, () => {
      const school = arm.road.school;
      if (kind !== 'bend') {
        for (let i = 0; i < 12; i++)
          b.flat(-4.94 + i * 0.902, 0.032, 7.61, 0.48, 2.59, school ? yellow : white);
        for (const z of [6.24, 8.98]) b.flat(0, 0.032, z, 10.56, 0.14, school ? yellow : white);
      }
      if (kind === 'light' || kind === 'stop') b.flat(2.84, 0.038, LINE, 5.12, 0.44, white);
      if (kind === 'stop') {
        b.flat(2.53, 0.043, 13.12, 3.2, 2.49, white, 'stopRoad');
        signpost(b, HALF + 0.69, LINE, 2.81, 'stop', 1.24, 1.24, 2.55);
        b.panel(HALF + 0.69, 1.716, LINE + 0.076, 1.03, 0.305, white, 'allway');
        reverseFace(b, HALF + 0.69, 1.716, LINE + 0.047, 1.03, 0.305);
      } else if (kind === 'yield') {
        signpost(b, HALF + 0.69, LINE, 2.61, 'yield', 1.38, 1.24);
        for (let i = 0; i < 7; i++)
          b.tri(
            [0.36 + i * 0.69, 0.035, LINE],
            [0.64 + i * 0.69, 0.035, LINE + 0.71],
            [0.96 + i * 0.69, 0.035, LINE],
            white
          );
      } else if (kind === 'bend') {
        const right = !!n.links[(e.d + 1) % 4];
        if (!n.links[e.d]) {
          b.place(HALF + 0.77, 0, LINE, 0, () => {
            b.cylinder(0, 1.3, 0, 0.046, 2.6, steel);
            b.panel(0, 2.34, 0.071, right ? 1.38 : -1.38, 1.38, white, 'bend');
            reverseFace(b, 0, 2.34, 0.048, 1.38, 1.38, 'bend');
          });
        }
      } else if (kind === 'light') {
        if (n.noTurnOnRed) signpost(b, HALF + 0.69, LINE, 2.7, 'nored', 0.95, 1.2);
        const x = HALF + 1.17,
          z = -HALF - 1.19;
        b.cylinder(x, 3.32, z, 0.14, 6.65, metal, 9, 0.1);
        b.cylinder(x, 0.4, z, 0.255, 0.8, metal, 8, 0.2);
        b.rod([x, 6.28, z], [x - 6.36, 6.28, z], 0.099, metal);
        b.rod([x, 5.22, z], [x - 2, 6.28, z], 0.058, metal);
        for (const [xx, yy] of [
          [2.34, 5.42],
          [x, 3.57],
        ]) {
          b.box(xx, yy, z + 0.14, 0.69, 1.84, 0.44, black, true);
          b.box(xx, yy, z + 0.35, 0.75, 1.92, 0.07, '#f3b23e');
          b.box(xx, yy, z + 0.403, 0.65, 1.82, 0.064, '#172632');
          for (let k = -1; k <= 1; k++) {
            const y = yy - k * 0.553;
            b.rod([xx, y, z + 0.41], [xx, y, z + 0.51], 0.218, '#0a1922', 12, 0.218, true);
            b.box(xx, y + 0.218, z + 0.578, 0.42, 0.05, 0.29, black, true);
          }
          signals.push({
            node: n,
            axis: e.d,
            x: n.x + Math.cos(h) * xx - Math.sin(h) * (z + 0.517),
            z: n.z + Math.sin(h) * xx + Math.cos(h) * (z + 0.517),
            h,
            y: n.y + yy,
          });
        }
      }
      const street = e.d % 2 === 0 ? EW[n.j] : NS[n.i];
      const xx = HALF + 2.41;
      b.cylinder(xx, 1.81, HALF + 1.9, 0.039, 3.62, steel);
      b.panel(xx, 3.58, HALF + 1.95, 2.61, 0.5, white, street);
      b.panel(xx, 3.58, HALF + 1.85, -2.61, 0.5, white, street);
    });
  }
  // Paved corners and red curbs
  for (let d = 0; d < 4; d++)
    b.place(n.x, n.y, n.z, rad(d), () => {
      const s = sw - HALF;
      b.flat((sw + HALF) / 2, 0.143, (sw + HALF) / 2, s, s, '#d5d1c8', 'tile');
    });
}
export function buildRoads(env) {
  const pave = new T.MeshPhongMaterial({
    vertexColors: true,
    map: asphaltMap(),
    specular: 0x000000,
    shininess: 14,
    side: T.DoubleSide,
  });
  env.asphalt = pave;
  const signals = [];
  for (const road of roads) {
    const b = new Builder(env.atlas),
      a = new Builder(),
      e = road.forward;
    const n = Math.ceil((e.len - 2 * HALF) / 4);
    for (let i = 0; i < n; i++) {
      const s = HALF + (i * (e.len - 2 * HALF)) / n,
        end = HALF + ((i + 1) * (e.len - 2 * HALF)) / n;
      strip(a, e, s, end, -HALF, HALF, 0, asphalt, [0, s / 11.2, 1, end / 11.2]);
      for (const k of [-1, 1]) {
        const bay = k === -1 && isBusStreet(e) && Math.abs((s + end) * 0.5 - busCenter(e)) < 11;
        const gutter = bay ? 7.42 : HALF;
        if (bay) strip(a, e, s, end, -gutter, -HALF, 0, asphalt, [0, s / 11.2, 0.164, end / 11.2]);
        strip(b, e, s, end, k * gutter, k * sw, 0.146, '#fff', 'tile');
        strip(
          b,
          e,
          s,
          end,
          k * gutter,
          k * (gutter + 0.22),
          0.16,
          s < 15 || s > e.len - 17 ? '#df594d' : '#ece2d4'
        );
        const p = position(e, s, gutter * k),
          q = position(e, end, gutter * k);
        b.quad(
          [p.x, ground(p.x, p.z) - 0.1, p.z],
          [q.x, ground(q.x, q.z) - 0.1, q.z],
          [q.x, ground(q.x, q.z) + 0.16, q.z],
          [p.x, ground(p.x, p.z) + 0.16, p.z],
          s < 15 || s > e.len - 17 ? '#d1574c' : curb
        );
        strip(b, e, s, end, k * (gutter - 0.25), k * gutter, 0.012, shoulder);
        const f = Math.max(s, 9.95),
          t = Math.min(end, e.len - 9.95);
        if (t > f) strip(b, e, f, t, k * 0.078, k * 0.195, 0.025, yellow);
        if (road.bridge) strip(b, e, s, end, k * 4.18, k * 4.3, 0.031, white);
      }
    }
    for (const approach of [road.forward, road.back]) {
      speedSign(b, approach, 21.5);
      if (road === roads.find((r) => r.a.key === 24 && r.b.key === 25) && approach.d === 0)
        speedSign(b, approach, 91.5);
      if (road.school) {
        const p = position(approach, 33);
        b.place(p.x, ground(p.x, p.z) + 0.041, p.z, p.h, () =>
          b.flat(0, 0, 0, 3.9, 3.2, white, 'schoolRoad')
        );
      }
      for (let s = 38; s < road.len - 12; s += 58) {
        const p = position(approach, s, HALF + 0.82);
        b.place(p.x, ground(p.x, p.z) + 0.15, p.z, p.h, () => lamp(b, 1));
      }
    }
    if (road.bridge) b.place(e.from.x, 0, e.from.z, rad(e.d), () => bridgeRail(b, 0, e.len));
    env.add(b);
    env.add(a, pave, false);
  }
  for (const n of nodes) {
    const a = new Builder(),
      b = new Builder(env.atlas);
    a.flat(n.x, n.y, n.z, HALF * 2, HALF * 2, asphalt, [0, 0, 1, 1]);
    env.add(a, pave, false);
    junction(b, n, signals);
    env.add(b);
  }
  const glow = new T.InstancedMesh(
    new T.CircleGeometry(0.171, 16),
    new T.MeshBasicMaterial(),
    signals.length
  );
  glow.frustumCulled = false;
  const o = new T.Object3D(),
    tints = {
      green: new T.Color('#35ff99'),
      yellow: new T.Color('#ffcc26'),
      red: new T.Color('#ff382d'),
    };
  env.scene.add(glow);
  env.animate.push((time) => {
    signals.forEach((s, i) => {
      const state = light(s.node, s.axis, time);
      o.position.set(s.x, s.y + (state === 'green' ? -0.553 : state === 'red' ? 0.553 : 0), s.z);
      o.rotation.y = -s.h;
      o.updateMatrix();
      glow.setMatrixAt(i, o.matrix);
      glow.setColorAt(i, tints[state]);
    });
    glow.instanceMatrix.needsUpdate = true;
    glow.instanceColor.needsUpdate = true;
  });
}
