package com.iptv.player4k.record

import java.net.URI

/** Leitura mínima de playlists HLS (.m3u8) para gravar: variantes, segmentos e sequência. */
object Hls {
    class Variant(val url: String, val bandwidth: Long)
    class Segment(val url: String, val seq: Long)

    class Playlist(
        val variants: List<Variant>,
        val segments: List<Segment>,
        val targetDurationSec: Int,
        val ended: Boolean,
        /** segmentos cifrados (AES) ou em fMP4: não dá para juntar num .ts */
        val unsupported: String?,
    ) {
        val isMaster get() = variants.isNotEmpty()
    }

    fun looksLike(text: String) = text.trimStart('﻿', ' ', '\r', '\n').startsWith("#EXTM3U")

    fun resolve(base: String, ref: String): String = runCatching { URI(base).resolve(ref.trim()).toString() }.getOrDefault(ref.trim())

    fun parse(text: String, baseUrl: String): Playlist {
        val variants = ArrayList<Variant>()
        val segments = ArrayList<Segment>()
        var seq = 0L
        var target = 6
        var ended = false
        var unsupported: String? = null
        var pendingBw = -1L
        var inSeg = false
        for (raw in text.lineSequence()) {
            val line = raw.trim()
            if (line.isEmpty()) continue
            if (line.startsWith("#")) {
                val tag = line.substringBefore(':').uppercase()
                val value = line.substringAfter(':', "")
                when (tag) {
                    "#EXT-X-STREAM-INF" -> {
                        pendingBw = Regex("""(?<![A-Z-])BANDWIDTH=(\d+)""", RegexOption.IGNORE_CASE).find(value)
                            ?.groupValues?.get(1)?.toLongOrNull() ?: 0L
                    }
                    "#EXT-X-MEDIA-SEQUENCE" -> seq = value.trim().toLongOrNull() ?: 0L
                    "#EXT-X-TARGETDURATION" -> target = value.trim().toDoubleOrNull()?.toInt()?.coerceIn(1, 60) ?: 6
                    "#EXT-X-ENDLIST" -> ended = true
                    "#EXTINF" -> inSeg = true
                    "#EXT-X-KEY" -> {
                        val method = Regex("""METHOD=([A-Z0-9-]+)""", RegexOption.IGNORE_CASE).find(value)?.groupValues?.get(1)
                        if (method != null && !method.equals("NONE", true)) unsupported = "cifrado ($method)"
                    }
                    "#EXT-X-MAP" -> unsupported = "fMP4"
                }
                continue
            }
            when {
                pendingBw >= 0 -> { variants += Variant(resolve(baseUrl, line), pendingBw); pendingBw = -1 }
                inSeg -> { segments += Segment(resolve(baseUrl, line), seq++); inSeg = false }
            }
        }
        return Playlist(variants, segments, target, ended, unsupported)
    }
}
