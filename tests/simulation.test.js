import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Simulation,
  STEP,
  plannedTurn,
  parkingAt,
  isFinal,
  scanNeeded,
  PARK_LAT,
  safeLimit,
  safeGap,
  validInput,
} from '../shared/simulation.js';
import {
  START,
  ENTRY,
  MPH,
  NOSE,
  TURN_AT,
  SIGNAL,
  COURSES,
  position,
  edge,
  edges,
  planTrip,
  landmarkPin,
  dist,
} from '../shared/world.js';

function setup() {
  const s = new Simulation({ traffic: 0 });
  s.walkers = [];
  const p = s.add('p1', 'First driver');
  return { s, p };
}
function place(p, e, remaining, v = 0) {
  p.edge = e.id;
  p.s = e.len - ENTRY - remaining;
  p.v = v;
  p.belt = true;
  p.sig = 0;
  p.cross = null;
  Object.assign(p, position(e, p.s));
}
function run(s, seconds, fn = () => {}) {
  for (let t = 0; t < Math.round(seconds / STEP); t++) {
    fn(t);
    s.step();
  }
}
function pedal(s, p, gas = true, brake = false) {
  s.input(p.id, { gas, brake });
}
function phase(s, e, seconds) {
  s.time = 90 + seconds - ((e.to.key * 3.71) % 30) - (e.d % 2) * 15;
}
test('seat belt is required, releasing the gas coasts and braking never shifts into reverse', () => {
  const { s, p } = setup(),
    z = p.z;
  pedal(s, p);
  run(s, 3);
  assert.equal(p.z, z);
  assert.equal(p.v, 0);
  s.action(p.id, 'belt');
  run(s, 1);
  assert.ok(p.z < z);
  assert.ok(p.v > 0);
  s.action(p.id, 'gear');
  assert.equal(p.gear, 1);
  const v = p.v;
  pedal(s, p, false);
  run(s, 0.6);
  assert.ok(p.v < v && p.v > 0);
  pedal(s, p, false, true);
  run(s, 3);
  assert.equal(p.v, 0);
  assert.equal(p.gear, 1);
  const before = p.z;
  s.action(p.id, 'gear');
  pedal(s, p, false);
  run(s, 0.1);
  pedal(s, p);
  run(s, 1);
  assert.ok(p.z > before);
  assert.ok(p.v * MPH <= 5);
});

test('analog pedals and steering are clamped to 0–1 and keys count as full travel', () => {
  assert.deepEqual(validInput({ gas: true, brake: 0.35, left: 7, right: -1, lookLeft: 1, lookRight: 0.5 }), {
    gas: 1,
    brake: 0.35,
    left: 1,
    right: 0,
    lookLeft: true,
    lookRight: false,
  });
  assert.deepEqual(validInput({ gas: '1', brake: NaN, left: 0.01, right: 0.333 }), {
    gas: 0,
    brake: 0,
    left: 0,
    right: 0.33,
    lookLeft: false,
    lookRight: false,
  });
  assert.equal(validInput(null).gas, 0);
});

test('partial throttle and a light brake squeeze are gentler than full pedal travel', () => {
  const speedAfter = (gas, seconds) => {
    const { s, p } = setup();
    s.action(p.id, 'belt');
    s.input(p.id, { gas });
    run(s, seconds);
    return p.v;
  };
  const light = speedAfter(0.4, 2),
    full = speedAfter(1, 2);
  assert.ok(light > 0.5, 'a light press still moves the car');
  assert.ok(light < full * 0.6, 'partial throttle accelerates more slowly');
  assert.equal(speedAfter(0.02, 2), 0, 'a resting trigger does not creep');
  const slowing = (brake) => {
    const { s, p } = setup();
    place(p, START, 150, 10);
    s.input(p.id, { brake });
    run(s, 0.5);
    return 10 - p.v;
  };
  assert.ok(slowing(0.25) > 0.8, 'a light squeeze slows the car');
  assert.ok(slowing(0.25) < slowing(1) * 0.6, 'full braking is much stronger');
});

test('a finished lesson records when it started and when the car was parked', () => {
  const { s, p } = setup();
  run(s, 2);
  s.action(p.id, 'course', 0);
  assert.equal(p.startedAt, s.time);
  assert.equal(p.finishedAt, null);
  const snapshot = s.snapshot().players[0];
  assert.equal(snapshot.startedAt, p.startedAt);
});

