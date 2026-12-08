package com.iptv.player4k.data

import android.content.Context
import com.iptv.player4k.security.Crypto
import com.iptv.player4k.security.Pin
import org.json.JSONArray
import org.json.JSONObject

/** Posição salva de um filme/episódio. */
class Progress(
    val url: String,
    val position: Long,
    val duration: Long,
    val updatedAt: Long,
    val kind: ContentKind,
    val refId: String?,
    val title: String,
) {
    val fraction: Float get() = if (duration > 0) (position.toFloat() / duration).coerceIn(0f, 1f) else 0f
    val inProgress: Boolean get() = position > 15_000 && fraction < 0.95f
}

/** Persistência simples (SharedPreferences) de listas, favoritos, recentes e ajustes. */
class PlaylistStore(context: Context) {
    private val ctx = context.applicationContext
    private val prefs = ctx.getSharedPreferences("iptv_store", Context.MODE_PRIVATE)

    /** Listas (com servidor, usuário e senha) ficam cifradas com a chave do Keystore. */
    fun playlists(): List<Playlist> {
        val raw = prefs.getString(K_PLAYLISTS, null) ?: return emptyList()
        val json = runCatching { Crypto.decryptString(ctx, raw) }.getOrElse { return emptyList() }
        val arr = runCatching { JSONArray(json) }.getOrElse { JSONArray() }
        val list = (0 until arr.length()).mapNotNull { runCatching { Playlist.fromJson(arr.getJSONObject(it)) }.getOrNull() }
        // migração: dados da versão anterior estavam sem criptografia
        if (!Crypto.isEncrypted(raw) && list.isNotEmpty()) write(list)
        return list
    }

    fun save(p: Playlist) {
        val list = playlists().toMutableList()
        val i = list.indexOfFirst { it.id == p.id }
        if (i >= 0) list[i] = p else list += p
        write(list)
    }

    fun delete(id: String) {
        write(playlists().filterNot { it.id == id })
        prefs.edit().remove("fav_$id").remove("rec_$id").remove("prog_$id").remove("my_$id").remove("lock_$id").remove("acc_$id").apply()
        if (selectedId == id) selectedId = null
    }

    private fun write(list: List<Playlist>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        val enc = runCatching { Crypto.encryptString(ctx, arr.toString()) }.getOrNull() ?: return
        prefs.edit().putString(K_PLAYLISTS, enc).apply()
    }

    var selectedId: String?
        get() = prefs.getString(K_SELECTED, null)
        set(v) = prefs.edit().putString(K_SELECTED, v).apply()

    fun selected(): Playlist? {
        val all = playlists()
        return all.firstOrNull { it.id == selectedId } ?: all.firstOrNull()
    }

    // ---- validade da assinatura (último valor lido do painel) ----
    fun account(id: String): AccountInfo? = getSecure("acc_$id")?.let { AccountInfo.fromJson(it) }
    fun saveAccount(id: String, info: AccountInfo) = putSecure("acc_$id", info.toJson())

    // ---- valores cifrados (contêm URLs com usuário/senha) ----
    private fun getSecure(key: String): String? {
        val raw = runCatching { prefs.getString(key, null) }.getOrNull() ?: return null
        return runCatching { Crypto.decryptString(ctx, raw) }.getOrNull()
    }

    private fun putSecure(key: String, value: String) {
        // Keystore com defeito (TV Box): não derruba o app; o valor só não é salvo
        val enc = runCatching { Crypto.encryptString(ctx, value) }.getOrNull() ?: return
        prefs.edit().putString(key, enc).apply()
    }

    private fun readList(key: String): List<String> {
        // versões anteriores guardavam favoritos como StringSet sem criptografia
        val legacy = runCatching { prefs.getStringSet(key, null) }.getOrNull()
        if (legacy != null) {
            prefs.edit().remove(key).apply()
            writeList(key, legacy.toList())
            return legacy.toList()
        }
        val arr = runCatching { JSONArray(getSecure(key) ?: "[]") }.getOrElse { JSONArray() }
        return (0 until arr.length()).map { arr.getString(it) }
    }

    private fun writeList(key: String, list: List<String>) {
        val arr = JSONArray()
        list.forEach { arr.put(it) }
        putSecure(key, arr.toString())
    }

