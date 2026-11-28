// AuraMusic (灵音) - App Logic
(function () {
  if (window.AuraStorageMigrationPending) return;
  const state = {
    currentTrack: JSON.parse(localStorage.getItem('jelly_current_track') || 'null'),
    queue: JSON.parse(localStorage.getItem('jelly_queue') || '[]'),
    queueIndex: parseInt(localStorage.getItem('jelly_queue_index') || '-1', 10),
    queueTitle: localStorage.getItem('jelly_queue_title') || '当前播放列表',
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    playMode: window.AuraPreferences.get().playMode, // 'sequence', 'loop', 'shuffle'
    currentSource: 'mix',
    searchType: 'song', // 'song' or 'playlist'
    playerMode: 'vinyl', // 'vinyl' or 'lyrics'
    preferredQuality: localStorage.getItem('jelly_preferred_quality') || 'hires',
    currentQuality: localStorage.getItem('jelly_current_quality') || localStorage.getItem('jelly_preferred_quality') || 'hires',
    favorites: JSON.parse(localStorage.getItem('jelly_favs') || '[]'),
    favoritePlaylists: JSON.parse(localStorage.getItem('jelly_fav_playlists') || '[]'),
    history: JSON.parse(localStorage.getItem('jelly_history') || '[]'),
    searchHistory: (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem('jelly_search_history') || '[]');
        return Array.isArray(parsed) ? parsed.map(v => String(v || '').trim()).filter(Boolean).slice(0, 15) : [];
      } catch (e) { return []; }
    })(),
    dailyRecTracks: JSON.parse(localStorage.getItem('jelly_daily_rec_tracks') || '[]'),
    dailyRecDate: localStorage.getItem('jelly_daily_rec_date') || '',
    dailyRecSummary: JSON.parse(localStorage.getItem('jelly_daily_rec_summary') || 'null'),
    lyrics: [],
    currentLyricIndex: -1,
    isSeeking: false,
    isUserScrollingLyrics: false
  };

  // DOM Elements
  const el = {
    // Views
    views: {
      discover: document.getElementById('view-discover'),
      search: document.getElementById('view-search'),
      library: document.getElementById('view-library'),
      settings: document.getElementById('view-settings')
    },
    mainPagerViewport: document.getElementById('mainPagerViewport'),
    mainPagerTrack: document.getElementById('mainPagerTrack'),
    mainNavBar: document.getElementById('mainNavBar'),
    navGlassBar: document.querySelector('.nav-glass-bar'),
    navItems: document.querySelectorAll('.nav-item'),

    // Search
    searchForm: document.getElementById('searchForm'),
    searchStickyShell: document.querySelector('#view-search .search-sticky-shell'),
    searchInput: document.getElementById('searchInput'),
    btnDoSearch: document.getElementById('btnDoSearch'),
    btnClearSearch: document.getElementById('btnClearSearch'),
    searchAssistPanel: document.getElementById('searchAssistPanel'),
    searchHistoryBlock: document.getElementById('searchHistoryBlock'),
    searchHistoryList: document.getElementById('searchHistoryList'),
    btnClearSearchHistory: document.getElementById('btnClearSearchHistory'),
    searchSuggestHeading: document.getElementById('searchSuggestHeading'),
    searchSuggestStatus: document.getElementById('searchSuggestStatus'),
    searchSuggestList: document.getElementById('searchSuggestList'),
    searchTypeTabs: document.querySelectorAll('.search-type-tab'),
    sourceTabs: document.querySelectorAll('.source-tab'),
    hotSearchSection: document.getElementById('hotSearchSection'),
    hotSearchPills: document.getElementById('hotSearchPills'),
    searchLoading: document.getElementById('searchLoading'),
    searchResultsSection: document.getElementById('searchResultsSection'),
    searchResultsList: document.getElementById('searchResultsList'),
    searchPlaylistsList: document.getElementById('searchPlaylistsList'),
    searchResultCount: document.getElementById('searchResultCount'),

    // Discover & Library
    discoverRankList: document.getElementById('discoverRankList'),
    discoverPlaylists: document.getElementById('discoverPlaylists'),
    dailyRecCard: document.getElementById('dailyRecCard'),
    dailyRecBadgeText: document.getElementById('dailyRecBadgeText'),
    dailyRecDateTag: document.getElementById('dailyRecDateTag'),
    btnRefreshDailyRec: document.getElementById('btnRefreshDailyRec'),
    dailyRecHeaderClick: document.getElementById('dailyRecHeaderClick'),
    dailyCalendarMonth: document.getElementById('dailyCalendarMonth'),
    dailyCalendarDay: document.getElementById('dailyCalendarDay'),
    dailyRecTitle: document.getElementById('dailyRecTitle'),
    dailyRecSubtitle: document.getElementById('dailyRecSubtitle'),
    dailyRecTagsRow: document.getElementById('dailyRecTagsRow'),
    dailyRecTagsList: document.getElementById('dailyRecTagsList'),
    btnQuickPlayFeatured: document.getElementById('btnQuickPlayFeatured'),
    btnPlayAllDailyRecText: document.getElementById('btnPlayAllDailyRecText'),
    btnViewDailyRecDetail: document.getElementById('btnViewDailyRecDetail'),
    btnExpandDailyRec: document.getElementById('btnExpandDailyRec'),
    dailyRecPreviewContainer: document.getElementById('dailyRecPreviewContainer'),
    dailyRecPreviewList: document.getElementById('dailyRecPreviewList'),
    libraryPlaylistsList: document.getElementById('libraryPlaylistsList'),
    librarySongList: document.getElementById('librarySongList'),
    favSongCount: document.getElementById('favSongCount'),
    favPlaylistSummary: document.getElementById('favPlaylistSummary'),
    historyCount: document.getElementById('historyCount'),
    tabFavPlaylists: document.getElementById('tabFavPlaylists'),
    tabFavs: document.getElementById('tabFavs'),
    tabHistory: document.getElementById('tabHistory'),
    btnPlayAllFav: document.getElementById('btnPlayAllFav'),

    // Mini Player
    miniPlayer: document.getElementById('miniPlayer'),
    miniPlayerContent: document.getElementById('miniPlayerContent'),
    miniCover: document.getElementById('miniCover'),
    miniTitle: document.getElementById('miniTitle'),
    miniArtist: document.getElementById('miniArtist'),
    miniQualityBadge: document.getElementById('miniQualityBadge'),
    miniSourceTag: document.getElementById('miniSourceTag'),
    miniPlayBtn: document.getElementById('miniPlayBtn'),
    miniPlayIcon: document.getElementById('miniPlayIcon'),
    miniPrevBtn: document.getElementById('miniPrevBtn'),
    miniNextBtn: document.getElementById('miniNextBtn'),
    miniProgressBar: document.getElementById('miniProgressBar'),

    // Full Player
    fullPlayerOverlay: document.getElementById('fullPlayerOverlay'),
    btnCloseFullPlayer: document.getElementById('btnCloseFullPlayer'),
    fullCover: document.getElementById('fullCover'),
    vinylDisc: document.getElementById('vinylDisc'),
    vinylStage: document.getElementById('vinylStage'),
    vinylTonearm: document.getElementById('vinylTonearm'),
    vinylAura: document.getElementById('vinylAura'),
    playerWaveIndicator: document.getElementById('playerWaveIndicator'),
    lyricsStage: document.getElementById('lyricsStage'),
    fullTitle: document.getElementById('fullTitle'),
    fullArtist: document.getElementById('fullArtist'),
    fullSourceLabel: document.getElementById('fullSourceLabel'),
    fullQualityPill: document.getElementById('fullQualityPill'),
    fullQualityText: document.getElementById('fullQualityText'),
    btnFavCurrent: document.getElementById('btnFavCurrent'),
    favHeartIcon: document.getElementById('favHeartIcon'),
    favHeartText: document.getElementById('favHeartText'),
    progressContainer: document.getElementById('progressContainer'),
    progressBar: document.getElementById('progressBar'),
    progressThumb: document.getElementById('progressThumb'),
    currentTime: document.getElementById('currentTime'),
    totalDuration: document.getElementById('totalDuration'),
    btnPlayMode: document.getElementById('btnPlayMode'),
    playModeIcon: document.getElementById('playModeIcon'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    fullPlayIcon: document.getElementById('fullPlayIcon'),
    btnPrev: document.getElementById('btnPrev'),
    btnNext: document.getElementById('btnNext'),
    btnPlaylistQueue: document.getElementById('btnPlaylistQueue'),
    btnToggleLyrics: document.getElementById('btnToggleLyrics'),
    flipStageIcon: document.getElementById('flipStageIcon'),
    btnFlipStage: document.getElementById('btnFlipStage'),
    btnFlipStageIcon: document.getElementById('btnFlipStageIcon'),
    btnFlipStageText: document.getElementById('btnFlipStageText'),
    btnComments: document.getElementById('btnComments'),
    commentCountBadge: document.getElementById('commentCountBadge'),

    // Lyrics
    lyricsScrollContainer: document.getElementById('lyricsScrollContainer'),
    lyricsTimelineGuide: document.getElementById('lyricsTimelineGuide'),
    lyricsTimelineTime: document.getElementById('lyricsTimelineTime'),
    btnLyricsTimelinePlay: document.getElementById('btnLyricsTimelinePlay'),

    // Modals
    playlistDetailOverlay: document.getElementById('playlistDetailOverlay'),
    btnClosePlaylistDetail: document.getElementById('btnClosePlaylistDetail'),
    btnPlayAllPlaylist: document.getElementById('btnPlayAllPlaylist'),
    btnFavPlaylist: document.getElementById('btnFavPlaylist'),
    btnEditPlaylist: document.getElementById('btnEditPlaylist'),
    playlistEditHint: document.getElementById('playlistEditHint'),
    playlistEditToolbar: document.getElementById('playlistEditToolbar'),
    playlistEditStatus: document.getElementById('playlistEditStatus'),
    btnCancelPlaylistEdit: document.getElementById('btnCancelPlaylistEdit'),
    btnRemovePlaylistTracks: document.getElementById('btnRemovePlaylistTracks'),
    favPlaylistIcon: document.getElementById('favPlaylistIcon'),
    favPlaylistText: document.getElementById('favPlaylistText'),
    btnExportPlaylist: document.getElementById('btnExportPlaylist'),
    btnOpenImportPlaylist: document.getElementById('btnOpenImportPlaylist'),
    importPlaylistOverlay: document.getElementById('importPlaylistOverlay'),
    btnCloseImportPlaylist: document.getElementById('btnCloseImportPlaylist'),
    btnImportFromClipboard: document.getElementById('btnImportFromClipboard'),
    btnPasteToTextarea: document.getElementById('btnPasteToTextarea'),
    btnChoosePlaylistFile: document.getElementById('btnChoosePlaylistFile'),
    playlistFileInput: document.getElementById('playlistFileInput'),
    btnClearImportText: document.getElementById('btnClearImportText'),
    inputImportPlaylistName: document.getElementById('inputImportPlaylistName'),
    textareaImportContent: document.getElementById('textareaImportContent'),
    btnConfirmTextImport: document.getElementById('btnConfirmTextImport'),
    importStatusCard: document.getElementById('importStatusCard'),
    importStatusTitle: document.getElementById('importStatusTitle'),
    importStatusDesc: document.getElementById('importStatusDesc'),
    plDetailCover: document.getElementById('plDetailCover'),
    plDetailBackdropLayer: document.getElementById('plDetailBackdropLayer'),
    plDetailHeader: document.getElementById('plDetailHeader'),
    plDetailHeaderTitle: document.getElementById('plDetailHeaderTitle'),
    plDetailScrollBody: document.getElementById('plDetailScrollBody'),
    plDetailTitle: document.getElementById('plDetailTitle'),
    plDetailAuthor: document.getElementById('plDetailAuthor'),
    plDetailCount: document.getElementById('plDetailCount'),
    plDetailSourceBadge: document.getElementById('plDetailSourceBadge'),
    plDetailTracksList: document.getElementById('plDetailTracksList'),

    commentsOverlay: document.getElementById('commentsOverlay'),
    btnCloseComments: document.getElementById('btnCloseComments'),
    commentsList: document.getElementById('commentsList'),
    commentsSongTitle: document.getElementById('commentsSongTitle'),

    queueOverlay: document.getElementById('queueOverlay'),
    btnCloseQueue: document.getElementById('btnCloseQueue'),
    btnClearQueue: document.getElementById('btnClearQueue'),
    queueList: document.getElementById('queueList'),
    queueTotalCount: document.getElementById('queueTotalCount'),
    queueSourceTag: document.getElementById('queueSourceTag'),
    btnQueuePlayMode: document.getElementById('btnQueuePlayMode'),
    queuePlayModeIcon: document.getElementById('queuePlayModeIcon'),
    queuePlayModeText: document.getElementById('queuePlayModeText'),

    // Quality Picker Modal
    qualityModalOverlay: document.getElementById('qualityModalOverlay'),
    btnCloseQualityModal: document.getElementById('btnCloseQualityModal'),
    qualityOptionsList: document.getElementById('qualityOptionsList'),
    qualityPickerOptions: document.querySelectorAll('.quality-picker-option'),

    // Header Source Badge
    headerSourceBadge: document.getElementById('headerSourceBadge'),
    headerSourceDot: document.getElementById('headerSourceDot'),
    headerSourceText: document.getElementById('headerSourceText'),

    // Discover Banner
    discoverNoSourceBanner: document.getElementById('discoverNoSourceBanner'),
    btnDiscoverOpenPlugin: document.getElementById('btnDiscoverOpenPlugin'),

    // Plugin Manager Modal & Settings
    btnOpenPluginManager: document.getElementById('btnOpenPluginManager'),
    btnOpenPluginManagerText: document.getElementById('btnOpenPluginManagerText'),
    settingsPluginIconBg: document.getElementById('settingsPluginIconBg'),
    settingsPluginIcon: document.getElementById('settingsPluginIcon'),
    settingsPluginStatusText: document.getElementById('settingsPluginStatusText'),
    settingsPluginDot: document.getElementById('settingsPluginDot'),
    settingsPluginBadge: document.getElementById('settingsPluginBadge'),
    settingsPluginDesc: document.getElementById('settingsPluginDesc'),

    pluginModalOverlay: document.getElementById('pluginModalOverlay'),
    btnClosePluginModal: document.getElementById('btnClosePluginModal'),
    btnCheckPluginUpdate: document.getElementById('btnCheckPluginUpdate'),
    btnReloadPlugin: document.getElementById('btnReloadPlugin'),
    btnUninstallPlugin: document.getElementById('btnUninstallPlugin'),
    pluginActiveIconBg: document.getElementById('pluginActiveIconBg'),
    pluginActiveIcon: document.getElementById('pluginActiveIcon'),
    pluginActiveName: document.getElementById('pluginActiveName'),
    pluginActiveStatusTag: document.getElementById('pluginActiveStatusTag'),
    pluginActiveVersion: document.getElementById('pluginActiveVersion'),
    pluginActiveDesc: document.getElementById('pluginActiveDesc'),
    pluginActivePlatforms: document.getElementById('pluginActivePlatforms'),
    pluginActiveActions: document.getElementById('pluginActiveActions'),
    pluginDangerActions: document.getElementById('pluginDangerActions'),

    pluginUpdateCard: document.getElementById('pluginUpdateCard'),
    pluginUpdateStatusText: document.getElementById('pluginUpdateStatusText'),
    pluginUpdateNotes: document.getElementById('pluginUpdateNotes'),
    btnOpenUpdateUrl: document.getElementById('btnOpenUpdateUrl'),
    btnOpenUpdateUrlText: document.getElementById('btnOpenUpdateUrlText'),

    pluginNoticeOverlay: document.getElementById('pluginNoticeOverlay'),
    pluginNoticeCard: document.getElementById('pluginNoticeCard'),
    pluginNoticeIcon: document.getElementById('pluginNoticeIcon'),
    pluginNoticeTitle: document.getElementById('pluginNoticeTitle'),
    pluginNoticeSubtitle: document.getElementById('pluginNoticeSubtitle'),
    pluginNoticeCurrentVer: document.getElementById('pluginNoticeCurrentVer'),
    pluginNoticeNewVer: document.getElementById('pluginNoticeNewVer'),
    pluginNoticeMsg: document.getElementById('pluginNoticeMsg'),
    pluginNoticeProgressCard: document.getElementById('pluginNoticeProgressCard'),
    pluginNoticeProgressText: document.getElementById('pluginNoticeProgressText'),
    pluginNoticeActionBtns: document.getElementById('pluginNoticeActionBtns'),
    btnCancelPluginUpdate: document.getElementById('btnCancelPluginUpdate'),
    btnConfirmPluginUpdate: document.getElementById('btnConfirmPluginUpdate'),
    btnOpenPluginUpdateBrowser: document.getElementById('btnOpenPluginUpdateBrowser'),

    // App Release Update Modal
    appVersionText: document.getElementById('appVersionText'),
    appUpdateBadge: document.getElementById('appUpdateBadge'),
    btnCheckAppUpdate: document.getElementById('btnCheckAppUpdate'),
    appUpdateOverlay: document.getElementById('appUpdateOverlay'),
    appUpdateCard: document.getElementById('appUpdateCard'),
    appUpdateReleaseTitle: document.getElementById('appUpdateReleaseTitle'),
    appUpdateCurrentVer: document.getElementById('appUpdateCurrentVer'),
    appUpdateNewVer: document.getElementById('appUpdateNewVer'),
    appUpdateNotes: document.getElementById('appUpdateNotes'),
    btnCancelAppUpdate: document.getElementById('btnCancelAppUpdate'),
    btnConfirmAppUpdate: document.getElementById('btnConfirmAppUpdate'),
    btnOpenGitHubRelease: document.getElementById('btnOpenGitHubRelease'),

    inputPluginFile: document.getElementById('inputPluginFile'),
    btnImportFromFile: document.getElementById('btnImportFromFile'),
    inputPluginUrl: document.getElementById('inputPluginUrl'),
    btnImportFromUrl: document.getElementById('btnImportFromUrl'),
    inputPluginCode: document.getElementById('inputPluginCode'),
    btnImportFromCode: document.getElementById('btnImportFromCode'),

    // Settings
    qualityButtons: document.querySelectorAll('.quality-btn'),
    btnClearCache: document.getElementById('btnClearCache')
  };

  // Format mm:ss
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  // Liquid Jelly Dynamic Capsule Toast (灵动果冻胶囊提示)
  const toastContainer = document.getElementById('jellyToastContainer');
  function toast(msg, customIcon = null, duration = 2200) {
    if (!msg) return;
    if (!toastContainer) {
      console.log('[TOAST]', msg);
      return;
    }

    // Determine icon and color scheme based on message content
    let icon = customIcon || 'auto_awesome';
    let iconBg = 'from-primary to-primary-container';
    let isSpin = false;

    if (msg.includes('解析') || msg.includes('加载') || msg.includes('正在')) {
      icon = 'motion_photos_on';
      iconBg = 'from-blue-600 to-indigo-600';
      isSpin = true;
    } else if (msg.includes('喜欢') || msg.includes('收藏') || msg.includes('爱心')) {
      icon = 'favorite';
      iconBg = 'from-rose-500 to-pink-500';
    } else if (msg.includes('取消') || msg.includes('清空') || msg.includes('移除') || msg.includes('删除')) {
      icon = 'delete_sweep';
      iconBg = 'from-slate-600 to-zinc-700';
    } else if (msg.includes('单曲循环')) {
      icon = 'repeat_one';
      iconBg = 'from-indigo-500 to-purple-600';
    } else if (msg.includes('随机播放')) {
      icon = 'shuffle';
      iconBg = 'from-violet-500 to-fuchsia-600';
    } else if (msg.includes('顺序播放')) {
      icon = 'repeat';
      iconBg = 'from-sky-500 to-blue-600';
    } else if (msg.includes('播放') || msg.includes('开始') || msg.includes('畅听')) {
      icon = 'play_arrow';
      iconBg = 'from-emerald-500 to-teal-600';
    } else if (msg.includes('音质') || msg.includes('无损') || msg.includes('FLAC')) {
      icon = 'graphic_eq';
      iconBg = 'from-amber-500 to-orange-600';
    } else if (msg.includes('失败') || msg.includes('错误') || msg.includes('异常') || msg.includes('超时')) {
      icon = 'error';
      iconBg = 'from-red-500 to-rose-600';
    }

    // Keep max 2 active toasts to avoid stacking clutter
    while (toastContainer.children.length >= 2) {
      toastContainer.removeChild(toastContainer.firstChild);
    }

    const pill = document.createElement('div');
    pill.className = 'jelly-toast-pill jelly-glass-solid px-4 py-2 rounded-full flex items-center gap-2.5 shadow-2xl border border-white/90 backdrop-blur-2xl pointer-events-auto active-squish cursor-pointer transform transition-all duration-300 animate-toast-in';
    pill.innerHTML = `
      <div class="w-6 h-6 rounded-full bg-gradient-to-tr ${iconBg} flex items-center justify-center text-white flex-shrink-0 shadow-sm">
        <span class="material-symbols-outlined text-[15px] ${isSpin ? 'animate-spin' : ''}">${icon}</span>
      </div>
      <span class="text-[13px] font-bold text-on-surface tracking-tight">${escapeHtml(msg)}</span>
    `;

    pill.addEventListener('click', () => dismissPill(pill));
    toastContainer.appendChild(pill);

    const timer = setTimeout(() => {
      dismissPill(pill);
    }, duration);

    function dismissPill(el) {
      clearTimeout(timer);
      el.classList.remove('animate-toast-in');
      el.classList.add('animate-toast-out');
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 250);
    }
  }

  window.toast = toast;

  // Native Edge-to-Edge & System Insets Adaptation (Vivo X200 Pro mini / Xiaomi 13 Ultra)
  window.applyNativeInsets = function(topDp, bottomDp, leftDp, rightDp) {
    if (typeof topDp === 'number' && topDp >= 0) {
      document.documentElement.style.setProperty('--safe-top', `${topDp}px`);
    }
    if (typeof bottomDp === 'number' && bottomDp >= 0) {
      document.documentElement.style.setProperty('--safe-bottom', `${bottomDp}px`);
    }
    if (typeof leftDp === 'number' && leftDp >= 0) {
      document.documentElement.style.setProperty('--safe-left', `${leftDp}px`);
    }
    if (typeof rightDp === 'number' && rightDp >= 0) {
      document.documentElement.style.setProperty('--safe-right', `${rightDp}px`);
    }
  };

  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.getSystemInsets === 'function') {
      const insets = JSON.parse(window.AndroidBridge.getSystemInsets());
      if (insets) {
        window.applyNativeInsets(insets.top, insets.bottom, insets.left, insets.right);
      }
    }
  } catch (e) {}

  // Navigation Switching
  const VIEW_ORDER = ['discover', 'search', 'library', 'settings'];

  function switchView(viewName) {
    if (!el.views[viewName]) return;
    const viewIndex = VIEW_ORDER.indexOf(viewName);
    if (el.mainPagerTrack && viewIndex >= 0) {
      el.mainPagerTrack.style.setProperty('--pager-index', String(viewIndex));
    }
    Object.keys(el.views).forEach(key => {
      const viewEl = el.views[key];
      if (!viewEl) return;
      const isActive = key === viewName;
      viewEl.classList.toggle('active', isActive);
      if ('inert' in viewEl) viewEl.inert = !isActive;
    });
    el.navItems.forEach((item, index) => {
      const active = item.getAttribute('data-view') === viewName;
      item.classList.toggle('text-primary', active);
      item.classList.toggle('font-bold', active);
      item.classList.toggle('text-on-surface-variant', !active);
      if (active) {
        item.setAttribute('aria-current', 'page');
        item.parentElement.style.setProperty('--nav-selection-index', index);
      } else {
        item.removeAttribute('aria-current');
      }
    });
    try {
      localStorage.setItem('jelly_active_view', viewName);
    } catch (e) {}
    if (viewName !== 'search' && typeof closeSearchAssist === 'function') {
      closeSearchAssist();
    }
    if (viewName === 'settings') {
      state.preferredQuality = localStorage.getItem('jelly_preferred_quality') || 'hires';
      syncQualityUI();
      if (typeof syncThemeModeUI === 'function') syncThemeModeUI();
    } else if (viewName === 'library') {
      renderLibrary();
    }
  }

  let blockNavClickUntil = 0;

  el.navItems.forEach(item => {
    item.addEventListener('click', () => {
      if (Date.now() < blockNavClickUntil) return;
      const view = item.getAttribute('data-view');
      switchView(view);
    });
  });

  function getActiveViewIndex() {
    const activeIndex = VIEW_ORDER.findIndex(v => el.views[v] && el.views[v].classList.contains('active'));
    return activeIndex >= 0 ? activeIndex : 0;
  }

  let pagerSnapTimer = null;

  function triggerPagerSnap() {
    const track = el.mainPagerTrack;
    if (!track) return;
    clearTimeout(pagerSnapTimer);
    track.classList.add('is-snapping');
    pagerSnapTimer = setTimeout(() => track.classList.remove('is-snapping'), 280);
  }

  // Press-and-hold interactive Liquid Glass droplet scrubbing on the main nav dock/rail
  (function setupNavScrubbing() {
    const navBar = el.navGlassBar;
    if (!navBar) return;
    const selectionEl = navBar.querySelector('.nav-selection');
    let activePointerId = null;
    let holdTimer = null;
    let isScrubbing = false;
    let didMoveScrub = false;
    let startX = 0;
    let startY = 0;
    let lastCoord = 0;
    let lastTime = 0;
    let targetIndex = 0;

    function computeScrub(clientX, clientY) {
      const rect = navBar.getBoundingClientRect();
      const isVertical = rect.height > rect.width;
      const computed = getComputedStyle(navBar);
      const pad = isVertical
        ? (parseFloat(computed.paddingTop) || 4)
        : (parseFloat(computed.paddingLeft) || 4);
      const count = VIEW_ORDER.length;
      const trackSpan = (isVertical ? rect.height : rect.width) - pad * 2;
      if (trackSpan <= 0) {
        return { rubber: targetIndex, clampedPage: targetIndex, nearest: targetIndex, isVertical };
      }
      const itemSpan = trackSpan / count;
      const coord = isVertical ? (clientY - (rect.top + pad)) : (clientX - (rect.left + pad));
      const raw = (coord / itemSpan) - 0.5;
      let rubber = raw;
      if (raw < 0) rubber = raw * 0.25;
      else if (raw > count - 1) rubber = (count - 1) + (raw - (count - 1)) * 0.25;
      const clampedPage = Math.max(0, Math.min(count - 1, raw));
      return { rubber, clampedPage, nearest: Math.round(clampedPage), isVertical };
    }

    function applyScrubFrame(clientX, clientY) {
      const { rubber, clampedPage, nearest, isVertical } = computeScrub(clientX, clientY);
      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      const coordNow = isVertical ? clientY : clientX;
      const velocity = (coordNow - lastCoord) / dt;
      const stretch = 1 + Math.min(0.18, Math.abs(velocity) * 0.14);
      lastCoord = coordNow;
      lastTime = now;

      navBar.style.setProperty('--nav-selection-index', rubber.toFixed(4));
      if (selectionEl) selectionEl.style.setProperty('--nav-elongation', stretch.toFixed(3));
      if (el.mainPagerTrack) {
        el.mainPagerTrack.style.setProperty('--pager-index', clampedPage.toFixed(4));
      }
      targetIndex = nearest;
      el.navItems.forEach((item, idx) => item.classList.toggle('is-scrub-target', idx === nearest));
    }

    function enterScrub(clientX, clientY) {
      if (isScrubbing) return;
      isScrubbing = true;
      navBar.classList.add('is-scrubbing');
      if (el.mainPagerTrack) el.mainPagerTrack.classList.add('is-scrubbing');
      applyScrubFrame(clientX, clientY);
    }

    navBar.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      clearTimeout(holdTimer);
      activePointerId = e.pointerId;
      isScrubbing = false;
      didMoveScrub = false;
      startX = e.clientX;
      startY = e.clientY;
      targetIndex = getActiveViewIndex();
      lastTime = performance.now();
      const rect = navBar.getBoundingClientRect();
      lastCoord = rect.height > rect.width ? e.clientY : e.clientX;

      holdTimer = setTimeout(() => {
        if (activePointerId === e.pointerId && !isScrubbing) {
          enterScrub(e.clientX, e.clientY);
        }
      }, 145);
    });

    window.addEventListener('pointermove', (e) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      const rect = navBar.getBoundingClientRect();
      const isVertical = rect.height > rect.width;
      const mainDelta = isVertical ? Math.abs(e.clientY - startY) : Math.abs(e.clientX - startX);
      if (!isScrubbing) {
        if (mainDelta > 6) {
          clearTimeout(holdTimer);
          didMoveScrub = true;
          enterScrub(e.clientX, e.clientY);
        }
        return;
      }
      didMoveScrub = true;
      applyScrubFrame(e.clientX, e.clientY);
    }, { passive: true });

    function finishScrub(e) {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      clearTimeout(holdTimer);
      activePointerId = null;
      el.navItems.forEach(item => item.classList.remove('is-scrub-target'));
      if (selectionEl) selectionEl.style.removeProperty('--nav-elongation');
      if (!isScrubbing) return;
      isScrubbing = false;
      if (didMoveScrub) blockNavClickUntil = Date.now() + 90;
      navBar.classList.remove('is-scrubbing');
      if (el.mainPagerTrack) el.mainPagerTrack.classList.remove('is-scrubbing');
      if (didMoveScrub) triggerPagerSnap();
      switchView(VIEW_ORDER[targetIndex] || VIEW_ORDER[0]);
    }

    window.addEventListener('pointerup', finishScrub);
    window.addEventListener('pointercancel', finishScrub);
  })();

  // Touch horizontal swipe across main pager views
  (function setupPagerSwipe() {
    const viewport = el.mainPagerViewport;
    const track = el.mainPagerTrack;
    const navBar = el.navGlassBar;
    if (!viewport || !track) return;

    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let startIndex = 0;
    let lastX = 0;
    let lastTime = 0;
    let vx = 0;
    let gestureLock = null; // 'h' | 'v'

    viewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      if (e.target.closest('input, textarea, select, [type="range"], #discoverPlaylists, #sourceTabs, #hotSearchPills, #qualitySelector, #themeModeSelector, #searchAssistPanel, .overflow-x-auto')) {
        return;
      }
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastTime = performance.now();
      vx = 0;
      gestureLock = null;
      startIndex = getActiveViewIndex();
    }, { passive: true });

    viewport.addEventListener('pointermove', (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!gestureLock) {
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          gestureLock = 'v';
          pointerId = null;
          return;
        }
        if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.45) {
          gestureLock = 'h';
          track.classList.add('is-scrubbing');
          if (navBar) navBar.classList.add('is-scrubbing');
        } else {
          return;
        }
      }
      const vw = Math.max(1, viewport.clientWidth);
      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      vx = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastTime = now;

      const rawPage = startIndex - (dx / vw);
      const maxIdx = VIEW_ORDER.length - 1;
      const clamped = Math.max(0, Math.min(maxIdx, rawPage));
      let navRubber = rawPage;
      if (rawPage < 0) navRubber = rawPage * 0.22;
      else if (rawPage > maxIdx) navRubber = maxIdx + (rawPage - maxIdx) * 0.22;

      track.style.setProperty('--pager-index', clamped.toFixed(4));
      if (navBar) navBar.style.setProperty('--nav-selection-index', navRubber.toFixed(4));
    }, { passive: true });

    function finishSwipe(e) {
      if (pointerId === null || e.pointerId !== pointerId) return;
      const wasHorizontal = gestureLock === 'h';
      const dx = e.clientX - startX;
      pointerId = null;
      gestureLock = null;
      if (!wasHorizontal) return;

      track.classList.remove('is-scrubbing');
      if (navBar) navBar.classList.remove('is-scrubbing');
      triggerPagerSnap();
      const vw = Math.max(1, viewport.clientWidth);
      let nextIdx = startIndex;
      if (dx < -vw * 0.22 || vx < -0.35) nextIdx = Math.min(VIEW_ORDER.length - 1, startIndex + 1);
      else if (dx > vw * 0.22 || vx > 0.35) nextIdx = Math.max(0, startIndex - 1);
      switchView(VIEW_ORDER[nextIdx]);
    }

    window.addEventListener('pointerup', finishSwipe);
    window.addEventListener('pointercancel', finishSwipe);
  })();

  // Prevent axis-swap transitions when switching between portrait bar and landscape rail
  (function setupOrientationSnap() {
    const landscapeMql = window.matchMedia('(orientation: landscape) and (min-width: 700px)');
    let wasLandscape = landscapeMql.matches;
    const snapOnFlip = () => {
      const isLandscape = landscapeMql.matches;
      if (isLandscape === wasLandscape) return;
      wasLandscape = isLandscape;
      document.documentElement.classList.add('is-rotating');
      if (el.navGlassBar) {
        const sel = el.navGlassBar.querySelector('.nav-selection');
        if (sel && sel.getAnimations) sel.getAnimations().forEach(a => a.cancel());
      }
      if (el.mainPagerTrack && el.mainPagerTrack.getAnimations) {
        el.mainPagerTrack.getAnimations().forEach(a => a.cancel());
      }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.documentElement.classList.remove('is-rotating');
      }));
    };
    if (landscapeMql.addEventListener) landscapeMql.addEventListener('change', snapOnFlip);
    window.addEventListener('resize', snapOnFlip, { passive: true });
  })();

  // Dynamic Liquid Glass header scroll reveal + cover backdrop sync on Playlist Detail
  (function setupPlaylistDetailGlass() {
    if (el.plDetailScrollBody && el.plDetailHeader) {
      el.plDetailScrollBody.addEventListener('scroll', () => {
        el.plDetailHeader.classList.toggle('is-scrolled', el.plDetailScrollBody.scrollTop > 32);
      }, { passive: true });
    }
    if (el.plDetailCover && el.plDetailBackdropLayer) {
      const syncBackdrop = () => {
        const src = el.plDetailCover.getAttribute('src') || el.plDetailCover.src || '';
        el.plDetailBackdropLayer.style.backgroundImage = src && !src.startsWith('data:image/svg')
          ? `url("${src}")`
          : '';
        if (el.plDetailHeaderTitle && el.plDetailTitle) {
          el.plDetailHeaderTitle.textContent = el.plDetailTitle.textContent || '歌单详情';
        }
      };
      new MutationObserver(syncBackdrop).observe(el.plDetailCover, { attributes: true, attributeFilter: ['src'] });
      if (el.plDetailTitle) {
        new MutationObserver(syncBackdrop).observe(el.plDetailTitle, { childList: true, characterData: true, subtree: true });
      }
      syncBackdrop();
    }
  })();

  // Search Type Switcher (单曲 vs 歌单)
  el.searchTypeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const type = tab.getAttribute('data-type');
      state.searchType = type;
      el.searchTypeTabs.forEach(t => {
        const isActive = t.getAttribute('data-type') === type;
        t.setAttribute('aria-pressed', String(isActive));
        t.className = isActive 
          ? 'search-type-tab text-[13px] font-bold text-primary active-squish flex items-center gap-1'
          : 'search-type-tab text-[13px] font-semibold text-on-surface-variant hover:text-on-surface active-squish flex items-center gap-1';
      });
      if (type === 'song') {
        el.searchResultsList.classList.remove('hidden');
        el.searchPlaylistsList.classList.add('hidden');
      } else {
        el.searchResultsList.classList.add('hidden');
        el.searchPlaylistsList.classList.remove('hidden');
      }
      if (el.searchInput.value.trim()) {
        performSearch(el.searchInput.value.trim());
      }
    });
  });

  // Source Tabs in Search (Bug 2)
  el.sourceTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      el.sourceTabs.forEach(t => {
        t.setAttribute('aria-pressed', 'false');
        t.className = 'source-tab px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white/70 text-on-surface-variant hover:text-on-surface whitespace-nowrap active-squish';
      });
      tab.className = 'source-tab px-3.5 py-1.5 rounded-full text-[12px] font-bold bg-primary text-white shadow-sm whitespace-nowrap active-squish';
      tab.setAttribute('aria-pressed', 'true');
      state.currentSource = tab.getAttribute('data-source');
      
      const currentQuery = el.searchInput.value.trim();
      if (currentQuery) performSearch(currentQuery);
    });
  });

  window.performSearch = performSearch;
  window.switchView = switchView;

  // Perform Search (Songs or Playlists)
  let searchGeneration = 0;
  let searchPositionPending = false;

  function positionSearchResults() {
    if (!searchPositionPending || document.documentElement.classList.contains('keyboard-open')) return;
    searchPositionPending = false;
    if (el.views.search.classList.contains('active')) {
      el.searchResultsSection.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  }

  async function performSearch(query) {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return;
    cancelPendingSuggestions();
    closeSearchAssist();
    el.searchInput.blur();
    window.AndroidBridge?.hideKeyboard?.();
    if (!window.MusicAPI || !window.MusicAPI.initialized) {
      toast('尚未导入音乐源插件，请先导入音源');
      openPluginModal(el.btnDoSearch);
      return;
    }
    addSearchHistory(cleanQuery);
    const generation = ++searchGeneration;
    searchPositionPending = false;
    const isPlaylist = state.searchType === 'playlist';
    const resultList = isPlaylist ? el.searchPlaylistsList : el.searchResultsList;
    el.btnClearSearch.classList.toggle('hidden', !el.searchInput.value);
    el.hotSearchSection.classList.add('hidden');
    el.searchResultsSection.classList.remove('hidden');
    el.searchLoading.classList.remove('hidden');
    el.searchResultsList.classList.toggle('hidden', isPlaylist);
    el.searchPlaylistsList.classList.toggle('hidden', !isPlaylist);
    el.searchResultCount.textContent = '搜索结果';
    resultList.replaceChildren();

    try {
      const res = isPlaylist
        ? await window.MusicAPI.searchPlaylists(cleanQuery, state.currentSource, 1, 20)
        : await window.MusicAPI.search(cleanQuery, state.currentSource, 1, 30);
      if (generation !== searchGeneration) return;
      const items = res.items || [];
      el.searchResultCount.textContent = `${items.length} ${isPlaylist ? '个歌单' : '首歌曲'}`;
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'col-span-2 text-center py-8 text-[13px] text-outline';
        empty.textContent = isPlaylist
          ? '未找到相关歌单，请尝试更换关键词或平台'
          : '未找到相关歌曲，请尝试切换音源平台';
        resultList.appendChild(empty);
        return;
      }
      const rows = isPlaylist
        ? items.map(pl => createPlaylistCard(pl, () => openPlaylistDetail(pl.ref, {
          title: pl.title,
          author: pl.subtitle || pl.playlist?.author || '未知作者',
          artworkUrl: pl.playlist?.artworkUrl || pl.artworkUrl,
          trackCount: pl.playlist?.trackCount
        })))
        : items.map(track => createTrackItem(track, () => playSearchedTrack(track), { rowActions: true }));
      resultList.replaceChildren(...rows);
    } catch (err) {
      if (generation !== searchGeneration) return;
      const failure = document.createElement('div');
      failure.className = 'col-span-2 text-center py-8 text-[13px] text-red-500';
      failure.textContent = `${isPlaylist ? '搜索歌单出错' : '搜索发生错误'}：${err?.message || '网络连接超时'}`;
      resultList.replaceChildren(failure);
    } finally {
      if (generation === searchGeneration) {
        el.searchLoading.classList.add('hidden');
        searchPositionPending = true;
        positionSearchResults();
      }
    }
  }

  // Dynamic Inline SVG Gradient Album Cover (100% offline, never 404s, beautiful jelly aesthetic)
  function hashCode(str) {
    let hash = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      hash = (hash << 5) - hash + s.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }

  function escapeXml(str) {
    return String(str || '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
  }

  function createFallbackCover(title = 'Music', artist = 'AuraMusic') {
    const cleanTitle = (title || 'Music').trim().slice(0, 10);
    const cleanArtist = (artist || 'AuraMusic').trim().slice(0, 14);
    const hue1 = Math.abs(hashCode(cleanTitle + cleanArtist)) % 360;
    const hue2 = (hue1 + 65) % 360;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
      <defs>
        <linearGradient id="g_${hue1}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="hsl(${hue1}, 85%, 60%)"/>
          <stop offset="100%" stop-color="hsl(${hue2}, 90%, 45%)"/>
        </linearGradient>
      </defs>
      <rect width="300" height="300" fill="url(#g_${hue1})" rx="32"/>
      <circle cx="150" cy="150" r="105" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="6"/>
      <circle cx="150" cy="150" r="75" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="4"/>
      <circle cx="150" cy="150" r="45" fill="rgba(255,255,255,0.25)"/>
      <path d="M140 130 v30 a10 10 0 1 1 -8 -9.8 v-26.2 h20 v24 a10 10 0 1 1 -8 -9.8 v-18.2 z" fill="#ffffff"/>
      <text x="150" y="242" fill="#ffffff" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="bold" font-size="20" text-anchor="middle" opacity="0.95">${escapeXml(cleanTitle)}</text>
      <text x="150" y="268" fill="#ffffff" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="500" font-size="13" text-anchor="middle" opacity="0.8">${escapeXml(cleanArtist)}</text>
    </svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function resolveTrackArtwork(track) {
    if (!track) return createFallbackCover();
    const title = track.title || 'Music';
    const artist = track.metadata?.artists?.[0] || track.subtitle || 'AuraMusic';
    
    let url = track.metadata?.artworkUrl || track.artworkUrl || track.song?.img || track.data?.song?.img || track.data?.album_img || track.raw?.img || track.raw?.pic;
    if (typeof url === 'string') {
      url = url.trim();
      if (url.startsWith('http://')) {
        url = 'https://' + url.slice(7);
      }
      if (url.includes('T002R500x500M000.jpg') || url.includes('M0000000000000') || url.includes('{size}') || url === 'https://' || url.length < 12) {
        return createFallbackCover(title, artist);
      }
      return url;
    }
    return createFallbackCover(title, artist);
  }

  // Create Playlist Card
  function importedTrackArtwork(track) {
    return track?.artworkUrl || track?.metadata?.coverUrl || track?.metadata?.artworkUrl || track?.img || track?.data?.song?.img || '';
  }

  function playlistArtwork(pl) {
    return Array.isArray(pl.tracks) ? importedTrackArtwork(pl.tracks[0]) : (pl.playlist?.artworkUrl || pl.artworkUrl || '');
  }

  function samePlaylist(a, b) {
    const ar = a.ref || {}, br = b.ref || {};
    if (ar.id && br.id && String(ar.id) === String(br.id) && ar.providerId === br.providerId) return true;
    // Older imported records used time-based IDs. Merge only exact content
    // matches, never unrelated playlists which happen to share a title.
    return ar.pluginId === 'ceru-music-importer' && br.pluginId === 'ceru-music-importer'
      && String(ar.id || '').startsWith('imported_') && String(br.id || '').startsWith('imported_')
      && ar.providerId === br.providerId && a.title === b.title
      && (a.author || a.playlist?.author || '') === (b.author || b.playlist?.author || '')
      && a.tracks?.length > 0 && a.tracks.length === b.tracks?.length
      && a.tracks.every((track, i) => track.ref?.id && String(track.ref.id) === String(b.tracks[i].ref?.id)
        && track.ref.providerId === b.tracks[i].ref?.providerId);
  }

  function createPlaylistCard(pl, onClick, options = {}) {
    const div = document.createElement('div');
    div.className = 'jelly-glass rounded-2xl p-2.5 flex flex-col gap-2 cursor-pointer active-squish shadow-sm hover:shadow-md transition-all relative';
    const title = pl.title || '歌单';
    const author = pl.playlist?.author || pl.subtitle || pl.author || '精选推荐';
    const fallback = createFallbackCover(title, author);
    const artwork = playlistArtwork(pl) || fallback;
    const count = pl.locallyEdited ? `${pl.tracks?.length || 0} 首 · 本地已编辑` : pl.importStatus?.complete === false
      ? `${pl.tracks?.length || 0} / ${pl.importStatus.total || '?'} 首 · 未完整`
      : (Array.isArray(pl.tracks) ? `${pl.tracks.length} 首` : (pl.playlist?.trackCount ? `${pl.playlist.trackCount} 首` : ''));
    const source = pl.ref?.providerId?.toUpperCase() || 'TX';
    const isLibraryCard = options.isLibraryCard === true;

    div.innerHTML = `
      <div class="relative w-full aspect-square rounded-xl overflow-hidden bg-primary/10">
        <img src="${artwork}" class="w-full h-full object-cover" onerror="this.onerror=null;this.src='${fallback}'" />
        ${isLibraryCard ? `
          <button class="btn-card-unfav absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-red-400 active:scale-90 shadow-sm" title="取消收藏">
            <span class="material-symbols-outlined text-[16px] text-red-400 fill-1">favorite</span>
          </button>
        ` : ''}
        ${count ? `<div class="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[9.5px] font-medium text-white flex items-center gap-0.5"><span class="material-symbols-outlined text-[11px]">music_note</span><span>${count}</span></div>` : ''}
      </div>
      <div class="flex flex-col min-w-0">
        <h4 class="text-[13px] font-bold text-on-surface line-clamp-2 leading-snug">${escapeHtml(title)}</h4>
        <p class="text-[11px] text-on-surface-variant truncate mt-0.5">${escapeHtml(author)} · ${source}</p>
      </div>
    `;

    if (isLibraryCard) {
      const unfavBtn = div.querySelector('.btn-card-unfav');
      if (unfavBtn) {
        unfavBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.favoritePlaylists = state.favoritePlaylists.filter(item => !samePlaylist(item, pl));
          try {
            localStorage.setItem('jelly_fav_playlists', JSON.stringify(state.favoritePlaylists));
          } catch (err) {}
          toast('已取消收藏歌单');
          updatePlaylistFavButton();
          renderLibrary();
        });
      }
    }

    div.addEventListener('click', onClick);
    return div;
  }

  // Create Song List Item
  function createTrackItem(track, onClick, options = {}) {
    const div = document.createElement('div');
    div.className = 'jelly-glass rounded-2xl p-3 flex items-center justify-between gap-3 active-squish cursor-pointer shadow-sm';
    
    const artists = track.metadata?.artists ? track.metadata.artists.join(' / ') : (track.subtitle || '未知艺术家');
    const album = track.metadata?.album?.title || '';
    const rawQualities = Array.isArray(track.metadata?.qualities) && track.metadata.qualities.length > 0
      ? track.metadata.qualities.map(q => String(q).toLowerCase())
      : null;
    let qualityPillHtml = '';
    if (rawQualities) {
      const isHiRes = rawQualities.some(q => ['master', 'hires', 'atmos_plus', 'atmos', 'flac24bit'].includes(q));
      const isFlac = !isHiRes && rawQualities.includes('flac');
      const bestQuality = isHiRes ? 'Hi-Res' : (isFlac ? 'FLAC' : (rawQualities.includes('320k') ? '320K' : '128K'));
      const qualityBadgeClass = isHiRes
        ? 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
        : (isFlac ? 'bg-secondary-container/50 text-secondary' : 'bg-primary/10 text-primary');
      qualityPillHtml = `<span class="px-1 py-0.2 rounded text-[9px] font-bold ${qualityBadgeClass} uppercase flex-shrink-0 leading-tight">${bestQuality}</span>`;
    }
    const artwork = resolveTrackArtwork(track);
    const fallbackArtwork = createFallbackCover(track.title, artists);
    const sourceName = track.ref?.providerId?.toUpperCase() || 'TX';
    const showFavBtn = options.showFavBtn === true;
    const rowActions = !showFavBtn && options.rowActions === true;
    const isFav = rowActions ? isFavoritedTrack(track) : false;

    div.innerHTML = `
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-11 h-11 rounded-xl bg-primary/10 overflow-hidden flex-shrink-0 relative">
          <img src="${artwork}" class="w-full h-full object-cover" onerror="this.onerror=null;this.src='${fallbackArtwork}'" />
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <div class="min-w-0">
            <span class="text-[14px] font-bold text-on-surface truncate block">${escapeHtml(track.title)}</span>
          </div>
          <div class="flex items-center gap-1.5 min-w-0 mt-0.5">
            ${qualityPillHtml}
            ${track._recTag ? `<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-primary/10 text-primary border border-primary/20 flex-shrink-0 leading-tight">${escapeHtml(track._recTag)}</span>` : ''}
            <span class="text-[12px] text-on-surface-variant truncate min-w-0">${escapeHtml(artists)}${album ? ' • ' + escapeHtml(album) : ''}</span>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        ${showFavBtn ? `
          <button class="btn-item-unfav w-8 h-8 rounded-full flex items-center justify-center text-red-500 hover:bg-red-50 active:scale-90" title="取消收藏">
            <span class="material-symbols-outlined text-[20px] text-red-500 fill-1">favorite</span>
          </button>
        ` : rowActions ? `
          <button type="button" class="btn-item-fav w-8 h-8 rounded-full flex items-center justify-center ${isFav ? 'text-red-500' : 'text-outline'} active:scale-90" title="${isFav ? '取消收藏' : '收藏'}" aria-label="${isFav ? '取消收藏' : '收藏'}">
            <span class="material-symbols-outlined text-[20px] ${isFav ? 'text-red-500 fill-1' : 'text-outline'}">${isFav ? 'favorite' : 'favorite_border'}</span>
          </button>
          <button type="button" class="btn-item-next w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant active:scale-90" title="下一首播放" aria-label="下一首播放">
            <span class="material-symbols-outlined text-[20px]">queue_music</span>
          </button>
        ` : `
          <span class="text-[10px] font-bold text-outline uppercase">${sourceName}</span>
        `}
        <button class="w-8 h-8 rounded-full flex items-center justify-center text-primary active:scale-90">
          <span class="material-symbols-outlined text-[20px]">play_circle</span>
        </button>
      </div>
    `;

    if (showFavBtn) {
      const unfavBtn = div.querySelector('.btn-item-unfav');
      if (unfavBtn) {
        unfavBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleFavoriteTrack(track, false);
        });
      }
    } else if (rowActions) {
      const favBtn = div.querySelector('.btn-item-fav');
      if (favBtn) {
        favBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleFavoriteTrack(track);
          const nowFav = isFavoritedTrack(track);
          favBtn.title = nowFav ? '取消收藏' : '收藏';
          favBtn.setAttribute('aria-label', nowFav ? '取消收藏' : '收藏');
          favBtn.classList.toggle('text-red-500', nowFav);
          favBtn.classList.toggle('text-outline', !nowFav);
          const icon = favBtn.querySelector('.material-symbols-outlined');
          if (icon) {
            icon.textContent = nowFav ? 'favorite' : 'favorite_border';
            icon.classList.toggle('text-red-500', nowFav);
            icon.classList.toggle('fill-1', nowFav);
            icon.classList.toggle('text-outline', !nowFav);
          }
        });
      }
      const nextBtn = div.querySelector('.btn-item-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          playNextInQueue(track);
        });
      }
    }

    div.addEventListener('click', onClick);
    return div;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
  }

  // Standard Quality Tiers (Level 4: Hi-Res/母带 -> Level 3: FLAC无损 -> Level 2: 320K高清 -> Level 1: 128K标准)
  const QUALITY_TIER_CONFIG = [
    { tier: 4, key: 'hires', name: 'Hi-Res 母带', codes: ['master', 'hires', 'atmos_plus', 'atmos', 'flac24bit'] },
    { tier: 3, key: 'flac', name: 'FLAC 无损', codes: ['flac'] },
    { tier: 2, key: '320k', name: '320K 高清', codes: ['320k', '192k'] },
    { tier: 1, key: '128k', name: '128K 标准', codes: ['128k', 'low'] }
  ];

  function getPreferredTier(pref) {
    const p = String(pref || 'hires').toLowerCase().trim();
    if (['hires', 'master', 'atmos', 'atmos_plus', 'flac24bit'].includes(p)) return 4;
    if (p === 'flac' || p === 'lossless') return 3;
    if (['320k', '192k', 'standard'].includes(p)) return 2;
    return 1;
  }

  // Construct tiered resolution candidate sequence with graceful automatic fallback
  function buildCandidateQualities(preferredQuality, availableQualities = []) {
    const targetTier = getPreferredTier(preferredQuality);
    const availList = Array.isArray(availableQualities)
      ? availableQualities.map(q => String(q).trim().toLowerCase()).filter(Boolean)
      : [];
    const availSet = new Set(availList);

    // Degradation fallback tier priority based on user target preference:
    // e.g. Tier 4 (Master) -> Tier 3 (FLAC) -> Tier 2 (320K) -> Tier 1 (128K)
    let tierOrder = [];
    if (targetTier === 4) {
      tierOrder = [4, 3, 2, 1];
    } else if (targetTier === 3) {
      tierOrder = [3, 2, 1, 4];
    } else if (targetTier === 2) {
      tierOrder = [2, 1, 3, 4];
    } else {
      tierOrder = [1, 2, 3, 4];
    }

    const candidates = [];
    const added = new Set();

    function pushCode(code) {
      if (code && !added.has(code)) {
        added.add(code);
        candidates.push(code);
      }
    }

    // 1. If availableQualities is declared, strictly select available codes in descending tier order!
    // This guarantees that if a song lacks Master, it immediately falls back to FLAC/320K
    // without attempting un-available qualities that throw errors.
    if (availSet.size > 0) {
      for (const t of tierOrder) {
        const tierDef = QUALITY_TIER_CONFIG.find(item => item.tier === t);
        if (tierDef) {
          for (const c of tierDef.codes) {
            if (availSet.has(c)) pushCode(c);
          }
        }
      }
      // Any custom declared quality not in tier definitions
      for (const q of availList) {
        pushCode(q);
      }
    }

    // 2. Safety net fallback: all standard codes in descending tier order (in case metadata is missing/incomplete)
    for (const t of tierOrder) {
      const tierDef = QUALITY_TIER_CONFIG.find(item => item.tier === t);
      if (tierDef) {
        for (const c of tierDef.codes) {
          pushCode(c);
        }
      }
    }

    return candidates;
  }

  // Predict the best available quality for a track before streaming begins
  function predictBestQuality(preferredQuality, availableQualities = []) {
    const candidates = buildCandidateQualities(preferredQuality, availableQualities);
    return candidates[0] || preferredQuality || '320k';
  }

  // Robust stream resolver with graceful fallback
  async function resolveStreamWithFallback(trackOrRef, preferredQuality, availableQualities = []) {
    const candidates = buildCandidateQualities(preferredQuality, availableQualities);
    console.log('[APP] Resolving stream with candidate ladder:', candidates);

    const ref = {
      ...(trackOrRef.ref || trackOrRef),
      id: trackOrRef.ref?.id || trackOrRef.id,
      providerId: trackOrRef.ref?.providerId || trackOrRef.source || 'tx',
      title: trackOrRef.title || trackOrRef.name,
      subtitle: trackOrRef.subtitle || trackOrRef.singer,
      metadata: trackOrRef.metadata,
      data: trackOrRef.data,
      raw: trackOrRef.data?.song || trackOrRef.raw
    };

    let lastError = null;
    for (const q of candidates) {
      try {
        const res = await window.MusicAPI.resolve(ref, q);
        if (res && res.url && typeof res.url === 'string') {
          const u = res.url.trim();
          if (u.length > 30 && !u.endsWith('.tc.qq.com/') && !u.endsWith('/')) {
            return {
              ...res,
              url: u,
              actualQuality: res.actualQuality || q
            };
          }
        }
      } catch (e) {
        console.warn(`[APP] Quality ${q} unavailable, gracefully falling back:`, e.message);
        lastError = e;
      }
    }

    // Fallback: If track has title & artist (e.g. from text import or missing id), search and resolve
    if (ref.title) {
      try {
        const query = `${ref.title} ${ref.subtitle || ''}`.trim();
        console.log('[APP] Attempting search fallback for:', query);
        const searchRes = await window.MusicAPI.search(query, 'mix', 1, 5);
        if (searchRes && searchRes.items && searchRes.items.length > 0) {
          const matchedTrack = searchRes.items[0];
          for (const q of candidates) {
            try {
              const res = await window.MusicAPI.resolve(matchedTrack.ref, q);
              if (res && res.url && res.url.trim().length > 30) {
                return {
                  ...res,
                  url: res.url.trim(),
                  actualQuality: res.actualQuality || q
                };
              }
            } catch (ignored) {}
          }
        }
      } catch (err) {
        console.warn('[APP] Search fallback failed:', err);
      }
    }

    throw (lastError || new Error('未能解析到可用音频播放直链'));
  }

  function syncQueueMirror() {
    if (!window.AndroidBridge || typeof window.AndroidBridge.setQueueMirror !== 'function') return;
    try {
      window.AndroidBridge.setQueueMirror(JSON.stringify({
        mode: state.playMode || 'sequence',
        index: state.queueIndex,
        tracks: Array.isArray(state.queue) ? state.queue : []
      }));
    } catch (e) {
      console.warn('syncQueueMirror error:', e);
    }
  }

  // Save Queue Persistence
  function saveQueueToStorage() {
    try {
      localStorage.setItem('jelly_queue', JSON.stringify(state.queue || []));
      localStorage.setItem('jelly_queue_index', String(state.queueIndex));
      localStorage.setItem('jelly_queue_title', state.queueTitle || '当前播放列表');
    } catch (e) {}
    syncQueueMirror();
  }

  function buildTrackInfo(track, lyricTrackKey, lyricsTimeline = []) {
    const artists = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
    const artwork = resolveTrackArtwork(track);
    return {
      id: track.ref?.id,
      ref: track.ref,
      subtitle: track.subtitle,
      metadata: track.metadata,
      title: track.title,
      artist: artists,
      coverUrl: artwork,
      duration: track.metadata?.durationMs || 0,
      isFavorite: isFavoritedTrack(track),
      bluetoothLyrics: window.AuraPreferences.get().bluetoothLyrics,
      lyricTrackKey,
      lyricsTimeline: Array.isArray(lyricsTimeline) ? lyricsTimeline : []
    };
  }

  async function prefetchUpcomingTracks(requestId, lyricTrackKey) {
    if (state.playMode !== 'sequence') return;
    if (!window.AndroidBridge || typeof window.AndroidBridge.prepareNextTrack !== 'function') return;
    if (!window.MusicAPI || !window.MusicAPI.initialized) return;
    if (!Array.isArray(state.queue) || state.queue.length <= 1) return;
    if (requestId !== playRequestId || lyricTrackKey !== state.lyricTrackKey) return;

    const currentIdx = queueTrackIndex(state.currentTrack);
    if (currentIdx < 0) return;

    const maxAhead = Math.min(2, state.queue.length - 1);
    const seen = new Set();
    for (let offset = 1; offset <= maxAhead; offset++) {
      if (requestId !== playRequestId || lyricTrackKey !== state.lyricTrackKey || state.playMode !== 'sequence') return;
      const nextIdx = (currentIdx + offset) % state.queue.length;
      if (nextIdx === currentIdx || seen.has(nextIdx)) continue;
      seen.add(nextIdx);
      const upcoming = state.queue[nextIdx];
      if (!upcoming) continue;
      try {
        const resolved = await resolveStreamWithFallback(upcoming, state.preferredQuality, upcoming.metadata?.qualities);
        if (requestId !== playRequestId || lyricTrackKey !== state.lyricTrackKey || state.playMode !== 'sequence') return;
        if (!resolved || !resolved.url) continue;
        const upcomingKey = JSON.stringify([upcoming.ref?.providerId || '', upcoming.ref?.id || upcoming.title, `prefetched-${requestId}-${offset}`]);
        const trackInfo = buildTrackInfo(upcoming, upcomingKey, []);
        window.AndroidBridge.prepareNextTrack(resolved.url, JSON.stringify(trackInfo), lyricTrackKey);
      } catch (err) {
        console.warn('[APP] Prefetch upcoming track failed:', upcoming.title, err?.message || err);
      }
    }
  }

  function sameQueueTrack(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    const aId = a.ref?.id ?? a.id;
    const bId = b.ref?.id ?? b.id;
    return aId != null && bId != null && String(aId) === String(bId) &&
      (a.ref?.providerId || a.source || 'tx') === (b.ref?.providerId || b.source || 'tx');
  }

  function queueTrackIndex(track) {
    const selectedTrack = state.queue[state.queueIndex];
    if (selectedTrack && selectedTrack === track) return state.queueIndex;
    const exactIndex = state.queue.indexOf(track);
    if (exactIndex >= 0) return exactIndex;
    if (sameQueueTrack(selectedTrack, track)) return state.queueIndex;
    return state.queue.findIndex(item => sameQueueTrack(item, track));
  }

  const previousQueueTracks = [];
  let lastPlayedQueueTrack = state.currentTrack;
  let pendingQueuePlayback = null;

  function resetQueuePlaybackHistory() {
    previousQueueTracks.length = 0;
    lastPlayedQueueTrack = null;
    pendingQueuePlayback = null;
  }

  function confirmQueuePlayback(trackKey) {
    if (!pendingQueuePlayback || pendingQueuePlayback.trackKey !== trackKey) return;
    const { track, historyIndex } = pendingQueuePlayback;
    pendingQueuePlayback = null;

    if (queueTrackIndex(track) < 0) return;
    if (historyIndex >= 0) {
      previousQueueTracks.length = historyIndex;
    } else if (!sameQueueTrack(lastPlayedQueueTrack, track) && queueTrackIndex(lastPlayedQueueTrack) >= 0) {
      previousQueueTracks.push(lastPlayedQueueTrack);
    }
    lastPlayedQueueTrack = track;
  }

  // Set / Replace entire queue (for Play All in playlists, albums, recommendations, favorites)
  function setQueue(tracks, startIndex = 0, sourceTitle = '当前播放列表') {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    if (sourceTitle !== state.queueTitle || tracks.length !== state.queue.length ||
        !tracks.every((track, index) => sameQueueTrack(track, state.queue[index]))) {
      resetQueuePlaybackHistory();
    }
    state.queue = [...tracks];
    state.queueIndex = Math.max(0, Math.min(startIndex, state.queue.length - 1));
    state.queueTitle = sourceTitle;
    saveQueueToStorage();
    if (el.queueOverlay && !el.queueOverlay.classList.contains('translate-y-full')) {
      renderQueueList();
    }
  }

  // Play searched track in queue context (Insert into current queue, or base on history/favorites)
  function playSearchedTrack(track) {
    if (state.queue && state.queue.length > 0) {
      let existingIdx = queueTrackIndex(track);
      if (existingIdx < 0) {
        existingIdx = state.queue.findIndex(t =>
          ((t.ref?.id ?? t.id) == null || (track.ref?.id ?? track.id) == null) &&
          normalizeTitle(t.title) === normalizeTitle(track.title) && (t.subtitle || '').trim().toLowerCase() === (track.subtitle || '').trim().toLowerCase()
        );
      }
      if (existingIdx >= 0) {
        state.queueIndex = existingIdx;
      } else {
        // Insert right after current track so next track naturally continues user's playlist
        const insertPos = (state.queueIndex >= 0 && state.queueIndex < state.queue.length) ? state.queueIndex + 1 : 0;
        state.queue.splice(insertPos, 0, track);
        state.queueIndex = insertPos;
      }
    } else {
      // Empty queue: base queue on user's history / favorites as background context
      const baseTracks = (state.history && state.history.length > 0)
        ? state.history
        : ((state.favorites && state.favorites.length > 0) ? state.favorites : (state.dailyRecTracks || []));
      
      const cleanBase = (baseTracks || []).filter(t => 
        !sameQueueTrack(t, track) && normalizeTitle(t.title) !== normalizeTitle(track.title)
      );
      resetQueuePlaybackHistory();
      state.queue = [track, ...cleanBase.slice(0, 49)];
      state.queueIndex = 0;
      state.queueTitle = '搜索插播 • 历史记录';
    }

    saveQueueToStorage();
    playTrack(state.queue[state.queueIndex]);
  }

  // Play Track
  let playRequestId = 0;
  let resolvingPlayRequestId = 0;
  let pausedResolveRequestId = 0;
  let pendingNativeTrackKey = null;
  let consecutiveNativeResolveCount = 0;
  const MAX_NATIVE_RESOLVE_RETRIES = 3;
  async function playTrack(track, historyIndex = -1, options = {}) {
    if (!options.isAutoRecovery) {
      consecutiveNativeResolveCount = 0;
    }
    const requestId = ++playRequestId;
    resolvingPlayRequestId = requestId;
    if (pausedResolveRequestId === requestId) pausedResolveRequestId = 0;
    const lyricTrackKey = JSON.stringify([track.ref?.providerId || '', track.ref?.id || track.title, requestId]);
    const trackIdentity = getLyricTrackIdentity(track);
    const keepVisibleLyrics = !!trackIdentity && trackIdentity === loadedLyricIdentity && lyricsLoadState === 'loaded' && state.lyrics.length > 0;
    pendingQueuePlayback = { trackKey: lyricTrackKey, track, historyIndex };
    state.lyricTrackKey = lyricTrackKey;
    pendingNativeTrackKey = lyricTrackKey;
    if (!keepVisibleLyrics) {
      ++lyricRequestId;
      state.lyrics = [];
      state.currentLyricIndex = -1;
      loadedLyricIdentity = trackIdentity;
      lyricsLoadState = 'loading';
      renderLyricsStatus('正在加载同步歌词…');
    }
    state.currentTime = 0;
    state.duration = track.metadata?.durationMs ? track.metadata.durationMs / 1000 : 0;
    state.isSeeking = false;
    isSeekingProgress = false;
    isManualUserScrollingLyrics = false;
    lyricsTouchActive = false;
    state.isUserScrollingLyrics = false;
    clearTimeout(lyricsScrollTimeout);
    hideLyricsTimelineGuide();
    if (el.currentTime) el.currentTime.textContent = '00:00';
    if (el.totalDuration) el.totalDuration.textContent = formatTime(state.duration);
    if (el.progressBar) el.progressBar.style.width = '0%';
    if (el.progressThumb) el.progressThumb.style.left = '0%';
    if (el.miniProgressBar) el.miniProgressBar.style.width = '0%';
    state.queueIndex = queueTrackIndex(track);
    if (state.queueIndex < 0) {
      state.queue.push(track);
      state.queueIndex = state.queue.length - 1;
    }
    state.currentTrack = track;
    saveQueueToStorage();
    try {
      localStorage.setItem('jelly_current_track', JSON.stringify(track));
    } catch (e) {}
    // Graceful Quality Hierarchy: Predict best matching quality immediately so badges reflect realistic tier
    const expectedQuality = predictBestQuality(state.preferredQuality, track.metadata?.qualities);
    state.currentQuality = expectedQuality;
    syncAllQualityBadges();
    updateMiniPlayer(track);
    updateFullPlayer(track);

    // CRITICAL BUG FIX: Always re-render open queue list so the active selection updates immediately!
    if (el.queueOverlay && !el.queueOverlay.classList.contains('translate-y-full')) {
      renderQueueList();
    }

    // Fetch lyrics immediately in parallel with stream resolution so switching to lyrics works even before playback starts
    let nativePlayDispatched = false;
    let pendingNativeTimelineSync = false;
    const lyricsTask = loadLyrics(track, lyricTrackKey, {
      requestId,
      preserveVisible: keepVisibleLyrics,
      canSyncNative: () => nativePlayDispatched && lyricTrackKey === state.lyricTrackKey,
      onDeferredSync: () => {
        if (playRequestId === requestId) pendingNativeTimelineSync = true;
      }
    });

    try {
      const resolved = await resolveStreamWithFallback(track, state.preferredQuality, track.metadata?.qualities);
      if (resolvingPlayRequestId === requestId) resolvingPlayRequestId = 0;
      if (requestId !== playRequestId) return;
      if (pausedResolveRequestId === requestId) {
        pendingNativeTrackKey = null;
        pendingQueuePlayback = null;
        updatePlayState(false);
        return;
      }
      console.log('[APP] Resolved audio URL:', resolved.url, 'actual quality:', resolved.actualQuality);
      if (!resolved || !resolved.url) {
        throw new Error('未能解析到有效音频播放直链');
      }

      if (resolved.actualQuality) {
        state.currentQuality = resolved.actualQuality;
        try { localStorage.setItem('jelly_current_quality', resolved.actualQuality); } catch (e) {}
      }
      syncAllQualityBadges();

      const trackInfo = buildTrackInfo(track, lyricTrackKey, state.lyrics);

      if (window.AndroidBridge && typeof window.AndroidBridge.playMusic === 'function') {
        window.AndroidBridge.playMusic(resolved.url, JSON.stringify(trackInfo));
        if (typeof window.AndroidBridge.updateFavoriteState === 'function') {
          window.AndroidBridge.updateFavoriteState(isCurrentFav());
        }
      } else {
        pendingNativeTrackKey = null;
      }
      if (typeof window.AndroidBridge?.getPlaybackState !== 'function') {
        confirmQueuePlayback(lyricTrackKey);
      }

      nativePlayDispatched = true;
      if (pendingNativeTimelineSync && playRequestId === requestId && lyricTrackKey === state.lyricTrackKey && window.AndroidBridge?.setLyricTimeline) {
        pendingNativeTimelineSync = false;
        window.AndroidBridge.setLyricTimeline(lyricTrackKey, JSON.stringify(state.lyrics));
      }

      state.isPlaying = true;
      updatePlayState(true);

      // Add to history
      addToHistory(track);

      // Prefetch upcoming tracks into native service for uninterrupted lockscreen/background playback
      prefetchUpcomingTracks(requestId, lyricTrackKey);

      await lyricsTask;

    } catch (err) {
      if (resolvingPlayRequestId === requestId) resolvingPlayRequestId = 0;
      if (requestId !== playRequestId) return;
      pendingNativeTrackKey = null;
      pendingQueuePlayback = null;
      state.lyricTrackKey = null;
      updatePlayState(false);
      syncPlaybackFromNative();
      toast('播放失败: ' + (err.message || '网络异常'));
      console.error('Resolve error:', err);
    }
  }

  // Standardized Quality Formatting & Unification (Single Source of Truth)
  function getQualityInfo(qualityKey) {
    const q = String(qualityKey || '320k').toLowerCase().trim();
    if (['hires', 'master', 'flac24bit', 'atmos', 'atmos_plus'].includes(q)) {
      return { short: 'Hi-Res', full: 'Hi-Res 母带', isLossless: true };
    }
    if (q === 'flac' || q === 'lossless') {
      return { short: 'FLAC', full: 'FLAC 无损', isLossless: true };
    }
    if (['320k', '192k', 'standard'].includes(q)) {
      return { short: '320K', full: '320K 高清', isLossless: false };
    }
    return { short: '128K', full: '128K 标准', isLossless: false };
  }

  function syncAllQualityBadges() {
    const activeQ = state.currentQuality || state.preferredQuality || '320k';
    const qInfo = getQualityInfo(activeQ);

    // 1. Mini player badge
    if (el.miniQualityBadge) {
      el.miniQualityBadge.textContent = qInfo.short;
      if (qInfo.short === 'Hi-Res') {
        el.miniQualityBadge.className = 'bg-amber-500/15 text-amber-700 border border-amber-500/30 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase flex-shrink-0 leading-none';
      } else if (qInfo.isLossless) {
        el.miniQualityBadge.className = 'bg-secondary-container/40 text-secondary text-[9px] font-bold px-1.5 py-0.5 rounded uppercase flex-shrink-0 leading-none';
      } else {
        el.miniQualityBadge.className = 'bg-primary/10 text-primary text-[9px] font-bold px-1.5 py-0.5 rounded uppercase flex-shrink-0 leading-none';
      }
    }

    // 2. Full player pill & text
    if (el.fullQualityText) {
      el.fullQualityText.textContent = qInfo.full;
    } else if (el.fullQualityPill) {
      el.fullQualityPill.textContent = qInfo.full;
    }

    // 3. Settings page buttons
    syncQualityUI();
  }

  let miniCoverReqId = 0;
  let fullCoverReqId = 0;

  function swapImageSmoothly(imgEl, targetUrl, fallbackUrl, tokenGetter, nextToken) {
    if (!imgEl) return;
    if (imgEl.getAttribute('src') === targetUrl) return;
    if (!targetUrl || targetUrl.startsWith('data:')) {
      imgEl.src = targetUrl || fallbackUrl;
      return;
    }
    const reqId = nextToken();
    if (!imgEl.getAttribute('src') || imgEl.getAttribute('src').startsWith('data:image/svg+xml')) {
      imgEl.src = fallbackUrl;
    }
    const loader = new Image();
    loader.onload = () => {
      if (tokenGetter() === reqId) imgEl.src = targetUrl;
    };
    loader.onerror = () => {
      if (tokenGetter() === reqId) imgEl.src = fallbackUrl;
    };
    loader.src = targetUrl;
  }

  // Update Mini Player UI
  function updateMiniPlayer(track) {
    document.documentElement.classList.toggle('no-track', !track);
    if (!track) return;
    el.miniTitle.textContent = track.title;
    el.miniArtist.textContent = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
    syncAllQualityBadges();
    el.miniSourceTag.textContent = '• ' + (track.ref?.providerId?.toUpperCase() || '聆澜');
    const artwork = resolveTrackArtwork(track);
    const fallback = createFallbackCover(track.title, el.miniArtist.textContent);
    swapImageSmoothly(el.miniCover, artwork, fallback, () => miniCoverReqId, () => ++miniCoverReqId);
  }

  // Update Full Player UI
  function updateFullPlayer(track) {
    if (!track) return;
    el.fullTitle.textContent = track.title;
    el.fullArtist.textContent = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
    el.fullSourceLabel.textContent = `${track.ref?.providerId?.toUpperCase() || '全网音源'} • 无损直通`;
    syncAllQualityBadges();
    const artwork = resolveTrackArtwork(track);
    const fallback = createFallbackCover(track.title, el.fullArtist.textContent);
    swapImageSmoothly(el.fullCover, artwork, fallback, () => fullCoverReqId, () => ++fullCoverReqId);
    window.AuraBackdrop?.setArtwork(artwork, fallback);
    updateFavHeart();
  }

  function updatePlayState(playing) {
    state.isPlaying = !!playing;
    const icon = playing ? 'pause' : 'play_arrow';
    if (el.miniPlayIcon) el.miniPlayIcon.textContent = icon;
    if (el.fullPlayIcon) el.fullPlayIcon.textContent = icon;
    if (el.vinylDisc) {
      if (playing) {
        el.vinylDisc.classList.add('playing');
        el.vinylDisc.classList.remove('paused');
      } else {
        el.vinylDisc.classList.remove('playing');
        el.vinylDisc.classList.add('paused');
      }
    }

    // Bug 8: Tonearm, Aura, and Equalizer Animations
    if (el.vinylTonearm) {
      el.vinylTonearm.classList.toggle('playing', !!playing);
    }
    if (el.vinylAura) {
      el.vinylAura.classList.toggle('aura-breathing', !!playing);
    }
    if (el.playerWaveIndicator) {
      el.playerWaveIndicator.classList.toggle('hidden', !playing);
    }
  }

  // Play/Pause Toggle
  function togglePlay() {
    if (!state.currentTrack) {
      if (state.queue.length > 0) {
        playTrack(state.queue[0]);
      }
      return;
    }
    if (state.isPlaying || resolvingPlayRequestId > 0) {
      if (resolvingPlayRequestId > 0) pausedResolveRequestId = resolvingPlayRequestId;
      if (window.AndroidBridge) window.AndroidBridge.pauseMusic();
      updatePlayState(false);
    } else {
      let nativeLoaded = false;
      if (window.AndroidBridge && typeof window.AndroidBridge.getPlaybackState === 'function') {
        try {
          const pb = JSON.parse(window.AndroidBridge.getPlaybackState());
          if (pb && pb.track) {
            nativeLoaded = true;
          }
        } catch (e) {}
      }
      if (nativeLoaded) {
        if (window.AndroidBridge) window.AndroidBridge.resumeMusic();
        updatePlayState(true);
      } else {
        playTrack(state.currentTrack);
      }
    }
  }

  // Next Track
  function playNext() {
    if (state.queue.length === 0) return;
    if (state.playMode === 'shuffle') {
      const candidates = state.queue.filter(track => !sameQueueTrack(track, state.currentTrack));
      const nextTrack = candidates[Math.floor(Math.random() * candidates.length)];
      playTrack(nextTrack || state.queue[state.queueIndex] || state.queue[0]);
      return;
    }
    const nextIdx = (state.queueIndex + 1) % state.queue.length;
    state.queueIndex = nextIdx;
    playTrack(state.queue[nextIdx]);
  }

  // Insert track as next in queue without interrupting current playback
  function playNextInQueue(track) {
    if (!track) return;
    if (!Array.isArray(state.queue) || state.queue.length === 0) {
      resetQueuePlaybackHistory();
      state.queue = [track];
      state.queueIndex = 0;
      if (!state.queueTitle) state.queueTitle = '当前播放列表';
      saveQueueToStorage();
      if (el.queueOverlay && !el.queueOverlay.classList.contains('translate-y-full')) {
        renderQueueList();
      }
      toast('已加入播放队列');
      return;
    }

    const currentIdxInQueue = state.currentTrack ? queueTrackIndex(state.currentTrack) : -1;
    const anchorTrack = currentIdxInQueue >= 0
      ? state.queue[currentIdxInQueue]
      : (state.queueIndex >= 0 && state.queueIndex < state.queue.length ? state.queue[state.queueIndex] : null);

    if (anchorTrack && sameQueueTrack(anchorTrack, track)) {
      toast('这首歌正在播放');
      return;
    }

    for (let i = state.queue.length - 1; i >= 0; i--) {
      if (sameQueueTrack(state.queue[i], track)) {
        state.queue.splice(i, 1);
      }
    }

    let anchorIdx = anchorTrack ? queueTrackIndex(anchorTrack) : -1;
    if (anchorIdx < 0) {
      anchorIdx = Math.max(0, Math.min(state.queueIndex, state.queue.length - 1));
    }
    const insertIdx = state.queue.length === 0 ? 0 : anchorIdx + 1;
    state.queue.splice(insertIdx, 0, track);
    state.queueIndex = anchorIdx;
    saveQueueToStorage();
    if (el.queueOverlay && !el.queueOverlay.classList.contains('translate-y-full')) {
      renderQueueList();
    }
    if (state.isPlaying && state.lyricTrackKey && state.playMode === 'sequence') {
      prefetchUpcomingTracks(playRequestId, state.lyricTrackKey);
    }
    toast('将在下一首播放');
  }
  window.playNextInQueue = playNextInQueue;

  // Prev Track
  function playPrev() {
    if (state.queue.length === 0) return;
    if (state.playMode === 'shuffle') {
      const historyIndex = pendingQueuePlayback?.historyIndex ?? -1;
      if (pendingQueuePlayback && historyIndex < 0 && !sameQueueTrack(lastPlayedQueueTrack, state.currentTrack)) {
        const lastPlayedIndex = queueTrackIndex(lastPlayedQueueTrack);
        if (lastPlayedIndex >= 0) {
          state.queueIndex = lastPlayedIndex;
          playTrack(state.queue[lastPlayedIndex]);
          return;
        }
      }
      const start = historyIndex >= 0 ? historyIndex : previousQueueTracks.length;
      for (let i = start - 1; i >= 0; i--) {
        const index = queueTrackIndex(previousQueueTracks[i]);
        if (index < 0 || sameQueueTrack(state.queue[index], state.currentTrack)) continue;
        state.queueIndex = index;
        playTrack(state.queue[index], i);
        return;
      }
      return;
    }
    let prevIdx = state.queueIndex - 1;
    if (prevIdx < 0) prevIdx = state.queue.length - 1;
    state.queueIndex = prevIdx;
    playTrack(state.queue[prevIdx]);
  }

  // Button Listeners
  el.miniPlayBtn.addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
  el.miniPrevBtn.addEventListener('click', (e) => { e.stopPropagation(); playPrev(); });
  el.miniNextBtn.addEventListener('click', (e) => { e.stopPropagation(); playNext(); });
  el.btnPlayPause.addEventListener('click', togglePlay);
  el.btnPrev.addEventListener('click', playPrev);
  el.btnNext.addEventListener('click', playNext);

  // All mode controls use one persistent state transition.
  function setPlayMode(mode, announce = true) {
    state.playMode = window.AuraPreferences.set({ playMode: mode }).playMode;
    el.playModeIcon.textContent = { sequence: 'repeat', loop: 'repeat_one', shuffle: 'shuffle' }[state.playMode];
    document.getElementById('settingPlayMode').value = state.playMode;
    document.getElementById('settingPlayModeLabel').textContent = { sequence: '列表循环', loop: '单曲循环', shuffle: '随机播放' }[state.playMode];
    document.querySelectorAll('#playModeDialog [data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === state.playMode)));
    updateQueuePlayModeUI();
    if (announce) toast({ sequence: '列表循环', loop: '单曲循环', shuffle: '随机播放' }[state.playMode]);
    syncQueueMirror();
    if (state.playMode === 'sequence' && state.isPlaying && state.lyricTrackKey) {
      prefetchUpcomingTracks(playRequestId, state.lyricTrackKey);
    }
  }
  function cyclePlayMode() {
    setPlayMode({ sequence: 'loop', loop: 'shuffle', shuffle: 'sequence' }[state.playMode]);
  }
  el.btnPlayMode.addEventListener('click', cyclePlayMode);

  // Player Mode Switching (Vinyl <-> Lyrics)
  function setPlayerMode(mode) {
    state.playerMode = mode;
    const isLyrics = mode === 'lyrics';
    el.fullPlayerOverlay.classList.toggle('player-mode-lyrics', isLyrics);
    el.fullPlayerOverlay.classList.toggle('player-mode-vinyl', !isLyrics);
    const isLand = (window.innerWidth >= 700 && window.innerWidth > window.innerHeight);
    if (!isLand) {
      el.vinylStage.classList.toggle('hidden', isLyrics);
      el.lyricsStage.classList.toggle('hidden', !isLyrics);
    } else {
      el.vinylStage.classList.remove('hidden');
      el.lyricsStage.classList.remove('hidden');
    }

    const icon = isLyrics ? 'album' : 'lyrics';
    const text = isLyrics ? '唱片' : '歌词';
    if (el.flipStageIcon) el.flipStageIcon.textContent = icon;
    if (el.btnFlipStageIcon) el.btnFlipStageIcon.textContent = icon;
    if (el.btnFlipStageText) el.btnFlipStageText.textContent = text;

    if (isLyrics || isLand) {
      ensureCurrentTrackLyrics();
      syncLyrics(state.currentTime, true);
    }
  }

  // Open / Close Full Player
  function openFullPlayer() {
    el.fullPlayerOverlay.style.transform = '';
    el.fullPlayerOverlay.style.transition = '';
    el.fullPlayerOverlay.classList.remove('translate-y-full');
    const isLand = (window.innerWidth >= 700 && window.innerWidth > window.innerHeight);
    if (isLand) {
      el.vinylStage.classList.remove('hidden');
      el.lyricsStage.classList.remove('hidden');
      if (state.currentLyricIndex >= 0) {
        setTimeout(() => syncLyrics(state.currentTime, true), 120);
      }
    }
    ensureCurrentTrackLyrics();
    try {
      localStorage.setItem('jelly_full_player_open', 'true');
    } catch (e) {}
  }

  function closeFullPlayer() {
    try {
      localStorage.removeItem('jelly_full_player_open');
    } catch (e) {}
    el.fullPlayerOverlay.style.transition = 'transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)';
    el.fullPlayerOverlay.style.transform = 'translateY(100%)';
    setTimeout(() => {
      el.fullPlayerOverlay.classList.add('translate-y-full');
      el.fullPlayerOverlay.style.transform = '';
      el.fullPlayerOverlay.style.transition = '';
    }, 350);
  }

  window.openFullPlayer = openFullPlayer;
  window.closeFullPlayer = closeFullPlayer;

  el.miniPlayerContent.addEventListener('click', openFullPlayer);
  el.btnCloseFullPlayer.addEventListener('click', closeFullPlayer);

  // Swipe Down to Dismiss Gesture on Full Player Overlay
  let touchStartY = 0;
  let touchStartX = 0;
  let isDraggingPlayer = false;
  let currentDeltaY = 0;

  el.fullPlayerOverlay.addEventListener('touchstart', (e) => {
    // If progress slider is being touched or interactive button, ignore
    if (e.target.closest('#progressContainer') || e.target.closest('button')) {
      isDraggingPlayer = false;
      return;
    }
    const touch = e.touches[0];
    // If lyrics are scrolled, only ignore drag down if touch is strictly inside the middle scrollable lyrics container
    if (e.target.closest('#lyricsScrollContainer')) {
      if (el.lyricsScrollContainer && el.lyricsScrollContainer.scrollTop > 5) {
        isDraggingPlayer = false;
        return;
      }
    }
    touchStartY = touch.clientY;
    touchStartX = touch.clientX;
    isDraggingPlayer = true;
    currentDeltaY = 0;
  }, { passive: true });

  el.fullPlayerOverlay.addEventListener('touchmove', (e) => {
    if (!isDraggingPlayer) return;
    const touch = e.touches[0];
    const deltaY = touch.clientY - touchStartY;
    const deltaX = touch.clientX - touchStartX;

    // Only allow pulling down (deltaY > 0)
    if (deltaY > 5 && deltaY > Math.abs(deltaX) * 1.1) {
      currentDeltaY = deltaY;
      el.fullPlayerOverlay.style.transition = 'none';
      el.fullPlayerOverlay.style.transform = `translateY(${deltaY}px)`;
    } else if (deltaY < 0) {
      el.fullPlayerOverlay.style.transform = '';
    }
  }, { passive: true });

  el.fullPlayerOverlay.addEventListener('touchend', () => {
    if (!isDraggingPlayer) return;
    isDraggingPlayer = false;
    const threshold = ((window.innerWidth >= 700 && window.innerWidth > window.innerHeight)) ? 60 : 90;
    if (currentDeltaY > threshold) {
      closeFullPlayer();
    } else {
      // Rebound smoothly back up
      el.fullPlayerOverlay.style.transition = 'transform 0.25s cubic-bezier(0.25, 1, 0.5, 1)';
      el.fullPlayerOverlay.style.transform = 'translateY(0)';
      setTimeout(() => {
        el.fullPlayerOverlay.style.transform = '';
        el.fullPlayerOverlay.style.transition = '';
      }, 250);
    }
    currentDeltaY = 0;
  }, { passive: true });

  // Center Vinyl <-> Lyrics Flipping Click Handlers
  const isLandscapeMode = () => (window.innerWidth >= 700 && window.innerWidth > window.innerHeight);
  el.vinylStage.addEventListener('click', () => {
    if (!isLandscapeMode()) setPlayerMode('lyrics');
  });
  el.lyricsStage.addEventListener('click', (e) => {
    if (!isLandscapeMode() && !e.target.closest('.lyric-line') && !e.target.closest('.lyric-retry-btn')) {
      setPlayerMode('vinyl');
    }
  });
  el.btnToggleLyrics.addEventListener('click', () => {
    setPlayerMode(state.playerMode === 'vinyl' ? 'lyrics' : 'vinyl');
  });
  el.btnFlipStage.addEventListener('click', () => {
    setPlayerMode(state.playerMode === 'vinyl' ? 'lyrics' : 'vinyl');
  });

  // Playlist Detail Modal & Favoriting
  let currentPlaylistTracks = [];
  let currentPlaylistRef = null;
  let currentPlaylistInfo = null;
  let playlistDetailRequest = 0;
  let playlistTracksLoaded = false;
  let playlistEditing = false;
  const playlistSelectedIndices = new Set();

  function currentSavedPlaylist() {
    return state.favoritePlaylists.find(pl => samePlaylist(pl, { ...currentPlaylistInfo, ref: currentPlaylistRef }));
  }

  function updatePlaylistEditControls() {
    const saved = currentSavedPlaylist();
    el.btnEditPlaylist.disabled = !saved || !playlistTracksLoaded || currentPlaylistTracks.length === 0;
    el.playlistEditHint.textContent = !saved ? '先收藏到本机，即可编辑歌曲' : '仅修改本机歌单，不影响平台账号或播放队列';
    el.playlistEditToolbar.hidden = !playlistEditing;
    el.playlistDetailOverlay.classList.toggle('playlist-editing', playlistEditing);
    el.btnRemovePlaylistTracks.disabled = playlistSelectedIndices.size === 0;
    el.btnRemovePlaylistTracks.textContent = `移除所选（${playlistSelectedIndices.size}）`;
  }

  function renderCurrentPlaylistTracks() {
    const info = currentPlaylistInfo || {};
    el.plDetailCount.textContent = info.locallyEdited ? `共 ${currentPlaylistTracks.length} 首歌曲 · 本地已编辑`
      : info.importStatus?.complete === false ? `已获取 ${currentPlaylistTracks.length} / ${info.importStatus.total || '?'} 首歌曲 · 未完整`
      : `共 ${currentPlaylistTracks.length} 首歌曲`;
    const fallback = createFallbackCover(info.title, info.author);
    el.plDetailCover.src = importedTrackArtwork(currentPlaylistTracks[0]) || fallback;
    el.plDetailCover.onerror = () => { el.plDetailCover.onerror = null; el.plDetailCover.src = fallback; };
    el.plDetailTracksList.innerHTML = '';
    if (!currentPlaylistTracks.length) {
      el.plDetailTracksList.innerHTML = '<div class="text-center py-8 text-[13px] text-outline">暂无歌曲</div>';
    } else {
      const fragment = document.createDocumentFragment();
      currentPlaylistTracks.forEach((track, idx) => {
        if (playlistEditing) {
          const row = document.createElement('label');
          row.className = 'playlist-select-row jelly-glass';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.setAttribute('aria-label', `选择 ${track.title || '未知歌曲'}`);
          checkbox.checked = playlistSelectedIndices.has(idx);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) playlistSelectedIndices.add(idx); else playlistSelectedIndices.delete(idx);
            el.playlistEditStatus.textContent = `已选择 ${playlistSelectedIndices.size} 首，仅从本机歌单移除`;
            updatePlaylistEditControls();
          });
          const title = document.createElement('span');
          title.textContent = track.title || '未知歌曲';
          row.append(checkbox, title);
          fragment.appendChild(row);
        } else {
          fragment.appendChild(createTrackItem(track, () => {
            setQueue(currentPlaylistTracks, idx, info.title || '精选歌单');
            playTrack(track);
          }, { rowActions: true }));
        }
      });
      el.plDetailTracksList.appendChild(fragment);
    }
    updatePlaylistEditControls();
  }

  function cancelPlaylistEdit() {
    playlistEditing = false;
    playlistSelectedIndices.clear();
    renderCurrentPlaylistTracks();
  }

  el.btnEditPlaylist.addEventListener('click', () => {
    if (!currentSavedPlaylist() || !playlistTracksLoaded || !currentPlaylistTracks.length) return;
    playlistEditing = true;
    playlistSelectedIndices.clear();
    el.playlistEditStatus.textContent = '请选择要移除的歌曲';
    renderCurrentPlaylistTracks();
  });
  el.btnCancelPlaylistEdit.addEventListener('click', cancelPlaylistEdit);
  el.btnRemovePlaylistTracks.addEventListener('click', () => {
    const saved = currentSavedPlaylist();
    if (!playlistEditing || !saved || !playlistSelectedIndices.size) return;
    const tracks = currentPlaylistTracks.filter((_, idx) => !playlistSelectedIndices.has(idx));
    const artworkUrl = importedTrackArtwork(tracks[0]);
    const updatedPlaylist = { ...saved, tracks, artworkUrl, locallyEdited: true,
      originalImportFingerprint: saved.originalImportFingerprint || playlistImportFingerprint(currentPlaylistTracks),
      subtitle: `${tracks.length} 首歌曲 • ${saved.author || saved.playlist?.author || '本地歌单'}`,
      playlist: { ...saved.playlist, artworkUrl, trackCount: tracks.length } };
    const updated = state.favoritePlaylists.map(pl => pl === saved ? updatedPlaylist : pl);
    try {
      // Commit the durable snapshot before changing any visible or in-memory state.
      localStorage.setItem('jelly_fav_playlists', JSON.stringify(updated));
    } catch (error) {
      el.playlistEditStatus.textContent = `保存失败：${error.message || '存储不可用'}，原歌单已保留，可重试`;
      return;
    }
    const removedCount = playlistSelectedIndices.size;
    state.favoritePlaylists = updated;
    currentPlaylistInfo = updatedPlaylist;
    currentPlaylistTracks = tracks;
    cancelPlaylistEdit();
    renderLibrary();
    try { localStorage.setItem('jelly_open_playlist', JSON.stringify({ ref: currentPlaylistRef, info: updatedPlaylist })); } catch (e) {}
    toast(`已从本机歌单移除 ${removedCount} 首歌曲`);
  });

  function isPlaylistFavorited(ref, info) {
    if (!state.favoritePlaylists || state.favoritePlaylists.length === 0) return false;
    return state.favoritePlaylists.some(pl => samePlaylist(pl, { ...info, ref }));
  }

  function updatePlaylistFavButton() {
    if (!el.btnFavPlaylist || !el.favPlaylistIcon || !el.favPlaylistText) return;
    const isFav = isPlaylistFavorited(currentPlaylistRef, currentPlaylistInfo);
    updatePlaylistEditControls();
    if (isFav) {
      el.favPlaylistIcon.textContent = 'favorite';
      el.favPlaylistIcon.className = 'material-symbols-outlined text-[18px] text-red-500 fill-1';
      el.favPlaylistText.textContent = '已收藏';
      el.favPlaylistText.className = 'text-red-500 font-bold';
      el.btnFavPlaylist.className = 'h-10 px-4 rounded-full bg-red-50 border border-red-200 text-red-500 font-bold text-[13px] flex items-center gap-1.5 shadow-sm active-squish';
    } else {
      el.favPlaylistIcon.textContent = 'favorite_border';
      el.favPlaylistIcon.className = 'material-symbols-outlined text-[18px] text-on-surface';
      el.favPlaylistText.textContent = '收藏';
      el.favPlaylistText.className = 'text-on-surface font-bold';
      el.btnFavPlaylist.className = 'h-10 px-4 rounded-full jelly-glass text-on-surface font-bold text-[13px] flex items-center gap-1.5 shadow-sm active-squish';
    }
  }

  function toggleFavoriteCurrentPlaylist() {
    if (!currentPlaylistRef && !currentPlaylistInfo) return;
    if (playlistEditing) return;
    const isFav = isPlaylistFavorited(currentPlaylistRef, currentPlaylistInfo);
    let updated;
    if (isFav) {
      updated = state.favoritePlaylists.filter(pl => !samePlaylist(pl, { ...currentPlaylistInfo, ref: currentPlaylistRef }));
    } else {
      const plItem = {
        ref: currentPlaylistRef,
        title: currentPlaylistInfo.title || el.plDetailTitle.textContent || '精选歌单',
        subtitle: currentPlaylistInfo.author || el.plDetailAuthor.textContent || '精选推荐',
        author: currentPlaylistInfo.author || el.plDetailAuthor.textContent || '精选推荐',
        artworkUrl: currentPlaylistInfo.artworkUrl || el.plDetailCover.src,
        playlist: {
          author: currentPlaylistInfo.author || el.plDetailAuthor.textContent,
          artworkUrl: currentPlaylistInfo.artworkUrl || el.plDetailCover.src,
          trackCount: playlistTracksLoaded ? currentPlaylistTracks.length : currentPlaylistInfo.trackCount || 0
        },
        tracks: playlistTracksLoaded ? currentPlaylistTracks : undefined,
        importStatus: currentPlaylistInfo.importStatus,
        locallyEdited: currentPlaylistInfo.locallyEdited,
        originalImportFingerprint: currentPlaylistInfo.originalImportFingerprint
      };
      updated = [plItem, ...state.favoritePlaylists];
    }

    try {
      localStorage.setItem('jelly_fav_playlists', JSON.stringify(updated));
    } catch (e) { toast(`保存失败：${e.message || '存储不可用'}，原歌单已保留`); return; }
    state.favoritePlaylists = updated;
    toast(isFav ? '已取消收藏歌单' : '已收藏歌单');
    updatePlaylistFavButton();
    renderLibrary();
  }

  if (el.btnFavPlaylist) {
    el.btnFavPlaylist.addEventListener('click', toggleFavoriteCurrentPlaylist);
  }

  async function openPlaylistDetail(ref, info, saveState = true) {
    const request = ++playlistDetailRequest;
    // Saved local edits always win over a stale open-page snapshot or online card.
    const saved = state.favoritePlaylists.find(pl => samePlaylist(pl, { ...info, ref }));
    if (saved) info = { ...info, ...saved, author: saved.author || saved.playlist?.author || info.author };
    playlistEditing = false;
    playlistSelectedIndices.clear();
    currentPlaylistTracks = [];
    playlistTracksLoaded = false;
    currentPlaylistRef = ref;
    currentPlaylistInfo = info;
    updatePlaylistFavButton();

    if (saveState) {
      try {
        localStorage.setItem('jelly_open_playlist', JSON.stringify({ ref, info }));
      } catch (e) {}
    }

    el.playlistDetailOverlay.style.transform = '';
    el.playlistDetailOverlay.style.transition = '';
    el.playlistDetailOverlay.classList.remove('translate-y-full');
    if (el.miniPlayer) el.miniPlayer.classList.add('in-subpage');
    el.plDetailTitle.textContent = info.title || '精选歌单';
    el.plDetailAuthor.textContent = info.author || '澜音推荐';
    const plFallback = createFallbackCover(info.title, info.author);
    el.plDetailCover.src = playlistArtwork(info) || plFallback;
    el.plDetailCover.onerror = () => { el.plDetailCover.src = plFallback; };
    el.plDetailSourceBadge.textContent = info.sourceBadge || `${(ref?.providerId || 'TX').toUpperCase()} 音源`;

    // Direct tracks provided (e.g. Daily Taste Recommendation 30 tracks)
    if (info.tracks && Array.isArray(info.tracks)) {
      currentPlaylistTracks = info.tracks;
      playlistTracksLoaded = true;
      renderCurrentPlaylistTracks();
      return;
    }

    el.plDetailCount.textContent = '正在获取歌曲列表...';
    el.plDetailTracksList.innerHTML = '<div class="flex justify-center py-10"><div class="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin"></div></div>';

    try {
      const res = await window.MusicAPI.getPlaylistDetail(ref.id, ref.providerId || 'tx');
      if (request !== playlistDetailRequest) return;
      const items = res?.items || [];
      currentPlaylistTracks = items;
      playlistTracksLoaded = true;
      currentPlaylistInfo = { ...info, tracks: items, importStatus: { total: res?.total || items.length, complete: res?.complete !== false, warning: res?.warning || '' } };
      renderCurrentPlaylistTracks();
    } catch (err) {
      if (request !== playlistDetailRequest) return;
      el.plDetailTracksList.innerHTML = `<div class="text-center py-8 text-[13px] text-red-500">加载歌单失败: ${err.message || '网络超时'}</div>`;
    }
  }

  function closePlaylistDetail() {
    ++playlistDetailRequest;
    playlistEditing = false;
    playlistSelectedIndices.clear();
    updatePlaylistEditControls();
    try {
      localStorage.removeItem('jelly_open_playlist');
    } catch (e) {}
    currentPlaylistRef = null;
    currentPlaylistInfo = null;

    el.playlistDetailOverlay.classList.add('translate-y-full');
    if (el.miniPlayer) el.miniPlayer.classList.remove('in-subpage');
    setTimeout(() => {
      el.playlistDetailOverlay.style.transform = '';
      el.playlistDetailOverlay.style.transition = '';
    }, 350);
  }

  window.openPlaylistDetail = openPlaylistDetail;
  window.closePlaylistDetail = closePlaylistDetail;

  el.btnClosePlaylistDetail.addEventListener('click', closePlaylistDetail);

  // Swipe Down to Dismiss Gesture on Playlist Detail Overlay
  let plTouchStartY = 0;
  let plTouchStartX = 0;
  let plIsSwiping = false;

  el.playlistDetailOverlay.addEventListener('touchstart', (e) => {
    if (playlistEditing) { plIsSwiping = false; return; }
    if (el.playlistDetailOverlay.classList.contains('translate-y-full')) return;
    if (el.plDetailScrollBody && el.plDetailScrollBody.scrollTop > 5) return;
    plTouchStartY = e.touches[0].clientY;
    plTouchStartX = e.touches[0].clientX;
    plIsSwiping = false;
  }, { passive: true });

  el.playlistDetailOverlay.addEventListener('touchmove', (e) => {
    if (playlistEditing) return;
    if (el.playlistDetailOverlay.classList.contains('translate-y-full')) return;
    if (el.plDetailScrollBody && el.plDetailScrollBody.scrollTop > 5) return;
    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - plTouchStartY;
    const deltaX = currentX - plTouchStartX;

    if (deltaY > 15 && deltaY > Math.abs(deltaX) * 1.5) {
      plIsSwiping = true;
      el.playlistDetailOverlay.style.transition = 'none';
      el.playlistDetailOverlay.style.transform = `translateY(${Math.max(0, deltaY)}px)`;
    }
  }, { passive: true });

  el.playlistDetailOverlay.addEventListener('touchend', (e) => {
    if (!plIsSwiping) return;
    plIsSwiping = false;
    const currentY = e.changedTouches[0].clientY;
    const deltaY = currentY - plTouchStartY;

    el.playlistDetailOverlay.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)';
    if (deltaY > 100) {
      closePlaylistDetail();
    } else {
      el.playlistDetailOverlay.style.transform = 'translateY(0px)';
    }
  });

  el.btnPlayAllPlaylist.addEventListener('click', () => {
    if (currentPlaylistTracks && currentPlaylistTracks.length > 0) {
      setQueue(currentPlaylistTracks, 0, el.plDetailTitle.textContent || '精选歌单');
      playTrack(currentPlaylistTracks[0]);
      toast(`开始播放歌单 (${currentPlaylistTracks.length}首)`);
    } else {
      toast('歌单列表为空');
    }
  });

  // Comments Modal
  async  function openCommentsModal() {
    if (!state.currentTrack) {
      toast('当前未播放歌曲');
      return;
    }
    el.commentsOverlay.style.transform = '';
    el.commentsOverlay.style.transition = '';
    el.commentsOverlay.classList.remove('translate-y-full');
    el.commentsSongTitle.textContent = state.currentTrack.title;
    el.commentsList.innerHTML = '<div class="flex flex-col items-center justify-center py-16 gap-3 text-primary"><div class="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin"></div><span class="text-[12px] text-outline">正在获取歌曲精彩评论...</span></div>';

    loadComments();
  }

  function closeCommentsModal() {
    el.commentsOverlay.classList.add('translate-y-full');
    setTimeout(() => {
      el.commentsOverlay.style.transform = '';
      el.commentsOverlay.style.transition = '';
    }, 350);
  }

  async function loadComments() {
    try {
      let comments = [];
      const title = state.currentTrack?.title || '';
      const singer = state.currentTrack?.metadata?.artists?.[0] || state.currentTrack?.subtitle || '';
      const query = title + (singer ? ' ' + singer : '');

      // 1. First priority: High-quality NetEase Cloud Music comments (云村热评)
      try {
        let wyId = null;
        if (state.currentTrack?.ref?.providerId === 'wy') {
          wyId = state.currentTrack.ref.id;
        } else {
          const sWy = await window.MusicAPI.search(query || title, 'wy', 1, 3);
          wyId = sWy?.items?.[0]?.ref?.id;
        }

        if (wyId && window.nativeHttpFetch) {
          const resp = await window.nativeHttpFetch(`https://music.163.com/api/v1/resource/comments/R_SO_4_${wyId}?offset=0&limit=30`, {
            method: 'GET',
            headers: { 'Referer': 'https://music.163.com/' }
          });
          const rawList = [...(resp.body?.hotComments || []), ...(resp.body?.comments || [])];
          if (rawList.length > 0) {
            comments = rawList.map(c => ({
              userName: c.user?.nickname || '云村乐迷',
              avatar: c.user?.avatarUrl || '',
              timeStr: c.timeStr || (c.time ? new Date(c.time).toLocaleDateString() : ''),
              likedCount: c.likedCount || 0,
              text: c.content || ''
            })).filter(c => c.text);
          }
        }
      } catch (eWy) {
        console.warn('NetEase comments fetch failed:', eWy);
      }

      // 2. Second priority: Fallback to direct provider getComments API
      if (comments.length === 0 && window.MusicAPI?.getComments) {
        try {
          const res = await window.MusicAPI.getComments(state.currentTrack);
          comments = res.comments || res.list || [];
        } catch (e1) {
          console.warn('Direct comment fetch failed:', e1);
        }
      }

      // 3. Third priority: Kuwo / Kugou fallback
      if (comments.length === 0 && window.MusicAPI?.search) {
        try {
          const fbKw = await window.MusicAPI.search(query, 'kw', 1, 3);
          if (fbKw?.items?.length > 0) {
            const fbRes = await window.MusicAPI.getComments(fbKw.items[0]);
            comments = fbRes.comments || fbRes.list || [];
          }
        } catch (eKw) {
          console.warn('Fallback Kuwo comments failed:', eKw);
        }
      }

      el.commentsList.innerHTML = '';
      if (comments.length === 0) {
        el.commentsList.innerHTML = '<div class="text-center py-16 text-[13px] text-outline">暂无评论或该音源暂未收录评论</div>';
        return;
      }
      comments.forEach(c => {
        const div = document.createElement('div');
        div.className = 'jelly-glass rounded-2xl p-3.5 flex flex-col gap-2 shadow-sm';
        const avatar = c.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80';
        const name = c.userName || '乐迷';
        const time = c.timeStr || '';
        const likes = c.likedCount ? `${c.likedCount}` : '0';
        div.innerHTML = `
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <img src="${avatar}" class="w-8 h-8 rounded-full object-cover" onerror="this.src=\'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80\'" />
              <div>
                <span class="text-[13px] font-bold text-on-surface block leading-tight">${escapeHtml(name)}</span>
                <span class="text-[10px] text-outline">${escapeHtml(time)}</span>
              </div>
            </div>
            <div class="flex items-center gap-1 text-[11px] text-outline font-medium">
              <span class="material-symbols-outlined text-[14px]">thumb_up</span>
              <span>${likes}</span>
            </div>
          </div>
          <p class="text-[13px] text-on-surface leading-relaxed pl-10">${escapeHtml(c.text)}</p>
        `;
        el.commentsList.appendChild(div);
      });
    } catch (err) {
      el.commentsList.innerHTML = `<div class="text-center py-16 text-[13px] text-red-500">获取评论失败: ${err.message || '网络超时'}</div>`;
    }
  }

  el.btnComments.addEventListener('click', openCommentsModal);
  el.btnCloseComments.addEventListener('click', closeCommentsModal);

  // Swipe Down to Dismiss Gesture on Comments Overlay
  let cTouchStartY = 0;
  let cTouchStartX = 0;
  let cIsSwiping = false;

  el.commentsOverlay.addEventListener('touchstart', (e) => {
    if (el.commentsOverlay.classList.contains('translate-y-full')) return;
    if (el.commentsList && el.commentsList.scrollTop > 5) return;
    cTouchStartY = e.touches[0].clientY;
    cTouchStartX = e.touches[0].clientX;
    cIsSwiping = false;
  }, { passive: true });

  el.commentsOverlay.addEventListener('touchmove', (e) => {
    if (el.commentsOverlay.classList.contains('translate-y-full')) return;
    if (el.commentsList && el.commentsList.scrollTop > 5) return;
    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - cTouchStartY;
    const deltaX = currentX - cTouchStartX;

    if (deltaY > 15 && deltaY > Math.abs(deltaX) * 1.5) {
      cIsSwiping = true;
      el.commentsOverlay.style.transition = 'none';
      el.commentsOverlay.style.transform = `translateY(${Math.max(0, deltaY)}px)`;
    }
  }, { passive: true });

  el.commentsOverlay.addEventListener('touchend', (e) => {
    if (!cIsSwiping) return;
    cIsSwiping = false;
    const currentY = e.changedTouches[0].clientY;
    const deltaY = currentY - cTouchStartY;

    el.commentsOverlay.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)';
    if (deltaY > 100) {
      closeCommentsModal();
    } else {
      el.commentsOverlay.style.transform = 'translateY(0px)';
    }
  }, { passive: true });

  // Queue Modal
  function updateQueuePlayModeUI() {
    if (!el.queuePlayModeIcon || !el.queuePlayModeText) return;
    const mode = state.playMode || 'sequence';
    if (mode === 'sequence') {
      el.queuePlayModeIcon.textContent = 'repeat';
      el.queuePlayModeText.textContent = '列表循环';
    } else if (mode === 'loop') {
      el.queuePlayModeIcon.textContent = 'repeat_one';
      el.queuePlayModeText.textContent = '单曲循环';
    } else if (mode === 'shuffle') {
      el.queuePlayModeIcon.textContent = 'shuffle';
      el.queuePlayModeText.textContent = '随机播放';
    }
  }

  function openQueueModal() {
    el.queueOverlay.style.transform = '';
    el.queueOverlay.style.transition = '';
    el.queueOverlay.classList.remove('translate-y-full');
    renderQueueList(true);
  }

  function renderQueueList(isOpening = false) {
    if (!el.queueTotalCount || !el.queueList) return;
    const count = (state.queue || []).length;
    el.queueTotalCount.textContent = `待播清单 · ${count}`;
    if (el.queueSourceTag) {
      el.queueSourceTag.textContent = `来源: ${state.queueTitle || '当前播放列表'}`;
    }
    updateQueuePlayModeUI();

    el.queueList.innerHTML = '';
    if (count === 0) {
      el.queueList.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 gap-2 text-outline">
          <span class="material-symbols-outlined text-[36px] opacity-40">queue_music</span>
          <span class="text-[13px] font-medium">播放队列为空</span>
          <span class="text-[11px] opacity-70">点击歌单「播放全部」或搜索点播添加歌曲</span>
        </div>
      `;
      return;
    }

    const fragment = document.createDocumentFragment();
    state.queue.forEach((track, idx) => {
      const isCurrent = idx === state.queueIndex;
      const div = document.createElement('div');
      div.className = `queue-item ${isCurrent ? 'queue-item-active' : ''}`;
      div.dataset.index = idx;
      const artist = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
      div.innerHTML = `
        <button class="queue-track-main" aria-label="播放 ${escapeHtml(track.title)}" ${isCurrent ? 'aria-current="true"' : ''}>
          <img class="queue-cover" src="${escapeHtml(resolveTrackArtwork(track))}" alt="" onerror="this.onerror=null;this.src='${createFallbackCover(track.title, artist)}'" />
          <span class="queue-copy"><strong>${escapeHtml(track.title)}</strong><small>${escapeHtml(artist)}</small></span>
          ${isCurrent ? '<span class="material-symbols-outlined queue-current" aria-label="当前曲目">graphic_eq</span>' : ''}
        </button>
        <button class="btn-remove-track" aria-label="从队列移除 ${escapeHtml(track.title)}" title="从列表移除"><span class="material-symbols-outlined">close</span></button>
      `;

      div.addEventListener('click', (e) => {
        if (e.target.closest('.btn-remove-track')) {
          e.stopPropagation();
          const wasCurrent = (idx === state.queueIndex);
          state.queue.splice(idx, 1);
          if (wasCurrent) {
            if (state.queue.length > 0) {
              state.queueIndex = Math.min(idx, state.queue.length - 1);
              playTrack(state.queue[state.queueIndex]);
            } else {
              state.queueIndex = -1;
              resetQueuePlaybackHistory();
              saveQueueToStorage();
              renderQueueList();
              toast('播放队列已清空');
            }
          } else {
            if (state.queueIndex > idx) state.queueIndex--;
            saveQueueToStorage();
            renderQueueList();
          }
          return;
        }

        // Switch to this song immediately
        state.queueIndex = idx;
        playTrack(track);
      });

      fragment.appendChild(div);
    });

    el.queueList.appendChild(fragment);

    // Auto-scroll active item into visible center without jittering modal transition
    const scrollDelay = isOpening ? 320 : 0;
    setTimeout(() => {
      const activeEl = el.queueList.querySelector('.queue-item-active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: isOpening ? 'auto' : 'smooth', block: 'center' });
      }
    }, scrollDelay);
  }

  el.btnPlaylistQueue.addEventListener('click', openQueueModal);
  el.btnCloseQueue.addEventListener('click', () => {
    el.queueOverlay.classList.add('translate-y-full');
  });
  el.btnClearQueue.addEventListener('click', () => {
    state.queue = [];
    state.queueIndex = -1;
    resetQueuePlaybackHistory();
    saveQueueToStorage();
    renderQueueList();
    toast('播放队列已清空');
  });

  if (el.btnQueuePlayMode) {
    el.btnQueuePlayMode.addEventListener('click', cyclePlayMode);
  }

  // Swipe Down to Dismiss Gesture on Queue Overlay
  let qTouchStartY = 0;
  let qTouchStartX = 0;
  let qIsSwiping = false;

  el.queueOverlay.addEventListener('touchstart', (e) => {
    if (el.queueOverlay.classList.contains('translate-y-full')) return;
    if (el.queueList && el.queueList.scrollTop > 5) return;
    qTouchStartY = e.touches[0].clientY;
    qTouchStartX = e.touches[0].clientX;
    qIsSwiping = false;
  }, { passive: true });

  el.queueOverlay.addEventListener('touchmove', (e) => {
    if (el.queueOverlay.classList.contains('translate-y-full')) return;
    if (el.queueList && el.queueList.scrollTop > 5) return;
    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - qTouchStartY;
    const deltaX = currentX - qTouchStartX;

    if (deltaY > 15 && deltaY > Math.abs(deltaX) * 1.5) {
      qIsSwiping = true;
      el.queueOverlay.style.transition = 'none';
      el.queueOverlay.style.transform = `translateY(${Math.max(0, deltaY)}px)`;
    }
  }, { passive: true });

  el.queueOverlay.addEventListener('touchend', (e) => {
    if (!qIsSwiping) return;
    qIsSwiping = false;
    const currentY = e.changedTouches[0].clientY;
    const deltaY = currentY - qTouchStartY;

    el.queueOverlay.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)';
    if (deltaY > 100) {
      el.queueOverlay.classList.add('translate-y-full');
      el.queueOverlay.style.transform = '';
    } else {
      el.queueOverlay.style.transform = 'translateY(0px)';
    }
  }, { passive: true });

  // Back Button Press Hierarchical Dismissal
  window.handleBackPress = function() {
    if (document.getElementById('pluginRemoveDialog')?.open) {
      closePluginRemoveDialog();
      return true;
    }
    if (el.qualityModalOverlay?.classList.contains('active')) {
      closeQualityPickerModal();
      return true;
    }
    if (document.getElementById('playModeDialog')?.open) {
      closeModeDialog();
      return true;
    }
    if (el.appUpdateOverlay && !el.appUpdateOverlay.classList.contains('pointer-events-none')) {
      closeAppUpdateDialog();
      return true;
    }
    if (el.pluginNoticeOverlay && !el.pluginNoticeOverlay.classList.contains('pointer-events-none')) {
      closePluginNoticeDialog();
      return true;
    }
    if (el.pluginModalOverlay && !el.pluginModalOverlay.classList.contains('translate-y-full')) {
      closePluginModal();
      return true;
    }
    if (el.importPlaylistOverlay && !el.importPlaylistOverlay.classList.contains('translate-y-full')) {
      closeImportPlaylistModal();
      return true;
    }
    if (!el.commentsOverlay.classList.contains('translate-y-full')) {
      closeCommentsModal();
      return true;
    }
    if (!el.queueOverlay.classList.contains('translate-y-full')) {
      el.queueOverlay.classList.add('translate-y-full');
      return true;
    }
    if (!el.playlistDetailOverlay.classList.contains('translate-y-full')) {
      closePlaylistDetail();
      return true;
    }
    if (!el.fullPlayerOverlay.classList.contains('translate-y-full')) {
      if (state.playerMode === 'lyrics') {
        setPlayerMode('vinyl');
        return true;
      }
      el.fullPlayerOverlay.classList.add('translate-y-full');
      return true;
    }
    if (el.searchAssistPanel && !el.searchAssistPanel.classList.contains('hidden')) {
      closeSearchAssist();
      el.searchInput?.blur();
      return true;
    }
    return false;
  };

  // Progress Bar Scrubbing & Dragging
  let isSeekingProgress = false;
  let seekRatio = 0;

  function updateProgressUI(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    const percent = clamped * 100;
    el.progressBar.style.width = percent + '%';
    el.progressThumb.style.left = percent + '%';
    if (state.duration > 0) {
      el.currentTime.textContent = formatTime(clamped * state.duration);
    }
    if (el.miniProgressBar) {
      el.miniProgressBar.style.width = percent + '%';
    }
  }

  function handleProgressMove(clientX) {
    if (!el.progressContainer) return;
    const rect = el.progressContainer.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    updateProgressUI(seekRatio);
  }

  function commitSeek() {
    if (!isSeekingProgress) return;
    isSeekingProgress = false;
    if (el.progressThumb) el.progressThumb.classList.remove('scale-125');
    if (!state.duration) {
      state.isSeeking = false;
      return;
    }
    const seekMs = Math.floor(seekRatio * state.duration * 1000);
    state.currentTime = seekMs / 1000;
    if (window.AndroidBridge && window.AndroidBridge.seekTo) {
      window.AndroidBridge.seekTo(seekMs);
    }
    syncLyrics(state.currentTime);
    setTimeout(() => {
      state.isSeeking = false;
    }, 250);
  }

  el.progressContainer.addEventListener('touchstart', (e) => {
    if (!state.duration) return;
    isSeekingProgress = true;
    state.isSeeking = true;
    e.stopPropagation();
    handleProgressMove(e.touches[0].clientX);
    if (el.progressThumb) el.progressThumb.classList.add('scale-125');
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (!isSeekingProgress) return;
    if (e.cancelable) e.preventDefault();
    handleProgressMove(e.touches[0].clientX);
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    if (!isSeekingProgress) return;
    commitSeek();
  }, { passive: true });

  window.addEventListener('touchcancel', (e) => {
    if (!isSeekingProgress) return;
    isSeekingProgress = false;
    state.isSeeking = false;
    if (el.progressThumb) el.progressThumb.classList.remove('scale-125');
  }, { passive: true });

  // Click & Mouse Scrubbing fallback
  el.progressContainer.addEventListener('mousedown', (e) => {
    if (!state.duration) return;
    isSeekingProgress = true;
    state.isSeeking = true;
    handleProgressMove(e.clientX);
    if (el.progressThumb) el.progressThumb.classList.add('scale-125');

    const onMouseMove = (ev) => {
      if (isSeekingProgress) handleProgressMove(ev.clientX);
    };
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      commitSeek();
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  });

  el.progressContainer.addEventListener('click', (e) => {
    if (isSeekingProgress) return;
    if (!state.duration) return;
    handleProgressMove(e.clientX);
    commitSeek();
  });

  // Favorites Management
  function normalizeTitle(t) {
    return (t || '').toLowerCase().replace(/\s*[\(\[（【].*?[\)\]）】]/g, '').trim();
  }

  // Strict check: Is track already in user's favorites?
  function isFavoritedTrack(track) {
    if (!track) return false;
    if (!state.favorites || state.favorites.length === 0) return false;

    // 1. Direct ID match
    const tid = track.ref?.id || track.id;
    if (tid && state.favorites.some(f => (f.ref?.id || f.id) === tid)) {
      return true;
    }

    const tTitle = normalizeTitle(track.title);
    const tArtist = (track.metadata?.artists?.[0] || track.subtitle || '').trim().toLowerCase();

    // 2. Exact or fuzzy title + artist match
    return state.favorites.some(f => {
      const fTitle = normalizeTitle(f.title);
      const fArtist = (f.metadata?.artists?.[0] || f.subtitle || '').trim().toLowerCase();
      if (!tTitle || !fTitle) return false;

      // Exact title match and artist overlap
      if (tTitle === fTitle) {
        if (!tArtist || !fArtist) return true;
        if (tArtist === fArtist || tArtist.includes(fArtist) || fArtist.includes(tArtist)) {
          return true;
        }
      }

      // Title starts with or contains the other and artist matches (e.g. "晴天 (Live)" vs "晴天")
      if ((tTitle.startsWith(fTitle) || fTitle.startsWith(tTitle)) && tArtist && fArtist) {
        if (tArtist === fArtist || tArtist.includes(fArtist) || fArtist.includes(tArtist)) {
          return true;
        }
      }

      return false;
    });
  }

  function isCurrentFav() {
    if (!state.currentTrack) return false;
    return isFavoritedTrack(state.currentTrack);
  }

  function updateFavHeart() {
    const isFav = isCurrentFav();
    if (el.favHeartIcon) {
      el.favHeartIcon.textContent = isFav ? 'favorite' : 'favorite_border';
      el.favHeartIcon.classList.toggle('text-red-500', isFav);
      el.favHeartIcon.classList.toggle('text-on-surface-variant', !isFav);
    }
    if (el.favHeartText) {
      el.favHeartText.textContent = isFav ? '已收藏' : '收藏';
      el.favHeartText.classList.toggle('text-red-500', isFav);
      el.favHeartText.classList.toggle('text-on-surface-variant', !isFav);
    }
    if (el.btnFavCurrent) {
      el.btnFavCurrent.classList.toggle('bg-red-500/10', isFav);
    }
  }

  function toggleFavoriteTrack(track, forceState) {
    if (!track) return;
    const isFavNow = isFavoritedTrack(track);

    let targetFav;
    if (typeof forceState === 'boolean') {
      if (forceState === isFavNow) {
        updateFavHeart();
        return;
      }
      targetFav = forceState;
    } else {
      targetFav = !isFavNow;
    }

    if (targetFav) {
      if (!isFavoritedTrack(track)) {
        state.favorites.unshift(track);
      }
      toast('已添加到我喜欢的音乐');
      if (state.dailyRecTracks) {
        state.dailyRecTracks = state.dailyRecTracks.filter(t => !isFavoritedTrack(t));
      }
      generateDailyRecommendations(true);
    } else {
      const trackId = track.ref?.id || track.id;
      const tTitle = normalizeTitle(track.title);
      const tArtist = (track.metadata?.artists?.[0] || track.subtitle || '').trim().toLowerCase();
      state.favorites = state.favorites.filter(f => {
        if (trackId && (f.ref?.id || f.id) === trackId) return false;
        if (tTitle && tArtist) {
          const fTitle = normalizeTitle(f.title);
          const fArtist = (f.metadata?.artists?.[0] || f.subtitle || '').trim().toLowerCase();
          if (fTitle === tTitle && (tArtist === fArtist || tArtist.includes(fArtist) || fArtist.includes(tArtist))) return false;
        }
        return true;
      });
      toast('已取消收藏');
      generateDailyRecommendations(true);
    }

    try {
      localStorage.setItem('jelly_favs', JSON.stringify(state.favorites));
    } catch (e) {}
    updateFavHeart();
    renderLibrary();
    renderDailyRecCard();

    // Bidirectionally notify Android native service (Vivo Atomic Island & Notification) if this is current track
    if (state.currentTrack) {
      const curId = state.currentTrack.ref?.id || state.currentTrack.id;
      const curTitle = normalizeTitle(state.currentTrack.title);
      const targetId = track.ref?.id || track.id;
      const targetTitle = normalizeTitle(track.title);
      const isCur = (targetId && curId && targetId === curId) || (targetTitle && curTitle && targetTitle === curTitle);
      if (isCur && window.AndroidBridge && typeof window.AndroidBridge.updateFavoriteState === 'function') {
        window.AndroidBridge.updateFavoriteState(targetFav);
      }
    }
  }

  function toggleFavoriteCurrentTrack(forceState) {
    if (!state.currentTrack) return;
    toggleFavoriteTrack(state.currentTrack, forceState);
  }

  window.toggleFavoriteCurrentTrack = toggleFavoriteCurrentTrack;
  window.toggleFavoriteTrack = toggleFavoriteTrack;

  el.btnFavCurrent.addEventListener('click', () => toggleFavoriteCurrentTrack());

  function addToHistory(track) {
    const idx = state.history.findIndex(t => (t.ref?.id || t.id) === (track.ref?.id || track.id));
    if (idx >= 0) state.history.splice(idx, 1);
    state.history.unshift(track);
    if (state.history.length > 100) state.history.pop();
    try {
      localStorage.setItem('jelly_history', JSON.stringify(state.history));
    } catch (e) {}
    renderLibrary();
  }

  // Render Library (Playlists Cards, Favorite Songs with unfavorite button, Recent History)
  function renderLibrary() {
    const uniquePlaylists = [];
    state.favoritePlaylists.forEach(pl => {
      const index = uniquePlaylists.findIndex(saved => samePlaylist(saved, pl));
      if (index < 0) uniquePlaylists.push(pl);
      else if (pl.locallyEdited || (!uniquePlaylists[index].locallyEdited && (pl.tracks?.length || 0) > (uniquePlaylists[index].tracks?.length || 0))) uniquePlaylists[index] = pl;
    });
    if (uniquePlaylists.length !== state.favoritePlaylists.length) {
      try {
        if (!localStorage.getItem('jelly_fav_playlists_before_dedup')) {
          localStorage.setItem('jelly_fav_playlists_before_dedup', JSON.stringify(state.favoritePlaylists));
        }
        localStorage.setItem('jelly_fav_playlists', JSON.stringify(uniquePlaylists));
        state.favoritePlaylists = uniquePlaylists;
      } catch (err) { console.warn('歌单去重未能保存，保留原有记录', err); }
    }
    if (el.favSongCount) {
      el.favSongCount.textContent = `${state.favorites.length} 首收藏歌曲`;
    }
    if (el.historyCount) {
      el.historyCount.textContent = `历史播放: ${state.history.length}`;
    }
    if (el.favPlaylistSummary) {
      el.favPlaylistSummary.textContent = `收藏歌单: ${state.favoritePlaylists.length}`;
    }

    const isFavPlaylistsTab = el.tabFavPlaylists && el.tabFavPlaylists.classList.contains('text-primary');
    const isFavSongsTab = el.tabFavs && el.tabFavs.classList.contains('text-primary');

    if (isFavPlaylistsTab) {
      if (el.libraryPlaylistsList) el.libraryPlaylistsList.classList.remove('hidden');
      if (el.librarySongList) el.librarySongList.classList.add('hidden');
      renderLibraryPlaylists();
    } else {
      if (el.libraryPlaylistsList) el.libraryPlaylistsList.classList.add('hidden');
      if (el.librarySongList) el.librarySongList.classList.remove('hidden');

      const list = isFavSongsTab ? state.favorites : state.history;
      el.librarySongList.innerHTML = '';

      if (list.length === 0) {
        el.librarySongList.innerHTML = `<div class="text-center py-12 text-[13px] text-outline">${isFavSongsTab ? '暂无收藏歌曲<br><span class="text-[11px] text-outline/80 mt-1 block">在播放页或列表点击爱心即可收藏</span>' : '暂无播放记录，去搜索听听看吧'}</div>`;
        return;
      }

      const fragment = document.createDocumentFragment();
      list.forEach((track, idx) => {
        const itemEl = createTrackItem(track, () => {
          setQueue(list, idx, isFavSongsTab ? '我喜欢的音乐' : '历史播放记录');
          playTrack(track);
        }, { showFavBtn: isFavSongsTab });
        fragment.appendChild(itemEl);
      });
      el.librarySongList.appendChild(fragment);
    }
  }

  function renderLibraryPlaylists() {
    if (!el.libraryPlaylistsList) return;
    el.libraryPlaylistsList.innerHTML = '';

    if (!state.favoritePlaylists || state.favoritePlaylists.length === 0) {
      el.libraryPlaylistsList.innerHTML = '<div class="col-span-2 text-center py-12 text-[13px] text-outline">暂无收藏的歌单<br><span class="text-[11px] text-outline/80 mt-1 block">打开任意歌单，点击顶部“收藏”即可保存到此处</span></div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    state.favoritePlaylists.forEach(pl => {
      const card = createPlaylistCard(pl, () => {
        openPlaylistDetail(pl.ref, {
          title: pl.title,
          author: pl.subtitle || pl.playlist?.author || pl.author || '精选推荐',
          artworkUrl: playlistArtwork(pl),
          trackCount: pl.playlist?.trackCount,
          tracks: pl.tracks,
          importStatus: pl.importStatus
        });
      }, { isLibraryCard: true });
      fragment.appendChild(card);
    });
    el.libraryPlaylistsList.appendChild(fragment);
  }

  function setLibraryTab(tabName) {
    const syncTab = (btn, active) => {
      if (!btn) return;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.className = active ? 'library-tab-btn text-primary active-squish' : 'library-tab-btn active-squish';
    };
    syncTab(el.tabFavPlaylists, tabName === 'playlists');
    syncTab(el.tabFavs, tabName === 'songs');
    syncTab(el.tabHistory, tabName === 'history');
    try {
      localStorage.setItem('jelly_library_subtab', tabName);
    } catch (e) {}
    renderLibrary();
  }

  if (el.tabFavPlaylists) el.tabFavPlaylists.addEventListener('click', () => setLibraryTab('playlists'));
  if (el.tabFavs) el.tabFavs.addEventListener('click', () => setLibraryTab('songs'));
  if (el.tabHistory) el.tabHistory.addEventListener('click', () => setLibraryTab('history'));

  el.btnPlayAllFav.addEventListener('click', () => {
    const isFavPlaylistsTab = el.tabFavPlaylists && el.tabFavPlaylists.classList.contains('text-primary');
    if (isFavPlaylistsTab) {
      if (state.favoritePlaylists.length > 0) {
        const first = state.favoritePlaylists[0];
        openPlaylistDetail(first.ref, first);
      } else {
        toast('暂无收藏的歌单');
      }
    } else {
      if (state.favorites.length > 0) {
        setQueue(state.favorites, 0, '我喜欢的音乐');
        playTrack(state.favorites[0]);
      } else {
        toast('收藏列表中暂无歌曲');
      }
    }
  });

  let lyricRequestId = 0;
  let loadedLyricIdentity = '';
  let lyricsLoadState = 'idle'; // 'idle' | 'loading' | 'loaded' | 'empty' | 'error'
  let isPluginRestoring = false;
  const lyricEntityDecoder = document.createElement('textarea');

  function getLyricTrackIdentity(track) {
    if (!track) return '';
    return `${track.ref?.providerId || ''}::${track.ref?.id || track.title || ''}`;
  }

  function decodeLyricEntities(text) {
    if (!text.includes('&')) return text;
    lyricEntityDecoder.innerHTML = text;
    return lyricEntityDecoder.value;
  }

  function cleanLyricText(text) {
    if (typeof text !== 'string') return '';
    return decodeLyricEntities(text)
      .replace(/<(?:\d{1,3}:\d{2}(?:[.:]\d{1,3})?|\d+(?:,\s*\d+){1,2})>/g, '')
      .replace(/<(?:tt:)?br(?:\s+[^<>]*?)?\s*\/?>/gi, ' ')
      .replace(/<\/?(?:tt:)?(?:b|big|color|del|div|em|font|i|ins|mark|p|rp|rt|ruby|s|small|span|strike|strong|sub|sup|u)(?:[\s=][^<>]*?)?\s*\/?>/gi, '')
      .trim();
  }

  async function fetchTrackLyricsLines(track, isStillCurrent) {
    let lyrics = parseLyrics(await window.MusicAPI.getLyrics(track.ref));
    if (!isStillCurrent()) return null;

    if (!lyrics.some(line => line.text)) {
      try {
        const fallbackSource = track.ref?.providerId === 'kw' ? 'wy' : 'kw';
        const artist = track.metadata?.artists?.[0] || track.subtitle || '';
        const query = [track.title, artist].filter(Boolean).join(' ');
        const searchRes = await window.MusicAPI.search(query, fallbackSource, 1, 1);
        if (!isStillCurrent()) return null;
        const match = searchRes?.items?.[0];
        const matchArtist = match?.metadata?.artists?.[0] || match?.subtitle || '';
        if (match?.ref && normalizeTitle(match.title) === normalizeTitle(track.title) &&
            (!artist || normalizeTitle(matchArtist) === normalizeTitle(artist))) {
          const fallback = parseLyrics(await window.MusicAPI.getLyrics(match.ref));
          if (fallback.some(line => line.text)) lyrics = fallback;
        }
      } catch (fbErr) {
        console.warn('[APP] Fallback lyrics fetch error:', fbErr);
      }
    }

    if (!isStillCurrent()) return null;
    return lyrics;
  }

  async function loadLyrics(track, lyricTrackKey, options = {}) {
    const trackIdentity = getLyricTrackIdentity(track);
    const currentReqId = ++lyricRequestId;
    loadedLyricIdentity = trackIdentity;
    if (!options.preserveVisible) {
      lyricsLoadState = 'loading';
      renderLyricsStatus('正在加载同步歌词…');
      state.lyrics = [];
      state.currentLyricIndex = -1;
    }
    isManualUserScrollingLyrics = false;
    lyricsTouchActive = false;
    state.isUserScrollingLyrics = false;
    clearTimeout(lyricsScrollTimeout);
    hideLyricsTimelineGuide();

    const isStillCurrent = () =>
      currentReqId === lyricRequestId &&
      (options.requestId ? playRequestId === options.requestId : lyricTrackKey === state.lyricTrackKey);

    try {
      const lyrics = await fetchTrackLyricsLines(track, isStillCurrent);
      if (!lyrics || !isStillCurrent()) return;

      state.lyrics = lyrics;
      lyricsLoadState = lyrics.some(line => line.text) || lyrics.length > 0 ? 'loaded' : 'empty';
      // Hand the full timeline to the service once. It follows the player's clock
      // even when Android suspends WebView timers in the background.
      const allowNativeSync = typeof options.canSyncNative === 'function'
        ? options.canSyncNative()
        : (lyricTrackKey && lyricTrackKey === state.lyricTrackKey);
      if (allowNativeSync) {
        if (window.AndroidBridge?.setLyricTimeline) {
          window.AndroidBridge.setLyricTimeline(lyricTrackKey, JSON.stringify(state.lyrics));
        }
      } else if (typeof options.onDeferredSync === 'function') {
        options.onDeferredSync();
      }
      renderLyrics();
      if (state.lyrics.length > 0 && (state.playerMode === 'lyrics' || isLandscapeMode())) {
        syncLyrics(state.currentTime, true);
      }
    } catch (e) {
      if (!isStillCurrent()) return;
      lyricsLoadState = 'error';
      if (!options.preserveVisible) {
        renderLyricsStatus('歌词加载失败，点击重试', true);
      }
    }
  }

  async function ensureCurrentTrackLyrics(force = false) {
    const track = state.currentTrack;
    if (!track) {
      loadedLyricIdentity = '';
      lyricsLoadState = 'idle';
      state.lyrics = [];
      state.currentLyricIndex = -1;
      renderLyricsStatus('暂无播放歌曲');
      return;
    }

    const identity = getLyricTrackIdentity(track);
    const sameTrack = !!identity && identity === loadedLyricIdentity;

    if (!force && sameTrack && state.lyrics.length > 0) {
      if (!el.lyricsScrollContainer?.querySelector('.lyric-line')) {
        renderLyrics();
      }
      if (state.playerMode === 'lyrics' || isLandscapeMode()) {
        syncLyrics(state.currentTime, true);
      }
      return;
    }
    if (!force && sameTrack && (lyricsLoadState === 'loading' || lyricsLoadState === 'loaded' || lyricsLoadState === 'empty')) {
      if (lyricsLoadState === 'empty' && !el.lyricsScrollContainer?.querySelector('.lyric-status-text')) {
        renderLyricsStatus('纯音乐或暂无歌词');
      }
      return;
    }

    if (!window.MusicAPI || !window.MusicAPI.initialized) {
      loadedLyricIdentity = identity;
      lyricsLoadState = 'idle';
      if (isPluginRestoring) {
        renderLyricsStatus('正在加载同步歌词…');
      } else {
        renderLyricsStatus('暂无可用音源，请先导入音源');
      }
      return;
    }

    const activePlayKey = state.lyricTrackKey || null;
    const reqAtStart = playRequestId;
    const currentReqId = ++lyricRequestId;
    loadedLyricIdentity = identity;
    lyricsLoadState = 'loading';
    state.lyrics = [];
    state.currentLyricIndex = -1;
    renderLyricsStatus('正在加载同步歌词…');
    hideLyricsTimelineGuide();

    const isStillCurrent = () =>
      currentReqId === lyricRequestId &&
      getLyricTrackIdentity(state.currentTrack) === identity &&
      (activePlayKey ? state.lyricTrackKey === activePlayKey : playRequestId === reqAtStart);

    try {
      const lyrics = await fetchTrackLyricsLines(track, isStillCurrent);
      if (!lyrics || !isStillCurrent()) return;
      state.lyrics = lyrics;
      lyricsLoadState = lyrics.some(line => line.text) || lyrics.length > 0 ? 'loaded' : 'empty';
      if (activePlayKey && window.AndroidBridge?.setLyricTimeline) {
        window.AndroidBridge.setLyricTimeline(activePlayKey, JSON.stringify(state.lyrics));
      }
      renderLyrics();
      if (state.lyrics.length > 0 && (state.playerMode === 'lyrics' || isLandscapeMode())) {
        syncLyrics(state.currentTime, true);
      }
    } catch (e) {
      if (!isStillCurrent()) return;
      lyricsLoadState = 'error';
      renderLyricsStatus('歌词加载失败，点击重试', true);
    }
  }

  // Parse TTML, QRC, or LRC
  function parseLyrics(res) {
    if (!res) return [];

    let structuredLines = [];
    if (Array.isArray(res.lines)) {
      structuredLines = res.lines.map(line => {
        const text = line.text || (line.words ? line.words.map(w => w.text || w.word || '').join('') : '') || '';
        return {
          time: (line.startTimeMs || 0) / 1000,
          endTime: (line.endTimeMs || 0) / 1000,
          text: cleanLyricText(text)
        };
      }).filter(l => Number.isFinite(l.time) && l.time >= 0).sort((a, b) => a.time - b.time);
      if (structuredLines.some(line => line.text)) return structuredLines;
    }

    // Extract text from plainText, lyric, or lrc
    let text = '';
    if (res.plainText) {
      if (typeof res.plainText === 'string') {
        if (/^[\d,\s]+$/.test(res.plainText.trim())) {
          try {
            const bytes = res.plainText.trim().split(',').map(Number);
            text = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
          } catch (e) {
            text = res.plainText;
          }
        } else {
          text = res.plainText;
        }
      }
    } else {
      text = res.lyric || res.lrc || '';
    }

    if (typeof text !== 'string' || !text) return structuredLines;

    // Base64 decode if base64 string
    if (typeof text === 'string' && /^[A-Za-z0-9+/=]{50,}$/.test(text.trim())) {
      try {
        text = decodeURIComponent(escape(atob(text.trim())));
      } catch (e) {}
    }

    // XML QrcContent wrapped
    const qrcContentMatch = text.match(/LyricContent="([\s\S]*?)"/);
    if (qrcContentMatch) {
      text = decodeLyricEntities(qrcContentMatch[1]).replace(/\\n/g, '\n');
    }

    const lyrics = [];
    const lines = text.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // 1. QRC format: [startTimeMs, durationMs]words...
      const qrcMatch = trimmed.match(/^\[(\d+),\s*(\d+)\](.*)/);
      if (qrcMatch) {
        const time = parseInt(qrcMatch[1]) / 1000;
        const cleanText = cleanLyricText(qrcMatch[3].replace(/\(\d+,\s*\d+\)/g, ''));
        lyrics.push({ time, endTime: time + parseInt(qrcMatch[2]) / 1000, text: cleanText });
        continue;
      }

      // 2. Standard & Multi-timestamp LRC format: [mm:ss.xx][mm:ss.xx]words...
      const timestampMatches = [...trimmed.matchAll(/\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (timestampMatches.length > 0) {
        const cleanText = cleanLyricText(trimmed.replace(/\[\d{2}:\d{2}(?:\.\d{1,3})?\]/g, ''));
        for (const m of timestampMatches) {
          const min = parseInt(m[1]);
          const sec = parseInt(m[2]);
          const ms = m[3] ? parseInt(m[3].padEnd(3, '0')) : 0;
          const time = min * 60 + sec + ms / 1000;
          lyrics.push({ time, text: cleanText });
        }
      }
    }

    return lyrics.length ? lyrics.sort((a, b) => a.time - b.time) : structuredLines;
  }

  // Render Lyrics Lines & Timeline Guide Handling
  let lyricsScrollTimeout = null;
  let currentTimelineSeekTime = 0;
  let isManualUserScrollingLyrics = false;
  let lyricsTouchActive = false;
  let programmaticScrollLock = false;

  function seekToLyric(timeSec) {
    if (window.AndroidBridge && typeof window.AndroidBridge.seekTo === 'function') {
      window.AndroidBridge.seekTo(Math.floor(timeSec * 1000));
    }
    isManualUserScrollingLyrics = false;
    lyricsTouchActive = false;
    state.isUserScrollingLyrics = false;
    state.currentTime = timeSec;
    syncLyrics(timeSec, true);
    hideLyricsTimelineGuide();
  }

  function showLyricsTimelineGuide(timeSec) {
    currentTimelineSeekTime = timeSec;
    if (el.lyricsTimelineTime) {
      el.lyricsTimelineTime.textContent = formatTime(timeSec);
    }
    if (el.lyricsTimelineGuide) {
      el.lyricsTimelineGuide.classList.add('visible');
    }
  }

  function hideLyricsTimelineGuide() {
    if (el.lyricsTimelineGuide) {
      el.lyricsTimelineGuide.classList.remove('visible');
    }
    document.querySelectorAll('.lyric-line.center-focused').forEach(node => {
      node.classList.remove('center-focused');
    });
  }

  function handleLyricsUserScroll() {
    if (!isManualUserScrollingLyrics || programmaticScrollLock) return;
    const isLand = (window.innerWidth >= 700 && window.innerWidth > window.innerHeight);
    if (!isLand && state.playerMode !== 'lyrics') return;
    if (state.lyrics.length === 0) return;
    state.isUserScrollingLyrics = true;

    // Determine lyric line closest to vertical center of lyricsScrollContainer
    const container = el.lyricsScrollContainer;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const targetY = containerRect.top + containerRect.height / 2;

    const lines = container.querySelectorAll('.lyric-line');
    let closestLine = null;
    let minDistance = Infinity;

    lines.forEach(line => {
      const rect = line.getBoundingClientRect();
      const lineCenterY = rect.top + rect.height / 2;
      const distance = Math.abs(lineCenterY - targetY);
      if (distance < minDistance) {
        minDistance = distance;
        closestLine = line;
      }
    });

    if (closestLine) {
      lines.forEach(l => l.classList.remove('center-focused'));
      closestLine.classList.add('center-focused');
      const time = parseFloat(closestLine.dataset.time || '0');
      showLyricsTimelineGuide(time);
    }

    scheduleLyricsScrollReset();
  }

  function scheduleLyricsScrollReset() {
    clearTimeout(lyricsScrollTimeout);
    lyricsScrollTimeout = setTimeout(() => {
      if (lyricsTouchActive) {
        scheduleLyricsScrollReset();
        return;
      }
      isManualUserScrollingLyrics = false;
      state.isUserScrollingLyrics = false;
      hideLyricsTimelineGuide();
      // Smoothly return to the singing lyric line
      if (state.currentLyricIndex >= 0) {
        const activeNode = document.getElementById('lyric-line-' + state.currentLyricIndex);
        if (activeNode) {
          programmaticScrollLock = true;
          activeNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => { programmaticScrollLock = false; }, 800);
        }
      }
    }, 2000);
  }

  if (el.lyricsScrollContainer) {
    el.lyricsScrollContainer.addEventListener('touchstart', () => {
      lyricsTouchActive = true;
      isManualUserScrollingLyrics = true;
    }, { passive: true });

    el.lyricsScrollContainer.addEventListener('touchmove', () => {
      lyricsTouchActive = true;
      isManualUserScrollingLyrics = true;
      handleLyricsUserScroll();
    }, { passive: true });

    window.addEventListener('touchend', () => {
      if (lyricsTouchActive) {
        lyricsTouchActive = false;
        scheduleLyricsScrollReset();
      }
    }, { passive: true });

    window.addEventListener('touchcancel', () => {
      if (lyricsTouchActive) {
        lyricsTouchActive = false;
        scheduleLyricsScrollReset();
      }
    }, { passive: true });

    el.lyricsScrollContainer.addEventListener('mousedown', () => {
      lyricsTouchActive = true;
      isManualUserScrollingLyrics = true;
    });

    window.addEventListener('mouseup', () => {
      if (lyricsTouchActive) {
        lyricsTouchActive = false;
        scheduleLyricsScrollReset();
      }
    });

    el.lyricsScrollContainer.addEventListener('wheel', () => {
      isManualUserScrollingLyrics = true;
      handleLyricsUserScroll();
      scheduleLyricsScrollReset();
    }, { passive: true });

    el.lyricsScrollContainer.addEventListener('scroll', () => {
      if (isManualUserScrollingLyrics && !programmaticScrollLock) {
        handleLyricsUserScroll();
      }
    }, { passive: true });
  }

  if (el.btnLyricsTimelinePlay) {
    el.btnLyricsTimelinePlay.addEventListener('click', (e) => {
      e.stopPropagation();
      seekToLyric(currentTimelineSeekTime);
    });
  }

  function renderLyricsStatus(message, allowRetry = false) {
    const status = document.createElement('div');
    status.className = 'lyric-status-text text-[14px] text-outline font-medium my-auto flex flex-col items-center gap-3';
    const label = document.createElement('span');
    label.textContent = message;
    status.appendChild(label);
    if (allowRetry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lyric-retry-btn px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-primary/10 text-primary hover:bg-primary/15 active-squish cursor-pointer';
      btn.textContent = '点击重试';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        ensureCurrentTrackLyrics(true);
      });
      status.appendChild(btn);
    }
    el.lyricsScrollContainer.replaceChildren(status);
  }

  function renderLyrics() {
    if (state.lyrics.length === 0) {
      renderLyricsStatus('纯音乐或暂无歌词');
      return;
    }

    el.lyricsScrollContainer.innerHTML = '';
    state.lyrics.forEach((item, idx) => {
      const p = document.createElement('p');
      p.id = 'lyric-line-' + idx;
      p.className = 'lyric-line text-[16px] text-on-surface-variant/50 font-semibold py-1.5 cursor-pointer';
      p.textContent = item.text || '♪';
      p.dataset.time = String(item.time);
      p.dataset.index = String(idx);
      p.addEventListener('click', (e) => {
        e.stopPropagation();
        seekToLyric(item.time);
      });
      el.lyricsScrollContainer.appendChild(p);
    });
  }

  // Sync Lyrics with Current Time & Bluetooth Car AVRCP
  function syncLyrics(currentTimeSec, forceScroll = false) {
    if (state.lyrics.length === 0) return;

    let activeIdx = -1;
    for (let i = 0; i < state.lyrics.length; i++) {
      if (currentTimeSec >= state.lyrics[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    if (activeIdx !== state.currentLyricIndex || forceScroll) {
      state.currentLyricIndex = activeIdx;
      document.querySelectorAll('.lyric-line').forEach((node, i) => {
        const isActive = i === activeIdx;
        const isNear = !isActive && activeIdx >= 0 && Math.abs(i - activeIdx) === 1;
        node.classList.toggle('active', isActive);
        node.classList.toggle('is-near', isNear);
        if (!isActive) {
          node.className = 'lyric-line text-[15px] text-on-surface-variant/40 font-semibold py-1.5' + (isNear ? ' is-near' : '') + (node.classList.contains('center-focused') ? ' center-focused' : '');
        }
      });

      // User requirement: Do not force back while user is manually scrolling lyrics!
      if (activeIdx >= 0 && (!isManualUserScrollingLyrics || forceScroll)) {
        const activeNode = document.getElementById('lyric-line-' + activeIdx);
        if (activeNode) {
          programmaticScrollLock = true;
          activeNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => { programmaticScrollLock = false; }, 500);
        }
      }

      // Bluetooth Car AVRCP lyric push
      const currentLyricText = (activeIdx >= 0 && state.lyrics[activeIdx]) ? (state.lyrics[activeIdx].text || '') : '';
      if (!window.AndroidBridge?.setLyricTimeline && typeof window.AndroidBridge?.updateCurrentLyric === 'function') {
        try {
          window.AndroidBridge.updateCurrentLyric(currentLyricText);
        } catch (e) {
          console.warn('Bluetooth car lyric push failed:', e);
        }
      }
    }
  }

  // Android Native Callbacks
  window.onOrientationChanged = function (isLandscape) {
    if (isLandscape) {
      if (el.vinylStage) el.vinylStage.classList.remove('hidden');
      if (el.lyricsStage) el.lyricsStage.classList.remove('hidden');
      ensureCurrentTrackLyrics();
    } else {
      if (state.playerMode === 'lyrics') {
        if (el.vinylStage) el.vinylStage.classList.add('hidden');
        if (el.lyricsStage) el.lyricsStage.classList.remove('hidden');
        ensureCurrentTrackLyrics();
      } else {
        if (el.vinylStage) el.vinylStage.classList.remove('hidden');
        if (el.lyricsStage) el.lyricsStage.classList.add('hidden');
      }
    }
    if (el.lyricsScrollContainer && state.currentLyricIndex >= 0) {
      setTimeout(() => {
        syncLyrics(state.currentTime, true);
      }, 250);
    }
  };

  window.addEventListener('resize', () => {
    const isLand = (window.innerWidth >= 700 && window.innerWidth > window.innerHeight);
    if (isLand) {
      if (el.vinylStage) el.vinylStage.classList.remove('hidden');
      if (el.lyricsStage) el.lyricsStage.classList.remove('hidden');
      ensureCurrentTrackLyrics();
    }
    if (el.lyricsScrollContainer && state.currentLyricIndex >= 0) {
      syncLyrics(state.currentTime, true);
    }
  });

  window.onNativePlaybackStateChanged = function (isPlaying) {
    if (isPlaying) {
      consecutiveNativeResolveCount = 0;
    } else if (resolvingPlayRequestId > 0) {
      pausedResolveRequestId = resolvingPlayRequestId;
    }
    updatePlayState(isPlaying);
    if (isPlaying && pendingQueuePlayback) syncPlaybackFromNative();
  };

  window.onNativeAppBackgroundChanged = function (inBackground) {
    document.documentElement.classList.toggle('app-background', !!inBackground);
  };

  window.onNativePlaybackProgress = function (posMs, durMs) {
    if (state.isSeeking) return; // Prevent overwriting while dragging scrubber!
    state.currentTime = posMs / 1000;
    state.duration = durMs / 1000;

    el.currentTime.textContent = formatTime(state.currentTime);
    el.totalDuration.textContent = formatTime(state.duration);

    if (state.duration > 0) {
      const percent = Math.min(100, (state.currentTime / state.duration) * 100);
      el.progressBar.style.width = percent + '%';
      el.progressThumb.style.left = percent + '%';
      if (el.miniProgressBar) {
        el.miniProgressBar.style.width = percent + '%';
      }
    }

    syncLyrics(state.currentTime);
  };

  window.onNativeTrackCompleted = function () {
    if (state.queue.length === 0) return;
    if (state.playMode === 'loop') {
      if (state.currentTrack) playTrack(state.currentTrack);
    } else {
      playNext();
    }
  };

  window.onNativeResolveRequest = function (trackJson, reason) {
    if (consecutiveNativeResolveCount >= MAX_NATIVE_RESOLVE_RETRIES) {
      console.warn('[APP] Native resolve retry limit reached:', reason);
      return;
    }
    let targetTrack = null;
    try {
      const parsed = typeof trackJson === 'string' ? JSON.parse(trackJson) : trackJson;
      if (parsed) {
        const idx = queueTrackIndex(parsed);
        targetTrack = idx >= 0
          ? state.queue[idx]
          : (sameQueueTrack(state.currentTrack, parsed) ? state.currentTrack : parsed);
      }
    } catch (e) {
      console.warn('[APP] Failed to parse native resolve request:', e);
    }
    if (!targetTrack) targetTrack = state.currentTrack;
    if (!targetTrack) return;
    consecutiveNativeResolveCount++;
    playTrack(targetTrack, -1, { isAutoRecovery: true });
  };

  window.onNativeFavoriteChanged = function (fav) {
    toggleFavoriteCurrentTrack(fav);
  };

  window.dispatchMediaEvent = function (action) {
    if (action === 'next') playNext();
    else if (action === 'prev') playPrev();
    else if (action === 'toggle') togglePlay();
    else if (action === 'fav') {
      toggleFavoriteCurrentTrack();
    }
    else if (action === 'lyric') {
      openFullPlayer();
      setPlayerMode('lyrics');
    }
  };

  function syncPlaybackFromNative() {
    window.syncBluetoothLyricsPreference?.();
    syncQueueMirror();
    if (window.AndroidBridge && typeof window.AndroidBridge.getPlaybackState === 'function') {
      try {
        const raw = window.AndroidBridge.getPlaybackState();
        const pb = JSON.parse(raw);
        // playMusic is posted to the Android main thread. Until it acknowledges
        // this identity (or adopts the same queued track / autonomous advance),
        // focus/service callbacks may still describe the old song.
        if (pendingNativeTrackKey) {
          const exactKeyMatch = pb?.track?.lyricTrackKey === pendingNativeTrackKey;
          const samePendingTrack = !!(pb?.isPlaying && pendingQueuePlayback?.track && sameQueueTrack(pendingQueuePlayback.track, pb.track));
          const nativeAutonomous = !!(pb?.isPlaying && pb?.track && !sameQueueTrack(lastPlayedQueueTrack, pb.track) &&
            typeof pb.track.lyricTrackKey === 'string' &&
            (pb.track.lyricTrackKey.includes('"native-') || pb.track.lyricTrackKey.includes('"prefetched-')));
          if (!exactKeyMatch && !samePendingTrack && !nativeAutonomous) return;
          pendingNativeTrackKey = null;
        }
        if (pb && pb.track) {
          const trackChanged = !state.currentTrack ||
            state.currentTrack.ref?.id !== pb.track.ref?.id ||
            state.currentTrack.ref?.providerId !== pb.track.ref?.providerId ||
            state.lyricTrackKey !== pb.track.lyricTrackKey;
          if (trackChanged) {
            const adoptedRequestId = ++playRequestId;
            resolvingPlayRequestId = 0;
            pendingNativeTrackKey = null;
            let confirmedPending = false;
            if (pb.isPlaying && pendingQueuePlayback && sameQueueTrack(pendingQueuePlayback.track, pb.track)) {
              pendingQueuePlayback.trackKey = pb.track.lyricTrackKey;
              confirmQueuePlayback(pb.track.lyricTrackKey);
              confirmedPending = true;
            }
            pendingQueuePlayback = null;
            ++lyricRequestId;
            state.queueIndex = queueTrackIndex(pb.track);
            state.currentTrack = state.queue[state.queueIndex] ||
              (sameQueueTrack(state.currentTrack, pb.track) ? state.currentTrack : pb.track);
            state.lyricTrackKey = pb.track.lyricTrackKey;
            if (!confirmedPending && (adoptedRequestId === 1 || pb.isPlaying)) {
              lastPlayedQueueTrack = state.currentTrack;
            }
            const savedTimeline = Array.isArray(pb.track.lyricsTimeline) ? pb.track.lyricsTimeline : [];
            state.lyrics = savedTimeline.map(line => ({ ...line, text: cleanLyricText(line.text) }));
            if (state.lyricTrackKey && state.lyrics.some((line, index) => line.text !== savedTimeline[index].text)) {
              window.AndroidBridge.setLyricTimeline?.(state.lyricTrackKey, JSON.stringify(state.lyrics));
            }
            state.currentLyricIndex = -1;
            const restoredIdentity = getLyricTrackIdentity(state.currentTrack);
            if (state.lyrics.length > 0) {
              loadedLyricIdentity = restoredIdentity;
              lyricsLoadState = 'loaded';
              renderLyrics();
            } else {
              if (restoredIdentity !== loadedLyricIdentity) {
                loadedLyricIdentity = '';
                lyricsLoadState = 'idle';
              }
              ensureCurrentTrackLyrics();
            }
            updateMiniPlayer(state.currentTrack);
            updateFullPlayer(state.currentTrack);
            updateFavHeart();
            saveQueueToStorage();
            localStorage.setItem('jelly_current_track', JSON.stringify(state.currentTrack));
            if (!el.queueOverlay.classList.contains('translate-y-full')) renderQueueList();
            if (pb.isPlaying && state.lyricTrackKey) {
              prefetchUpcomingTracks(adoptedRequestId, state.lyricTrackKey);
            }
          } else if (state.currentTrack && state.lyrics.length === 0 && lyricsLoadState === 'idle') {
            ensureCurrentTrackLyrics();
          }
          if (playRequestId === 0) lastPlayedQueueTrack = pb.track;
          if (pb.isPlaying) confirmQueuePlayback(pb.track.lyricTrackKey);
        }
        if (typeof pb.isPlaying === 'boolean') {
          updatePlayState(pb.isPlaying);
        }
        if (pb.duration > 0 && !state.isSeeking) {
          state.currentTime = pb.currentPosition / 1000;
          state.duration = pb.duration / 1000;
          el.currentTime.textContent = formatTime(state.currentTime);
          el.totalDuration.textContent = formatTime(state.duration);
          const percent = Math.min(100, (state.currentTime / state.duration) * 100);
          el.progressBar.style.width = percent + '%';
          el.progressThumb.style.left = percent + '%';
          if (el.miniProgressBar) el.miniProgressBar.style.width = percent + '%';
          syncLyrics(state.currentTime);
        }
      } catch (e) {
        console.warn('syncPlaybackFromNative error:', e);
      }
    }
  }
  window.syncPlaybackFromNative = syncPlaybackFromNative;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncPlaybackFromNative();
    }
  });
  window.addEventListener('focus', syncPlaybackFromNative);

  // Search History & Expandable Live Assist Panel
  const MAX_SEARCH_HISTORY = 15;
  let suggestDebounceTimer = null;
  let suggestGeneration = 0;

  function saveSearchHistory() {
    try {
      localStorage.setItem('jelly_search_history', JSON.stringify(state.searchHistory || []));
    } catch (e) {}
  }

  function addSearchHistory(query) {
    const clean = String(query || '').trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    state.searchHistory = [
      clean,
      ...(state.searchHistory || []).filter(item => String(item).toLowerCase() !== lower)
    ].slice(0, MAX_SEARCH_HISTORY);
    saveSearchHistory();
    if (el.searchAssistPanel && !el.searchAssistPanel.classList.contains('hidden')) {
      renderSearchHistory();
    }
  }

  function removeSearchHistory(query) {
    const lower = String(query || '').trim().toLowerCase();
    state.searchHistory = (state.searchHistory || []).filter(item => String(item).toLowerCase() !== lower);
    saveSearchHistory();
    renderSearchHistory();
  }

  function clearSearchHistory() {
    state.searchHistory = [];
    saveSearchHistory();
    renderSearchHistory();
    toast('搜索记录已清空');
  }
  window.clearSearchHistory = clearSearchHistory;

  function cancelPendingSuggestions() {
    clearTimeout(suggestDebounceTimer);
    suggestDebounceTimer = null;
    suggestGeneration++;
    if (el.searchSuggestStatus) el.searchSuggestStatus.classList.add('hidden');
  }

  function getHotKeywordsList() {
    const tags = Array.from(document.querySelectorAll('#hotSearchPills .hot-tag'))
      .map(node => node.textContent.trim())
      .filter(Boolean);
    return tags.length > 0 ? tags : ['周杰伦', '晴天', '林俊杰', 'Taylor Swift', '陈奕迅'];
  }

  function highlightMatchHtml(text, query) {
    const raw = String(text || '');
    const q = String(query || '').trim();
    if (!q) return escapeHtml(raw);
    const idx = raw.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return escapeHtml(raw);
    return (
      escapeHtml(raw.slice(0, idx)) +
      `<mark class="search-match-hl">${escapeHtml(raw.slice(idx, idx + q.length))}</mark>` +
      escapeHtml(raw.slice(idx + q.length))
    );
  }

  function runSuggestedSearch(query) {
    const clean = String(query || '').trim();
    if (!clean) return;
    el.searchInput.value = clean;
    el.btnClearSearch.classList.remove('hidden');
    performSearch(clean);
  }

  function renderSearchHistory() {
    if (!el.searchHistoryList) return;
    const list = state.searchHistory || [];
    if (el.btnClearSearchHistory) {
      el.btnClearSearchHistory.classList.toggle('hidden', list.length === 0);
    }
    el.searchHistoryList.replaceChildren();
    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'search-assist-empty';
      empty.textContent = '暂无搜索记录';
      el.searchHistoryList.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    list.forEach(keyword => {
      const chip = document.createElement('div');
      chip.className = 'search-history-chip';
      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'search-history-text';
      selectBtn.textContent = keyword;
      selectBtn.addEventListener('click', () => runSuggestedSearch(keyword));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'search-history-del';
      delBtn.setAttribute('aria-label', `删除搜索记录 ${keyword}`);
      delBtn.innerHTML = '<span class="material-symbols-outlined">close</span>';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeSearchHistory(keyword);
      });

      chip.append(selectBtn, delBtn);
      frag.appendChild(chip);
    });
    el.searchHistoryList.appendChild(frag);
  }

  function renderHotSuggestions() {
    if (!el.searchSuggestList) return;
    if (el.searchSuggestHeading) el.searchSuggestHeading.textContent = '热门搜索';
    if (el.searchSuggestStatus) el.searchSuggestStatus.classList.add('hidden');
    el.searchSuggestList.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'search-hot-inline';
    getHotKeywordsList().forEach(keyword => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-history-chip search-hot-chip active-squish';
      btn.textContent = keyword;
      btn.style.paddingRight = '11px';
      btn.addEventListener('click', () => runSuggestedSearch(keyword));
      wrap.appendChild(btn);
    });
    el.searchSuggestList.appendChild(wrap);
  }

  function renderSuggestionItems(query, items) {
    if (!el.searchSuggestList) return;
    if (el.searchSuggestHeading) el.searchSuggestHeading.textContent = '搜索建议';
    el.searchSuggestList.replaceChildren();
    const frag = document.createDocumentFragment();
    const list = Array.isArray(items) ? items : [];
    list.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-suggest-item';
      const iconName = item.isTrack ? 'music_note' : 'search';
      btn.innerHTML = `
        <span class="material-symbols-outlined search-suggest-icon" aria-hidden="true">${iconName}</span>
        <span class="search-suggest-copy">
          <span class="search-suggest-title">${highlightMatchHtml(item.title, query)}</span>
          ${item.subtitle ? `<span class="search-suggest-sub">${highlightMatchHtml(item.subtitle, query)}</span>` : ''}
        </span>
      `;
      btn.addEventListener('click', () => runSuggestedSearch(item.query || item.title));
      frag.appendChild(btn);
    });
    if (list.length === 0) {
      const direct = document.createElement('button');
      direct.type = 'button';
      direct.className = 'search-suggest-item';
      direct.innerHTML = `
        <span class="material-symbols-outlined search-suggest-icon" aria-hidden="true">search</span>
        <span class="search-suggest-copy">
          <span class="search-suggest-title">搜索 “${escapeHtml(query)}”</span>
        </span>
      `;
      direct.addEventListener('click', () => runSuggestedSearch(query));
      frag.appendChild(direct);
    }
    el.searchSuggestList.appendChild(frag);
  }

  function normalizeTipsResponse(raw) {
    const rows = Array.isArray(raw)
      ? raw
      : (Array.isArray(raw?.list) ? raw.list
        : (Array.isArray(raw?.items) ? raw.items
          : (Array.isArray(raw?.tips) ? raw.tips
            : (Array.isArray(raw?.data) ? raw.data : []))));
    const out = [];
    const seen = new Set();
    for (const entry of rows) {
      let title = '';
      let subtitle = '';
      let isTrack = false;
      if (typeof entry === 'string') {
        title = entry.trim();
      } else if (entry && typeof entry === 'object') {
        title = String(entry.keyword || entry.title || entry.name || entry.text || '').trim();
        subtitle = String(
          Array.isArray(entry.metadata?.artists) ? entry.metadata.artists.join(' / ')
            : (entry.artist || entry.singer || entry.subtitle || '')
        ).trim();
        isTrack = Boolean(entry.ref || entry.artist || entry.singer || entry.metadata?.artists);
      }
      if (!title) continue;
      const query = subtitle && !title.toLowerCase().includes(subtitle.toLowerCase())
        ? `${title} ${subtitle}`
        : title;
      const dedupeKey = `${title.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push({ title, subtitle, query, isTrack });
      if (out.length >= 6) break;
    }
    return out;
  }

  function localTrackSuggestions(query) {
    const q = query.toLowerCase();
    const pool = [...(state.favorites || []), ...(state.history || []), ...(state.queue || [])];
    const out = [];
    const seen = new Set();
    for (const track of pool) {
      if (!track || !track.title) continue;
      const title = String(track.title).trim();
      const subtitle = (track.metadata?.artists?.join(' / ') || track.subtitle || '').trim();
      if (!title.toLowerCase().includes(q) && !subtitle.toLowerCase().includes(q)) continue;
      const dedupeKey = `${title.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const queryStr = subtitle && !title.toLowerCase().includes(subtitle.toLowerCase()) ? `${title} ${subtitle}` : title;
      out.push({ title, subtitle, query: queryStr, isTrack: true });
      if (out.length >= 6) break;
    }
    return out;
  }

  function scheduleSearchSuggestions(rawValue) {
    const q = String(rawValue || '').trim();
    cancelPendingSuggestions();
    if (!q) {
      renderHotSuggestions();
      return;
    }
    const gen = suggestGeneration;
    if (el.searchSuggestHeading) el.searchSuggestHeading.textContent = '搜索建议';
    if (el.searchSuggestStatus) el.searchSuggestStatus.classList.remove('hidden');
    // Show immediate direct search option while remote tips/songs load
    renderSuggestionItems(q, localTrackSuggestions(q));

    suggestDebounceTimer = setTimeout(async () => {
      suggestDebounceTimer = null;
      if (gen !== suggestGeneration) return;
      if (!el.searchAssistPanel || el.searchAssistPanel.classList.contains('hidden')) return;
      let suggestions = [];
      if (window.MusicAPI && window.MusicAPI.initialized) {
        if (typeof window.MusicAPI.getSearchTips === 'function') {
          try {
            const tipsRes = await window.MusicAPI.getSearchTips(q, state.currentSource);
            if (gen !== suggestGeneration) return;
            suggestions = normalizeTipsResponse(tipsRes);
          } catch (e) {
            console.warn('[SearchAssist] getSearchTips failed, falling back to search:', e?.message || e);
          }
        }
        if (suggestions.length === 0 && typeof window.MusicAPI.search === 'function') {
          try {
            const searchRes = await window.MusicAPI.search(q, state.currentSource, 1, 6);
            if (gen !== suggestGeneration) return;
            suggestions = normalizeTipsResponse(searchRes?.items || []);
          } catch (e) {
            console.warn('[SearchAssist] fallback track search failed:', e?.message || e);
          }
        }
      } else {
        suggestions = localTrackSuggestions(q);
      }
      if (gen !== suggestGeneration) return;
      if (el.searchSuggestStatus) el.searchSuggestStatus.classList.add('hidden');
      renderSuggestionItems(q, suggestions);
    }, 240);
  }

  function openSearchAssist() {
    if (!el.searchAssistPanel) return;
    el.searchAssistPanel.classList.remove('hidden');
    if (el.views.search && el.views.search.scrollTop > 0) {
      el.views.search.scrollTop = 0;
    }
    renderSearchHistory();
    const currentVal = el.searchInput.value.trim();
    if (!currentVal) {
      cancelPendingSuggestions();
      renderHotSuggestions();
    } else if (!suggestDebounceTimer) {
      scheduleSearchSuggestions(currentVal);
    }
  }

  function closeSearchAssist() {
    cancelPendingSuggestions();
    if (el.searchAssistPanel) {
      el.searchAssistPanel.classList.add('hidden');
    }
  }

  // Search input triggers
  el.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    performSearch(el.searchInput.value.trim());
  });
  el.searchInput.addEventListener('focus', openSearchAssist);
  el.searchInput.addEventListener('click', openSearchAssist);
  el.searchInput.addEventListener('input', () => {
    el.btnClearSearch.classList.toggle('hidden', !el.searchInput.value);
    if (el.searchAssistPanel) {
      el.searchAssistPanel.classList.remove('hidden');
      renderSearchHistory();
      scheduleSearchSuggestions(el.searchInput.value);
    }
  });
  el.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSearchAssist();
      el.searchInput.blur();
    }
  });
  document.addEventListener('click', (e) => {
    if (!el.searchAssistPanel || el.searchAssistPanel.classList.contains('hidden')) return;
    if ((el.searchForm && el.searchForm.contains(e.target)) || el.searchAssistPanel.contains(e.target)) return;
    closeSearchAssist();
  });
  if (el.btnClearSearchHistory) {
    el.btnClearSearchHistory.addEventListener('click', (e) => {
      e.stopPropagation();
      clearSearchHistory();
    });
  }
  el.btnClearSearch.addEventListener('click', () => {
    searchGeneration++;
    searchPositionPending = false;
    cancelPendingSuggestions();
    el.searchInput.value = '';
    el.btnClearSearch.classList.add('hidden');
    el.searchResultsSection.classList.add('hidden');
    el.searchLoading.classList.add('hidden');
    el.hotSearchSection.classList.remove('hidden');
    if (el.searchAssistPanel && !el.searchAssistPanel.classList.contains('hidden')) {
      renderSearchHistory();
      renderHotSuggestions();
    }
  });

  // Hot Search Pills
  document.querySelectorAll('.hot-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      runSuggestedSearch(tag.textContent.trim());
    });
  });

  // Settings: Quality Persistence (Bug 4)
  function syncQualityUI() {
    const q = state.preferredQuality || '320k';
    if (el.qualityButtons) {
      el.qualityButtons.forEach(b => {
        const matches = b.getAttribute('data-q') === q;
        b.setAttribute('aria-pressed', matches ? 'true' : 'false');
        b.className = matches
          ? 'quality-btn py-2 rounded-xl text-[11px] font-bold bg-primary text-white shadow-sm active-squish'
          : 'quality-btn py-2 rounded-xl text-[11px] font-bold active-squish';
      });
    }
  }

  el.qualityButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-q');
      state.preferredQuality = q;
      state.currentQuality = q;
      localStorage.setItem('jelly_preferred_quality', q);
      localStorage.setItem('jelly_current_quality', q);
      syncAllQualityBadges();
      toast('首选音质已持久化: ' + q.toUpperCase());
    });
  });

  // ==========================================
  // Quality Picker Modal Drawer (Bug 5)
  // ==========================================
  function setSheetOrigin(surface, trigger) {
    const from = trigger.getBoundingClientRect();
    const to = surface.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (from.left + from.width / 2 - to.left) / to.width));
    const y = Math.max(0, Math.min(1, (from.top + from.height / 2 - to.top) / to.height));
    surface.style.transformOrigin = `${x * 100}% ${y * 100}%`;
  }

  function openQualityPickerModal() {
    if (!el.qualityModalOverlay) return;
    setSheetOrigin(document.getElementById('qualityModalContent'), el.fullQualityPill);
    el.qualityModalOverlay.inert = false;
    el.qualityModalOverlay.classList.remove('pointer-events-none');
    el.qualityModalOverlay.classList.add('active');
    el.qualityModalOverlay.setAttribute('aria-hidden', 'false');
    el.btnCloseQualityModal.focus({ preventScroll: true });
    
    // Highlight currently active quality option and checkmark
    const currentQ = state.currentQuality || state.preferredQuality || '320k';
    const currentTier = getPreferredTier(currentQ);
    const availQualities = state.currentTrack?.metadata?.qualities || [];
    const availSet = new Set(availQualities.map(q => String(q).trim().toLowerCase()));

    const options = el.qualityModalOverlay.querySelectorAll('.quality-picker-option');
    options.forEach(opt => {
      const q = opt.getAttribute('data-quality');
      const optTier = getPreferredTier(q);
      const isSelected = optTier === currentTier;
      opt.setAttribute('aria-pressed', String(isSelected));
      const checkIcon = opt.querySelector('.quality-check-icon');
      if (checkIcon) checkIcon.classList.toggle('hidden', !isSelected);
      opt.classList.toggle('border-primary', isSelected);
      opt.classList.toggle('bg-primary/5', isSelected);

      // Support status indicator for current track
      let badge = opt.querySelector('.quality-avail-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'quality-avail-badge text-[10px] px-1.5 py-0.5 rounded font-bold ml-2';
        const titleDiv = opt.querySelector('.flex.items-center.gap-3 > div');
        if (titleDiv) {
          const firstLine = titleDiv.firstElementChild;
          if (firstLine) firstLine.appendChild(badge);
        }
      }

      if (availSet.size > 0) {
        let isAvail = false;
        if (optTier === 4) {
          isAvail = ['master', 'hires', 'atmos_plus', 'atmos', 'flac24bit'].some(k => availSet.has(k));
        } else if (optTier === 3) {
          isAvail = availSet.has('flac');
        } else if (optTier === 2) {
          isAvail = availSet.has('320k') || availSet.has('192k');
        } else {
          isAvail = availSet.has('128k') || availSet.has('low');
        }

        if (isAvail) {
          badge.textContent = '音源标注';
          badge.className = 'quality-avail-badge text-[10px] px-1.5 py-0.5 rounded font-bold ml-2 bg-emerald-500/10 text-emerald-600';
          opt.style.opacity = '1';
        } else {
          badge.textContent = '无源将降级';
          badge.className = 'quality-avail-badge text-[10px] px-1.5 py-0.5 rounded font-medium ml-2 bg-black/5 text-outline';
          opt.style.opacity = '0.75';
        }
      } else {
        badge.textContent = '';
        opt.style.opacity = '1';
      }
    });
  }

  function closeQualityPickerModal() {
    if (!el.qualityModalOverlay) return;
    el.fullQualityPill?.focus({ preventScroll: true });
    el.qualityModalOverlay.inert = true;
    el.qualityModalOverlay.classList.remove('active');
    el.qualityModalOverlay.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      if (!el.qualityModalOverlay.classList.contains('active')) {
        el.qualityModalOverlay.classList.add('pointer-events-none');
      }
    }, 300);
  }

  if (el.fullQualityPill) {
    el.fullQualityPill.addEventListener('click', (e) => {
      e.stopPropagation();
      openQualityPickerModal();
    });
  }

  if (el.btnCloseQualityModal) {
    el.btnCloseQualityModal.addEventListener('click', closeQualityPickerModal);
  }

  if (el.qualityModalOverlay) {
    el.qualityModalOverlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeQualityPickerModal(); }
      if (e.key === 'Tab') {
        const buttons = [...el.qualityModalOverlay.querySelectorAll('button:not([disabled])')];
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    el.qualityModalOverlay.addEventListener('click', (e) => {
      if (e.target === el.qualityModalOverlay) closeQualityPickerModal();
    });
  }

  // Handle Quality Option Selection (Seamless audio re-resolution at currentTime)
  let qualityRequestId = 0;
  document.querySelectorAll('.quality-picker-option').forEach(opt => {
    opt.addEventListener('click', async () => {
      const requestId = ++qualityRequestId;
      const chosenQ = opt.getAttribute('data-quality');
      closeQualityPickerModal();

      if (chosenQ === (state.currentQuality || state.preferredQuality) && state.isPlaying) {
        toast('当前正在播放此音质: ' + getQualityInfo(chosenQ).short);
        return;
      }

      state.preferredQuality = chosenQ;
      try { localStorage.setItem('jelly_preferred_quality', chosenQ); } catch (e) {}

      if (state.currentTrack) {
        if (!state.lyricTrackKey) {
          await playTrack(state.currentTrack);
          return;
        }
        toast('正在切换为 ' + getQualityInfo(chosenQ).short + ' 音质...');

        const currentPos = state.currentTime;
        const qualityTrack = state.currentTrack;
        const qualityTrackKey = state.lyricTrackKey;
        try {
          const resolved = await resolveStreamWithFallback(qualityTrack, chosenQ, qualityTrack.metadata?.qualities);
          if (requestId !== qualityRequestId || qualityTrackKey !== state.lyricTrackKey || qualityTrack !== state.currentTrack) return;
          if (resolved && resolved.url) {
            const actualQ = resolved.actualQuality || chosenQ;
            state.currentQuality = actualQ;
            try { localStorage.setItem('jelly_current_quality', actualQ); } catch (e) {}
            syncAllQualityBadges();
            updateFullPlayer(state.currentTrack);
            updateMiniPlayer(state.currentTrack);

            const trackInfo = buildTrackInfo(state.currentTrack, qualityTrackKey, state.lyrics);
            if (window.AndroidBridge && typeof window.AndroidBridge.playMusic === 'function') {
              window.AndroidBridge.playMusic(resolved.url, JSON.stringify(trackInfo));
            }
            if (currentPos > 1 && window.AndroidBridge && typeof window.AndroidBridge.seekTo === 'function') {
              setTimeout(() => {
                if (requestId !== qualityRequestId || qualityTrackKey !== state.lyricTrackKey) return;
                try { window.AndroidBridge.seekTo(Math.floor(currentPos * 1000)); } catch (e) {}
              }, 300);
            }

            if (getPreferredTier(actualQ) < getPreferredTier(chosenQ)) {
              toast('该歌曲暂无' + getQualityInfo(chosenQ).short + '，已降级选择' + getQualityInfo(actualQ).short + '播放');
            } else {
              toast('已切换至 ' + getQualityInfo(actualQ).full);
            }
          }
        } catch (err) {
          if (requestId !== qualityRequestId || qualityTrackKey !== state.lyricTrackKey || qualityTrack !== state.currentTrack) return;
          toast('播放失败: ' + (err.message || '网络连接异常'));
        }
      } else {
        state.currentQuality = chosenQ;
        try { localStorage.setItem('jelly_current_quality', chosenQ); } catch (e) {}
        syncAllQualityBadges();
        toast('首选音质已更改为: ' + getQualityInfo(chosenQ).short);
      }
    });
  });

  // ==========================================
  // Sound Source Plugin Management (Custom Sources, Local Files & Updates)
  // ==========================================
  function syncPluginUI() {
    const isInit = !!(window.MusicAPI && window.MusicAPI.initialized);
    let meta = null;
    try {
      meta = JSON.parse(localStorage.getItem('jelly_custom_plugin_meta') || 'null');
    } catch (e) {}

    const name = meta?.name || window.MusicAPI?.manifest?.name || '自定义音源';
    const rawVersion = meta?.version || window.MusicAPI?.manifest?.version || '1.0.0';
    const cleanVersion = String(rawVersion).replace(/^v+/i, '') || '1.0.0';
    const desc = meta?.description || window.MusicAPI?.manifest?.description || '音源已加载，可以开始搜索和播放。';
    const updateUrl = meta?.updateUrl || meta?.homepage || '';

    // 1. Header Source Badge
    if (el.headerSourceDot) {
      el.headerSourceDot.className = isInit ? 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse' : 'w-2 h-2 rounded-full bg-amber-400';
    }
    if (el.headerSourceText) {
      const shortName = name.replace(/\[.*?\]|\(.*?\)/g, '').trim() || name;
      el.headerSourceText.textContent = isInit ? shortName : '未配置音源';
    }

    // 2. Settings Card
    if (el.settingsPluginIconBg) {
      el.settingsPluginIconBg.className = isInit 
        ? 'w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center'
        : 'w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center';
    }
    if (el.settingsPluginStatusText) {
      if (isInit) {
        el.settingsPluginStatusText.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 已就绪 • ${escapeHtml(name)} v${escapeHtml(cleanVersion)}`;
        el.settingsPluginStatusText.className = 'text-[12px] text-emerald-600 font-semibold flex items-center gap-1';
      } else {
        el.settingsPluginStatusText.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> 未导入音源 • 待配置`;
        el.settingsPluginStatusText.className = 'text-[12px] text-amber-600 font-semibold flex items-center gap-1';
      }
    }
    if (el.settingsPluginBadge) {
      el.settingsPluginBadge.textContent = isInit ? 'ACTIVE' : 'UNSET';
      el.settingsPluginBadge.className = isInit 
        ? 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold'
        : 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold';
    }
    if (el.settingsPluginDesc) {
      el.settingsPluginDesc.textContent = isInit ? desc : '默认安装不包含第三方内置音源。可手动导入本地文件、网络订阅或粘贴源码开启全网畅听。';
    }
    if (el.btnOpenPluginManagerText) {
      el.btnOpenPluginManagerText.textContent = isInit ? '管理与更新音源插件' : '导入与管理音源插件';
    }

    // 3. Plugin Modal
    if (el.pluginModalOverlay) el.pluginModalOverlay.dataset.sourceState = isInit ? 'ready' : 'empty';
    if (el.pluginActiveIconBg) {
      el.pluginActiveIconBg.className = 'source-icon-tile';
    }
    if (el.pluginActiveName) {
      el.pluginActiveName.textContent = isInit ? name : '尚未添加音源';
    }
    if (el.pluginActiveStatusTag) {
      el.pluginActiveStatusTag.textContent = isInit ? '已连接' : '待添加';
      el.pluginActiveStatusTag.className = 'source-status';
    }
    if (el.pluginActiveVersion) {
      el.pluginActiveVersion.textContent = isInit ? `版本 v${cleanVersion}` : '从下方选择一种方式导入';
    }
    if (el.pluginActiveDesc) {
      el.pluginActiveDesc.textContent = isInit ? desc : '导入兼容的音源脚本后，即可搜索和播放音乐。';
    }
    if (el.pluginActivePlatforms) {
      const labels = { tx: 'QQ音乐', wy: '网易云', kg: '酷狗', kw: '酷我', mg: '咪咕' };
      const providers = isInit ? Array.from(window.MusicAPI?.providers?.keys?.() || []) : [];
      el.pluginActivePlatforms.replaceChildren(...providers.map(id => {
        const badge = document.createElement('span');
        badge.textContent = labels[id] || id;
        return badge;
      }));
      el.pluginActivePlatforms.classList.toggle('hidden', !providers.length);
    }
    if (el.pluginActiveActions) {
      el.pluginActiveActions.classList.toggle('hidden', !isInit);
    }
    if (el.pluginDangerActions) {
      el.pluginDangerActions.classList.toggle('hidden', !isInit);
    }

    if (isInit && updateUrl && el.pluginUpdateCard && el.btnOpenUpdateUrl) {
      el.pluginUpdateCard.classList.remove('hidden');
      el.pluginUpdateStatusText.textContent = '支持更新链接 / 仓库主页';
      el.pluginUpdateNotes.textContent = '此音源配置了外部更新链接，可点击下方按钮直接跳转手机浏览器查看最新版本。';
      el.btnOpenUpdateUrl.classList.remove('hidden');
    } else if (el.btnOpenUpdateUrl) {
      el.btnOpenUpdateUrl.classList.add('hidden');
      if (!isInit && el.pluginUpdateCard) el.pluginUpdateCard.classList.add('hidden');
    }

    document.getElementById('dailyRecSection').classList.toggle('hidden', !isInit);
    document.getElementById('discoverPlaylistsSection').classList.toggle('hidden', !isInit);
    document.getElementById('discoverRanksSection').classList.toggle('hidden', !isInit);
    // 4. Discover Banner & Card
    if (el.discoverNoSourceBanner) {
      el.discoverNoSourceBanner.classList.toggle('hidden', isInit);
    }
    if (el.dailyRecCard) {
      el.dailyRecCard.classList.toggle('hidden', !isInit);
    }
  }
  window.syncPluginUI = syncPluginUI;

  let pluginManagerReturnFocus = null;
  function openPluginModal(invoker = document.activeElement) {
    if (!el.pluginModalOverlay || el.pluginModalOverlay.getAttribute('aria-hidden') === 'false') return;
    pluginManagerReturnFocus = invoker.currentTarget || invoker;
    setSheetOrigin(el.pluginModalOverlay, pluginManagerReturnFocus);
    syncPluginUI();
    el.pluginModalOverlay.inert = false;
    el.pluginModalOverlay.setAttribute('aria-hidden', 'false');
    el.pluginModalOverlay.classList.remove('translate-y-full');
    el.btnClosePluginModal?.focus({ preventScroll: true });
    if (el.miniPlayer) el.miniPlayer.classList.add('in-subpage');
  }

  function closePluginModal() {
    if (!el.pluginModalOverlay) return;
    closePluginRemoveDialog();
    el.pluginModalOverlay.classList.add('translate-y-full');
    el.pluginModalOverlay.inert = true;
    el.pluginModalOverlay.setAttribute('aria-hidden', 'true');
    pluginManagerReturnFocus?.focus?.({ preventScroll: true });
    if (el.miniPlayer && (!el.playlistDetailOverlay || el.playlistDetailOverlay.classList.contains('translate-y-full')) && (!el.importPlaylistOverlay || el.importPlaylistOverlay.classList.contains('translate-y-full'))) {
      el.miniPlayer.classList.remove('in-subpage');
    }
  }

  if (el.btnOpenPluginManager) {
    el.btnOpenPluginManager.addEventListener('click', openPluginModal);
  }
  if (el.headerSourceBadge) {
    el.headerSourceBadge.addEventListener('click', openPluginModal);
  }
  if (el.btnClosePluginModal) {
    el.btnClosePluginModal.addEventListener('click', closePluginModal);
  }
  if (el.btnDiscoverOpenPlugin) {
    el.btnDiscoverOpenPlugin.addEventListener('click', openPluginModal);
  }

  // ==========================================
  // CeruMusic Plugin Notice & Live Update System
  // ==========================================
  let activePluginNotice = null;
  let pluginNoticeReturnFocus = null;
  const seenPluginUpdateVersions = new Set();

  function showPluginNoticeDialog(noticeData) {
    if (!noticeData || !el.pluginNoticeOverlay) return;
    activePluginNotice = noticeData;

    // Avoid duplicate popups if user dismissed this specific version in current session
    const updateKey = (noticeData.pluginName || '') + '_' + (noticeData.newVersion || noticeData.updateUrl);
    if (noticeData.isAuto && seenPluginUpdateVersions.has(updateKey)) {
      return;
    }

    if (el.pluginNoticeTitle) {
      el.pluginNoticeTitle.textContent = noticeData.title || '音源插件更新';
    }
    if (el.pluginNoticeSubtitle) {
      el.pluginNoticeSubtitle.textContent = noticeData.pluginName || '聆澜音源';
    }
    if (el.pluginNoticeCurrentVer) {
      el.pluginNoticeCurrentVer.textContent = noticeData.currentVersion || '1.0.0';
    }
    if (el.pluginNoticeNewVer) {
      el.pluginNoticeNewVer.textContent = noticeData.newVersion || '最新版本';
    }
    if (el.pluginNoticeMsg) {
      el.pluginNoticeMsg.textContent = noticeData.message || noticeData.notes || '发现新版本音源，建议更新以获得更佳解析效果。';
    }

    // Reset progress and buttons
    if (el.pluginNoticeProgressCard) el.pluginNoticeProgressCard.classList.add('hidden');
    if (el.pluginNoticeActionBtns) el.pluginNoticeActionBtns.classList.remove('hidden');
    if (el.btnOpenPluginUpdateBrowser) el.btnOpenPluginUpdateBrowser.classList.add('hidden');
    if (el.btnConfirmPluginUpdate) {
      el.btnConfirmPluginUpdate.disabled = false;
      el.btnConfirmPluginUpdate.innerHTML = '<span class="material-symbols-outlined text-[18px]">cloud_download</span><span>立即更新</span>';
    }

    // Show modal with animation
    pluginNoticeReturnFocus = document.activeElement;
    if (el.pluginNoticeCard) setSheetOrigin(el.pluginNoticeCard, pluginNoticeReturnFocus);
    el.pluginNoticeOverlay.inert = false;
    el.pluginNoticeOverlay.setAttribute('aria-hidden', 'false');
    el.pluginNoticeOverlay.classList.remove('pointer-events-none', 'opacity-0');
    el.pluginNoticeOverlay.classList.add('opacity-100');
    if (el.pluginNoticeCard) {
      el.pluginNoticeCard.classList.remove('scale-95');
      el.pluginNoticeCard.classList.add('scale-100');
    }
    el.btnCancelPluginUpdate?.focus({ preventScroll: true });
  }

  function closePluginNoticeDialog() {
    if (!el.pluginNoticeOverlay) return;
    if (activePluginNotice) {
      const updateKey = (activePluginNotice.pluginName || '') + '_' + (activePluginNotice.newVersion || activePluginNotice.updateUrl);
      seenPluginUpdateVersions.add(updateKey);
    }
    el.pluginNoticeOverlay.classList.remove('opacity-100');
    el.pluginNoticeOverlay.classList.add('opacity-0', 'pointer-events-none');
    el.pluginNoticeOverlay.inert = true;
    el.pluginNoticeOverlay.setAttribute('aria-hidden', 'true');
    if (el.pluginNoticeCard) {
      el.pluginNoticeCard.classList.remove('scale-100');
      el.pluginNoticeCard.classList.add('scale-95');
    }
    pluginNoticeReturnFocus?.focus?.({ preventScroll: true });
  }

  window.showPluginNoticeDialog = showPluginNoticeDialog;
  window.closePluginNoticeDialog = closePluginNoticeDialog;

  // Keep keyboard navigation inside the active source surface.
  document.addEventListener('keydown', event => {
    if (document.getElementById('pluginRemoveDialog')?.open) return;
    const noticeOpen = el.pluginNoticeOverlay && !el.pluginNoticeOverlay.inert;
    const managerOpen = el.pluginModalOverlay && !el.pluginModalOverlay.inert;
    const surface = noticeOpen ? el.pluginNoticeOverlay : managerOpen ? el.pluginModalOverlay : null;
    if (!surface) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      noticeOpen ? closePluginNoticeDialog() : closePluginModal();
    } else if (event.key === 'Tab') {
      const controls = Array.from(surface.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex="0"]'))
        .filter(node => node.getClientRects().length && !node.closest('[inert]'));
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || !surface.contains(document.activeElement))) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !surface.contains(document.activeElement))) {
        event.preventDefault(); first?.focus();
      }
    }
  });

  async function performPluginUpdate(url, newVersion) {
    if (!url) {
      toast('更新地址缺失，无法下载');
      return;
    }

    if (el.pluginNoticeProgressCard) {
      el.pluginNoticeProgressCard.classList.remove('hidden');
    }
    if (el.pluginNoticeProgressText) {
      el.pluginNoticeProgressText.textContent = '正在下载新版本音源脚本...';
    }
    if (el.btnConfirmPluginUpdate) {
      el.btnConfirmPluginUpdate.disabled = true;
      el.btnConfirmPluginUpdate.innerHTML = '<div class="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></div><span>更新中...</span>';
    }

    try {
      // Download updated script using nativeHttpFetch with a 35s timeout guard
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('下载更新超时（35秒），请检查网络连接或稍后重试')), 35000)
      );

      const fetchPromise = nativeHttpFetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'CeruMusic-Host/2.0.0 AuraMusic/1.0.0'
        }
      });

      const res = await Promise.race([fetchPromise, timeoutPromise]);

      if (res.status !== 200 || (!res.body && !res.raw)) {
        throw new Error(`下载失败 (HTTP ${res.status || 0})`);
      }

      const scriptContent = typeof res.body === 'string' ? res.body : (res.raw || JSON.stringify(res.body));
      if (scriptContent.length < 50) {
        throw new Error('下载的内容不是有效的 JavaScript 插件文件');
      }

      if (el.pluginNoticeProgressText) {
        el.pluginNoticeProgressText.textContent = '正在载入并激活新音源...';
      }

      // Evaluate and apply new plugin code
      await evalPluginCode(scriptContent, false, url);

      toast(`🎉 音源插件已成功更新至 ${newVersion || '最新版本'}！`);

      // Update plugin manager status card if visible
      if (el.pluginUpdateCard) {
        el.pluginUpdateCard.classList.remove('hidden');
        el.pluginUpdateStatusText.textContent = `已是最新版本 (${newVersion || '最新版'})`;
        el.pluginUpdateNotes.textContent = '刚刚完成自动更新，新版音源已加载就绪。';
      }

      setTimeout(() => {
        closePluginNoticeDialog();
      }, 600);
    } catch (err) {
      console.error('[PluginUpdate] Update failed:', err);
      toast('自动更新失败: ' + err.message);
      if (el.pluginNoticeProgressText) {
        el.pluginNoticeProgressText.textContent = '自动更新失败：' + (err.message || '网络连接超时');
      }
      if (el.btnOpenPluginUpdateBrowser) {
        el.btnOpenPluginUpdateBrowser.classList.remove('hidden');
      }
      if (el.btnConfirmPluginUpdate) {
        el.btnConfirmPluginUpdate.disabled = false;
        el.btnConfirmPluginUpdate.innerHTML = '<span class="material-symbols-outlined text-[18px]">refresh</span><span>重试更新</span>';
      }
    }
  }

  async function checkActivePluginUpdate(isManual = false) {
    let meta = null;
    try { meta = JSON.parse(localStorage.getItem('jelly_custom_plugin_meta') || '{}'); } catch (e) {}
    const manifest = window.MusicAPI?.manifest;
    const config = manifest?.config || {};

    if (!manifest && !meta.name) {
      if (isManual) toast('当前未安装音源插件，请先导入');
      return;
    }

    const currentVer = manifest?.version || meta.version || '1.0.0';

    // 1. CeruMusic / CR2 official update API check
    if (config.apiUrl && (config.apiKey || config.updateMd5)) {
      if (isManual) toast('正在向官方音源节点检测更新...');
      try {
        const base = config.apiUrl.replace(/\/$/, '');
        const updateCheckUrl = `${base}/script?checkUpdate=${encodeURIComponent(config.updateMd5 || currentVer)}&key=${encodeURIComponent(config.apiKey || '')}&type=${encodeURIComponent(config.type || 'cr')}&manifestVersion=2`;

        const res = await nativeHttpFetch(updateCheckUrl, {
          method: 'GET',
          headers: {
            'User-Agent': `CeruMusic-Plugin/${currentVer}`,
            'Content-Type': 'application/json'
          }
        });

        const respObj = typeof res.body === 'string' ? JSON.parse(res.body) : res.body;
        const updateData = respObj?.data;

        if (res.status === 200 && updateData && updateData.updateUrl) {
          const newVer = updateData.version || '最新版本';
          const cleanNew = newVer.replace(/^v/, '').trim();
          const cleanCurrent = currentVer.replace(/^v/, '').trim();

          if (cleanNew !== cleanCurrent) {
            showPluginNoticeDialog({
              type: 'update',
              dialogType: 'update',
              title: '发现音源新版本',
              pluginName: manifest?.name || '聆澜音源',
              currentVersion: currentVer,
              newVersion: newVer,
              updateUrl: updateData.updateUrl,
              message: updateData.updateMsg || '官方音源发布了新版本，建议立即更新以获得更稳定的音质解析与修复。',
              notes: updateData.updateMsg || '',
              isAuto: !isManual
            });
            return;
          }
        }

        if (isManual) {
          toast(`当前音源已是最新版本 (${currentVer})`);
        }
        if (el.pluginUpdateCard) {
          el.pluginUpdateCard.classList.remove('hidden');
          el.pluginUpdateStatusText.textContent = `已是最新版本 (${currentVer})`;
          el.pluginUpdateNotes.textContent = '核心解析规则与官方音源保持同步，运行状态良好。';
        }
        return;
      } catch (err) {
        console.warn('[CheckPluginUpdate] Error:', err);
        if (isManual) toast('检查更新失败: ' + err.message);
      }
    }

    // 2. Generic LX / raw url update check
    const updateUrl = meta.updateUrl || meta.homepage;
    if (updateUrl && updateUrl.startsWith('http')) {
      if (isManual) toast('正在检测音源主页...');
      try {
        const res = await nativeHttpFetch(updateUrl, { method: 'GET' });
        if (res.status === 200 && typeof res.body === 'string') {
          const verMatch = res.body.match(/version\s*:\s*['"]([^'"]+)['"]/);
          if (verMatch && verMatch[1] && verMatch[1] !== currentVer) {
            showPluginNoticeDialog({
              type: 'update',
              dialogType: 'update',
              title: '发现音源新版本',
              pluginName: meta.name || '自定义音源',
              currentVersion: currentVer,
              newVersion: verMatch[1],
              updateUrl: updateUrl,
              message: '检测到远程音源脚本已发布新版本，是否立即更新？',
              isAuto: !isManual
            });
            return;
          }
        }
        if (isManual) toast(`当前音源已是最新版本 (${currentVer})`);
      } catch (e) {
        if (isManual) toast('检查音源更新失败: ' + e.message);
      }
    } else {
      if (isManual) toast(`当前音源运行正常 (${currentVer})`);
    }
  }

  window.checkActivePluginUpdate = checkActivePluginUpdate;

  // Check Plugin Update Button
  if (el.btnCheckPluginUpdate) {
    el.btnCheckPluginUpdate.addEventListener('click', async () => {
      el.btnCheckPluginUpdate.disabled = true;
      try {
        await checkActivePluginUpdate(true);
      } finally {
        el.btnCheckPluginUpdate.disabled = false;
      }
    });
  }

  if (el.btnCancelPluginUpdate) {
    el.btnCancelPluginUpdate.addEventListener('click', closePluginNoticeDialog);
  }

  if (el.btnConfirmPluginUpdate) {
    el.btnConfirmPluginUpdate.addEventListener('click', () => {
      if (activePluginNotice && activePluginNotice.updateUrl) {
        performPluginUpdate(activePluginNotice.updateUrl, activePluginNotice.newVersion);
      }
    });
  }

  if (el.btnOpenPluginUpdateBrowser) {
    el.btnOpenPluginUpdateBrowser.addEventListener('click', () => {
      if (activePluginNotice && activePluginNotice.updateUrl) {
        if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
          window.AndroidBridge.openExternalUrl(activePluginNotice.updateUrl);
        } else {
          window.open(activePluginNotice.updateUrl, '_blank');
        }
      }
    });
  }

  // Open External Update Link in Browser
  if (el.btnOpenUpdateUrl) {
    el.btnOpenUpdateUrl.addEventListener('click', () => {
      let meta = null;
      try {
        meta = JSON.parse(localStorage.getItem('jelly_custom_plugin_meta') || '{}');
      } catch (e) {}
      const targetUrl = meta?.updateUrl || meta?.homepage;
      if (targetUrl) {
        toast('正在打开音源更新/主页链接...');
        if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
          window.AndroidBridge.openExternalUrl(targetUrl);
        } else {
          window.open(targetUrl, '_blank');
        }
      } else {
        toast('当前音源未提供更新链接');
      }
    });
  }

  // ==========================================
  // GitHub Releases App Update System (AuraMusic)
  // ==========================================
  const GITHUB_REPO_API = 'https://api.github.com/repos/Redeemeryy/AuraMusic/releases/latest';
  let activeAppRelease = null;
  const dismissedAppReleaseTags = new Set();

  function compareSemver(v1, v2) {
    const parse = v => {
      const [core, ...suffix] = (v || '').replace(/^[^\d]*/, '').split('+')[0].split('-');
      return { core: core.split('.').map(n => parseInt(n, 10) || 0), pre: suffix.length ? suffix.join('-').split('.') : [] };
    };
    const p1 = parse(v1);
    const p2 = parse(v2);
    for (let i = 0; i < Math.max(p1.core.length, p2.core.length); i++) {
      const num1 = p1.core[i] || 0;
      const num2 = p2.core[i] || 0;
      if (num1 > num2) return 1;
      if (num1 < num2) return -1;
    }
    if (!p1.pre.length || !p2.pre.length) return p1.pre.length ? -1 : p2.pre.length ? 1 : 0;
    for (let i = 0; i < Math.max(p1.pre.length, p2.pre.length); i++) {
      const a = p1.pre[i], b = p2.pre[i];
      if (a === b) continue;
      if (a === undefined) return -1;
      if (b === undefined) return 1;
      const aNumber = /^\d+$/.test(a), bNumber = /^\d+$/.test(b);
      if (aNumber && bNumber) return Number(a) > Number(b) ? 1 : -1;
      if (aNumber !== bNumber) return aNumber ? -1 : 1;
      return a > b ? 1 : -1;
    }
    return 0;
  }

  function getInstalledAppVersion() {
    const fallbackVersion = '1.4.4';
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
        const info = JSON.parse(window.AndroidBridge.getAppVersion());
        return info.versionName || fallbackVersion;
      }
    } catch (e) {}
    return fallbackVersion;
  }

  function showAppUpdateDialog(release, currentVer) {
    if (!release || !el.appUpdateOverlay) return;
    activeAppRelease = release;

    if (el.appUpdateReleaseTitle) {
      el.appUpdateReleaseTitle.textContent = release.name || `AuraMusic ${release.tag_name}`;
    }
    if (el.appUpdateCurrentVer) {
      el.appUpdateCurrentVer.textContent = currentVer.startsWith('v') ? currentVer : `v${currentVer}`;
    }
    if (el.appUpdateNewVer) {
      el.appUpdateNewVer.textContent = release.tag_name || '最新版本';
    }
    if (el.appUpdateNotes) {
      el.appUpdateNotes.textContent = release.body || '包含多项功能升级与稳定性提升，建议立即更新以获得更佳体验。';
    }

    el.appUpdateOverlay.classList.remove('pointer-events-none', 'opacity-0');
    el.appUpdateOverlay.classList.add('opacity-100');
    if (el.appUpdateCard) {
      el.appUpdateCard.classList.remove('scale-95');
      el.appUpdateCard.classList.add('scale-100');
    }
  }

  function closeAppUpdateDialog() {
    if (window.AuraUpdateUI) { window.AuraUpdateUI.hide(); return; }
    if (!el.appUpdateOverlay) return;
    if (activeAppRelease?.tag_name) {
      dismissedAppReleaseTags.add(activeAppRelease.tag_name);
    }
    el.appUpdateOverlay.classList.remove('opacity-100');
    el.appUpdateOverlay.classList.add('opacity-0', 'pointer-events-none');
    if (el.appUpdateCard) {
      el.appUpdateCard.classList.remove('scale-100');
      el.appUpdateCard.classList.add('scale-95');
    }
  }

  async function checkAppReleaseUpdate(isManual = false) {
    if (window.AuraUpdateUI) { window.AuraUpdateUI.check(isManual); return; }
    const currentVer = getInstalledAppVersion();
    if (el.appVersionText) {
      el.appVersionText.textContent = currentVer.startsWith('v') ? currentVer : `v${currentVer}`;
    }

    if (isManual) {
      toast('正在向 GitHub 检索软件版本...');
    }

    try {
      const res = await nativeHttpFetch(GITHUB_REPO_API, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AuraMusic-Mobile-Updater'
        }
      });

      if (res.status !== 200 || !res.body) {
        throw new Error(`GitHub 访问受限 (HTTP ${res.status || 0})`);
      }

      const release = typeof res.body === 'string' ? JSON.parse(res.body) : res.body;
      const latestTag = release.tag_name || '';

      if (latestTag && compareSemver(latestTag, currentVer) > 0) {
        // New version found!
        if (el.appUpdateBadge) el.appUpdateBadge.classList.remove('hidden');

        if (!isManual && dismissedAppReleaseTags.has(latestTag)) {
          return;
        }

        showAppUpdateDialog(release, currentVer);
      } else {
        if (el.appUpdateBadge) el.appUpdateBadge.classList.add('hidden');
        if (isManual) {
          toast(`当前软件已是最新版本 (v${currentVer})`);
        }
      }
    } catch (err) {
      console.warn('[AppUpdate] Check release error:', err);
      if (isManual) {
        toast('检查软件更新失败: ' + (err.message || '网络连接超时'));
      }
    }
  }

  window.checkAppReleaseUpdate = checkAppReleaseUpdate;

  if (el.btnCheckAppUpdate) {
    el.btnCheckAppUpdate.addEventListener('click', () => {
      checkAppReleaseUpdate(true);
    });
  }

  if (el.btnCancelAppUpdate) {
    el.btnCancelAppUpdate.addEventListener('click', () => window.AuraUpdateUI ? window.AuraUpdateUI.dismiss() : closeAppUpdateDialog());
  }

  if (el.btnConfirmAppUpdate) {
    el.btnConfirmAppUpdate.addEventListener('click', () => {
      if (window.AuraUpdateUI) { window.AuraUpdateUI.confirm(); return; }
      if (!activeAppRelease) return;
      const assets = activeAppRelease.assets || [];
      const apkAsset = assets.find(a => (a.name || '').endsWith('.apk')) || assets[0];
      const downloadUrl = apkAsset?.browser_download_url || activeAppRelease.html_url;
      const fileName = apkAsset?.name || `AuraMusic-${activeAppRelease.tag_name || 'update'}.apk`;

      if ((downloadUrl.includes('.apk') || (apkAsset && (apkAsset.name || '').endsWith('.apk'))) && window.AndroidBridge && typeof window.AndroidBridge.downloadAndInstallApk === 'function') {
        window.AndroidBridge.downloadAndInstallApk(downloadUrl, fileName);
        closeAppUpdateDialog();
      } else {
        if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
          window.AndroidBridge.openExternalUrl(downloadUrl);
        } else {
          window.open(downloadUrl, '_blank');
        }
        closeAppUpdateDialog();
      }
    });
  }

  if (el.btnOpenGitHubRelease) {
    el.btnOpenGitHubRelease.addEventListener('click', () => {
      const url = activeAppRelease?.html_url || 'https://github.com/Redeemeryy/AuraMusic/releases';
      if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
        window.AndroidBridge.openExternalUrl(url);
      } else {
        window.open(url, '_blank');
      }
    });
  }

  function markPluginButtonBusy(button, label) {
    const content = button.innerHTML;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = label;
    return () => {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.innerHTML = content;
    };
  }

  // Reload Plugin
  if (el.btnReloadPlugin) {
    el.btnReloadPlugin.addEventListener('click', async () => {
      const finish = markPluginButtonBusy(el.btnReloadPlugin, '加载中…');
      toast('正在重新加载音源引擎...');
      try {
        const savedCode = localStorage.getItem('jelly_custom_plugin_code');
        if (savedCode) {
          await evalPluginCode(savedCode, false);
          toast('音源引擎重新加载成功');
        } else if (typeof exports !== 'undefined' && exports.manifest && exports.activate) {
          window.MusicAPI.reset();
          await window.MusicAPI.init(exports.manifest, exports.activate);
          syncPluginUI();
          toast('音源引擎重新加载成功');
        } else {
          toast('当前未加载音源，请先导入');
        }
      } catch (err) {
        toast('重载音源失败: ' + err.message);
      } finally { finish(); }
    });
  }

  // Uninstall / Clear Plugin
  const pluginRemoveDialog = document.getElementById('pluginRemoveDialog');
  function closePluginRemoveDialog() {
    if (!pluginRemoveDialog?.open) return;
    pluginRemoveDialog.close();
    el.btnUninstallPlugin?.focus({ preventScroll: true });
  }
  document.getElementById('btnCancelPluginRemove')?.addEventListener('click', closePluginRemoveDialog);
  pluginRemoveDialog?.addEventListener('cancel', event => { event.preventDefault(); closePluginRemoveDialog(); });
  pluginRemoveDialog?.addEventListener('click', event => {
    if (event.target !== pluginRemoveDialog) return;
    const bounds = pluginRemoveDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closePluginRemoveDialog();
  });
  if (el.btnUninstallPlugin) {
    el.btnUninstallPlugin.addEventListener('click', event => {
      if (!pluginRemoveDialog || pluginRemoveDialog.open) return;
      pluginRemoveDialog.showModal();
      setSheetOrigin(pluginRemoveDialog, event.currentTarget);
    });
  }
  document.getElementById('btnConfirmPluginRemove')?.addEventListener('click', () => {
      localStorage.removeItem('jelly_custom_plugin_code');
      localStorage.removeItem('jelly_custom_plugin_meta');
      window.MusicAPI.reset();
      if (typeof exports !== 'undefined') {
        try { delete exports.manifest; delete exports.activate; } catch (e) {}
      }
      syncPluginUI();
      if (el.discoverRankList) el.discoverRankList.innerHTML = '';
      if (el.discoverPlaylists) el.discoverPlaylists.innerHTML = '';
      closePluginRemoveDialog();
      el.btnImportFromFile?.focus({ preventScroll: true });
      toast('已清空并卸载当前音源插件');
  });

  // Native plugin file loaded callback
  window.onPluginFileLoaded = async function (code, fileName) {
    toast('正在加载音源文件: ' + (fileName || '插件') + '...');
    try {
      await evalPluginCode(code, true);
    } catch (err) {
      toast(err.message);
    }
  };

  // Import Plugin from Local File
  if (el.btnImportFromFile) {
    el.btnImportFromFile.addEventListener('click', () => {
      // 1. Try to auto-scan Download directories for cr2-*.js / lx-*.js
      if (window.AndroidBridge && typeof window.AndroidBridge.scanDownloadedPlugin === 'function') {
        try {
          const scanned = window.AndroidBridge.scanDownloadedPlugin();
          if (scanned) {
            const data = JSON.parse(scanned);
            if (data && data.code) {
              toast('已在下载目录找到: ' + data.name + '，正在载入...');
              evalPluginCode(data.code, true);
              return;
            }
          }
        } catch (ignored) {}
      }
      // 2. Launch Android native document picker or fallback to HTML file input
      if (window.AndroidBridge && typeof window.AndroidBridge.pickPluginFile === 'function') {
        window.AndroidBridge.pickPluginFile();
      } else if (el.inputPluginFile) {
        el.inputPluginFile.click();
      }
    });

    if (el.inputPluginFile) {
      el.inputPluginFile.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        toast('正在读取本地音源文件: ' + file.name + '...');
        const reader = new FileReader();
        reader.onload = async function (evt) {
          const code = evt.target.result;
          try {
            await evalPluginCode(code, true);
            el.inputPluginFile.value = '';
          } catch (err) {
            toast(err.message);
          }
        };
        reader.onerror = function () {
          toast('读取文件失败，请检查文件权限');
        };
        reader.readAsText(file);
      });
    }
  }

  // Import Plugin by URL
  if (el.btnImportFromUrl) {
    el.btnImportFromUrl.addEventListener('click', async () => {
      const url = el.inputPluginUrl.value.trim();
      if (!url) {
        toast('请输入有效的插件脚本 URL');
        return;
      }
      toast('正在下载音源插件脚本...');
      const finish = markPluginButtonBusy(el.btnImportFromUrl, '导入中…');
      try {
        const resp = await fetch(url);
        const code = await resp.text();
        await evalPluginCode(code, true, url);
        el.inputPluginUrl.value = '';
      } catch (e) {
        toast('导入插件失败: ' + (e.message || '网络无法访问'));
      } finally { finish(); }
    });
  }

  // Import Plugin by Direct Code
  if (el.btnImportFromCode) {
    el.btnImportFromCode.addEventListener('click', async () => {
      const code = el.inputPluginCode.value.trim();
      if (!code) {
        toast('请粘贴音源插件代码');
        return;
      }
      const finish = markPluginButtonBusy(el.btnImportFromCode, '加载中…');
      try {
        await evalPluginCode(code, true);
        el.inputPluginCode.value = '';
      } catch (e) {
        toast(e.message);
      } finally { finish(); }
    });
  }

  function extractLXPluginMeta(code) {
    try {
      const nameMatch = code.match(/name\s*:\s*['"]([^'"]+)['"]/);
      const verMatch = code.match(/version\s*:\s*['"]([^'"]+)['"]/);
      const descMatch = code.match(/description\s*:\s*['"]([^'"]+)['"]/);
      const authorMatch = code.match(/author\s*:\s*['"]([^'"]+)['"]/);
      const urlMatch = code.match(/homepage|updateUrl\s*:\s*['"]([^'"]+)['"]/);
      if (nameMatch) {
        return {
          name: nameMatch[1],
          version: verMatch ? verMatch[1] : '1.0.0',
          description: descMatch ? descMatch[1] : '',
          author: authorMatch ? authorMatch[1] : '',
          updateUrl: urlMatch ? urlMatch[1] : ''
        };
      }
    } catch (e) {}
    return null;
  }

  async function evalPluginCode(code, shouldToast = true, sourceUrl = '') {
    try {
      const customFn = new Function('window', 'exports', 'module', 'globalThis', code);
      const mod = { exports: {} };
      customFn(window, mod.exports, mod, window);
      const res = (mod.exports && (mod.exports.manifest || mod.exports.activate)) ? mod.exports : window.exports;
      if (res && res.manifest && res.activate) {
        window.MusicAPI.reset();
        await window.MusicAPI.init(res.manifest, res.activate);
        localStorage.setItem('jelly_custom_plugin_code', code);
        const updateUrl = res.manifest.updateUrl || res.manifest.homepage || res.manifest.rawUrl || res.manifest.sourceUrl || sourceUrl || '';
        const meta = {
          name: res.manifest.name || '自定义音源',
          version: res.manifest.version || '1.0.0',
          description: res.manifest.description || '',
          author: res.manifest.author || '',
          updateUrl: updateUrl
        };
        localStorage.setItem('jelly_custom_plugin_meta', JSON.stringify(meta));
        syncPluginUI();
        if (shouldToast) toast('音源插件加载成功: ' + meta.name);
        isPluginRestoring = false;
        ensureCurrentTrackLyrics(true);
        await loadDiscoverContent();
      } else if (typeof window.lxBridge !== 'undefined' || code.includes('lx.send') || code.includes('EVENT_NAMES') || code.includes('lx.on')) {
        const headerMeta = extractLXPluginMeta(code) || {
          name: '洛雪自定义音源',
          version: '1.0.0',
          description: '已导入自定义音乐源',
          author: '自定义作者',
          updateUrl: sourceUrl || ''
        };
        window.MusicAPI.reset();
        await window.MusicAPI.initLX(headerMeta, window.lxBridge);
        localStorage.setItem('jelly_custom_plugin_code', code);
        localStorage.setItem('jelly_custom_plugin_meta', JSON.stringify(headerMeta));
        syncPluginUI();
        if (shouldToast) toast('音源插件加载成功: ' + headerMeta.name);
        isPluginRestoring = false;
        ensureCurrentTrackLyrics(true);
        await loadDiscoverContent();
      } else {
        throw new Error('插件必须导出 manifest 与 activate 函数，或兼容洛雪音源规范');
      }
    } catch (err) {
      throw new Error('解析自定义插件失败: ' + err.message);
    }
  }
  window.evalPluginCode = evalPluginCode;

  // Settings: Clear Cache
  el.btnClearCache.addEventListener('click', () => {
    localStorage.removeItem('jelly_history');
    state.history = [];
    renderLibrary();
    toast('本地播放历史已清理');
  });

  // ==========================================
  // Personalized Tag-Based Daily Recommendation Engine (30 Tracks)
  // ==========================================
  const ARTIST_TAG_MAP = {
    // 日系 / ACG / 治愈 / 声优
    '鎖那': ['日系治愈', 'ACG动漫', '甜美清新', '日系物语'],
    '花泽香菜': ['日系治愈', 'ACG动漫', '甜美清新', '二次元萌系'],
    '雨宮天': ['日系流行', 'ACG动漫', '日系治愈', '声优精选'],
    '茶太': ['日系治愈', '同人音乐', '清新治愈', 'ACG物语'],
    'ヨルシカ': ['日系摇滚', 'J-Pop', '清新叙事', '日系治愈'],
    'YOASOBI': ['J-Pop', '日系流行', '节奏电音', 'ACG动漫'],
    'Aimer': ['日系流行', '深情治愈', '影视原声', 'J-Pop'],
    '米津玄师': ['J-Pop', '日系摇滚', '奇幻律动', '原创音乐'],
    'RADWIMPS': ['日系摇滚', '电影原声', 'J-Pop', '青春物语'],
    '鹿乃': ['ACG动漫', '日系治愈', '甜美清新', '二次元'],
    '水瀬いのり': ['ACG动漫', '日系流行', '声优精选'],
    '中岛美嘉': ['J-Pop', '经典日系', '抒情治愈'],
    '宇多田光': ['J-Pop', 'R&B流行', '经典日系'],
    'milet': ['J-Pop', '欧美质感', '影视原声'],
    'LiSA': ['日系摇滚', 'ACG热血', '动漫原声'],
    'supercell': ['ACG动漫', 'Vocaloid殿堂', '日系物语'],
    'EGOIST': ['ACG动漫', '日系流行', '空灵电音'],
    '茅野爱衣': ['ACG动漫', '声优精选', '日系治愈'],
    '悠木碧': ['ACG动漫', '声优精选', '萌系物语'],
    '下地紫野': ['ACG动漫', '日系治愈', '声优精选'],
    'ClariS': ['ACG动漫', '二次元甜美', '日系流行'],
    '早见沙织': ['ACG动漫', '声优精选', '清澈唯美'],
    '坂本真绫': ['ACG动漫', '空灵唯美', '经典治愈'],

    // 华语流行 / 流行情歌 / R&B
    '林俊杰': ['华语流行', '流行情歌', 'R&B流行', '00年代华语经典', '深情抒情'],
    '周杰伦': ['华语流行', '中国风', 'R&B流行', '青春回忆', '经典流行'],
    '陶喆': ['华语流行', 'R&B流行', '流行情歌', '经典华语'],
    '王力宏': ['华语流行', '流行情歌', '深情抒情', '优质流行'],
    '陈奕迅': ['华语流行', '深情抒情', '粤语经典', '故事感流行'],
    '孙燕姿': ['华语流行', '青春回忆', '文艺流行', '经典流行'],
    '梁静茹': ['流行情歌', '华语流行', '治愈温情', '深情抒情'],
    '蔡依林': ['华语舞曲', '流行流行', '节奏律动'],
    '萧亚轩': ['流行情歌', '都市节奏', '华语流行'],
    '张韶涵': ['华语流行', '励志高亢', '影视OST'],
    '田馥甄': ['文艺流行', '华语流行', '空灵抒情'],
    '薛之谦': ['流行情歌', '深情抒情', '华语流行'],
    '李荣浩': ['都市流行', '华语流行', '叙事流行'],
    '方大同': ['灵魂乐', 'R&B流行', '华语流行'],
    '韦礼安': ['文艺流行', '流行情歌', '清新抒情'],
    '张敬轩': ['粤语金曲', '华语流行', '深情抒情'],
    '汪苏泷': ['华语流行', '影视OST', '甜美情歌'],
    '杨丞琳': ['华语流行', '流行情歌', '深情抒情'],
    '容祖儿': ['粤语流行', '流行情歌', '华语经典'],
    '五月天': ['流行摇滚', '青春热血', '乐队现场', '青春回忆'],
    '苏打绿': ['文艺清新', '流行摇滚', '诗意流行'],
    '吴青峰': ['空灵天籁', '诗意流行', '文艺治愈'],

    // 民谣 / 独立
    '赵雷': ['独立民谣', '故事民谣', '治愈民谣', '吉他弹唱'],
    '朴树': ['人文民谣', '经典民谣', '深邃叙事'],
    '房东的猫': ['清新民谣', '治愈物语', '吉他弹唱', '文艺独立'],
    '毛不易': ['故事流行', '深情抒情', '人间烟火', '治愈系'],
    '宋冬野': ['民谣叙事', '经典民谣', '烟嗓情怀'],
    '李健': ['唯美民谣', '诗意人文', '纯净天籁'],
    '告五人': ['独立流行', '浪漫摇滚', '宝岛原创', '氛围流行'],
    '新裤子': ['复古摇滚', '朋克舞曲', '独立摇滚'],
    '回春丹': ['独立摇滚', '复古律动', '乐队现场'],

    // 古风 / OST / 天籁
    '周深': ['纯净天籁', '影视OST', '唯美仙侠', '国风国韵'],
    '单依纯': ['流行情歌', '深情R&B', '天籁抒情'],
    '郁可唯': ['影视OST', '流行情歌', '唯美抒情'],
    '张碧晨': ['影视OST', '流行情歌', '深情高亢'],
    '银临': ['古风国韵', '唯美古风', '原创国风'],
    '胡夏': ['影视OST', '清澈抒情', '青春回忆'],

    // 欧美流行
    'Taylor Swift': ['欧美流行', '流行乡村', '叙事流行', '流行原声'],
    'Ed Sheeran': ['欧美流行', '吉他流行', '暖心抒情'],
    'Billie Eilish': ['卧室流行', '迷幻暗黑', '独立流行'],
    'Bruno Mars': ['节奏布鲁斯', '复古放克', '欧美流行'],
    'The Weeknd': ['暗黑R&B', '复古合成器', '欧美流行'],
    'Ariana Grande': ['欧美流行', '节奏R&B', '流行天后'],
    'Justin Bieber': ['欧美流行', '当代R&B', '轻快节奏'],
    'Charlie Puth': ['欧美流行', '轻快节奏', '流行情歌']
  };

  const TAG_SIMILAR_ARTISTS = {
    '日系治愈': ['雨宮天', '花泽香菜', '茶太', '鹿乃', '茅野爱衣', 'ヨルシカ'],
    'ACG动漫': ['ヨルシカ', 'YOASOBI', 'Aimer', 'RADWIMPS', 'ClariS', '米津玄师'],
    'J-Pop': ['米津玄师', 'YOASOBI', 'Aimer', 'milet', '宇多田光', '中岛美嘉'],
    '华语流行': ['周杰伦', '陶喆', '陈奕迅', '孙燕姿', '梁静茹', '王力宏', '张韶涵'],
    '流行情歌': ['周杰伦', '薛之谦', '李荣浩', '梁静茹', '杨丞琳', '郁可唯', '韦礼安'],
    'R&B流行': ['陶喆', '周杰伦', '方大同', '单依纯', '韦礼安', '林宥嘉'],
    '青春回忆': ['周杰伦', '五月天', '孙燕姿', '王心凌', '张韶涵', '光良'],
    '独立民谣': ['房东的猫', '赵雷', '朴树', '陈鸿宇', '好妹妹', '马頔'],
    '治愈系': ['房东的猫', '周深', '李健', '郁可唯', '花泽香菜', '雨宮天'],
    '独立摇滚': ['告五人', '五月天', '落日飞车', '回春丹', '草东没有派对', '新裤子'],
    '影视OST': ['周深', '张碧晨', '郁可唯', '胡夏', '汪苏泷', '金玟岐'],
    '古风国韵': ['银临', '周深', '双笙', '音频怪物', '玄觞', '排骨教主'],
    '欧美流行': ['Taylor Swift', 'Ed Sheeran', 'Ariana Grande', 'Charlie Puth', 'Dua Lipa']
  };

  function getTodayDateString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function updateDailyCalendarDate() {
    const now = new Date();
    const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
    if (el.dailyCalendarMonth) el.dailyCalendarMonth.textContent = monthNames[now.getMonth()];
    if (el.dailyCalendarDay) el.dailyCalendarDay.textContent = String(now.getDate());
    if (el.dailyRecDateTag) el.dailyRecDateTag.textContent = `${now.getMonth() + 1}月${now.getDate()}日更新`;
  }

  function normalizeTitle(t) {
    return (t || '').toLowerCase().replace(/\s*[\(\[（【].*?[\)\]）】]/g, '').trim();
  }

  // Strict check: Is track already in user's favorites?
  function isFavoritedTrack(track) {
    if (!track) return true;
    if (!state.favorites || state.favorites.length === 0) return false;

    // 1. Direct ID match
    if (track.ref?.id && state.favorites.some(f => f.ref?.id === track.ref?.id)) {
      return true;
    }

    const tTitle = normalizeTitle(track.title);
    const tArtist = (track.metadata?.artists?.[0] || track.subtitle || '').trim().toLowerCase();

    // 2. Exact or fuzzy title + artist match
    return state.favorites.some(f => {
      const fTitle = normalizeTitle(f.title);
      const fArtist = (f.metadata?.artists?.[0] || f.subtitle || '').trim().toLowerCase();
      if (!tTitle || !fTitle) return false;

      // Exact title match and artist overlap
      if (tTitle === fTitle) {
        if (!tArtist || !fArtist) return true;
        if (tArtist === fArtist || tArtist.includes(fArtist) || fArtist.includes(tArtist)) {
          return true;
        }
      }

      // Title starts with or contains the other and artist matches (e.g. "晴天 (Live)" vs "晴天")
      if ((tTitle.startsWith(fTitle) || fTitle.startsWith(tTitle)) && tArtist && fArtist) {
        if (tArtist === fArtist || tArtist.includes(fArtist) || fArtist.includes(tArtist)) {
          return true;
        }
      }

      return false;
    });
  }

  // Extract relevant genre/style/mood tags from track metadata
  function extractTagsFromTrack(track) {
    const tags = new Set();
    const artist = (track.metadata?.artists?.[0] || track.subtitle || '').trim();
    const title = track.title || '';
    const album = track.metadata?.album?.title || '';

    // 1. Match from ARTIST_TAG_MAP
    if (ARTIST_TAG_MAP[artist]) {
      ARTIST_TAG_MAP[artist].forEach(t => tags.add(t));
    } else {
      for (const [knownArtist, artistTags] of Object.entries(ARTIST_TAG_MAP)) {
        if (artist.includes(knownArtist) || knownArtist.includes(artist)) {
          artistTags.forEach(t => tags.add(t));
          break;
        }
      }
    }

    // 2. Language & script detection
    const fullText = `${title} ${album} ${artist}`;
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(fullText)) {
      tags.add('日系治愈');
      tags.add('ACG动漫');
      tags.add('J-Pop');
    }
    if (/[\uAC00-\uD7AF]/.test(fullText)) {
      tags.add('K-Pop');
      tags.add('韩语流行');
    }
    if (/^[A-Za-z0-9\s.,'?!-—–()]+$/.test(title) && !/[\u4e00-\u9fa5]/.test(artist)) {
      tags.add('欧美流行');
    }

    // 3. Keyword heuristics
    if (/治愈|安静|晚安|睡眠|温柔|旅|海|星|风|夏|雨|春|雪|旅程|旅途/i.test(fullText)) {
      tags.add('治愈系');
    }
    if (/情|爱|恋|心|思念|想念|痛|别|伤|泪|简单爱|浪漫/i.test(fullText)) {
      tags.add('流行情歌');
    }
    if (/侠|剑|江湖|月|叹|红颜|千|仙|古风/i.test(fullText)) {
      tags.add('古风国韵');
      tags.add('影视OST');
    }
    if (/吉他|民谣|南方|北方|故乡|路|理想/i.test(fullText)) {
      tags.add('独立民谣');
    }
    if (/摇滚|乐队|Live|现场|Rock|Party/i.test(fullText)) {
      tags.add('独立摇滚');
    }
    if (/纯音|钢琴|吉他|伴奏|轻音乐|Piano|Acoustic|Inst/i.test(fullText)) {
      tags.add('治愈纯音');
    }

    if (tags.size === 0) {
      tags.add('华语流行');
    }

    return Array.from(tags);
  }

  // Extract user's taste profile based on favorite songs
  function extractTasteProfile() {
    const favArtists = new Set();
    const hasFavorites = state.favorites && state.favorites.length > 0;

    if (!hasFavorites) {
      const historyWeights = {};
      (state.history || []).forEach(track => {
        extractTagsFromTrack(track).forEach(t => {
          historyWeights[t] = (historyWeights[t] || 0) + 1;
        });
      });
      const sorted = Object.entries(historyWeights).sort((a, b) => b[1] - a[1]).map(e => e[0]);
      return {
        hasFavorites: false,
        topTags: sorted.slice(0, 4).length > 0 ? sorted.slice(0, 4) : ['华语流行', '治愈系', '流行情歌', '独立民谣'],
        favArtists: []
      };
    }

    // When favorites exist, extract tags for EACH favorite song to guarantee diversity
    const tagWeights = {};
    const perSongTags = [];

    state.favorites.forEach(track => {
      const artist = (track.metadata?.artists?.[0] || track.subtitle || '').trim();
      if (artist && artist !== '未知歌手' && artist !== '未知艺术家') {
        favArtists.add(artist);
      }
      const tags = extractTagsFromTrack(track);
      perSongTags.push(tags);
      tags.forEach(t => {
        tagWeights[t] = (tagWeights[t] || 0) + 1;
      });
    });

    // Ensure we pick at least the top tag from EACH favorited track
    const selectedTags = [];
    perSongTags.forEach(songTags => {
      if (songTags.length > 0 && !selectedTags.includes(songTags[0])) {
        selectedTags.push(songTags[0]);
      }
      if (songTags.length > 1 && selectedTags.length < 4 && !selectedTags.includes(songTags[1])) {
        selectedTags.push(songTags[1]);
      }
    });

    // Fill remaining tag slots up to 4 using highest overall weights
    const sortedTags = Object.entries(tagWeights).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    sortedTags.forEach(t => {
      if (selectedTags.length < 4 && !selectedTags.includes(t)) {
        selectedTags.push(t);
      }
    });

    return {
      hasFavorites: true,
      topTags: selectedTags.slice(0, 4),
      favArtists: Array.from(favArtists)
    };
  }

  async function generateDailyRecommendations(force = false) {
    if (!window.MusicAPI || !window.MusicAPI.initialized) return;
    const todayKey = getTodayDateString();
    updateDailyCalendarDate();

    // Check existing valid cache for today
    if (!force && state.dailyRecDate === todayKey && state.dailyRecTracks && state.dailyRecTracks.length >= 25) {
      // Re-verify that NO favorite track is in the cached list
      const hasFavInRec = state.dailyRecTracks.some(t => isFavoritedTrack(t));
      if (!hasFavInRec) {
        renderDailyRecCard();
        return;
      }
    }

    if (el.btnRefreshDailyRec) {
      el.btnRefreshDailyRec.classList.add('animate-spin');
    }

    try {
      const taste = extractTasteProfile();
      const tagPools = {};
      taste.topTags.forEach(t => { tagPools[t] = []; });
      const seen = new Set();

      // Build and execute queries for each dominant tag concurrently
      const dayNum = new Date().getDate();
      await Promise.all(taste.topTags.map(async (tag) => {
        const queries = [
          `${tag} 必听`,
          `${tag} 精选`
        ];

        // Add similar artists for this tag
        const simArtists = TAG_SIMILAR_ARTISTS[tag] || [];
        if (simArtists.length > 0) {
          const pick1 = simArtists[dayNum % simArtists.length];
          const pick2 = simArtists[(dayNum + 1) % simArtists.length];
          if (pick1) queries.push(`${pick1} 好听`);
          if (pick2 && pick2 !== pick1) queries.push(`${pick2} 好听`);
        }

        // Search songs for this tag in parallel
        const songPromises = queries.map(q => 
          window.MusicAPI.search(q, 'tx', 1, 15).catch(() => ({ items: [] }))
        );

        // Also search themed playlist for this tag
        const plPromise = window.MusicAPI.searchPlaylists(tag, 'tx', 1, 2)
          .then(async plRes => {
            const firstPl = plRes?.items?.[0];
            if (firstPl?.ref?.id) {
              const detail = await window.MusicAPI.getPlaylistDetail(firstPl.ref.id, 'tx').catch(() => null);
              return detail?.items || [];
            }
            return [];
          })
          .catch(() => []);

        const [songResults, plTracks] = await Promise.all([
          Promise.all(songPromises),
          plPromise
        ]);

        const rawList = [];
        songResults.forEach(r => {
          if (r?.items?.length > 0) rawList.push(...r.items);
        });
        if (plTracks?.length > 0) rawList.push(...plTracks);

        // Filter and tag candidate songs
        for (const track of rawList) {
          if (!track) continue;

          // STRICT FILTER: Discard any already favorited song!
          if (isFavoritedTrack(track)) {
            continue;
          }

          const artist = track.metadata?.artists?.[0] || track.subtitle || '';
          const key = `${normalizeTitle(track.title)}_${artist.trim().toLowerCase()}`;
          if (seen.has(key)) continue;

          seen.add(key);
          track._recTag = tag;
          tagPools[tag].push(track);
        }
      }));

      // Assemble 30 tracks by round-robin across tag pools
      const interleaved = [];
      const tags = taste.topTags;
      let hasMore = true;

      while (interleaved.length < 30 && hasMore) {
        hasMore = false;
        for (let i = 0; i < tags.length; i++) {
          const pool = tagPools[tags[i]];
          if (pool && pool.length > 0) {
            const track = pool.shift();
            // Re-verify strict non-favorite
            if (!isFavoritedTrack(track)) {
              interleaved.push(track);
              hasMore = true;
              if (interleaved.length >= 30) break;
            }
          }
        }
      }

      // If fewer than 30, supplement with candidates matching the top tags
      if (interleaved.length < 30) {
        try {
          const supRes = await window.MusicAPI.search(`${taste.topTags[0]} 热门`, 'tx', 1, 30);
          (supRes?.items || []).forEach(track => {
            if (interleaved.length >= 30) return;
            if (isFavoritedTrack(track)) return; // Strictly ignore favorites
            const artist = track.metadata?.artists?.[0] || track.subtitle || '';
            const key = `${normalizeTitle(track.title)}_${artist.trim().toLowerCase()}`;
            if (!seen.has(key)) {
              seen.add(key);
              track._recTag = taste.topTags[0];
              interleaved.push(track);
            }
          });
        } catch (supErr) {
          console.warn('Supplement search error:', supErr);
        }
      }

      const finalTracks = interleaved.slice(0, 30);
      state.dailyRecTracks = finalTracks;
      state.dailyRecDate = todayKey;
      state.dailyRecSummary = {
        title: '每日专属甄选 · 30首',
        tags: taste.topTags,
        subtitle: taste.hasFavorites
          ? `🎯 关联收藏标签「${taste.topTags.join(' · ')}」量身打造 · 已排除已收藏歌曲 · 每日自动更新`
          : `✨ 甄选全网高分华语流行与热门好歌 · 点赞心动歌曲越听越懂你`,
        date: todayKey
      };

      localStorage.setItem('jelly_daily_rec_date', todayKey);
      localStorage.setItem('jelly_daily_rec_tracks', JSON.stringify(finalTracks));
      localStorage.setItem('jelly_daily_rec_summary', JSON.stringify(state.dailyRecSummary));

      renderDailyRecCard();
    } catch (err) {
      console.error('Failed to generate daily recommendations:', err);
    } finally {
      if (el.btnRefreshDailyRec) {
        el.btnRefreshDailyRec.classList.remove('animate-spin');
      }
    }
  }

  function renderDailyRecCard() {
    updateDailyCalendarDate();
    if (!state.dailyRecTracks || state.dailyRecTracks.length === 0) {
      if (el.dailyRecPreviewList) {
        el.dailyRecPreviewList.innerHTML = '<div class="text-center py-4 text-[12px] text-outline">正在生成专属推荐...</div>';
      }
      return;
    }

    const count = state.dailyRecTracks.length;
    el.dailyRecTitle.textContent = '每日精选';
    el.dailyRecBadgeText.textContent = count + ' 首 · 为你而选';
    el.dailyRecSubtitle.textContent = state.favorites.length ? '从你的喜欢里，遇见新的旋律。' : '熟悉的心动，也有新的发现。';
    el.btnPlayAllDailyRecText.textContent = '开始聆听';
    const heroArtwork = document.getElementById('dailyRecArtwork');
    heroArtwork.hidden = false;
    heroArtwork.onerror = () => { heroArtwork.hidden = true; };
    heroArtwork.src = resolveTrackArtwork(state.dailyRecTracks[0]);

    if (el.dailyRecPreviewList) {
      el.dailyRecPreviewList.innerHTML = '';
      const preview = state.dailyRecTracks.slice(0, 3);
      preview.forEach((track, idx) => {
        const item = document.createElement('div');
        item.className = 'discover-track active-squish';
        item.setAttribute('role', 'button');
        item.tabIndex = 0;
        item.setAttribute('aria-label', '播放 ' + track.title);
        item.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); } });
        const artist = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
        const artwork = resolveTrackArtwork(track);
        const fallback = createFallbackCover(track.title, artist);
        item.innerHTML = `
          <img class="discover-track-cover" src="${escapeHtml(artwork)}" alt="" onerror="this.onerror=null;this.src='${fallback}'" />
          <div class="discover-track-copy"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(artist)}</span></div>
          <span class="material-symbols-outlined discover-track-play" aria-hidden="true">play_arrow</span>
        `;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const pIdx = state.dailyRecTracks.findIndex(t => t.ref?.id === track.ref?.id);
          setQueue(state.dailyRecTracks, pIdx >= 0 ? pIdx : idx, '每日专属甄选 · 30首');
          playTrack(track);
        });
        el.dailyRecPreviewList.appendChild(item);
      });
    }
  }

  function openDailyRecPlaylistDetail() {
    if (!state.dailyRecTracks || state.dailyRecTracks.length === 0) {
      generateDailyRecommendations(true);
      return;
    }
    const now = new Date();
    const dateTitle = `${now.getMonth() + 1}月${now.getDate()}日 · 每日专属推荐`;
    const subtitle = state.dailyRecSummary?.subtitle || '根据你收藏的歌曲与歌手风格量身定制 · 每天自动更新';
    
    openPlaylistDetail(
      // Local-only snapshot identity: stable for this date and ordered track set.
      { id: 'daily-rec:' + getTodayDateString() + ':' + playlistImportFingerprint(state.dailyRecTracks), providerId: 'jelly' },
      {
        title: dateTitle,
        author: subtitle,
        artworkUrl: state.dailyRecTracks[0]?.metadata?.artworkUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300',
        sourceBadge: '专属算法',
        tracks: state.dailyRecTracks
      }
    );
  }

  // Bind Daily Recommendation Actions
  if (el.btnQuickPlayFeatured) {
    el.btnQuickPlayFeatured.addEventListener('click', () => {
      if (state.dailyRecTracks && state.dailyRecTracks.length > 0) {
        setQueue(state.dailyRecTracks, 0, '每日专属甄选 · 30首');
        playTrack(state.dailyRecTracks[0]);
        toast(`开始播放每日专属推荐 (共${state.dailyRecTracks.length}首)`);
      } else {
        toast('正在为你生成今日推荐...');
        generateDailyRecommendations(true);
      }
    });
  }

  if (el.btnViewDailyRecDetail) el.btnViewDailyRecDetail.addEventListener('click', openDailyRecPlaylistDetail);
  if (el.dailyRecHeaderClick) el.dailyRecHeaderClick.addEventListener('click', openDailyRecPlaylistDetail);
  if (el.btnExpandDailyRec) el.btnExpandDailyRec.addEventListener('click', openDailyRecPlaylistDetail);

  if (el.btnRefreshDailyRec) {
    el.btnRefreshDailyRec.addEventListener('click', (e) => {
      e.stopPropagation();
      toast('正在根据最新点赞偏好重新计算...');
      generateDailyRecommendations(true).then(() => {
        toast('已为你重新生成今日推荐 (30首)');
      });
    });
  }

  // ==========================================
  // CeruMusic & LX Music Playlist Import / Export System
  // ==========================================
  const CERU_PLAYLIST_KEY = 'CeruMusic-PlaylistSecretKey';

  async function decompressGzip(arrayBuffer) {
    try {
      const ds = new DecompressionStream('gzip');
      const inStream = new Response(arrayBuffer).body.pipeThrough(ds);
      return await new Response(inStream).text();
    } catch (err) {
      throw new Error('Gzip 解压失败: ' + (err.message || '数据流格式错误'));
    }
  }

  async function compressGzip(str) {
    try {
      const cs = new CompressionStream('gzip');
      const inStream = new Response(str).body.pipeThrough(cs);
      return await new Response(inStream).blob();
    } catch (err) {
      throw new Error('Gzip 压缩失败: ' + (err.message || '未知错误'));
    }
  }

  function decryptCeruPlaylist(ciphertext) {
    try {
      const clean = ciphertext.trim();
      const decrypted = CryptoJS.AES.decrypt(clean, CERU_PLAYLIST_KEY).toString(CryptoJS.enc.Utf8);
      if (!decrypted) throw new Error('解密结果为空，密码可能不匹配');
      return JSON.parse(decrypted);
    } catch (err) {
      throw new Error('澜音歌单解密失败: ' + (err.message || '数据已损坏或密钥不匹配'));
    }
  }

  function encryptCeruPlaylist(songs) {
    try {
      const jsonStr = JSON.stringify(songs);
      return CryptoJS.AES.encrypt(jsonStr, CERU_PLAYLIST_KEY).toString();
    } catch (err) {
      throw new Error('歌单加密失败: ' + (err.message || '数据序列化失败'));
    }
  }

  function parseIntervalToSeconds(val) {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    const str = String(val).trim();
    if (str.includes(':')) {
      const parts = str.split(':').map(Number);
      if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
      if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
    }
    const n = parseInt(str, 10);
    return isNaN(n) ? 0 : n;
  }

  function normalizeImportedSong(song) {
    if (!song) return null;
    if (song.title && song.ref && song.ref.id) return { ...song, artworkUrl: importedTrackArtwork(song) };

    const title = song.name || song.title || '未知曲目';
    const singer = song.singer || song.artist || (Array.isArray(song.artists) ? song.artists.join(' / ') : '') || '未知歌手';
    const providerId = (song.source || song.platform || 'tx').toLowerCase();
    const songId = String(song.songmid || song.id || song.hash || song.meta?.songId || ('track_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)));
    const albumName = song.albumName || song.album || song.meta?.albumName || song.metadata?.album?.title || (typeof song.metadata?.album === 'string' ? song.metadata.album : '') || '';
    const albumId = song.albumId || song.meta?.albumId || '';
    const img = song.img || song.artworkUrl || song.pic || song.cover || song.meta?.picUrl || song.metadata?.coverUrl || song.metadata?.artworkUrl || '';
    const intervalSec = parseIntervalToSeconds(song.interval || song.duration || song.meta?.interval);

    const rawQualities = Array.isArray(song.types) && song.types.length > 0 
      ? song.types 
      : (song.meta?.qualitys ? song.meta.qualitys.map(q => q.type || q) : (song._types ? Object.keys(song._types) : ['128k', '320k', 'flac']));

    return {
      ref: {
        pluginId: 'ceru-music-importer',
        providerId: providerId,
        kind: 'track',
        id: songId
      },
      title: title,
      subtitle: singer,
      artworkUrl: img,
      metadata: {
        artists: singer.split(/[\/,、&]/).map(s => s.trim()).filter(Boolean),
        album: {
          title: albumName,
          id: albumId
        },
        artworkUrl: img,
        durationMs: intervalSec * 1000,
        qualities: rawQualities
      },
      data: {
        song: {
          songmid: songId,
          id: songId,
          hash: song.hash || songId,
          name: title,
          singer: singer,
          source: providerId,
          albumName: albumName,
          albumId: albumId,
          interval: song.interval || intervalSec,
          img: img,
          types: rawQualities,
          _types: song._types || {}
        }
      }
    };
  }

  function showImportStatus(title, desc, isError = false) {
    if (!el.importStatusCard) return;
    el.importStatusCard.classList.remove('hidden');
    if (el.importStatusTitle) {
      el.importStatusTitle.textContent = title;
      el.importStatusTitle.className = isError ? 'text-[13px] font-bold text-rose-500' : 'text-[13px] font-bold text-on-surface';
    }
    if (el.importStatusDesc) {
      el.importStatusDesc.textContent = desc;
    }
    const spinner = document.getElementById('importStatusSpinner');
    if (spinner) {
      if (isError) spinner.classList.add('hidden');
      else spinner.classList.remove('hidden');
    }
  }

  function hideImportStatus() {
    if (el.importStatusCard) el.importStatusCard.classList.add('hidden');
  }

  function openImportPlaylistModal() {
    if (!el.importPlaylistOverlay) return;
    hideImportStatus();
    if (el.inputImportPlaylistName) el.inputImportPlaylistName.value = '';
    if (el.textareaImportContent) el.textareaImportContent.value = '';
    el.importPlaylistOverlay.classList.remove('translate-y-full');
    if (el.miniPlayer) el.miniPlayer.classList.add('in-subpage');
  }

  function closeImportPlaylistModal() {
    if (!el.importPlaylistOverlay) return;
    el.importPlaylistOverlay.classList.add('translate-y-full');
    if (el.miniPlayer && (!el.playlistDetailOverlay || el.playlistDetailOverlay.classList.contains('translate-y-full')) && (!el.pluginModalOverlay || el.pluginModalOverlay.classList.contains('translate-y-full'))) {
      el.miniPlayer.classList.remove('in-subpage');
    }
  }

  // Parse Raw Data from File, Text, or Clipboard
  async function parsePlaylistContent(rawTextOrBuffer, fileNameOrHint = '') {
    let playlistName = fileNameOrHint ? fileNameOrHint.replace(/\.(cmpl|cpl|lxmc|json)$/i, '') : '';
    let songItems = [];
    let sourceRef = null;
    let importStatus = null;

    // Case 1: Binary ArrayBuffer (.cmpl or .lxmc)
    if (rawTextOrBuffer instanceof ArrayBuffer) {
      const isLxmc = (fileNameOrHint || '').toLowerCase().endsWith('.lxmc');
      showImportStatus('正在解压...', '正在通过 Gzip 解压文件数据');
      const text = await decompressGzip(rawTextOrBuffer);

      if (isLxmc) {
        showImportStatus('正在解析...', '正在处理洛雪音乐歌单');
        const parsed = JSON.parse(text);
        if (parsed.type === 'playListPart_v2' && parsed.data) {
          playlistName = parsed.data.name || playlistName;
          songItems = parsed.data.list || [];
        } else if (Array.isArray(parsed)) {
          songItems = parsed;
        } else if (parsed.list && Array.isArray(parsed.list)) {
          playlistName = parsed.name || playlistName;
          songItems = parsed.list;
        }
      } else {
        // Assume CeruMusic .cmpl
        showImportStatus('正在解密...', '正在通过 CeruMusic 密钥执行 AES 解密');
        const rawJson = decryptCeruPlaylist(text);
        if (Array.isArray(rawJson)) {
          songItems = rawJson;
        } else if (rawJson && Array.isArray(rawJson.list)) {
          playlistName = rawJson.name || playlistName;
          songItems = rawJson.list;
        }
      }
    } else if (typeof rawTextOrBuffer === 'string') {
      const content = rawTextOrBuffer.trim();
      if (!content) throw new Error('导入内容为空');

      // Check for Online Playlist Share URL, Share Text, platform domain keywords or pure numeric ID
      const hasHttp = /https?:\/\/[^\s"'<>]+/i.test(content);
      const hasPlatformKeyword = /(?:163\.com|126\.net|163cn\.tv|网易云|qq\.com|tencent|QQ音乐|kugou\.com|酷狗|kuwo\.cn|酷我|migu\.cn|咪咕|分享歌单|playlist)/i.test(content);
      const isPureNumericId = /^\d{5,14}$/.test(content);

      // Case 1: Online Playlist Share URL, Share Text or Playlist ID (Priority 1)
      if (!content.startsWith('{') && !content.startsWith('[') && (hasHttp || hasPlatformKeyword || isPureNumericId)) {
        showImportStatus('正在识别网络歌单...', '正在分析歌单平台与编号');

        let source = '';
        let playlistId = '';
        let extractedTitle = playlistName || '';

        // Extract a playlist title from brackets or the platform's share-text prefix.
        const bracketMatch = content.match(/[「【『]([^」】』]+)[」】』]/);
        if (bracketMatch) {
          extractedTitle = extractedTitle || bracketMatch[1].trim();
        } else {
          const shareTitleMatch = content.match(/分享歌单[:：]\s*([^\s]+)/);
          if (shareTitleMatch) {
            extractedTitle = extractedTitle || shareTitleMatch[1].trim();
          }
        }

        // Identify Platform
        if (/163\.com|126\.net|163cn\.tv|网易云/i.test(content)) {
          source = 'wy';
        } else if (/qq\.com|tencent|QQ音乐/i.test(content)) {
          source = 'tx';
        } else if (/kugou\.com|酷狗/i.test(content)) {
          source = 'kg';
        }

        // Extract numeric / alphanumeric ID
        if (source === 'wy') {
          const m = content.match(/(?:playlist\?id=|playlist\/|[?&]id=)(\d{5,14})/);
          if (m) playlistId = m[1];
        } else if (source === 'tx') {
          const m = content.match(/(?:playlist\/|taoge\/|[?&]id=|[?&]disstid=)(\d{6,14})/);
          if (m) playlistId = m[1];
        } else if (source === 'kg') {
          const m = content.match(/(?:specialid=|special\/song\?specialid=|zlist\/|songlist\/)(\d{5,14})/);
          if (m) playlistId = m[1];
        }

        // If ID not found directly, follow shortlink redirect if an HTTP link exists
        if (!playlistId && hasHttp) {
          const urlMatch = content.match(/https?:\/\/[^\s"'<>]+/i);
          if (urlMatch && window.nativeHttpFetch) {
            showImportStatus('正在解析重定向短链...', '正在请求短链接以获取目标歌单真实地址');
            try {
              const resp = await window.nativeHttpFetch(urlMatch[0], { method: 'GET' });
              const finalUrl = resp.url || (resp.headers && resp.headers['x-final-url']) || '';
              const combined = `${finalUrl} ${resp.headers?.location || ''} ${resp.raw || ''}`;

              if (!source) {
                if (/163\.com|126\.net|163cn\.tv|网易云/i.test(combined)) source = 'wy';
                else if (/qq\.com|tencent|QQ音乐/i.test(combined)) source = 'tx';
                else if (/kugou\.com|酷狗/i.test(combined)) source = 'kg';
              }

              const m = combined.match(/(?:playlist\?id=|playlist\/|[?&]id=|[?&]disstid=|specialid=)(\d{5,14})/);
              if (m) playlistId = m[1];
            } catch (err) {
              console.warn('[Import] Shortlink redirect error:', err);
            }
          }
        }

        // Generic fallback for pure numeric ID or unidentified URL with ?id=
        if (!playlistId) {
          const numMatch = content.match(/^(\d{5,14})$/);
          if (numMatch) {
            playlistId = numMatch[1];
            if (!source) source = 'wy';
          } else {
            const genericIdMatch = content.match(/[?&]id=(\d{5,14})/);
            if (genericIdMatch) {
              playlistId = genericIdMatch[1];
              if (!source) source = 'wy';
            }
          }
        }

        if (!playlistId) {
          throw new Error('未识别出有效的歌单编号（支持 网易云音乐 / QQ音乐 / 酷狗音乐 的歌单链接与分享文本）');
        }

        if (!source) source = 'wy';

        const platformLabels = { wy: '网易云音乐', tx: 'QQ音乐', kg: '酷狗音乐' };
        const platformLabel = platformLabels[source] || source.toUpperCase();
        showImportStatus('正在检索歌单曲目...', `已识别 ${platformLabel} (歌单ID: ${playlistId})，正在读取数据`);

        let res = null;
        if (window.MusicAPI && typeof window.MusicAPI.getPlaylistDetail === 'function') {
          try {
            res = await window.MusicAPI.getPlaylistDetail(playlistId, source);
          } catch (e) {
            console.warn('[Import] MusicAPI.getPlaylistDetail error, falling back:', e);
          }
        }

        const validItems = (res && Array.isArray(res.items) && res.items.length > 0)
          ? res.items
          : (res && Array.isArray(res.list) && res.list.length > 0 ? res.list : []);

        if (validItems.length > 0) {
          playlistName = extractedTitle || res.title || res.name || `${platformLabel}歌单 (${playlistId})`;
          songItems = validItems;
          sourceRef = { id: String(playlistId), providerId: source };
          const total = Math.max(Number(res.total || res.trackCount) || 0, validItems.length);
          const complete = res.complete !== false && validItems.length >= total;
          importStatus = { total, complete, warning: res.warning || (complete ? '' : `已获取 ${validItems.length} / ${total} 首，请稍后重新导入补全`) };
        } else {
          throw new Error(`未能获取到 ${platformLabel} 歌单中的歌曲，请确认网络连接及歌单是否为公开歌单`);
        }
      }
      // Case 2: JSON Text
      else if (content.startsWith('{') || content.startsWith('[')) {
        showImportStatus('正在解析...', '正在读取 JSON 歌单数据');
        const parsed = JSON.parse(content);
        if (parsed.type === 'playListPart_v2' && parsed.data) {
          playlistName = parsed.data.name || playlistName;
          songItems = parsed.data.list || [];
        } else if (Array.isArray(parsed)) {
          songItems = parsed;
        } else if (parsed.list && Array.isArray(parsed.list)) {
          playlistName = parsed.name || playlistName;
          songItems = parsed.list;
        }
      }
      // Case 3: CeruMusic AES Ciphertext (Strict Base64 starting with U2Fsd)
      else if (content.startsWith('U2Fsd') && /^[A-Za-z0-9+/=]+$/.test(content)) {
        showImportStatus('正在解密...', '正在识别澜音 AES 密文并解密');
        try {
          const decrypted = decryptCeruPlaylist(content);
          if (Array.isArray(decrypted)) {
            songItems = decrypted;
          } else if (decrypted && Array.isArray(decrypted.list)) {
            playlistName = decrypted.name || playlistName;
            songItems = decrypted.list;
          }
        } catch (decryptErr) {
          console.warn('[Import] AES decrypt error:', decryptErr);
          throw new Error('澜音歌单解密失败: ' + (decryptErr.message || '密文数据损坏或密码不匹配'));
        }
      }
      // Case 4: Plain Text Song List (one song per line, e.g. "歌名 - 歌手")
      else {
        showImportStatus('正在解析歌名清单...', '按行拆分歌曲与歌手');
        const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) throw new Error('未能提取到任何歌曲');

        playlistName = playlistName || ('文本导入歌单 - ' + new Date().toISOString().slice(0, 10));
        songItems = lines.map((line, idx) => {
          // Remove leading numbers like "1. ", "01- ", "1 "
          const cleanLine = line.replace(/^\d+[\.\-\s、]\s*/, '').trim();
          let title = cleanLine;
          let singer = '未知歌手';

          if (cleanLine.includes(' - ')) {
            const parts = cleanLine.split(' - ');
            title = parts[0].trim();
            singer = parts.slice(1).join(' - ').trim();
          } else if (cleanLine.includes('——')) {
            const parts = cleanLine.split('——');
            title = parts[0].trim();
            singer = parts.slice(1).join('——').trim();
          } else if (cleanLine.includes(' ')) {
            const parts = cleanLine.split(/\s+/);
            title = parts[0].trim();
            singer = parts.slice(1).join(' ').trim();
          }

          return {
            name: title,
            singer: singer,
            source: 'mix',
            songmid: 'text_' + Date.now() + '_' + idx,
            interval: '03:30'
          };
        });
      }
    }

    if (!songItems || !Array.isArray(songItems) || songItems.length === 0) {
      throw new Error('未能解析到任何有效歌曲数据');
    }

    // Normalize all tracks into AuraMusic standard structure
    const normalizedTracks = songItems.map(normalizeImportedSong).filter(Boolean);
    return {
      name: playlistName || ('导入歌单 - ' + new Date().toISOString().slice(0, 10)),
      tracks: normalizedTracks,
      sourceRef,
      importStatus
    };
  }

  function playlistImportFingerprint(tracks) {
    return JSON.stringify(tracks.map(track => [track.ref?.providerId || '', String(track.ref?.id || ''), track.title || '']));
  }

  function saveImportedPlaylist(name, tracks, result = {}) {
    if (!tracks || tracks.length === 0) throw new Error('歌单曲目为空');
    const plId = result.sourceRef?.id || ('imported_' + Date.now());
    const plTitle = name || ('导入歌单 - ' + new Date().toISOString().slice(0, 10));
    const firstArtwork = importedTrackArtwork(tracks[0]);

    const prov = tracks[0]?.ref?.providerId;
    const provName = prov === 'wy' ? '网易云' : (prov === 'tx' ? 'QQ音乐' : (prov === 'kg' ? '酷狗' : '本地导入'));

    const newPlaylist = {
      ref: {
        pluginId: 'ceru-music-importer',
        providerId: result.sourceRef?.providerId || prov || 'tx',
        kind: 'playlist',
        id: plId
      },
      title: plTitle,
      author: provName,
      subtitle: `${tracks.length} 首歌曲 • ${provName}`,
      artworkUrl: firstArtwork,
      playlist: {
        author: provName,
        artworkUrl: firstArtwork,
        trackCount: tracks.length
      },
      tracks: tracks,
      importStatus: result.importStatus || { total: tracks.length, complete: true, warning: '' }
    };

    // The old importer discarded source IDs and kept a 100-track preview.
    // Upgrade only a verified ordered prefix with matching provenance; never
    // infer identity from a title alone or replace another known source ID.
    const isLegacyPreview = pl => result.sourceRef && newPlaylist.importStatus.complete === true
      && pl.ref?.pluginId === 'ceru-music-importer' && /^imported_\d+$/.test(pl.ref?.id || '')
      && pl.ref.providerId === newPlaylist.ref.providerId && pl.title === newPlaylist.title
      && (pl.author || pl.playlist?.author) === newPlaylist.author
      && pl.tracks?.length === 100 && tracks.length >= 100
      && pl.tracks.every((track, i) => track.ref?.id && String(track.ref.id) === String(tracks[i].ref?.id)
        && track.ref.providerId === tracks[i].ref?.providerId);
    const matches = pl => samePlaylist(pl, newPlaylist) || isLegacyPreview(pl)
      || (pl.locallyEdited && !result.sourceRef && pl.originalImportFingerprint === playlistImportFingerprint(tracks)
        && pl.title === newPlaylist.title && pl.ref?.providerId === newPlaylist.ref.providerId);
    const existing = state.favoritePlaylists.find(matches);
    if (existing?.locallyEdited) {
      throw new Error('此歌单已经手动编辑，已保留本机修改；如需恢复平台或文件版本，请先取消收藏该歌单再导入');
    }
    // Partial batches can have equal or larger counts yet omit saved songs.
    // Only replace a partial copy when every old provider/ID is retained.
    if (existing?.tracks?.length && newPlaylist.importStatus.complete === false) {
      const identity = track => track.ref?.providerId && track.ref?.id != null
        ? JSON.stringify([track.ref.providerId, String(track.ref.id)]) : null;
      const incomingIds = new Set(tracks.map(identity).filter(Boolean));
      const preservesExisting = existing.tracks.every(track => {
        const id = identity(track);
        return id !== null && incomingIds.has(id);
      });
      if (!preservesExisting) {
        throw new Error(`本次获取 ${tracks.length} 首，但未包含原有全部曲目；已保留原有 ${existing.tracks.length} 首，请稍后重试`);
      }
    }
    if (state.favoritePlaylists.some(isLegacyPreview) && !localStorage.getItem('jelly_fav_playlists_before_import_upgrade')) {
      localStorage.setItem('jelly_fav_playlists_before_import_upgrade', JSON.stringify(state.favoritePlaylists));
    }
    const updated = [newPlaylist, ...state.favoritePlaylists.filter(pl => !matches(pl))];
    localStorage.setItem('jelly_fav_playlists', JSON.stringify(updated));
    state.favoritePlaylists = updated;

    renderLibrary();
    return newPlaylist;
  }

  let playlistImportInProgress = false;

  function finishPlaylistImport(savedPl) {
    if (savedPl.importStatus?.complete === false) {
      showImportStatus('歌单尚未完整导入', savedPl.importStatus.warning, true);
      toast(`已保存 ${savedPl.tracks.length} 首，歌单尚未完整导入`);
      return;
    }
    toast(`成功导入歌单「${savedPl.title}」，共 ${savedPl.tracks.length} 首歌曲！`);
    closeImportPlaylistModal();
    openPlaylistDetail(savedPl.ref, {
      title: savedPl.title,
      author: savedPl.author,
      artworkUrl: savedPl.artworkUrl,
      trackCount: savedPl.tracks.length,
      tracks: savedPl.tracks,
      importStatus: savedPl.importStatus
    });
  }

  // Handle File Input (.cmpl, .cpl, .lxmc, .json)
  async function handlePlaylistFileInput(e) {
    const file = e.target.files?.[0];
    if (!file || playlistImportInProgress) return;
    playlistImportInProgress = true;

    const fileName = file.name;
    const lowerName = fileName.toLowerCase();
    showImportStatus('正在读取文件...', `正在加载 ${fileName}`);

    try {
      let result;
      if (lowerName.endsWith('.cmpl') || lowerName.endsWith('.lxmc')) {
        // Read as ArrayBuffer for gzip
        const buffer = await file.arrayBuffer();
        result = await parsePlaylistContent(buffer, fileName);
      } else {
        // Read as text (.cpl or .json)
        const text = await file.text();
        result = await parsePlaylistContent(text, fileName);
      }

      const savedPl = saveImportedPlaylist(result.name, result.tracks, result);
      finishPlaylistImport(savedPl);
    } catch (err) {
      console.error('File import error:', err);
      showImportStatus('导入失败', err.message || '文件读取或解析失败', true);
      toast('导入失败: ' + (err.message || '格式不支持'));
    } finally {
      playlistImportInProgress = false;
      e.target.value = '';
    }
  }

  // Read system clipboard text safely without uncaught permission errors
  async function getSystemClipboardText() {
    // 1. AndroidBridge native clipboard interface (seamless & reliable on Android foreground)
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getClipboardText === 'function') {
        const clip = window.AndroidBridge.getClipboardText();
        if (clip && typeof clip === 'string' && clip.trim().length > 0) {
          return clip.trim();
        }
      }
    } catch (e) {
      console.warn('Native getClipboardText error:', e);
    }

    // 2. Standard navigator.clipboard API
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (text && typeof text === 'string' && text.trim().length > 0) {
          return text.trim();
        }
      }
    } catch (e) {
      console.warn('navigator.clipboard.readText error:', e);
    }

    return '';
  }

  // Handle Smart One-Click Clipboard Import
  async function handleClipboardImport() {
    if (playlistImportInProgress) return;
    playlistImportInProgress = true;
    showImportStatus('正在读取剪贴板...', '请稍候');
    try {
      const clipText = await getSystemClipboardText();
      if (!clipText || !clipText.trim()) {
        hideImportStatus();
        toast('剪切板未检测到有效内容，请在下方文本框中手动粘贴');
        if (el.textareaImportContent) {
          el.textareaImportContent.focus();
          el.textareaImportContent.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (el.textareaImportContent) {
        el.textareaImportContent.value = clipText.trim();
      }

      const customName = el.inputImportPlaylistName ? el.inputImportPlaylistName.value.trim() : '';
      showImportStatus('正在解析剪贴板内容...', '正在分析链接与歌曲数据');
      const result = await parsePlaylistContent(clipText.trim(), customName);
      const savedPl = saveImportedPlaylist(customName || result.name, result.tracks, result);
      finishPlaylistImport(savedPl);
    } catch (err) {
      console.error('Clipboard import error:', err);
      showImportStatus('导入失败', err.message || '剪切板内容解析失败', true);
      toast('解析失败: ' + (err.message || '内容格式不匹配'));
      if (el.textareaImportContent) {
        el.textareaImportContent.focus();
      }
    } finally {
      playlistImportInProgress = false;
    }
  }

  // Handle Textarea Text Import
  async function handleTextImport() {
    if (playlistImportInProgress) return;
    const content = el.textareaImportContent ? el.textareaImportContent.value.trim() : '';
    if (!content) {
      toast('请先在输入框中粘贴歌单数据、链接或歌曲清单');
      return;
    }

    playlistImportInProgress = true;
    const customName = el.inputImportPlaylistName ? el.inputImportPlaylistName.value.trim() : '';
    showImportStatus('正在解析...', '正在处理输入的内容');

    try {
      const result = await parsePlaylistContent(content, customName);
      const savedPl = saveImportedPlaylist(customName || result.name, result.tracks, result);
      finishPlaylistImport(savedPl);
    } catch (err) {
      console.error('Text import error:', err);
      showImportStatus('导入失败', err.message || '内容解析失败', true);
      toast('导入失败: ' + (err.message || '格式不匹配'));
    } finally {
      playlistImportInProgress = false;
    }
  }

  // Export Playlist (Compatible with CeruMusic .cmpl and Clipboard AES)
  async function exportCurrentPlaylist(mode = 'file') {
    if (!currentPlaylistTracks || currentPlaylistTracks.length === 0) {
      toast('当前歌单为空，无法导出');
      return;
    }

    const title = el.plDetailTitle ? el.plDetailTitle.textContent.trim() : '我的歌单';
    toast('正在生成澜音兼容歌单数据...');

    try {
      // Map to CeruMusic SongList schema
      const ceruItems = currentPlaylistTracks.map(t => {
        const rawQualities = (t.metadata?.qualities || ['128k', '320k', 'flac']);
        return {
          songmid: String(t.ref?.id || t.id || ''),
          name: t.title || '未知歌曲',
          singer: t.metadata?.artists?.join(' / ') || t.subtitle || '未知歌手',
          albumName: t.metadata?.album?.title || '',
          albumId: t.metadata?.album?.id || '',
          source: (t.ref?.providerId || 'tx').toLowerCase(),
          interval: formatTime(Math.floor((t.metadata?.durationMs || 0) / 1000)),
          img: t.artworkUrl || t.metadata?.artworkUrl || '',
          lrc: null,
          types: rawQualities,
          _types: {}
        };
      });

      const encryptedText = encryptCeruPlaylist(ceruItems);

      if (mode === 'clipboard') {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(encryptedText);
          toast(`已将「${title}」加密歌单复制到剪贴板，可直接在 CeruMusic 导入`);
        } else {
          toast('剪贴板写入受限，请选择导出为文件');
        }
      } else {
        // Gzip compression for .cmpl format
        const blob = await compressGzip(encryptedText);
        const fileName = `${title.replace(/[\/\\:*?"<>|]/g, '_')}-${new Date().toISOString().slice(0, 10)}.cmpl`;

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 300);

        toast(`已导出澜音歌单文件: ${fileName}`);
      }
    } catch (err) {
      console.error('Export playlist error:', err);
      toast('导出歌单失败: ' + (err.message || '未知错误'));
    }
  }

  // Export Playlist Button Click: Show action options
  function handleExportPlaylistClick() {
    const hasClipboard = navigator.clipboard && typeof navigator.clipboard.writeText === 'function';
    const choice = confirm(`是否导出当前歌单？\n\n点击【确定】导出为澜音 .cmpl 格式文件\n点击【取消】${hasClipboard ? '复制加密文本到剪贴板' : '关闭'}`);
    if (choice) {
      exportCurrentPlaylist('file');
    } else if (hasClipboard) {
      exportCurrentPlaylist('clipboard');
    }
  }

  // Register CeruMusic Import & Export Event Listeners
  if (el.btnOpenImportPlaylist) {
    el.btnOpenImportPlaylist.addEventListener('click', openImportPlaylistModal);
  }
  if (el.btnCloseImportPlaylist) {
    el.btnCloseImportPlaylist.addEventListener('click', closeImportPlaylistModal);
  }
  if (el.btnImportFromClipboard) {
    el.btnImportFromClipboard.addEventListener('click', handleClipboardImport);
  }
  if (el.btnPasteToTextarea && el.textareaImportContent) {
    el.btnPasteToTextarea.addEventListener('click', async () => {
      try {
        const text = await getSystemClipboardText();
        if (text) {
          el.textareaImportContent.value = text;
          toast('已粘贴剪切板内容');
        } else {
          toast('剪切板为空或无权限，请长按文本框手动粘贴');
          el.textareaImportContent.focus();
        }
      } catch (e) {
        toast('无法读取剪贴板，请长按文本框手动粘贴');
        el.textareaImportContent.focus();
      }
    });
  }
  if (el.btnChoosePlaylistFile && el.playlistFileInput) {
    el.btnChoosePlaylistFile.addEventListener('click', () => el.playlistFileInput.click());
    el.playlistFileInput.addEventListener('change', handlePlaylistFileInput);
  }
  if (el.btnClearImportText && el.textareaImportContent) {
    el.btnClearImportText.addEventListener('click', () => {
      el.textareaImportContent.value = '';
      el.textareaImportContent.focus();
    });
  }
  if (el.btnConfirmTextImport) {
    el.btnConfirmTextImport.addEventListener('click', handleTextImport);
  }
  if (el.btnExportPlaylist) {
    el.btnExportPlaylist.addEventListener('click', handleExportPlaylistClick);
  }


  function refreshSystemSettings() {
    const status = document.getElementById('notificationStatus');
    const diagnostic = document.getElementById('mediaDiagnostics');
    try {
      if (!window.AndroidBridge?.getMediaDiagnostics) {
        status.textContent = '在 Android 应用内可查看';
        diagnostic.textContent = '浏览器预览不连接原生媒体服务';
        return;
      }
      const d = JSON.parse(window.AndroidBridge.getMediaDiagnostics());
      status.textContent = d.notificationsEnabled ? '通知已允许' : '通知未允许，点此设置';
      diagnostic.textContent = ['通知：' + (d.notificationsEnabled ? '已允许' : '未允许'), '播放通道：' + (d.channelEnabled ? '已开启' : '未开启'), '媒体会话：' + (d.sessionActive ? '已激活' : '未激活'), '播放：' + (d.playing ? '进行中' : '已暂停'), '前台服务：' + (d.foreground ? '运行中' : '未运行'), '原子岛：请以系统实际显示为准'].join('\n');
    } catch (_) { diagnostic.textContent = '暂时无法读取，请重试'; }
  }
  const modeDialog = document.getElementById('playModeDialog');
  const modeTrigger = document.getElementById('settingPlayMode');
  let modeCloseTimer;
  function closeModeDialog() {
    modeDialog.classList.remove('is-open');
    clearTimeout(modeCloseTimer);
    const reduced = window.AuraPreferences.get().reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) modeDialog.close();
    else modeCloseTimer = setTimeout(() => modeDialog.close(), 180);
  }
  modeTrigger.addEventListener('click', () => {
    clearTimeout(modeCloseTimer);
    modeDialog.showModal();
    setSheetOrigin(modeDialog, modeTrigger);
    modeDialog.classList.add('is-open');
    modeDialog.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  modeDialog.addEventListener('close', () => modeTrigger.focus({ preventScroll: true }));
  document.getElementById('closePlayModeDialog').addEventListener('click', closeModeDialog);
  modeDialog.addEventListener('cancel', e => { e.preventDefault(); closeModeDialog(); });
  modeDialog.addEventListener('click', e => { if (e.target === modeDialog) { const r = modeDialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModeDialog(); } });
  modeDialog.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => { setPlayMode(button.dataset.mode); closeModeDialog(); }));
  const themeModeButtons = document.querySelectorAll('#themeModeSelector [data-theme-mode]');
  function syncThemeModeUI(mode = window.AuraPreferences.get().themeMode) {
    themeModeButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeMode === mode));
    });
  }
  window.__onAppearanceApplied = (prefs) => syncThemeModeUI(prefs.themeMode);
  themeModeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.themeMode;
      window.AuraPreferences.set({ themeMode: mode });
      window.applyAppearancePreferences();
      syncThemeModeUI(mode);
      toast({ system: '外观已设为跟随系统', light: '已切换为浅色外观', dark: '已切换为深色外观' }[mode] || '外观已更新');
    });
  });
  syncThemeModeUI();

  for (const [id,key] of [['settingReduceMotion','reduceMotion'], ['settingReduceTransparency','reduceTransparency']]) {
    const input = document.getElementById(id);
    input.checked = window.AuraPreferences.get()[key];
    input.addEventListener('change', () => {
      window.AuraPreferences.set({ [key]: input.checked });
      window.applyAppearancePreferences();
    });
  }
  const bluetoothLyricsSwitch = document.getElementById('settingBluetoothLyrics');
  window.syncBluetoothLyricsPreference = function () {
    const enabled = window.AuraPreferences.get().bluetoothLyrics;
    bluetoothLyricsSwitch.checked = enabled;
    try { window.AndroidBridge?.setBluetoothLyricsEnabled?.(enabled); } catch (e) {
      console.warn('Bluetooth lyric preference sync failed:', e);
    }
  };
  bluetoothLyricsSwitch.addEventListener('change', () => {
    window.AuraPreferences.set({ bluetoothLyrics: bluetoothLyricsSwitch.checked });
    window.syncBluetoothLyricsPreference();
  });
  window.syncBluetoothLyricsPreference();
  document.getElementById('btnNotificationSettings').addEventListener('click', () => {
    if (window.AndroidBridge?.openNotificationSettings) window.AndroidBridge.openNotificationSettings();
    else toast('请在 Android 应用内打开系统通知设置');
  });
  document.getElementById('btnRefreshDiagnostics').addEventListener('click', refreshSystemSettings);
  window.addEventListener('focus', refreshSystemSettings);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSystemSettings(); });
  window.onNativeKeyboardChanged = visible => {
    document.documentElement.classList.toggle('keyboard-open', visible);
    if (!visible) positionSearchResults();
  };
  setPlayMode(state.playMode, false);
  document.documentElement.classList.toggle('no-track', !state.currentTrack);
  refreshSystemSettings();

  // Initialize CeruMusic Engine
  async function initEngine() {
    try {
      syncAllQualityBadges();

      syncPluginUI();
      updatePlayState(false);

      // Restore Library subtab
      const savedLibraryTab = localStorage.getItem('jelly_library_subtab') || 'playlists';
      setLibraryTab(savedLibraryTab);

      // Restore active view (discover, search, library, settings)
      const savedView = localStorage.getItem('jelly_active_view');
      if (savedView && el.views[savedView] && savedView !== 'discover') {
        switchView(savedView);
      }

      // Restore playback from native service if active, or restore last track in mini player
      const customCode = localStorage.getItem('jelly_custom_plugin_code');
      isPluginRestoring = !!customCode && !(window.MusicAPI && window.MusicAPI.initialized);
      syncPlaybackFromNative();
      if (state.currentTrack) {
        const savedQueueIndex = queueTrackIndex(state.currentTrack);
        if (state.queueIndex !== savedQueueIndex) {
          state.queueIndex = savedQueueIndex;
          saveQueueToStorage();
        }
        updateMiniPlayer(state.currentTrack);
        updateFullPlayer(state.currentTrack);
      }
      ensureCurrentTrackLyrics();

      // Restore opened playlist detail if user was viewing one
      const savedPlJson = localStorage.getItem('jelly_open_playlist');
      if (savedPlJson) {
        try {
          const p = JSON.parse(savedPlJson);
          if (p && p.ref) {
            openPlaylistDetail(p.ref, p.info || {}, false);
          }
        } catch (e) {}
      }

      // Restore full player if it was open
      if (localStorage.getItem('jelly_full_player_open') === 'true' && state.currentTrack) {
        openFullPlayer();
      }

      // Display compiled app version in Settings
      const appVer = getInstalledAppVersion();
      if (el.appVersionText) {
        el.appVersionText.textContent = appVer.startsWith('v') ? appVer : `v${appVer}`;
      }

      // The local interface is usable; optional network content must not gate update health.
      if (window.AuraStorage) window.AuraStorage.markHealthy(window.AuraStorageLaunchToken);

      // Check for App Release updates from GitHub
      setTimeout(() => {
        checkAppReleaseUpdate(false);
      }, 2200);

      // Plugin activation and its discovery requests may wait on the network indefinitely.
      // Restore them only after the local interface has finished booting and confirmed health.
      if (customCode) {
        try {
          await evalPluginCode(customCode, false);
        } catch (e) {
          console.warn('Failed to load custom plugin from storage:', e);
        } finally {
          isPluginRestoring = false;
          ensureCurrentTrackLyrics();
        }
      }

      // Load rank hot tracks, playlists and daily recommendations if plugin is initialized
      if (window.MusicAPI && window.MusicAPI.initialized) {
        ensureCurrentTrackLyrics();
        await loadDiscoverContent();
        // Check for sound source plugin updates automatically in background (matching CeruMusic logic)
        setTimeout(() => {
          checkActivePluginUpdate(false);
        }, 1200);
      }
    } catch (e) {
      console.error('Engine init error:', e);
    }
  }

  function showSectionRetry(container, label) {
    if (!container) return;
    container.innerHTML = '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'empty-state discover-retry-btn w-full py-4 px-3 rounded-2xl text-[13px] text-on-surface-variant flex items-center justify-center gap-1.5 cursor-pointer active-squish';
    btn.innerHTML = `<span class="material-symbols-outlined text-[16px]">refresh</span><span>${escapeHtml(label)}加载失败，点击重试</span>`;
    btn.addEventListener('click', () => {
      btn.disabled = true;
      loadDiscoverContent();
    });
    container.appendChild(btn);
  }

  async function loadDiscoverContent() {
    if (!window.MusicAPI || !window.MusicAPI.initialized) {
      syncPluginUI();
      return;
    }
    syncPluginUI();
    ensureCurrentTrackLyrics();

    // 1. Load personalized daily recommendations (30 tracks)
    generateDailyRecommendations();

    // 2. Load hot ranking songs independently
    async function loadRanks() {
      if (!el.discoverRankList) return;
      try {
        const res = await window.MusicAPI.search('热门', 'tx', 1, 8);
        const items = Array.isArray(res?.items) ? res.items : [];
        if (items.length === 0) {
          showSectionRetry(el.discoverRankList, '热歌榜');
          return;
        }
        el.discoverRankList.innerHTML = '';
        items.slice(0, 5).forEach((track, idx) => {
          const div = document.createElement('div');
          div.className = 'discover-track rank-track active-squish';
          div.setAttribute('role', 'button');
          div.tabIndex = 0;
          div.setAttribute('aria-label', '播放 ' + track.title);
          div.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); div.click(); } });
          const artists = track.metadata?.artists?.join(' / ') || track.subtitle || '未知歌手';
          const artwork = resolveTrackArtwork(track);
          const fallback = createFallbackCover(track.title, artists);
          div.innerHTML = `
            <span class="discover-rank">${String(idx + 1).padStart(2,'0')}</span>
            <img class="discover-track-cover" src="${escapeHtml(artwork)}" alt="" onerror="this.onerror=null;this.src='${fallback}'" />
            <div class="discover-track-copy"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(artists)}</span></div>
            <span class="material-symbols-outlined discover-track-play" aria-hidden="true">play_arrow</span>
          `;
          div.addEventListener('click', () => {
            setQueue(items, idx, '全网热歌榜单');
            playTrack(track);
          });
          el.discoverRankList.appendChild(div);
        });
      } catch (e) {
        console.error('Discover error:', e);
        showSectionRetry(el.discoverRankList, '热歌榜');
      }
    }

    // 3. Load Discover Playlists independently
    async function loadPlaylists() {
      if (!el.discoverPlaylists) return;
      try {
        const plRes = await window.MusicAPI.getPlaylists('tx', 1, 6);
        const plItems = Array.isArray(plRes?.items) ? plRes.items : [];
        if (plItems.length === 0) {
          showSectionRetry(el.discoverPlaylists, '推荐歌单');
          return;
        }
        el.discoverPlaylists.innerHTML = '';
        plItems.slice(0, 6).forEach(pl => {
          const card = createPlaylistCard(pl, () => {
            openPlaylistDetail(pl.ref, {
              title: pl.title,
              author: pl.subtitle || pl.playlist?.author || '精选推荐',
              artworkUrl: pl.playlist?.artworkUrl || pl.artworkUrl,
              trackCount: pl.playlist?.trackCount
            });
          });
          el.discoverPlaylists.appendChild(card);
        });
      } catch (e) {
        console.error('Discover playlists error:', e);
        showSectionRetry(el.discoverPlaylists, '推荐歌单');
      }
    }

    await Promise.allSettled([loadRanks(), loadPlaylists()]);
  }
  window.loadDiscoverContent = loadDiscoverContent;
  document.getElementById('btnRefreshRanks').addEventListener('click', async e => {
    const button = e.currentTarget;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try { await loadDiscoverContent(); }
    finally { button.disabled = false; button.removeAttribute('aria-busy'); }
  });

  // Start initialization
  initEngine();
})();