test('a rolling stop is blocked at the painted line and requires a fresh gas press', () => {
  const { s, p } = setup();
  s.action(p.id, 'belt');
  pedal(s, p);
  run(s, 12);
  assert.equal(p.cross, null);
  assert.equal(p.v, 0);
  assert.equal(p.s, START.len - ENTRY);
  assert.equal(p.history[0].reason, 'Rolling stop');
  assert.equal(p.errors, 1);
  pedal(s, p, false);
  s.step();
  pedal(s, p);
  run(s, 1.5);
  assert.ok(p.cross);
  assert.equal(p.errors, 1);
});
test('brake to zero, check three views in order and then enter an all-way stop', () => {
  const { s, p } = setup();
  s.action(p.id, 'course', 0);
  place(p, START, 15, 10);
  pedal(s, p, false, true);
  run(s, 4);
  assert.ok(p.didStop && scanNeeded(p));
  assert.equal(p.errors, 0);
  assert.ok(START.len - p.s - ENTRY >= 0);
  s.input(p.id, { lookRight: true });
  run(s, 0.4);
  assert.equal(p.scan, 0);
  pedal(s, p);
  run(s, 0.5);
  assert.equal(p.v, 0);
  assert.equal(p.cross, null);
  for (const key of ['lookLeft', 'lookRight', 'lookLeft']) {
    s.input(p.id, { [key]: true });
    run(s, 0.32);
  }
  assert.equal(p.scan, 3);
  assert.equal(scanNeeded(p), false);
  pedal(s, p);
  run(s, 6);
  assert.equal(p.clean, 1);
  assert.equal(p.edge, COURSES[0].path[1]);
  assert.equal(p.score, 100);
});
test('red always blocks, and a yellow allows only a driver too close to stop safely', () => {
  const e = edge(24, 23);
  for (const [time, d, v, rejected] of [
    [17, 1, 5, true],
    [10.6, 18, 9, true],
    [10.6, 2.2, 9, false],
    [1, 1, 8, false],
  ]) {
    const { s, p } = setup();
    place(p, e, d, v);
    phase(s, e, time);
    pedal(s, p);
    run(s, 1.82);
    if (rejected) {
      assert.equal(p.errors, 1);
      assert.equal(p.v, 0);
      assert.equal(p.cross, null);
      assert.equal(p.s, e.len - ENTRY);
      assert.equal(p.history[0].reason, time === 17 ? 'Red light' : 'Yellow light');
    } else {
      assert.ok(p.cross);
      assert.equal(p.errors, 0);
    }
  }
});
test('all posted no-turn-on-red controls also block right turns after a full stop', () => {
  const { s, p } = setup(),
    e = edge(24, 23);
  place(p, e, 0.1);
  p.sig = 1;
  p.didStop = true;
  phase(s, e, 17);
  pedal(s, p);
  run(s, 0.6);
  assert.equal(p.history[0].reason, 'Red light');
  assert.equal(p.cross, null);
});

