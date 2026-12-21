import test from 'node:test';
import assert from 'node:assert/strict';
import { Recorder, Ghosts, ghostAt, better, SAMPLE } from '../src/ghost.js';
import { COURSES } from '../shared/world.js';

function memory(initial = {}) {
  const items = { ...initial };
  return { items, getItem: (k) => items[k] ?? null, setItem: (k, v) => (items[k] = v) };
}
const drive = (seconds, speed = 10) => {
  const r = new Recorder();
  for (let t = 0; t <= seconds; t += 1 / 60) r.add('run', t, { x: t * speed, z: 0, h: Math.PI / 2 });
  return r;
};

test('a recording samples five times a second and restarts with a new attempt', () => {
  const r = drive(10);
  assert.ok(Math.abs(r.frames.length / 4 - 10 / SAMPLE) <= 2);
  r.add('another run', 0, { x: 5, z: 5, h: 0 });
  assert.deepEqual(r.frames, [0, 5, 5, 0]);
});

test('the ghost moves smoothly between samples and disappears after its run', () => {
  const { frames } = drive(10);
  const mid = ghostAt(frames, 3.3);
  assert.ok(Math.abs(mid.x - 33) < 0.05, 'positions are interpolated');
  assert.ok(Math.abs(mid.h - Math.PI / 2) < 1e-3);
  assert.equal(ghostAt(frames, -1), null);
  assert.equal(ghostAt(frames, 13), null);
  const turn = [0, 0, 0, 3.1, 1, 0, 0, -3.1];
  assert.ok(Math.abs(Math.abs(ghostAt(turn, 0.5).h) - Math.PI) < 0.01, 'headings turn the short way');
  assert.equal(ghostAt(frames, 9, 0).index, ghostAt(frames, 9, 40).index, 'any starting hint finds the same sample');
});

test('only a better run replaces the saved ghost, and saves survive a reload', () => {
  assert.ok(better({ score: 100, seconds: 90 }, { score: 98, seconds: 60 }));
  assert.ok(better({ score: 100, seconds: 80 }, { score: 100, seconds: 90 }));
  assert.ok(!better({ score: 100, seconds: 95 }, { score: 100, seconds: 90 }));
  const store = memory(),
    g = new Ghosts(store),
    frames = drive(5).frames;
  assert.ok(g.offer(0, { score: 94, seconds: 70, color: 2, frames }));
  assert.ok(!g.offer(0, { score: 90, seconds: 50, color: 2, frames }));
  assert.ok(g.offer(0, { score: 100, seconds: 75, color: 3, frames }));
  assert.ok(!g.offer(1, { score: 100, seconds: 75, color: 3, frames: [0, 0, 0, 0] }), 'too short to keep');
  const reloaded = new Ghosts(store);
  assert.equal(reloaded.get(0).score, 100);
  assert.equal(reloaded.get(0).color, 3);
  assert.equal(reloaded.get(1), null);
});

test('damaged ghost data is ignored', () => {
  const bad = memory({
    'sunline.ghost.v1': JSON.stringify({
      [COURSES[0].name]: { score: 100, seconds: 9, frames: [0, 1, 2] },
      [COURSES[1].name]: { score: 100, seconds: 9, frames: [0, 1, 2, 'x', 0, 1, 2, 3] },
    }),
  });
  const g = new Ghosts(bad);
  assert.equal(g.get(0), null);
  assert.equal(g.get(1), null);
  assert.equal(new Ghosts(memory({ 'sunline.ghost.v1': 'nope' })).get(0), null);
});
