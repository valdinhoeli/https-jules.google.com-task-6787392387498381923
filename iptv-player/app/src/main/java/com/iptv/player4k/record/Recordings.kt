package com.iptv.player4k.record

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import com.iptv.player4k.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.File
import java.io.OutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Onde as gravações ficam e o que está gravando agora.
 *
 * Destinos sem pedir permissão nenhuma:
 *  - "dir:…": pasta do app no aparelho ou num pendrive/cartão (Android/data/com.iptv.player4k/files/Gravacoes);
 *  - "tree:…": pasta escolhida no seletor do Android (pendrive, cartão ou pasta de rede, se o
 *    aparelho tiver um app que mostre a rede no seletor).
 */
object Recordings {
    const val FOLDER = "Gravacoes"

    class Dest(val key: String, val label: String, val freeBytes: Long?)

    class Item(val name: String, val uri: String, val size: Long, val modified: Long, val destLabel: String)

    /** gravação em andamento */
    class Active(
        val id: String,
        val channelUrl: String,
        val channelName: String,
        val title: String,
        val fileName: String,
        val destLabel: String,
        val startedAt: Long,
        /** 0 = até parar */
        val stopAt: Long,
        val bytes: Long = 0L,
    )

    private val _active = MutableStateFlow<List<Active>>(emptyList())
    val active: StateFlow<List<Active>> = _active

    /** última gravação que terminou com erro (mostrada no player e na tela de gravações) */
    @Volatile var lastError: String? = null

    internal fun update(block: (List<Active>) -> List<Active>) {
        synchronized(this) { _active.value = block(_active.value) }
    }

    fun recordingOf(channelUrl: String): Active? = _active.value.firstOrNull { it.channelUrl == channelUrl }

    // ------------------------------------------------------------------ destinos

    /** Pastas do app em cada armazenamento (aparelho, pendrive, cartão). */
    fun appDirs(ctx: Context): List<Dest> {
        val dirs = runCatching { ctx.getExternalFilesDirs(null).toList() }.getOrDefault(emptyList()).filterNotNull()
        return dirs.mapIndexedNotNull { i, base ->
            val dir = File(base, FOLDER)
            val label = volumeLabel(ctx, base) ?: if (i == 0) ctx.getString(R.string.rec_dest_device)
            else ctx.getString(R.string.rec_dest_usb, i)
            Dest("dir:${dir.absolutePath}", label, runCatching { base.usableSpace }.getOrNull())
        }
    }

    private fun volumeLabel(ctx: Context, f: File): String? {
        if (Build.VERSION.SDK_INT < 24) return null
        return runCatching {
            val sm = ctx.getSystemService(Context.STORAGE_SERVICE) as android.os.storage.StorageManager
            val v = sm.getStorageVolume(f) ?: return null
            val d = v.getDescription(ctx)
            if (v.isPrimary) ctx.getString(R.string.rec_dest_device) else d
        }.getOrNull()
    }

    fun treeLabel(ctx: Context, tree: Uri): String {
        val id = runCatching { DocumentsContract.getTreeDocumentId(tree) }.getOrNull() ?: return ctx.getString(R.string.rec_dest_chosen)
        // "primary:Movies/Gravações" -> "Movies/Gravações"; "1234-ABCD:TV" -> "pendrive: TV"
        val vol = id.substringBefore(':')
        val path = id.substringAfter(':', "")
        val where = if (vol.equals("primary", true)) ctx.getString(R.string.rec_dest_device) else vol
        return if (path.isEmpty()) where else "$where/$path"
    }

    /** Destino escolhido (ou o padrão: pendrive, se houver, senão o aparelho). */
    fun current(ctx: Context, key: String): Dest {
        if (key.startsWith("tree:")) {
            val uri = Uri.parse(key.removePrefix("tree:"))
            val ok = ctx.contentResolver.persistedUriPermissions.any { it.uri == uri && it.isWritePermission }
            if (ok) return Dest(key, treeLabel(ctx, uri), null)
        }
        val dirs = appDirs(ctx)
        if (key.startsWith("dir:")) dirs.firstOrNull { it.key == key }?.let { return it }
        // padrão: o maior espaço livre (pendrive costuma ganhar da memória da TV Box)
        return dirs.maxByOrNull { it.freeBytes ?: 0L } ?: Dest("dir:${File(ctx.filesDir, FOLDER).absolutePath}", ctx.getString(R.string.rec_dest_device), null)
    }

