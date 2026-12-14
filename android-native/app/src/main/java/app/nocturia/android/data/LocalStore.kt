package app.nocturia.android.data

import android.content.Context
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class LocalStore(context: Context) {
    private val prefs = context.getSharedPreferences("nocturia_native_prefs", Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun getTheme(): NocturiaThemeId {
        val raw = prefs.getString(KEY_THEME, NocturiaThemeId.VIOLET.name)
        return runCatching { NocturiaThemeId.valueOf(raw ?: "") }
            .getOrDefault(NocturiaThemeId.VIOLET)
    }

    fun setTheme(theme: NocturiaThemeId) {
        prefs.edit().putString(KEY_THEME, theme.name).apply()
    }

    fun getDefaultLanguage(): AudioLanguage {
        val raw = prefs.getString(KEY_LANG, AudioLanguage.VOSTFR.name)
        return runCatching { AudioLanguage.valueOf(raw ?: "") }
            .getOrDefault(AudioLanguage.VOSTFR)
    }

    fun setDefaultLanguage(language: AudioLanguage) {
        prefs.edit().putString(KEY_LANG, language.name).apply()
    }

    fun getQuickPreferences(): QuickPreferences {
        val raw = prefs.getString(KEY_QUICK_PREFS, null) ?: return QuickPreferences()
        return runCatching { json.decodeFromString<QuickPreferences>(raw) }
            .getOrDefault(QuickPreferences())
    }

    fun setQuickPreferences(quickPreferences: QuickPreferences) {
        prefs.edit().putString(KEY_QUICK_PREFS, json.encodeToString(quickPreferences)).apply()
    }

    fun getSessionCookie(): String? = prefs.getString(KEY_SESSION_COOKIE, null)?.takeIf { it.isNotBlank() }

    fun setSessionCookie(cookie: String?) {
        prefs.edit().putString(KEY_SESSION_COOKIE, cookie?.trim().orEmpty()).apply()
    }

    fun getWatchList(): List<WatchListItem> {
        val raw = prefs.getString(KEY_WATCH_LIST, null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<WatchListItem>>(raw) }.getOrDefault(emptyList())
    }

    fun saveWatchList(items: List<WatchListItem>) {
        prefs.edit().putString(KEY_WATCH_LIST, json.encodeToString(items)).apply()
    }

    fun getWatchHistory(): List<WatchHistoryItem> {
        val raw = prefs.getString(KEY_HISTORY, null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<WatchHistoryItem>>(raw) }.getOrDefault(emptyList())
    }

    fun saveWatchHistory(items: List<WatchHistoryItem>) {
        prefs.edit().putString(KEY_HISTORY, json.encodeToString(items)).apply()
    }

    companion object {
        private const val KEY_THEME = "theme_id"
        private const val KEY_LANG = "default_lang"
        private const val KEY_QUICK_PREFS = "quick_prefs_json"
        private const val KEY_SESSION_COOKIE = "vercel_session_cookie"
        private const val KEY_WATCH_LIST = "watch_list_json"
        private const val KEY_HISTORY = "watch_history_json"
    }
}
