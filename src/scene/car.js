import * as T from 'three';
import { Builder, TAU, shade, shadowTexture, art, texture } from './geometry.js';
import { drawPlate } from './art.js';
import { ground, PRESETS, PLATE } from '../../shared/world.js';

const tire = '#101422',
  rubber = '#191d28',
  trim = '#202937',
  black = '#101a26',
  alloy = '#b7c0ce',
  clear = '#e3f6ff';
const rear = 2.13;
function bodyShell(b, paint, c, style) {
  const dark = shade(c, 0.58),
    light = shade(c, 1.18);
  const rows = [
    [-2.215, 0.812, 0.664, 0.25],
    [-2.106, 0.933, 0.766, 0.196],
    [-1.89, 0.987, 0.832, 0.178],
    [-1.785, 1, 0.872, 0.373],
    [-1.72, 1.016, 0.905, 0.578],
    [-1.572, 1.022, 0.929, 0.729],
    [-1.386, 1.025, 0.935, 0.785],
    [-1.179, 1.015, 0.938, 0.741],
    [-1.038, 0.999, 0.933, 0.588],
    [-0.964, 0.982, 0.931, 0.365],
    [-0.924, 0.971, 0.93, 0.182],
    [-0.48, 0.955, 0.957, 0.157],
    [0.28, 0.952, 0.973, 0.157],
    [0.89, 0.99, 0.994, 0.183],
    [0.966, 1.018, 1.011, 0.374],
    [1.033, 1.027, 1.022, 0.589],
    [1.18, 1.041, 1.033, 0.744],
    [1.38, 1.046, 1.04, 0.801],
    [1.58, 1.046, 1.041, 0.743],
    [1.736, 1.036, 1.039, 0.604],
    [1.807, 1.018, 1.032, 0.373],
    [1.87, 1.013, 1.028, 0.21],
    [2.013, 0.993, 1.015, 0.21],
    [rear, 0.917, 0.987, 0.264],
  ];
  for (const side of [-1, 1]) {
    let prev;
    for (const [z, w, top, base] of rows) {
      const sidewall = (t, s) => [side * w * t, base + (top - base) * s, z];
      const p = [
        sidewall(0.965, 0),
        sidewall(1, 0.18),
        sidewall(0.998, 0.58),
        sidewall(1, 0.82),
        sidewall(0.953, 0.958),
        [side * w * 0.764, top, z],
        [side * w * 0.624, top - 0.021, z],
        [0, top - 0.012, z],
      ];
      if (prev)
        for (let i = 0; i < p.length - 1; i++) {
          const col = [dark, c, c, c, light, c, c][i];
          if (side > 0) paint.quad(prev[i], prev[i + 1], p[i + 1], p[i], col);
          else paint.quad(p[i], p[i + 1], prev[i + 1], prev[i], col);
        }
      prev = p;
    }
    b.box(side * 0.965, 0.18, 0, 0.09, 0.126, 1.96, rubber, true);
    for (const z of [-1.38, 1.38]) {
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * i) / 12,
          a1 = (Math.PI * (i + 1)) / 12;
        const q = (t, r) => [
          side * (0.989 + 0.043 * Math.sin(t)),
          0.36 + Math.sin(t) * r,
          z + Math.cos(t) * r,
        ];
        b.quad(q(a, 0.379), q(a1, 0.379), q(a1, 0.416), q(a, 0.416), rubber);
      }
    }
    paint.box(side * 0.975, 0.83, 0.59, 0.04, 0.033, 0.195, light, true);
    b.rod([side * 0.964, 0.932, -0.679], [1.117 * side, 1.001, -0.703], 0.033, black, 6);
    paint.ball(side * 1.122, 1.048, -0.704, 0.157, 0.078, 0.087, c, 10, 5);
    b.box(side * 1.136, 1.044, -0.648, 0.196, 0.07, 0.02, '#7895a8');
    b.rod([side * 0.991, 0.64, 0.71], [side * 0.958, 0.26, 0.481], 0.005, trim, 4);
  }
  b.box(0, 0.245, 0, 1.69, 0.225, 3.954, black, true);
  // A raked greenhouse with body-color pillars and separate reflective panes.
  const cabin = style === 1 ? 1.12 : style === 2 ? 0.95 : 1;
  const panel = (x, y, z) => [x, 0.926 + (y - 0.926) * cabin, z];
  const roof = style === 1 ? 1.03 : 0.608;
  for (const side of [-1, 1]) {
    const pt = (x, y, z) => panel(x * side, y, z);
    const a = pt(0.882, 0.906, -0.953),
      f = pt(0.666, 1.394, -0.312),
      g = pt(0.682, 1.436, 0.288),
      h = pt(0.692, 1.393, roof),
      j = pt(0.863, 0.98, 1.441);
    b.quad(a, f, h, j, black);
    b.quad(f, g, h, a, black);
    b.quad(
      pt(0.872, 0.954, -0.854),
      pt(0.698, 1.346, -0.288),
      pt(0.722, 1.36, 0.36),
      pt(0.891, 0.974, 0.388),
      '#264658'
    );
    b.quad(
      pt(0.882, 0.976, 0.479),
      pt(0.731, 1.354, 0.447),
      pt(0.754, 1.277, roof + 0.122),
      pt(0.866, 1.005, 1.194),
      '#243d50'
    );
    paint.quad(a, pt(0.783, 0.928, -0.984), pt(0.596, 1.416, -0.331), f, c);
    paint.quad(h, pt(0.581, 1.42, roof), pt(0.7, 1.031, 1.53), j, c);
    paint.quad(pt(0.743, 1.276, roof + 0.086), h, j, pt(0.839, 1.012, 1.099), c);
    paint.quad(f, pt(0.596, 1.416, -0.331), pt(0.619, 1.456, 0.32), g, c);
    paint.quad(g, pt(0.619, 1.456, 0.32), pt(0.581, 1.42, roof), h, c);
    b.rod(a, j, 0.021, black, 6);
  }
  const pane = (z1, y1, x1, z2, y2, x2, col) =>
    b.quad(panel(-x1, y1, z1), panel(x1, y1, z1), panel(x2, y2, z2), panel(-x2, y2, z2), col);
  pane(-0.981, 0.926, 0.816, -0.32, 1.418, 0.611, '#31556d');
  pane(-0.342, 1.412, 0.62, 0.312, 1.457, 0.64, '#19384b');
  pane(0.312, 1.457, 0.64, roof + 0.017, 1.423, 0.61, '#203849');
  pane(roof, 1.424, 0.61, 1.541, 1.031, 0.714, '#183449');
  for (let i = 1; i < 9; i++) {
    const s = i / 9,
      w = 0.568 + 0.108 * s,
      y = 1.429 - 0.39 * s,
      z = roof + (1.545 - roof) * s;
    b.rod(panel(-w, y, z), panel(w, y, z), 0.0027, '#456072', 4);
  }
  b.rod(panel(0, 1.445, 0.25), panel(0, 1.542, 0.451), 0.044, black, 6, 0.009);
  // Front grille, lamps, intake and splitter
  paint.box(0, 0.484, -2.12, 1.744, 0.423, 0.195, c, true);
  b.box(0, 0.411, -2.22, 0.957, 0.244, 0.04, black);
  b.box(0, 0.216, -2.159, 1.799, 0.077, 0.169, black, true);
  for (const side of [-1, 1]) {
    b.box(side * 0.688, 0.424, -2.218, 0.306, 0.247, 0.049, trim);
    b.box(side * 0.649, 0.679, -2.187, 0.421, 0.101, 0.083, clear);
    b.box(side * 0.647, 0.599, -2.205, 0.365, 0.023, 0.052, '#bbd9e7');
  }
  // Tail fascia and diffuser
  paint.box(0, 0.594, 2.079, 1.84, 0.655, 0.112, c, true);
  paint.box(0, 0.95, 2.074, 1.815, 0.101, 0.145, c, true);
  paint.box(0, 0.633, 2.123, 1.878, 0.076, 0.088, light, true);
  b.box(0, 0.805, 2.147, 1.862, 0.222, 0.044, black, true);
  b.panel(0, 0.827, 2.171, 0.543, 0.078, '#fff', 'badge');
  b.box(0, 0.758, 2.177, 1.59, 0.014, 0.019, '#a81c29');
  b.box(0, 0.278, 2.105, 1.867, 0.205, 0.133, trim, true);
  b.box(0, 0.195, 2.125, 1.836, 0.077, 0.159, tire, true);
  b.box(0, 0.491, 2.144, 0.591, 0.254, 0.031, black);
  b.panel(0, 0.489, 2.162, 0.529, 0.205, '#fff', 'plate');
  for (let i = -3; i <= 3; i++) b.box(i * 0.154, 0.228, 2.2, 0.028, 0.118, 0.143, black, true);
  for (const side of [-1, 1]) {
    const q = (x, y, z = 2.182) => [side * x, y, z];
    b.quad(q(0.29, 0.888), q(0.896, 0.882), q(0.875, 0.775), q(0.485, 0.768), '#a31927');
    b.quad(q(0.317, 0.88), q(0.866, 0.871), q(0.853, 0.838), q(0.387, 0.844), '#ff4a46');
    b.quad(q(0.746, 0.843), q(0.866, 0.866), q(0.798, 0.77), q(0.698, 0.77), '#ec2735');
    b.box(side * 0.764, 0.405, 2.156, 0.256, 0.036, 0.02, '#af1b26');
    b.rod(q(0.687, 0.284, 2.114), q(0.687, 0.284, 2.24), 0.105, alloy, 14, 0.108, true);
    b.rod(q(0.687, 0.284, 2.222), q(0.687, 0.284, 2.247), 0.085, '#090e1a', 14, 0.085, true);
    b.rod(q(0.775, 0.885, 2.133), q(0.975, 0.89, 1.94), 0.047, '#cf1d2c', 6);
    paint.quad(
      q(0.442, 0.546, 2.161),
      q(0.857, 0.557, 2.161),
      q(0.912, 0.595, 2.161),
      q(0.509, 0.589, 2.161),
      dark
    );
  }
  if (style === 0) {
    for (const side of [-1, 1]) b.box(side * 0.601, 1.053, 2.012, 0.097, 0.141, 0.142, trim, true);
    b.box(0, 1.106, 2.008, 1.926, 0.039, 0.237, rubber, true);
    b.box(0, 1.116, 2.11, 1.844, 0.032, 0.052, black, true);
  }
}
function makeTire(mat) {
  // Axle is +X. The hub and spokes rotate with the tire.
  const b = new Builder();
  b.rod([-0.124, 0, 0], [0.124, 0, 0], 0.361, tire, 24, 0.361, true);
  for (const d of [-1, 1]) {
    b.rod([0.114 * d, 0, 0], [0.136 * d, 0, 0], 0.276, alloy, 24, 0.271, true);
    b.rod([0.137 * d, 0, 0], [0.141 * d, 0, 0], 0.242, '#1f2631', 20, 0.244, true);
    for (let i = 0; i < 7; i++) {
      const k = (TAU * i) / 7;
      b.rod(
        [0.148 * d, 0, 0],
        [0.148 * d, 0.238 * Math.cos(k), 0.238 * Math.sin(k)],
        0.038,
        '#b5bbc1',
        5,
        0.027
      );
    }
    b.rod([0.14 * d, 0, 0], [0.156 * d, 0, 0], 0.075, black, 8, 0.065, true);
  }
  return b.mesh(mat, true);
}
function lamps(cols) {
  const b = new Builder();
  for (const [x, y, z, w, h, d, color] of cols) b.box(x, y, z, w, h, d, color, true);
  return b.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false);
}
function reflect(mix) {
  // A subtle sky reflection on the clearcoat and glass.
  return (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 lookup=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float sky=smoothstep(.05,.59,lookup.y);
      vec3 reflected=mix(vec3(.038,.058,.091),vec3(.47,.749,.98),sky);
      float fresnel=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
      float line=1.-smoothstep(.007,.019,abs(lookup.y-.21));
      outgoingLight=mix(outgoingLight,reflected, ${mix}*(.04+fresnel*.67)+line*.052);
      #include <opaque_fragment>`
    );
  };
}
export class Cars {
  constructor(env) {
    this.env = env;
    this.cache = new Map();
    this.shell = new T.MeshPhongMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      shininess: 48,
      specular: 0x777779,
    });
    this.shell.onBeforeCompile = reflect('0.47');
    this.shell.customProgramCacheKey = () => 'coat';
    this.trim = new T.MeshPhongMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      map: env.atlas.map,
      alphaTest: 0.41,
      specular: 0x555762,
      shininess: 58,
    });
    this.trim.onBeforeCompile = reflect('0.83');
    this.trim.customProgramCacheKey = () => 'glass';
    this.tire = makeTire(env.plain);
    this.contact = new T.Mesh(
      new T.PlaneGeometry(3.72, 6.45),
      new T.MeshBasicMaterial({
        map: shadowTexture(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.position.y = 0.058;
    this.lights = lamps([
      [-0.655, 0.681, -2.225, 0.399, 0.064, 0.035, '#fffadf'],
      [0.655, 0.681, -2.225, 0.399, 0.064, 0.035, '#fffadf'],
    ]);
    this.brake = lamps([
      [-0.622, 0.853, 2.194, 0.479, 0.043, 0.034, '#ff3634'],
      [0.622, 0.853, 2.194, 0.479, 0.043, 0.034, '#ff3634'],
      [0, 1.028, 1.567, 0.542, 0.028, 0.046, '#ff3935'],
    ]);
    this.indicator = lamps([
      [0.825, 0.794, 2.206, 0.147, 0.054, 0.034, '#ffbc17'],
      [0.862, 0.613, -2.164, 0.093, 0.061, 0.164, '#ffc323'],
      [1.146, 1.05, -0.634, 0.128, 0.037, 0.036, '#ffc11d'],
    ]);
    // A pool of light ahead of each car at night.
    this.beam = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: env.glow,
        color: '#fff1cf',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    this.beam.rotation.x = -Math.PI / 2;
    this.beam.scale.set(4.6, 11, 1);
    this.beam.position.set(0, 0.075, -8.4);
    this.beam.renderOrder = 2;
    this.reverse = lamps([
      [-0.52, 0.721, 2.18, 0.221, 0.025, 0.02, '#e8f8ff'],
      [0.52, 0.721, 2.18, 0.221, 0.025, 0.02, '#e8f8ff'],
    ]);
  }
  create(color, style = 0) {
    const key = color + '_' + style;
    if (!this.cache.has(key)) {
      const b = new Builder(this.env.atlas),
        p = new Builder();
      bodyShell(b, p, PRESETS[color], style);
      const group = new T.Group();
      group.add(b.mesh(this.trim), p.mesh(this.shell));
      this.cache.set(key, group);
    }
    const car = new T.Group(),
      body = this.cache.get(key).clone();
    const shadow = this.contact.clone(),
      tires = [];
    const beam = this.beam.clone();
    beam.visible = false;
    car.add(shadow, body, beam);
    for (const x of [-0.917, 0.917])
      for (const z of [-1.382, 1.382]) {
        const tire = this.tire.clone();
        tire.position.set(x, 0.367, z);
        car.add(tire);
        tires.push(tire);
      }
    const br = this.brake.clone(),
      le = this.indicator.clone(),
      ri = this.indicator.clone(),
      rev = this.reverse.clone(),
      head = this.lights.clone();
    le.scale.x = -1;
    body.add(br, le, ri, rev, head);
    car.userData = { body, tires, br, le, ri, rev, head, color, beam };
    this.env.scene.add(car);
    return car;
  }
  // Personal plates sit just in front of the standard one.
  setPlate(car, text) {
    const u = car.userData;
    u.plate = text;
    if (u.plateMesh) u.plateMesh.visible = text !== PLATE;
    if (text === PLATE) return;
    if (!u.plateMesh) {
      this.plateShape ??= new T.PlaneGeometry(0.529, 0.205);
      u.plateMesh = new T.Mesh(this.plateShape, new T.MeshLambertMaterial());
      u.plateMesh.position.set(0, 0.489, 2.17);
      u.body.add(u.plateMesh);
    }
    u.plateMesh.material.map?.dispose();
    u.plateMesh.material.map = texture(art(256, 102, (c) => drawPlate(c, text)));
    u.plateMesh.material.needsUpdate = true;
  }
  // Shared geometry and materials stay. Only the personal plate is unique.
  dispose(car) {
    const plate = car.userData.plateMesh;
    plate?.material.map?.dispose();
    plate?.material.dispose();
  }
  // A see-through copy of a car for replaying a best run.
  ghost(color) {
    const car = this.create(color);
    const look = new T.MeshLambertMaterial({
      color: '#bdf2ff',
      emissive: '#2a6f8f',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    car.traverse((o) => {
      if (o.isMesh) {
        o.material = look;
        o.castShadow = false;
        o.renderOrder = 3;
      }
    });
    car.children[0].visible = false;
    for (const k of ['br', 'le', 'ri', 'rev']) car.userData[k].visible = false;
    return car;
  }
  place(car, x, z, h) {
    const y = ground(x, z),
      s = Math.sin(h),
      c = Math.cos(h);
    car.position.set(x, y + 0.003, z);
    const rise = (ground(x + s * 1.32, z - c * 1.32) - ground(x - s * 1.32, z + c * 1.32)) / 2.64;
    const bank = (ground(x + c * 1.32, z + s * 1.32) - ground(x - c * 1.32, z - s * 1.32)) / 2.64;
    car.rotation.set(Math.atan(rise), -h, Math.atan(bank), 'YXZ');
  }
  update(car, p, time, dt) {
    const { tires, body, br, le, ri, rev, head, beam } = car.userData;
    this.place(car, p.x, p.z, p.h);
    if (!p.bot && p.plate && p.plate !== (car.userData.plate ?? PLATE)) this.setPlate(car, p.plate);
    beam.visible = this.env.timeOfDay === 'night' && !!p.headlights && !p.waiting;
    for (const t of tires) {
      t.rotation.order = 'YXZ';
      t.rotation.x -= (dt * p.v * (p.gear < 0 ? -1 : 1)) / 0.36;
      if (t.position.z < 0) t.rotation.y = -(p.steer || 0) * 0.31;
    }
    body.rotation.x += ((p.braking && p.v > 1 ? -0.019 : 0) - body.rotation.x) * Math.min(dt * 9, 1);
    body.rotation.z +=
      ((p.steer || 0) * Math.min(p.v / 7, 1) * 0.027 - body.rotation.z) * Math.min(dt * 7, 1);
    br.visible = !!p.braking || p.gear === 0;
    rev.visible = p.gear === -1;
    le.visible = p.sig < 0 && time % 0.82 < 0.41;
    ri.visible = p.sig > 0 && time % 0.82 < 0.41;
    head.visible = !!p.headlights;
  }
}
