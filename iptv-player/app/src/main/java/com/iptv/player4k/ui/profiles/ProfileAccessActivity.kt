package com.iptv.player4k.ui.profiles

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import androidx.core.widget.doAfterTextChanged
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.checkbox.MaterialCheckBox
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.iptv.player4k.R
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.Kids
import com.iptv.player4k.data.Library
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.ProfileAccess
import com.iptv.player4k.data.Session
import com.iptv.player4k.databinding.ActivityProfileAccessBinding
import com.iptv.player4k.databinding.ItemAccessRowBinding
import com.iptv.player4k.ui.FocusLinearLayoutManager
import com.iptv.player4k.ui.TvSafeArea
import com.iptv.player4k.ui.showTracked
import com.iptv.player4k.util.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * "O que este perfil pode assistir": o responsável marca pastas inteiras (grupo de canais,
 * categoria de filmes/séries) ou itens soltos. Funciona no toque e no controle remoto:
 * OK marca/desmarca, ▶ na pasta chega ao botão de abrir/fechar.
 */
class ProfileAccessActivity : AppCompatActivity() {

    private lateinit var b: ActivityProfileAccessBinding
    private lateinit var store: PlaylistStore
    private lateinit var profileId: String
    private lateinit var playlistId: String

    /** uma pasta e seus itens (id estável + nome) */
    private class Folder(val name: String, val items: List<Item>)
    private class Item(val id: String, val name: String, val folder: String)

    /** estado de marcação de uma aba */
    private class Tab(val folders: List<Folder>) {
        val folderSel = LinkedHashSet<String>()
        val itemSel = LinkedHashSet<String>()
        val expanded = HashSet<String>()
        val byName = folders.associateBy { it.name }
    }

    private var tabs: List<Tab> = emptyList()
    /** lista e catálogo completos usados nesta tela (para a sugestão de infantis) */
    private var loadedLive: List<Channel> = emptyList()
    private var loadedLib: Library = Library.EMPTY
    private var current = 0
    private var query = ""
    private var original: String = ""
    private val adapter = RowAdapter()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityProfileAccessBinding.inflate(layoutInflater)
        setContentView(b.root)
        ViewCompat.setOnApplyWindowInsetsListener(b.root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.updatePadding(left = bars.left + dp(16), top = bars.top + dp(12), right = bars.right + dp(16), bottom = bars.bottom)
            insets
        }
        TvSafeArea.pad(b.root, left = 40, top = 15, right = 40, bottom = 15)
        store = PlaylistStore(this)
        profileId = intent.getStringExtra(EXTRA_PROFILE).orEmpty()
        val profile = store.profiles().firstOrNull { it.id == profileId }
        val playlist = Session.playlist ?: store.selected()
        if (profile == null || profileId.isEmpty() || playlist == null) { finish(); return }
        playlistId = playlist.id
        b.tvAccessTitle.text = getString(R.string.access_title, profile.name)
        b.btnAccessKids.isVisible = true

        b.rvAccess.layoutManager = FocusLinearLayoutManager(this)
        b.rvAccess.adapter = adapter
        b.rvAccess.itemAnimator = null

