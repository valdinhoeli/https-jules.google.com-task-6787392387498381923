package com.iptv.player4k.epg

import android.content.Context
import android.util.Xml
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.Http
import com.iptv.player4k.data.Playlist
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.data.XtreamCreds
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.xmlpull.v1.XmlPullParser
import java.io.BufferedInputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/** Baixa o guia XMLTV (xml ou xml.gz), filtra e guarda um cache compacto. */
class EpgRepository(private val context: Context) {

    /**
     * Fontes do guia, em ordem: URL própria da lista (se o usuário informou) + guia do painel
     * Xtream (xmltv.php) + endereços do cabeçalho do M3U. Todas são lidas e combinadas;
     * se uma falhar, as outras continuam valendo.
     */
    fun sources(p: Playlist, tvgUrls: List<String>, creds: XtreamCreds?): List<String> {
        val list = ArrayList<String>()
        list += p.epgUrl.split(',', '\n', ' ', ';').map { it.trim() }.filter { it.startsWith("http", true) }
        creds?.let { list += XtreamApi(it, p.userAgent).xmltvUrl() }
        p.derivedXmltvUrl()?.let { list += it }
        list += tvgUrls
        return list.distinct()
    }

    private val store by lazy { com.iptv.player4k.data.PlaylistStore(context) }

    /** Assinatura do cache: muda quando as fontes ou a opção de guia automático mudam. */
    private fun sig(src: List<String>, auto: Boolean) = (src.joinToString("|") + if (auto) "|auto$FALLBACK_REV" else "").hashCode()

    /** Guia salvo no aparelho, mesmo antigo (para mostrar na hora). null = sem fonte de guia ou sem cache. */
    suspend fun loadCached(p: Playlist, tvgUrls: List<String>, creds: XtreamCreds?): EpgData? = withContext(Dispatchers.IO) {
        val src = sources(p, tvgUrls, creds)
        val auto = store.autoEpg
        if (src.isEmpty() && !auto) return@withContext null
        val sig = sig(src, auto)
        val key = p.id + "|" + sig
        memo[key]?.let { return@withContext it }
        readCache(File(context.filesDir, "epg/${p.id}.bin"), sig)?.also { memo[key] = it }
    }

    fun isFresh(d: EpgData?) = d != null && System.currentTimeMillis() - d.updatedAt < TTL

    /**
     * Baixa o guia. Com o guia automático ligado, os canais que ficaram sem programação são
     * procurados em guias públicos do Brasil; [onPartial] recebe antes o guia só da lista,
     * para a tela não esperar pelas fontes extras.
     */
    suspend fun load(
        p: Playlist, tvgUrls: List<String>, live: List<Channel>, force: Boolean, creds: XtreamCreds?,
        onPartial: (suspend (EpgData) -> Unit)? = null,
    ): EpgData? = withContext(Dispatchers.IO) {
        val src = sources(p, tvgUrls, creds)
        val auto = store.autoEpg
        if (src.isEmpty() && !auto) return@withContext null
        val cache = File(context.filesDir, "epg/${p.id}.bin")
        val sig = sig(src, auto)
        val cached = if (force) null else readCache(cache, sig)
        if (cached != null && System.currentTimeMillis() - cached.updatedAt < TTL) return@withContext cached
        // falhou há pouco (fontes fora do ar ou sem internet): não refaz tudo a cada abertura do app
        val fail = File(context.filesDir, "epg/${p.id}.fail")
        if (!force && cached == null && fail.exists() && fail.readText() == sig.toString() &&
            System.currentTimeMillis() - fail.lastModified() in 0 until RETRY_MS
        ) throw java.io.IOException(context.getString(com.iptv.player4k.R.string.epg_retry_later))

        try {
            val data = download(src, p, live, auto, onPartial)
            writeCache(cache, sig, data)
            memo[p.id + "|" + sig] = data
            fail.delete()
            data
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            runCatching { fail.parentFile?.mkdirs(); fail.writeText(sig.toString()) }
            cached ?: readCache(cache, sig) ?: throw e
        }
    }

