# Build Temple Dash 3D as an Android APK

Everything inside this folder is already prepared for Android packaging (icons, offline `sw.js`, `manifest.json`, `package.json`, `capacitor.config.json`, and a GitHub Actions cloud APK builder).

Right now this PC does not have **Node.js**, **Java 17**, or the **Android SDK** installed yet. You have **2 easy ways** to get your `.apk`:

---

## Option A — Cloud Build (Fastest, Zero Big Installs!)
Use the included GitHub Actions workflow `.github/workflows/build-apk.yml`:
1. Push this folder to a GitHub repository.
2. Open the **Actions** tab → click **Build Android APK** → download `temple-dash-debug-apk` (`app-debug.apk`).
3. Copy `app-debug.apk` to your Android phone and tap to install!

*(Or host the folder free on GitHub Pages / Netlify and paste the URL into https://www.pwabuilder.com to generate a signed APK/AAB in 1 minute!)*

---

## Option B — Build Locally on This PC
Run these commands in PowerShell to install the required tools via `winget`, then build:

```powershell
# 1. Install Node.js LTS and Java 17
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id EclipseAdoptium.Temurin.17.JDK

# 2. Install Android Studio (easiest way to get the Android SDK & platform tools)
winget install -e --id Google.AndroidStudio
```

Then open **Android Studio** once so it finishes downloading the Android SDK, restart PowerShell, and run:

```powershell
cd d:\antigravity\games
npm install
npm run android:init
cd android
.\gradlew.bat assembleDebug
```

Your installable APK will appear at:
`d:\antigravity\games\android\app\build\outputs\apk\debug\app-debug.apk`

---

## Tip: Instant Phone Test Right Now (No APK Needed)
While your PC and Android phone are on the same Wi-Fi, you can run:
```powershell
python -m http.server 8765 --bind 0.0.0.0
```
Open `http://<YOUR-PC-IP>:8765/` in Chrome on your Android phone, tap **⋮ → Add to Home screen**, and it installs and plays full-screen like a native app!
