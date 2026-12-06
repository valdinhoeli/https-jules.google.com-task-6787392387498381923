package com.iptv.player4k.security

import com.iptv.player4k.util.Text

/** Classificação indicativa (padrão brasileiro: L, 10, 12, 14, 16, 18). */
object AgeRating {
    val LEVELS = intArrayOf(0, 10, 12, 14, 16, 18)

    private val adultRe = Regex(
        """(?<![a-z0-9])(adult[oa]?s?|adult[s]?|xxx|porn[oô]?s?|erotic[oa]?s?|sexy|playboy|hentai|onlyfans|for adults|\+ ?18|18 ?\+)(?![a-z0-9])"""
    )

    /** Só para nomes de GRUPO: "Hot", "Canais Hot", "Privê"… ("Hot Wheels" é exceção). */
    private val adultGroupRe = Regex("""(?<![a-z0-9])(hot|prive|privee|brasileirinhas|venus|x-rated|sex|sexo)(?![a-z0-9])""")
    private val notAdult = Regex("""(?<![a-z0-9])(hot wheels|hotwheels|hot dog|hotel)(?![a-z0-9])""")
    /** Nomes de canal/título claramente adultos (sem "hot" solto: "Hot Wheels", "Hot Ones"…). */
    private val adultNameRe = Regex("""(?<![a-z0-9])(brasileirinhas|sexy hot|sextreme|venus|private|prive|x-rated)(?![a-z0-9])""")

    /** Respostas já calculadas: a lista tem poucos grupos repetidos em milhares de canais. */
    private val adultMemo = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    /** Grupo/categoria com conteúdo adulto ("Adultos", "XXX", "+18"…). */
    fun isAdult(group: String?): Boolean {
        if (group.isNullOrBlank()) return false
        adultMemo[group]?.let { return it }
        val g = Text.normalize(group)
        val r = adultRe.containsMatchIn(g) || (adultGroupRe.containsMatchIn(g) && !notAdult.containsMatchIn(g))
        if (adultMemo.size < 20_000) adultMemo[group] = r
        return r
    }

    private val adultNameMemo = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    /** Nome de canal/título adulto ("Brasileirinhas XXX", "Canal Erótico +18", "Playboy TV"). */
    fun isAdultName(name: String?): Boolean {
        if (name.isNullOrBlank()) return false
        adultNameMemo[name]?.let { return it }
        val n = Text.normalize(name)
        val r = adultRe.containsMatchIn(n) || adultNameRe.containsMatchIn(n)
        if (adultNameMemo.size < 100_000) adultNameMemo[name] = r
        return r
    }

    /** Código de classificação no começo do texto ("TV-MA-LV", "Rated R", "L - Livre", "PG-13"). */
    private val codeRe = Regex(
        """^(TV-?MA|NC-?17|PG-?13|TV-?14|TV-?PG|TV-?Y7|TV-?Y|TV-?G|LIVRE|PG|AL|ER|XXX|X|R|G|U|L)(?![A-Z0-9])"""
    )

    /** Converte classificações comuns (BR, EUA, TV) para idade. */
    fun parse(raw: String?): Int? {
        val s = raw?.let { Text.normalize(it) }?.uppercase()
            ?.replace(Regex("""\b(ANOS|RATED|CLASSIFICACAO|INDICATIVA|IDADE|AGE)\b"""), " ")
            ?.replace(Regex("""\s+"""), " ")?.trim() ?: return null
        if (s.isEmpty()) return null
        if (s == "0" || s == "0+") return 0
        codeRe.find(s)?.let { m ->
            return when (m.value.replace("-", "")) {
                "L", "LIVRE", "AL", "ER", "G", "TVG", "TVY", "U" -> 0
                "TVY7", "PG", "TVPG" -> 10
                "PG13", "TV14" -> 14
                "R", "TVMA" -> 16
                else -> 18 // NC-17, X, XXX
            }
        }
        // 1 ou 2 dígitos soltos ("16", "+16", "A16"); um ano ("2023") não é classificação
        val n = Regex("""(?<!\d)(\d{1,2})(?!\d)""").find(s)?.groupValues?.get(1)?.toIntOrNull() ?: return null
        return when {
            n <= 0 -> 0
            n <= 10 -> 10
            n <= 12 -> 12
            n <= 14 -> 14
            n <= 16 -> 16
            else -> 18
        }
    }

    private val titleTag = Regex(
        """[\[(]\s*\+?\s*(L|10|12|14|16|18)\s*\+?\s*(?:anos)?\s*[)\]]|(?<![\d.])\+\s?(10|12|14|16|18)(?!\d)|(?<![\d.])(10|12|14|16|18)\s?\+(?!\d)""",
        RegexOption.IGNORE_CASE,
    )

    /** Classificação escrita no nome: "Filme [16]", "Filme (14+)", "Filme +16", "Filme 16+". */
    fun fromTitle(name: String?): Int? {
        if (name.isNullOrBlank()) return null
        // toda marca de classificação no nome tem "[", "(" ou "+": sem eles, nem roda a regex
        if (name.none { it == '[' || it == '(' || it == '+' }) return null
        val m = titleTag.find(name) ?: return null
        val v = m.groupValues.drop(1).firstOrNull { it.isNotEmpty() } ?: return null
        return parse(v)
    }

    fun label(age: Int): String = if (age <= 0) "L" else age.toString()