        b.accessTabs.addOnButtonCheckedListener { _, id, checked ->
            if (!checked) return@addOnButtonCheckedListener
            current = when (id) { R.id.tabMovies -> 1; R.id.tabSeries -> 2; else -> 0 }
            render()
        }
        b.etAccessSearch.doAfterTextChanged { query = Text.normalize(it?.toString().orEmpty().trim()); render() }
        b.btnAccessKids.setOnClickListener { suggestKids() }
        b.btnAccessClear.setOnClickListener {
            MaterialAlertDialogBuilder(this).setMessage(R.string.access_clear_ask)
                .setPositiveButton(R.string.access_clear) { _, _ ->
                    tabs.forEach { it.folderSel.clear(); it.itemSel.clear() }; render()
                }
                .setNegativeButton(R.string.cancel, null).showTracked()
        }
        b.btnAccessCancel.setOnClickListener { leave() }
        b.btnAccessSave.setOnClickListener { save() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = leave()
        })

        load(playlist)
    }

    // ---------------- dados ----------------

    private fun load(playlist: com.iptv.player4k.data.Playlist) {
        b.pbAccess.isVisible = true
        b.tvAccessEmpty.isVisible = false
        b.tvAccessEmpty.setText(R.string.access_loading)
        val saved = store.accessOf(profileId, playlistId)
        lifecycleScope.launch {
            // a lista já carregada na tela inicial; se o app acabou de abrir, lê do que está salvo no aparelho
            val (live, lib) = withContext(Dispatchers.IO) {
                var live = Session.allLive.takeIf { Session.playlist?.id == playlistId }.orEmpty()
                var lib = Session.rawLibrary.takeIf { Session.playlist?.id == playlistId } ?: Library.EMPTY
                if (live.isEmpty() || lib.isEmpty) runCatching {
                    val repo = com.iptv.player4k.data.PlaylistRepository(this@ProfileAccessActivity)
                    val res = repo.loadCached(playlist)
                    if (res != null) {
                        if (live.isEmpty()) live = res.channels.filter { it.kind == ContentKind.LIVE }
                        if (lib.isEmpty) {
                            val creds = com.iptv.player4k.data.XtreamCreds.fromPlaylist(playlist)
                                ?: com.iptv.player4k.data.XtreamCreds.fromChannels(res.channels)
                            lib = com.iptv.player4k.data.LibraryRepository(this@ProfileAccessActivity)
                                .load(playlist, res.channels, false, creds, repo.fingerprint(playlist), offline = true) ?: Library.EMPTY
                        }
                    }
                }
                live to lib
            }
            val built = withContext(Dispatchers.Default) { build(live, lib) }
            tabs = built
            loadedLive = live
            loadedLib = lib
            // marcações salvas (o que não existe mais na lista é simplesmente ignorado ao salvar de novo)
            built[0].folderSel += saved.liveGroups; built[0].itemSel += saved.liveChannels
            built[1].folderSel += saved.movieCategories; built[1].itemSel += saved.movies
            built[2].folderSel += saved.seriesCategories; built[2].itemSel += saved.series
            original = snapshot().toJson()
            b.pbAccess.isVisible = false
            if (live.isEmpty() && lib.isEmpty) {
                b.tvAccessEmpty.setText(R.string.access_no_list)
                b.tvAccessEmpty.isVisible = true
            }
            render()
            b.tabLive.requestFocus()
        }
    }

    private fun build(live: List<Channel>, lib: Library): List<Tab> {
        fun <T> foldersOf(list: List<T>, folder: (T) -> String, id: (T) -> String, name: (T) -> String): List<Folder> {
            val map = LinkedHashMap<String, MutableList<Item>>()
            list.forEach { t -> map.getOrPut(folder(t)) { ArrayList() } += Item(id(t), name(t), folder(t)) }
            return map.map { (k, v) -> Folder(k, v) }
        }
        return listOf(
            Tab(foldersOf(live, { it.group }, { it.url }, { it.name })),
            Tab(foldersOf(lib.movies, { it.category }, { it.id }, { it.name })),
            Tab(foldersOf(lib.series, { it.category }, { it.id }, { it.name })),
        )
    }

    private fun snapshot(): ProfileAccess {
        if (tabs.size < 3) return ProfileAccess.EMPTY
        return ProfileAccess(
            tabs[0].folderSel.toSet(), tabs[0].itemSel.toSet(),
            tabs[1].folderSel.toSet(), tabs[1].itemSel.toSet(),
            tabs[2].folderSel.toSet(), tabs[2].itemSel.toSet(),
        )
    }

    // ---------------- marcação ----------------

    private enum class State { NONE, PARTIAL, FULL }

    private fun folderState(t: Tab, f: Folder): State = when {
        f.name in t.folderSel -> State.FULL
        f.items.any { it.id in t.itemSel } -> State.PARTIAL
        else -> State.NONE
    }

    private fun itemChecked(t: Tab, i: Item) = i.folder in t.folderSel || i.id in t.itemSel

    private fun toggleFolder(t: Tab, f: Folder) {
        if (f.name in t.folderSel) {
            t.folderSel -= f.name
            f.items.forEach { t.itemSel -= it.id }
        } else {
            // pasta inteira: os itens soltos dela ficam redundantes
            t.folderSel += f.name
            f.items.forEach { t.itemSel -= it.id }
        }
    }

    private fun toggleItem(t: Tab, i: Item) {
        if (i.folder in t.folderSel) {
            // tirar um item de uma pasta inteira: a pasta vira "itens soltos" sem esse
            t.folderSel -= i.folder
            t.byName[i.folder]?.items?.forEach { if (it.id != i.id) t.itemSel += it.id }
        } else if (!t.itemSel.remove(i.id)) {
            t.itemSel += i.id
        }
    }

    private fun suggestKids() {
        if (tabs.size < 3) return
        // detecção automática só como SUGESTÃO: o responsável revisa e salva
        val k = Kids.extract(loadedLive, loadedLib)
        val chs = k.channels.map { it.url }
        tabs[0].itemSel += chs
        tabs[1].itemSel += k.movies.map { it.id }
        tabs[2].itemSel += k.series.map { it.id }
        if (chs.isEmpty() && k.movies.isEmpty() && k.series.isEmpty()) {
            Toast.makeText(this, R.string.access_kids_none, Toast.LENGTH_LONG).show()
        } else {
            Toast.makeText(this, getString(R.string.access_kids_added, chs.size, k.movies.size, k.series.size), Toast.LENGTH_LONG).show()
        }
        render()
    }

    // ---------------- lista ----------------

    /** linha: pasta (item == null) ou item */
    private class Row(val folder: Folder, val item: Item?)

    private fun render() {
        val t = tabs.getOrNull(current) ?: run { adapter.submit(emptyList()); return }
        val rows = ArrayList<Row>()
        if (query.isNotEmpty()) {
            // busca: itens (e pastas) que combinam, de todas as pastas da aba
            t.folders.forEach { f ->
                if (Text.normalize(f.name).contains(query)) rows += Row(f, null)
                f.items.forEach { if (Text.normalize(it.name).contains(query)) rows += Row(f, it) }
            }
        } else {
            t.folders.forEach { f ->
                rows += Row(f, null)
                if (f.name in t.expanded) f.items.forEach { rows += Row(f, it) }
            }
        }
        adapter.submit(rows)
        val empty = rows.isEmpty() && !b.pbAccess.isVisible
        b.tvAccessEmpty.isVisible = empty
        if (empty && tabs.isNotEmpty()) b.tvAccessEmpty.setText(if (query.isNotEmpty()) R.string.access_no_results else R.string.access_nothing_tab)
        val folders = tabs.sumOf { it.folderSel.size }
        val items = tabs.sumOf { it.itemSel.size }
        b.tvAccessSummary.text = getString(R.string.access_summary, folders, items)
    }

    private inner class RowAdapter : RecyclerView.Adapter<RowAdapter.VH>() {
        private var rows: List<Row> = emptyList()

        init { setHasStableIds(true) }

        fun submit(list: List<Row>) { rows = list; notifyDataSetChanged() }

        override fun getItemCount() = rows.size
        override fun getItemId(position: Int): Long {
            val r = rows[position]
            return ((current.toLong() shl 60) xor (r.folder.name.hashCode().toLong() shl 28) xor (r.item?.id?.hashCode()?.toLong() ?: -1L))
        }

        inner class VH(val v: ItemAccessRowBinding) : RecyclerView.ViewHolder(v.root)

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
            VH(ItemAccessRowBinding.inflate(LayoutInflater.from(parent.context), parent, false))

        override fun onBindViewHolder(h: VH, position: Int) {
            val r = rows[position]
            val t = tabs[current]
            val v = h.v
            if (r.item == null) {
                val f = r.folder
                val state = folderState(t, f)
                v.cbAccess.checkedState = when (state) {
                    State.FULL -> MaterialCheckBox.STATE_CHECKED
                    State.PARTIAL -> MaterialCheckBox.STATE_INDETERMINATE
                    State.NONE -> MaterialCheckBox.STATE_UNCHECKED
                }
                v.tvAccessName.text = f.name
                v.tvAccessName.setTypeface(null, android.graphics.Typeface.BOLD)
                val sel = if (state == State.FULL) f.items.size else f.items.count { it.id in t.itemSel }
                v.tvAccessSub.isVisible = true
                v.tvAccessSub.text = if (state == State.FULL) getString(R.string.access_folder_all, f.items.size)
                else getString(R.string.access_folder_sub, sel, f.items.size)
                v.rowMain.setPadding(dp(4), v.rowMain.paddingTop, v.rowMain.paddingRight, v.rowMain.paddingBottom)
                v.btnAccessExpand.isVisible = query.isEmpty()
                v.btnAccessExpand.setImageResource(if (f.name in t.expanded) R.drawable.ic_expand_less else R.drawable.ic_expand_more)
                v.btnAccessExpand.setOnClickListener {
                    if (!t.expanded.remove(f.name)) t.expanded += f.name
                    render()
                }
                v.rowMain.setOnClickListener { toggleFolder(t, f); render() }
                v.rowMain.contentDescription = f.name + ", " + v.tvAccessSub.text
            } else {
                val i = r.item
                v.cbAccess.checkedState = if (itemChecked(t, i)) MaterialCheckBox.STATE_CHECKED else MaterialCheckBox.STATE_UNCHECKED
                v.tvAccessName.text = i.name
                v.tvAccessName.setTypeface(null, android.graphics.Typeface.NORMAL)
                // na busca, mostra de que pasta é
                v.tvAccessSub.isVisible = query.isNotEmpty()
                v.tvAccessSub.text = i.folder
                v.rowMain.setPadding(dp(if (query.isEmpty()) 36 else 4), v.rowMain.paddingTop, v.rowMain.paddingRight, v.rowMain.paddingBottom)
                v.btnAccessExpand.visibility = if (query.isEmpty()) View.INVISIBLE else View.GONE
                v.btnAccessExpand.setOnClickListener(null)
                v.rowMain.setOnClickListener { toggleItem(t, i); render() }
                v.rowMain.contentDescription = i.name
            }
        }
    }

    /** controle remoto: ▼ no último item da lista vai para "Salvar" (a lista segura o foco no fim) */
    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
        if (event.action == android.view.KeyEvent.ACTION_DOWN && event.keyCode == android.view.KeyEvent.KEYCODE_DPAD_DOWN) {
            val f = currentFocus
            val item = f?.let { b.rvAccess.findContainingItemView(it) }
            if (item != null && b.rvAccess.getChildAdapterPosition(item) == adapter.itemCount - 1) {
                b.btnAccessSave.requestFocus()
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    // ---------------- salvar / sair ----------------

    private fun save() {
        if (tabs.size < 3) { finish(); return }
        store.setAccessOf(profileId, playlistId, snapshot())
        Toast.makeText(this, R.string.access_saved, Toast.LENGTH_SHORT).show()
        setResult(RESULT_OK)
        finish()
    }

    private fun leave() {
        if (tabs.size >= 3 && snapshot().toJson() != original) {
            MaterialAlertDialogBuilder(this).setMessage(R.string.access_discard)
                .setPositiveButton(R.string.save) { _, _ -> save() }
                .setNegativeButton(R.string.access_discard_yes) { _, _ -> finish() }
                .showTracked()
        } else finish()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    companion object {
        const val EXTRA_PROFILE = "profile"

        fun intent(ctx: Context, profileId: String): Intent =
            Intent(ctx, ProfileAccessActivity::class.java).putExtra(EXTRA_PROFILE, profileId)
    }
}
