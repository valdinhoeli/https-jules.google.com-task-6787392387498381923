package com.iptv.player4k.player

import android.content.Context
import android.media.MediaCodecList
import android.os.Build
import android.view.WindowManager

/** O que o aparelho aguenta de vídeo (calculado uma vez). */
object DeviceVideo {
    @Volatile private var decode4k: Boolean? = null
    @Volatile private var screen4k: Boolean? = null
    @Volatile private var hevc: Boolean? = null

    /** Tem decodificador de H.265/HEVC (sem ele, canal "H265" toca só o som). */
    fun canDecodeHevc(): Boolean = hevc ?: runCatching {
        MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
            !info.isEncoder && info.supportedTypes.any { it.equals("video/hevc", true) }
        }
    }.getOrDefault(true).also { hevc = it }

    /** Algum decodificador de H.264/H.265 aceita 3840x2160. */
    fun canDecode4k(): Boolean = decode4k ?: runCatching {
        MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
            !info.isEncoder && info.supportedTypes.any { t ->
                (t.equals("video/hevc", true) || t.equals("video/avc", true)) &&
                    runCatching { info.getCapabilitiesForType(t).videoCapabilities?.isSizeSupported(3840, 2160) == true }.getOrDefault(false)
            }
        }
    }.getOrDefault(false).also { decode4k = it }

    /** A tela (ou TV ligada ao aparelho) tem modo 4K. */
    @Suppress("DEPRECATION")
    fun hasScreen4k(context: Context): Boolean = screen4k ?: runCatching {
        val d = (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
        if (Build.VERSION.SDK_INT >= 23) {
            d.supportedModes.any { maxOf(it.physicalWidth, it.physicalHeight) >= 3840 }
        } else {
            val p = android.graphics.Point().also { d.getRealSize(it) }
            maxOf(p.x, p.y) >= 3840
        }
    }.getOrDefault(false).also { screen4k = it }

    /** Vale a pena tocar a versão 4K de um canal. */
    fun uhdWorthIt(context: Context): Boolean = canDecode4k() && hasScreen4k(context)
}
