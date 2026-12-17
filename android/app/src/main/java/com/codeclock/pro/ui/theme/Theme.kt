package com.codeclock.pro.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val ObsidianCanvas = Color(0xFF0A0D12)
val StudioSurface = Color(0xFF121720)
val StudioSurfaceElevated = Color(0xFF19202B)
val HairlineStroke = Color(0xFF252E3D)
val CobaltAccent = Color(0xFF3B82F6)
val EmeraldLock = Color(0xFF10B981)
val AmberDrift = Color(0xFFF59E0B)
val CrimsonAlert = Color(0xFFEF4444)
val InkPrimary = Color(0xFFF1F5F9)
val InkSecondary = Color(0xFF94A3B8)

private val CodecLockColorScheme = darkColorScheme(
    primary = CobaltAccent,
    onPrimary = Color.White,
    secondary = EmeraldLock,
    onSecondary = Color(0xFF052E16),
    tertiary = AmberDrift,
    background = ObsidianCanvas,
    onBackground = InkPrimary,
    surface = StudioSurface,
    onSurface = InkPrimary,
    surfaceVariant = StudioSurfaceElevated,
    onSurfaceVariant = InkSecondary,
    outline = HairlineStroke,
    error = CrimsonAlert
)

private val CodecLockTypography = Typography(
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        letterSpacing = (-0.3).sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp
    )
)

@Composable
fun CodecLockTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CodecLockColorScheme,
        typography = CodecLockTypography,
        content = content
    )
}
