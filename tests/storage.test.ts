import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, load } from '../src/lib/storage.ts';

function restore(t: TestContext, data: unknown) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify(data) },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  return load();
}

test('fractional positions never select a missing board', (t) => {
  assert.equal(restore(t, { moves: [19], position: 0.5 })?.position, 0);
});

test('bad moves stop replay instead of changing whose turn it was', (t) => {
  const saved = restore(t, { moves: [19, 123, 18], position: 3 });
  assert.deepEqual(saved?.moves, [19]);
  assert.equal(saved?.position, 1);
});

test('unsupported AI settings fall back individually and preserve valid preferences', (t) => {
  const saved = restore(t, { settings: { mode: 'ai', humanColor: 5, level: 9, sound: 'no', theme: 'dark', showMoves: false } });
  assert.deepEqual(saved?.settings, { ...DEFAULT_SETTINGS, theme: 'dark', showMoves: false });
});

test('a saved game keeps redo history and valid non-default settings', (t) => {
  const data = { settings: { ...DEFAULT_SETTINGS, mode: 'local', theme: 'light', humanColor: 2, level: 5 }, moves: [19, 18], position: 1 };
  assert.deepEqual(restore(t, data), data);
});
