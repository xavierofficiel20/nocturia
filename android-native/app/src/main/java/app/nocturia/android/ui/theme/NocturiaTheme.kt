package app.nocturia.android.ui.theme

import android.app.Activity
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import app.nocturia.android.data.NocturiaThemeId

private fun paletteFor(theme: NocturiaThemeId): ColorScheme = when (theme) {
    NocturiaThemeId.VIOLET -> darkColorScheme(
        primary = Color(0xFF8B5CF6),
        onPrimary = Color(0xFFFFFFFF),
        primaryContainer = Color(0xFF281D4B),
        onPrimaryContainer = Color(0xFFE9DDFF),
        secondary = Color(0xFFA78BFA),
        onSecondary = Color(0xFF140D29),
        background = Color(0xFF08080A),
        onBackground = Color(0xFFF4F4F6),
        surface = Color(0xFF111116),
        onSurface = Color(0xFFF4F4F6),
        surfaceVariant = Color(0xFF191922),
        onSurfaceVariant = Color(0xFFA1A1B0),
        outline = Color(0xFF2D2D3B)
    )

    NocturiaThemeId.SAKURA -> darkColorScheme(
        primary = Color(0xFFF472B6),
        onPrimary = Color(0xFF1B0913),
        primaryContainer = Color(0xFF3E182B),
        onPrimaryContainer = Color(0xFFFFD8EC),
        secondary = Color(0xFFF9A8D4),
        onSecondary = Color(0xFF240B18),
        background = Color(0xFF0B080A),
        onBackground = Color(0xFFFDF2F8),
        surface = Color(0xFF161014),
        onSurface = Color(0xFFFDF2F8),
        surfaceVariant = Color(0xFF21171D),
        onSurfaceVariant = Color(0xFFC0A7B5),
        outline = Color(0xFF3B2834)
    )

    NocturiaThemeId.OCEAN -> darkColorScheme(
        primary = Color(0xFF38BDF8),
        onPrimary = Color(0xFF051822),
        primaryContainer = Color(0xFF0D2E42),
        onPrimaryContainer = Color(0xFFD6F3FF),
        secondary = Color(0xFF7DD3FC),
        onSecondary = Color(0xFF041C29),
        background = Color(0xFF060A0F),
        onBackground = Color(0xFFF0F9FF),
        surface = Color(0xFF0E151E),
        onSurface = Color(0xFFF0F9FF),
        surfaceVariant = Color(0xFF15202E),
        onSurfaceVariant = Color(0xFF94ADC2),
        outline = Color(0xFF25374D)
    )

    NocturiaThemeId.BRAISE -> darkColorScheme(
        primary = Color(0xFFFB923C),
        onPrimary = Color(0xFF1D0D02),
        primaryContainer = Color(0xFF3E1F08),
        onPrimaryContainer = Color(0xFFFFE5CF),
        secondary = Color(0xFFFDBA74),
        onSecondary = Color(0xFF241004),
        background = Color(0xFF0A0807),
        onBackground = Color(0xFFFFF7ED),
        surface = Color(0xFF15110E),
        onSurface = Color(0xFFFFF7ED),
        surfaceVariant = Color(0xFF211A15),
        onSurfaceVariant = Color(0xFFB8A699),
        outline = Color(0xFF3A2D24)
    )

    NocturiaThemeId.JADE -> darkColorScheme(
        primary = Color(0xFF34D399),
        onPrimary = Color(0xFF041D15),
        primaryContainer = Color(0xFF0C3527),
        onPrimaryContainer = Color(0xFFD1FAE5),
        secondary = Color(0xFF6EE7B7),
        onSecondary = Color(0xFF041E16),
        background = Color(0xFF060B09),
        onBackground = Color(0xFFECFDF5),
        surface = Color(0xFF0E1713),
        onSurface = Color(0xFFECFDF5),
        surfaceVariant = Color(0xFF16241E),
        onSurfaceVariant = Color(0xFF93B2A4),
        outline = Color(0xFF263F34)
    )

    NocturiaThemeId.NEOTOKYO -> darkColorScheme(
        primary = Color(0xFF22D3EE),
        onPrimary = Color(0xFF031117),
        primaryContainer = Color(0xFF093142),
        onPrimaryContainer = Color(0xFFCFFAFE),
        secondary = Color(0xFFF43F5E),
        onSecondary = Color(0xFFFFFFFF),
        background = Color(0xFF040710),
        onBackground = Color(0xFFE6F9FF),
        surface = Color(0xFF0A101F),
        onSurface = Color(0xFFE6F9FF),
        surfaceVariant = Color(0xFF10192F),
        onSurfaceVariant = Color(0xFF84A7BC),
        outline = Color(0xFF1E4C63)
    )

    NocturiaThemeId.KAZE -> lightColorScheme(
        primary = Color(0xFF256C4F),
        onPrimary = Color(0xFFFFFDF7),
        primaryContainer = Color(0xFFD7ECDF),
        onPrimaryContainer = Color(0xFF143C2B),
        secondary = Color(0xFFD97706),
        onSecondary = Color(0xFFFFFFFF),
        background = Color(0xFFF6F1E6),
        onBackground = Color(0xFF1D2621),
        surface = Color(0xFFFFFDF8),
        onSurface = Color(0xFF1D2621),
        surfaceVariant = Color(0xFFECE5D5),
        onSurfaceVariant = Color(0xFF516158),
        outline = Color(0xFFC7BEAA)
    )

    NocturiaThemeId.TORII -> darkColorScheme(
        primary = Color(0xFFEAB308),
        onPrimary = Color(0xFF1A1004),
        primaryContainer = Color(0xFF421216),
        onPrimaryContainer = Color(0xFFFEF3C7),
        secondary = Color(0xFFDC2626),
        onSecondary = Color(0xFFFFFBEB),
        background = Color(0xFF090507),
        onBackground = Color(0xFFFCF7EB),
        surface = Color(0xFF140C0F),
        onSurface = Color(0xFFFCF7EB),
        surfaceVariant = Color(0xFF201318),
        onSurfaceVariant = Color(0xFFB5A693),
        outline = Color(0xFF4F3814)
    )

    NocturiaThemeId.ARCADE -> darkColorScheme(
        primary = Color(0xFFFACC15),
        onPrimary = Color(0xFF120D26),
        primaryContainer = Color(0xFF3A1D6E),
        onPrimaryContainer = Color(0xFFFEF08A),
        secondary = Color(0xFFE879F9),
        onSecondary = Color(0xFF1A0926),
        background = Color(0xFF0C0B22),
        onBackground = Color(0xFFF8FAFC),
        surface = Color(0xFF17153B),
        onSurface = Color(0xFFF8FAFC),
        surfaceVariant = Color(0xFF221F52),
        onSurfaceVariant = Color(0xFFA5B4FC),
        outline = Color(0xFF6B5B19)
    )

    NocturiaThemeId.ASTRAL -> darkColorScheme(
        primary = Color(0xFFC4B5FD),
        onPrimary = Color(0xFF090618),
        primaryContainer = Color(0xFF241D4D),
        onPrimaryContainer = Color(0xFFF5F3FF),
        secondary = Color(0xFFFDE68A),
        onSecondary = Color(0xFF1E1603),
        background = Color(0xFF050512),
        onBackground = Color(0xFFF5F3FF),
        surface = Color(0xFF0D0D24),
        onSurface = Color(0xFFF5F3FF),
        surfaceVariant = Color(0xFF151536),
        onSurfaceVariant = Color(0xFFA5A3C7),
        outline = Color(0xFF393268)
    )
}

