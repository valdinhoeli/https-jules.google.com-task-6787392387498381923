package com.iptv.player4k.ui.settings

import com.iptv.player4k.ui.showTracked

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.iptv.player4k.BuildConfig
import com.iptv.player4k.R
import com.iptv.player4k.data.AutoRefresh
import com.iptv.player4k.data.Http
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.Session
import com.iptv.player4k.data.YouTube
import com.iptv.player4k.data.YouTubeCatalog
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import com.iptv.player4k.databinding.ActivitySettingsBinding
import com.iptv.player4k.databinding.ItemSettingBinding
import com.iptv.player4k.security.AgeRating
import com.iptv.player4k.security.ParentalSession
import com.iptv.player4k.ui.PinDialog
import com.iptv.player4k.ui.SecureScreen
import com.iptv.player4k.util.DeviceInfo

/** Configurações: reprodução, controle dos pais, segurança e rede. */
class SettingsActivity : AppCompatActivity() {
    /** Cor de recurso (Context.getColor só existe no Android 6+; o app roda desde o 5.0). */
    private fun col(id: Int): Int = androidx.core.content.ContextCompat.getColor(this, id)

    private lateinit var b: ActivitySettingsBinding
    private lateinit var store: PlaylistStore
    /** PIN já confirmado nesta tela (não pergunta de novo a cada ajuste). */
    private var pinOk = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(b.root)
        SecureScreen.apply(this)
        store = PlaylistStore(this)
        ViewCompat.setOnApplyWindowInsetsListener(b.root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.updatePadding(left = bars.left, top = bars.top, right = bars.right, bottom = bars.bottom)
            insets
        }
        // TV: área segura (48dp nas laterais, 27dp em cima/embaixo)
        com.iptv.player4k.ui.TvSafeArea.pad(b.toolbar, left = 48, top = 27, right = 48)
        com.iptv.player4k.ui.TvSafeArea.pad(b.container, left = 56, right = 56, bottom = 27)
        b.toolbar.setTitle(R.string.settings_title)
        b.toolbar.setNavigationIcon(R.drawable.ic_arrow_back)
        b.toolbar.setNavigationOnClickListener { finish() }
        build()
    }

    private fun build() {
        val c = b.container
        c.removeAllViews()

        // ---- listas IPTV: usar, editar, atualizar, excluir, adicionar ----
        header(R.string.sec_lists)
        val lists = store.playlists()
        val currentId = store.selected()?.id
        if (lists.isEmpty()) info(R.string.lists_none)
        lists.forEach { p ->
            val title = if (p.id == currentId) getString(R.string.list_in_use, p.name) else p.name
            row(R.drawable.ic_list, title, getString(R.string.list_row_sum, typeLabel(p.type))) { listActions(p, p.id == currentId) }
        }
        row(R.drawable.ic_add, getString(R.string.action_add), getString(R.string.list_add_sum)) {
            backToMain(ListAction.ADD, null)
        }

        // atalho em destaque: tela própria para escolher os canais do YouTube
        val ytCount = store.youtubeChannels().size
        row(R.drawable.ic_tv, getString(R.string.ytc_open), getString(R.string.ytc_open_sum, ytCount, YouTubeCatalog.ITEMS.size)) {
            withPin { openYoutubeChannels() }
        }

        header(R.string.sec_home)
        switch(R.drawable.ic_sports, R.string.set_home_sports, R.string.set_home_sports_sum, store.homeShowSports) { store.homeShowSports = it }
        switch(R.drawable.ic_movie, R.string.set_home_recent, R.string.set_home_recent_sum, store.homeShowRecent) { store.homeShowRecent = it }

        header(R.string.sec_list_refresh)
        val days = store.listRefreshDays
        row(R.drawable.ic_refresh, getString(R.string.set_list_refresh), refreshSummary(days)) {
            val opts = AutoRefresh.OPTIONS
            choose(R.string.set_list_refresh, opts.map { refreshLabel(it) }.toTypedArray(), opts.indexOf(days)) {
                store.listRefreshDays = opts[it]
            }
        }
        info(R.string.set_list_refresh_info)

        header(R.string.sec_guide)
        switch(R.drawable.ic_guide, R.string.set_auto_epg, R.string.set_auto_epg_sum, store.autoEpg) { store.autoEpg = it }

        header(R.string.rec_channel)
        row(R.drawable.ic_record, getString(R.string.rec_screen), getString(R.string.rec_screen_sum)) {
            startActivity(Intent(this, com.iptv.player4k.ui.recordings.RecordingsActivity::class.java))
        }

        header(R.string.sec_playback)
        switch(R.drawable.ic_play, R.string.set_start_last, R.string.set_start_last_sum, store.startLastChannel) { store.startLastChannel = it }
        switch(R.drawable.ic_hq, R.string.set_best_version, R.string.set_best_version_sum, store.autoBestVersion) { store.autoBestVersion = it }
        switch(R.drawable.ic_hq, R.string.set_force_max, R.string.set_force_max_sum, store.forceMaxQuality) { store.forceMaxQuality = it }
        val bufNames = resources.getStringArray(R.array.buffer_levels)
        row(R.drawable.ic_refresh, getString(R.string.set_buffer), bufNames[store.bufferLevel.coerceIn(0, bufNames.lastIndex)]) {
            choose(R.string.set_buffer, bufNames, store.bufferLevel.coerceIn(0, bufNames.lastIndex)) { store.bufferLevel = it }
        }
        val decNames = resources.getStringArray(R.array.decoder_modes)
        row(R.drawable.ic_hq, getString(R.string.dec_title), decNames[store.decoderMode.coerceIn(0, decNames.lastIndex)]) {
            choose(R.string.dec_title, decNames, store.decoderMode.coerceIn(0, decNames.lastIndex)) { store.decoderMode = it }
        }
        switch(R.drawable.ic_tv, R.string.set_match_fps, R.string.set_match_fps_sum, store.matchFrameRate) { store.matchFrameRate = it }
        switch(R.drawable.ic_tv, R.string.set_match_display, R.string.set_match_display_sum, store.matchDisplayMode) { store.matchDisplayMode = it }
        switch(R.drawable.ic_pip, R.string.set_pip, R.string.set_pip_sum, store.pipEnabled) { store.pipEnabled = it }

        // ---- canais do YouTube (ao vivo, player oficial do YouTube) ----
        header(R.string.sec_youtube)
        info(R.string.yt_info)
        val yt = store.youtubeChannels()
        // a lista de canais fica na tela própria (aqui só o total, para os Ajustes não ficarem enormes)
        row(R.drawable.ic_tv, getString(R.string.yt_mine_row), resources.getQuantityString(R.plurals.yt_mine_row_sum, yt.size, yt.size)) {
            withPin { openYoutubeChannels(mine = true) }
        }
        row(R.drawable.ic_add, getString(R.string.yt_add), getString(R.string.yt_add_sum)) { withPin { openYoutubeChannels() } }
        row(R.drawable.ic_add, getString(R.string.ytc_link_row), getString(R.string.ytc_link_row_sum)) { withPin { addYoutube() } }
        if (YouTube.SUGGESTED.any { s -> yt.none { it.url == s.url } }) {
            row(R.drawable.ic_refresh, getString(R.string.yt_restore), getString(R.string.yt_restore_sum)) {
                withPin {
                    val now = store.youtubeChannels()
                    store.setYoutubeChannels(now + YouTube.SUGGESTED.filter { s -> now.none { it.url == s.url } })
                    build()
                }
            }
        }

        // ---- imagem, áudio e legendas (valem para canais, filmes e séries) ----
        header(R.string.sec_av)
        val levels = resources.getStringArray(R.array.enhance_levels)
        val enhanceNow = levels[store.enhanceLevel.coerceIn(0, 3)] +
            if (store.enhanceBroken && store.enhanceLevel > 0) " " + getString(R.string.enhance_off_device) else ""
        row(R.drawable.ic_hq, getString(R.string.set_enhance), getString(R.string.set_enhance_sum, enhanceNow)) {
            choose(R.string.set_enhance, levels, store.enhanceLevel.coerceIn(0, 3)) { store.enhanceLevel = it; store.enhanceBroken = false }
        }
        val audioKeys = arrayOf("pt", "orig", "en", "es")
        val audioNames = arrayOf(getString(R.string.audio_pref_pt), getString(R.string.audio_pref_orig),
            com.iptv.player4k.util.TrackNames.languageName("en") ?: "en", com.iptv.player4k.util.TrackNames.languageName("es") ?: "es")
        val audioNow = audioKeys.indexOf(store.audioPref).let { if (it >= 0) audioNames[it] else com.iptv.player4k.util.TrackNames.languageName(store.audioPref) ?: store.audioPref }
        row(R.drawable.ic_audio, getString(R.string.set_audio_pref), getString(R.string.set_audio_pref_sum, audioNow)) {
            choose(R.string.set_audio_pref, audioNames, audioKeys.indexOf(store.audioPref)) { store.audioPref = audioKeys[it] }
        }
        switch(R.drawable.ic_subtitles, R.string.set_sub_auto, R.string.set_sub_auto_sum, store.subtitleAuto) { store.subtitleAuto = it }
        val sizes = resources.getStringArray(R.array.sub_sizes)
        val bgs = resources.getStringArray(R.array.sub_bgs)
        row(R.drawable.ic_subtitles, getString(R.string.set_sub_style),
            getString(R.string.set_sub_style_sum, sizes[store.subtitleSize.coerceIn(0, 3)], bgs[store.subtitleBg.coerceIn(0, 2)])) {
            choose(R.string.sub_style_title, arrayOf(getString(R.string.sub_size_item, sizes[store.subtitleSize.coerceIn(0, 3)]),
                getString(R.string.sub_bg_item, bgs[store.subtitleBg.coerceIn(0, 2)])), -1) { which ->
                if (which == 0) choose(R.string.sub_style_title, sizes, store.subtitleSize) { store.subtitleSize = it }
                else choose(R.string.sub_style_title, bgs, store.subtitleBg) { store.subtitleBg = it }
            }
        }

        header(R.string.sec_parental)
        // com perfis, estas regras são do perfil em uso (cada perfil tem as suas)
        if (store.profiles().size > 1) info(getString(R.string.par_profile_rules, store.currentProfile.name))
        if (!store.hasPin) {
            row(R.drawable.ic_lock, getString(R.string.par_create_pin), getString(R.string.par_create_pin_sum)) {
                PinDialog.create(this) { pin ->
                    store.setPin(pin)
                    pinOk = true
                    ParentalSession.lock()
                    Toast.makeText(this, R.string.par_pin_saved, Toast.LENGTH_SHORT).show()
                    build()
                }
            }
        } else {
            row(R.drawable.ic_lock, getString(R.string.par_change_pin), getString(R.string.par_change_pin_sum)) {
                // trocar o PIN pede sempre o PIN atual (ou o de recuperação), mesmo já desbloqueado nesta tela
                PinDialog.requireForRemoval(this) { PinDialog.create(this) { pin -> store.setPin(pin); pinOk = true; toast(R.string.par_pin_saved) } }
            }
            row(R.drawable.ic_child, getString(R.string.par_max_age), maxAgeLabel()) { withPin { chooseMaxAge() } }
            switch(R.drawable.ic_shield, R.string.par_adult, R.string.par_adult_sum, store.autoLockAdult, needsPin = true) { store.autoLockAdult = it }
            switch(R.drawable.ic_lock, R.string.par_unrated, R.string.par_unrated_sum, store.unratedLock, needsPin = true) { store.unratedLock = it }
            val pid = Session.playlist?.id.orEmpty()
            val locked = store.lockedGroups(pid).size
            row(R.drawable.ic_list, getString(R.string.par_groups), resources.getQuantityString(R.plurals.par_groups_sum, locked, locked)) {
                withPin { chooseGroups() }
            }
            switch(R.drawable.ic_lock, R.string.par_protect_lists, R.string.par_protect_lists_sum, store.protectLists, needsPin = true) { store.protectLists = it }
            row(R.drawable.ic_lock_open, getString(R.string.par_remove_pin), getString(R.string.par_remove_pin_sum)) {
                // remover pede SEMPRE o PIN atual ou o PIN de recuperação
                PinDialog.requireForRemoval(this) {
                    store.setPin(null)
                    pinOk = false
                    ParentalSession.lock()
                    toast(R.string.par_pin_removed)
                    build()
                }
            }
        }

        header(R.string.sec_network)
        row(R.drawable.ic_hq, getString(R.string.speed_title), getString(R.string.speed_sum)) { SpeedTestDialog.show(this) }

        header(R.string.sec_history)
        row(R.drawable.ic_star_border, getString(R.string.clear_favorites), getString(R.string.clear_favorites_sum)) {
            confirmClear(R.string.clear_favorites, R.string.clear_favorites_msg) { store.clearFavorites() }
        }
        row(R.drawable.ic_refresh, getString(R.string.clear_recents), getString(R.string.clear_recents_sum)) {
            confirmClear(R.string.clear_recents, R.string.clear_recents_msg) { store.clearRecents() }
        }
        row(R.drawable.ic_play, getString(R.string.clear_progress), getString(R.string.clear_progress_sum)) {
            confirmClear(R.string.clear_progress, R.string.clear_progress_msg) { store.clearProgress() }
        }

        header(R.string.sec_security)
        row(R.drawable.ic_dns, getString(R.string.sec_dns), Http.providers[store.dnsMode.coerceIn(0, Http.providers.lastIndex)].name) {
            chooseDns()
        }
        info(R.string.sec_dns_info)
        switch(R.drawable.ic_screenshot_off, R.string.sec_screenshot, R.string.sec_screenshot_sum, store.secureScreen, needsPin = true) {
            store.secureScreen = it
            SecureScreen.apply(this)
        }
        row(R.drawable.ic_shield, getString(R.string.sec_encryption), getString(R.string.sec_encryption_sum), clickable = false) {}

        header(R.string.sec_device)
        row(R.drawable.ic_tv, getString(R.string.action_device), getString(R.string.device_sum)) {
            MaterialAlertDialogBuilder(this).setTitle(R.string.device_title)
                .setMessage(DeviceInfo.describe(this)).setPositiveButton(R.string.ok, null).showTracked()
        }
        header(R.string.sec_about)
        row(R.drawable.ic_info, getString(R.string.app_name), getString(R.string.version_fmt, BuildConfig.VERSION_NAME)) {
            MaterialAlertDialogBuilder(this).setTitle(R.string.app_name)
                .setMessage(getString(R.string.about_text, BuildConfig.VERSION_NAME))
                .setPositiveButton(R.string.ok, null).showTracked()
        }
        row(R.drawable.ic_play, getString(R.string.about_player), getString(R.string.about_player_sum), clickable = false) {}
        row(R.drawable.ic_movie, getString(R.string.about_no_sale), getString(R.string.about_no_sale_sum), clickable = false) {}
        row(R.drawable.ic_shield, getString(R.string.about_no_perm), getString(R.string.about_no_perm_sum), clickable = false) {}
        row(R.drawable.ic_send, getString(R.string.about_contact), getString(R.string.about_contact_phone)) { contact() }
    }

    private fun input(hint: Int, text: String = ""): android.widget.EditText =
        android.widget.EditText(this).apply {
            setHint(hint)
            setText(text)
            setSingleLine()
            setSelection(text.length)
        }

    private fun inputBox(vararg fields: View): View {
        val d = resources.displayMetrics.density
        return android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding((22 * d).toInt(), (8 * d).toInt(), (22 * d).toInt(), 0)
            fields.forEach { addView(it) }
        }
    }

    /** Adiciona pelo link do canal (@nome, /channel/UC…) ou de uma transmissão; o nome é opcional. */
    /** Escolher do catálogo por categoria (ou colar um link). */
    private fun openYoutubeChannels(mine: Boolean = false) {
        startActivity(Intent(this, com.iptv.player4k.ui.youtube.YoutubeChannelsActivity::class.java)
            .putExtra(com.iptv.player4k.ui.youtube.YoutubeChannelsActivity.EXTRA_MINE, mine))
    }

    /** Volta da tela de canais do YouTube (ou de outra tela): mostra o que mudou. */
    override fun onRestart() {
        super.onRestart()
        build()
    }

    private fun addYoutube() {
        val link = input(R.string.yt_link_hint)
        val name = input(R.string.yt_name_hint)
        MaterialAlertDialogBuilder(this).setTitle(R.string.yt_add)
            .setView(inputBox(link, name))
            .setPositiveButton(R.string.yt_add_btn) { _, _ ->
                val raw = link.text.toString()
                if (YouTube.parse(raw) == null) { toast(R.string.yt_bad_link); return@setPositiveButton }
                val wait = MaterialAlertDialogBuilder(this).setMessage(R.string.yt_resolving).setCancelable(false).showTracked()
                lifecycleScope.launch {
                    val e = withContext(Dispatchers.IO) { YouTube.resolve(raw, name.text.toString()) }
                    wait.dismiss()
                    if (isFinishing) return@launch
                    if (e == null) { toast(R.string.yt_not_found); return@launch }
                    val now = store.youtubeChannels()
                    if (now.any { it.url == e.url }) { toast(R.string.yt_exists); return@launch }
                    // do catálogo: já tem categoria; senão, pergunta
                    if (YouTubeCatalog.item(e.url) != null) saveYoutube(e) else askCategory(e)
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun askCategory(e: YouTube.Entry) {
        val cats = YouTubeCatalog.Category.entries
        val labels = cats.map { it.label } + getString(R.string.yt_other)
        MaterialAlertDialogBuilder(this).setTitle(getString(R.string.yt_pick_cat, e.name))
            .setItems(labels.toTypedArray()) { _, which ->
                saveYoutube(YouTube.Entry(e.name, e.url, e.logo, cats.getOrNull(which)?.key))
            }
            .setCancelable(false)
            .showTracked()
    }

    private fun saveYoutube(e: YouTube.Entry) {
        store.setYoutubeChannels(store.youtubeChannels().filter { it.url != e.url } + e)
        Toast.makeText(this, getString(R.string.yt_added, e.name, YouTube.groupOf(e)), Toast.LENGTH_SHORT).show()
        build()
    }

    /** Telegram pelo número; sem Telegram/navegador (comum em TV) o número continua na tela. */
    private fun contact() {
        MaterialAlertDialogBuilder(this).setTitle(R.string.about_contact)
            .setMessage(R.string.about_contact_dialog)
            .setNegativeButton(R.string.ok, null)
            .setPositiveButton(R.string.about_open_telegram) { _, _ ->
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(TELEGRAM_URL))) }
                    .onFailure { Toast.makeText(this, R.string.about_no_telegram, Toast.LENGTH_LONG).show() }
            }
            .showTracked()
    }

    /** Confirma antes de apagar (só do perfil em uso; as listas não são afetadas). */
    private fun confirmClear(title: Int, msg: Int, action: () -> Unit) {
        MaterialAlertDialogBuilder(this)
            .setTitle(title)
            .setMessage(getString(msg, store.currentProfile.name))
            .setPositiveButton(R.string.clear_confirm) { _, _ -> action(); toast(R.string.clear_done) }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun typeLabel(t: com.iptv.player4k.data.PlaylistType): String = getString(
        when (t) {
            com.iptv.player4k.data.PlaylistType.XTREAM -> R.string.type_xtream
            com.iptv.player4k.data.PlaylistType.FILE -> R.string.type_file
            else -> R.string.type_url
        }
    )

    /** O que fazer com a lista: a tela principal executa (lá ficam o formulário e o PIN das listas). */
    private fun listActions(p: com.iptv.player4k.data.Playlist, inUse: Boolean) {
        val actions = buildList {
            if (!inUse) add(ListAction.USE to R.string.list_use)
            add(ListAction.EDIT to R.string.list_edit)
            if (inUse && p.type != com.iptv.player4k.data.PlaylistType.FILE) add(ListAction.REFRESH to R.string.list_refresh_now)
            add(ListAction.DELETE to R.string.list_delete)
        }
        MaterialAlertDialogBuilder(this).setTitle(p.name)
            .setItems(actions.map { getString(it.second) }.toTypedArray()) { d, which ->
                d.dismiss()
                backToMain(actions[which].first, p.id)
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun backToMain(action: String, listId: String?) {
        setResult(RESULT_OK, android.content.Intent().putExtra(EXTRA_LIST_ACTION, action).putExtra(EXTRA_LIST_ID, listId))
        finish()
    }

    /** Ações de lista pedidas em Ajustes e feitas pela tela principal. */
    object ListAction {
        const val USE = "use"
        const val EDIT = "edit"
        const val REFRESH = "refresh"
        const val DELETE = "delete"
        const val ADD = "add"
    }

    private fun withPin(action: () -> Unit) {
        if (pinOk) { action(); return }
        PinDialog.require(this) { pinOk = true; action() }
    }

    private fun toast(res: Int) = Toast.makeText(this, res, Toast.LENGTH_SHORT).show()

    private fun maxAgeLabel(): String =
        if (store.maxAge >= 18) getString(R.string.par_no_limit) else getString(R.string.par_up_to, AgeRating.name(store.maxAge))

    private fun chooseMaxAge() {
        val levels = AgeRating.LEVELS
        val labels = levels.map { if (it >= 18) getString(R.string.par_no_limit) else getString(R.string.par_up_to, AgeRating.name(it)) }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.par_max_age)
            .setSingleChoiceItems(labels.toTypedArray(), levels.indexOf(store.maxAge).coerceAtLeast(0)) { d, which ->
                store.maxAge = levels[which]
                d.dismiss()
                build()
            }
            .showTracked()
    }

    private fun chooseGroups() {
        val pid = Session.playlist?.id ?: return
        val groups = Session.allGroups
        if (groups.isEmpty()) { toast(R.string.no_options); return }
        val locked = store.lockedGroups(pid).toMutableSet()
        val checked = BooleanArray(groups.size) { groups[it] in locked }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.par_groups)
            .setMultiChoiceItems(groups.map { g -> if (AgeRating.isAdult(g)) "$g  (+18)" else g }.toTypedArray(), checked) { _, i, on ->
                checked[i] = on
            }
            .setPositiveButton(R.string.save) { _, _ ->
                store.setLockedGroups(pid, groups.filterIndexed { i, _ -> checked[i] }.toSet())
                build()
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun chooseDns() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.sec_dns)
            .setSingleChoiceItems(Http.providers.map { it.name }.toTypedArray(), store.dnsMode) { d, which ->
                store.dnsMode = which
                Http.apply(which)
                d.dismiss()
                toast(R.string.sec_dns_applied)
                build()
            }
            .showTracked()
    }

    // ---------- construtores de linha ----------

    private fun header(res: Int) {
        val tv = TextView(this).apply {
            setText(res)
            setTextColor(col(R.color.accent))
            textSize = 13f
            letterSpacing = 0.08f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            val d = resources.displayMetrics.density
            setPadding((4 * d).toInt(), (22 * d).toInt(), 0, (6 * d).toInt())
        }
        b.container.addView(tv)
    }

    private fun info(res: Int) = info(getString(res))

    private fun info(text: String) {
        val tv = TextView(this).apply {
            this.text = text
            setTextColor(col(R.color.text_secondary))
            textSize = 12f
            val d = resources.displayMetrics.density
            setPadding((16 * d).toInt(), (2 * d).toInt(), (16 * d).toInt(), (6 * d).toInt())
        }
        b.container.addView(tv)
    }

    /** Controle remoto: ◀/▶ não pulam para outra linha; nome do item para leitores de tela. */
    private fun tvRow(v: View, title: String) {
        v.id = View.generateViewId()
        v.nextFocusLeftId = v.id
        v.nextFocusRightId = v.id
        v.contentDescription = title
    }

    private fun refreshLabel(days: Int): String = when (days) {
        AutoRefresh.MANUAL -> getString(R.string.refresh_manual)
        AutoRefresh.ON_OPEN -> getString(R.string.refresh_on_open)
        else -> resources.getQuantityString(R.plurals.refresh_every, days, days)
    }

    /** "A cada 3 dias · Baixada em 05/12 às 14:20 · próxima: 08/12" (da lista em uso). */
    private fun refreshSummary(days: Int): String {
        val p = store.selected() ?: return refreshLabel(days)
        if (p.type == com.iptv.player4k.data.PlaylistType.FILE) return getString(R.string.refresh_file)
        val fmt = java.text.SimpleDateFormat("dd/MM 'às' HH:mm", java.util.Locale("pt", "BR"))
        val parts = mutableListOf(refreshLabel(days))
        if (p.updatedAt <= 0L) parts += getString(R.string.refresh_never)
        else {
            parts += getString(R.string.refresh_last, fmt.format(java.util.Date(p.updatedAt)))
            val next = AutoRefresh.nextAt(p.updatedAt, days)
            if (next != null && days != AutoRefresh.ON_OPEN) {
                parts += getString(R.string.refresh_next, java.text.SimpleDateFormat("dd/MM", java.util.Locale("pt", "BR")).format(java.util.Date(next)))
            }
        }
        return parts.joinToString(" · ")
    }

    /** Escolha única; ao escolher, salva e redesenha a tela (o resumo mostra o valor novo). */
    private fun choose(title: Int, items: Array<String>, current: Int, onPick: (Int) -> Unit) {
        MaterialAlertDialogBuilder(this).setTitle(title)
            .setSingleChoiceItems(items, current) { d, which -> d.dismiss(); onPick(which); build() }
            .showTracked()
    }

    private fun row(icon: Int, title: String, summary: String, clickable: Boolean = true, onClick: () -> Unit) {
        val r = ItemSettingBinding.inflate(layoutInflater, b.container, false)
        r.ivIcon.setImageResource(icon)
        r.tvTitle.text = title
        r.tvSummary.text = summary
        r.tvSummary.isVisible = summary.isNotEmpty()
        if (clickable) r.root.setOnClickListener { onClick() } else { r.root.isClickable = false; r.root.isFocusable = false }
        tvRow(r.root, title)
        b.container.addView(r.root)
    }

    private fun switch(
        icon: Int, title: Int, summary: Int, value: Boolean, needsPin: Boolean = false, onChange: (Boolean) -> Unit,
    ) {
        val r = ItemSettingBinding.inflate(layoutInflater, b.container, false)
        r.ivIcon.setImageResource(icon)
        r.tvTitle.setText(title)
        r.tvSummary.setText(summary)
        r.sw.visibility = View.VISIBLE
        r.sw.isChecked = value
        r.root.setOnClickListener {
            val apply = {
                r.sw.isChecked = !r.sw.isChecked
                onChange(r.sw.isChecked)
            }
            if (needsPin) withPin(apply) else apply()
        }
        tvRow(r.root, getString(title))
        b.container.addView(r.root)
    }

    companion object {
        private const val TELEGRAM_URL = "https://t.me/+5581997631866"
        const val EXTRA_LIST_ACTION = "list_action"
        const val EXTRA_LIST_ID = "list_id"
    }
}
