package com.iptv.player4k.ui.youtube

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import com.iptv.player4k.R
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.PlaybackQueue
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.YouTube
import com.iptv.player4k.databinding.ActivityYoutubeBinding
import com.iptv.player4k.player.PlayerActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Canal do YouTube ao vivo, em tela cheia, com o player oficial do YouTube incorporado.
 * Faz parte da mesma fila dos canais: CH+/CH- (ou ▲/▼) trocam de canal como no player normal;
 * se o próximo não for do YouTube, volta para o player do app.
 */
class YoutubeActivity : AppCompatActivity() {
    private lateinit var b: ActivityYoutubeBinding
    private lateinit var store: PlaylistStore
    private val channels: List<Channel> get() = PlaybackQueue.channels
    private var index = 0
    private var kids = false
    private var resolveJob: Job? = null
    /** endereço do vídeo/canal em exibição (para "Abrir no YouTube") */
    private var openUrl: String? = null
    private val handler = Handler(Looper.getMainLooper())
    private val hideBar = Runnable { b.bar.animate().alpha(0f).setDuration(300).withEndAction { b.bar.isVisible = false } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = PlaylistStore(this)
        kids = store.currentProfile.kids
        index = savedInstanceState?.getInt(EXTRA_INDEX) ?: intent.getIntExtra(EXTRA_INDEX, -1)
        val ch = channels.getOrNull(index)?.takeIf { YouTube.isYoutube(it.url) } ?: run { finish(); return }
        b = try {
            ActivityYoutubeBinding.inflate(layoutInflater)
        } catch (e: Exception) {
            // aparelho sem WebView (algumas TV Box): abre no YouTube — nunca no perfil KIDS
            if (!kids) openOutside(this, ch.url)
            finish(); return
        }
        setContentView(b.root)
        hideSystemUi()
        com.iptv.player4k.ui.TvSafeArea.pad(b.bar, left = 32, top = 18, right = 32)
        b.btnClose.setOnClickListener { finish() }
        b.btnYoutube.setOnClickListener { openUrl?.let { openOutside(this, it) } }
        b.btnErrorYoutube.setOnClickListener { openUrl?.let { openOutside(this, it) } }
        b.btnRetry.setOnClickListener { channels.getOrNull(index)?.let { play(it) } }
        // KIDS: nada de sair do app para o YouTube/navegador
        if (kids) { b.btnYoutube.isVisible = false; b.btnErrorYoutube.isVisible = false }
        b.root.setOnClickListener { showBar() }
        setupWeb()
        play(ch)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt(EXTRA_INDEX, index)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val i = intent.getIntExtra(EXTRA_INDEX, -1)
        channels.getOrNull(i)?.takeIf { YouTube.isYoutube(it.url) }?.let { index = i; play(it) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWeb() {
        val w = b.web
        w.settings.javaScriptEnabled = true
        w.settings.domStorageEnabled = true
        w.settings.mediaPlaybackRequiresUserGesture = false
        w.settings.loadWithOverviewMode = true
        w.settings.useWideViewPort = true
        // como navegador de computador: o YouTube entrega Full HD/4K (no modo celular costuma limitar a 360p–720p)
        w.settings.userAgentString = DESKTOP_UA
        // sem acesso a arquivos/conteúdo do aparelho pela página
        w.settings.allowFileAccess = false
        w.settings.allowContentAccess = false
        @Suppress("DEPRECATION")
        run { w.settings.allowFileAccessFromFileURLs = false; w.settings.allowUniversalAccessFromFileURLs = false }
        w.settings.setGeolocationEnabled(false)
        w.setBackgroundColor(0xFF000000.toInt())
        w.webChromeClient = WebChromeClient()
        w.addJavascriptInterface(Bridge(), "App")
        w.webViewClient = object : WebViewClient() {
            // links dentro do player (logo do YouTube, título) abrem fora — nunca no KIDS
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith(BASE)) return false
                val scheme = request.url?.scheme?.lowercase()
                if (!kids && (scheme == "https" || scheme == "http")) openOutside(this@YoutubeActivity, url)
                return true
            }
        }
    }

    /** Canal barrado para o perfil em uso (conteúdo liberado + regras dos pais). */
    private fun blocked(ch: Channel): Boolean {
        val pid = PlaybackQueue.playlist?.id.orEmpty()
        val access = store.currentAccess(pid)
        if (access != null && !access.allowsChannel(ch)) return true
        return com.iptv.player4k.security.ParentalPolicy.rules(store, pid).isBlocked(ch.age, ch.group, ch.name)
    }

