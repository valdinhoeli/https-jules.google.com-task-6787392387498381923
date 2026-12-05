package com.iptv.player4k

import com.iptv.player4k.data.AutoRefresh
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AutoRefreshTest {
    private val day = AutoRefresh.DAY_MS
    private val t0 = 1_700_000_000_000L

    @Test fun dentroDoPrazoNaoBaixa() {
        assertFalse(AutoRefresh.isDue(t0, t0 + 2 * day, 3))
        assertTrue(AutoRefresh.isDue(t0, t0 + 3 * day, 3))
        assertFalse(AutoRefresh.isDue(t0, t0 + 6 * day, 7))
        assertTrue(AutoRefresh.isDue(t0, t0 + 7 * day + 1, 7))
    }

    @Test fun manualNuncaBaixaSozinha() {
        assertFalse(AutoRefresh.isDue(t0, t0 + 400 * day, AutoRefresh.MANUAL))
        assertFalse(AutoRefresh.isDue(0L, t0, AutoRefresh.MANUAL))
        assertEquals(Long.MAX_VALUE, AutoRefresh.maxAgeMs(AutoRefresh.MANUAL))
        assertNull(AutoRefresh.nextAt(t0, AutoRefresh.MANUAL))
    }

    @Test fun aoAbrirSempreBaixa() {
        assertTrue(AutoRefresh.isDue(t0, t0, AutoRefresh.ON_OPEN))
        assertEquals(0L, AutoRefresh.maxAgeMs(AutoRefresh.ON_OPEN))
    }

    @Test fun relogioVoltadoOuNuncaBaixada() {
        assertTrue(AutoRefresh.isDue(t0, t0 - day, 7))
        assertTrue(AutoRefresh.isDue(0L, t0, 7))
    }

    @Test fun valorEstranhoVoltaAoPadrao() {
        assertEquals(AutoRefresh.DEFAULT, AutoRefresh.normalize(4))
        assertEquals(AutoRefresh.DEFAULT * day, AutoRefresh.maxAgeMs(99))
        assertEquals(5, AutoRefresh.normalize(5))
        assertEquals(t0 + 5 * day, AutoRefresh.nextAt(t0, 5))
    }
}
