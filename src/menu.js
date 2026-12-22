import { icon, key, escapeHTML as esc } from './icons.js';
import { drawMap, mapTarget } from './map.js';
import {
  COURSES,
  edges,
  roads,
  PRESETS,
  district,
  planTrip,
  landmarks,
  landmarkPin,
  makeTurn,
  ENTRY,
  PLATE,
} from '../shared/world.js';
import { parkingAt } from '../shared/simulation.js';
import { rules, questions, sources } from './lessons.js';
import { BADGES } from './progress.js';
import { clock } from './hud.js';
import { ACTIONS, keyLabel } from './keys.js';
import { dailyDrive, dayKey, dayName, skyName, shareText } from './daily.js';
import { drawPlate } from './scene/art.js';

// Fisher–Yates. Each attempt asks the questions, and their choices, in a new order.
function shuffled(n) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const tabs = [
  ['pause', 'wheel', 'Drive'],
  ['courses', 'school', 'Lessons'],
  ['map', 'map', 'Map'],
  ['multiplayer', 'group', 'Multiplayer'],
  ['guide', 'book', 'Guide'],
  ['settings', 'settings', 'Settings'],
];
// Pages without their own tab, and the tab they belong to.
export const tabHome = { daily: 'courses', card: 'courses' };
const cta = (id, label, symbol = 'arrow', klass = 'primary', attr = '') =>
  `<button data-do="${id}" class="${klass}" ${attr}>${symbol ? icon(symbol, 19) : ''}${label}</button>`;
const header = (title, desc = '') =>
  `<h2>${title}</h2>${desc ? '<p class="lede">' + desc + '</p>' : ''}`;
const control = (str, txt) =>
  '<div class="control"><div>' +
  str.split(' ').map(key).join('') +
  '</div><span>' +
  txt +
  '</span></div>';
const marks = (legs) =>
  '<span class="marks" aria-hidden="true">' +
  legs.map((n) => '<i class="m' + Math.min(n, 2) + '"></i>').join('') +
  '</span>';
const fixes = (n) => (n ? n + ' correction' + (n === 1 ? '' : 's') : 'no corrections');
const stat = (val, desc) => `<div class="stat"><b>${val}</b><small>${desc}</small></div>`;
const source = (i) =>
  i === null
    ? ''
    : '<a target="_blank" rel="noreferrer" href="' + sources[i][1] + '">DMV handbook ↗</a>';
