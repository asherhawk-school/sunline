import test from 'node:test';
import assert from 'node:assert/strict';
import { pickStops, newErrand, errandStep, STOPS } from '../src/errands.js';
import { Simulation } from '../shared/simulation.js';
import { landmarks, landmarkPin, rng, dist, START } from '../shared/world.js';
import { drive } from './driver.js';
import { edge, edges, ENTRY, position } from '../shared/world.js';

test('errand stops are distinct landmarks away from the car', () => {
  for (let seed = 1; seed < 40; seed++) {
    const from = { x: START.from.x, z: START.from.z };
    const stops = pickStops(from, rng(seed));
    assert.equal(stops.length, STOPS);
    assert.equal(new Set(stops).size, STOPS);
    for (const i of stops) assert.ok(dist(landmarks[i], from) > 160);
  }
});

test('an errand resends directions, waits out corrections and spots a cancelled route', () => {
  const p = { x: 0, z: 0, errors: 0, course: -1, destination: null, edge: 0, s: 0 };
  const run = newErrand(p, 0, rng(3));
  assert.equal(errandStep(run, p, 0).type, 'route');
  assert.equal(errandStep(run, p, 0.5), null);
  assert.equal(errandStep(run, p, 1.3).type, 'route', 'directions are resent if they did not arrive');
  p.retry = { reason: 'x' };
  assert.equal(errandStep(run, p, 30), null, 'a correction pauses the timeout');
  p.retry = null;
  assert.equal(errandStep(run, p, 30.1).type, 'route');
  assert.equal(errandStep(run, p, 40).type, 'abort', 'an unreachable stop gives up');

  const again = newErrand(p, 0, rng(3));
  p.destination = { road: again.pin.road, edge: 5, s: 60 };
  assert.equal(errandStep(again, p, 0.1), null);
  assert.equal(again.phase, 'driving');
  p.destination = null;
  p.edge = 9;
  assert.equal(errandStep(again, p, 5).type, 'abort', 'ending the route ends the errand');
});

test('a full errand run completes in the simulation with normal controls', () => {
  const s = new Simulation({ traffic: 6 }),
    p = s.add('p1');
  s.walkers = [];
  s.action(p.id, 'belt');
  const run = newErrand(p, s.time, rng(11));
  const names = run.stops.map((i) => landmarks[i].name);
  const arrived = [];
  let done = null;
  for (let i = 0; i < 60 * 1200 && !done; i++) {
    const ev = errandStep(run, p, s.time);
    if (ev?.type === 'route') s.action(p.id, 'destination', ev.pin);
    if (ev?.type === 'arrived') arrived.push(ev.name);
    if (ev?.type === 'abort') assert.fail(ev.reason);
    if (ev?.type === 'done') {
      arrived.push(ev.name);
      done = ev;
      break;
    }
    if (p.retry) {
      s.action(p.id, 'retry');
      s.input(p.id, {});
      s.step();
      continue;
    }
    // Between stops, wait for the next directions before reaching a junction.
    drive(s, p, { park: false, hold: !p.route.length });
  }
  assert.ok(done, 'the run finished');
  assert.deepEqual(arrived, names);
  assert.ok(done.seconds > 30);
  assert.equal(done.corrections, p.errors);
  assert.equal(p.destination, null);
  assert.ok(landmarkPin(run.stops.at(-1)));
});

test('directions that arrive right before a junction do not make the first signal late', () => {
  for (const [remaining, late] of [
    [16, false],
    [120, true],
  ]) {
    const s = new Simulation({ traffic: 0, sirens: false }),
      p = s.add('p1'),
      e = edge(50, 51);
    s.action(p.id, 'belt');
    const at = (left) => {
      Object.assign(p, { edge: e.id, s: e.len - ENTRY - left });
      Object.assign(p, position(e, p.s));
    };
    at(remaining);
    s.action(p.id, 'destination', { road: edges[e.to.links.find((o) => o && o.d !== e.d && o.to !== e.from).id].road.id, s: 60 });
    assert.ok(p.route.length, 'route set');
    at(16);
    s.action(p.id, 'right');
    assert.equal(p.turnLate, late, remaining + ' m of notice');
  }
});
