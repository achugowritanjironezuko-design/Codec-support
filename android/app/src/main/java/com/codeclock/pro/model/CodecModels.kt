package com.codeclock.pro.model

import android.bluetooth.BluetoothCodecConfig
import android.os.Build

/**
 * Canonical classification of Bluetooth A2DP codecs across AOSP and vendor stacks
 * (Qualcomm QTI, Samsung SSC, Savitech LHDC/LLAC, Sony LDAC, MediaTek, Huawei L2HC, etc.).
 */
enum class CodecFamily(
    val displayName: String,
    val shortName: String,
    val priorityRank: Int,
    val typicalMaxBitrateKbps: Int,
    val isProprietaryOem: Boolean
) {
    APTX_LOSSLESS("Qualcomm aptX Lossless", "aptX Lossless", 100, 1200, true),
    LHDC_V5("Savitech LHDC V5", "LHDC V5", 95, 1000, true),
    LDAC("Sony LDAC", "LDAC", 92, 990, false),
    SSC_UHQ("Samsung Seamless Codec UHQ", "SSC UHQ", 90, 2304, true),
    SSC("Samsung Seamless Codec", "SSC", 86, 512, true),
    APTX_ADAPTIVE("Qualcomm aptX Adaptive", "aptX Adaptive", 84, 860, true),
    LHDC_V3("Savitech LHDC V3 / V4", "LHDC", 82, 900, true),
    LLAC("Savitech LLAC", "LLAC", 78, 600, true),
    APTX_HD("Qualcomm aptX HD", "aptX HD", 75, 576, false),
    L2HC("Huawei L2HC", "L2HC", 74, 960, true),
    MIHC("Xiaomi MIHC", "MIHC", 72, 900, true),
    LC3("Bluetooth LE Audio LC3", "LC3", 68, 345, false),
    OPUS("Opus A2DP", "Opus", 65, 510, false),
    APTX("Qualcomm aptX", "aptX", 60, 384, false),
    AAC("Advanced Audio Coding", "AAC", 45, 320, false),
    SBC("Subband Coding (Baseline)", "SBC", 20, 328, false),
    OEM_UNKNOWN("Proprietary OEM Codec", "OEM", 70, 0, true);

    companion object {
        fun resolve(rawCodecType: Int, systemCodecName: String? = null): CodecFamily {
            val normalized = systemCodecName?.trim()?.uppercase().orEmpty()

            if (normalized.isNotEmpty()) {
                when {
                    "LOSSLESS" in normalized -> return APTX_LOSSLESS
                    "APTX" in normalized && "ADAPTIVE" in normalized -> return APTX_ADAPTIVE
                    "APTX" in normalized && "HD" in normalized -> return APTX_HD
                    "APTX" in normalized -> return APTX
                    "LDAC" in normalized -> return LDAC
                    "LHDC" in normalized && ("V5" in normalized || "5" in normalized) -> return LHDC_V5
                    "LHDC" in normalized -> return LHDC_V3
                    "LLAC" in normalized -> return LLAC
                    "SSC" in normalized && ("UHQ" in normalized || "24" in normalized) -> return SSC_UHQ
                    "SSC" in normalized || "SCALABLE" in normalized -> return SSC
                    "L2HC" in normalized -> return L2HC
                    "MIHC" in normalized -> return MIHC
                    "LC3" in normalized -> return LC3
                    "OPUS" in normalized -> return OPUS
                    "AAC" in normalized -> return AAC
                    "SBC" in normalized -> return SBC
                }
            }

            return when (rawCodecType) {
                BluetoothCodecConfig.SOURCE_CODEC_TYPE_SBC -> SBC
                BluetoothCodecConfig.SOURCE_CODEC_TYPE_AAC -> AAC
                BluetoothCodecConfig.SOURCE_CODEC_TYPE_APTX -> APTX
                BluetoothCodecConfig.SOURCE_CODEC_TYPE_APTX_HD -> APTX_HD
                BluetoothCodecConfig.SOURCE_CODEC_TYPE_LDAC -> LDAC
                5 -> if (Build.VERSION.SDK_INT >= 33) LC3 else APTX_ADAPTIVE
                6 -> OPUS
                7 -> APTX_ADAPTIVE
                8 -> APTX_LOSSLESS
                9 -> SSC
                10 -> APTX_ADAPTIVE
                11 -> LHDC_V3
                12 -> LHDC_V5
                13 -> LLAC
                14 -> SSC_UHQ
                else -> OEM_UNKNOWN
            }
        }
    }
}

