package com.jelly.audio

import android.support.v4.media.session.PlaybackStateCompat
import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MediaControlPolicyTest {
    @Test
    fun bufferingPlayPauseKeyTogglesToPauseInsteadOfResuming() {
        val duringBuffering = MediaControlPolicy.resolveMediaKey(
            keyCode = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            isPlaying = false,
            isPlayDesired = true,
            playWhenReady = true
        )
        assertEquals(MediaButtonAction.PAUSE, duringBuffering)

        val whilePaused = MediaControlPolicy.resolveMediaKey(
            keyCode = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            isPlaying = false,
            isPlayDesired = false,
            playWhenReady = false
        )
        assertEquals(MediaButtonAction.PLAY, whilePaused)
    }

    @Test
    fun explicitHardwareKeysMapUnambiguouslyToTransportActions() {
        assertEquals(
            MediaButtonAction.PAUSE,
            MediaControlPolicy.resolveMediaKey(KeyEvent.KEYCODE_MEDIA_PAUSE, isPlaying = false, isPlayDesired = false, playWhenReady = false)
        )
        assertEquals(
            MediaButtonAction.NEXT,
            MediaControlPolicy.resolveMediaKey(KeyEvent.KEYCODE_MEDIA_NEXT, isPlaying = false, isPlayDesired = false, playWhenReady = false)
        )
        assertEquals(
            MediaButtonAction.PREV,
            MediaControlPolicy.resolveMediaKey(KeyEvent.KEYCODE_MEDIA_PREVIOUS, isPlaying = true, isPlayDesired = true, playWhenReady = true)
        )
    }

    @Test
    fun trackSwitchBufferingNeverFlickersPausedStateOrReleasesNotification() {
        assertEquals(
            BufferingTransition.KEEP_BUFFERING,
            MediaControlPolicy.classifyIsPlayingChange(playing = false, isPlayDesired = true, exoPlaybackState = 2)
        )
        assertEquals(
            BufferingTransition.REPORT_PAUSED,
            MediaControlPolicy.classifyIsPlayingChange(playing = false, isPlayDesired = false, exoPlaybackState = 3)
        )
        assertEquals(
            BufferingTransition.REPORT_PAUSED,
            MediaControlPolicy.classifyIsPlayingChange(playing = false, isPlayDesired = true, exoPlaybackState = 4)
        )
        assertEquals(PlaybackStateCompat.STATE_BUFFERING, MediaControlPolicy.sessionStateForBuffering(isPlaying = false, isPlayDesired = true))
    }

    @Test
    fun backgroundWebViewRemainsActiveWhenPausedOrLoadingWithLoadedTrack() {
        assertTrue(MediaControlPolicy.shouldKeepBackgroundWebSessionAlive(isPlaying = false, isPlayDesired = false, hasTrack = true))
        assertTrue(MediaControlPolicy.shouldKeepBackgroundWebSessionAlive(isPlaying = false, isPlayDesired = true, hasTrack = false))
        assertFalse(MediaControlPolicy.shouldKeepBackgroundWebSessionAlive(isPlaying = false, isPlayDesired = false, hasTrack = false))
    }

    @Test
    fun autonomousAdvanceWrapsSequenceAndKeepsLoopOnCurrentTrack() {
        assertEquals(1, MediaControlPolicy.nextQueueIndex("sequence", 0, 3))
        assertEquals(0, MediaControlPolicy.nextQueueIndex("sequence", 2, 3))
        assertEquals(2, MediaControlPolicy.nextQueueIndex("loop", 2, 3))
        assertEquals(0, MediaControlPolicy.nextQueueIndex("sequence", -1, 3))
        assertEquals(-1, MediaControlPolicy.nextQueueIndex("sequence", 0, 0))
        assertEquals(2, MediaControlPolicy.previousQueueIndex(0, 3))
        assertEquals(0, MediaControlPolicy.previousQueueIndex(1, 3))
        assertEquals(-1, MediaControlPolicy.previousQueueIndex(0, 0))
    }

    @Test
    fun preparedTrackMustMatchExpectedNextInSequenceButNotInShuffle() {
        assertTrue(MediaControlPolicy.preparedMatchesNext("sequence", "wy:2", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("sequence", "wy:9", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("sequence", "wy:2", null))
        assertTrue(MediaControlPolicy.preparedMatchesNext("shuffle", "wy:9", null))
        assertFalse(MediaControlPolicy.preparedMatchesNext("loop", "wy:2", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("sequence", null, "wy:2"))
    }

    @Test
    fun trackKeyRequiresIdAndNormalizesProvider() {
        assertEquals("wy:123", MediaControlPolicy.trackKey("wy", "123"))
        assertEquals(":123", MediaControlPolicy.trackKey(null, "123"))
        assertEquals(null, MediaControlPolicy.trackKey("wy", null))
        assertEquals(null, MediaControlPolicy.trackKey("wy", ""))
    }

    @Test
    fun resolveLockOutlastsSlowStreamResolutionAndWatchdogsBackstopSilentWeb() {
        // OkHttp resolution can take connect(15s) + read(20s) per quality tier;
        // the resolve lock must cover at least two full tiers, and the advance
        // watchdog must fire before the lock expires.
        assertTrue(MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS >= 70_000L)
        assertTrue(MediaControlPolicy.ADVANCE_WATCHDOG_MS < MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS)
        assertTrue(MediaControlPolicy.ERROR_WATCHDOG_MS < MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS)
    }
}
