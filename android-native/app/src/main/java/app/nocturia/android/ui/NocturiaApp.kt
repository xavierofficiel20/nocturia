package app.nocturia.android.ui

import android.app.Application
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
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
import app.nocturia.android.data.NocturiaConfig
import app.nocturia.android.data.NocturiaThemeId
import app.nocturia.android.data.QuickPreferences
import app.nocturia.android.data.StreamResolver
import app.nocturia.android.data.VercelApiClient
import app.nocturia.android.data.VercelUser
import app.nocturia.android.data.WatchHistoryItem
import app.nocturia.android.data.WatchListItem
import app.nocturia.android.ui.components.AdaptiveNocturiaShell
import app.nocturia.android.ui.components.NocturiaRoutes
import app.nocturia.android.ui.components.NocturiaTab
import app.nocturia.android.ui.screens.AnimeDetailScreen
import app.nocturia.android.ui.screens.CatalogScreen
import app.nocturia.android.ui.screens.ConseilScreen
import app.nocturia.android.ui.screens.HomeScreen
import app.nocturia.android.ui.screens.ProfileSettingsScreen
import app.nocturia.android.ui.screens.SeasonScreen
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
    val quickPrefs: QuickPreferences = QuickPreferences(),
    val homeLoading: Boolean = true,
    val homeError: String? = null,
    val trending: List<AnimeMedia> = emptyList(),
    val seasonAnime: List<AnimeMedia> = emptyList(),
    val topRated: List<AnimeMedia> = emptyList(),
    val popular: List<AnimeMedia> = emptyList(),
    val catalogLoading: Boolean = false,
    val catalogResults: List<AnimeMedia> = emptyList(),
    val catalogInitialSort: String = "POPULARITY_DESC",
    val seasonBrowseLoading: Boolean = false,
    val seasonBrowseResults: List<AnimeMedia> = emptyList(),
    val conseilLoading: Boolean = false,
    val conseilPicks: List<AnimeMedia> = emptyList(),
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
            quickPrefs = localStore.getQuickPreferences(),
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
                val topRatedDef = async { aniList.fetchTopRated() }
                val popularDef = async { aniList.fetchMostPopular() }
                listOf(
                    trendingDef.await(),
                    seasonDef.await(),
                    topRatedDef.await(),
                    popularDef.await()
                )
            }.onSuccess { feeds ->
                val trending = feeds[0]
                val season = feeds[1]
                val topRated = feeds[2]
                val popular = feeds[3]
                if (trending.isEmpty() && season.isEmpty() && topRated.isEmpty() && popular.isEmpty()) {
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
                            topRated = topRated,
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

    fun searchCatalog(
        query: String,
        genre: String,
        format: String,
        sort: String,
        minScore: Int?,
        yearGreater: Int?
    ) {
        viewModelScope.launch {
            _state.update { it.copy(catalogLoading = true) }
            val results = aniList.searchCatalog(
                search = query,
                genre = genre,
                format = format,
                minScore = minScore,
                yearGreater = yearGreater,
                sort = sort
            )
            _state.update { it.copy(catalogLoading = false, catalogResults = results) }
        }
    }

    fun setCatalogInitialSort(sort: String) {
        _state.update { it.copy(catalogInitialSort = sort) }
    }

    fun loadSeasonBrowse(season: String, year: Int, format: String) {
        viewModelScope.launch {
            _state.update { it.copy(seasonBrowseLoading = true) }
            val results = aniList.fetchSeasonBy(season = season, year = year, format = format)
            _state.update { it.copy(seasonBrowseLoading = false, seasonBrowseResults = results) }
        }
    }

    fun loadConseilMood(genre: String, format: String, sort: String, minScore: Int?) {
        viewModelScope.launch {
            _state.update { it.copy(conseilLoading = true) }
            val results = aniList.searchCatalog(
                genre = genre,
                format = format,
                minScore = minScore,
                sort = sort,
                perPage = 24
            )
            _state.update { it.copy(conseilLoading = false, conseilPicks = results) }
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

    fun updateQuickPrefs(prefs: QuickPreferences) {
        localStore.setQuickPreferences(prefs)
        _state.update { it.copy(quickPrefs = prefs) }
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

    fun toggleFavoriteForAnime(anime: AnimeMedia) {
        val current = _state.value.watchList
        val existing = current.firstOrNull { it.animeId == anime.id }
        val updated = if (existing != null) {
            current.map {
                if (it.animeId == anime.id) it.copy(isFavorite = !it.isFavorite, updatedAt = System.currentTimeMillis())
                else it
            }
        } else {
            listOf(
                WatchListItem(
                    animeId = anime.id,
                    title = anime.title.display(),
                    coverImage = anime.coverImage.best(),
                    status = "À voir",
                    isFavorite = true,
                    totalEpisodes = anime.episodeTotal,
                    language = _state.value.defaultLanguage.code
                )
            ) + current
        }
        localStore.saveWatchList(updated)
        _state.update { it.copy(watchList = updated) }
        if (_state.value.vercelUser != null) {
            updated.firstOrNull { it.animeId == anime.id }?.let { item ->
                viewModelScope.launch { vercelApi.upsertWatchListItem(item) }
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

    fun removeHistoryItem(animeId: Int) {
        val updated = _state.value.history.filterNot { it.animeId == animeId }
        localStore.saveWatchHistory(updated)
        _state.update { it.copy(history = updated) }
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
    val context = LocalContext.current
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    val shellRoutes = setOf(
        NocturiaTab.HOME.route,
        NocturiaTab.CATALOG.route,
        NocturiaTab.SEASON.route,
        NocturiaTab.CONSEIL.route,
        NocturiaRoutes.WATCHLIST,
        NocturiaRoutes.SETTINGS
    )

    fun navigateDetail(
        animeId: Int,
        autoPlay: Boolean = false,
        season: Int = 0,
        episode: Int = 0
    ) {
        navController.navigate("detail/$animeId?autoPlay=$autoPlay&season=$season&episode=$episode")
    }

    fun navigateTopTab(route: String) {
        navController.navigate(route) {
            popUpTo(NocturiaTab.HOME.route) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    NocturiaTheme(themeId = state.themeId) {
        AdaptiveNocturiaShell(
            currentRoute = currentRoute,
            showNavigation = currentRoute in shellRoutes,
            showTopHeader = currentRoute in shellRoutes,
            warmFilterEnabled = state.quickPrefs.warmFilter,
            vercelUser = state.vercelUser,
            watchListCount = state.watchList.size,
            onSelectTab = { tab -> navigateTopTab(tab.route) },
            onOpenSearch = { navigateTopTab(NocturiaTab.CATALOG.route) },
            onOpenWatchList = { navigateTopTab(NocturiaRoutes.WATCHLIST) },
            onOpenSettings = { navigateTopTab(NocturiaRoutes.SETTINGS) },
            onOpenTopRanking = {
                vm.setCatalogInitialSort("SCORE_DESC")
                navigateTopTab(NocturiaTab.CATALOG.route)
            },
            onOpenSurprise = {
                val pool = (state.trending + state.topRated + state.seasonAnime).distinctBy { it.id }
                pool.randomOrNull()?.let { navigateDetail(it.id) }
                    ?: navigateTopTab(NocturiaTab.CONSEIL.route)
            },
            onOpenWebRelay = {
                runCatching {
                    CustomTabsIntent.Builder()
                        .setShowTitle(true)
                        .build()
                        .launchUrl(context, Uri.parse(NocturiaConfig.VERCEL_BASE_URL))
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
                        topRated = state.topRated,
                        popular = state.popular,
                        history = state.history,
                        watchListIds = state.watchList.map { it.animeId }.toSet(),
                        onRetry = { vm.loadHome() },
                        onAnimeClick = { id -> navigateDetail(id) },
                        onPlayAnime = { anime -> navigateDetail(anime.id, autoPlay = true) },
                        onResumeHistory = { item ->
                            navigateDetail(
                                animeId = item.animeId,
                                autoPlay = true,
                                season = item.season,
                                episode = item.episode
                            )
                        },
                        onRemoveHistory = { vm.removeHistoryItem(it) },
                        onToggleWatchList = { vm.toggleWatchList(it) },
                        onOpenCatalog = { navigateTopTab(NocturiaTab.CATALOG.route) }
                    )
                }

                composable(NocturiaTab.CATALOG.route) {
                    CatalogScreen(
                        results = state.catalogResults,
                        loading = state.catalogLoading,
                        initialSort = state.catalogInitialSort,
                        onSearch = { q, g, f, s, minScore, yearGreater ->
                            vm.searchCatalog(q, g, f, s, minScore, yearGreater)
                        },
                        onAnimeClick = { id -> navigateDetail(id) }
                    )
                }

                composable(NocturiaTab.SEASON.route) {
                    SeasonScreen(
                        items = state.seasonBrowseResults,
                        loading = state.seasonBrowseLoading,
                        onLoadSeason = { season, year, format ->
                            vm.loadSeasonBrowse(season, year, format)
                        },
                        onAnimeClick = { id -> navigateDetail(id) }
                    )
                }

                composable(NocturiaTab.CONSEIL.route) {
                    ConseilScreen(
                        picks = state.conseilPicks,
                        loading = state.conseilLoading,
                        onLoadMood = { genre, format, sort, minScore ->
                            vm.loadConseilMood(genre, format, sort, minScore)
                        },
                        onAnimeClick = { id -> navigateDetail(id) },
                        onPlayAnime = { anime -> navigateDetail(anime.id, autoPlay = true) }
                    )
                }

                composable(NocturiaRoutes.WATCHLIST) {
                    WatchListScreen(
                        watchList = state.watchList,
                        history = state.history,
                        isSyncedWithVercel = state.vercelUser != null,
                        onAnimeClick = { id -> navigateDetail(id) },
                        onResumeHistory = { item ->
                            navigateDetail(
                                animeId = item.animeId,
                                autoPlay = true,
                                season = item.season,
                                episode = item.episode
                            )
                        },
                        onCycleStatus = { vm.cycleStatus(it) },
                        onToggleFavorite = { vm.toggleFavorite(it) },
                        onRemoveFromList = { vm.removeFromWatchList(it) }
                    )
                }

                composable(NocturiaRoutes.SETTINGS) {
                    ProfileSettingsScreen(
                        user = state.vercelUser,
                        serverOnline = state.serverOnline,
                        selectedTheme = state.themeId,
                        defaultLanguage = state.defaultLanguage,
                        quickPrefs = state.quickPrefs,
                        watchListCount = state.watchList.size,
                        historyCount = state.history.size,
                        onSelectTheme = { vm.selectTheme(it) },
                        onSelectLanguage = { vm.selectDefaultLanguage(it) },
                        onUpdateQuickPrefs = { vm.updateQuickPrefs(it) },
                        onRefreshServer = { vm.refreshVercelRelay() },
                        onOpenWatchList = { navigateTopTab(NocturiaRoutes.WATCHLIST) },
                        onLogout = { vm.logout() }
                    )
                }

                composable(
                    route = "detail/{animeId}?autoPlay={autoPlay}&season={season}&episode={episode}",
                    arguments = listOf(
                        navArgument("animeId") { type = NavType.IntType },
                        navArgument("autoPlay") { type = NavType.BoolType; defaultValue = false },
                        navArgument("season") { type = NavType.IntType; defaultValue = 0 },
                        navArgument("episode") { type = NavType.IntType; defaultValue = 0 }
                    )
                ) { entry ->
                    val animeId = entry.arguments?.getInt("animeId") ?: 0
                    val autoPlay = entry.arguments?.getBoolean("autoPlay") ?: false
                    val argSeason = entry.arguments?.getInt("season")?.takeIf { it > 0 }
                    val argEpisode = entry.arguments?.getInt("episode")?.takeIf { it > 0 }

                    val savedHistory = state.history.firstOrNull { it.animeId == animeId }
                    val savedItem = state.watchList.firstOrNull { it.animeId == animeId }

                    LaunchedEffect(animeId) { vm.loadDetail(animeId) }
                    AnimeDetailScreen(
                        detail = state.activeDetail?.takeIf { it.id == animeId },
                        loading = state.detailLoading,
                        inWatchList = savedItem != null,
                        isFavorite = savedItem?.isFavorite == true,
                        spoilerFree = state.quickPrefs.spoilerFree,
                        initialSeason = argSeason ?: savedHistory?.season,
                        initialEpisode = argEpisode ?: savedHistory?.episode,
                        autoScrollToPlayer = autoPlay,
                        defaultLanguage = state.defaultLanguage,
                        streamResolver = vm.streamResolver,
                        onBack = { navController.popBackStack() },
                        onToggleWatchList = { vm.toggleWatchList(it) },
                        onToggleFavorite = { vm.toggleFavoriteForAnime(it) },
                        onRecordProgress = { anime, season, ep, lang ->
                            vm.recordWatchProgress(
                                animeId = anime.id,
                                title = anime.title.display(),
                                coverImage = anime.coverImage.best(),
                                season = season,
                                episode = ep,
                                totalEpisodes = anime.episodeTotal,
                                language = lang
                            )
                        },
                        onRecommendationClick = { recId -> navigateDetail(recId) }
                    )
                }
            }
        }
    }
}
