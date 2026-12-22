// Lifetime driving stats and badges. Stored only in this browser.
import { COURSES, DISTRICTS } from '../shared/world.js';
import { DAILY_STREAK } from './daily.js';

const storageKey = 'sunline.progress.v1';
export const STREAK = 20;
export const TRIP_MILES = 10;
export const SIRENS = 3;
export const BADGES = [
  { id: 'permit', icon: 'school', name: 'Learner’s permit', desc: 'Finish your first lesson.' },
  { id: 'spotless', icon: 'shield', name: 'Spotless', desc: 'Earn three stars on a lesson.' },
  { id: 'rain', icon: 'light', name: 'Wet weather pro', desc: 'Finish a lesson in the rain.' },
  {
    id: 'streak',
    icon: 'check',
    name: 'Smooth operator',
    desc: 'Clear ' + STREAK + ' junctions in a row without a correction.',
  },
  { id: 'explorer', icon: 'map', name: 'Explorer', desc: 'Drive through all seven districts.' },
  { id: 'miles', icon: 'route', name: 'Road trip', desc: 'Drive ' + TRIP_MILES + ' miles in total.' },
  { id: 'friends', icon: 'group', name: 'Carpool', desc: 'Drive a mile with friends on screen or online.' },
  { id: 'errand', icon: 'flag', name: 'Errand runner', desc: 'Finish an errand run across town.' },
  {
    id: 'siren',
    icon: 'siren',
    name: 'Clear the way',
    desc: 'Make way for ' + SIRENS + ' ambulances.',
  },
  { id: 'daily', icon: 'sun', name: 'Regular', desc: 'Finish the daily drive three days in a row.' },
  { id: 'scholar', icon: 'book', name: 'Road scholar', desc: 'Answer every quiz question correctly.' },
  { id: 'graduate', icon: 'trophy', name: 'Graduate', desc: 'Pass the Downtown test.' },
  { id: 'honor', icon: 'star', name: 'Honor roll', desc: 'Earn three stars on every lesson.' },
];
// Best scores are stored by lesson position. Saves made before lessons had
// names on record used this order, so map them across when lessons move.
const legacyOrder = ['Coastal basics', 'School run', 'Island crossing', 'Downtown test'];
export function lessonRecords(raw) {
  const order =
    Array.isArray(raw?.order) && raw.order.every((n) => typeof n === 'string') ? raw.order : legacyOrder;
  const pick = (list, valid) =>
    COURSES.map((c) => {
      const n = Array.isArray(list) ? list[order.indexOf(c.name)] : null;
      return valid(n) ? n : null;
    });
  const best = pick(raw?.best, (n) => Number.isInteger(n) && n > 0 && n <= 100);
  const stars = pick(raw?.stars, (n) => Number.isInteger(n) && n >= 1 && n <= 3);
  // Scores saved before stars existed get an estimate from the best score.
  best.forEach((n, i) => {
    if (n && !stars[i]) stars[i] = n === 100 ? 3 : n >= 85 ? 2 : 1;
  });
  return { best, stars, order: COURSES.map((c) => c.name) };
}
const blank = () => ({
  miles: 0,
  junctions: 0,
  lessons: 0,
  friendMiles: 0,
  quizBest: 0,
  errands: 0,
  errandBest: 0,
  sirens: 0,
  districts: [],
  badges: {},
});
const count = (n) => (Number.isFinite(n) && n >= 0 && n < 1e7 ? n : 0);

export class Progress {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = blank();
    this.dirty = false;
    this.lastSave = 0;
    this.listeners = [];
    try {
      const raw = JSON.parse(storage?.getItem(storageKey));
      if (raw && typeof raw === 'object') {
        for (const k of ['miles', 'junctions', 'lessons', 'friendMiles', 'quizBest', 'errands', 'errandBest', 'sirens'])
          this.data[k] = count(raw[k]);
        if (Array.isArray(raw.districts))
          this.data.districts = raw.districts.filter((d) => DISTRICTS.includes(d));
        if (raw.badges && typeof raw.badges === 'object')
          for (const b of BADGES) if (raw.badges[b.id]) this.data.badges[b.id] = true;
      }
    } catch {}
  }
  onUnlock(fn) {
    this.listeners.push(fn);
  }
  has(id) {
    return !!this.data.badges[id];
  }
  get earned() {
    return BADGES.filter((b) => this.has(b.id)).length;
  }
  unlock(id) {
    if (this.has(id)) return;
    const badge = BADGES.find((b) => b.id === id);
    if (!badge) return;
    this.data.badges[id] = true;
    this.save(true);
    for (const fn of this.listeners) fn(badge);
  }
  save(now = false, time = Date.now()) {
    this.dirty = true;
    // Driving updates arrive every frame. Write them at most every few seconds.
    if (!now && time - this.lastSave < 4000) return;
    this.flush(time);
  }
  flush(time = Date.now()) {
    if (!this.dirty) return;
    this.dirty = false;
    this.lastSave = time;
    try {
      this.storage?.setItem(storageKey, JSON.stringify(this.data));
    } catch {}
  }
  // Called each frame for each local driver. `track` keeps per-driver
  // counters so a new drive, which resets the car's totals, is never subtracted.
  drive(track, p, others, time) {
    const d = this.data;
    const step = (key, value, most) => {
      const before = track[key];
      track[key] = value;
      if (before === undefined || !Number.isFinite(value)) return 0;
      const delta = value < before ? value : value - before;
      // Ignore jumps such as joining a room mid-drive.
      return delta > 0 && delta <= most ? delta : 0;
    };
    const miles = step('miles', p.miles, 0.5),
      cleared = step('clean', p.clean, 2),
      yields = step('yields', p.yields, 1);
    if (miles || cleared || yields) {
      d.miles += miles;
      d.junctions += cleared;
      d.sirens += yields;
      if (others) d.friendMiles += miles;
      this.save(false, time);
    }
    for (const area of p.visited || [])
      if (!d.districts.includes(area)) {
        d.districts.push(area);
        this.save(false, time);
      }
    if (d.districts.length >= DISTRICTS.length) this.unlock('explorer');
    if (d.miles >= TRIP_MILES) this.unlock('miles');
    if (d.friendMiles >= 1) this.unlock('friends');
    if (d.sirens >= SIRENS) this.unlock('siren');
    if (p.streak >= STREAK) this.unlock('streak');
  }
  lesson(p, stars, bestStars) {
    this.data.lessons++;
    this.save(true);
    this.unlock('permit');
    if (stars === 3) this.unlock('spotless');
    if (p.rain) this.unlock('rain');
    if (COURSES[p.course]?.exam) this.unlock('graduate');
    if (COURSES.every((_, i) => bestStars[i] === 3)) this.unlock('honor');
  }
  // Returns the previous best time in seconds, or 0 for a first run.
  errand(seconds) {
    const before = this.data.errandBest;
    this.data.errands++;
    if (!before || seconds < before) this.data.errandBest = seconds;
    this.save(true);
    this.unlock('errand');
    return before;
  }
  // `streak` is how many days in a row the daily drive has been finished.
  daily(streak) {
    if (streak >= DAILY_STREAK) this.unlock('daily');
  }
  quiz(correct, total) {
    if (correct > this.data.quizBest) {
      this.data.quizBest = correct;
      this.save(true);
    }
    if (correct === total) this.unlock('scholar');
  }
}
