import * as T from 'three';
import { Builder } from './geometry.js';
import { makeArt } from './art.js';
import { buildRoads } from './roads.js';
import { buildTown } from './town.js';
import { buildCoast } from './coast.js';
import { schoolBus } from './bus.js';
import { ambulance } from './ambulance.js';
import { Cars } from './car.js';
import { Weather } from './rain.js';
import { Cabin } from './cabin.js';
import { buildNight, glowTexture } from './night.js';
import { ground, BUS_POS, dist, clamp, wrap, rng, position, edges } from '../../shared/world.js';
import { isFinal, parkingAt } from '../../shared/simulation.js';

const cameraMax = 1500;
export class WorldView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const r = this.renderer;
    r.setClearColor(0xafe0fa);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    this.scene = new T.Scene();
    this.atlas = makeArt();
    this.animate = [];
    this.scene.fog = new T.FogExp2('#c0dff4', 0.00475);
    this.mat = new T.MeshLambertMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      map: this.atlas.map,
      alphaTest: 0.43,
    });
    this.plain = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
    this.meshes = [];
    this.models = new Map();
    this.vehicles = new Map();
    this.peds = [];
    this.sun = new T.DirectionalLight('#ffe6bc', 2.21);
    const sun = this.sun;
    sun.position.set(52, 71, 45);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 5, far: 215 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.00024;
    sun.shadow.normalBias = 0.024;
    sun.shadow.radius = 2.2;
    this.hemi = new T.HemisphereLight('#fffdf8', '#a6bee9', 2.34);
    this.scene.add(sun, sun.target, this.hemi);
    this.glow = glowTexture();
    this.timeOfDay = 'day';
    this.cars = new Cars(this);
    this.views = [];
    buildRoads(this);
    buildTown(this);
    buildCoast(this);
    this.updateBus = schoolBus(this);
    this.updateAmbulance = ambulance(this);
    this.lamps = buildNight(this, this.glow);
    this.weather = new Weather(this);
    this.initModels();
    this.people();
    this.frame = 0;
    this.lastShadow = -1;
    this.quality = 'high';
    const b = new Builder();
    for (const x of [-1.11, 1.11]) b.flat(x, 0.054, 0, 0.127, 13.92, '#60efbd');
    for (const z of [-6.93, 6.93]) b.flat(0, 0.054, z, 2.22, 0.16, '#60efbd');
    this.park = b.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false);
    this.scene.add(this.park);
    this.size();
  }
  size() {
    this.w = Math.max(1, window.innerWidth);
    this.h = Math.max(1, window.innerHeight);
    const pd = Math.min(
      window.devicePixelRatio || 1,
      this.quality === 'low' ? 1 : 1.55,
      Math.sqrt(((this.quality === 'low' ? 1.15 : 2.8) * 1e6) / this.w / this.h)
    );
    this.renderer.setPixelRatio(pd);
    this.renderer.setSize(this.w, this.h, false);
    this.lastShadow = -1;
    this.lastPoints = null;
  }
  add(b, mat = null, shadow = true, distance = 398) {
    if (!b.p.length) return;
    const m = b.mesh(mat || this.mat, shadow);
    m.receiveShadow = true;
    const s = m.geometry.boundingSphere;
    this.meshes.push({ m, x: s.center.x, z: s.center.z, r: s.radius + distance });
    this.scene.add(m);
  }
  model(name, b, distance) {
    this.models.set(name, { builder: b, distance, items: [] });
  }
  put(name, x, y, z, h = 0, scale = 1) {
    const o = new T.Object3D();
    o.position.set(x, y, z);
    o.rotation.y = h;
    o.scale.setScalar(scale);
    o.updateMatrix();
    this.models.get(name).items.push({ x, z, m: o.matrix });
  }
  initModels() {
    for (const t of this.models.values()) {
      const m = new T.InstancedMesh(t.builder.geometry(), this.mat, t.items.length);
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.scene.add(m);
      t.mesh = m;
      t.builder = null;
    }
  }
  people() {
    const r = rng(661);
    const colors = ['#da5b45', '#02978b', '#faba31', '#3f619e', '#f4f2d4', '#dc7751'];
    const skin = ['#c6885d', '#f6bf8f', '#935835', '#e2a578'];
    for (let i = 0; i < 65; i++) {
      const g = new T.Group(),
        b = new Builder(),
        arms = [],
        legs = [];
      const s = skin[i % 4],
        top = colors[i % 6],
        shirt = i % 3 ? '#344059' : '#344d75';
      b.cylinder(0, 1.089, 0, 0.195, 0.592, top, 7, 0.237);
      b.ball(0, 1.529, -0.021, 0.159, 0.212, 0.173, s, 8, 5);
      b.ball(0, 1.662, 0.019, 0.178, 0.128, 0.177, i % 3 ? '#492e2d' : '#362e31', 7, 4);
      b.cylinder(0, 1.38, 0, 0.078, 0.14, s);
      if (i % 5 === 1) b.box(0, 1.71, -0.126, 0.327, 0.063, 0.338, top);
      g.add(b.mesh(this.plain));
      for (const k of [-1, 1]) {
        const a = new Builder(),
          l = new Builder();
        a.cylinder(0, -0.148, 0, 0.077, 0.297, top, 6, 0.097);
        a.cylinder(0, -0.435, 0, 0.057, 0.301, s);
        l.cylinder(0, -0.357, 0, 0.074, 0.747, shirt, 6, 0.09);
        l.box(0, -0.735, -0.032, 0.153, 0.107, 0.225, '#f3eee1', true);
        const am = a.mesh(this.plain),
          lm = l.mesh(this.plain);
        arms.push(am);
        legs.push(lm);
        am.position.set(k * 0.226, 1.321, 0);
        lm.position.set(k * 0.094, 0.806, 0);
        g.add(am, lm);
      }
      const e = edges[Math.floor(r() * edges.length)];
      this.peds.push({ g, arms, legs, e, f: r(), speed: 0.8 + r() * 0.67 });
      this.scene.add(g);
    }
  }
  cull(views, aspect) {
    const low = this.quality === 'low';
    const points = views
      .filter((v) => v.p)
      .map((v) => ({
        x: v.p.x,
        z: v.p.z,
        h: v.p.h + v.look,
        mirror: v.camera === 1 || v.look !== 0,
      }));
    if (
      this.lastPoints &&
      this.lastPoints.length === points.length &&
      this.lastLow === low &&
      points.every((p, i) => {
        const a = this.lastPoints[i];
        return dist(a, p) < 4.5 && a.mirror === p.mirror && Math.abs(wrap(a.h - p.h)) < 0.13;
      })
    )
      return;
    // Test both players together. Their views share the same instance buffers.
    for (const { m, x, z, r } of this.meshes)
      m.visible = points.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < r * r * (low ? 0.66 : 1));
    const halfAngle = Math.atan(0.72 * aspect) + 0.28;
    const cut = Math.cos(halfAngle);
    for (const p of points) {
      p.fx = Math.sin(p.h);
      p.fz = -Math.cos(p.h);
    }
    for (const t of this.models.values()) {
      let n = 0;
      const range = t.distance * (low ? 0.73 : 1);
      for (const obj of t.items) {
        for (const p of points) {
          const x = obj.x - p.x,
            z = obj.z - p.z,
            d2 = x * x + z * z;
          if (d2 > range * range) continue;
          // Near objects behind the viewer can still cast shadows on the road.
          const dot = p.fx * x + p.fz * z;
          if (d2 > 58 * 58 && dot + 12 < cut * Math.sqrt(d2) && !(p.mirror && d2 < 165 * 165)) continue;
          t.mesh.setMatrixAt(n++, obj.m);
          break;
        }
      }
      t.mesh.count = n;
      t.mesh.visible = n > 0;
      t.mesh.instanceMatrix.needsUpdate = true;
    }
    this.lastLow = low;
    this.lastPoints = points;
  }
  update(state, dt) {
    for (const tick of this.animate) tick(state.time);
    this.updateBus(state.bus);
    this.updateAmbulance(state.siren, state.time);
    const seen = new Set();
    for (const p of [...state.players, ...state.bots]) {
      let c = this.vehicles.get(p.id);
      if (!c || c.userData.color !== p.color) {
        if (c) {
          this.scene.remove(c);
          this.cars.dispose(c);
        }
        c = this.cars.create(p.color, p.bot ? 1 + (Number(p.id.slice(1)) % 2) : 0);
        this.vehicles.set(p.id, c);
      }
      c.userData.p = p;
      seen.add(p.id);
      this.cars.update(c, p, state.time, dt);
    }
    for (const [id, c] of this.vehicles)
      if (!seen.has(id)) {
        this.scene.remove(c);
        this.cars.dispose(c);
        this.vehicles.delete(id);
      }
    // The best-run ghost is drawn from data the game sets each frame.
    const g = this.ghost;
    if (g && this.ghostCar?.userData.color !== g.color) {
      if (this.ghostCar) this.scene.remove(this.ghostCar);
      this.ghostCar = this.cars.ghost(g.color);
    }
    if (this.ghostCar) {
      this.ghostCar.visible = !!g;
      if (g) this.cars.place(this.ghostCar, g.x, g.z, g.h);
    }
    for (let i = 0; i < this.peds.length; i++) {
      const { g, arms, legs, e, f, speed } = this.peds[i];
      let x, z, h, stride;
      if (i === 64) {
        const t = state.bus?.t || 0;
        x = BUS_POS.x + 2.84 - clamp(t - 4.65, 0, 10.3) * 1.46;
        z = BUS_POS.z - 5.79;
        h = -Math.PI / 2;
        stride = t > 4.65 && t < 14.95 ? 0.41 * Math.sin(t * 7.6) : 0;
      } else if (i < state.walkers.length) {
        ({ x, z, h } = state.walkers[i]);
        stride = state.walkers[i].progress < 0 ? 0 : Math.sin(state.time * 7.1) * 0.49;
      } else {
        const len = e.len - 27,
          t = (state.time * speed + f * len * 2) % (len * 2);
        const p = position(e, 13.5 + Math.min(t, len * 2 - t), 8.18);
        x = p.x;
        z = p.z;
        h = p.h + (t > len ? Math.PI : 0);
        stride = 0.39 * Math.sin(state.time * 6.6 * speed);
      }
      g.position.set(
        x,
        ground(x, z) +
          (i === 64
            ? Math.abs(x - BUS_POS.x + 5.04) > 6
              ? 0.156
              : 0.043
            : i >= state.walkers.length || state.walkers[i].progress < 0
              ? 0.151
              : 0.043) +
          Math.abs(stride) * 0.07,
        z
      );
      g.rotation.y = -h;
      arms[0].rotation.x = legs[1].rotation.x = stride;
      arms[1].rotation.x = legs[0].rotation.x = -stride;
    }
  }
  // Where a car was last drawn in view `i`, in canvas pixels.
  locate(p, i) {
    const { width, height } = this.canvas,
      y = ground(p.x, p.z) + 0.75;
    const at = (side) => {
      const v = new T.Vector3(p.x + side * Math.cos(p.h), y, p.z + side * Math.sin(p.h));
      v.project(this.views[i].cam);
      return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
    };
    const [x, cy] = at(0);
    return { x, y: cy, width: Math.abs(at(1)[0] - at(-1)[0]) };
  }
  render(state, views, dt) {
    this.frame++;
    this.weather.apply(!!state.rain, state.time, this.timeOfDay);
    this.update(state, dt);
    const r = this.renderer;
    r.setScissorTest(true);
    const vertical = this.w > this.h * 1.07,
      split = views.length === 2;
    const sceneAspect = (this.w / this.h) * (split ? (vertical ? 0.5 : 2) : 1);
    this.cull(views, sceneAspect);
    const nearby = split && dist(views[0].p, views[1].p) < 49;
    for (let i = 0; i < views.length; i++) {
      const view = views[i],
        p = view.p;
      if (!p) continue;
      if (state.rain || this.timeOfDay !== 'day') this.weather.beams(p);
      const width = split && vertical ? this.w / 2 : this.w,
        height = split && !vertical ? this.h / 2 : this.h;
      const x = vertical ? i * width : 0,
        y = vertical ? 0 : this.h - (i + 1) * height;
      const aspect = width / height;
      if (!this.views[i])
        this.views[i] = { cam: new T.PerspectiveCamera(54, aspect, 0.08, cameraMax + 350), rot: p.h };
      const v = this.views[i],
        cam = v.cam;

      for (const [id, c] of this.vehicles) {
        const other = c.userData.p;
        c.visible =
          id === p.id
            ? view.camera !== 1 && !view.look && !p.waiting
            : !other.away &&
              !other.retry &&
              !other.completed &&
              !other.waiting &&
              dist(p, other) < 217 &&
              dist(p, other) > 2.15;
      }
      for (const ped of this.peds)
        ped.g.visible =
          (ped.g.position.x - p.x) ** 2 + (ped.g.position.z - p.z) ** 2 <
          (this.quality === 'low' ? 72 : 113) ** 2;
      // Hide the ghost when it overlaps the car the camera follows.
      if (this.ghostCar && this.ghost) this.ghostCar.visible = dist(p, this.ghost) > 3.2;
      this.park.visible = p.course >= 0 && isFinal(p);
      if (this.park.visible) {
        const a = position(edges[p.edge], parkingAt(edges[p.edge]), 4.38);
        this.park.position.set(a.x, ground(a.x, a.z), a.z);
        this.park.rotation.y = -a.h;
      }
      const look = view.look || 0;
      const target = p.h + look;
      if (v.mode !== view.camera || dist(p, v.last || p) > 18 || look !== v.look) v.rot = target;
      v.rot += wrap(target - v.rot) * (1 - Math.exp(-dt * (view.camera === 1 ? 28 : 9)));
      v.last = { x: p.x, z: p.z };
      v.mode = view.camera;
      v.look = look;
      const h = v.rot,
        c = Math.cos(h),
        s = Math.sin(h);
      const elev = ground(p.x, p.z);
      const slope = Math.atan((ground(p.x + s * 6, p.z - c * 6) - elev) / 6);
      cam.aspect = aspect;
      if (view.camera === 1 || look) {
        cam.fov = look ? 84 : 69;
        cam.position.set(
          p.x - 0.369 * Math.cos(p.h) - 0.265 * Math.sin(p.h),
          elev + 1.36,
          p.z - 0.369 * Math.sin(p.h) + 0.265 * Math.cos(p.h)
        );
        cam.rotation.set(slope - 0.061, -h, 0, 'YXZ');
      } else {
        const above = view.camera === 2;
        const zoom = clamp(1 / aspect - 1, 0, 1.2);
        const d = (above ? 10.37 : 7.48) + zoom * 1.76;
        cam.fov = (above ? 58 : 54) + clamp(p.v * 0.21, 0, 4) + zoom * 9;
        cam.position.set(
          p.x - s * d,
          elev + (above ? 9.1 : 2.825) + zoom * 0.45 - slope * d,
          p.z + c * d
        );
        cam.rotation.set(slope - (above ? 0.612 : 0.168), -h, 0, 'YXZ');
      }
      cam.updateProjectionMatrix();
      if (
        (!nearby || i === 0) &&
        (this.lastShadow < 0 ||
          (split && !nearby) ||
          state.time - this.lastShadow > (this.quality === 'low' ? 0.125 : 0.059) ||
          state.time < this.lastShadow ||
          !this.shadowPoint ||
          dist(p, this.shadowPoint) > 4)
      ) {
        const x0 = nearby ? (p.x + views[1].p.x) * 0.5 : p.x,
          z0 = nearby ? (p.z + views[1].p.z) * 0.5 : p.z;
        const tx = Math.round((x0 + Math.sin(p.h) * 14) * 4) / 4,
          tz = Math.round((z0 - Math.cos(p.h) * 14) * 4) / 4;
        // At golden hour the light comes low from the sun shown in the sky.
        if (this.timeOfDay === 'dusk' && !state.rain) this.sun.position.set(tx - 66, elev + 30, tz - 39);
        else if (this.timeOfDay === 'night') this.sun.position.set(tx + 34, elev + 60, tz - 70);
        else this.sun.position.set(tx - 59, elev + 74, tz + 29);
        this.sun.target.position.set(tx, elev, tz);
        this.lastShadow = state.time;
        this.shadowPoint = { x: p.x, z: p.z };
        r.shadowMap.needsUpdate = true;
      }
      r.setViewport(x, y, width, height);
      r.setScissor(x, y, width, height);
      r.clear();
      r.render(this.scene, cam);
      if (view.camera === 1 && !look) {
        v.cabin ??= new Cabin();
        v.cabin.render(r, this.scene, view, aspect, state.time, split);
      }
      view.project = (point, dy) => {
        const screen = new T.Vector3(point.x, ground(point.x, point.z) + dy, point.z).project(cam);
        return {
          x: (screen.x + 1) * 0.5 * width,
          y: (1 - screen.y) * 0.5 * height,
          visible: Math.abs(screen.z) < 1 && Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1,
        };
      };
    }
    r.setScissorTest(false);
  }
}
