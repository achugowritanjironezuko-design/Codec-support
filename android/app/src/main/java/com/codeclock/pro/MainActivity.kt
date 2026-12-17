package com.codeclock.pro

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.codeclock.pro.ui.CodecLockScreen
import com.codeclock.pro.ui.CodecLockViewModel
import com.codeclock.pro.ui.theme.CodecLockTheme

class MainActivity : ComponentActivity() {

    private val viewModel: CodecLockViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            CodecLockTheme {
                val uiState by viewModel.uiState.collectAsState()

                val permissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestMultiplePermissions()
                ) {
                    viewModel.refreshStateAndScan()
                }

                val requestNeededPermissions = {
                    val perms = buildList {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            add(Manifest.permission.BLUETOOTH_CONNECT)
                            add(Manifest.permission.BLUETOOTH_SCAN)
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            add(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }.toTypedArray()

                    if (perms.isNotEmpty()) {
                        permissionLauncher.launch(perms)
                    } else {
                        viewModel.refreshStateAndScan()
                    }
                }

                LaunchedEffect(Unit) {
                    if (!uiState.hasBluetoothPermission) {
                        requestNeededPermissions()
                    } else {
                        viewModel.refreshStateAndScan()
                    }
                }

                CodecLockScreen(
                    state = uiState,
                    onRequestPermissions = requestNeededPermissions,
                    onRescan = { viewModel.refreshStateAndScan() },
                    onToggleStrictLock = { enabled -> viewModel.toggleStrictHighestFidelity(enabled) },
                    onSelectPinnedCodec = { codec -> viewModel.selectPinnedCodec(codec) },
                    onRequestShizuku = { viewModel.requestShizukuAccess() },
                    onCopyAdbCommand = { viewModel.copyAdbGrantCommand() },
                    onDismissBanner = { viewModel.dismissBanner() }
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshStateAndScan()
    }
}
