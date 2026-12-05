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
}
