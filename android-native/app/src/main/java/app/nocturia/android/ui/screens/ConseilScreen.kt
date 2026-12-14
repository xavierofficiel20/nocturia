package app.nocturia.android.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.nocturia.android.data.AnimeMedia
import app.nocturia.android.data.genreLabelFr
import app.nocturia.android.ui.components.AnimePosterCard
import coil.compose.AsyncImage

private data class ConseilMood(
    val id: String,
    val label: String,
    val genre: String,
    val format: String = "Tous",
    val sort: String = "SCORE_DESC",
    val minScore: Int? = 78
)

private val CONSEIL_MOODS = listOf(
    ConseilMood("all", "Surprise totale", "Tous", sort = "SCORE_DESC", minScore = 82),
    ConseilMood("action", "Adrénaline", "Action", sort = "POPULARITY_DESC", minScore = 76),
    ConseilMood("drama", "Émotion", "Drama", sort = "SCORE_DESC", minScore = 80),
    ConseilMood("mind", "Cérébral", "Psychological", sort = "SCORE_DESC", minScore = 78),
    ConseilMood("chill", "Détente", "Slice of Life", sort = "SCORE_DESC", minScore = 76),
    ConseilMood("movie", "Film d'un soir", "Tous", format = "MOVIE", sort = "SCORE_DESC", minScore = 80)
)

/**
 * Native "Conseil" recommendation & surprise picker screen (4th tab in Nocturia mobile bottom bar).
 */
@Composable
fun ConseilScreen(
    picks: List<AnimeMedia>,
    loading: Boolean,
    onLoadMood: (genre: String, format: String, sort: String, minScore: Int?) -> Unit,
    onAnimeClick: (Int) -> Unit,
    onPlayAnime: (AnimeMedia) -> Unit
) {
    var selectedMood by remember { mutableStateOf(CONSEIL_MOODS.first()) }
    var featuredIdx by remember(picks) { mutableIntStateOf(0) }

    LaunchedEffect(selectedMood) {
        onLoadMood(selectedMood.genre, selectedMood.format, selectedMood.sort, selectedMood.minScore)
    }

    val screenWidth = LocalConfiguration.current.screenWidthDp
    val gridCols = if (screenWidth >= 720) 4 else 2

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(top = 12.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item(key = "conseil-header") {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = "CONSEIL NOCTURIA",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                Text(
                    text = "Que regarder ce soir ?",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
            }
        }

        // Mood selector chips
        item(key = "conseil-moods") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CONSEIL_MOODS.forEach { mood ->
                    val selected = mood.id == selectedMood.id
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
                            .clickable {
                                selectedMood = mood
                                featuredIdx = 0
                            }
                    ) {
                        Text(
                            text = mood.label,
                            style = MaterialTheme.typography.labelMedium,
                            color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                        )
                    }
                }
            }
        }

        if (loading && picks.isEmpty()) {
            item(key = "conseil-loading") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(260.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                }
            }
        } else if (picks.isNotEmpty()) {
            val featured = picks[featuredIdx.coerceIn(0, picks.lastIndex)]
            item(key = "conseil-featured") {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                ) {
                    Column {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(16f / 10f)
                                .clickable { onAnimeClick(featured.id) }
                        ) {
                            AsyncImage(
                                model = featured.bannerImage ?: featured.coverImage.best(),
                                contentDescription = featured.title.display(),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(
                                        Brush.verticalGradient(
                                            0f to Color.Transparent,
                                            0.5f to Color.Black.copy(alpha = 0.35f),
                                            1f to Color.Black.copy(alpha = 0.92f)
                                        )
                                    )
                            )
                            Column(
                                modifier = Modifier
                                    .align(Alignment.BottomStart)
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "RECOMMANDATION DU MOMENT",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = featured.title.display(),
                                    style = MaterialTheme.typography.titleLarge,
                                    color = Color.White,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val meta = buildList {
                                    featured.scoreOutOf10?.let { add("★ $it") }
                                    featured.seasonYear?.let { add(it.toString()) }
                                    featured.episodes?.let { add("$it ép.") }
                                    featured.genres.take(2).forEach { add(genreLabelFr(it)) }
                                }.joinToString(" · ")
                                Text(
                                    text = meta,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.82f)
                                )
                            }
                        }

                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Text(
                                text = featured.cleanSynopsis,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 3,
                                overflow = TextOverflow.Ellipsis
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Button(
                                    onClick = { onPlayAnime(featured) },
                                    shape = CircleShape,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = MaterialTheme.colorScheme.primary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(44.dp)
                                ) {
                                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Regarder")
                                }
                                OutlinedButton(
                                    onClick = {
                                        if (picks.size > 1) {
                                            featuredIdx = (featuredIdx + 1) % picks.size
                                        }
                                    },
                                    shape = CircleShape,
                                    modifier = Modifier.height(44.dp)
                                ) {
                                    Icon(Icons.Rounded.Shuffle, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Autre idée")
                                }
                            }
                        }
                    }
                }
            }

            item(key = "conseil-grid-title") {
                Text(
                    text = "Autres pépites · ${selectedMood.label}",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )
            }

            val others = picks.filterNot { it.id == featured.id }.take(12)
            val rows = others.chunked(gridCols)
            items(rows.size, key = { "conseil-row-$it" }) { rowIndex ->
                val rowItems = rows[rowIndex]
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    rowItems.forEach { anime ->
                        AnimePosterCard(
                            anime = anime,
                            onClick = { onAnimeClick(anime.id) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    repeat(gridCols - rowItems.size) {
                        Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }
        }
    }
}
