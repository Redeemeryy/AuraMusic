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
    fun queueIndexNavigationHandlesSequenceLoopAndInvalidIndices() {
        assertEquals(1, MediaControlPolicy.nextQueueIndex("sequence", 0, 3))
        assertEquals(0, MediaControlPolicy.nextQueueIndex("sequence", 2, 3))
        assertEquals(1, MediaControlPolicy.nextQueueIndex("loop", 1, 3))
        assertEquals(0, MediaControlPolicy.nextQueueIndex("sequence", -1, 3))
        assertEquals(0, MediaControlPolicy.nextQueueIndex("loop", 5, 3))
        assertEquals(-1, MediaControlPolicy.nextQueueIndex("sequence", 0, 0))

        assertEquals(1, MediaControlPolicy.previousQueueIndex(2, 3))
        assertEquals(2, MediaControlPolicy.previousQueueIndex(0, 3))
        assertEquals(2, MediaControlPolicy.previousQueueIndex(-1, 3))
        assertEquals(2, MediaControlPolicy.previousQueueIndex(9, 3))
        assertEquals(-1, MediaControlPolicy.previousQueueIndex(0, 0))
    }

    @Test
    fun trackKeyFormatsProviderAndIdConsistently() {
        assertEquals("wy:12345", MediaControlPolicy.trackKey("wy", "12345"))
        assertEquals("tx:987", MediaControlPolicy.trackKey("", "987"))
        assertEquals("tx:987", MediaControlPolicy.trackKey(null, " 987 "))
        assertEquals("", MediaControlPolicy.trackKey("wy", ""))
        assertEquals("", MediaControlPolicy.trackKey("wy", null))
    }

    @Test
    fun preparedTrackMatchingRespectsPlayMode() {
        assertTrue(MediaControlPolicy.preparedMatchesNext("sequence", "wy:2", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("sequence", "wy:3", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("sequence", "", ""))
        assertTrue(MediaControlPolicy.preparedMatchesNext("shuffle", "wy:9", "wy:2"))
        assertFalse(MediaControlPolicy.preparedMatchesNext("loop", "wy:2", "wy:2"))
    }

    @Test
    fun nativeResilienceTimeoutsAndCapacityBoundsAreWellOrdered() {
        assertEquals(90_000L, MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS)
        assertEquals(30_000L, MediaControlPolicy.ADVANCE_WATCHDOG_MS)
        assertEquals(20_000L, MediaControlPolicy.ERROR_WATCHDOG_MS)
        assertEquals(3, MediaControlPolicy.MAX_PREPARED_TRACKS)
        assertTrue(MediaControlPolicy.RESOLVE_LOCK_TIMEOUT_MS > MediaControlPolicy.ADVANCE_WATCHDOG_MS)
        assertTrue(MediaControlPolicy.ADVANCE_WATCHDOG_MS > MediaControlPolicy.ERROR_WATCHDOG_MS)
    }
}
