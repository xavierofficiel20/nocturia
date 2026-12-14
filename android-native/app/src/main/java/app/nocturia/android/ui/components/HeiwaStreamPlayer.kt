package app.nocturia.android.ui.components

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.graphics.Color as AndroidColor
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircleOutline
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.nocturia.android.data.AudioLanguage
import app.nocturia.android.data.NocturiaConfig
import app.nocturia.android.data.ResolvedStream
import app.nocturia.android.data.StreamResolver
import org.json.JSONObject

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

private fun setImmersiveFullscreen(activity: Activity?, enabled: Boolean) {
    val act = activity ?: return
    val window = act.window ?: return
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    if (enabled) {
        act.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    } else {
        act.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        controller.show(WindowInsetsCompat.Type.systemBars())
    }
}

private fun buildHeiwaHostHtml(embedUrl: String): String {
    val safeUrl = embedUrl
        .replace("&", "&amp;")
        .replace("\"", "&quot;")
    return """
        <!DOCTYPE html>
        <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
          <style>
            html, body {
              margin: 0;
              padding: 0;
              width: 100%;
              height: 100%;
              background: #000;
              overflow: hidden;
            }
            iframe {
              position: fixed;
              inset: 0;
              width: 100%;
              height: 100%;
              border: 0;
              background: #000;
            }
          </style>
        </head>
        <body>
          <iframe
            id="heiwa-player"
            src="$safeUrl"
            scrolling="no"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowfullscreen
            webkitallowfullscreen
            mozallowfullscreen
            referrerpolicy="origin"
          ></iframe>
          <script>
            (function () {
              function syncGutter() {
                try {
                  var iframe = document.getElementById('heiwa-player');
                  if (!iframe) return;
                  var isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
                  if (isCoarse) {
                    iframe.style.width = '100%';
                    return;
                  }
                  var p = document.createElement('div');
                  p.style.cssText = 'position:fixed;top:-9999px;width:100px;height:100px;overflow:auto;scrollbar-gutter:stable;scrollbar-width:auto;visibility:hidden;';
                  document.body.appendChild(p);
                  var g = Math.max(0, p.offsetWidth - p.clientWidth);
                  document.body.removeChild(p);
                  iframe.style.width = g > 0 ? ('calc(100% + ' + g + 'px)') : '100%';
                } catch (e) {}
              }
              syncGutter();
              window.addEventListener('resize', syncGutter);
            })();
            window.addEventListener('message', function (event) {
              try {
                if (!event.origin || event.origin.indexOf('heiwastream.fr') === -1) return;
                if (window.NocturiaBridge && typeof window.NocturiaBridge.onHeiwaMessage === 'function') {
                  var payload = typeof event.data === 'string' ? event.data : JSON.stringify(event.data || {});
                  window.NocturiaBridge.onHeiwaMessage(payload);
                }
              } catch (e) {}
            });
          </script>
        </body>
        </html>
    """.trimIndent()
}

private class HeiwaJsBridge(
    private val onProgress: (season: Int, episode: Int) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun onHeiwaMessage(rawJson: String) {
        runCatching {
            val obj = JSONObject(rawJson)
            val data = obj.optJSONObject("data") ?: obj
            val season = data.optInt("season", -1).takeIf { it > 0 }
                ?: obj.optInt("season", -1).takeIf { it > 0 }
            val episode = data.optInt("episode", -1).takeIf { it > 0 }
                ?: obj.optInt("episode", -1).takeIf { it > 0 }
            if (season != null && episode != null) {
                mainHandler.post { onProgress(season, episode) }
            }
        }
    }
}

/**
 * Official HeiwaStream embedded player mirroring src/components/nocturia/AnimePlayer.tsx.
 * Loads the official HeiwaStream iframe inside a host document with baseUrl = https://nocturia-ten.vercel.app/
 * so HeiwaStream validates the authorized Nocturia origin, blocks popup windows cleanly,
 * bridges postMessage progress updates, and supports native landscape fullscreen.
 */
