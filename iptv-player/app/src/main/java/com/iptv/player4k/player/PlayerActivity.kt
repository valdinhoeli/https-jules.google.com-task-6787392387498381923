package com.iptv.player4k.player

import com.iptv.player4k.ui.showTracked

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.view.Display
import android.view.KeyEvent
import android.view.View
import android.widget.ImageButton
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.annotation.OptIn
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.ts.DefaultTsPayloadReaderFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import coil.load
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.iptv.player4k.R
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StyleSpan
import androidx.core.content.ContextCompat
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.Progress
import com.iptv.player4k.data.QualityTag
import com.iptv.player4k.data.Session
import com.iptv.player4k.data.ChannelVersions
import com.iptv.player4k.util.Fmt
import com.iptv.player4k.data.Http
import com.iptv.player4k.ui.multiview.MultiViewActivity
import com.iptv.player4k.data.PlaybackQueue
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.databinding.ActivityPlayerBinding
import com.iptv.player4k.util.VideoLabels
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

@OptIn(UnstableApi::class)
class PlayerActivity : AppCompatActivity() {

    private lateinit var b: ActivityPlayerBinding
    private lateinit var store: PlaylistStore
    private var player: ExoPlayer? = null

    private val channels: List<Channel> get() = PlaybackQueue.channels
    private var index = 0

    /** Tentativas de tipo de stream (ex.: progressivo -> HLS) para URLs sem extensão. */
    private var mimeCandidates: List<String?> = listOf(null)
    private var mimeAttempt = 0

    // ---- "só áudio, sem imagem": o app percebe e tenta se corrigir sozinho ----
    /** o primeiro quadro de vídeo já apareceu desde o último startMedia */
    private var videoShown = false
    /** passos de correção já tentados neste canal */
    private var noVideoStep = 0
    private val noVideoCheck = Runnable { recoverNoVideo() }

    /**
     * Tocando há alguns segundos com som e sem nenhum quadro de vídeo, num conteúdo que tem vídeo.
     * Corrige na ordem: volta para a outra versão do canal (ex.: H.265 que o aparelho não mostra) →
     * tira o nível Máximo → desliga o filtro de imagem neste aparelho → avisa que o formato não é suportado.
     */
    private fun recoverNoVideo() {
        val p = player ?: return
        val ch = channels.getOrNull(index) ?: return
        if (videoShown || !p.isPlaying) return
        val videoGroups = p.currentTracks.groups.filter { it.type == C.TRACK_TYPE_VIDEO }
        if (videoGroups.isEmpty() || noVideoStep >= 5) return // rádio/canal só de áudio: normal
        noVideoStep++
        if (ch.kind == ContentKind.LIVE && chosen[ch.url] != null && fallbackVersion(ch)) return
        if (effectsOn && store.enhanceLevel == ImageEnhancer.MAX) {
            store.enhanceLevel = ImageEnhancer.STRONG
            Toast.makeText(this, R.string.enhance_max_heavy, Toast.LENGTH_LONG).show()
            restartPlayback()
            return
        }
        if (effectsOn) {
            store.enhanceBroken = true
            Toast.makeText(this, R.string.enhance_failed, Toast.LENGTH_LONG).show()
            restartPlayback()
            return
        }
        // sem filtro e sem outra versão: o aparelho não decodifica o vídeo deste canal
        val f = videoGroups.firstOrNull()?.takeIf { it.length > 0 }?.getTrackFormat(0)
        val codec = f?.let { VideoLabels.codec(it.sampleMimeType) } ?: "?"
        Toast.makeText(this, getString(R.string.no_video_codec, codec), Toast.LENGTH_LONG).show()
    }

    // ---- melhor versão do canal (mesmo canal em SD/HD/FHD/4K na lista) ----
    /** versão realmente tocada de cada canal da fila (endereço original → versão escolhida) */
    private val chosen = HashMap<String, Channel>()
    /** canais com versão escolhida à mão no menu (não troca sozinho) */
    private val manualVersion = HashSet<String>()
    private var versionJob: kotlinx.coroutines.Job? = null
    private val uhdOk by lazy { DeviceVideo.uhdWorthIt(this) }
    private val keepUhd by lazy { DeviceVideo.canDecode4k() }
    private val hevcOk by lazy { DeviceVideo.canDecodeHevc() }
    /** medidor de velocidade do player (guardado ao fechar: o próximo canal já começa nessa qualidade) */
    private var bandwidthMeter: androidx.media3.exoplayer.upstream.DefaultBandwidthMeter? = null
    private var retryCount = 0
    private var consumedKey = -1
    private lateinit var panel: ChannelPanel
    /** sinopse e "FILME • 2015 • ★ 7.8 • 1h30" de filmes/episódios (buscados no painel) */
    private val vodInfo = HashMap<String, Pair<String?, String?>>()
    private val isVod get() = channels.getOrNull(index)?.kind?.let { it != ContentKind.LIVE } == true
    private val tvEpg by lazy { b.playerView.findViewById<TextView>(R.id.tvEpg) }

    /** Salva o progresso de filmes/episódios a cada 10 s. */
    private val progressSaver = object : Runnable {
        override fun run() {
            saveProgress()
            handler.postDelayed(this, 10_000)
        }
    }
    private val epgTicker = object : Runnable {
        override fun run() {
            channels.getOrNull(index)?.let { bindEpg(it) }
            handler.postDelayed(this, 30_000)
        }
    }
    private val nextEpisode = Runnable { if (index < channels.lastIndex) switchChannel(+1) }

    private val handler = Handler(Looper.getMainLooper())
    private val hideOsd = Runnable { b.osd.isVisible = false }
    // ---- vigia do ao vivo: canal 24h que "passa uma parte e trava na seguinte" ----
    private var lastLivePos = -1L
    private var stuckSince = 0L
    private var bufferingSince = 0L
    private val liveReconnects = ArrayDeque<Long>()

    // ---- canal ao vivo que caiu depois de muito tempo tocando ----
    /** o canal ao vivo atual já tocou (erro depois disso é queda da conexão, não canal quebrado) */
    private var livePlayed = false

    // ---- replay (catch-up) e pausa do ao vivo ----
    /** horário (relógio) do começo do trecho de replay tocando; 0 = ao vivo */
    private var tsStart = 0L
    /** último ponto (relógio) visto tocando no replay: reconexões continuam daqui */
    private var tsLast = 0L
    /** o replay atual já tocou (READY): erro depois disso reconecta, antes volta ao ao vivo */
    private var tsOpened = false
    /** replay que "acabou" logo de cara seguidas vezes (servidor sem o trecho) */
    private var tsQuickEnds = 0
    /** pedido de replay vindo do guia (ou de antes de sair do app), aplicado no playCurrent */
    private var pendingReplay = 0L
    /** pausa no ao vivo: quando e em que ponto */
    private var livePausedAt = 0L
    private var livePausedHead = 0L
    /** ◀◀/▶▶ apertados em sequência: destino acumulado, aplicado depois de uma pausa */
    private var seekPending = 0L
    private var seekBurst = 0
    private var seekLastPress = 0L
    private val seekApply = Runnable {
        val t = seekPending
        seekPending = 0L
        if (t > 0) startReplay(t)
    }
    /** desde quando o canal toca sem falhar (depois de 1 min estável as tentativas voltam a zero) */
    private var liveStableSince = 0L
    /** reconexões seguidas depois de erro no canal que já estava tocando */
    private var liveErrorStreak = 0
    private val liveErrorReconnect = Runnable {
        channels.getOrNull(index)?.takeIf { it.kind == ContentKind.LIVE }?.let { startMedia(it) }
    }

    // ---- imagem congelada com o som andando ----
    /** quadros que o decodificador de vídeo já entregou (desenhados + pulados + descartados) */
    private var lastFrames = -1
    private var framesStuckSince = 0L
    /** só vigia depois de ver o vídeo andar de verdade (rádio com foto fixa não reconecta à toa) */
    private var framesArmed = false

    /**
     * A cada segundo, no ao vivo: imagem parada (posição sem andar por 6 s), vídeo congelado com o
     * som andando (8 s) ou carregando há mais de 12 s → reconecta o canal. Pega a troca de episódio
     * dos canais 24h (o relógio do vídeo recomeça do zero e o player fica esperando), conexões que
     * caem sem erro e o decodificador de vídeo que trava depois de muito tempo no mesmo canal.
     */
    private val liveWatchdog = object : Runnable {
        override fun run() {
            val p = player
            val ch = channels.getOrNull(index)
            val now = android.os.SystemClock.elapsedRealtime()
            if (p != null && ch?.kind == ContentKind.LIVE && p.playWhenReady && !asking) {
                when (p.playbackState) {
                    Player.STATE_READY -> {
                        bufferingSince = 0L
                        if (liveStableSince == 0L) liveStableSince = now
                        if (now - liveStableSince > 20_000L) livePlayed = true
                        if (now - liveStableSince > 60_000L) liveErrorStreak = 0
                        val pos = p.currentPosition
                        if (tsStart > 0) { tsLast = tsStart + pos; tsOpened = true }
                        if (pos != lastLivePos) { lastLivePos = pos; stuckSince = now }
                        if (now - stuckSince > 6_000L || videoFrozen(p, now)) reconnectLive(R.string.live_resync_frozen)
                    }
                    Player.STATE_BUFFERING -> {
                        liveStableSince = 0L
                        framesStuckSince = now
                        if (bufferingSince == 0L) bufferingSince = now
                        else if (now - bufferingSince > 12_000L) reconnectLive(R.string.live_resync_slow)
                    }
                    else -> { bufferingSince = 0L; stuckSince = now; liveStableSince = 0L; framesStuckSince = now }
                }
            } else {
                bufferingSince = 0L; stuckSince = now; liveStableSince = 0L; framesStuckSince = now
            }
            if (controlsShown && tsStart > 0) updateTsUi()
            handler.postDelayed(this, 1_000L)
        }
    }

    /**
     * Vídeo congelado com o som andando: a posição avança pelo relógio do áudio, então só a
     * contagem de quadros do decodificador mostra que a imagem parou.
     */
    private fun videoFrozen(p: ExoPlayer, now: Long): Boolean {
        val counters = p.videoDecoderCounters
        if (counters == null || !p.isPlaying) { lastFrames = -1; framesStuckSince = now; return false }
        counters.ensureUpdated()
        val frames = counters.renderedOutputBufferCount + counters.skippedOutputBufferCount + counters.droppedBufferCount
        if (frames != lastFrames) {
            // 5+ quadros num segundo: é vídeo de verdade (não uma foto fixa de rádio)
            if (lastFrames >= 0 && frames - lastFrames >= 5) framesArmed = true
            lastFrames = frames
            framesStuckSince = now
            return false
        }
        return framesArmed && now - framesStuckSince > 8_000L
    }

    /** Zera o vigia de quadros (canal novo ou reaberto: o decodificador recomeça a contagem). */
    private fun resetFrameWatch() {
        lastFrames = -1
        framesArmed = false
        framesStuckSince = android.os.SystemClock.elapsedRealtime()
    }

    /** travadas do vigia (carregando / imagem parada) nos últimos 10 min, no canal atual */
    private val liveStalls = ArrayDeque<Long>()
    /** canais em que já avisamos que o servidor não entrega a qualidade alta (avisa uma vez) */
    private val slowHinted = HashSet<String>()

    /**
     * Reabre o canal ao vivo do ponto atual (no máx. 8 vezes por minuto, para não ficar em laço).
     * [reason]: texto mostrado; vindo do vigia (travou), conta para descer a qualidade do canal.
     */
    private fun reconnectLive(reason: Int = R.string.live_resync) {
        val ch = channels.getOrNull(index) ?: return
        val now = android.os.SystemClock.elapsedRealtime()
        if (reason != R.string.live_resync) {
            while (liveStalls.isNotEmpty() && now - liveStalls.first() > 10 * 60_000L) liveStalls.removeFirst()
            liveStalls.addLast(now)
            // FHD/4K travando seguido ("volta e trava logo"): o servidor não entrega essa qualidade
            // a tempo — reconectar só dá alguns segundos de folga. Passa para a versão de baixo.
            if (liveStalls.size >= 3) {
                liveStalls.clear()
                if (stepDownQuality(ch)) { liveReconnects.clear(); return }
            }
        }
        while (liveReconnects.isNotEmpty() && now - liveReconnects.first() > 60_000L) liveReconnects.removeFirst()
        // versão melhor travando seguido: volta para a de baixo
        if (liveReconnects.size >= 3 && chosen[ch.url] != null) { liveReconnects.clear(); if (fallbackVersion(ch)) return }
        if (liveReconnects.size >= 8) return
        liveReconnects.addLast(now)
        lastLivePos = -1L; stuckSince = now; bufferingSince = 0L
        b.tvStatus.setText(reason)
        b.tvStatus.isVisible = !(::panel.isInitialized && panel.isShowing)
        handler.postDelayed({ if (player?.playbackState == Player.STATE_READY) b.tvStatus.isVisible = false }, 3_000L)
        startMedia(ch)
    }

    /**
     * Canal FHD/4K que trava seguido: toca a melhor versão abaixo dela do mesmo canal (HD, SD…),
     * se a lista tiver, e lembra a troca por 2 horas. Versão escolhida à mão no menu não muda.
     * false = nada a fazer (já é HD/SD, sem versão menor ou escolha manual).
     */
    private fun stepDownQuality(ch: Channel): Boolean {
        if (ch.url in manualVersion) return false
        val playing = chosen[ch.url] ?: ch
        val tag = playing.qualityTag
        if (tag != QualityTag.FHD && tag != QualityTag.UHD) return false
        // índice das versões (fica pronto e guardado; sem a opção "melhor versão" é montado aqui)
        val idx = ChannelVersions.readyIndex(Session.live) ?: ChannelVersions.indexOf(Session.live)
        val mine = ChannelVersions.rank(tag, uhdOk = true)
        val lower = ChannelVersions.versionsOf(ch, idx, uhdOk)
            .filter {
                it.url != playing.url && it.url !in ChannelVersions.failed &&
                    ChannelVersions.rank(it.qualityTag, uhdOk = true) < mine && (hevcOk || !ChannelVersions.isHevc(it.name))
            }
            .maxWithOrNull(
                compareBy<Channel> { ChannelVersions.rank(it.qualityTag, uhdOk = true) }
                    .thenBy { if (ChannelVersions.isHevc(it.name)) 0 else 1 },
            )
        if (lower == null) {
            if (slowHinted.add(ch.url)) {
                Toast.makeText(this, getString(R.string.quality_slow_server, tag.label), Toast.LENGTH_LONG).show()
            }
            return false
        }
        if (playing.url != ch.url) ChannelVersions.failed += playing.url
        ChannelVersions.slowDown[ch.url] = lower to android.os.SystemClock.elapsedRealtime()
        if (lower.url == ch.url) chosen.remove(ch.url) else chosen[ch.url] = lower
        retryCount = 0
        mimeAttempt = 0
        mimeCandidates = StreamFactory.candidatesFor(lower.url)
        tvTitle.text = lower.name
        bindBanner(b.bannerOsd, ch)
        Toast.makeText(this, getString(R.string.quality_step_down, tag.label, lower.qualityTag?.label ?: lower.name),
            Toast.LENGTH_LONG).show()
        startMedia(ch)
        return true
    }