    /** O que procurar no guia: ids e nomes normalizados dos canais. */
    private fun wanted(chs: List<Channel>): Pair<HashSet<String>, HashSet<String>> {
        val wantIds = HashSet<String>()
        val wantNames = HashSet<String>()
        chs.forEach { ch ->
            ch.tvgId?.lowercase()?.let { wantIds += it }
            listOfNotNull(ch.tvgId, ch.tvgName, ch.name).forEach { n ->
                EpgData.nameKey(n).takeIf { it.isNotEmpty() }?.let { wantNames += it }
            }
        }
        return wantIds to wantNames
    }

    /** Lê um XMLTV (xml ou xml.gz) para dentro de [into]. */
    private fun parseUrl(url: String, ua: String, wantIds: Set<String>, wantNames: Set<String>, now: Long, into: XmltvParser.Builder) {
        val req = Request.Builder().url(url).header("User-Agent", ua).build()
        Http.playlistClient.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val raw = BufferedInputStream(r.body!!.byteStream(), 64 * 1024)
            raw.mark(4)
            val b1 = raw.read()
            val b2 = raw.read()
            raw.reset()
            val input = if (b1 == 0x1f && b2 == 0x8b) GZIPInputStream(raw, 64 * 1024) else raw
            val xpp = Xml.newPullParser()
            xpp.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
            runCatching { xpp.setFeature("http://xmlpull.org/v1/doc/features.html#relaxed", true) }
            xpp.setInput(input, null)
            XmltvParser.parse(xpp, wantIds, wantNames, now - BEFORE, now + AFTER, into)
        }
    }

    private suspend fun download(
        src: List<String>, p: Playlist, live: List<Channel>, auto: Boolean, onPartial: (suspend (EpgData) -> Unit)?,
    ): EpgData {
        val now = System.currentTimeMillis()
        val ua = com.iptv.player4k.util.HeaderText.value(p.userAgent).ifBlank { Http.DEFAULT_USER_AGENT }
        val builder = XmltvParser.Builder().also { it.now = now }
        var ok = 0
        var lastError: Exception? = null
        val (wantIds, wantNames) = wanted(live)
        for (url in src) {
            kotlinx.coroutines.yield()
            try {
                parseUrl(url, ua, wantIds, wantNames, now, builder)
                ok++
            } catch (e: Exception) {
                lastError = e
            }
        }
        if (!auto) {
            if (ok == 0) throw lastError ?: IOException("Guia indisponível")
            return builder.build(now)
        }

        // ---- guia automático: canais sem programação procurados em guias públicos ----
        val primary = builder.build(now)
        var missing = live.filter { !com.iptv.player4k.data.YouTube.isYoutube(it.url) && primary.programmes(it).isEmpty() }
        if (missing.isEmpty()) return primary
        if (ok > 0 && !primary.isEmpty) runCatching { onPartial?.invoke(primary) }

        var fbOk = 0
        var fbAny = false
        for ((i, url) in FALLBACK.withIndex()) {
            if (missing.isEmpty()) break
            kotlinx.coroutines.yield()
            val (ids, names) = wanted(missing)
            // cada fonte separada: duas fontes podem usar o mesmo id ("SBT.br") com horários diferentes
            val one = XmltvParser.Builder().also { it.now = now; it.maxLen = FALLBACK_MAX_LEN }
            if (runCatching { parseUrl(url, Http.DEFAULT_USER_AGENT, ids, names, now, one) }.isFailure) continue
            fbOk++
            one.fixNames()
            if (one.byId.isEmpty()) continue
            builder.mergeFallback(one, "${XmltvParser.FB}$i:")
            fbAny = true
            missing = missing.filter { ch -> !foundIn(one, ch) }
        }
        if (!fbAny) {
            // lista sem guia próprio e guias públicos lidos sem achar nada: guia vazio ("sem fonte"), não erro
            if (ok == 0 && (src.isNotEmpty() || fbOk == 0)) throw lastError ?: IOException("Guia indisponível")
            return primary
        }
        return builder.build(now)
    }

    /** O canal já tem programação detalhada no guia de reserva (fraca: procura nas próximas fontes também). */
    private fun foundIn(fb: XmltvParser.Builder, ch: Channel): Boolean {
        ch.tvgId?.lowercase()?.let { if (!fb.isWeak(it)) return true }
        return listOfNotNull(ch.tvgId, ch.tvgName, ch.name).any { n -> fb.nameIndex[EpgData.nameKey(n)]?.let { !fb.isWeak(it) } == true }
    }

    private fun writeCache(f: File, sig: Int, d: EpgData) {
        f.parentFile?.mkdirs()
        val tmp = File(f.path + ".tmp")
        // guia gravado comprimido e cifrado
        DataOutputStream(GZIPOutputStream(com.iptv.player4k.security.Crypto.encryptingStream(context, tmp.outputStream().buffered()))).use { o ->
            o.writeInt(VERSION); o.writeInt(sig); o.writeLong(d.updatedAt)
            o.writeInt(d.byId.size)
            d.byId.forEach { (id, list) ->
                o.writeUTF(id)
                o.writeInt(list.size)
                list.forEach { p ->
                    o.writeLong(p.start); o.writeLong(p.stop)
                    o.writeUTF(p.title.take(300)); o.writeUTF(p.desc.orEmpty()); o.writeByte(p.flags)
                }
            }
            o.writeInt(d.nameIndex.size)
            d.nameIndex.forEach { (k, v) -> o.writeUTF(k); o.writeUTF(v) }
            o.writeInt(d.icons.size)
            d.icons.forEach { (k, v) -> o.writeUTF(k); o.writeUTF(v) }
        }
        if (!tmp.renameTo(f)) { tmp.copyTo(f, true); tmp.delete() }
    }

    private fun readCache(f: File, sig: Int): EpgData? {
        if (!f.exists()) return null
        return runCatching {
            DataInputStream(GZIPInputStream(com.iptv.player4k.security.Crypto.decryptingStream(context, f.inputStream().buffered()))).use { i ->
                if (i.readInt() != VERSION || i.readInt() != sig) return null
                val updated = i.readLong()
                val n = i.readInt()
                val byId = HashMap<String, List<Programme>>(n)
                repeat(n) {
                    val id = i.readUTF()
                    val c = i.readInt()
                    byId[id] = List(c) {
                        val s = i.readLong(); val e = i.readLong()
                        Programme(s, e, i.readUTF(), i.readUTF().ifEmpty { null }, i.readByte().toInt())
                    }
                }
                val m = i.readInt()
                val names = HashMap<String, String>(m)
                repeat(m) { names[i.readUTF()] = i.readUTF() }
                val ic = i.readInt()
                val icons = HashMap<String, String>(ic)
                repeat(ic) { icons[i.readUTF()] = i.readUTF() }
                EpgData(byId, names, updated, icons)
            }
        }.getOrNull()
    }

    fun deleteCache(p: Playlist) {
        File(context.filesDir, "epg/${p.id}.bin").delete()
        File(context.filesDir, "epg/${p.id}.fail").delete()
    }

    companion object {
        private val memo = java.util.concurrent.ConcurrentHashMap<String, EpgData>()
        private const val VERSION = 6
        /** muda quando a lista abaixo muda (refaz o guia guardado) */
        private const val FALLBACK_REV = 1
        /** programa de 12 h ou mais numa fonte pública = "bloco" sem programação real */
        private const val FALLBACK_MAX_LEN = 12 * 60 * 60 * 1000L

        /**
         * Guias públicos do Brasil (XMLTV gratuito), usados só para canais que o guia da lista
         * não cobre. Ordem: maior cobertura primeiro; para quando todos os canais tiverem guia.
         */
        val FALLBACK = listOf(
            "https://www.open-epg.com/files/brazil1.xml.gz",
            "https://epgshare01.online/epgshare01/epg_ripper_BR1.xml.gz",
            "https://www.open-epg.com/files/brazil3.xml.gz",
            "https://www.open-epg.com/files/brazil4.xml.gz",
            "https://www.open-epg.com/files/brazil2.xml.gz",
            "https://epgshare01.online/epgshare01/epg_ripper_BR2.xml.gz",
            "https://i.mjh.nz/PlutoTV/br.xml.gz",
        )
        private const val TTL = 12 * 60 * 60 * 1000L
        /** depois de uma falha, espera isto antes de tentar baixar o guia de novo sozinho */
        private const val RETRY_MS = 30 * 60 * 1000L
        private const val BEFORE = 3 * 60 * 60 * 1000L
        private const val AFTER = 36 * 60 * 60 * 1000L
    }
}
