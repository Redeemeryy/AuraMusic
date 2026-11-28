package com.jelly.audio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Binder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.os.ResultReceiver
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.MediaDescriptionCompat
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.RatingCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.MediaBrowserServiceCompat
import androidx.media.app.NotificationCompat.MediaStyle
import androidx.media.session.MediaButtonReceiver
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import android.os.PowerManager
import android.net.wifi.WifiManager
import androidx.media3.exoplayer.DefaultLoadControl
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import org.json.JSONObject
import org.json.JSONArray
import java.net.URL
import java.util.concurrent.TimeUnit

class MusicService : MediaBrowserServiceCompat() {

    private val binder = LocalBinder()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null
    private var mediaSession: MediaSessionCompat? = null
    private val scope = CoroutineScope(Dispatchers.Main)
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var isForegroundServiceStarted = false
    val sessionActive: Boolean get() = mediaSession?.isActive == true
    val foregroundActive: Boolean get() = isForegroundServiceStarted
    private var artworkGeneration = 0
    private val playbackLyrics = PlaybackLyrics()
    private var usesNativeLyricTimeline = false
    val bluetoothLyricsEnabled: Boolean get() = playbackLyrics.enabled

    private data class PreparedTrack(val url: String, val trackJson: String, val key: String)

    private val preparedTracks = ArrayDeque<PreparedTrack>()
    private val urlCache = object : LinkedHashMap<String, String>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>?): Boolean = size > 24
    }
    private var queueMirrorJson: String? = null
    private var currentLyricTrackKey: String = ""
    private var currentTrackUrl: String? = null
    private var pendingWebAdvance: Runnable? = null
    private var consecutiveAutonomousErrors: Int = 0
    private val webControllerAvailable: Boolean
        get() = MainActivity.instance != null && onTrackCompletedListener != null

    private fun acquireLocks() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "JellyAudio:PlaybackWakeLock")
                wakeLock?.setReferenceCounted(false)
            }
            // Always re-acquire to refresh the timeout (e.g. upgrading from a shorter resolve lock).
            wakeLock?.acquire(2 * 3600 * 1000L)
            if (wifiLock == null) {
                val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
                // Use standard WIFI_MODE_FULL instead of deprecated high-perf mode to prevent Wi-Fi modem thermal heating
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL, "JellyAudio:WifiLock")
                wifiLock?.setReferenceCounted(false)
            }
            if (wifiLock?.isHeld != true) {
                wifiLock?.acquire()
            }
        } catch (e: Exception) {
            android.util.Log.w("JellyAudio", "Failed to acquire wake/wifi locks: ${e.message}")
        }
    }

    private fun releaseLocks() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
            if (wifiLock?.isHeld == true) {
                wifiLock?.release()
            }
        } catch (e: Exception) {
            android.util.Log.w("JellyAudio", "Failed to release wake/wifi locks: ${e.message}")
        }
    }

    @Volatile var cachedDuration: Int = 0
    @Volatile var cachedPosition: Int = 0

    var currentTrackJson: String? = null
    var isPlaying: Boolean = false
        private set
    @Volatile var isPlayDesired: Boolean = false
        private set
    var isCurrentFav: Boolean = false
        private set
    var currentTrackId: String = ""
        private set

    fun hasTrack(): Boolean = currentTrackJson != null

    val currentDuration: Int
        get() = cachedDuration

    val currentPosition: Int
        get() {
            return if (Looper.myLooper() == Looper.getMainLooper()) {
                val pos = player?.currentPosition?.toInt() ?: cachedPosition
                cachedPosition = pos
                pos
            } else {
                cachedPosition
            }
        }

    var onStateChangedListener: ((Boolean) -> Unit)? = null
    var onTrackCompletedListener: (() -> Unit)? = null


    companion object {
        const val CHANNEL_ID = "aura_audio_playback_v3"
        const val NOTIFICATION_ID = 1001

        const val ACTION_PLAY = "com.auramusic.app.ACTION_PLAY"
        const val ACTION_PAUSE = "com.auramusic.app.ACTION_PAUSE"
        const val ACTION_PREV = "com.auramusic.app.ACTION_PREV"
        const val ACTION_NEXT = "com.auramusic.app.ACTION_NEXT"
        const val ACTION_FAV = "com.auramusic.app.ACTION_FAV"
        const val ACTION_LYRIC = "com.auramusic.app.ACTION_LYRIC"
        const val ACTION_STOP = "com.auramusic.app.ACTION_STOP"
    }

    inner class LocalBinder : Binder() {
        fun getService(): MusicService = this@MusicService
    }

    override fun onBind(intent: Intent?): IBinder? {
        val action = intent?.action
        return if ("com.vivo.musicwidgetmix.support.service" == action) {
            // The framework browser service only returns its Binder for the standard action.
            super.onBind(Intent(intent).setAction(MediaBrowserServiceCompat.SERVICE_INTERFACE))
        } else if (MediaBrowserServiceCompat.SERVICE_INTERFACE == action) {
            super.onBind(intent)
        } else {
            binder
        }
    }

    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot {
        val extras = Bundle().apply {
            putBoolean("android.service.media.extra.RECENT", true)
            putBoolean("android.service.media.extra.OFFLINE", true)
            putBoolean("vivomusicmix.media.metadata.SUPPORT_FAVORITE", true)
            putBoolean("support_atomic_notification", true)
            putBoolean("supportAtomIsland", true)
            putBoolean("SUPPORT_ISLAND", true)
            putBoolean("vivo_superx_notification", true)
            putBoolean("vivo.liveNotification.support", true)
        }
        return BrowserRoot("root_media_id", extras)
    }

    override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaBrowserCompat.MediaItem>>) {
        val items = mutableListOf<MediaBrowserCompat.MediaItem>()
        if (currentTrackJson != null) {
            try {
                val json = JSONObject(currentTrackJson!!)
                val title = json.optString("title", currentSongTitle)
                val artist = json.optString("artist", currentArtistName)
                val desc = MediaDescriptionCompat.Builder()
                    .setMediaId("current_playing_track")
                    .setTitle(title)
                    .setSubtitle(artist)
                    .setDescription("果冻音乐")
                    .build()
                items.add(MediaBrowserCompat.MediaItem(desc, MediaBrowserCompat.MediaItem.FLAG_PLAYABLE))
            } catch (ignored: Exception) {}
        }
        result.sendResult(items)
    }

    override fun onCreate() {
        super.onCreate()
        playbackLyrics.setEnabled(getSharedPreferences("playback", Context.MODE_PRIVATE).getBoolean("bluetoothLyrics", false))
        createNotificationChannel()
        initMediaSession()
        mediaSession?.sessionToken?.let { token ->
            sessionToken = token
        }
        updateMediaSessionState(PlaybackStateCompat.STATE_NONE, 0)
        initExoPlayer()
        // WebView's JavascriptInterface runs off the player thread and reads this
        // snapshot. Keep it fresh even when playback has no state transitions.
        scope.launch {
            while (isActive) {
                cachedPosition = player?.currentPosition?.coerceAtLeast(0L)?.toInt() ?: 0
                if (usesNativeLyricTimeline && isPlaying) syncNativeLyric(cachedPosition.toLong())
                delay(250L)
            }
        }
    }

    @androidx.annotation.OptIn(markerClass = [androidx.media3.common.util.UnstableApi::class])
    private fun initExoPlayer() {
        val okHttpClient = OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .followRedirects(true)
            .build()

        val dataSourceFactory = OkHttpDataSource.Factory(okHttpClient)
            .setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

        val mediaSourceFactory = DefaultMediaSourceFactory(dataSourceFactory)
            .setLoadErrorHandlingPolicy(androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy(3))

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                /* minBufferMs = */ 30_000,
                /* maxBufferMs = */ 120_000,
                /* bufferForPlaybackMs = */ 1_500,
                /* bufferForPlaybackAfterRebufferMs = */ 3_000
            )
            .setPrioritizeTimeOverSizeThresholds(true)
            .setBackBuffer(15_000, true)
            .build()

        val audioAttributes = AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .setUsage(C.USAGE_MEDIA)
            .build()

        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(mediaSourceFactory)
            .setLoadControl(loadControl)
            .setAudioAttributes(audioAttributes, true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .setHandleAudioBecomingNoisy(true)
            .build().apply {
                addListener(object : Player.Listener {
                    override fun onIsPlayingChanged(playing: Boolean) {
                        val stateNow = player?.playbackState ?: Player.STATE_IDLE
                        if (MediaControlPolicy.classifyIsPlayingChange(playing, isPlayDesired, stateNow) == BufferingTransition.KEEP_BUFFERING) {
                            this@MusicService.isPlaying = false
                            val pos = currentPosition.toLong()
                            cachedPosition = pos.toInt()
                            updateMediaSessionState(PlaybackStateCompat.STATE_BUFFERING, pos)
                            return
                        }
                        if (this@MusicService.isPlaying != playing) {
                            this@MusicService.isPlaying = playing
                            if (playing) {
                                consecutiveAutonomousErrors = 0
                                acquireLocks()
                            } else if (pendingWebAdvance == null) {
                                releaseLocks()
                            }
                            val pos = currentPosition.toLong()
                            cachedPosition = pos.toInt()
                            syncNativeLyric(pos)
                            refreshMetadata()
                            updateMediaSessionState(
                                if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                                pos
                            )
                            postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, playing)
                            onStateChangedListener?.invoke(playing)
                        }
                    }

                    override fun onPlaybackStateChanged(playbackState: Int) {
                        when (playbackState) {
                            Player.STATE_BUFFERING -> {
                                android.util.Log.d("JellyAudio", "ExoPlayer buffering...")
                            }
                            Player.STATE_READY -> {
                                if (!isPlayDesired && player?.playWhenReady == true) {
                                    player?.pause()
                                    return
                                }
                                consecutiveAutonomousErrors = 0
                                val dur = duration.toInt()
                                if (dur > 0 && cachedDuration != dur) {
                                    cachedDuration = dur
                                    refreshMetadata()
                                }
                            }
                            Player.STATE_ENDED -> {
                                this@MusicService.isPlaying = false
                                if (webControllerAvailable) {
                                    this@MusicService.isPlayDesired = true
                                    acquireResolveLock()
                                    refreshMetadata()
                                    updateMediaSessionState(PlaybackStateCompat.STATE_BUFFERING, currentDuration.toLong())
                                    scheduleWebAdvanceWatchdog(MediaControlPolicy.ADVANCE_WATCHDOG_MS, "track_ended")
                                    onStateChangedListener?.invoke(false)
                                    onTrackCompletedListener?.invoke()
                                } else if (!playAutonomousNext()) {
                                    this@MusicService.isPlayDesired = false
                                    refreshMetadata()
                                    releaseLocks()
                                    updateMediaSessionState(PlaybackStateCompat.STATE_PAUSED, currentDuration.toLong())
                                    postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, false)
                                    onStateChangedListener?.invoke(false)
                                }
                            }
                            else -> {}
                        }
                    }

                    override fun onPlayerError(error: PlaybackException) {
                        android.util.Log.e("JellyAudio", "ExoPlayer playback error: ${error.errorCodeName}", error)
                        this@MusicService.isPlaying = false
                        val failedTrackJson = currentTrackJson
                        if (webControllerAvailable && failedTrackJson != null) {
                            this@MusicService.isPlayDesired = true
                            acquireResolveLock()
                            refreshMetadata()
                            updateMediaSessionState(PlaybackStateCompat.STATE_BUFFERING, currentPosition.toLong())
                            scheduleWebAdvanceWatchdog(MediaControlPolicy.ERROR_WATCHDOG_MS, "player_error")
                            onStateChangedListener?.invoke(false)
                            MainActivity.instance?.postResolveRequest(failedTrackJson, "error")
                        } else {
                            consecutiveAutonomousErrors++
                            val recovered = consecutiveAutonomousErrors <= 3 && playAutonomousNext()
                            if (!recovered) {
                                this@MusicService.isPlayDesired = false
                                refreshMetadata()
                                releaseLocks()
                                updateMediaSessionState(PlaybackStateCompat.STATE_PAUSED, currentPosition.toLong())
                                postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, false)
                                onStateChangedListener?.invoke(false)
                            }
                        }
                    }
                })
            }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "音乐播放与原子岛胶囊",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "正在播放音乐与vivo原子岛实时状态控制"
                setShowBadge(true)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setSound(null, null)
                enableVibration(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun acquireResolveLock(timeoutMs: Long = MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS) {
        val boundedTimeout = timeoutMs.coerceIn(1_000L, MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS)
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "JellyAudio:PlaybackWakeLock")
                wakeLock?.setReferenceCounted(false)
            }
            wakeLock?.acquire(boundedTimeout)
            if (wifiLock == null) {
                val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL, "JellyAudio:WifiLock")
                wifiLock?.setReferenceCounted(false)
            }
            if (wifiLock?.isHeld != true) {
                wifiLock?.acquire()
            }
        } catch (e: Exception) {
            android.util.Log.w("JellyAudio", "Failed to acquire resolve wake lock: ${e.message}")
        }
    }

    private fun cancelPendingWebAdvance() {
        pendingWebAdvance?.let { mainHandler.removeCallbacks(it) }
        pendingWebAdvance = null
    }

    private fun scheduleWebAdvanceWatchdog(timeoutMs: Long, reason: String) {
        cancelPendingWebAdvance()
        val watchdog = Runnable {
            if (pendingWebAdvance == null) return@Runnable
            pendingWebAdvance = null
            android.util.Log.w("JellyAudio", "Web advance watchdog triggered ($reason) after ${timeoutMs}ms")
            if (!playAutonomousNext()) {
                isPlayDesired = false
                refreshMetadata()
                releaseLocks()
                updateMediaSessionState(PlaybackStateCompat.STATE_PAUSED, currentPosition.toLong())
                postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, false)
                onStateChangedListener?.invoke(false)
            }
        }
        pendingWebAdvance = watchdog
        mainHandler.postDelayed(watchdog, timeoutMs)
    }

    private fun ensureForegroundForControlAction(action: String?) {
        if (!isForegroundServiceStarted && action in listOf(
                ACTION_PLAY, ACTION_PAUSE, ACTION_NEXT, ACTION_PREV, ACTION_FAV, ACTION_LYRIC, Intent.ACTION_MEDIA_BUTTON
            )
        ) {
            postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, isPlaying || isPlayDesired, forceForeground = true)
        }
    }

    private fun skipFromSystem(action: String) {
        val activity = MainActivity.instance
        if (activity != null) {
            isPlayDesired = true
            acquireResolveLock()
            if (action == "next" || action == "prev") {
                scheduleWebAdvanceWatchdog(MediaControlPolicy.ADVANCE_WATCHDOG_MS, "skip_$action")
            }
            activity.postMediaEvent(action)
            return
        }
        when (action) {
            "next" -> {
                if (!playAutonomousNext(allowLoopReplay = false)) {
                    playAutonomousNext(allowLoopReplay = true)
                }
            }
            "prev" -> {
                playAutonomousRelative(-1)
            }
            "toggle" -> {
                if (isPlaying) {
                    pause()
                } else {
                    val curKey = extractTrackKey(currentTrackJson)
                    val url = currentTrackUrl ?: if (curKey.isNotEmpty()) urlCache[curKey] else null
                    val trackJson = currentTrackJson
                    if (!url.isNullOrBlank() && !trackJson.isNullOrBlank()) {
                        play(url, trackJson, fromWeb = false)
                    } else {
                        playAutonomousNext()
                    }
                }
            }
        }
    }

    private fun handleMediaKeyEvent(event: android.view.KeyEvent?): Boolean {
        if (event == null) return false
        if (event.action != android.view.KeyEvent.ACTION_DOWN) return true
        return when (MediaControlPolicy.resolveMediaKey(
            event.keyCode,
            isPlaying,
            isPlayDesired,
            player?.playWhenReady == true
        )) {
            MediaButtonAction.PAUSE -> {
                pause()
                true
            }
            MediaButtonAction.PLAY -> {
                resume()
                true
            }
            MediaButtonAction.NEXT -> {
                skipFromSystem("next")
                true
            }
            MediaButtonAction.PREV -> {
                skipFromSystem("prev")
                true
            }
            MediaButtonAction.STOP -> {
                stopPlayback()
                true
            }
            MediaButtonAction.NONE -> false
        }
    }

    private fun initMediaSession() {
        val sessionIntent = PendingIntent.getActivity(
            this, 1001,
            Intent(this, MainActivity::class.java).apply {
                action = "com.jelly.audio.ACTION_OPEN_PLAYER"
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("OPEN_FULL_PLAYER", true)
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val mbrComponent = ComponentName(this, MediaButtonReceiver::class.java)
        val mbrIntent = PendingIntent.getBroadcast(
            this, 0,
            Intent(Intent.ACTION_MEDIA_BUTTON, null, this, MediaButtonReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        mediaSession = MediaSessionCompat(this, "JellyAudioSession", mbrComponent, mbrIntent).apply {
            setRatingType(RatingCompat.RATING_HEART)
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() { resume() }
                override fun onPause() { pause() }
                override fun onSkipToNext() { skipFromSystem("next") }
                override fun onSkipToPrevious() { skipFromSystem("prev") }
                override fun onSeekTo(pos: Long) { seekTo(pos.toInt()) }
                override fun onStop() { stopPlayback() }
                override fun onSetRating(rating: RatingCompat?) {
                    android.util.Log.d("JellyAudio", "onSetRating: $rating (hasHeart=${rating?.hasHeart()})")
                    handleFavoriteChange(rating?.hasHeart())
                }
                override fun onSetRating(rating: RatingCompat?, extras: Bundle?) {
                    android.util.Log.d("JellyAudio", "onSetRating with extras: $rating, extras=$extras")
                    handleFavoriteChange(rating?.hasHeart())
                }
                override fun onCustomAction(action: String?, extras: Bundle?) {
                    android.util.Log.d("JellyAudio", "onCustomAction: $action, extras=$extras")
                    when (action) {
                        ACTION_FAV, "favorite", "like", "fav", "vivomusicmix.media.action.FAVORITE", "action_favorite", "com.vivo.action.FAVORITE", "vivo.intent.action.FAVORITE", "ACTION_FAV", "com.vivo.media.FAVORITE" -> {
                            val req = extras?.let {
                                if (it.containsKey("isFavorite")) it.getBoolean("isFavorite")
                                else if (it.containsKey("favorite")) it.getBoolean("favorite")
                                else null
                            }
                            handleFavoriteChange(req)
                        }
                        ACTION_LYRIC, "lyric" -> MainActivity.instance?.postMediaEvent("lyric")
                    }
                }
                override fun onCommand(command: String?, args: Bundle?, cb: ResultReceiver?) {
                    android.util.Log.d("JellyAudio", "onCommand: $command, args=$args")
                    when (command) {
                        ACTION_FAV, "favorite", "like", "fav", "vivomusicmix.media.action.FAVORITE", "action_favorite", "com.vivo.action.FAVORITE", "vivo.intent.action.FAVORITE", "ACTION_FAV", "com.vivo.media.FAVORITE" -> {
                            val req = args?.let {
                                if (it.containsKey("isFavorite")) it.getBoolean("isFavorite")
                                else if (it.containsKey("favorite")) it.getBoolean("favorite")
                                else null
                            }
                            handleFavoriteChange(req)
                        }
                    }
                }
                override fun onMediaButtonEvent(mediaButtonEvent: Intent?): Boolean {
                    val keyEvent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        mediaButtonEvent?.getParcelableExtra(Intent.EXTRA_KEY_EVENT, android.view.KeyEvent::class.java)
                    } else {
                        @Suppress("DEPRECATION")
                        mediaButtonEvent?.getParcelableExtra(Intent.EXTRA_KEY_EVENT)
                    }
                    if (handleMediaKeyEvent(keyEvent)) return true
                    return super.onMediaButtonEvent(mediaButtonEvent)
                }
            }, android.os.Handler(Looper.getMainLooper()))
            setFlags(
                MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS or
                MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
            )
            setSessionActivity(sessionIntent)
            isActive = true
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureForegroundForControlAction(intent?.action)
        MediaButtonReceiver.handleIntent(mediaSession, intent)
        when (intent?.action) {
            ACTION_PLAY -> resume()
            ACTION_PAUSE -> pause()
            ACTION_NEXT -> skipFromSystem("next")
            ACTION_PREV -> skipFromSystem("prev")
            ACTION_FAV, "vivomusicmix.media.action.FAVORITE", "action_favorite" -> {
                val req = intent.extras?.let {
                    if (it.containsKey("isFavorite")) it.getBoolean("isFavorite")
                    else if (it.containsKey("favorite")) it.getBoolean("favorite")
                    else null
                }
                handleFavoriteChange(req)
            }
            ACTION_LYRIC -> MainActivity.instance?.postMediaEvent("lyric")
            ACTION_STOP -> stopPlayback()
        }
        return START_NOT_STICKY
    }

    fun handleFavoriteChange(targetState: Boolean? = null) {
        val newFav = targetState ?: !isCurrentFav
        android.util.Log.d("JellyAudio", "handleFavoriteChange: current=$isCurrentFav -> newFav=$newFav")
        updateFavoriteState(newFav)
        MainActivity.instance?.let { activity ->
            activity.runOnUiThread {
                activity.evaluateJavascript("if (window.onNativeFavoriteChanged) { window.onNativeFavoriteChanged($newFav); } else if (window.dispatchMediaEvent) { window.dispatchMediaEvent('fav'); }")
            }
        }
    }

    fun buildMetadata(
        title: String,
        artist: String,
        coverBitmap: Bitmap?,
        isFav: Boolean,
        durationMs: Long,
        lyricSubtitle: String? = null
    ): MediaMetadataCompat {
        val heartRating = RatingCompat.newHeartRating(isFav)
        val subtitle = lyricSubtitle ?: artist
        // AVRCP readers consume TITLE/ARTIST. Keep DISPLAY_TITLE and our notification
        // title as the song name while compatible car displays receive the current line.
        val remoteText = playbackLyrics.remoteText(title, artist, isPlaying, lastLyricLine)
        val builder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, currentTrackId.ifEmpty { "current_track_id" })
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, remoteText.title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, remoteText.artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "灵音")
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, subtitle)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_DESCRIPTION, subtitle)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durationMs)
            .putRating(MediaMetadataCompat.METADATA_KEY_USER_RATING, heartRating)
            .putRating(MediaMetadataCompat.METADATA_KEY_RATING, heartRating)
            .putLong("vivomusicmix.media.metadata.support_event", -1L)
            .putLong("vivomusicmix.media.metadata.cast_state", 0L)
            .putLong("vivomusicmix.media.metadata.LOOP_MODE", 0L)
            .putString("vivo.music.isFavorite", isFav.toString())
            .putLong("vivo.music.favorite", if (isFav) 1L else 0L)
            .putString("isFavorite", isFav.toString())
            .putLong("isFavorite", if (isFav) 1L else 0L)

        if (lastLyricLine.isNotEmpty()) {
            builder.putString("android.media.metadata.LYRIC", lastLyricLine)
            builder.putString("lyric", lastLyricLine)
        }

        if (coverBitmap != null) {
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, coverBitmap)
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, coverBitmap)
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, coverBitmap)
        }
        return builder.build()
    }

    private fun extractTrackKey(json: JSONObject?): String {
        if (json == null) return ""
        val ref = json.optJSONObject("ref")
        val provider = ref?.optString("providerId", "")?.ifBlank { json.optString("source", "") }
            ?: json.optString("source", "")
        val id = ref?.optString("id", "")?.ifBlank { json.optString("id", "") }
            ?: json.optString("id", "")
        return MediaControlPolicy.trackKey(provider, id)
    }

    private fun extractTrackKey(rawJson: String?): String {
        if (rawJson.isNullOrBlank()) return ""
        val json = try { JSONObject(rawJson) } catch (_: Exception) { return "" }
        return extractTrackKey(json)
    }

    private fun updateQueueMirrorIndex(index: Int) {
        val raw = queueMirrorJson ?: return
        if (index < 0) return
        try {
            val mirror = JSONObject(raw)
            mirror.put("index", index)
            queueMirrorJson = mirror.toString()
        } catch (_: Exception) {}
    }

    fun setQueueMirror(json: String) {
        if (json.isBlank()) return
        try {
            JSONObject(json)
            queueMirrorJson = json
        } catch (e: Exception) {
            android.util.Log.w("JellyAudio", "Ignoring invalid queue mirror JSON: ${e.message}")
        }
    }

    fun prepareNextTrack(url: String, trackJson: String, forLyricTrackKey: String) {
        if (url.isBlank() || trackJson.isBlank()) return
        if (forLyricTrackKey.isBlank() || forLyricTrackKey != currentLyricTrackKey) return
        val key = extractTrackKey(trackJson)
        if (key.isNotEmpty()) {
            urlCache[key] = url
            val existingIdx = preparedTracks.indexOfFirst { it.key == key }
            if (existingIdx >= 0) {
                preparedTracks[existingIdx] = PreparedTrack(url, trackJson, key)
                return
            }
        }
        while (preparedTracks.size >= MediaControlPolicy.MAX_PREPARED_TRACKS) {
            preparedTracks.removeFirst()
        }
        preparedTracks.addLast(PreparedTrack(url, trackJson, key))
    }

    private fun findTrackIndexInMirror(tracks: JSONArray?, preferredIndex: Int, targetKey: String): Int {
        if (tracks == null || tracks.length() == 0) return -1
        val size = tracks.length()
        if (targetKey.isEmpty()) {
            return if (preferredIndex in 0 until size) preferredIndex else -1
        }
        if (preferredIndex in 0 until size) {
            val candidate = tracks.optJSONObject(preferredIndex)
            if (extractTrackKey(candidate) == targetKey) return preferredIndex
        }
        for (i in 0 until size) {
            if (extractTrackKey(tracks.optJSONObject(i)) == targetKey) return i
        }
        return if (preferredIndex in 0 until size) preferredIndex else -1
    }

    private fun playAutonomousNext(allowLoopReplay: Boolean = true): Boolean {
        val mirror = queueMirrorJson?.let { try { JSONObject(it) } catch (_: Exception) { null } }
        val mode = mirror?.optString("mode", "sequence")?.ifBlank { "sequence" } ?: "sequence"
        val tracks = mirror?.optJSONArray("tracks")
        val size = tracks?.length() ?: 0
        val currentKey = extractTrackKey(currentTrackJson)
        val currentIndex = findTrackIndexInMirror(tracks, mirror?.optInt("index", -1) ?: -1, currentKey)

        if (mode == "loop" && allowLoopReplay) {
            val replayUrl = currentTrackUrl ?: if (currentKey.isNotEmpty()) urlCache[currentKey] else null
            val replayJson = currentTrackJson
            if (!replayUrl.isNullOrBlank() && !replayJson.isNullOrBlank()) {
                play(replayUrl, replayJson, fromWeb = false)
                return true
            }
            if (player != null && player!!.mediaItemCount > 0) {
                cancelPendingWebAdvance()
                isPlayDesired = true
                acquireLocks()
                player?.seekTo(0)
                player?.play()
                return true
            }
            return false
        }

        val effectiveMode = if (!allowLoopReplay && mode == "loop") "sequence" else mode
        val expectedNextIndex = MediaControlPolicy.nextQueueIndex(effectiveMode, currentIndex, size)
        val expectedNextKey = if (expectedNextIndex in 0 until size) {
            extractTrackKey(tracks?.optJSONObject(expectedNextIndex))
        } else ""

        // 1. Prefer a prefetched track matching the expected next key (or any prepared track in shuffle / empty mirror)
        if (preparedTracks.isNotEmpty()) {
            val matchIdx = if (size == 0) {
                0
            } else {
                preparedTracks.indexOfFirst {
                    MediaControlPolicy.preparedMatchesNext(effectiveMode, it.key, expectedNextKey)
                }
            }
            if (matchIdx >= 0) {
                val prepared = preparedTracks.removeAt(matchIdx)
                val targetIndex = findTrackIndexInMirror(tracks, expectedNextIndex, prepared.key)
                if (targetIndex >= 0) updateQueueMirrorIndex(targetIndex)
                play(prepared.url, prepared.trackJson, fromWeb = false)
                return true
            }
        }

        // 2. Fall back to relative lookup through queue mirror + urlCache
        return playAutonomousRelative(1)
    }

    private fun playAutonomousRelative(stepDirection: Int): Boolean {
        val mirror = queueMirrorJson?.let { try { JSONObject(it) } catch (_: Exception) { null } } ?: return false
        val tracks = mirror.optJSONArray("tracks") ?: return false
        val size = tracks.length()
        if (size <= 0) return false

        val currentKey = extractTrackKey(currentTrackJson)
        val currentIndex = findTrackIndexInMirror(tracks, mirror.optInt("index", -1), currentKey)
        val firstIndex = if (stepDirection < 0) {
            MediaControlPolicy.previousQueueIndex(currentIndex, size)
        } else {
            MediaControlPolicy.nextQueueIndex("sequence", currentIndex, size)
        }
        if (firstIndex !in 0 until size) return false

        val dir = if (stepDirection < 0) -1 else 1
        for (offset in 0 until size) {
            val idx = ((firstIndex + offset * dir) % size + size) % size
            if (size > 1 && idx == currentIndex) continue
            val trackObj = tracks.optJSONObject(idx) ?: continue
            val key = extractTrackKey(trackObj)
            if (key.isEmpty()) continue

            val preparedIdx = preparedTracks.indexOfFirst { it.key == key }
            if (preparedIdx >= 0) {
                val prepared = preparedTracks.removeAt(preparedIdx)
                updateQueueMirrorIndex(idx)
                play(prepared.url, prepared.trackJson, fromWeb = false)
                return true
            }

            val cachedUrl = urlCache[key]
            if (!cachedUrl.isNullOrBlank()) {
                val trackInfoJson = buildTrackInfoFromWebTrack(trackObj)
                updateQueueMirrorIndex(idx)
                play(cachedUrl, trackInfoJson, fromWeb = false)
                return true
            }
        }
        return false
    }

    private fun buildTrackInfoFromWebTrack(track: JSONObject): String {
        val ref = track.optJSONObject("ref")
        val providerId = ref?.optString("providerId", "")?.ifBlank { track.optString("source", "tx") }
            ?.ifBlank { "tx" } ?: track.optString("source", "tx").ifBlank { "tx" }
        val id = ref?.optString("id", "")?.ifBlank { track.optString("id", "") }
            ?: track.optString("id", "")
        val title = track.optString("title", "未知曲目").ifBlank { "未知曲目" }
        val metadata = track.optJSONObject("metadata")

        val artistsList = mutableListOf<String>()
        val artistsArr = metadata?.optJSONArray("artists")
        if (artistsArr != null) {
            for (i in 0 until artistsArr.length()) {
                val name = artistsArr.optString(i, "").trim()
                if (name.isNotEmpty()) artistsList.add(name)
            }
        }
        val artist = if (artistsList.isNotEmpty()) {
            artistsList.joinToString(" / ")
        } else {
            track.optString("subtitle", "").trim().ifEmpty { "未知艺术家" }
        }

        val coverCandidates = listOf(
            metadata?.optString("artworkUrl", ""),
            track.optString("artworkUrl", ""),
            track.optJSONObject("song")?.optString("img", ""),
            track.optJSONObject("data")?.optJSONObject("song")?.optString("img", ""),
            track.optJSONObject("data")?.optString("album_img", ""),
            track.optJSONObject("raw")?.optString("img", ""),
            track.optJSONObject("raw")?.optString("pic", "")
        )
        var coverUrl = coverCandidates.firstOrNull { !it.isNullOrBlank() }?.trim().orEmpty()
        if (coverUrl.startsWith("http://")) {
            coverUrl = "https://" + coverUrl.substring(7)
        }

        val durationMs = metadata?.optInt("durationMs", 0) ?: track.optInt("duration", 0)
        val lyricKey = JSONArray().apply {
            put(providerId)
            put(id.ifEmpty { title })
            put("native-${SystemClock.elapsedRealtime()}")
        }.toString()

        val out = JSONObject().apply {
            put("id", id)
            put("ref", ref ?: JSONObject().put("id", id).put("providerId", providerId))
            put("subtitle", track.optString("subtitle", artist))
            if (metadata != null) put("metadata", metadata)
            put("title", title)
            put("artist", artist)
            put("coverUrl", coverUrl)
            put("duration", durationMs.coerceAtLeast(0))
            put("isFavorite", track.optBoolean("isFavorite", false))
            put("bluetoothLyrics", playbackLyrics.enabled)
            put("lyricTrackKey", lyricKey)
        }
        return out.toString()
    }

    fun play(url: String, trackInfoJson: String, fromWeb: Boolean = true) {
        cancelPendingWebAdvance()
        if (fromWeb) {
            preparedTracks.clear()
            consecutiveAutonomousErrors = 0
        }
        currentTrackJson = trackInfoJson
        currentTrackUrl = url
        val json = try { JSONObject(trackInfoJson) } catch (e: Exception) { JSONObject() }
        val title = json.optString("title", "未知曲目")
        val artist = json.optString("artist", "未知艺术家")
        val coverUrl = json.optString("coverUrl", "")
        val durationMs = json.optInt("duration", 0)
        currentTrackId = json.optString("id", "")
        if (currentTrackId.isEmpty()) {
            val ref = json.optJSONObject("ref")
            if (ref != null) currentTrackId = ref.optString("id", "")
        }
        if (currentTrackId.isEmpty()) {
            currentTrackId = "${title}_${artist}".hashCode().toString()
        }
        val trackCacheKey = extractTrackKey(json)
        if (trackCacheKey.isNotEmpty() && url.isNotBlank()) {
            urlCache[trackCacheKey] = url
        }
        cachedDuration = durationMs.coerceAtLeast(0)
        cachedPosition = 0
        isCurrentFav = json.optBoolean("isFavorite", false)

        currentSongTitle = title
        currentArtistName = artist
        lastLyricLine = ""
        usesNativeLyricTimeline = json.has("lyricTrackKey")
        val lyricTrackKey = json.optString("lyricTrackKey", currentTrackId)
        currentLyricTrackKey = lyricTrackKey
        playbackLyrics.startTrack(lyricTrackKey)
        if (json.has("bluetoothLyrics")) setBluetoothLyricsEnabled(json.optBoolean("bluetoothLyrics", false))
        playbackLyrics.replaceTimeline(lyricTrackKey, parseLyricTimeline(json.optJSONArray("lyricsTimeline")))
        playbackLyrics.advance(0)
        lastLyricLine = playbackLyrics.currentLine
        currentCoverBitmap = null
        artworkGeneration++


        android.util.Log.d("JellyAudio", "MusicService play via ExoPlayer (fromWeb=$fromWeb): $url, title: $title, artist: $artist, duration: $durationMs, isFav: $isCurrentFav")

        isPlayDesired = true
        acquireLocks()
        updateMediaSessionState(PlaybackStateCompat.STATE_BUFFERING, 0)
        val initialMetadata = buildMetadata(title, artist, null, isCurrentFav, cachedDuration.toLong())
        mediaSession?.setMetadata(initialMetadata)

        player?.let { p ->
            val mediaItem = MediaItem.fromUri(url)
            p.setMediaItem(mediaItem)
            p.prepare()
            p.play()
        }

        updateNotification(title, artist, coverUrl, true)
        if (!fromWeb) {
            MainActivity.instance?.syncWebPlayback()
        }
    }

    fun updateFavoriteState(isFav: Boolean) {
        isCurrentFav = isFav
        mediaSession?.let { session ->
            val meta = buildMetadata(currentSongTitle, currentArtistName, currentCoverBitmap, isFav, currentDuration.toLong(), if (lastLyricLine.isNotEmpty()) lastLyricLine else null)
            session.setMetadata(meta)
            val bundle = Bundle().apply {
                putBoolean("isFavorite", isFav)
                putBoolean("favorite", isFav)
            }
            session.sendSessionEvent("vivomusicmix.media.action.FAVORITE", bundle)
        }
        val pos = currentPosition.toLong()
        updateMediaSessionState(
            if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
            pos
        )
        postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, isPlaying)
    }

    private var currentSongTitle: String = "未知曲目"
    private var currentArtistName: String = "未知艺术家"
    private var lastLyricLine: String = ""
    private var currentCoverBitmap: Bitmap? = null
    private var lastLyricNotifTime: Long = 0L

    fun setBluetoothLyricsEnabled(enabled: Boolean) {
        if (!playbackLyrics.setEnabled(enabled)) return
        getSharedPreferences("playback", Context.MODE_PRIVATE).edit().putBoolean("bluetoothLyrics", enabled).apply()
        currentTrackJson = currentTrackJson?.let {
            try { JSONObject(it).put("bluetoothLyrics", enabled).toString() } catch (_: Exception) { it }
        }
        if (currentTrackJson != null) {
            refreshMetadata()
            updateMediaSessionState(if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED, currentPosition.toLong())
        }
    }

    private fun parseLyricTimeline(rows: JSONArray?): List<TimedLyric> {
        if (rows == null) return emptyList()
        val lines = ArrayList<TimedLyric>(minOf(rows.length(), 10_000))
        for (index in 0 until minOf(rows.length(), 10_000)) {
            val row = rows.optJSONObject(index) ?: continue
            val seconds = row.optDouble("time", Double.NaN)
            if (!seconds.isFinite() || seconds < 0) continue
            val endSeconds = row.optDouble("endTime", Double.NaN)
            val endMs = if (endSeconds.isFinite() && endSeconds > seconds) (endSeconds * 1000).toLong() else null
            lines.add(TimedLyric((seconds * 1000).toLong(), row.optString("text", ""), endMs))
        }
        return lines
    }

    fun setLyricTimeline(trackKey: String, linesJson: String) {
        val rows = try { JSONArray(linesJson) } catch (_: Exception) { return }
        if (!playbackLyrics.replaceTimeline(trackKey, parseLyricTimeline(rows))) return
        usesNativeLyricTimeline = true
        currentTrackJson = currentTrackJson?.let {
            try { JSONObject(it).put("lyricsTimeline", rows).toString() } catch (_: Exception) { it }
        }
        syncNativeLyric(currentPosition.toLong())
    }

    private fun refreshMetadata() {
        if (currentTrackJson == null) return
        mediaSession?.setMetadata(buildMetadata(currentSongTitle, currentArtistName, currentCoverBitmap, isCurrentFav, currentDuration.toLong(), lastLyricLine.ifEmpty { null }))
    }

    private fun syncNativeLyric(positionMs: Long) {
        if (!usesNativeLyricTimeline || !playbackLyrics.advance(positionMs)) return
        publishLyric(playbackLyrics.currentLine)
    }

    fun updateCurrentLyric(lyric: String) {
        // Compatibility for older web assets; current assets hand over a complete
        // timeline and must not race the native player clock with WebView callbacks.
        if (usesNativeLyricTimeline) return
        publishLyric(lyric)
    }

    private fun publishLyric(lyric: String) {
        val cleanLyric = lyric.trim()
        if (cleanLyric == lastLyricLine) return
        lastLyricLine = cleanLyric

        try {
            refreshMetadata()

            // Update notification subtitle throttled to avoid excessive SystemUI IPC overhead & heating
            val now = SystemClock.elapsedRealtime()
            if (currentTrackJson != null && (cleanLyric.isEmpty() || now - lastLyricNotifTime > 4000L)) {
                lastLyricNotifTime = now
                postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, isPlaying)
            }
        } catch (e: Exception) {
            android.util.Log.w("JellyAudio", "Failed to update Bluetooth lyric: ${e.message}")
        }
    }

    fun pause() {
        cancelPendingWebAdvance()
        isPlayDesired = false
        player?.pause()
        this.isPlaying = false
        refreshMetadata()
        releaseLocks()
        val pos = currentPosition.toLong()
        cachedPosition = pos.toInt()
        updateMediaSessionState(PlaybackStateCompat.STATE_PAUSED, pos)
        postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, false)
        onStateChangedListener?.invoke(false)
    }

    fun resume() {
        val p = player
        if (p == null || p.mediaItemCount == 0 || p.playbackState == Player.STATE_IDLE) {
            if (currentTrackJson != null) {
                skipFromSystem("toggle")
            }
            return
        }
        cancelPendingWebAdvance()
        isPlayDesired = true
        if (p.playbackState == Player.STATE_ENDED) {
            p.seekTo(0)
        }
        p.play()
        this.isPlaying = true
        syncNativeLyric(currentPosition.toLong())
        refreshMetadata()
        acquireLocks()
        val pos = currentPosition.toLong()
        cachedPosition = pos.toInt()
        updateMediaSessionState(PlaybackStateCompat.STATE_PLAYING, pos)
        postNotification(currentSongTitle, currentArtistName, currentCoverBitmap, true)
        onStateChangedListener?.invoke(true)
    }

    fun seekTo(positionMs: Int) {
        player?.seekTo(positionMs.toLong())
        cachedPosition = player?.currentPosition?.coerceAtLeast(0L)?.toInt() ?: positionMs.coerceAtLeast(0)
        syncNativeLyric(cachedPosition.toLong())
        updateMediaSessionState(
            if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
            cachedPosition.toLong()
        )
    }

    private fun stopPlayback() {
        cancelPendingWebAdvance()
        artworkGeneration++
        isPlayDesired = false
        player?.stop()
        player?.clearMediaItems()
        isPlaying = false
        playbackLyrics.startTrack("")
        lastLyricLine = ""
        usesNativeLyricTimeline = false
        refreshMetadata()
        releaseLocks()
        if (isForegroundServiceStarted) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            isForegroundServiceStarted = false
        }
        stopSelf()
    }

    private fun updateMediaSessionState(state: Int, pos: Long) {
        val speed = if (state == PlaybackStateCompat.STATE_PLAYING) 1.0f else 0.0f
        val favIcon = if (isCurrentFav) R.drawable.ic_notif_fav_active else R.drawable.ic_notif_fav
        val favBundle = Bundle().apply {
            putBoolean("isFavorite", isCurrentFav)
            putBoolean("favorite", isCurrentFav)
        }
        val customFavAction = PlaybackStateCompat.CustomAction.Builder(
            ACTION_FAV,
            if (isCurrentFav) "已收藏" else "收藏",
            favIcon
        ).setExtras(favBundle).build()

        val vivoMixFavAction = PlaybackStateCompat.CustomAction.Builder(
            "vivomusicmix.media.action.FAVORITE",
            if (isCurrentFav) "已收藏" else "收藏",
            favIcon
        ).setExtras(favBundle).build()

        val stateBuilder = PlaybackStateCompat.Builder()
            .setActions(
                PlaybackStateCompat.ACTION_PLAY or
                PlaybackStateCompat.ACTION_PAUSE or
                PlaybackStateCompat.ACTION_PLAY_PAUSE or
                PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
                PlaybackStateCompat.ACTION_SEEK_TO or
                PlaybackStateCompat.ACTION_SET_RATING or
                PlaybackStateCompat.ACTION_STOP
            )
            .addCustomAction(customFavAction)
            .addCustomAction(vivoMixFavAction)
            .setState(state, pos, speed, SystemClock.elapsedRealtime())
        mediaSession?.setPlaybackState(stateBuilder.build())
    }

    private fun refreshNotificationState(playing: Boolean) {
        val json = try { JSONObject(currentTrackJson ?: "{}") } catch (e: Exception) { JSONObject() }
        val title = json.optString("title", currentSongTitle)
        val artist = json.optString("artist", currentArtistName)
        val coverUrl = json.optString("coverUrl", "")
        updateNotification(title, artist, coverUrl, playing)
    }

    private fun updateNotification(title: String, artist: String, coverUrl: String, playing: Boolean) {
        currentSongTitle = title
        currentArtistName = artist

        if (currentCoverBitmap != null || coverUrl.isEmpty()) {
            postNotification(title, artist, currentCoverBitmap, playing)
            return
        }

        // Publish immediately; artwork must never delay the foreground notification.
        postNotification(title, artist, currentCoverBitmap, playing)
        val generation = artworkGeneration
        scope.launch {
            val bitmap = withContext(Dispatchers.IO) {
                try {
                    val connection = URL(coverUrl).openConnection().apply {
                        connectTimeout = 8000
                        readTimeout = 8000
                    }
                    connection.getInputStream().use { BitmapFactory.decodeStream(it) }
                } catch (e: Exception) {
                    null
                }
            }
            if (generation != artworkGeneration) return@launch
            currentCoverBitmap = bitmap

            val meta = buildMetadata(title, artist, bitmap, isCurrentFav, cachedDuration.toLong(), if (lastLyricLine.isNotEmpty()) lastLyricLine else null)
            mediaSession?.setMetadata(meta)

            postNotification(title, artist, bitmap, isPlaying)
        }
    }

    private fun serviceActionPendingIntent(requestCode: Int, action: String): PendingIntent {
        val intent = Intent(this, MusicService::class.java).apply { this.action = action }
        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            PendingIntent.getForegroundService(this, requestCode, intent, flags)
        } else {
            PendingIntent.getService(this, requestCode, intent, flags)
        }
    }

    private fun postNotification(title: String, artist: String, coverBitmap: Bitmap?, playing: Boolean, forceForeground: Boolean = false) {
        val notification = buildNotification(title, artist, coverBitmap, playing)
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (playing || forceForeground) {
            if (!isForegroundServiceStarted) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }
                isForegroundServiceStarted = true
            } else {
                manager.notify(NOTIFICATION_ID, notification)
            }
        } else {
            manager.notify(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(title: String, artist: String, coverBitmap: Bitmap?, playing: Boolean): Notification {
        val contentIntent = PendingIntent.getActivity(
            this, 1002,
            Intent(this, MainActivity::class.java).apply {
                action = "com.jelly.audio.ACTION_OPEN_PLAYER"
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("OPEN_FULL_PLAYER", true)
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val favIntent = serviceActionPendingIntent(10, ACTION_FAV)
        val prevIntent = serviceActionPendingIntent(1, ACTION_PREV)

        val toggleAction = if (playing) ACTION_PAUSE else ACTION_PLAY
        val toggleCode = if (playing) 2 else 12
        val toggleIcon = if (playing) R.drawable.ic_notif_pause else R.drawable.ic_notif_play
        val toggleText = if (playing) "暂停" else "播放"
        val toggleIntent = serviceActionPendingIntent(toggleCode, toggleAction)

        val nextIntent = serviceActionPendingIntent(3, ACTION_NEXT)
        val lyricIntent = serviceActionPendingIntent(11, ACTION_LYRIC)

        val subtitle = if (lastLyricLine.isNotEmpty()) lastLyricLine else "$artist - $title"

        val favIcon = if (isCurrentFav) R.drawable.ic_notif_fav_active else R.drawable.ic_notif_fav
        val favText = if (isCurrentFav) "已收藏" else "收藏"

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setSmallIcon(R.drawable.ic_notification_music)
            .setContentIntent(contentIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setSilent(true)
            .setShowWhen(false)
            .addAction(favIcon, favText, favIntent)
            .addAction(R.drawable.ic_notif_prev, "上一首", prevIntent)
            .addAction(toggleIcon, toggleText, toggleIntent)
            .addAction(R.drawable.ic_notif_next, "下一首", nextIntent)
            .addAction(R.drawable.ic_notif_lyric, "歌词", lyricIntent)
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession?.sessionToken)
                    .setShowActionsInCompactView(1, 2, 3)
            )
            .setOngoing(playing)

        if (coverBitmap != null) {
            builder.setLargeIcon(coverBitmap)
        }

        // Standard MediaStyle remains the supported music integration path.
        // The previous string "music" template was not a valid vivo atomic notification.
        // Atomic scenes require a documented protocol and vendor admission; do not
        // send guessed extras that can misclassify a valid media notification.

        return builder.build()
    }

    override fun onDestroy() {
        cancelPendingWebAdvance()
        artworkGeneration++
        scope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
        releaseLocks()
        player?.release()
        player = null
        mediaSession?.release()
        super.onDestroy()
    }
}