    private val retryRunnable = Runnable {
        player?.let { it.prepare(); it.playWhenReady = !asking }
    }
    /** Pergunta "continuar ou do início" aberta: o vídeo espera a escolha. */
    private val asking get() = resumeDialog?.isShowing == true || gating

    // ---- controle dos pais na hora do play (filmes/episódios) ----
    /** conferindo a classificação (o vídeo espera) */
    private var gating = false
    /** títulos liberados com o PIN nesta sessão do player */
    private val approved = HashSet<String>()
    /** série liberada vale para os episódios seguintes (não pede o PIN a cada episódio) */
    private fun gateKey(ch: Channel) = "${ch.kind}:${ch.refId ?: ch.url}"
    private var gateJob: kotlinx.coroutines.Job? = null

    private fun parentalRules() =
        com.iptv.player4k.security.ParentalPolicy.rules(store, PlaybackQueue.playlist?.id.orEmpty())

    /**
     * Canal ao vivo barrado pelas regras do perfil EM USO, conferido na hora do play: a fila pode ter
     * vindo de outro perfil, de um evento esportivo ou de antes do fim do desbloqueio de 30 min.
     */
    private fun liveBlocked(ch: Channel): Boolean {
        if (ch.kind != ContentKind.LIVE || gateKey(ch) in approved) return false
        // perfil adicionado (inclusive KIDS): só canais que o responsável liberou
        if (notAllowedForProfile(ch)) return true
        return parentalRules().isBlocked(ch.age, ch.group, ch.name)
    }

    /**
     * Conteúdo fora do que o responsável liberou para o perfil em uso (o Principal vê tudo).
     * Filme/série são conferidos no catálogo completo pela pasta ou pelo próprio título.
     */
    private fun notAllowedForProfile(ch: Channel): Boolean {
        val access = store.currentAccess(PlaybackQueue.playlist?.id.orEmpty()) ?: return false
        val raw = Session.rawLibrary
        return when (ch.kind) {
            ContentKind.LIVE -> !access.allowsChannel(ch)
            ContentKind.MOVIE -> raw.movie(ch.refId)?.let { !access.allowsMovie(it) } ?: true
            ContentKind.SERIES -> raw.series(ch.refId)?.let { !access.allowsSeries(it) } ?: true
        }
    }

    /**
     * Confere a classificação antes de tocar. Muitos servidores não mandam a idade na lista de
     * filmes, só nos detalhes: aqui ela é buscada (até 6 s) para o filme não escapar do bloqueio.
     * Bloqueado: pede o PIN dos pais; sem PIN (ou cancelado), não toca.
     */
    private fun ageGate(ch: Channel, onAllowed: () -> Unit) {
        gateJob?.cancel()
        val rules = parentalRules()
        if (!rules.enabled || gateKey(ch) in approved) { gating = false; onAllowed(); return }
        gating = true
        gateJob = lifecycleScope.launch {
            val (age, group) = resolveAge(ch)
            if (channels.getOrNull(index)?.url != ch.url) return@launch
            fun allow() {
                gating = false
                onAllowed()
            }
            if (!rules.isBlockedAtPlay(age, group, ch.name)) { allow(); return@launch }
            val shown = rules.effectiveAge(age, group, ch.name)
            val limit = if (rules.maxAge >= 18) "18" else com.iptv.player4k.security.AgeRating.name(rules.maxAge)
            val what = when {
                shown == null && !(group != null && group in rules.lockedGroups) -> getString(R.string.gate_unrated, limit)
                group != null && group in rules.lockedGroups -> getString(R.string.gate_group, group)
                shown != null && shown > rules.maxAge -> getString(R.string.gate_age, com.iptv.player4k.security.AgeRating.name(shown),
                    if (rules.maxAge >= 18) "18" else com.iptv.player4k.security.AgeRating.name(rules.maxAge))
                else -> getString(R.string.gate_adult)
            }
            if (store.hasPin) {
                com.iptv.player4k.ui.PinDialog.requireText(this@PlayerActivity, getString(R.string.gate_pin, what), onCancel = { finish() }) {
                    approved += gateKey(ch)
                    allow()
                }
            } else {
                Toast.makeText(this@PlayerActivity, getString(R.string.gate_blocked, what), Toast.LENGTH_LONG).show()
                finish()
            }
        }
    }

    /** Idade e categoria do título: da lista; sem idade, dos detalhes do servidor. */
    private suspend fun resolveAge(ch: Channel): Pair<Int?, String?> {
        val lib = Session.library
        val pl = PlaybackQueue.playlist
        val repo = com.iptv.player4k.data.LibraryRepository(this)
        return if (ch.kind == ContentKind.MOVIE) {
            val m = lib.movie(ch.refId)
            val age = ch.age ?: m?.age ?: (if (m != null && pl != null)
                kotlinx.coroutines.withTimeoutOrNull(6_000) { runCatching { repo.movieDetails(pl, m) }.getOrNull()?.age } else null)
                ?: com.iptv.player4k.security.AgeRating.fromTitle(m?.name ?: ch.name)
            age to (m?.category ?: ch.group)
        } else {
            val sr = lib.series(ch.refId)
            val age = ch.age ?: sr?.age ?: (if (sr != null && pl != null)
                kotlinx.coroutines.withTimeoutOrNull(6_000) { runCatching { repo.seriesDetails(pl, sr) }.getOrNull()?.age } else null)
                ?: com.iptv.player4k.security.AgeRating.fromTitle(sr?.name ?: ch.name)
            age to (sr?.category ?: ch.group)
        }
    }

    private val tvTitle by lazy { b.playerView.findViewById<TextView>(R.id.tvTitle) }
    private val tvInfo by lazy { b.playerView.findViewById<TextView>(R.id.tvInfo) }
    private val tvBadge by lazy { b.playerView.findViewById<TextView>(R.id.tvBadge) }
    private val timeRow by lazy { b.playerView.findViewById<View>(R.id.timeRow) }

    private val resizeModes = intArrayOf(
        AspectRatioFrameLayout.RESIZE_MODE_FIT,
        AspectRatioFrameLayout.RESIZE_MODE_ZOOM,
        AspectRatioFrameLayout.RESIZE_MODE_FILL,
    )
    private val resizeLabels = intArrayOf(R.string.resize_fit, R.string.resize_zoom, R.string.resize_fill)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityPlayerBinding.inflate(layoutInflater)
        setContentView(b.root)
        // TV: controles, faixa do guia e lista de canais dentro da área segura (overscan)
        com.iptv.player4k.ui.TvSafeArea.run {
            b.playerView.findViewById<View>(R.id.topBar)?.let { pad(it, left = 32, top = 18, right = 32) }
            b.playerView.findViewById<View>(R.id.bottomBar)?.let { pad(it, left = 32, right = 32, bottom = 20) }
            pad(b.osd, left = 32, right = 32, bottom = 20)
            pad(b.chPanel, left = 32, top = 20, right = 32, bottom = 20)
        }
        store = PlaylistStore(this)

        if (channels.isEmpty()) { finish(); return }
        index = (savedInstanceState?.getInt(EXTRA_INDEX) ?: intent.getIntExtra(EXTRA_INDEX, 0))
            .coerceIn(0, channels.lastIndex)
        pendingReplay = savedInstanceState?.getLong(EXTRA_REPLAY_START) ?: intent.getLongExtra(EXTRA_REPLAY_START, 0L)

        hideSystemUi()
        com.iptv.player4k.ui.SecureScreen.apply(this)
        setupControls()
        panel = ChannelPanel(
            b,
            onPick = { list, pos ->
                // troca a fila para o grupo escolhido (CH+/CH- andam dentro dele)
                if (list !== PlaybackQueue.channels) PlaybackQueue.set(PlaybackQueue.playlist, list)
                index = pos.coerceIn(0, channels.lastIndex)
                playCurrent()
            },
            onExit = { finish() },
        )

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val live = channels.getOrNull(index)?.kind == ContentKind.LIVE
                when {
                    panel.isShowing -> panel.back()
                    controlsShown -> b.playerView.hideController()
                    // canal ao vivo: voltar abre os grupos sem sair do canal
                    live && Session.live.isNotEmpty() -> openPanel(withGroups = true)
                    else -> finish()
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (channels.isEmpty()) return
        index = intent.getIntExtra(EXTRA_INDEX, index).coerceIn(0, channels.lastIndex)
        pendingReplay = intent.getLongExtra(EXTRA_REPLAY_START, 0L)
        playCurrent()
    }

    override fun onStart() {
        super.onStart()
        if (channels.isEmpty()) return
        if (player == null) {
            // voltou do seletor de legenda / de outro app: mantém áudio, legenda e qualidade
            // escolhidos e continua de onde estava, sem perguntar de novo
            val kept = keptTracks?.takeIf { it.first == channels.getOrNull(index)?.url }
            keptTracks = null
            quietResumeUrl = kept?.first
            initPlayer()
            playCurrent()
            if (kept != null) player?.trackSelectionParameters = kept.second
        }
        handler.postDelayed(progressSaver, 10_000)
        handler.postDelayed(epgTicker, 30_000)
        handler.removeCallbacks(liveWatchdog)
        handler.postDelayed(liveWatchdog, 2_000)
    }

    override fun onPause() {
        super.onPause()
        // a tela anterior volta (onResume) antes do onStop daqui: salva já
        saveProgress()
    }

    override fun onStop() {
        super.onStop()
        // saiu no meio do replay: ao voltar, continua do mesmo ponto (e não no ao vivo)
        if (tsStart > 0) pendingReplay = tsHead()
        handler.removeCallbacks(seekApply)
        releasePlayer()
    }