    // ---- Perfis ----
    /** Todos os perfis; o principal sempre existe e vem primeiro. */
    fun profiles(): List<Profile> {
        // a lista é decifrada uma vez e reaproveitada enquanto o dado salvo não muda
        // (o perfil atual é consultado várias vezes por tela; decifrar toda vez pesava em TV Box)
        val raw = runCatching { prefs.getString(K_PROFILES, null) }.getOrNull()
        profilesMemo?.let { (r, list) -> if (r == raw) return list }
        val saved = Profile.listFromJson(getSecure(K_PROFILES))
        val main = saved.firstOrNull { it.id == Profile.MAIN_ID }
            ?: Profile(Profile.MAIN_ID, "Principal", Profile.COLORS[0], false)
        val list = listOf(main) + saved.filter { it.id != Profile.MAIN_ID }
        // dado ilegível não entra no cache (o próximo acesso tenta decifrar de novo)
        if (raw == null || saved.isNotEmpty()) profilesMemo = raw to list
        return list
    }

    fun saveProfile(p: Profile) {
        val list = profiles().toMutableList()
        val i = list.indexOfFirst { it.id == p.id }
        if (i >= 0) list[i] = p else list += p
        putSecure(K_PROFILES, Profile.listToJson(list))
        if (p.id == prefs.getString(K_PROFILE, Profile.MAIN_ID).orEmpty()) prefs.edit().putBoolean(K_CUR_KIDS, p.kids).apply()
    }

    /** Apaga o perfil e os dados dele (favoritos, recentes, progresso, minha lista). */
    fun deleteProfile(id: String) {
        if (id == Profile.MAIN_ID) return
        putSecure(K_PROFILES, Profile.listToJson(profiles().filter { it.id != id }))
        val e = prefs.edit()
        prefs.all.keys.filter { it.endsWith("~$id") }.forEach { e.remove(it) }
        if (currentProfileId == id) e.putString(K_PROFILE, Profile.MAIN_ID).putBoolean(K_CUR_KIDS, false)
        e.apply()
    }

    var currentProfileId: String
        get() = prefs.getString(K_PROFILE, Profile.MAIN_ID).orEmpty()
            .takeIf { id -> id == Profile.MAIN_ID || profiles().any { it.id == id } || kidsFailSafe() } ?: Profile.MAIN_ID
        set(v) = prefs.edit().putString(K_PROFILE, v)
            .putBoolean(K_CUR_KIDS, profiles().firstOrNull { it.id == v }?.kids == true).apply()

    val currentProfile: Profile
        get() = currentProfileId.let { id ->
            profiles().firstOrNull { it.id == id }
                // perfis ilegíveis (chave perdida) com o KIDS em uso: continua restrito, nunca vira o Principal
                ?: if (kidsFailSafe()) Profile(id, "KIDS", Profile.COLORS[0], true) else profiles().first()
        }

    /** O perfil em uso era KIDS, mas a lista de perfis (cifrada) não pôde ser lida. */
    private fun kidsFailSafe(): Boolean {
        val id = prefs.getString(K_PROFILE, Profile.MAIN_ID).orEmpty()
        if (id == Profile.MAIN_ID || profiles().any { it.id == id }) return false
        // era KIDS (marca simples) ou a lista de perfis existe mas não pôde ser decifrada: falha no lado seguro
        return prefs.getBoolean(K_CUR_KIDS, false) || (prefs.contains(K_PROFILES) && getSecure(K_PROFILES) == null)
    }

    /** Dados por perfil: o principal mantém as chaves antigas; os outros ganham "~id". */
    private fun scoped(key: String): String =
        scopedFor(key, prefs.getString(K_PROFILE, Profile.MAIN_ID).orEmpty())

    /** Mesma regra para um perfil qualquer (tela "Quem está assistindo?" mostra o que cada um assiste). */
    private fun scopedFor(key: String, profileId: String): String = if (profileId.isEmpty()) key else "$key~$profileId"

    // ---- Limpar dados do perfil em uso (todas as listas) ----
    /** Chaves "<base><playlist>" do perfil atual (o principal não tem "~"). */
    private fun profileKeys(base: String): List<String> {
        val cur = prefs.getString(K_PROFILE, Profile.MAIN_ID).orEmpty()
        return prefs.all.keys.filter { k ->
            k.startsWith(base) && (if (cur.isEmpty()) '~' !in k else k.endsWith("~$cur"))
        }
    }

