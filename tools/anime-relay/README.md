# Anime tracking: AniList, MyAnimeList and the relay

Hank's *Anime tracking* (profile menu on the web and TV, Profile on the phones) moves a viewer's
AniList and MyAnimeList progress on when they watch an episode past 80%. This Cloudflare Worker does
two things:

- **Signing in with nothing to paste.** Hank shows a link (a QR code on the TV): `/a/<id>` for
  AniList, `/m/<id>` for MyAnimeList. It asks before sending the viewer on to the site's sign-in, and
  the site sends them back to `/anilist/callback` or `/mal/callback`. The relay keeps the tokens under
  that id for 10 minutes, until Hank picks them up with `GET /handoff/<id>`; they're deleted then.
  MyAnimeList's sign-in code is swapped for tokens here, so the TV never handles it.
- **MyAnimeList's API**, which doesn't answer web pages: `POST /mal/token` (a refresh token for a new
  token), `GET /mal/api/users/@me`, `GET /mal/api/anime/<id>` and
  `PATCH /mal/api/anime/<id>/my_list_status` (status and episode count only), with the viewer's token
  passed straight on and never kept.

Each address can make 60 calls a minute.

## Set up (once)

1. **AniList:** at anilist.co → *Settings* → *Developer* → *Create New Client*, name it Hank and set
   the redirect URL to `https://hank-anime.keeganlabutte77.workers.dev/anilist/callback`. Put its
   *Client ID* in `ANILIST_CLIENT_ID` in `dxbi.plugin.js` and in `wrangler.toml`.
2. **MyAnimeList:** at myanimelist.net → *Account Settings* → *API* → *Create ID*. App type *other*
   (no client secret), redirect URL `https://hank-anime.keeganlabutte77.workers.dev/mal/callback`.
   Put its *Client ID* in `MAL_CLIENT_ID` in `dxbi.plugin.js`.
3. **The relay**, from this folder. Make the store for sign-ins on their way, and put the id it
   prints in `wrangler.toml` (`[[kv_namespaces]]`):

   ```
   npx wrangler kv namespace create HANDOFF
   ```

   Then:

   ```
   npx wrangler deploy
   npx wrangler secret put MAL_CLIENT_ID
   ```

   (the same client id as step 2). Until all of it is set, the relay answers 503.

Client ids are public (every sign-in link shows them); nothing secret is in the app. An app of type
*web* also has a client secret: set it with `npx wrangler secret put MAL_CLIENT_SECRET`, never in
the code.

## Test

```
node tools/anime-relay/test.mjs
```
