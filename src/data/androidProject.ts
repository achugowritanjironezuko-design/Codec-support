import settingsGradle from '../../android/settings.gradle.kts?raw';
import rootBuildGradle from '../../android/build.gradle.kts?raw';
import gradleProperties from '../../android/gradle.properties?raw';
import gradleWrapperProps from '../../android/gradle/wrapper/gradle-wrapper.properties?raw';
import appBuildGradle from '../../android/app/build.gradle.kts?raw';
import proguardRules from '../../android/app/proguard-rules.pro?raw';
import androidManifest from '../../android/app/src/main/AndroidManifest.xml?raw';
import stringsXml from '../../android/app/src/main/res/values/strings.xml?raw';
import icLauncherBg from '../../android/app/src/main/res/drawable/ic_launcher_background.xml?raw';
import icLauncherFg from '../../android/app/src/main/res/drawable/ic_launcher_foreground.xml?raw';
import icLauncherXml from '../../android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml?raw';
import icLauncherRoundXml from '../../android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml?raw';
import buildApkWorkflow from '../../android/.github/workflows/build-debug-apk.yml?raw';
import codecModelsKt from '../../android/app/src/main/java/com/codeclock/pro/model/CodecModels.kt?raw';
import bluetoothCodecInspectorKt from '../../android/app/src/main/java/com/codeclock/pro/bluetooth/BluetoothCodecInspector.kt?raw';
import strictCodecLockerKt from '../../android/app/src/main/java/com/codeclock/pro/lock/StrictCodecLocker.kt?raw';
import codecWatchdogServiceKt from '../../android/app/src/main/java/com/codeclock/pro/service/CodecWatchdogService.kt?raw';
import codecLockViewModelKt from '../../android/app/src/main/java/com/codeclock/pro/ui/CodecLockViewModel.kt?raw';
import themeKt from '../../android/app/src/main/java/com/codeclock/pro/ui/theme/Theme.kt?raw';
import codecLockScreenKt from '../../android/app/src/main/java/com/codeclock/pro/ui/CodecLockScreen.kt?raw';
import mainActivityKt from '../../android/app/src/main/java/com/codeclock/pro/MainActivity.kt?raw';

export interface AndroidSourceFile {
  id: string;
  path: string;
  zipPath: string;
  layer: 'Gradle & Manifest' | 'Bluetooth & Locker' | 'Service & ViewModel' | 'Jetpack Compose UI';
  summary: string;
  content: string;
}

