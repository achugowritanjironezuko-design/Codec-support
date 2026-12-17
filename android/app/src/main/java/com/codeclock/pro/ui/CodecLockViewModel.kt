package com.codeclock.pro.ui

import android.app.Application
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.codeclock.pro.bluetooth.BluetoothCodecInspector
import com.codeclock.pro.lock.StrictCodecLocker
import com.codeclock.pro.model.CodecScanResult
import com.codeclock.pro.model.DiscoveredCodec
import com.codeclock.pro.model.LockAuditEntry
import com.codeclock.pro.model.PrivilegeMode
import com.codeclock.pro.model.WatchdogStatus
import com.codeclock.pro.service.CodecWatchdogService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import rikka.shizuku.Shizuku

data class CodecLockUiState(
    val hasBluetoothPermission: Boolean = false,
    val isBluetoothEnabled: Boolean = false,
    val isScanning: Boolean = false,
    val scanResult: CodecScanResult? = null,
    val strictLockEnabled: Boolean = false,
    val pinnedCodecType: Int? = null,
    val privilegeMode: PrivilegeMode = PrivilegeMode.ADB_SETUP_REQUIRED,
    val watchdogStatus: WatchdogStatus = WatchdogStatus.INACTIVE,
    val watchdogReassertionCount: Int = 0,
    val auditLog: List<LockAuditEntry> = emptyList(),
    val statusBanner: String? = null
)

class CodecLockViewModel(application: Application) : AndroidViewModel(application) {

    private val appContext = application.applicationContext
    private val inspector = BluetoothCodecInspector(appContext)
    private val locker = StrictCodecLocker(appContext, inspector)

    private val _uiState = MutableStateFlow(CodecLockUiState())
    val uiState: StateFlow<CodecLockUiState> = _uiState.asStateFlow()

