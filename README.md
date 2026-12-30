# Jhapki: Desi sleep sounds

An offline app for Android and iPhone that plays Indian night sounds: a ceiling fan with five speeds, rain on a tin roof, a night train, a desert cooler and crickets. Up to three play together, each at its own volume, with a timer that fades them out.

Expo SDK 58. Nothing is sent to a server of ours, and there are no accounts.

## Building
Builds run on GitHub Actions, started by hand: `build-android` and `build-ios`. Test builds use Google's test ads.
To work on it yourself: `npm ci`, then `npx expo run:android`.

## Sources
| What | Source | Licence |
|---|---|---|
| `assets/sounds/fan-wind.mp3` | "Ceiling Fan Wind" by zach_ramirez, https://freesound.org/people/zach_ramirez/sounds/572941/, cut to a loop | CC0 1.0 |
| `rain-kolkata.mp3` | Sukanta Majumdar, https://archive.org/details/aporee_55111_63012 | Public domain, marked so by the uploader |
| `rain-hallsgap.mp3` | Duane Null, https://archive.org/details/aporee_66172_76498 | Public domain, marked so by the uploader |
| `rain-hyderabad.mp3` | varunvenu88, https://archive.org/details/aporee_69950_81453 | Public domain, marked so by the uploader |
| `train-varanasi.mp3` | gerrit.kalsbeek, https://archive.org/details/aporee_49003_55812 | Public domain, marked so by the uploader |
| `train-ukraine.mp3` | Jüang Ren, https://archive.org/details/aporee_27961_32224 | Public domain, marked so by the uploader |
| `train-katowice.mp3` | Piotrek Zyla, https://archive.org/details/aporee_54431_62262 | Public domain, marked so by the uploader |
| `cooler-tehran.mp3` | matebehbudi, https://archive.org/details/aporee_53913_61634 | Public domain, marked so by the uploader |
| `cr-bhului.mp3` | prabuddhamukhopadhyay, https://archive.org/details/aporee_64030_73837 | Public domain, marked so by the uploader |
| `cr-coxs.mp3` | Sukanta Majumdar, https://archive.org/details/aporee_55132_63019 | Public domain, marked so by the uploader |
| `assets/art`, `assets/lock`, icons | Made for this app | All rights reserved |
| Gotu, Anek Latin (npm packages) | Ek Type, via Google Fonts | SIL OFL 1.1 |

Each recording was cut to a loop, filtered a little and evened out in volume. If you made one of them and do not want it here, write to review@tn07.dev and it comes out in the next update.

The code is public to read. No licence is given to reuse it or the pictures.
