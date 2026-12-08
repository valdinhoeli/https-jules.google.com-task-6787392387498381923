package com.iptv.player4k.player

import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.mediacodec.MediaCodecUtil

/**
 * Decodificação de vídeo escolhida pela pessoa: automática, só hardware (chip de vídeo) ou software
 * (processador). Áudio não muda. Sem o tipo pedido no aparelho, usa o que existir (o vídeo não some).
 */
@OptIn(UnstableApi::class)
object Decoders {
    const val AUTO = 0
    const val HARDWARE = 1
    const val SOFTWARE = 2

    fun selector(mode: Int): MediaCodecSelector = MediaCodecSelector { mime, secure, tunneling ->
        val all = MediaCodecUtil.getDecoderInfos(mime, secure, tunneling)
        if (mode == AUTO || !MimeTypes.isVideo(mime)) return@MediaCodecSelector all
        val (sw, hw) = all.partition { it.softwareOnly }
        when (mode) {
            // só o chip; se o aparelho não tiver para este formato, o de software evita tela preta
            HARDWARE -> hw.ifEmpty { all }
            // software primeiro; o chip fica de reserva (com o "tentar outro decodificador" do player)
            else -> sw + hw
        }
    }

    /** O decodificador é de software? (nomes do Android: c2.android.*, OMX.google.*) */
    fun isSoftwareName(name: String): Boolean =
        name.startsWith("c2.android.") || name.startsWith("OMX.google.") || name.startsWith("Ffmpeg") ||
            name.startsWith("Libgav1") || name.startsWith("Libdav1d")
}
