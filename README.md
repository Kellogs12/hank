<p align="center">
  <img src="screenshots/banner.jpg" alt="Hank" width="100%">
</p>

<h1 align="center">Hank</h1>

<p align="center">
  <b>A Netflix-style streaming app for Windows, macOS, Linux, TVs and phones: works with your Stremio addons.</b><br>
  <sub>Hank is a fork of <a href="https://github.com/notdxbi/dxbi-stremio">dx.bi</a> by notdxbi, with its own roadmap.</sub>
</p>

<p align="center">
  <a href="https://github.com/Kellogs12/hank/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Kellogs12/hank?label=release&color=e50914&style=flat-square"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux%20·%20Android%20TV%20·%20Fire%20TV%20·%20Android%20·%20iPhone-222?style=flat-square">
  <a href="LICENSE"><img alt="GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-222?style=flat-square"></a>
  <a href="ROADMAP.md"><img alt="Roadmap" src="https://img.shields.io/badge/roadmap-3.8%20to%203.14-0a7?style=flat-square"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#credits">Credits</a>
</p>

<p align="center">
  <img src="screenshots/home.jpg" alt="Hank home screen" width="100%">
</p>

> [!IMPORTANT]
> Hank doesn't provide any movies, shows or streams. Everything comes from the Stremio addons you install, and what you watch is your responsibility. Hank isn't affiliated with Netflix, Stremio, Stremio Enhanced or dx.bi.

> [!NOTE]
> **Hank 3.0 is the first Hank release.** It brings everything from the 17-week [roadmap](ROADMAP.md) on top of dx.bi 2.38.9.

## Highlights

| | |
|---|---|
| 🎬 **Browsing** | A rotating billboard, Netflix-style rows, and hover previews with trailers. Ratings from IMDb, Rotten Tomatoes and Metacritic. Each viewer can customise their own Home. |
| ▶️ **Player** | On Windows and iPhone, the mpv player: HEVC, 10-bit, Dolby Vision, AV1, DTS and TrueHD. Seek-bar thumbnails, Skip Intro, Up Next, Anime4K upscaling, dialogue boost and night mode, one-click subtitle sync, and dual subtitles. |
| 📺 **TV** | Made for the remote on Android TV, Google TV and Fire TV. A native player, and torrents play on the TV itself. |
| 📱 **Phones** | Native Android and iPhone apps with a touch player, downloads, picture-in-picture, and Chromecast on Android. |
| 🎌 **Anime** | Filler guide, Kitsu and AniList scores, AniSkip, and an "Airing this week" row. |
| 🔎 **Streams** | Sort and filter by quality, size, seeds, language, source, provider, cached and HDR. Reorder and back up your addons. |
| ✅ **Tracking** | Scrobbling to Trakt, Simkl, AniList and MyAnimeList, with what's watched there marked here. Import Trakt, Simkl and Letterboxd history. |
| ⚡ **Debrid** | Optional Real-Debrid, TorBox, AllDebrid and Premiumize keys: "Caching 42%" or "Add to my debrid" on uncached releases, and ✓ or ✗ on releases that played or failed. |
| 📚 **Library** | Folders for each viewer, with every title marked watched or unwatched at once. "Remind me" when a show's new episode is out. Top 10 rows, Surprise me, a sleep timer and "Are you still watching?". |
| 👥 **Together** | End-to-end encrypted watch parties with chat, Discord status, multiple viewers, kids profiles with a PIN, and watch stats. |

<table>
  <tr>
    <td><img src="screenshots/preview.jpg" alt="Hover preview"></td>
    <td><img src="screenshots/series.jpg" alt="A show's page"></td>
    <td><img src="screenshots/search.jpg" alt="Search as you type"></td>
  </tr>
  <tr>
    <td align="center"><sub>Hover preview</sub></td>
    <td align="center"><sub>A show's page</sub></td>
    <td align="center"><sub>Search as you type</sub></td>
  </tr>
  <tr>
    <td><img src="screenshots/player.jpg" alt="Player"></td>
    <td><img src="screenshots/tv-home.jpg" alt="Home on TV"></td>
    <td><img src="screenshots/tv-series.jpg" alt="A show's page on TV"></td>
  </tr>
  <tr>
    <td align="center"><sub>Player</sub></td>
    <td align="center"><sub>Home on TV</sub></td>
    <td align="center"><sub>A show's page on TV</sub></td>
  </tr>
</table>

<p align="center"><sub>Player shots use <a href="https://durian.blender.org/">Sintel</a> (© Blender Foundation, CC BY 3.0).</sub></p>

## Install

