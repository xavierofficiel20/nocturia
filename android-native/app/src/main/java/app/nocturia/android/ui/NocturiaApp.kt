package app.nocturia.android.ui

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.nocturia.android.data.AniListClient
import app.nocturia.android.data.AnimeDetail
import app.nocturia.android.data.AnimeMedia
import app.nocturia.android.data.AudioLanguage
import app.nocturia.android.data.LocalStore
import app.nocturia.android.data.NocturiaThemeId
import app.nocturia.android.data.StreamResolver
import app.nocturia.android.data.VercelApiClient
import app.nocturia.android.data.VercelUser
import app.nocturia.android.data.WatchHistoryItem
import app.nocturia.android.data.WatchListItem
import app.nocturia.android.ui.components.AdaptiveNocturiaShell
import app.nocturia.android.ui.components.NocturiaTab
import app.nocturia.android.ui.screens.AnimeDetailScreen
import app.nocturia.android.ui.screens.CatalogScreen
import app.nocturia.android.ui.screens.HomeScreen
import app.nocturia.android.ui.screens.PlayerScreen
import app.nocturia.android.ui.screens.ProfileSettingsScreen
import app.nocturia.android.ui.screens.WatchListScreen
import app.nocturia.android.ui.theme.NocturiaTheme
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class NocturiaUiState(
    val themeId: NocturiaThemeId = NocturiaThemeId.VIOLET,
    val defaultLanguage: AudioLanguage = AudioLanguage.VOSTFR,
    val homeLoading: Boolean = true,
    val homeError: String? = null,
    val trending: List<AnimeMedia> = emptyList(),
    val seasonAnime: List<AnimeMedia> = emptyList(),
    val popular: List<AnimeMedia> = emptyList(),
    val catalogLoading: Boolean = false,
    val catalogResults: List<AnimeMedia> = emptyList(),
    val detailLoading: Boolean = false,
    val activeDetail: AnimeDetail? = null,
    val watchList: List<WatchListItem> = emptyList(),
    val history: List<WatchHistoryItem> = emptyList(),
    val vercelUser: VercelUser? = null,
    val serverOnline: Boolean? = null
)

class NocturiaViewModel(application: Application) : AndroidViewModel(application) {
    private val localStore = LocalStore(application)
    private val aniList = AniListClient()
    private val vercelApi = VercelApiClient(localStore)
    val streamResolver = StreamResolver()

    private val _state = MutableStateFlow(
        NocturiaUiState(
            themeId = localStore.getTheme(),
            defaultLanguage = localStore.getDefaultLanguage(),
            watchList = localStore.getWatchList(),
            history = localStore.getWatchHistory()
        )
    )
    val state: StateFlow<NocturiaUiState> = _state.asStateFlow()

    init {
        loadHome()
        refreshVercelRelay()
    }

