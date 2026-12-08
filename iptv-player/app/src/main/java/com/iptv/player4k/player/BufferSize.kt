package com.iptv.player4k.player

import android.app.ActivityManager
import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.LoadControl

/**
 * Tamanho do buffer (vídeo guardado na memória antes e durante a reprodução).
 * Maior segura quedas curtas da internet; menor começa o canal mais rápido.
 * No ao vivo o buffer só cresce se o servidor mandar mais rápido que o tempo real.
 */
@OptIn(UnstableApi::class)
object BufferSize {
    const val SMALL = 0
    const val NORMAL = 1
    const val LARGE = 2
    const val HUGE = 3

    /** (mínimo, máximo, para começar, para voltar depois de travar) em ms. */
    class Level(val minMs: Int, val maxMs: Int, val startMs: Int, val rebufferMs: Int)

    val LEVELS = listOf(
        Level(10_000, 30_000, 1_000, 2_000),   // pequeno: abre rápido (internet boa)
        Level(20_000, 50_000, 1_500, 3_000),   // normal (padrão)
        Level(40_000, 120_000, 3_000, 6_000),  // grande (o antigo "Buffer maior")
        Level(60_000, 180_000, 5_000, 10_000), // muito grande: internet que oscila muito
    )

    fun level(i: Int): Level = LEVELS[i.coerceIn(0, LEVELS.lastIndex)]

    fun loadControl(context: Context, i: Int): LoadControl {
        val l = level(i)
        val b = DefaultLoadControl.Builder().setBufferDurationsMs(l.minMs, l.maxMs, l.startMs, l.rebufferMs)
        if (i >= LARGE) {
            // limite de memória pelo aparelho: 2 min de 4K passariam de 300 MB e o app fecharia
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val bytes = (am.largeMemoryClass.toLong() * 1024 * 1024 / 4).coerceIn(48L shl 20, 256L shl 20)
            b.setTargetBufferBytes(bytes.toInt()).setPrioritizeTimeOverSizeThresholds(false)
        } else {
            b.setPrioritizeTimeOverSizeThresholds(true)
        }
        return b.build()
    }
}
