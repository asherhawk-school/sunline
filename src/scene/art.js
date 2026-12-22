import { Atlas, art, texture, TAU } from './geometry.js';
import { NS, EW, rng, PLATE } from '../../shared/world.js';
import * as T from 'three';

export const shops = [
  ['PALMS', '#008c88', '#fff2d1'],
  ['GELATO', '#e66359', '#fff5db'],
  ['surf club', '#1b7595', '#ffffff'],
  ['CAFE SOL', '#ed8545', '#fff9e9'],
  ['BOOKS', '#156774', '#fff5e7'],
  ['SEA SALT', '#24507a', '#ffffff'],
  ['HAVEN', '#8c9882', '#fff5e7'],
  ['CITY MART', '#f1b431', '#232b43'],
  ['PACIFICA', '#23527e', '#fbffff'],
  ['OCEAN VIEW', '#197e91', '#f9f8de'],
  ['BLOOM', '#b9606b', '#fffaf0'],
  ['MOON RECORDS', '#222747', '#abecdd'],
  ['TACOS', '#c44437', '#fff3df'],
  ['TIDE', '#176bb1', '#f6f9ff'],
  ['deli', '#177161', '#fff5e2'],
  ['COFFEE', '#704456', '#fff0d5'],
  ['THE PIER', '#df5d38', '#fff0cd'],
  ['PALM SCHOOL', '#334e79', '#fff0c2'],
  ['CITY HALL', '#245882', '#fff5d9'],
  ['HARBOR MARKET', '#167f85', '#fff5dd'],
  ['SUNLINE', '#172b3d', '#ffda33'],
];
function label(c, text, x, y, size, color = '#fff', font = 'Arial', max = 999) {
  c.fillStyle = color;
  c.font = 'bold ' + size + 'px ' + font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y, max);
}
function polygon(c, n, r, x, y, a) {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const k = a + (i * TAU) / n;
    c.lineTo(x + r * Math.cos(k), y + r * Math.sin(k));
  }
  c.closePath();
}
function rounded(c, x, y, w, h, r, fill, stroke, lw = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
export function drawPlate(c, text) {
  rounded(c, 1, 1, 254, 100, 8, '#fdf9ec', '#77838d', 4);
  c.save();
  c.translate(130, 23);
  c.transform(1, 0, -0.24, 1, 0, 0);
  label(c, 'California', 0, 0, 24, '#c73039', 'cursive');
  c.restore();
  label(c, text, 128, 67, 59, '#162749', 'Arial', 206);
  c.fillStyle = '#2758a1';
  c.fillRect(12, 10, 26, 13);
  c.fillStyle = '#ef7434';
  c.fillRect(218, 10, 26, 13);
}
export function makeArt() {
  const a = new Atlas();
  const red = '#dc2528',
    black = '#101921';
  a.add('stop', 192, 192, (c) => {
    polygon(c, 8, 103, 96, 96, Math.PI / 8);
    c.fillStyle = red;
    c.fill();
    polygon(c, 8, 97, 96, 96, Math.PI / 8);
    c.lineWidth = 5;
    c.strokeStyle = '#fff';
    c.stroke();
    label(c, 'STOP', 96, 101, 71, 'white', 'Arial', 157);
  });
  a.add('allway', 128, 38, (c) => {
    rounded(c, 1, 1, 126, 36, 6, red, 'white', 2);
    label(c, 'ALL WAY', 64, 21, 23);
  });
  a.add('yield', 160, 142, (c) => {
    rounded(c, 0, 0, 1, 1, 0, 'transparent');
    polygon(c, 3, 91, 80, 48, Math.PI / 2);
    c.fillStyle = red;
    c.fill();
    polygon(c, 3, 64, 80, 48, Math.PI / 2);
    c.fillStyle = 'white';
    c.fill();
    label(c, 'YIELD', 80, 38, 23, red);
  });
  for (const mph of [15, 25, 30, 35]) {
    a.add('limit' + mph, 144, 184, (c) => {
      rounded(c, 1, 1, 142, 182, 10, '#fff');
      rounded(c, 6, 6, 132, 172, 7, '#fff', black, 4);
      label(c, 'SPEED', 72, 34, 30, black);
      label(c, 'LIMIT', 72, 65, 31, black);
      label(c, '' + mph, 72, 125, 99, black, 'Arial', 113);
    });
  }
  a.add('nored', 128, 160, (c) => {
    rounded(c, 1, 1, 126, 158, 7, 'white', black, 4);
    ['NO', 'TURN', 'ON', 'RED'].forEach((text, i) => label(c, text, 64, 27 + i * 36, 33, black));
  });
  a.add('bus', 220, 46, (c) => {
    c.fillStyle = '#ffbf25';
    c.fillRect(0, 0, 220, 46);
    label(c, 'SCHOOL BUS', 110, 25, 33, black, 'Arial', 210);
  });
  a.add('ambulance', 300, 50, (c) => {
    rounded(c, 0, 0, 300, 50, 0, '#f6f8f8');
    label(c, 'AMBULANCE', 150, 28, 44, '#d02732', 'Arial', 288);
  });
  a.add('school', 180, 50, (c) => {
    rounded(c, 1, 1, 178, 48, 5, '#d5fa2a', black, 3);
    label(c, 'SCHOOL', 90, 28, 34, black);
  });
  a.add('bend', 128, 128, (c) => {
    polygon(c, 4, 63, 64, 64, 0);
    c.fillStyle = '#ffcc19';
    c.fill();
    c.strokeStyle = black;
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.moveTo(37, 92);
    c.lineTo(37, 51);
    c.lineTo(82, 51);
    c.lineWidth = 12;
    c.stroke();
    c.beginPath();
    c.moveTo(72, 32);
    c.lineTo(97, 51);
    c.lineTo(72, 71);
    c.fillStyle = black;
    c.fill();
  });
  a.add('arrow', 128, 128, (c) => {
    c.fillStyle = 'white';
    c.fillRect(53, 47, 22, 76);
    c.beginPath();
    c.moveTo(21, 56);
    c.lineTo(64, 5);
    c.lineTo(107, 56);
    c.fill();
  });
  a.add('stopRoad', 256, 112, (c) => label(c, 'STOP', 128, 62, 112, '#f5f1e9', 'Arial', 251));
  a.add('schoolRoad', 256, 110, (c) => label(c, 'SCHOOL', 128, 60, 114, '#fffadb', 'Arial', 251));
  a.add('plate', 256, 102, (c) => drawPlate(c, PLATE));
  a.add('badge', 256, 40, (c) => label(c, 'S  U  N  L  I  N  E', 128, 20, 37, '#e4ebec', 'Arial', 246));
  for (const name of NS.concat(EW))
    a.add(name, 256, 48, (c) => {
      rounded(c, 0, 0, 256, 48, 4, '#09775e', '#fff', 3);
      label(c, name, 128, 26, 34, '#fff', 'Arial', 238);
    });
  shops.forEach(([name, bg, fg], i) =>
    a.add('shop' + i, 320, 64, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 320, 64);
      c.fillStyle = '#ffffff44';
      c.fillRect(6, 5, 308, 2);
      c.fillRect(6, 58, 308, 2);
      const text = name.length < 6 ? name.split('').join(' ') : name;
      label(c, text, 160, 35, 43, fg, i % 3 === 1 ? 'Georgia' : 'Arial', 286);
    })
  );
  // Panes of glass, railings and shop interiors. The geometry adds depth to
  // major architectural elements while the atlas supplies small details.
  const random = rng(1164);
  for (let i = 0; i < 8; i++)
    a.add('glass' + i, 256, 216, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, ['#648eaa', '#64939e', '#4b829b', '#6cb3c9'][i % 4]);
      g.addColorStop(1, ['#264558', '#28566b', '#274662', '#36637d'][i % 4]);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#14293b52';
      c.fillRect(0, 0, w, h * 0.12);
      c.fillRect(0, 0, w * 0.043, h);
      if (i < 4) {
        c.fillStyle = '#f8e9ce';
        c.fillRect(12, 12, 16, 202);
        c.fillRect(w - 28, 12, 16, 202);
        if (i % 2) {
          c.fillStyle = '#cbd7d8';
          c.fillRect(0, 0, w, 36);
          c.fillStyle = '#f7f2ea';
          for (let j = 4; j < 36; j += 6) c.fillRect(0, j, w, 2);
        }
      } else {
        c.fillStyle = '#193345';
        c.fillRect(0, 120, w, 31);
        c.fillRect(0, 176, w, 30);
        for (let j = 0; j < 14; j++) {
          const y = j % 2 ? 120 : 176,
            hh = 10 + random() * 42;
          c.fillStyle = ['#ffae76', '#ee7062', '#bfdb92', '#ecd797', '#62b7be', '#f4f6e8'][j % 6];
          c.fillRect(12 + Math.floor(j / 2) * 34, y - hh, 16 + random() * 13, hh);
        }
        c.fillStyle = '#ffe9b9';
        c.fillRect(16, 23, 73, 5);
        c.fillRect(156, 23, 73, 5);
      }
      c.fillStyle = '#edf9ff27';
      c.beginPath();
      c.moveTo(10, h);
      c.lineTo(134, 0);
      c.lineTo(213, 0);
      c.lineTo(89, h);
      c.fill();
      c.fillStyle = '#f4f0e3';
      c.fillRect(124, 0, 8, h);
      c.fillRect(0, 0, w, 5);
      c.fillRect(0, h - 6, w, 6);
      if (i < 4) c.fillRect(0, 64, w, 5);
    });
  a.add('garage', 256, 180, (c, w, h) => {
    c.fillStyle = '#ece5d7';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#b9b8b3';
    for (let i = 1; i < 6; i++) c.fillRect(0, i * 30, w, 3);
    c.fillStyle = '#44758c';
    for (let j = 0; j < 4; j++) c.fillRect(13 + 60 * j, 12, 46, 14);
  });
  a.add('stripe', 256, 128, (c, w, h) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? '#fdf7e9' : '#ed6853';
      c.fillRect((i * w) / 12, 0, w / 12 + 1, h);
    }
  });
  a.add('stripe2', 256, 128, (c, w, h) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? '#fdf7e9' : '#078c89';
      c.fillRect((i * w) / 12, 0, w / 12 + 1, h);
    }
  });
  a.add('tile', 192, 192, (c) => {
    c.fillStyle = '#ded8cd';
    c.fillRect(0, 0, 192, 192);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = ['#d5d1c8', '#d9d5cd', '#d8d2c6', '#d5cfc3'][i + j * 2];
        c.fillRect(i * 96 + 1, j * 96 + 1, 94, 94);
      }
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = '#43404211';
      c.fillRect(random() * 192, random() * 192, 1, 1);
    }
  });
  return a;
}
export function asphaltMap() {
  const r = rng(322),
    map = texture(
      art(1024, 1024, (c, w, h) => {
        const data = c.createImageData(w, h);
        for (let i = 0; i < data.data.length; i += 4) {
          const q = 210 + r() * 38 + r() * 12;
          data.data[i] = q;
          data.data[i + 1] = q;
          data.data[i + 2] = q;
          data.data[i + 3] = 255;
        }
        c.putImageData(data, 0, 0);
        for (let i = 0; i < 2100; i++) {
          c.fillStyle = i % 2 ? '#02060c12' : '#ddd8c00c';
          c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 4);
        }
      })
    );
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
