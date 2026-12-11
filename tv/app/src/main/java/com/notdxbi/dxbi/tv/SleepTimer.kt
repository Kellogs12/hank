package com.notdxbi.dxbi.tv

import android.content.Context

/**
 * The sleep timer and "Are you still watching?", the same as the web player's. It outlives one
 * episode (each gets its own PlayerActivity), and closing the player ends it.
 */
object SleepTimer {
    /** Minutes, or END (the end of this episode or film); 0 is off */
    val STEPS = listOf(0, 15, 30, 45, 60, -1)
    const val END = -1
    const val STILL_AFTER_MS = 90 * 60_000L

    /** dx.bi settings → Player → Sleep timer button (set by the player as it opens) */
    var enabled = true
    var mode = 0
        private set
    private var until = Long.MAX_VALUE
    private var setOn = 0
    var lastInput = System.currentTimeMillis()
    private var carriedAt = 0L

    /** Closing for the next episode: it carries on, if that episode opens soon */
    fun carry() { carriedAt = System.currentTimeMillis() }

    /**
     * A player opened: a timer carried from a next episode that never came (no stream found, left while
     * loading) ends. Opened by hand (not the next episode carrying on) counts as someone being there.
     */
    fun opened() {
        val now = System.currentTimeMillis()
        val carried = carriedAt > 0 && now - carriedAt <= 60_000
        if (carriedAt > 0 && !carried) cancel()
        if (!carried) lastInput = now
        carriedAt = 0
    }

    fun set(minutes: Int, player: Any) {
        mode = minutes
        until = if (minutes > 0) System.currentTimeMillis() + minutes * 60_000L else Long.MAX_VALUE
        setOn = System.identityHashCode(player)
    }

    fun cancel() {
        mode = 0
        until = Long.MAX_VALUE
    }

    fun label(context: Context, minutes: Int): String = when (minutes) {
        0 -> context.getString(R.string.off)
        END -> context.getString(R.string.sleep_end)
        else -> context.getString(R.string.sleep_minutes, minutes)
    }

    /** Due on this player: the time ran out, or it was set to the end of an earlier episode */
    fun due(player: Any, now: Long = System.currentTimeMillis()) =
        if (mode == END) setOn != System.identityHashCode(player) else mode > 0 && now >= until
}
