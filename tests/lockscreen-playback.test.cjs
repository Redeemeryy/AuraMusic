const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const TIME_SCALE = 50; // 1 real ms == 50 simulated ms
const APP_URL = pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href;

const makeTrack = (id, title, extra = {}) => ({
  title,
  subtitle: extra.subtitle || `歌手${id}`,
  ref: { id: String(id), providerId: extra.providerId || 'wy' },
  metadata: {
    artists: extra.artists || [`歌手${id}`, `合作者${id}`],
    artworkUrl: extra.artworkUrl || `http://cover.test/${id}.jpg`,
    durationMs: 180000,
    qualities: ['320k', 'flac'],
  },
});

async function withNativeHarness(tracks, initialMode, run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('https://**', route => route.abort());
    await page.route('http://**', route => route.abort());

    await page.addInitScript(({ tracks, initialMode, TIME_SCALE }) => {
      localStorage.setItem('aura_preferences', JSON.stringify({ playMode: initialMode }));
      localStorage.setItem('jelly_queue', JSON.stringify(tracks));
      localStorage.setItem('jelly_queue_index', '0');
      localStorage.setItem('jelly_current_track', JSON.stringify(tracks[0]));

      const RESOLVE_LOCK_TIMEOUT_MS = 90000;
      const ADVANCE_WATCHDOG_MS = 30000;
      const ERROR_WATCHDOG_MS = 20000;
      const MAX_PREPARED_TRACKS = 3;
      const MAX_URL_CACHE = 24;
      const startPerf = performance.now();
      const simNow = () => (performance.now() - startPerf) * TIME_SCALE;

      function trackKey(providerId, id) {
        const cleanId = String(id ?? '').trim();
        if (!cleanId) return '';
        const cleanProvider = String(providerId ?? '').trim() || 'tx';
        return `${cleanProvider}:${cleanId}`;
      }

      function extractTrackKey(obj) {
        if (!obj) return '';
        const parsed = typeof obj === 'string' ? (() => { try { return JSON.parse(obj); } catch (_) { return null; } })() : obj;
        if (!parsed) return '';
        const provider = parsed.ref?.providerId || parsed.source || '';
        const id = parsed.ref?.id ?? parsed.id ?? '';
        return trackKey(provider, id);
      }

      function nextQueueIndex(mode, current, size) {
        if (size <= 0) return -1;
        if (current < 0 || current >= size) return 0;
        if (mode === 'loop') return current;
        return (current + 1) % size;
      }

      function previousQueueIndex(current, size) {
        if (size <= 0) return -1;
        if (current < 0 || current >= size) return size - 1;
        return current === 0 ? size - 1 : current - 1;
      }

      function preparedMatchesNext(mode, preparedKey, expectedNextKey) {
        if (mode === 'loop') return false;
        if (mode === 'shuffle') return true;
        return Boolean(expectedNextKey) && preparedKey === expectedNextKey;
      }

      const service = {
        activityAlive: true,
        queueMirror: null,
        preparedTracks: [],
        urlCache: new Map(),
        currentTrackJson: null,
        currentTrackUrl: null,
        currentLyricTrackKey: '',
        isPlaying: false,
        isPlayDesired: false,
        wakeLockHeld: false,
        wakeLockExpiresSimMs: 0,
        wakeLockTimer: null,
        cpuSleptDuringResolve: false,
        watchdogTimer: null,
        watchdogTriggers: 0,
        playLog: [],
        resolveRequests: [],
        rejectedPrepares: 0,
        consecutiveAutonomousErrors: 0,

        putUrlCache(key, url) {
          if (!key || !url) return;
          if (this.urlCache.has(key)) this.urlCache.delete(key);
          this.urlCache.set(key, url);
          while (this.urlCache.size > MAX_URL_CACHE) {
            const firstKey = this.urlCache.keys().next().value;
            this.urlCache.delete(firstKey);
          }
        },

        acquireLocks() {
          if (this.wakeLockTimer) clearTimeout(this.wakeLockTimer);
          this.wakeLockHeld = true;
          this.wakeLockExpiresSimMs = simNow() + 2 * 3600 * 1000;
          this.wakeLockTimer = null;
        },

        acquireResolveLock(timeoutMs = RESOLVE_LOCK_TIMEOUT_MS) {
          const bounded = Math.max(1000, Math.min(timeoutMs, RESOLVE_LOCK_TIMEOUT_MS));
          if (this.wakeLockTimer) clearTimeout(this.wakeLockTimer);
          this.wakeLockHeld = true;
          this.wakeLockExpiresSimMs = simNow() + bounded;
          this.wakeLockTimer = setTimeout(() => {
            this.wakeLockTimer = null;
            this.wakeLockHeld = false;
            if (this.isPlayDesired && !this.isPlaying) {
              this.cpuSleptDuringResolve = true;
            }
          }, bounded / TIME_SCALE);
        },

        releaseLocks() {
          if (this.wakeLockTimer) clearTimeout(this.wakeLockTimer);
          this.wakeLockTimer = null;
          this.wakeLockHeld = false;
        },

        cancelPendingWebAdvance() {
          if (this.watchdogTimer) clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        },

        scheduleWatchdog(timeoutMs) {
          this.cancelPendingWebAdvance();
          this.watchdogTimer = setTimeout(() => {
            this.watchdogTimer = null;
            this.watchdogTriggers++;
            if (!this.playAutonomousNext()) {
              this.isPlayDesired = false;
              this.releaseLocks();
              if (this.activityAlive) window.onNativePlaybackStateChanged?.(false);
            }
          }, timeoutMs / TIME_SCALE);
        },

        setQueueMirror(json) {
          try {
            this.queueMirror = JSON.parse(json);
          } catch (_) {}
        },

        prepareNextTrack(url, trackJson, forLyricTrackKey) {
          if (!url || !trackJson) return;
          if (!forLyricTrackKey || forLyricTrackKey !== this.currentLyricTrackKey) {
            this.rejectedPrepares++;
            return;
          }
          const key = extractTrackKey(trackJson);
          if (key) {
            this.putUrlCache(key, url);
            const idx = this.preparedTracks.findIndex(item => item.key === key);
            if (idx >= 0) {
              this.preparedTracks[idx] = { url, trackJson, key };
              return;
            }
          }
          while (this.preparedTracks.length >= MAX_PREPARED_TRACKS) {
            this.preparedTracks.shift();
          }
          this.preparedTracks.push({ url, trackJson, key });
        },

        findTrackIndexInMirror(tracksList, preferredIndex, targetKey) {
          if (!Array.isArray(tracksList) || tracksList.length === 0) return -1;
          const size = tracksList.length;
          if (targetKey) {
            if (preferredIndex >= 0 && preferredIndex < size && extractTrackKey(tracksList[preferredIndex]) === targetKey) {
              return preferredIndex;
            }
            const found = tracksList.findIndex(t => extractTrackKey(t) === targetKey);
            if (found >= 0) return found;
          }
          return preferredIndex >= 0 && preferredIndex < size ? preferredIndex : -1;
        },

        buildTrackInfoFromWebTrack(track) {
          const providerId = track.ref?.providerId || track.source || 'tx';
          const id = track.ref?.id ?? track.id ?? '';
          const artists = Array.isArray(track.metadata?.artists) && track.metadata.artists.length
            ? track.metadata.artists.join(' / ')
            : (track.subtitle || '未知艺术家');
          let coverUrl = track.metadata?.artworkUrl
            || track.artworkUrl
            || track.song?.img
            || track.data?.song?.img
            || track.data?.album_img
            || track.raw?.img
            || track.raw?.pic
            || '';
          if (coverUrl.startsWith('http://')) {
            coverUrl = 'https://' + coverUrl.slice(7);
          }
          const lyricKey = JSON.stringify([providerId, String(id || track.title || ''), `native-${Math.floor(simNow())}`]);
          return JSON.stringify({
            id,
            ref: track.ref || { id, providerId },
            subtitle: track.subtitle || artists,
            metadata: track.metadata,
            title: track.title || '未知曲目',
            artist: artists,
            coverUrl,
            duration: track.metadata?.durationMs || 0,
            isFavorite: Boolean(track.isFavorite),
            bluetoothLyrics: false,
            lyricTrackKey: lyricKey,
          });
        },

        play(url, trackInfoJson, fromWeb = true) {
          this.cancelPendingWebAdvance();
          if (fromWeb) {
            this.preparedTracks.length = 0;
            this.consecutiveAutonomousErrors = 0;
          }
          this.currentTrackJson = trackInfoJson;
          this.currentTrackUrl = url;
          const parsed = JSON.parse(trackInfoJson);
          const key = extractTrackKey(parsed);
          this.currentLyricTrackKey = parsed.lyricTrackKey || String(parsed.id || '');
          this.putUrlCache(key, url);
          this.isPlayDesired = true;
          this.isPlaying = !this.failAllPlays;
          this.acquireLocks();
          this.playLog.push({
            title: parsed.title,
            id: String(parsed.ref?.id ?? parsed.id ?? ''),
            url,
            fromWeb,
            key,
            artist: parsed.artist,
            coverUrl: parsed.coverUrl,
            lyricTrackKey: this.currentLyricTrackKey,
          });
          if (this.failAllPlays) {
            setTimeout(() => this.simulatePlayerError(), 15);
            return;
          }
          if (this.activityAlive) {
            if (!fromWeb) {
              queueMicrotask(() => {
                if (this.activityAlive) window.syncPlaybackFromNative?.();
              });
            }
            queueMicrotask(() => {
              if (this.activityAlive) window.onNativePlaybackStateChanged?.(true);
            });
          }
        },

        playAutonomousNext(allowLoopReplay = true) {
          const mirror = this.queueMirror;
          const mode = mirror?.mode || 'sequence';
          const tracksList = Array.isArray(mirror?.tracks) ? mirror.tracks : [];
          const size = tracksList.length;
          const curKey = extractTrackKey(this.currentTrackJson);
          const curIdx = this.findTrackIndexInMirror(tracksList, mirror?.index ?? -1, curKey);

          if (mode === 'loop' && allowLoopReplay) {
            const replayUrl = this.currentTrackUrl || (curKey ? this.urlCache.get(curKey) : null);
            if (replayUrl && this.currentTrackJson) {
              this.play(replayUrl, this.currentTrackJson, false);
              return true;
            }
            return false;
          }

          const effectiveMode = !allowLoopReplay && mode === 'loop' ? 'sequence' : mode;
          const expectedNextIdx = nextQueueIndex(effectiveMode, curIdx, size);
          const expectedNextKey = expectedNextIdx >= 0 && expectedNextIdx < size
            ? extractTrackKey(tracksList[expectedNextIdx])
            : '';

          if (this.preparedTracks.length > 0) {
            const matchIdx = size === 0
              ? 0
              : this.preparedTracks.findIndex(item => preparedMatchesNext(effectiveMode, item.key, expectedNextKey));
            if (matchIdx >= 0) {
              const [prepared] = this.preparedTracks.splice(matchIdx, 1);
              const targetIdx = this.findTrackIndexInMirror(tracksList, expectedNextIdx, prepared.key);
              if (this.queueMirror && targetIdx >= 0) this.queueMirror.index = targetIdx;
              this.play(prepared.url, prepared.trackJson, false);
              return true;
            }
          }

          return this.playAutonomousRelative(1);
        },

        playAutonomousRelative(stepDirection) {
          const mirror = this.queueMirror;
          const tracksList = Array.isArray(mirror?.tracks) ? mirror.tracks : [];
          const size = tracksList.length;
          if (size <= 0) return false;
          const curKey = extractTrackKey(this.currentTrackJson);
          const curIdx = this.findTrackIndexInMirror(tracksList, mirror?.index ?? -1, curKey);
          const firstIdx = stepDirection < 0
            ? previousQueueIndex(curIdx, size)
            : nextQueueIndex('sequence', curIdx, size);
          if (firstIdx < 0 || firstIdx >= size) return false;
          const dir = stepDirection < 0 ? -1 : 1;
          for (let offset = 0; offset < size; offset++) {
            const idx = ((firstIdx + offset * dir) % size + size) % size;
            if (size > 1 && idx === curIdx) continue;
            const candidate = tracksList[idx];
            const key = extractTrackKey(candidate);
            if (!key) continue;
            const prepIdx = this.preparedTracks.findIndex(item => item.key === key);
            if (prepIdx >= 0) {
              const [prepared] = this.preparedTracks.splice(prepIdx, 1);
              mirror.index = idx;
              this.play(prepared.url, prepared.trackJson, false);
              return true;
            }
            const cachedUrl = this.urlCache.get(key);
            if (cachedUrl) {
              mirror.index = idx;
              this.play(cachedUrl, this.buildTrackInfoFromWebTrack(candidate), false);
              return true;
            }
          }
          return false;
        },

        simulateTrackEnded() {
          this.isPlaying = false;
          if (this.activityAlive) {
            this.isPlayDesired = true;
            this.acquireResolveLock();
            this.scheduleWatchdog(ADVANCE_WATCHDOG_MS);
            window.onNativePlaybackStateChanged?.(false);
            window.onNativeTrackCompleted?.();
          } else {
            if (!this.playAutonomousNext()) {
              this.isPlayDesired = false;
              this.releaseLocks();
            }
          }
        },

        simulatePlayerError() {
          this.isPlaying = false;
          if (this.activityAlive && this.currentTrackJson) {
            this.isPlayDesired = true;
            this.acquireResolveLock();
            this.scheduleWatchdog(ERROR_WATCHDOG_MS);
            this.resolveRequests.push({ trackJson: this.currentTrackJson, reason: 'error' });
            window.onNativePlaybackStateChanged?.(false);
            window.onNativeResolveRequest?.(this.currentTrackJson, 'error');
          } else {
            this.consecutiveAutonomousErrors++;
            if (this.consecutiveAutonomousErrors > 3 || !this.playAutonomousNext()) {
              this.isPlayDesired = false;
              this.releaseLocks();
            }
          }
        },

        skipFromSystem(action) {
          if (this.activityAlive) {
            this.isPlayDesired = true;
            this.acquireResolveLock();
            if (action === 'next' || action === 'prev') {
              this.scheduleWatchdog(ADVANCE_WATCHDOG_MS);
            }
            window.dispatchMediaEvent?.(action);
            return;
          }
          if (action === 'next') {
            if (!this.playAutonomousNext(false)) this.playAutonomousNext(true);
          } else if (action === 'prev') {
            this.playAutonomousRelative(-1);
          } else if (action === 'toggle') {
            if (this.isPlaying) {
              this.cancelPendingWebAdvance();
              this.isPlaying = false;
              this.isPlayDesired = false;
              this.releaseLocks();
            } else if (this.currentTrackUrl && this.currentTrackJson) {
              this.play(this.currentTrackUrl, this.currentTrackJson, false);
            } else {
              this.playAutonomousNext();
            }
          }
        },

        killActivity() {
          this.activityAlive = false;
        },

        reviveActivity() {
          this.activityAlive = true;
          window.syncPlaybackFromNative?.();
        },
      };

      window.__nativeService = service;
      window.AndroidBridge = {
        playMusic: (url, json) => service.play(url, json, true),
        pauseMusic: () => {
          service.cancelPendingWebAdvance();
          service.isPlaying = false;
          service.isPlayDesired = false;
          service.releaseLocks();
          if (service.activityAlive) window.onNativePlaybackStateChanged?.(false);
        },
        resumeMusic: () => {
          service.isPlaying = true;
          service.isPlayDesired = true;
          service.acquireLocks();
          if (service.activityAlive) window.onNativePlaybackStateChanged?.(true);
        },
        setQueueMirror: json => service.setQueueMirror(json),
        prepareNextTrack: (url, trackJson, forKey) => service.prepareNextTrack(url, trackJson, forKey),
        getPlaybackState: () => JSON.stringify({
          isPlaying: service.isPlaying,
          currentPosition: 0,
          duration: 180000,
          track: service.currentTrackJson ? JSON.parse(service.currentTrackJson) : null,
        }),
      };
    }, { tracks, initialMode, TIME_SCALE });

    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.__resolveCounts = {};
      window.__resolveDelayById = {};
      window.__urlVersion = 1;
      window.MusicAPI = {
        initialized: true,
        resolve: async (ref) => {
          const id = String(ref.id);
          window.__resolveCounts[id] = (window.__resolveCounts[id] || 0) + 1;
          const delayMs = window.__resolveDelayById[id] || 0;
          if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));
          return {
            url: `https://audio.test/stream-${id}-v${window.__urlVersion}-${window.__resolveCounts[id]}.mp3`,
            actualQuality: '320k',
          };
        },
        getLyrics: async () => ({ lyric: '' }),
        search: async () => ({ items: [] }),
        getPlaylists: async () => ({ items: [] }),
      };
    });

    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const sampleQueue = [
  makeTrack('1', '星海序曲'),
  makeTrack('2', '风起云涌'),
  makeTrack('3', '夜航船'),
];

