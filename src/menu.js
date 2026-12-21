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
} from '../shared/world.js';
import { parkingAt } from '../shared/simulation.js';
import { binds } from './hud.js';
import { rules, questions, sources } from './lessons.js';

const tabs = [
  ['pause', 'wheel', 'Drive'],
  ['courses', 'school', 'Lessons'],
  ['map', 'map', 'Map'],
  ['multiplayer', 'group', 'Multiplayer'],
  ['guide', 'book', 'Guide'],
  ['settings', 'settings', 'Settings'],
];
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
const stat = (val, desc) => `<div class="stat"><b>${val}</b><small>${desc}</small></div>`;
const source = (i) =>
  i === null
    ? ''
    : '<a target="_blank" rel="noreferrer" href="' + sources[i][1] + '">DMV handbook ↗</a>';
const controls = (i, split = false) => {
  const k = binds[i];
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
    [i ? 'J' : 'F', 'Look behind'],
    [i ? 'U' : 'T', 'Low beams and wipers'],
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
    this.quiz = 0;
    this.answer = -1;
    this.correct = 0;
    this.error = '';
    this.busy = false;
    this.selected = null;
    this.suggestedCode = '';
    this.listKey = '';
  }
  open(tab, i = 0) {
    if (this.busy) return;
    if (!this.tab) this.app.pause(true);
    this.player = Number(i) || 0;
    this.selected = null;
    this.tab = tab;
    this.error = '';
    this.listKey = '';
    if (tab === 'guide') this.sub = 'controls';
    this.render();
  }
  close() {
    if (this.busy) {
      this.app.abortRoom();
      this.busy = false;
    }
    this.tab = '';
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
          ${tabs.map(([tab, ic, name]) => `<button class="tab ${this.tab === tab ? 'active' : ''}" title="${name}" aria-label="${name}" data-do="${tab}">${icon(ic, 18)}<span>${name}</span></button>`).join('')}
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
        return `<button data-do="course" data-value="${i}" class="course" style="--accent:${['#63ebbe', '#ffcf56', '#71caff', '#c69fff'][i]}">
          <div class="course-head"><span>0${i + 1}</span><small>${c.skill}</small>${icon(m ? 'trophy' : 'arrow', 19)}</div>
          <b>${c.name}</b>
          <p>${c.desc}</p>
          <div class="course-foot">${c.path.length - 1} junctions · ${miles.toFixed(1)} mi${m ? ' · Best ' + m : ''}</div>
        </button>`;
      }).join('')}</div>
      <div class="section-title"><span>${app.saved.best.filter((x) => x).length} of 4 completed on this device</span>
      ${cta('drive', p.course >= 0 ? 'Return to free drive' : 'New free drive', 'wheel', 'secondary')}</div>
      ${app.split ? '<p class="footnote">Starting a lesson puts both drivers on the same route. Scores are individual.</p>' : ''}
      <p class="footnote">Choosing a new drive starts a fresh score. Use the map to navigate without a test.</p>`;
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
    const actions = r
      ? (group && (!pin || mine)
          ? cta('share', mine ? 'Move flag' : 'Meet here', 'flag', 'secondary')
          : '') + cta('navigate', 'Start route', 'route')
      : p.route.length
        ? cta('cancel', 'End route', 'close', 'secondary')
        : cta('close', 'Keep driving', 'arrow', 'secondary');
    return `<div class="section-title maphead"><div>${header('Solara Bay')}</div>
      <span>${app.split ? 'Driver ' + (this.player + 1) + ' · ' : ''}${p.visited.length} of 7 districts explored</span></div>
      <p class="lede">${locked ? 'Finish reviewing your drive before starting a route.' : p.course >= 0 ? 'Choosing a new route ends this lesson.' : group && !pin ? 'Pick a destination and select “Meet here” to invite other drivers.' : pin && !enrolled ? 'Join the meeting route or choose your own destination.' : 'Pick a street or landmark to preview directions.'}</p>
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
          <div><b>Driver 1</b> ${key('B')} Belt · ${key('WASD')} Drive · ${key('Q')} ${key('E')} Signals</div>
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
      ${split ? [0, 1].map((i) => '<div><h3>Driver ' + (i + 1) + '</h3>' + controls(i, true) + '</div>').join('') : controls(0)}
      </div>
      <div class="hotkeys">${control(split ? '1 2' : 'M', split ? 'Driver maps' : 'Map')}${control('G', 'Lessons')}${control('V', 'Sound')}${control('H', 'Guide')}${control('Esc', 'Menu')}</div>
      <p class="footnote">In lessons, make a full stop at each stop sign, then hold the look keys in order to check left, right and left again. ${split ? 'Use B or Enter to retry for the matching player.' : 'Arrow keys also drive. Press Enter to retry after a violation.'} Stop before shifting. To finish a lesson, signal right, slow down, stop in the green curbside box and set the parking brake.</p>
      <p class="footnote">The game teaches selected rules. It does not replace supervised driving practice or the California DMV handbook.</p>`;
  }
  quizView() {
    const q = questions[this.quiz];
    if (!q)
      return `<section class="box"><div class="eyebrow">Quiz complete</div><h2>${this.correct} / ${questions.length} correct</h2><p class="lede">Review the road rules to practice anything you missed.</p>
      <div class="actions">${cta('quizreset', 'Try again', 'reset')}${cta('sub', 'Read the rules', 'book', 'secondary', 'data-value="rules"')}</div></section>`;
    const [text, choices, right, detail, i] = q,
      answered = this.answer !== -1;
    return `<div class="quiz">
      <div class="section-title"><span>Question ${this.quiz + 1} of ${questions.length}</span><span>${this.correct} correct</span></div>
      <div class="progress"><i style="width:${(100 * (this.quiz + (answered ? 1 : 0))) / questions.length}%"></i></div>
      <h3>${text}</h3>
      ${choices.map((choice, j) => `<button data-do="answer" data-value="${j}" class="answer ${answered ? (right === j ? 'yes' : this.answer === j ? 'no' : '') : ''}" ${answered ? 'disabled' : ''}><b>${'ABC'[j]}</b> ${choice} ${answered && right === j ? icon('check') : ''}</button>`).join('')}
      ${answered ? `<p class="explain"><strong>${this.answer === right ? 'Correct.' : 'Try to remember this.'}</strong> ${detail} ${source(i)}</p>${cta('next', this.quiz === questions.length - 1 ? 'See results' : 'Next question')}` : ''}</div>`;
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
        ${a.room || a.state.players.some((p) => p.v > 0 || p.cross) ? '<div class="setting"><span><b>Weather · ' + (p.rain ? 'Rain' : 'Sunny') + '</b><small>' + (a.room ? 'The host selects weather before creating the room.' : 'Stop outside an intersection to change conditions.') + '</small></span></div>' : row('Rain practice', 'Manually switch on low beams and wipers. Allow more stopping distance.', 'rain', opts.rain)}
        ${row('Sound', 'Engine, indicators and feedback.', 'audio', a.sound.enabled)}
        ${row('Performance mode', 'Lower resolution and shorter drawing distance.', 'quality', opts.low)}
        ${row('Touch controls', 'On-screen steering, pedals and signals for solo and online play.', 'touch', opts.touch)}
      </section>
      <div class="section-title"><h3>Car color</h3><span>${a.split ? 'Driver 1' : 'Sunline coupe'}</span></div>
      <div class="swatches">${PRESETS.map((c, i) => `<button data-do="paint" data-value="${i}" class="${p.color === i ? 'picked' : ''}" style="background:${c}" aria-label="${['Gold', 'Red', 'Teal', 'Blue', 'Pearl', 'Lilac', 'Graphite', 'Rose'][i]} paint">${p.color === i ? icon('tick', 19) : ''}</button>`).join('')}</div>
      <div class="actions">${cta('close', 'Back to the road', 'play')}${cta('camera', 'Camera · ' + ['Chase', 'Driver', 'High'][a.views[0].camera], 'camera', 'secondary')}</div>`;
  }
  special(cmd, value) {
    if (cmd === 'landmark') {
      this.selected = landmarkPin(Number(value));
      this.render(true);
      return true;
    }
    if (cmd === 'sub') this.sub = value;
    else if (cmd === 'answer' && this.answer === -1) {
      this.answer = Number(value);
      if (questions[this.quiz][2] === this.answer) this.correct++;
    } else if (cmd === 'next') {
      this.quiz++;
      this.answer = -1;
    } else if (cmd === 'quizreset') {
      this.quiz = 0;
      this.answer = -1;
      this.correct = 0;
    } else return false;
    this.render();
    return true;
  }
}
