// A souvenir driver card, drawn on a canvas so it can be saved as a picture.
// It is clearly a game certificate and never resembles a real license.
import { drawPlate } from './scene/art.js';

export const CARD = { w: 1200, h: 756 };
export function rank({ lessons, passed, stars, most }) {
  if (stars >= most) return 'Honor graduate';
  if (passed) return 'Graduate';
  if (lessons >= 3) return 'Skilled learner';
  return lessons ? 'Learner' : 'New driver';
}
// `shot` is { photo, car }: a picture and where the car is in it, in pixels.
export function drawCard(canvas, data, shot) {
  const { photo, car } = shot || {};
  const { w, h } = CARD;
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const text = (str, x, y, size, color, weight = 800, max = 999, font = 'Manrope, Arial, sans-serif') => {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px ' + font;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(str, x, y, max);
  };
  const box = (x, y, bw, bh, r, fill) => {
    c.beginPath();
    c.roundRect(x, y, bw, bh, r);
    c.fillStyle = fill;
    c.fill();
  };
  c.clearRect(0, 0, w, h);
  c.save();
  c.beginPath();
  c.roundRect(0, 0, w, h, 44);
  c.clip();
  const sky = c.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#14283b');
  sky.addColorStop(1, '#0c1826');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  // A sun setting over road stripes, echoing the Sunline mark.
  c.globalAlpha = 0.13;
  c.fillStyle = '#ffda34';
  c.beginPath();
  c.arc(w - 150, 250, 230, Math.PI, 0);
  c.fill();
  for (let i = 0; i < 4; i++) c.fillRect(w - 380, 266 + i * 24, 460, 13 - i * 2);
  c.globalAlpha = 1;
  c.fillStyle = '#ffda34';
  c.fillRect(0, 0, w, 14);
  text('SUNLINE', 60, 100, 62, '#ffffff', 400, 420, 'Racing, Manrope, Arial');
  text('SOLARA BAY DRIVING SCHOOL', 372, 94, 24, '#ffda34', 800, 620);

  const px = 60,
    py = 138,
    pw = 470,
    ph = 330;
  c.save();
  c.beginPath();
  c.roundRect(px, py, pw, ph, 24);
  c.clip();
  c.fillStyle = '#20384d';
  c.fillRect(px, py, pw, ph);
  if (photo?.width) {
    // Crop around the car, wherever this screen's shape puts it.
    const sw = Math.min(photo.width, (photo.height * pw) / ph, car.width * 2.7),
      sh = (sw * ph) / pw,
      keep = (at, size, limit) => Math.max(0, Math.min(limit - size, at - size / 2));
    c.drawImage(photo, keep(car.x, sw, photo.width), keep(car.y, sh, photo.height), sw, sh, px, py, pw, ph);
  }
  c.restore();

  const x = 580;
  text('DRIVER', x, 172, 20, '#9fb2c4', 800);
  text(data.name, x, 232, 60, '#ffffff', 800, 560);
  text('STANDING', x, 292, 20, '#9fb2c4', 800);
  text(data.rank, x, 336, 38, '#54efc3', 800, 330);
  text('PLATE', x, 392, 20, '#9fb2c4', 800);
  const plate = document.createElement('canvas');
  plate.width = 256;
  plate.height = 102;
  drawPlate(plate.getContext('2d'), data.plate);
  c.drawImage(plate, x, 406, 156, 62);
  text('ISSUED', x + 230, 392, 20, '#9fb2c4', 800);
  text(data.issued, x + 230, 446, 34, '#ffffff', 800, 320);

  data.stats.forEach(([value, name], i) => {
    const bw = 201,
      bx = 60 + i * (bw + 18.75);
    box(bx, 506, bw, 132, 20, '#ffffff12');
    text(value, bx + 20, 570, 42, '#ffffff', 800, bw - 34);
    text(name, bx + 20, 610, 21, '#a9bac9', 700, bw - 34);
  });
  text('Game souvenir. Not a driver license or a form of ID.', 60, 700, 22, '#8fa3b6', 600, 760);
  c.restore();
}
