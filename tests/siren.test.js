import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, STEP, rightOnRed } from '../shared/simulation.js';
import { callAmbulance, approaching, claims, reverseOf, PULLED_OVER } from '../shared/siren.js';
import { edge, edges, ENTRY, LANE, START, position, rng } from '../shared/world.js';
import { drive } from './driver.js';

const street = edge(50, 51);
function setup(e = street, remaining = 110, v = 8) {
  const s = new Simulation({ traffic: 0, sirens: false });
  s.walkers = [];
  const p = s.add('p1');
  s.action(p.id, 'belt');
  put(p, e, remaining, v);
  return { s, p };
}
function put(c, e, remaining, v = 0) {
  Object.assign(c, { edge: e.id, s: e.len - ENTRY - remaining, v, cross: null, sig: 0, release: false });
  Object.assign(c, position(e, c.s));
}
const call = (s, p, from) => (s.siren = callAmbulance(p, from, s.sirenRand, ++s.sirenSerial));
function until(s, done, limit = 40, each = () => {}) {
  for (let i = 0; i < limit / STEP && !done(); i++) {
    each(i);
    s.step();
  }
  assert.ok(done(), 'finished in time');
}

test('an ambulance starts out of the way and is announced with time to react', () => {
  for (const from of ['behind', 'ahead']) {
    const { s, p } = setup();
    const a = call(s, p, from);
    const way = approaching(a, p);
    assert.equal(way.from, from);
    assert.ok(way.d > 90 && way.d < 190, from + ' starts ' + way.d.toFixed(0) + ' m away');
    s.step();
    assert.equal(p.siren.from, from);
  }
});

test('pulling to the right edge and stopping earns credit; driving on is corrected', () => {
  for (const from of ['behind', 'ahead']) {
    const good = setup();
    call(good.s, good.p, from);
    until(good.s, () => good.p.yields === 1, 40, () => drive(good.s, good.p));
    assert.equal(good.p.errors, 0);
    assert.equal(good.p.sig, 0, 'the pull-over signal is cancelled');
    assert.ok(good.p.lat > PULLED_OVER);
    // The car drifts back to its lane once it moves off again.
    good.s.input(good.p.id, {});
    good.s.step();
    good.s.input(good.p.id, { gas: true });
    until(good.s, () => Math.abs(good.p.lat - LANE) < 0.2 || good.p.cross, 12);

    const bad = setup(street, 150, 3);
    call(bad.s, bad.p, from);
    bad.s.input(bad.p.id, { gas: 0.12 });
    until(bad.s, () => bad.p.errors > 0, 40);
    assert.equal(bad.p.history[0].reason, 'Failed to make way');
    assert.equal(bad.p.yields, 0);
  }
});

test('stopping in the lane gets advice, and only costs points in a lesson', () => {
  const { s, p } = setup(street, 110, 0);
  call(s, p, 'behind');
  s.input(p.id, { brake: true });
  until(s, () => p.message?.title === 'Pull farther right');
  assert.equal(p.errors, 0);
  assert.equal(p.yields, 0);
});

test('a right signal for a siren means pulling over, not turning', () => {
  const { s, p } = setup(street, 20, 3);
  s.action(p.id, 'right');
  assert.equal(p.turnLate, true, 'without a siren this signal is late');
  s.action(p.id, 'right');
  call(s, p, 'behind');
  s.step();
  s.action(p.id, 'right');
  assert.equal(p.pullOver, true);
  assert.equal(p.turnLate, false);
  p.light = 'red';
  p.didStop = true;
  assert.equal(rightOnRed(p), false);
});

test('a turn on the route survives being interrupted by a siren', () => {
  const { s, p } = setup(street, 70, 6);
  p.route = [street.id, street.to.links[(street.d + 1) % 4].id];
  s.action(p.id, 'right');
  assert.equal(p.turnLate, false);
  call(s, p, 'behind');
  until(s, () => p.yields === 1, 40, () => drive(s, p));
  assert.equal(p.sig, 1, 'the right turn stays signaled');
  assert.equal(p.turnLate, false);
  s.action(p.id, 'left');
  assert.equal(p.turnLate, false, 'a new signal is not late after an interruption');
});