    /** Cores oficiais da classificação indicativa brasileira. */
    fun color(age: Int): Int = when {
        age <= 0 -> 0xFF0C9447.toInt()
        age <= 10 -> 0xFF0F7DC2.toInt()
        age <= 12 -> 0xFFE8B500.toInt()
        age <= 14 -> 0xFFE67824.toInt()
        age <= 16 -> 0xFFDB2827.toInt()
        else -> 0xFF1D1815.toInt()
    }

    fun name(age: Int): String = if (age <= 0) "Livre" else "$age anos"
}

/** Regras de bloqueio do controle dos pais. */
class ParentalRules(
    val enabled: Boolean,
    val maxAge: Int,
    val autoLockAdult: Boolean,
    val lockedGroups: Set<String>,
    /** "Pedir PIN para títulos sem classificação" (na hora do play; as listas continuam mostrando) */
    val blockUnrated: Boolean = false,
) {
    private fun adult(group: String?, name: String?) = AgeRating.isAdult(group) || AgeRating.isAdultName(name)

    /** Idade efetiva: a informada, a escrita no nome ou 18 para categoria/nome adulto. */
    fun effectiveAge(age: Int?, group: String?, name: String? = null): Int? {
        // grupo/nome adulto vale 18 mesmo que o nome diga "[16]"; só a classificação informada pela lista vale
        if (adult(group, name)) {
            if (age == null || age == AgeRating.fromTitle(name)) return 18
            return age
        }
        // (a procura no nome só roda quando precisa: isto passa por cada canal, filme e série)
        return age ?: AgeRating.fromTitle(name)
    }

    /** [name]: nome do canal/título — conteúdo adulto pelo nome também conta ("Brasileirinhas XXX"). */
    fun isBlocked(age: Int?, group: String?, name: String? = null): Boolean {
        if (!enabled) return false
        if (group != null && group in lockedGroups) return true
        if (autoLockAdult && adult(group, name)) return true
        val a = effectiveAge(age, group, name) ?: return false
        return a > maxAge
    }

    /** Na hora do play: também barra filme/série sem classificação conhecida, se o perfil pedir. */
    fun isBlockedAtPlay(age: Int?, group: String?, name: String? = null): Boolean =
        isBlocked(age, group, name) || (enabled && blockUnrated && maxAge < 18 && effectiveAge(age, group, name) == null)

    fun isGroupBlocked(group: String): Boolean =
        enabled && (group in lockedGroups || (autoLockAdult && AgeRating.isAdult(group)))

    companion object {
        val OPEN = ParentalRules(false, 18, false, emptySet())
    }
}

/** Desbloqueio temporário após digitar o PIN (vale até fechar o app ou 30 min). */
object ParentalSession {
    @Volatile private var unlockedUntil = 0L

    val isUnlocked get() = System.currentTimeMillis() < unlockedUntil

    /** Quanto falta para o desbloqueio terminar (0 = bloqueado). */
    fun remainingMs(): Long = (unlockedUntil - System.currentTimeMillis()).coerceAtLeast(0L)

    fun unlock(minutes: Int = 30) {
        unlockedUntil = System.currentTimeMillis() + minutes * 60_000L
    }

    fun lock() {
        unlockedUntil = 0L
    }
}

/**
 * Regras do controle dos pais do perfil em uso — usadas nas listas e no player (na hora do play).
 * - KIDS: sempre restrito (até 10 anos, adulto bloqueado), mesmo com o PIN desbloqueado.
 * - Perfis criados ou qualquer perfil com PIN dos pais: classificação, adulto e grupos do perfil.
 * - Principal sem PIN: vale o que foi configurado de propósito (classificação abaixo de 18 ou
 *   grupos bloqueados); o bloqueio automático de adulto continua exigindo o PIN, como antes.
 * O PIN dos pais (menu Desbloquear) libera tudo por 30 min, menos no KIDS.
 */
object ParentalPolicy {
    fun rules(store: com.iptv.player4k.data.PlaylistStore, playlistId: String): ParentalRules =
        rulesFor(store, store.currentProfile, playlistId, ParentalSession.isUnlocked)

    /**
     * Regras de um perfil qualquer. [unlocked]: PIN dos pais digitado nesta sessão (só vale para o
     * perfil em uso; a tela "Quem está assistindo?" usa sempre as regras travadas).
     */
    fun rulesFor(
        store: com.iptv.player4k.data.PlaylistStore, profile: com.iptv.player4k.data.Profile,
        playlistId: String, unlocked: Boolean = false,
    ): ParentalRules {
        val id = profile.id
        val groups = store.lockedGroupsOf(id, playlistId)
        val maxAge = store.maxAgeOf(id)
        if (profile.kids) return ParentalRules(
            true, minOf(maxAge, com.iptv.player4k.data.Profile.KIDS_MAX_AGE), true, groups, blockUnrated = true,
        )
        if (store.hasPin && unlocked) return ParentalRules.OPEN
        if (store.hasPin || id != com.iptv.player4k.data.Profile.MAIN_ID) {
            return ParentalRules(true, maxAge, store.adultLockOf(id), groups, store.unratedLockOf(id))
        }
        return if (maxAge < 18 || groups.isNotEmpty()) ParentalRules(true, maxAge, false, groups, store.unratedLockOf(id))
        else ParentalRules.OPEN
    }
}
