package com.notdxbi.dxbi.tv

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DebridFetchTest {
    @Test
    fun onlyRealDebridAndTorBoxOverHttps() {
        assertTrue(DebridFetch.allowed("https://api.real-debrid.com/rest/1.0/user"))
        assertTrue(DebridFetch.allowed("https://api.torbox.app/v1/api/torrents/mylist?bypass_cache=true"))
        listOf(
            "http://api.real-debrid.com/rest/1.0/user",
            "https://api.real-debrid.com:8443/rest/1.0/user",
            "https://api.real-debrid.com.evil.example/x",
            "https://evil.example/?u=https://api.torbox.app/",
            "https://api.alldebrid.com/v4/user",
            "file:///data/data/com.notdxbi.dxbi.tv/shared_prefs/plugin-settings.xml",
            "http://127.0.0.1:11470/",
            "not a url",
        ).forEach { assertFalse(it, DebridFetch.allowed(it)) }
    }

    @Test
    fun letterboxdFeedsOnlyAndOnlyToRead() {
        assertTrue(DebridFetch.allowed("https://letterboxd.com/some_user1/rss/"))
        assertTrue(DebridFetch.allowed("https://api.torbox.app/v1/api/torrents/requestdl", "POST"))
        listOf(
            "https://letterboxd.com/some_user1/rss/" to "POST",
            "http://letterboxd.com/some_user1/rss/" to "GET",
            "https://letterboxd.com/some_user1/rss" to "GET",
            "https://letterboxd.com/some_user1/rss/?x=1" to "GET",
            "https://letterboxd.com/some_user1/films/" to "GET",
            "https://letterboxd.com/a/b/rss/" to "GET",
            "https://letterboxd.com/a%2Fb/rss/" to "GET",
            "https://letterboxd.com/some.user/rss/" to "GET",
            "https://letterboxd.com//rss/" to "GET",
            "https://letterboxd.com:8443/some_user1/rss/" to "GET",
            "https://www.letterboxd.com/some_user1/rss/" to "GET",
            "https://letterboxd.com.evil.example/some_user1/rss/" to "GET",
            "https://me:pw@letterboxd.com/some_user1/rss/" to "GET",
            "https://api.real-debrid.com/rest/1.0/user" to "DELETE",
        ).forEach { (url, method) -> assertFalse("$method $url", DebridFetch.allowed(url, method)) }
    }
}
