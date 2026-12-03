package com.iptv.player4k.ui.profiles

import com.iptv.player4k.ui.showTracked

import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputFilter
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import coil.load
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.switchmaterial.SwitchMaterial
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import com.iptv.player4k.R
import com.iptv.player4k.data.PendingOpen
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.Profile
import com.iptv.player4k.data.ProfileFeed
import com.iptv.player4k.data.Session
import com.iptv.player4k.security.ParentalPolicy
import com.iptv.player4k.ui.PinDialog
import com.iptv.player4k.ui.TvSafeArea
import com.iptv.player4k.util.CoverArt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * "Quem está assistindo?": os perfis ficam um embaixo do outro e, na frente de cada um, o que ele
 * assiste (continuar, próximo episódio, episódio novo, canais e mais da categoria preferida).
 * Tocar num título entra no perfil (pede a senha se ele tiver) e já abre o título.
 * Atrás do perfil selecionado o fundo vai trocando entre as capas do que ele gosta.
 * Criar/editar/apagar pedem o PIN dos pais (se houver). Sair de um perfil KIDS para um
 * perfil comum também pede o PIN — assim a criança não troca sozinha.
 */
class ProfilesActivity : AppCompatActivity() {
    /** Cor de recurso (Context.getColor só existe no Android 6+; o app roda desde o 5.0). */
    private fun col(id: Int): Int = androidx.core.content.ContextCompat.getColor(this, id)


    private lateinit var store: PlaylistStore
    private lateinit var grid: LinearLayout
    private lateinit var title: TextView
    private lateinit var manageBtn: MaterialButton
    private lateinit var bgA: ImageView
    private lateinit var bgB: ImageView
    private var managing = false
    private var pinOk = false
    private val d by lazy { resources.displayMetrics.density }
    private fun dp(v: Int) = (v * d).toInt()
    private val ui = Handler(Looper.getMainLooper())