    private fun clearKeys(base: String): Int {
        val keys = profileKeys(base)
        val e = prefs.edit()
        keys.forEach { e.remove(it) }
        e.apply()
        return keys.size
    }

    fun clearFavorites() = clearKeys("fav_")
    fun clearRecents() = clearKeys("rec_")
    fun clearProgress() = clearKeys("prog_")

    // ---- Favoritos ----
    fun favorites(playlistId: String): Set<String> = readList(scoped("fav_$playlistId")).toSet()
    fun favoritesOf(profileId: String, playlistId: String): Set<String> = readList(scopedFor("fav_$playlistId", profileId)).toSet()

    /** @return true se passou a ser favorito. */
    fun toggleFavorite(playlistId: String, url: String): Boolean {
        val set = favorites(playlistId).toMutableSet()
        val added = if (url in set) { set.remove(url); false } else { set.add(url); true }
        writeList(scoped("fav_$playlistId"), set.toList())
        return added
    }

    // ---- Recentes ----
    fun recents(playlistId: String): List<String> = readList(scoped("rec_$playlistId"))
    fun recentsOf(profileId: String, playlistId: String): List<String> = readList(scopedFor("rec_$playlistId", profileId))

    fun addRecent(playlistId: String, url: String) {
        val list = recents(playlistId).toMutableList()
        list.remove(url)
        list.add(0, url)
        writeList(scoped("rec_$playlistId"), list.take(MAX_RECENTS))
    }

    // ---- Progresso de filmes/séries ----
    fun progressMap(playlistId: String): Map<String, Progress> = readProgress(scoped("prog_$playlistId"))
    fun progressMapOf(profileId: String, playlistId: String): Map<String, Progress> =
        readProgress(scopedFor("prog_$playlistId", profileId))

    private fun readProgress(key: String): Map<String, Progress> {
        val o = runCatching { JSONObject(getSecure(key) ?: "{}") }.getOrElse { JSONObject() }
        val out = HashMap<String, Progress>()
        o.keys().forEach { url ->
            val e = o.optJSONObject(url) ?: return@forEach
            out[url] = Progress(
                url, e.optLong("p"), e.optLong("d"), e.optLong("t"),
                runCatching { ContentKind.valueOf(e.optString("k")) }.getOrDefault(ContentKind.MOVIE),
                e.optString("r").ifEmpty { null }, e.optString("n"),
            )
        }
        return out
    }

    fun progress(playlistId: String, url: String): Progress? = progressMap(playlistId)[url]

    fun saveProgress(playlistId: String, p: Progress) {
        val all = progressMap(playlistId).toMutableMap()
        all[p.url] = p
        val keep = all.values.sortedByDescending { it.updatedAt }.take(MAX_PROGRESS)
        val o = JSONObject()
        keep.forEach {
            o.put(it.url, JSONObject().put("p", it.position).put("d", it.duration).put("t", it.updatedAt)
                .put("k", it.kind.name).put("r", it.refId ?: "").put("n", it.title))
        }
        putSecure(scoped("prog_$playlistId"), o.toString())
    }

    fun removeProgress(playlistId: String, url: String) {
        val o = runCatching { JSONObject(getSecure(scoped("prog_$playlistId")) ?: "{}") }.getOrElse { JSONObject() }
        o.remove(url)
        putSecure(scoped("prog_$playlistId"), o.toString())
    }

    // ---- Minha lista (filmes "m:<id>" e séries "s:<id>") ----
    fun myList(playlistId: String): Set<String> =
        prefs.getStringSet(scoped("my_$playlistId"), emptySet())?.toSet() ?: emptySet()
    fun myListOf(profileId: String, playlistId: String): Set<String> =
        prefs.getStringSet(scopedFor("my_$playlistId", profileId), emptySet())?.toSet() ?: emptySet()

    fun toggleMyList(playlistId: String, key: String): Boolean {
        val set = myList(playlistId).toMutableSet()
        val added = if (key in set) { set.remove(key); false } else { set.add(key); true }
        prefs.edit().putStringSet(scoped("my_$playlistId"), set).apply()
        return added
    }

    // ---- Ajustes do player ----
    var forceMaxQuality: Boolean
        get() = prefs.getBoolean("set_force_max", false)
        set(v) = prefs.edit().putBoolean("set_force_max", v).apply()

