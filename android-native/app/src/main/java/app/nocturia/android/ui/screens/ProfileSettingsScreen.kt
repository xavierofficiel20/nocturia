package app.nocturia.android.ui.screens

import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.DataSaverOn
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.OpenInBrowser
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.nocturia.android.data.AudioLanguage
import app.nocturia.android.data.NocturiaConfig
import app.nocturia.android.data.NocturiaThemeId
import app.nocturia.android.data.QuickPreferences
import app.nocturia.android.data.VercelUser
import coil.compose.AsyncImage

private enum class SettingsPanel {
    MAIN,
    THEMES,
    RELAY
}

private fun themePreviewColor(theme: NocturiaThemeId): Color = when (theme) {
    NocturiaThemeId.VIOLET -> Color(0xFF8B5CF6)
    NocturiaThemeId.SAKURA -> Color(0xFFF472B6)
    NocturiaThemeId.OCEAN -> Color(0xFF38BDF8)
    NocturiaThemeId.BRAISE -> Color(0xFFFB923C)
    NocturiaThemeId.JADE -> Color(0xFF34D399)
    NocturiaThemeId.NEOTOKYO -> Color(0xFF22D3EE)
    NocturiaThemeId.KAZE -> Color(0xFF256C4F)
    NocturiaThemeId.TORII -> Color(0xFFEAB308)
    NocturiaThemeId.ARCADE -> Color(0xFFFACC15)
    NocturiaThemeId.ASTRAL -> Color(0xFFC4B5FD)
}

/**
 * Exact native Compose mirror of src/components/nocturia/MobileSettings.tsx:
 * - Serif "Paramètres" + subtitle
 * - Compact "Aperçu en direct" card with active theme & "▶ Regarder" pill
 * - 2x3 "Accès rapides" toggle grid (Mode Cinéma, Nuit chaude, Anti-Spoiler, Mode Discret, Langue, Éco données)
 * - "Ambiances en 1 geste" horizontal pill selector
 * - Grouped drill-down rows: Couleurs et fond (10 themes), Relai Vercel & Compte, Ma Liste & Données
 */
