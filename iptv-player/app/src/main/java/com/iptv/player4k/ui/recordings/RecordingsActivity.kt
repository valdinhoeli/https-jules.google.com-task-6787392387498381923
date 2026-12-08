package com.iptv.player4k.ui.recordings

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.iptv.player4k.R
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.PlaybackQueue
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.databinding.ActivitySettingsBinding
import com.iptv.player4k.databinding.ItemSettingBinding
import com.iptv.player4k.player.PlayerActivity
import com.iptv.player4k.record.RecordService
import com.iptv.player4k.record.Recordings
import com.iptv.player4k.ui.SecureScreen
import com.iptv.player4k.ui.showTracked
import com.iptv.player4k.util.Fmt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Gravações: as que estão gravando, as prontas (assistir/apagar) e onde salvar. */
class RecordingsActivity : AppCompatActivity() {
    private lateinit var b: ActivitySettingsBinding
    private lateinit var store: PlaylistStore
    private var items: List<Recordings.Item> = emptyList()

    private val pickFolder = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val uri = r.data?.data ?: return@registerForActivityResult
        runCatching {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        }.onFailure {
            Toast.makeText(this, R.string.rec_err_create, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        store.recordDest = "tree:$uri"
        reload()
    }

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
        com.iptv.player4k.ui.TvSafeArea.pad(b.toolbar, left = 48, top = 27, right = 48)
        com.iptv.player4k.ui.TvSafeArea.pad(b.container, left = 56, right = 56, bottom = 27)
        b.toolbar.setTitle(R.string.rec_screen)
        b.toolbar.setNavigationIcon(R.drawable.ic_arrow_back)
        b.toolbar.setNavigationOnClickListener { finish() }
        // gravando agora: atualiza o tamanho/tempo; gravação terminou: entra na lista de prontas
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                var count = -1
                Recordings.active.collect { list ->
                    if (list.size != count) { count = list.size; reload() } else build()
                }
            }
        }
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) { while (true) { delay(30_000L); build() } }
        }
    }

    private fun reload() {
        lifecycleScope.launch {
            items = withContext(Dispatchers.IO) { runCatching { Recordings.list(this@RecordingsActivity, store.recordDest) }.getOrDefault(emptyList()) }
            build()
        }
    }

    private fun build() {
        // mantém o foco na mesma linha depois de redesenhar (controle remoto)
        val focusedIndex = b.container.indexOfChild(currentFocus)
        b.container.removeAllViews()

        val active = Recordings.active.value
        if (active.isNotEmpty()) {
            header(R.string.rec_sec_now)
            val now = System.currentTimeMillis()
            for (a in active) {
                val until = if (a.stopAt > 0) getString(R.string.rec_running_until, Fmt.time(a.stopAt)) else getString(R.string.rec_running_open)
                val sum = getString(R.string.rec_running, Fmt.duration(((now - a.startedAt) / 60_000L).toInt().coerceAtLeast(1)), Recordings.size(a.bytes), until)
                row(R.drawable.ic_record, listOf(a.channelName, a.title).filter { it.isNotBlank() }.joinToString(" — "), "$sum\n${a.destLabel}") {
                    MaterialAlertDialogBuilder(this).setTitle(a.channelName).setMessage(sum)
                        .setPositiveButton(R.string.rec_stop) { _, _ -> RecordService.stop(this, a.id) }
                        .setNegativeButton(R.string.rec_keep, null)
                        .showTracked()
                }
            }
        }
        Recordings.lastError?.let { info(getString(R.string.rec_last_error, it)) }

        header(R.string.rec_sec_done)
        if (items.isEmpty()) info(R.string.rec_none)
        for (it in items) {
            row(R.drawable.ic_movie, it.name, getString(R.string.rec_item_sum, Fmt.day(it.modified) + " " + Fmt.time(it.modified), Recordings.size(it.size), it.destLabel)) {
                itemActions(it)
            }
        }

        header(R.string.rec_sec_dest)
        val cur = Recordings.current(this, store.recordDest)
        row(R.drawable.ic_folder, cur.label, cur.freeBytes?.let { getString(R.string.rec_where_free, cur.label, Recordings.size(it)) } ?: getString(R.string.rec_where, cur.label)) {
            chooseDest()
        }
        info(R.string.rec_dest_info)

        if (focusedIndex >= 0) b.container.getChildAt(focusedIndex.coerceAtMost(b.container.childCount - 1))?.takeIf { it.isFocusable }?.requestFocus()
    }

    private fun chooseDest() {
        val dirs = Recordings.appDirs(this)
        val cur = Recordings.current(this, store.recordDest).key
        val labels = dirs.map { d -> d.freeBytes?.let { "${d.label} (${Recordings.size(it)})" } ?: d.label }.toMutableList()
        val treeKey = store.recordDest.takeIf { it.startsWith("tree:") }
        if (treeKey != null) labels += Recordings.treeLabel(this, Uri.parse(treeKey.removePrefix("tree:")))
        labels += getString(R.string.rec_dest_pick_folder)
        val checked = dirs.indexOfFirst { it.key == cur }.takeIf { it >= 0 } ?: if (treeKey != null && cur == treeKey) dirs.size else -1
        MaterialAlertDialogBuilder(this).setTitle(R.string.rec_sec_dest)
            .setSingleChoiceItems(labels.toTypedArray(), checked) { d, w ->
                d.dismiss()
                when {
                    w < dirs.size -> { store.recordDest = dirs[w].key; reload() }
                    treeKey != null && w == dirs.size -> { store.recordDest = treeKey; reload() }
                    else -> try {
                        pickFolder.launch(Recordings.treeIntent())
                    } catch (e: ActivityNotFoundException) {
                        Toast.makeText(this, R.string.rec_no_picker, Toast.LENGTH_LONG).show()
                    }
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun itemActions(it: Recordings.Item) {
        MaterialAlertDialogBuilder(this).setTitle(it.name)
            .setItems(arrayOf(getString(R.string.rec_watch), getString(R.string.rec_open_external), getString(R.string.rec_delete))) { _, w ->
                when (w) {
                    0 -> play(it)
                    1 -> openExternal(it)
                    else -> confirmDelete(it)
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    private fun play(it: Recordings.Item) {
        PlaybackQueue.set(PlaybackQueue.playlist, listOf(Channel(it.name, it.uri, kind = ContentKind.MOVIE, refId = "rec:${it.uri}")))
        startActivity(Intent(this, PlayerActivity::class.java).putExtra(PlayerActivity.EXTRA_INDEX, 0))
    }

    private fun openExternal(it: Recordings.Item) {
        val u = Uri.parse(it.uri)
        if (u.scheme == "file") {
            // arquivo na pasta do app: outro app não consegue abrir "file://" (Android 7+)
            play(it)
            return
        }
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(u, "video/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            startActivity(Intent.createChooser(i, getString(R.string.rec_open_external)))
        } catch (e: ActivityNotFoundException) {
            play(it)
        }
    }

    private fun confirmDelete(it: Recordings.Item) {
        MaterialAlertDialogBuilder(this)
            .setMessage(getString(R.string.rec_delete_confirm, it.name))
            .setPositiveButton(R.string.rec_delete) { _, _ ->
                lifecycleScope.launch {
                    withContext(Dispatchers.IO) { Recordings.delete(this@RecordingsActivity, it.uri) }
                    reload()
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .showTracked()
    }

    // ---- linhas no mesmo visual dos Ajustes ----

    private fun header(res: Int) {
        val tv = TextView(this).apply {
            setText(res)
            setTextColor(androidx.core.content.ContextCompat.getColor(context, R.color.accent))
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
            setTextColor(androidx.core.content.ContextCompat.getColor(context, R.color.text_secondary))
            textSize = 12f
            val d = resources.displayMetrics.density
            setPadding((16 * d).toInt(), (2 * d).toInt(), (16 * d).toInt(), (6 * d).toInt())
        }
        b.container.addView(tv)
    }

    private fun row(icon: Int, title: String, summary: String, onClick: () -> Unit) {
        val r = ItemSettingBinding.inflate(layoutInflater, b.container, false)
        r.ivIcon.setImageResource(icon)
        r.tvTitle.text = title
        r.tvSummary.text = summary
        r.tvSummary.isVisible = summary.isNotEmpty()
        r.root.setOnClickListener { onClick() }
        r.root.id = View.generateViewId()
        r.root.nextFocusLeftId = r.root.id
        r.root.nextFocusRightId = r.root.id
        r.root.contentDescription = title
        b.container.addView(r.root)
    }
}
