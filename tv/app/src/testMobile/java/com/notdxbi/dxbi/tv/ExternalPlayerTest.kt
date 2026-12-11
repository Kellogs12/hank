package com.notdxbi.dxbi.tv

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExternalPlayerTest {
    private fun parse(vararg extras: Pair<String, Any>) = ExternalPlayer.parse(mapOf(*extras)::get)

    @Test
    fun eachPlayersWayOfSayingWhereItGotTo() {
        // VLC: Longs, its own names
        parse("extra_position" to 600_000L, "extra_duration" to 2_400_000L).let {
            assertEquals(600_000L, it.positionMs); assertEquals(2_400_000L, it.durationMs); assertFalse(it.ended)
        }
        // MX Player, Just Player and mpv: Ints
        parse("position" to 60_000, "duration" to 120_000, "end_by" to "user").let {
            assertEquals(60_000L, it.positionMs); assertEquals(120_000L, it.durationMs); assertFalse(it.ended)
        }
        // MX and Just Player played to the end: no position, only end_by
        parse("end_by" to "playback_completion").let { assertTrue(it.ended); assertEquals(0L, it.positionMs) }
        // closed in the last second counts as the end
        assertTrue(parse("position" to 119_500, "duration" to 120_000).ended)
        // nothing said: nothing kept
        parse().let { assertEquals(0L, it.positionMs); assertFalse(it.ended) }
    }

    @Test
    fun nonsenseIsntKept() {
        assertEquals("negative", 0L, parse("position" to -5, "duration" to 120_000).positionMs)
        assertEquals("not a number", 0L, parse("position" to Double.NaN, "duration" to 120_000).positionMs)
        assertEquals("infinite", 0L, parse("extra_position" to Double.POSITIVE_INFINITY).positionMs)
        assertEquals("not a number at all", 0L, parse("position" to "60000").positionMs)
        assertEquals("unknown length (VLC's -1)", 0L, parse("extra_position" to 5_000L, "extra_duration" to -1L).durationMs)
        parse("position" to 500_000, "duration" to 120_000).let { assertEquals("far past the end", 0L, it.positionMs); assertFalse(it.ended) }
        assertEquals("a rounding difference past the end", 120_000L, parse("position" to 122_000, "duration" to 120_000).positionMs)
    }
}