    /** Mesmo canal em SD/HD/FHD/4K na lista: toca a melhor versão que o aparelho aguenta. */
    var autoBestVersion: Boolean
        get() = prefs.getBoolean("set_best_version", true)
        set(v) = prefs.edit().putBoolean("set_best_version", v).apply()

    /** Velocidade medida pelo player na última vez (bits/s): o próximo canal já começa nessa qualidade. */
    /** Completa o guia com fontes públicas do Brasil para os canais que ficaram sem programação. */
    var autoEpg: Boolean
        get() = prefs.getBoolean("set_auto_epg", true)
        set(v) = prefs.edit().putBoolean("set_auto_epg", v).apply()

    /** Dias entre as atualizações automáticas da lista (ver [AutoRefresh]). */
    var listRefreshDays: Int
        get() = AutoRefresh.normalize(prefs.getInt("set_list_refresh", AutoRefresh.DEFAULT))
        set(v) = prefs.edit().putInt("set_list_refresh", AutoRefresh.normalize(v)).apply()

    var lastBitrate: Long
        get() = prefs.getLong("player_bitrate", 0L)
        set(v) = prefs.edit().putLong("player_bitrate", v).apply()

    // ---- Legendas, áudio e imagem ----
    /** Liga sozinha a legenda em português quando o conteúdo tiver uma. */
    var subtitleAuto: Boolean
        get() = prefs.getBoolean("set_sub_auto", true)
        set(v) = prefs.edit().putBoolean("set_sub_auto", v).apply()

    /** 0 pequena, 1 normal, 2 grande, 3 muito grande */
    var subtitleSize: Int
        get() = prefs.getInt("set_sub_size", 1)
        set(v) = prefs.edit().putInt("set_sub_size", v).apply()

    /** 0 sem fundo (contorno), 1 faixa escura, 2 caixa preta */
    var subtitleBg: Int
        get() = prefs.getInt("set_sub_bg", 0)
        set(v) = prefs.edit().putInt("set_sub_bg", v).apply()

    /** Áudio preferido: "pt" (português/dublado), "orig" (original), ou um idioma ("en", "es"…). */
    var audioPref: String
        get() = prefs.getString("set_audio_pref", "pt") ?: "pt"
        set(v) = prefs.edit().putString("set_audio_pref", v).apply()

    /** 0 desligado, 1 leve, 2 forte */
    var enhanceLevel: Int
        get() = prefs.getInt("set_enhance", 1)
        set(v) = prefs.edit().putInt("set_enhance", v).apply()

    /** O aparelho falhou com o filtro de imagem: fica desligado (até a pessoa ligar de novo). */
    var enhanceBroken: Boolean
        get() = prefs.getBoolean("set_enhance_broken", false)
        set(v) = prefs.edit().putBoolean("set_enhance_broken", v).apply()

    var largeBuffer: Boolean
        get() = prefs.getBoolean("set_large_buffer", false)
        set(v) = prefs.edit().putBoolean("set_large_buffer", v).apply()

    /** 0 pequeno, 1 normal, 2 grande, 3 muito grande (quem tinha "Buffer maior" ligado começa no grande). */
    var bufferLevel: Int
        get() = prefs.getInt("set_buffer_level", if (largeBuffer) 2 else 1)
        set(v) = prefs.edit().putInt("set_buffer_level", v).apply()

    /** Decodificação de vídeo: 0 automática, 1 hardware, 2 software. */
    var decoderMode: Int
        get() = prefs.getInt("set_decoder", 0)
        set(v) = prefs.edit().putInt("set_decoder", v).apply()

    var matchDisplayMode: Boolean
        get() = prefs.getBoolean("set_match_display", false)
        set(v) = prefs.edit().putBoolean("set_match_display", v).apply()

    /** TV na mesma taxa do canal (25/50 → 50 Hz, 29,97/59,94 → 59,94 Hz…): movimento sem trancos. */
    var matchFrameRate: Boolean
        get() = prefs.getBoolean("set_match_fps", true)
        set(v) = prefs.edit().putBoolean("set_match_fps", v).apply()

    /** Tela inicial: rodapé "Eventos esportivos" (ao vivo e próximos). */
    var homeShowSports: Boolean
        get() = prefs.getBoolean("set_home_sports", true)
        set(v) = prefs.edit().putBoolean("set_home_sports", v).apply()

    /** Tela inicial: fileira "Adicionados recentemente" (filmes e séries). */
    var homeShowRecent: Boolean
        get() = prefs.getBoolean("set_home_recent", true)
        set(v) = prefs.edit().putBoolean("set_home_recent", v).apply()

