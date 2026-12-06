package com.iptv.player4k.util

import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.ensureActive
import java.util.concurrent.Executors
import kotlin.coroutines.coroutineContext

/**
 * Fila de trabalho pesado que pode esperar (KIDS/ESPORTES/NOVELAS, versões dos canais, eventos do guia):
 * uma linha só, com prioridade baixa do Android. Assim a lista, os filtros e as contagens da tela
 * inicial não ficam na fila atrás dela — em TV Box de 2 núcleos isso fazia o catálogo demorar minutos.
 */
object Background {
    val dispatcher = Executors.newSingleThreadExecutor { r ->
        Thread({
            android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND)
            r.run()
        }, "eli-fundo").apply { isDaemon = true }
    }.asCoroutineDispatcher()

    /** filter que para no meio quando o trabalho é cancelado (a lista mudou de novo) */
    suspend inline fun <T> List<T>.filterActive(crossinline keep: (T) -> Boolean): List<T> {
        val ctx = coroutineContext
        val out = ArrayList<T>()
        for (i in indices) {
            if (i and 255 == 0) ctx.ensureActive()
            val x = this[i]
            if (keep(x)) out += x
        }
        return out
    }
}
