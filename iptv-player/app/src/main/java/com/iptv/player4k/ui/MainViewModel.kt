package com.iptv.player4k.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.iptv.player4k.R
import com.iptv.player4k.data.AutoRefresh
import com.iptv.player4k.data.AccountInfo
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.XtreamApi
import com.iptv.player4k.data.Catchup
import com.iptv.player4k.epg.SportEvent
import com.iptv.player4k.epg.SportsEvents
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.Library
import com.iptv.player4k.data.LibraryRepository
import com.iptv.player4k.data.Playlist
import com.iptv.player4k.data.PlaylistRepository
import com.iptv.player4k.data.PlaylistType
import com.iptv.player4k.data.PlaylistStore
import com.iptv.player4k.data.Session
import com.iptv.player4k.data.XtreamCreds
import com.iptv.player4k.epg.EpgData
import com.iptv.player4k.epg.EpgRepository
import com.iptv.player4k.security.ParentalRules
import com.iptv.player4k.security.ParentalSession
import com.iptv.player4k.util.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.coroutines.cancellation.CancellationException

data class GroupItem(val key: String, val label: String, val count: Int)

data class UiState(
    val playlist: Playlist? = null,
    val hasPlaylists: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
    val groups: List<GroupItem> = emptyList(),
    val selectedGroup: String = MainViewModel.GROUP_ALL,
    val channels: List<Channel> = emptyList(),
    val favorites: Set<String> = emptySet(),
    val query: String = "",
    /** canais ao vivo */
    val totalCount: Int = 0,
    /** itens de todos os tipos na lista M3U */
    val allCount: Int = 0,
)

data class LibraryState(
    val loading: Boolean = false,
    val library: Library = Library.EMPTY,
    val error: String? = null,
)

/** Números e novidades da tela inicial (calculados fora da thread da tela). */
data class HomeSummary(
    val movies: Int = 0,
    val series: Int = 0,
    /** tela inicial: novidades separadas em filmes e séries */
    val recentMovies: List<com.iptv.player4k.ui.vod.PosterItem> = emptyList(),
    val recentSeries: List<com.iptv.player4k.ui.vod.PosterItem> = emptyList(),
    /** catálogo de onde saíram as contagens (outro catálogo = contagem ainda sendo refeita) */
    val source: com.iptv.player4k.data.Library? = null,
)

/** Validade da assinatura: [xtream] false = lista M3U sem painel (validade não informada). */
data class AccountState(val info: AccountInfo? = null, val xtream: Boolean = false, val loading: Boolean = false)

data class EpgState(
    val loading: Boolean = false,
    val data: EpgData? = null,
    val error: String? = null,
    /** a lista não informa nenhuma fonte de guia */
    val noSource: Boolean = false,
)

class MainViewModel(app: Application) : AndroidViewModel(app) {
    val store = PlaylistStore(app)
    private val repo = PlaylistRepository(app)
    val libraryRepo = LibraryRepository(app)
    private val epgRepo = EpgRepository(app)

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state

    private val _library = MutableStateFlow(LibraryState())
    val library: StateFlow<LibraryState> = _library

    private val _epg = MutableStateFlow(EpgState())
    val epg: StateFlow<EpgState> = _epg

    /** Conteúdo infantil da lista (aba KIDS), já com o controle dos pais. */
    private val _kids = MutableStateFlow(com.iptv.player4k.data.ThemeContent.EMPTY)
    val kids: StateFlow<com.iptv.player4k.data.ThemeContent> = _kids
    /** ESPORTES e NOVELAS (mesma ideia do KIDS) */
    private val _sportsTheme = MutableStateFlow(com.iptv.player4k.data.ThemeContent.EMPTY)
    val sportsTheme: StateFlow<com.iptv.player4k.data.ThemeContent> = _sportsTheme
    private val _novelas = MutableStateFlow(com.iptv.player4k.data.ThemeContent.EMPTY)
    val novelas: StateFlow<com.iptv.player4k.data.ThemeContent> = _novelas
    private var kidsJob: Job? = null

