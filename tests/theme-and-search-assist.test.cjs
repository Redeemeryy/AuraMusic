const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const APP_URL = pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href;

const luminance = color => {
  const [r, g, b] = color.match(/\d+/g).slice(0, 3).map(ch => {
    const v = Number(ch) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

async function withPage(setup, run, viewport = { width: 393, height: 852 }) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport });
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

test('深色模式支持跟随系统、手动浅色/深色切换、持久化、原生状态栏同步与降低透明度高对比度', () =>
  withPage(
    async page => {
      await page.addInitScript(() => {
        window.__themeBridgeCalls = [];
        window.AndroidBridge = {
          setSystemTheme: isDark => window.__themeBridgeCalls.push(Boolean(isDark)),
        };
      });
    },
    async page => {
      const cdp = await page.context().newCDPSession(page);

      // Default mode is system; follows prefers-color-scheme
      assert.equal(await page.evaluate(() => document.documentElement.dataset.themeMode), 'system');
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);

      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
      assert.equal(await page.evaluate(() => window.__themeBridgeCalls.at(-1)), true);

      // Manual light override ignores system dark mode and persists across reload
      await page.evaluate(() => switchView('settings'));
      await page.locator('#themeModeSelector [data-theme-mode="light"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);
      assert.equal(await page.locator('#themeModeSelector [data-theme-mode="light"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.__themeBridgeCalls.at(-1)), false);

      await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.themeMode), 'light');

      // Manual dark override works even under light system scheme, and persists
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
      await page.evaluate(() => switchView('settings'));
      await page.locator('#themeModeSelector [data-theme-mode="dark"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(9, 17, 31)');
      assert.equal(await page.evaluate(() => window.__themeBridgeCalls.at(-1)), true);

      await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
      assert.equal(await page.locator('#themeModeSelector [data-theme-mode="dark"]').getAttribute('aria-pressed'), 'true');

      // Dark + reduced transparency keeps solid background with >= 4.5:1 text contrast
      await page.evaluate(() => switchView('settings'));
      await page.locator('#settingReduceTransparency').check();
      const contrastInfo = await page.evaluate(() => {
        const card = document.querySelector('#view-settings .settings-group');
        const label = card.querySelector('.setting-row > span:first-child');
        return {
          bg: getComputedStyle(card).backgroundColor,
          fg: getComputedStyle(label).color,
          filter: getComputedStyle(card).backdropFilter,
        };
      });
      assert.equal(contrastInfo.filter, 'none');
      const [hi, lo] = [contrastInfo.bg, contrastInfo.fg].map(luminance).sort((a, b) => b - a);
      assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, `dark solid mode must keep WCAG AA contrast: ${JSON.stringify(contrastInfo)}`);
      await page.locator('#settingReduceTransparency').uncheck();

      // Native uiMode callback syncs when themeMode is system
      await page.locator('#themeModeSelector [data-theme-mode="system"]').click();
      await page.evaluate(() => window.onNativeSystemThemeChanged(true));
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
      await page.evaluate(() => window.onNativeSystemThemeChanged(false));
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);

      // Verify zero horizontal overflow in dark mode across narrow & landscape sizes
      await page.locator('#themeModeSelector [data-theme-mode="dark"]').click();
      for (const [width, height] of [[320, 640], [800, 360]]) {
        await page.setViewportSize({ width, height });
        for (const view of ['discover', 'search', 'library', 'settings']) {
          await page.evaluate(v => switchView(v), view);
          const dims = await page.locator(`#view-${view}`).evaluate(n => [n.clientWidth, n.scrollWidth]);
          assert.ok(dims[1] <= dims[0] + 1, `dark ${view} overflow at ${width}x${height}: ${dims}`);
        }
      }
    }
  )
);

