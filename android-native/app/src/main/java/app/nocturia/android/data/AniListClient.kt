package app.nocturia.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.Calendar
import java.util.concurrent.TimeUnit

class AniListClient {
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val mediaTypeJson = "application/json; charset=utf-8".toMediaType()

    @Serializable
    private data class GraphQlPageWrapper(val data: PageData? = null)

    @Serializable
    private data class PageData(val Page: MediaPage? = null)

    @Serializable
    private data class MediaPage(val media: List<AnimeMedia> = emptyList())

    @Serializable
    private data class GraphQlDetailWrapper(val data: DetailData? = null)

    @Serializable
    private data class DetailData(val Media: AnimeDetail? = null)

    private val mediaFields = """
        id
        title { romaji english native userPreferred }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        genres
        seasonYear
        season
        format
        episodes
        status
        description(asHtml: false)
        popularity
        studios(isMain: true) { nodes { name } }
        nextAiringEpisode { episode timeUntilAiring }
    """.trimIndent()

    fun currentSeasonAndYear(): Pair<String, Int> {
        val cal = Calendar.getInstance()
        val year = cal.get(Calendar.YEAR)
        val season = when (cal.get(Calendar.MONTH) + 1) {
            in 1..3 -> "WINTER"
            in 4..6 -> "SPRING"
            in 7..9 -> "SUMMER"
            else -> "FALL"
        }
        return season to year
    }

    suspend fun fetchTrending(perPage: Int = 20): List<AnimeMedia> = fetchPage(
        query = """
            query (${"$"}perPage: Int) {
              Page(page: 1, perPage: ${"$"}perPage) {
                media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
                  $mediaFields
                }
              }
            }
        """.trimIndent(),
        variables = buildJsonObject { put("perPage", perPage) }
    )

    suspend fun fetchCurrentSeason(perPage: Int = 20): List<AnimeMedia> {
        val (season, year) = currentSeasonAndYear()
        return fetchSeasonBy(season = season, year = year, perPage = perPage)
    }

    suspend fun fetchSeasonBy(
        season: String,
        year: Int,
        format: String? = null,
        perPage: Int = 28
    ): List<AnimeMedia> {
        val cleanFormat = format?.takeIf { it.isNotBlank() && it != "ALL" }
        val variables = buildJsonObject {
            put("season", season)
            put("year", year)
            put("perPage", perPage)
            if (cleanFormat != null) put("format", cleanFormat)
        }
        return fetchPage(
            query = """
                query (${"$"}season: MediaSeason, ${"$"}year: Int, ${"$"}format: MediaFormat, ${"$"}perPage: Int) {
                  Page(page: 1, perPage: ${"$"}perPage) {
                    media(type: ANIME, season: ${"$"}season, seasonYear: ${"$"}year, format: ${"$"}format, sort: POPULARITY_DESC, isAdult: false) {
                      $mediaFields
                    }
                  }
                }
            """.trimIndent(),
            variables = variables
        )
    }

    suspend fun fetchTopRated(perPage: Int = 20): List<AnimeMedia> = fetchPage(
        query = """
            query (${"$"}perPage: Int) {
              Page(page: 1, perPage: ${"$"}perPage) {
                media(type: ANIME, sort: SCORE_DESC, isAdult: false) {
                  $mediaFields
                }
              }
            }
        """.trimIndent(),
        variables = buildJsonObject { put("perPage", perPage) }
    )

    suspend fun fetchMostPopular(perPage: Int = 20): List<AnimeMedia> = fetchPage(
        query = """
            query (${"$"}perPage: Int) {
              Page(page: 1, perPage: ${"$"}perPage) {
                media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
                  $mediaFields
                }
              }
            }
        """.trimIndent(),
        variables = buildJsonObject { put("perPage", perPage) }
    )

