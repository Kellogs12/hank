# Hank roadmap

**What's next is in [3.8 to 3.14](#next-38-to-314).** The first part of this page is the 17-week plan that led to Hank 3.0, kept for the record.

## The 17-week plan (done)

Hank builds on everything already in this fork: dx.bi 2.38.8's full feature set on every platform. Nothing gets rebuilt. Versions carry on from what's there (2.39.0 → 3.0.0), and the app IDs and settings keys stay the same, so nothing resets for users.

The only must-do before new features is week 1: today, every update channel still points at `notdxbi/dxbi-stremio`, so a Hank build would update itself back into dx.bi.

## Plan at a glance

- **Cadence:** one release every week, 2.39.0 → 2.54.0, with **3.0.0 in week 17**.
- **Upstream changes:** every release also pulls in that week's dx.bi changes (set up in week 2).
- **Stabilisation releases:** weeks 8 and 14 add no new features. They fix bugs and catch up on anything that slipped.
- **Feature flags:** M-sized features ship behind a switch until they're ready.

### Effort and priority

| Effort | Meaning | | Priority | Meaning |
|---|---|---|---|---|
| **S** | 2 days or less | | **P0** | Blocks everything after it |
| **M** | About a week | | **P1** | High value or high demand |
| | | | **P2** | Clear value |

### Where each feature comes from

The **Basis** column ties every item to a source:

| Key | Source |
|---|---|
| **C-** | A finding in the current codebase (listed below) |
| **#nn** | A dx.bi GitHub issue |
| **R-** | Research into other apps and addons (listed below) |

**Codebase findings**

| Key | Finding |
|---|---|
| C-brand | Product names and README say dx.bi. |
| C-update | electron-updater (`app/package.json`), `DXBI_UPDATE_REPO` (`tv/app/build.gradle.kts:23`) and `ios/project.yml:14` all point at `notdxbi/dxbi-stremio`. |
| C-ci | Six workflows build every platform on release. The Android keystore secret is `DXBI_TV_KEYSTORE_B64`. |
| C-servers | Viewer sync and problem reports go to dx.bi's own Cloudflare Workers (`tools/profile-sync`, `tools/report-relay`). |
| C-tests | There is no test framework: about 25 `tools/*.mjs` scripts and one Kotlin unit test. |

**Research sources**

| Key | Source |
|---|---|
| R-SE | Stremio Enhanced community plugins: Random Pick, Library Folders, Countdown Timer, Lumen, Anilist Sync |
| R-Nuvio | Nuvio (built-in Trakt and Simkl sync) |
| R-MyTrakt | MyTrakt (scrobbling) |
| R-Stremio26 | Stremio's September 2026 update |
| R-AIO | AIOStreams (handles cached and uncached debrid results) |
| R-Kodi | Kodi Fen/POV |
| R-Netflix | Netflix |
| R-Plex | Plex |
| R-Seanime | Seanime |

## Weekly releases

