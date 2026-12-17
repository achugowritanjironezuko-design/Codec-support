package com.codeclock.pro.lock

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothA2dp
import android.bluetooth.BluetoothCodecConfig
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.AttributionSource
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import android.os.IInterface
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.codeclock.pro.bluetooth.BluetoothCodecInspector
import com.codeclock.pro.model.FidelityTarget
import com.codeclock.pro.model.LockAuditEntry
import com.codeclock.pro.model.PrivilegeMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import rikka.shizuku.Shizuku
import rikka.shizuku.ShizukuBinderWrapper
import rikka.shizuku.SystemServiceHelper
import kotlin.coroutines.resume

/**
 * Privileged repository responsible for enforcing "Strictly Lock Highest Fidelity".
 *
 * Uses Shizuku [ShizukuBinderWrapper] around Android's system `IBluetoothA2dp` binder
 * (obtained via [SystemServiceHelper] or the A2DP proxy's underlying binder, with UID 2000
 * `AttributionSource` support on Android 12–15) or ADB-granted `WRITE_SECURE_SETTINGS`
 * + `BluetoothA2dp.setCodecConfigPreference` reflection to lock sample rate, bit depth,
 * stereo channel mode, and maximum bitrate without downsampling.
 */
class StrictCodecLocker(
    private val context: Context,
    private val inspector: BluetoothCodecInspector = BluetoothCodecInspector(context)
) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val _strictLockEnabled = MutableStateFlow(prefs.getBoolean(KEY_STRICT_LOCK, false))
    val strictLockEnabled: StateFlow<Boolean> = _strictLockEnabled.asStateFlow()

    private val _pinnedCodecType = MutableStateFlow(
        if (prefs.contains(KEY_PINNED_CODEC_TYPE)) prefs.getInt(KEY_PINNED_CODEC_TYPE, -1) else null
    )
    val pinnedCodecType: StateFlow<Int?> = _pinnedCodecType.asStateFlow()

    private val _auditLog = MutableStateFlow<List<LockAuditEntry>>(emptyList())
    val auditLog: StateFlow<List<LockAuditEntry>> = _auditLog.asStateFlow()

    fun setStrictLockEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_STRICT_LOCK, enabled).apply()
        _strictLockEnabled.value = enabled
        appendAudit(
            eventType = if (enabled) "STRICT_LOCK_ARMED" else "STRICT_LOCK_DISARMED",
            detail = if (enabled) "Highest-fidelity enforcement enabled" else "Watchdog enforcement paused",
            succeeded = true
        )
    }

    fun setPinnedCodecType(rawCodecType: Int?) {
        prefs.edit().apply {
            if (rawCodecType == null) remove(KEY_PINNED_CODEC_TYPE)
            else putInt(KEY_PINNED_CODEC_TYPE, rawCodecType)
        }.apply()
        _pinnedCodecType.value = rawCodecType
    }

    fun detectPrivilegeMode(): PrivilegeMode {
        val shizukuRunning = try {
            Shizuku.pingBinder()
        } catch (_: Throwable) {
            false
        }

        if (shizukuRunning) {
            val granted = try {
                Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
            } catch (_: Throwable) {
                false
            }
            return if (granted) {
                PrivilegeMode.SHIZUKU_READY
            } else {
                PrivilegeMode.SHIZUKU_UNAUTHORIZED
            }
        }

        val hasSecureSettings = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.WRITE_SECURE_SETTINGS
        ) == PackageManager.PERMISSION_GRANTED

        return if (hasSecureSettings) {
            PrivilegeMode.SECURE_SETTINGS_GRANTED
        } else {
            PrivilegeMode.ADB_SETUP_REQUIRED
        }
    }

    fun requestShizukuPermission(requestCode: Int = SHIZUKU_REQUEST_CODE) {
        try {
            if (Shizuku.pingBinder() && Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED) {
                Shizuku.requestPermission(requestCode)
            }
        } catch (t: Throwable) {
            appendAudit("SHIZUKU_REQUEST_FAIL", t.message ?: "Shizuku binder unavailable", false)
        }
    }

    suspend fun enforceHighestFidelity(): Result<FidelityTarget> = withContext(Dispatchers.IO) {
        val scan = inspector.scanActiveDevice()
        val headset = scan.headset
            ?: return@withContext Result.failure(IllegalStateException("No A2DP Bluetooth headset connected"))

        val pinnedType = _pinnedCodecType.value
        val chosenCodec = if (pinnedType != null) {
            scan.discoveredCodecs.firstOrNull {
                it.rawCodecType == pinnedType && it.isSelectableBothSides && it.highestFidelityTarget != null
            }
        } else {
            null
        }

        val target = chosenCodec?.highestFidelityTarget ?: scan.bestAvailableTarget
            ?: return@withContext Result.failure(IllegalStateException("No selectable A2DP codec capabilities exposed"))

        val active = scan.activeCodec
        if (active != null &&
            active.rawCodecType == target.rawCodecType &&
            active.sampleRateHz == target.sampleRate.hz &&
            active.bitsPerSample == target.bitsPerSample.bits &&
            active.channelModeLabel == target.channelMode.label &&
            (target.family.name != "LDAC" || active.codecSpecific1 == target.codecSpecific1)
        ) {
            return@withContext Result.success(target)
        }

        val privilege = detectPrivilegeMode()
        val config = inspector.buildAndroidCodecConfig(target)

        val applied = when (privilege) {
            PrivilegeMode.SHIZUKU_READY -> applyViaShizukuAndProxy(headset.address, config)
            PrivilegeMode.SECURE_SETTINGS_GRANTED -> applyViaSecureSettingsAndProxy(headset.address, config, target)
            PrivilegeMode.SHIZUKU_UNAUTHORIZED, PrivilegeMode.ADB_SETUP_REQUIRED -> {
                applyViaProfileProxyOnly(headset.address, config)
            }
        }

        if (applied) {
            appendAudit(
                eventType = "FIDELITY_LOCKED",
                detail = "${target.displayName} · ${target.sampleRate.label} (${target.sampleRate.hexMask}) · ${target.bitsPerSample.label} · ${target.channelMode.label} · ${target.targetBitrateKbps} kbps (${privilege.label})",
                succeeded = true
            )
            Result.success(target)
        } else {
            val msg = "Privilege required (${privilege.label}) to override ${headset.name} codec config"
            appendAudit("LOCK_DENIED", msg, false)
            Result.failure(SecurityException(msg))
        }
    }

    /**
     * Resolves the real `IBluetoothA2dp` binder (via [SystemServiceHelper] or by extracting the
     * proxy's `mService` binder on Android 13–15 Mainline BT stacks), wraps it in [ShizukuBinderWrapper]
     * so IPC executes as UID 2000 (`com.android.shell`), and dispatches both 2-arg (API 29–30)
     * and 3-arg `AttributionSource` (API 31–35) `setCodecConfigPreference` calls.
     */
    @SuppressLint("PrivateApi", "DiscouragedPrivateApi", "MissingPermission")
    private suspend fun applyViaShizukuAndProxy(
        deviceAddress: String,
        config: BluetoothCodecConfig
    ): Boolean {
        val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
            ?: return false
        val device = try {
            adapter.getRemoteDevice(deviceAddress)
        } catch (_: Throwable) {
            return false
        }

        val proxyBinder = extractA2dpServiceBinder()
        val rawBinder: IBinder? = proxyBinder ?: runCatching {
            SystemServiceHelper.getSystemService("bluetooth_a2dp")
        }.getOrNull()

        val binderSuccess = if (rawBinder != null) {
            invokeShizukuWrappedA2dp(rawBinder, device, config)
        } else {
            false
        }

        if (binderSuccess) return true

        val shellOk = runShizukuShellCommand(
            "settings put secure bluetooth_a2dp_codec_priority_${config.codecType} 1000000"
        )

        val proxyOk = applyViaProfileProxyOnly(deviceAddress, config)
        return shellOk || proxyOk
    }

    @SuppressLint("PrivateApi", "DiscouragedPrivateApi")
    private fun invokeShizukuWrappedA2dp(
        rawBinder: IBinder,
        device: BluetoothDevice,
        config: BluetoothCodecConfig
    ): Boolean {
        return try {
            val wrapped = ShizukuBinderWrapper(rawBinder)
            val stubClass = Class.forName("android.bluetooth.IBluetoothA2dp\$Stub")
            val asInterface = stubClass.getMethod("asInterface", IBinder::class.java)
            val iBluetoothA2dp = asInterface.invoke(null, wrapped) ?: return false

            val shellAttribution: Any? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                runCatching {
                    AttributionSource.Builder(SHELL_UID)
                        .setPackageName(SHELL_PACKAGE)
                        .build()
                }.getOrNull()
            } else {
                null
            }

            // Enable optional HD codecs first (handles aptX, LDAC, LHDC, SSC switches)
            runCatching {
                val enable31 = iBluetoothA2dp.javaClass.methods.firstOrNull {
                    it.name == "enableOptionalCodecs" && it.parameterTypes.size == 2
                }
                val enable29 = iBluetoothA2dp.javaClass.methods.firstOrNull {
                    it.name == "enableOptionalCodecs" && it.parameterTypes.size == 1
                }
                if (enable31 != null && shellAttribution != null) {
                    enable31.invoke(iBluetoothA2dp, device, shellAttribution)
                } else {
                    enable29?.invoke(iBluetoothA2dp, device)
                }
            }

            // Invoke setCodecConfigPreference for API 31–35 (3 params) or API 29–30 (2 params)
            val setPref31 = iBluetoothA2dp.javaClass.methods.firstOrNull {
                it.name == "setCodecConfigPreference" && it.parameterTypes.size == 3
            }
            val setPref29 = iBluetoothA2dp.javaClass.methods.firstOrNull {
                it.name == "setCodecConfigPreference" && it.parameterTypes.size == 2
            }

            when {
                setPref31 != null && shellAttribution != null -> {
                    setPref31.invoke(iBluetoothA2dp, device, config, shellAttribution)
                    true
                }
                setPref29 != null -> {
                    setPref29.invoke(iBluetoothA2dp, device, config)
                    true
                }
                else -> false
            }
        } catch (_: Throwable) {
            false
        }
    }

    @SuppressLint("MissingPermission", "DiscouragedPrivateApi")
    private suspend fun extractA2dpServiceBinder(): IBinder? {
        if (!inspector.hasBluetoothConnectPermission()) return null
        val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
            ?: return null

        return suspendCancellableCoroutine { continuation ->
            var resumed = false
            val listener = object : BluetoothProfile.ServiceListener {
                override fun onServiceConnected(profile: Int, proxy: BluetoothProfile?) {
                    val binder = if (proxy is BluetoothA2dp) {
                        runCatching {
                            val getService = BluetoothA2dp::class.java.getDeclaredMethod("getService")
                            getService.isAccessible = true
                            (getService.invoke(proxy) as? IInterface)?.asBinder()
                        }.getOrNull() ?: runCatching {
                            val field = BluetoothA2dp::class.java.getDeclaredField("mService")
                            field.isAccessible = true
                            (field.get(proxy) as? IInterface)?.asBinder()
                        }.getOrNull()
                    } else null

                    try {
                        adapter.closeProfileProxy(BluetoothProfile.A2DP, proxy)
                    } catch (_: Throwable) {
                    }

                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(binder)
                    }
                }

                override fun onServiceDisconnected(profile: Int) {
                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(null)
                    }
                }
            }

            val bound = adapter.getProfileProxy(context, listener, BluetoothProfile.A2DP)
            if (!bound && !resumed && continuation.isActive) {
                resumed = true
                continuation.resume(null)
            }
        }
    }

    private fun runShizukuShellCommand(command: String): Boolean {
        return runCatching {
            val newProcessMethod = Shizuku::class.java.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            newProcessMethod.isAccessible = true
            val proc = newProcessMethod.invoke(
                null,
                arrayOf("sh", "-c", command),
                null,
                null
            ) as? Process
            proc?.waitFor() == 0
        }.getOrDefault(false)
    }

    private suspend fun applyViaSecureSettingsAndProxy(
        deviceAddress: String,
        config: BluetoothCodecConfig,
        target: FidelityTarget
    ): Boolean {
        runCatching {
            Settings.Global.putInt(
                context.contentResolver,
                "bluetooth_a2dp_supports_optional_codecs_${deviceAddress.replace(":", "_")}",
                1
            )
        }
        runCatching {
            Settings.Secure.putInt(
                context.contentResolver,
                "bluetooth_a2dp_codec_sample_rate",
                target.sampleRate.bitmask
            )
            Settings.Secure.putInt(
                context.contentResolver,
                "bluetooth_a2dp_codec_bits_per_sample",
                target.bitsPerSample.bitmask
            )
            Settings.Secure.putInt(
                context.contentResolver,
                "bluetooth_a2dp_codec_channel_mode",
                target.channelMode.bitmask
            )
        }
        return applyViaProfileProxyOnly(deviceAddress, config)
    }

    @SuppressLint("MissingPermission")
    private suspend fun applyViaProfileProxyOnly(
        deviceAddress: String,
        config: BluetoothCodecConfig
    ): Boolean {
        if (!inspector.hasBluetoothConnectPermission()) return false
        val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
            ?: return false

        return suspendCancellableCoroutine { continuation ->
            var resumed = false
            val listener = object : BluetoothProfile.ServiceListener {
                override fun onServiceConnected(profile: Int, proxy: BluetoothProfile?) {
                    val a2dp = proxy as? BluetoothA2dp
                    val ok = if (a2dp != null) {
                        val device = a2dp.connectedDevices.firstOrNull { it.address == deviceAddress }
                            ?: a2dp.connectedDevices.firstOrNull()
                        if (device != null) {
                            invokeSetCodecConfigPreference(a2dp, device, config)
                        } else false
                    } else false

                    try {
                        adapter.closeProfileProxy(BluetoothProfile.A2DP, proxy)
                    } catch (_: Throwable) {
                    }

                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(ok)
                    }
                }

                override fun onServiceDisconnected(profile: Int) {
                    if (!resumed && continuation.isActive) {
                        resumed = true
                        continuation.resume(false)
                    }
                }
            }

            val bound = adapter.getProfileProxy(context, listener, BluetoothProfile.A2DP)
            if (!bound && !resumed && continuation.isActive) {
                resumed = true
                continuation.resume(false)
            }
        }
    }

    private fun invokeSetCodecConfigPreference(
        a2dp: BluetoothA2dp,
        device: BluetoothDevice,
        config: BluetoothCodecConfig
    ): Boolean {
        return try {
            runCatching {
                val enableOptional = BluetoothA2dp::class.java.getMethod(
                    "enableOptionalCodecs",
                    BluetoothDevice::class.java
                )
                enableOptional.isAccessible = true
                enableOptional.invoke(a2dp, device)
            }

            val method = BluetoothA2dp::class.java.getMethod(
                "setCodecConfigPreference",
                BluetoothDevice::class.java,
                BluetoothCodecConfig::class.java
            )
            method.isAccessible = true
            method.invoke(a2dp, device, config)
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun appendAudit(eventType: String, detail: String, succeeded: Boolean) {
        val next = (listOf(
            LockAuditEntry(
                timestampMillis = System.currentTimeMillis(),
                eventType = eventType,
                detail = detail,
                succeeded = succeeded
            )
        ) + _auditLog.value).take(40)
        _auditLog.value = next
    }

    companion object {
        const val PREFS_NAME = "codeclock_pro_prefs"
        const val KEY_STRICT_LOCK = "strict_lock_highest_fidelity"
        const val KEY_PINNED_CODEC_TYPE = "pinned_codec_type"
        const val SHIZUKU_REQUEST_CODE = 4201
        private const val SHELL_UID = 2000
        private const val SHELL_PACKAGE = "com.android.shell"
        const val ADB_GRANT_COMMAND =
            "adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS"
    }
}
