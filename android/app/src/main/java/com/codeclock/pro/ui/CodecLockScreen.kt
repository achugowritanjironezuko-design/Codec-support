package com.codeclock.pro.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Bluetooth
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Security
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.codeclock.pro.lock.StrictCodecLocker
import com.codeclock.pro.model.DiscoveredCodec
import com.codeclock.pro.model.LockAuditEntry
import com.codeclock.pro.model.PrivilegeMode
import com.codeclock.pro.model.WatchdogStatus
import com.codeclock.pro.ui.theme.AmberDrift
import com.codeclock.pro.ui.theme.CobaltAccent
import com.codeclock.pro.ui.theme.CrimsonAlert
import com.codeclock.pro.ui.theme.EmeraldLock
import com.codeclock.pro.ui.theme.HairlineStroke
import com.codeclock.pro.ui.theme.InkSecondary
import com.codeclock.pro.ui.theme.ObsidianCanvas
import com.codeclock.pro.ui.theme.StudioSurface
import com.codeclock.pro.ui.theme.StudioSurfaceElevated
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CodecLockScreen(
    state: CodecLockUiState,
    onRequestPermissions: () -> Unit,
    onRescan: () -> Unit,
    onToggleStrictLock: (Boolean) -> Unit,
    onSelectPinnedCodec: (DiscoveredCodec?) -> Unit,
    onRequestShizuku: () -> Unit,
    onCopyAdbCommand: () -> Unit,
    onDismissBanner: () -> Unit
) {
    var expandedCodecType by remember { mutableStateOf<Int?>(null) }

    Scaffold(
        containerColor = ObsidianCanvas,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = ObsidianCanvas,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                title = {
                    Text(
                        text = "CodecLock Pro",
                        style = MaterialTheme.typography.headlineSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                },
                actions = {
                    IconButton(onClick = onRescan) {
                        Icon(
                            imageVector = Icons.Outlined.Refresh,
                            contentDescription = "Rescan Bluetooth capabilities"
                        )
                    }
                }
            )
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            if (state.isScanning) {
                item {
                    LinearProgressIndicator(
                        modifier = Modifier.fillMaxWidth(),
                        color = CobaltAccent
                    )
                }
            }

            if (state.statusBanner != null) {
                item {
                    StatusBannerCard(
                        message = state.statusBanner,
                        onDismiss = onDismissBanner
                    )
                }
            }

            if (!state.hasBluetoothPermission) {
                item {
                    PermissionPromptCard(onRequestPermissions = onRequestPermissions)
                }
            }

            // 1. Active Headset & Negotiated Codec Telemetry Card
            item {
                ActiveHeadsetCard(state = state)
            }

            // 2. Primary Action: Strictly Lock Highest Fidelity Toggle + Watchdog Status
            item {
                StrictLockControlCard(
                    state = state,
                    onToggle = onToggleStrictLock,
                    onResetAutoBest = { onSelectPinnedCodec(null) }
                )
            }

            // 3. Privilege Backend Card (Shizuku / ADB Secure Settings)
            item {
                PrivilegeBackendCard(
                    privilegeMode = state.privilegeMode,
                    onRequestShizuku = onRequestShizuku,
                    onCopyAdbCommand = onCopyAdbCommand
                )
            }

            // 4. Discovered Codecs Header
            item {
                val count = state.scanResult?.discoveredCodecs?.size ?: 0
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Discovered Device & Headset Codecs",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = "$count detected",
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                }
            }

            val codecs = state.scanResult?.discoveredCodecs.orEmpty()
            if (codecs.isEmpty()) {
                item {
                    EmptyCapabilitiesCard(
                        isBluetoothEnabled = state.isBluetoothEnabled,
                        hasPermission = state.hasBluetoothPermission,
                        onRescan = onRescan
                    )
                }
            } else {
                items(codecs, key = { it.rawCodecType }) { codec ->
                    DiscoveredCodecCard(
                        codec = codec,
                        isPinned = state.pinnedCodecType == codec.rawCodecType,
                        isExpanded = expandedCodecType == codec.rawCodecType,
                        onToggleExpand = {
                            expandedCodecType =
                                if (expandedCodecType == codec.rawCodecType) null else codec.rawCodecType
                        },
                        onPinCodec = {
                            onSelectPinnedCodec(
                                if (state.pinnedCodecType == codec.rawCodecType) null else codec
                            )
                        }
                    )
                }
            }

            // 5. Watchdog & Locker Audit Trail
            if (state.auditLog.isNotEmpty()) {
                item {
                    Text(
                        text = "Watchdog Audit Log",
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.padding(top = 8.dp)
                    )
                }
                items(state.auditLog.take(10)) { entry ->
                    AuditLogRow(entry = entry)
                }
            }
        }
    }
}