test('1. Activity 被杀后原生服务自主连续播完整队列并循环，唤醒后 Web 无缝收养', () =>
  withNativeHarness(sampleQueue, 'sequence', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1 && __nativeService.preparedTracks.length === 2);

    const beforeKill = await page.evaluate(() => ({
      mirrorSize: __nativeService.queueMirror?.tracks?.length,
      preparedKeys: __nativeService.preparedTracks.map(p => p.key),
    }));
    assert.equal(beforeKill.mirrorSize, 3);
    assert.deepEqual(beforeKill.preparedKeys, ['wy:2', 'wy:3']);

    // Simulate OS killing Activity / WebView under screen-off memory pressure
    await page.evaluate(() => {
      __nativeService.killActivity();
      __nativeService.simulateTrackEnded(); // 1 -> 2 (prepared)
      __nativeService.simulateTrackEnded(); // 2 -> 3 (prepared)
      __nativeService.simulateTrackEnded(); // 3 -> 1 (urlCache fallback + buildTrackInfoFromWebTrack)
    });

    const log = await page.evaluate(() => __nativeService.playLog);
    assert.deepEqual(log.map(item => [item.id, item.fromWeb]), [
      ['1', true],
      ['2', false],
      ['3', false],
      ['1', false],
    ]);
    // Verify buildTrackInfoFromWebTrack upgraded http -> https, joined artists, and generated native lyricTrackKey
    assert.equal(log[3].artist, '歌手1 / 合作者1');
    assert.equal(log[3].coverUrl, 'https://cover.test/1.jpg');
    assert.match(log[3].lyricTrackKey, /"native-\d+"/);

    // Revive Activity and verify Web adopts track 1 and re-prefetches upcoming tracks
    await page.evaluate(() => __nativeService.reviveActivity());
    await page.waitForFunction(() => __nativeService.preparedTracks.length === 2);
    assert.equal(await page.locator('#miniTitle').textContent(), '星海序曲');
  })
);

