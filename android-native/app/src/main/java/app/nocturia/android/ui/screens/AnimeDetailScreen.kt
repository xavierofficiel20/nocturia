package app.nocturia.android.ui.screens

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.nocturia.android.data.AnimeDetail
import app.nocturia.android.data.AnimeMedia
import app.nocturia.android.data.AudioLanguage
import app.nocturia.android.data.NocturiaConfig
import app.nocturia.android.data.StreamResolver
import app.nocturia.android.data.genreLabelFr
import app.nocturia.android.ui.components.AnimePosterCard
import app.nocturia.android.ui.components.HeiwaStreamPlayer
import coil.compose.AsyncImage
import kotlinx.coroutines.launch

private enum class DetailSectionTab(val label: String) {
    EPISODES("Épisodes"),
    CHARACTERS("Personnages"),
    RECOMMENDATIONS("Recommandations")
}

/**
 * Exact native Compose mirror of Nocturia mobile anime.$id.tsx:
 * - Centered vertical poster over blurred atmospheric backdrop
 * - Centered meta line (★ score · status · X ép. · year), centered serif title, synopsis
 * - Full-width pill "▶ Regarder l'épisode" button (scrolls straight to embedded HeiwaStream player)
 * - Action bar: [Ma Liste (flex-1)] [♥ Favori] [↗ Partager]
 * - Pill tabs: Épisodes | Personnages | Recommandations
 * - Official HeiwaStreamPlayer embedded directly inside the "Épisodes" tab!
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AnimeDetailScreen(
    detail: AnimeDetail?,
    loading: Boolean,
    inWatchList: Boolean,
    isFavorite: Boolean,
    spoilerFree: Boolean,
    initialSeason: Int?,
    initialEpisode: Int?,
    autoScrollToPlayer: Boolean,
    defaultLanguage: AudioLanguage,
    streamResolver: StreamResolver,
    onBack: () -> Unit,
    onToggleWatchList: (AnimeMedia) -> Unit,
    onToggleFavorite: (AnimeMedia) -> Unit,
    onRecordProgress: (AnimeMedia, Int, Int, AudioLanguage) -> Unit,
    onRecommendationClick: (Int) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val topInset = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val bottomInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()

    var activeTab by remember { mutableStateOf(DetailSectionTab.EPISODES) }
    var expandSynopsis by remember { mutableStateOf(false) }
    var revealSpoiler by remember { mutableStateOf(false) }
    var lightsOff by remember { mutableStateOf(false) }

    val summary = detail?.toSummary()
    val (rootAniListId, resolvedSeason) = remember(detail?.id) {
        detail?.resolveSeriesRoot() ?: (0 to 1)
    }

    var currentSeason by remember(detail?.id, resolvedSeason, initialSeason) {
        mutableIntStateOf((initialSeason?.takeIf { it > 0 }) ?: resolvedSeason)
    }
    var currentEpisode by remember(detail?.id, initialEpisode) {
        mutableIntStateOf((initialEpisode?.takeIf { it > 0 }) ?: 1)
    }

    // Auto-scroll to embedded HeiwaStream player when user tapped "▶ Regarder" or "Reprendre"
    LaunchedEffect(detail?.id, autoScrollToPlayer) {
        if (detail != null && autoScrollToPlayer) {
            activeTab = DetailSectionTab.EPISODES
            listState.animateScrollToItem(index = 2)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        if (loading && detail == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
            }
        } else if (detail == null || summary == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = "Fiche introuvable.",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = bottomInset + 32.dp)
            ) {
                // 0. Centered Mobile Hero Poster + Meta + Title + Synopsis + CTA Buttons
                item(key = "detail-hero") {
                    Box(modifier = Modifier.fillMaxWidth()) {
                        // Blurred atmospheric cover backdrop
                        AsyncImage(
                            model = detail.bannerImage ?: detail.coverImage.best(),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(340.dp)
                                .blur(22.dp)
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(340.dp)
                                .background(
                                    Brush.verticalGradient(
                                        0f to MaterialTheme.colorScheme.background.copy(alpha = 0.45f),
                                        0.55f to MaterialTheme.colorScheme.background.copy(alpha = 0.85f),
                                        1f to MaterialTheme.colorScheme.background
                                    )
                                )
                        )

                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = topInset + 54.dp, start = 18.dp, end = 18.dp)
                        ) {
                            // Centered 2:3 Poster (176dp)
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                shadowElevation = 14.dp,
                                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.14f)),
                                modifier = Modifier
                                    .width(176.dp)
                                    .aspectRatio(2f / 3f)
                            ) {
                                AsyncImage(
                                    model = detail.coverImage.best(),
                                    contentDescription = summary.title.display(),
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                            }

                            Spacer(Modifier.height(16.dp))

                            // Centered meta line: ★ 9.0 · Terminé · 28 ép. · 2023
                            val metaLine = buildList {
                                summary.scoreOutOf10?.let { add("★ $it") }
                                add(summary.statusLabelFr)
                                add("${summary.episodeTotal} ép.")
                                detail.seasonYear?.let { add(it.toString()) }
                            }.joinToString(" · ")

                            Text(
                                text = metaLine,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                                textAlign = TextAlign.Center
                            )

                            Spacer(Modifier.height(6.dp))

                            // Centered Serif Title
                            Text(
                                text = summary.title.display(),
                                style = MaterialTheme.typography.headlineMedium,
                                color = MaterialTheme.colorScheme.onBackground,
                                textAlign = TextAlign.Center
                            )

                            summary.primaryStudio?.let { studio ->
                                Text(
                                    text = studio,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(top = 4.dp)
                                )
                            }

                            Spacer(Modifier.height(10.dp))

                            // Genres pills
                            if (detail.genres.isNotEmpty()) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    detail.genres.take(4).forEach { genre ->
                                        Surface(
                                            shape = CircleShape,
                                            color = MaterialTheme.colorScheme.surface,
                                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))
                                        ) {
                                            Text(
                                                text = genreLabelFr(genre),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(Modifier.height(12.dp))

                            // Expandable Synopsis (respects Anti-Spoiler)
                            if (spoilerFree && !revealSpoiler) {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .clickable { revealSpoiler = true }
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.Center,
                                        modifier = Modifier.padding(12.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.VisibilityOff,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = "Anti-Spoiler actif · Toucher pour lire le synopsis",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            } else {
                                Text(
                                    text = summary.cleanSynopsis,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    textAlign = TextAlign.Center,
                                    maxLines = if (expandSynopsis) Int.MAX_VALUE else 4,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { expandSynopsis = !expandSynopsis }
                                )
                            }

                            Spacer(Modifier.height(18.dp))

                            // Full-width purple pill CTA: "▶ Regarder l'épisode"
                            Button(
                                onClick = {
                                    activeTab = DetailSectionTab.EPISODES
                                    scope.launch { listState.animateScrollToItem(index = 2) }
                                },
                                shape = CircleShape,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(50.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.PlayArrow,
                                    contentDescription = null,
                                    modifier = Modifier.size(22.dp)
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = if (detail.format == "MOVIE") "Regarder le film"
                                    else "Regarder l'épisode $currentEpisode",
                                    style = MaterialTheme.typography.titleMedium
                                )
                            }

                            Spacer(Modifier.height(10.dp))

                            // Secondary row: [Ma Liste (flex-1)] [♥ Favori] [↗ Partager]
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = if (inWatchList) MaterialTheme.colorScheme.primaryContainer
                                    else MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(
                                        1.dp,
                                        if (inWatchList) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(44.dp)
                                        .clip(CircleShape)
                                        .clickable { onToggleWatchList(summary) }
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.Center
                                    ) {
                                        Icon(
                                            imageVector = if (inWatchList) Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,
                                            contentDescription = null,
                                            tint = if (inWatchList) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(Modifier.width(6.dp))
                                        Text(
                                            text = if (inWatchList) "Dans ma liste" else "Ma Liste",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (inWatchList) MaterialTheme.colorScheme.onPrimaryContainer
                                            else MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                }

                                Surface(
                                    shape = CircleShape,
                                    color = if (isFavorite) MaterialTheme.colorScheme.primaryContainer
                                    else MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(
                                        1.dp,
                                        if (isFavorite) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
                                    ),
                                    modifier = Modifier
                                        .size(44.dp)
                                        .clip(CircleShape)
                                        .clickable { onToggleFavorite(summary) }
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = if (isFavorite) Icons.Rounded.Favorite else Icons.Outlined.FavoriteBorder,
                                            contentDescription = "Favori",
                                            tint = if (isFavorite) MaterialTheme.colorScheme.primary
                                            else MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.size(19.dp)
                                        )
                                    }
                                }

                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                                    modifier = Modifier
                                        .size(44.dp)
                                        .clip(CircleShape)
                                        .clickable {
                                            val shareUrl = "${NocturiaConfig.VERCEL_BASE_URL}/anime/${detail.id}"
                                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                                type = "text/plain"
                                                putExtra(
                                                    Intent.EXTRA_TEXT,
                                                    "Regarde ${summary.title.display()} sur Nocturia : $shareUrl"
                                                )
                                            }
                                            context.startActivity(
                                                Intent.createChooser(sendIntent, "Partager cet animé")
                                            )
                                        }
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.Share,
                                            contentDescription = "Partager",
                                            tint = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // 1. Pill Tab Bar (Épisodes | Personnages | Recommandations)
                item(key = "detail-tabs") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp, vertical = 18.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        DetailSectionTab.entries.forEach { tab ->
                            val selected = activeTab == tab
                            Surface(
                                shape = CircleShape,
                                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                                ),
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .clickable { activeTab = tab }
                            ) {
                                Text(
                                    text = tab.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp)
                                )
                            }
                        }
                    }
                }

                // 2. Active Tab Content
                when (activeTab) {
                    DetailSectionTab.EPISODES -> {
                        item(key = "heiwa-player-section") {
                            Column(
                                modifier = Modifier.padding(horizontal = 16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Lecteur HeiwaStream",
                                        style = MaterialTheme.typography.titleLarge,
                                        color = MaterialTheme.colorScheme.onBackground
                                    )
                                    Surface(
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.primaryContainer
                                    ) {
                                        Text(
                                            text = "OFFICIEL",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
                                }

                                HeiwaStreamPlayer(
                                    animeId = detail.id,
                                    rootAniListId = rootAniListId,
                                    animeTitle = summary.title.display(),
                                    format = detail.format,
                                    season = currentSeason,
                                    episode = currentEpisode,
                                    totalEpisodes = summary.episodeTotal,
                                    defaultLanguage = defaultLanguage,
                                    streamResolver = streamResolver,
                                    lightsOff = lightsOff,
                                    onToggleLights = { lightsOff = !lightsOff },
                                    onSeasonEpisodeChanged = { newSeason, newEp ->
                                        currentSeason = newSeason
                                        currentEpisode = newEp
                                        onRecordProgress(summary, newSeason, newEp, defaultLanguage)
                                    },
                                    onMarkWatched = {
                                        onRecordProgress(summary, currentSeason, currentEpisode, defaultLanguage)
                                    }
                                )
                            }
                        }
                    }

                    DetailSectionTab.CHARACTERS -> {
                        item(key = "characters-section") {
                            val chars = detail.characters.edges
                            if (chars.isEmpty()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(24.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "Aucun personnage renseigné.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            } else {
                                LazyRow(
                                    contentPadding = PaddingValues(horizontal = 16.dp),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    items(chars, key = { "${it.node.id}-${it.role}" }) { edge ->
                                        Column(
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                            modifier = Modifier.width(88.dp)
                                        ) {
                                            AsyncImage(
                                                model = edge.node.image.large,
                                                contentDescription = edge.node.name.full,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .size(72.dp)
                                                    .clip(CircleShape)
                                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                                            )
                                            Spacer(Modifier.height(6.dp))
                                            Text(
                                                text = edge.node.name.full,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.onBackground,
                                                textAlign = TextAlign.Center,
                                                maxLines = 2,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = if (edge.role == "MAIN") "Principal" else "Secondaire",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    DetailSectionTab.RECOMMENDATIONS -> {
                        val recs = detail.recommendations.nodes.mapNotNull { it.mediaRecommendation }
                        if (recs.isEmpty()) {
                            item(key = "recs-empty") {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(24.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "Aucune recommandation disponible.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        } else {
                            val rows = recs.chunked(2)
                            items(rows.size, key = { "rec-row-$it" }) { rowIdx ->
                                val rowItems = rows[rowIdx]
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 16.dp, vertical = 6.dp),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    rowItems.forEach { rec ->
                                        AnimePosterCard(
                                            anime = rec,
                                            onClick = { onRecommendationClick(rec.id) },
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }
        }

        // Cinema "Lumières" dim overlay when active (tap outside to restore)
        if (lightsOff) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(topInset + 56.dp)
                    .background(Color.Black.copy(alpha = 0.78f))
                    .clickable { lightsOff = false }
            )
        }

        // Floating Back Button
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)),
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(top = topInset + 8.dp, start = 14.dp)
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier.size(40.dp)
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Retour",
                    tint = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
}
