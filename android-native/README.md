# Nocturia — Application Android 100% Native (Kotlin + Jetpack Compose)

Application Android entièrement native pour **Nocturia**, reliée directement à votre serveur Vercel **`https://nocturia-ten.vercel.app`**.

- **100% natif** : aucune page web enveloppée, aucun zoom involontaire, navigation Material 3 fluide.
- **Adaptatif sur tous les écrans** : barre de navigation en bas sur téléphone, rail latéral automatique sur tablette, mode paysage et téléphones pliables, respect des encoches et barres système.
- **10 thèmes intégrés** : 5 thèmes classiques + les 5 thèmes Ultra Mythiques (`Neo-Tokyo`, `Kaze`, `Torii`, `Arcade`, `Astral`).
- **Relais Vercel préconfiguré** : connecté par défaut à `https://nocturia-ten.vercel.app` (aucune configuration requise).

## Télécharger l'APK en 1 clic (sans rien installer sur votre PC)

1. Ouvrez votre dépôt GitHub et allez dans l'onglet **Actions**.
2. Cliquez sur le workflow **Build Nocturia Android APK** (il se lance automatiquement à chaque modification, ou cliquez sur **Run workflow**).
3. Une fois le build terminé (~2 minutes), descendez dans la section **Artifacts** et téléchargez **Nocturia-Android-APK** pour obtenir le fichier `Nocturia-Android.apk`.
4. Transférez `Nocturia-Android.apk` sur votre téléphone Android et appuyez dessus pour l'installer.

## Compiler localement (optionnel, Android Studio)

1. Ouvrez le dossier `android-native/` dans **Android Studio**.
2. Laissez Gradle synchroniser automatiquement.
3. Cliquez sur **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
