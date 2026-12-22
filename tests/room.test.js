import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createGameServer } from '../server.js';
import { MAX_DRIVERS } from '../shared/simulation.js';

function awaitMessage(ws, filter, timeout = 5500) {
  return new Promise((resolve, reject) => {
    const listener = (data) => {
      const msg = JSON.parse(data.toString());
      if (filter(msg)) {
        clean();
        resolve(msg);
      }
    };
    const timer = setTimeout(() => {
      clean();
      reject(new Error('Room message timed out'));
    }, timeout);
    const clean = () => {
      ws.off('message', listener);
      clearTimeout(timer);
    };
    ws.on('message', listener);
  });
}
async function fixture(t) {
  const service = createGameServer('<h1>Sunline</h1>');
  service.server.listen(0, '127.0.0.1');
  await once(service.server, 'listening');
  const host = '127.0.0.1:' + service.server.address().port;
  const clients = [];
  t.after(async () => {
    for (const w of clients) w.terminate();
    await service.stop();
  });
  const connect = async (code = '', name = 'Driver', color = 1, rain = false, plate = undefined) => {
    const ws = new WebSocket('ws://' + host + '/drive', { origin: 'http://' + host });
    ws.on('error', () => {});
    clients.push(ws);
    await once(ws, 'open');
    const message = awaitMessage(ws, (m) => m.type === 'joined' || m.type === 'error');
    ws.send(JSON.stringify({ type: 'join', code, name, color, rain, plate }));
    return { ...(await message), ws };
  };
  return { host, rooms: service.rooms, connect };
}

test('two clients share authoritative movement, lights, signals, traffic and exits', async (t) => {
  const { connect, rooms, host } = await fixture(t);
  const root = await fetch('http://' + host + '/');
  assert.equal(await root.text(), '<h1>Sunline</h1>');
  const a = await connect('', 'A'),
    b = await connect(a.code, 'B');
  assert.match(a.code, /^[A-Z2-9]{6}$/);
  assert.equal(a.code, b.code);
  assert.notEqual(a.id, b.id);
  const [first, second] = b.state.players;
  assert.equal(first.id, a.id);
  assert.notEqual(first.color, second.color);
  assert.ok(Math.abs(first.z - second.z) > 37, 'room starts with a safe gap');
  const send = (ws, m) => ws.send(JSON.stringify(m));
  send(a.ws, { type: 'action', action: 'belt' });
  send(a.ws, { type: 'action', action: 'right' });
  send(a.ws, { type: 'input', keys: { gas: true } });
  const state = await awaitMessage(b.ws, (m) => m.type === 'state' && m.state.players[0].v > 1.25);
  const driver = state.state.players.find((p) => p.id === a.id);
  assert.equal(driver.sig, 1);
  assert.ok(driver.belt);
  assert.ok(driver.z < first.z);
  assert.equal(state.state.players[1].v, 0);
  assert.equal(state.state.bots.length, b.state.bots.length);
  assert.notEqual(state.state.bots[0][3], b.state.bots[0][3]);
  assert.ok(state.state.time > b.state.time);
  const left = awaitMessage(b.ws, (m) => m.type === 'state' && m.state.players.length === 1);
  a.ws.close();
  await left;
  b.ws.close();
  await once(b.ws, 'close');
  await new Promise((r) => setTimeout(r, 75));
  assert.equal(rooms.size, 0);
});

test('room codes isolate sessions, unknown rooms are rejected and capacity is enforced', async (t) => {
  const { connect, rooms } = await fixture(t);
  const invalid = await connect('ABC');
  assert.equal(invalid.type, 'error');
  const a = await connect(),
    other = await connect();
  assert.notEqual(a.code, other.code);
  for (let i = 1; i < MAX_DRIVERS; i++) assert.equal((await connect(a.code)).type, 'joined');
  assert.equal((await connect(a.code)).type, 'error');
  assert.equal(rooms.get(a.code).clients.size, MAX_DRIVERS);
  assert.equal(rooms.get(other.code).clients.size, 1);
});

test('room weather and optional meeting flags are shared without replacing other lessons', async (t) => {
  const { connect } = await fixture(t);
  const host = await connect('', 'Pier', 1, true);
  const guest = await connect(host.code, 'Market');
  const doAction = (client, action, value) =>
    client.ws.send(JSON.stringify({ type: 'action', action, value }));
  const until = (client, condition) =>
    awaitMessage(client.ws, (m) => m.type === 'state' && condition(m.state));
  assert.equal(guest.state.rain, true);
  assert.ok(guest.state.players.every((p) => p.rain && !p.headlights));
  doAction(guest, 'course', 1);
  await until(host, (s) => s.players[1]?.course === 1);
  doAction(host, 'share', { road: 1, s: 44 });
  const { state } = await until(guest, (s) => s.pin);
  assert.equal(state.pin.name, 'Pier');
  assert.equal(state.pin.s, 44);
  assert.equal(state.players[1].course, 1);
  doAction(guest, 'clearPin', state.pin.id);
  doAction(guest, 'joinPin', state.pin.id);
  const joined = await until(host, (s) => s.players.every((p) => p.destination?.pin === state.pin.id));
  assert.equal(joined.state.players[1].course, -1);
  host.ws.close();
  const alone = await until(guest, (s) => s.players.length === 1);
  assert.equal(alone.state.pin, null);
  assert.equal(alone.state.players[0].destination.road, 1);
});

test('plates are cleaned by the server, shown to others and can change mid-drive', async (t) => {
  const { connect } = await fixture(t);
  const host = await connect('', 'Pier', 1, false, '<i>surf</i>');
  const guest = await connect(host.code, 'Market');
  assert.deepEqual(
    guest.state.players.map((p) => p.plate),
    ['ISURFI', 'SUNLINE']
  );
  assert.equal(guest.state.siren, null);
  guest.ws.send(JSON.stringify({ type: 'action', action: 'plate', value: 'palm 22 extra' }));
  await awaitMessage(host.ws, (m) => m.type === 'state' && m.state.players[1]?.plate === 'PALM 22');
});