@Composable
private fun ActiveHeadsetCard(state: CodecLockUiState) {
    val scan = state.scanResult
    val headset = scan?.headset
    val active = scan?.activeCodec

    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurface),
        border = BorderStroke(1.dp, HairlineStroke),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Outlined.Bluetooth,
                        contentDescription = null,
                        tint = if (headset != null) CobaltAccent else InkSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = headset?.name ?: "No A2DP Headset Connected",
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (headset != null) {
                    Text(
                        text = if (headset.isA2dpPlaying) "Streaming" else "Connected",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (headset.isA2dpPlaying) EmeraldLock else InkSecondary
                    )
                }
            }

            if (active != null) {
                HorizontalDivider(color = HairlineStroke)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom
                ) {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(end = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = active.displayName,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${active.sampleRateLabel} (${active.sampleRateBitmaskHex}) · ${active.bitsPerSampleLabel} · ${active.channelModeLabel} · ${active.estimatedBitrateKbps} kbps",
                            style = MaterialTheme.typography.labelMedium,
                            color = InkSecondary
                        )
                    }
                    Text(
                        text = if (active.isMaximumFidelity) "Max Fidelity" else "Sub-Optimal",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (active.isMaximumFidelity) EmeraldLock else AmberDrift
                    )
                }
            } else {
                Text(
                    text = if (state.isBluetoothEnabled) {
                        "Connect Bluetooth headphones to inspect codecsLocalCapabilities and codecsSelectableCapabilities."
                    } else {
                        "Bluetooth is disabled. Enable Bluetooth and connect an audio device."
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = InkSecondary
                )
            }
        }
    }
}

@Composable
private fun StrictLockControlCard(
    state: CodecLockUiState,
    onToggle: (Boolean) -> Unit,
    onResetAutoBest: () -> Unit
) {
    val target = state.scanResult?.bestAvailableTarget
    val accent = when (state.watchdogStatus) {
        WatchdogStatus.LOCKED -> EmeraldLock
        WatchdogStatus.REASSERTING -> AmberDrift
        WatchdogStatus.PRIVILEGE_BLOCKED -> CrimsonAlert
        else -> CobaltAccent
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurfaceElevated),
        border = BorderStroke(1.dp, if (state.strictLockEnabled) accent.copy(alpha = 0.6f) else HairlineStroke),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = accent,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Column {
                        Text(
                            text = "Strictly Lock Highest Fidelity",
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = state.watchdogStatus.label,
                            style = MaterialTheme.typography.labelMedium,
                            color = accent
                        )
                    }
                }
                Switch(
                    checked = state.strictLockEnabled,
                    onCheckedChange = onToggle,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = EmeraldLock
                    )
                )
            }

            if (target != null) {
                Text(
                    text = "Target: ${target.displayName} · ${target.sampleRate.label} · ${target.bitsPerSample.label} · ${target.channelMode.label} · ${target.bitrateModeLabel}",
                    style = MaterialTheme.typography.labelMedium,
                    color = InkSecondary
                )
            }

            if (state.pinnedCodecType != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Manual codec pin active",
                        style = MaterialTheme.typography.labelMedium,
                        color = AmberDrift
                    )
                    TextButton(onClick = onResetAutoBest) {
                        Text("Use Auto Highest")
                    }
                }
            }
        }
    }
}

@Composable
private fun PrivilegeBackendCard(
    privilegeMode: PrivilegeMode,
    onRequestShizuku: () -> Unit,
    onCopyAdbCommand: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurface),
        border = BorderStroke(1.dp, HairlineStroke),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = Icons.Outlined.Security,
                    contentDescription = null,
                    tint = if (privilegeMode.canLockCodecs) EmeraldLock else AmberDrift,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = "StrictCodecLocker · ${privilegeMode.label}",
                    style = MaterialTheme.typography.titleMedium
                )
            }

            if (!privilegeMode.canLockCodecs) {
                Text(
                    text = "Android restricts A2DP codec locking to privileged shell/ADB callers. Authorize via Shizuku (recommended, no PC needed after wireless debugging) or grant WRITE_SECURE_SETTINGS via ADB.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = InkSecondary
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = onRequestShizuku,
                        colors = ButtonDefaults.buttonColors(containerColor = CobaltAccent)
                    ) {
                        Text("Authorize Shizuku")
                    }
                    OutlinedButton(onClick = onCopyAdbCommand) {
                        Icon(
                            imageVector = Icons.Outlined.ContentCopy,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Copy ADB")
                    }
                }
                Text(
                    text = StrictCodecLocker.ADB_GRANT_COMMAND,
                    style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.sp),
                    color = InkSecondary,
                    fontFamily = FontFamily.Monospace
                )
            } else {
                Text(
                    text = "Privileged IBluetoothA2dp binder access verified. Foreground watchdog will re-assert max fidelity on any stack drift.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = InkSecondary
                )
            }
        }
    }
}

