package com.notdxbi.dxbi.tv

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

    fun set(minutes: Int, player: Any) {
        mode = minutes
        until = if (minutes > 0) System.currentTimeMillis() + minutes * 60_000L else Long.MAX_VALUE
        setOn = System.identityHashCode(player)
    }

    fun cancel() {
        mode = 0
        until = Long.MAX_VALUE
    }

    fun label(minutes: Int) = when (minutes) { 0 -> "Off"; END -> "End of this one"; else -> "$minutes min" }

    /** Due on this player: the time ran out, or it was set to the end of an earlier episode */
    fun due(player: Any, now: Long = System.currentTimeMillis()) =
        if (mode == END) setOn != System.identityHashCode(player) else mode > 0 && now >= until
}
