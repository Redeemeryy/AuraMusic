(function (root) {
  function createPreferences(storage) {
    const defaults = {
      playMode: 'sequence',
      reduceMotion: false,
      reduceTransparency: false,
      bluetoothLyrics: false,
      themeMode: 'system'
    };
    function normalize(value) {
      value = value && typeof value === 'object' ? value : {};
      return {
        playMode: ['sequence', 'loop', 'shuffle'].includes(value.playMode) ? value.playMode : 'sequence',
        reduceMotion: value.reduceMotion === true,
        reduceTransparency: value.reduceTransparency === true,
        bluetoothLyrics: value.bluetoothLyrics === true,
        themeMode: ['system', 'light', 'dark'].includes(value.themeMode) ? value.themeMode : 'system'
      };
    }
    let current = { ...defaults };
    try { current = normalize(JSON.parse(storage.getItem('aura_preferences'))); } catch (_) {}
    return {
      get: () => ({ ...current }),
      set(change) {
        current = normalize({ ...current, ...change });
        try { storage.setItem('aura_preferences', JSON.stringify(current)); } catch (_) {}
        return { ...current };
      },
      clearHistory() { storage.removeItem('jelly_history'); }
    };
  }
  function resolveEffectiveTheme(themeMode, systemDark) {
    if (themeMode === 'dark') return 'dark';
    if (themeMode === 'light') return 'light';
    return systemDark ? 'dark' : 'light';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createPreferences, resolveEffectiveTheme };
  if (root.document) {
    let storage;
    try { storage = root.localStorage; } catch (_) { storage = null; }
    root.AuraPreferences = createPreferences(storage);
    let nativeSystemDark = null;
    const darkMedia = typeof root.matchMedia === 'function'
      ? root.matchMedia('(prefers-color-scheme: dark)')
      : null;

    function detectSystemDark() {
      if (typeof nativeSystemDark === 'boolean') return nativeSystemDark;
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.isSystemDarkTheme === 'function') {
          return Boolean(root.AndroidBridge.isSystemDarkTheme());
        }
      } catch (_) {}
      return Boolean(darkMedia && darkMedia.matches);
    }

    root.resolveEffectiveTheme = resolveEffectiveTheme;
    root.applyAppearancePreferences = function () {
      const prefs = root.AuraPreferences.get();
      const effectiveTheme = resolveEffectiveTheme(prefs.themeMode, detectSystemDark());
      const isDark = effectiveTheme === 'dark';
      const docEl = root.document.documentElement;
      docEl.classList.toggle('reduce-motion', prefs.reduceMotion);
      docEl.classList.toggle('reduce-transparency', prefs.reduceTransparency);
      docEl.classList.toggle('dark', isDark);
      docEl.dataset.theme = effectiveTheme;
      docEl.dataset.themeMode = prefs.themeMode;
      docEl.style.colorScheme = effectiveTheme;
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.setSystemTheme === 'function') {
          root.AndroidBridge.setSystemTheme(isDark);
        }
      } catch (_) {}
      if (typeof root.__onAppearanceApplied === 'function') {
        try { root.__onAppearanceApplied(prefs, effectiveTheme); } catch (_) {}
      }
      return effectiveTheme;
    };

    root.onNativeSystemThemeChanged = function (isDark) {
      nativeSystemDark = Boolean(isDark);
      root.applyAppearancePreferences();
    };

    if (darkMedia && typeof darkMedia.addEventListener === 'function') {
      darkMedia.addEventListener('change', () => {
        if (root.AuraPreferences.get().themeMode === 'system') {
          root.applyAppearancePreferences();
        }
      });
    }

    root.applyAppearancePreferences();
  }
})(typeof window === 'undefined' ? globalThis : window);
