import * as T from 'three';
import { wipers } from './rain.js';
import { Builder, art, texture, TAU } from './geometry.js';
import { MPH, PRESETS, ground, clamp } from '../../shared/world.js';

function cluster(c, w, h) {
  c.fillStyle = '#0a1420';
  c.fillRect(0, 0, w, h);
  c.lineCap = 'round';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const x of [130, 510]) {
    for (let i = 0; i <= 48; i++) {
      const a = 2.5 + (i / 48) * 4.43;
      const point = (r) => [x + Math.cos(a) * r, 134 + Math.sin(a) * r];
      c.beginPath();
      c.moveTo(...point(111));
      c.lineTo(...point(i % 6 ? 103 : 95));
      c.strokeStyle = i >= 42 ? '#ff7257' : i % 6 ? '#7395a6' : '#f8f8f9';
      c.lineWidth = i % 6 ? 2 : 4;
      c.stroke();
      if (i % 6 === 0) {
        c.font = 'bold 18px Arial';
        c.fillStyle = '#bfd0e2';
        c.fillText(x === 130 ? i / 6 : (i / 6) * 10, ...point(76));
      }
    }
    c.fillStyle = '#fbfbfb';
    c.font = 'bold 15px Arial';
    c.fillText(x === 130 ? '× 1000' : 'MPH', x, 174);
    c.beginPath();
    c.arc(x, 134, 11, 0, TAU);
    c.fillStyle = '#697d92';
    c.fill();
  }
  c.fillStyle = '#263548';
  c.fillRect(263, 55, 114, 123);
  c.fillStyle = '#f6d12f';
  c.font = 'bold 37px Arial';
  c.fillText('D', 320, 92);
  c.fillStyle = 'white';
  c.font = 'bold 20px Arial';
  c.fillText('SUNLINE', 320, 141);
}
function dialNeedle(b, x, y, f) {
  b.tri([x - 0.002, y - 0.002, 0], [x + 0.002, y + 0.002, 0], [x + f * 0.042, y + 0.006, 0], '#ff633e');
}
export class Cabin {
  constructor() {
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(69, 1, 0.03, 12);
    this.solid = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true });
    this.wheel = new T.Group();
    this.build();
    this.wipe = wipers(this.scene, new T.MeshBasicMaterial({ color: 0x161c25 }));
    this.mirrorCamera = new T.PerspectiveCamera(23, 3.9, 0.19, 165);
    this.target = new T.WebGLRenderTarget(448, 116, { depthBuffer: true, stencilBuffer: false });
    this.target.texture.colorSpace = T.SRGBColorSpace;
    this.target.texture.repeat.x = -1;
    this.target.texture.offset.x = 1;
    const frame = new T.Group();
    const glass = new T.Mesh(
      new T.PlaneGeometry(0.373, 0.095),
      new T.MeshBasicMaterial({ map: this.target.texture })
    );
    const b = new Builder();
    b.box(0, 0, -0.011, 0.393, 0.113, 0.018, '#121924');
    b.box(0, 0.137, -0.022, 0.021, 0.19, 0.014, '#192333');
    b.box(0, -0.057, -0.011, 0.051, 0.009, 0.018, '#283243');
    frame.add(b.mesh(this.solid, false), glass);
    this.frame = frame;
    this.scene.add(frame);
    this.lastMirror = -1;
  }
  build() {
    const b = new Builder(),
      ink = '#121924',
      soft = '#263240',
      edge = '#465162';
    // Geometry in eye space. The painted hood is visible through the windshield.
    const hoodB = new Builder();
    hoodB.quad(
      [-0.68, -0.352, -0.78],
      [1.31, -0.352, -0.78],
      [1.247, -0.473, -2.223],
      [-0.533, -0.473, -2.223],
      '#ffffff'
    );
    for (const k of [-1, 1]) {
      const x = 0.332 + k * 0.813;
      hoodB.quad(
        [x - k * 0.152, -0.343, -0.89],
        [x, -0.315, -0.91],
        [x, -0.441, -2.198],
        [x - k * 0.09, -0.465, -2.223],
        '#fff5ea'
      );
      hoodB.quad(
        [x, -0.315, -0.91],
        [x + k * 0.195, -0.382, -1.17],
        [x + k * 0.109, -0.462, -2.12],
        [x, -0.441, -2.198],
        '#e5d2b3'
      );
    }
    this.hood = hoodB.mesh(new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }), false);
    this.scene.add(this.hood);
    const profile = [
      [-0.925, -0.38],
      [-0.742, -0.305],
      [-0.559, -0.259],
      [-0.471, -0.237],
      [-0.432, -0.249],
      [-0.416, -0.275],
      [-0.396, -0.305],
      [-0.326, -0.458],
    ];
    for (let i = 0; i < profile.length - 1; i++) {
      const [z, y] = profile[i],
        [f, h] = profile[i + 1];
      b.quad(
        [-1.34, y, z],
        [1.54, y, z],
        [1.54, h, f],
        [-1.34, h, f],
        [ink, '#303a47', '#384452', ink, '#535c69', soft, ink][i]
      );
    }
    for (let i = 0; i < 4; i++) {
      b.box(0.361, -0.239 + i * 0.002, -0.474 - i * 0.002, 0.238, 0.004, 0.004, '#0b131d');
    }
    for (const k of [-1, 1]) {
      const x = k < 0 ? -0.546 : 1.17;
      b.rod([x, -0.397, -0.793], [x * 1.29, 0.41, -0.24], 0.069, '#253141', 8, 0.086);
      b.rod(
        [x + 0.039 * k, -0.397, -0.767],
        [x * 1.29 + 0.06 * k, 0.41, -0.24],
        0.067,
        '#151e29',
        8,
        0.072
      );
      b.box(x * 0.82, -0.285, -0.57, 0.107, 0.041, 0.147, ink);
    }
    b.box(0, -0.272, -0.519, 0.419, 0.194, 0.149, ink);
    b.box(0, -0.184, -0.527, 0.417, 0.036, 0.198, '#273141');
    b.box(0, -0.17, -0.545, 0.367, 0.014, 0.182, soft);
    b.box(0, -0.184, -0.436, 0.412, 0.016, 0.021, '#0b1420');
    this.scene.add(b.mesh(this.solid, false));
    this.clusterMap = texture(art(640, 256, cluster));
    const display = new T.Mesh(
      new T.PlaneGeometry(0.366, 0.146),
      new T.MeshBasicMaterial({ map: this.clusterMap })
    );
    display.position.set(0, -0.258, -0.442);
    this.scene.add(display);
    this.needle = [];
    for (const k of [-1, 1]) {
      const n = new Builder();
      dialNeedle(n, 0, 0, -1);
      const m = n.mesh(this.solid, false);
      m.position.set(0.1077 * k, -0.259, -0.437);
      this.scene.add(m);
      this.needle.push(m);
    }
    const w = this.wheel;
    const rim = new T.Mesh(
      new T.TorusGeometry(0.147, 0.017, 10, 58),
      new T.MeshPhongMaterial({ color: 0x252d39, shininess: 12 })
    );
    const stripe = new T.Mesh(
      new T.TorusGeometry(0.147, 0.0176, 12, 5, 0.081),
      new T.MeshBasicMaterial({ color: 0xf3c132 })
    );
    stripe.rotation.z = Math.PI / 2 - 0.04;
    const spokes = new Builder();
    for (let i = 0; i < 3; i++) {
      const a = i === 2 ? -Math.PI / 2 : i * Math.PI;
      spokes.rod(
        [0.067 * Math.cos(a), 0, 0],
        [0.144 * Math.cos(a), 0.144 * Math.sin(a) - 0.014, 0],
        0.022,
        ink,
        7,
        0.014
      );
    }
    spokes.rod([0, 0, -0.021], [0, 0, 0.01], 0.07, '#131a23', 14, 0.067, true);
    spokes.rod([0, 0, 0.011], [0, 0, 0.019], 0.052, '#293446', 16, 0.05, true);
    spokes.rod([-0.022, 0.014, 0.021], [0.022, 0.014, 0.021], 0.003, '#cad7e2', 4);
    w.add(rim, stripe, spokes.mesh(this.solid, false));
    w.position.set(0, -0.247, -0.338);
    w.rotation.x = -0.247;
    this.scene.add(w, new T.HemisphereLight('#ebf2fc', '#66717f', 2.59));
    const sun = new T.DirectionalLight('#ffeed2', 1.48);
    sun.position.set(-2, 4, -2);
    this.scene.add(sun);
  }
  render(renderer, scene, view, aspect, t, split) {
    const { p } = view;
    this.cam.aspect = aspect;
    this.cam.fov = aspect < 0.88 ? 76 : 69;
    this.cam.updateProjectionMatrix();
    this.wipe(p.rain && p.headlights, t);
    this.hood.material.color.set(PRESETS[p.color]).multiplyScalar(p.rain ? 0.61 : 1);
    this.wheel.rotation.z = -(p.steer || 0) * 1.3 - (p.cross?.turn || 0) * 0.64;
    this.needle[0].rotation.z = 0.724 - p.v * 0.113;
    this.needle[1].rotation.z = 0.724 - p.v * MPH * 0.055;
    const sy = Math.tan((this.cam.fov * Math.PI) / 360),
      sx = sy * aspect;
    this.frame.position.set(0.62 * sx, 0.54 * sy, -1);
    this.frame.scale.setScalar(clamp(aspect * 0.87, 0.58, 1.62));
    this.frame.visible = aspect > 0.84;
    if (this.frame.visible && (split || Math.abs(t - this.lastMirror) > 0.067)) {
      const cam = this.mirrorCamera;
      const s = Math.sin(p.h),
        c = Math.cos(p.h);
      cam.position.set(p.x - 2.05 * s, ground(p.x, p.z) + 1.43, p.z + 2.05 * c);
      cam.rotation.set(-0.061, -p.h + Math.PI, 0, 'YXZ');
      renderer.setRenderTarget(this.target);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      this.lastMirror = t;
    }
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
  }
}
