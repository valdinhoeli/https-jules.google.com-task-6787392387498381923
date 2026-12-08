package com.iptv.player4k

import com.iptv.player4k.player.FrameRate
import com.iptv.player4k.player.FrameRate.Mode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FrameRateTest {
    private val m1080x60 = Mode(1, 1920, 1080, 60f)
    private val m1080x5994 = Mode(2, 1920, 1080, 59.94f)
    private val m1080x50 = Mode(3, 1920, 1080, 50f)
    private val m1080x24 = Mode(4, 1920, 1080, 23.976f)
    private val m1080x25 = Mode(5, 1920, 1080, 25f)
    private val m4kx60 = Mode(6, 3840, 2160, 60f)
    private val m4kx50 = Mode(7, 3840, 2160, 50f)
    private val all = listOf(m1080x60, m1080x5994, m1080x50, m1080x24, m1080x25, m4kx60, m4kx50)

    @Test fun canal25ou50VaiPara50Hz() {
        assertEquals(m1080x50, FrameRate.pick(all, m1080x60, 25f, want4k = false))
        assertEquals(m1080x50, FrameRate.pick(all, m1080x60, 50f, want4k = false))
    }

    @Test fun canal2997PrefereExato5994() {
        assertEquals(m1080x5994, FrameRate.pick(all, m1080x50, 29.97f, want4k = false))
    }

    @Test fun canal30Vai60() {
        assertEquals(m1080x60, FrameRate.pick(all, m1080x50, 30f, want4k = false))
    }

    @Test fun filme23976() {
        assertEquals(m1080x24, FrameRate.pick(all, m1080x60, 23.976f, want4k = false))
    }

    @Test fun naoMudaResolucaoSemPedir() {
        val r = FrameRate.pick(all, m1080x60, 25f, want4k = false)
        assertEquals(1920, r!!.w)
    }

    @Test fun semModoCompativelNaoMexe() {
        val tv = listOf(m1080x60)
        assertEquals(m1080x60, FrameRate.pick(tv, m1080x60, 30f, want4k = false))
        assertNull(FrameRate.pick(tv, m1080x60, 25f, want4k = false))
        assertNull(FrameRate.pick(all, m1080x60, 0f, want4k = false))
    }

    @Test fun video4kComTaxa() {
        assertEquals(m4kx50, FrameRate.pick(all, m1080x60, 25f, want4k = true))
        assertEquals(m4kx60, FrameRate.pick(all, m1080x60, 0f, want4k = true))
    }

    @Test fun medeTaxaPelosQuadros() {
        val t2997 = LongArray(40) { it * 33_367L }
        assertEquals(29.97f, FrameRate.fromTimestamps(t2997), 0.001f)
        // quadro descartado no meio não muda a mediana
        val t25 = LongArray(40) { it * 40_000L + if (it > 20) 40_000L else 0L }
        assertEquals(25f, FrameRate.fromTimestamps(t25), 0.001f)
        assertEquals(0f, FrameRate.fromTimestamps(LongArray(2)), 0f)
    }
}