    override fun onDestroy() {
        resumeDialog?.dismiss()
        resumeDialog = null
        if (pipReceiverOn) runCatching { unregisterReceiver(pipReceiver) }
        pipReceiverOn = false
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt(EXTRA_INDEX, index)
        if (tsStart > 0 || pendingReplay > 0) outState.putLong(EXTRA_REPLAY_START, if (tsStart > 0) tsHead() else pendingReplay)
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

    // ------------------------------------------------------------------
    // Player
    // ------------------------------------------------------------------

    private fun initPlayer() {
        val renderers = DefaultRenderersFactory(this)
            .setEnableDecoderFallback(true)
            // FFmpeg (AC3, E-AC3, DTS, TrueHD…) só quando o aparelho não tem o decodificador:
            // o do aparelho continua primeiro (mais leve e manda Dolby para o receiver/soundbar)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
            // decodificação de vídeo escolhida: automática, hardware ou software
            .setMediaCodecSelector(Decoders.selector(store.decoderMode))
        videoDecoderName = null

        // tamanho do buffer escolhido nos Ajustes (pequeno, normal, grande, muito grande)
        val loadControl = BufferSize.loadControl(this, store.bufferLevel)

        // começa já na qualidade que a internet aguentou da última vez (em vez de SD e ir subindo devagar)
        val saved = store.lastBitrate
        val metered = runCatching {
            (getSystemService(CONNECTIVITY_SERVICE) as android.net.ConnectivityManager).isActiveNetworkMetered
        }.getOrDefault(false)
        val initial = (if (saved > 0) saved * 8 / 10 else if (metered) 2_500_000L else 6_000_000L)
            .coerceIn(1_500_000L, 40_000_000L)
        val meter = androidx.media3.exoplayer.upstream.DefaultBandwidthMeter.Builder(this)
            .setInitialBitrateEstimate(initial)
            .build()
        bandwidthMeter = meter
        // sobe de qualidade após 5 s de folga (padrão 10 s) e usa 80% da banda medida (padrão 70%)
        val selector = androidx.media3.exoplayer.trackselection.DefaultTrackSelector(
            this,
            androidx.media3.exoplayer.trackselection.AdaptiveTrackSelection.Factory(5_000, 25_000, 25_000, 0.8f),
        )

        val p = ExoPlayer.Builder(this, renderers)
            .setLoadControl(loadControl)
            .setBandwidthMeter(meter)
            .setTrackSelector(selector)
            .build()

        // Sem limite pelo tamanho da tela: permite 4K quando a banda suporta.
        p.trackSelectionParameters = PlayerPrefs.apply(
            p.trackSelectionParameters.buildUpon()
                .clearViewportSizeConstraints()
                .setForceHighestSupportedBitrate(store.forceMaxQuality),
            store,
        ).build()

        // "Melhorar imagem": filtro na placa de vídeo (desligado sozinho se o aparelho falhar com ele)
        effectsOn = false
        val level = store.enhanceLevel
        val lowRam = (getSystemService(ACTIVITY_SERVICE) as android.app.ActivityManager).isLowRamDevice
        if (level > 0 && !store.enhanceBroken && !lowRam) {
            effectsOn = runCatching { p.setVideoEffects(ImageEnhancer.effects(level)); true }.getOrDefault(false)
        }
        PlayerPrefs.styleSubtitles(b.playerView.subtitleView, store)

        p.addListener(listener)
        p.setVideoFrameMetadataListener(fpsMeter)
        // "Máximo" pesado demais para o aparelho (perde 50+ quadros em menos de 20 s): desce para "Forte"
        p.addAnalyticsListener(object : androidx.media3.exoplayer.analytics.AnalyticsListener {
            override fun onVideoDecoderInitialized(
                eventTime: androidx.media3.exoplayer.analytics.AnalyticsListener.EventTime, decoderName: String,
                initializedTimestampMs: Long, initializationDurationMs: Long,
            ) {
                videoDecoderName = decoderName
            }

            override fun onDroppedVideoFrames(
                eventTime: androidx.media3.exoplayer.analytics.AnalyticsListener.EventTime, droppedFrames: Int, elapsedMs: Long,
            ) {
                if (!effectsOn || store.enhanceLevel != ImageEnhancer.MAX || droppedFrames < 50 || elapsedMs > 20_000) return
                store.enhanceLevel = ImageEnhancer.STRONG
                handler.post {
                    Toast.makeText(this@PlayerActivity, R.string.enhance_max_heavy, Toast.LENGTH_LONG).show()
                    restartPlayback()
                }
            }
        })
        b.playerView.player = p
        b.playerView.resizeMode = resizeModes[store.resizeMode.coerceIn(0, resizeModes.lastIndex)]
        player = p
    }

    /** escolhas de faixas guardadas quando o player é liberado com a tela ainda aberta */
    private var keptTracks: Pair<String, androidx.media3.common.TrackSelectionParameters>? = null
    /** conteúdo que continua sem a pergunta "continuar ou começar do início" (volta do seletor/outro app) */
    private var quietResumeUrl: String? = null

    private fun releasePlayer() {
        handler.removeCallbacks(retryRunnable)
        handler.removeCallbacks(liveErrorReconnect)
        handler.removeCallbacks(progressSaver)
        handler.removeCallbacks(epgTicker)
        handler.removeCallbacks(nextEpisode)
        handler.removeCallbacks(liveWatchdog)
        handler.removeCallbacks(noVideoCheck)
        saveProgress()
        bandwidthMeter?.bitrateEstimate?.takeIf { it > 0 }?.let { store.lastBitrate = it }
        bandwidthMeter = null
        keptTracks = player?.takeIf { !isFinishing && channels.isNotEmpty() }
            ?.let { channels[index.coerceIn(0, channels.lastIndex)].url to it.trackSelectionParameters }
        player?.let {
            it.removeListener(listener)
            it.release()
        }
        player = null
        b.playerView.player = null
    }

    private fun playCurrent() {
        val p = player ?: return
        val ch = channels[index]
        handler.removeCallbacks(retryRunnable)
        handler.removeCallbacks(liveErrorReconnect)
        handler.removeCallbacks(nextEpisode)
        handler.removeCallbacks(noVideoCheck)
        versionJob?.cancel()
        noVideoStep = 0
        retryCount = 0
        livePlayed = false
        liveStableSince = 0L
        liveErrorStreak = 0
        liveStalls.clear()
        mimeAttempt = 0
        lastLivePos = -1L
        stuckSince = android.os.SystemClock.elapsedRealtime()
        bufferingSince = 0L
        liveReconnects.clear()
        handler.removeCallbacks(seekApply)
        seekPending = 0L
        livePausedAt = 0L
        tsLast = 0L; tsOpened = false; tsQuickEnds = 0
        tsStart = if (ch.kind == ContentKind.LIVE) pendingReplay else 0L
        pendingReplay = 0L
        mimeCandidates = StreamFactory.candidatesFor(ch.url)
        hideError()
        b.tvStatus.isVisible = false

        tvTitle.text = ch.name
        tvInfo.text = ch.group
        tvBadge.isVisible = false
        techLabel = ""

        // limpa escolhas manuais de faixas do canal anterior
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .clearOverridesOfType(C.TRACK_TYPE_VIDEO)
            .clearOverridesOfType(C.TRACK_TYPE_AUDIO)
            .clearOverridesOfType(C.TRACK_TYPE_TEXT)
            .build()

        if (ch.kind == ContentKind.LIVE) PlaybackQueue.playlist?.let { store.addRecent(it.id, ch.url) }
        val single = channels.size <= 1
        // multi-tela não existe no perfil KIDS
        val multiOk = ch.kind == ContentKind.LIVE && !store.currentProfile.kids
        b.playerView.findViewById<View>(R.id.btnMulti)?.isVisible = multiOk
        b.playerView.findViewById<View>(R.id.btnRecord)?.isVisible = multiOk && !com.iptv.player4k.data.YouTube.isYoutube(ch.url)
        updateRecUi()
        // PiP: janela do sistema no celular; na TV, a "Janela" da multi-tela (só ao vivo)
        b.playerView.findViewById<View>(R.id.btnPip)?.isVisible = (canPip() && !isTv()) || multiOk
        b.playerView.findViewById<View>(R.id.btnPrev)?.isVisible = !single
        b.playerView.findViewById<View>(R.id.btnNext)?.isVisible = !single
        bindEpg(ch)
        updateLiveUi()
        showOsd(ch)
        // filme/episódio: o vídeo só é carregado depois de conferir a classificação
        // (nem o primeiro quadro aparece atrás do pedido de PIN)
        if (ch.kind != ContentKind.LIVE) {
            p.stop()
            p.clearMediaItems()
            if (notAllowedForProfile(ch)) {
                android.widget.Toast.makeText(this, R.string.content_not_allowed, android.widget.Toast.LENGTH_LONG).show()
                finish()
                return
            }
            ageGate(ch) {
                startMedia(ch)
                resumeSaved(ch)
            }
            loadVodInfo(ch)
        } else {
            gateJob?.cancel()
            gating = false
            if (liveBlocked(ch)) {
                p.stop()
                p.clearMediaItems()
                if (!store.currentProfile.kids && store.hasPin) {
                    gating = true
                    com.iptv.player4k.ui.PinDialog.requireText(this, getString(R.string.gate_pin, ch.name), onCancel = { finish() }) {
                        gating = false
                        approved += gateKey(ch)
                        if (channels.getOrNull(index)?.url == ch.url) startLive(ch)
                    }
                } else {
                    android.widget.Toast.makeText(this, R.string.live_blocked, android.widget.Toast.LENGTH_LONG).show()
                    finish()
                }
                return
            }
            startLive(ch)
        }
    }

    /** Canal do YouTube: toca no player oficial do YouTube (mesma fila, CH+/CH- continuam). */
    private fun startLive(ch: Channel) {
        if (com.iptv.player4k.data.YouTube.isYoutube(ch.url)) {
            player?.stop()
            com.iptv.player4k.ui.youtube.YoutubeActivity.start(this, index)
            finish()
            @Suppress("DEPRECATION") overridePendingTransition(0, 0)
            return
        }
        versionJob?.cancel()
        // este canal travava na qualidade alta há pouco: continua na versão de baixo (por 2 h)
        val slow = ChannelVersions.slowDown[ch.url]
            ?.takeIf { android.os.SystemClock.elapsedRealtime() - it.second < 2 * 60 * 60_000L }?.first
        if (ch.kind == ContentKind.LIVE && slow != null && ch.url !in manualVersion) {
            if (slow.url == ch.url) chosen.remove(ch.url) else chosen[ch.url] = slow
            mimeCandidates = StreamFactory.candidatesFor(slow.url)
            mimeAttempt = 0
            tvTitle.text = slow.name
            startMedia(ch)
            return
        }
        if (ch.kind == ContentKind.LIVE && store.autoBestVersion && ch.url !in manualVersion) {
            val all = Session.live
            val ready = ChannelVersions.readyIndex(all)
            if (ready != null) {
                pickVersion(ch, ready)
                startMedia(ch)
            } else {
                // lista enorme ainda sendo indexada: espera (só na primeira vez) fora da tela
                versionJob = lifecycleScope.launch {
                    val idx = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { ChannelVersions.indexOf(all) }
                    if (channels.getOrNull(index)?.url != ch.url) return@launch
                    pickVersion(ch, idx)
                    startMedia(ch)
                }
            }
            return
        }
        startMedia(ch)
    }

    /** Escolhe a melhor versão do canal que ainda não falhou (ou a própria). */
    private fun pickVersion(ch: Channel, idx: ChannelVersions.Index) {
        val before = chosen[ch.url]
        val best = ChannelVersions.betterThan(ch, idx, uhdOk, ChannelVersions.failed, keepUhd, hevcOk).firstOrNull()
        if (best == null) {
            chosen.remove(ch.url)
            if (before != null) { mimeCandidates = StreamFactory.candidatesFor(ch.url); mimeAttempt = 0 }
            return
        }
        chosen[ch.url] = best
        mimeCandidates = StreamFactory.candidatesFor(best.url)
        mimeAttempt = 0
        tvTitle.text = best.name
        bindBanner(b.bannerOsd, ch)
        if (before?.url != best.url) {
            Toast.makeText(this, getString(R.string.best_version_now, best.qualityTag?.label ?: best.name), Toast.LENGTH_SHORT).show()
        }
    }

    /**
     * A versão melhor não abriu (ou trava sem parar): marca como falha e vai para a próxima,
     * até voltar à versão que a pessoa escolheu na lista. false = já estava na original.
     */
    private fun fallbackVersion(ch: Channel): Boolean {
        val alt = chosen[ch.url] ?: return false
        ChannelVersions.failed += alt.url
        val next = if (ch.url in manualVersion) null else ChannelVersions.readyIndex(Session.live)
            ?.let { ChannelVersions.betterThan(ch, it, uhdOk, ChannelVersions.failed, keepUhd, hevcOk).firstOrNull() }
        if (next != null) chosen[ch.url] = next else chosen.remove(ch.url)
        manualVersion.remove(ch.url)
        val now = next ?: ch
        retryCount = 0
        mimeAttempt = 0
        mimeCandidates = StreamFactory.candidatesFor(now.url)
        tvTitle.text = now.name
        bindBanner(b.bannerOsd, ch)
        Toast.makeText(this, getString(R.string.best_version_fallback,
            alt.qualityTag?.label ?: alt.name, now.qualityTag?.label ?: now.name), Toast.LENGTH_LONG).show()
        startMedia(ch)
        return true
    }

    /** Menu "Versões deste canal": automático ou uma versão fixa. */
    private fun showVersionsDialog() {
        val ch = channels.getOrNull(index) ?: return
        val idx = ChannelVersions.readyIndex(Session.live) ?: ChannelVersions.indexOf(Session.live)
        val list = ChannelVersions.versionsOf(ch, idx, uhdOk)
        val cur = chosen[ch.url] ?: ch
        val labels = listOf(getString(R.string.versions_auto)) +
            list.map { v -> v.name + (if (v.url == cur.url) "  ▶" else "") + (if (v.url in ChannelVersions.failed) "  ⚠" else "") }
        val sel = if (ch.url !in manualVersion) 0 else list.indexOfFirst { it.url == cur.url } + 1
        MaterialAlertDialogBuilder(this).setTitle(R.string.versions_title)
            .setSingleChoiceItems(labels.toTypedArray(), sel) { d, which ->
                d.dismiss()
                retryCount = 0
                hideError()
                ChannelVersions.slowDown.remove(ch.url)
                if (which == 0) {
                    manualVersion.remove(ch.url)
                    ChannelVersions.failed.removeAll(list.map { it.url }.toSet()) // nova chance para todas
                    chosen.remove(ch.url)
                    mimeCandidates = StreamFactory.candidatesFor(ch.url)
                    mimeAttempt = 0
                    tvTitle.text = ch.name
                    if (store.autoBestVersion) pickVersion(ch, idx)
                } else {
                    val v = list[which - 1]
                    manualVersion += ch.url
                    ChannelVersions.failed.remove(v.url)
                    if (v.url == ch.url) chosen.remove(ch.url) else chosen[ch.url] = v
                    mimeCandidates = StreamFactory.candidatesFor(v.url)
                    mimeAttempt = 0
                    tvTitle.text = v.name
                }
                bindBanner(b.bannerOsd, ch)
                startMedia(ch)
            }.showTracked()
    }

    private var resumeDialog: androidx.appcompat.app.AlertDialog? = null

    /**
     * Filme/episódio já começado: pergunta se continua de onde parou ou começa do início.
     * O vídeo fica pausado até a escolha; voltar (◀ do controle) fecha a pergunta e continua.
     */
    private fun resumeSaved(ch: Channel) {
        resumeDialog?.dismiss()
        resumeDialog = null
        val pid = PlaybackQueue.playlist?.id ?: return
        val saved = store.progress(pid, ch.url) ?: return
        if (!saved.inProgress) return
        val p = player ?: return
        val quiet = quietResumeUrl == ch.url
        quietResumeUrl = null
        if (quiet) {
            p.seekTo(saved.position)
            p.playWhenReady = true
            return
        }
        p.playWhenReady = false
        var chosen = false
        fun start(fromStart: Boolean) {
            if (chosen) return
            chosen = true
            resumeDialog = null
            if (channels.getOrNull(index)?.url != ch.url) return
            player?.let {
                it.seekTo(if (fromStart) 0L else saved.position)
                it.playWhenReady = true
            }
        }
        val pos = Fmt.clock(saved.position)
        val msg = if (saved.duration > 0) getString(R.string.resume_msg_of, pos, Fmt.clock(saved.duration))
        else getString(R.string.resume_msg, pos)
        resumeDialog = MaterialAlertDialogBuilder(this)
            .setTitle(ch.name)
            .setMessage(msg)
            .setPositiveButton(getString(R.string.resume_continue, pos)) { _, _ -> start(false) }
            .setNegativeButton(R.string.resume_restart) { _, _ -> start(true) }
            .setOnCancelListener { start(false) }
            .showTracked()
            .also { d ->
                // controle remoto: o foco começa em "Continuar"
                d.getButton(android.content.DialogInterface.BUTTON_POSITIVE)?.requestFocus()
            }
    }

    private fun saveProgress() {
        val p = player ?: return
        val ch = channels.getOrNull(index) ?: return
        if (ch.kind == ContentKind.LIVE || p.isCurrentMediaItemLive) return
        val pid = PlaybackQueue.playlist?.id ?: return
        val dur = p.duration
        val pos = p.currentPosition
        if (dur <= 0 || dur == C.TIME_UNSET || pos < 5_000) return
        val ended = p.playbackState == Player.STATE_ENDED
        store.saveProgress(
            pid,
            Progress(
                url = ch.url, position = if (ended) dur else pos, duration = dur,
                updatedAt = System.currentTimeMillis(), kind = ch.kind, refId = ch.refId, title = ch.name,
            )
        )
    }

    /** Resolução/codec do vídeo atual, mostrado no canto da faixa ("Full HD • HEVC"). */
    private var techLabel: String = ""

    private val ctlBanner by lazy {
        com.iptv.player4k.databinding.ViewEpgBannerBinding.bind(b.playerView.findViewById(R.id.bannerCtl))
    }

    /** Atualiza as duas faixas de baixo (a do controle e a da troca de canal). */
    private fun bindEpg(ch: Channel) {
        tvEpg.isVisible = false
        bindBanner(ctlBanner, ch)
        bindBanner(b.bannerOsd, ch)
    }

    private fun bindBanner(v: com.iptv.player4k.databinding.ViewEpgBannerBinding, ch: Channel) {
        val live = ch.kind == ContentKind.LIVE
        val epg = Session.epg
        val now = System.currentTimeMillis()

        val logo = ch.logo ?: epg?.logo(ch)
        val art = com.iptv.player4k.util.CoverArt.channel(ch.name)
        if (logo.isNullOrBlank()) v.ivBnLogo.setImageDrawable(art)
        else if (v.ivBnLogo.tag != logo) {
            v.ivBnLogo.tag = logo
            v.ivBnLogo.load(logo) { error(art) }
        }

        v.tvBnNumber.isVisible = live
        v.tvBnNumber.text = (index + 1).toString()
        v.tvBnChannel.text = if (live) (chosen[ch.url]?.name ?: ch.name) else ch.group
        v.tvBnTech.text = techLabel
        v.tvBnTech.isVisible = false
        v.tvBnLive.isVisible = live

        val lp = v.ivBnLogo.layoutParams
        val d = resources.displayMetrics.density
        lp.width = ((if (live) 104 else 84) * d).toInt()
        lp.height = ((if (live) 70 else 126) * d).toInt()
        v.ivBnLogo.layoutParams = lp
        if (!live) {
            // filme/episódio: capa, "FILME • ano • nota • duração", título e sinopse
            val info = vodInfo[ch.url]
            v.tvBnChannel.text = info?.second ?: getString(if (ch.kind == ContentKind.MOVIE) R.string.kind_movie else R.string.kind_series)
            v.tvBnTitle.text = ch.name
            v.bnTimeRow.isVisible = false
            v.tvBnNext.isVisible = false
            v.tvBnDesc.maxLines = 5
            v.tvBnDesc.text = info?.first ?: ch.description ?: getString(R.string.no_plot)
            v.tvBnDesc.isVisible = true
            return
        }
        v.tvBnDesc.maxLines = 2
        val cur = epg?.now(ch, now)
        if (cur == null) {
            v.tvBnTitle.text = if (live) getString(R.string.epg_no_info) else ch.name
            v.bnTimeRow.isVisible = false
            v.tvBnNext.isVisible = false
            v.tvBnDesc.text = if (live) null else ch.description
            v.tvBnDesc.isVisible = !v.tvBnDesc.text.isNullOrBlank()
            return
        }
        v.tvBnTitle.text = cur.title
        v.bnTimeRow.isVisible = true
        v.tvBnStart.text = Fmt.time(cur.start)
        v.tvBnEnd.text = Fmt.time(cur.stop)
        v.bnProgress.setProgressCompat((cur.progress(now) * 1000).toInt(), false)
        v.tvBnRemaining.text = getString(R.string.epg_remaining, ((cur.stop - now) / 60_000L).toInt().coerceAtLeast(1))
        v.tvBnDesc.text = cur.desc
        v.tvBnDesc.isVisible = !cur.desc.isNullOrBlank()
        val next = epg?.next(ch, now)
        v.tvBnNext.isVisible = next != null
        v.tvBnNext.text = next?.let { "${getString(R.string.epg_next)}  ${Fmt.time(it.start)} · ${it.title}" }
    }

    private fun openPanel(withGroups: Boolean = false) {
        if (channels.isEmpty()) return
        b.playerView.hideController()
        handler.removeCallbacks(hideOsd)
        b.osd.isVisible = false
        // a caixa de erro não fica por cima do painel (dá para escolher outro canal)
        b.errorView.isVisible = false
        panel.show(channels, index, withGroups)
    }

    /** Sinopse e ficha do filme/série (lista ou painel Xtream), mostradas ao apertar OK. */
    private fun loadVodInfo(ch: Channel) {
        if (vodInfo.containsKey(ch.url)) return
        val pl = PlaybackQueue.playlist ?: return
        val lib = Session.library
        val repo = com.iptv.player4k.data.LibraryRepository(this)
        lifecycleScope.launch {
            val info: Pair<String?, String?> = if (ch.kind == ContentKind.MOVIE) {
                val m = lib.movie(ch.refId)
                val d = m?.let { runCatching { repo.movieDetails(pl, it) }.getOrNull() }
                (ch.description ?: d?.plot ?: m?.plot) to listOfNotNull(
                    getString(R.string.kind_movie), d?.year ?: m?.year, Fmt.rating(d?.rating ?: m?.rating),
                    d?.durationSecs?.takeIf { it > 0 }?.let { Fmt.duration(it / 60) }, d?.genre ?: m?.category,
                ).joinToString("  •  ")
            } else {
                val s = lib.series(ch.refId)
                val d = s?.let { runCatching { repo.seriesDetails(pl, it) }.getOrNull() }
                val ep = d?.episodes?.firstOrNull { it.url == ch.url } ?: s?.episodes?.firstOrNull { it.url == ch.url }
                (ch.description ?: ep?.plot ?: d?.plot ?: s?.plot) to listOfNotNull(
                    getString(R.string.kind_series), s?.name, d?.year ?: s?.year, Fmt.rating(d?.rating ?: s?.rating),
                ).joinToString("  •  ")
            }
            vodInfo[ch.url] = info
            if (channels.getOrNull(index)?.url == ch.url) bindEpg(ch)
        }
    }

    private fun startMedia(ch: Channel) {
        val p = player ?: return
        videoShown = false
        handler.removeCallbacks(noVideoCheck)
        handler.removeCallbacks(liveErrorReconnect)
        resetFrameWatch()
        fpsMeter.restart()
        measuredFps = 0f
        // replay: o mesmo canal pelo arquivo do servidor, a partir do ponto em que estava
        val replay = if (tsStart > 0 && ch.kind == ContentKind.LIVE) replayChannel(ch) else null
        if (tsStart > 0 && replay == null) {
            tsStart = 0L
            Toast.makeText(this, R.string.ts_no_archive, Toast.LENGTH_LONG).show()
        }
        updateTsUi()
        // pode ser outra versão (FHD/4K) do mesmo canal
        val main = if (replay != null) StreamFactory.create(this, replay, null)
        else StreamFactory.create(this, chosen[ch.url] ?: ch, mimeCandidates.getOrNull(mimeAttempt))
        // legenda aberta do aparelho para este conteúdo: entra junto como mais uma faixa
        val ext = externalSubs[ch.url]
        val source = if (ext == null) main else runCatching {
            androidx.media3.exoplayer.source.MergingMediaSource(main, externalSubtitleSource(ext.first, ext.second))
        }.getOrDefault(main)
        p.setMediaSource(source)
        p.prepare()
        p.playWhenReady = !asking
    }

    /**
     * Legenda do aparelho como fonte própria. O Media3 1.5 só aceita legenda já convertida na
     * leitura (SubtitleExtractor); a fonte de "amostra única" antiga derrubava o player (erro 1004).
     */
    private fun externalSubtitleSource(uri: android.net.Uri, mime: String): androidx.media3.exoplayer.source.MediaSource {
        val format = androidx.media3.common.Format.Builder()
            .setId("legenda-aparelho")
            .setSampleMimeType(mime).setLanguage("pt-BR").setLabel(getString(R.string.sub_file_label))
            .setSelectionFlags(C.SELECTION_FLAG_DEFAULT).build()
        val parsers = androidx.media3.extractor.text.DefaultSubtitleParserFactory()
        require(parsers.supportsFormat(format)) { "formato de legenda não suportado: $mime" }
        val extractors = androidx.media3.extractor.ExtractorsFactory {
            arrayOf(androidx.media3.extractor.text.SubtitleExtractor(parsers.create(format), format))
        }
        return androidx.media3.exoplayer.source.ProgressiveMediaSource.Factory(DefaultDataSource.Factory(this), extractors)
            .createMediaSource(MediaItem.fromUri(uri.toString()))
    }

    private val listener = object : Player.Listener {
        override fun onPlaybackStateChanged(state: Int) {
            if (state == Player.STATE_READY) {
                retryCount = 0
                if (tsStart > 0) tsOpened = true
                if (!videoShown) { handler.removeCallbacks(noVideoCheck); handler.postDelayed(noVideoCheck, NO_VIDEO_MS) }
                b.tvStatus.isVisible = false
                hideError()
                updateLiveUi()
            }
            // canal ao vivo "acabou" (o servidor fechou a conexão entre um episódio e outro,
            // comum em canais 24h): reconecta na hora em vez de ficar parado
            if (state == Player.STATE_ENDED && !isVod && tsStart > 0) {
                replayEnded()
                return
            }
            if (state == Player.STATE_ENDED && !isVod) {
                reconnectLive()
                return
            }
            if (state == Player.STATE_ENDED && isVod) {
                saveProgress()
                val ch = channels.getOrNull(index)
                if (ch?.kind == ContentKind.SERIES && index < channels.lastIndex) {
                    b.tvStatus.setText(R.string.next_episode_in)
                    b.tvStatus.isVisible = true
                    handler.postDelayed(nextEpisode, 4_000)
                }
            }
        }

        override fun onRenderedFirstFrame() {
            videoShown = true
            handler.removeCallbacks(noVideoCheck)
        }

        override fun onVideoSizeChanged(videoSize: VideoSize) {
            updateVideoInfo()
            if (Build.VERSION.SDK_INT >= 26 && isInPictureInPictureMode) {
                runCatching { setPictureInPictureParams(pipParams()) }
            }
        }

        override fun onTracksChanged(tracks: Tracks) {
            updateVideoInfo()
            val hasAudio = tracks.groups.count { it.type == C.TRACK_TYPE_AUDIO } > 1 ||
                tracks.groups.any { it.type == C.TRACK_TYPE_AUDIO && it.length > 1 }
            val hasText = tracks.groups.any { it.type == C.TRACK_TYPE_TEXT }
            // sempre visíveis: com uma faixa só o menu explica e mostra as preferências
            b.playerView.findViewById<View>(R.id.btnAudio)?.isVisible = true
            b.playerView.findViewById<View>(R.id.btnSubtitle)?.isVisible = true
            lastHasAudio = hasAudio; lastHasText = hasText
        }

        override fun onPlayerError(error: PlaybackException) = handleError(error)

        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            updatePlayLiveIcon()
            livePauseChanged(playWhenReady)
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            // atualiza o ícone play/pausa da janela PiP
            if (Build.VERSION.SDK_INT >= 26 && isInPictureInPictureMode) {
                runCatching { setPictureInPictureParams(pipParams()) }
            }
        }
    }