Hank signs in with a free [Stremio account](https://www.stremio.com), so your addons, library and progress come with you.

| Device | Download |
|---|---|
| Windows 10 / 11 | [`hank-Setup-x64.exe`](https://github.com/Kellogs12/hank/releases/latest) |
| Mac (Apple chip or Intel) | [`hank-mac-arm64.dmg` / `hank-mac-x64.dmg`](https://github.com/Kellogs12/hank/releases/latest) |
| Linux (x86_64 / ARM64) | [`hank-linux-*.AppImage`](https://github.com/Kellogs12/hank/releases/latest) |
| Android TV, Google TV, Fire TV | [`hank-tv.apk`](https://github.com/Kellogs12/hank/releases/latest): see [TV steps](#tv) |
| Android phone or tablet | [`hank-mobile.apk`](https://github.com/Kellogs12/hank/releases/latest) |
| iPhone (iOS 18+) | [`hank.ipa`](https://github.com/Kellogs12/hank/releases/latest): see [iPhone steps](#iphone) |
| Stremio Enhanced plugin | [`dxbi.plugin.js`](https://github.com/Kellogs12/hank/releases/latest): see [plugin steps](#stremio-enhanced-plugin) |

<details>
<summary><b>Windows</b></summary>

1. Run the installer. If you see *"Windows protected your PC"*, click **More info → Run anyway**. Hank isn't signed with a paid certificate.
2. Sign in with your Stremio account. Hank sets up Stremio's streaming server and its built-in mpv player by itself.
</details>

<details>
<summary><b>macOS</b></summary>

1. Open the `.dmg` and drag **Hank** into **Applications**.
2. Open Hank. When macOS blocks it, go to **System Settings → Privacy & Security → Open Anyway**. You only need to do this once.
3. If macOS says the app *"is damaged"*, run this in Terminal:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Hank.app
   ```
</details>

<details>
<summary><b>Linux</b></summary>

1. Make it executable with `chmod +x hank-linux-*.AppImage`, then run it.
2. If it doesn't open, install FUSE: `sudo apt install libfuse2` on Debian or Ubuntu.
</details>

<details id="tv">
<summary><b>TV</b> (Android TV, Google TV, Fire TV)</summary>

1. Install **Downloader** (by AFTVnews) from the Play Store or Amazon Appstore.
2. Let it install apps:
   - Fire TV: *Settings → My Fire TV → Developer options → Install unknown apps*.
   - Android TV: Downloader asks the first time.
3. In Downloader, enter `github.com/Kellogs12/hank/releases/latest/download/hank-tv.apk`, then **Install** and **Open**.
4. Sign in.

LG webOS, Samsung Tizen, Roku, Apple TV and the Vega OS Fire TV Stick 4K Select aren't supported.
</details>

<details id="iphone">
<summary><b>iPhone</b></summary>

Apple only allows App Store apps to install directly, so install `hank.ipa` with [SideStore](https://sidestore.io), [AltStore](https://altstore.io) or [Sideloadly](https://sideloadly.io) and your own Apple ID.

- With a free Apple ID, the app needs refreshing every 7 days.
- Torrents need Hank or Stremio running on a computer on the same Wi-Fi.
- Debrid streams play straight away.
</details>

<details id="stremio-enhanced-plugin">
<summary><b>Stremio Enhanced plugin</b></summary>

1. In [Stremio Enhanced](https://github.com/REVENGE977/stremio-enhanced/releases) (latest full release, not a preview), go to *Settings → Enhanced → Open Plugins Folder*.
2. Put `dxbi.plugin.js` in that folder.
3. Restart Stremio Enhanced and switch the plugin on.

Hank's plugin uses the same file name as dx.bi's, so it replaces it.
</details>

## Roadmap

Hank 3.0 is the result of 17 weekly steps on top of dx.bi. What each one added is in the [CHANGELOG](CHANGELOG.md). The full week-by-week plan, with effort, priority and dependencies, is in **[ROADMAP.md](ROADMAP.md)**.

| Weeks | Focus | Headline releases |
|---|---|---|
| 1–2 | Make it Hank | Own update channel and builds, own sync server, CI tests, weekly upstream sync |
| 3–5 | Quick wins | Volume %, Surprise me, Top 10 rows, sleep timer and "Still watching?", remembered audio and subtitle tracks |
| 6–11 | Tracking | AniList/MAL sync, Simkl/Trakt, history import, ✓/✗ for streams that worked |
| 12–16 | Debrid and library | Debrid caching progress, library folders, Remind me |
| 17 | **Hank 3.0** | Full regression and refresh |

### What's next

No big new features until what has shipped is tested, fast and finished:

| Release | Focus |
|---|---|
| 3.8 | Testing, and clear messages when something fails |
| 3.9 | Desktop security, then faster and smoother streams |
| 3.10 | TV navigation, error screens and ease of use |
| 3.11–3.12 | The look: Home first, then title pages, profiles, player and search |
| 3.13 | Gaps between platforms |
| 3.14 | Stabilise |

Details, and what's waiting until later, are in the [roadmap](ROADMAP.md#next-38-to-314).

## FAQ

<details>
<summary><b>I installed it but nothing plays</b></summary>

Hank doesn't provide streams. Add a stream addon under *Addons*. Many people pair one with a debrid service.
</details>

<details>
<summary><b>"Video is not supported"</b></summary>

Usually Stremio's streaming server isn't running (check *Settings → Streaming*), or the format can't play on that device. Try a WEB-DL or x264 release, or *Open in mpv / VLC*.
</details>

<details>
<summary><b>A green screen says "Torrent is being downloaded to debrid…"</b></summary>

That release isn't cached on your debrid service yet. Pick one marked as cached or instant, or add your key under *Debrid accounts* (profile menu): uncached releases then say *Add to my debrid* or *Caching 42%* instead, and *Cached: play* once they're ready. Real-Debrid and TorBox work this way in the desktop, Android TV, Android phone and iPhone apps (not on the web).
</details>

<details>
<summary><b>Can I use Hank and dx.bi together?</b></summary>

No. Hank keeps dx.bi's app IDs, so it replaces dx.bi. On desktop, your settings carry over. On Android, Hank is signed with a different key, so uninstall dx.bi first. Your library, addons and progress come back when you sign in to Stremio.
</details>

<details>
<summary><b>How do I uninstall?</b></summary>

Uninstall it like any other app. Your data is in the app's folder under `%APPDATA%`, `~/Library/Application Support` or `~/.config`.
</details>

## Privacy

No tracking, no analytics and no Hank accounts. Hank only asks public services about the titles you're looking at:

- **Metadata:** Cinemeta, MetaHub, Kitsu, AniList, Wikidata and Wikipedia
- **Skip times:** TheIntroDB, AniSkip
- **Trailers:** YouTube, in privacy-enhanced mode
- **Optional, with your own key:** TMDB, MDBList
- **Optional, only once you connect them:** Trakt, Simkl, AniList and MyAnimeList (what you watch). MyAnimeList and the TV and phone sign-ins go through Hank's own relay.
- **Optional debrid keys:** Real-Debrid, TorBox, AllDebrid and Premiumize. A key stays on the device and only goes to its own service.

Viewer sync across devices is **off by default**, and uses Hank's own server. The full policy, including Hank's own servers and what a problem report holds, is in [PRIVACY.md](PRIVACY.md).

## Contributing

- **Bugs and ideas:** use **Report a problem** in Hank's settings.
- **Security:** report privately: see [SECURITY.md](SECURITY.md).
- **Roadmap:** [ROADMAP.md](ROADMAP.md) says what's next.
- **Testing:** [TESTING.md](TESTING.md) says what has been tested, on which devices.
- **Changes:** see the [CHANGELOG](CHANGELOG.md).

## Legal

Using Hank means you accept the [terms of use](TERMS.md). Hank hosts and links to no content: you're responsible for the addons you install and what you watch with them. Not affiliated with Netflix, Stremio, Stremio Enhanced, dx.bi or any service it works with. Copyright notices: [COPYRIGHT.md](COPYRIGHT.md).

## Licence

[GPL-3.0-or-later](LICENSE). Hank is based on dx.bi, whose name and logo aren't covered by the licence, which is why this fork has its own name. Third-party parts keep their own licences: see [NOTICE.md](NOTICE.md).

## Credits

- [**dx.bi**](https://github.com/notdxbi/dxbi-stremio) by notdxbi: the app Hank is forked from.
- [**Stremio**](https://www.stremio.com/) ([stremio-web](https://github.com/Stremio/stremio-web)) and [**Stremio Enhanced**](https://github.com/REVENGE977/stremio-enhanced) by REVENGE977: the foundations.
- [**Anime4K**](https://github.com/bloc97/Anime4K) by bloc97 ([licence](LICENSE-ANIME4K)).
- [**mpv**](https://mpv.io), [MPVKit](https://github.com/mpvkit/MPVKit), [Haze](https://github.com/chrisbanes/haze) and [Coil](https://coil-kt.github.io/coil/): the phone apps.
- **Data:** Cinemeta, MetaHub, [Kitsu](https://kitsu.app), [AniList](https://anilist.co), [TheIntroDB](https://theintrodb.org), [AniSkip](https://aniskip.com), [animefillerlist.com](https://www.animefillerlist.com), [Wikidata](https://www.wikidata.org), [Wikipedia](https://en.wikipedia.org), [MDBList](https://mdblist.com) and [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Fonts:** Bebas Neue and Inter (OFL). **Flags:** Twemoji (CC-BY 4.0).

<sub>Inspired by the Netflix interface; no Netflix logos, fonts, images or sounds are used.</sub>
