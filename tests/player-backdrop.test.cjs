// Player backdrop: baked-blur texture path, CORS fallback, layer hygiene.
// Guards the fix for WebView partial rasterization ("half the player stuck").
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const solid = color => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="${color}"/></svg>`);
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function withPlayer(run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**', r => r.abort());
    await page.goto(pathToFileURL(path.resolve('app/src/main/assets/web/index.html')).href);
    await page.evaluate(() => openFullPlayer());
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

test('artwork is baked into a tiny blurred texture: no live blur surface, dataset keeps the source URL', () =>
  withPlayer(async page => {
    const url = solid('#c2703d');
    await page.evaluate(u => AuraBackdrop.setArtwork(u), url);
    await page.waitForFunction(u => document.querySelector('.player-artwork-backdrop').dataset.artwork === u, url);
    const state = await page.evaluate(() => {
      const layer = document.querySelector('.player-artwork-layer');
      const cs = getComputedStyle(layer);
      return {
        preblurred: layer.classList.contains('is-preblurred'),
        texture: layer.style.backgroundImage.slice(0, 30),
        filter: cs.filter,
        willChange: cs.willChange,
        count: document.querySelectorAll('.player-artwork-layer').length,
      };
    });
    assert.equal(state.preblurred, true);
    assert.ok(state.texture.includes('data:image/jpeg'), 'compositor sees a small baked texture, not the full image');
    assert.ok(!state.filter.includes('blur('), 'no live Gaussian blur on the full-screen layer');
    assert.equal(state.willChange, 'auto', 'no persistent composited layer after the swap');
    assert.equal(state.count, 1);
  }));

test('crossfade still interpolates and cleans up to a single preblurred layer', () =>
  withPlayer(async page => {
    const a = solid('#15151a'), b = solid('#74a9df');
    await page.evaluate(u => AuraBackdrop.setArtwork(u), a);
    await page.waitForFunction(u => document.querySelector('.player-artwork-backdrop').dataset.artwork === u, a);
    await page.evaluate(u => AuraBackdrop.setArtwork(u), b);
    await page.waitForTimeout(200);
    const mid = await page.locator('.player-artwork-layer').last().evaluate(e => Number(getComputedStyle(e).opacity));
    assert.ok(mid > 0 && mid < 1, 'glass crossfade preserved');
    assert.equal(await page.locator('.player-artwork-layer').count(), 2);
    await page.waitForFunction(u => document.querySelector('.player-artwork-backdrop').dataset.artwork === u, b);
    assert.equal(await page.locator('.player-artwork-layer').count(), 1);
    assert.ok(await page.locator('.player-artwork-layer.is-preblurred').count() === 1);
  }));

test('CORS-less remote cover falls back to the CSS blur path without breaking the swap', () =>
  withPlayer(async page => {
    const url = 'https://cover.test/no-cors.png';
    await page.route(url, r => r.fulfill({
      status: 200, contentType: 'image/png', body: PNG_1PX,
      headers: { 'access-control-allow-origin': 'https://elsewhere.example' },
    }));
    await page.evaluate(u => AuraBackdrop.setArtwork(u), url);
    await page.waitForFunction(u => document.querySelector('.player-artwork-backdrop').dataset.artwork === u, url);
    const state = await page.evaluate(() => {
      const layer = document.querySelector('.player-artwork-layer');
      return {
        preblurred: layer.classList.contains('is-preblurred'),
        usesSource: layer.style.backgroundImage.includes('cover.test'),
        filter: getComputedStyle(layer).filter,
      };
    });
    assert.equal(state.preblurred, false);
    assert.equal(state.usesSource, true);
    assert.ok(state.filter.includes('blur('), 'fallback keeps the original live-blur look');
  }));