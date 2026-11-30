package com.iptv.player4k.epg

import com.iptv.player4k.data.Channel
import com.iptv.player4k.util.Text

/** Um evento esportivo do guia: ao vivo agora ou começando em breve. */
class SportEvent(val channel: Channel, val programme: Programme, val live: Boolean)

/**
 * Encontra eventos esportivos no guia (EPG) da lista:
 * - em canais de esporte (nome/grupo), jogos e transmissões ("A x B", "ao vivo", campeonatos…);
 * - em qualquer canal, confrontos claros ("Flamengo x Palmeiras", "Lakers vs Celtics")
 *   ou títulos com nome de competição.
 */
object SportsEvents {
    private val sportChannel = Regex(
        """(?<![a-z])(esporte|esportes|sport|sports|sportv|espn|premiere|combate|dazn|eleven|bein|""" +
            """futebol|football|soccer|ufc|nba|nfl|nhl|mlb|golf|tenis|tennis|f1|formula|racing|motorsport|""" +
            """fight|luta|ppv|copa|liga|tnt sports|band sports|fox sports|sky sports|arena|canal do inter|furacao)(?![a-z])"""
    )
    /** Confronto: "Time A x Time B", "A vs B", "A vs. B", "A × B". */
    private val versus = Regex("""\S\s+(x|vs\.?|versus|×|-\s*x\s*-)\s+\S""", RegexOption.IGNORE_CASE)
    private val competition = Regex(
        """(?<![a-z])(futebol|campeonato|brasileirao|serie a|serie b|copa do brasil|copa do mundo|libertadores|""" +
            """sul-americana|sulamericana|champions|europa league|premier league|la liga|laliga|bundesliga|ligue 1|""" +
            """paulistao|carioca|gaucho|mineiro|estadual|eliminatorias|amistoso|nba|nfl|nhl|mlb|ufc|mma|boxe|boxing|""" +
            """formula 1|formula1|f1|grande premio|gp de|motogp|stock car|indy|tenis|wimbledon|roland garros|us open|""" +
            """volei|superliga|basquete|nbb|handebol|olimpiada|jogos olimpicos|maratona|surf|wwe)(?![a-z])"""
    )
    // "corrida" e "luta" sozinhas não são competição ("Corrida Maluca", "Luta pela Vida"):
    // continuam valendo em canal de esporte / guia marcado esporte (sportWord)
    private val liveWord = Regex("""(?<![a-z])(ao vivo|live|en vivo|em directo|direto)(?![a-z])""")
    /** Palavras de evento para títulos sem confronto ("GP de Abu Dhabi", "UFC 300", "Final"). */
    private val eventWord = Regex(
        """(?<![a-z])(gp|grande premio|corrida|final|semifinal|semi-final|quartas|oitavas|rodada|jogo|partida|""" +
            """luta|card principal|treino classificatorio|classificacao|etapa|round|ufc \d+|decisao)(?![a-z])"""
    )
    /** Reprise, VT, compacto… — não é o evento ao vivo. */
    private val rerun = Regex(
        """(?<![a-z])(reprise|reapresentacao|reexibicao|re-exibicao|replay|vt|videotape|gravado|compacto|""" +
            """melhores momentos|highlights|jogo completo|na integra|relembre|memoria|""" +
            """diferido|en diferido|repeticao|repeat|rerun)(?![a-z])"""
    )
    private val rerunMark = Regex("""\((r|rep|re|vt|reprise)\)|\[(r|rep|re|vt|reprise)\]""", RegexOption.IGNORE_CASE)
    /** Programas de estúdio que não são o evento em si. */
    private val notEvent = Regex(
        """(?<![a-z])(resenha|gols da rodada|mesa redonda|programa|jornal|noticias|news|bate-papo|entrevista|""" +
            """documentario|debate|esporte espetacular|globo esporte|sportscenter|pre-jogo|pos-jogo|""" +
            """pre jogo|pos jogo|aquecimento|bastidores|analise|comentarios|bate-bola|bate bola|linha de passe|""" +
            """redacao|selecao sportv|tempo real|troca de passes|grande circulo|espn fc|futebol na veia|""" +
            """boletim|plantao|podcast|talk show|central do|resumo|panorama|revista|magazine|almanaque|""" +
            """classicos|memoria|historia|perfil|especial)(?![a-z])"""
    )
    /**
     * Programa de estúdio mesmo com confronto no título ("Aquecimento: Flamengo x Vasco",
     * "Pós-jogo: …", "Mesa Redonda: A x B"): não é o jogo.
     */
    private val studioShow = Regex(
        """(?<![a-z])(aquecimento|pre-jogo|pos-jogo|pre jogo|pos jogo|mesa redonda|resenha|gols da rodada|""" +
            """bate-papo|bate papo|debate|entrevista|bastidores|analise|comentarios|bate-bola|bate bola|""" +
            """esquenta|programa|jornal|boletim|melhores momentos)(?![a-z])"""
    )

