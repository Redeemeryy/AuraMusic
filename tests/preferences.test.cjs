const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPreferences } = require('../app/src/main/assets/web/preferences.js');
function storage(values = {}) {
  const data = new Map(Object.entries(values));
  return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,String(v)), removeItem: k => data.delete(k) };
}
test('invalid saved preferences recover without touching the library', () => {
  const s = storage({ aura_preferences: '{bad', jelly_favs: '[1]' });
  const p = createPreferences(s);
  assert.equal(p.get().playMode, 'sequence');
  assert.equal(s.getItem('jelly_favs'), '[1]');
});
test('mode and accessibility choices survive a new session', () => {
  const s = storage();
  createPreferences(s).set({ playMode: 'shuffle', reduceMotion: true, reduceTransparency: true });
  assert.deepEqual(createPreferences(s).get(), {
    playMode: 'shuffle',
    reduceMotion: true,
    reduceTransparency: true,
    bluetoothLyrics: false,
    themeMode: 'system'
  });
});
test('unknown modes and incorrectly typed flags cannot enter app state', () => {
  const p = createPreferences(storage());
  p.set({ playMode: 'bad', reduceMotion: 'false', reduceTransparency: 1, themeMode: 'neon' });
  assert.deepEqual(p.get(), {
    playMode: 'sequence',
    reduceMotion: false,
    reduceTransparency: false,
    bluetoothLyrics: false,
    themeMode: 'system'
  });
});
test('history removal preserves plugin, favorites and queue', () => {
  const s = storage({ jelly_history: '[1]', jelly_favs: '[2]', jelly_queue: '[3]', jelly_custom_plugin_code: 'code' });
  createPreferences(s).clearHistory();
  assert.equal(s.getItem('jelly_history'), null);
  assert.equal(s.getItem('jelly_favs'), '[2]');
  assert.equal(s.getItem('jelly_queue'), '[3]');
  assert.equal(s.getItem('jelly_custom_plugin_code'), 'code');
});
test('blocked storage keeps current-session changes usable', () => {
  const p = createPreferences({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  assert.equal(p.set({ playMode: 'loop' }).playMode, 'loop');
});

test('Bluetooth lyric choice defaults off, persists independently, and rejects string flags', () => {
  const s = storage({ jelly_favs: '[1]', aura_preferences: JSON.stringify({ reduceMotion: true }) });
  const p = createPreferences(s);
  assert.equal(p.get().bluetoothLyrics, false);
  p.set({ bluetoothLyrics: true });
  assert.equal(createPreferences(s).get().bluetoothLyrics, true);
  assert.equal(createPreferences(s).get().reduceMotion, true);
  p.set({ bluetoothLyrics: 'true' });
  assert.equal(p.get().bluetoothLyrics, false);
  assert.equal(s.getItem('jelly_favs'), '[1]');
});

test('themeMode defaults to system, persists across sessions, and resolves effective theme', () => {
  const { resolveEffectiveTheme } = require('../app/src/main/assets/web/preferences.js');
  const s = storage();
  const p = createPreferences(s);
  assert.equal(p.get().themeMode, 'system');
  p.set({ themeMode: 'dark' });
  assert.equal(createPreferences(s).get().themeMode, 'dark');
  p.set({ themeMode: 'light' });
  assert.equal(createPreferences(s).get().themeMode, 'light');
  p.set({ themeMode: 'invalid' });
  assert.equal(p.get().themeMode, 'system');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
});
