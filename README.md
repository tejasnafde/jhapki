# Jhapki: Desi sleep sounds

An offline app for Android and iPhone that plays Indian night sounds: a ceiling fan with five speeds, rain on a tin roof, a night train, a desert cooler and crickets. Up to three play together, each at its own volume, with a timer that fades them out.

Expo SDK 58. Nothing is sent to a server of ours, and there are no accounts.

## Silent recordings
Nine of the ten recordings in this repo are silent stand-ins with the right names and lengths. The real ones are added when their authors have confirmed that they may be published. A test build says which ones are silent. A release build fails while any of them is here (`scripts/standins.js`).

## Building
Builds run on GitHub Actions, started by hand: `build-android` and `build-ios`. Test builds use Google's test ads.
To work on it yourself: `npm ci`, then `APP_TEST_TOOLS=1 npx expo run:android`. Without that setting the config refuses to load, because of the silent files.

## Sources
| What | Source | Licence |
|---|---|---|
| `assets/sounds/fan-wind.mp3` | "Ceiling Fan Wind" by zach_ramirez, https://freesound.org/people/zach_ramirez/sounds/572941/, cut to a loop | CC0 1.0 |
| The other files in `assets/sounds` | Silence, made with ffmpeg | CC0 1.0 |
| `assets/art`, `assets/lock`, icons | Made for this app | All rights reserved |
| Gotu, Anek Latin (npm packages) | Ek Type, via Google Fonts | SIL OFL 1.1 |

The code is public to read. No licence is given to reuse it or the pictures.
