# Release builds shrink code with R8. Google Mobile Ads starts WorkManager at
# launch, and WorkManager creates its Room database by class name
# (WorkDatabase_Impl). Without these rules R8 removes or renames it and the app
# crashes before the first screen ("Failed to create an instance of
# androidx.work.impl.WorkDatabase").
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.work.** { *; }
-dontwarn androidx.work.**

# ML Kit: only the Latin text recogniser is bundled (Mithru reads English).
-dontwarn com.google.mlkit.vision.text.chinese.**
-dontwarn com.google.mlkit.vision.text.devanagari.**
-dontwarn com.google.mlkit.vision.text.japanese.**
-dontwarn com.google.mlkit.vision.text.korean.**
