import * as T from 'three';
import { Builder } from './geometry.js';

// The ambulance that visits lessons and free drives. The simulation decides
// where it is. Its light bar flashes from the shared clock.
export function ambulance(env) {
  const b = new Builder(env.atlas),
    white = '#f6f8f8',
    red = '#d92b34',
    dark = '#172431',
    glass = '#2c4a60',
    steel = '#aab4ba';
  // The rear box, cab, sloped hood and bumpers. The front faces -Z.
  b.box(0, 1.56, 0.92, 2.1, 2.1, 3.72, white, true);
  b.box(0, 2.64, 0.92, 2.02, 0.07, 3.6, '#e3e9ec');
  b.box(0, 1.27, -1.42, 1.96, 1.5, 1.0, white, true);
  b.box(0, 0.94, -2.3, 1.9, 0.84, 0.9, white, true);
  b.quad([-0.88, 1.37, -2.42], [0.88, 1.37, -2.42], [0.9, 2.02, -1.78], [-0.9, 2.02, -1.78], glass);
  b.quad([-0.97, 1.33, -2.46], [0.97, 1.33, -2.46], [0.97, 1.37, -1.9], [-0.97, 1.37, -1.9], white);
  b.box(0, 0.5, 0.1, 1.98, 0.28, 5.4, dark, true);
  for (const z of [-2.78, 2.82]) b.box(0, 0.55, z, 2.08, 0.26, 0.16, steel, true);
  b.box(0, 0.94, -2.76, 1.1, 0.34, 0.04, dark);
  for (const k of [-1, 1]) {
    b.box(k * 0.98, 1.67, -1.42, 0.03, 0.56, 0.72, glass);
    b.box(k * 1.062, 1.98, 0.35, 0.02, 0.42, 0.9, glass);
    // A broad red band runs from the cab to the rear doors.
    b.box(k * 1.063, 1.2, 0.92, 0.022, 0.32, 3.72, red);
    b.box(k * 0.99, 1.1, -1.42, 0.022, 0.32, 1.0, red);
    b.box(k * 0.71, 0.97, -2.765, 0.34, 0.24, 0.04, '#fff6d6');
    b.box(k * 0.86, 1.02, 2.79, 0.2, 0.44, 0.04, '#a51d28');
    b.box(k * 0.5, 1.62, 2.785, 0.86, 1.5, 0.03, '#e8edef');
    b.box(k * 0.5, 2.0, 2.806, 0.56, 0.42, 0.02, glass);
    b.rod([k * 1.0, 1.52, -1.86], [k * 1.24, 1.56, -1.9], 0.03, dark);
    b.box(k * 1.27, 1.58, -1.9, 0.08, 0.36, 0.2, dark, true);
    for (const z of [-1.86, 1.72]) {
      b.rod([k * 0.8, 0.4, z], [k * 1.04, 0.4, z], 0.41, '#12171f', 18, 0.41, true);
      b.rod([k * 1.03, 0.4, z], [k * 1.05, 0.4, z], 0.22, steel, 12, 0.2, true);
    }
  }
  b.box(0, 1.62, 2.8, 0.03, 1.5, 0.03, dark);
  b.box(0, 2.42, -1.02, 1.5, 0.05, 0.3, dark, true);
  // Mirrored on the hood, so it reads correctly in a driver's mirror.
  b.panel(0, 2.42, 2.79, 1.5, 0.26, '#fff', 'ambulance');
  b.panel(0, 1.1, -2.785, 1.36, 0.24, '#fff', 'ambulance');
  const root = new T.Group();
  root.add(b.mesh(env.mat));
  const shadow = new T.Mesh(env.cars.contact.geometry, env.cars.contact.material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.058;
  shadow.scale.set(1.05, 1.1, 1);
  root.add(shadow);

  const lamps = [];
  const lamp = (side, x, y, z, w) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, 0.17, 0.22), new T.MeshBasicMaterial({ color: '#7a1c24' }));
    mesh.position.set(x, y, z);
    root.add(mesh);
    lamps.push({ side, mesh });
  };
  for (const k of [-1, 1]) {
    lamp(k, k * 0.42, 2.53, -1.02, 0.6);
    lamp(-k, k * 0.86, 2.55, 2.74, 0.26);
  }
  // Red light sweeping the road. It is strongest after dark.
  const pools = [-1, 1].map((side) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: env.glow,
        color: '#ff2a2a',
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.scale.set(11, 13, 1);
    m.position.set(side * 3.4, 0.09, -1);
    m.renderOrder = 2;
    root.add(m);
    return { side, m };
  });
  root.visible = false;
  env.scene.add(root);
  return (data, time) => {
    root.visible = !!data;
    if (!data) return;
    env.cars.place(root, data.x, data.z, data.h);
    const flash = Math.floor(time * 5.2) % 2 ? 1 : -1;
    for (const { side, mesh } of lamps) mesh.material.color.set(side === flash ? '#ff3b36' : '#6b171f');
    const strength = env.timeOfDay === 'night' ? 0.75 : env.timeOfDay === 'dusk' ? 0.4 : 0.2;
    for (const { side, m } of pools) m.material.opacity = side === flash ? strength : 0;
  };
}
