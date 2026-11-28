const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const APP_URL = pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href;
const solidSvg = color => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${color}"/></svg>`);

async function withPage(setup, run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('https://**', route => route.abort());
    if (setup) await setup(page);
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

test('任务二：搜索结果与歌单详情行内提供收藏+下一首播放按钮，不打断当前播放且正确去重挪位', () =>
  withPage(
    async page => {
      await page.addInitScript(() => {
        const tracks = [
          { title: '第一首', subtitle: '歌手A', ref: { id: '1', providerId: 'wy' }, metadata: { artists: ['歌手A'] } },
          { title: '第二首', subtitle: '歌手B', ref: { id: '2', providerId: 'wy' }, metadata: { artists: ['歌手B'] } },
          { title: '第三首', subtitle: '歌手C', ref: { id: '3', providerId: 'wy' }, metadata: { artists: ['歌手C'] } },
        ];
        if (!localStorage.getItem('__task2_seeded')) {
          localStorage.setItem('__task2_seeded', '1');
          localStorage.setItem('jelly_queue', JSON.stringify(tracks));
          localStorage.setItem('jelly_queue_index', '0');
          localStorage.setItem('jelly_current_track', JSON.stringify(tracks[0]));
          localStorage.setItem('jelly_fav_playlists', JSON.stringify([{
            title: '测试歌单',
            author: '精选',
            ref: { id: 'pl-1', providerId: 'wy', pluginId: 'ceru-music-importer' },
            tracks,
            playlist: { trackCount: 3 },
            importStatus: { total: 3, complete: true },
          }]));
        }
        window.__playCalls = 0;
        window.AndroidBridge = {
          playMusic: () => { window.__playCalls++; },
          getPlaybackState: () => JSON.stringify({ track: tracks[0], isPlaying: true }),
        };
      });
    },
    async page => {
      // 1. Search results rowActions
      await page.evaluate(() => {
        window.MusicAPI = {
          initialized: true,
          search: async () => ({
            items: [
              { title: '第一首', subtitle: '歌手A', ref: { id: '1', providerId: 'wy' }, metadata: { artists: ['歌手A'] } },
              { title: '第三首', subtitle: '歌手C', ref: { id: '3', providerId: 'wy' }, metadata: { artists: ['歌手C'] } },
              { title: '新歌曲', subtitle: '歌手D', ref: { id: '4', providerId: 'wy' }, metadata: { artists: ['歌手D'] } },
            ],
          }),
          resolve: async () => ({ url: 'https://audio.test/full-length-song.mp3' }),
          getLyrics: async () => ({ lyric: '' }),
        };
        switchView('search');
      });
      await page.locator('#searchInput').fill('测试');
      await page.locator('#btnDoSearch').click();
      await page.locator('#searchResultsList .btn-item-fav').first().waitFor();

      assert.equal(await page.locator('#searchResultsList .btn-item-fav').count(), 3);
      assert.equal(await page.locator('#searchResultsList .btn-item-next').count(), 3);

      // Favorite toggle stops propagation and updates icon/color/title in place
      const favBtn = page.locator('#searchResultsList .btn-item-fav').nth(2);
      assert.equal(await favBtn.locator('.material-symbols-outlined').textContent(), 'favorite_border');
      await favBtn.click();
      assert.equal(await favBtn.locator('.material-symbols-outlined').textContent(), 'favorite');
      assert.equal(await favBtn.getAttribute('title'), '取消收藏');
      assert.equal(await page.evaluate(() => window.__playCalls), 0, 'favorite click must not trigger playback');

      // Play next for currently playing track -> toast without reordering
      await page.locator('#searchResultsList .btn-item-next').nth(0).click();
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id)),
        ['1', '2', '3']
      );

      // Play next for track 3 already in queue -> deduplicate & move right after track 1
      await page.locator('#searchResultsList .btn-item-next').nth(1).click();
      assert.deepEqual(
        await page.evaluate(() => ({
          ids: JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id),
          idx: localStorage.getItem('jelly_queue_index'),
        })),
        { ids: ['1', '3', '2'], idx: '0' }
      );

      // Play next for new track 4 -> insert right after track 1
      await page.locator('#searchResultsList .btn-item-next').nth(2).click();
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id)),
        ['1', '4', '3', '2']
      );
      assert.equal(await page.evaluate(() => window.__playCalls), 0, 'playNextInQueue must not interrupt current playback');

      // 2. Empty queue case via window.playNextInQueue
      await page.evaluate(() => {
        localStorage.setItem('jelly_queue', '[]');
        localStorage.removeItem('jelly_current_track');
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        window.playNextInQueue({ title: '空队首曲', subtitle: '歌手Z', ref: { id: '99', providerId: 'wy' } });
      });
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_queue')).map(t => t.ref.id)),
        ['99']
      );

      // 3. Playlist detail also has rowActions, and Library Favorites keeps .btn-item-unfav
      await page.evaluate(() => switchView('library'));
      await page.locator('#libraryPlaylistsList > div').first().click();
      await page.locator('#plDetailTracksList .btn-item-fav').first().waitFor();
      assert.equal(await page.locator('#plDetailTracksList .btn-item-fav').count(), 3);
      assert.equal(await page.locator('#plDetailTracksList .btn-item-next').count(), 3);

      await page.locator('#btnClosePlaylistDetail').click();
      await page.locator('#tabFavs').click();
      assert.equal(await page.locator('#librarySongList .btn-item-unfav').count(), 1, 'favorites list keeps original unfav button');
      assert.equal(await page.locator('#librarySongList .btn-item-next').count(), 0);
    }
  )
);

