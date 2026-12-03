# Anime tracking: AniList, MyAnimeList and the relay

Hank's *Anime tracking* (profile menu) moves a viewer's AniList and MyAnimeList progress on when they
watch an episode past 80%. AniList is called straight from the app. MyAnimeList's API doesn't answer
web pages, so its calls go through this Cloudflare Worker, which passes on three calls and keeps
nothing:

- `GET /mal/callback`: where MyAnimeList's sign-in lands; shows the code to paste into Hank.
- `POST /mal/token`: a sign-in code (or refresh token) for a token. The Worker adds Hank's client id.
- `GET /mal/api/users/@me`, `GET /mal/api/anime/<id>` and `PATCH /mal/api/anime/<id>/my_list_status`
  (status and episode count only), with the viewer's token passed straight on.

Each address can make 60 calls a minute.

## Set up (once)

1. **AniList:** at anilist.co → *Settings* → *Developer* → *Create New Client*, name it Hank and set
   the redirect URL to `https://anilist.co/api/v2/oauth/pin` (AniList then shows the token for the
   viewer to copy). Put its *Client ID* in `ANILIST_CLIENT_ID` in `dxbi.plugin.js`.
2. **MyAnimeList:** at myanimelist.net → *Account Settings* → *API* → *Create ID*. App type *other*
   (no client secret), redirect URL `https://hank-anime.keeganlabutte77.workers.dev/mal/callback`.
   Put its *Client ID* in `MAL_CLIENT_ID` in `dxbi.plugin.js`.
3. **The relay**, from this folder:

   ```
   npx wrangler deploy
   npx wrangler secret put MAL_CLIENT_ID
   ```

   (the same client id as step 2). Until it's set, the relay answers 503.

Client ids are public (every sign-in link shows them); nothing secret is in the app. An app of type
*web* also has a client secret: set it with `npx wrangler secret put MAL_CLIENT_SECRET`, never in
the code.

## Test

```
node tools/anime-relay/test.mjs
```
