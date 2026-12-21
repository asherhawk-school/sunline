import test from 'node:test';
import assert from 'node:assert/strict';
import { Voice, spoken, meaning } from '../src/voice.js';

test('HUD text is rewritten to read naturally aloud', () => {
  assert.equal(spoken('Turn right in 280 ft'), 'Turn right in 280 feet');
  assert.equal(spoken('Brake now  ·  42 ft'), 'Brake now, 42 feet');
  assert.equal(spoken('Rolling stop  −20'), 'Rolling stop');
  assert.equal(spoken('Rain target · 20 mph'), 'Rain target, 20 miles per hour');
  assert.equal(meaning('Turn right in 280 ft'), meaning('Turn right in 31 ft'));
  assert.notEqual(meaning('Turn right in 280 ft'), meaning('Turn left in 280 ft'));
});

test('each instruction is said once, urgent ones interrupt and others wait their turn', () => {
  const t = { now: 0 },
    v = new Voice(() => t.now);
  v.supported = true;
  v.set(true);
  v.card(['right', 'Turn right in 300 ft', 'Press E', 'info']);
  t.now = 100;
  v.card(['right', 'Turn right in 280 ft', 'Press E', 'info']);
  assert.deepEqual(v.spoken, ['Turn right in 300 feet'], 'a countdown is not repeated');
  t.now = 200;
  v.card(['stop', 'Brake now · 40 ft', '', 'bad']);
  assert.equal(v.spoken.at(-1), 'Brake now, 40 feet', 'urgent warnings are not delayed');
  t.now = 300;
  v.card(['green', 'Green light · 50 ft', '', 'good']);
  assert.equal(v.spoken.length, 2, 'calm instructions wait for a gap');
  t.now = 1800;
  v.card(['green', 'Green light · 45 ft', '', 'good']);
  assert.equal(v.spoken.at(-1), 'Green light, 45 feet');
  t.now = 1801;
  v.card(['alert', 'Rolling stop  −20', 'detail', 'bad'], 'toast');
  v.card(['green', 'Green light · 40 ft', '', 'good']);
  assert.deepEqual(v.spoken.slice(-1), ['Rolling stop'], 'toasts and directions never echo each other');
});

test('the voice stays silent when off or unsupported', () => {
  const v = new Voice(() => 0);
  v.set(true);
  assert.equal(v.enabled, v.supported);
  v.supported = true;
  v.set(false);
  v.card(['right', 'Turn right in 300 ft', '', 'info']);
  assert.deepEqual(v.spoken, []);
});
