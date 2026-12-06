# MIZAN & AZM Deployment, Android App Links & ADB Sideload Guide

This repository supports **two clear Android distributions**:

---

## 1. Distribution A — Web / PWA / Trusted Web Activity (TWA) (Recommended)

- **Capabilities**: Full Google Sign-In, Firestore Cloud Sync, server-side Gemini proxy (`/api/*`), live voice WebSocket (`/ws/live`), offline Service Worker (`public/sw.js`), and verified HTTPS Android App Links.
- **Canonical Handoff URL**: `https://<YOUR_CANONICAL_HOST>/ingest#<token>`
  - The token is placed strictly in the URL fragment (`#`) so it is never transmitted to servers or server logs.
  - Link payloads are capped at **8 KB**; larger histories use clipboard token (**<= 64 KB**) or CSV/JSON backup export.

### Configuring Android App Links (TWA only)

1. Deploy the web app to your canonical HTTPS origin (e.g., `https://mizan.run.app`).
2. Obtain your TWA release signing certificate's SHA-256 fingerprint:
   ```bash
   keytool -list -v -keystore release.keystore -alias mizan
   ```
3. Replace `REPLACE_WITH_TWA_RELEASE_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json` with your SHA-256 fingerprint, ensuring it is served at `https://<YOUR_CANONICAL_HOST>/.well-known/assetlinks.json` with `Content-Type: application/json`.
4. In your TWA `AndroidManifest.xml`, restrict the HTTPS App Link filter strictly to `pathPrefix="/ingest"` (only Distribution A owns the HTTPS host):
   ```xml
   <intent-filter android:autoVerify="true">
       <action android:name="android.intent.action.VIEW" />
       <category android:name="android.intent.category.DEFAULT" />
       <category android:name="android.intent.category.BROWSABLE" />
       <data
           android:scheme="https"
           android:host="YOUR_CANONICAL_HOST"
           android:pathPrefix="/ingest" />
   </intent-filter>
   ```
5. Verify App Link ownership on a connected Android device:
   ```bash
   adb shell pm get-app-links app.mizan.os
   ```

---

## 2. Distribution B — Local Offline WebView APKs (MIZAN & AZM)

- **Capabilities**: 100% offline-first local storage, local JSON/CSV backup & restore, verified clipboard handoff tokens, and optional personal **BYOK Gemini** (saved locally on device, sent via `x-goog-api-key` header).
- **Explicit Differences**:
  - Does **not** support Google popup Sign-In (`signInWithPopup`) or Firebase cloud sync.
  - Does **not** register any `https://` App Link intent filter (App Links remain exclusively owned by Distribution A).
  - Supports the optional `mizan://` shortcut and clipboard token verification.
  - Both manifests enforce `android:allowBackup="false"`.

### Building & Sideloading via ADB

#### Windows (PowerShell)
```powershell
# Build MIZAN Debug APK (and install via ADB if connected)
./scripts/build-android-apk.ps1 -InstallAdb
```

#### macOS / Linux
```bash
# 1. Build and install MIZAN Local APK
npm ci
npm run build
rm -rf android/app/src/main/assets/public
mkdir -p android/app/src/main/assets/public
cp -r dist/* android/app/src/main/assets/public/
(cd android && ./gradlew assembleDebug --no-daemon)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

# 2. Build and install AZM Companion APK
npm run build -- apps/azm || ./node_modules/.bin/vite build apps/azm
(cd apps/azm && npx cap sync android)
(cd apps/azm/android && ./gradlew assembleDebug --no-daemon)
adb install -r apps/azm/android/app/build/outputs/apk/debug/app-debug.apk
```

### USB Debugging Checklist
1. On your Android device, open **Settings -> About phone** and tap **Build number** 7 times.
2. Open **Settings -> Developer options** and enable **USB debugging**.
3. Connect via USB and confirm `adb devices` shows `device` (not `unauthorized`).