    private fun handleError(error: PlaybackException) {
        val p = player ?: return
        val ch = channels[index]
        if (effectsOn && (error.errorCode == PlaybackException.ERROR_CODE_VIDEO_FRAME_PROCESSOR_INIT_FAILED ||
                error.errorCode == PlaybackException.ERROR_CODE_VIDEO_FRAME_PROCESSING_FAILED)
        ) {
            // o aparelho não aguentou o filtro de imagem: desliga e continua o vídeo normal
            store.enhanceBroken = true
            Toast.makeText(this, R.string.enhance_failed, Toast.LENGTH_LONG).show()
            restartPlayback()
            return
        }
        // replay que nem abriu (servidor sem esse trecho, fuso errado, painel sem timeshift): ao vivo
        if (tsStart > 0 && !tsOpened && ch.kind == ContentKind.LIVE) {
            Toast.makeText(this, R.string.ts_failed, Toast.LENGTH_LONG).show()
            goLive()
            return
        }
        // Canal ao vivo que já estava tocando e caiu (link do servidor venceu, conexão derrubada,
        // limite de conexões do painel enquanto a antiga não fecha, pacote corrompido): abre o canal
        // de novo do zero, com espera crescente, em vez de parar na tela de erro. Não troca o tipo
        // de stream (TS/HLS) — ele já funcionava.
        if (ch.kind == ContentKind.LIVE && livePlayed &&
            error.errorCode != PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW &&
            liveErrorStreak < LIVE_ERROR_RETRIES
        ) {
            liveErrorStreak++
            val wait = minOf(2_000L shl minOf(liveErrorStreak - 1, 4), 30_000L) // 2, 4, 8, 16, 30, 30… s
            hideError()
            b.tvStatus.text = getString(R.string.reconnecting, liveErrorStreak, LIVE_ERROR_RETRIES)
            b.tvStatus.isVisible = !(::panel.isInitialized && panel.isShowing)
            handler.removeCallbacks(retryRunnable)
            handler.removeCallbacks(liveErrorReconnect)
            handler.postDelayed(liveErrorReconnect, wait)
            return
        }
        when (error.errorCode) {
            PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW -> {
                p.seekToDefaultPosition()
                p.prepare()
                return
            }
            PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED,
            PlaybackException.ERROR_CODE_PARSING_CONTAINER_MALFORMED,
            PlaybackException.ERROR_CODE_PARSING_MANIFEST_MALFORMED,
            PlaybackException.ERROR_CODE_PARSING_MANIFEST_UNSUPPORTED,
            PlaybackException.ERROR_CODE_IO_INVALID_HTTP_CONTENT_TYPE -> {
                if (mimeAttempt + 1 < mimeCandidates.size) {
                    mimeAttempt++
                    startMedia(ch)
                    return
                }
            }
            PlaybackException.ERROR_CODE_IO_UNSPECIFIED,
            PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
            PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
            PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS,
            PlaybackException.ERROR_CODE_TIMEOUT -> {
                // 4xx (404, 403…) = canal fora do ar/sem acesso: não insiste.
                val permanent = (httpStatus(error) ?: 0) in 400..499
                if (!permanent && retryCount < MAX_RETRIES) {
                    retryCount++
                    b.tvStatus.text = getString(R.string.reconnecting, retryCount, MAX_RETRIES)
                    b.tvStatus.isVisible = !(::panel.isInitialized && panel.isShowing)
                    handler.postDelayed(retryRunnable, 1_500L * retryCount)
                    return
                }
            }
        }
        b.tvStatus.isVisible = false
        if (ch.kind == ContentKind.LIVE && fallbackVersion(ch)) return
        showError(error)
    }

