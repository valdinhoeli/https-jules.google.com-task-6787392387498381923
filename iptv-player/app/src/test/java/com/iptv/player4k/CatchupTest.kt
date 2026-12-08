package com.iptv.player4k

import com.iptv.player4k.data.Catchup
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.data.XtreamCreds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.TimeZone

class CatchupTest {
    private val creds = XtreamCreds("http://srv.example:8080", "us er", "p#2")

    @Test fun streamIdFromLiveAndShortLinks() {
        assertEquals("123", Catchup.streamIdOf("http://srv.example:8080/live/us%20er/p%232/123.ts", creds))
        assertEquals("77", Catchup.streamIdOf("http://srv.example:8080/us%20er/p%232/77", creds))
        assertEquals("9", Catchup.streamIdOf("http://srv.example:80/live/u/p/9.m3u8|User-Agent=x", creds))
        assertNull(Catchup.streamIdOf("http://other.host/live/u/p/9.ts", creds))
        assertNull(Catchup.streamIdOf("http://srv.example:8080/canal.m3u8", creds))
    }

    @Test fun timeshiftUrlInServerTime() {
        val c = Catchup(creds, mapOf("123" to 3), null, -3 * 3_600_000L)
        // 2026-12-08 21:30:40 UTC -> 18:30 no servidor (UTC-3), minuto cheio
        val start = 1_796_765_440_000L
        val now = start + 45 * 60_000L
        val (url, s) = c.url("http://srv.example:8080/live/x/y/123.ts", start, now)!!
        assertEquals(start / 60_000L * 60_000L, s)
        assertEquals("http://srv.example:8080/timeshift/us%20er/p%232/46/2026-12-08:18-30/123.ts", url)
        assertEquals(3, c.daysFor("http://srv.example:8080/live/x/y/123.ts"))
        assertEquals(0, c.daysFor("http://srv.example:8080/live/x/y/124.ts"))
        assertTrue(c.covers("http://srv.example:8080/live/x/y/123.ts", start, now))
    }

    @Test fun durationIsCapped() {
        val c = Catchup(creds, mapOf("1" to 7), TimeZone.getTimeZone("UTC"), 0)
        val now = 1_796_765_440_000L
        val (url, _) = c.url("http://srv.example:8080/1/2/1", now - 2 * Catchup.DAY_MS, now)!!
        assertTrue(url, "/${Catchup.MAX_MINUTES}/" in url)
    }

    @Test fun zoneFromServerClock() {
        val json = """{"user_info":{},"server_info":{"timezone":"Europe/London","timestamp_now":1796765440,"time_now":"2026-12-08 21:30:40"}}"""
        val (zone, off) = Catchup.zoneOf(json)
        assertEquals(0L, off)
        assertEquals("Europe/London", zone?.id)
        // nome do fuso não bate com o relógio: fica a diferença medida
        val json2 = """{"server_info":{"timezone":"Europe/London","timestamp_now":1796765440,"time_now":"2026-12-08 18:30:10"}}"""
        val (z2, off2) = Catchup.zoneOf(json2)
        assertNull(z2)
        assertEquals(-3 * 3_600_000L, off2)
        val (z3, _) = Catchup.zoneOf("""{"server_info":{"timezone":"America/Sao_Paulo"}}""")
        assertEquals("America/Sao_Paulo", z3?.id)
    }

    @Test fun archiveParsing() {
        val json = """[{"stream_id":1,"tv_archive":1,"tv_archive_duration":"3"},{"stream_id":"2","tv_archive":0},
            {"stream_id":3,"tv_archive":"1","tv_archive_duration":null},{"name":"sem id","tv_archive":1}]"""
        val m = XtreamApi.parseArchive(json.reader())
        assertEquals(mapOf("1" to 3, "3" to 1), m)
    }

    @Test fun saveAndLoad() {
        val f = File.createTempFile("catchup", ".txt")
        val c = Catchup(creds, mapOf("1" to 3, "5" to 7), TimeZone.getTimeZone("Europe/Lisbon"), 0, 42L)
        c.save(f)
        val back = Catchup.load(f, creds)!!
        assertEquals(c.days, back.days)
        assertEquals("Europe/Lisbon", back.zone?.id)
        assertEquals(42L, back.loadedAt)
        assertNull(Catchup.load(f, XtreamCreds("http://srv.example:8080", "outro", "x")))
        f.delete()
    }
}
