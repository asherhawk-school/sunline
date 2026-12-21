// Ghost replays: your best run of each lesson, saved in this browser and
// replayed as a see-through car the next time you take that lesson.
import { COURSES } from '../shared/world.js';

const storageKey = 'sunline.ghost.v1';
export const SAMPLE = 0.2; // seconds between recorded positions
const MAX_FRAMES = 6000; // about 20 minutes, far longer than any lesson
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Records one driver's lesson as flat [t, x, z, h] samples.
export class Recorder {
  constructor() {
    this.reset(null);
  }
  reset(run) {
    this.run = run;
    this.frames = [];
    this.next = 0;
  }
  // `run` identifies an attempt, so a restart begins a fresh recording.
  add(run, t, p) {
    if (run !== this.run) this.reset(run);
    if (t < this.next || this.frames.length >= MAX_FRAMES * 4) return;
    this.next = t + SAMPLE;
    this.frames.push(+t.toFixed(2), +p.x.toFixed(2), +p.z.toFixed(2), +p.h.toFixed(3));
  }
}
// A better run has a higher score, or the same score in less time.
export const better = (a, b) => !b || a.score > b.score || (a.score === b.score && a.seconds < b.seconds);

export class Ghosts {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = {};
    try {
      const raw = JSON.parse(storage?.getItem(storageKey));
      if (raw && typeof raw === 'object')
        for (const c of COURSES) {
          const g = raw[c.name];
          if (
            g &&
            Number.isFinite(g.score) &&
            Number.isFinite(g.seconds) &&
            Array.isArray(g.frames) &&
            g.frames.length >= 8 &&
            g.frames.length % 4 === 0 &&
            g.frames.every(Number.isFinite)
          )
            this.data[c.name] = { score: g.score, seconds: g.seconds, color: g.color | 0, frames: g.frames };
        }
    } catch {}
  }
  get(course) {
    return this.data[COURSES[course]?.name] || null;
  }
  // Keeps the run if it beats the saved ghost. Returns true when saved.
  offer(course, run) {
    const name = COURSES[course]?.name;
    if (!name || run.frames.length < 8 || !better(run, this.data[name])) return false;
    this.data[name] = run;
    try {
      this.storage?.setItem(storageKey, JSON.stringify(this.data));
    } catch {
      return false;
    }
    return true;
  }
}
// Where the ghost is `t` seconds into its run, or null once it has finished.
export function ghostAt(frames, t, hint = 0) {
  const n = frames.length / 4;
  if (!n || t < 0 || t > frames[(n - 1) * 4] + 2) return null;
  let i = Math.min(Math.max(0, hint), n - 1);
  while (i > 0 && frames[i * 4] > t) i--;
  while (i < n - 1 && frames[(i + 1) * 4] <= t) i++;
  const a = i * 4,
    b = Math.min(i + 1, n - 1) * 4;
  const span = frames[b] - frames[a],
    f = span > 0 ? Math.min(1, Math.max(0, (t - frames[a]) / span)) : 0;
  return {
    index: i,
    x: frames[a + 1] + (frames[b + 1] - frames[a + 1]) * f,
    z: frames[a + 2] + (frames[b + 2] - frames[a + 2]) * f,
    h: frames[a + 3] + wrapAngle(frames[b + 3] - frames[a + 3]) * f,
  };
}