test('an unsigned circular red allows a right only after a complete stop and all three checks', () => {
  const e = edge(35, 34);
  for (const stop of [false, true]) {
    const { s, p } = setup();
    place(p, e, 0.6, stop ? 0 : 2);
    p.sig = 1;
    phase(s, e, 16);
    if (!stop) {
      pedal(s, p);
      run(s, 0.45);
      assert.equal(p.history[0].reason, 'Red light');
      assert.equal(p.cross, null);
      continue;
    }
    run(s, 0.5);
    assert.ok(scanNeeded(p));
    pedal(s, p);
    run(s, 0.7);
    assert.equal(p.v, 0);
    assert.equal(p.cross, null);
    for (const key of ['lookLeft', 'lookRight', 'lookLeft']) {
      s.input(p.id, { [key]: true });
      run(s, 0.32);
    }
    pedal(s, p);
    run(s, 1);
    assert.equal(p.cross.turn, 1);
    run(s, 4.5);
    assert.equal(p.edge, edge(34, 44).id);
    assert.equal(p.errors, 0);
  }
});
test('a right on red yields to cross traffic or a person walking, and waiting for green is always allowed', () => {
  const e = edge(35, 34);
  for (const obstacle of ['car', 'person', 'wait']) {
    const { s, p } = setup();
    place(p, e, 0.3);
    p.sig = 1;
    phase(s, e, 16);
    run(s, 0.5);
    if (obstacle === 'wait') {
      assert.ok(scanNeeded(p));
      phase(s, e, 0);
      s.step();
      assert.ok(!scanNeeded(p));
      pedal(s, p);
      run(s, 1);
      assert.ok(p.cross);
      continue;
    }
    p.scan = 3;
    p.scanTime = s.time;
    if (obstacle === 'car') place(s.add('p2'), edge(24, 34), 23, 8);
    else s.walkers = [{ node: e.to.id, side: 2, wait: 0, progress: 3, dir: 1, speed: 1.2 }];
    pedal(s, p);
    run(s, 0.6);
    assert.equal(p.cross, null);
    assert.equal(p.history[0].reason, obstacle === 'car' ? 'Give way' : 'Pedestrian crossing');
  }
});
test('pressing gas just after reaching zero holds the stop instead of counting a roll', () => {
  const { s, p } = setup();
  place(p, START, 0.05, 0);
  s.step();
  pedal(s, p);
  run(s, 0.5);
  assert.equal(p.v, 0);
  assert.equal(p.errors, 0);
  assert.equal(p.didStop, true);
});
test('signal timing is measured continuously in feet before the turn', () => {
  for (const margin of [-1, 1]) {
    const { s, p } = setup(),
      e = edge(24, 23);
    place(p, e, SIGNAL + NOSE + TURN_AT - ENTRY + margin, 5);
    phase(s, e, 0);
    s.action(p.id, 'right');
    assert.equal(p.turnLate, margin < 0);
    pedal(s, p);
    run(s, 11);
    if (margin < 0) {
      assert.equal(p.retry.reason, 'Late turn signal');
      assert.equal(p.clean, 0);
    } else {
      assert.equal(p.edge, edge(23, 33).id);
      assert.equal(p.sig, 0);
      assert.equal(p.errors, 0);
      assert.equal(p.clean, 1);
    }
  }
});
test('sidewalk and center-line interventions cannot be bypassed by steering off the street', () => {
  for (const k of ['left', 'right']) {
    const { s, p } = setup();
    s.action(p.id, 'belt');
    s.input(p.id, { gas: true, [k]: true });
    run(s, 3);
    assert.equal(p.v, 0);
    assert.equal(p.errors, 1);
    assert.equal(p.history[0].reason, k === 'left' ? 'Center line crossed' : 'Curb strike');
    assert.ok(p.lat >= 1 && p.lat < 4.65);
  }
});
test('speed assist observes a posted school limit and the exam judges speeding', () => {
  const { s, p } = setup(),
    school = edge(32, 42);
  assert.equal(school.limit, 15);
  place(p, school, 109);
  pedal(s, p);
  run(s, 6);
  assert.ok(p.v * MPH <= 15 && p.v * MPH > 14);
  assert.equal(p.errors, 0);
  const exam = COURSES.findIndex((c) => c.exam);
  s.action(p.id, 'course', exam);
  place(p, edges[p.edge], 90);
  pedal(s, p);
  run(s, 5);
  assert.equal(p.retry.reason, 'Speed limit');
  assert.equal(p.retry.full, true);
  s.action(p.id, 'retry');
  assert.equal(p.score, 100);
  assert.equal(p.clean, 0);
  assert.equal(p.route.length, COURSES[exam].path.length);
});
test('lessons have unique names, end on a level curb and keep the final test last', () => {
  assert.equal(new Set(COURSES.map((c) => c.name)).size, COURSES.length);
  assert.equal(COURSES.at(-1).exam, true);
  assert.equal(COURSES.filter((c) => c.exam).length, 1);
  for (const c of COURSES) {
    const last = edges[c.path.at(-1)];
    assert.ok(Math.abs(last.from.y - last.to.y) <= 0.5, c.name + ' parks on a level street');
    assert.ok(!last.road.bridge, c.name + ' does not park on a bridge');
    assert.ok(c.start < edges[c.path[0]].len - ENTRY, c.name + ' starts on its first street');
  }
});
test('the right-hand driver has priority in a simultaneous all-way stop', () => {
  const { s, p } = setup(),
    q = s.add('p2', 'Another driver', 3);
  place(p, START, 0.8);
  place(q, edge(34, 24), 0.8);
  run(s, 0.5);
  assert.equal(p.block, 'priority');
  assert.equal(q.block, '');
  pedal(s, p);
  run(s, 0.9);
  assert.equal(p.history[0].reason, 'Give way');
  assert.equal(p.cross, null);
});
test('left turns yield to moving oncoming traffic and stopped exits are kept clear', () => {
  const { s, p } = setup(),
    q = s.add('p2', 'Another driver', 3),
    e = edge(34, 44);
  place(p, e, 0.45);
  phase(s, e, 1);
  p.sig = -1;
  place(q, edge(54, 44), 11, 8);
  s.step();
  assert.equal(p.block, 'oncoming');
  const out = edge(44, 43);
  place(q, out, out.len - 2 * ENTRY - 1);
  s.step();
  assert.equal(p.block, 'grid');
});
test('pedestrians crossing either the entrance or exit have priority over green', () => {
  for (const side of [2, 1]) {
    const { s, p } = setup(),
      e = edge(24, 23);
    s.walkers = [{ node: e.to.id, side, wait: 0, progress: 4, dir: 1, speed: 1.4 }];
    place(p, e, 0.3, 2);
    p.sig = 1;
    phase(s, e, 0);
    pedal(s, p);
    run(s, 0.75);
    assert.equal(p.history[0].reason, 'Pedestrian crossing');
    assert.equal(p.cross, null);
  }
});
test('following a car too closely causes feedback, and safety braking prevents contact', () => {
  const { s, p } = setup(),
    q = s.add('p2');
  place(p, START, 69, 9);
  place(q, START, 49, 9);
  pedal(s, p);
  run(s, 1.4);
  assert.equal(p.history[0].reason, 'Following too closely');
  pedal(s, q, false, true);
  run(s, 5);
  assert.ok(dist(p, q) > 4.32);
  assert.equal(p.v, 0);
  assert.equal(p.history[0].reason, 'Emergency braking');
});
test('parking requires a stop, a signal and a legal flat curb', () => {
  const { s, p } = setup();
  place(p, START, 53);
  s.action(p.id, 'park');
  assert.equal(p.gear, 1);
  s.action(p.id, 'right');
  s.action(p.id, 'park');
  assert.equal(p.gear, 1);
  p.lat = PARK_LAT;
  s.action(p.id, 'park');
  assert.equal(p.gear, 0);
  s.action(p.id, 'park');
  pedal(s, p, false);
  s.step();
  pedal(s, p, true);
  run(s, 1);
  assert.equal(p.v, 0);
  s.action(p.id, 'left');
  run(s, 1.5);
  assert.ok(p.v > 0);
});
test('players can route to points behind them without illegal U-turns', () => {
  const { s, p } = setup();
  const dest = START.road.id;
  s.action(p.id, 'destination', { road: dest, s: 139 });
  assert.ok(p.route.length > 2);
  assert.equal(edges[p.route.at(-1)].road.id, dest);
  assert.notEqual(p.edge, p.route.at(-1));
});
test('a preview and a real route agree both behind a driver and during a turn', () => {
  const { s, p } = setup();
  const verify = (point) => {
    const plan = planTrip(p, point);
    s.action(p.id, 'destination', point);
    assert.deepEqual(p.route, plan.route);
    assert.deepEqual(p.destination, plan.destination);
  };
  verify({ road: START.road.id, s: 139 });
  assert.ok(p.route.length > 2);
  const out = edge(24, 34);
  s.startCross(p, out, 6);
  verify(landmarkPin(4));
  assert.equal(p.route[0], START.id);
  assert.equal(p.route[1], out.id);
  const prior = p.route.slice(1);
  s.finishCross(p, 0);
  assert.deepEqual(p.route, prior);
});
test('a shared point works from opposite sides and a stale invite never joins another route', () => {
  const { s, p } = setup(),
    q = s.add('p2');
  place(q, edge(24, 25), 120);
  const dest = { road: START.road.id, s: 53 };
  s.action(p.id, 'share', dest);
  const id = s.pin.id;
  s.action(p.id, 'share', dest);
  s.action(q.id, 'joinPin', id);
  assert.equal(q.destination, null);
  s.action(q.id, 'joinPin', s.pin.id);
  assert.equal(q.destination.s, 53);
  assert.equal(p.destination.s, START.len - 53);
  s.action(p.id, 'clearPin', s.pin.id);
  assert.equal(s.pin, null);
  assert.ok(q.route.length && p.route.length);
});
test('two drivers can use separate controls, including independent belts and signals', () => {
  const { s, p } = setup(),
    q = s.add('p2');
  assert.ok(q.z - p.z > 37);
  s.action(q.id, 'belt');
  s.action(q.id, 'right');
  pedal(s, q);
  run(s, 1);
  assert.equal(p.sig, 0);
  assert.equal(q.sig, 1);
  assert.equal(p.belt, false);
  assert.ok(q.belt);
  assert.equal(p.v, 0);
  assert.ok(q.v > 0);
});

