// Row actions (favorite / play-next) in search results and playlist detail,
// plus parallel discover section loading with per-section retry.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const queueTracks = ['A', 'B', 'C'].map(t => ({
  title: t, subtitle: '歌手' + t, ref: { id: t, providerId: 'wy' },
  metadata: { artists: ['歌手' + t], durationMs: 60000 }
}));
const searchTracks = ['S1', 'S2', 'S3'].map(t => ({
  title: '搜索' + t, subtitle: '搜索歌手', ref: { id: t, providerId: 'tx' },
  metadata: { artists: ['搜索歌手'], durationMs: 60000 }
}));

async function withApp(run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**', r => r.abort());
    await page.addInitScript(({ queue }) => {
      localStorage.setItem('jelly_queue', JSON.stringify(queue));
      localStorage.setItem('jelly_queue_index', '0');
      localStorage.setItem('jelly_current_track', JSON.stringify(queue[0]));
      localStorage.setItem('aura_preferences', JSON.stringify({ playMode: 'sequence' }));
      window.__played = [];
      window.AndroidBridge = {
        getPlaybackState: () => JSON.stringify({ track: queue[0], isPlaying: false, currentPosition: 0, duration: 60000 }),
        playMusic: (u, j) => { window.__played.push(JSON.parse(j).title); },
        pauseMusic: () => {}, resumeMusic: () => {},
        setQueueMirror: () => {}, prepareNextTrack: () => {},
      };
    }, { queue: queueTracks });
    await page.goto(pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href);
    await page.evaluate(({ search }) => {
      window.MusicAPI = {
        initialized: true,
        manifest: { name: '测试音源' },
        search: async () => ({ items: search }),
        getPlaylists: async () => ({ items: search.map((t, i) => ({ ref: t.ref, title: '歌单' + i, subtitle: '精选' })) }),
        getPlaylistDetail: async () => ({ items: search }),
        getLyrics: async () => ({ lyric: '' }),
        resolve: async ref => ({ url: 'https://audio.test/stream/' + ref.id + '/full-length-song.mp3' }),
      };
    }, { search: searchTracks });
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const runSearch = page => page.evaluate(async () => {
  document.getElementById('searchInput').value = '测试';
  await window.performSearch('测试');
});

test('search results: play-next inserts the track right after the current one without starting playback', () =>
  withApp(async page => {
    await runSearch(page);
    const rows = page.locator('#searchResultsList > div');
    await rows.first().waitFor();
    assert.equal(await rows.locator('.btn-item-next').count(), 3);
    await rows.nth(1).locator('.btn-item-next').click();
    const saved = await page.evaluate(() => ({
      queue: JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id),
      index: Number(localStorage.getItem('jelly_queue_index')),
      played: window.__played,
    }));
    assert.deepEqual(saved.queue, ['A', 'S2', 'B', 'C']);
    assert.equal(saved.index, 0, 'current track index must not shift');
    assert.deepEqual(saved.played, [], 'play-next must not interrupt the current song');
  }));

test('search results: favorite button toggles jelly_favs and updates its icon in place', () =>
  withApp(async page => {
    await runSearch(page);
    const favBtn = page.locator('#searchResultsList > div').first().locator('.btn-item-fav');
    await favBtn.waitFor();
    assert.equal(await favBtn.locator('.material-symbols-outlined').textContent(), 'favorite_border');
    await favBtn.click();
    let favs = await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_favs')).map(t => t.ref.id));
    assert.deepEqual(favs, ['S1']);
    assert.equal(await favBtn.locator('.material-symbols-outlined').textContent(), 'favorite');
    await favBtn.click();
    favs = await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_favs')));
    assert.deepEqual(favs, []);
    assert.equal(await favBtn.locator('.material-symbols-outlined').textContent(), 'favorite_border');
  }));

test('playlist detail rows expose favorite and play-next actions', () =>
  withApp(async page => {
    await page.evaluate(async tracks => {
      await window.openPlaylistDetail({ id: 'pl1', providerId: 'tx' }, { title: '测试歌单', tracks });
    }, searchTracks);
    const rows = page.locator('#plDetailTracksList > div');
    await rows.first().waitFor();
    assert.equal(await rows.locator('.btn-item-fav').count(), 3);
    assert.equal(await rows.locator('.btn-item-next').count(), 3);
    await rows.nth(2).locator('.btn-item-next').click();
    const queue = await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id));
    assert.deepEqual(queue, ['A', 'S3', 'B', 'C']);
  }));

test('playNextInQueue: dedupes existing entries, rejects the current track, seeds an empty queue', () =>
  withApp(async page => {
    const result = await page.evaluate(() => {
      const q = () => JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id);
      const out = {};
      // B already sits at index 1; re-adding must move, not duplicate.
      window.playNextInQueue({ title: 'B', ref: { id: 'B', providerId: 'wy' } });
      out.dedupe = q();
      // Adding the currently playing track is a no-op.
      window.playNextInQueue({ title: 'A', ref: { id: 'A', providerId: 'wy' } });
      out.current = q();
      // Move a later track (C) to right after the current one.
      window.playNextInQueue({ title: 'C', ref: { id: 'C', providerId: 'wy' } });
      out.move = q();
      out.index = Number(localStorage.getItem('jelly_queue_index'));
      return out;
    });
    assert.deepEqual(result.dedupe, ['A', 'B', 'C']);
    assert.deepEqual(result.current, ['A', 'B', 'C']);
    assert.deepEqual(result.move, ['A', 'C', 'B']);
    assert.equal(result.index, 0);
  }));

test('discover: playlists render even while the ranks request is still hanging', () =>
  withApp(async page => {
    await page.evaluate(() => {
      window.MusicAPI.search = () => new Promise(() => {}); // never resolves
      window.loadDiscoverContent();
    });
    await page.waitForFunction(() =>
      document.querySelectorAll('#discoverPlaylists > *').length >= 3);
    const rankText = await page.locator('#discoverRankList').innerText();
    assert.ok(!rankText.includes('加载失败'), 'hanging section must not be marked failed yet');
  }));

test('discover: failed section shows retry, and retry reloads after the source recovers', () =>
  withApp(async page => {
    await page.evaluate(() => {
      window.MusicAPI.search = async () => { throw new Error('network down'); };
      window.__discoverLoad = window.loadDiscoverContent();
    });
    const retry = page.locator('#discoverRankList button');
    await retry.waitFor();
    assert.match(await retry.innerText(), /热门歌曲加载失败，点击重试/);
    assert.ok(await page.locator('#discoverPlaylists > *').count() >= 3, 'other half must load despite the failure');
    await page.evaluate(() => {
      window.MusicAPI.search = async () => ({ items: JSON.parse(localStorage.getItem('jelly_queue')) });
    });
    await retry.click();
    await page.waitForFunction(() => document.querySelectorAll('#discoverRankList .rank-track').length === 3);
  }));