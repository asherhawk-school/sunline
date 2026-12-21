import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  nodes,
  roads,
  edges,
  START,
  ENTRY,
  HALF,
  NOSE,
  position,
  ground,
  nearestRoad,
  makeTurn,
  alongTurn,
  dist,
  findPath,
  wrap,
} from '../shared/world.js';
import { buildTown } from '../src/scene/town.js';
import { buildCoast } from '../src/scene/coast.js';

test('all streets are connected, bidirectional and meet at modeled junctions', () => {
  for (const road of roads) {
    const path = findPath(START, road.id);
    assert.ok(path?.length);
    for (let i = 1; i < path.length; i++) {
      const a = edges[path[i - 1]],
        b = edges[path[i]];
      assert.equal(a.to.key, b.from.key);
      assert.notEqual(a.from.key, b.to.key);
    }
    assert.equal(road.forward.from.id, road.back.to.id);
    assert.equal(road.forward.to.id, road.back.from.id);
    if (!road.horizontal) continue;
    for (const b of roads) {
      if (b.horizontal) continue;
      if (b.a.x > road.a.x && b.a.x < road.b.x && road.a.z > b.a.z && road.a.z < b.b.z)
        assert.fail('Unmodeled crossing between ' + b.name + ' and ' + road.name);
    }
  }
});
test('every allowed turn has a continuous tangent path from its lane to the exit', () => {
  for (const n of nodes) assert.ok(n.links.filter(Boolean).length >= 2);
  for (const e of edges)
    for (const out of e.to.links) {
      if (!out || out.to === e.from) continue;
      const path = makeTurn(e, out),
        start = alongTurn(path, 0),
        end = alongTurn(path, path.len);
      assert.ok(dist(start, position(e, e.len - ENTRY)) < 0.0001);
      assert.ok(dist(end, position(out, ENTRY)) < 0.0001);
      let prev = start;
      for (let i = 1; i <= 100; i++) {
        const next = alongTurn(path, (path.len * i) / 100);
        assert.ok(dist(prev, next) < 0.27);
        assert.ok(Math.abs(wrap(next.h - prev.h)) < 0.06);
        assert.ok(nearestRoad(next.x, next.z).d < HALF - 1.1);
        for (const side of [-1.05, 1.05])
          for (const front of [-NOSE, 0, NOSE]) {
            const x = next.x + side * Math.cos(next.h) + front * Math.sin(next.h);
            const z = next.z + side * Math.sin(next.h) - front * Math.cos(next.h);
            assert.ok(nearestRoad(x, z).d < HALF, 'body clears the inside curb');
          }
        prev = next;
      }
    }
});

// Build the same meshes as the browser without a WebGL context. A low box
// follows the roadway every four metres, with clearance for grade changes.
test('no static scenery intrudes into the road at car height', () => {
  const obstacles = new Set(),
    segments = roads.map((r) => {
      const count = Math.ceil(r.len / 4),
        boxes = [],
        total = new T.Box3();
      for (let i = 0; i < count; i++) {
        const p = position(r.forward, ((i + 0.5) * r.len) / count, 0);
        const center = new T.Vector3(p.x, ground(p.x, p.z) + 1.53, p.z);
        const size = new T.Vector3(r.horizontal ? 4.04 : 10.8, 2.25, r.horizontal ? 10.8 : 4.04);
        const b = new T.Box3().setFromCenterAndSize(center, size);
        boxes.push(b);
        total.union(b);
      }
      return { r, boxes, total };
    });
  const tri = new T.Triangle(),
    bounds = new T.Box3();
  function check(p, index, who) {
    const region = new T.Box3().setFromArray(p);
    const streets = segments.filter((s) => s.total.intersectsBox(region));
    if (!streets.length) return;
    for (let i = 0; i < index.length; i += 3) {
      tri.a.fromArray(p, index[i] * 3);
      tri.b.fromArray(p, index[i + 1] * 3);
      tri.c.fromArray(p, index[i + 2] * 3);
      bounds.setFromPoints([tri.a, tri.b, tri.c]);
      for (const s of streets) {
        if (!bounds.intersectsBox(s.total)) continue;
        if (s.boxes.some((b) => b.intersectsBox(bounds) && b.intersectsTriangle(tri))) {
          obstacles.add(who + ' near ' + s.r.a.key + '–' + s.r.b.key);
        }
      }
    }
  }
  const atlas = { regions: { get: () => [0, 0, 1, 1] }, blank: [0, 0, 1, 1] };
  const env = {
    atlas,
    animate: [],
    plain: new T.MeshBasicMaterial(),
    model() {},
    put(type, x, y, z) {
      if (nearestRoad(x, z).d < 5.66) obstacles.add(type + ' ' + Math.round(x) + ',' + Math.round(z));
    },
    add(b) {
      check(b.p, b.index, 'scenery');
    },
    scene: {
      add(mesh) {
        if (mesh.isMesh && mesh.material.isMeshLambertMaterial)
          check(mesh.geometry.getAttribute('position').array, mesh.geometry.index.array, 'mountain');
      },
    },
  };
  buildTown(env);
  buildCoast(env);
  assert.deepEqual([...obstacles], []);
});
