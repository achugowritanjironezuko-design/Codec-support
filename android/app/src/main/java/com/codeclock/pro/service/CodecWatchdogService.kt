package com.codeclock.pro.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothA2dp
import android.bluetooth.BluetoothAdapter
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.codeclock.pro.MainActivity
import com.codeclock.pro.bluetooth.BluetoothCodecInspector
import com.codeclock.pro.lock.StrictCodecLocker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Foreground watchdog service (`foregroundServiceType="connectedDevice"`) that monitors
 * `ACTION_CODEC_CONFIG_CHANGED` and connection events, immediately re-locking the highest
 * available sample rate, bit depth, stereo channel mode, and maximum bitrate whenever
 * Android or a Bluetooth headset attempts to downsample or drop into ABR throttling.
 */
class CodecWatchdogService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private lateinit var inspector: BluetoothCodecInspector
    private lateinit var locker: StrictCodecLocker
    private var periodicJob: Job? = null
    private var debounceJob: Job? = null

    private val bluetoothReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val action = intent?.action ?: return
            when (action) {
                ACTION_CODEC_CONFIG_CHANGED,
                BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED,
                BluetoothAdapter.ACTION_STATE_CHANGED -> {
                    scheduleImmediateReassertion(reason = action.substringAfterLast('.'))
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        inspector = BluetoothCodecInspector(applicationContext)
        locker = StrictCodecLocker(applicationContext, inspector)
        createNotificationChannel()
        registerBluetoothReceiver()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_WATCHDOG) {
            locker.setStrictLockEnabled(false)
            stopSelf()
            return START_NOT_STICKY
        }

        if (!inspector.hasBluetoothConnectPermission()) {
            locker.appendAudit(
                eventType = "WATCHDOG_BLOCKED",
                detail = "Grant BLUETOOTH_CONNECT before starting connectedDevice foreground service",
                succeeded = false
            )
            stopSelf()
            return START_NOT_STICKY
        }

        val initialNotification = buildNotification(
            title = "CodecLock Pro Watchdog Active",
            body = "Scanning active Bluetooth A2DP sink for highest-fidelity lock..."
        )

        val foregroundOk = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    initialNotification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                )
            } else {
                startForeground(NOTIFICATION_ID, initialNotification)
            }
            true
        }.getOrDefault(false)

        if (!foregroundOk) {
            stopSelf()
            return START_NOT_STICKY
        }

        startWatchdogLoop()
        scheduleImmediateReassertion("SERVICE_STARTED")
        return START_STICKY
    }

    private fun startWatchdogLoop() {
        periodicJob?.cancel()
        periodicJob = serviceScope.launch {
            while (isActive) {
                if (!locker.strictLockEnabled.value) {
                    stopSelf()
                    break
                }
                verifyAndEnforce("PERIODIC_AUDIT")
                delay(POLL_INTERVAL_MS)
            }
        }
    }

    private fun scheduleImmediateReassertion(reason: String) {
        debounceJob?.cancel()
        debounceJob = serviceScope.launch {
            delay(350L)
            if (locker.strictLockEnabled.value) {
                verifyAndEnforce(reason)
            }
        }
    }

    private suspend fun verifyAndEnforce(trigger: String) {
        val result = locker.enforceHighestFidelity()
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        result.onSuccess { target ->
            val updated = buildNotification(
                title = "Locked · ${target.displayName}",
                body = "${target.sampleRate.label} · ${target.bitsPerSample.label} · ${target.channelMode.label} · ${target.targetBitrateKbps} kbps ($trigger)"
            )
            manager.notify(NOTIFICATION_ID, updated)
        }.onFailure { err ->
            val updated = buildNotification(
                title = "CodecLock Watchdog Armed",
                body = err.message ?: "Waiting for A2DP headset or Shizuku authorization"
            )
            manager.notify(NOTIFICATION_ID, updated)
        }
    }

    private fun registerBluetoothReceiver() {
        val filter = IntentFilter().apply {
            addAction(ACTION_CODEC_CONFIG_CHANGED)
            addAction(BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED)
            addAction(BluetoothAdapter.ACTION_STATE_CHANGED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(bluetoothReceiver, filter, RECEIVER_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(bluetoothReceiver, filter)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "CodecLock Fidelity Watchdog",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Maintains highest-fidelity Bluetooth codec lock against downsampling"
                setShowBadge(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(title: String, body: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, CodecWatchdogService::class.java).apply { action = ACTION_STOP_WATCHDOG },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openIntent)
            .addAction(0, "Unlock", stopIntent)
            .build()
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(bluetoothReceiver) }
        periodicJob?.cancel()
        debounceJob?.cancel()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL_ID = "codeclock_watchdog_channel"
        const val NOTIFICATION_ID = 1091
        const val ACTION_STOP_WATCHDOG = "com.codeclock.pro.action.STOP_WATCHDOG"
        const val ACTION_CODEC_CONFIG_CHANGED =
            "android.bluetooth.a2dp.profile.action.CODEC_CONFIG_CHANGED"
        private const val POLL_INTERVAL_MS = 4500L

        fun start(context: Context) {
            val intent = Intent(context, CodecWatchdogService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, CodecWatchdogService::class.java))
        }
    }
}
