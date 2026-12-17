# Keep Shizuku AIDL and Bluetooth reflection targets
-keep class rikka.shizuku.** { *; }
-dontwarn rikka.shizuku.**

-keepclassmembers class android.bluetooth.BluetoothA2dp {
    public *;
    private *;
}
-keepclassmembers class android.bluetooth.BluetoothCodecStatus {
    public *;
}
-keepclassmembers class android.bluetooth.BluetoothCodecConfig {
    public *;
}
-keepclassmembers class android.bluetooth.IBluetoothA2dp {
    public *;
}
-keepclassmembers class android.bluetooth.IBluetoothA2dp$Stub {
    public *;
}
-keep class android.content.AttributionSource { *; }
-keep class android.content.AttributionSource$Builder { *; }
