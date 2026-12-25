# Possum Print — Native Android & iOS Guide

Possum Print runs as a zero-install Web PWA at **`https://sticker.maybalco.com`** AND as native **Android** and **iOS** apps wrapped with **Capacitor 9** (unlocking native Bluetooth LE printing on iPhone/iPad and direct Android APK installs with zero browser chrome).

---

## 1. Install Android APK from GitHub Releases (No Play Store Needed)

Parents can install Possum Print directly onto an Android phone or tablet in under a minute:

1. Open the [Releases page](https://github.com/rogersau/possum-print/releases) on the Android device.
2. Download **`possum-print-android.apk`** from the latest release.
3. Tap the downloaded APK file. If prompted, allow **Install unknown apps** for your browser/Files app (one-time setting).
4. Tap **Install**, then open **Possum Print**.
5. Turn on your **Phomemo T02** printer, tap **Connect** in the top bar, and allow Bluetooth permission when prompted.

> **Tip:** Force-close or uninstall the official Phomemo app first so it does not hold an exclusive Bluetooth LE connection to the printer.

---

## 2. Local Android & iOS Builds

### Prerequisites
* **Node.js 24+** (`npm ci`)
* **Android:** Android Studio (with Android SDK + JDK 21)
* **iOS:** macOS with Xcode 16+ (Capacitor 9 uses Swift Package Manager by default; CocoaPods is only needed if a `Podfile` is present)

### Sync Web Assets & Native Plugins
Whenever you edit files under `public/`, `src/native/`, or `capacitor.config.json`, bundle the Capacitor plugin bridge (`public/js/native/cap-plugins.bundle.js`) and copy web assets into the native projects:

```bash
npm ci
npm run cap:sync
```

*(On Linux/Windows where macOS tools aren't installed, target Android explicitly with `npm run cap:sync -- android`.)*

### Build & Run Android Locally
```bash
# Open in Android Studio (builds, runs on device/emulator, or exports APK/AAB)
npm run cap:android

# Or build a Debug APK directly from the terminal
npm run cap:sync -- android
cd android && ./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

Install directly onto a USB-connected Android device:
```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

### Build & Run iOS Locally (macOS)
```bash
npm run cap:ios
```
This runs `npm run cap:sync` and opens `ios/App/App.xcodeproj` (or `App.xcworkspace`) in Xcode. Select your connected iPhone/iPad or Simulator and press **Run (`⌘R`)**.

---

## 3. GitHub Actions Android Release Signing (Optional) + Store Notes

By default, `.github/workflows/build-android.yml` builds an installable **Debug APK** on every push to `main` and automatically attaches `possum-print-android.apk` to GitHub Releases on every `v*` tag push (for example, `git tag v1.0.0 && git push origin v1.0.0`) with **zero secrets required**.

### Adding Signed Release APKs & Google Play AABs
To have CI automatically build and sign a production Release APK and `.aab` bundle:

1. **Generate a release keystore once** (keep this file and passwords backed up safely—never commit it to Git):
   ```bash
   keytool -genkeypair -v \
     -keystore possum-print-release.jks \
     -keyalg RSA -keysize 2048 -validity 10000 \
     -alias possum-print
   ```
2. **Base64-encode the keystore:**
   ```bash
   # Linux
   base64 -w 0 possum-print-release.jks
   # macOS
   base64 -i possum-print-release.jks | tr -d '\n'
   ```
3. **Add repository secrets** under **Settings → Secrets and variables → Actions**:
   | Secret | Value |
   | --- | --- |
   | `ANDROID_KEYSTORE_BASE64` | Single-line Base64 output from step 2 |
   | `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
   | `ANDROID_KEY_ALIAS` | Key alias (e.g. `possum-print`) |
   | `ANDROID_KEY_PASSWORD` | Key password (can match keystore password) |

Once configured, `build-android.yml` automatically builds both signed `possum-print-android.apk` and `possum-print-android.aab`, uploads them as workflow artifacts, and attaches them to `v*` GitHub Releases.

### Google Play & F-Droid Notes
* **Google Play:** Upload `possum-print-android.aab` from the workflow artifacts (Google Play requires `.aab`). Note that Possum Print is offline-only with no accounts, analytics, or ads, making the Play Console Data Safety & Families Policy declarations straightforward.
* **F-Droid:** Possum Print is MIT-licensed with zero proprietary SDKs or trackers (no Firebase, no Google Play Services). F-Droid builds reproducibly from source using `npm ci && npm run cap:sync -- android && cd android && ./gradlew assembleRelease` and signs with F-Droid's own key.

---

## 4. Deploying to iPhone & iPad via Xcode

Because Apple does not allow unsigned `.ipa` sideloading from GitHub Releases, iOS installation goes through Xcode or the App Store:

### Option A: Personal Device Install with a Free Apple ID ($0)
Great for putting Possum Print on your family's iPhone/iPad:
1. Run `npm run cap:ios` on a Mac with Xcode installed.
2. In Xcode, click the **App** project → **Signing & Capabilities** → check **Automatically manage signing**, select your **Personal Team** (free Apple ID), and set a unique **Bundle Identifier** if needed (e.g. `com.yourname.possumprint`).
3. Connect your iPhone/iPad via USB, select it as the run destination, and click **Run (`⌘R`)**.
4. On the iPhone/iPad, enable **Developer Mode** (Settings → Privacy & Security → Developer Mode) and trust your developer certificate (Settings → General → VPN & Device Management).
5. *Limitation:* Apps signed with a free Apple ID expire after **7 days** and require re-running from Xcode to refresh.

### Option B: TestFlight or App Store ($99/year Apple Developer Program)
1. Enroll in the [Apple Developer Program](https://developer.apple.com/programs/), then select your paid Team under **Signing & Capabilities**.
2. Set the Bundle Identifier to match your registered App ID (`com.maybalco.possumprint` or your own).
3. In Xcode, choose **Product → Archive**, then **Distribute App → App Store Connect**.
4. Invite family/testers via **TestFlight** (builds stay active for 90 days) or submit for **App Store** review.

*(Continuous compilation is verified automatically on macOS runners via `.github/workflows/build-ios.yml`.)*

---

## 5. Rebrand Both Web & Native in One Step

All branding lives in [`brand.config.json`](../brand.config.json) (`name`, `shortName`, `slug`, `appId`, `tagline`, `domain`, `storagePrefix`, `mascotName`, `themeColor`, `accentColor`, `repoUrl`):

1. Edit `brand.config.json` (and optionally replace `public/assets/icons/mascot.svg`).
2. Run brand sync + native icon generation + Capacitor sync:
   ```bash
   npm run brand:sync
   python3 scripts/generate-native-icons.py
   npm run cap:sync
   ```

`npm run brand:sync` updates:
* **Web PWA:** `public/js/brand.js` (including `BRAND.appId`), `public/manifest.webmanifest`, `public/index.html`
* **Capacitor:** `capacitor.config.json` (`appId`, `appName`, `backgroundColor`)
* **Android:** `android/app/src/main/res/values/strings.xml` (`app_name`, `title_activity_main`, `package_name`, `custom_url_scheme`)
* **iOS:** `ios/App/App/Info.plist` (`CFBundleDisplayName`, Bluetooth & Camera usage descriptions)

> **Note:** If you change `appId` *after* creating `android/` or `ios/`, also update `applicationId` in `android/app/build.gradle` and `PRODUCT_BUNDLE_IDENTIFIER` in `ios/App/App.xcodeproj/project.pbxproj` (or recreate the native folders with `npx cap add android` / `npx cap add ios`).
