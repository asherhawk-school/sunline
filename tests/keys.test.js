import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, RESERVED, defaultKeys, loadKeys, rebind, keyLabel, bindsFor } from '../src/keys.js';
import { binds } from '../src/hud.js';

test('the default bindings match the documented keyboard layout', () => {
  assert.deepEqual(bindsFor(defaultKeys()), binds[0]);
  for (const code of Object.values(defaultKeys())) assert.ok(!RESERVED.has(code));
});

test('labels are short and fit on one key cap', () => {
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('Digit7'), '7');
  assert.equal(keyLabel('Numpad8'), 'Num8');
  assert.equal(keyLabel('Semicolon'), ';');
  assert.equal(keyLabel('ShiftLeft'), 'L-Shift');
  for (const code of ['KeyQ', 'Numpad0', 'Quote', 'ShiftRight', 'PageDown', 'F4'])
    assert.ok(!/\s/.test(keyLabel(code)) && keyLabel(code).length <= 7, code);
});

test('rebinding swaps keys that are already in use and refuses reserved keys', () => {
  const keys = defaultKeys();
  const moved = rebind(keys, 'gas', 'KeyI');
  assert.equal(moved.keys.gas, 'KeyI');
  assert.equal(moved.swapped, null);
  const swap = rebind(keys, 'gas', 'KeyS');
  assert.equal(swap.keys.gas, 'KeyS');
  assert.equal(swap.keys.brake, 'KeyW', 'brake takes the old gas key');
  assert.equal(swap.swapped, 'brake');
  assert.equal(new Set(Object.values(swap.keys)).size, ACTIONS.length);
  assert.match(rebind(keys, 'gas', 'Escape').error, /menus or driver 2/);
  assert.match(rebind(keys, 'gas', 'KeyM').error, /menus or driver 2/);
  assert.ok(rebind(keys, 'gas', 'Shift Left').error);
  assert.ok(rebind(keys, 'warp', 'KeyI').error);
  assert.equal(keys.gas, 'KeyW', 'the original map is unchanged');
});

test('saved bindings are checked before use', () => {
  const custom = rebind(defaultKeys(), 'gas', 'KeyI').keys;
  assert.deepEqual(loadKeys(custom), custom);
  assert.deepEqual(loadKeys({ ...custom, brake: 'KeyI' }), defaultKeys(), 'a duplicate falls back to defaults');
  assert.equal(loadKeys({ gas: 'Escape' }).gas, 'KeyW');
  assert.deepEqual(loadKeys('junk'), defaultKeys());
});
