import * as T from 'three';
import { roads, position, ground, HALF } from '../../shared/world.js';

// Street lamps stand every 58 m on both sides of each road (see roads.js).
// Their arms reach 2.2 m back over the road from a post 0.82 m past the curb.
export function lampHeads() {
  const heads = [];
  for (const road of roads)
    for (const approach of [road.forward, road.back])
      for (let s = 38; s < road.len - 12; s += 58) heads.push(position(approach, s, HALF + 0.82 - 2.2));
  return heads;
}
// A soft round falloff used for lamp pools and headlight beams.
export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
// Lit lamp heads and the warm pools they throw on the street. Two draw calls
// in total. They show only at night.
export function buildNight(env, texture = glowTexture()) {
  const heads = lampHeads();
  const pools = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: texture,
      color: '#ffb866',
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    heads.length
  );
  const bulbs = new T.InstancedMesh(
    new T.SphereGeometry(0.3, 10, 6),
    new T.MeshBasicMaterial({ color: '#fff0c2' }),
    heads.length
  );
  const o = new T.Object3D();
  heads.forEach((p, i) => {
    const y = ground(p.x, p.z);
    o.position.set(p.x, y + 0.07, p.z);
    o.rotation.set(-Math.PI / 2, 0, 0);
    o.scale.set(15, 15, 1);
    o.updateMatrix();
    pools.setMatrixAt(i, o.matrix);
    o.position.set(p.x, y + 7.42, p.z);
    o.rotation.set(0, -p.h, 0);
    o.scale.set(1.25, 0.32, 0.6);
    o.updateMatrix();
    bulbs.setMatrixAt(i, o.matrix);
  });
  pools.renderOrder = 2;
  pools.frustumCulled = bulbs.frustumCulled = false;
  const group = new T.Group();
  group.add(pools, bulbs);
  group.visible = false;
  env.scene.add(group);
  return group;
}