test('all eight drivers can start together on every lesson without stacking cars', () => {
  const s = new Simulation();
  const players = Array.from({ length: 8 }, (_, i) => s.add('p' + i));
  for (const course of [-1, ...COURSES.map((c) => c.id)]) {
    for (const p of players) s.start(p, course);
    for (const p of players) {
      assert.equal(p.waiting, false);
      assert.ok(edges[p.edge].len - p.s - ENTRY > SIGNAL);
      for (const car of s.cars)
        if (car !== p && car.edge === p.edge)
          assert.ok(dist(p, car) > 5.59, 'room for ' + p.id + ' near ' + car.id + ' course ' + course);
    }
  }
});

// A closed-loop practice driver. It only uses public control inputs and must
// satisfy traffic and stopping rules, complete turns and park on each route.
for (const rain of [false, true])
  for (const c of COURSES)
    test('complete with traffic in ' + (rain ? 'rain' : 'sun') + ' — ' + c.name, () => {
      const s = new Simulation({ rain }),
        p = s.add('p1');
      s.action(p.id, 'course', c.id);
      s.action(p.id, 'belt');
      if (rain) s.action(p.id, 'headlights');
      for (let i = 0; i < 60 * 300 && !p.retry && !p.completed; i++) {
        const e = edges[p.edge],
          final = isFinal(p),
          want = final ? 1 : plannedTurn(p);
        const remaining = final ? parkingAt(e) - p.s : e.len - ENTRY - p.s;
        if (!p.cross && want && !p.sig && remaining < 65) s.action(p.id, want > 0 ? 'right' : 'left');
        let target = (safeLimit(rain, e.limit) - 1) / MPH;
        if (final && remaining < 38) target = 3.4;
        if (p.sig && !final && remaining < 33) target = Math.min(target, 4);
        if (p.cross) target = 4.2;
        if (p.gap != null) target = Math.min(target, Math.max(0, (p.gap - 4) / (safeGap(rain) + 0.4)));
        if (p.bus) target = Math.min(target, Math.sqrt(8 * Math.max(0, p.bus.d - 1)));
        if (!p.cross && (p.block || final))
          target = Math.min(target, Math.sqrt((rain ? 6 : 8) * Math.max(0, remaining - 1)));
        if (p.v === 0 && final && Math.abs(remaining) < 4) s.action(p.id, 'park');
        s.input(p.id, {
          lookLeft: scanNeeded(p) && p.scan !== 1,
          lookRight: scanNeeded(p) && p.scan === 1,
          gas: p.v < target - 0.025 && !scanNeeded(p),
          brake: p.v > target + 0.15 || target === 0,
        });
        s.step();
      }
      assert.equal(p.retry, null);
      assert.equal(p.completed, true);
      assert.equal(p.score, 100);
      assert.equal(p.history.length, 0);
      assert.equal(p.gear, 0);
      assert.equal(p.clean, c.path.length - 1);
      assert.ok(p.finishedAt > p.startedAt);
    });