@Composable
fun ProfileSettingsScreen(
    user: VercelUser?,
    serverOnline: Boolean?,
    selectedTheme: NocturiaThemeId,
    defaultLanguage: AudioLanguage,
    quickPrefs: QuickPreferences,
    watchListCount: Int,
    historyCount: Int,
    onSelectTheme: (NocturiaThemeId) -> Unit,
    onSelectLanguage: (AudioLanguage) -> Unit,
    onUpdateQuickPrefs: (QuickPreferences) -> Unit,
    onRefreshServer: () -> Unit,
    onOpenWatchList: () -> Unit,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    var activePanel by remember { mutableStateOf(SettingsPanel.MAIN) }

    fun openExternal(url: String) {
        runCatching {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(context, Uri.parse(url))
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(top = 12.dp, bottom = 28.dp, start = 16.dp, end = 16.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        if (activePanel != SettingsPanel.MAIN) {
            item(key = "back-pill") {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                    modifier = Modifier
                        .clip(CircleShape)
                        .clickable { activePanel = SettingsPanel.MAIN }
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Retour",
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Paramètres",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }

        when (activePanel) {
            SettingsPanel.MAIN -> {
                // Header
                item(key = "settings-header") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Paramètres",
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Text(
                            text = "Personnalise tout Nocturia simplement à une main.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                // Aperçu en direct card
                item(key = "live-preview") {
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Text(
                                    text = "APERÇU EN DIRECT",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = selectedTheme.label,
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = if (selectedTheme.isUltraMythic) "Édition Ultra Mythique · ${defaultLanguage.code}"
                                    else "${selectedTheme.subtitle} · ${defaultLanguage.code}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(Modifier.width(10.dp))
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.PlayArrow,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = "Regarder",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                }
                            }
                        }
                    }
                }

                // Accès rapides (2x3 grid matching MobileSettings.tsx)
                item(key = "quick-toggles") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Accès rapides",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            QuickToggleTile(
                                icon = Icons.Rounded.Movie,
                                title = "Mode Cinéma",
                                subtitle = if (quickPrefs.cinemaMode) "Actif" else "Désactivé",
                                active = quickPrefs.cinemaMode,
                                onClick = {
                                    onUpdateQuickPrefs(quickPrefs.copy(cinemaMode = !quickPrefs.cinemaMode))
                                },
                                modifier = Modifier.weight(1f)
                            )
                            QuickToggleTile(
                                icon = Icons.Rounded.Bedtime,
                                title = "Nuit chaude",
                                subtitle = if (quickPrefs.warmFilter) "Filtre ambre" else "Standard",
                                active = quickPrefs.warmFilter,
                                onClick = {
                                    onUpdateQuickPrefs(quickPrefs.copy(warmFilter = !quickPrefs.warmFilter))
                                },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            QuickToggleTile(
                                icon = Icons.Rounded.VisibilityOff,
                                title = "Anti-Spoiler",
                                subtitle = if (quickPrefs.spoilerFree) "Synopsis caché" else "Visible",
                                active = quickPrefs.spoilerFree,
                                onClick = {
                                    onUpdateQuickPrefs(quickPrefs.copy(spoilerFree = !quickPrefs.spoilerFree))
                                },
                                modifier = Modifier.weight(1f)
                            )
                            QuickToggleTile(
                                icon = Icons.Rounded.Lock,
                                title = "Mode Discret",
                                subtitle = if (quickPrefs.privacyMode) "Privé" else "Normal",
                                active = quickPrefs.privacyMode,
                                onClick = {
                                    onUpdateQuickPrefs(quickPrefs.copy(privacyMode = !quickPrefs.privacyMode))
                                },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            QuickToggleTile(
                                icon = Icons.Rounded.Language,
                                title = "Langue",
                                subtitle = defaultLanguage.code,
                                active = true,
                                onClick = {
                                    val all = AudioLanguage.entries
                                    val next = all[(all.indexOf(defaultLanguage) + 1) % all.size]
                                    onSelectLanguage(next)
                                },
                                modifier = Modifier.weight(1f)
                            )
                            QuickToggleTile(
                                icon = Icons.Rounded.DataSaverOn,
                                title = "Éco données",
                                subtitle = if (quickPrefs.dataSaver) "Activé" else "Auto",
                                active = quickPrefs.dataSaver,
                                onClick = {
                                    onUpdateQuickPrefs(quickPrefs.copy(dataSaver = !quickPrefs.dataSaver))
                                },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                // Ambiances en 1 geste
                item(key = "quick-themes") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Ambiances en 1 geste",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            NocturiaThemeId.entries.forEach { theme ->
                                val selected = theme == selectedTheme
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
                                        .clickable { onSelectTheme(theme) }
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(7.dp),
                                        modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(
                                                    if (selected) MaterialTheme.colorScheme.onPrimary
                                                    else themePreviewColor(theme)
                                                )
                                        )
                                        Text(
                                            text = theme.label,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (selected) MaterialTheme.colorScheme.onPrimary
                                            else MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Grouped drill-down menu rows
                item(key = "settings-menu") {
                    Surface(
                        shape = RoundedCornerShape(24.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))
                    ) {
                        Column {
                            SettingsNavRow(
                                icon = Icons.Rounded.Palette,
                                title = "Couleurs et fond",
                                subtitle = "10 thèmes dont 5 éditions Ultra Mythique",
                                onClick = { activePanel = SettingsPanel.THEMES }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
                            SettingsNavRow(
                                icon = if (serverOnline == true) Icons.Rounded.CloudDone else Icons.Rounded.CloudOff,
                                title = "Relai Vercel & Compte",
                                subtitle = if (serverOnline == true) "Connecté à nocturia-ten.vercel.app"
                                else "Vérifier le relai serveur",
                                onClick = { activePanel = SettingsPanel.RELAY }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
                            SettingsNavRow(
                                icon = Icons.Rounded.Bookmark,
                                title = "Ma Liste & Historique",
                                subtitle = "$watchListCount en liste · $historyCount regardés",
                                onClick = onOpenWatchList
                            )
                        }
                    }
                }
            }

            SettingsPanel.THEMES -> {
                item(key = "themes-title") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Couleurs et fond",
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Text(
                            text = "Change l'ambiance complète de l'application native.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                item(key = "classic-themes") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Thèmes classiques",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        NocturiaThemeId.entries.filterNot { it.isUltraMythic }.forEach { theme ->
                            ThemeSelectionRow(
                                theme = theme,
                                selected = theme == selectedTheme,
                                onClick = { onSelectTheme(theme) }
                            )
                        }
                    }
                }

                item(key = "mythic-themes") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AutoAwesome,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Thèmes ULTRA MYTHIQUE",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        NocturiaThemeId.entries.filter { it.isUltraMythic }.forEach { theme ->
                            ThemeSelectionRow(
                                theme = theme,
                                selected = theme == selectedTheme,
                                onClick = { onSelectTheme(theme) }
                            )
                        }
                    }
                }
            }

            SettingsPanel.RELAY -> {
                item(key = "relay-title") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Relai Vercel & Compte",
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Text(
                            text = "Relai préconfiguré automatiquement, sans configuration.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                item(key = "relay-card") {
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(
                                        imageVector = if (serverOnline == true) Icons.Rounded.CloudDone else Icons.Rounded.CloudOff,
                                        contentDescription = null,
                                        tint = if (serverOnline == true) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Column {
                                        Text(
                                            text = when (serverOnline) {
                                                true -> "Relai Vercel actif"
                                                false -> "Serveur injoignable"
                                                null -> "Vérification…"
                                            },
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = NocturiaConfig.VERCEL_BASE_URL,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                IconButton(onClick = onRefreshServer) {
                                    Icon(
                                        imageVector = Icons.Rounded.Refresh,
                                        contentDescription = "Actualiser",
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                }
                            }

                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))

                            if (user != null) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    AsyncImage(
                                        model = user.discordAvatarUrl,
                                        contentDescription = user.displayName,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .size(46.dp)
                                            .clip(CircleShape)
                                            .background(MaterialTheme.colorScheme.primaryContainer)
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = user.displayName,
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "Synchronisé avec Vercel",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                }
                                OutlinedButton(
                                    onClick = onLogout,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Se déconnecter")
                                }
                            } else {
                                Text(
                                    text = "Connecte ton compte Discord via Nocturia pour synchroniser ta liste et tes épisodes avec le serveur Vercel.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Button(
                                    onClick = { openExternal("${NocturiaConfig.VERCEL_BASE_URL}/api/auth/discord") },
                                    shape = CircleShape,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = MaterialTheme.colorScheme.primary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Rounded.OpenInBrowser, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text("Connexion Discord (Vercel)")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun QuickToggleTile(
    icon: ImageVector,
    title: String,
    subtitle: String,
    active: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = if (active) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.72f)
        else MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            1.dp,
            if (active) MaterialTheme.colorScheme.primary
            else MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
        ),
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(20.dp)
            )
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun SettingsNavRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
            modifier = Modifier.size(38.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Icon(
            imageVector = Icons.Rounded.ChevronRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(18.dp)
        )
    }
}

@Composable
private fun ThemeSelectionRow(
    theme: NocturiaThemeId,
    selected: Boolean,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f)
        else MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary
            else MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(CircleShape)
                    .background(themePreviewColor(theme))
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = theme.label,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = theme.subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            if (selected) {
                Icon(
                    imageVector = Icons.Rounded.Check,
                    contentDescription = "Actif",
                    tint = MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}
