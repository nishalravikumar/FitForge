# FitForge

[![Checks](https://github.com/nishalravikumar/FitForge/actions/workflows/checks.yml/badge.svg)](https://github.com/nishalravikumar/FitForge/actions/workflows/checks.yml)
**[Try it in your browser →](https://nishalravikumar.github.io/FitForge/)**

A private, offline fitness and nutrition app for Android. Workouts with 3D exercise demos, a food diary with an
on-device meal scanner, water and activity tracking, progress charts and a light game layer. **It never goes online:**
the APK has no internet permission, there are no accounts and everything stays on the phone.

<p align="center">
  <img src="docs/demo.gif" width="320" alt="3D exercise demos: a barbell squat, a dumbbell curl and a push-up, with the working muscles highlighted">
  <br><sub>3D exercise demos with the working muscles highlighted (3D models from
  <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit</a>)</sub>
</p>

| Today | 3D exercise demo | Nutrition | Food calendar |
|---|---|---|---|
| ![Today](docs/screenshots/today.png) | ![3D exercise demo](docs/screenshots/exercise-3d.png) | ![Nutrition](docs/screenshots/nutrition.png) | ![Food calendar](docs/screenshots/food-diary.png) |

## Features

- **Training:** 118 exercises and 26 programs (beginner to advanced), custom workouts, a workout logger that survives
  the app closing, rest timers, personal records, smart weight suggestions, same-muscle exercise swaps, guided warm-ups
  and cool-downs, and a muscle-recovery map.
- **3D demos:** every exercise and warm-up move has a 3D clip on a male or female body (your choice), with common
  mistakes highlighted.
- **Food diary:** about 390 foods (Indian dishes first, with regional names), macro and fibre targets from your body and
  goal, nutrient-gap tips, and **Snap meal**: a food photo is recognised on the phone (nothing is uploaded).
- **Water:** one-tap glasses and bottles against a daily goal.
- **Other activities:** 30 activities (walking, cricket, yoga, swimming, dancing…). Calories are estimated from MET
  values and body weight; half are added to that day's food budget.
- **Progress:** workout calendar, weekly volume, muscle balance, body-weight trend, steps, and a food calendar coloured
  by each day against its calorie budget, with 7/30-day calorie, macro and water trends.
- **Quests:** daily and side quests, XP, ranks, stats and an evolving avatar.
- **Privacy:** optional PIN and fingerprint lock, manual JSON backup / restore (every record is checked on import),
  Android cloud backup disabled. Blocked permissions: internet, network state, storage, location, microphone.
- **11 languages:** English, Hindi, Tamil, Telugu, Kannada, Malayalam, Japanese, Arabic, Spanish, French, German.

## Try it

- **Phone:** download `FitForge-public.apk` from the [Releases](../../releases) page, open it on your Android phone and
  allow "Install unknown apps" when asked. Needs Android 7 or newer.
- **Check your download (optional):** each release lists the APK's SHA-256 checksum, also in
  `FitForge-public.apk.sha256`. On Windows, compare it with `Get-FileHash FitForge-public.apk`; on Mac or Linux, with
  `shasum -a 256 FitForge-public.apk`. Official APKs are always signed with the same certificate, SHA-256
  `13:10:FF:15:E0:8B:07:DD:7D:6A:F0:90:1D:BA:1C:A6:2E:4C:D4:38:0B:2A:9C:40:1E:3B:44:E7:BE:F8:E3:F1`. Android refuses an
  update signed with any other certificate, and `apksigner verify --print-certs` shows the certificate of any APK.
- **Browser (no install):** open the [web demo](https://nishalravikumar.github.io/FitForge/). It works on any phone or
  computer, including iPhones. Your data stays in that browser only. The camera scanner, step counter and fingerprint
  lock need the Android app.
- **A pull request's changes:** every pull request builds a test APK. Open the pull request → **Checks** → the
  *Checks* run → **Summary** → *Artifacts*. Test builds are signed with Android's public test key, so they install
  as a separate test copy that can't update the official app; uninstall it when you're done.

## Build it

You need Node 18+, JDK 17 and the Android SDK (Android Studio installs it; accept its licences yourself).

```powershell
npm install
```

```powershell
npm test
```

The Android project (`android/`) is included, so there is no prebuild step. To run a development build on a phone or
emulator connected with USB debugging:

```powershell
npx expo run:android
```

To build a release APK, sign it with your own key. On Windows, `tools\build-apk.ps1` does it all and tells you how to
create a key the first time; `-Public` builds without the optional Indian food model:

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1 -Public
```

Elsewhere, set `FITFORGE_KEYSTORE` (your keystore file, key alias `fitforge`) and `FITFORGE_KEY_PASSWORD`, then run
`./gradlew assembleRelease` in `android/`. Without them the release APK is left unsigned on purpose, so it is never
signed with the public debug key.

The first build downloads Gradle and Android dependencies, so the **computer** needs internet. The app never does.

### Run it in a browser

```powershell
npx expo start --web --offline
```

Data is kept in that browser's local storage.

### Checks

- `npm run typecheck`: TypeScript.
- `npm test`: logic tests for the on-device data layer (no phone needed).
- `npm run test:stress`: also times every screen's data with three years of logs.

## About the food scanner

Snap meal uses Google's AIY food classifier (about 2,000 dishes, Apache-2.0), bundled in `assets/models/food`.

FitForge can also use a second, Indian food model (80 dishes) when `assets/models/food/indian_food.tflite` is present.
It is **not included here**: it was trained on the [Khana dataset](https://khana.omkarprabhu.in/), which is licensed for
non-commercial research and education only. Without it the app builds and scans normally, just less accurately on
Indian dishes. If you train your own model (80 outputs in the order of `src/local/catalog/indianLabels.ts`), drop it in
at that path and it is picked up automatically.

## How it is put together

- `src/local/store.ts`: the on-device database (AsyncStorage), backup export/import and erase.
- `src/local/services.ts`: the business logic (progression, recovery, suggestions, nutrition targets, stats, water,
  activities, food diary trends).
- `src/local/router.ts`: screens call `api('/path')`; this answers those calls on the phone (no network).
- `src/local/catalog/`: exercises, programs, foods, muscles, activities (MET values from the Compendium of Physical
  Activities), and the food models' label lists.
- `src/local/game.ts`: quests, XP, ranks, stats and the avatar's evolution.
- `src/components/ttf/`: the 3D exercise demos (`TtfDemo.tsx` plays a clip; bodies are skinned on the GPU in `gpu.ts`).
- `src/utils/foodScan.ts`: runs the food models; `matchScan` in `services.ts` turns their guesses into foods.
- `src/i18n/`: translations. Every new piece of screen text needs an entry in all 10 language files.
- `plugins/withLocalStorageSize.js`: raises the on-device database limit to 200 MB.

## Contributing

Ideas, bug reports and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Use **Issues** for bugs and
feature requests.

## Licence

FitForge's code is under the [MIT licence](LICENSE). Bundled third-party assets keep their own licences (the 3D
exercise clips and bodies are MIT, the food model is Apache-2.0): see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

FitForge is not medical advice. Calorie and nutrient numbers are estimates.