    suspend fun searchCatalog(
        search: String? = null,
        genre: String? = null,
        format: String? = null,
        minScore: Int? = null,
        yearGreater: Int? = null,
        sort: String = "POPULARITY_DESC",
        page: Int = 1,
        perPage: Int = 24
    ): List<AnimeMedia> {
        val cleanSearch = search?.trim()?.takeIf { it.isNotEmpty() }
        val cleanGenre = genre?.trim()?.takeIf { it.isNotEmpty() && it != "Tous" }
        val cleanFormat = format?.trim()?.takeIf { it.isNotEmpty() && it != "Tous" }
        val variables = buildJsonObject {
            put("page", page)
            put("perPage", perPage)
            putJsonArray("sort") { add(JsonPrimitive(sort)) }
            if (cleanSearch != null) put("search", cleanSearch)
            if (cleanGenre != null) put("genre", cleanGenre)
            if (cleanFormat != null) put("format", cleanFormat)
            if (minScore != null && minScore > 0) put("minScore", minScore)
            if (yearGreater != null && yearGreater > 0) put("startDateGreater", yearGreater * 10000)
        }
        return fetchPage(
            query = """
                query (
                  ${"$"}page: Int,
                  ${"$"}perPage: Int,
                  ${"$"}search: String,
                  ${"$"}genre: String,
                  ${"$"}format: MediaFormat,
                  ${"$"}minScore: Int,
                  ${"$"}startDateGreater: FuzzyDateInt,
                  ${"$"}sort: [MediaSort]
                ) {
                  Page(page: ${"$"}page, perPage: ${"$"}perPage) {
                    media(
                      type: ANIME,
                      search: ${"$"}search,
                      genre: ${"$"}genre,
                      format: ${"$"}format,
                      averageScore_greater: ${"$"}minScore,
                      startDate_greater: ${"$"}startDateGreater,
                      sort: ${"$"}sort,
                      isAdult: false
                    ) {
                      $mediaFields
                    }
                  }
                }
            """.trimIndent(),
            variables = variables
        )
    }

    suspend fun fetchDetail(animeId: Int): AnimeDetail? = withContext(Dispatchers.IO) {
        val query = """
            query (${"$"}id: Int) {
              Media(id: ${"$"}id, type: ANIME) {
                $mediaFields
                duration
                characters(sort: [ROLE, FAVOURITES_DESC], perPage: 12) {
                  edges {
                    role
                    node {
                      id
                      name { full }
                      image { large }
                    }
                  }
                }
                recommendations(sort: RATING_DESC, perPage: 10) {
                  nodes {
                    mediaRecommendation {
                      $mediaFields
                    }
                  }
                }
                relations {
                  edges {
                    relationType
                    node {
                      id
                      format
                      episodes
                      seasonYear
                      relations {
                        edges {
                          relationType
                          node {
                            id
                            format
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
        """.trimIndent()
        val payload = buildJsonObject {
            put("query", JsonPrimitive(query))
            put("variables", buildJsonObject { put("id", animeId) })
        }
        val body = executeGraphQl(payload) ?: return@withContext null
        runCatching { json.decodeFromString<GraphQlDetailWrapper>(body).data?.Media }.getOrNull()
    }

    private suspend fun fetchPage(query: String, variables: JsonObject): List<AnimeMedia> =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                put("query", JsonPrimitive(query))
                put("variables", variables)
            }
            val body = executeGraphQl(payload) ?: return@withContext emptyList()
            runCatching {
                json.decodeFromString<GraphQlPageWrapper>(body).data?.Page?.media.orEmpty()
            }.getOrDefault(emptyList())
        }

    private fun executeGraphQl(payload: JsonObject): String? {
        val request = Request.Builder()
            .url(NocturiaConfig.ANILIST_GRAPHQL_URL)
            .post(json.encodeToString(payload).toRequestBody(mediaTypeJson))
            .header("Accept", "application/json")
            .header("Content-Type", "application/json")
            .build()

        return runCatching {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return null
                response.body?.string()
            }
        }.getOrNull()
    }
}
