package com.iptv.player4k.ui.multiview

import com.iptv.player4k.ui.showTracked

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.iptv.player4k.R
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.PlaybackQueue
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.Session
import com.iptv.player4k.data.YouTube
import com.iptv.player4k.databinding.ActivityMultiviewBinding
import com.iptv.player4k.databinding.DialogChannelPickerBinding
import com.iptv.player4k.databinding.ItemMvSlotBinding
import com.iptv.player4k.player.PlayerActivity
import com.iptv.player4k.player.StreamFactory
import com.iptv.player4k.ui.ChannelAdapter
import com.iptv.player4k.ui.SecureScreen
import com.iptv.player4k.util.Fmt
import com.iptv.player4k.util.Text

/**
 * Multi-tela: vários canais ao vivo ao mesmo tempo, em 3 modos —
 * Janela (PiP: um canal grande e outro pequeno no canto), 2 telas e 4 telas.
 * O quadro selecionado toca o áudio; os outros ficam mudos.
 *
 * Feito para o controle remoto: OK num quadro = ouvir; OK de novo = opções (tela cheia, trocar,
 * fechar); quadro vazio = escolher canal; ▲ = barra de modos; Voltar = sai em tela cheia no canal
 * que está com o áudio.
 */
@OptIn(UnstableApi::class)
class MultiViewActivity : AppCompatActivity() {

    private class Slot(val b: ItemMvSlotBinding) {
        var channel: Channel? = null
        var player: ExoPlayer? = null
        var mimes: List<String?> = emptyList()
        var attempt = 0
    }

    private lateinit var b: ActivityMultiviewBinding
    private lateinit var store: PlaylistStore
    private lateinit var slots: List<Slot>
    /** [MODE_PIP] (2 quadros: grande + janela), 2 ou 4 */
    private var mode = 4
    private var active = 0
    private val handler = Handler(Looper.getMainLooper())
    private val hideHelp = Runnable { b.tvMvHelp.isVisible = false; b.mvBar.alpha = 0.35f }
    private val epgTicker = object : Runnable {
        override fun run() {
            slots.forEach { bindLabel(it) }
            handler.postDelayed(this, 30_000)
        }
    }
    /** quantos quadros o modo mostra */
    private val count get() = if (mode == MODE_PIP) 2 else mode

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMultiviewBinding.inflate(layoutInflater)
        setContentView(b.root)
        SecureScreen.apply(this)
        store = PlaylistStore(this)
        hideSystemUi()

        slots = listOf(b.slot0, b.slot1, b.slot2, b.slot3).map { Slot(it) }
        // a janela pequena fica por cima da tela grande: o vídeo dela precisa ser desenhado acima
        // (só vale se for pedido antes de a tela aparecer, por isso aqui)
        (slots[1].b.pv.videoSurfaceView as? SurfaceView)?.setZOrderMediaOverlay(true)

        // canais do YouTube tocam só no player do YouTube (fora da multi-tela)
        val byUrl = Session.live.filterNot { YouTube.isYoutube(it.url) }.associateBy { it.url }
        store.multiViewSlots().forEachIndexed { i, url -> slots[i].channel = byUrl[url] }
        mode = getSharedPreferences("mv", MODE_PRIVATE).getInt("mode", 4).takeIf { it in listOf(MODE_PIP, 2, 4) } ?: 4
        intent.getIntExtra(EXTRA_MODE, 0).takeIf { it in listOf(MODE_PIP, 2, 4) }?.let {
            mode = it
            getSharedPreferences("mv", MODE_PRIVATE).edit().putInt("mode", it).apply()
        }
        var pickAfterOpen = -1
        intent.getStringExtra(EXTRA_URL)?.let { url ->
            byUrl[url]?.let { ch ->
                if (mode == MODE_PIP) {
                    // janela: o canal que estava tocando fica grande; a janela pequena recebe outro
                    if (slots[1].channel?.url == url) slots[1].channel = null
                    slots[0].channel = ch
                    active = 0
                } else {
                    val i = slots.indexOfFirst { it.channel?.url == url }.takeIf { it in 0 until count }
                        ?: slots.indexOfFirst { it.channel == null }.takeIf { it in 0 until count } ?: 0
                    slots[i].channel = ch
                    active = i
                }
                // entrou pelo player: já abre a escolha do próximo canal (adicionar é 1 passo).
                // Janela: sempre pergunta o canal pequeno (o da última vez vem marcado na lista)
                pickAfterOpen = if (mode == MODE_PIP) 1 else (0 until count).firstOrNull { slots[it].channel == null } ?: -1
            }
        }
        if (active >= count) active = 0

