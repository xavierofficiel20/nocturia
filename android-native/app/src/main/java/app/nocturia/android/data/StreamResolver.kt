package app.nocturia.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

class StreamResolver {
    private val json = Json { ignoreUnknownKeys = true }
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var cache: Map<Int, Pair<Int, String>>? = null

    @Volatile
    private var cacheExpiresAt: Long = 0L

    private suspend fun loadMapping(): Map<Int, Pair<Int, String>> = withContext(Dispatchers.IO) {
        val existing = cache
        if (existing != null && System.currentTimeMillis() < cacheExpiresAt) {
            return@withContext existing
        }
        val request = Request.Builder()
            .url(NocturiaConfig.FRIBB_ANIME_LIST_URL)
            .header("Accept", "application/json")
            .build()

        val parsed = runCatching {
            client.newCall(request).execute().use { res ->
                if (!res.isSuccessful) return@use emptyMap()
                val text = res.body?.string().orEmpty()
                val arr = json.parseToJsonElement(text) as? JsonArray ?: return@use emptyMap()
                val map = HashMap<Int, Pair<Int, String>>(arr.size)
                for (el in arr) {
                    val obj = el.jsonObject
                    val anilistId = obj["anilist_id"]?.jsonPrimitive?.intOrNull ?: continue
                    if (anilistId <= 0) continue
                    val tmdbObj = obj["themoviedb_id"] as? kotlinx.serialization.json.JsonObject
                        ?: continue
                    val rawType = obj["type"]?.jsonPrimitive?.content
                    val tvId = tmdbObj["tv"]?.jsonPrimitive?.intOrNull
                    val movieId = tmdbObj["movie"]?.jsonPrimitive?.intOrNull
                    val isMovie = rawType == "MOVIE" || (movieId != null && tvId == null)
                    val tmdbId = if (isMovie) movieId else tvId
                    if (tmdbId != null && tmdbId > 0) {
                        map[anilistId] = tmdbId to (if (isMovie) "movie" else "tv")
                    }
                }
                map
            }
        }.getOrDefault(emptyMap())

        if (parsed.isNotEmpty()) {
            cache = parsed
            cacheExpiresAt = System.currentTimeMillis() + 24L * 60L * 60L * 1000L
        }
        parsed
    }

    /**
     * Resolves an AniList anime (preferring the series root ID when available, matching heiwa.server.ts)
     * into the official HeiwaStream embed URL.
     */
    suspend fun resolveStream(
        anilistId: Int,
        rootAniListId: Int? = null,
        format: String?,
        season: Int,
        episode: Int
    ): ResolvedStream? {
        val map = loadMapping()
        val mapping = (rootAniListId?.let { map[it] }) ?: map[anilistId] ?: return null
        val (tmdbId, mappedType) = mapping
        val mediaType = if (format == "MOVIE") "movie" else mappedType
        val embedUrl = buildEmbedUrl(tmdbId, mediaType, season, episode)
        return ResolvedStream(tmdbId = tmdbId, mediaType = mediaType, embedUrl = embedUrl)
    }

    fun buildEmbedUrl(tmdbId: Int, mediaType: String, season: Int, episode: Int): String {
        return if (mediaType == "movie") {
            "https://heiwastream.fr/embed/movie/$tmdbId?site=${NocturiaConfig.HEIWA_SITE_KEY}"
        } else {
            val s = season.coerceAtLeast(1).toString().padStart(2, '0')
            val e = episode.coerceAtLeast(1).toString().padStart(2, '0')
            "https://heiwastream.fr/embed/tv/$tmdbId/$s/$e?site=${NocturiaConfig.HEIWA_SITE_KEY}"
        }
    }
}
