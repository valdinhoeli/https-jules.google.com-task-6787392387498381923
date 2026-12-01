package com.iptv.player4k.util

import android.util.TypedValue
import android.widget.TextView
import androidx.core.widget.doAfterTextChanged

/**
 * Texto de uma linha que diminui a letra até caber na largura (até [minSp]); só então corta com "…".
 * O autoajuste do Android 7 ignora "uma linha só" e quebrava o texto em duas, aumentando o cartão.
 */
object FitText {
    fun oneLine(tv: TextView, maxSp: Float, minSp: Float) {
        fun fit() {
            val avail = tv.width - tv.paddingLeft - tv.paddingRight
            if (avail <= 0) return
            val text = tv.text?.toString().orEmpty()
            // mede numa cópia do pincel e aplica só o tamanho final, se mudou (sem refazer o layout à toa)
            val p = android.text.TextPaint(tv.paint)
            val scale = tv.resources.displayMetrics.scaledDensity
            var sp = maxSp
            p.textSize = sp * scale
            while (sp > minSp && p.measureText(text) > avail) {
                sp -= 0.5f
                p.textSize = sp * scale
            }
            if (kotlin.math.abs(tv.textSize - sp * scale) > 0.5f) tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        }
        tv.addOnLayoutChangeListener { _, l, _, r, _, ol, _, or, _ -> if (r - l != or - ol) tv.post { fit() } }
        tv.doAfterTextChanged { tv.post { fit() } }
        tv.post { fit() }
    }
}