    /** Modalidades/competições: num canal de esporte (ou programa marcado esporte), é transmissão. */
    private val sportWord = Regex(
        """(?<![a-z])(futebol|futbol|football|soccer|basquete|basketball|nba|wnba|nbb|volei|voleibol|volleyball|""" +
            """tenis|tennis|atp|wta|f1|formula|formula 1|motogp|indy|nascar|stock car|automobilismo|rali|rally|""" +
            """ufc|mma|boxe|boxing|luta|lutas|wwe|nfl|nhl|mlb|beisebol|baseball|hoquei|hockey|handebol|handball|""" +
            """golfe|golf|ciclismo|tour de france|atletismo|natacao|surfe|surf|skate|rugby|cricket|futsal|""" +
            """futebol americano|sinuca|snooker|dardos|esports|e-sports|corrida|maratona|jogos|olimpiada|""" +
            """campeonato|torneio|copa|liga|serie a|serie b|premier|champions|libertadores|sul-americana|""" +
            """brasileirao|paulistao|carioca|estadual|bundesliga|la liga|laliga|ligue 1|eredivisie|mls|""" +
            """saudi|europa league|conference league|eliminatorias|amistoso|final|semifinal)(?![a-z])"""
    )
    private val sportCategory = Regex(
        """(?<![a-z])(sport|sports|esporte|esportes|deporte|deportes|futebol|football|soccer|basquete|basketball|""" +
            """volei|volleyball|tenis|tennis|automobilismo|motorsport|racing|luta|fight|boxe|boxing|mma)(?![a-z])"""
    )

    fun isSportCategory(s: String?): Boolean = s != null && sportCategory.containsMatchIn(Text.normalize(s))

    private val filmCategory = Regex(
        """(?<![a-z])(filme|filmes|film|films|movie|movies|cinema|longa|longa-metragem|serie|series|seriado|""" +
            """drama|comedia|comedy|acao|action|aventura|adventure|suspense|thriller|terror|horror|ficcao|""" +
            """romance|animacao|animation|biografia|biography)(?![a-z])"""
    )
    private val novelaCategory = Regex("""(?<![a-z])(novela|novelas|telenovela|telenovelas|soap|soap opera|soaps)(?![a-z])""")

    fun isFilmCategory(s: String?): Boolean = s != null && filmCategory.containsMatchIn(Text.normalize(s))
    fun isNovelaCategory(s: String?): Boolean = s != null && novelaCategory.containsMatchIn(Text.normalize(s))

    /**
     * Canais de filmes/séries (Telecine, HBO, Cine…): passam filmes sobre esporte ("Rocky", "Creed")
     * que não são eventos. Canal que também é de esporte (TNT Sports, Fox Sports) não entra aqui.
     */
    private val movieChannel = Regex(
        """(?<![a-z])(filme|filmes|film|films|movie|movies|cine|cinema|cinemax|telecine|megapix|hbo|max|paramount|""" +
            """universal|warner|tnt|space|axn|sony|amc|tcm|studio|fx|star|lifetime|a&e|syfy|series|serie|seriados|""" +
            """canal brasil|prime video|netflix|starz|showtime|mgm|lionsgate|filmin|cinecanal|golden|tnt series|""" +
            """lancamentos|estreias|tc action|tc pipoca|tc premium|tc touch|tc fun|tc cult|tc|a&e|a e|film arts|""" +
            """film & arts|prime box|box brazil|curta|sony movies|comedy central|tbs|usa|e!|dark|noir|cine sky|""" +
            """sky cine|cinemaworld|hallmark|reelz|gloob|universal tv|studio universal|tnt filmes)(?![a-z])"""
    )

    /**
     * Descrição/título de filme: elenco, direção, "longa-metragem", ano entre parênteses…
     * Filme sobre esporte (Rocky, Creed, Ford vs Ferrari) costuma vir também marcado como esporte.
     */
    private val filmDesc = Regex(
        """(?<![a-z])(elenco|direcao|dirigido por|diretor|estrelado por|estrelando|protagonizado|longa-metragem|""" +
            """longa metragem|filme|baseado em fatos|baseado na historia|cast|director|directed by|starring|""" +
            """pelicula|reparto)(?![a-z])"""
    )
    private val yearInTitle = Regex("""[(\[]\s*(19[2-9]\d|20[0-4]\d)\s*[)\]]""")

