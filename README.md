# Temple Dash 3D

A fast, vibrant **3D WebGL endless runner** built for mobile browsers, PWAs, and **Android APKs** (via Capacitor), with zero heavy game-engine dependencies.

Run through sunlit jungle ruins, dodge ancient stone barriers, leap over glowing chasms, pass glowing checkpoint portals, and outrun the Obsidian Guardian as your speed smoothly builds from a relaxed start into a full temple rush.

---

## Features

- **Custom WebGL 3D Engine** — Procedural geometry, dynamic lighting, contact shadows, fog, particle bursts, speed lines, and smooth camera roll/FOV scaling in pure JavaScript (`js/engine3d.js`).
- **3 Dynamic Biomes** — Seamlessly transitions across distance:
  - **Sunlit Jungle Ruins** (`0m+`)
  - **Amber Canyon Sunset** (`380m+`)
  - **Moonlit Idol Temple** (`860m+`)
- **Slow Start & Progressive Speed Curve** — Starts at a comfortable pace so players can warm up, then gradually accelerates as distance increases (with a live speed multiplier badge on the HUD).
- **Checkpoints & Respawn** — Glowing 3D **Checkpoint Portals** spawn every **200m** on obstacle-free stretches:
  - Crossing a checkpoint awards **+100 bonus score**, plays a celebratory chime, updates the HUD `CP` badge, and saves your run snapshot.
  - On Game Over, tap **Checkpoint X (Ym)** to respawn safely with a clear runway and brief invulnerability grace period — without duplicating coins or high-score farming.
- **Power-Ups & Combo System** — Collect **Coin Magnet**, **Ancient Shield**, and **Sun Dash** (smash straight through obstacles and soar over chasms!), plus chaining coins builds up to a **x5** score multiplier.
- **Idol Shop** — Spend collected coins on 4 explorer outfits (*Explorer*, *Jade Runner*, *Sun King*, *Shadow Rogue*) and 5-level relic upgrades for every power-up.
- **High Refresh Rate Support** — Select **60 / 90 / 120 FPS** or **AUTO** in Settings, with an optional live FPS counter.
- **Accounts & Cross-Device Save Sync** — Pre-connected **Supabase** cloud sync (email sign up/login), offline local accounts, and portable backup/restore codes (`TD1:...`).
- **Procedural Web Audio** — Footsteps, coin pitch combos, jungle drums, jump/slide effects, shield breaks, checkpoint chimes, and ambient guardian growls (`js/audio.js`).
- **Mobile-Ready PWA & Android APK** — Offline Service Worker (`sw.js`), Web App Manifest (`manifest.json`), and automated GitHub Actions Capacitor APK builder.

---

## Speed Progression

Speed ramps smoothly from a slow, approachable opening into an intense sprint:

| Distance | Speed Multiplier | World Speed | Feel |
| :--- | :---: | :---: | :--- |
| `0m` | `1.0x` | `12.0` | Slow, relaxed opening |
| `200m` (CP 1) | `1.3x` | `15.6` | Warming up |
| `400m` (CP 2) | `1.6x` | `19.2` | Steady jungle dash |
| `600m` (CP 3) | `1.9x` | `22.8` | Brisk & exciting |
| `1000m` (CP 5) | `2.5x` | `30.0` | High-speed rush |
| `1500m+` | `3.3x` | `39.0` | Max temple overdrive |

---

## Controls

| Action | Mobile (Touch) | Desktop (Keyboard / Mouse) |
| :--- | :--- | :--- |
| Move Left / Right | Swipe `←` / `→` | `←` / `→` or `A` / `D` |
| Jump | Swipe `↑` | `↑`, `W`, or `Space` |
| Slide / Fast-Fall | Swipe `↓` | `↓` or `S` |
| Pause / Resume | Top-right `❚❚` button | `P` or `Esc` |
| Mute / Unmute | Top-right `♪` button | `M` |

---

## Project Structure

```text
temple-dash-3d/
├── index.html                  # App shell, HUD, menus, shop & settings modals
├── style.css                   # Responsive mobile-first styling & animations
├── manifest.json               # PWA install metadata
├── sw.js                       # Offline cache Service Worker (v6)
├── package.json                # Capacitor scripts & app version
├── capacitor.config.json       # Android app configuration
├── BUILD_ANDROID.md            # Android APK build instructions
├── icons/                      # Launcher icons (192x192, 512x512)
├── js/
│   ├── engine3d.js             # Custom WebGL 3D renderer & procedural textures
│   ├── world.js                # Chunks, biomes, obstacles, coins & checkpoint portals
│   ├── game.js                 # Core loop, physics, speed ramp, checkpoints & UI
│   ├── audio.js                # Synthesized Web Audio sound effects
│   └── account.js              # Local & Supabase cloud account sync
├── scripts/
│   └── patch-android.py        # Applies icons & portrait orientation to Android project
└── .github/workflows/
    └── build-apk.yml           # Cloud Android debug APK build workflow
```

---

## Run Locally

No build step is needed to play in the browser:

```bash
# Python 3
python -m http.server 8765 --bind 0.0.0.0
```

Open `http://localhost:8765/` in Chrome, Edge, Safari, or Firefox (or open `http://<YOUR-PC-IP>:8765/` on your phone on the same Wi-Fi and tap **Add to Home screen**).

---

## Build Android APK

See [BUILD_ANDROID.md](BUILD_ANDROID.md) for full details.

- **GitHub Actions (easiest):** Push to `main`, open the **Actions** tab, select the latest **Build Android APK** run, and download `temple-dash-debug-apk`.
- **Releases:** Prebuilt debug APKs are attached to [GitHub Releases](https://github.com/shubhendrapratap/temple-dash-3d/releases).
- **Local Capacitor build:**
  ```bash
  npm install
  npm run android:init
  cd android
  ./gradlew assembleDebug
  ```

---

## Changelog

### v1.1.0
- Added **slow starting speed** (`12.0`) with a smooth progressive ramp up to `39.0` as distance grows.
- Added **live speed multiplier** (`1.0x+`) and **checkpoint badge** (`CP X`) to the HUD.
- Added glowing 3D **Checkpoint Portals every 200m** with chime audio, particle bursts, `+100` bonus score, and **Respawn at Checkpoint** on Game Over with safe runway + brief invulnerability shield.
- Updated account signup/login password minimum validation to **6+ characters** to match Supabase Auth requirements.
- Bumped Service Worker & asset cache version to `v6`.
- Added comprehensive `README.md`.

### v1.0.0
- Initial Temple Dash 3D release with custom WebGL engine, 3 biomes, Idol Shop, 60/90/120 FPS modes, Supabase cloud accounts, and automated Android APK builds.