    // ---- Canais do YouTube (valem para todas as listas; perfis/regras dos pais filtram) ----
    /** Na primeira vez entram os canais sugeridos (24 h, gratuitos); o usuário pode remover. */
    fun youtubeChannels(): List<YouTube.Entry> {
        if (!prefs.getBoolean("yt_seeded", false)) {
            prefs.edit().putBoolean("yt_seeded", true).apply()
            setYoutubeChannels(YouTube.SUGGESTED)
            return YouTube.SUGGESTED
        }
        return YouTube.fromJson(getSecure("yt_channels"))
    }

    fun setYoutubeChannels(list: List<YouTube.Entry>) {
        putSecure("yt_channels", YouTube.toJson(list))
        prefs.edit().putLong("yt_version", System.nanoTime()).apply()
    }

    /** Muda a cada alteração da lista do YouTube (a tela inicial recarrega os canais). */
    val youtubeVersion: Long get() = prefs.getLong("yt_version", 0L)

    /** Ao abrir o app, começa a tocar o último canal ao vivo assistido. */
    var startLastChannel: Boolean
        get() = prefs.getBoolean("set_start_last", false)
        set(v) = prefs.edit().putBoolean("set_start_last", v).apply()

    /** destino das gravações: "" = automático, "dir:…" ou "tree:…" (ver Recordings) */
    var recordDest: String
        get() = prefs.getString("rec_dest", "") ?: ""
        set(v) = prefs.edit().putString("rec_dest", v).apply()

    var pipEnabled: Boolean
        get() = prefs.getBoolean("set_pip", true)
        set(v) = prefs.edit().putBoolean("set_pip", v).apply()

    /** 0 = DNS da operadora; 1.. = provedores de DNS seguro (ver Http.providers). */
    var dnsMode: Int
        get() = prefs.getInt("set_dns", 0)
        set(v) = prefs.edit().putInt("set_dns", v).apply()

    /** Impede capturas/gravação de tela do app (FLAG_SECURE). */
    var secureScreen: Boolean
        get() = prefs.getBoolean("set_secure_screen", false)
        set(v) = prefs.edit().putBoolean("set_secure_screen", v).apply()

    // ---- Controle dos pais ----
    // O hash do PIN (com sal) fica cifrado com a chave do Keystore: copiar o arquivo do app
    // para outro aparelho não permite testar PINs fora dele. "pin" = formato antigo (só hash).
    val hasPin: Boolean get() = prefs.contains(K_PIN_SECURE) || !prefs.getString("pin", null).isNullOrEmpty()

    /**
     * Confere o PIN. Depois de [PIN_FREE_TRIES] erros seguidos, bloqueia por 30 s, dobrando a cada
     * novo erro (até 15 min) — inclusive se o app for fechado e aberto de novo.
     */
    fun checkPin(pin: String): Boolean {
        val stored = if (prefs.contains(K_PIN_SECURE)) getSecure(K_PIN_SECURE) else prefs.getString("pin", null)
        val ok = verifyWithLockout(pin, stored, "")
        // migra o formato antigo para o cifrado
        if (ok && !prefs.contains(K_PIN_SECURE)) setPin(pin)
        return ok
    }

    /** Tempo que falta do bloqueio por erros (0 = pode tentar). Resiste a reinício e a mudar o relógio. */
    fun pinLockRemainingMs(): Long = lockRemaining("")

    /**
     * Remover/trocar o PIN dos pais: aceita o PIN atual ou o PIN de recuperação ([RECOVERY_PIN]),
     * para quem esqueceu. Só vale para remover/trocar — não libera conteúdo bloqueado.
     */
    fun checkPinForRemoval(pin: String): Boolean {
        // o código de recuperação também respeita o bloqueio por tentativas (não serve para "chutar")
        if (lockRemaining("") > 0) return false
        if (pin == RECOVERY_PIN) {
            prefs.edit().remove(K_PIN_FAILS).remove(K_PIN_LOCK).remove(K_PIN_LOCK_WALL).apply()
            return true
        }
        return checkPin(pin)
    }

