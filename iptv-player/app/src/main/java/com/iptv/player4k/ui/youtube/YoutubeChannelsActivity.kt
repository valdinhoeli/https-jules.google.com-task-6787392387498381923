package com.iptv.player4k.ui.youtube

import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.tabs.TabLayout
import com.iptv.player4k.R
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.YouTube
import com.iptv.player4k.data.YouTubeCatalog
import com.iptv.player4k.databinding.ActivityYoutubeChannelsBinding
import com.iptv.player4k.databinding.ItemSettingBinding
import com.iptv.player4k.ui.SecureScreen
import com.iptv.player4k.ui.TvSafeArea
import com.iptv.player4k.ui.showTracked
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Tela própria para escolher os canais do YouTube: uma aba por categoria, cada canal com
 * chave liga/desliga (salva na hora). A aba "Meus canais" mostra o que já está na lista.
 * Aberta pelos Ajustes depois do PIN dos pais.
 */
class YoutubeChannelsActivity : AppCompatActivity() {
    private lateinit var b: ActivityYoutubeChannelsBinding
    private lateinit var store: PlaylistStore
    private val cats = YouTubeCatalog.Category.entries
    /** aba atual: 0 = Meus canais, 1.. = categorias */
    private var tab = 1
    /** linhas da aba atual (na aba "Meus canais" a lista fica fixa enquanto a aba está aberta) */
    private var rows: List<YouTube.Entry> = emptyList()
    private var mine: Set<String> = emptySet()
    private val adapter = Adapter()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityYoutubeChannelsBinding.inflate(layoutInflater)
        setContentView(b.root)
        SecureScreen.apply(this)
        store = PlaylistStore(this)
        ViewCompat.setOnApplyWindowInsetsListener(b.root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.updatePadding(left = bars.left, top = bars.top, right = bars.right, bottom = bars.bottom)
            insets
        }
        TvSafeArea.pad(b.toolbar, left = 48, top = 27, right = 48)
        TvSafeArea.pad(b.tabs, left = 48, right = 48)
        TvSafeArea.pad(b.actions, left = 48, right = 48)
        TvSafeArea.pad(b.list, left = 48, right = 48, bottom = 27)
        b.toolbar.setTitle(R.string.ytc_title)
        b.toolbar.setNavigationIcon(R.drawable.ic_arrow_back)
        b.toolbar.setNavigationOnClickListener { finish() }

        b.list.layoutManager = LinearLayoutManager(this)
        b.list.adapter = adapter
        b.list.itemAnimator = null

        tab = savedInstanceState?.getInt(KEY_TAB, 1) ?: if (intent.getBooleanExtra(EXTRA_MINE, false)) 0 else 1
        mine = store.youtubeChannels().map { it.url }.toSet()
        b.tabs.addTab(b.tabs.newTab(), false)
        cats.forEach { _ -> b.tabs.addTab(b.tabs.newTab(), false) }
        labelTabs()
        b.tabs.addOnTabSelectedListener(object : TabLayout.OnTabSelectedListener {
            override fun onTabSelected(t: TabLayout.Tab) { tab = t.position; load() }
            override fun onTabUnselected(t: TabLayout.Tab) {}
            override fun onTabReselected(t: TabLayout.Tab) {}
        })
        b.tabs.getTabAt(tab.coerceIn(0, cats.size))?.select()
        load()

