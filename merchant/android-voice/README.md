# Saathi Voice for Android

The [1.1.0 APK](https://saathi-merchant.netlify.app/downloads/Saathi-Merchant-1.1.0.apk) runs the hosted Saathi Merchant app on Android 8.0 or later. The [QR code](https://saathi-merchant.netlify.app/downloads/Saathi-Merchant-1.1.0-QR.png) points to the same APK. The app ID is `app.saathi.merchant.voice`. Version 1.0 can remain installed with its own local data. This edition has separate app storage.

## Voice

Open Saathi and tap the microphone. Android asks for microphone permission on first use. Choose **While using the app**, then speak and pause. The Merchant site sends the recording to its own voice API. Gemini identifies the language, and the app reads the answer in that language. The speaker button controls automatic playback. Tap **Listen** to hear an answer again. Internet access is required.

The permission handler checks the current page and requesting origin. It grants only the microphone and denies camera requests. The Android speech picker is for interface language settings. The normal chat uses the hosted voice flow. See [the assistant guide](../ASSISTANT.md) for processing and fallbacks.

## Rebuild

On Windows use JDK 17 or later, Android SDK Platform 36 and Build Tools 36. From this directory run the following PowerShell command with your SDK and release paths.

```powershell
.\build.ps1 -BuildTools "$env:ANDROID_HOME\build-tools\36.0.0" -AndroidJar "$env:ANDROID_HOME\platforms\android-36\android.jar" -JavaHome $env:JAVA_HOME -OutputDirectory $buildDirectory -SigningDirectory $privateDirectory
```

The script compiles the Java sources, runs the JVM permission checks, aligns the APK, signs it and verifies the signature. The JVM checks use Android test doubles. Test microphone access and speaker playback on a phone separately.

On first use an empty signing directory creates a **new** signing identity. For updates reuse the original signing directory on the same Windows account. Keep the keystore and its DPAPI-protected password private, outside the repository and the web publish directory. Never publish signing files or API credentials.