    /** Confere [pin] contra [stored]; erros seguidos bloqueiam (contadores separados por [tag]). */
    private fun verifyWithLockout(pin: String, stored: String?, tag: String): Boolean {
        if (lockRemaining(tag) > 0) return false
        val ok = Pin.verify(pin, stored)
        val fk = K_PIN_FAILS + tag; val lk = K_PIN_LOCK + tag; val wk = K_PIN_LOCK_WALL + tag
        if (ok) {
            prefs.edit().remove(fk).remove(lk).remove(wk).apply()
        } else {
            // erros antigos "esfriam": 1 h sem errar zera a contagem (não pune um engano isolado dias depois)
            val lastK = K_PIN_FAILS + "_t" + tag
            val now = System.currentTimeMillis()
            val last = prefs.getLong(lastK, 0L)
            val prev = if (last == 0L || now - last !in 0..3_600_000L) 0 else prefs.getInt(fk, 0)
            val fails = prev + 1
            val e = prefs.edit().putInt(fk, fails).putLong(lastK, now)
            if (fails >= PIN_FREE_TRIES) {
                val wait = (30_000L shl (fails - PIN_FREE_TRIES).coerceAtMost(5)).coerceAtMost(15 * 60_000L)
                e.putLong(lk, android.os.SystemClock.elapsedRealtime() + wait)
                e.putLong(wk, System.currentTimeMillis() + wait)
            }
            e.apply()
        }
        return ok
    }

    private fun lockRemaining(tag: String): Long {
        val lockMono = prefs.getLong(K_PIN_LOCK + tag, 0L)
        if (lockMono == 0L) return 0L
        val max = 15 * 60_000L
        val el = android.os.SystemClock.elapsedRealtime()
        // mesmo boot (o relógio monotônico só cresce): ignora mudanças no relógio do aparelho
        if (el >= lockMono - max) return (lockMono - el).coerceIn(0L, max)
        // o aparelho reiniciou: usa o relógio de parede
        return (prefs.getLong(K_PIN_LOCK_WALL + tag, 0L) - System.currentTimeMillis()).coerceIn(0L, max)
    }

    // ---- Senha de cada perfil ("Bloquear perfil") ----
    private fun profilePinKey(id: String) = keyFor("ppin", id)

    fun profileLocked(id: String): Boolean = prefs.contains(profilePinKey(id))

    fun setProfilePin(id: String, pin: String?) {
        val tag = "~p~$id"
        val e = prefs.edit().remove(K_PIN_FAILS + tag).remove(K_PIN_LOCK + tag).remove(K_PIN_LOCK_WALL + tag)
        if (pin == null) e.remove(profilePinKey(id)).apply()
        else { e.apply(); putSecure(profilePinKey(id), Pin.hash(pin)) }
    }

    fun checkProfilePin(id: String, pin: String): Boolean =
        verifyWithLockout(pin, getSecure(profilePinKey(id)), "~p~$id")

    fun profilePinLockRemainingMs(id: String): Long = lockRemaining("~p~$id")

    /** Chave de um ajuste de um perfil: o principal usa a chave antiga, os outros ganham "~id". */
    private fun keyFor(base: String, profileId: String) = if (profileId.isEmpty()) base else "$base~$profileId"

    fun setPin(pin: String?) {
        val e = prefs.edit().remove("pin").remove(K_PIN_FAILS).remove(K_PIN_LOCK).remove(K_PIN_LOCK_WALL)
        if (pin == null) e.remove(K_PIN_SECURE).apply()
        else { e.apply(); putSecure(K_PIN_SECURE, Pin.hash(pin)) }
    }

    /** Idade máxima permitida (0 = Livre … 18 = sem limite). */
    var maxAge: Int
        get() = maxAgeOf(currentProfileId)
        set(v) = setMaxAgeOf(currentProfileId, v)

    var autoLockAdult: Boolean
        get() = adultLockOf(currentProfileId)
        set(v) = setAdultLockOf(currentProfileId, v)

    var unratedLock: Boolean
        get() = unratedLockOf(currentProfileId)
        set(v) = setUnratedLockOf(currentProfileId, v)

    /** Pedir o PIN para filme/série sem classificação informada (padrão: ligado). */
    fun unratedLockOf(profileId: String): Boolean = prefs.getBoolean(keyFor("par_unrated", profileId), true)
    fun setUnratedLockOf(profileId: String, v: Boolean) = prefs.edit().putBoolean(keyFor("par_unrated", profileId), v).apply()

