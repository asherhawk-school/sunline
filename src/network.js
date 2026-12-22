import { lerp, wrap, dist } from '../shared/world.js';
function unpack(s) {
  s.bots = s.bots.map(([id, color, x, z, h, v, sig, braking]) => ({
    id,
    color,
    x,
    z,
    h,
    v,
    sig,
    braking,
    bot: true,
    headlights: true,
  }));
  s.walkers = s.walkers.map(([x, z, h, progress]) => ({ x, z, h, progress }));
  return s;
}
export class RoomClient {
  constructor(onDisconnect) {
    this.onDisconnect = onDisconnect;
    this.ws = null;
    this.code = '';
    this.id = '';
    this.current = null;
    this.lastKeys = '';
    this.lastHeld = '';
    this.lastSend = 0;
  }
  join(code, options) {
    return new Promise((resolve, reject) => {
      let joined = false;
      const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/drive';
      const ws = (this.ws = new WebSocket(url));
      const wait = setTimeout(() => {
        ws.close();
        reject(new Error('Room server did not respond. Check the server address.'));
      }, 8000);
      ws.onopen = () => ws.send(JSON.stringify({ type: 'join', code, ...options }));
      ws.onmessage = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'error') {
          clearTimeout(wait);
          reject(new Error(msg.message));
          return;
        }
        if (msg.type === 'joined') {
          clearTimeout(wait);
          this.code = msg.code;
          this.id = msg.id;
          joined = true;
          this.current = unpack(msg.state);
          this.at = performance.now();
          this.last = null;
          resolve(this);
        } else if (msg.type === 'state' && joined) {
          this.last = this.current;
          this.current = unpack(msg.state);
          this.at = performance.now();
        }
      };
      ws.onclose = () => {
        clearTimeout(wait);
        if (this.ws !== ws) return;
        this.ws = null;
        if (joined) this.onDisconnect();
        else
          reject(
            new Error(
              'Could not reach the room server. Open the game from its Node server to play online.'
            )
          );
      };
    });
  }
  send(m) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  input(keys) {
    const k = JSON.stringify(keys),
      t = performance.now();
    // Resend unchanged input as a keep-alive. Pressing or releasing a control
    // goes out at once. Analog pedals can change every frame, so pressure
    // changes alone are capped at about 30 per second.
    const held = Object.keys(keys)
      .filter((name) => keys[name])
      .join();
    const wait = k === this.lastKeys ? 190 : held === this.lastHeld ? 33 : 0;
    if (t - this.lastSend < wait) return;
    this.lastHeld = held;
    this.lastKeys = k;
    this.lastSend = t;
    this.send({ type: 'input', keys });
  }
  action(action, value) {
    this.send({ type: 'action', action, value });
  }
  draw(now) {
    const a = this.last,
      b = this.current;
    if (!a) return b;
    const t = Math.min(1, Math.max(0, (now - this.at) / Math.max(20, (b.time - a.time) * 1000)));
    const blend = (q, p) => {
      if (!p || p.id !== q.id || dist(p, q) > 4) return q;
      return { ...q, x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t), h: p.h + wrap(q.h - p.h) * t };
    };
    return {
      time: lerp(a.time, b.time, t),
      bus: b.bus,
      rain: b.rain,
      pin: b.pin,
      siren: b.siren && blend(b.siren, a.siren),
      players: b.players.map((q) =>
        blend(
          q,
          a.players.find((p) => p.id === q.id)
        )
      ),
      bots: b.bots.map((q, i) => blend(q, a.bots[i])),
      walkers: b.walkers.map((q, i) => blend(q, a.walkers[i])),
    };
  }
  leave() {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