    private val _home = MutableStateFlow(HomeSummary())
    val home: StateFlow<HomeSummary> = _home
    private var homeJob: Job? = null

    private val _account = MutableStateFlow(AccountState())
    val account: StateFlow<AccountState> = _account

    /** Eventos esportivos do guia (ao vivo e próximos), para o rodapé da tela inicial. */
    private val _sports = MutableStateFlow<List<SportEvent>?>(null)
    val sports: StateFlow<List<SportEvent>?> = _sports
    private var sportsJob: Job? = null
    @Volatile private var sportsIndex: SportsEvents.Index? = null
    private var accountJob: Job? = null
    private var catchupJob: Job? = null

    /** Incrementa quando progresso/"minha lista" mudam (outras telas recalculam). */
    private val _contentVersion = MutableStateFlow(0)
    val contentVersion: StateFlow<Int> = _contentVersion

    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val messages: SharedFlow<String> = _messages

    var currentTab = 0
    /** "abrir no último canal" já foi feito nesta abertura do app */
    var autoStartDone = false
    /** seção aberta: 0 = tela inicial (ver MainActivity.SECTION_*) */
    var section = 0

    private var all: List<Channel> = emptyList()
    /** todos os canais ao vivo (sem filtro dos pais) */
    private var liveAll: List<Channel> = emptyList()
    /** canais ao vivo da lista (sem os do YouTube) */
    private var liveBase: List<Channel> = emptyList()
    private var ytVersion = -1L
    private var ytLogosTried = false
    /** canais ao vivo visíveis com as regras do controle dos pais */
    private var live: List<Channel> = emptyList()
    /** catálogo completo (sem o filtro do perfil); as telas recebem só o que o perfil pode ver */
    private var rawLibrary: Library = Library.EMPTY
    /** o catálogo desta lista já chegou (até lá, Filmes/Séries continuam em "carregando") */
    private var rawLoaded = false
    private var byUrl: Map<String, Channel> = emptyMap()
    private var loadJob: Job? = null
    private var filterJob: Job? = null
    private var libJob: Job? = null
    private var epgJob: Job? = null
    private var started = false
    private var loadedId: String? = null

    /** true quando já há algo para mostrar (a tela de abertura pode sair). */
    @Volatile var ready = false
        private set

    fun start() {
        if (started) return
        started = true
        val p = store.selected()
        _state.update { it.copy(playlist = p, hasPlaylists = p != null) }
        if (p != null) load(p, forceRefresh = false) else ready = true
    }

    fun selectPlaylist(p: Playlist) {
        store.selectedId = p.id
        _state.update { it.copy(selectedGroup = GROUP_ALL, query = "") }
        load(p, forceRefresh = false)
    }

    fun refresh() {
        state.value.playlist?.let { load(it, forceRefresh = true) }
    }

    fun savePlaylist(p: Playlist) {
        store.save(p)
        store.selectedId = p.id
        _state.update { it.copy(selectedGroup = GROUP_ALL, query = "") }
        loadedId = null
        load(p, forceRefresh = true)
    }

    fun deletePlaylist(p: Playlist) {
        store.delete(p.id)
        repo.deleteCache(p)
        libraryRepo.deleteCache(p)
        epgRepo.deleteCache(p)
        val next = store.selected()
        clearData()
        _state.value = UiState(playlist = next, hasPlaylists = next != null)
        if (next != null) load(next, forceRefresh = false)
    }

    private fun clearData() {
        all = emptyList(); liveAll = emptyList(); liveBase = emptyList(); live = emptyList(); byUrl = emptyMap(); loadedId = null
        rawLibrary = Library.EMPTY; rawLoaded = false; Session.rawLibrary = Library.EMPTY; Session.allLive = emptyList()
        libJob?.cancel(); epgJob?.cancel()
        _library.value = LibraryState()
        _epg.value = EpgState()
        Session.library = Library.EMPTY
        Session.epg = null
        Session.creds = null
        Session.catchup = null
        accountJob?.cancel(); sportsJob?.cancel()
        _account.value = AccountState()
        _sports.value = null
        kidsJob?.cancel()
        _kids.value = com.iptv.player4k.data.ThemeContent.EMPTY
        _sportsTheme.value = com.iptv.player4k.data.ThemeContent.EMPTY
        _novelas.value = com.iptv.player4k.data.ThemeContent.EMPTY
        homeJob?.cancel()
        _home.value = HomeSummary()
    }

