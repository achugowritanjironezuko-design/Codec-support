package com.codeclock.pro.bluetooth

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothA2dp
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothCodecConfig
import android.bluetooth.BluetoothCodecStatus
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.codeclock.pro.model.ActiveCodecSnapshot
import com.codeclock.pro.model.BitsPerSampleOption
import com.codeclock.pro.model.ChannelModeOption
import com.codeclock.pro.model.CodecFamily
import com.codeclock.pro.model.CodecScanResult
import com.codeclock.pro.model.ConnectedHeadset
import com.codeclock.pro.model.DiscoveredCodec
import com.codeclock.pro.model.FidelityTarget
import com.codeclock.pro.model.SampleRateCapability
import com.codeclock.pro.model.SampleRateDecoder
import kotlinx.coroutines.suspendCancellableCoroutine
import java.lang.reflect.Method
import kotlin.coroutines.resume

/**
 * Universal hardware-agnostic scanner that queries [BluetoothA2dp.getCodecStatus] across
 * all Android OEM stacks (Pixel, Samsung OneUI, Xiaomi HyperOS, OnePlus/OPPO ColorOS, Sony, Nothing)
 * and intersects [BluetoothCodecStatus.getCodecsLocalCapabilities] with
 * [BluetoothCodecStatus.getCodecsSelectableCapabilities].
 */
class BluetoothCodecInspector(private val context: Context) {

    private val bluetoothManager: BluetoothManager? =
        context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager

    private val bluetoothAdapter: BluetoothAdapter?
        get() = bluetoothManager?.adapter

    fun hasBluetoothConnectPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun isBluetoothEnabled(): Boolean = bluetoothAdapter?.isEnabled == true

    @SuppressLint("MissingPermission")
    suspend fun scanActiveDevice(): CodecScanResult {
        if (!hasBluetoothConnectPermission() || !isBluetoothEnabled()) {
            return emptyResult()
        }

        val adapter = bluetoothAdapter ?: return emptyResult()

        return suspendCancellableCoroutine { continuation ->
            var resumed = false
            val listener = object : BluetoothProfile.ServiceListener {
                override fun onServiceConnected(profile: Int, proxy: BluetoothProfile?) {
                    val a2dp = proxy as? BluetoothA2dp
                    val result = try {
                        if (a2dp != null) {
                            inspectA2dpProxy(a2dp)
                        } else {
                            emptyResult()
                        }
                    } finally {
                        try {
                            adapter.closeProfileProxy(BluetoothProfile.A2DP, proxy)
                        } catch (_: Throwable) {
                        }
                    }
                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(result)
                    }
                }

                override fun onServiceDisconnected(profile: Int) {
                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(emptyResult())
                    }
                }
            }

            val bound = try {
                adapter.getProfileProxy(context, listener, BluetoothProfile.A2DP)
            } catch (_: Throwable) {
                false
            }

