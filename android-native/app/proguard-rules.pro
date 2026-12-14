-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class app.nocturia.android.data.**$$serializer { *; }
-keepclassmembers class app.nocturia.android.data.** {
    *** Companion;
}
-keepclasseswithmembers class app.nocturia.android.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}