    /**
     * [quiet]: atualização em segundo plano — a lista atual continua na tela e,
     * se a internet falhar, nada muda (tenta de novo na próxima abertura).
     */
    private fun load(p: Playlist, forceRefresh: Boolean, quiet: Boolean = false) {
        loadJob?.cancel()
        if (p.id != loadedId) {
            clearData()
            _state.update { it.copy(groups = emptyList(), channels = emptyList(), totalCount = 0, allCount = 0) }
        }
        Session.playlist = p
        // atualização em segundo plano: a lista salva continua na tela, sem "carregando"
        _state.update { it.copy(playlist = p, hasPlaylists = true, loading = !quiet || all.isEmpty(), error = null) }
        loadJob = viewModelScope.launch {
            try {
                com.iptv.player4k.util.Perf.mark("lista: início")
                val result = repo.load(p, forceRefresh)
                ready = true
                com.iptv.player4k.util.Perf.mark("lista: ${result.channels.size} itens prontos")
                val saved = if (forceRefresh) p.copy(updatedAt = System.currentTimeMillis()).also { store.save(it) } else p
                all = result.channels
                // listas grandes (100 mil itens) em TV Box fraca: nada de laço longo na thread da tela
                val everything = all
                liveBase = withContext(Dispatchers.Default) { everything.filter { it.kind == ContentKind.LIVE } }
                liveAll = withYoutube(liveBase)
                applyParental()
                loadedId = p.id
                _state.update { it.copy(loading = false, error = null, totalCount = live.size, allCount = all.size) }
                rebuild()
                // painel Xtream por trás da lista (tipo Xtream, link get.php ou links dos canais)
                val creds = XtreamCreds.fromPlaylist(saved) ?: XtreamCreds.fromChannels(all)
                Session.creds = creds
                val extrasForce = forceRefresh && !quiet
                val maxAge = AutoRefresh.maxAgeMs(store.listRefreshDays)
                loadLibrary(saved, extrasForce, creds, repo.fingerprint(saved), maxAge)
                loadEpg(saved, result.tvgUrls, extrasForce, creds)
                loadAccount(saved, creds, forceRefresh)
                loadCatchup(saved, creds, forceRefresh)
                // ao abrir, usa o que está salvo; só baixa de novo (em segundo plano) quando
                // passar o prazo escolhido nos Ajustes (todo dia, 3, 5, 7… dias ou só manual)
                if (!forceRefresh && saved.type != PlaylistType.FILE &&
                    AutoRefresh.isDue(saved.updatedAt, System.currentTimeMillis(), store.listRefreshDays)
                ) {
                    viewModelScope.launch { load(saved, forceRefresh = true, quiet = true) }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                ready = true
                if (quiet && all.isNotEmpty()) {
                    _state.update { it.copy(loading = false) }
                } else {
                    val msg = com.iptv.player4k.util.ErrorText.friendly(getApplication(), e)
                    _state.update { it.copy(loading = false, error = msg) }
                    _messages.tryEmit(getApplication<Application>().getString(R.string.err_load, msg))
                }
            }
        }
    }

    private fun loadLibrary(p: Playlist, force: Boolean, creds: XtreamCreds?, m3uFp: String, maxAge: Long) {
        libJob?.cancel()
        com.iptv.player4k.util.Perf.mark("catálogo: pedido (force=$force)")
        if (_library.value.library.isEmpty) _library.update { it.copy(loading = true, error = null) }
        val channels = all
        libJob = viewModelScope.launch {
            try {
                // 1) o que já está salvo no aparelho: aparece na hora
                if (!force) {
                    libraryRepo.load(p, channels, false, creds, m3uFp, offline = true)?.let { cached ->
                        publishLibrary(cached)
                        com.iptv.player4k.util.Perf.mark("catálogo (cache): ${cached.movies.size} filmes, ${cached.series.size} séries")
                        if (!libraryRepo.isStale(p, creds, maxAge)) return@launch
                    }
                }
                // 2) internet (primeira vez, atualização manual ou catálogo vencido)
                val lib = libraryRepo.load(p, channels, force, creds, m3uFp, maxAgeMs = maxAge) ?: return@launch
                com.iptv.player4k.util.Perf.mark("catálogo: ${lib.movies.size} filmes, ${lib.series.size} séries")
                publishLibrary(lib)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _library.update { it.copy(loading = false, error = com.iptv.player4k.util.ErrorText.friendly(getApplication(), e)) }
            }
        }
    }

    private suspend fun publishLibrary(lib: Library) {
        // o catálogo completo fica guardado; applyParental publica a versão do perfil em uso
        // (nada da lista completa aparece, nem por um instante, num perfil restrito)
        rawLibrary = lib
        rawLoaded = true
        Session.rawLibrary = lib
        applyParental()
    }

    /** Validade: mostra a última salva na hora e consulta o painel (no máx. a cada 6 h). */
    private fun loadAccount(p: Playlist, creds: XtreamCreds?, force: Boolean) {
        accountJob?.cancel()
        if (creds == null) { _account.value = AccountState(info = null, xtream = false); return }
        val cached = store.account(p.id)
        _account.value = AccountState(info = cached, xtream = true, loading = cached == null)
        if (!force && cached != null && System.currentTimeMillis() - cached.checkedAt < ACCOUNT_TTL_MS) return
        accountJob = viewModelScope.launch {
            val fresh = withContext(Dispatchers.IO) {
                runCatching { XtreamApi(creds, p.userAgent).accountInfo() }.getOrNull()
            }
            if (fresh != null) store.saveAccount(p.id, fresh)
            _account.value = AccountState(info = fresh ?: cached, xtream = true, loading = false)
        }
    }

    /**
     * Replay: quais canais guardam os programas passados e o fuso do servidor. Fica salvo no
     * aparelho e é consultado de novo a cada 12 h (a lista de canais do painel é grande).
     */
    private fun loadCatchup(p: Playlist, creds: XtreamCreds?, force: Boolean) {
        catchupJob?.cancel()
        if (creds == null) { Session.catchup = null; return }
        val file = java.io.File(getApplication<Application>().filesDir, "catchup/${p.id.hashCode().toUInt()}.txt")
        catchupJob = viewModelScope.launch {
            val cached = withContext(Dispatchers.IO) { Catchup.load(file, creds) }
            Session.catchup = cached
            if (!force && cached != null && System.currentTimeMillis() - cached.loadedAt < CATCHUP_TTL_MS) return@launch
            val fresh = withContext(Dispatchers.IO) {
                runCatching {
                    val api = XtreamApi(creds, p.userAgent)
                    val (zone, offset) = Catchup.zoneOf(api.rootInfo())
                    Catchup(creds, api.archiveDays(), zone, offset).also { it.save(file) }
                }.getOrNull()
            }
            if (fresh != null && Session.creds == creds) Session.catchup = fresh
        }
    }

    /** Recalcula os eventos esportivos (o guia mudou, ou passou o tempo e algum começou/acabou). */
    fun refreshSports() {
        val epg = _epg.value.data
        if (epg == null) {
            if (!_epg.value.loading) _sports.value = emptyList()
            return
        }
        val channels = live
        // canais ainda carregando/filtrando: fica em "carregando" (antes dizia "nenhum evento" por ~20 s)
        if (channels.isEmpty() && (state.value.loading || state.value.totalCount > 0)) return
        val cached = sportsIndex
        sportsJob?.cancel()
        sportsJob = viewModelScope.launch {
            _sports.value = withContext(com.iptv.player4k.util.Background.dispatcher) {
                // classificação do guia só quando o guia ou os canais mudam; a cada minuto, só o horário
                val ix = if (cached != null && cached.epg === epg && cached.channels === channels) cached
                else SportsEvents.index(channels, epg).also { sportsIndex = it }
                SportsEvents.select(ix)
            }
        }
    }

    private fun loadEpg(p: Playlist, tvgUrls: List<String>, force: Boolean, creds: XtreamCreds?) {
        epgJob?.cancel()
        if (_epg.value.data == null) _epg.update { it.copy(loading = true, error = null, noSource = false) }
        val channels = liveAll
        epgJob = viewModelScope.launch {
            try {
                // guia salvo aparece na hora; só baixa se tiver mais de 12 h (ou atualização manual)
                if (!force) {
                    val cached = epgRepo.loadCached(p, tvgUrls, creds)
                    if (cached != null) {
                        Session.epg = cached
                        _epg.value = EpgState(loading = false, data = cached)
                        refreshSports()
                        com.iptv.player4k.util.Perf.mark("guia (cache)")
                        if (epgRepo.isFresh(cached)) return@launch
                    }
                }
                val data = epgRepo.load(p, tvgUrls, channels, force, creds) { partial ->
                    // guia da lista já aparece; o das fontes extras chega logo depois
                    withContext(Dispatchers.Main) {
                        Session.epg = partial
                        _epg.value = EpgState(loading = false, data = partial)
                        refreshSports()
                    }
                }
                com.iptv.player4k.util.Perf.mark("guia pronto")
                Session.epg = data
                _epg.value = EpgState(loading = false, data = data, noSource = data == null)
                refreshSports()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _epg.update { it.copy(loading = false, error = com.iptv.player4k.util.ErrorText.friendly(getApplication(), e)) }
                refreshSports()
            }
        }
    }

    fun selectGroup(key: String) {
        if (key == state.value.selectedGroup) return
        _state.update { it.copy(selectedGroup = key) }
        applyFilter()
    }

    fun setQuery(q: String) {
        if (q == state.value.query) return
        _state.update { it.copy(query = q) }
        applyFilter()
    }

    fun toggleFavorite(ch: Channel): Boolean {
        val p = state.value.playlist ?: return false
        val added = store.toggleFavorite(p.id, ch.url)
        rebuild()
        return added
    }

    fun toggleMyList(key: String): Boolean {
        val p = state.value.playlist ?: return false
        val added = store.toggleMyList(p.id, key)
        contentChanged()
        return added
    }

    fun contentChanged() {
        _contentVersion.value++
    }

    /** Regras atuais (desligadas sem PIN ou quando desbloqueado pelo PIN). */
    fun rules(): ParentalRules =
        com.iptv.player4k.security.ParentalPolicy.rules(store, state.value.playlist?.id.orEmpty())

    /**
     * Aplica o controle dos pais à lista. A filtragem roda em segundo plano: com 50–100 mil
     * itens, numa TV Box com Android 7, ela travava a tela ("o app trava depois da lista").
     */
    /** Perfil para o qual as listas (Session.live/library) já foram filtradas. */
    @Volatile var appliedProfileId: String? = null
        private set
    /** O catálogo de filmes/séries já foi filtrado para [appliedProfileId]. */
    @Volatile var appliedVod = false
        private set
    private val _parentalApplied = MutableStateFlow(0)
    /** Muda a cada filtragem concluída (a tela inicial abre o título escolhido na tela de perfis). */
    val parentalApplied: StateFlow<Int> = _parentalApplied

    /** lista cujas versões SD/HD/FHD já estão sendo indexadas (não começa a mesma conta duas vezes) */
    private var versionsFor: List<Channel>? = null
    /** último filtro dos canais ao vivo: (lista de origem, regras, (canais liberados, por endereço)) */
    private var lastLive: Triple<List<Channel>, String, Pair<List<Channel>, Map<String, Channel>>>? = null

    private suspend fun applyParental() {
        com.iptv.player4k.util.Perf.mark("filtro: início (catálogo ${rawLibrary.movies.size} filmes, carregado=$rawLoaded)")
        val appliedFor = store.currentProfileId
        val r = rules()
        // perfis adicionados (inclusive KIDS): só o conteúdo que o responsável liberou; o Principal vê tudo.
        // Vale para tudo o que vem daqui: listas, guia, busca, temas, novidades, painel do player, multi-tela.
        val access = state.value.playlist?.id?.let { store.currentAccess(it) }
        val src = liveAll
        val everything = all
        val raw = rawLibrary
        Session.allLive = src
        // mesmos canais e mesmas regras (ex.: só chegou o catálogo de filmes): reaproveita o filtro
        // em vez de passar de novo por dezenas de milhares de canais
        val liveKey = listOf(r.enabled, r.maxAge, r.autoLockAdult, r.lockedGroups.sorted().joinToString("\u0001"), r.blockUnrated, access?.signature()).joinToString("|")
        val reuse = lastLive?.takeIf { it.first === src && it.second == liveKey }
        val (filtered, index, groups) = withContext(Dispatchers.Default) {
            val f = reuse?.third?.first ?: src.filter { !r.isBlocked(it.age, it.group, it.name) && (access == null || access.allowsChannel(it)) }
            val g = LinkedHashSet<String>().apply {
                src.forEach { add(it.group) }
                everything.forEach { if (it.kind != ContentKind.LIVE) add(it.group) }
                addAll(raw.movieCategories); addAll(raw.seriesCategories)
            }.toList()
            Triple(f, reuse?.third?.second ?: f.associateBy { it.url }, g)
        }
        lastLive = Triple(src, liveKey, filtered to index)
        if (rawLoaded) {
            val visibleLib = if (access == null) raw else withContext(Dispatchers.Default) { access.filterLibrary(raw) }
            Session.library = visibleLib
            if (_library.value.library !== visibleLib || _library.value.loading) {
                _library.value = LibraryState(loading = false, library = visibleLib)
                com.iptv.player4k.util.Perf.mark("filtro: catálogo publicado (${visibleLib.movies.size} filmes)")
            }
        }
        live = filtered
        byUrl = index
        Session.live = live
        // versões SD/HD/FHD/4K do mesmo canal já indexadas antes do primeiro play
        val forVersions = live
        if (com.iptv.player4k.data.ChannelVersions.readyIndex(forVersions) == null && versionsFor !== forVersions) {
            versionsFor = forVersions
            viewModelScope.launch(com.iptv.player4k.util.Background.dispatcher) { runCatching { com.iptv.player4k.data.ChannelVersions.indexOf(forVersions) } }
        }
        Session.allGroups = groups
        _state.update { it.copy(totalCount = live.size) }
        appliedProfileId = appliedFor
        appliedVod = rawLoaded
        _parentalApplied.value++
        recomputeKids()
    }

    private fun recomputeKids() {
        val channels = live
        val lib = _library.value.library
        val r = rules()
        kidsJob?.cancel()
        kidsJob = viewModelScope.launch {
            fun allowed(t: com.iptv.player4k.data.ThemeContent) = com.iptv.player4k.data.ThemeContent(
                t.channels,
                t.movies.filter { !r.isBlocked(it.age, it.category, it.name) },
                t.series.filter { !r.isBlocked(it.age, it.category, it.name) },
            )
            // perfil KIDS: a seção KIDS mostra tudo o que o responsável liberou (canais, filmes e
            // séries escolhidos), não a detecção automática — "Desenho 24h" liberado aparece mesmo se o
            // nome não parecer infantil. As regras do KIDS (até 10 anos, sem adulto) continuam valendo.
            val kidsProfile = store.currentProfile.kids
            val (k, sp, nv) = withContext(com.iptv.player4k.util.Background.dispatcher) {
                with(com.iptv.player4k.util.Background) {
                    // fila de fundo e cancelável: quando o catálogo chega, a rodada antiga para na hora
                    suspend fun theme(
                        ch: (Channel) -> Boolean, mv: (com.iptv.player4k.data.VodItem) -> Boolean,
                        se: (com.iptv.player4k.data.SeriesItem) -> Boolean,
                    ) = com.iptv.player4k.data.ThemeContent(channels.filterActive(ch), lib.movies.filterActive(mv), lib.series.filterActive(se))
                    val kidsT = if (kidsProfile) com.iptv.player4k.data.ThemeContent(channels, lib.movies, lib.series)
                    else theme(com.iptv.player4k.data.Kids::isKidsChannel, com.iptv.player4k.data.Kids::isKidsMovie, com.iptv.player4k.data.Kids::isKidsSeries)
                    Triple(
                        allowed(kidsT),
                        allowed(theme(com.iptv.player4k.data.Sports::isSportsChannel, com.iptv.player4k.data.Sports::isSportsMovie, com.iptv.player4k.data.Sports::isSportsSeries)),
                        allowed(theme(com.iptv.player4k.data.Novelas::isNovelaChannel, com.iptv.player4k.data.Novelas::isNovelaMovie, com.iptv.player4k.data.Novelas::isNovelaSeries)),
                    )
                }
            }
            _kids.value = k; _sportsTheme.value = sp; _novelas.value = nv
        }
        recomputeHome()
    }

    /** Contagens e "adicionados recentemente" (ordenar o catálogo inteiro é pesado: fica em segundo plano). */
    fun recomputeHome() {
        val lib = _library.value.library
        val r = rules()
        val showRecent = store.homeShowRecent
        homeJob?.cancel()
        homeJob = viewModelScope.launch {
            com.iptv.player4k.util.Perf.mark("início: contagens (${lib.movies.size} filmes)")
            _home.value = withContext(Dispatchers.Default) {
                HomeSummary(
                    movies = lib.movies.count { !r.isBlocked(it.age, it.category, it.name) },
                    series = lib.series.count { !r.isBlocked(it.age, it.category, it.name) },
                    recentMovies = if (showRecent) com.iptv.player4k.ui.vod.VodRows.recentMovies(lib, r) else emptyList(),
                    recentSeries = if (showRecent) com.iptv.player4k.ui.vod.VodRows.recentSeries(lib, r) else emptyList(),
                    source = lib,
                )
            }
            com.iptv.player4k.util.Perf.mark("início: contagens prontas (${_home.value.movies} filmes)")
        }
    }

    private var lastRulesKey: String? = null
    private var lastShowRecent: Boolean? = null

    /**
     * Volta para a tela (do player, detalhes, ajustes…): refaz só o que mudou.
     * Regras dos pais iguais → só recentes/favoritos e progresso; refiltrar 50 mil canais e
     * recalcular KIDS/ESPORTES/NOVELAS a cada volta deixava o app pesado.
     */
    /** Canais da lista + canais do YouTube (grupo "YouTube"), sem repetir o mesmo endereço. */
    private suspend fun withYoutube(base: List<Channel>): List<Channel> {
        ytVersion = store.youtubeVersion
        val yt = withContext(Dispatchers.IO) { com.iptv.player4k.data.YouTube.toChannels(store.youtubeChannels()) }
        if (yt.isEmpty()) return base
        if (!ytLogosTried && yt.any { it.logo == null }) {
            ytLogosTried = true
            // canais sugeridos entram sem foto: busca a foto de cada canal uma vez
            viewModelScope.launch(Dispatchers.IO) {
                val logos = yt.filter { it.logo == null }.mapNotNull { c -> com.iptv.player4k.data.YouTube.logoOf(c.url)?.let { c.url to it } }.toMap()
                if (logos.isEmpty()) return@launch
                store.setYoutubeChannels(store.youtubeChannels().map { e ->
                    if (e.logo == null && logos[e.url] != null) com.iptv.player4k.data.YouTube.Entry(e.name, e.url, logos[e.url], e.category) else e
                })
                withContext(Dispatchers.Main) {
                    if (loadedId != null) { liveAll = withYoutube(liveBase); parentalChanged() }
                }
            }
        }
        val urls = base.mapTo(HashSet()) { it.url }
        return base + yt.filter { it.url !in urls }
    }

    fun onScreenResumed() {
        if (loadedId != null && ytVersion != store.youtubeVersion) {
            viewModelScope.launch {
                liveAll = withYoutube(liveBase)
                parentalChanged()
            }
        }
        val pid = state.value.playlist?.id.orEmpty()
        val key = listOf(store.currentProfileId, store.currentProfile.kids, store.hasPin, ParentalSession.isUnlocked,
            store.maxAge, store.autoLockAdult, store.lockedGroups(pid).hashCode(), store.currentAccess(pid)?.signature())
            .joinToString("|")
        if (key != lastRulesKey) {
            val first = lastRulesKey == null
            lastRulesKey = key
            if (!first) { parentalChanged(); lastShowRecent = store.homeShowRecent; return }
        }
        rebuild()
        contentChanged()
        if (lastShowRecent != null && lastShowRecent != store.homeShowRecent) recomputeHome()
        lastShowRecent = store.homeShowRecent
    }

    /** Chamado após PIN/configurações dos pais mudarem. */
    fun parentalChanged() {
        viewModelScope.launch {
            applyParental()
            refreshSports()
            rebuild()
            contentChanged()
        }
    }

    fun addRecent(ch: Channel) {
        state.value.playlist?.let { store.addRecent(it.id, ch.url) }
    }

    /** Recalcula grupos/contagens (favoritos e recentes mudam fora da lista). */
    private var rebuildJob: Job? = null

    fun rebuild() {
            val p = state.value.playlist ?: return
            val ctx = getApplication<Application>()
            val liveNow = live
            val byUrlNow = byUrl
            rebuildJob?.cancel()
            rebuildJob = viewModelScope.launch {
                // contagem por grupo de milhares de canais: fora da thread da tela
                val (groups, favs) = withContext(Dispatchers.Default) {
                    val favs = store.favorites(p.id)
                    val recents = store.recents(p.id).count { it in byUrlNow }
                    val counts = LinkedHashMap<String, Int>()
                    liveNow.forEach { counts[it.group] = (counts[it.group] ?: 0) + 1 }
                    val groups = ArrayList<GroupItem>(counts.size + 3)
                    groups += GroupItem(GROUP_ALL, ctx.getString(R.string.group_all), liveNow.size)
                    groups += GroupItem(GROUP_FAV, ctx.getString(R.string.group_favorites), liveNow.count { it.url in favs })
                    groups += GroupItem(GROUP_RECENT, ctx.getString(R.string.group_recents), recents)
                    counts.forEach { (g, c) -> groups += GroupItem(g, g, c) }
                    groups to favs
                }
                val sel = state.value.selectedGroup.takeIf { s -> groups.any { it.key == s } } ?: GROUP_ALL
                _state.update { it.copy(groups = groups, favorites = favs, selectedGroup = sel) }
                applyFilter()
            }
    }

    private fun applyFilter() {
        val s = state.value
        val p = s.playlist ?: return
        filterJob?.cancel()
        filterJob = viewModelScope.launch {
            val result = withContext(Dispatchers.Default) {
                val q0 = Text.normalize(s.query.trim())
                // com busca: procura em todos os canais (dentro de um grupo, digitar o nome de um canal
                // de outro grupo não achava nada)
                val base: List<Channel> = if (q0.isNotEmpty()) live else when (s.selectedGroup) {
                    GROUP_ALL -> live
                    GROUP_FAV -> live.filter { it.url in s.favorites }
                    GROUP_RECENT -> store.recents(p.id).mapNotNull { byUrl[it] }
                    else -> live.filter { it.group == s.selectedGroup }
                }
                val q = Text.normalize(s.query.trim())
                if (q.isEmpty()) base else base.filter { it.searchKey.contains(q) }
            }
            _state.update { it.copy(channels = result) }
        }
    }

    companion object {
        private const val ACCOUNT_TTL_MS = 6 * 60 * 60 * 1000L
        private const val CATCHUP_TTL_MS = 12 * 60 * 60 * 1000L
        const val GROUP_ALL = "\u0000all"
        const val GROUP_FAV = "\u0000fav"
        const val GROUP_RECENT = "\u0000recent"
    }
}