test('搜索框点击展开历史与联想面板：记录去重/单删/清空、tips 优先、轻量歌曲搜索回退及点击直搜', () =>
  withPage(null, async page => {
    await page.evaluate(() => {
      window.__tipCalls = [];
      window.__searchCalls = [];
      window.__tipsPayload = [];
      window.MusicAPI = {
        initialized: true,
        getSearchTips: async (q, src) => {
          window.__tipCalls.push([q, src]);
          return window.__tipsPayload;
        },
        search: async (q, src, _page, limit) => {
          window.__searchCalls.push([q, src, limit]);
          return {
            items: [
              { title: `${q} (原版)`, subtitle: '周杰伦', ref: { id: 's1', providerId: 'tx' }, metadata: { artists: ['周杰伦'] } },
              { title: `${q} (Live)`, subtitle: '林俊杰', ref: { id: 's2', providerId: 'wy' }, metadata: { artists: ['林俊杰'] } },
            ],
          };
        },
        searchPlaylists: async () => ({ items: [] }),
      };
      switchView('search');
    });

    // 1. Focusing empty search input opens assist panel with empty history + hot tags below
    await page.locator('#searchInput').focus();
    assert.equal(await page.locator('#searchAssistPanel').isVisible(), true);
    assert.match(await page.locator('#searchHistoryList').textContent(), /暂无搜索记录/);
    assert.equal(await page.locator('#searchSuggestHeading').textContent(), '热门搜索');
    assert.ok((await page.locator('#searchSuggestList .search-hot-chip').count()) >= 5);

    // 2. Clicking a hot tag inside panel executes search, hides panel, and records history
    await page.locator('#searchSuggestList .search-hot-chip').filter({ hasText: '晴天' }).click();
    await page.locator('#searchResultsList > div').first().waitFor();
    assert.equal(await page.locator('#searchAssistPanel').isVisible(), false);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_search_history'))), ['晴天']);

    // 3. Typing triggers debounced getSearchTips first; clicking tip searches that item
    await page.evaluate(() => {
      window.__tipsPayload = ['稻香', { keyword: '夜曲', artist: '周杰伦' }];
    });
    await page.locator('#searchInput').click();
    assert.equal(await page.locator('#searchAssistPanel').isVisible(), true);
    await page.locator('#searchInput').fill('夜');
    await page.waitForFunction(() => document.querySelectorAll('#searchSuggestList .search-suggest-item').length === 2 && document.querySelector('#searchSuggestStatus').classList.contains('hidden'));
    assert.equal(await page.locator('#searchSuggestHeading').textContent(), '搜索建议');
    assert.match(await page.locator('#searchSuggestList').textContent(), /夜曲/);
    await page.locator('#searchSuggestList .search-suggest-item').nth(1).click();
    await page.waitForFunction(() => document.querySelector('#searchAssistPanel').classList.contains('hidden'));
    assert.equal(await page.locator('#searchInput').inputValue(), '夜曲 周杰伦');
    assert.deepEqual(
      await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_search_history'))),
      ['夜曲 周杰伦', '晴天']
    );

    // 4. When getSearchTips returns empty, falls back to lightweight song search (limit=6) and renders song + artist
    await page.evaluate(() => { window.__tipsPayload = []; });
    await page.locator('#searchInput').click();
    await page.locator('#searchInput').fill('七里香');
    await page.waitForFunction(() => document.querySelector('#searchSuggestList').textContent.includes('七里香 (原版)') && document.querySelector('#searchSuggestStatus').classList.contains('hidden'));
    const fallbackCall = await page.evaluate(() => window.__searchCalls.at(-1));
    assert.deepEqual(fallbackCall, ['七里香', 'mix', 6]);
    await page.locator('#searchSuggestList .search-suggest-item').first().click();
    await page.waitForFunction(() => document.querySelector('#searchAssistPanel').classList.contains('hidden'));
    assert.equal(await page.locator('#searchInput').inputValue(), '七里香 (原版) 周杰伦');

    // 5. Single-item delete keeps panel open & removes only that item; clear empties all; handleBackPress closes panel
    await page.locator('#searchInput').click();
    assert.equal(await page.locator('#searchHistoryList .search-history-chip').count(), 3);
    await page.locator('#searchHistoryList .search-history-del').first().click();
    assert.equal(await page.locator('#searchAssistPanel').isVisible(), true);
    assert.equal(await page.locator('#searchHistoryList .search-history-chip').count(), 2);

    await page.locator('#btnClearSearchHistory').click();
    assert.equal(await page.locator('#searchHistoryList .search-history-chip').count(), 0);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('jelly_search_history'))), []);

    // Android back press dismisses open search assist panel
    assert.equal(await page.evaluate(() => window.handleBackPress()), true);
    assert.equal(await page.locator('#searchAssistPanel').isVisible(), false);
  })
);