| Wk | Ver | Release | What ships | Effort | Pri | Depends on | Basis |
|---|---|---|---|---|---|---|---|
| 1 | 2.39.0 | Hank | Rename what users see: names, About screen, README. Point the update channels at `Kellogs12/hank` and rename release assets to `hank-*`. Workflows build and sign with your own keystore. App IDs and settings keys stay as they are. | M | P0 | none | C-brand, C-update, C-ci |
| 2 | 2.40.0 | Own servers and safety net | Deploy the sync and report workers under your Cloudflare account. Run `tools/*.mjs` on every PR. Script the weekly upstream merge. | S | P0 | 1 | C-servers, C-tests |
| 3 | 2.41.0 | Small things | Volume % while dragging. Remember Fit/Fill per viewer. A **Surprise me** random pick that respects filters. | S | P2 | 2 | #40, R-Stremio26, R-SE, R-Kodi |
| 4 | 2.42.0 | Top 10 and still watching | Ranked Top 10 rows. A sleep timer plus an "Are you still watching?" prompt in every player. | S | P1 | 2 | R-SE (Lumen, Countdown), R-Netflix, R-Plex |
| 5 | 2.43.0 | Remembered tracks | Keep audio and subtitle language choices between episodes. Also check whether Trakt's API is open, and add the shared scrobble hooks. | S | P1 | 2 | R-Stremio26, R-Nuvio (Trakt checked Dec 2026: open to anyone with a verified GitHub account; PKCE, no client secret; scrobbling allowed) |
| 6 | 2.44.0 | AniList and MAL sync, part 1 | Sign in and update progress automatically (desktop and web). | M | P1 | 5 | #101, R-SE (Anilist Sync), R-Seanime |
| 7 | 2.45.0 | AniList and MAL sync, part 2 | The same on TV, Android and iOS. | M | P1 | 6 | #101 |
| 8 | 2.46.0 | Stabilise | Look into the open upstream bugs: HEVC on Apple Silicon (#110) and movies not playing (#115). | S | P1 | none | #110, #115 |
| 9 | 2.47.0 | Simkl / Trakt | Scrobbling and two-way watched sync, for Trakt only if the week 5 check passes. | M | P2 | 5 | R-Nuvio, R-MyTrakt |
| 10 | 2.48.0 | Import history | Import Trakt and Simkl exports and Letterboxd CSV as watched. | M | P1 | 5 | #80 |
| 11 | 2.49.0 | Streams that work | ✓ or ✗ on releases that played or failed, with failed ones ranked last. | M | P1 | 2 | #113, #122 |
| 12 | 2.50.0 | Debrid accounts | Optional keys for Real-Debrid, TorBox, AllDebrid and Premiumize. Keys stay on the device and only go to their own provider. | M | P1 | 2 | R-AIO, R-Kodi |
| 13 | 2.51.0 | Caching progress | "Caching 42%" or "Add to my debrid" instead of the green "being downloaded" clip. | M | P1 | 12 | README FAQ, R-AIO |
| 14 | 2.52.0 | Stabilise | Merge upstream and fix bugs. | S | P1 | none | none (stabilisation) |
| 15 | 2.53.0 | Library folders | Folders, synced per viewer, with bulk mark as watched or unwatched. | M | P2 | 2 | R-SE (Library Folders) |
| 16 | 2.54.0 | Remind me | "Coming soon" with notifications on desktop and Android, built on the existing Airing this week row. | M | P2 | 2 | R-Netflix, R-Plex |
| 17 | 3.0.0 | Hank 3.0 | Full regression on all platforms, refreshed screenshots, changelog and README. | S | P0 | 16 | C-tests |

## Totals

| Measure | Breakdown |
|---|---|
| Releases | 17 (weeks 1–17, no gaps) |
| By priority | P0: 3 · P1: 10 · P2: 4 |
| By effort | S: 7 · M: 10 |

**Critical path:** 1 → 2, then 5 → 6 → 7, then 12 → 13.

## After 3.1

What's left from the 17 weeks, plus the gaps 3.0 and 3.1 left behind. Same columns as above.

| # | Ver | Release | What ships | Effort | Pri | Depends on | Basis |
|---|---|---|---|---|---|---|---|
| 1 | 3.2.0 | Upstream sync | A weekly workflow merges `notdxbi/dxbi-stremio` into an `upstream-sync` branch and opens an issue with the link to open the PR. A merge that conflicts gets an issue listing the files. | S | P0 | none | Week 2: **shipped in 3.2.0** |
| 2 | 3.3.0 | Debrid on Android phones | The Debrid accounts and caching screens in the native phone app, reusing `DebridFetch.kt`. | M | P1 | none | Week 12 gap: **shipped in 3.2.0** |
| 3 | 3.4.0 | Debrid on iPhone | A native fetch through `messageHandlers` (like `DebridFetch.kt`), so Real-Debrid and TorBox work on iPhone, plus the screens. | M | P1 | 2 | Week 12 gap: **shipped in 3.2.0** |
| 4 | 3.5.0 | Remind me while closed | On Android and iPhone, schedule the OS notification for the air time when Remind me is set, so it fires with Hank closed. On desktop, a "Keep Hank in the tray" setting starts Hank at login, hidden, and keeps it running when the window is closed. | M | P2 | none | Week 16 gap: **shipped (phones in 3.2.0, desktop tray in 3.3.0)** |
| 5 | 3.5.0 | Screenshots | The five images in `screenshots/`, taken on real devices with an account that shows nothing personal. | S | P2 | none | Week 17: moved to 3.12.0 |

### Real-device checks

The checklist, with steps and results, and the test matrix are in [TESTING.md](TESTING.md).

## Backlog (after 3.0)

These come from the same research but don't fit in 17 weeks:

| Item | Basis |
|---|---|
| ~~Debrid cloud row~~ (shipped in 3.7.0: *Your debrid cloud* Home row, Real-Debrid and TorBox) | R-Kodi, unverified |
| ~~Progress back from external players (IINA, VLC, MX, Infuse)~~ (shipped in 3.7.0: desktop VLC, mpv and IINA; Android phone VLC, MX Player, Just Player and mpv; Infuse on iPhone. VLC for iOS sends nothing back, so it records nothing) | R-Stremio26 |
| ~~AirPlay on iPhone~~ (shipped in 3.5.0: AirPlay button in the player) | `Page.swift:55` |
| ~~Chromecast from desktop~~ (shipped in 3.7.0: Cast button in the player, through the streaming server) | Android phone only today |
| ~~Live TV guide~~ (shipped in 3.7.0: profile menu → Live TV) | R-Stremio26 |
| ~~Translations~~ (shipped in 3.7.0: all of Hank's own text in Spanish, French, German, Portuguese (Brazil) and Italian: the plugin and dx.bi TV's screens follow Stremio's language, the Android and iPhone apps' screens the phone's) | No locale files today |
| ~~X-Ray-style pause info~~ (shipped in 3.7.0: Settings → Player → Info when paused) | Prime Video X-Ray |
| ~~Shared lists~~ (shipped in 3.7.0: Share on a library folder, and Open a shared list) | R-Plex |
| ~~Self-hostable sync~~ (shipped in 3.5.0: *your own server* setting) | R-Nuvio |
| ~~Splitting `dxbi.plugin.js` (18k lines)~~ (shipped in 3.7.0: 76 parts in `plugin/`, built into the one file by `tools/build-plugin.mjs`) | Codebase |
| ~~Letterboxd rows~~ (shipped in 3.7.0: *From your Letterboxd* Home row, desktop) | Stremboxd |
| ~~Low-end TV pass~~ (shipped in 3.7.0: lighter Home passes, Lite mode from Android's memory) | #56 |
| ~~Guided setup~~ (shipped in 3.7.0: first-run steps, again from Settings) | `tools/starter-addons-test.mjs` |

## Next: 3.8 to 3.14

No big new features until what has shipped is tested, fast and finished. The order below is the plan; there are no dates.

| Ver | Theme | What ships |
|---|---|---|
| 3.8.0 | Test and trust | Mac checks that say "not tested" when GitHub has no Mac free. dx.bi 2.38.11. Plain messages when a debrid service is down or refuses a key. The device checklist in [TESTING.md](TESTING.md) |
| 3.9.0 | Security and speed | The desktop window closed off from Node (see [Security follow-ups](#security-follow-ups)). Startup, Home and stream start measured. **Fast start**: spot a stream your connection can't keep up with, say so, and prefer a cached 1080p next time. A quality preference per device, with its own limit on mobile data |
| 3.10.0 | TV navigation and usability | Every TV screen works with only a remote, and the highlight is always visible. Every empty or failed screen offers a next step. The same settings names everywhere, subtitle style per viewer, accessibility, and About and legal pages in every app |
| 3.11.0 | Look, part 1 | Home: billboard, rows, previews and Top 10. One set of text sizes, spacing and motion |
| 3.12.0 | Look, part 2 | Title pages, profiles, player and search, with the same next-episode card in every player. New screenshots at the end |
| 3.13.0 | Platform gaps | AniList and MyAnimeList past season 1, Remind me on TV, and desktop updates checked against the release's signature |
| 3.14.0 | Stabilise | No new features: everything tested and measured again |

### How we work

- **Speed targets** are set after the first measurements, not before.
- **Devices nobody can test** are marked "automated checks only".
- **Mac:** if GitHub has no Mac free when a release is due, the Mac check runs on a maintainer's Mac first.
- **dx.bi changes** are checked every week and merged once per Hank release. Security and playback fixes come in sooner.
- **mpv** is the player on Windows and iPhone only for now. Android uses ExoPlayer; Mac and Linux use the built-in player.

### Later, not in 3.8 to 3.14

| Feature | Why it waits |
|---|---|
| Downloads on iPhone and TV | A large job, and TV sticks have little storage. iPhone first |
| Apple TV app | A new app, which would take over the whole plan |
| Mac auto-update | Needs paid Apple signing |
| Home screen widgets | Not part of finishing the main app |
| Year in review | New screen. Better timed for a December |
| Search for people, collections and "films like X" | Basic search comes first |
| Voice search on TV | Small. Goes in if 3.10 finishes early |
| Running the anime and report relays yourself | Sync can already be self-hosted |

### Security follow-ups

- ~~Turn on GitHub's private vulnerability reporting, so [SECURITY.md](SECURITY.md)'s link works.~~ (on)
- **3.9.0:** the desktop app's main window has `contextIsolation` on. Still to do: `nodeIntegration` off (with a small preload API) and `webSecurity` on, so a page script can't reach Node at all.
- Have a lawyer review TERMS.md, PRIVACY.md and COPYRIGHT.md before promoting Hank widely or taking money beyond the current "buy a coffee" link.
