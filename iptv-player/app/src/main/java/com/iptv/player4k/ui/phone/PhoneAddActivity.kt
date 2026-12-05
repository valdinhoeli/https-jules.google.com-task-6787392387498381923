package com.iptv.player4k.ui.phone

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.iptv.player4k.R
import com.iptv.player4k.data.PhoneLinkServer
import com.iptv.player4k.data.Playlist
import com.iptv.player4k.data.PlaylistType
import com.iptv.player4k.ui.SecureScreen
import com.iptv.player4k.ui.TvSafeArea
import java.util.UUID

/**
 * "Adicionar pelo celular": mostra um QR code; o celular (na mesma rede) abre uma página,
 * cola o link da lista ou o login Xtream e envia. A lista volta para a tela inicial, que salva.
 */
class PhoneAddActivity : AppCompatActivity() {
    private var server: PhoneLinkServer? = null
    private lateinit var status: TextView
    private val timeout = Runnable { status.setText(R.string.phone_timeout); server?.stop() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // senha do Xtream passa por esta tela: fora de prints e gravações
        SecureScreen.apply(this)
        val d = resources.displayMetrics.density
        val landscape = resources.displayMetrics.widthPixels > resources.displayMetrics.heightPixels

        val root = LinearLayout(this).apply {
            orientation = if (landscape) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundResource(R.drawable.bg_app)
            val p = (24 * d).toInt()
            setPadding(p, p, p, p)
        }
        TvSafeArea.pad(root, left = 48, top = 27, right = 48, bottom = 27)

        val qrSize = (minOf(resources.displayMetrics.widthPixels, resources.displayMetrics.heightPixels) * if (landscape) 0.62 else 0.6).toInt()
        val qr = ImageView(this).apply {
            setBackgroundColor(Color.WHITE)
            val p = (10 * d).toInt()
            setPadding(p, p, p, p)
            contentDescription = getString(R.string.phone_qr_desc)
        }
        root.addView(qr, LinearLayout.LayoutParams(qrSize, qrSize))

        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = if (landscape) Gravity.START or Gravity.CENTER_VERTICAL else Gravity.CENTER_HORIZONTAL
        }
        fun text(size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            gravity = if (landscape) Gravity.START else Gravity.CENTER_HORIZONTAL
            setPadding(0, (6 * d).toInt(), 0, (6 * d).toInt())
        }
        val secondary = col(R.color.text_secondary)
        val title = text(24f, Color.WHITE, true).apply { setText(R.string.phone_title) }
        val steps = text(16f, Color.WHITE).apply { setText(R.string.phone_steps) }
        val urlLabel = text(14f, secondary).apply { setText(R.string.phone_or_type) }
        val url = text(20f, col(R.color.accent), true)
        status = text(15f, secondary)
        val cancel = MaterialButton(this).apply {
            setText(R.string.cancel)
            setOnClickListener { finish() }
        }
        listOf(title, steps, urlLabel, url, status).forEach { texts.addView(it) }
        texts.addView(cancel, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = (12 * d).toInt()
            gravity = if (landscape) Gravity.START else Gravity.CENTER_HORIZONTAL
        })
        root.addView(texts, LinearLayout.LayoutParams(if (landscape) 0 else LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            if (landscape) { weight = 1f; marginStart = (32 * d).toInt() } else topMargin = (16 * d).toInt()
        })
        // tela pequena em pé: tudo rola, o botão Cancelar nunca fica de fora
        setContentView(android.widget.ScrollView(this).apply {
            isFillViewport = true
            setBackgroundResource(R.drawable.bg_app)
            addView(root, android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT))
        })

        val name = Build.MODEL?.takeIf { it.isNotBlank() } ?: getString(R.string.app_name)
        val srv = PhoneLinkServer(name, { UUID.randomUUID().toString() }) { p -> runOnUiThread { received(p) } }
        val address = runCatching { srv.start() }.getOrNull()
        if (address == null) {
            qr.visibility = View.GONE
            urlLabel.visibility = View.GONE
            url.visibility = View.GONE
            steps.setText(R.string.phone_no_network)
            cancel.requestFocus()
            return
        }
        server = srv
        qr.setImageBitmap(qrBitmap(address, qrSize))
        url.text = address.removePrefix("http://")
        status.setText(R.string.phone_waiting)
        cancel.requestFocus()
        root.postDelayed(timeout, TIMEOUT_MS)
    }

    private fun received(p: Playlist) {
        if (isFinishing) return
        setResult(Activity.RESULT_OK, Intent().apply {
            putExtra(EXTRA_NAME, p.name)
            putExtra(EXTRA_TYPE, p.type.name)
            putExtra(EXTRA_URL, p.url)
            putExtra(EXTRA_SERVER, p.server)
            putExtra(EXTRA_USER, p.username)
            putExtra(EXTRA_PASS, p.password)
            putExtra(EXTRA_OUTPUT, p.output)
            putExtra(EXTRA_EPG, p.epgUrl)
        })
        finish()
    }

    override fun onDestroy() {
        window.decorView.removeCallbacks(timeout)
        status.removeCallbacks(timeout)
        server?.stop()
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun col(res: Int) = if (Build.VERSION.SDK_INT >= 23) getColor(res) else resources.getColor(res)

    private fun qrBitmap(text: String, size: Int): Bitmap {
        val hints = mapOf(EncodeHintType.MARGIN to 1, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M)
        val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, hints)
        // pinta cada módulo em blocos inteiros (QR nítido em qualquer tela)
        val px = IntArray(m.width * m.height) { i -> if (m.get(i % m.width, i / m.width)) Color.BLACK else Color.WHITE }
        val small = Bitmap.createBitmap(px, m.width, m.height, Bitmap.Config.RGB_565)
        val scale = maxOf(1, size / m.width)
        return Bitmap.createScaledBitmap(small, m.width * scale, m.height * scale, false)
    }

    companion object {
        private const val TIMEOUT_MS = 10 * 60 * 1000L
        const val EXTRA_NAME = "name"
        const val EXTRA_TYPE = "type"
        const val EXTRA_URL = "url"
        const val EXTRA_SERVER = "server"
        const val EXTRA_USER = "user"
        const val EXTRA_PASS = "pass"
        const val EXTRA_OUTPUT = "output"
        const val EXTRA_EPG = "epg"

        /** Lista devolvida pela tela (id novo). */
        fun playlistFrom(data: Intent?): Playlist? {
            data ?: return null
            val type = runCatching { PlaylistType.valueOf(data.getStringExtra(EXTRA_TYPE).orEmpty()) }.getOrNull() ?: return null
            return Playlist(
                UUID.randomUUID().toString(), data.getStringExtra(EXTRA_NAME).orEmpty().ifBlank { "Lista" }, type,
                url = data.getStringExtra(EXTRA_URL).orEmpty(), server = data.getStringExtra(EXTRA_SERVER).orEmpty(),
                username = data.getStringExtra(EXTRA_USER).orEmpty(), password = data.getStringExtra(EXTRA_PASS).orEmpty(),
                output = data.getStringExtra(EXTRA_OUTPUT) ?: "ts", epgUrl = data.getStringExtra(EXTRA_EPG).orEmpty(),
            )
        }
    }
}
