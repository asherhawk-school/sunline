import test from 'node:test';
import assert from 'node:assert/strict';
import { DailyLog, dailyDrive, dayKey, dayBefore, dayName, cleaner, shareText } from '../src/daily.js';
import { newErrand, errandStep } from '../src/errands.js';
import { Progress } from '../src/progress.js';
import { Simulation, validAction } from '../shared/simulation.js';
import { landmarks, safePlate, PLATE } from '../shared/world.js';
import { drive } from './driver.js';

function memory(initial = {}) {
  const items = { ...initial };
  return { items, getItem: (k) => items[k] ?? null, setItem: (k, v) => (items[k] = v) };
}
function days(from, n) {
  const [y, m, d] = from.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => dayKey(new Date(y, m - 1, d + i, 12)));
}

test('each date gives one repeatable drive, and days differ', () => {
  const keys = days('2026-12-01', 120);
  const seen = new Set(),
    skies = new Set();
  let wet = 0;
  for (const key of keys) {
    const a = dailyDrive(key);
    assert.deepEqual(a, dailyDrive(key));
    assert.equal(new Set(a.stops).size, 3);
    assert.ok(a.stops.every((i) => landmarks[i]));
    seen.add(a.stops.join());
    skies.add(a.sky);
    wet += a.rain;
  }
  assert.ok(seen.size > 60, 'varied stops: ' + seen.size);
  assert.equal(skies.size, 3);
  assert.ok(wet > 20 && wet < 70, 'rainy days: ' + wet);
});

test('calendar steps cross months, years and clock changes', () => {
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
  assert.equal(dayBefore('2028-03-01'), '2028-02-29');
  assert.equal(dayBefore('2026-03-09'), '2026-03-08');
  assert.equal(dayName('2026-12-21'), 'Dec 21');
});

test('streaks count consecutive days and survive a reload', () => {
  const store = memory(),
    log = new DailyLog(store);
  log.finish('2026-12-30', 200, [0, 1, 0]);
  log.finish('2026-12-31', 190, [0, 0, 0]);
  log.finish('2026-12-31', 180, [0, 0, 0]);
  assert.equal(log.streak, 2, 'a second drive on one day adds nothing');
  assert.equal(log.streakOn('2027-01-01'), 2, 'today is still open');
  log.finish('2027-01-01', 210, [0, 0, 0]);
  assert.equal(log.streak, 3);
  const again = new DailyLog(store);
  assert.equal(again.streakOn('2027-01-01'), 3);
  assert.equal(again.streakOn('2027-01-03'), 0, 'a missed day ends it');
  again.finish('2026-12-20', 100, [0, 0, 0]);
  assert.equal(again.streak, 3, 'a clock set back changes nothing');
  again.finish('2027-01-03', 210, [0, 0, 0]);
  assert.equal(again.streak, 1);
  assert.equal(again.best, 3);
});

test('fewer corrections beat a faster time', () => {
  assert.ok(cleaner({ corrections: 0, seconds: 300 }, { corrections: 1, seconds: 100 }));
  assert.ok(!cleaner({ corrections: 1, seconds: 100 }, { corrections: 0, seconds: 300 }));
  const log = new DailyLog(memory());
  log.finish('2026-12-21', 300, [0, 0, 0]);
  const fast = log.finish('2026-12-21', 120, [2, 0, 0]);
  assert.equal(fast.record, false);
  assert.equal(log.get('2026-12-21').seconds, 300);
  assert.equal(log.finish('2026-12-21', 250, [0, 0, 0]).record, true);
});

test('damaged saves are ignored', () => {
  for (const raw of ['{', '[]', 'null', '{"results":{"x":{"seconds":1,"legs":[0]},"2026-12-21":{"seconds":"fast","legs":[0]}},"streak":-4,"last":"soon"}']) {
    const log = new DailyLog(memory({ 'sunline.daily.v1': raw }));
    assert.deepEqual(log.results, {});
    assert.equal(log.streakOn('2026-12-21'), 0);
  }
  assert.equal(new DailyLog(null).finish('2026-12-21', 90, [0]).record, true);
});

test('shared text has the result and nothing else', () => {
  const text = shareText({ key: '2026-12-21', sky: 'night', rain: true }, { legs: [0, 1, 3], corrections: 4 }, 2, '3:05');
  assert.equal(text, 'Sunline Daily · Dec 21\nNight, rain\n🟩🟨🟥 3:05 · 4 corrections\n2-day streak');
});

test('the regular badge needs three days in a row', () => {
  const pr = new Progress(memory());
  pr.daily(2);
  assert.ok(!pr.has('daily'));
  pr.daily(3);
  assert.ok(pr.has('daily'));
});

test('a daily drive can be finished cleanly and records each leg', () => {
  const day = dailyDrive('2026-12-21');
  const s = new Simulation({ rain: day.rain, seed: day.seed }),
    p = s.add('p1');
  s.action(p.id, 'belt');
  if (day.rain) s.action(p.id, 'headlights');
  const run = newErrand(p, 0, Math.random, day.stops);
  let end = null;
  for (let i = 0; i < 60 * 1200 && !end; i++) {
    const ev = errandStep(run, p, s.time);
    if (ev?.type === 'route') s.action(p.id, 'destination', ev.pin);
    else if (ev?.type === 'done' || ev?.type === 'abort') end = ev;
    assert.equal(p.retry, null);
    drive(s, p, { rain: day.rain, park: false, hold: !p.route.length });
  }
  assert.equal(end?.type, 'done', end?.reason);
  assert.deepEqual(run.legs, [0, 0, 0]);
});

test('plates are cleaned, and travel with the driver in snapshots', () => {
  assert.equal(safePlate(' surf  4 u!! '), 'SURF 4');
  assert.equal(safePlate('abcdefghij'), 'ABCDEFG');
  for (const bad of ['', '   ', '<b>'.replace('b', ''), null, 7, {}]) assert.equal(safePlate(bad), PLATE);
  const s = new Simulation({ traffic: 0 }),
    p = s.add('p1');
  assert.ok(validAction('plate'));
  s.action(p.id, 'plate', 'go go');
  s.action(p.id, 'course', 0);
  assert.equal(s.snapshot().players[0].plate, 'GO GO');
});
