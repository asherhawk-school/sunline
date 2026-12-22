import {
  edges,
  roads,
  position,
  landmarks,
  landmarkPin,
  PRESETS,
  nearestRoad,
  rng,
  clamp,
  dist,
} from '../shared/world.js';
import { destinationS } from '../shared/simulation.js';

const mapBounds = [-464, -704, 1038, 557];
const labelTargets = new WeakMap();
const plots = [];
{
  const r = rng(786);
  for (let x = -418; x < 1035; x += 23)
    for (let z = -690; z < 565; z += 22) {
      if ((x < 0 && x > -242) || (x < 0 && z < 140)) continue;
      const w = 9 + r() * 9,
        d = 9 + r() * 9;
      if (nearestRoad(x, z).d > 17) plots.push({ x, z, w, d, shade: r() < 0.4 ? '#304456' : '#344b60' });
    }
}
export function mapLayout(w, h) {
  const [x, z, right, bottom] = mapBounds,
    s = Math.min((w - 29) / (right - x), (h - 29) / (bottom - z));
  return { s, ox: (w - s * (x + right)) / 2, oy: (h - s * (z + bottom)) / 2 };
}
export function mapTarget(canvas, evt) {
  const rect = canvas.getBoundingClientRect(),
    { s, ox, oy } = mapLayout(rect.width, rect.height);
  const hit = labelTargets
    .get(canvas)
    ?.find(
      (box) =>
        Math.abs(box.x - evt.clientX + rect.left) < box.w &&
        Math.abs(box.y - evt.clientY + rect.top) < box.h
    );
  if (hit) return landmarkPin(hit.index);
  const x = (evt.clientX - rect.left - ox) / s,
    z = (evt.clientY - rect.top - oy) / s;
  const land = landmarks.find((l) => dist({ x, z }, l) < Math.max(23, 13 / s));
  if (land) return landmarkPin(landmarks.indexOf(land));
  const near = nearestRoad(x, z);
  if (near.d > 65) return;
  return { road: near.road.id, s: clamp(near.s, 24, near.road.len - 24) };
}

