// Errand runs: a timed free drive through several landmarks in turn. The
// client sets each destination with the normal route action, so this works
// the same way in solo play, split screen and network rooms.
import { landmarks, landmarkPin, dist } from '../shared/world.js';

export const STOPS = 3;
const RESEND = 1.2,
  GIVE_UP = 8,
  NEAR = 18;

export function pickStops(from, random = Math.random, count = STOPS) {
  const far = landmarks.map((_, i) => i).filter((i) => dist(landmarks[i], from) > 160);
  const pool = far.length >= count ? far : landmarks.map((_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
export function newErrand(p, time, random = Math.random, stops = pickStops(p, random)) {
  return {
    stops,
    at: 0,
    phase: 'routing',
    sent: -Infinity,
    since: time,
    startedAt: time,
    errors: p.errors,
    legs: [], // corrections on each finished leg
    pin: landmarkPin(stops[0]),
    target: null,
  };
}
export const stopName = (run) => landmarks[run.stops[run.at]]?.name ?? '';

// Advance an errand run for one frame. Returns what the caller should do:
// { type: 'route', pin } to (re)send directions, { type: 'arrived', name },
// { type: 'done', seconds, corrections }, { type: 'abort', reason } or null.
export function errandStep(run, p, time) {
  if (run.phase === 'routing') {
    if (p.destination && p.destination.road === run.pin.road) {
      run.phase = 'driving';
      run.target = { edge: p.destination.edge, s: p.destination.s };
      return null;
    }
    // Directions are refused while a correction is on screen. Wait it out.
    if (p.retry || p.completed) {
      run.since = time;
      return null;
    }
    if (time - run.since > GIVE_UP) return { type: 'abort', reason: 'No route to ' + stopName(run) + '.' };
    if (time - run.sent > RESEND) {
      run.sent = time;
      return { type: 'route', pin: run.pin };
    }
    return null;
  }
  if (p.course >= 0) return { type: 'abort', reason: 'A lesson started.' };
  if (p.destination) {
    if (p.destination.road !== run.pin.road) return { type: 'abort', reason: 'You picked another route.' };
    // The route may be planned again after a missed turn. Follow the latest.
    run.target = { edge: p.destination.edge, s: p.destination.s };
    return null;
  }
  const t = run.target;
  if (!t || p.edge !== t.edge || Math.abs(p.s - t.s) > NEAR)
    return { type: 'abort', reason: 'The route was ended.' };
  const name = stopName(run),
    corrections = Math.max(0, p.errors - run.errors);
  run.legs.push(Math.max(0, corrections - run.legs.reduce((a, b) => a + b, 0)));
  run.at++;
  if (run.at >= run.stops.length) {
    run.phase = 'done';
    return {
      type: 'done',
      seconds: time - run.startedAt,
      corrections,
      name,
    };
  }
  run.phase = 'routing';
  run.since = time;
  run.sent = -Infinity;
  run.pin = landmarkPin(run.stops[run.at]);
  return { type: 'arrived', name };
}