    private val shizukuPermissionListener =
        Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
            if (requestCode == StrictCodecLocker.SHIZUKU_REQUEST_CODE) {
                val granted = grantResult == PackageManager.PERMISSION_GRANTED
                locker.appendAudit(
                    eventType = if (granted) "SHIZUKU_GRANTED" else "SHIZUKU_DENIED",
                    detail = if (granted) "Shizuku binder permission granted" else "User denied Shizuku permission",
                    succeeded = granted
                )
                refreshStateAndScan()
            }
        }

    private val shizukuBinderListener = Shizuku.OnBinderReceivedListener {
        refreshPrivilegeMode()
    }

    init {
        runCatching {
            Shizuku.addRequestPermissionResultListener(shizukuPermissionListener)
            Shizuku.addBinderReceivedListenerSticky(shizukuBinderListener)
        }

        viewModelScope.launch {
            locker.strictLockEnabled.collect { enabled ->
                _uiState.update { state ->
                    state.copy(
                        strictLockEnabled = enabled,
                        watchdogStatus = computeWatchdogStatus(enabled, state.privilegeMode, state.scanResult)
                    )
                }
            }
        }

        viewModelScope.launch {
            locker.pinnedCodecType.collect { pinned ->
                _uiState.update { it.copy(pinnedCodecType = pinned) }
            }
        }

        viewModelScope.launch {
            var lastHandledTimestamp = 0L
            locker.auditLog.collect { logs ->
                val latest = logs.firstOrNull()
                val reasserted = latest != null &&
                    latest.timestampMillis > lastHandledTimestamp &&
                    latest.succeeded &&
                    latest.eventType == "FIDELITY_LOCKED"
                if (latest != null) {
                    lastHandledTimestamp = latest.timestampMillis
                }
                _uiState.update { state ->
                    state.copy(
                        auditLog = logs,
                        watchdogReassertionCount = if (reasserted) {
                            state.watchdogReassertionCount + 1
                        } else {
                            state.watchdogReassertionCount
                        }
                    )
                }
            }
        }

        refreshStateAndScan()
    }

    fun refreshStateAndScan() {
        val hasPerm = inspector.hasBluetoothConnectPermission()
        val btOn = inspector.isBluetoothEnabled()
        val privilege = locker.detectPrivilegeMode()

        _uiState.update {
            it.copy(
                hasBluetoothPermission = hasPerm,
                isBluetoothEnabled = btOn,
                privilegeMode = privilege,
                isScanning = hasPerm && btOn
            )
        }

        if (!hasPerm || !btOn) {
            _uiState.update {
                it.copy(
                    isScanning = false,
                    scanResult = null,
                    watchdogStatus = computeWatchdogStatus(it.strictLockEnabled, privilege, null)
                )
            }
            return
        }

        viewModelScope.launch {
            val result = inspector.scanActiveDevice()
            _uiState.update { state ->
                state.copy(
                    isScanning = false,
                    scanResult = result,
                    watchdogStatus = computeWatchdogStatus(state.strictLockEnabled, privilege, result)
                )
            }
        }
    }

    fun toggleStrictHighestFidelity(enabled: Boolean) {
        if (enabled && !inspector.hasBluetoothConnectPermission()) {
            _uiState.update {
                it.copy(statusBanner = "Grant Bluetooth permission before arming Strict Fidelity Lock")
            }
            return
        }
        locker.setStrictLockEnabled(enabled)
        if (enabled) {
            CodecWatchdogService.start(appContext)
            viewModelScope.launch {
                val res = locker.enforceHighestFidelity()
                res.onSuccess { target ->
                    _uiState.update {
                        it.copy(statusBanner = "Locked ${target.displayName} at ${target.sampleRate.label} (${target.sampleRate.hexMask}) / ${target.bitsPerSample.label} / ${target.targetBitrateKbps} kbps")
                    }
                }.onFailure { err ->
                    _uiState.update {
                        it.copy(statusBanner = err.message ?: "Unable to apply strict codec lock")
                    }
                }
                refreshStateAndScan()
            }
        } else {
            CodecWatchdogService.stop(appContext)
            _uiState.update { it.copy(statusBanner = "Strict fidelity lock paused") }
        }
    }

    fun selectPinnedCodec(codec: DiscoveredCodec?) {
        locker.setPinnedCodecType(codec?.rawCodecType)
        if (_uiState.value.strictLockEnabled) {
            viewModelScope.launch {
                locker.enforceHighestFidelity()
                refreshStateAndScan()
            }
        }
    }

    fun requestShizukuAccess() {
        locker.requestShizukuPermission()
        refreshPrivilegeMode()
    }

    fun copyAdbGrantCommand() {
        val clipboard = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        clipboard?.setPrimaryClip(
            ClipData.newPlainText("ADB Grant Command", StrictCodecLocker.ADB_GRANT_COMMAND)
        )
        _uiState.update { it.copy(statusBanner = "Copied ADB grant command to clipboard") }
    }

    fun dismissBanner() {
        _uiState.update { it.copy(statusBanner = null) }
    }

    private fun refreshPrivilegeMode() {
        val mode = locker.detectPrivilegeMode()
        _uiState.update { state ->
            state.copy(
                privilegeMode = mode,
                watchdogStatus = computeWatchdogStatus(state.strictLockEnabled, mode, state.scanResult)
            )
        }
    }

    private fun computeWatchdogStatus(
        enabled: Boolean,
        privilege: PrivilegeMode,
        scan: CodecScanResult?
    ): WatchdogStatus {
        if (!enabled) return WatchdogStatus.INACTIVE
        if (!privilege.canLockCodecs) return WatchdogStatus.PRIVILEGE_BLOCKED
        if (scan?.headset == null) return WatchdogStatus.WAITING_FOR_DEVICE
        val active = scan.activeCodec
        return if (active?.isMaximumFidelity == true) {
            WatchdogStatus.LOCKED
        } else {
            WatchdogStatus.REASSERTING
        }
    }

    override fun onCleared() {
        runCatching {
            Shizuku.removeRequestPermissionResultListener(shizukuPermissionListener)
            Shizuku.removeBinderReceivedListener(shizukuBinderListener)
        }
        super.onCleared()
    }
}