    fun loadHome() {
        viewModelScope.launch {
            _state.update { it.copy(homeLoading = true, homeError = null) }
            runCatching {
                val trendingDef = async { aniList.fetchTrending() }
                val seasonDef = async { aniList.fetchCurrentSeason() }
                val popularDef = async { aniList.fetchPopular() }
                Triple(trendingDef.await(), seasonDef.await(), popularDef.await())
            }.onSuccess { (trending, season, popular) ->
                if (trending.isEmpty() && season.isEmpty() && popular.isEmpty()) {
                    _state.update {
                        it.copy(
                            homeLoading = false,
                            homeError = "Vérifie ta connexion Internet puis réessaie."
                        )
                    }
                } else {
                    _state.update {
                        it.copy(
                            homeLoading = false,
                            homeError = null,
                            trending = trending,
                            seasonAnime = season,
                            popular = popular
                        )
                    }
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        homeLoading = false,
                        homeError = err.message ?: "Erreur réseau inattendue"
                    )
                }
            }
        }
    }

    fun refreshVercelRelay() {
        viewModelScope.launch {
            val online = vercelApi.checkServerHealth()
            val me = if (online) vercelApi.fetchCurrentUser() else null
            _state.update {
                it.copy(
                    serverOnline = online,
                    vercelUser = if (me?.authenticated == true) me.user else null
                )
            }
            if (me?.authenticated == true) {
                val remoteList = vercelApi.fetchWatchList()
                val remoteHistory = vercelApi.fetchWatchHistory()
                if (remoteList != null) {
                    localStore.saveWatchList(remoteList)
                    _state.update { it.copy(watchList = remoteList) }
                }
                if (remoteHistory != null) {
                    localStore.saveWatchHistory(remoteHistory)
                    _state.update { it.copy(history = remoteHistory) }
                }
            }
        }
    }

    fun searchCatalog(query: String, genre: String, sort: String) {
        viewModelScope.launch {
            _state.update { it.copy(catalogLoading = true) }
            val results = aniList.searchCatalog(search = query, genre = genre, sort = sort)
            _state.update { it.copy(catalogLoading = false, catalogResults = results) }
        }
    }

    fun loadDetail(animeId: Int) {
        viewModelScope.launch {
            _state.update {
                it.copy(
                    detailLoading = true,
                    activeDetail = if (it.activeDetail?.id == animeId) it.activeDetail else null
                )
            }
            val detail = aniList.fetchDetail(animeId)
            _state.update { it.copy(detailLoading = false, activeDetail = detail) }
        }
    }

    fun selectTheme(themeId: NocturiaThemeId) {
        localStore.setTheme(themeId)
        _state.update { it.copy(themeId = themeId) }
    }

    fun selectDefaultLanguage(language: AudioLanguage) {
        localStore.setDefaultLanguage(language)
        _state.update { it.copy(defaultLanguage = language) }
    }

    fun toggleWatchList(anime: AnimeMedia) {
        val current = _state.value.watchList
        val exists = current.any { it.animeId == anime.id }
        val updated = if (exists) {
            current.filterNot { it.animeId == anime.id }
        } else {
            val item = WatchListItem(
                animeId = anime.id,
                title = anime.title.display(),
                coverImage = anime.coverImage.best(),
                status = "À voir",
                totalEpisodes = anime.episodeTotal,
                language = _state.value.defaultLanguage.code
            )
            listOf(item) + current
        }
        localStore.saveWatchList(updated)
        _state.update { it.copy(watchList = updated) }

        if (_state.value.vercelUser != null) {
            viewModelScope.launch {
                if (exists) {
                    vercelApi.deleteWatchListItem(anime.id)
                } else {
                    updated.firstOrNull { it.animeId == anime.id }?.let {
                        vercelApi.upsertWatchListItem(it)
                    }
                }
            }
        }
    }

    fun removeFromWatchList(animeId: Int) {
        val updated = _state.value.watchList.filterNot { it.animeId == animeId }
        localStore.saveWatchList(updated)
        _state.update { it.copy(watchList = updated) }
        if (_state.value.vercelUser != null) {
            viewModelScope.launch { vercelApi.deleteWatchListItem(animeId) }
        }
    }

    fun cycleStatus(item: WatchListItem) {
        val nextStatus = when (item.status) {
            "À voir" -> "En cours"
            "En cours" -> "Terminé"
            else -> "À voir"
        }
        val modified = item.copy(status = nextStatus, updatedAt = System.currentTimeMillis())
        val updated = _state.value.watchList.map { if (it.animeId == item.animeId) modified else it }
        localStore.saveWatchList(updated)
        _state.update { it.copy(watchList = updated) }
        if (_state.value.vercelUser != null) {
            viewModelScope.launch { vercelApi.upsertWatchListItem(modified) }
        }
    }

    fun toggleFavorite(item: WatchListItem) {
        val modified = item.copy(isFavorite = !item.isFavorite, updatedAt = System.currentTimeMillis())
        val updated = _state.value.watchList.map { if (it.animeId == item.animeId) modified else it }
        localStore.saveWatchList(updated)
        _state.update { it.copy(watchList = updated) }
        if (_state.value.vercelUser != null) {
            viewModelScope.launch { vercelApi.upsertWatchListItem(modified) }
        }
    }

    fun recordWatchProgress(
        animeId: Int,
        title: String,
        coverImage: String?,
        season: Int,
        episode: Int,
        totalEpisodes: Int,
        language: AudioLanguage
    ) {
        val entry = WatchHistoryItem(
            animeId = animeId,
            title = title,
            coverImage = coverImage,
            season = season,
            episode = episode,
            totalEpisodes = totalEpisodes,
            language = language.code,
            updatedAt = System.currentTimeMillis()
        )
        val updated = listOf(entry) + _state.value.history.filterNot { it.animeId == animeId }
        val trimmed = updated.take(40)
        localStore.saveWatchHistory(trimmed)
        _state.update { it.copy(history = trimmed) }

        if (_state.value.vercelUser != null) {
            viewModelScope.launch { vercelApi.saveWatchProgress(entry) }
        }
    }

    fun logout() {
        viewModelScope.launch {
            vercelApi.logout()
            _state.update { it.copy(vercelUser = null) }
        }
    }
}

