// Lockscreen/background playback autonomy (Plan A regression).
// Runs the real web app against a native-side model that mirrors MusicService.kt:
// queue mirror + prepared tracks + resolve wake lock + watchdogs + autonomous advance.
// Time is accelerated 1:50 (60s song = 1.2s real time).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const SCALE = 0.02;
const SONG_MS = 60000;
const tracks = ['A', 'B', 'C'].map(t => ({ title: t, ref: { id: t, providerId: 'wy' }, metadata: { durationMs: SONG_MS } }));

async function withNativeModel({ resolveDelayMs = 300 }, run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**', r => r.abort());
    await page.addInitScript(({ queue, scale, songMs }) => {
      localStorage.setItem('aura_preferences', JSON.stringify({ playMode: 'sequence' }));
      localStorage.setItem('jelly_queue', JSON.stringify(queue));
      localStorage.setItem('jelly_queue_index', '0');
      localStorage.setItem('jelly_current_track', JSON.stringify(queue[0]));

      // ===== Native model: MusicService.kt autonomous playback paths =====
      const N = window.__native = {
        screenOn: true, activityAlive: true, cpuAsleep: false, sleepEvents: 0,
        isPlaying: false, currentTrack: null, currentTrackJson: null, currentLyricTrackKey: '',
        requested: [], mirror: null, prepared: [], urlCache: {},
        resolveLockUntil: 0, endTimer: null, watchdogTimer: null, playToken: 0, scale,
      };
      const keyOf = info => {
        const id = info?.ref?.id ?? info?.id;
        return id == null ? null : `${info?.ref?.providerId || ''}:${id}`;
      };
      setInterval(() => {
        const asleep = !N.screenOn && !N.isPlaying && Date.now() > N.resolveLockUntil;
        if (asleep && !N.cpuAsleep) N.sleepEvents++;
        N.cpuAsleep = asleep;
      }, 20);
      const deliver = fn => { if (N.activityAlive) fn(); };
      const cancelWatchdog = () => { clearTimeout(N.watchdogTimer); N.watchdogTimer = null; };
      const scheduleWatchdog = ms => {
        cancelWatchdog();
        N.watchdogTimer = setTimeout(() => {
          if (!N.isPlaying && !N.playWhenReady) N.autonomousNext();
        }, ms * scale);
      };
      N.playWhenReady = false;
      N.startTrack = (url, json, fromWeb) => {
        const song = typeof json === 'string' ? JSON.parse(json) : json;
        cancelWatchdog();
        if (fromWeb) N.prepared = [];
        const key = keyOf(song);
        if (key) N.urlCache[key] = url;
        N.currentTrack = song;
        N.currentTrackJson = JSON.stringify(song);
        N.currentLyricTrackKey = song.lyricTrackKey || '';
        N.requested.push(song.title);
        N.isPlaying = true;
        N.playWhenReady = true;
        N.resolveLockUntil = Date.now() + 2 * 3600 * 1000 * scale; // playback lock
        const tok = ++N.playToken;
        clearTimeout(N.endTimer);
        N.endTimer = setTimeout(() => {
          if (tok !== N.playToken) return;
          // Player.STATE_ENDED
          N.isPlaying = false;
          N.playWhenReady = false;
          deliver(() => window.onNativePlaybackStateChanged(false));
          if (N.activityAlive) {
            N.resolveLockUntil = Date.now() + 90000 * scale; // acquireResolveLock
            deliver(() => window.onNativeTrackCompleted());
            scheduleWatchdog(30000); // ADVANCE_WATCHDOG_MS
          } else {
            N.autonomousNext();
          }
        }, (song.duration || songMs) * scale);
        queueMicrotask(() => deliver(() => window.onNativePlaybackStateChanged(true)));
      };
      N.autonomousNext = () => {
        cancelWatchdog();
        const mode = N.mirror?.mode || 'sequence';
        const list = N.mirror?.tracks || [];
        const idx = N.mirror?.index ?? -1;
        if (mode === 'loop' && N.currentTrack) {
          N.startTrack(N.urlCache[keyOf(N.currentTrack)] || 'https://audio.test/loop.mp3', N.currentTrack, false);
          return true;
        }
        const base = idx >= 0 && idx < list.length ? idx : 0;
        const expectedKey = list.length && mode !== 'shuffle' ? keyOf(list[(base + 1) % list.length]) : null;
        while (N.prepared.length) {
          const candidate = N.prepared.shift();
          const matches = mode === 'shuffle' ? true : (mode !== 'loop' && expectedKey && candidate.key === expectedKey);
          if (matches) {
            N.startTrack(candidate.url, candidate.json, false);
            const i = list.findIndex(t => keyOf(t) === candidate.key);
            if (i >= 0) N.mirror.index = i;
            deliver(() => window.syncPlaybackFromNative());
            return true;
          }
        }
        if (!list.length) return false;
        const target = mode === 'shuffle'
          ? list.filter((t, i) => i !== base)[Math.floor(Math.random() * (list.length - 1))]
          : list[(base + 1) % list.length];
        const key = keyOf(target);
        const url = key && N.urlCache[key];
        if (!url) return false;
        const info = { title: target.title, ref: target.ref, duration: target.metadata?.durationMs || songMs, lyricTrackKey: `native-${Date.now()}` };
        N.startTrack(url, info, false);
        N.mirror.index = list.indexOf(target);
        deliver(() => window.syncPlaybackFromNative());
        return true;
      };
      N.playerError = () => {
        N.playToken++; clearTimeout(N.endTimer);
        N.isPlaying = false;
        N.playWhenReady = false;
        deliver(() => window.onNativePlaybackStateChanged(false));
        if (N.activityAlive) {
          N.resolveLockUntil = Date.now() + 90000 * scale;
          deliver(() => window.onNativeResolveRequest(N.currentTrackJson, 'error'));
          scheduleWatchdog(20000); // ERROR_WATCHDOG_MS
        } else {
          N.autonomousNext();
        }
      };
      N.notificationNext = () => {
        if (N.activityAlive) window.dispatchMediaEvent('next');
        else N.autonomousNext();
      };
      N.killActivity = () => { N.activityAlive = false; };
      N.screenOff = () => { N.screenOn = false; };
      N.wakeScreen = () => { N.screenOn = true; };

      window.AndroidBridge = {
        getPlaybackState: () => JSON.stringify({ track: N.currentTrack, isPlaying: N.isPlaying, currentPosition: 0, duration: songMs }),
        playMusic: (u, j) => N.startTrack(u, j, true),
        pauseMusic: () => { N.playToken++; clearTimeout(N.endTimer); cancelWatchdog(); N.isPlaying = false; N.playWhenReady = false; window.onNativePlaybackStateChanged(false); },
        resumeMusic: () => {},
        setQueueMirror: j => { N.mirror = JSON.parse(j); },
        prepareNextTrack: (url, json, forKey) => {
          if (!N.currentLyricTrackKey || forKey !== N.currentLyricTrackKey) return;
          const song = JSON.parse(json);
          const key = keyOf(song);
          if (!key) return;
          N.urlCache[key] = url;
          if (N.prepared.some(p => p.key === key)) return;
          if (N.prepared.length >= 3) N.prepared.pop();
          N.prepared.push({ url, json: song, key });
        },
      };
    }, { queue: tracks, scale: SCALE, songMs: SONG_MS });
    await page.goto(pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href);
    await page.evaluate(delay => {
      window.MusicAPI = {
        initialized: true,
        // Network replies freeze while the CPU sleeps (partial wake lock expired).
        resolve: ref => new Promise(res => {
          const deliver = () => {
            if (window.__native.cpuAsleep) { setTimeout(deliver, 20); return; }
            res({ url: 'https://audio.test/stream/' + ref.id + '/full-length-song.mp3' });
          };
          setTimeout(deliver, delay);
        }),
        getLyrics: async () => ({ lyric: '' }),
      };
    }, resolveDelayMs * SCALE);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const start = async page => {
  await page.locator('#miniPlayBtn').click();
  await page.waitForFunction(() => __native.requested.length === 1 && __native.isPlaying);
};
const waitPrepared = page => page.waitForFunction(() => __native.prepared.length >= 2);

test('lockscreen + Activity killed: service autonomously plays prepared tracks to the end of the queue', () =>
  withNativeModel({}, async page => {
    await start(page);
    await waitPrepared(page);
    await page.evaluate(() => { __native.screenOff(); __native.killActivity(); });
    await page.waitForFunction(() => __native.requested.length >= 3, null, { timeout: 15000 });
    assert.deepEqual(await page.evaluate(() => __native.requested), ['A', 'B', 'C']);
  }));

test('lockscreen + slow 25s resolution: resolve wake lock keeps CPU awake past the old 18s window', () =>
  withNativeModel({ resolveDelayMs: 25000 }, async page => {
    await start(page);
    await page.evaluate(() => __native.screenOff());
    await page.waitForFunction(() => __native.requested.length >= 2, null, { timeout: 10000 });
    const s = await page.evaluate(() => ({ req: __native.requested, screenOn: __native.screenOn, sleeps: __native.sleepEvents }));
    assert.deepEqual(s.req, ['A', 'B']);
    assert.equal(s.screenOn, false, 'next track must start without the user waking the screen');
    assert.equal(s.sleeps, 0, 'CPU must not sleep while resolution is pending');
  }));

test('mid-track playback error with web alive: native asks web to re-resolve instead of stopping silently', () =>
  withNativeModel({}, async page => {
    await start(page);
    await page.waitForTimeout(300);
    await page.evaluate(() => __native.playerError());
    await page.waitForFunction(() => __native.requested.length >= 2, null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => __native.requested), ['A', 'A']);
  }));

test('playback error with Activity killed: service advances to the prepared next track', () =>
  withNativeModel({}, async page => {
    await start(page);
    await waitPrepared(page);
    await page.evaluate(() => { __native.screenOff(); __native.killActivity(); });
    await page.evaluate(() => __native.playerError());
    await page.waitForFunction(() => __native.requested.length >= 2, null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => __native.requested), ['A', 'B']);
  }));

test('silent web controller is backstopped by the native advance watchdog', () =>
  withNativeModel({}, async page => {
    await start(page);
    await waitPrepared(page);
    await page.evaluate(() => {
      __native.screenOff();
      window.onNativeTrackCompleted = () => {}; // frozen renderer: callback delivered but never acts
    });
    await page.waitForFunction(() => __native.requested.length >= 2, null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => __native.requested), ['A', 'B']);
  }));

test('notification next with Activity killed skips natively via the queue mirror', () =>
  withNativeModel({}, async page => {
    await start(page);
    await waitPrepared(page);
    await page.evaluate(() => { __native.screenOff(); __native.killActivity(); });
    await page.evaluate(() => __native.notificationNext());
    await page.waitForFunction(() => __native.requested.length >= 2, null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => __native.requested), ['A', 'B']);
  }));