export const ANDROID_PROJECT_FILES: AndroidSourceFile[] = [
  {
    id: 'codec-models',
    path: 'app/src/main/java/com/codeclock/pro/model/CodecModels.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/model/CodecModels.kt',
    layer: 'Bluetooth & Locker',
    summary: 'Universal codec family resolver (LDAC, SSC, LHDC, aptX Lossless/Adaptive/HD, LC3, AAC, SBC, OEM IDs) and fidelity ranking models.',
    content: codecModelsKt,
  },
  {
    id: 'bluetooth-inspector',
    path: 'app/src/main/java/com/codeclock/pro/bluetooth/BluetoothCodecInspector.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/bluetooth/BluetoothCodecInspector.kt',
    layer: 'Bluetooth & Locker',
    summary: 'Queries BluetoothA2dp.getCodecStatus and intersects codecsLocalCapabilities with codecsSelectableCapabilities.',
    content: bluetoothCodecInspectorKt,
  },
  {
    id: 'strict-locker',
    path: 'app/src/main/java/com/codeclock/pro/lock/StrictCodecLocker.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/lock/StrictCodecLocker.kt',
    layer: 'Bluetooth & Locker',
    summary: 'Shizuku IBluetoothA2dp Binder IPC wrapper and ADB WRITE_SECURE_SETTINGS fallback that locks max sample rate, bit depth, stereo, and bitrate.',
    content: strictCodecLockerKt,
  },
  {
    id: 'watchdog-service',
    path: 'app/src/main/java/com/codeclock/pro/service/CodecWatchdogService.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/service/CodecWatchdogService.kt',
    layer: 'Service & ViewModel',
    summary: 'Foreground connectedDevice service listening for ACTION_CODEC_CONFIG_CHANGED to immediately revert ABR downsampling.',
    content: codecWatchdogServiceKt,
  },
  {
    id: 'viewmodel',
    path: 'app/src/main/java/com/codeclock/pro/ui/CodecLockViewModel.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/ui/CodecLockViewModel.kt',
    layer: 'Service & ViewModel',
    summary: 'AndroidViewModel coordinating Bluetooth scan state, Shizuku permission callbacks, and strict fidelity toggles.',
    content: codecLockViewModelKt,
  },
  {
    id: 'compose-screen',
    path: 'app/src/main/java/com/codeclock/pro/ui/CodecLockScreen.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/ui/CodecLockScreen.kt',
    layer: 'Jetpack Compose UI',
    summary: 'Material 3 Jetpack Compose screen rendering active telemetry, Strict Lock toggle, discovered codecs, and audit trail.',
    content: codecLockScreenKt,
  },
  {
    id: 'main-activity',
    path: 'app/src/main/java/com/codeclock/pro/MainActivity.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/MainActivity.kt',
    layer: 'Jetpack Compose UI',
    summary: 'Entry activity handling Android 12+ BLUETOOTH_CONNECT and Android 13+ POST_NOTIFICATIONS runtime permissions.',
    content: mainActivityKt,
  },
  {
    id: 'theme',
    path: 'app/src/main/java/com/codeclock/pro/ui/theme/Theme.kt',
    zipPath: 'CodecLockPro/app/src/main/java/com/codeclock/pro/ui/theme/Theme.kt',
    layer: 'Jetpack Compose UI',
    summary: 'Dark Material 3 color scheme and typography tokens for CodecLock Pro.',
    content: themeKt,
  },
  {
    id: 'manifest',
    path: 'app/src/main/AndroidManifest.xml',
    zipPath: 'CodecLockPro/app/src/main/AndroidManifest.xml',
    layer: 'Gradle & Manifest',
    summary: 'Declares BLUETOOTH_CONNECT, FOREGROUND_SERVICE_CONNECTED_DEVICE, WRITE_SECURE_SETTINGS, and ShizukuProvider.',
    content: androidManifest,
  },
  {
    id: 'app-gradle',
    path: 'app/build.gradle.kts',
    zipPath: 'CodecLockPro/app/build.gradle.kts',
    layer: 'Gradle & Manifest',
    summary: 'App module Gradle config (compileSdk 35, Compose BOM 2024.11.00, Shizuku API 13.1.5).',
    content: appBuildGradle,
  },
  {
    id: 'root-gradle',
    path: 'build.gradle.kts',
    zipPath: 'CodecLockPro/build.gradle.kts',
    layer: 'Gradle & Manifest',
    summary: 'Top-level AGP 8.7.2 and Kotlin 2.0.21 Compose compiler plugin declarations.',
    content: rootBuildGradle,
  },
  {
    id: 'settings-gradle',
    path: 'settings.gradle.kts',
    zipPath: 'CodecLockPro/settings.gradle.kts',
    layer: 'Gradle & Manifest',
    summary: 'Gradle plugin management and Maven repositories configuration.',
    content: settingsGradle,
  },
  {
    id: 'gradle-props',
    path: 'gradle.properties',
    zipPath: 'CodecLockPro/gradle.properties',
    layer: 'Gradle & Manifest',
    summary: 'JVM memory, AndroidX, and official Kotlin code style settings.',
    content: gradleProperties,
  },
  {
    id: 'gradle-wrapper-props',
    path: 'gradle/wrapper/gradle-wrapper.properties',
    zipPath: 'CodecLockPro/gradle/wrapper/gradle-wrapper.properties',
    layer: 'Gradle & Manifest',
    summary: 'Pins Gradle 8.9 distribution required by Android Gradle Plugin 8.7.2.',
    content: gradleWrapperProps,
  },
  {
    id: 'proguard',
    path: 'app/proguard-rules.pro',
    zipPath: 'CodecLockPro/app/proguard-rules.pro',
    layer: 'Gradle & Manifest',
    summary: 'Keeps Shizuku AIDL stubs and BluetoothA2dp/BluetoothCodecStatus reflection signatures.',
    content: proguardRules,
  },
  {
    id: 'strings',
    path: 'app/src/main/res/values/strings.xml',
    zipPath: 'CodecLockPro/app/src/main/res/values/strings.xml',
    layer: 'Gradle & Manifest',
    summary: 'Application string resources.',
    content: stringsXml,
  },
  {
    id: 'ic-bg',
    path: 'app/src/main/res/drawable/ic_launcher_background.xml',
    zipPath: 'CodecLockPro/app/src/main/res/drawable/ic_launcher_background.xml',
    layer: 'Gradle & Manifest',
    summary: 'Adaptive launcher icon background vector.',
    content: icLauncherBg,
  },
  {
    id: 'ic-fg',
    path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
    zipPath: 'CodecLockPro/app/src/main/res/drawable/ic_launcher_foreground.xml',
    layer: 'Gradle & Manifest',
    summary: 'Adaptive launcher icon foreground lock & spectrum bars vector.',
    content: icLauncherFg,
  },
  {
    id: 'ic-anydpi',
    path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    zipPath: 'CodecLockPro/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    layer: 'Gradle & Manifest',
    summary: 'Android adaptive launcher icon definition.',
    content: icLauncherXml,
  },
  {
    id: 'ic-anydpi-round',
    path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    zipPath: 'CodecLockPro/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    layer: 'Gradle & Manifest',
    summary: 'Android round adaptive launcher icon definition.',
    content: icLauncherRoundXml,
  },
  {
    id: 'build-apk-ci',
    path: '.github/workflows/build-debug-apk.yml',
    zipPath: 'CodecLockPro/.github/workflows/build-debug-apk.yml',
    layer: 'Gradle & Manifest',
    summary: 'GitHub Actions workflow that compiles app/build/outputs/apk/debug/app-debug.apk with JDK 17 and Gradle 8.9.',
    content: buildApkWorkflow,
  },
];
