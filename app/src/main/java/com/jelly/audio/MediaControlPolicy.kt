package com.jelly.audio

import android.support.v4.media.session.PlaybackStateCompat
import android.view.KeyEvent

internal enum class MediaButtonAction {
    NONE,
    PLAY,
    PAUSE,
    NEXT,
    PREV,
    STOP
}

internal enum class BufferingTransition {
    KEEP_BUFFERING,
    REPORT_PLAYING,
    REPORT_PAUSED
}

/**
 * Pure control rules shared by MusicService and MainActivity so background lockscreen,
 * quick-settings, and buffering transitions behave deterministically without UI involvement.
 */
internal object MediaControlPolicy {
    fun resolveMediaKey(keyCode: Int, isPlaying: Boolean, isPlayDesired: Boolean, playWhenReady: Boolean): MediaButtonAction {
        return when (keyCode) {
            KeyEvent.KEYCODE_MEDIA_PAUSE -> MediaButtonAction.PAUSE
            KeyEvent.KEYCODE_MEDIA_PLAY -> MediaButtonAction.PLAY
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_HEADSETHOOK -> {
                if (isPlaying || isPlayDesired || playWhenReady) MediaButtonAction.PAUSE else MediaButtonAction.PLAY
            }
            KeyEvent.KEYCODE_MEDIA_NEXT -> MediaButtonAction.NEXT
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> MediaButtonAction.PREV
            KeyEvent.KEYCODE_MEDIA_STOP -> MediaButtonAction.STOP
            else -> MediaButtonAction.NONE
        }
    }

    fun classifyIsPlayingChange(
        playing: Boolean,
        isPlayDesired: Boolean,
        exoPlaybackState: Int
    ): BufferingTransition {
        // Player states aligned with Media3 Player constants: IDLE=1, BUFFERING=2, READY=3, ENDED=4.
        if (!playing && isPlayDesired && exoPlaybackState != 1 && exoPlaybackState != 4) {
            return BufferingTransition.KEEP_BUFFERING
        }
        return if (playing) BufferingTransition.REPORT_PLAYING else BufferingTransition.REPORT_PAUSED
    }

    fun shouldKeepBackgroundWebSessionAlive(isPlaying: Boolean, isPlayDesired: Boolean, hasTrack: Boolean): Boolean {
        return isPlaying || isPlayDesired || hasTrack
    }

    fun sessionStateForBuffering(isPlaying: Boolean, isPlayDesired: Boolean): Int {
        return when {
            isPlaying -> PlaybackStateCompat.STATE_PLAYING
            isPlayDesired -> PlaybackStateCompat.STATE_BUFFERING
            else -> PlaybackStateCompat.STATE_PAUSED
        }
    }

    // ---- Autonomous playback (Plan A): the service must keep playing even when
    // the Activity/WebView controller is gone (lockscreen + OEM background kill). ----

    /** Wake lock held while the next track's direct link is being resolved. */
    const val RESOLVE_LOCK_TIMEOUT_MS = 90_000L

    /** If the web controller stays silent this long after track end, advance natively. */
    const val ADVANCE_WATCHDOG_MS = 30_000L

    /** If re-resolution after a playback error stays silent this long, skip natively. */
    const val ERROR_WATCHDOG_MS = 20_000L

    /** Cap for prepared (pre-resolved) upcoming tracks kept by the service. */
    const val MAX_PREPARED_TRACKS = 3

    fun nextQueueIndex(mode: String, current: Int, size: Int): Int {
        if (size <= 0) return -1
        if (current !in 0 until size) return 0 // unknown position: start at the queue head
        return when (mode) {
            "loop" -> current
            else -> (current + 1) % size // sequence; shuffle picks randomly elsewhere
        }
    }

    fun previousQueueIndex(current: Int, size: Int): Int {
        if (size <= 0) return -1
        if (current !in 0 until size) return size - 1
        return (current - 1 + size) % size
    }

    /** Stable identity for a track ref: "providerId:id". Null when unusable. */
    fun trackKey(providerId: String?, id: String?): String? {
        if (id.isNullOrBlank()) return null
        return "${providerId.orEmpty()}:$id"
    }

    /**
     * Whether a prepared track may be consumed as the autonomous next track.
     * In sequence mode it must match the mirror's expected next entry; shuffle
     * accepts any prepared candidate; loop replays the current track instead.
     */
    fun preparedMatchesNext(mode: String, preparedKey: String?, expectedNextKey: String?): Boolean {
        if (preparedKey == null) return false
        return when (mode) {
            "shuffle" -> true
            "loop" -> false
            else -> expectedNextKey != null && preparedKey == expectedNextKey
        }
    }
}
