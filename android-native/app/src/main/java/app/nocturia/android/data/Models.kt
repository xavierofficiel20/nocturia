package app.nocturia.android.data

import kotlinx.serialization.Serializable
import java.util.Locale

@Serializable
enum class NocturiaThemeId(
    val label: String,
    val subtitle: String,
    val isUltraMythic: Boolean = false,
    val isLight: Boolean = false
) {
    VIOLET("Violet", "Thème signature Nocturia"),
    SAKURA("Sakura", "Teinte rosée cinématographique"),
    OCEAN("Océan", "Bleu abyssal nocturne"),
    BRAISE("Braise", "Ambre chaud & obsidienne"),
    JADE("Jade", "Émeraude calme"),
    NEOTOKYO("Neo-Tokyo 2088", "Cockpit Mecha cyan néon", isUltraMythic = true),
    KAZE("Carnet Aquarelle", "Mode clair papier crème", isUltraMythic = true, isLight = true),
    TORII("Sanctuaire du Torii", "Or & sceaux vermillon", isUltraMythic = true),
    ARCADE("Arcade 16-Bit", "Console rétro 1996", isUltraMythic = true),
    ASTRAL("L'Éveil Astral", "Observatoire céleste", isUltraMythic = true)
}

@Serializable
enum class AudioLanguage(val code: String) {
    VOSTFR("VOSTFR"),
    VF("VF"),
    VO("VO")
}

@Serializable
data class QuickPreferences(
    val cinemaMode: Boolean = false,
    val warmFilter: Boolean = false,
    val spoilerFree: Boolean = false,
    val privacyMode: Boolean = false,
    val dataSaver: Boolean = false
)

@Serializable
data class AnimeTitle(
    val romaji: String? = null,
    val english: String? = null,
    val native: String? = null,
    val userPreferred: String? = null
) {
    fun display(): String =
        english?.takeIf { it.isNotBlank() }
            ?: romaji?.takeIf { it.isNotBlank() }
            ?: userPreferred?.takeIf { it.isNotBlank() }
            ?: native?.takeIf { it.isNotBlank() }
            ?: "Sans titre"
}

@Serializable
data class AnimeCoverImage(
    val extraLarge: String? = null,
    val large: String? = null,
    val color: String? = null
) {
    fun best(): String? = extraLarge ?: large
}

@Serializable
data class AnimeStudioNode(val name: String = "")

@Serializable
data class AnimeStudioConnection(val nodes: List<AnimeStudioNode> = emptyList())

@Serializable
data class NextAiringEpisode(
    val episode: Int = 1,
    val timeUntilAiring: Int? = null
)

@Serializable
data class AnimeMedia(
    val id: Int,
    val title: AnimeTitle = AnimeTitle(),
    val coverImage: AnimeCoverImage = AnimeCoverImage(),
    val bannerImage: String? = null,
    val averageScore: Int? = null,
    val genres: List<String> = emptyList(),
    val seasonYear: Int? = null,
    val season: String? = null,
    val format: String? = null,
    val episodes: Int? = null,
    val status: String? = null,
    val description: String? = null,
    val popularity: Int? = null,
    val studios: AnimeStudioConnection? = null,
    val nextAiringEpisode: NextAiringEpisode? = null
) {
    val scoreOutOf10: String?
        get() = averageScore?.takeIf { it > 0 }?.let { String.format(Locale.US, "%.1f", it / 10.0) }

    val cleanSynopsis: String
        get() = description
            .orEmpty()
            .replace(Regex("<[^>]*>"), " ")
            .replace("&quot;", "\"")
            .replace("&amp;", "&")
            .replace("&#039;", "'")
            .replace(Regex("\\s+"), " ")
            .trim()
            .ifBlank { "Aucun synopsis disponible pour cet animé." }

    val episodeTotal: Int
        get() = episodes?.takeIf { it > 0 }
            ?: nextAiringEpisode?.episode?.minus(1)?.coerceAtLeast(1)
            ?: 12

    val primaryStudio: String?
        get() = studios?.nodes?.firstOrNull()?.name?.takeIf { it.isNotBlank() }

    val statusLabelFr: String
        get() = animeStatusFr(status)
}

@Serializable
data class AnimeRecommendationNode(
    val mediaRecommendation: AnimeMedia? = null
)

@Serializable
data class AnimeRecommendationConnection(
    val nodes: List<AnimeRecommendationNode> = emptyList()
)

@Serializable
data class AnimeCharacterImage(val large: String? = null)

@Serializable
data class AnimeCharacterName(val full: String = "")

@Serializable
data class AnimeCharacterNode(
    val id: Int = 0,
    val name: AnimeCharacterName = AnimeCharacterName(),
    val image: AnimeCharacterImage = AnimeCharacterImage()
)

@Serializable
data class AnimeCharacterEdge(
    val role: String = "",
    val node: AnimeCharacterNode = AnimeCharacterNode()
)

@Serializable
data class AnimeCharacterConnection(
    val edges: List<AnimeCharacterEdge> = emptyList()
)

@Serializable
data class AnimeRelationLeafNode(
    val id: Int = 0,
    val format: String? = null
)

@Serializable
data class AnimeRelationLeafEdge(
    val relationType: String? = null,
    val node: AnimeRelationLeafNode? = null
)

@Serializable
data class AnimeRelationLeafConnection(
    val edges: List<AnimeRelationLeafEdge> = emptyList()
)

@Serializable
data class AnimeRelationNode(
    val id: Int = 0,
    val format: String? = null,
    val episodes: Int? = null,
    val seasonYear: Int? = null,
    val relations: AnimeRelationLeafConnection? = null
)

@Serializable
data class AnimeRelationEdge(
    val relationType: String? = null,
    val node: AnimeRelationNode? = null
)

