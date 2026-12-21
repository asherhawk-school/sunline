import test from 'node:test';
import assert from 'node:assert/strict';
import { readPad, BUTTON, Pads } from '../src/gamepad.js';

function pad(overrides = {}) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const [b, v] of Object.entries(overrides.buttons || {}))
    buttons[b] = { pressed: v > 0.5, value: v };
  return { index: 0, connected: true, buttons, axes: overrides.axes || [0, 0, 0, 0] };
}

test('triggers are analog pedals and resting controls read as zero', () => {
  assert.deepEqual(readPad(pad()), {
    gas: 0,
    brake: 0,
    left: 0,
    right: 0,
    lookLeft: false,
    lookRight: false,
    lookBack: false,
  });
  const half = readPad(pad({ buttons: { [BUTTON.RT]: 0.52, [BUTTON.LT]: 0.03 } }));
  assert.ok(half.gas > 0.45 && half.gas < 0.55);
  assert.equal(half.brake, 0, 'a resting trigger sits inside the dead zone');
  assert.equal(readPad(pad({ buttons: { [BUTTON.LT]: 1 } })).brake, 1);
});

test('the left stick steers past a dead zone and the D-pad steers fully', () => {
  assert.equal(readPad(pad({ axes: [0.12, 0, 0, 0] })).right, 0);
  const soft = readPad(pad({ axes: [-0.5, 0, 0, 0] }));
  assert.ok(soft.left > 0.3 && soft.left < 0.5);
  assert.equal(soft.right, 0);
  assert.equal(readPad(pad({ axes: [1, 0, 0, 0] })).right, 1);
  assert.equal(readPad(pad({ buttons: { [BUTTON.LEFT]: 1 } })).left, 1);
});

test('the right stick looks left, right or behind', () => {
  assert.equal(readPad(pad({ axes: [0, 0, -0.9, 0.1] })).lookLeft, true);
  assert.equal(readPad(pad({ axes: [0, 0, 0.9, 0] })).lookRight, true);
  assert.equal(readPad(pad({ axes: [0, 0, 0.1, 0.9] })).lookBack, true);
  assert.equal(readPad(pad({ buttons: { [BUTTON.RS]: 1 } })).lookBack, true);
  const diagonal = readPad(pad({ axes: [0, 0, 0.3, 0.3] }));
  assert.equal(diagonal.lookLeft || diagonal.lookRight || diagonal.lookBack, false);
});

test('buttons fire once per press and menu moves repeat while held', () => {
  const pads = new Pads();
  let current = pad();
  pads.connected = () => [current];
  current = pad({ buttons: { [BUTTON.A]: 1, [BUTTON.DOWN]: 1 } });
  let [state] = pads.poll(0);
  assert.deepEqual(state.pressed, [BUTTON.A, BUTTON.DOWN]);
  assert.deepEqual(state.move, [0, 1]);
  [state] = pads.poll(100);
  assert.deepEqual(state.pressed, []);
  assert.equal(state.move, null, 'no repeat before the initial delay');
  [state] = pads.poll(400);
  assert.deepEqual(state.move, [0, 1], 'held direction repeats');
  current = pad();
  [state] = pads.poll(450);
  assert.equal(state.move, null);
  assert.equal(state.active, false);
});
