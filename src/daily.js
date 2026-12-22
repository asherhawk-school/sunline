// The daily drive: three landmarks, the weather and the light, chosen from the
// date. Everyone on the same version of the game gets the same drive each day.
import { START, SPAWN, position, rng } from '../shared/world.js';
import { pickStops } from './errands.js';

const storageKey = 'sunline.daily.v1';
const KEEP = 60; // days of results to remember
export const DAILY_STREAK = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const validKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
const pad = (n) => String(n).padStart(2, '0');
// Days change at the player's own midnight.
export const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export function dayBefore(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12));
}
export function dayName(key) {
  const [, m, d] = key.split('-').map(Number);
  return MONTHS[m - 1] + ' ' + d;
}
function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
export function dailyDrive(key) {
  const seed = hash('sunline ' + key),
    random = rng(seed);
  for (let i = 0; i < 4; i++) random();
  return {
    key,
    seed: seed % 100000,
    rain: random() < 0.35,
    sky: ['day', 'dusk', 'night'][Math.floor(random() * 3)],
    stops: pickStops(position(START, START.len - SPAWN), random),
  };
}
// Safe driving counts first. Time only separates equally clean runs.
export const cleaner = (a, b) =>
  !b || a.corrections < b.corrections || (a.corrections === b.corrections && a.seconds < b.seconds);
const validResult = (r) =>
  r &&
  Number.isFinite(r.seconds) &&
  r.seconds > 0 &&
  Array.isArray(r.legs) &&
  r.legs.length > 0 &&
  r.legs.length < 10 &&
  r.legs.every((n) => Number.isInteger(n) && n >= 0);
const total = (legs) => legs.reduce((a, b) => a + b, 0);

export class DailyLog {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.results = {};
    this.last = '';
    this.streak = 0;
    this.best = 0;
    try {
      const raw = JSON.parse(storage?.getItem(storageKey));
      if (raw && typeof raw === 'object') {
        for (const [k, r] of Object.entries(raw.results || {}))
          if (validKey(k) && validResult(r))
            this.results[k] = { seconds: r.seconds, legs: [...r.legs], corrections: total(r.legs) };
        if (validKey(raw.last) && Number.isInteger(raw.streak) && raw.streak > 0) {
          this.last = raw.last;
          this.streak = raw.streak;
          this.best = Math.max(raw.streak, Number.isInteger(raw.best) ? raw.best : 0);
        }
      }
    } catch {}
  }
  get(key) {
    return this.results[key] || null;
  }
  // The streak still stands until a whole day is missed.
  streakOn(key) {
    return this.last === key || this.last === dayBefore(key) ? this.streak : 0;
  }
  finish(key, seconds, legs) {
    const result = { seconds, legs: [...legs], corrections: total(legs) },
      before = this.get(key);
    const record = cleaner(result, before);
    if (record) this.results[key] = result;
    // A clock set back in time never shortens or extends a streak.
    if (key > this.last) {
      this.streak = this.last && this.last === dayBefore(key) ? this.streak + 1 : 1;
      this.last = key;
      this.best = Math.max(this.best, this.streak);
    }
    const keys = Object.keys(this.results).sort();
    for (const k of keys.slice(0, -KEEP)) delete this.results[k];
    try {
      this.storage?.setItem(
        storageKey,
        JSON.stringify({ results: this.results, last: this.last, streak: this.streak, best: this.best })
      );
    } catch {}
    return { ...result, record, before };
  }
}
export const legMark = (n) => (n === 0 ? '🟩' : n === 1 ? '🟨' : '🟥');
export const skyName = { day: 'Day', dusk: 'Golden hour', night: 'Night' };
export function shareText(drive, result, streak, time) {
  const n = result.corrections;
  return [
    'Sunline Daily · ' + dayName(drive.key),
    skyName[drive.sky] + (drive.rain ? ', rain' : ', dry'),
    result.legs.map(legMark).join('') +
      ' ' +
      time +
      ' · ' +
      (n ? n + ' correction' + (n === 1 ? '' : 's') : 'no corrections'),
    ...(streak > 1 ? [streak + '-day streak'] : []),
  ].join('\n');
}