    fun treeIntent(): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
        Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
    )

    // ------------------------------------------------------------------ arquivos

    fun fileName(channel: String, title: String?, at: Long): String {
        val clean = { s: String -> s.replace(Regex("""[\\/:*?"<>|\u0000-\u001f]"""), " ").replace(Regex("""\s+"""), " ").trim().take(60) }
        val date = SimpleDateFormat("yyyy-MM-dd HH'h'mm", Locale.US).format(Date(at))
        val parts = listOfNotNull(clean(channel).ifEmpty { "Canal" }, title?.let(clean)?.takeIf { it.isNotEmpty() }, date)
        return parts.joinToString(" - ") + ".ts"
    }

    /** Cria o arquivo no destino; devolve a saída e o endereço para tocar depois. */
    fun create(ctx: Context, destKey: String, name: String): Pair<OutputStream, String> {
        if (destKey.startsWith("tree:")) {
            val tree = Uri.parse(destKey.removePrefix("tree:"))
            val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
            val doc = DocumentsContract.createDocument(ctx.contentResolver, parent, "video/mp2t", name)
                ?: throw java.io.IOException(ctx.getString(R.string.rec_err_create))
            val out = ctx.contentResolver.openOutputStream(doc, "w") ?: throw java.io.IOException(ctx.getString(R.string.rec_err_create))
            return out to doc.toString()
        }
        val dir = File(destKey.removePrefix("dir:"))
        dir.mkdirs()
        var f = File(dir, name)
        var n = 2
        while (f.exists()) f = File(dir, name.removeSuffix(".ts") + " ($n).ts").also { n++ }
        return f.outputStream() to Uri.fromFile(f).toString()
    }

    /** Todas as gravações: pastas do app (todos os armazenamentos) + a pasta escolhida. */
    fun list(ctx: Context, destKey: String): List<Item> {
        val out = ArrayList<Item>()
        for (d in appDirs(ctx)) {
            val dir = File(d.key.removePrefix("dir:"))
            dir.listFiles()?.filter { it.isFile && it.name.endsWith(".ts", true) }?.forEach {
                out += Item(it.name.removeSuffix(".ts"), Uri.fromFile(it).toString(), it.length(), it.lastModified(), d.label)
            }
        }
        if (destKey.startsWith("tree:")) runCatching {
            val tree = Uri.parse(destKey.removePrefix("tree:"))
            val label = treeLabel(ctx, tree)
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
            ctx.contentResolver.query(
                children,
                arrayOf(
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                    DocumentsContract.Document.COLUMN_MIME_TYPE,
                ),
                null, null, null,
            )?.use { c ->
                while (c.moveToNext()) {
                    val name = c.getString(1) ?: continue
                    val mime = c.getString(4) ?: ""
                    if (!name.endsWith(".ts", true) && mime != "video/mp2t") continue
                    val uri = DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0))
                    out += Item(name.removeSuffix(".ts"), uri.toString(), c.getLong(2), c.getLong(3), label)
                }
            }
        }
        // em andamento não aparecem como prontas
        val busy = _active.value.map { it.fileName.removeSuffix(".ts") }.toSet()
        return out.filter { it.name !in busy }.sortedByDescending { it.modified }
    }

    fun delete(ctx: Context, uri: String): Boolean {
        val u = Uri.parse(uri)
        return if (u.scheme == "file") File(u.path ?: return false).delete()
        else runCatching { DocumentsContract.deleteDocument(ctx.contentResolver, u) }.getOrDefault(false)
    }

    fun size(bytes: Long): String = when {
        bytes >= 1L shl 30 -> String.format(Locale.US, "%.1f GB", bytes / (1L shl 30).toDouble())
        bytes >= 1L shl 20 -> "${bytes shr 20} MB"
        else -> "${(bytes shr 10).coerceAtLeast(0)} KB"
    }
}
