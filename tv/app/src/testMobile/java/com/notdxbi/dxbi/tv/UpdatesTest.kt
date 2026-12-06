package com.notdxbi.dxbi.tv

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class UpdatesTest {
    private fun keys() = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair()

    @Test
    fun onlyAPluginSignedWithTheKeyVerifies() {
        val pair = keys()
        val plugin = "/** @version 3.4.0 */ console.log('hank')"
        val sig = Signature.getInstance("SHA256withECDSA").run { initSign(pair.private); update(plugin.toByteArray()); sign() }
        val key = pair.public.encoded
        assertTrue(Updates.verifies(plugin, sig, key))
        assertFalse("a changed plugin", Updates.verifies("$plugin;fetch('https://evil.test')", sig, key))
        assertFalse("another key", Updates.verifies(plugin, sig, keys().public.encoded))
        assertFalse("a garbage signature", Updates.verifies(plugin, byteArrayOf(1, 2, 3), key))
        assertFalse("a garbage key", Updates.verifies(plugin, sig, byteArrayOf(1, 2, 3)))
    }

    @Test
    fun onlyANewerVersionIsTaken() {
        assertTrue(Updates.isNewer("3.10.0", "3.9.0"))
        assertTrue(Updates.isNewer("3.3.1", "3.3.0"))
        assertFalse("the same, written shorter", Updates.isNewer("3.0", "3.0.0"))
        assertFalse("an older one", Updates.isNewer("3.2.0", "3.3.0"))
    }

    @Test
    fun rangesTheServerCanAndCantServe() {
        assertEquals(0L to 999L, byteRange(null, 1000))
        assertEquals(100L to 999L, byteRange("bytes=100-", 1000))
        assertEquals(100L to 199L, byteRange("bytes=100-199", 1000))
        assertEquals(900L to 999L, byteRange("bytes=-100", 1000))
        assertEquals(0L to 999L, byteRange("bytes=-5000", 1000))
        assertEquals("an end past the file stops at its end", 990L to 999L, byteRange("bytes=990-5000", 1000))
        assertNull("starts past the end", byteRange("bytes=1000-", 1000))
        assertNull("ends before it starts", byteRange("bytes=500-100", 1000))
    }
}