test('an ambulance behind a guided driver follows the same route, so it cannot be dodged', () => {
  const { s, p } = setup();
  p.route = [street.id, street.to.links[(street.d + 1) % 4].id];
  const a = call(s, p, 'behind');
  assert.deepEqual([a.edge, ...a.route].slice(-2), p.route);
});

test('traffic pulls over for the siren and returns to its lane afterwards', () => {
  const { s, p } = setup(street, street.len - ENTRY * 2, 0);
  const seeded = new Simulation({ traffic: 1, sirens: false });
  const b = seeded.bots[0];
  s.bots.push(b);
  s.cars.push(b);
  put(b, street, 80, 8);
  s.chooseExit(b);
  call(s, b, 'behind');
  // Skip the approach: the ambulance has just turned onto this street.
  Object.assign(s.siren, { target: p.id, edge: street.id, s: ENTRY + 2, route: s.siren.route.slice(-2) });
  until(s, () => b.v === 0 && b.lat > PULLED_OVER);
  assert.ok(b.s < street.len - ENTRY);
  until(s, () => b.lat === LANE, 40);
});

test('everyone waits for an ambulance at a junction, except a car too close to stop', () => {
  const cross = street.to.links.find((o) => o && o.d % 2 !== street.d % 2 && o.to !== street.from);
  const incoming = reverseOf(cross);
  const { s, p } = setup(incoming, 40, 0);
  const a = callAmbulance({ edge: street.id, s: street.len - 60, v: 8, route: [] }, 'behind', rng(4), 1);
  Object.assign(a, { edge: street.id, s: street.len - ENTRY - 30, v: 15, route: [] });
  a.route = [street.to.links[(street.d + 4) % 4]?.id ?? cross.id];
  s.siren = a;
  assert.equal(claims(a, street.to, incoming), true);
  assert.equal(claims(a, street.to, street), false, 'its own street pulls over instead');
  p.didStop = true;
  s.hazards(p, null);
  assert.equal(p.block, 'siren');
  put(p, incoming, 3, 9);
  p.sirenHold = '';
  p.didStop = true;
  s.hazards(p, null);
  assert.notEqual(p.block, 'siren');
});

test('free drives get occasional ambulances only when they are switched on', () => {
  for (const sirens of [true, false]) {
    const s = new Simulation({ traffic: 4, sirens }),
      p = s.add('p1');
    s.walkers = [];
    s.action(p.id, 'belt');
    let seen = 0,
      last = 0;
    for (let i = 0; i < 60 * 240; i++) {
      drive(s, p, { park: false });
      if (s.siren && s.siren.id !== last) {
        last = s.siren.id;
        seen++;
        const shown = s.snapshot().siren;
        assert.ok(Number.isFinite(shown.x) && Number.isFinite(shown.h));
      }
      // It keeps to the middle, clear of every lane.
      if (s.siren && !s.siren.cross)
        for (const c of s.cars) if (c.bot && !c.cross && c.edge === s.siren.edge) assert.ok(c.lat >= LANE - 1e-9);
    }
    assert.ok(sirens ? seen >= 1 && seen <= 4 : seen === 0, 'saw ' + seen);
    if (sirens) assert.equal(p.yields, seen);
  }
  assert.ok(edges[START.id]);
});

test('a driver who has only just cleared a junction is not blamed for a siren right behind', () => {
  for (const [warning, fair] of [
    [1.5, true],
    [6, false],
  ]) {
    const { s, p } = setup(street, 120, 5);
    const a = call(s, p, 'behind');
    s.input(p.id, { gas: 0.3 });
    s.step();
    a.seen[p.id] = warning;
    Object.assign(a, { edge: street.id, s: p.s - 9, v: 12, route: a.route.slice(-2) });
    until(s, () => a.judged[p.id], 5);
    assert.equal(p.errors, fair ? 0 : 1, warning + ' s of warning');
  }
});