test('2. 25 秒慢解析期间解析锁保持 CPU 唤醒不休眠，解析完成后正常切歌且不误触发看门狗', () =>
  withNativeHarness(sampleQueue, 'sequence', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1 && __nativeService.preparedTracks.length === 2);

    // Configure 25 simulated seconds (500ms real at 1:50 scale) — longer than old 18s lock, within 30s watchdog & 90s lock
    await page.evaluate(() => {
      window.__resolveDelayById['2'] = 25000 / 50;
      __nativeService.simulateTrackEnded();
    });

    // Wait 20 simulated seconds (400ms real — past the old 18s limit)
    await page.waitForTimeout(400);
    const midStatus = await page.evaluate(() => ({
      wakeLockHeld: __nativeService.wakeLockHeld,
      cpuSlept: __nativeService.cpuSleptDuringResolve,
      watchdogTriggers: __nativeService.watchdogTriggers,
    }));
    assert.equal(midStatus.wakeLockHeld, true, '90s resolve lock must still hold CPU awake at 20s');
    assert.equal(midStatus.cpuSlept, false, 'CPU must not sleep during 25s slow resolve');
    assert.equal(midStatus.watchdogTriggers, 0, '30s watchdog must not fire before 25s slow resolve finishes');

    await page.waitForFunction(() => __nativeService.playLog.length === 2);
    const finalState = await page.evaluate(() => ({
      lastPlay: __nativeService.playLog.at(-1),
      cpuSlept: __nativeService.cpuSleptDuringResolve,
      watchdogTriggers: __nativeService.watchdogTriggers,
    }));
    assert.equal(finalState.lastPlay.id, '2');
    assert.equal(finalState.lastPlay.fromWeb, true);
    assert.equal(finalState.cpuSlept, false);
    assert.equal(finalState.watchdogTriggers, 0);
  })
);