        b.btnAll.setOnClickListener { toggleAll() }
        b.btnLink.setOnClickListener { addByLink() }
        // controle remoto: começa no primeiro canal (e não no botão voltar)
        if (savedInstanceState == null) b.list.post { b.list.getChildAt(0)?.requestFocus() ?: b.tabs.requestFocus() }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt(KEY_TAB, tab)
    }

    private fun labelTabs() {
        b.tabs.getTabAt(0)?.text = getString(R.string.ytc_mine, mine.size)
        cats.forEachIndexed { i, c ->
            val items = YouTubeCatalog.of(c)
            b.tabs.getTabAt(i + 1)?.text = getString(R.string.ytc_tab, c.label, items.count { it.url in mine }, items.size)
        }
    }

    private fun load() {
        rows = if (tab == 0) store.youtubeChannels().sortedBy { YouTubeCatalog.categoryOf(it)?.ordinal ?: Int.MAX_VALUE }
        else YouTubeCatalog.of(cats[tab - 1]).map { it.toEntry() }
        adapter.notifyDataSetChanged()
        b.list.scrollToPosition(0)
        refreshHeader()
    }

    private fun refreshHeader() {
        val on = rows.count { it.url in mine }
        b.tvCount.text = when {
            tab == 0 && rows.isEmpty() -> getString(R.string.ytc_empty)
            tab == 0 -> getString(R.string.ytc_count_mine, mine.size)
            else -> getString(R.string.ytc_count, on, rows.size)
        }
        b.btnAll.isVisible = rows.isNotEmpty()
        b.btnAll.setText(if (rows.isNotEmpty() && on == rows.size) R.string.yt_none else R.string.yt_all)
        labelTabs()
    }

    /** Liga/desliga um canal e salva na hora. */
    private fun toggle(e: YouTube.Entry) {
        val now = store.youtubeChannels()
        val list = if (now.any { it.url == e.url }) now.filter { it.url != e.url } else now + e
        save(list)
    }

    private fun toggleAll() {
        if (rows.isEmpty()) return
        val now = store.youtubeChannels()
        val urls = rows.map { it.url }.toSet()
        val list = if (rows.all { it.url in mine }) now.filter { it.url !in urls }
        else now + rows.filter { r -> now.none { it.url == r.url } }
        save(list)
    }

    private fun save(list: List<YouTube.Entry>) {
        store.setYoutubeChannels(list)
        mine = list.map { it.url }.toSet()
        adapter.notifyItemRangeChanged(0, rows.size)
        refreshHeader()
    }

    // ---- canal fora do catálogo, pelo link ----

    private fun input(hint: Int) = EditText(this).apply { setHint(hint); setSingleLine() }

    private fun addByLink() {
        val link = input(R.string.yt_link_hint)
        val name = input(R.string.yt_name_hint)
        val d = resources.displayMetrics.density
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((22 * d).toInt(), (8 * d).toInt(), (22 * d).toInt(), 0)
            addView(link); addView(name)
        }
        MaterialAlertDialogBuilder(this).setTitle(R.string.ytc_link_row)
            .setView(box)
            .setPositiveButton(R.string.yt_add_btn) { _, _ ->
                val raw = link.text.toString()
                if (YouTube.parse(raw) == null) { toast(R.string.yt_bad_link); return@setPositiveButton }
                val wait = MaterialAlertDialogBuilder(this).setMessage(R.string.yt_resolving).setCancelable(false).showTracked()
                lifecycleScope.launch {
                    val e = withContext(Dispatchers.IO) { YouTube.resolve(raw, name.text.toString()) }
                    wait.dismiss()
                    if (isFinishing) return@launch
                    if (e == null) { toast(R.string.yt_not_found); return@launch }
                    if (e.url in mine) { toast(R.string.yt_exists); return@launch }
                    // do catálogo: já tem categoria; senão, pergunta
                    if (YouTubeCatalog.item(e.url) != null) added(e) else askCategory(e)
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun askCategory(e: YouTube.Entry) {
        val labels = cats.map { it.label } + getString(R.string.yt_other)
        MaterialAlertDialogBuilder(this).setTitle(getString(R.string.yt_pick_cat, e.name))
            .setItems(labels.toTypedArray()) { _, which -> added(YouTube.Entry(e.name, e.url, e.logo, cats.getOrNull(which)?.key)) }
            .setCancelable(false)
            .showTracked()
    }

    private fun added(e: YouTube.Entry) {
        save(store.youtubeChannels().filter { it.url != e.url } + e)
        Toast.makeText(this, getString(R.string.yt_added, e.name, YouTube.groupOf(e)), Toast.LENGTH_SHORT).show()
        if (tab == 0) load() else b.tabs.getTabAt(0)?.select()
    }

    private fun rename(e: YouTube.Entry) {
        val current = store.youtubeChannels().firstOrNull { it.url == e.url } ?: return
        val name = input(R.string.yt_name_hint).apply { setText(current.name); setSelection(text.length) }
        val d = resources.displayMetrics.density
        val box = LinearLayout(this).apply {
            setPadding((22 * d).toInt(), (8 * d).toInt(), (22 * d).toInt(), 0)
            addView(name, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        }
        MaterialAlertDialogBuilder(this).setTitle(R.string.yt_rename).setView(box)
            .setPositiveButton(R.string.ok) { _, _ ->
                val n = name.text.toString().trim().ifEmpty { current.name }
                save(store.youtubeChannels().map { if (it.url == e.url) YouTube.Entry(n, it.url, it.logo, it.category) else it })
                if (tab == 0) load()
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun toast(res: Int) = Toast.makeText(this, res, Toast.LENGTH_SHORT).show()

    private inner class Holder(val v: ItemSettingBinding) : RecyclerView.ViewHolder(v.root)

    private inner class Adapter : RecyclerView.Adapter<Holder>() {
        override fun getItemCount() = rows.size

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Holder {
            val h = Holder(ItemSettingBinding.inflate(layoutInflater, parent, false))
            h.v.sw.visibility = View.VISIBLE
            h.v.root.setOnClickListener {
                val p = h.bindingAdapterPosition
                if (p != RecyclerView.NO_POSITION) toggle(rows[p])
            }
            // segurar (ou OK longo no controle): renomear o canal que já está na lista
            h.v.root.setOnLongClickListener {
                val p = h.bindingAdapterPosition
                if (p != RecyclerView.NO_POSITION && rows[p].url in mine) { rename(rows[p]); true } else false
            }
            return h
        }

        override fun onBindViewHolder(h: Holder, position: Int) {
            val e = rows[position]
            val item = YouTubeCatalog.item(e.url)
            val on = e.url in mine
            h.v.ivIcon.setImageResource(if (on) R.drawable.ic_check else R.drawable.ic_tv)
            h.v.tvTitle.text = e.name
            val cat = YouTubeCatalog.categoryOf(e)?.label ?: getString(R.string.yt_other_short)
            h.v.tvSummary.text = listOfNotNull(
                if (tab == 0) cat else null,
                item?.language,
                if (item?.allDay == true) getString(R.string.yt_24h) else null,
                if (item == null) getString(R.string.yt_sub) else null,
            ).joinToString("  ·  ").ifEmpty { getString(R.string.yt_sub) }
            h.v.sw.isChecked = on
        }
    }

    companion object {
        private const val KEY_TAB = "tab"
        /** abre direto na aba "Meus canais" */
        const val EXTRA_MINE = "mine"
    }
}
