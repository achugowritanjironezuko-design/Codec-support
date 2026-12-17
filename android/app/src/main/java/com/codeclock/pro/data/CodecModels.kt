package com.codeclock.pro.data

import android.bluetooth.BluetoothCodecConfig

/**
 * Canonical Bluetooth A2DP codecs ranked from highest to baseline fidelity.
 */
enum class AudioCodecType(
    val displayName: String,
    val vendorLabel: String,
    val sourceCodecType: Int,
    val maxBitrateKbps: Int,
    val maxSampleRateHz: Int,
    val maxBitDepth: Int,
    val priorityRank: Int
) {
    LDAC(
        displayName = "LDAC",
        vendorLabel = "Sony Hi-Res Wireless",
        sourceCodecType = BluetoothCodecConfig.SOURCE_CODEC_TYPE_LDAC,
        maxBitrateKbps = 990,
        maxSampleRateHz = 96_000,
        maxBitDepth = 32,
        priorityRank = 1
    ),
    SSC(
        displayName = "SSC",
        vendorLabel = "Samsung Seamless Codec (24-bit Hi-Fi)",
        sourceCodecType = 10, // Vendor-specific SSC codec type on Samsung One UI stacks
        maxBitrateKbps = 512,
        maxSampleRateHz = 96_000,
        maxBitDepth = 24,
        priorityRank = 2
    ),
    APTX_ADAPTIVE(
        displayName = "aptX Adaptive",
        vendorLabel = "Qualcomm Snapdragon Sound",
        sourceCodecType = 4,
        maxBitrateKbps = 860,
        maxSampleRateHz = 96_000,
        maxBitDepth = 24,
        priorityRank = 3
    ),
    APTX_HD(
        displayName = "aptX HD",
        vendorLabel = "Qualcomm 24-bit Audio",
        sourceCodecType = BluetoothCodecConfig.SOURCE_CODEC_TYPE_APTX_HD,
        maxBitrateKbps = 576,
        maxSampleRateHz = 48_000,
        maxBitDepth = 24,
        priorityRank = 4
    ),
    APTX(
        displayName = "aptX",
        vendorLabel = "Qualcomm Classic",
        sourceCodecType = BluetoothCodecConfig.SOURCE_CODEC_TYPE_APTX,
        maxBitrateKbps = 352,
        maxSampleRateHz = 48_000,
        maxBitDepth = 16,
        priorityRank = 5
    ),
    AAC(
        displayName = "AAC",
        vendorLabel = "Advanced Audio Coding",
        sourceCodecType = BluetoothCodecConfig.SOURCE_CODEC_TYPE_AAC,
        maxBitrateKbps = 320,
        maxSampleRateHz = 48_000,
        maxBitDepth = 24,
        priorityRank = 6
    ),
    SBC(
        displayName = "SBC",
        vendorLabel = "Subband Coding (Mandatory Baseline)",
        sourceCodecType = BluetoothCodecConfig.SOURCE_CODEC_TYPE_SBC,
        maxBitrateKbps = 328,
        maxSampleRateHz = 48_000,
        maxBitDepth = 16,
        priorityRank = 7
    );

    companion object {
        fun fromSourceCodecType(codecType: Int): AudioCodecType? =
            entries.firstOrNull { it.sourceCodecType == codecType }
    }
}

data class CodecCapabilityReport(
    val codec: AudioCodecType,
    val supportedByPhone: Boolean,
    val supportedByHeadset: Boolean,
    val isCurrentlyActive: Boolean,
    val supportedSampleRatesHz: List<Int>,
    val supportedBitDepths: List<Int>,
    val supportsStereo: Boolean,
    val phoneSourceNotes: String
) {
    val isMutuallySupported: Boolean
        get() = supportedByPhone && supportedByHeadset
}

data class ConnectedHeadsetInfo(
    val name: String,
    val macAddress: String,
    val isConnected: Boolean,
    val activeCodec: AudioCodecType?,
    val activeSampleRateHz: Int,
    val activeBitDepth: Int,
    val activeChannelMode: String,
    val activeBitrateKbps: Int
)

enum class PrivilegeChannel {
    SHIZUKU,
    ADB_SECURE_SETTINGS,
    STANDARD_REFLECTION
}

data class PrivilegeStatus(
    val shizukuRunning: Boolean,
    val shizukuGranted: Boolean,
    val adbSecureSettingsGranted: Boolean,
    val activeChannel: PrivilegeChannel
)

data class StrictLockConfig(
    val enabled: Boolean = false,
    val preferHighestMutualCodec: Boolean = true,
    val lockMaxSampleRate: Boolean = true,
    val lockMaxBitDepth: Boolean = true,
    val lockStereoMode: Boolean = true,
    val lockLdac990Kbps: Boolean = true,
    val preventDownsampling: Boolean = true
)

data class WatchdogLogEntry(
    val timestampMillis: Long,
    val level: String,
    val message: String
)

data class CodecScanSnapshot(
    val phoneModel: String,
    val androidVersion: String,
    val bluetoothStackLabel: String,
    val hardwareDecoderCount: Int,
    val headset: ConnectedHeadsetInfo?,
    val codecs: List<CodecCapabilityReport>,
    val privilegeStatus: PrivilegeStatus,
    val isScanning: Boolean = false,
    val lastError: String? = null
)
