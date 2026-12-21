import test from 'node:test';
import assert from 'node:assert/strict';
import { Progress, BADGES, lessonRecords, TRIP_MILES, STREAK } from '../src/progress.js';
import { COURSES, DISTRICTS } from '../shared/world.js';

function memory(initial = {}) {
  const items = { ...initial };
  return {
    items,
    getItem: (k) => items[k] ?? null,
    setItem: (k, v) => {
      items[k] = v;
    },
  };
}
const exam = COURSES.findIndex((c) => c.exam);

test('older saves keep their lesson records after new lessons are added', () => {
  const old = lessonRecords({ best: [100, 91, null, 88], stars: [3, 2] });
  assert.equal(old.best.length, COURSES.length);
  assert.equal(old.best[0], 100);
  assert.equal(old.best[exam], 88, 'the Downtown test keeps its score');
  assert.equal(old.stars[exam], 2, 'missing stars are estimated from the best score');
  assert.equal(old.best[COURSES.findIndex((c) => c.name === 'Harbor loop')], null);
  const again = lessonRecords({ best: old.best, stars: old.stars, order: old.order });
  assert.deepEqual(again.best, old.best);
  assert.deepEqual(lessonRecords({ best: ['x', 101, -1], order: 'nope' }).best, COURSES.map(() => null));
});

test('miles and junctions add up across drives and ignore resets or jumps', () => {
  const pr = new Progress(memory()),
    track = {};
  const car = { miles: 0, clean: 0, visited: ['Sunset Beach'], streak: 0 };
  pr.drive(track, car, false);
  car.miles = 0.3;
  car.clean = 1;
  pr.drive(track, car, false);
  car.miles = 0.0004; // a new drive starts from zero
  car.clean = 0;
  pr.drive(track, car, false);
  car.miles = 40; // joining a room mid-drive is not credited
  pr.drive(track, car, false);
  assert.ok(Math.abs(pr.data.miles - 0.3004) < 1e-9);
  assert.equal(pr.data.junctions, 1);
  assert.deepEqual(pr.data.districts, ['Sunset Beach']);
});

test('driving badges unlock once and notify listeners', () => {
  const pr = new Progress(memory()),
    seen = [];
  pr.onUnlock((b) => seen.push(b.id));
  const track = {},
    car = { miles: 0, clean: 0, visited: [...DISTRICTS], streak: STREAK };
  pr.drive(track, car, true);
  for (let i = 1; i <= TRIP_MILES * 4 + 1; i++) {
    car.miles = i * 0.25;
    pr.drive(track, car, true);
  }
  assert.deepEqual(seen.sort(), ['explorer', 'friends', 'miles', 'streak']);
  pr.drive(track, car, true);
  assert.equal(seen.length, 4);
});

test('lesson and quiz badges follow their rules and persist', () => {
  const store = memory();
  const pr = new Progress(store);
  pr.lesson({ course: 0, rain: false }, 2, [2]);
  assert.ok(pr.has('permit'));
  assert.ok(!pr.has('spotless'));
  pr.lesson({ course: exam, rain: true }, 3, [2]);
  assert.ok(pr.has('spotless') && pr.has('rain') && pr.has('graduate'));
  assert.ok(!pr.has('honor'));
  pr.lesson({ course: 1, rain: false }, 3, COURSES.map(() => 3));
  assert.ok(pr.has('honor'));
  pr.quiz(12, 18);
  pr.quiz(9, 18);
  assert.equal(pr.data.quizBest, 12);
  assert.ok(!pr.has('scholar'));
  pr.quiz(18, 18);
  assert.ok(pr.has('scholar'));
  assert.equal(pr.errand(300), 0);
  assert.equal(pr.errand(280), 300);
  assert.equal(pr.errand(400), 280);
  assert.equal(pr.data.errandBest, 280);
  assert.equal(pr.data.errands, 3);
  const reloaded = new Progress(store);
  assert.equal(reloaded.data.lessons, 3);
  assert.equal(reloaded.data.quizBest, 18);
  assert.equal(reloaded.earned, 7);
  assert.equal(BADGES.length, 11);
});

test('corrupt or tampered saves fall back to safe values', () => {
  const pr = new Progress(
    memory({
      'sunline.progress.v1': JSON.stringify({ miles: 'far', lessons: -3, districts: ['Atlantis', 'Downtown'], badges: { nope: 1, permit: 1 } }),
    })
  );
  assert.equal(pr.data.miles, 0);
  assert.equal(pr.data.lessons, 0);
  assert.deepEqual(pr.data.districts, ['Downtown']);
  assert.equal(pr.earned, 1);
  assert.equal(new Progress(memory({ 'sunline.progress.v1': '{bad json' })).earned, 0);
  assert.equal(new Progress(null).earned, 0);
});