test('3. Web 存活时 ExoPlayer 出错触发 onNativeResolveRequest 重解析，且连续失败上限 3 次防死循环', () =>
  withNativeHarness(sampleQueue, 'sequence', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1);
    const initialUrl = await page.evaluate(() => __nativeService.currentTrackUrl);

    // Trigger playback error while Web is alive; fresh URL should recover playback
    await page.evaluate(() => {
      window.__urlVersion = 2;
      __nativeService.simulatePlayerError();
    });
    await page.waitForFunction(() => __nativeService.playLog.length === 2);
    const recovered = await page.evaluate(() => ({
      url: __nativeService.currentTrackUrl,
      id: __nativeService.playLog.at(-1).id,
      requests: __nativeService.resolveRequests.length,
    }));
    assert.equal(recovered.id, '1');
    assert.notEqual(recovered.url, initialUrl, 're-resolve must deliver a fresh URL');
    assert.equal(recovered.requests, 1);

    // Verify retry cap: continuous player errors before playback stabilizes stop at 3 auto-recoveries
    await page.evaluate(() => {
      __nativeService.failAllPlays = true;
      __nativeService.playLogBeforeLoop = __nativeService.playLog.length;
      __nativeService.simulatePlayerError();
    });
    await page.waitForFunction(() => __nativeService.playLog.length >= __nativeService.playLogBeforeLoop + 3);
    await page.waitForTimeout(150);
    const loopResult = await page.evaluate(() => ({
      webRetryPlays: __nativeService.playLog.slice(__nativeService.playLogBeforeLoop).filter(item => item.fromWeb).length,
      resolveRequests: __nativeService.resolveRequests.length,
    }));
    assert.equal(loopResult.webRetryPlays, 3, 'auto-recovery must stop after 3 consecutive retries');
    assert.ok(loopResult.resolveRequests >= 4, '4th error request must be dropped by retry cap');
  })
);