@Serializable
data class AnimeRelationConnection(
    val edges: List<AnimeRelationEdge> = emptyList()
)

@Serializable
data class AnimeDetail(
    val id: Int,
    val title: AnimeTitle = AnimeTitle(),
    val coverImage: AnimeCoverImage = AnimeCoverImage(),
    val bannerImage: String? = null,
    val averageScore: Int? = null,
    val genres: List<String> = emptyList(),
    val seasonYear: Int? = null,
    val season: String? = null,
    val format: String? = null,
    val episodes: Int? = null,
    val duration: Int? = null,
    val status: String? = null,
    val description: String? = null,
    val studios: AnimeStudioConnection? = null,
    val nextAiringEpisode: NextAiringEpisode? = null,
    val characters: AnimeCharacterConnection = AnimeCharacterConnection(),
    val recommendations: AnimeRecommendationConnection = AnimeRecommendationConnection(),
    val relations: AnimeRelationConnection = AnimeRelationConnection()
) {
    fun toSummary(): AnimeMedia = AnimeMedia(
        id = id,
        title = title,
        coverImage = coverImage,
        bannerImage = bannerImage,
        averageScore = averageScore,
        genres = genres,
        seasonYear = seasonYear,
        season = season,
        format = format,
        episodes = episodes,
        status = status,
        description = description,
        studios = studios,
        nextAiringEpisode = nextAiringEpisode
    )

    /**
     * Walks AniList PREQUEL links (TV / TV_SHORT) to find the root series ID and target season,
     * mirroring getAniListSeriesRoot() on the Nocturia web app so HeiwaStream resolves multi-season anime accurately.
     */
    fun resolveSeriesRoot(): Pair<Int, Int> {
        if (format == "MOVIE") return id to 1
        val tvFormats = setOf("TV", "TV_SHORT")
        var rootId = id
        var season = 1

        val firstPrequel = relations.edges.firstOrNull { edge ->
            edge.relationType == "PREQUEL" && edge.node != null && edge.node.format in tvFormats
        }?.node

        if (firstPrequel != null && firstPrequel.id > 0) {
            rootId = firstPrequel.id
            season += 1
            val secondPrequel = firstPrequel.relations?.edges?.firstOrNull { edge ->
                edge.relationType == "PREQUEL" && edge.node != null && edge.node.format in tvFormats
            }?.node
            if (secondPrequel != null && secondPrequel.id > 0) {
                rootId = secondPrequel.id
                season += 1
            }
        }
        return rootId to season
    }
}

@Serializable
data class WatchListItem(
    val animeId: Int,
    val title: String,
    val coverImage: String? = null,
    val status: String = "À voir",
    val isFavorite: Boolean = false,
    val totalEpisodes: Int = 12,
    val language: String = "VOSTFR",
    val updatedAt: Long = System.currentTimeMillis()
)

@Serializable
data class WatchHistoryItem(
    val animeId: Int,
    val title: String,
    val coverImage: String? = null,
    val season: Int = 1,
    val episode: Int = 1,
    val totalEpisodes: Int = 12,
    val language: String = "VOSTFR",
    val progressSeconds: Int = 0,
    val updatedAt: Long = System.currentTimeMillis()
)

@Serializable
data class VercelUser(
    val discordId: String = "",
    val username: String = "",
    val globalName: String? = null,
    val avatar: String? = null,
    val discordAvatarUrl: String? = null,
    val role: String = "user"
) {
    val displayName: String
        get() = globalName?.takeIf { it.isNotBlank() } ?: username.ifBlank { "Membre Nocturia" }
}

@Serializable
data class AuthMeResponse(
    val authenticated: Boolean = false,
    val user: VercelUser? = null
)

@Serializable
data class VercelProfile(
    val id: String,
    val name: String,
    val bio: String = "",
    val isPrimary: Boolean = false,
    val avatarSource: String = "initial",
    val avatarUrl: String? = null
)

@Serializable
data class ProfilesResponse(
    val ok: Boolean = false,
    val profiles: List<VercelProfile> = emptyList()
)

@Serializable
data class WatchListResponse(
    val ok: Boolean = false,
    val watchList: List<WatchListItem> = emptyList()
)

@Serializable
data class WatchHistoryResponse(
    val ok: Boolean = false,
    val history: List<WatchHistoryItem> = emptyList()
)

data class ResolvedStream(
    val tmdbId: Int,
    val mediaType: String,
    val embedUrl: String
)

fun animeStatusFr(status: String?): String = when (status) {
    "RELEASING" -> "En cours"
    "FINISHED" -> "Terminé"
    "NOT_YET_RELEASED" -> "À venir"
    "CANCELLED" -> "Annulé"
    "HIATUS" -> "En pause"
    else -> "Animé"
}

fun seasonLabelFr(season: String): String = when (season.uppercase()) {
    "WINTER" -> "Hiver"
    "SPRING" -> "Printemps"
    "SUMMER" -> "Été"
    "FALL" -> "Automne"
    else -> season
}

fun genreLabelFr(genre: String): String = when (genre) {
    "Action" -> "Action"
    "Adventure" -> "Aventure"
    "Comedy" -> "Comédie"
    "Drama" -> "Drame"
    "Fantasy" -> "Fantastique"
    "Horror" -> "Horreur"
    "Mystery" -> "Mystère"
    "Psychological" -> "Psychologique"
    "Romance" -> "Romance"
    "Sci-Fi" -> "Sci-Fi"
    "Slice of Life" -> "Tranche de vie"
    "Sports" -> "Sport"
    "Supernatural" -> "Surnaturel"
    "Thriller" -> "Thriller"
    "Mecha" -> "Mecha"
    "Music" -> "Musique"
    else -> genre
}