    private fun play(ch: Channel) {
        resolveJob?.cancel()
        handler.removeCallbacks(loadTimeout)
        b.tvTitle.text = ch.name
        subBase = getString(R.string.yt_sub_fmt, ch.group.ifBlank { YouTube.GROUP })
        b.tvSub.text = subBase
        b.errorBox.isVisible = false
        b.loading.isVisible = true
        showBar()
        if (blocked(ch)) {
            Toast.makeText(this, R.string.live_blocked, Toast.LENGTH_LONG).show()
            finish(); return
        }
        if (ch.kind == ContentKind.LIVE) PlaybackQueue.playlist?.let { store.addRecent(it.id, ch.url) }
        openUrl = ch.url
        b.web.loadUrl("about:blank")
        resolveJob = lifecycleScope.launch {
            val e = withContext(Dispatchers.IO) {
                // @nome (listas M3U): descobre o id do canal uma vez
                val embed = YouTube.embedOf(ch.url) ?: resolved[ch.url]
                    ?: YouTube.resolve(ch.url)?.let { YouTube.embedOf(it.url) }?.also { resolved[ch.url] = it }
                // canal: a transmissão no ar agora; sem live no ar, a playlist ao vivo do canal
                val id = (embed as? YouTube.Embed.Playlist)?.let { liveIdOf(ch.url, it) }
                if (id != null) YouTube.Embed.Video(id) else embed
            }
            if (e == null) showError(false) else load(e)
        }
    }

    /** Id do canal pela playlist UULV… (o canal pode ter vindo de um @nome). */
    private fun liveIdOf(url: String, p: YouTube.Embed.Playlist): String? {
        val channelId = YouTube.channelIdOf(url) ?: "UC" + p.list.removePrefix("UULV")
        return YouTube.currentLiveId(channelId)
    }

    private fun load(e: YouTube.Embed) {
        // a página base dá ao player um "endereço de origem" (sem isso o YouTube recusa: erro 153)
        b.web.loadDataWithBaseURL(BASE, html(e), "text/html", "UTF-8", null)
        handler.postDelayed(loadTimeout, 20_000)
    }

    private val loadTimeout = Runnable { if (b.loading.isVisible) showError(false) }

    /**
     * Página mínima com a API IFrame do YouTube. Canal = playlist "ao vivo" (o primeiro item é a
     * transmissão atual). Os valores vêm validados por [YouTube.parse] (só letras, números, - e _).
     */
    private fun html(e: YouTube.Embed): String {
        val target = when (e) {
            is YouTube.Embed.Video -> "videoId:'${e.id}',"
            is YouTube.Embed.Playlist -> ""
        }
        val list = (e as? YouTube.Embed.Playlist)?.let { "listType:'playlist',list:'${it.list}'," } ?: ""
        return """
        <!doctype html><html><head>
        <meta name="viewport" content="width=${layoutWidth()}">
        <style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:fixed;inset:0;width:100%;height:100%}</style>
        </head><body><div id="p"></div>
        <script src="https://www.youtube.com/iframe_api"></script>
        <script>
          var player=null;
          function toggle(){ if(!player||!player.getPlayerState) return; if(player.getPlayerState()===1) player.pauseVideo(); else player.playVideo(); }
          function onYouTubeIframeAPIReady(){
            player=new YT.Player('p',{$target
              host:'https://www.youtube-nocookie.com',
              playerVars:{${list}autoplay:1,playsinline:1,rel:0,modestbranding:1,fs:0,origin:'$BASE'},
              events:{
                onReady:function(e){e.target.playVideo();},
                onError:function(e){App.onError(String(e.data));},
                onPlaybackQualityChange:function(e){App.onQuality(String(e.data));},
                onStateChange:function(e){ if(e.data===1){ App.onPlaying(); App.onQuality(String(e.target.getPlaybackQuality())); } if(e.data===0) App.onEnded(); }
              }});
          }
          setTimeout(function(){ if(!window.YT||!YT.Player) App.onError('load'); }, 15000);
        </script></body></html>
        """.trimIndent()
    }

    /**
     * Largura da página em pixels reais da tela (no mínimo 1920): o player do YouTube escolhe a
     * resolução pelo tamanho dele na página, então em "tamanho de celular" ficaria em baixa qualidade.
     */
    private fun layoutWidth(): Int {
        val m = resources.displayMetrics
        return maxOf(1920, m.widthPixels, m.heightPixels).coerceAtMost(3840)
    }

    /** "hd1080" → "Full HD 1080p" (vazio quando o YouTube não informa). */
    private fun qualityLabel(q: String): String = when (q) {
        "highres", "hd2880", "hd2160" -> "4K"
        "hd1440" -> "1440p"
        "hd1080" -> "Full HD 1080p"
        "hd720" -> "HD 720p"
        "large" -> "480p"
        "medium" -> "360p"
        "small" -> "240p"
        "tiny" -> "144p"
        else -> ""
    }

    private var subBase: String = ""

