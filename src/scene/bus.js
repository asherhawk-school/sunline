import * as T from 'three';
import { Builder } from './geometry.js';
import { BUS_POS } from '../../shared/world.js';

// Parked at the marked pullout. Both the arm and the flashers are driven by
// the simulation clock, so drivers in the same room see the same controls.
export function schoolBus(env) {
  const body = new Builder(env.atlas),
    paint = '#ffb622',
    night = '#182531',
    steel = '#a8b0ae';
  const root = new T.Group();
  root.position.set(BUS_POS.x, 0.02, BUS_POS.z);
  body.box(0, 1.47, 0.396, 2.28, 2.24, 7.92, paint, true);
  body.box(0, 2.67, 0.296, 2.26, 0.27, 7.87, '#ffeecc', true);
  body.box(0, 1.03, -3.84, 2.17, 1.13, 1.12, paint, true);
  body.box(0, 2.24, -3.594, 2.09, 0.747, 0.032, '#32485b');
  body.box(0, 1.06, -4.433, 1.342, 0.695, 0.057, night);
  for (let i = 0; i < 5; i++) body.box(0, 0.86 + i * 0.119, -4.469, 1.21, 0.044, 0.032, steel);
  for (const z of [-4.43, 4.4]) body.box(0, 0.411, z, 2.375, 0.315, 0.17, night, true);
  for (const k of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const z = -3.005 + j * 0.94;
      body.box(1.147 * k, 2.093, z, 0.026, 0.78, 0.864, night);
      body.box(1.168 * k, 2.085, z, 0.019, 0.673, 0.769, '#436179');
      body.box(1.178 * k, 2.159, z, 0.022, 0.046, 0.769, steel);
    }
    for (const y of [0.826, 1.187, 1.566]) body.box(1.152 * k, y, 0.409, 0.046, 0.077, 7.857, night);
    for (const z of [-2.88, 2.798]) {
      body.rod([0.943 * k, 0.433, z], [1.217 * k, 0.433, z], 0.462, night, 18, 0.462, true);
      body.rod([1.21 * k, 0.433, z], [1.231 * k, 0.433, z], 0.244, steel, 14, 0.244, true);
    }
    body.box(0.848 * k, 0.931, 4.392, 0.25, 0.271, 0.046, '#89262d');
    body.box(0.856 * k, 1.284, -4.399, 0.363, 0.207, 0.075, '#fff1c9');
    body.box(0.632 * k, 2.056, 4.373, 0.79, 0.687, 0.062, '#2e4c67');
    body.rod([1.12 * k, 2.27, -3.33], [1.36 * k, 2.08, -3.67], 0.04, night);
    body.box(1.345 * k, 1.933, -3.72, 0.194, 0.373, 0.147, night);
  }
  body.panel(0, 2.64, 4.375, 1.26, 0.25, '#fff', 'bus');
  body.panel(0, 2.658, -3.663, -1.25, 0.25, '#fff', 'bus');
  body.box(0, 1.5, 4.398, 0.058, 1.94, 0.052, night);
  for (const y of [0.592, 1.63, 2.41]) body.box(0, y, 4.399, 2.186, 0.052, 0.061, night);
  root.add(body.mesh(env.mat));
  const lights = [];
  for (const x of [-1, 1])
    for (const [kind, offset, color] of [
      ['red', 0.999, 0xff271f],
      ['amber', 0.758, 0xffcc00],
    ]) {
      const bulb = new T.MeshBasicMaterial({ color });
      for (const z of [-3.679, 4.432]) {
        const m = new T.Mesh(new T.SphereGeometry(0.102, 10, 8), bulb);
        m.position.set(x * offset, 2.66, z);
        root.add(m);
        lights.push({ kind, x, bulb });
      }
    }
  const arm = new Builder(env.atlas);
  arm.box(-0.24, 0, 0, 0.458, 0.125, 0.077, night);
  arm.panel(-0.654, 0, 0.051, 0.897, 0.897, '#fff', 'stop');
  arm.panel(-0.654, 0, -0.051, -0.897, 0.897, '#fff', 'stop');
  const sign = arm.mesh(env.mat);
  sign.position.set(-1.231, 1.868, -2.127);
  root.add(sign);
  env.scene.add(root);
  return (data) => {
    if (!data) return;
    const flash = Math.floor(data.t * 2.28) % 2 === 0 ? 1 : -1;
    for (const lamp of lights) {
      const active = data.stage === lamp.kind && lamp.x === flash;
      lamp.bulb.color.setHex(
        lamp.kind === 'red' ? (active ? 0xff342a : 0x761c24) : active ? 0xffdf2c : 0x805811
      );
    }
    sign.rotation.y = data.stage === 'red' ? 0 : Math.PI / 2;
  };
}
