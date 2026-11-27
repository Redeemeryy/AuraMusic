/* Decode first, then crossfade two composited layers. Keep the previous artwork
 * visible on slow networks; a newer request always supersedes an older load.
 * The blur is baked into a tiny canvas texture instead of a live blur(28px) on a
 * giant layer: Android WebView drops raster tiles of huge filtered surfaces under
 * GPU memory pressure, which showed up as "half the player stuck on old content". */
(() => {
  const player = document.getElementById('fullPlayerOverlay');
  const host = document.createElement('div');
  host.className = 'player-artwork-backdrop';
  host.setAttribute('aria-hidden', 'true');
  player.prepend(host);
  let generation = 0, desired = '', current = '', pending = null, fading = false;
  const reduce = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Downscale + blur once on the CPU; the compositor only ever sees a ~96px texture.
  // Returns null when the canvas is unavailable or CORS-tainted (CSS blur fallback).
  async function blurDown(source) {
    try {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = source;
      await image.decode();
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      // Cover-fit with overscan so the baked blur never fades at the edges.
      const scale = Math.max(size / image.width, size / image.height) * 1.35;
      const w = image.width * scale, h = image.height * scale;
      ctx.filter = 'blur(3px)';
      ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch (_) { return null; }
  }

  // Nudge every backdrop-filter surface so the glass resamples the new artwork
  // instead of holding a stale compositor snapshot.
  function refreshGlass() {
    const nodes = [...player.querySelectorAll('.player-glass-orb, .player-source-pill, #btnCloseFullPlayer, #btnFlipStage, #playerWaveIndicator, #fullQualityPill, #btnFavCurrent, #fullPlayerControlsRow, .player-action-pill, #lyricsTimelineTime')];
    nodes.forEach(n => { n.style.opacity = '0.999'; });
    requestAnimationFrame(() => requestAnimationFrame(() => nodes.forEach(n => { n.style.opacity = ''; })));
  }

  async function display() {
    if (fading || !pending) return;
    const {url, paintUrl, generation: version} = pending;
    pending = null;
    if (version !== generation || current === url) return;
    const layer = document.createElement('div');
    layer.className = 'player-artwork-layer' + (paintUrl ? ' is-preblurred' : '');
    layer.style.backgroundImage = `url(${JSON.stringify(paintUrl || url)})`;
    const previous = [...host.children];
    host.appendChild(layer);
    fading = true;
    if (previous.length && !reduce()) {
      layer.style.willChange = 'opacity';
      const animation = layer.animate([{opacity: 0}, {opacity: 1}], {duration: 520, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both'});
      // A throttled/background WebView may never finish the animation; never leave
      // two full-screen layers alive waiting for it.
      await Promise.race([
        animation.finished.catch(() => {}),
        new Promise(resolve => setTimeout(resolve, 900)),
      ]);
      animation.cancel();
    }
    previous.forEach(node => node.remove());
    layer.style.willChange = 'auto';
    current = url;
    host.dataset.artwork = url;
    fading = false;
    refreshGlass();
    display();
  }
  async function setArtwork(url, fallback) {
    if (!url || desired === url) return;
    desired = url;
    const version = ++generation;
    pending = null;
    async function decoded(source) {
      const image = new Image(); image.src = source;
      await image.decode(); return source;
    }
    let loaded;
    try { loaded = await decoded(url); }
    catch (_) {
      if (version !== generation) return;
      try { loaded = await decoded(fallback); } catch (_) { if (version === generation) desired = ''; return; }
    }
    if (version !== generation) return;
    const paintUrl = await blurDown(loaded);
    if (version !== generation) return;
    pending = {url: loaded, paintUrl, generation: version};
    display();
  }
  const finishIfReduced = () => { if (reduce()) host.getAnimations({subtree: true}).forEach(a => a.finish()); };
  new MutationObserver(finishIfReduced).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', finishIfReduced);
  window.AuraBackdrop = { setArtwork };
})();