@Composable
private fun DiscoveredCodecCard(
    codec: DiscoveredCodec,
    isPinned: Boolean,
    isExpanded: Boolean,
    onToggleExpand: () -> Unit,
    onPinCodec: () -> Unit
) {
    val target = codec.highestFidelityTarget
    val borderColor = when {
        codec.isCurrentlyActive -> EmeraldLock
        isPinned -> CobaltAccent
        else -> HairlineStroke
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurface),
        border = BorderStroke(1.dp, borderColor),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onToggleExpand() }
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = codec.systemCodecName,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val summary = buildString {
                        append(if (codec.isSelectableBothSides) "Phone + Headset" else if (codec.supportedByPhone) "Phone Only" else "Headset Only")
                        if (target != null) {
                            append(" · ${target.sampleRate.label} · ${target.bitsPerSample.label} · ${target.targetBitrateKbps} kbps")
                        }
                    }
                    Text(
                        text = summary,
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                }

                if (codec.isCurrentlyActive) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Outlined.CheckCircle,
                            contentDescription = "Active",
                            tint = EmeraldLock,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "Active",
                            style = MaterialTheme.typography.labelMedium,
                            color = EmeraldLock
                        )
                    }
                }
            }

            AnimatedVisibility(visible = isExpanded) {
                Column(
                    modifier = Modifier.padding(top = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    HorizontalDivider(color = HairlineStroke)
                    Text(
                        text = "Raw Codec ID: ${codec.rawCodecType} · Sample Mask: 0x${codec.combinedSampleRateMask.toUInt().toString(16).uppercase().padStart(4, '0')} · OEM: ${if (codec.family.isProprietaryOem) "Yes" else "Standard"}",
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                    Text(
                        text = "Sample Rates: ${codec.supportedSampleRates.joinToString { it.label }.ifEmpty { "None" }}",
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                    Text(
                        text = "Bit Depths: ${codec.supportedBitsPerSample.joinToString { it.label }.ifEmpty { "None" }}",
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                    Text(
                        text = "Channel Modes: ${codec.supportedChannelModes.joinToString { it.label }.ifEmpty { "None" }}",
                        style = MaterialTheme.typography.labelMedium,
                        color = InkSecondary
                    )
                    if (codec.isSelectableBothSides) {
                        OutlinedButton(
                            onClick = onPinCodec,
                            modifier = Modifier.padding(top = 4.dp)
                        ) {
                            Text(if (isPinned) "Unpin (Use Auto Highest)" else "Pin & Lock This Codec")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PermissionPromptCard(onRequestPermissions: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurfaceElevated),
        border = BorderStroke(1.dp, AmberDrift),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Warning, contentDescription = null, tint = AmberDrift)
                Spacer(modifier = Modifier.width(8.dp))
                Text("Bluetooth Permission Required", style = MaterialTheme.typography.titleMedium)
            }
            Text(
                text = "CodecLock Pro needs BLUETOOTH_CONNECT and notification permissions to inspect connected A2DP codec capabilities and keep the fidelity watchdog running.",
                style = MaterialTheme.typography.bodyMedium,
                color = InkSecondary
            )
            Button(onClick = onRequestPermissions) {
                Text("Grant Permissions")
            }
        }
    }
}

@Composable
private fun EmptyCapabilitiesCard(
    isBluetoothEnabled: Boolean,
    hasPermission: Boolean,
    onRescan: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurface),
        border = BorderStroke(1.dp, HairlineStroke),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = if (!hasPermission) {
                    "Grant Bluetooth Connect permission to discover codecs."
                } else if (!isBluetoothEnabled) {
                    "Turn on Bluetooth to inspect hardware codec support."
                } else {
                    "No active A2DP sink found. Connect Bluetooth headphones or speakers, then rescan."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = InkSecondary
            )
            OutlinedButton(onClick = onRescan) {
                Text("Rescan Capabilities")
            }
        }
    }
}

@Composable
private fun StatusBannerCard(message: String, onDismiss: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = StudioSurfaceElevated),
        border = BorderStroke(1.dp, CobaltAccent),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.weight(1f)
            )
            TextButton(onClick = onDismiss) {
                Text("Dismiss")
            }
        }
    }
}

@Composable
private fun AuditLogRow(entry: LockAuditEntry) {
    val timeStr = remember(entry.timestampMillis) {
        SimpleDateFormat("HH:mm:ss", Locale.US).format(Date(entry.timestampMillis))
    }
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = "$timeStr · ${entry.eventType}",
                style = MaterialTheme.typography.labelMedium,
                color = if (entry.succeeded) EmeraldLock else CrimsonAlert
            )
            Text(
                text = entry.detail,
                style = MaterialTheme.typography.bodyMedium,
                color = InkSecondary
            )
        }
    }
}