    // Controle dos pais de cada perfil (classificação, adulto e grupos)
    fun maxAgeOf(profileId: String): Int = prefs.getInt(keyFor("par_max_age", profileId), 18)
    fun setMaxAgeOf(profileId: String, v: Int) = prefs.edit().putInt(keyFor("par_max_age", profileId), v).apply()
    fun adultLockOf(profileId: String): Boolean = prefs.getBoolean(keyFor("par_adult", profileId), true)
    fun setAdultLockOf(profileId: String, v: Boolean) = prefs.edit().putBoolean(keyFor("par_adult", profileId), v).apply()
    fun lockedGroupsOf(profileId: String, playlistId: String): Set<String> =
        prefs.getStringSet(keyFor("lock_$playlistId", profileId), emptySet())?.toSet() ?: emptySet()
    fun setLockedGroupsOf(profileId: String, playlistId: String, groups: Set<String>) =
        prefs.edit().putStringSet(keyFor("lock_$playlistId", profileId), groups).apply()

    /** Pede o PIN para adicionar/editar/excluir listas (protege servidor, usuário e senha). */
    var protectLists: Boolean
        get() = prefs.getBoolean("par_protect_lists", true)
        set(v) = prefs.edit().putBoolean("par_protect_lists", v).apply()

    fun lockedGroups(playlistId: String): Set<String> = lockedGroupsOf(currentProfileId, playlistId)

    // ---- Conteúdo liberado por perfil (perfis adicionados; o Principal vê tudo) ----
    /** O que o perfil pode assistir nesta lista (vazio se o responsável ainda não escolheu). */
    fun accessOf(profileId: String, playlistId: String): ProfileAccess {
        val key = "pacc_$playlistId~$profileId"
        val raw = runCatching { prefs.getString(key, null) }.getOrNull() ?: return ProfileAccess.EMPTY
        // consultado a cada troca de canal no player: decifra só quando o dado salvo muda
        accessMemo[key]?.let { (r, a) -> if (r == raw) return a }
        val a = ProfileAccess.fromJson(getSecure(key))
        accessMemo[key] = raw to a
        return a
    }

    fun setAccessOf(profileId: String, playlistId: String, access: ProfileAccess) {
        if (profileId == Profile.MAIN_ID) return
        putSecure("pacc_$playlistId~$profileId", access.toJson())
    }

    /** Restrição do perfil em uso; null = perfil Principal (sem restrição de conteúdo). */
    fun currentAccess(playlistId: String): ProfileAccess? {
        val id = currentProfileId
        return if (id == Profile.MAIN_ID) null else accessOf(id, playlistId)
    }

    fun setLockedGroups(playlistId: String, groups: Set<String>) = setLockedGroupsOf(currentProfileId, playlistId, groups)

    // ---- Multi-tela ----
    fun multiViewSlots(): List<String> =
        (getSecure("mv_slots") ?: "").split('\n').map { it.trim() }.let { l -> List(4) { l.getOrElse(it) { "" } } }

    fun setMultiViewSlots(urls: List<String>) =
        putSecure("mv_slots", urls.joinToString("\n"))

    var resizeMode: Int
        get() = prefs.getInt("set_resize", 0)
        set(v) = prefs.edit().putInt("set_resize", v).apply()

    companion object {
        private const val K_PIN_SECURE = "pin_s"
        private const val K_PIN_FAILS = "pin_fails"
        private const val K_PIN_LOCK = "pin_lock"
        private const val K_PIN_LOCK_WALL = "pin_lock_wall"
        const val PIN_FREE_TRIES = 5
        /** PIN de recuperação (esqueci o PIN): só remove/troca o PIN dos pais. */
        const val RECOVERY_PIN = "8888"
        /** perfis já decifrados, junto do texto cifrado de onde vieram */
        @Volatile private var profilesMemo: Pair<String?, List<Profile>>? = null
        private val accessMemo = java.util.concurrent.ConcurrentHashMap<String, Pair<String, ProfileAccess>>()
        /** Cópia simples (não cifrada) de "o perfil em uso é KIDS", para falhar no lado seguro. */
        private const val K_CUR_KIDS = "profile_cur_kids"
        private const val K_PLAYLISTS = "playlists"
        private const val K_PROFILES = "profiles"
        private const val K_PROFILE = "profile_cur"
        private const val K_SELECTED = "selected"
        private const val MAX_RECENTS = 40
        private const val MAX_PROGRESS = 200
    }
}