test('4. Activity 被杀时 ExoPlayer 出错自动跳到 prepared 曲目继续播放', () =>
  withNativeHarness(sampleQueue, 'sequence', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1 && __nativeService.preparedTracks.length === 2);

    await page.evaluate(() => {
      __nativeService.killActivity();
      __nativeService.simulatePlayerError(); // Track 1 fails -> jumps to prepared Track 2
    });
    const afterFirstErr = await page.evaluate(() => ({
      last: __nativeService.playLog.at(-1),
      isPlaying: __nativeService.isPlaying,
      remainingPrepared: __nativeService.preparedTracks.map(p => p.key),
    }));
    assert.equal(afterFirstErr.last.id, '2');
    assert.equal(afterFirstErr.last.fromWeb, false);
    assert.equal(afterFirstErr.isPlaying, true);
    assert.deepEqual(afterFirstErr.remainingPrepared, ['wy:3']);

    // Second error jumps to prepared Track 3
    await page.evaluate(() => __nativeService.simulatePlayerError());
    const afterSecondErr = await page.evaluate(() => __nativeService.playLog.at(-1));
    assert.equal(afterSecondErr.id, '3');
    assert.equal(afterSecondErr.fromWeb, false);
  })
);

test('5. 通知栏下一首/上一首在 Activity 存活时走 Web，Activity 被杀时原生完成切歌', () =>
  withNativeHarness(sampleQueue, 'sequence', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1 && __nativeService.preparedTracks.length === 2);

    // Alive: notification Next routes via dispatchMediaEvent -> Web plays Track 2 and prefetches 3 & 1
    await page.evaluate(() => __nativeService.skipFromSystem('next'));
    await page.waitForFunction(() => __nativeService.playLog.length === 2 && __nativeService.preparedTracks.length === 2);
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).id), '2');
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).fromWeb), true);

    // Dead: notification Next uses prepared Track 3, notification Prev uses urlCache back to Track 2
    await page.evaluate(() => {
      __nativeService.killActivity();
      __nativeService.skipFromSystem('next');
    });
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).id), '3');
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).fromWeb), false);

    await page.evaluate(() => __nativeService.skipFromSystem('prev'));
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).id), '2');
    assert.equal(await page.evaluate(() => __nativeService.playLog.at(-1).fromWeb), false);
  })
);