const controls = (k, i, split = false) => {
  return [
    [k.belt, 'Buckle seat belt'],
    [k.gas, 'Accelerate'],
    [k.brake, 'Brake'],
    [k.steer, 'Steer'],
    [k.left + ' ' + k.right, 'Left / right signal'],
    [k.reverse, 'Drive / reverse at rest'],
    [k.park, 'Parking brake'],
    [k.camera, 'Change camera'],
    [k.glance, 'Look left / right'],
    [k.rear, 'Look behind'],
    [k.lights, 'Low beams and wipers'],
    ...(split
      ? []
      : [
          ['Space', 'Brake'],
          ['Backspace', 'Retry approach'],
        ]),
  ]
    .map((c) => control(...c))
    .join('');
};
export class Menu {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('modal');
    this.tab = '';
    this.player = 0;
    this.sub = 'controls';
    this.newQuiz();
    this.error = '';
    this.busy = false;
    this.selected = null;
    this.suggestedCode = '';
    this.listKey = '';
    this.dailyResult = null;
  }
  newQuiz() {
    this.quiz = 0;
    this.answer = -1;
    this.correct = 0;
    this.order = shuffled(questions.length);
    this.choices = questions.map((q) => shuffled(q[1].length));
  }
  open(tab, i = 0) {
    if (this.busy) return;
    if (!this.tab) this.app.pause(true);
    this.player = Number(i) || 0;
    this.selected = null;
    this.tab = tab;
    if (tab === 'card') this.app.cardPhoto = this.app.carPhoto();
    this.error = '';
    this.listKey = '';
    if (tab === 'guide') this.sub = 'controls';
    this.rebinding = null;
    this.keyNote = '';
    this.render();
  }
  close() {
    if (this.busy) {
      this.app.abortRoom();
      this.busy = false;
    }
    this.tab = '';
    this.dailyResult = null;
    this.rebinding = null;
    this.el.innerHTML = '';
    this.app.pause(false);
  }
  render(keep = false) {
    if (!this.tab) return;
    const scroll = keep ? this.el.querySelector('.scroll')?.scrollTop || 0 : 0;
    const p = this.app.person(this.player) || this.app.person();
    if (!p) return;
    const main = this[this.tab](p);
    this.el.innerHTML = `<div class="shade" data-do="close"></div>
      <div class="dialog ${this.tab === 'map' ? 'mapdialog' : ''}" role="dialog" aria-modal="true" aria-label="Sunline menu">
        <div class="tabbar">
          ${tabs.map(([tab, ic, name]) => `<button class="tab ${(tabHome[this.tab] ?? this.tab) === tab ? 'active' : ''}" title="${name}" aria-label="${name}" data-do="${tab}">${icon(ic, 18)}<span>${name}</span></button>`).join('')}
          <button class="x" title="Resume (Esc)" data-do="close" aria-label="Close menu">${icon('close', 21)}</button>
        </div>
        <div class="scroll"><main>${main}</main></div>
      </div>`;
    this.el.querySelector('.scroll').scrollTop = scroll;
    this.updateMap();
    this.el.querySelector('.fullmap')?.addEventListener('click', (ev) => {
      const dest = mapTarget(ev.currentTarget, ev);
      if (dest) {
        this.selected = dest;
        this.render(true);
      }
    });
    this.updateRoster(true);
    this.cardFields();
    if (this.tab === 'multiplayer') {
      const code = this.el.querySelector('#roomcode');
      code?.addEventListener('input', () => {
        code.value = code.value
          .toUpperCase()
          .replace(/[^A-Z2-9]/g, '')
          .slice(0, 6);
      });
      code?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.app.command('join');
      });
    }
  }
  // Name and plate boxes update the car, preview and card while typing.
  cardFields() {
    const q = (sel) => this.el.querySelector(sel),
      plate = q('#plate'),
      name = q('#cardname'),
      sheet = q('.drivercard'),
      preview = q('.platepreview');
    const paint = () => {
      if (preview) drawPlate(preview.getContext('2d'), this.app.saved.plate);
      if (sheet) this.app.paintCard(sheet);
    };
    plate?.addEventListener('input', () => {
      plate.value = plate.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
      this.app.setPlate(plate.value);
      paint();
    });
    name?.addEventListener('input', () => {
      this.app.setName(name.value);
      paint();
    });
    paint();
  }
  updateMap() {
    if (this.tab !== 'map') return;
    const p = this.app.person(this.player) || this.app.person(),
      c = this.el.querySelector('.fullmap');
    if (!p || !c) return;
    if (this.pinSerial !== (this.app.state.pin?.id ?? 0)) {
      this.render(true);
      return;
    }
    let preview = p;
    if (this.selected) {
      const trip = planTrip(p, this.selected);
      if (trip) preview = { ...p, ...trip };
    }
    drawMap(c, preview, this.app.state, false);
  }
  updateRoster(force = false) {
    if (this.tab !== 'multiplayer' || !this.app.room) return;
    const people = this.app.state.players,
      el = this.el.querySelector('.roster');
    if (!el) return;
    const mark = people
      .map((p) => [p.id, p.color, p.name, p.score, p.clean, p.away, p.belt, p.retry, p.completed])
      .join();
    if (mark === this.listKey && !force) return;
    this.listKey = mark;
    el.innerHTML =
      `<h3>Drivers · ${people.length} / 8</h3>` +
      people
        .map(
          (p) => `
      <div class="driver"><i style="background:${PRESETS[p.color]}"></i><b>${esc(p.name)}${p.id === this.app.room.id ? ' (you)' : ''}</b>
      <small>${p.away ? 'In menu' : p.completed ? 'Finished' : p.retry ? 'Reviewing' : p.belt ? 'Driving' : 'Getting ready'}</small><span>${p.clean} clear</span><strong>${p.score} pts</strong></div>`
        )
        .join('');
  }
  pause(p) {
    const app = this.app;
    return `<div class="topcopy"><div><div class="eyebrow">${app.room ? 'ROOM ' + app.room.code : app.split ? 'SPLIT SCREEN' : 'PAUSED'} · ${district(p)}</div>
        <h2>${p.course >= 0 ? COURSES[p.course].name : 'Free drive'}</h2></div>
        ${cta('close', 'Resume', 'play')}</div>
      <div class="stats">${stat(p.score, 'Drive score')}${stat(p.miles.toFixed(2) + ' mi', 'Distance')}${stat(p.clean, 'Junctions cleared')}${stat(p.visited.length + ' / 7', 'Districts visited')}</div>
      <div class="section-title"><h3>Drive log</h3><span>${p.errors} correction${p.errors === 1 ? '' : 's'}</span></div>
      <div class="log">
      ${
        p.history.length
          ? p.history
              .slice(0, 5)
              .map(
                (t) =>
                  `<div class="event"><strong>−${t.points}</strong><div><b>${esc(t.reason)}</b><small>${esc(t.detail)}</small></div></div>`
              )
              .join('')
          : `<div class="no-errors">${icon('shield', 28)}<div><b>${p.clean ? 'Clean drive' : 'Ready to practice'}</b>
        <small>${p.clean ? 'No corrections on this drive.' : 'Explore on your own or pick a lesson with turn-by-turn guidance.'}</small></div></div>`
      }</div>
      <div class="actions">${cta('recover', 'Retry approach', 'reset', 'secondary')}${cta('courses', 'Choose a lesson', 'school', 'secondary')}${cta('guide', 'View controls', 'keyboard', 'secondary')}</div>
      <p class="footnote">${app.room ? 'Your car is temporarily out of play while this menu is open. The room keeps driving.' : 'Practice selected California driving rules. For real driving, use the DMV handbook and supervised instruction.'}</p>`;
  }
  courses(p) {
    const app = this.app;
    return `${header('Driving school', 'Practice stops, turns and parking. Correct mistakes by repeating the approach. A mistake on the final test restarts that drive.')}
      ${this.dailyCard()}
      <div class="courses">${COURSES.map((c, i) => {
        const m = app.saved.best[i],
          last = edges[c.path.at(-1)];
        let length = c.start;
        for (let j = 1; j < c.path.length; j++) {
          const e = edges[c.path[j]],
            turn = makeTurn(edges[c.path[j - 1]], e);
          length += turn.len - 2 * ENTRY + (e === last ? parkingAt(e) : e.len);
        }
        const miles = length / 1609.344;
        return `<button data-do="course" data-value="${i}" class="course" style="--accent:${c.exam ? '#c69fff' : ['#63ebbe', '#ffcf56', '#71caff', '#ff9d7a', '#9be56f', '#ff8585'][i % 6]}">
          <div class="course-head"><span>0${i + 1}</span><small>${c.skill}</small>${icon(m ? 'trophy' : 'arrow', 19)}</div>
          <b>${c.name}</b>
          <p>${c.desc}</p>
          <div class="course-foot">${c.path.length - 1} junctions · ${miles.toFixed(1)} mi${m ? ' · Best ' + m : ''}${m ? '<span class="minis" role="img" aria-label="' + (app.saved.stars[i] || 1) + ' of 3 stars">' + [1, 2, 3].map((n) => '<i class="' + (n <= (app.saved.stars[i] || 1) ? 'on' : '') + '">' + icon('star', 13) + '</i>').join('') + '</span>' : ''}</div>
        </button>`;
      }).join('')}</div>
      <div class="section-title"><span>${app.saved.best.filter((x) => x).length} of ${COURSES.length} completed on this device</span>
      <div class="mapactions">${cta('errand', 'Errand run', 'flag', 'secondary')}${cta('drive', p.course >= 0 ? 'Return to free drive' : 'New free drive', 'wheel', 'secondary')}</div></div>
      ${app.split ? '<p class="footnote">Starting a lesson puts both drivers on the same route. Scores are individual.</p>' : ''}
      <p class="footnote">Choosing a new drive starts a fresh score. Use the map to navigate without a test. An errand run times a drive to three random landmarks${app.progress.data.errandBest ? ' · Best ' + clock(app.progress.data.errandBest) : ''}.</p>
      ${this.progressView()}`;
  }
  dailyCard() {
    const app = this.app,
      key = dayKey(),
      drive = dailyDrive(key),
      mine = app.dailies.get(key),
      streak = app.dailies.streakOn(key);
    return `<section class="daily">
        <span class="daily-icon">${icon('sun', 26)}</span>
        <div class="daily-text"><div class="eyebrow">Daily drive · ${dayName(key)}</div>
          <b>${drive.stops.map((n) => landmarks[n].name).join(' <i>→</i> ')}</b>
          <small>${skyName[drive.sky]} · ${drive.rain ? 'Rain' : 'Dry'}${streak ? ' · ' + streak + '-day streak' : ''}</small>
          ${mine ? `<small class="daily-best">${marks(mine.legs)} Best ${clock(mine.seconds)} · ${fixes(mine.corrections)}</small>` : ''}</div>
        <div class="mapactions">${app.room ? '<small>Leave the room to play it.</small>' : (mine ? cta('daily', 'Result', '', 'secondary') : '') + cta('dailyStart', mine ? 'Drive again' : 'Start', 'play')}</div>
      </section>`;
  }
  // The result just driven, or the best one from today.
  dailyView() {
    if (this.dailyResult) return this.dailyResult;
    const drive = dailyDrive(dayKey()),
      best = this.app.dailies.get(drive.key);
    return best && { drive, ...best };
  }
  dailyText() {
    const r = this.dailyView();
    return r && shareText(r.drive, r, this.app.dailies.streakOn(r.drive.key), clock(r.seconds));
  }
  daily() {
    const r = this.dailyView(),
      log = this.app.dailies;
    if (!r) return header('Daily drive', 'Finish today’s drive to see your result.') + this.dailyCard();
    const streak = log.streakOn(r.drive.key),
      best = log.get(r.drive.key);
    const note = !this.dailyResult
      ? 'Your best run today.'
      : !r.before
        ? 'First finish today. Drive it again to beat this.'
        : r.record
          ? 'New best. Before: ' + clock(r.before.seconds) + ' with ' + fixes(r.before.corrections) + '.'
          : 'Your best today is ' + clock(best.seconds) + ' with ' + fixes(best.corrections) + '.';
    return `${header('Daily drive · ' + dayName(r.drive.key), note)}
      <div class="stats">${stat(clock(r.seconds), 'Time')}${stat(r.corrections, 'Corrections')}${stat(streak, streak === 1 ? 'Day in a row' : 'Days in a row')}${stat(log.best, 'Best streak')}</div>
      <ol class="legs">${r.legs.map((n, i) => `<li>${marks([n])}<b>${landmarks[r.drive.stops[i]].name}</b><small>${n ? fixes(n) : 'Clean'}</small></li>`).join('')}</ol>
      <pre class="sharetext">${esc(this.dailyText())}</pre>
      <p class="footnote" id="dailyhint" aria-live="polite">Everyone with this version of Sunline gets the same stops, weather and light today. A new drive starts at midnight.</p>
      <div class="actions">${cta('dailyCopy', 'Copy result', 'copy')}${this.app.room ? '' : cta('dailyStart', 'Drive again', 'reset', 'secondary')}${cta('courses', 'Lessons', 'school', 'secondary')}</div>`;
  }
  card() {
    const app = this.app;
    return `${header('Driver card', 'A souvenir of your progress. Save it as a picture to share.')}
      <canvas class="drivercard" role="img" aria-label="Driver card for ${esc(app.saved.name)}, plate ${esc(app.saved.plate)}"></canvas>
      <div class="fields"><label>Name<input autocomplete="off" id="cardname" maxlength="14" placeholder="Driver" value="${esc(app.saved.name)}"></label>
        <label>License plate<input autocomplete="off" autocapitalize="characters" spellcheck="false" id="plate" maxlength="7" placeholder="${PLATE}" value="${esc(app.saved.plate)}"></label></div>
      <div class="actions">${cta('cardSave', 'Save picture', 'camera')}${cta('courses', 'Back to lessons', 'school', 'secondary')}</div>`;
  }
  progressView() {
    const pr = this.app.progress,
      d = pr.data;
    return `<div class="section-title"><h3>${icon('trophy', 20)}Your progress</h3><span>${pr.earned} of ${BADGES.length} badges</span></div>
      <div class="stats career">${stat(d.miles.toFixed(1) + ' mi', 'Driven')}${stat(Math.round(d.junctions), 'Junctions cleared')}${stat(d.lessons, 'Lessons finished')}${stat(d.districts.length + ' / 7', 'Districts seen')}</div>
      <div class="badges">${BADGES.map((b) => {
        const got = pr.has(b.id);
        return `<div class="badgecard ${got ? 'got' : ''}" aria-label="${b.name}${got ? ', earned' : ', locked'}"><span class="badge-icon">${icon(got ? b.icon : 'lock', 20)}</span><div><b>${b.name}</b><small>${b.desc}</small></div></div>`;
      }).join('')}</div>
      <div class="actions">${cta('card', 'View driver card', 'person', 'secondary')}</div>
      <p class="footnote">Progress is saved in this browser only.</p>`;
  }
  map(p) {
    const r = roads[this.selected?.road],
      app = this.app,
      group = app.split || app.room;
    const pin = app.state.pin,
      mine = pin?.owner === p.id;
    const enrolled = pin && p.destination?.pin === pin.id;
    const name = landmarks[this.selected?.landmark]?.name;
    const locked = p.retry || p.completed;
    this.pinSerial = pin?.id ?? 0;
    const selected = r && name ? name : r ? r.name : edges[p.edge].name;
    const errand = app.views[this.player]?.errand;
    const actions = r
      ? (group && (!pin || mine)
          ? cta('share', mine ? 'Move flag' : 'Meet here', 'flag', 'secondary')
          : '') + cta('navigate', errand ? 'Route here instead' : 'Start route', 'route')
      : errand
        ? cta('errandEnd', errand.daily ? 'End daily drive' : 'End errands', 'close', 'secondary')
        : cta('errand', 'Errand run', 'flag', 'secondary') +
          (p.route.length
            ? cta('cancel', 'End route', 'close', 'secondary')
            : cta('close', 'Keep driving', 'arrow', 'secondary'));
    return `<div class="section-title maphead"><div>${header('Solara Bay')}</div>
      <span>${app.split ? 'Driver ' + (this.player + 1) + ' · ' : ''}${p.visited.length} of 7 districts explored</span></div>
      <p class="lede">${errand ? (errand.daily ? 'Daily drive' : 'Errand run') + ' · stop ' + (errand.at + 1) + ' of ' + errand.stops.length + '. Picking another route ends the run.' : locked ? 'Finish reviewing your drive before starting a route.' : p.course >= 0 ? 'Choosing a new route ends this lesson.' : group && !pin ? 'Pick a destination and select “Meet here” to invite other drivers.' : pin && !enrolled ? 'Join the meeting route or choose your own destination.' : 'Pick a street or landmark to preview directions.'}</p>
      ${
        pin
          ? `<div class="meetbar">${icon('flag', 21)}<div><b>${esc(pin.name)} · ${roads[pin.road].name}</b><small>${enrolled ? 'Following the meeting route' : 'Shared meeting point'}</small></div>
        ${!locked && !enrolled ? cta('joinPin', 'Join route', 'route', 'secondary', 'data-value="' + pin.id + '"') : ''}
        ${mine ? cta('clearPin', 'Remove flag', 'close', 'secondary', 'data-value="' + pin.id + '"') : ''}
        </div>`
          : ''
      }
      <div class="chart"><canvas role="img" aria-label="Road map of Solara Bay. Select a street for directions." class="fullmap"></canvas>
      <div class="north">N ↑</div></div>
      <div class="section-title mapfoot"><div><b>${selected}</b>
        <small>${r ? (name ? r.name + ' · ' : '') + r.limit + ' mph' + (r.school ? ' · School zone' : '') : 'Current street · ' + district(p)}</small></div>
        <div class="mapactions">${locked ? cta('close', 'Back', 'arrow', 'secondary') : actions}</div>
      </div>
      <details class="places"><summary>${icon('pin', 16)} Choose a landmark ${icon('down', 16)}</summary>
        <div>${landmarks.map((l, i) => cta('landmark', l.name, '', 'secondary', 'data-value="' + i + '"')).join('')}</div>
      </details>`;
  }
  multiplayer(p) {
    const app = this.app;
    if (app.room) {
      return (
        header(
          'Room ' + app.room.code,
          'Share your code with drivers on this server. Keep the server running while you play.'
        ) +
        `
        <div class="room"><b>${app.room.code}</b>${cta('copy', 'Copy invite link', 'copy', 'secondary')}</div>
        <p class="footnote" id="copyhint">${['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? 'This address works on this computer only. To invite another device, use the server’s LAN or public address.' : 'Anyone with this link can join while the room is open.'}</p>
        <div class="roster"></div><div class="actions">${cta('close', 'Drive together', 'play')}${cta('leave', 'Leave room', 'close', 'secondary')}</div>`
      );
    }
    const isFile =
      location.protocol === 'file:' ||
      (!import.meta.env.DEV && !document.querySelector('meta[name="sunline-host"]'));
    const busy = this.busy ? 'disabled' : '';
    return `${header('Multiplayer', 'Share the streets, watch each other’s signals and compare safe-driving scores.')}
      <section class="box">
        <div class="section-title"><h3>${icon('split', 22)}Split screen</h3>${app.split ? cta('solo', 'End split screen', 'close', 'secondary') : cta('split', 'Start two-player', 'play', 'primary')}</div>
        <div class="split-guide">
          <div><b>Driver 1</b> ${key(app.binds0.belt)} Belt · ${key(app.binds0.gas + app.binds0.steer.split(' ')[0] + app.binds0.brake + app.binds0.steer.split(' ')[1])} Drive · ${key(app.binds0.left)} ${key(app.binds0.right)} Signals</div>
          <div><b>Driver 2</b> ${key('↵')} Belt · ${key('↑←↓→')} Drive · ${key(',')} ${key('.')} Signals</div>
        </div>
        <p class="footnote">Two players, one keyboard. Starting split screen begins a new free drive.</p>
      </section>
      <section class="box"><h3>${icon('globe', 22)}Online rooms <small>Up to 8 players</small></h3>
        ${
          isFile
            ? `<p class="lede">Online rooms run on the Sunline server. Open the hosted game to create or join a room.</p>
          <div class="actions"><a class="secondary" href="http://127.0.0.1:3000/" target="_blank" rel="noreferrer">Open local server ↗</a></div>
          <p class="footnote">Start the server using the included launcher or run <code>npm start</code> in the project folder. Split screen works offline.</p>`
            : `<div class="fields"><label>Driver name<input autocomplete="off" id="drivername" maxlength="14" placeholder="Driver" value="${esc(app.saved.name)}"></label>
          ${cta('create', 'Create room', 'group', 'primary', busy)}</div>
          <div class="fields"><label>Room code<input autocapitalize="characters" autocomplete="off" id="roomcode" placeholder="6 letters or numbers" maxlength="6" value="${esc(this.suggestedCode)}"></label>
          ${cta('join', 'Join room', 'arrow', 'secondary', busy)}</div>
          <p class="footnote">All drivers need the same server address. New rooms use your current ${app.saved.rain ? 'rainy' : 'sunny'} conditions. Joining starts a fresh drive.</p>`
        }
        <div class="error" role="status">${esc(this.busy ? 'Connecting…' : this.error)}</div>
      </section>`;
  }
  guide() {
    return `${header('Driver’s guide')}
      <div class="subtabs">${[
        ['controls', 'Controls'],
        ['rules', 'Road rules'],
        ['quiz', 'Quick quiz'],
      ]
        .map(
          ([k, v]) =>
            '<button data-do="sub" class="' +
            (k === this.sub ? 'active' : '') +
            '" data-value="' +
            k +
            '">' +
            v +
            '</button>'
        )
        .join('')}</div>
      ${
        this.sub === 'controls'
          ? this.controls()
          : this.sub === 'rules'
            ? '<p class="lede">Selected California rules and safe-driving habits. Expand a topic for an explanation and the source.</p><div class="rules">' +
              rules
                .map(
                  ([ic, t, d, i]) => `
          <details><summary>${icon(ic, 19)} ${t} ${icon('down', 17)}</summary><p>${d} ${source(i)}</p></details>`
                )
                .join('') +
              '</div>'
            : this.quizView()
      }`;
  }
  controls() {
    const split = this.app.split;
    return `<p class="lede">Buckle up, check for traffic, then press the gas. With turn assist on, signal at least 100 ft ahead. Slow before entering and the wheel follows your signal. Tap the same signal to cancel.</p>
      <div class="controlgrid ${split ? 'twos' : ''}">
      ${split ? [0, 1].map((i) => '<div><h3>Driver ' + (i + 1) + '</h3>' + controls(this.app.bindsOf(i), i, true) + '</div>').join('') : controls(this.app.binds0, 0)}
      </div>
      <div class="hotkeys">${control(split ? '1 2' : 'M', split ? 'Driver maps' : 'Map')}${control('G', 'Lessons')}${control('V', 'Sound')}${control('H', 'Guide')}${control('Esc', 'Menu')}${control('O', 'Photo mode')}</div>
      <div class="section-title"><h3>${icon('gamepad', 20)} Controller</h3><span>${split ? 'First controller is Driver 1' : 'Xbox, PlayStation and most USB pads'}</span></div>
      <div class="controlgrid pad">${[
        ['RT', 'Accelerate (pressure sensitive)'],
        ['LT', 'Brake (pressure sensitive)'],
        ['L-stick', 'Steer'],
        ['LB RB', 'Left / right signal'],
        ['A', 'Buckle up · continue'],
        ['X', 'Parking brake'],
        ['Y', 'Change camera'],
        ['▼', 'Drive / reverse at rest'],
        ['▲', 'Low beams and wipers'],
        ['R-stick', 'Look left / right / behind'],
        ['L3', 'Photo mode'],
        ['⧉', 'Map'],
        ['☰', 'Menu'],
      ]
        .map((c) => control(...c))
        .join('')}</div>
      <p class="footnote">In menus, move with the D-pad, choose with A, switch tabs with LB / RB and close with B.</p>
      <p class="footnote">In lessons, make a full stop at each stop sign, then hold the look keys in order to check left, right and left again. ${split ? 'Use B or Enter to retry for the matching player.' : 'Arrow keys also drive. Press Enter to retry after a violation.'} Stop before shifting. To finish a lesson, signal right, slow down, stop in the green curbside box and set the parking brake.</p>
      <p class="footnote">The game teaches selected rules. It does not replace supervised driving practice or the California DMV handbook.</p>`;
  }
  quizView() {
    const best = this.app.progress.data.quizBest,
      n = questions.length;
    const qi = this.order[this.quiz];
    if (qi === undefined) {
      const perfect = this.correct === n;
      return `<section class="box"><div class="eyebrow">Quiz complete${this.correct >= best ? ' · Personal best' : ''}</div><h2>${this.correct} / ${n} correct</h2><p class="lede">${perfect ? 'A perfect score. You know these rules well.' : 'Review the road rules to practice anything you missed. Your best is ' + best + ' / ' + n + '.'}</p>
      <div class="actions">${cta('quizreset', 'Try again', 'reset')}${cta('sub', 'Read the rules', 'book', 'secondary', 'data-value="rules"')}</div></section>`;
    }
    const [text, options, answer, detail, i] = questions[qi],
      order = this.choices[qi],
      right = order.indexOf(answer),
      answered = this.answer !== -1;
    return `<div class="quiz">
      <div class="section-title"><span>Question ${this.quiz + 1} of ${n}${best ? ' · Best ' + best + ' / ' + n : ''}</span><span>${this.correct} correct</span></div>
      <div class="progress"><i style="width:${(100 * (this.quiz + (answered ? 1 : 0))) / n}%"></i></div>
      <h3>${text}</h3>
      ${order.map((k, j) => `<button data-do="answer" data-value="${j}" class="answer ${answered ? (right === j ? 'yes' : this.answer === j ? 'no' : '') : ''}" ${answered ? 'disabled' : ''}><b>${'ABC'[j]}</b> ${options[k]} ${answered && right === j ? icon('check') : ''}</button>`).join('')}
      ${answered ? `<p class="explain"><strong>${this.answer === right ? 'Correct.' : 'Try to remember this.'}</strong> ${detail} ${source(i)}</p>${cta('next', this.quiz === n - 1 ? 'See results' : 'Next question')}` : ''}</div>`;
  }
  settings(p) {
    const a = this.app,
      opts = a.saved;
    const row = (text, desc, action, val) =>
      `<button class="setting" data-do="${action}" role="switch" aria-checked="${val}"><span><b>${text}</b><small>${desc}</small></span><i></i></button>`;
    return `${header('Settings')}${a.split ? '<p class="lede">Driver assists apply to both cars.</p>' : ''}
      <section class="settings-list">
        ${row('Steering assist', 'Centers your lane and steers through signaled turns.', 'assist', opts.assist)}
        ${row('Speed assist', 'Limits acceleration to the posted speed. Off during the final test.', 'limiter', opts.limiter)}
        ${a.room || a.daily || a.state.players.some((p) => p.v > 0 || p.cross) ? '<div class="setting"><span><b>Weather · ' + (p.rain ? 'Rain' : 'Sunny') + '</b><small>' + (a.room ? 'The host selects weather before creating the room.' : a.daily ? 'Set by the daily drive. Your next drive uses your own setting.' : 'Stop outside an intersection to change conditions.') + '</small></span></div>' : row('Rain practice', 'Manually switch on low beams and wipers. Allow more stopping distance.', 'rain', opts.rain)}
        ${a.room ? '' : row('Emergency vehicles', 'An ambulance passes through now and then on free drives.', 'sirens', opts.sirens)}
        ${row('Ghost car', 'Race a see-through replay of your best run in each lesson.', 'ghost', opts.ghost)}
        <div class="setting"><span><b>Time of day</b><small>${a.daily ? 'The daily drive sets this. Your choice returns with your next drive.' : 'Changes the look only, so it works in any room. Street lamps light up at night.'}</small></span>
          <div class="segmented" role="radiogroup" aria-label="Time of day">${[
            ['day', 'Day'],
            ['dusk', 'Golden hour'],
            ['night', 'Night'],
          ]
            .map(
              ([v, label]) =>
                `<button data-do="timeOfDay" data-value="${v}" role="radio" aria-checked="${opts.timeOfDay === v}" class="${opts.timeOfDay === v ? 'on' : ''}">${label}</button>`
            )
            .join('')}</div></div>
        ${row('Sound', 'Engine, indicators and feedback.', 'audio', a.sound.enabled)}
        ${a.voice.supported ? row('Spoken directions', 'Reads turns and corrections aloud with your browser’s built-in voice.', 'voice', opts.voice) : ''}
        ${row('Performance mode', 'Lower resolution and shorter drawing distance.', 'quality', opts.low)}
        ${row('Touch controls', 'On-screen steering, pedals and signals for solo and online play.', 'touch', opts.touch)}
      </section>
      <div class="section-title"><h3>Keyboard</h3><span>${a.split ? 'Driver 1 · driver 2 uses the arrow keys' : 'Choose a control, then press a key'}</span></div>
      <div class="keybinds">${ACTIONS.map(
        ([id, label]) =>
          `<button class="keybind ${this.rebinding === id ? 'listening' : ''}" data-do="rebind" data-value="${id}" aria-pressed="${this.rebinding === id}"><span>${label}</span>${this.rebinding === id ? '<kbd class="wait">…</kbd>' : key(keyLabel(a.keymap[id]))}</button>`
      ).join('')}</div>
      <p class="footnote keynote" aria-live="polite">${esc(this.keyNote || 'Arrow keys and Space always work too. Menu keys such as M, G, H and Esc stay fixed.')}</p>
      <div class="actions">${cta('keysReset', 'Reset keys', 'reset', 'secondary')}</div>
      <div class="section-title"><h3>Car color and plate</h3><span>${a.split ? 'Driver 1' : 'Sunline coupe'}</span></div>
      <div class="swatches">${PRESETS.map((c, i) => `<button data-do="paint" data-value="${i}" class="${p.color === i ? 'picked' : ''}" style="background:${c}" aria-label="${['Gold', 'Red', 'Teal', 'Blue', 'Pearl', 'Lilac', 'Graphite', 'Rose'][i]} paint">${p.color === i ? icon('tick', 19) : ''}</button>`).join('')}</div>
      <div class="platefield"><canvas class="platepreview" width="256" height="102" aria-hidden="true"></canvas>
        <label>License plate<input autocomplete="off" autocapitalize="characters" spellcheck="false" id="plate" maxlength="7" placeholder="${PLATE}" value="${esc(opts.plate)}"></label></div>
      <div class="actions">${cta('close', 'Back to the road', 'play')}${cta('camera', 'Camera · ' + ['Chase', 'Driver', 'High'][a.views[0].camera], 'camera', 'secondary')}${cta('photoOpen', 'Photo mode', 'camera', 'secondary')}</div>`;
  }
  special(cmd, value) {
    if (cmd === 'landmark') {
      this.selected = landmarkPin(Number(value));
      this.render(true);
      return true;
    }
    if (cmd === 'sub') this.sub = value;
    else if (cmd === 'answer' && this.answer === -1 && this.order[this.quiz] !== undefined) {
      const qi = this.order[this.quiz];
      this.answer = Number(value);
      if (this.choices[qi][this.answer] === questions[qi][2]) this.correct++;
    } else if (cmd === 'next' && this.answer !== -1) {
      this.quiz++;
      this.answer = -1;
      if (this.quiz === questions.length) this.app.progress.quiz(this.correct, questions.length);
    } else if (cmd === 'quizreset') {
      this.newQuiz();
    } else return false;
    this.render();
    return true;
  }
}
