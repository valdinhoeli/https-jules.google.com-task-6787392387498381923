package com.iptv.player4k

import com.iptv.player4k.record.Hls
import com.iptv.player4k.record.Recordings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RecordTest {
    @Test fun masterPicksVariants() {
        val t = """
            #EXTM3U
            #EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
            low/index.m3u8
            #EXT-X-STREAM-INF:AVERAGE-BANDWIDTH=1,BANDWIDTH=5000000,RESOLUTION=1920x1080
            http://cdn.example/hi/index.m3u8
        """.trimIndent()
        val p = Hls.parse(t, "http://srv.example/live/u/p/1.m3u8")
        assertTrue(p.isMaster)
        assertEquals("http://srv.example/live/u/p/low/index.m3u8", p.variants[0].url)
        assertEquals(5_000_000L, p.variants.maxByOrNull { it.bandwidth }!!.bandwidth)
    }

    @Test fun mediaSegmentsWithSequence() {
        val t = "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXT-X-MEDIA-SEQUENCE:120\n#EXTINF:10.0,\n/hls/a.ts\n#EXTINF:10.0,\nb.ts?token=1\n"
        val p = Hls.parse(t, "http://srv.example:8080/live/x/y/5.m3u8")
        assertFalse(p.isMaster)
        assertEquals(10, p.targetDurationSec)
        assertEquals(listOf(120L, 121L), p.segments.map { it.seq })
        assertEquals("http://srv.example:8080/hls/a.ts", p.segments[0].url)
        assertEquals("http://srv.example:8080/live/x/y/b.ts?token=1", p.segments[1].url)
        assertFalse(p.ended)
        assertNull(p.unsupported)
    }

    @Test fun encryptedIsUnsupported() {
        val t = "#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"k\"\n#EXTINF:6,\na.ts\n#EXT-X-ENDLIST\n"
        val p = Hls.parse(t, "http://h/p.m3u8")
        assertTrue(p.ended)
        assertTrue(p.unsupported!!.contains("AES-128"))
        assertNull(Hls.parse("#EXTM3U\n#EXT-X-KEY:METHOD=NONE\n", "http://h/").unsupported)
    }

    @Test fun safeFileName() {
        val n = Recordings.fileName("Canal: HD/FHD", "Jogo *final*?", 1_796_765_440_000L)
        assertTrue(n, Regex("""^Canal HD FHD - Jogo final - \d{4}-\d{2}-\d{2} \d{2}h\d{2}\.ts$""").matches(n))
        assertTrue(Recordings.fileName("", null, 0L).startsWith("Canal - "))
    }
}
