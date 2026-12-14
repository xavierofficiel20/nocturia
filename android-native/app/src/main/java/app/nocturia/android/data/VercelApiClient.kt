package app.nocturia.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class VercelApiClient(private val localStore: LocalStore) {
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

    private fun Request.Builder.withSession(): Request.Builder {
        val cookie = localStore.getSessionCookie()
        if (!cookie.isNullOrBlank()) {
            header("Cookie", cookie)
        }
        return header("Accept", "application/json")
    }

    suspend fun checkServerHealth(): Boolean = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${NocturiaConfig.VERCEL_BASE_URL}/api/auth/me")
            .get()
            .withSession()
            .build()
        runCatching {
            client.newCall(request).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }

    suspend fun fetchCurrentUser(): AuthMeResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${NocturiaConfig.VERCEL_BASE_URL}/api/auth/me")
            .get()
            .withSession()
            .build()
        runCatching {
            client.newCall(request).execute().use { res ->
                if (!res.isSuccessful) return@use AuthMeResponse()
                val body = res.body?.string().orEmpty()
                json.decodeFromString<AuthMeResponse>(body)
            }
        }.getOrDefault(AuthMeResponse())
    }

    suspend fun fetchProfiles(): List<VercelProfile> = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${NocturiaConfig.VERCEL_BASE_URL}/api/profiles")
            .get()
            .withSession()
            .build()
        runCatching {
            client.newCall(request).execute().use { res ->
                if (!res.isSuccessful) return@use emptyList()
                val body = res.body?.string().orEmpty()
                json.decodeFromString<ProfilesResponse>(body).profiles
            }
        }.getOrDefault(emptyList())
    }

    suspend fun fetchWatchList(profileId: String? = null): List<WatchListItem>? =
        withContext(Dispatchers.IO) {
            val query = if (!profileId.isNullOrBlank()) "?profileId=$profileId" else ""
            val request = Request.Builder()
                .url("${NocturiaConfig.VERCEL_BASE_URL}/api/watch/list$query")
                .get()
                .withSession()
                .build()
            runCatching {
                client.newCall(request).execute().use { res ->
                    if (!res.isSuccessful) return@use null
                    val body = res.body?.string().orEmpty()
                    json.decodeFromString<WatchListResponse>(body).watchList
                }
            }.getOrNull()
        }

    suspend fun upsertWatchListItem(item: WatchListItem, profileId: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                if (!profileId.isNullOrBlank()) put("profileId", profileId)
                put("animeId", item.animeId)
                put("title", item.title)
                if (item.coverImage != null) put("coverImage", item.coverImage)
                put("status", item.status)
                put("isFavorite", item.isFavorite)
                put("totalEpisodes", item.totalEpisodes)
                put("language", item.language)
            }
            val request = Request.Builder()
                .url("${NocturiaConfig.VERCEL_BASE_URL}/api/watch/list")
                .post(json.encodeToString(payload).toRequestBody(mediaTypeJson))
                .withSession()
                .build()
            runCatching {
                client.newCall(request).execute().use { it.isSuccessful }
            }.getOrDefault(false)
        }

    suspend fun deleteWatchListItem(animeId: Int, profileId: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val query = buildString {
                append("?animeId=$animeId")
                if (!profileId.isNullOrBlank()) append("&profileId=$profileId")
            }
            val request = Request.Builder()
                .url("${NocturiaConfig.VERCEL_BASE_URL}/api/watch/list$query")
                .delete()
                .withSession()
                .build()
            runCatching {
                client.newCall(request).execute().use { it.isSuccessful }
            }.getOrDefault(false)
        }

    suspend fun fetchWatchHistory(profileId: String? = null): List<WatchHistoryItem>? =
        withContext(Dispatchers.IO) {
            val query = if (!profileId.isNullOrBlank()) "?profileId=$profileId" else ""
            val request = Request.Builder()
                .url("${NocturiaConfig.VERCEL_BASE_URL}/api/watch/history$query")
                .get()
                .withSession()
                .build()
            runCatching {
                client.newCall(request).execute().use { res ->
                    if (!res.isSuccessful) return@use null
                    val body = res.body?.string().orEmpty()
                    json.decodeFromString<WatchHistoryResponse>(body).history
                }
            }.getOrNull()
        }

    suspend fun saveWatchProgress(item: WatchHistoryItem, profileId: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                if (!profileId.isNullOrBlank()) put("profileId", profileId)
                put("animeId", item.animeId)
                put("title", item.title)
                if (item.coverImage != null) put("coverImage", item.coverImage)
                put("season", item.season)
                put("episode", item.episode)
                put("totalEpisodes", item.totalEpisodes)
                put("language", item.language)
                put("progressSeconds", item.progressSeconds)
            }
            val request = Request.Builder()
                .url("${NocturiaConfig.VERCEL_BASE_URL}/api/watch/progress")
                .post(json.encodeToString(payload).toRequestBody(mediaTypeJson))
                .withSession()
                .build()
            runCatching {
                client.newCall(request).execute().use { it.isSuccessful }
            }.getOrDefault(false)
        }

    suspend fun logout(): Boolean = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${NocturiaConfig.VERCEL_BASE_URL}/api/auth/logout")
            .post("{}".toRequestBody(mediaTypeJson))
            .withSession()
            .build()
        localStore.setSessionCookie(null)
        runCatching {
            client.newCall(request).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }
}
