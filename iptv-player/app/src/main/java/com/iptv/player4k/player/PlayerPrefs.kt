package com.iptv.player4k.player

import android.graphics.Color
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.SubtitleView
import com.iptv.player4k.data.PlaylistStore

/** Preferências de áudio/legenda e aparência da legenda (usadas pelo player). */
object PlayerPrefs {
    /** tamanhos de legenda: pequena, normal, grande, muito grande */
    private val SIZES = floatArrayOf(0.8f, 1.0f, 1.3f, 1.6f)

    /** Idiomas de áudio preferidos (o player escolhe sozinho a primeira faixa que combinar). */
    fun audioLanguages(pref: String): Array<String> = when (pref) {
        "pt" -> arrayOf("pt-BR", "pt")
        "orig" -> emptyArray()
        else -> arrayOf(pref)
    }

    fun apply(b: TrackSelectionParameters.Builder, store: PlaylistStore): TrackSelectionParameters.Builder {
        val audio = audioLanguages(store.audioPref)
        b.setPreferredAudioLanguages(*audio)
        // "original": a faixa principal marcada pelo servidor
        b.setPreferredAudioRoleFlags(if (store.audioPref == "orig") C.ROLE_FLAG_MAIN else 0)
        if (store.subtitleAuto) {
            // legenda em português liga sozinha quando o conteúdo tiver uma
            b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            b.setPreferredTextLanguages("pt-BR", "pt")
            b.setSelectUndeterminedTextLanguage(false)
        } else {
            b.setPreferredTextLanguages()
        }
        return b
    }

    /** Tamanho e fundo escolhidos em Ajustes / no menu de legendas. */
    @OptIn(UnstableApi::class)
    fun styleSubtitles(view: SubtitleView?, store: PlaylistStore) {
        view ?: return
        val bg = store.subtitleBg
        view.setApplyEmbeddedStyles(bg == 0)
        view.setApplyEmbeddedFontSizes(false)
        view.setStyle(
            CaptionStyleCompat(
                Color.WHITE,
                when (bg) { 1 -> 0x99000000.toInt(); 2 -> Color.BLACK; else -> Color.TRANSPARENT },
                Color.TRANSPARENT,
                if (bg == 0) CaptionStyleCompat.EDGE_TYPE_OUTLINE else CaptionStyleCompat.EDGE_TYPE_NONE,
                Color.BLACK,
                null,
            )
        )
        view.setFractionalTextSize(SubtitleView.DEFAULT_TEXT_SIZE_FRACTION * SIZES[store.subtitleSize.coerceIn(0, SIZES.lastIndex)])
    }
}
