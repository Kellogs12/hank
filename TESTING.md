# Testing Hank

What has been tested, on what. A box says **untested** until someone has really done it: nothing is assumed from another device.

## Real-device checks

Run these before a release that touches the platform. Put the device, OS version, Hank version and date in **Result**, then ✓ or ✗. A ✗ becomes an issue, not a note here.

Use Real-Debrid from one internet connection at a time: it can suspend an account that looks shared.

### TV (Android TV, Google TV, Fire TV)

| # | Check | How | It passes when | Result |
|---|---|---|---|---|
| T1 | Intro sound (3.7.1) | Close Hank fully, open it, listen on the TV's own speakers | A warm pluck, no thin whine | untested |
| T2 | Settings with the remote (3.7.1) | Settings: Left from a setting, Right into the page, Down at the bottom | Left goes to the menu, Down stays put, the row you're on is white and easy to see | ✓ Fire TV Stick 4K Max, Fire OS 8.1.8.5, 3.8 test build, 29 Dec 2026 (arrows sent over adb) |
| T3 | Still watching | Settings → Player → *Ask "Are you still watching?"* on. Play a series and leave the remote alone past 90 minutes, until the next episode starts | It asks, and waits for you before playing on | untested |
| T4 | Debrid playback | Debrid accounts: add a Real-Debrid or TorBox key, then play a cached release | It plays | untested |
| T5 | Caching progress | Pick a release marked *Add to my debrid* | *Caching …%* goes up, then *Cached: play* | untested |
| T6 | Remind me | *Remind me* on a show with an episode due soon; leave Hank open | A message on the TV at the air time | untested |
| T7 | Empty screens | Search for *zzzqqq*. Then turn the Wi-Fi off, open a title you haven't opened before, turn it back on and press *Try again* | Both say what happened, the remote reaches the buttons, and the title loads | untested |

### iPhone

| # | Check | How | It passes when | Result |
|---|---|---|---|---|
| I1 | Still watching | As T3 | As T3 | untested |
| I2 | Page restart | Open several heavy apps with Hank in the background, then come back and open a title | Hank recovers by itself, with no blank screen | untested |
| I3 | Remind me, Hank closed | *Remind me* on a show with an episode due soon, then swipe Hank away | A notification at the air time | untested |
| I4 | Facebook sign-in | Only with a Stremio account made with Facebook: *Continue with Facebook* | Signed in after coming back to Hank | untested |

### Android phone

| # | Check | How | It passes when | Result |
|---|---|---|---|---|
| A1 | Cast | Connect a Chromecast, press Play | It plays on the TV, and the phone controls it | untested |
| A2 | Remind me, Hank closed | As I3 | As I3 | untested |
| A3 | Facebook sign-in | As I4 | As I4 | untested |

### Computer

| # | Check | How | It passes when | Result |
|---|---|---|---|---|
| C1 | Cast | In the player, Cast → pick a Chromecast | It plays on the TV from where you were | untested |
| C2 | Tray reminder | Settings → Window → *Keep Hank in the tray* on, set a *Remind me*, close the window | A notification at the air time | untested |
| C3 | Scrobble | Connect Trakt or Simkl and finish a short title. **This writes to your real lists** | It's in your history there once | untested |
| C4 | A real stream failure | Play a release you know is dead | Hank says why in plain words, and offers another way | untested |
| C5 | Old parental PIN | In dx.bi 2.38 set a parental PIN, then install Hank over it and leave a kids profile | The same PIN works, twice in a row | untested |
| C6 | Stream filters (dx.bi 2.38.11) | On a title with many streams, filter to 1080p | Only 1080p streams stay in the list | untested |

## Test matrix

- **CI**: an automated check runs on that system.
- **untested**: nobody has recorded a real-device check since this file began (29 December 2026).
- **automated checks only**: nobody has this device to test on yet. The tests cover the code it shares with the others, not the device itself.
- **n/a**: the feature isn't on that platform.

