/* Decode first, bake blur down to a tiny 96x96 texture when CORS allows, then crossfade
 * two composited layers without keeping permanent GPU blur surfaces or will-change locks. */
(() => {
  const player = document.getElementById('fullPlayerOverlay');
  const host = document.createElement('div');
  host.className = 'player-artwork-backdrop';
  host.setAttribute('aria-hidden', 'true');
  player.prepend(host);
  const GLASS_SELECTOR = '.player-glass-orb, .player-source-pill, #btnCloseFullPlayer, #btnFlipStage, #playerWaveIndicator, #fullQualityPill, #btnFavCurrent, #fullPlayerControlsRow, .player-action-pill, #lyricsTimelineTime';
  let generation = 0, desired = '', current = '', pending = null, fading = false;
  let refreshRaf1 = 0, refreshRaf2 = 0, refreshedNodes = [];
  const reduce = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function blurDown(source) {
    try {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = source;
      await image.decode();
      const nw = image.naturalWidth || image.width;
      const nh = image.naturalHeight || image.height;
      if (!nw || !nh) return null;
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const scale = Math.max(size / nw, size / nh) * 1.35;
      const dw = nw * scale;
      const dh = nh * scale;
      const dx = (size - dw) / 2;
      const dy = (size - dh) / 2;
      ctx.fillStyle = '#09111f';
      ctx.fillRect(0, 0, size, size);
      ctx.filter = 'blur(3px)';
      ctx.drawImage(image, dx, dy, dw, dh);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      return dataUrl && dataUrl.startsWith('data:image/jpeg') ? dataUrl : null;
    } catch (_) {
      return null;
    }
  }

  function refreshGlass() {
    if (!player) return;
    if (refreshRaf1) cancelAnimationFrame(refreshRaf1);
    if (refreshRaf2) cancelAnimationFrame(refreshRaf2);
    refreshedNodes.forEach(({ node, prev }) => { node.style.opacity = prev; });
    refreshedNodes = [];
    const nodes = player.querySelectorAll(GLASS_SELECTOR);
    if (!nodes.length) return;
    nodes.forEach(node => {
      refreshedNodes.push({ node, prev: node.style.opacity });
      node.style.opacity = '0.999';
    });
    refreshRaf1 = requestAnimationFrame(() => {
      refreshRaf1 = 0;
      refreshRaf2 = requestAnimationFrame(() => {
        refreshRaf2 = 0;
        refreshedNodes.forEach(({ node, prev }) => { node.style.opacity = prev; });
        refreshedNodes = [];
      });
    });
  }

  async function display() {
    if (fading || !pending) return;
    const { url, paintUrl, generation: version } = pending;
    pending = null;
    if (version !== generation || current === url) return;
    const layer = document.createElement('div');
    layer.className = paintUrl ? 'player-artwork-layer is-preblurred' : 'player-artwork-layer';
    layer.style.backgroundImage = `url(${JSON.stringify(paintUrl || url)})`;
    const previous = [...host.children];
    host.appendChild(layer);
    fading = true;
    if (previous.length && !reduce()) {
      layer.style.willChange = 'opacity';
      const animation = layer.animate([{opacity: 0}, {opacity: 1}], {duration: 520, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both'});
      let timeoutId = 0;
      try {
        await Promise.race([
          animation.finished,
          new Promise(resolve => { timeoutId = setTimeout(resolve, 900); })
        ]);
      } catch (_) { /* preference changed */ }
      clearTimeout(timeoutId);
      animation.cancel();
      layer.style.willChange = 'auto';
    }
    previous.forEach(node => node.remove());
    current = url;
    host.dataset.artwork = url;
    refreshGlass();
    fading = false;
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
    pending = { url: loaded, paintUrl, generation: version };
    display();
  }

  const finishIfReduced = () => { if (reduce()) host.getAnimations({subtree: true}).forEach(a => a.finish()); };
  new MutationObserver(finishIfReduced).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', finishIfReduced);
  window.AuraBackdrop = { setArtwork };
})();