    /** O programa tem cara de filme (e não de transmissão ao vivo)? */
    fun looksLikeFilm(p: Programme): Boolean {
        if (p.isLiveBroadcast) return false
        if (p.isFilm) return true
        if (yearInTitle.containsMatchIn(p.title)) return true
        val d = p.desc?.let { Text.normalize(it.take(400)) } ?: return false
        return filmDesc.containsMatchIn(d)
    }

    fun isMovieChannel(ch: Channel): Boolean =
        !isSportsChannel(ch) &&
            (movieChannel.containsMatchIn(Text.normalize(ch.group)) || movieChannel.containsMatchIn(Text.normalize(ch.name)))

    /** Pedaços de nome comuns em canais de esporte, mesmo colados ("BandSports", "ESPNews"). */
    private val sportChannelPart = Regex(
        """(?<!tran)sport|esporte|deporte|espn|premiere|combate|dazn|cazetv|caze tv|goat|eurosport|fanatiz|""" +
            """futebol|futbol|nosso futebol|xsports|fightpass|fight pass|f1 tv|nba tv|nfl network|golf channel|""" +
            """tennis channel|bein|arena sport|sky sport|tyc|claro sports|fox sport|tnt sport|band sport"""
    )
    private val sportMemo = java.util.concurrent.ConcurrentHashMap<String, Boolean>()

    fun isSportsChannel(ch: Channel): Boolean {
        val key = ch.group + "\u0000" + ch.name
        sportMemo[key]?.let { return it }
        val g = Text.normalize(ch.group)
        val n = Text.normalize(ch.name)
        val r = sportChannel.containsMatchIn(g) || sportChannel.containsMatchIn(n) ||
            sportChannelPart.containsMatchIn(g) || sportChannelPart.containsMatchIn(n)
        if (sportMemo.size < 50_000) sportMemo[key] = r
        return r
    }

    /** Reprise/VT/compacto pelo título, descrição ou marca do guia. */
    fun isRerun(p: Programme): Boolean {
        if (p.isRerun) return true
        if (rerunMark.containsMatchIn(p.title)) return true
        val t = Text.normalize(p.title)
        if (rerun.containsMatchIn(t.replace(Regex("[^a-z0-9 ]"), " "))) return true
        val d = p.desc?.let { Text.normalize(it.take(200)) } ?: return false
        return Regex("""(?<![a-z])(reprise|reapresentacao|reexibicao|videotape|compacto|melhores momentos|gravado|replay)(?![a-z])""").containsMatchIn(d)
    }

    /** O título do programa parece um evento esportivo (jogo, corrida, luta…)? */
    fun isEvent(title: String, onSportsChannel: Boolean, liveFlag: Boolean = false, sportCat: Boolean = false): Boolean {
        val t = Text.normalize(title)
        val vs = versus.containsMatchIn(title)
        if (notEvent.containsMatchIn(t) && !vs) return false
        if (vs) {
            // palavra de estúdio antes do confronto ("Aquecimento: A x B") ou de estúdio forte em qualquer lugar
            val at = versus.find(t)?.range?.first ?: t.length
            if (notEvent.containsMatchIn(t.substring(0, at)) || studioShow.containsMatchIn(t)) return false
        }
        val comp = competition.containsMatchIn(t)
        val live = liveFlag || liveWord.containsMatchIn(t)
        val sporty = onSportsChannel || sportCat
        return when {
            vs -> sporty || comp || live
            live -> sporty || comp
            // canal de esporte (ou guia marcando esporte): "NBA", "Futebol: Campeonato Inglês",
            // "Tênis: ATP Finals" também são transmissão, mesmo sem "x" nem "ao vivo"
            sporty && (comp || sportWord.containsMatchIn(t)) -> true
            comp -> eventWord.containsMatchIn(t)
            else -> false
        }
    }

    fun isEvent(p: Programme, onSportsChannel: Boolean): Boolean =
        isEvent(p.title, onSportsChannel, p.isLiveBroadcast, p.isSport)