| | Windows | Mac (Apple) | Mac (Intel) | Linux | Android TV | Fire TV | Android phone | iPhone | Stremio Enhanced plugin |
|---|---|---|---|---|---|---|---|---|---|
| Tester | automated checks only | automated checks only | automated checks only | automated checks only | automated checks only | yes | automated checks only | automated checks only | automated checks only |
| Builds | CI | on release | on release | on release | CI | CI | CI | CI | CI |
| Opens, main screens | CI (mpv test) | untested | untested | untested | untested | ✓ Home, Settings (T2) | untested | untested | CI: Windows, Mac (Apple), Linux |
| Playback | CI (mpv) | untested | untested | untested | untested | untested | untested | untested | untested |
| Debrid keys and caching | untested | untested | untested | untested | untested | untested | untested | untested | untested |
| Trakt, Simkl, AniList, MyAnimeList | untested | untested | untested | untested | untested | untested | untested | untested | untested |
| Remind me | untested | untested | untested | untested | untested | untested | untested | untested | untested |
| Still watching, sleep timer | untested | untested | untested | untested | untested | untested | untested | untested | untested |
| Cast | untested | untested | untested | untested | n/a | n/a | untested | n/a (AirPlay) | untested |
| Kids profiles and PIN | untested | untested | untested | untested | untested | untested | untested | untested | untested |

Hank has no web version of its own, so there's no column for one.

## Speed

First measurements, 30 December 2026, before 3.9.0. Seconds from launch to Hank's look on screen, to Home's rows, and to six posters; then from opening a film to its stream list. The computers: the middle of three runs with empty data, as on a first start. The TV and phones: one to four starts each. All signed out.

| | Hank on screen | Home rows | Posters | Stream list |
|---|---|---|---|---|
| Mac (Apple), a maintainer's | 1.8 | 4.4 | 4.9 | 0.1 |
| Windows, GitHub's | 2.3 | 3.9 | 4.4 | 0.1 |
| Linux, GitHub's | 1.8 | 3.1 | 3.9 | 0.1 |
| Android TV, emulator | 3.5 | 6.2 | 7.8 | |
| Android TV, emulator, not the first start | 2.2 | 2.9 | 3.4 | 0.2 |
| Android phone, emulator, not the first start, test build | | 6.2 | | |
| iPhone, simulator, not the first start | | 2.4 | | |

- The stream list is the default addons' only. Debrid addons take as long as their services do.
- Stream start with a real debrid stream isn't measured yet, nor is any TV or phone you can hold: simulators and emulators run on a fast computer.
- `tools/speed-test.cjs` takes the computers' numbers; pull requests print them for Windows and Linux.

## Automated tests

`node tools/<name>-test.mjs` runs one. All of them run on pull requests (the ones needing mpv or the desktop app only when `app/` or the plugin changes). They test the code's logic, so they don't fill a box above.

| Path | Tests |
|---|---|
| Scrobbling and tracking | `tracking`, `remembered-tracks`, `anime-sync`, `import-history` |
| Viewer sync | `viewer-merge`, `viewer-claim`, `viewer-progress`, `sync-older-service`, `profile-sync/test.mjs` |
| Debrid, cached and uncached | `debrid-accounts`, `caching-progress`, `phone-debrid`, `stream-health` |
| Library folders | `library-folders`, `shared-lists` |
| Parental PIN and kids profiles | `kids-pin` |
| Update addresses and signatures | `integrity`, `plugin-signature` |
| TV remote | `tv-highlight`, `tv-remote` |
| Stream filters | `stream-filter-test.cjs` (needs Electron) |

## Before a release

- [ ] Every CI job passed on `main`. A cancelled macOS job, or "not tested" on the run page, is **not** a pass
- [ ] The version PR is merged, and `app/version` on `main` is the new version
- [ ] The real-device checks above for every platform the release touches
- [ ] Before and after screenshots for UI changes, on desktop and TV
- [ ] CHANGELOG entry
- [ ] *Report a problem* still sends
- [ ] From 3.9: no performance budget got worse