    private fun showError(error: PlaybackException) {
        val msg = when (error.errorCode) {
            in 2000..2999 -> if (error.errorCode == PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS)
                R.string.err_play_http else R.string.err_play_network
            in 3000..3999 -> R.string.err_play_format
            in 4000..4999 -> R.string.err_play_decoder
            in 6000..6999 -> R.string.err_play_drm
            else -> R.string.err_play_generic
        }
        b.tvError.setText(msg)
        // código numérico para o suporte (o nome técnico em inglês não ajuda quem lê)
        b.tvErrorCode.text = getString(R.string.err_code, error.errorCode) + (httpStatus(error)?.let { " · HTTP $it" } ?: "")
        // com o painel de canais aberto, o erro não cobre a lista (aparece ao fechar o painel ou trocar)
        if (panel.isShowing) return
        b.playerView.hideController()
        b.errorView.isVisible = true
        b.btnRetry.requestFocus()
    }

    private fun httpStatus(error: PlaybackException): Int? {
        var c: Throwable? = error.cause
        while (c != null) {
            if (c is HttpDataSource.InvalidResponseCodeException) return c.responseCode
            c = c.cause
        }
        return null
    }

    private fun hideError() {
        b.errorView.isVisible = false
    }

    /** Canal ao vivo: sem barra de tempo e sem botões no meio da tela (a faixa do guia fica livre). */
    private fun updateLiveUi() {
        val ch = channels.getOrNull(index)
        val live = ch?.kind == ContentKind.LIVE || player?.isCurrentMediaItemLive == true
        timeRow?.isVisible = !live
        // centro livre também em filmes: play/pausa e anterior/próximo ficam na linha de baixo
        b.playerView.findViewById<View>(R.id.centerControls)?.isVisible = false
        b.playerView.findViewById<View>(R.id.liveNav)?.isVisible = true
        b.playerView.findViewById<View>(R.id.btnChannels)?.isVisible = live && channels.size > 1
        b.playerView.findViewById<View>(R.id.btnPrevLive)?.isVisible = channels.size > 1
        b.playerView.findViewById<View>(R.id.btnNextLive)?.isVisible = channels.size > 1
        updatePlayLiveIcon()
        updateTsUi()
    }

    private fun updatePlayLiveIcon() {
        b.playerView.findViewById<ImageButton>(R.id.btnPlayLive)?.setImageResource(
            if (player?.playWhenReady == false) R.drawable.ic_pip_play else R.drawable.ic_pip_pause
        )
    }

    private fun updateVideoInfo() {
        val p = player ?: return
        val ch = channels.getOrNull(index) ?: return
        // videoFormat pode ainda ser do canal anterior enquanto o novo carrega
        val f = if (p.currentTracks.isTypeSelected(C.TRACK_TYPE_VIDEO)) p.videoFormat else null
        if (f == null || f.width <= 0) {
            tvBadge.isVisible = false
            tvInfo.text = ch.group
            return
        }
        val res = VideoLabels.resolution(f.width, f.height)
        val hdr = VideoLabels.hdrName(f)
        tvBadge.text = listOfNotNull(res.replace(" UHD", "").replace(" QHD", ""), hdr).joinToString(" ")
        tvBadge.isVisible = false // visual limpo: qualidade só no botão HQ

        val info = listOfNotNull(
            "${f.width}x${f.height}",
            VideoLabels.codec(f.sampleMimeType),
            VideoLabels.fps(f.frameRate),
            VideoLabels.bitrate(f.bitrate),
            p.audioFormat?.let { VideoLabels.codec(it.sampleMimeType) },
        ).joinToString(" • ")
        tvInfo.text = "${ch.group}  |  $info"

        techLabel = listOfNotNull(res, hdr, VideoLabels.codec(f.sampleMimeType)).joinToString(" • ")


        if ((store.matchDisplayMode || store.matchFrameRate) && Build.VERSION.SDK_INT >= 23) {
            matchDisplayMode(f.width, f.height, if (f.frameRate > 0f) FrameRate.snap(f.frameRate) else measuredFps)
        }
    }

    // ------------------------------------------------------------------
    // UI / controles
    // ------------------------------------------------------------------

    private fun setupControls() {
        val pv = b.playerView
        pv.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { visibility ->
            if (visibility == View.VISIBLE) {
                handler.removeCallbacks(hideOsd)
                b.osd.isVisible = false
                channels.getOrNull(index)?.let { bindBanner(ctlBanner, it) }
            }
        })
        pv.setShowNextButton(false)
        pv.setShowPreviousButton(false)
        pv.setShowFastForwardButton(false)
        pv.setShowRewindButton(false)

        pv.findViewById<ImageButton>(R.id.btnBack).setOnClickListener { finish() }
        pv.findViewById<ImageButton>(R.id.btnPrev).setOnClickListener { switchChannel(-1) }
        pv.findViewById<ImageButton>(R.id.btnPrevLive).setOnClickListener { switchChannel(-1) }
        pv.findViewById<ImageButton>(R.id.btnChannels).setOnClickListener { openPanel() }
        pv.findViewById<ImageButton>(R.id.btnNextLive).setOnClickListener { switchChannel(+1) }
        pv.findViewById<ImageButton>(R.id.btnPlayLive).setOnClickListener {
            player?.let { it.playWhenReady = !it.playWhenReady }
            updatePlayLiveIcon()
        }
        pv.findViewById<ImageButton>(R.id.btnNext).setOnClickListener { switchChannel(+1) }
        pv.findViewById<ImageButton>(R.id.btnRewLive).setOnClickListener { shiftReplay(-1) }
        pv.findViewById<ImageButton>(R.id.btnFwdLive).setOnClickListener { shiftReplay(+1) }
        pv.findViewById<View>(R.id.btnStartOver).setOnClickListener { startOver() }
        pv.findViewById<View>(R.id.btnGoLive).setOnClickListener { goLive(); focusPlay() }
        pv.findViewById<ImageButton>(R.id.btnRecord).setOnClickListener { recordMenu() }
        // botão de gravar fica vermelho enquanto este canal grava
        lifecycleScope.launch { com.iptv.player4k.record.Recordings.active.collect { updateRecUi() } }
        pv.findViewById<ImageButton>(R.id.btnQuality).setOnClickListener { showTrackDialog(C.TRACK_TYPE_VIDEO) }
        pv.findViewById<ImageButton>(R.id.btnAudio).setOnClickListener { showAudioMenu() }
        pv.findViewById<ImageButton>(R.id.btnSubtitle).setOnClickListener { showSubtitleMenu() }
        pv.findViewById<ImageButton>(R.id.btnAspect).setOnClickListener { cycleResize() }
        pv.findViewById<ImageButton>(R.id.btnMulti).setOnClickListener { chooseMultiMode() }
        pv.findViewById<ImageButton>(R.id.btnPip).apply {
            // visível ou não conforme o conteúdo: playCurrent()
            // celular: janela flutuante do Android (dá para usar outros apps). TV/TV Box: a janela do
            // sistema costuma não aparecer, então abre a "Janela" da multi-tela (canal grande + pequeno)
            setOnClickListener { if (canPip() && !isTv()) enterPip() else openMulti(MultiViewActivity.MODE_PIP) }
        }
        pv.findViewById<View>(R.id.btnAudio).isVisible = true
        pv.findViewById<View>(R.id.btnSubtitle).isVisible = true