@Composable
fun NocturiaApp(vm: NocturiaViewModel = viewModel()) {
    val state by vm.state.collectAsState()
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    val tabRoutes = setOf(
        NocturiaTab.HOME.route,
        NocturiaTab.CATALOG.route,
        NocturiaTab.WATCHLIST.route,
        NocturiaTab.PROFILE.route
    )

    fun openPlayer(
        animeId: Int,
        title: String,
        cover: String?,
        format: String?,
        totalEpisodes: Int,
        season: Int,
        episode: Int
    ) {
        val encTitle = Uri.encode(title)
        val encCover = Uri.encode(cover.orEmpty())
        val encFormat = Uri.encode(format.orEmpty())
        navController.navigate(
            "player/$animeId/$season/$episode/$totalEpisodes?title=$encTitle&cover=$encCover&format=$encFormat"
        )
    }

    NocturiaTheme(themeId = state.themeId) {
        AdaptiveNocturiaShell(
            currentRoute = currentRoute,
            showNavigation = currentRoute in tabRoutes,
            onSelectTab = { tab ->
                navController.navigate(tab.route) {
                    popUpTo(NocturiaTab.HOME.route) { saveState = true }
                    launchSingleTop = true
                    restoreState = true
                }
            }
        ) { contentModifier ->
            NavHost(
                navController = navController,
                startDestination = NocturiaTab.HOME.route,
                modifier = contentModifier
            ) {
                composable(NocturiaTab.HOME.route) {
                    HomeScreen(
                        loading = state.homeLoading,
                        error = state.homeError,
                        trending = state.trending,
                        seasonAnime = state.seasonAnime,
                        popular = state.popular,
                        history = state.history,
                        watchListIds = state.watchList.map { it.animeId }.toSet(),
                        onRetry = { vm.loadHome() },
                        onAnimeClick = { id -> navController.navigate("detail/$id") },
                        onPlayAnime = { anime ->
                            openPlayer(
                                animeId = anime.id,
                                title = anime.title.display(),
                                cover = anime.coverImage.best(),
                                format = anime.format,
                                totalEpisodes = anime.episodeTotal,
                                season = 1,
                                episode = 1
                            )
                        },
                        onResumeHistory = { item ->
                            openPlayer(
                                animeId = item.animeId,
                                title = item.title,
                                cover = item.coverImage,
                                format = null,
                                totalEpisodes = item.totalEpisodes,
                                season = item.season,
                                episode = item.episode
                            )
                        },
                        onToggleWatchList = { vm.toggleWatchList(it) },
                        onOpenCatalog = {
                            navController.navigate(NocturiaTab.CATALOG.route) {
                                launchSingleTop = true
                            }
                        }
                    )
                }

                composable(NocturiaTab.CATALOG.route) {
                    CatalogScreen(
                        results = state.catalogResults,
                        loading = state.catalogLoading,
                        onSearch = { q, g, s -> vm.searchCatalog(q, g, s) },
                        onAnimeClick = { id -> navController.navigate("detail/$id") }
                    )
                }

                composable(NocturiaTab.WATCHLIST.route) {
                    WatchListScreen(
                        watchList = state.watchList,
                        history = state.history,
                        isSyncedWithVercel = state.vercelUser != null,
                        onAnimeClick = { id -> navController.navigate("detail/$id") },
                        onResumeHistory = { item ->
                            openPlayer(
                                animeId = item.animeId,
                                title = item.title,
                                cover = item.coverImage,
                                format = null,
                                totalEpisodes = item.totalEpisodes,
                                season = item.season,
                                episode = item.episode
                            )
                        },
                        onCycleStatus = { vm.cycleStatus(it) },
                        onToggleFavorite = { vm.toggleFavorite(it) },
                        onRemoveFromList = { vm.removeFromWatchList(it) }
                    )
                }

                composable(NocturiaTab.PROFILE.route) {
                    ProfileSettingsScreen(
                        user = state.vercelUser,
                        serverOnline = state.serverOnline,
                        selectedTheme = state.themeId,
                        defaultLanguage = state.defaultLanguage,
                        watchListCount = state.watchList.size,
                        historyCount = state.history.size,
                        onSelectTheme = { vm.selectTheme(it) },
                        onSelectLanguage = { vm.selectDefaultLanguage(it) },
                        onRefreshServer = { vm.refreshVercelRelay() },
                        onLogout = { vm.logout() }
                    )
                }

                composable(
                    route = "detail/{animeId}",
                    arguments = listOf(navArgument("animeId") { type = NavType.IntType })
                ) { entry ->
                    val animeId = entry.arguments?.getInt("animeId") ?: 0
                    LaunchedEffect(animeId) { vm.loadDetail(animeId) }
                    AnimeDetailScreen(
                        detail = state.activeDetail?.takeIf { it.id == animeId },
                        loading = state.detailLoading,
                        inWatchList = state.watchList.any { it.animeId == animeId },
                        onBack = { navController.popBackStack() },
                        onPlayEpisode = { anime, season, ep ->
                            openPlayer(
                                animeId = anime.id,
                                title = anime.title.display(),
                                cover = anime.coverImage.best(),
                                format = anime.format,
                                totalEpisodes = anime.episodeTotal,
                                season = season,
                                episode = ep
                            )
                        },
                        onToggleWatchList = { vm.toggleWatchList(it) },
                        onRecommendationClick = { recId -> navController.navigate("detail/$recId") }
                    )
                }

                composable(
                    route = "player/{animeId}/{season}/{episode}/{totalEpisodes}?title={title}&cover={cover}&format={format}",
                    arguments = listOf(
                        navArgument("animeId") { type = NavType.IntType },
                        navArgument("season") { type = NavType.IntType },
                        navArgument("episode") { type = NavType.IntType },
                        navArgument("totalEpisodes") { type = NavType.IntType },
                        navArgument("title") { type = NavType.StringType; defaultValue = "Nocturia" },
                        navArgument("cover") { type = NavType.StringType; defaultValue = "" },
                        navArgument("format") { type = NavType.StringType; defaultValue = "" }
                    )
                ) { entry ->
                    val args = entry.arguments
                    val animeId = args?.getInt("animeId") ?: 0
                    val season = args?.getInt("season") ?: 1
                    val episode = args?.getInt("episode") ?: 1
                    val totalEpisodes = args?.getInt("totalEpisodes") ?: 12
                    val title = Uri.decode(args?.getString("title").orEmpty()).ifBlank { "Nocturia" }
                    val cover = Uri.decode(args?.getString("cover").orEmpty()).takeIf { it.isNotBlank() }
                    val format = Uri.decode(args?.getString("format").orEmpty()).takeIf { it.isNotBlank() }

                    PlayerScreen(
                        animeId = animeId,
                        animeTitle = title,
                        format = format,
                        totalEpisodes = totalEpisodes,
                        initialSeason = season,
                        initialEpisode = episode,
                        defaultLanguage = state.defaultLanguage,
                        streamResolver = vm.streamResolver,
                        onRecordProgress = { s, e, lang ->
                            vm.recordWatchProgress(
                                animeId = animeId,
                                title = title,
                                coverImage = cover,
                                season = s,
                                episode = e,
                                totalEpisodes = totalEpisodes,
                                language = lang
                            )
                        },
                        onBack = { navController.popBackStack() }
                    )
                }
            }
        }
    }
}