            if (!bound && !resumed && continuation.isActive) {
                resumed = true
                continuation.resume(emptyResult())
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun inspectA2dpProxy(a2dp: BluetoothA2dp): CodecScanResult {
        val connectedDevices = try {
            a2dp.connectedDevices
        } catch (_: Throwable) {
            emptyList()
        }

        val targetDevice: BluetoothDevice? = connectedDevices.firstOrNull { device ->
            try {
                a2dp.isA2dpPlaying(device)
            } catch (_: Throwable) {
                false
            }
        } ?: connectedDevices.firstOrNull()

        if (targetDevice == null) {
            return emptyResult()
        }

        val codecStatus = getCodecStatusReflective(a2dp, targetDevice)
        val headset = ConnectedHeadset(
            name = safeDeviceName(targetDevice),
            address = targetDevice.address ?: "00:00:00:00:00:00",
            isA2dpPlaying = try {
                a2dp.isA2dpPlaying(targetDevice)
            } catch (_: Throwable) {
                false
            }
        )

        if (codecStatus == null) {
            return CodecScanResult(
                headset = headset,
                activeCodec = null,
                discoveredCodecs = emptyList(),
                bestAvailableTarget = null,
                localCapabilityCount = 0,
                selectableCapabilityCount = 0
            )
        }

        return parseCodecStatus(headset, codecStatus)
    }

    fun parseCodecStatus(
        headset: ConnectedHeadset,
        status: BluetoothCodecStatus
    ): CodecScanResult {
        val localCaps: List<BluetoothCodecConfig> = try {
            status.codecsLocalCapabilities
        } catch (_: Throwable) {
            emptyList()
        }

        val selectableCaps: List<BluetoothCodecConfig> = try {
            status.codecsSelectableCapabilities
        } catch (_: Throwable) {
            emptyList()
        }

        val activeConfig: BluetoothCodecConfig? = try {
            status.codecConfig
        } catch (_: Throwable) {
            null
        }

        val localByType = localCaps.groupBy { it.codecType }
        val selectableByType = selectableCaps.groupBy { it.codecType }
        val allTypes = (localByType.keys + selectableByType.keys).distinct()

        val discovered = allTypes.map { rawType ->
            val localList = localByType[rawType].orEmpty()
            val selectableList = selectableByType[rawType].orEmpty()

            val combinedLocalSampleRate = localList.fold(0) { acc, cfg -> acc or cfg.sampleRate }
            val combinedLocalBits = localList.fold(0) { acc, cfg -> acc or cfg.bitsPerSample }
            val combinedLocalChannel = localList.fold(0) { acc, cfg -> acc or cfg.channelMode }

            val combinedSelSampleRate = selectableList.fold(0) { acc, cfg -> acc or cfg.sampleRate }
            val combinedSelBits = selectableList.fold(0) { acc, cfg -> acc or cfg.bitsPerSample }
            val combinedSelChannel = selectableList.fold(0) { acc, cfg -> acc or cfg.channelMode }

            val supportedByPhone = localList.isNotEmpty()
            val supportedByHeadset = selectableList.isNotEmpty()
            val bothSides = supportedByPhone && supportedByHeadset

            val effectiveSampleMask = when {
                bothSides -> combinedLocalSampleRate and combinedSelSampleRate
                supportedByHeadset -> combinedSelSampleRate
                else -> combinedLocalSampleRate
            }.let { mask ->
                if (mask == 0 && bothSides) combinedSelSampleRate.takeIf { it != 0 } ?: combinedLocalSampleRate else mask
            }

            val effectiveBitsMask = when {
                bothSides -> combinedLocalBits and combinedSelBits
                supportedByHeadset -> combinedSelBits
                else -> combinedLocalBits
            }.let { mask ->
                if (mask == 0 && bothSides) combinedSelBits.takeIf { it != 0 } ?: combinedLocalBits else mask
            }

            val effectiveChannelMask = when {
                bothSides -> combinedLocalChannel and combinedSelChannel
                supportedByHeadset -> combinedSelChannel
                else -> combinedLocalChannel
            }.let { mask ->
                if (mask == 0 && bothSides) combinedSelChannel.takeIf { it != 0 } ?: combinedLocalChannel else mask
            }

            val sampleRates = SampleRateDecoder.decodeMask(effectiveSampleMask)
            val bitsOptions = BitsPerSampleOption.decodeMask(effectiveBitsMask)
            val channelOptions = ChannelModeOption.decodeMask(effectiveChannelMask)

            val sampleConfig = selectableList.firstOrNull() ?: localList.firstOrNull()
            val sysName = sampleConfig?.let { getCodecNameReflective(it) }
                ?: "Codec #$rawType"
            val family = CodecFamily.resolve(rawType, sysName)
            val displayName = if (family == CodecFamily.OEM_UNKNOWN && sysName.isNotBlank()) {
                sysName
            } else {
                family.displayName
            }

            val target = if (bothSides) {
                buildHighestFidelityTarget(
                    rawCodecType = rawType,
                    family = family,
                    displayName = displayName,
                    sampleRateMask = effectiveSampleMask,
                    bitsMask = effectiveBitsMask,
                    channelMask = effectiveChannelMask,
                    selectablePrototype = selectableList.firstOrNull()
                )
            } else null

            val score = computeFidelityScore(family, target)

            DiscoveredCodec(
                rawCodecType = rawType,
                systemCodecName = displayName,
                family = family,
                supportedByPhone = supportedByPhone,
                supportedByHeadset = supportedByHeadset,
                supportedSampleRates = sampleRates,
                combinedSampleRateMask = effectiveSampleMask,
                supportedBitsPerSample = bitsOptions,
                supportedChannelModes = channelOptions,
                isCurrentlyActive = activeConfig?.codecType == rawType,
                isSelectableBothSides = bothSides,
                highestFidelityTarget = target,
                fidelityScore = score
            )
        }.sortedWith(
            compareByDescending<DiscoveredCodec> { it.isSelectableBothSides }
                .thenByDescending { it.fidelityScore }
        )

        val bestTarget = discovered
            .firstOrNull { it.isSelectableBothSides && it.highestFidelityTarget != null }
            ?.highestFidelityTarget

        val activeSnapshot = activeConfig?.let { cfg ->
            val sysName = getCodecNameReflective(cfg)
            val family = CodecFamily.resolve(cfg.codecType, sysName)
            val rate = SampleRateDecoder.highestInMask(cfg.sampleRate)
                ?: SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_48000, 48_000, "48 kHz")
            val bits = BitsPerSampleOption.highestInMask(cfg.bitsPerSample)
                ?: BitsPerSampleOption.BITS_16
            val ch = ChannelModeOption.bestStereoOrFallback(cfg.channelMode)
                ?: ChannelModeOption.STEREO

            val estBitrate = estimateBitrateKbps(family, cfg.codecSpecific1, rate, bits)
            val isMax = bestTarget != null &&
                cfg.codecType == bestTarget.rawCodecType &&
                (cfg.sampleRate and bestTarget.sampleRate.bitmask) != 0 &&
                (cfg.bitsPerSample and bestTarget.bitsPerSample.bitmask) != 0 &&
                (cfg.channelMode and bestTarget.channelMode.bitmask) != 0 &&
                (family != CodecFamily.LDAC || cfg.codecSpecific1 == bestTarget.codecSpecific1)

            ActiveCodecSnapshot(
                rawCodecType = cfg.codecType,
                displayName = if (family == CodecFamily.OEM_UNKNOWN) sysName else family.displayName,
                family = family,
                sampleRateLabel = rate.label,
                sampleRateHz = rate.hz,
                sampleRateBitmaskHex = rate.hexMask,
                bitsPerSampleLabel = bits.label,
                bitsPerSample = bits.bits,
                channelModeLabel = ch.label,
                estimatedBitrateKbps = estBitrate,
                codecSpecific1 = cfg.codecSpecific1,
                isMaximumFidelity = isMax
            )
        }

        return CodecScanResult(
            headset = headset,
            activeCodec = activeSnapshot,
            discoveredCodecs = discovered,
            bestAvailableTarget = bestTarget,
            localCapabilityCount = localCaps.size,
            selectableCapabilityCount = selectableCaps.size
        )
    }