private fun shapesFor(theme: NocturiaThemeId): Shapes = when (theme) {
    NocturiaThemeId.ARCADE -> Shapes(
        extraSmall = RoundedCornerShape(0.dp),
        small = RoundedCornerShape(0.dp),
        medium = RoundedCornerShape(0.dp),
        large = RoundedCornerShape(0.dp),
        extraLarge = RoundedCornerShape(0.dp)
    )

    NocturiaThemeId.NEOTOKYO -> Shapes(
        extraSmall = RoundedCornerShape(4.dp),
        small = RoundedCornerShape(4.dp),
        medium = RoundedCornerShape(6.dp),
        large = RoundedCornerShape(8.dp),
        extraLarge = RoundedCornerShape(10.dp)
    )

    else -> Shapes(
        extraSmall = RoundedCornerShape(8.dp),
        small = RoundedCornerShape(12.dp),
        medium = RoundedCornerShape(16.dp),
        large = RoundedCornerShape(22.dp),
        extraLarge = RoundedCornerShape(28.dp)
    )
}

private fun typographyFor(theme: NocturiaThemeId): Typography {
    val displayFamily = when (theme) {
        NocturiaThemeId.NEOTOKYO, NocturiaThemeId.ARCADE -> FontFamily.Monospace
        else -> FontFamily.Serif
    }
    return Typography(
        displaySmall = TextStyle(
            fontFamily = displayFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 30.sp,
            lineHeight = 35.sp,
            letterSpacing = (-0.5).sp
        ),
        headlineMedium = TextStyle(
            fontFamily = displayFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 24.sp,
            lineHeight = 29.sp
        ),
        titleLarge = TextStyle(
            fontFamily = displayFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 20.sp,
            lineHeight = 26.sp
        ),
        titleMedium = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.SemiBold,
            fontSize = 15.sp,
            lineHeight = 20.sp
        ),
        bodyMedium = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.Normal,
            fontSize = 14.sp,
            lineHeight = 20.sp
        ),
        labelMedium = TextStyle(
            fontFamily = FontFamily.SansSerif,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
            lineHeight = 16.sp
        ),
        labelSmall = TextStyle(
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Medium,
            fontSize = 11.sp,
            lineHeight = 14.sp
        )
    )
}

@Composable
fun NocturiaTheme(
    themeId: NocturiaThemeId = NocturiaThemeId.VIOLET,
    content: @Composable () -> Unit
) {
    val colorScheme = paletteFor(themeId)
    val shapes = shapesFor(themeId)
    val typography = typographyFor(themeId)
    val view = LocalView.current

    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            val controller = WindowCompat.getInsetsController(window, view)
            controller.isAppearanceLightStatusBars = themeId.isLight
            controller.isAppearanceLightNavigationBars = themeId.isLight
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        shapes = shapes,
        typography = typography,
        content = content
    )
}