test('任务三：发现页热歌榜与推荐歌单并行加载，单侧失败或为空展示重试并可恢复', () =>
  withPage(null, async page => {
    const art = solidSvg('#5288c4');
    await page.evaluate(art => {
      window.__ranksShouldFail = true;
      window.__playlistsShouldFail = false;
      window.__timeline = [];
      const track = { title: '热歌一', subtitle: '歌手', ref: { id: 'r1', providerId: 'tx' }, metadata: { artists: ['歌手'], artworkUrl: art } };
      const playlist = { title: '精选歌单A', subtitle: '推荐', ref: { id: 'p1', providerId: 'tx' }, artworkUrl: art };
      window.MusicAPI = {
        initialized: true,
        manifest: { name: '测试音源' },
        search: async (query) => {
          if (query !== '热门') return { items: [track] };
          window.__timeline.push('ranks:start');
          await new Promise(r => setTimeout(r, 80));
          window.__timeline.push('ranks:end');
          if (window.__ranksShouldFail) throw new Error('榜单超时');
          return { items: [track] };
        },
        getPlaylists: async () => {
          window.__timeline.push('playlists:start');
          if (window.__playlistsShouldFail) return { items: [] };
          return { items: [playlist] };
        },
      };
    }, art);

    await page.evaluate(() => window.loadDiscoverContent());

    // Playlists started and succeeded before slow ranks finished (proving parallel execution)
    const timeline = await page.evaluate(() => window.__timeline);
    assert.ok(timeline.indexOf('playlists:start') < timeline.indexOf('ranks:end'), `playlists must start in parallel before ranks settles: ${JSON.stringify(timeline)}`);
    assert.match(await page.locator('#discoverPlaylists').textContent(), /精选歌单A/);
    assert.match(await page.locator('#discoverRankList').textContent(), /热歌榜加载失败，点击重试/);

    // Now test playlists empty -> retry button, and clicking retry recovers both
    await page.evaluate(() => {
      window.__ranksShouldFail = false;
      window.__playlistsShouldFail = true;
    });
    await page.locator('#discoverRankList button').click();
    await page.waitForFunction(() => document.querySelector('#discoverRankList').textContent.includes('热歌一'));
    assert.match(await page.locator('#discoverPlaylists').textContent(), /推荐歌单加载失败，点击重试/);

    await page.evaluate(() => { window.__playlistsShouldFail = false; });
    await page.locator('#discoverPlaylists button').click();
    await page.waitForFunction(() => document.querySelector('#discoverPlaylists').textContent.includes('精选歌单A'));
  })
);

test('任务四：播放页背景烘焙 96x96 预模糊纹理、释放 will-change、刷新玻璃面并兼容无 CORS 降级', () =>
  withPage(null, async page => {
    await page.evaluate(() => openFullPlayer());
    const imgA = solidSvg('#1d3557');
    const imgB = solidSvg('#e63946');

    await page.evaluate(url => AuraBackdrop.setArtwork(url), imgA);
    await page.waitForFunction(url => document.querySelector('.player-artwork-backdrop').dataset.artwork === url, imgA);

    const firstLayer = await page.locator('.player-artwork-layer').first().evaluate(node => ({
      preblurred: node.classList.contains('is-preblurred'),
      bg: node.style.backgroundImage,
      willChange: getComputedStyle(node).willChange,
      filter: getComputedStyle(node).filter,
    }));
    assert.equal(firstLayer.preblurred, true, 'decodable CORS-safe artwork should use preblurred texture');
    assert.match(firstLayer.bg, /data:image\/jpeg/, 'baked backdrop should be a JPEG data URL');
    assert.equal(firstLayer.willChange, 'auto', 'must not hold permanent will-change: opacity');
    assert.doesNotMatch(firstLayer.filter, /blur\(/, 'preblurred layer must skip live CSS blur');

    // Crossfade to second artwork and ensure animation finishes cleanly and glass surfaces restore opacity
    await page.evaluate(url => AuraBackdrop.setArtwork(url), imgB);
    await page.waitForFunction(url => document.querySelector('.player-artwork-backdrop').dataset.artwork === url, imgB);
    await page.waitForTimeout(80);
    const afterFade = await page.evaluate(() => {
      const layers = document.querySelectorAll('.player-artwork-layer');
      const controls = document.getElementById('fullPlayerControlsRow');
      return {
        layerCount: layers.length,
        willChange: layers[0].style.willChange,
        controlsInlineOpacity: controls.style.opacity,
      };
    });
    assert.equal(afterFade.layerCount, 1);
    assert.equal(afterFade.willChange, 'auto');
    assert.equal(afterFade.controlsInlineOpacity, '', 'refreshGlass must restore original inline opacity after double rAF');

    // Simulate CORS taint (canvas.toDataURL throws SecurityError) -> gracefully falls back to CSS blur path
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.__origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function () {
        throw new DOMException('Tainted canvas', 'SecurityError');
      };
    });
    const imgC = solidSvg('#2a9d8f');
    await page.evaluate(url => AuraBackdrop.setArtwork(url), imgC);
    await page.waitForFunction(url => document.querySelector('.player-artwork-backdrop').dataset.artwork === url, imgC);

    const fallbackLayer = await page.locator('.player-artwork-layer').first().evaluate(node => ({
      preblurred: node.classList.contains('is-preblurred'),
      filter: getComputedStyle(node).filter,
    }));
    assert.equal(fallbackLayer.preblurred, false, 'tainted canvas must fall back to non-preblurred CSS blur path');
    assert.match(fallbackLayer.filter, /blur\(28px\)/, 'fallback layer preserves liquid glass blur visuals');
  })
);
