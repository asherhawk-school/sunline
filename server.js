import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { WebSocket, WebSocketServer } from 'ws';
import { Simulation, STEP, MAX_DRIVERS, validAction } from './shared/simulation.js';
import { PRESETS, safeName, safePlate } from './shared/world.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(rooms) {
  let code;
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}
const send = (ws, data) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
};

export function createGameServer(html = readFileSync(new URL('./dist/index.html', import.meta.url))) {
  const rooms = new Map(),
    sockets = new Map();
  const served = String(html).replace('<head>', '<head><meta name="sunline-host" content="rooms">');
  const server = createServer((req, res) => {
    const route = req.url.split('?')[0];
    const root = route === '/' || route === '/index.html';
    const code = root || route === '/health' ? 200 : 404;
    res.writeHead(code, {
      'Content-Type': root ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self' ws: wss:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    res.end(
      req.method === 'HEAD'
        ? undefined
        : root
          ? served
          : route === '/health'
            ? 'Sunline ready'
            : 'Not found'
    );
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  server.on('upgrade', (req, sock, head) => {
    let ok = req.url === '/drive' && wss.clients.size < 256;
    if (req.headers.origin) {
      try {
        ok = ok && new URL(req.headers.origin).host === req.headers.host;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      sock.destroy();
      return;
    }
    wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws, req));
  });
  let id = 0;
  wss.on('connection', (ws) => {
    let room = null;
    const pid = 'p' + ++id;
    let last = Date.now(),
      start = last,
      count = 0;
    let alive = true;
    sockets.set(ws, () => {
      if (!alive || (!room && Date.now() - start > 12000)) return ws.terminate();
      alive = false;
      ws.ping();
    });
    ws.on('pong', () => {
      alive = true;
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      sockets.delete(ws);
      if (!room) return;
      room.clients.delete(pid);
      room.sim.remove(pid);
      if (!room.clients.size) rooms.delete(room.code);
    });
    const reject = (message) => {
      send(ws, { type: 'error', message });
      ws.close(1008, 'Room unavailable');
    };
    ws.on('message', (raw, binary) => {
      if (binary) return;
      const now = Date.now();
      if (now - last > 1000) {
        last = now;
        count = 0;
      }
      if (++count > 110) return reject('Too many requests. Please reconnect.');
      let m;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (!room) {
        if (m.type !== 'join' || typeof m.code !== 'string') return reject('Invalid room request.');
        const code = m.code.toUpperCase();
        if (code === '') {
          if (rooms.size >= 32) return reject('The server is full. Try again later.');
          room = {
            code: newCode(rooms),
            clients: new Map(),
            sim: new Simulation({ rain: m.rain === true }),
            lastInput: new Map(),
          };
          rooms.set(room.code, room);
        } else {
          const target = rooms.get(code);
          if (!target) return reject('Room not found. Check the code or ask the host to create a room.');
          if (target.clients.size >= MAX_DRIVERS) return reject('That room already has eight drivers.');
          room = target;
        }
        const colors = new Set([...room.sim.players.values()].map((p) => p.color));
        const color =
          Number.isInteger(m.color) && PRESETS[m.color] && !colors.has(m.color)
            ? m.color
            : PRESETS.findIndex((_, i) => !colors.has(i));
        const p = room.sim.add(pid, safeName(m.name), color);
        p.plate = safePlate(m.plate);
        p.assist = m.assist !== false;
        p.limiter = m.limiter !== false;
        room.clients.set(pid, ws);
        room.lastInput.set(pid, now);
        send(ws, { type: 'joined', id: pid, code: room.code, state: room.sim.snapshot() });
        return;
      }
      if (m.type === 'input') {
        room.lastInput.set(pid, now);
        room.sim.input(pid, m.keys);
      } else if (m.type === 'action' && validAction(m.action)) {
        room.sim.action(pid, m.action, m.value);
      }
    });
    ws.on('close', () => room?.lastInput.delete(pid));
  });
  let previous = performance.now(),
    acc = 0,
    ticks = 0;
  const cycle = setInterval(() => {
    const current = performance.now(),
      now = Date.now();
    acc += Math.min(0.15, (current - previous) / 1000);
    previous = current;
    let broadcast = false;
    while (acc >= STEP) {
      for (const r of rooms.values()) {
        for (const [pid, t] of r.lastInput) {
          if (now - t > 1500) r.sim.input(pid, { brake: true });
        }
        r.sim.step();
      }
      acc -= STEP;
      broadcast = ++ticks % 3 === 0 || broadcast;
    }
    if (broadcast)
      for (const r of rooms.values()) {
        const msg = JSON.stringify({ type: 'state', state: r.sim.snapshot() });
        for (const ws of r.clients.values())
          if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 65536) ws.send(msg);
      }
  }, 1000 / 60);
  const heart = setInterval(() => {
    for (const poll of sockets.values()) poll();
  }, 10000);
  cycle.unref();
  heart.unref();
  const stop = () => {
    clearInterval(cycle);
    clearInterval(heart);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    return new Promise((resolve) => server.close(resolve));
  };
  return { server, stop, rooms };
}
export function launch(html) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 3000);
  const game = createGameServer(html);
  game.server.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Port ' + port + ' is in use. Close the other server or set PORT to a different number.'
        : err.message
    );
    process.exitCode = 1;
    game.stop();
  });
  game.server.listen(port, host, () => {
    const url = 'http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + game.server.address().port;
    game.server.gameUrl = url;
    console.log('Sunline is ready at ' + url);
    if (host === '0.0.0.0') {
      const addresses = Object.entries(networkInterfaces())
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([, items]) => items || []);
      const local = addresses.filter(
        (i) =>
          i.family === 'IPv4' &&
          !i.internal &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(i.address)
      );
      if (local.length) {
        const links = local.map((i) => 'http://' + i.address + ':' + game.server.address().port);
        game.server.gameUrl = links[0];
        console.log('On the same trusted Wi-Fi, open one of these addresses on both devices:');
        for (const item of links) console.log('  ' + item);
      }
    }
    console.log('Keep this window open to host rooms. Press Control+C to stop.');
  });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, async () => {
      await game.stop();
      process.exit(0);
    });
  return game;
}
