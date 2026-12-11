package com.notdxbi.dxbi.tv

import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Real-Debrid and TorBox send no CORS headers, so Stremio's page can't read their answers: the app
 * makes those calls for it (the plugin's debridFetch). Only to those two APIs, over https, with the
 * page's Authorization and Content-Type headers, so it's no open door to anywhere else. Letterboxd's
 * profile feeds have no CORS headers either (From your Letterboxd): those are fetched too, GET only,
 * with no headers at all.
 */
object DebridFetch {
    private val HOSTS = setOf("api.real-debrid.com", "api.torbox.app")
    private const val MAX_ANSWER = 4 * 1024 * 1024
    // https://letterboxd.com/<username>/rss/ and nothing else on that site (usernames: letters, digits, _)
    private val LETTERBOXD_FEED = Regex("^/[A-Za-z0-9_]+/rss/$")

    private val http by lazy {
        OkHttpClient.Builder().callTimeout(15, TimeUnit.SECONDS).followRedirects(false).build()
    }
    private val pool = Executors.newFixedThreadPool(2)

    fun allowed(url: String, method: String = "GET"): Boolean {
        val u = url.toHttpUrlOrNull() ?: return false
        if (!u.isHttps || u.port != 443) return false
        if (u.host in HOSTS) return method == "GET" || method == "POST"
        return method == "GET" && letterboxdFeed(url)
    }

    private fun letterboxdFeed(url: String): Boolean {
        val u = url.toHttpUrlOrNull() ?: return false
        return u.host == "letterboxd.com" && u.username.isEmpty() && u.password.isEmpty() && u.encodedQuery == null && u.encodedFragment == null &&
            LETTERBOXD_FEED.matches(u.encodedPath)
    }

    /** [json]: { url, method, headers, body }. Answers (status, body) on a worker thread; status 0 when it didn't answer. */
    fun run(json: String, answer: (Int, String) -> Unit) {
        pool.execute {
            val (status, body) = try {
                val o = JSONObject(json)
                val url = o.getString("url")
                val method = o.optString("method", "GET").uppercase()
                require(allowed(url, method))
                // (the page's headers only go to the debrid APIs: a Letterboxd feed is asked for bare)
                val h = if (letterboxdFeed(url)) JSONObject() else o.optJSONObject("headers") ?: JSONObject()
                val type = h.optString("Content-Type", "")
                val req = Request.Builder().url(url).apply {
                    h.optString("Authorization", "").takeIf { it.isNotEmpty() }?.let { header("Authorization", it) }
                    if (method == "POST") post(o.optString("body", "").toRequestBody(type.toMediaTypeOrNull())) else get()
                }.build()
                http.newCall(req).execute().use { r ->
                    val bytes = r.body?.source()?.let { s -> s.request(MAX_ANSWER + 1L); s.buffer.snapshot().toByteArray() } ?: ByteArray(0)
                    r.code to if (bytes.size > MAX_ANSWER) "" else String(bytes, Charsets.UTF_8)
                }
            } catch (_: Exception) {
                0 to ""
            }
            answer(status, body)
        }
    }
}