@Composable
fun HeiwaStreamPlayer(
    animeId: Int,
    rootAniListId: Int,
    animeTitle: String,
    format: String?,
    season: Int,
    episode: Int,
    totalEpisodes: Int,
    defaultLanguage: AudioLanguage,
    streamResolver: StreamResolver,
    lightsOff: Boolean,
    onToggleLights: () -> Unit,
    onSeasonEpisodeChanged: (Int, Int) -> Unit,
    onMarkWatched: () -> Unit,
    modifier: Modifier = Modifier
) {
    var resolved by remember(animeId, rootAniListId) { mutableStateOf<ResolvedStream?>(null) }
    var resolving by remember(animeId, rootAniListId) { mutableStateOf(true) }
    var reloadKey by remember { mutableIntStateOf(0) }
    var markedFeedback by remember { mutableStateOf(false) }
    var expandedFullscreen by remember { mutableStateOf(false) }

    LaunchedEffect(animeId, rootAniListId, season, episode, reloadKey) {
        resolving = true
        val stream = streamResolver.resolveStream(
            anilistId = animeId,
            rootAniListId = rootAniListId,
            format = format,
            season = season,
            episode = episode
        )
        resolved = stream
        resolving = false
    }

    val embedUrl = resolved?.embedUrl
    val isMovie = format == "MOVIE" || resolved?.mediaType == "movie"

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // 16:9 Official HeiwaStream Container
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = Color.Black,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                when {
                    resolving -> {
                        Column(
                            modifier = Modifier.align(Alignment.Center),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            CircularProgressIndicator(
                                color = MaterialTheme.colorScheme.primary,
                                strokeWidth = 2.5.dp,
                                modifier = Modifier.size(32.dp)
                            )
                            Text(
                                text = "Chargement de HeiwaStream…",
                                style = MaterialTheme.typography.labelMedium,
                                color = Color.White.copy(alpha = 0.8f)
                            )
                        }
                    }

                    embedUrl == null -> {
                        Column(
                            modifier = Modifier
                                .align(Alignment.Center)
                                .padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "Lecteur HeiwaStream indisponible",
                                style = MaterialTheme.typography.titleMedium,
                                color = Color.White
                            )
                            Text(
                                text = "Cet animé n'est pas encore associé dans l'index TMDB/HeiwaStream.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White.copy(alpha = 0.7f)
                            )
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .clickable { reloadKey++ }
                            ) {
                                Text(
                                    text = "Réessayer",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }

                    !expandedFullscreen -> {
                        HeiwaEmbedWebView(
                            embedUrl = embedUrl,
                            reloadKey = reloadKey,
                            onHeiwaEpisodeUpdate = { s, e -> onSeasonEpisodeChanged(s, e) },
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                }
            }
        }

        // Single-row horizontally scrollable Nocturia mobile player toolbar (matches AnimePlayer.tsx)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Live indicator chip
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f))
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primary)
                    )
                    Text(
                        text = if (isMovie) "Film · ${defaultLanguage.code}" else "S$season · Ép. $episode/$totalEpisodes",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1
                    )
                }
            }

            ToolbarChip(
                icon = Icons.Rounded.LightMode,
                label = if (lightsOff) "Rallumer" else "Lumières",
                active = lightsOff,
                onClick = onToggleLights
            )

            ToolbarChip(
                icon = Icons.Rounded.CheckCircleOutline,
                label = if (markedFeedback) "Ép. $episode noté !" else "Marquer vu",
                active = markedFeedback,
                onClick = {
                    markedFeedback = true
                    onMarkWatched()
                }
            )

            ToolbarChip(
                icon = Icons.Rounded.Refresh,
                label = "Recharger",
                active = false,
                onClick = { reloadKey++ }
            )

            if (embedUrl != null) {
                ToolbarChip(
                    icon = Icons.Rounded.Fullscreen,
                    label = "Plein écran",
                    active = false,
                    onClick = { expandedFullscreen = true }
                )
            }
        }

        // Quick episode stepper strip for multi-episode TV anime (matches web convenience)
        if (!isMovie && totalEpisodes > 1) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val displayCount = totalEpisodes.coerceAtMost(48)
                for (ep in 1..displayCount) {
                    val selected = ep == episode
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            1.dp,
                            if (selected) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
                        ),
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                markedFeedback = false
                                onSeasonEpisodeChanged(season, ep)
                            }
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            if (selected) {
                                Icon(
                                    imageVector = Icons.Rounded.PlayArrow,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.size(14.dp)
                                )
                            }
                            Text(
                                text = "Ép. $ep",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }
        }
    }

    // Native landscape fullscreen dialog when user taps the Nocturia toolbar "Plein écran" button
    if (expandedFullscreen && embedUrl != null) {
        val context = LocalContext.current
        val activity = remember(context) { context.findActivity() }
        DisposableEffect(Unit) {
            setImmersiveFullscreen(activity, true)
            onDispose { setImmersiveFullscreen(activity, false) }
        }

        Dialog(
            onDismissRequest = { expandedFullscreen = false },
            properties = DialogProperties(
                usePlatformDefaultWidth = false,
                decorFitsSystemWindows = false
            )
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black)
            ) {
                HeiwaEmbedWebView(
                    embedUrl = embedUrl,
                    reloadKey = reloadKey,
                    onHeiwaEpisodeUpdate = { s, e -> onSeasonEpisodeChanged(s, e) },
                    modifier = Modifier.fillMaxSize()
                )

                // Compact top overlay exit bar
                Row(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Surface(
                        shape = CircleShape,
                        color = Color.Black.copy(alpha = 0.65f)
                    ) {
                        IconButton(
                            onClick = { expandedFullscreen = false },
                            modifier = Modifier.size(40.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Quitter le plein écran",
                                tint = Color.White
                            )
                        }
                    }
                    Surface(
                        shape = CircleShape,
                        color = Color.Black.copy(alpha = 0.55f)
                    ) {
                        Text(
                            text = if (isMovie) animeTitle else "$animeTitle · S$season Ép.$episode",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolbarChip(
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit
) {
    Surface(
        shape = CircleShape,
        color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            1.dp,
            if (active) MaterialTheme.colorScheme.primary
            else MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
        ),
        modifier = Modifier
            .clip(CircleShape)
            .clickable(onClick = onClick)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(15.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Medium,
                color = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                maxLines = 1
            )
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun HeiwaEmbedWebView(
    embedUrl: String,
    reloadKey: Int,
    onHeiwaEpisodeUpdate: (Int, Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    var customVideoView by remember { mutableStateOf<View?>(null) }
    var customViewCallback by remember { mutableStateOf<WebChromeClient.CustomViewCallback?>(null) }
    var loadedSignature by remember { mutableStateOf("") }

    fun exitHtmlFullscreen() {
        val decor = activity?.window?.decorView as? ViewGroup
        customVideoView?.let { decor?.removeView(it) }
        customVideoView = null
        runCatching { customViewCallback?.onCustomViewHidden() }
        customViewCallback = null
        setImmersiveFullscreen(activity, false)
    }

    BackHandler(enabled = customVideoView != null) {
        exitHtmlFullscreen()
    }

    DisposableEffect(Unit) {
        onDispose {
            if (customVideoView != null) {
                exitHtmlFullscreen()
            }
        }
    }

    val jsBridge = remember(onHeiwaEpisodeUpdate) {
        HeiwaJsBridge { s, e -> onHeiwaEpisodeUpdate(s, e) }
    }

    AndroidView(
        modifier = modifier.background(Color.Black),
        factory = { ctx ->
            WebView(ctx).apply {
                setBackgroundColor(AndroidColor.BLACK)
                isHorizontalScrollBarEnabled = false
                isVerticalScrollBarEnabled = false
                overScrollMode = View.OVER_SCROLL_NEVER

                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.databaseEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                settings.setSupportZoom(false)
                settings.builtInZoomControls = false
                settings.displayZoomControls = false
                settings.loadWithOverviewMode = true
                settings.useWideViewPort = true
                // Block popups cleanly without breaking legitimate video sub-iframes
                settings.setSupportMultipleWindows(true)
                settings.javaScriptCanOpenWindowsAutomatically = false
                settings.userAgentString = settings.userAgentString.replace("; wv", "")

                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

                addJavascriptInterface(jsBridge, "NocturiaBridge")

                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView?,
                        request: WebResourceRequest?
                    ): Boolean {
                        val url = request?.url?.toString().orEmpty()
                        val isMainFrame = request?.isForMainFrame == true
                        // Allow HeiwaStream and sub-frame video streams; block main-frame ad redirects
                        if (!isMainFrame) return false
                        return !(url.startsWith(NocturiaConfig.VERCEL_BASE_URL) ||
                            url.contains("heiwastream.fr"))
                    }
                }

                webChromeClient = object : WebChromeClient() {
                    override fun onCreateWindow(
                        view: WebView?,
                        isDialog: Boolean,
                        isUserGesture: Boolean,
                        resultMsg: android.os.Message?
                    ): Boolean {
                        // Silently reject ad popups
                        return false
                    }

                    override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                        if (view == null) return
                        if (customVideoView != null) {
                            callback?.onCustomViewHidden()
                            return
                        }
                        val decor = activity?.window?.decorView as? ViewGroup ?: return
                        val container = FrameLayout(ctx).apply {
                            setBackgroundColor(AndroidColor.BLACK)
                            addView(
                                view,
                                FrameLayout.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                                )
                            )
                        }
                        decor.addView(
                            container,
                            ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        )
                        customVideoView = container
                        customViewCallback = callback
                        setImmersiveFullscreen(activity, true)
                    }

                    override fun onHideCustomView() {
                        exitHtmlFullscreen()
                    }
                }
            }
        },
        update = { webView ->
            val sig = "$embedUrl#$reloadKey"
            if (loadedSignature != sig) {
                loadedSignature = sig
                webView.loadDataWithBaseURL(
                    "${NocturiaConfig.VERCEL_BASE_URL}/",
                    buildHeiwaHostHtml(embedUrl),
                    "text/html",
                    "UTF-8",
                    null
                )
            }
        }
    )
}