test('a school bus goes amber, then red, and stops traffic from both directions', () => {
  const { s, p } = setup(),
    q = s.add('p2'),
    e = edge(33, 32),
    opposite = edge(32, 33);
  place(p, e, 114, 4);
  place(q, opposite, 114, 4);
  pedal(s, p);
  pedal(s, q);
  run(s, 1);
  assert.equal(s.bus.stage, 'amber');
  run(s, 2);
  assert.equal(s.bus.stage, 'red');
  run(s, 8);
  for (const car of [p, q]) {
    assert.equal(car.history[0].reason, 'School bus stop');
    assert.equal(car.v, 0);
    assert.ok(car.bus.d < 0.01);
  }
  run(s, 8);
  assert.equal(s.bus.stage, 'off');
  pedal(s, q, false);
  s.step();
  pedal(s, q);
  run(s, 1);
  assert.ok(q.v > 0);
});

test('rain requires lights and wipers, lowers the practice target and increases braking distance', () => {
  const braking = [];
  for (const rain of [false, true]) {
    const { s, p } = setup();
    s.setWeather(rain);
    s.action(p.id, 'belt');
    pedal(s, p);
    if (rain) {
      run(s, 1);
      assert.equal(p.v, 0);
      s.action(p.id, 'headlights');
      assert.ok(p.headlights);
    }
    run(s, 5);
    assert.equal(Math.round(p.v * MPH), rain ? 20 : 25);
    assert.equal(s.setWeather(!rain), false);
    place(p, START, 63, 8);
    const start = p.s;
    pedal(s, p, false, true);
    run(s, 3);
    assert.equal(p.v, 0);
    braking.push(p.s - start);
  }
  assert.ok(braking[1] > braking[0] * 1.25);
});
