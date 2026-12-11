# Privacy

_Last updated: 12 December 2026. Plain-language policy; it hasn't been reviewed by a lawyer._

Hank has **no tracking, no analytics, no ads and no Hank accounts**. Your settings, keys and viewers stay on your device unless you turn on a feature below that says otherwise.

## What stays on your device

Settings, viewers (profiles), the parental PIN (kept only as a salted hash), debrid and API keys, watch progress, hidden titles and Home layout are stored locally (the app's or Stremio's local storage). Stremio itself keeps your Stremio account, library and addons under [Stremio's own privacy policy](https://www.stremio.com/privacy).

## Services Hank asks directly

When you browse or play, your device contacts these services for the titles you look at. Each sees your IP address and what was asked, under its own privacy policy:

- **Metadata:** Cinemeta, MetaHub, Kitsu, AniList, Wikidata, Wikipedia, animefillerlist.com
- **Skip times:** TheIntroDB, AniSkip
- **Trailers:** YouTube, in privacy-enhanced mode (youtube-nocookie.com)
- **Fonts and libraries:** Google Fonts, jsDelivr
- **Your addons:** every addon you install sees the titles you open and, for streams, what you play
- **Optional, with your own key:** TMDB, MDBList
- **Optional, once you connect them:** Trakt, Simkl, AniList, MyAnimeList (what you watch, sent to your own list) and Letterboxd (your public RSS feed is read)
- **Optional debrid keys:** Real-Debrid, TorBox, AllDebrid, Premiumize. A key only goes to its own service.

## Hank's own hosted services

These run on Cloudflare Workers (Cloudflare processes requests under [its privacy policy](https://www.cloudflare.com/privacypolicy/), including IP addresses in its logs). The code of each is in this repository under `tools/`.

| Service | Used when | What it handles | How long |
|---|---|---|---|
| Viewer sync (`tools/profile-sync`) | Only if you turn on viewer sync (off by default) | Your viewers, who owns which library title, kids allow-lists, the PIN hash, Home layout, hidden titles, folders and progress, filed under your Stremio account id. Your Stremio session key is checked with Stremio and never stored or logged. | Until you turn sync off and clear it, or ask for deletion |
| Anime relay (`tools/anime-relay`) | Only when you sign in to AniList or MyAnimeList on a TV or phone, or use MyAnimeList | Sign-in tokens, kept under a random id until your device collects them; MyAnimeList calls pass through with your token, not kept | Tokens: deleted when collected, or after 10 minutes |
| Problem reports (`tools/report-relay`) | Only when you press Send in Report a problem | What you write, plus app version, device and browser details, screen size, settings (keys replaced by "set"), and recent app messages with emails, keys and magnet links removed. Posted to the maintainer's private Discord channel. | As long as the maintainer keeps the report |

## Your choices

- Leave viewer sync off, or turn it off at any time.
- Don't connect optional services you don't want.
- To have your synced data or a report deleted, ask through GitHub (see [SECURITY.md](SECURITY.md) for a private channel), giving your report code where you have one.

## Children

Hank isn't directed at children and collects no personal information knowingly from them. Kids profiles are a local setting.

## Changes

This policy may change; the current version is in this file and its history is in the repository.
