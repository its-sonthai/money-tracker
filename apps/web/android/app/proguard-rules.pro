# Money Tracker Android R8 / ProGuard Rules

# Preserve line numbers and file names for readable Google Play Console crash stack traces
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*

# Keep Capacitor bridge, annotations, and JavaScript interfaces
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Money Tracker native Android plugin, services, receivers, and MainActivity
-keep class com.moneytracker.app.** { *; }

# Keep Jetpack Credential Manager & Google Identity Services reflection targets
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class com.google.android.gms.auth.api.identity.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn androidx.credentials.**