// Lay out readable, clickable labels in screen pixels. A cluster of drivers
// near the starting line shouldn't cover the pier or each other's names.
function drawLabels(canvas, c, layout, drivers, flags) {
  const { s, ox, oy } = layout,
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  const marks = [...landmarks, ...drivers, ...flags].map((p) => ({
    x: ox + p.x * s,
    y: oy + p.z * s,
    w: 9,
    h: 9,
  }));
  const taken = [...marks, { x: w - 18, y: 20, w: 18, h: 14 }];
  const labels = [];
  labelTargets.set(canvas, labels);
  c.lineJoin = 'round';
  c.lineWidth = 3.7;
  c.font = '800 ' + clamp(w * 0.021, 9.5, 12) + 'px Manrope, sans-serif';
  for (let i = 0; i < landmarks.length + drivers.length - 1; i++) {
    const land = i < landmarks.length;
    const item = land ? landmarks[i] : drivers[i - landmarks.length];
    const p = marks[i],
      a = c.measureText(item.name).width / 2 + 3;
    const left = [-a - 10, 0],
      right = [a + 10, 0];
    const spots =
      land && item.x < 0 ? [left, [0, 18], [0, -18], right] : [[0, 18], [0, -18], right, left];
    for (const side of [1, -1])
      for (const down of [1, -1]) spots.push([(a + 7) * side, 17 * down], [(a + 7) * side, 32 * down]);
    for (const [dx, dy] of spots) {
      const x = clamp(p.x + dx, a + 2, w - a - 2),
        y = p.y + dy;
      if (
        y < 9 ||
        y > h - 9 ||
        taken.some((b) => Math.abs(x - b.x) < a + b.w && Math.abs(y - b.y) < 7.5 + b.h)
      )
        continue;
      const box = { x, y, w: a, h: 7.5, index: i };
      taken.push(box);
      if (land) labels.push(box);
      c.strokeStyle = '#162c3e';
      c.strokeText(item.name, x, y);
      c.fillStyle = land ? '#f6fbff' : '#ffeea5';
      c.fillText(item.name, x, y);
      break;
    }
  }
}
function fillArrow(c, x, z, h, color, size, border = '#0f2134') {
  c.save();
  c.translate(x, z);
  c.rotate(h);
  c.scale(size, size);
  c.beginPath();
  c.moveTo(0, -1);
  c.lineTo(0.74, 0.86);
  c.lineTo(0, 0.55);
  c.lineTo(-0.74, 0.86);
  c.closePath();
  c.strokeStyle = border;
  c.lineWidth = 0.32;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = color;
  c.fill();
  c.restore();
}
function circle(c, x, y, r, color, stroke, lw = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
function mapBase(c, p, mini, s) {
  c.fillStyle = '#253a4e';
  c.fillRect(-14, -922, 1310, 1650);
  c.beginPath();
  c.roundRect(-426, 126, 205, 418, 28);
  c.fill();
  c.fillStyle = '#58afa6';
  c.fillRect(-15, -780, 5, 1480);
  c.fillStyle = '#294e48';
  c.fillRect(313, -293, 308, 280);
  c.fillRect(828, -640, 138, 151);
  for (const lot of plots) {
    if (mini && (lot.x - p.x) ** 2 + (lot.z - p.z) ** 2 > 310 * 310) continue;
    if (lot.x > 310 && lot.x < 628 && lot.z > -300 && lot.z < -9) continue;
    c.fillStyle = lot.shade;
    c.fillRect(lot.x - lot.w / 2, lot.z - lot.d / 2, lot.w, lot.d);
  }
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [w, col] of [
    [mini ? 13 : 8, '#162638'],
    [mini ? 10.2 : 5.1, mini ? '#a7bbcb' : '#8ba3b6'],
  ]) {
    c.lineWidth = w / s;
    c.strokeStyle = col;
    c.beginPath();
    for (const r of roads) {
      c.moveTo(r.a.x, r.a.z);
      c.lineTo(r.b.x, r.b.z);
    }
    c.stroke();
  }
  if (!mini) {
    c.strokeStyle = '#b1c0ca';
    c.lineWidth = 5 / s;
    c.beginPath();
    for (const r of roads)
      if (r.limit > 25) {
        c.moveTo(r.a.x, r.a.z);
        c.lineTo(r.b.x, r.b.z);
      }
    c.stroke();
    c.strokeStyle = '#ffcb51';
    c.lineWidth = 3 / s;
    c.beginPath();
    for (const r of roads)
      if (r.school) {
        c.moveTo(r.a.x, r.a.z);
        c.lineTo(r.b.x, r.b.z);
      }
    c.stroke();
  }
}
export function drawMap(canvas, p, state, mini = true) {
  if (!canvas || !canvas.isConnected) return;
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) return;
  const px = Math.min(2, Math.max(1.5, devicePixelRatio || 1));
  if (canvas.width !== Math.round(width * px) || canvas.height !== Math.round(height * px)) {
    canvas.width = Math.round(width * px);
    canvas.height = Math.round(height * px);
  }
  const c = canvas.getContext('2d');
  const { s, ox, oy } = mini
    ? { s: width / 365, ox: width * 0.5, oy: height * 0.59 }
    : mapLayout(width, height);
  c.setTransform(px, 0, 0, px, 0, 0);
  c.fillStyle = mini ? '#166781' : '#174f68';
  c.fillRect(0, 0, width, height);
  c.save();
  c.translate(ox, oy);
  c.scale(s, s);
  if (mini) {
    c.rotate(-p.h);
    c.translate(-p.x, -p.z);
  }
  mapBase(c, p, mini, s);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (!mini) {
    for (const l of landmarks) {
      circle(c, l.x, l.z, 6 / s, '#31e0bd', '#102032', 2 / s);
    }
  } else {
    for (const l of landmarks)
      if (dist(l, p) < 245) {
        c.save();
        c.translate(l.x, l.z);
        c.rotate(p.h);
        circle(c, 0, 0, 6.4 / s, '#48e1c2', '#154452', 1.2 / s);
        c.fillStyle = '#145565';
        c.font = '900 ' + 10 / s + 'px sans-serif';
        c.fillText('★', 0, 0.5 / s);
        c.restore();
      }
  }
  const flags = [];
  if (p.route?.length) {
    const last = position(edges[p.route.at(-1)], destinationS({ ...p, edge: p.route.at(-1) }), 0);
    flags.push(last);
    for (const [line, color] of [
      [7, '#1b3841'],
      [4.2, '#46f5c2'],
    ]) {
      c.lineWidth = line / s;
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(p.x, p.z);
      for (let i = 0; i < p.route.length - 1; i++) {
        const n = edges[p.route[i]].to;
        c.lineTo(n.x, n.z);
      }
      c.lineTo(last.x, last.z);
      c.stroke();
    }
    circle(c, last.x, last.z, 6.8 / s, '#12bda5', '#f4faf9', 2 / s);
  }
  if (state.pin) {
    const location = position(roads[state.pin.road].forward, state.pin.s, 0);
    flags.push(location);
    c.save();
    c.translate(location.x, location.z);
    if (mini) c.rotate(p.h);
    c.scale(1 / s, 1 / s);
    circle(c, 0, 0, 8, '#ffdb34', '#182637', 1.8);
    c.beginPath();
    c.moveTo(-3, 4);
    c.lineTo(-3, -4);
    c.lineTo(4.5, -2);
    c.lineTo(-3, 0.7);
    c.strokeStyle = '#142337';
    c.lineWidth = 1.6;
    c.stroke();
    c.fillStyle = '#142337';
    c.fill();
    c.restore();
  }
  if (mini)
    for (const b of state.bots) {
      if (dist(b, p) < 160) circle(c, b.x, b.z, 2.35 / s, '#233b50');
    }
  const others = state.players.filter(
    (d) => p.id !== d.id && !d.completed && !d.retry && !d.away && !d.waiting
  );
  for (const driver of others) {
    fillArrow(c, driver.x, driver.z, driver.h, PRESETS[driver.color], 8 / s, '#fff');
  }
  const siren = state.siren;
  if (siren && (!mini || dist(siren, p) < 230)) {
    const on = Math.floor(state.time * 3) % 2;
    circle(c, siren.x, siren.z, 11 / s, on ? '#ff3b3650' : '#ffffff30');
    circle(c, siren.x, siren.z, 5.4 / s, on ? '#ff3b36' : '#ffffff', on ? '#ffffff' : '#ff3b36', 1.8 / s);
  }
  circle(c, p.x, p.z, 16 / s, '#ffde403c', '#fff6b951', 1.4 / s);
  fillArrow(c, p.x, p.z, p.h, '#ffda2c', 11.3 / s);
  c.restore();
  if (!mini) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    drawLabels(canvas, c, { s, ox, oy }, [...others, p], flags);
  }
  if (mini) {
    const gradient = c.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0.47, '#08152200');
    gradient.addColorStop(1, '#071423b8');
    c.fillStyle = gradient;
    c.fillRect(0, 0, width, height);
    circle(c, 17, 17, 10, '#111e2dda', '#ffffff80', 1);
    c.fillStyle = '#fff';
    c.font = '900 11px Manrope, sans-serif';
    c.fillText('N', 17, 17);
    c.save();
    c.translate(17, 17);
    c.rotate(-p.h);
    c.beginPath();
    c.moveTo(0, -15);
    c.lineTo(-3, -10);
    c.lineTo(3, -10);
    c.fillStyle = '#ffda30';
    c.fill();
    c.restore();
  }
}
