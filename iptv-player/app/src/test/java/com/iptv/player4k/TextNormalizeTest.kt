package com.iptv.player4k

import com.iptv.player4k.util.Text
import org.junit.Assert.assertEquals
import org.junit.Test

class TextNormalizeTest {
    @Test fun mesmoResultadoQueAVersaoAntiga() {
        val samples = listOf(
            "", "Globo SP FHD", "SBT ¹", "Ação e Aventura", "Animação | Crianças", "CANAL ÇÃO ÑANDÚ",
            "Telecine Pipoca 4K ★", "Fé e Religião", "Ελληνικά ΤΗΛΕΌΡΑΣΗ ΣΟΦΟΣ", "Русский Канал Ё", "İstanbul TV",
            "ﬁlmes ligados", "Æon Ørsted Straße", "e\u0301 combinado", "日本語チャンネル", "한국어 방송", "🎬 Filmes 🔥 +18",
            "Ｆｕｌｌ ｗｉｄｔｈ", "Café\u00A0Noite", "ДОМ кино", "Ångström Ü Ö", "Nº 1 ª", "Śląsk Łódź",
        )
        for (s in samples) assertEquals(s, Text.normalizeSlow(s), Text.normalize(s))
        // todos os caracteres do BMP (fora surrogates), um por um e dentro de texto
        for (c in 0x80 until 0x10000) {
            val ch = c.toChar()
            if (ch.isSurrogate()) continue
            val s = "Ab${ch}Z"
            assertEquals("U+%04X".format(c), Text.normalizeSlow(s), Text.normalize(s))
        }
    }
}