    /** Chave do evento: o confronto ("flamengo x palmeiras") ou o título inteiro, sem marcas. */
    internal fun eventKey(title: String): String {
        val t = Text.normalize(title).replace(Regex("""\(.*?\)|\[.*?\]"""), " ")
        val m = Regex("""([a-z0-9][a-z0-9 .'-]*?)\s+(x|vs\.?|versus|×)\s+([a-z0-9][a-z0-9 .'-]*)""").find(t)
        val core = if (m != null) {
            // só a palavra colada no "x" de cada lado: "Grêmio x River Plate - Libertadores" -> "gremio x river"
            val a = m.groupValues[1].trim().split(' ').last()
            val b = m.groupValues[3].trim().split(' ').first()
            "$a x $b"
        } else t
        return core.replace(Regex("[^a-z0-9x ]"), " ").replace(Regex("\\s+"), " ").trim()
    }

    /** Evento candidato do guia (já classificado: é jogo/transmissão e não é reprise pelo texto). */
    class Cand(val ch: Channel, val p: Programme, val key: String)

    /**
     * Classificação do guia inteiro, feita uma vez por guia carregado (é a parte cara: textos e
     * expressões regulares em milhares de programas). A cada minuto só se filtra pelo horário.
     */
    class Index(val epg: EpgData, val channels: List<Channel>, val cands: List<Cand>, val firstAir: Map<String, Long>)

    fun index(channels: List<Channel>, epg: EpgData): Index {
        val cands = ArrayList<Cand>()
        /** primeira exibição de cada evento no guia (inclui o que já passou) */
        val firstAir = HashMap<String, Long>()
        for (ch in channels) {
            val list = epg.programmes(ch)
            if (list.isEmpty()) continue
            val sports = isSportsChannel(ch)
            // canal de filmes/séries: o "jogo" ali é filme (Rocky, Creed, Duelo de Titãs…)
            if (!sports && isMovieChannel(ch)) continue
            for (p in list) {
                if (p.stop - p.start < 10 * 60_000L) continue
                // filme (mesmo "de esporte", marcado filme + esporte no guia) não é evento ao vivo
                if (looksLikeFilm(p)) continue
                if (!isEvent(p, sports)) continue
                val key = eventKey(p.title)
                val prev = firstAir[key]
                if (prev == null || p.start < prev) firstAir[key] = p.start
                if (!isRerun(p)) cands += Cand(ch, p, key)
            }
        }
        cands.sortBy { it.p.start }
        return Index(epg, channels, cands, firstAir)
    }

    /** Eventos ao vivo e os que começam nas próximas [horizonMs] (rápido: só olha o horário). */
    fun select(
        ix: Index,
        now: Long = System.currentTimeMillis(),
        horizonMs: Long = 24 * 3_600_000L,
        maxLive: Int = 100,
        maxUpcoming: Int = 60,
    ): List<SportEvent> {
        val live = ArrayList<SportEvent>()
        val upcoming = ArrayList<SportEvent>()
        val seen = HashSet<String>()
        for (c in ix.cands) {
            if (c.p.stop <= now) continue
            if (c.p.start > now + horizonMs) break
            // o mesmo jogo já passou antes (mais de 20 min antes): esta é uma reexibição
            val first = ix.firstAir[c.key] ?: c.p.start
            if (!c.p.isLiveBroadcast && c.p.start - first > 20 * 60_000L) continue
            if (!seen.add(c.key + "|" + c.p.start / 600_000L)) continue
            if (c.p.start <= now) { if (live.size < maxLive) live += SportEvent(c.ch, c.p, true) }
            else if (upcoming.size < maxUpcoming) upcoming += SportEvent(c.ch, c.p, false)
        }
        // ao vivo primeiro; entre eles, transmissão confirmada como AO VIVO (guia ou título) e
        // canal de esporte na frente; depois os que começaram mais recentemente
        live.sortWith(compareByDescending<SportEvent> { liveScore(it) }.thenByDescending { it.programme.start })
        return live + upcoming
    }

    /** Prioridade de um evento que está passando: 2 = confirmado ao vivo, +1 = canal de esporte. */
    internal fun liveScore(e: SportEvent): Int {
        var s = 0
        if (e.programme.isLiveBroadcast || liveWord.containsMatchIn(Text.normalize(e.programme.title))) s += 2
        if (isSportsChannel(e.channel)) s += 1
        return s
    }

    /** Atalho (testes): classifica e seleciona de uma vez. */
    fun find(
        channels: List<Channel>,
        epg: EpgData,
        now: Long = System.currentTimeMillis(),
        horizonMs: Long = 24 * 3_600_000L,
        maxLive: Int = 100,
        maxUpcoming: Int = 60,
    ): List<SportEvent> = select(index(channels, epg), now, horizonMs, maxLive, maxUpcoming)
}