    private inner class Bridge {
        @android.webkit.JavascriptInterface
        fun onQuality(q: String) = runOnUiThread {
            val label = qualityLabel(q)
            b.tvSub.text = if (label.isEmpty()) subBase else "$subBase  ·  $label"
        }

        @android.webkit.JavascriptInterface
        fun onError(code: String) = runOnUiThread { showError(false) }

        @android.webkit.JavascriptInterface
        fun onPlaying() = runOnUiThread {
            handler.removeCallbacks(loadTimeout)
            b.loading.isVisible = false
            b.errorBox.isVisible = false
        }

        @android.webkit.JavascriptInterface
        fun onEnded() = runOnUiThread { showError(true) }
    }

    private fun showError(ended: Boolean) {
        handler.removeCallbacks(loadTimeout)
        b.loading.isVisible = false
        b.tvError.setText(if (ended) R.string.yt_ended else R.string.yt_error)
        b.errorBox.isVisible = true
        b.btnRetry.requestFocus()
    }

    /** CH+/CH-: próximo canal da fila que o perfil pode ver; fora do YouTube volta ao player do app. */
    private fun switchChannel(delta: Int) {
        val list = channels
        if (list.size <= 1) return
        var i = index
        for (step in 1..list.size) {
            i = (i + delta).mod(list.size)
            if (!blocked(list[i])) break
        }
        if (i == index) return
        index = i
        val next = list[i]
        if (YouTube.isYoutube(next.url)) {
            play(next)
        } else {
            startActivity(Intent(this, PlayerActivity::class.java).putExtra(PlayerActivity.EXTRA_INDEX, i))
            finish()
            @Suppress("DEPRECATION") overridePendingTransition(0, 0)
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (event.action == KeyEvent.ACTION_DOWN && code != KeyEvent.KEYCODE_BACK) {
            val onButton = currentFocus is Button
            val errorShown = b.errorBox.isVisible
            val delta = when (code) {
                KeyEvent.KEYCODE_CHANNEL_UP, KeyEvent.KEYCODE_PAGE_UP, KeyEvent.KEYCODE_MEDIA_NEXT -> +1
                KeyEvent.KEYCODE_CHANNEL_DOWN, KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> -1
                // ▲/▼ trocam de canal (também com a mensagem de erro: os botões dela ficam lado a lado)
                KeyEvent.KEYCODE_DPAD_UP -> +1
                KeyEvent.KEYCODE_DPAD_DOWN -> -1
                else -> 0
            }
            if (delta != 0) {
                if (event.repeatCount == 0) switchChannel(delta)
                return true
            }
            val playPause = code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || code == KeyEvent.KEYCODE_MEDIA_PLAY ||
                code == KeyEvent.KEYCODE_MEDIA_PAUSE ||
                (!onButton && !errorShown && (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER))
            if (playPause) {
                if (event.repeatCount == 0) b.web.evaluateJavascript("toggle()", null)
                showBar()
                return true
            }
            // ◀/▶ com a barra escondida: mostra a barra com o foco no voltar
            if (!b.bar.isVisible && !errorShown && (code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT)) {
                showBar()
                b.btnClose.requestFocus()
                return true
            }
            showBar()
        }
        return super.dispatchKeyEvent(event)
    }

    /** Celular: tocar em qualquer lugar (o player do YouTube fica com o toque) mostra a barra de cima. */
    override fun dispatchTouchEvent(ev: android.view.MotionEvent): Boolean {
        if (ev.actionMasked == android.view.MotionEvent.ACTION_DOWN && ::b.isInitialized) showBar()
        return super.dispatchTouchEvent(ev)
    }

    private fun showBar() {
        b.bar.animate().cancel()
        b.bar.alpha = 1f
        b.bar.isVisible = true
        handler.removeCallbacks(hideBar)
        handler.postDelayed(hideBar, 5_000)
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

    override fun onPause() {
        super.onPause()
        if (::b.isInitialized) b.web.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::b.isInitialized) b.web.onResume()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (::b.isInitialized) {
            b.web.loadUrl("about:blank")
            b.web.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val EXTRA_INDEX = "index"
        private const val BASE = "https://iptvplayer4k.app/"
        private const val DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        /** @nome já resolvidos nesta execução */
        private val resolved = java.util.concurrent.ConcurrentHashMap<String, YouTube.Embed>()

        /** Toca o canal [index] de [PlaybackQueue] (precisa ser do YouTube). */
        fun start(context: Context, index: Int) {
            context.startActivity(Intent(context, YoutubeActivity::class.java).putExtra(EXTRA_INDEX, index))
        }

        private fun openOutside(context: Context, url: String) {
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: ActivityNotFoundException) {
                Toast.makeText(context, R.string.trailer_no_app, Toast.LENGTH_LONG).show()
            }
        }
    }
}