/**
 * Represents any sample rate bit in [BluetoothCodecConfig.getSampleRate], spanning standard
 * AOSP constants (44.1 kHz – 192 kHz) and extended OEM/vendor bitmasks (352.8 kHz, 384 kHz,
 * 705.6 kHz, 768 kHz, 1536 kHz, or dynamically reflected vendor SAMPLE_RATE_* fields).
 */
data class SampleRateCapability(
    val bitmask: Int,
    val hz: Int,
    val label: String,
    val isExtendedOemBit: Boolean = false
) {
    val hexMask: String
        get() = "0x${bitmask.toUInt().toString(16).uppercase().padStart(4, '0')}"
}

object SampleRateDecoder {
    private val standardRates = listOf(
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_44100, 44_100, "44.1 kHz", false),
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_48000, 48_000, "48 kHz", false),
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_88200, 88_200, "88.2 kHz", false),
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_96000, 96_000, "96 kHz", false),
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_176400, 176_400, "176.4 kHz", false),
        SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_192000, 192_000, "192 kHz", false)
    )

    // Extended AOSP / Qualcomm / Savitech / Hi-Res OEM sample-rate bit positions above 192 kHz
    private val extendedKnownBits = mapOf(
        0x0040 to Pair(352_800, "352.8 kHz"),
        0x0080 to Pair(384_000, "384 kHz"),
        0x0100 to Pair(705_600, "705.6 kHz"),
        0x0200 to Pair(768_000, "768 kHz"),
        0x0400 to Pair(1_411_200, "1411.2 kHz"),
        0x0800 to Pair(1_536_000, "1536 kHz")
    )

    // Reflectively discover any vendor-defined SAMPLE_RATE_* constants on BluetoothCodecConfig
    private val reflectedOemRates: Map<Int, SampleRateCapability> by lazy {
        val discovered = mutableMapOf<Int, SampleRateCapability>()
        runCatching {
            BluetoothCodecConfig::class.java.fields.forEach { field ->
                val name = field.name
                if (name.startsWith("SAMPLE_RATE_") && field.type == Int::class.javaPrimitiveType) {
                    val value = field.getInt(null)
                    if (value != 0 && value.countOneBits() == 1) {
                        val hz = name.removePrefix("SAMPLE_RATE_").toIntOrNull()
                        if (hz != null && hz > 0) {
                            val label = if (hz % 1000 == 0) "${hz / 1000} kHz" else "${hz / 1000.0} kHz"
                            discovered[value] = SampleRateCapability(
                                bitmask = value,
                                hz = hz,
                                label = label,
                                isExtendedOemBit = hz > 192_000
                            )
                        }
                    }
                }
            }
        }
        discovered
    }

    /**
     * Scans every set bit in [mask] from bit 0..30 so no hardware-exposed sample rate
     * (from 44.1 kHz through 192 kHz up to 768 kHz+ and custom vendor bits) is ever dropped.
     */
    fun decodeMask(mask: Int): List<SampleRateCapability> {
        if (mask == 0) return emptyList()
        val result = mutableListOf<SampleRateCapability>()

        for (bitIndex in 0..30) {
            val singleBit = 1 shl bitIndex
            if ((mask and singleBit) == 0) continue

            val reflected = reflectedOemRates[singleBit]
            if (reflected != null) {
                result.add(reflected)
                continue
            }

            val standard = standardRates.firstOrNull { it.bitmask == singleBit }
            if (standard != null) {
                result.add(standard)
                continue
            }

            val ext = extendedKnownBits[singleBit]
            if (ext != null) {
                result.add(
                    SampleRateCapability(
                        bitmask = singleBit,
                        hz = ext.first,
                        label = ext.second,
                        isExtendedOemBit = true
                    )
                )
                continue
            }

            // Undocumented vendor bit: preserve raw bitmask and rank above standard rates without inventing Hz
            result.add(
                SampleRateCapability(
                    bitmask = singleBit,
                    hz = 768_000 + bitIndex,
                    label = "Vendor Bit $bitIndex (0x${singleBit.toUInt().toString(16).uppercase().padStart(4, '0')})",
                    isExtendedOemBit = true
                )
            )
        }

        return result.sortedByDescending { it.hz }
    }

    fun highestInMask(mask: Int): SampleRateCapability? =
        decodeMask(mask).maxWithOrNull(compareBy<SampleRateCapability> { it.hz }.thenBy { it.bitmask })
}

enum class BitsPerSampleOption(val bitmask: Int, val bits: Int, val label: String) {
    BITS_32(BluetoothCodecConfig.BITS_PER_SAMPLE_32, 32, "32-bit"),
    BITS_24(BluetoothCodecConfig.BITS_PER_SAMPLE_24, 24, "24-bit"),
    BITS_16(BluetoothCodecConfig.BITS_PER_SAMPLE_16, 16, "16-bit");

