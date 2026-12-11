package com.notdxbi.dxbi.tv

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Parcelable
import android.widget.Toast
import androidx.activity.result.ActivityResultLauncher
import org.json.JSONObject

/**
 * Plays a stream in another app (VLC, mpv, MX Player, Just Player…), with what they understand of
 * its title, headers, start position and subtitles. When it closes, the position it reports goes
 * back to Stremio like the built-in player's does, so Continue Watching stays right.
 */
object ExternalPlayer {

    @Volatile private var torrent = false

    /** Where it got to when it closed: position, duration (ms) and whether it reached the end */
    class Result(val positionMs: Long, val durationMs: Long, val ended: Boolean)

    /** The "Play with" chooser for [stream] (the details the page hands the player), from [startMs]; null with no address */
    fun chooser(context: Context, stream: JSONObject, startMs: Long = stream.optLong("startMs", 0L)): Intent? {
        val url = stream.optString("url").ifEmpty { return null }
        val title = listOf(stream.optString("title"), stream.optString("subtitle")).filter { it.isNotEmpty() }.joinToString(" · ")
        val headers = stream.optJSONObject("headers")?.let { h -> h.keys().asSequence().flatMap { sequenceOf(it, h.optString(it)) }.toList() } ?: emptyList()
        val subs = stream.optJSONArray("subtitles")?.let { list -> (0 until list.length()).mapNotNull { list.optJSONObject(it) } } ?: emptyList()
        val view = Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse(url), "video/*")
            // MX Player, mpv and Just Player
            .putExtra("title", title)
            .putExtra("position", startMs.toInt())
            .putExtra("return_result", true)
            .putExtra("secure_uri", true)
            // VLC
            .putExtra("from_start", startMs <= 0)
        if (headers.isNotEmpty()) view.putExtra("headers", headers.toTypedArray())
        if (subs.isNotEmpty()) {
            view.putExtra("subs", subs.map { Uri.parse(it.optString("url")) }.toTypedArray<Parcelable>())
            view.putExtra("subs.name", subs.map { it.optString("label") }.toTypedArray())
            view.putExtra("subtitles_location", subs.first().optString("url"))
        }
        return Intent.createChooser(view, context.getString(R.string.play_with))
    }

    /**
     * Where the other app got to, each saying it its own way: VLC `extra_position`/`extra_duration`
     * (Long, ms); MX Player, Just Player and mpv `position`/`duration` (Int, ms), and MX and Just
     * Player `end_by` ("playback_completion" when it played to the end, with no position then).
     * Only the app this launcher opened can answer it, but what it says is still checked: a time
     * that isn't a real number, is negative, or is past the end isn't kept.
     */
    @Suppress("DEPRECATION")
    fun result(data: Intent?): Result {
        val extras = data?.extras
        return parse { k -> extras?.get(k) }
    }

    /** [result] without Android's Intent, so it can be tested */
    fun parse(extra: (String) -> Any?): Result {
        fun ms(vararg keys: String): Long = keys.firstNotNullOfOrNull { k ->
            (extra(k) as? Number)?.toDouble()?.takeIf { it.isFinite() && it >= 0 }?.toLong()
        } ?: 0L
        val duration = ms("extra_duration", "duration")
        // (a little past the end is a rounding difference; much further is nonsense)
        val position = ms("extra_position", "position").takeIf { duration == 0L || it <= duration + 5_000 } ?: 0L
        val ended = extra("end_by") == "playback_completion" || (duration > 0 && position >= duration - 1000)
        return Result(position.coerceAtMost(if (duration > 0) duration else position), duration, ended)
    }

    fun noApp(context: Context) =
        Toast.makeText(context, R.string.no_video_app, Toast.LENGTH_LONG).show()

    /** A stream the page handed over, straight to another app */
    fun open(activity: MainActivity, json: String, launcher: ActivityResultLauncher<Intent>) {
        val stream = JSONObject(json)
        val intent = chooser(activity, stream) ?: return PlaybackBus.closed(0, 0, ended = false, error = activity.getString(R.string.error_no_address))
        torrent = stream.optBoolean("torrent")
        try {
            launcher.launch(intent)
        } catch (_: Exception) {
            noApp(activity)
            finished(null)
        }
    }

    fun finished(data: Intent?) {
        val r = result(data)
        if (torrent) TorrentEngine.close()
        torrent = false
        PlaybackBus.closed(r.positionMs, r.durationMs, r.ended, error = null)
    }
}