        b.btnRetry.setOnClickListener {
            hideError()
            noVideoStep = 0
            retryCount = 0
            liveErrorStreak = 0
            mimeAttempt = 0
            channels.getOrNull(index)?.let { startMedia(it) }
        }
        b.btnErrorNext.setOnClickListener { switchChannel(+1) }
        b.btnErrorExternal.setOnClickListener { openExternal() }
    }

    private fun switchChannel(delta: Int) {
        if (channels.isEmpty()) return
        // CH+/CH-: pula canais que o perfil em uso não pode ver (em vez de parar no bloqueado)
        var i = index
        // com "melhor versão" ligada, "Globo SD/HD/FHD" seguidos tocariam a mesma imagem: pula as repetidas
        val curKey = if (store.autoBestVersion) channels.getOrNull(index)?.let { ChannelVersions.key(it.name) }.orEmpty() else ""
        for (step in 1..channels.size) {
            i = (i + delta).mod(channels.size)
            if (liveBlocked(channels[i])) continue
            if (curKey.isNotEmpty() && step < channels.size && channels[i].kind == ContentKind.LIVE &&
                ChannelVersions.key(channels[i].name) == curKey) continue
            break
        }
        index = i
        playCurrent()
    }

    /** Faixa de informações embaixo ao trocar de canal (some sozinha). */
    private fun showOsd(ch: Channel) {
        bindBanner(b.bannerOsd, ch)
        if (controlsShown) return // o controle já mostra a mesma faixa
        b.osd.isVisible = true
        handler.removeCallbacks(hideOsd)
        handler.postDelayed(hideOsd, 6_000)
    }

    private fun cycleResize() {
        val next = (store.resizeMode + 1).mod(resizeModes.size)
        store.resizeMode = next
        b.playerView.resizeMode = resizeModes[next]
        Toast.makeText(this, resizeLabels[next], Toast.LENGTH_SHORT).show()
    }

    // ---------------- áudio, legendas e imagem ----------------

    /** o filtro de imagem está ativo neste player */
    private var effectsOn = false
    private var lastHasAudio = false
    private var lastHasText = false

    /** legendas abertas do aparelho, por conteúdo (endereço → arquivo UTF-8 + tipo) */
    private val externalSubs: MutableMap<String, Pair<android.net.Uri, String>> get() = SubtitleMemory.files

    private val pickSubtitle = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) loadSubtitleFile(uri)
    }

    /** Faixas suportadas de um tipo: (grupo, índice, formato). */
    private fun tracksOf(type: Int): List<Triple<Tracks.Group, Int, androidx.media3.common.Format>> {
        val p = player ?: return emptyList()
        val out = ArrayList<Triple<Tracks.Group, Int, androidx.media3.common.Format>>()
        for (g in p.currentTracks.groups) {
            if (g.type != type) continue
            for (i in 0 until g.length) if (g.isTrackSupported(i, true)) out += Triple(g, i, g.getTrackFormat(i))
        }
        return out
    }

    private fun audioPrefName(pref: String): String = when (pref) {
        "pt" -> getString(R.string.audio_pref_pt)
        "orig" -> getString(R.string.audio_pref_orig)
        else -> com.iptv.player4k.util.TrackNames.languageName(pref) ?: pref
    }

    /** Menu de áudio: troca a faixa (dublado/original/outros idiomas) e guarda a preferência. */
    private fun showAudioMenu() {
        val p = player ?: return
        val tracks = tracksOf(C.TRACK_TYPE_AUDIO)
        val labels = ArrayList<String>()
        val actions = ArrayList<() -> Unit>()
        var checked = -1
        tracks.forEach { (g, i, f) ->
            if (g.isTrackSelected(i)) checked = labels.size
            labels += VideoLabels.audioTrack(f) + if (tracks.size == 1) "  " + getString(R.string.audio_only_one) else ""
            actions += {
                p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                    .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, false)
                    .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i))
                    .build()
                // lembra o idioma escolhido para os próximos filmes/episódios/canais
                com.iptv.player4k.util.TrackNames.normalize(f.language)?.let { lang ->
                    store.audioPref = if (com.iptv.player4k.util.TrackNames.isPortuguese(lang)) "pt" else lang.substringBefore('-')
                }
                Toast.makeText(this, getString(R.string.audio_now, VideoLabels.audioTrack(f)), Toast.LENGTH_SHORT).show()
            }
        }
        if (tracks.isEmpty()) labels += getString(R.string.audio_none).also { actions += {} }
        labels += getString(R.string.audio_pref_item, audioPrefName(store.audioPref))
        actions += { showAudioPrefDialog() }
        MaterialAlertDialogBuilder(this).setTitle(R.string.audio_title)
            .setSingleChoiceItems(labels.toTypedArray(), checked) { d, which -> d.dismiss(); actions[which]() }
            .showTracked()
    }

    private fun showAudioPrefDialog() {
        val keys = arrayOf("pt", "orig", "en", "es")
        val names = keys.map { audioPrefName(it) }.toTypedArray()
        MaterialAlertDialogBuilder(this).setTitle(R.string.audio_pref_title)
            .setSingleChoiceItems(names, keys.indexOf(store.audioPref).coerceAtLeast(-1)) { d, which ->
                d.dismiss()
                store.audioPref = keys[which]
                player?.let { p ->
                    p.trackSelectionParameters = PlayerPrefs.apply(p.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_AUDIO), store).build()
                }
            }.showTracked()
    }

    /** Menu de legendas em português: desligar, automática, faixas, arquivo do aparelho e aparência. */
    private fun showSubtitleMenu() {
        val p = player ?: return
        val params = p.trackSelectionParameters
        val disabled = params.disabledTrackTypes.contains(C.TRACK_TYPE_TEXT)
        val hasOverride = params.overrides.values.any { it.type == C.TRACK_TYPE_TEXT }
        val tracks = tracksOf(C.TRACK_TYPE_TEXT)
        val labels = ArrayList<String>()
        val actions = ArrayList<() -> Unit>()
        var checked = -1
        labels += getString(R.string.sub_off); actions += {
            p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                .clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        }
        if (disabled) checked = 0
        val autoNow = if (!disabled && !hasOverride) tracks.firstOrNull { (g, i, _) -> g.isTrackSelected(i) }?.third else null
        labels += if (autoNow != null) getString(R.string.sub_auto_now, VideoLabels.textTrack(autoNow)) else getString(R.string.sub_auto)
        actions += {
            p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                .clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                .setPreferredTextLanguages("pt-BR", "pt").build()
        }
        if (!disabled && !hasOverride) checked = 1
        tracks.forEach { (g, i, f) ->
            if (!disabled && hasOverride && g.isTrackSelected(i)) checked = labels.size
            labels += VideoLabels.textTrack(f)
            actions += {
                p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                    .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                    .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i)).build()
            }
        }
        if (tracks.isEmpty()) { labels += getString(R.string.sub_none_here); actions += {} }
        labels += getString(R.string.sub_open_file); actions += {
            try {
                pickSubtitle.launch(arrayOf("application/x-subrip", "text/vtt", "text/plain", "application/octet-stream", "*/*"))
            } catch (e: android.content.ActivityNotFoundException) {
                Toast.makeText(this, R.string.sub_no_picker, Toast.LENGTH_LONG).show()
            }
        }
        labels += getString(R.string.sub_style_item); actions += { showSubtitleStyleDialog() }
        MaterialAlertDialogBuilder(this).setTitle(R.string.sub_title)
            .setSingleChoiceItems(labels.toTypedArray(), checked) { d, which -> d.dismiss(); actions[which]() }
            .showTracked()
    }

    private fun showSubtitleStyleDialog() {
        val sizes = resources.getStringArray(R.array.sub_sizes)
        val bgs = resources.getStringArray(R.array.sub_bgs)
        val items = arrayOf(getString(R.string.sub_size_item, sizes[store.subtitleSize.coerceIn(0, sizes.lastIndex)]),
            getString(R.string.sub_bg_item, bgs[store.subtitleBg.coerceIn(0, bgs.lastIndex)]))
        MaterialAlertDialogBuilder(this).setTitle(R.string.sub_style_title)
            .setItems(items) { _, which ->
                val (arr, cur) = if (which == 0) sizes to store.subtitleSize else bgs to store.subtitleBg
                MaterialAlertDialogBuilder(this).setTitle(items[which].substringBefore(':'))
                    .setSingleChoiceItems(arr, cur) { d, w ->
                        d.dismiss()
                        if (which == 0) store.subtitleSize = w else store.subtitleBg = w
                        PlayerPrefs.styleSubtitles(b.playerView.subtitleView, store)
                    }.showTracked()
            }.showTracked()
    }

    /** Lê a legenda escolhida, corrige os acentos (Windows-1252 → UTF-8) e coloca no vídeo atual. */
    private fun loadSubtitleFile(uri: android.net.Uri) {
        val ch = channels.getOrNull(index) ?: return
        lifecycleScope.launch {
            val result = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                runCatching {
                    val raw = contentResolver.openInputStream(uri)!!.use { input ->
                        val buf = java.io.ByteArrayOutputStream()
                        val chunk = ByteArray(16 * 1024)
                        var total = 0
                        while (true) {
                            val n = input.read(chunk); if (n < 0) break
                            total += n
                            require(total <= 5 * 1024 * 1024) { "grande demais" } // legenda real tem poucos KB
                            buf.write(chunk, 0, n)
                        }
                        buf.toByteArray()
                    }
                    val utf8 = com.iptv.player4k.util.TrackNames.subtitleToUtf8(raw)
                    val name = runCatching {
                        contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)
                            ?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
                    }.getOrNull()
                    val mime = com.iptv.player4k.util.TrackNames.subtitleMime(name, String(utf8, 0, minOf(utf8.size, 200), Charsets.UTF_8))
                    val dir = java.io.File(cacheDir, "legendas").apply { mkdirs() }
                    val ext = when (mime) { "text/vtt" -> "vtt"; "text/x-ssa" -> "ass"; "application/ttml+xml" -> "ttml"; else -> "srt" }
                    val f = java.io.File(dir, "leg_" + Integer.toHexString(ch.url.hashCode()) + "." + ext)
                    f.writeBytes(utf8)
                    android.net.Uri.fromFile(f) to mime
                }
            }
            result.onSuccess { sub ->
                externalSubs[ch.url] = sub
                val p = player ?: return@onSuccess
                val pos = p.currentPosition
                p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                    .clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                    .setPreferredTextLanguages("pt-BR", "pt").build()
                startMedia(ch)
                if (isVod && pos > 0) p.seekTo(pos)
                Toast.makeText(this@PlayerActivity, R.string.sub_loaded, Toast.LENGTH_SHORT).show()
            }.onFailure {
                Toast.makeText(this@PlayerActivity, R.string.sub_load_failed, Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun enhanceName(level: Int): String =
        resources.getStringArray(R.array.enhance_levels)[level.coerceIn(0, 3)] +
            if (store.enhanceBroken && level > 0) " " + getString(R.string.enhance_off_device) else ""

    // ---- multi-tela: janela (PiP), 2 ou 4 telas ----
    /** Botão de multi-tela: escolhe o modo; o canal atual entra e já pede o próximo. */
    private fun chooseMultiMode() {
        val modes = intArrayOf(MultiViewActivity.MODE_PIP, 2, 4)
        MaterialAlertDialogBuilder(this).setTitle(R.string.mv_enter_title)
            .setItems(resources.getStringArray(R.array.mv_modes)) { d, which -> d.dismiss(); openMulti(modes[which]) }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun openMulti(mode: Int) {
        val ch = channels.getOrNull(index) ?: return
        startActivity(
            Intent(this, MultiViewActivity::class.java)
                .putExtra(MultiViewActivity.EXTRA_URL, ch.url)
                .putExtra(MultiViewActivity.EXTRA_MODE, mode)
        )
        finish()
    }

    // ---- decodificação HW/SW ----
    /** decodificador de vídeo em uso agora (nome do Android), para mostrar no menu */
    private var videoDecoderName: String? = null

    private fun decoderModeName(mode: Int): String = getString(
        when (mode) {
            Decoders.HARDWARE -> R.string.dec_hw
            Decoders.SOFTWARE -> R.string.dec_sw
            else -> R.string.dec_auto
        }
    )

    private fun decoderMenuLabel(): String {
        val inUse = videoDecoderName?.let {
            getString(if (Decoders.isSoftwareName(it)) R.string.dec_in_use_sw else R.string.dec_in_use_hw)
        }
        return getString(R.string.dec_menu, decoderModeName(store.decoderMode)) + (inUse?.let { " · $it" } ?: "")
    }

    /** Troca na hora (o canal reabre com o outro decodificador) e fica salva para os próximos. */
    private fun showDecoderDialog() {
        val modes = intArrayOf(Decoders.AUTO, Decoders.HARDWARE, Decoders.SOFTWARE)
        val labels = arrayOf(getString(R.string.dec_auto_long), getString(R.string.dec_hw_long), getString(R.string.dec_sw_long))
        MaterialAlertDialogBuilder(this).setTitle(R.string.dec_title)
            .setSingleChoiceItems(labels, modes.indexOf(store.decoderMode).coerceAtLeast(0)) { d, which ->
                d.dismiss()
                if (store.decoderMode == modes[which]) return@setSingleChoiceItems
                store.decoderMode = modes[which]
                Toast.makeText(this, getString(R.string.dec_changed, decoderModeName(modes[which])), Toast.LENGTH_SHORT).show()
                restartPlayback()
            }
            .showTracked()
    }

    // ---- abrir em outro player (VLC, MX Player…) ----
    /**
     * Manda o canal/filme para outro player instalado: saída para o arquivo que o player interno
     * não abre. Leva o título, o User-Agent/cabeçalhos da lista (MX Player) e a posição do filme.
     */
    private fun openExternal() {
        val ch = channels.getOrNull(index) ?: return
        val target = chosen[ch.url] ?: ch
        val url = target.url
        val path = url.lowercase(java.util.Locale.ROOT).substringBefore('?')
        val mime = if (path.endsWith(".m3u8") || "m3u8" in path) "application/x-mpegURL" else "video/*"
        val headers = HashMap(com.iptv.player4k.util.HeaderText.clean(target.headers))
        val ua = headers.remove("User-Agent")
            ?: PlaybackQueue.playlist?.userAgent?.takeIf { it.isNotBlank() }
            ?: Http.DEFAULT_USER_AGENT
        val pos = if (isVod) player?.currentPosition?.takeIf { it > 0 } else null
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(android.net.Uri.parse(url), mime)
            .putExtra("title", target.name)
            .putExtra("headers", (listOf("User-Agent", ua) + headers.flatMap { listOf(it.key, it.value) }).toTypedArray())
        if (pos != null) {
            intent.putExtra("position", pos.toInt()) // MX Player
            intent.putExtra("from_start", false)     // VLC
        }
        saveProgress()
        player?.pause()
        try {
            startActivity(Intent.createChooser(intent, getString(R.string.external_choose)))
        } catch (e: android.content.ActivityNotFoundException) {
            Toast.makeText(this, R.string.external_none, Toast.LENGTH_LONG).show()
        }
    }

    private fun showEnhanceDialog() {
        val names = resources.getStringArray(R.array.enhance_levels)
        MaterialAlertDialogBuilder(this).setTitle(R.string.enhance_title)
            .setSingleChoiceItems(names, store.enhanceLevel.coerceIn(0, 3)) { d, which ->
                d.dismiss()
                store.enhanceLevel = which
                store.enhanceBroken = false // a pessoa escolheu de novo: tenta outra vez
                restartPlayback()
            }.showTracked()
    }

    // ------------------------------------------------------------------
    // Replay (catch-up) e pausa do ao vivo
    // ------------------------------------------------------------------

    /** Versão do canal que tem replay no painel (a que está tocando ou a da lista). */
    private fun archiveOf(ch: Channel): Channel? {
        val c = Session.catchup ?: return null
        if (ch.kind != ContentKind.LIVE) return null
        return listOfNotNull(chosen[ch.url], ch).firstOrNull { c.daysFor(it.url) > 0 }
    }

    /** Canal "de mentira" apontando para o replay a partir de [tsStart] (ajusta ao minuto cheio). */
    private fun replayChannel(ch: Channel): Channel? {
        val c = Session.catchup ?: return null
        val a = archiveOf(ch) ?: return null
        // reconexão no meio do replay: continua de onde estava
        if (tsLast > tsStart) tsStart = tsLast
        val now = System.currentTimeMillis()
        val oldest = now - c.daysFor(a.url) * com.iptv.player4k.data.Catchup.DAY_MS + 2 * 60_000L
        val (url, start) = c.url(a.url, tsStart.coerceAtLeast(oldest), now) ?: return null
        tsStart = start
        tsLast = 0L
        return Channel(a.name, url, a.logo, a.group, a.tvgId, a.headers, ContentKind.LIVE)
    }

    /** Ponto (relógio) que está na tela: no replay, começo do trecho + posição; ao vivo, agora. */
    private fun tsHead(): Long {
        val p = player
        if (tsStart > 0) return if (tsLast > 0 && (p == null || p.playbackState != Player.STATE_READY)) tsLast
        else tsStart + (p?.currentPosition ?: 0L)
        val off = p?.currentLiveOffset ?: C.TIME_UNSET
        return System.currentTimeMillis() - (if (off != C.TIME_UNSET && off in 0..120_000L) off else 0L)
    }

    /** Toca o canal atual a partir de [startMs] (relógio) pelo replay do servidor. */
    private fun startReplay(startMs: Long, notice: Int = 0) {
        val ch = channels.getOrNull(index) ?: return
        val c = Session.catchup
        val a = archiveOf(ch)
        if (c == null || a == null) {
            Toast.makeText(this, R.string.ts_no_archive, Toast.LENGTH_LONG).show()
            return
        }
        val now = System.currentTimeMillis()
        if (now - startMs < 60_000L) { goLive(); return }
        val days = c.daysFor(a.url)
        if (startMs < now - days * com.iptv.player4k.data.Catchup.DAY_MS) {
            Toast.makeText(this, getString(R.string.ts_too_old, days), Toast.LENGTH_LONG).show()
        }
        handler.removeCallbacks(seekApply)
        seekPending = 0L
        tsStart = startMs
        tsLast = 0L; tsOpened = false; tsQuickEnds = 0
        liveReconnects.clear(); liveStalls.clear(); liveErrorStreak = 0; retryCount = 0
        lastLivePos = -1L; stuckSince = android.os.SystemClock.elapsedRealtime(); bufferingSince = 0L
        if (notice != 0) {
            b.tvStatus.setText(notice)
            b.tvStatus.isVisible = true
            handler.postDelayed({ if (player?.playbackState == Player.STATE_READY) b.tvStatus.isVisible = false }, 3_000L)
        }
        startMedia(ch)
        player?.playWhenReady = !asking
    }

    /** Volta para o ao vivo (sai do replay). */
    private fun goLive() {
        val ch = channels.getOrNull(index) ?: return
        handler.removeCallbacks(seekApply)
        seekPending = 0L
        val was = tsStart > 0
        tsStart = 0L; tsLast = 0L; tsOpened = false; tsQuickEnds = 0
        livePausedAt = 0L
        liveReconnects.clear(); liveStalls.clear(); retryCount = 0
        lastLivePos = -1L; stuckSince = android.os.SystemClock.elapsedRealtime(); bufferingSince = 0L
        if (was) {
            startMedia(ch)
            player?.playWhenReady = !asking
        }
        updateTsUi()
    }

    /** Programa atual desde o começo. */
    private fun startOver() {
        val ch = channels.getOrNull(index) ?: return
        val prog = Session.epg?.now(ch, tsHead()) ?: Session.epg?.now(chosen[ch.url] ?: ch, tsHead())
        if (prog == null) { startReplay(tsHead() - 30 * 60_000L); return }
        startReplay(prog.start)
    }

    /**
     * ◀◀/▶▶: 1 min por toque; apertando em sequência anda mais (1, 1, 2, 5, 10 min…).
     * O destino aparece na hora e o vídeo só é pedido quando para de apertar.
     */
    private fun shiftReplay(dir: Int) {
        val ch = channels.getOrNull(index) ?: return
        if (archiveOf(ch) == null) {
            Toast.makeText(this, R.string.ts_no_archive, Toast.LENGTH_SHORT).show()
            return
        }
        val nowUp = android.os.SystemClock.uptimeMillis()
        seekBurst = if (nowUp - seekLastPress < 1_500L) seekBurst + 1 else 0
        seekLastPress = nowUp
        val stepMin = when {
            seekBurst < 2 -> 1
            seekBurst < 3 -> 2
            seekBurst < 6 -> 5
            else -> 10
        }
        val now = System.currentTimeMillis()
        val base = if (seekPending > 0) seekPending else tsHead()
        val target = (base + dir * stepMin * 60_000L).coerceAtMost(now)
        val days = Session.catchup?.daysFor(archiveOf(ch)!!.url) ?: 1
        val oldest = now - days * com.iptv.player4k.data.Catchup.DAY_MS + 3 * 60_000L
        handler.removeCallbacks(seekApply)
        if (now - target < 60_000L) {
            seekPending = 0L
            if (tsStart > 0) goLive()
            b.tvStatus.setText(R.string.ts_caught_up)
            b.tvStatus.isVisible = true
            handler.postDelayed({ if (seekPending == 0L && player?.playbackState == Player.STATE_READY) b.tvStatus.isVisible = false }, 2_000L)
            return
        }
        seekPending = target.coerceAtLeast(oldest)
        b.tvStatus.text = getString(R.string.ts_seek_to, Fmt.time(seekPending), agoText(now - seekPending))
        b.tvStatus.isVisible = true
        b.playerView.showController()
        handler.postDelayed(seekApply, 1_100L)
    }

    /** O trecho do replay chegou ao fim: perto de agora vira ao vivo; senão pede o trecho seguinte. */
    private fun replayEnded() {
        val head = maxOf(tsLast, tsHead())
        val played = (player?.currentPosition ?: 0L)
        if (System.currentTimeMillis() - head < 90_000L) {
            goLive()
            return
        }
        tsQuickEnds = if (played < 10_000L) tsQuickEnds + 1 else 0
        if (tsQuickEnds >= 3) {
            Toast.makeText(this, R.string.ts_failed, Toast.LENGTH_LONG).show()
            goLive()
            return
        }
        tsLast = head
        tsOpened = false
        startMedia(channels.getOrNull(index) ?: return)
    }

    /**
     * Pausou o ao vivo: guarda o ponto. Voltando depois de mais de 20 s num canal com replay,
     * continua exatamente dali pelo arquivo do servidor (sem replay: o que couber no buffer).
     */
    private fun livePauseChanged(playing: Boolean) {
        val ch = channels.getOrNull(index) ?: return
        if (ch.kind != ContentKind.LIVE || asking || gating) return
        if (!playing) {
            if (player?.playbackState == Player.STATE_READY || player?.playbackState == Player.STATE_BUFFERING) {
                livePausedAt = System.currentTimeMillis()
                livePausedHead = tsHead()
            }
            updateTsUi()
            return
        }
        val pausedAt = livePausedAt
        livePausedAt = 0L
        if (pausedAt == 0L || System.currentTimeMillis() - pausedAt < 20_000L) return
        if (archiveOf(ch) != null) startReplay(livePausedHead, R.string.ts_resumed)
    }

    private fun agoText(ms: Long): String {
        val min = (ms / 60_000L).toInt()
        return if (min < 1) "${(ms / 1000L).coerceAtLeast(0)}s" else Fmt.duration(min)
    }

    /** Botões e texto do replay na barra de baixo. */
    private fun updateTsUi() {
        val pv = b.playerView
        val ch = channels.getOrNull(index)
        val live = ch?.kind == ContentKind.LIVE
        val arch = live && ch != null && archiveOf(ch) != null
        val inReplay = live && tsStart > 0
        pv.findViewById<View>(R.id.btnRewLive)?.isVisible = arch
        pv.findViewById<View>(R.id.btnFwdLive)?.isVisible = arch && inReplay
        pv.findViewById<View>(R.id.btnGoLive)?.isVisible = inReplay
        val head = if (inReplay) tsHead() else System.currentTimeMillis()
        val prog = if (arch && ch != null) Session.epg?.now(chosen[ch.url] ?: ch, head) ?: Session.epg?.now(ch, head) else null
        // "Do início": programa atual (no guia) começou há mais de 2 min
        pv.findViewById<View>(R.id.btnStartOver)?.isVisible = prog != null && head - prog.start > 2 * 60_000L
        val info = pv.findViewById<TextView>(R.id.tvTsInfo) ?: return
        info.isVisible = inReplay
        if (inReplay) {
            val ago = agoText(System.currentTimeMillis() - head)
            info.text = if (prog != null) getString(R.string.ts_info_title, prog.title, Fmt.time(head), ago)
            else getString(R.string.ts_info, Fmt.time(head), ago)
        }
    }

    // ------------------------------------------------------------------
    // Gravação
    // ------------------------------------------------------------------

    private fun updateRecUi() {
        val btn = b.playerView.findViewById<ImageButton>(R.id.btnRecord) ?: return
        val ch = channels.getOrNull(index)
        val on = ch != null && com.iptv.player4k.record.Recordings.recordingOf(ch.url) != null
        androidx.core.widget.ImageViewCompat.setImageTintList(btn, android.content.res.ColorStateList.valueOf(
            if (on) ContextCompat.getColor(this, R.color.live_red) else android.graphics.Color.WHITE
        ))
    }

    /** ● Gravar: por quanto tempo (até o fim do programa, 30 min… ou até parar); gravando: parar. */
    private fun recordMenu() {
        val ch = channels.getOrNull(index)?.takeIf { it.kind == ContentKind.LIVE } ?: return
        val R_ = com.iptv.player4k.record.Recordings
        R_.recordingOf(ch.url)?.let { a ->
            val now = System.currentTimeMillis()
            val until = if (a.stopAt > 0) getString(R.string.rec_running_until, Fmt.time(a.stopAt)) else getString(R.string.rec_running_open)
            MaterialAlertDialogBuilder(this)
                .setTitle(a.channelName)
                .setMessage(getString(R.string.rec_running, Fmt.duration(((now - a.startedAt) / 60_000L).toInt().coerceAtLeast(1)), R_.size(a.bytes), until) +
                    "\n" + getString(R.string.rec_where, a.destLabel))
                .setPositiveButton(R.string.rec_stop) { _, _ -> com.iptv.player4k.record.RecordService.stop(this, a.id) }
                .setNeutralButton(R.string.rec_see_all) { _, _ -> openRecordings() }
                .setNegativeButton(R.string.rec_keep, null)
                .showTracked()
            return
        }
        val now = System.currentTimeMillis()
        val prog = Session.epg?.now(chosen[ch.url] ?: ch, now) ?: Session.epg?.now(ch, now)
        val labels = ArrayList<String>()
        val stops = ArrayList<Long>()
        if (prog != null && prog.stop > now + 60_000L) {
            labels += getString(R.string.rec_until_end, prog.title, Fmt.time(prog.stop))
            stops += prog.stop + 2 * 60_000L // programas costumam atrasar um pouco
        }
        for (m in listOf(30, 60, 120, 180)) { labels += Fmt.duration(m); stops += now + m * 60_000L }
        labels += getString(R.string.rec_until_stop); stops += 0L
        val dest = R_.current(this, store.recordDest)
        val where = dest.freeBytes?.let { getString(R.string.rec_where_free, dest.label, R_.size(it)) } ?: getString(R.string.rec_where, dest.label)
        // última linha: onde vai salvar (tocar abre a tela de gravações para trocar)
        labels += "📁 $where"
        MaterialAlertDialogBuilder(this)
            .setTitle(getString(R.string.rec_title, ch.name))
            .setItems(labels.toTypedArray()) { _, w ->
                if (w < stops.size) confirmRecord(ch, prog?.title, stops[w]) else openRecordings()
            }
            .setNeutralButton(R.string.rec_see_all) { _, _ -> openRecordings() }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    /** Lista com 1 conexão: gravar + assistir derruba um dos dois. Pergunta antes. */
    private fun confirmRecord(ch: Channel, title: String?, stopAt: Long) {
        val max = PlaybackQueue.playlist?.id?.let { store.account(it) }?.maxConnections
        if (max == 1) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.rec_conn_one_title)
                .setMessage(R.string.rec_conn_one)
                .setPositiveButton(R.string.rec_and_exit) { _, _ -> startRecording(ch, title, stopAt, exitAfter = true) }
                .setNeutralButton(R.string.rec_and_watch) { _, _ -> startRecording(ch, title, stopAt, exitAfter = false) }
                .setNegativeButton(R.string.cancel, null)
                .showTracked()
            return
        }
        startRecording(ch, title, stopAt, exitAfter = false)
    }

    private fun startRecording(ch: Channel, title: String?, stopAt: Long, exitAfter: Boolean) {
        val playing = chosen[ch.url] ?: ch
        val headers = HashMap(com.iptv.player4k.util.HeaderText.clean(playing.headers))
        val ua = headers.remove("User-Agent")
            ?: PlaybackQueue.playlist?.userAgent?.let { com.iptv.player4k.util.HeaderText.value(it) }?.takeIf { it.isNotBlank() }
            ?: Http.DEFAULT_USER_AGENT
        val svc = com.iptv.player4k.record.RecordService
        val i = Intent(this, com.iptv.player4k.record.RecordService::class.java)
            .setAction(svc.ACTION_START)
            .putExtra(svc.EXTRA_URL, playing.url)
            .putExtra(svc.EXTRA_CHANNEL_URL, ch.url)
            .putExtra(svc.EXTRA_NAME, ch.name)
            .putExtra(svc.EXTRA_TITLE, title ?: "")
            .putExtra(svc.EXTRA_DEST, store.recordDest)
            .putExtra(svc.EXTRA_STOP_AT, stopAt)
            .putExtra(svc.EXTRA_HEADERS, headers)
            .putExtra(svc.EXTRA_UA, ua)
        try {
            ContextCompat.startForegroundService(this, i)
        } catch (e: Exception) {
            Toast.makeText(this, getString(R.string.rec_failed, ch.name, e.message ?: ""), Toast.LENGTH_LONG).show()
            return
        }
        val dest = com.iptv.player4k.record.Recordings.current(this, store.recordDest)
        Toast.makeText(this, getString(R.string.rec_started, ch.name, dest.label), Toast.LENGTH_LONG).show()
        dest.freeBytes?.takeIf { it < 3L shl 30 }?.let {
            Toast.makeText(this, getString(R.string.rec_low_space, com.iptv.player4k.record.Recordings.size(it)), Toast.LENGTH_LONG).show()
        }
        if (exitAfter) finish()
    }

    private fun openRecordings() {
        startActivity(Intent(this, com.iptv.player4k.ui.recordings.RecordingsActivity::class.java))
    }

    /** Recria o player (filtro de imagem mudou ou falhou) e continua do mesmo ponto. */
    private fun restartPlayback() {
        val ch = channels.getOrNull(index) ?: return
        val pos = player?.currentPosition ?: 0L
        val vod = isVod
        releasePlayer()
        initPlayer()
        startMedia(ch)
        if (vod && pos > 0) player?.seekTo(pos)
        handler.postDelayed(progressSaver, 10_000)
        handler.postDelayed(epgTicker, 30_000)
        handler.removeCallbacks(liveWatchdog)
        handler.postDelayed(liveWatchdog, 2_000)
    }

    /** Seletor de qualidade (vídeo), áudio ou legendas. */
    private fun showTrackDialog(type: Int) {
        val p = player ?: return
        data class Entry(val label: String, val selected: Boolean, val sortKey: Int, val apply: () -> Unit)

        val params = p.trackSelectionParameters
        val hasOverride = params.overrides.values.any { it.type == type }
        val disabled = params.disabledTrackTypes.contains(type)
        val tracks = mutableListOf<Entry>()

        for (g in p.currentTracks.groups) {
            if (g.type != type) continue
            for (i in 0 until g.length) {
                // Inclui faixas "acima da capacidade" declarada: muitos aparelhos
                // reproduzem 4K mesmo assim. São marcadas com ⚠.
                if (!g.isTrackSupported(i, /* allowExceedsCapabilities= */ true)) continue
                val f = g.getTrackFormat(i)
                val base = when (type) {
                    C.TRACK_TYPE_VIDEO -> VideoLabels.videoTrack(f)
                    C.TRACK_TYPE_AUDIO -> VideoLabels.audioTrack(f)
                    else -> VideoLabels.language(f)
                }
                val label = if (g.isTrackSupported(i)) base else "$base ⚠"
                val sortKey = if (type == C.TRACK_TYPE_VIDEO) -(f.height * 10_000 + f.bitrate / 1000) else 0
                tracks += Entry(label, hasOverride && !disabled && g.isTrackSelected(i), sortKey) {
                    p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                        .setTrackTypeDisabled(type, false)
                        .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i))
                        .build()
                }
            }
        }
        if (tracks.isEmpty() && type != C.TRACK_TYPE_VIDEO) {
            Toast.makeText(this, R.string.no_options, Toast.LENGTH_SHORT).show()
            return
        }
        tracks.sortBy { it.sortKey }

        val entries = mutableListOf<Entry>()
        val current = p.videoFormat
        val autoLabel = if (type == C.TRACK_TYPE_VIDEO && current != null && current.height > 0)
            "${getString(R.string.auto)} (${current.height}p)" else getString(R.string.auto)
        entries += Entry(autoLabel, !hasOverride && !disabled, 0) {
            p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                .setTrackTypeDisabled(type, false)
                .clearOverridesOfType(type)
                .build()
        }
        if (type == C.TRACK_TYPE_TEXT) {
            entries += Entry(getString(R.string.off), disabled, 0) {
                p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                    .clearOverridesOfType(type)
                    .setTrackTypeDisabled(type, true)
                    .build()
            }
        }
        entries += tracks
        if (type == C.TRACK_TYPE_VIDEO) {
            channels.getOrNull(index)?.takeIf { it.kind == ContentKind.LIVE }?.let { ch ->
                val n = ChannelVersions.readyIndex(Session.live)?.let { ChannelVersions.versionsOf(ch, it, uhdOk).size } ?: 0
                if (n > 1) entries += Entry(getString(R.string.versions_menu, n), false, 0) { showVersionsDialog() }
            }
            entries += Entry(getString(R.string.enhance_menu, enhanceName(store.enhanceLevel)), false, 0) { showEnhanceDialog() }
            entries += Entry(decoderMenuLabel(), false, 0) { showDecoderDialog() }
            entries += Entry(getString(R.string.external_menu), false, 0) { openExternal() }
        }

        val title = when (type) {
            C.TRACK_TYPE_VIDEO -> R.string.q_title
            C.TRACK_TYPE_AUDIO -> R.string.audio_title
            else -> R.string.sub_title
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(title)
            .setSingleChoiceItems(
                entries.map { it.label }.toTypedArray(),
                entries.indexOfFirst { it.selected }.coerceAtLeast(0)
            ) { d, which ->
                entries[which].apply()
                d.dismiss()
            }
            .showTracked()
    }

    // ------------------------------------------------------------------
    // Controle remoto (Android TV / TV Box)
    // ------------------------------------------------------------------

    /**
     * Barra de controles visível de verdade. (isControllerFullyVisible do Media3 fica falso com a
     * animação desligada: ▶ puxava o foco de volta e Voltar abria a lista em vez de fechar a barra.)
     */
    private val controlsShown: Boolean
        get() = b.playerView.findViewById<View>(androidx.media3.ui.R.id.exo_controller)?.isShown == true

    private fun handleControlsKey(event: KeyEvent): Boolean {
        val code = event.keyCode
        val dir = when (code) {
            KeyEvent.KEYCODE_DPAD_LEFT -> View.FOCUS_LEFT
            KeyEvent.KEYCODE_DPAD_RIGHT -> View.FOCUS_RIGHT
            KeyEvent.KEYCODE_DPAD_UP -> View.FOCUS_UP
            KeyEvent.KEYCODE_DPAD_DOWN -> View.FOCUS_DOWN
            else -> 0
        }
        val isOk = code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_NUMPAD_ENTER
        if (dir == 0 && !isOk) return false
        if (event.action != KeyEvent.ACTION_DOWN) return true
        val cur = currentFocus?.takeIf { it.isShown && isInPlayer(it) }
        when {
            // barra de tempo (filmes/séries): ◀/▶ avançam/voltam
            cur is androidx.media3.ui.DefaultTimeBar && (dir == View.FOCUS_LEFT || dir == View.FOCUS_RIGHT) -> cur.onKeyDown(code, event)
            isOk -> cur?.performClick()
            cur == null -> focusPlay()
            // ◀/▶ na fileira de botões: anda botão a botão (antes pulava para a barra de tempo)
            (dir == View.FOCUS_LEFT || dir == View.FOCUS_RIGHT) && rowButtons().contains(cur) -> {
                val row = rowButtons()
                row.getOrNull(row.indexOf(cur) + if (dir == View.FOCUS_RIGHT) 1 else -1)?.requestFocus()
            }
            else -> cur.focusSearch(dir)?.takeIf { it.isShown && isInPlayer(it) }?.requestFocus()
        }
        b.playerView.showController() // reinicia o tempo para esconder
        return true
    }

    /** Botões visíveis da linha de baixo, da esquerda para a direita. */
    private fun rowButtons(): List<View> {
        val out = ArrayList<View>()
        fun collect(g: android.view.ViewGroup) {
            for (i in 0 until g.childCount) {
                val c = g.getChildAt(i)
                if (c is android.view.ViewGroup && c !is ImageButton) collect(c)
                else if (c.isShown && c.isFocusable && c.isEnabled) out += c
            }
        }
        b.playerView.findViewById<android.view.ViewGroup>(R.id.buttonRow)?.let { collect(it) }
        return out
    }

    private fun isInPlayer(v: View): Boolean {
        var p: android.view.ViewParent? = v.parent
        while (p != null) { if (p === b.playerView) return true; p = p.parent }
        return false
    }

    private fun focusPlay() {
        // play/pausa fica na linha de baixo também em filmes/séries (o do meio da tela está escondido)
        listOf(R.id.btnPlayLive, androidx.media3.ui.R.id.exo_play_pause, R.id.btnBack).firstNotNullOfOrNull { id ->
            b.playerView.findViewById<View>(id)?.takeIf { it.isShown }
        }?.requestFocus()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (event.action == KeyEvent.ACTION_UP && code == consumedKey) {
            consumedKey = -1
            return true
        }
        // lista de canais aberta: as setas e o OK são da lista
        if (::panel.isInitialized && panel.isShowing) {
            if (event.action == KeyEvent.ACTION_DOWN) panel.poke()
            return super.dispatchKeyEvent(event)
        }
        // Barra de controles aberta: o próprio app move o foco e aciona os botões.
        // (O PlayerView do Media3 "engolia" as setas e o OK para mostrar a barra de novo,
        // então no controle remoto não dava para andar entre os botões nem apertá-los.)
        if (controlsShown && !b.errorView.isVisible && handleControlsKey(event)) return true
        if (event.action == KeyEvent.ACTION_DOWN) {
            val controllerHidden = !controlsShown && !b.errorView.isVisible
            // OK num canal ao vivo em tela cheia: abre a lista de canais
            val isOk = code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_NUMPAD_ENTER
            if (isOk && controllerHidden && channels.getOrNull(index)?.kind == ContentKind.LIVE) {
                consumedKey = code
                if (event.repeatCount == 0) openPanel()
                return true
            }
            // OK num filme/episódio: mostra a sinopse e os controles (mesmo carregando)
            if (isOk && controllerHidden && channels.getOrNull(index)?.kind != ContentKind.LIVE) {
                consumedKey = code
                if (event.repeatCount == 0) {
                    channels.getOrNull(index)?.let { bindBanner(ctlBanner, it) }
                    b.playerView.showController()
                }
                return true
            }
            // ◀◀/▶▶ do controle num canal com replay: volta/avança no tempo
            if ((code == KeyEvent.KEYCODE_MEDIA_REWIND || code == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) &&
                channels.getOrNull(index)?.kind == ContentKind.LIVE
            ) {
                consumedKey = code
                shiftReplay(if (code == KeyEvent.KEYCODE_MEDIA_REWIND) -1 else +1)
                return true
            }
            val delta = when (code) {
                KeyEvent.KEYCODE_CHANNEL_UP, KeyEvent.KEYCODE_PAGE_UP, KeyEvent.KEYCODE_MEDIA_NEXT -> +1
                KeyEvent.KEYCODE_CHANNEL_DOWN, KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> -1
                KeyEvent.KEYCODE_DPAD_UP -> if (controllerHidden && !isVod) +1 else 0
                KeyEvent.KEYCODE_DPAD_DOWN -> if (controllerHidden && !isVod) -1 else 0
                else -> 0
            }
            if (delta != 0) {
                consumedKey = code
                if (event.repeatCount == 0) switchChannel(delta)
                return true
            }
            // ◀/▶ com a tela limpa: mostra os controles com o foco no play (controle remoto sem tecla MENU)
            if (controllerHidden && (code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT)) {
                consumedKey = code
                if (event.repeatCount == 0) {
                    channels.getOrNull(index)?.let { if (it.kind != ContentKind.LIVE) bindBanner(ctlBanner, it) else showOsd(it) }
                    b.playerView.showController()
                    b.playerView.post { focusPlay() }
                }
                return true
            }
            if (code == KeyEvent.KEYCODE_INFO || code == KeyEvent.KEYCODE_MENU) {
                b.playerView.showController()
                channels.getOrNull(index)?.let { showOsd(it) }
                consumedKey = code
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    // ------------------------------------------------------------------
    // Picture-in-Picture
    // ------------------------------------------------------------------

    private fun canPip(): Boolean =
        Build.VERSION.SDK_INT >= 26 && store.pipEnabled &&
            packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

    @RequiresApi(26)
    private fun pipParams(): PictureInPictureParams {
        val f = player?.videoFormat
        var ratio = if (f != null && f.width > 0 && f.height > 0) {
            val w = (f.width * f.pixelWidthHeightRatio).roundToInt()
            Rational(w, f.height)
        } else Rational(16, 9)
        val v = ratio.toFloat()
        if (v > 2.39f) ratio = Rational(239, 100)
        if (v < 0.42f) ratio = Rational(42, 100)
        return PictureInPictureParams.Builder().setAspectRatio(ratio).setActions(pipActions()).build()
    }

    /** Botões dentro da janela PiP: canal anterior, play/pausa, próximo canal. */
    @RequiresApi(26)
    private fun pipActions(): List<android.app.RemoteAction> {
        fun action(icon: Int, title: Int, cmd: Int) = android.app.RemoteAction(
            android.graphics.drawable.Icon.createWithResource(this, icon), getString(title), getString(title),
            android.app.PendingIntent.getBroadcast(
                this, cmd, Intent(PIP_ACTION).setPackage(packageName).putExtra("cmd", cmd).putExtra("token", PIP_TOKEN),
                android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT,
            ),
        )
        val playing = player?.isPlaying == true
        val play = action(if (playing) R.drawable.ic_pip_pause else R.drawable.ic_pip_play, R.string.pip_play, 2)
        return if (channels.size > 1) listOf(
            action(R.drawable.ic_pip_prev, R.string.pip_prev, 1), play, action(R.drawable.ic_pip_next, R.string.pip_next, 3),
        ) else listOf(play)
    }

    private val pipReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: android.content.Context?, intent: Intent?) {
            // no Android < 13 o receptor dinâmico é exportado: só aceita os botões do próprio PiP
            if (intent?.getStringExtra("token") != PIP_TOKEN) return
            when (intent.getIntExtra("cmd", 0)) {
                1 -> switchChannel(-1)
                2 -> player?.let { it.playWhenReady = !it.playWhenReady }
                3 -> switchChannel(+1)
            }
            if (Build.VERSION.SDK_INT >= 26) runCatching { setPictureInPictureParams(pipParams()) }
        }
    }
    private var pipReceiverOn = false

    private fun enterPip() {
        if (!canPip() || Build.VERSION.SDK_INT < 26) return
        runCatching {
            b.playerView.hideController()
            enterPictureInPictureMode(pipParams())
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        // Botão "início" do aparelho: no celular vira janela flutuante (PiP). Na TV/TV Box não —
        // muitas aceitam PiP mas não mostram a janela, e o som continuava tocando escondido.
        if (player?.isPlaying == true && !isTv()) enterPip()
    }

    private fun isTv(): Boolean =
        (getSystemService(UI_MODE_SERVICE) as android.app.UiModeManager).currentModeType ==
            Configuration.UI_MODE_TYPE_TELEVISION ||
            packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)

    @android.annotation.SuppressLint("UnspecifiedRegisterReceiverFlag") // < 13 sem a flag: protegido pelo PIP_TOKEN
    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        b.playerView.useController = !isInPictureInPictureMode
        if (isInPictureInPictureMode && !pipReceiverOn) {
            // sem ContextCompat.registerReceiver: ele exige uma permissão extra no manifesto
            val filter = android.content.IntentFilter(PIP_ACTION)
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(pipReceiver, filter, RECEIVER_NOT_EXPORTED)
            // Android < 13: não existe a flag; o receptor só aceita intents com o segredo PIP_TOKEN
            else registerReceiver(pipReceiver, filter)
            pipReceiverOn = true
        } else if (!isInPictureInPictureMode && pipReceiverOn) {
            runCatching { unregisterReceiver(pipReceiver) }
            pipReceiverOn = false
        }
        if (isInPictureInPictureMode) {
            if (::panel.isInitialized) panel.hide()
            b.osd.isVisible = false
            b.playerView.hideController()
        } else if (lifecycle.currentState == Lifecycle.State.CREATED) {
            // janela PiP fechada pelo usuário
            finish()
        }
    }

    // ------------------------------------------------------------------
    // Modo da TV: 4K para vídeo 4K e taxa de atualização igual à do canal
    // ------------------------------------------------------------------

    /** quadros por segundo medidos no vídeo atual (0 = ainda medindo ou o canal já informa) */
    private var measuredFps = 0f

    /**
     * Mede a taxa de quadros pelos horários dos quadros exibidos: muitos canais TS não informam a
     * taxa. Roda na linha do player; o resultado volta para a tela principal uma vez por vídeo.
     */
    private inner class FpsMeter : androidx.media3.exoplayer.video.VideoFrameMetadataListener {
        private val times = LongArray(48)
        private var n = 0
        @Volatile private var restartPending = true
        @Volatile private var done = false

        fun restart() { restartPending = true }

        override fun onVideoFrameAboutToBeRendered(
            presentationTimeUs: Long, releaseTimeNs: Long, format: androidx.media3.common.Format, mediaFormat: android.media.MediaFormat?,
        ) {
            if (restartPending) { restartPending = false; done = false; n = 0 }
            if (done || format.frameRate > 0f) return
            if (n > 0 && presentationTimeUs <= times[n - 1]) n = 0 // relógio do vídeo recomeçou
            times[n++] = presentationTimeUs
            if (n < times.size) return
            done = true
            val fps = FrameRate.fromTimestamps(times)
            if (fps > 0f) handler.post {
                measuredFps = fps
                updateVideoInfo()
            }
        }
    }
    private val fpsMeter = FpsMeter()

    @RequiresApi(23)
    private fun matchDisplayMode(w: Int, h: Int, fps: Float) {
        if (Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode) return
        @Suppress("DEPRECATION")
        val display: Display = windowManager.defaultDisplay
        val cur = display.mode
        fun info(m: Display.Mode) = FrameRate.Mode(m.modeId, m.physicalWidth, m.physicalHeight, m.refreshRate)
        val current = info(cur)
        val modes = display.supportedModes.map(::info)
        val want4k = store.matchDisplayMode && (w >= 3200 || h >= 2000) && current.w < 3840
        val best = FrameRate.pick(modes, current, if (store.matchFrameRate) fps else 0f, want4k) ?: return
        if (best.id == cur.modeId || window.attributes.preferredDisplayModeId == best.id) return
        window.attributes = window.attributes.also { it.preferredDisplayModeId = best.id }
    }

    companion object {
        /** tempo tocando som sem nenhum quadro de vídeo até o app tentar corrigir */
        private const val NO_VIDEO_MS = 7_000L
        const val EXTRA_INDEX = "index"
        /** começa o canal no replay, deste horário (ms do relógio) */
        const val EXTRA_REPLAY_START = "replay_start"
        private const val PIP_ACTION = "com.iptv.player4k.PIP_CONTROL"
        /** Segredo aleatório por processo: outro app não consegue controlar o PiP. */
        private val PIP_TOKEN: String = java.util.UUID.randomUUID().toString()
        private const val MAX_RETRIES = 4
        /** tentativas seguidas de reabrir o canal ao vivo que caiu (2+4+8+16+30×6 s ≈ 3,5 min) */
        private const val LIVE_ERROR_RETRIES = 10
    }
}