    companion object {
        fun decodeMask(mask: Int): List<BitsPerSampleOption> =
            entries.filter { (mask and it.bitmask) != 0 }.sortedByDescending { it.bits }

        fun highestInMask(mask: Int): BitsPerSampleOption? =
            decodeMask(mask).maxByOrNull { it.bits }
    }
}

enum class ChannelModeOption(val bitmask: Int, val label: String, val isStereo: Boolean) {
    STEREO(BluetoothCodecConfig.CHANNEL_MODE_STEREO, "Stereo", true),
    DUAL_CHANNEL(BluetoothCodecConfig.CHANNEL_MODE_DUAL_CHANNEL, "Dual Channel", true),
    MONO(BluetoothCodecConfig.CHANNEL_MODE_MONO, "Mono", false);

    companion object {
        fun decodeMask(mask: Int): List<ChannelModeOption> =
            entries.filter { (mask and it.bitmask) != 0 }

        fun bestStereoOrFallback(mask: Int): ChannelModeOption? =
            when {
                (mask and STEREO.bitmask) != 0 -> STEREO
                (mask and DUAL_CHANNEL.bitmask) != 0 -> DUAL_CHANNEL
                (mask and MONO.bitmask) != 0 -> MONO
                else -> null
            }
    }
}

/**
 * Exact target parameters locked into [BluetoothCodecConfig] for highest-fidelity playback
 * without downsampling or adaptive bitrate throttling.
 */
data class FidelityTarget(
    val rawCodecType: Int,
    val family: CodecFamily,
    val displayName: String,
    val sampleRate: SampleRateCapability,
    val bitsPerSample: BitsPerSampleOption,
    val channelMode: ChannelModeOption,
    val codecSpecific1: Long,
    val codecSpecific2: Long = 0L,
    val codecSpecific3: Long = 0L,
    val codecSpecific4: Long = 0L,
    val targetBitrateKbps: Int,
    val bitrateModeLabel: String
)

/**
 * Result of intersecting `codecsLocalCapabilities` (phone/OS DSP) and
 * `codecsSelectableCapabilities` (connected Bluetooth audio sink).
 */
data class DiscoveredCodec(
    val rawCodecType: Int,
    val systemCodecName: String,
    val family: CodecFamily,
    val supportedByPhone: Boolean,
    val supportedByHeadset: Boolean,
    val supportedSampleRates: List<SampleRateCapability>,
    val combinedSampleRateMask: Int,
    val supportedBitsPerSample: List<BitsPerSampleOption>,
    val supportedChannelModes: List<ChannelModeOption>,
    val isCurrentlyActive: Boolean,
    val isSelectableBothSides: Boolean,
    val highestFidelityTarget: FidelityTarget?,
    val fidelityScore: Int
)

data class ActiveCodecSnapshot(
    val rawCodecType: Int,
    val displayName: String,
    val family: CodecFamily,
    val sampleRateLabel: String,
    val sampleRateHz: Int,
    val sampleRateBitmaskHex: String,
    val bitsPerSampleLabel: String,
    val bitsPerSample: Int,
    val channelModeLabel: String,
    val estimatedBitrateKbps: Int,
    val codecSpecific1: Long,
    val isMaximumFidelity: Boolean
)

data class ConnectedHeadset(
    val name: String,
    val address: String,
    val isA2dpPlaying: Boolean
)

data class CodecScanResult(
    val headset: ConnectedHeadset?,
    val activeCodec: ActiveCodecSnapshot?,
    val discoveredCodecs: List<DiscoveredCodec>,
    val bestAvailableTarget: FidelityTarget?,
    val localCapabilityCount: Int,
    val selectableCapabilityCount: Int,
    val scannedAtMillis: Long = System.currentTimeMillis()
)

enum class PrivilegeMode(val label: String, val canLockCodecs: Boolean) {
    SHIZUKU_READY("Shizuku IPC Active", true),
    SECURE_SETTINGS_GRANTED("ADB Secure Settings", true),
    SHIZUKU_UNAUTHORIZED("Shizuku Permission Needed", false),
    ADB_SETUP_REQUIRED("Shizuku or ADB Required", false)
}

enum class WatchdogStatus(val label: String) {
    INACTIVE("Watchdog Off"),
    LOCKED("Locked · Highest Fidelity"),
    REASSERTING("Drift Detected · Re-locking"),
    WAITING_FOR_DEVICE("Armed · Waiting for Headset"),
    PRIVILEGE_BLOCKED("Blocked · Grant Shizuku/ADB")
}

data class LockAuditEntry(
    val timestampMillis: Long,
    val eventType: String,
    val detail: String,
    val succeeded: Boolean
)
