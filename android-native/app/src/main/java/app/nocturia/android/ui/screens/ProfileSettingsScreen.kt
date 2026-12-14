package app.nocturia.android.ui.screens

import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.nocturia.android.data.AudioLanguage
import app.nocturia.android.data.NocturiaConfig
import app.nocturia.android.data.NocturiaThemeId
import app.nocturia.android.data.VercelUser

@Composable
fun ProfileSettingsScreen(
    user: VercelUser?,
    serverOnline: Boolean?,
    selectedTheme: NocturiaThemeId,
    defaultLanguage: AudioLanguage,
    watchListCount: Int,
    historyCount: Int,
    onSelectTheme: (NocturiaThemeId) -> Unit,
    onSelectLanguage: (AudioLanguage) -> Unit,
    onRefreshServer: () -> Unit,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    val topInset = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = topInset + 12.dp),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        item(key = "header") {
            Text(
                text = "Profil & Paramètres",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground
            )
        }

        // Vercel server relay status card
        item(key = "server-relay") {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = if (serverOnline == true) Icons.Rounded.CloudDone else Icons.Rounded.CloudOff,
                                contentDescription = null,
                                tint = if (serverOnline == true) Color(0xFF34D399) else MaterialTheme.colorScheme.primary
                            )
                            Column {
                                Text(
                                    text = user?.displayName ?: "Mode invité local",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Relai Vercel · nocturia-ten.vercel.app",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        IconButton(onClick = onRefreshServer) {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = "Actualiser la connexion",
                                tint = MaterialTheme.colorScheme.primary
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        StatChip(
                            label = "Ma Liste",
                            value = "$watchListCount",
                            modifier = Modifier.weight(1f)
                        )
                        StatChip(
                            label = "Épisodes vus",
                            value = "$historyCount",
                            modifier = Modifier.weight(1f)
                        )
                    }

                    if (user != null) {
                        OutlinedButton(
                            onClick = onLogout,
                            shape = MaterialTheme.shapes.large,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Se déconnecter")
                        }
                    } else {
                        Button(
                            onClick = {
                                val intent = CustomTabsIntent.Builder().build()
                                intent.launchUrl(
                                    context,
                                    Uri.parse("${NocturiaConfig.VERCEL_BASE_URL}/connexion")
                                )
                            },
                            shape = MaterialTheme.shapes.large,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Ouvrir mon compte Nocturia")
                        }
                    }
                }
            }
        }

        // Default Audio Language
        item(key = "language") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Langue par défaut",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AudioLanguage.entries.forEach { lang ->
                        FilterChip(
                            selected = defaultLanguage == lang,
                            onClick = { onSelectLanguage(lang) },
                            label = { Text(lang.code) }
                        )
                    }
                }
            }
        }

        // Classic Themes
        item(key = "themes-classic") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Thèmes Nocturia",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground
                )
                NocturiaThemeId.entries.filter { !it.isUltraMythic }.forEach { theme ->
                    ThemeOptionCard(
                        theme = theme,
                        selected = selectedTheme == theme,
                        onClick = { onSelectTheme(theme) }
                    )
                }
            }
        }

        // Ultra Mythique Universes
        item(key = "themes-ultra") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = Color(0xFFFACC15),
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "Univers Ultra Mythiques",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }
                NocturiaThemeId.entries.filter { it.isUltraMythic }.forEach { theme ->
                    ThemeOptionCard(
                        theme = theme,
                        selected = selectedTheme == theme,
                        onClick = { onSelectTheme(theme) }
                    )
                }
            }
        }
    }
}

@Composable
private fun StatChip(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun ThemeOptionCard(
    theme: NocturiaThemeId,
    selected: Boolean,
    onClick: () -> Unit
) {
    val swatchColor = when (theme) {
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

    Surface(
        shape = MaterialTheme.shapes.medium,
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
        else MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary
            else MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(swatchColor),
                contentAlignment = Alignment.Center
            ) {
                if (selected) {
                    Icon(
                        imageVector = Icons.Rounded.Check,
                        contentDescription = null,
                        tint = if (theme.isLight || theme == NocturiaThemeId.ARCADE) Color.Black else Color.White,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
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
            if (theme.isUltraMythic) {
                Surface(
                    shape = MaterialTheme.shapes.small,
                    color = Color(0xFFFACC15).copy(alpha = 0.16f)
                ) {
                    Text(
                        text = "ULTRA",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFFFACC15),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
        }
    }
}