    /** o que cada perfil assiste (id do perfil -> itens); null = ainda calculando */
    private var feeds: Map<String, List<ProfileFeed.Item>>? = null
    /** dados usados no último cálculo (refaz quando a lista termina de carregar ou muda) */
    private var feedSource: List<Any?>? = null
    private var feedJob: Job? = null
    /** perfil marcado (foco do controle ou último toque): o fundo mostra o que ele gosta */
    private var selectedId: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = PlaylistStore(this)
        val match = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        val root = FrameLayout(this).apply { setBackgroundResource(R.drawable.bg_app) }
        bgA = bgImage(); bgB = bgImage(); bgFront = bgA
        root.addView(bgA, FrameLayout.LayoutParams(match))
        root.addView(bgB, FrameLayout.LayoutParams(match))
        // escurece o fundo (mais à esquerda, onde ficam os perfis, e embaixo) para o texto ler bem
        root.addView(View(this).apply {
            background = LayerDrawable(arrayOf(
                GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(0xF20B0E14.toInt(), 0xB30B0E14.toInt(), 0x660B0E14)),
                GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0x800B0E14.toInt(), 0x000B0E14, 0xD90B0E14.toInt())),
            ))
        }, FrameLayout.LayoutParams(match))
        val scroll = ScrollView(this).apply { isFillViewport = true; isVerticalScrollBarEnabled = false }
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(24), dp(16), dp(28))
        }
        title = TextView(this).apply {
            setTextColor(col(android.R.color.white))
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
        }
        val sub = TextView(this).apply {
            setText(R.string.profiles_sub)
            setTextColor(col(R.color.text_secondary))
            textSize = 14f
            setPadding(0, dp(4), 0, dp(14))
        }
        grid = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        manageBtn = MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {
            setOnClickListener { toggleManage() }
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(18); gravity = Gravity.CENTER_HORIZONTAL }
        }
        col.addView(title); col.addView(sub); col.addView(grid); col.addView(manageBtn)
        scroll.addView(col, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(scroll, FrameLayout.LayoutParams(match))
        setContentView(root)
        TvSafeArea.pad(scroll, left = 56, top = 27, right = 56, bottom = 27)
        // abertura do app num perfil com senha: voltar fecha o app (não entra sem a senha)
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (managing) { managing = false; render(); return }
                if (startup && store.profileLocked(store.currentProfileId)) finishAffinity() else finish()
            }
        })
        render()
    }

    private val startup get() = intent.getBooleanExtra(EXTRA_STARTUP, false)

    /** Girar a tela não recria a tela (o diálogo aberto e o que foi digitado continuam): só refaz a lista. */
    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        render()
    }

    // ---- tamanhos: TV/tablet maiores; celular cabe avatar + capas na mesma linha ----
    private val wide get() = resources.configuration.screenWidthDp >= 600
    private fun avatarSizePx() = dp(if (wide) 84 else 56)
    private fun tileWidthPx() = dp(if (wide) 136 else 90)
    private fun cardW() = dp(if (wide) 212 else 150)
    private fun cardH() = cardW() * 9 / 16

    /** atualiza o botão "Conteúdo liberado" do diálogo de edição aberto */
    private var refreshAccess: (() -> Unit)? = null

    /** enquanto a tela está aberta: confere se a lista terminou de carregar (refaz as fileiras) */
    private val poll = object : Runnable {
        override fun run() { refreshFeeds(force = false); ui.postDelayed(this, 1500) }
    }

    override fun onResume() {
        super.onResume()
        refreshAccess?.invoke()
        // o histórico pode ter mudado (voltou do player): recalcula
        refreshFeeds(force = true)
        ui.removeCallbacks(poll); ui.postDelayed(poll, 1500)
        restartBgTimer()
    }

    override fun onPause() {
        super.onPause()
        ui.removeCallbacks(poll)
        ui.removeCallbacks(bgTick)
    }

    private fun accessLabel(profileId: String): String {
        val plId = playlistId()
        val a = store.accessOf(profileId, plId)
        val folders = a.liveGroups.size + a.movieCategories.size + a.seriesCategories.size
        val items = a.liveChannels.size + a.movies.size + a.series.size
        return getString(R.string.access_button,
            if (a.isEmpty) getString(R.string.access_button_empty) else getString(R.string.access_button_some, folders, items))
    }

    private fun playlistId(): String = (Session.playlist ?: store.selected())?.id.orEmpty()

    private fun render() {
        title.setText(if (managing) R.string.profiles_manage_title else R.string.profiles_title)
        manageBtn.setText(if (managing) R.string.profiles_done else R.string.profiles_manage)
        manageBtn.setIconResource(if (managing) R.drawable.ic_check else R.drawable.ic_settings)
        grid.removeAllViews()
        val list = store.profiles()
        list.forEach { p -> grid.addView(rowOf("row:${p.id}", tile(p), if (managing) null else stripFor(p))) }
        if (list.size < Profile.MAX) grid.addView(rowOf("row:add", addTile(), null))
        val cur = store.currentProfileId
        if (list.none { it.id == selectedId }) selectedId = cur
        highlightRows()
        // controle remoto: começa no perfil atual
        grid.post { (grid.findViewWithTag<View>("p:$cur") ?: grid.findViewWithTag("add"))?.requestFocus() }
    }

    /** Uma linha: perfil à esquerda e, na frente dele, o que ele assiste. */
    private fun rowOf(tag: String, tile: View, strip: View?): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        this.tag = tag
        // corta a fileira que rola na largura dela (as capas não passam por cima do perfil)
        clipChildren = true
        setPadding(0, dp(2), 0, dp(2))
        addView(tile)
        if (strip != null) addView(strip, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    }

    private fun stripFor(p: Profile): View {
        val items = feeds?.get(p.id)
        if (items.isNullOrEmpty()) return TextView(this).apply {
            text = getString(emptyText(p))
            setTextColor(col(R.color.text_secondary))
            textSize = 13f
            maxLines = 3
            setPadding(dp(12), 0, dp(8), 0)
        }
        val hs = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            tag = "strip:${p.id}"
        }
        val line = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            clipChildren = false
            clipToPadding = false
            setPadding(dp(12), dp(10), dp(28), dp(10))
        }
        items.forEach { line.addView(card(p, it)) }
        hs.addView(line)
        return hs
    }

    private fun emptyText(p: Profile): Int {
        val pl = playlistId()
        return when {
            pl.isEmpty() -> R.string.feed_no_list
            feeds == null || (Session.allLive.isEmpty() && Session.rawLibrary.isEmpty) -> R.string.feed_loading
            p.id != Profile.MAIN_ID && store.accessOf(p.id, pl).isEmpty -> R.string.feed_empty_access
            else -> R.string.feed_empty
        }
    }

    private fun badgeText(p: Profile, i: ProfileFeed.Item): String = getString(when (i.kind) {
        ProfileFeed.Kind.CONTINUE -> R.string.feed_continue
        ProfileFeed.Kind.NEXT_EPISODE -> R.string.feed_next
        ProfileFeed.Kind.NEW_EPISODE -> R.string.feed_new_episode
        ProfileFeed.Kind.CHANNEL -> R.string.feed_live
        ProfileFeed.Kind.MY_LIST -> R.string.feed_mylist
        ProfileFeed.Kind.PICK -> R.string.feed_pick
        ProfileFeed.Kind.NEW -> if (p.id == Profile.MAIN_ID) R.string.feed_novelty else R.string.feed_new
    })

    private fun badgeColor(i: ProfileFeed.Item): Int = when (i.kind) {
        ProfileFeed.Kind.CONTINUE -> col(R.color.primary)
        ProfileFeed.Kind.NEXT_EPISODE -> 0xFF0E8FB0.toInt()
        ProfileFeed.Kind.NEW_EPISODE -> col(R.color.gold)
        ProfileFeed.Kind.CHANNEL -> col(R.color.live_red)
        else -> 0xCC2C2763.toInt()
    }

    private val epRe = Regex("""T(\d+):E(\d+)""")

    private fun subText(i: ProfileFeed.Item): String {
        val ep = i.episode?.let { getString(R.string.feed_ep, it.season, it.number) }
        val lastEp = i.lastTitle?.let { epRe.find(it)?.value }
        return when (i.kind) {
            ProfileFeed.Kind.CHANNEL -> i.channel?.let { c -> Session.epg?.now(c)?.title?.let { getString(R.string.feed_now, it) } ?: c.group }.orEmpty()
            ProfileFeed.Kind.CONTINUE -> if (i.series != null) ep ?: lastEp ?: i.series.category else i.movie?.category.orEmpty()
            ProfileFeed.Kind.NEXT_EPISODE -> ep ?: getString(R.string.feed_follow_series)
            ProfileFeed.Kind.NEW_EPISODE -> ep ?: getString(R.string.feed_new_episodes)
            ProfileFeed.Kind.PICK -> i.category?.let { getString(R.string.feed_because, it) }.orEmpty()
            else -> i.movie?.category ?: i.series?.category.orEmpty()
        }
    }

    /** Cartão largo de um título: capa, selo (CONTINUAR, AO VIVO…), nome e detalhe. */
    private fun card(p: Profile, item: ProfileFeed.Item): View {
        val w = cardW(); val h = cardH()
        val radius = dp(10).toFloat()
        val badge = badgeText(p, item)
        val sub = subText(item)
        val f = FrameLayout(this)
        f.isFocusable = true
        f.isClickable = true
        f.background = GradientDrawable().apply { cornerRadius = radius; setColor(col(R.color.surface)) }
        f.setForeground(android.graphics.drawable.StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), GradientDrawable().apply {
                cornerRadius = radius; setStroke(dp(3), col(android.R.color.white))
            })
            addState(intArrayOf(android.R.attr.state_pressed), GradientDrawable().apply {
                cornerRadius = radius; setColor(0x33FFFFFF)
            })
        })
        f.clipToOutline = true
        f.outlineProvider = object : android.view.ViewOutlineProvider() {
            override fun getOutline(view: View, outline: android.graphics.Outline) =
                outline.setRoundRect(0, 0, view.width, view.height, radius)
        }
        f.layoutParams = LinearLayout.LayoutParams(w, h).apply { marginEnd = dp(12) }
        f.contentDescription = listOf(badge, item.title, sub).filter { it.isNotBlank() }.joinToString(", ")
        f.setOnClickListener { open(p, item) }
        f.setOnFocusChangeListener { v, has ->
            v.animate().scaleX(if (has) 1.07f else 1f).scaleY(if (has) 1.07f else 1f).setDuration(120).start()
            if (has) select(p.id, item.takeIf { it.channel == null }?.wideImage)
        }
        val channel = item.channel
        val iv = ImageView(this)
        if (channel != null) {
            iv.scaleType = ImageView.ScaleType.FIT_CENTER
            iv.setPadding(dp(24), dp(8), dp(24), dp(34))
            val ph = CoverArt.channel(channel.name)
            val logo = item.image ?: Session.epg?.logo(channel)
            if (logo.isNullOrBlank()) iv.setImageDrawable(ph) else iv.load(logo) { placeholder(ph); error(ph) }
        } else {
            iv.scaleType = ImageView.ScaleType.CENTER_CROP
            val ph = CoverArt.cover(this, item.title, item.series != null)
            val img = item.wideImage
            if (img.isNullOrBlank()) iv.setImageDrawable(ph) else iv.load(img) { crossfade(true); placeholder(ph); error(ph) }
        }
        f.addView(iv, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        f.addView(View(this).apply {
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0x00000000, 0xE6000000.toInt()))
        }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, h * 2 / 3, Gravity.BOTTOM))
        f.addView(TextView(this).apply {
            text = badge
            textSize = if (wide) 10f else 9f
            setTypeface(typeface, Typeface.BOLD)
            letterSpacing = 0.05f
            val bc = badgeColor(item)
            setTextColor(if (item.kind == ProfileFeed.Kind.NEW_EPISODE) col(R.color.epg_text_dark) else col(android.R.color.white))
            background = GradientDrawable().apply { cornerRadius = dp(4).toFloat(); setColor(bc) }
            setPadding(dp(6), dp(2), dp(6), dp(2))
            maxLines = 1
        }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.START)
            .apply { setMargins(dp(6), dp(6), dp(6), 0) })
        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), 0, dp(8), dp(if (item.progress != null) 9 else 6))
        }
        texts.addView(TextView(this).apply {
            text = item.title
            setTextColor(col(android.R.color.white))
            textSize = if (wide) 14f else 12f
            setTypeface(typeface, Typeface.BOLD)
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        })
        if (sub.isNotBlank()) texts.addView(TextView(this).apply {
            text = sub
            setTextColor(0xFFC9D1E2.toInt())
            textSize = if (wide) 11f else 10f
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        })
        f.addView(texts, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        item.progress?.let { frac ->
            f.addView(View(this).apply { setBackgroundColor(0x66FFFFFF) },
                FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.BOTTOM))
            f.addView(View(this).apply { setBackgroundColor(col(R.color.accent)) },
                FrameLayout.LayoutParams((w * frac.coerceIn(0.04f, 1f)).toInt(), dp(3), Gravity.BOTTOM or Gravity.START))
        }
        return f
    }

    // ---- o que cada perfil assiste: calculado em segundo plano ----

    private fun refreshFeeds(force: Boolean) {
        val pl = playlistId()
        val profiles = store.profiles()
        val src = listOf<Any?>(pl, Session.rawLibrary, Session.allLive, profiles, store.currentProfileId)
        val old = feedSource
        val same = old != null && old.size == src.size && old.indices.all { i -> if (src[i] is String) old[i] == src[i] else old[i] === src[i] }
        if (same && !force) return
        feedSource = src
        feedJob?.cancel()
        val lib = Session.rawLibrary
        val live = Session.allLive
        // app aberto num perfil KIDS (uma criança no controle): os outros perfis só mostram títulos até 10 anos
        val publicMaxAge = if (store.currentProfile.kids) Profile.KIDS_MAX_AGE else 17
        feedJob = lifecycleScope.launch {
            val result = if (pl.isEmpty()) profiles.associate { it.id to emptyList<ProfileFeed.Item>() }
            else withContext(Dispatchers.Default) {
                val byUrl = live.associateBy { it.url }
                profiles.associate { p ->
                    p.id to runCatching {
                        ProfileFeed.build(ProfileFeed.Input(
                            progress = store.progressMapOf(p.id, pl),
                            recents = store.recentsOf(p.id, pl),
                            favorites = store.favoritesOf(p.id, pl),
                            myList = store.myListOf(p.id, pl),
                            library = lib,
                            liveByUrl = byUrl,
                            access = if (p.id == Profile.MAIN_ID) null else store.accessOf(p.id, pl),
                            rules = ParentalPolicy.rulesFor(store, p, pl),
                            publicMaxAge = publicMaxAge,
                        ))
                    }.getOrDefault(emptyList())
                }
            }
            val before = feeds
            feeds = result
            updateStrips(before)
        }
    }

    /** Troca só as fileiras que mudaram (sem tirar o foco de quem está navegando). */
    private fun updateStrips(before: Map<String, List<ProfileFeed.Item>>?) {
        if (managing) return
        fun sig(l: List<ProfileFeed.Item>?) = l?.map { it.kind.name + it.key + it.episode?.url }
        store.profiles().forEach { p ->
            val row = grid.findViewWithTag<LinearLayout>("row:${p.id}") ?: return@forEach
            val now = feeds?.get(p.id)
            if (before != null && !now.isNullOrEmpty() && sig(before[p.id]) == sig(now) && row.childCount > 1) return@forEach
            val hadFocus = row.childCount > 1 && row.getChildAt(1).hasFocus()
            if (row.childCount > 1) row.removeViewAt(1)
            row.addView(stripFor(p), LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            if (hadFocus) row.getChildAt(0).requestFocus()
        }
        if (bgUrl == null || bgImages().none { it == bgUrl }) { bgIndex = 0; nextBg() }
    }

    // ---- perfil marcado e fundo que vai trocando ----

    private fun select(id: String, image: String? = null) {
        val changed = id != selectedId
        selectedId = id
        if (changed) { highlightRows(); bgIndex = 0 }
        when {
            image != null -> showBg(image)
            changed -> nextBg()
        }
        restartBgTimer()
    }

    /** O perfil marcado fica em destaque; os outros um pouco apagados. */
    private fun highlightRows() {
        for (i in 0 until grid.childCount) {
            val r = grid.getChildAt(i)
            val id = (r.tag as? String)?.removePrefix("row:")
            val on = managing || id == selectedId || id == "add"
            r.animate().alpha(if (on) 1f else 0.62f).setDuration(200).start()
        }
    }

    private lateinit var bgFront: ImageView
    private var bgUrl: String? = null
    private var bgIndex = 0
    private val bgTick = Runnable { nextBg(); restartBgTimer() }

    private fun restartBgTimer() {
        ui.removeCallbacks(bgTick)
        ui.postDelayed(bgTick, BG_EVERY_MS)
    }

    private fun bgImage() = ImageView(this).apply {
        scaleType = ImageView.ScaleType.CENTER_CROP
        alpha = 0f
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    /** capas de filmes e séries do perfil marcado (logo de canal não fica bonito de fundo) */
    private fun bgImages(): List<String> =
        feeds?.get(selectedId).orEmpty().filter { it.channel == null }.mapNotNull { it.wideImage }.distinct()

    private fun nextBg() {
        val imgs = bgImages()
        if (imgs.isEmpty()) { clearBg(); return }
        showBg(imgs[bgIndex % imgs.size])
        bgIndex++
    }

    private fun showBg(url: String) {
        if (url == bgUrl) return
        bgUrl = url
        val back = if (bgFront === bgA) bgB else bgA
        back.load(url) {
            crossfade(false)
            listener(onSuccess = { _, _ ->
                if (bgUrl == url && back !== bgFront) {
                    back.animate().alpha(BG_ALPHA).setDuration(900).start()
                    bgFront.animate().alpha(0f).setDuration(900).start()
                    bgFront = back
                }
            })
        }
    }

    private fun clearBg() {
        bgUrl = null
        bgA.animate().alpha(0f).setDuration(600).start()
        bgB.animate().alpha(0f).setDuration(600).start()
    }

    /** Celular: tocar numa linha marca aquele perfil (o fundo passa a mostrar o que ele gosta). */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN && ::bgA.isInitialized) {
            val loc = IntArray(2)
            for (i in 0 until grid.childCount) {
                val r = grid.getChildAt(i)
                r.getLocationOnScreen(loc)
                if (ev.rawX >= loc[0] && ev.rawX < loc[0] + r.width && ev.rawY >= loc[1] && ev.rawY < loc[1] + r.height) {
                    (r.tag as? String)?.removePrefix("row:")?.takeIf { it != "add" }?.let { select(it) }
                    break
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    /** Tocar num título: entra no perfil (com a senha, se tiver) e a tela inicial abre o título. */
    private fun open(p: Profile, item: ProfileFeed.Item) {
        if (managing) return
        choose(p) { Session.pendingOpen = PendingOpen(p.id, item) }
    }

    private fun avatar(color: Int, text: String, size: Int, icon: Int? = null): FrameLayout {
        val f = FrameLayout(this)
        val bg = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        f.background = bg
        if (icon != null) {
            f.addView(ImageView(this).apply {
                setImageResource(icon)
                setColorFilter(col(android.R.color.white))
            }, FrameLayout.LayoutParams(dp(36), dp(36), Gravity.CENTER))
        } else {
            f.addView(TextView(this).apply {
                this.text = text
                setTextColor(col(android.R.color.white))
                textSize = 30f
                setTypeface(typeface, Typeface.BOLD)
                gravity = Gravity.CENTER
            }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        }
        return f
    }

    private fun baseTile(tag: String, name: String, av: FrameLayout, badge: String?, onFocus: (() -> Unit)? = null, onClick: () -> Unit): View {
        val size = avatarSizePx()
        val t = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(6), dp(8), dp(6), dp(8))
            isFocusable = true
            isClickable = true
            this.tag = tag
            contentDescription = name
            setBackgroundResource(R.drawable.bg_item)
            setOnClickListener { onClick() }
            setOnFocusChangeListener { v, has ->
                v.animate().scaleX(if (has) 1.08f else 1f).scaleY(if (has) 1.08f else 1f).setDuration(120).start()
                if (has) onFocus?.invoke()
            }
            layoutParams = LinearLayout.LayoutParams(tileWidthPx(), ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { setMargins(0, dp(4), dp(4), dp(4)) }
        }
        t.addView(av, LinearLayout.LayoutParams(size, size))
        t.addView(TextView(this).apply {
            text = name
            setTextColor(col(android.R.color.white))
            textSize = if (wide) 16f else 14f
            gravity = Gravity.CENTER
            maxLines = 2
            ellipsize = android.text.TextUtils.TruncateAt.END
            setPadding(0, dp(6), 0, 0)
        })
        t.addView(TextView(this).apply {
            text = badge ?: ""
            // sem selo fica invisível (não some): todos os cartões com a mesma altura
            visibility = if (badge != null) View.VISIBLE else View.INVISIBLE
            setTextColor(col(R.color.accent))
            textSize = 11f
            setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
            maxLines = 2
        })
        return t
    }

    private fun tile(p: Profile): View {
        val av = avatar(p.color, p.initial, 0)
        // ícone de lápis por cima no modo "Gerenciar"
        av.post {
            val sz = av.width
            (av.getChildAt(0) as? TextView)?.textSize = sz / d * 0.42f
            if (managing) av.addView(ImageView(this).apply {
                setImageResource(R.drawable.ic_edit)
                setColorFilter(col(android.R.color.white))
                setBackgroundResource(R.drawable.bg_round_dark)
                setPadding(dp(5), dp(5), dp(5), dp(5))
            }, FrameLayout.LayoutParams(dp(26), dp(26), Gravity.BOTTOM or Gravity.END))
        }
        if (store.profileLocked(p.id)) av.addView(ImageView(this).apply {
            setImageResource(R.drawable.ic_lock)
            setColorFilter(col(android.R.color.white))
            setBackgroundResource(R.drawable.bg_round_dark)
            setPadding(dp(5), dp(5), dp(5), dp(5))
            contentDescription = getString(R.string.profile_locked_desc)
        }, FrameLayout.LayoutParams(dp(26), dp(26), Gravity.TOP or Gravity.END))
        val current = p.id == store.currentProfileId
        val badge = when {
            p.kids && current -> getString(R.string.profile_kids_badge) + " · " + getString(R.string.profile_current)
            p.kids -> getString(R.string.profile_kids_badge)
            current -> getString(R.string.profile_current)
            else -> null
        }
        return baseTile("p:${p.id}", p.name, av, badge, onFocus = { select(p.id) }) { if (managing) editGuarded(p) else choose(p) }
    }

    private fun addTile(): View = baseTile(
        "add", getString(R.string.profile_new_tile), avatar(col(R.color.surface_variant), "+", 0, R.drawable.ic_add), null,
    ) { withPin { edit(null) } }

    private fun toggleManage() {
        if (managing) { managing = false; render(); return }
        withPin { managing = true; render() }
    }

    /** [onEnter]: roda quando o perfil entra (antes de fechar a tela) — usado para abrir um título. */
    private fun choose(p: Profile, onEnter: (() -> Unit)? = null) {
        val cur = store.currentProfile
        // mesmo perfil: entra direto, a não ser na abertura do app com o perfil bloqueado
        if (p.id == cur.id && !(startup && store.profileLocked(p.id))) { onEnter?.invoke(); finish(); return }
        val enter = {
            // perfil com senha: sempre pede ao voltar para ele
            PinDialog.requireProfile(this, p) {
                Session.unlockedProfileId = if (store.profileLocked(p.id)) p.id else null
                if (p.id != cur.id) {
                    store.currentProfileId = p.id
                    // desbloqueio do PIN dos pais não passa de um perfil para outro
                    com.iptv.player4k.security.ParentalSession.lock()
                    setResult(RESULT_OK)
                }
                onEnter?.invoke()
                finish()
            }
        }
        // sair do perfil KIDS para um perfil comum exige o PIN dos pais
        if (cur.kids && !p.kids) PinDialog.require(this, R.string.profile_pin_leave_kids) { enter() } else enter()
    }

    /** Editar um perfil com senha: sem PIN dos pais (que já foi pedido em Gerenciar), pede a senha dele. */
    private fun editGuarded(p: Profile) {
        if (store.profileLocked(p.id) && !store.hasPin) PinDialog.requireProfile(this, p) { edit(p) } else edit(p)
    }

    private fun withPin(action: () -> Unit) {
        if (pinOk) { action(); return }
        PinDialog.require(this, R.string.profile_pin_manage) { pinOk = true; action() }
    }

    /** Criar (p == null) ou editar um perfil. */
    private fun edit(p: Profile?) {
        val v = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(8), dp(24), dp(8)) }
        // contador "7/20" mostra o limite (antes cortava calado) e o erro some ao digitar
        val til = TextInputLayout(this).apply { hint = getString(R.string.profile_name); isCounterEnabled = true; counterMaxLength = 20 }
        val et = TextInputEditText(til.context).apply {
            setText(p?.name.orEmpty())
            setSingleLine()
            filters = arrayOf(InputFilter.LengthFilter(20))
            addTextChangedListener(object : android.text.TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun afterTextChanged(s: android.text.Editable?) { if (!s.isNullOrBlank()) til.error = null }
            })
        }
        til.addView(et)
        v.addView(til)
        v.addView(TextView(this).apply {
            setText(R.string.profile_color)
            setTextColor(col(R.color.text_secondary))
            setPadding(0, dp(14), 0, dp(6))
        })
        var color = p?.color ?: Profile.COLORS[store.profiles().size % Profile.COLORS.size]
        val colors = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val dots = ArrayList<View>()
        fun paint() = dots.forEachIndexed { i, dot ->
            (dot.background as GradientDrawable).setStroke(if (Profile.COLORS[i] == color) dp(3) else 0, col(android.R.color.white))
        }
        Profile.COLORS.forEach { c ->
            val dot = View(this).apply {
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(c) }
                isFocusable = true
                isClickable = true
                setOnClickListener { color = c; paint() }
                setOnFocusChangeListener { x, has -> x.animate().scaleX(if (has) 1.25f else 1f).scaleY(if (has) 1.25f else 1f).setDuration(100).start() }
                layoutParams = LinearLayout.LayoutParams(dp(36), dp(36)).apply { marginEnd = dp(12) }
            }
            dots += dot
            colors.addView(dot)
        }
        paint()
        v.addView(colors)
        val kids = SwitchMaterial(this).apply {
            setText(R.string.profile_kids)
            isChecked = p?.kids == true
            // o perfil principal não pode virar KIDS (sempre há um perfil sem restrição)
            isEnabled = p?.id != Profile.MAIN_ID
            setPadding(0, dp(16), 0, 0)
        }
        v.addView(kids)
        v.addView(TextView(this).apply {
            text = getString(if (store.hasPin) R.string.profile_kids_info else R.string.profile_kids_info_nopin)
            setTextColor(col(R.color.text_secondary))
            textSize = 12f
        })

        // ---- Bloquear perfil com senha ----
        val wasLocked = p != null && store.profileLocked(p.id)
        var newPin: String? = null
        val lock = SwitchMaterial(this).apply {
            setText(R.string.profile_lock)
            isChecked = wasLocked
            setPadding(0, dp(16), 0, 0)
        }
        lock.setOnCheckedChangeListener { sw, on ->
            if (on && !wasLocked && newPin == null) {
                PinDialog.create(this, R.string.profile_lock_create, onCancel = { sw.isChecked = false }) { pin -> newPin = pin }
            }
        }
        v.addView(lock)
        v.addView(TextView(this).apply {
            setText(if (store.hasPin) R.string.profile_lock_info else R.string.profile_lock_info_nopin)
            setTextColor(col(R.color.text_secondary))
            textSize = 12f
        })

        // ---- Controle dos pais deste perfil ----
        val profileId = p?.id
        val playlistId = com.iptv.player4k.data.Session.playlist?.id.orEmpty()
        var age = if (profileId != null) store.maxAgeOf(profileId) else 18
        var adult = if (profileId != null) store.adultLockOf(profileId) else true
        var groups = if (profileId != null && playlistId.isNotEmpty()) store.lockedGroupsOf(profileId, playlistId) else emptySet()
        v.addView(TextView(this).apply {
            setText(R.string.profile_parental)
            setTextColor(col(R.color.accent))
            textSize = 13f
            letterSpacing = 0.08f
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(22), 0, dp(2))
        })
        v.addView(TextView(this).apply {
            setText(if (p?.id == Profile.MAIN_ID) R.string.profile_parental_main else R.string.profile_parental_info)
            setTextColor(col(R.color.text_secondary))
            textSize = 12f
        })
        fun ageLabel() = getString(R.string.par_max_age) + ": " +
            if (age >= 18) getString(R.string.par_no_limit) else getString(R.string.par_up_to, com.iptv.player4k.security.AgeRating.name(age))
        fun groupsLabel() = resources.getQuantityString(R.plurals.par_groups_sum, groups.size, groups.size)
        fun rowButton(text: String, onClick: (MaterialButton) -> Unit) =
            MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {
                this.text = text
                isAllCaps = false
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setOnClickListener { onClick(this) }
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    .apply { topMargin = dp(8) }
            }
        v.addView(rowButton(ageLabel()) { btn ->
            val levels = com.iptv.player4k.security.AgeRating.LEVELS
            val labels = levels.map { if (it >= 18) getString(R.string.par_no_limit) else getString(R.string.par_up_to, com.iptv.player4k.security.AgeRating.name(it)) }
            MaterialAlertDialogBuilder(this).setTitle(R.string.par_max_age)
                .setSingleChoiceItems(labels.toTypedArray(), levels.indexOf(age).coerceAtLeast(0)) { d, which ->
                    age = levels[which]; btn.text = ageLabel(); d.dismiss()
                }.showTracked()
        })
        val adultSw = SwitchMaterial(this).apply {
            setText(R.string.par_adult)
            isChecked = adult
            setOnCheckedChangeListener { _, on -> adult = on }
            setPadding(0, dp(10), 0, 0)
        }
        v.addView(adultSw)
        var unrated = if (profileId != null) store.unratedLockOf(profileId) else true
        v.addView(SwitchMaterial(this).apply {
            setText(R.string.par_unrated)
            isChecked = unrated
            setOnCheckedChangeListener { _, on -> unrated = on }
            setPadding(0, dp(10), 0, 0)
        })
        v.addView(rowButton(groupsLabel()) { btn ->
            val all = com.iptv.player4k.data.Session.allGroups
            if (playlistId.isEmpty() || all.isEmpty()) {
                Toast.makeText(this, R.string.profile_groups_need_list, Toast.LENGTH_LONG).show(); return@rowButton
            }
            val checked = BooleanArray(all.size) { all[it] in groups }
            MaterialAlertDialogBuilder(this).setTitle(R.string.par_groups)
                .setMultiChoiceItems(all.map { g -> if (com.iptv.player4k.security.AgeRating.isAdult(g)) "$g  (+18)" else g }.toTypedArray(), checked) { _, i, on -> checked[i] = on }
                .setPositiveButton(R.string.ok) { _, _ -> groups = all.filterIndexed { i, _ -> checked[i] }.toSet(); btn.text = groupsLabel() }
                .setNegativeButton(R.string.cancel, null)
                .showTracked()
        })
        // ---- Conteúdo liberado (perfis adicionados começam vazios; o Principal vê tudo) ----
        v.addView(TextView(this).apply {
            setText(R.string.access_section)
            setTextColor(col(R.color.accent))
            textSize = 13f
            letterSpacing = 0.08f
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(22), 0, dp(2))
        })
        when {
            p?.id == Profile.MAIN_ID -> v.addView(TextView(this).apply {
                setText(R.string.access_main_all)
                setTextColor(col(R.color.text_secondary))
                textSize = 12f
            })
            p == null -> v.addView(TextView(this).apply {
                setText(R.string.access_new_info)
                setTextColor(col(R.color.text_secondary))
                textSize = 12f
            })
            else -> {
                val btn = rowButton(accessLabel(p.id)) { startActivity(ProfileAccessActivity.intent(this, p.id)) }
                v.addView(btn)
                // ao voltar da tela de conteúdo, o botão mostra o que ficou liberado
                refreshAccess = { btn.text = accessLabel(p.id) }
            }
        }

        val scroll = ScrollView(this).apply { addView(v) }
        val b = MaterialAlertDialogBuilder(this)
            .setTitle(if (p == null) R.string.profile_add else R.string.profile_edit)
            .setView(scroll)
            .setPositiveButton(R.string.save, null)
            .setNegativeButton(R.string.cancel, null)
        if (p != null && p.id != Profile.MAIN_ID) b.setNeutralButton(R.string.profile_delete) { _, _ -> confirmDelete(p) }
        val dialog = b.create()
        dialog.setOnShowListener {
            dialog.getButton(android.content.DialogInterface.BUTTON_POSITIVE).setOnClickListener {
                val name = et.text?.toString()?.trim().orEmpty()
                if (name.isEmpty()) { til.error = getString(R.string.profile_name_required); return@setOnClickListener }
                if (store.profiles().any { it.name.equals(name, true) && it.id != p?.id }) {
                    til.error = getString(R.string.profile_name_taken); return@setOnClickListener
                }
                if (lock.isChecked && !wasLocked && newPin == null) return@setOnClickListener
                val id = p?.id ?: java.util.UUID.randomUUID().toString().take(8)
                store.saveProfile(Profile(id, name, color, kids.isChecked))
                store.setMaxAgeOf(id, age)
                store.setAdultLockOf(id, adult)
                store.setUnratedLockOf(id, unrated)
                if (playlistId.isNotEmpty()) store.setLockedGroupsOf(id, playlistId, groups)
                // quem acabou de criar a senha do perfil em uso não precisa digitá-la de novo agora
                if (lock.isChecked && newPin != null && id == store.currentProfileId) com.iptv.player4k.data.Session.unlockedProfileId = id
                when {
                    lock.isChecked && newPin != null -> store.setProfilePin(id, newPin)
                    !lock.isChecked && wasLocked -> store.setProfilePin(id, null)
                }
                if (id == store.currentProfileId) setResult(RESULT_OK)
                dialog.dismiss()
                render()
                // perfil novo nasce vazio: oferece escolher o conteúdo já
                if (p == null) {
                    MaterialAlertDialogBuilder(this)
                        .setMessage(getString(R.string.access_after_create, name))
                        .setPositiveButton(R.string.access_choose_now) { _, _ -> startActivity(ProfileAccessActivity.intent(this, id)) }
                        .setNegativeButton(R.string.access_later, null)
                        .showTracked()
                }
            }
            // teclado só ao criar perfil no celular; ao editar (ou na TV) ele abria sozinho no nome e
            // "comia" as setas do controle: o foco começa no interruptor KIDS, com o teclado fechado
            if (p == null && !TvSafeArea.isTv(this)) et.requestFocus() else kids.requestFocus()
        }
        // (antes de mostrar: depois que a janela recebe o foco o teclado já abriu)
        if (!(p == null && !TvSafeArea.isTv(this))) {
            dialog.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
        }
        dialog.show()
        com.iptv.player4k.ui.DialogTracker.track(dialog)
    }

    private fun confirmDelete(p: Profile) {
        MaterialAlertDialogBuilder(this)
            .setTitle(getString(R.string.profile_delete_title, p.name))
            .setMessage(R.string.profile_delete_msg)
            .setPositiveButton(R.string.profile_delete) { _, _ ->
                if (p.id == store.currentProfileId) setResult(RESULT_OK)
                store.deleteProfile(p.id)
                Toast.makeText(this, getString(R.string.profile_deleted, p.name), Toast.LENGTH_SHORT).show()
                render()
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    companion object {
        const val EXTRA_STARTUP = "startup"
        /** troca a imagem de fundo a cada 7 s */
        private const val BG_EVERY_MS = 7_000L
        private const val BG_ALPHA = 0.55f
    }
}
