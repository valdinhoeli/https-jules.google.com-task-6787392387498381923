package com.iptv.player4k.player

import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Escolha do modo da TV (resolução + taxa de atualização) para o vídeo que está tocando.
 *
 * TV a 60 Hz mostrando canal a 25/50 quadros por segundo repete quadros de forma irregular e o
 * movimento fica "picado" (futebol, letreiros correndo). Com a TV em 50 Hz cada quadro aparece pelo
 * mesmo tempo e o movimento fica liso. Sem Android (lógica pura, testada em FrameRateTest).
 */
object FrameRate {

    /** Modo da TV: [id] = Display.Mode.modeId, [w]x[h] físicos e [hz] de atualização. */
    data class Mode(val id: Int, val w: Int, val h: Int, val hz: Float)

    private val STANDARD = floatArrayOf(23.976f, 24f, 25f, 29.97f, 30f, 47.952f, 48f, 50f, 59.94f, 60f, 100f, 119.88f, 120f)

    /** Taxa medida (ex.: 29.968) → a taxa padrão mais próxima (29.97), se estiver a menos de 1,5%. */
    fun snap(fps: Float): Float {
        if (fps <= 0f) return fps
        val near = STANDARD.minByOrNull { abs(it - fps) } ?: return fps
        return if (abs(near - fps) / near < 0.015f) near else fps
    }

    /**
     * Quadros por segundo a partir dos horários (µs) de quadros seguidos: usa a mediana dos
     * intervalos (quadros descartados ou pulos no relógio não atrapalham). 0 = não deu para medir.
     */
    fun fromTimestamps(timesUs: LongArray, count: Int = timesUs.size): Float {
        if (count < 3) return 0f
        val deltas = LongArray(count - 1) { timesUs[it + 1] - timesUs[it] }.filter { it in 4_000L..100_000L }.sorted()
        if (deltas.size < count / 2) return 0f
        val median = deltas[deltas.size / 2]
        return snap(1_000_000f / median)
    }

    /** Distância (relativa) entre a taxa da TV e um múltiplo inteiro da taxa do vídeo. */
    private fun mismatch(hz: Float, fps: Float): Float {
        val ratio = hz / fps
        val n = ratio.roundToInt()
        return if (n < 1) 1f else abs(ratio - n) / n
    }

    /**
     * Melhor modo para o vídeo, ou null para deixar a TV como está.
     * - [want4k]: vídeo 4K com a TV num modo menor e a opção "mudar para 4K" ligada → só modos 4K;
     *   senão só modos do mesmo tamanho do atual (não muda a resolução de ninguém sem pedir).
     * - [fps] > 0: taxa que é múltiplo exato do vídeo (25 → 50 Hz, 29.97 → 59.94 Hz, 23.976 → 23.976 Hz),
     *   preferindo 47 Hz ou mais (menu sem cintilar) e a mais próxima da atual. Nenhuma serve → null
     *   (ou, no caso do 4K, o modo 4K com a taxa mais próxima da atual).
     */
    fun pick(modes: List<Mode>, current: Mode, fps: Float, want4k: Boolean): Mode? {
        val sized = if (want4k) modes.filter { it.w >= 3840 } else modes.filter { it.w == current.w && it.h == current.h }
        if (sized.isEmpty()) return null
        val closestHz = { sized.minByOrNull { abs(it.hz - current.hz) } }
        if (fps <= 0f) return if (want4k) closestHz() else null
        val ok = sized.filter { mismatch(it.hz, fps) < 0.002f }
        if (ok.isEmpty()) return if (want4k) closestHz() else null
        return ok.minWithOrNull(
            compareBy<Mode>({ if (it.hz >= 47f) 0 else 1 }, { mismatch(it.hz, fps) > 0.0005f }, { abs(it.hz - current.hz) }),
        )
    }
}