    /**
     * Constructs a [BluetoothCodecConfig] targeting the highest sample-rate bitmask
     * (44.1 kHz through 192 kHz up to 768 kHz+), bit depth, stereo channel mode, and maximum bitrate.
     */
    fun buildAndroidCodecConfig(target: FidelityTarget): BluetoothCodecConfig {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            BluetoothCodecConfig.Builder()
                .setCodecType(target.rawCodecType)
                .setCodecPriority(BluetoothCodecConfig.CODEC_PRIORITY_HIGHEST)
                .setSampleRate(target.sampleRate.bitmask)
                .setBitsPerSample(target.bitsPerSample.bitmask)
                .setChannelMode(target.channelMode.bitmask)
                .setCodecSpecific1(target.codecSpecific1)
                .setCodecSpecific2(target.codecSpecific2)
                .setCodecSpecific3(target.codecSpecific3)
                .setCodecSpecific4(target.codecSpecific4)
                .build()
        } else {
            @Suppress("DEPRECATION")
            BluetoothCodecConfig(
                target.rawCodecType,
                BluetoothCodecConfig.CODEC_PRIORITY_HIGHEST,
                target.sampleRate.bitmask,
                target.bitsPerSample.bitmask,
                target.channelMode.bitmask,
                target.codecSpecific1,
                target.codecSpecific2,
                target.codecSpecific3,
                target.codecSpecific4
            )
        }
    }

    private fun buildHighestFidelityTarget(
        rawCodecType: Int,
        family: CodecFamily,
        displayName: String,
        sampleRateMask: Int,
        bitsMask: Int,
        channelMask: Int,
        selectablePrototype: BluetoothCodecConfig?
    ): FidelityTarget {
        val maxRate = SampleRateDecoder.highestInMask(sampleRateMask)
            ?: SampleRateCapability(BluetoothCodecConfig.SAMPLE_RATE_48000, 48_000, "48 kHz")
        val maxBits = BitsPerSampleOption.highestInMask(bitsMask) ?: BitsPerSampleOption.BITS_16
        val stereo = ChannelModeOption.bestStereoOrFallback(channelMask) ?: ChannelModeOption.STEREO

        val (spec1, bitrateKbps, modeLabel) = when (family) {
            CodecFamily.LDAC -> Triple(1000L, if (maxRate.hz >= 96_000 || maxRate.hz == 48_000) 990 else 909, "Fixed High Quality (990 kbps)")
            CodecFamily.APTX_LOSSLESS -> Triple(selectablePrototype?.codecSpecific1 ?: 0L, 1200, "CD Lossless 44.1kHz / 16-bit+")
            CodecFamily.LHDC_V5 -> Triple(selectablePrototype?.codecSpecific1 ?: 5L, 1000, "Max Bitrate 1000 kbps")
            CodecFamily.LHDC_V3 -> Triple(selectablePrototype?.codecSpecific1 ?: 4L, 900, "Max Bitrate 900 kbps")
            CodecFamily.SSC_UHQ -> Triple(selectablePrototype?.codecSpecific1 ?: 0L, 2304, "UHQ 24-bit / 96 kHz Locked")
            CodecFamily.SSC -> Triple(selectablePrototype?.codecSpecific1 ?: 0L, 512, "Fixed High Fidelity")
            CodecFamily.APTX_ADAPTIVE -> Triple(0L, 860, "HQ Mode (Max Bitrate)")
            CodecFamily.APTX_HD -> Triple(0L, 576, "Constant 576 kbps")
            CodecFamily.L2HC -> Triple(selectablePrototype?.codecSpecific1 ?: 0L, 960, "Max 960 kbps")
            CodecFamily.LC3 -> Triple(selectablePrototype?.codecSpecific1 ?: 0L, 345, "High Quality LC3")
            else -> Triple(
                selectablePrototype?.codecSpecific1 ?: 0L,
                family.typicalMaxBitrateKbps,
                if (family.typicalMaxBitrateKbps > 0) "Max ${family.typicalMaxBitrateKbps} kbps" else "Hardware Max"
            )
        }

        return FidelityTarget(
            rawCodecType = rawCodecType,
            family = family,
            displayName = displayName,
            sampleRate = maxRate,
            bitsPerSample = maxBits,
            channelMode = stereo,
            codecSpecific1 = spec1,
            codecSpecific2 = selectablePrototype?.codecSpecific2 ?: 0L,
            codecSpecific3 = selectablePrototype?.codecSpecific3 ?: 0L,
            codecSpecific4 = selectablePrototype?.codecSpecific4 ?: 0L,
            targetBitrateKbps = bitrateKbps,
            bitrateModeLabel = modeLabel
        )
    }

    private fun computeFidelityScore(family: CodecFamily, target: FidelityTarget?): Int {
        if (target == null) return family.priorityRank
        val rateBonus = target.sampleRate.hz / 1000 // scales cleanly across 44.1 -> 192 -> 768 kHz+
        val bitsBonus = target.bitsPerSample.bits * 4
        val stereoBonus = if (target.channelMode.isStereo) 50 else 0
        return family.priorityRank * 10 + rateBonus + bitsBonus + stereoBonus
    }

    private fun estimateBitrateKbps(
        family: CodecFamily,
        codecSpecific1: Long,
        rate: SampleRateCapability,
        bits: BitsPerSampleOption
    ): Int {
        return when (family) {
            CodecFamily.LDAC -> when (codecSpecific1) {
                1000L -> if (rate.hz >= 96_000 || rate.hz == 48_000) 990 else 909
                1001L -> if (rate.hz >= 96_000 || rate.hz == 48_000) 660 else 606
                1002L -> if (rate.hz >= 96_000 || rate.hz == 48_000) 330 else 303
                else -> 660
            }
            CodecFamily.APTX_LOSSLESS -> 1200
            CodecFamily.LHDC_V5 -> 1000
            CodecFamily.LHDC_V3 -> 900
            CodecFamily.SSC_UHQ -> if (bits.bits >= 24 && rate.hz >= 96_000) 2304 else 512
            CodecFamily.SSC -> 512
            CodecFamily.APTX_ADAPTIVE -> 860
            CodecFamily.APTX_HD -> 576
            CodecFamily.APTX -> 384
            CodecFamily.AAC -> 256
            CodecFamily.SBC -> 328
            else -> family.typicalMaxBitrateKbps
        }
    }

    private fun getCodecStatusReflective(
        a2dp: BluetoothA2dp,
        device: BluetoothDevice
    ): BluetoothCodecStatus? {
        return try {
            val method: Method = BluetoothA2dp::class.java.getMethod(
                "getCodecStatus",
                BluetoothDevice::class.java
            )
            method.isAccessible = true
            method.invoke(a2dp, device) as? BluetoothCodecStatus
        } catch (_: Throwable) {
            null
        }
    }

    private fun getCodecNameReflective(config: BluetoothCodecConfig): String {
        return try {
            val method = BluetoothCodecConfig::class.java.getMethod("getCodecName")
            (method.invoke(config) as? String).orEmpty()
        } catch (_: Throwable) {
            ""
        }
    }

    @SuppressLint("MissingPermission")
    private fun safeDeviceName(device: BluetoothDevice): String {
        return try {
            device.name?.takeIf { it.isNotBlank() } ?: "Bluetooth Audio Device"
        } catch (_: Throwable) {
            "Bluetooth Audio Device"
        }
    }

    private fun emptyResult() = CodecScanResult(
        headset = null,
        activeCodec = null,
        discoveredCodecs = emptyList(),
        bestAvailableTarget = null,
        localCapabilityCount = 0,
        selectableCapabilityCount = 0
    )
}