test('6. 单曲循环模式下 Activity 被杀仍持续重播当前曲目，且过期 key 预解析会被拒收', () =>
  withNativeHarness(sampleQueue, 'loop', async page => {
    await page.locator('#miniPlayBtn').click();
    await page.waitForFunction(() => __nativeService.playLog.length === 1);
    await page.waitForTimeout(80);

    // Loop mode must not prefetch upcoming tracks, and stale prepareNextTrack must be rejected
    const loopCheck = await page.evaluate(() => {
      __nativeService.prepareNextTrack('https://audio.test/stale.mp3', JSON.stringify({ id: '99', ref: { id: '99', providerId: 'wy' }, title: '过期歌' }), 'stale-lyric-key');
      return {
        mode: __nativeService.queueMirror?.mode,
        preparedCount: __nativeService.preparedTracks.length,
        rejectedPrepares: __nativeService.rejectedPrepares,
      };
    });
    assert.equal(loopCheck.mode, 'loop');
    assert.equal(loopCheck.preparedCount, 0);
    assert.equal(loopCheck.rejectedPrepares, 1);

    await page.evaluate(() => {
      __nativeService.killActivity();
      __nativeService.simulateTrackEnded();
      __nativeService.simulateTrackEnded();
    });
    const log = await page.evaluate(() => __nativeService.playLog);
    assert.deepEqual(log.map(item => [item.id, item.fromWeb]), [
      ['1', true],
      ['1', false],
      ['1', false],
    ]);
  })
);