        slots.forEachIndexed { i, s ->
            s.b.root.setOnClickListener { onSlotClick(i) }
            s.b.root.setOnLongClickListener { pick(i); true }
            s.b.root.setOnFocusChangeListener { _, has -> if (has) showHelp() }
            bindLabel(s)
        }
        // TV: barra e ajuda dentro da área segura (as bordas da imagem podem ser cortadas)
        com.iptv.player4k.ui.TvSafeArea.pad(b.root, left = 24, top = 14, right = 24, bottom = 14)
        val bar = listOf(b.btnModePip, b.btnMode2, b.btnMode4, b.btnMvFull, b.btnMvClose)
        bar.forEach { btn ->
            btn.nextFocusDownId = slots[0].b.root.id
            btn.setOnFocusChangeListener { _, has -> if (has) showHelp() }
        }
        b.btnModePip.nextFocusLeftId = b.btnModePip.id
        b.btnMvClose.nextFocusRightId = b.btnMvClose.id
        b.btnModePip.setOnClickListener { setMode(MODE_PIP) }
        b.btnMode2.setOnClickListener { setMode(2) }
        b.btnMode4.setOnClickListener { setMode(4) }
        b.btnMvFull.setOnClickListener { exitToFullscreen() }
        b.btnMvClose.setOnClickListener { finish() }
        b.grid.addOnLayoutChangeListener { _, l, t, r, bt, ol, ot, or, ob ->
            if (r - l != or - ol || bt - t != ob - ot) b.grid.post { layoutSlots() }
        }
        // Voltar (controle ou gesto do celular): sai da multi-tela continuando no canal com o áudio
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = exitToFullscreen()
        })
        applyMode()
        showHelp()
        if (Session.live.isEmpty()) Toast.makeText(this, R.string.mv_no_channels, Toast.LENGTH_LONG).show()
        else if (pickAfterOpen >= 0) b.grid.post { pick(pickAfterOpen) }
        else if (slots[0].channel == null) b.grid.post { pick(0) }
    }

    override fun onStart() {
        super.onStart()
        slots.forEachIndexed { i, s -> if (i < count) start(s) }
        setActive(active)
        slots[active].b.root.requestFocus()
        handler.postDelayed(epgTicker, 30_000)
    }

    override fun onStop() {
        super.onStop()
        handler.removeCallbacks(epgTicker)
        slots.forEach { release(it) }
        store.setMultiViewSlots(slots.map { it.channel?.url.orEmpty() })
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    private fun hideSystemUi() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    private fun showHelp() {
        b.tvMvHelp.isVisible = true
        b.mvBar.alpha = 1f
        handler.removeCallbacks(hideHelp)
        handler.postDelayed(hideHelp, 5_000)
    }

    // ---------------- modos: janela, 2 telas, 4 telas ----------------

    private fun setMode(m: Int) {
        if (m == mode) return
        val wasPip = mode == MODE_PIP
        mode = m
        getSharedPreferences("mv", MODE_PRIVATE).edit().putInt("mode", m).apply()
        applyMode()
        slots.forEachIndexed { i, s ->
            if (i >= count) release(s)
            // a janela muda de tamanho: o limite de resolução do quadro 1 muda junto
            else if (s.player == null || (i == 1 && (wasPip || mode == MODE_PIP))) start(s)
        }
        if (active >= count) setActive(0) else setActive(active)
        // modo com quadro vazio: já pergunta o canal dele (adicionar tela = 1 passo)
        (0 until count).firstOrNull { slots[it].channel == null }?.let { pick(it) }
    }

    private fun applyMode() {
        mapOf(MODE_PIP to b.btnModePip, 2 to b.btnMode2, 4 to b.btnMode4).forEach { (m, btn) -> btn.alpha = if (m == mode) 1f else 0.6f }
        slots.forEachIndexed { i, s -> s.b.root.isVisible = i < count }
        layoutSlots()
        // controle remoto: ▲ dos quadros de cima vai para a barra; na janela, ▶/▼ da tela grande chega à pequena
        val top = if (mode == 4) listOf(0, 1) else (0 until count).toList()
        slots.forEachIndexed { i, s ->
            s.b.root.nextFocusUpId = if (i in top) b.btnMode2.id else View.NO_ID
            s.b.root.nextFocusRightId = View.NO_ID
            s.b.root.nextFocusDownId = View.NO_ID
            s.b.root.nextFocusLeftId = View.NO_ID
        }
        if (mode == MODE_PIP) {
            val big = slots[0].b.root; val small = slots[1].b.root
            big.nextFocusRightId = small.id; big.nextFocusDownId = small.id
            small.nextFocusLeftId = big.id; small.nextFocusUpId = big.id
            small.nextFocusRightId = small.id; small.nextFocusDownId = small.id
        }
    }

    /** Posição de cada quadro no modo atual (a janela pequena fica no canto de baixo à direita). */
    private fun layoutSlots() {
        val w = b.grid.width
        val h = b.grid.height
        if (w <= 0 || h <= 0) return
        val gap = (3 * resources.displayMetrics.density).toInt()
        fun place(i: Int, x: Int, y: Int, cw: Int, ch: Int) {
            slots[i].b.root.layoutParams = FrameLayout.LayoutParams(cw, ch).apply { leftMargin = x; topMargin = y }
        }
        when (mode) {
            MODE_PIP -> {
                place(0, 0, 0, w, h)
                val sw = (w * 0.34f).toInt()
                val sh = sw * 9 / 16
                val m = (24 * resources.displayMetrics.density).toInt()
                place(1, w - sw - m, h - sh - m, sw, sh)
            }
            2 -> {
                val cw = (w - gap) / 2
                place(0, 0, 0, cw, h)
                place(1, cw + gap, 0, cw, h)
            }
            else -> {
                val cw = (w - gap) / 2
                val ch = (h - gap) / 2
                place(0, 0, 0, cw, ch); place(1, cw + gap, 0, cw, ch)
                place(2, 0, ch + gap, cw, ch); place(3, cw + gap, ch + gap, cw, ch)
            }
        }
        // na janela, a faixa com o nome da tela grande sobe para não ficar embaixo da janela pequena
        slots[0].b.label.setPadding(slots[0].b.label.paddingLeft, slots[0].b.label.paddingTop,
            if (mode == MODE_PIP) (w * 0.38f).toInt() else slots[0].b.label.paddingLeft, slots[0].b.label.paddingBottom)
    }

    // ---------------- quadros ----------------

    private fun onSlotClick(i: Int) {
        val s = slots[i]
        when {
            s.channel == null -> pick(i)
            active != i -> setActive(i)
            else -> slotOptions(i)
        }
        showHelp()
    }

    /** OK no quadro que já está com o áudio: o que dá para fazer com ele. */
    private fun slotOptions(i: Int) {
        val opts = mutableListOf<Pair<Int, () -> Unit>>()
        opts += R.string.mv_opt_full to { exitToFullscreen(i) }
        opts += R.string.mv_opt_change to { pick(i) }
        if (mode == MODE_PIP && i == 1) opts += R.string.mv_opt_swap to { swapPip() }
        if (mode != 4) opts += R.string.mv_opt_add to { setMode(if (mode == MODE_PIP) 2 else 4) }
        opts += (if (mode == MODE_PIP) R.string.mv_opt_close_pip else R.string.mv_opt_close) to { closeSlot(i) }
        MaterialAlertDialogBuilder(this)
            .setTitle(slots[i].channel?.name)
            .setItems(opts.map { getString(it.first) }.toTypedArray()) { d, which -> d.dismiss(); opts[which].second() }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    /** Janela: o canal pequeno vai para a tela grande e o grande para a janela. */
    private fun swapPip() {
        val a = slots[0].channel
        slots[0].channel = slots[1].channel
        slots[1].channel = a
        start(slots[0]); start(slots[1])
        setActive(0)
        slots[0].b.root.requestFocus()
    }

    /**
     * Fecha um quadro. Na janela sobra um canal só: ele continua em tela cheia (sai da multi-tela).
     * Em 2/4 telas o quadro fica vazio ("+ Escolher canal") e o áudio passa para outro.
     */
    private fun closeSlot(i: Int) {
        if (mode == MODE_PIP) {
            exitToFullscreen(if (i == 0) 1 else 0)
            return
        }
        slots[i].channel = null
        release(slots[i])
        bindLabel(slots[i])
        val next = (0 until count).firstOrNull { slots[it].channel != null }
        if (next == null) { finish(); return }
        setActive(next)
        slots[next].b.root.requestFocus()
    }

    private fun setActive(i: Int) {
        active = i
        slots.forEachIndexed { idx, s ->
            s.player?.volume = if (idx == i) 1f else 0f
            s.b.root.isSelected = idx == i
            s.b.ivAudio.isVisible = idx == i
        }
    }

    /** Sai da multi-tela continuando no canal (por padrão, o que está com o áudio) em tela cheia. */
    private fun exitToFullscreen(i: Int = active) {
        val ch = slots.getOrNull(i)?.channel ?: slots.take(count).firstNotNullOfOrNull { it.channel }
        if (ch == null) { finish(); return }
        val list = Session.live.ifEmpty { listOf(ch) }
        PlaybackQueue.set(Session.playlist, list)
        startActivity(
            Intent(this, PlayerActivity::class.java)
                .putExtra(PlayerActivity.EXTRA_INDEX, list.indexOfFirst { it.url == ch.url }.coerceAtLeast(0))
        )
        finish()
    }

    private fun start(s: Slot) {
        val ch = s.channel ?: return
        release(s)
        val i = slots.indexOf(s)
        // vários vídeos ao mesmo tempo: limita a resolução para não sobrecarregar o aparelho
        val maxH = when {
            mode == MODE_PIP && i == 0 -> 1080
            mode == MODE_PIP -> 540
            mode == 4 -> 720
            else -> 1080
        }
        val p = ExoPlayer.Builder(this, DefaultRenderersFactory(this).setEnableDecoderFallback(true)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON))
            .setLoadControl(
                DefaultLoadControl.Builder().setBufferDurationsMs(8_000, 25_000, 1_500, 3_000)
                    .setPrioritizeTimeOverSizeThresholds(true).build()
            )
            .build()
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setMaxVideoSize(maxH * 16 / 9, maxH)
            .build()
        p.volume = if (i == active) 1f else 0f
        p.addListener(object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                // tenta o próximo formato (ex.: HLS sem extensão) e depois reconecta
                s.attempt++
                handler.postDelayed({ if (s.player === p) load(s) }, if (s.attempt < s.mimes.size) 0L else 3_000L)
            }

            override fun onPlaybackStateChanged(state: Int) {
                // canal 24h "acabou" (servidor fechou a conexão): reabre
                if (state == Player.STATE_ENDED) handler.postDelayed({ if (s.player === p) load(s) }, 1_000L)
            }
        })
        s.b.pv.player = p
        s.player = p
        s.mimes = StreamFactory.candidatesFor(ch.url)
        s.attempt = 0
        load(s)
        bindLabel(s)
    }

    private fun load(s: Slot) {
        val p = s.player ?: return
        val ch = s.channel ?: return
        val mime = s.mimes.getOrNull(s.attempt % s.mimes.size.coerceAtLeast(1))
        p.setMediaSource(StreamFactory.create(this, ch, mime))
        p.prepare()
        p.playWhenReady = true
    }

    private fun release(s: Slot) {
        s.player?.release()
        s.player = null
        s.b.pv.player = null
    }

    private fun bindLabel(s: Slot) {
        val ch = s.channel
        s.b.emptyHint.isVisible = ch == null
        s.b.label.isVisible = ch != null
        if (ch == null) return
        s.b.tvName.text = ch.name
        val now = Session.epg?.now(ch)
        s.b.tvNow.isVisible = now != null
        s.b.tvNow.text = now?.let { "● ${it.title}  ${Fmt.range(it.start, it.stop)}" }
    }

    /** Escolha de canal com busca. */
    private fun pick(i: Int) {
        val channels = Session.live.filterNot { YouTube.isYoutube(it.url) }
        if (channels.isEmpty()) {
            Toast.makeText(this, R.string.mv_no_channels, Toast.LENGTH_SHORT).show()
            return
        }
        val db = DialogChannelPickerBinding.inflate(layoutInflater)
        var dialog: androidx.appcompat.app.AlertDialog? = null
        val pickAdapter = ChannelAdapter(
            onClick = { pos ->
                val list = (db.rvPick.adapter as ChannelAdapter).items
                list.getOrNull(pos)?.let { ch ->
                    slots[i].channel = ch
                    if (i < count) start(slots[i])
                    setActive(i)
                    slots[i].b.root.requestFocus()
                }
                dialog?.dismiss()
            },
            onLongClick = {},
        )
        pickAdapter.setEpg(Session.epg)
        pickAdapter.submit(channels, emptySet())
        db.rvPick.layoutManager = LinearLayoutManager(this)
        db.rvPick.adapter = pickAdapter
        db.rvPick.layoutParams.height = (resources.displayMetrics.heightPixels * 0.6f).toInt()
        db.etFilter.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
            override fun afterTextChanged(e: Editable?) {
                val q = Text.normalize(e?.toString().orEmpty().trim())
                pickAdapter.submit(if (q.isEmpty()) channels else channels.filter { it.searchKey.contains(q) }, emptySet())
            }
        })
        val title = when {
            mode == MODE_PIP && i == 0 -> getString(R.string.mv_choose_main)
            mode == MODE_PIP -> getString(R.string.mv_choose_small)
            else -> getString(R.string.mv_choose_title, i + 1)
        }
        dialog = MaterialAlertDialogBuilder(this)
            .setTitle(title)
            .setView(db.root)
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
        val cur = slots[i].channel?.let { c -> channels.indexOfFirst { it.url == c.url } } ?: -1
        if (cur >= 0) db.rvPick.scrollToPosition(cur)
        db.rvPick.requestFocus()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            showHelp()
            if (event.keyCode == KeyEvent.KEYCODE_MENU || event.keyCode == KeyEvent.KEYCODE_INFO) {
                val focused = slots.indexOfFirst { it.b.root.hasFocus() }.takeIf { it >= 0 } ?: active
                pick(focused)
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    companion object {
        const val EXTRA_URL = "url"
        /** modo de abertura: [MODE_PIP], 2 ou 4 (sem ele, o último usado) */
        const val EXTRA_MODE = "mode"
        const val MODE_PIP = 1
    }
}
