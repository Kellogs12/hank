  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------

  const ACCENTS = {
    red: "#e50914",
    crimson: "#d81f3c",
    blue: "#2f80ff",
    purple: "#8b5cf6",
    green: "#1db954",
    amber: "#f5a524",
    pink: "#ec4899",
    white: "#f4f4f5",
  };

  const DEFAULTS = {
    accent: "red",
    builtInTheme: true,
    billboard: true,
    billboardSource: "mixed",
    billboardInterval: "9",
    previews: true,
    ratings: true,
    reviews: true,
    tmdbKey: "",
    syncServer: "",
    mdblistKey: "",
    wideContinue: true,
    videoRowsOnly: true,
    playerExtras: true,
    seekPreviews: true,
    remainingTime: true,
    playerClock: true,
    crispPosters: true,
    posterAccent: false,
    myList: "all",
    externalPlayer: true,
    skipButtons: true,
    autoSkip: "off",
    pip: true,
    sleepTimer: true,
    stillWatching: true,
    pauseInfo: true,
    topTen: true,
    subtitleStyle: "stremio",
    subtitleFont: "default",
    subtitleCustomFont: "",
    subtitlesStart: "off",
    hdrSubtitles: "same",
    pictureSound: true,
    streamStats: true,
    preloadNext: true,
    liteMode: "auto",
    forYou: true,
    debridCloud: true,
    letterboxdUser: "",
    quickPlay: false,
    quickPlayMemory: "series",
    quickPlayQuality: "best",
    mobileDataQuality: "same",
    fastStart: true,
    quickPlayFallback: "best",
    streamRows: true,
    watchedTitles: "show",
    librarySort: true,
    convertVideo: "auto",
    addonTools: true,
    // a YouTube player per card is too much for a TV stick (it can be switched on)
    trailers: !IN_TV,
    upNext: "10",
    fillerGuide: true,
    skipFiller: false,
    newEpisodes: true,
    airingRow: true,
    rememberPlayback: true,
    playerKeys: true,
    watchStats: true,
    whoIsWatching: true,
    enhance: "off",
    streamTools: true,
    splash: true,
    introSound: true,
    uiSounds: false,
    profileSync: false,
    soundVolume: "subtle",
    focusColour: "white",
    tvTorrents: false,
    animeTitles: true,
    trailerDelay: "0",
    watchParty: true,
    partyFollow: true,
    partyActivity: true,
    partySounds: true,
  };

  const SCHEMA = [
    {
      key: "accent",
      type: "select",
      label: t("Accent colour"),
      description: t("Colour used for the logo, progress bars, seek bar and highlights."),
      defaultValue: DEFAULTS.accent,
      options: [
        { label: t("Cinema Red"), value: "red" },
        { label: t("Crimson"), value: "crimson" },
        { label: t("Electric Blue"), value: "blue" },
        { label: t("Violet"), value: "purple" },
        { label: t("Emerald"), value: "green" },
        { label: t("Amber"), value: "amber" },
        { label: t("Pink"), value: "pink" },
        { label: t("Mono"), value: "white" },
      ],
    },
    { key: "tvTorrents", type: "toggle", label: t("Play torrents on this TV"), description: t("Off: torrents go through debrid (Real-Debrid, TorBox…) or a streaming server on a computer, and you're asked each time otherwise. On: Hank TV downloads torrents itself, connecting to other people sharing them."), defaultValue: DEFAULTS.tvTorrents, tvOnly: true },
    {
      key: "focusColour",
      type: "select",
      label: t("Selection highlight"),
      description: t("The ring around whatever the remote is on."),
      defaultValue: DEFAULTS.focusColour,
      tvOnly: true,
      options: [
        { label: t("White"), value: "white" },
        { label: t("Accent colour"), value: "accent" },
        { label: t("Yellow"), value: "yellow" },
      ],
    },
    { key: "liteMode", type: "select", label: t("Lite mode"), description: t("For slower TV boxes: loads fewer Home rows at once, skips hover cards and sharper posters, and ignores presses that arrive too late. Auto turns on with 2 GB of memory or less, or when the TV runs short of memory."), defaultValue: DEFAULTS.liteMode, tvOnly: true, options: [{ label: t("Auto"), value: "auto" }, { label: t("On"), value: "on" }, { label: t("Off"), value: "off" }] },
    { key: "forYou", type: "toggle", label: t("Because you watched"), description: t("A Home row based on what you watched last, skipped for kids viewers. Popular titles in the same genres, or real recommendations if you add a TMDB key below."), defaultValue: DEFAULTS.forYou },
    { key: "quickPlay", type: "toggle", label: t("Just press Play"), description: t("Play and episode clicks start the best stream straight away, and Hank remembers what you choose. Skips streams that would start a new debrid download."), defaultValue: DEFAULTS.quickPlay },
    { key: "quickPlayMemory", type: "select", label: t("Remember my stream choice"), defaultValue: DEFAULTS.quickPlayMemory, options: [{ label: t("For each series"), value: "series" }, { label: t("Everywhere"), value: "global" }] },
    { key: "quickPlayQuality", type: "select", label: t("Highest quality to pick"), description: t("For this device only: each TV, phone and computer keeps its own."), defaultValue: DEFAULTS.quickPlayQuality, options: [{ label: t("Best available"), value: "best" }, { label: "4K", value: "2160" }, { label: "1080p", value: "1080" }, { label: "720p", value: "720" }] },
    { key: "mobileDataQuality", type: "select", label: t("Highest quality on mobile data"), description: t("Hank never picks a stream above this by itself on mobile data or a phone's hotspot. You can still choose one from the list."), defaultValue: DEFAULTS.mobileDataQuality, phoneOnly: true, options: [{ label: t("Same as on Wi-Fi"), value: "same" }, { label: "1080p", value: "1080" }, { label: "720p", value: "720" }, { label: "480p", value: "480" }] },
    { key: "fastStart", type: "toggle", label: t("Fast start"), description: t("When a stream keeps stopping to load, Hank says so. For a week after, it picks a ready-to-play 1080p or lower first on this device."), defaultValue: DEFAULTS.fastStart },
    { key: "quickPlayFallback", type: "select", label: t("If my usual stream is missing"), defaultValue: DEFAULTS.quickPlayFallback, options: [{ label: t("Play the next best"), value: "best" }, { label: t("Show me the list"), value: "ask" }] },
    { key: "streamRows", type: "toggle", label: t("Clean stream list"), description: t("Shows each stream as a simple row: quality, source, size and whether it's ready to play."), defaultValue: DEFAULTS.streamRows },
    { key: "builtInTheme", type: "toggle", label: t("Hank look built in"), description: t("Use the Hank theme without installing it separately. Steps aside by itself when you apply another theme in Settings → {section} → Themes.", { section: SETTINGS_SECTION }), defaultValue: DEFAULTS.builtInTheme },
    { key: "videoRowsOnly", type: "toggle", label: t("Only movie, series & anime rows on Home"), description: t("Hides rows from addons that list other things, like a debrid account's downloads or YouTube channels. They stay in Discover."), defaultValue: DEFAULTS.videoRowsOnly },
    { key: "billboard", type: "toggle", label: t("Billboard on Home"), description: t("Large rotating feature banner at the top of Home."), defaultValue: DEFAULTS.billboard },
    {
      key: "billboardSource",
      type: "select",
      label: t("Billboard content"),
      defaultValue: DEFAULTS.billboardSource,
      options: [
        { label: t("Popular movies & series"), value: "mixed" },
        { label: t("Popular movies"), value: "movie" },
        { label: t("Popular series"), value: "series" },
        { label: t("Top rated (IMDb)"), value: "rated" },
      ],
    },
    {
      key: "billboardInterval",
      type: "select",
      label: t("Billboard rotation"),
      defaultValue: DEFAULTS.billboardInterval,
      options: [
        { label: t("Every 6 seconds"), value: "6" },
        { label: t("Every 9 seconds"), value: "9" },
        { label: t("Every 14 seconds"), value: "14" },
        { label: t("Don't rotate"), value: "0" },
      ],
    },
    { key: "previews", type: "toggle", label: t("Hover previews"), description: IN_TV ? t("Show a details card when a title stays selected for a moment.") : t("Show a details card when you rest the mouse on a title."), defaultValue: DEFAULTS.previews },
    { key: "ratings", type: "toggle", label: t("Ratings on posters"), description: t("Small IMDb badge on posters, from your addons' data (Cinemeta fills any gaps). Anime from Kitsu or MyAnimeList catalogs gets its Kitsu or AniList score."), defaultValue: DEFAULTS.ratings },
    { key: "animeTitles", type: "toggle", label: t("Titles on anime artwork"), description: t("Anime catalogs' cover art usually has no title on it: Hank writes the name at the bottom of each card in Home and Search rows."), defaultValue: DEFAULTS.animeTitles },
    { key: "wideContinue", type: "toggle", label: t("Wide Continue Watching"), description: t("Show Continue Watching as landscape cards with title art."), defaultValue: DEFAULTS.wideContinue },
    { key: "playerExtras", type: "toggle", label: t("Netflix-style player extras"), description: t("Back/forward 10 seconds buttons, title in the control bar and play/pause feedback."), defaultValue: DEFAULTS.playerExtras },
    {
      key: "enhance",
      type: "select",
      label: t("Picture enhancement (upscaler)"),
      description: t("Real-time GPU upscaling. Anime4K (bloc97's restore + upscale networks) cleans up and sharpens anime; Sharpen suits live action; Auto picks per title. Also on the ✨ button in the player."),
      defaultValue: DEFAULTS.enhance,
      options: [
        { label: t("Off"), value: "off" },
        { label: t("Auto (anime → Anime4K, others → Sharpen)"), value: "auto" },
        { label: t("Sharpen (movies & series)"), value: "sharpen" },
        { label: t("Anime4K — quality"), value: "anime" },
        { label: t("Anime4K — fast"), value: "anime-fast" },
      ],
    },
    { key: "seekPreviews", type: "toggle", label: t("Seek bar previews"), description: t("Netflix-style thumbnails when you point at the progress bar. Built quietly in the background from your stream (pauses while buffering)."), defaultValue: DEFAULTS.seekPreviews },
    { key: "skipButtons", type: "toggle", label: t("Skip intro, recap & credits"), description: t("Netflix-style Skip Intro / Next Episode buttons. Times come from TheIntroDB (movies & series) and AniSkip (anime), both community databases."), defaultValue: DEFAULTS.skipButtons },
    {
      key: "autoSkip",
      type: "select",
      label: t("Skip automatically"),
      defaultValue: DEFAULTS.autoSkip,
      options: [
        { label: t("Never (show the button)"), value: "off" },
        { label: t("Intros and recaps"), value: "intro" },
        { label: t("Intros, recaps and credits"), value: "all" },
      ],
    },
    {
      key: "subtitleStyle",
      type: "select",
      label: t("Subtitle style"),
      description: t("Size and position stay on the subtitle settings in Settings → Player. Original ASS styling, when enabled, and picture-based subtitles keep their own appearance."),
      defaultValue: DEFAULTS.subtitleStyle,
      options: [
        { label: t("Stremio default"), value: "stremio" },
        { label: t("Netflix (white, soft shadow)"), value: "netflix" },
        { label: t("Bold outline"), value: "outline" },
        { label: t("Boxed (dark background)"), value: "boxed" },
        { label: t("Classic yellow"), value: "yellow" },
        { label: t("Soft"), value: "soft" },
      ],
    },
    {
      key: "subtitleFont",
      type: "select",
      label: t("Subtitle font"),
      description: t("For the built-in player, choose a font installed on this computer. Subtitles with original ASS styling enabled, and picture-based subtitles, can keep their own appearance."),
      defaultValue: DEFAULTS.subtitleFont,
      options: [
        { label: t("Stremio default"), value: "default" },
        { label: "Inter", value: "inter" },
        { label: "Arial", value: "arial" },
        { label: "Tahoma", value: "tahoma" },
        { label: "Verdana", value: "verdana" },
        { label: t("Georgia (serif)"), value: "georgia" },
        { label: t("Monospace"), value: "mono" },
        { label: t("Custom installed font"), value: "custom" },
      ],
    },
    {
      key: "subtitleCustomFont",
      type: "input",
      label: t("Custom subtitle font"),
      description: t("Select Custom installed font above, then enter the font family name, such as Tahoma or Noto Naskh Arabic. Leave blank for the default font."),
      defaultValue: DEFAULTS.subtitleCustomFont,
    },
    {
      key: "convertVideo",
      type: "select",
      label: t("Convert videos this PC can't play"),
      description: t("Many releases are HEVC/x265, 10-bit or Dolby Vision, which a lot of PCs (especially Windows 10 without HEVC support) can't decode, so Stremio says \"Video is not supported\". Auto has the streaming server convert those, and retries any video that fails."),
      defaultValue: DEFAULTS.convertVideo,
      options: [
        { label: t("Auto"), value: "auto" },
        { label: t("Always convert"), value: "always" },
        { label: t("Never (the default)"), value: "off" },
      ],
    },
    {
      key: "subtitlesStart",
      type: "select",
      label: t("Subtitles when a video starts"),
      description: t("Off works like Netflix: turn them on from the subtitles menu when you want them. The other choice uses the subtitle language in Stremio's Settings → Player. Picking a language there switches this for you."),
      defaultValue: DEFAULTS.subtitlesStart,
      options: [
        { label: t("Off"), value: "off" },
        { label: t("On, in my subtitle language (Settings → Player)"), value: "stremio" },
      ],
    },
    {
      key: "hdrSubtitles",
      type: "select",
      label: t("Subtitles on HDR videos"),
      description: t("Pure white subtitles can glare over a dark HDR picture."),
      defaultValue: DEFAULTS.hdrSubtitles,
      options: [
        { label: t("Same as other videos"), value: "same" },
        { label: t("Dimmed grey"), value: "dim" },
      ],
    },
    { key: "pictureSound", type: "toggle", label: t("Picture & sound panel"), description: t("A player button for removing black bars and zooming, Dialogue boost and Night mode for quiet speech and loud explosions, click-the-line subtitle sync, and a second subtitle language on top."), defaultValue: DEFAULTS.pictureSound },
    { key: "streamStats", type: "toggle", label: t("Stream stats"), description: t("A player button (or D) showing the video and audio format, buffer, dropped frames and live download speed for every stream, not only torrents."), defaultValue: DEFAULTS.streamStats },
    { key: "preloadNext", type: "toggle", label: t("Get the next episode ready"), description: t("Near the end of an episode, quietly starts loading the next one from the same release so it begins sooner. Only uses cached debrid links or your own streaming server."), defaultValue: DEFAULTS.preloadNext },
    {
      key: "watchedTitles",
      type: "select",
      label: t("Watched titles in Discover, Search & Home"),
      description: t("Uses your watched marks. Continue Watching and Library are never changed."),
      defaultValue: DEFAULTS.watchedTitles,
      options: [
        { label: t("Show"), value: "show" },
        { label: t("Dim"), value: "dim" },
        { label: t("Hide"), value: "hide" },
      ],
    },
    { key: "librarySort", type: "toggle", label: t("Library: sort by year & rating, filter by genre"), description: t("Extra sort buttons and a genre filter on the Library page."), defaultValue: DEFAULTS.librarySort },
    { key: "reviews", type: "toggle", label: t("Reviews on title pages"), description: t("Rotten Tomatoes and Metacritic scores next to the IMDb rating, and a Reviews button with what critics said (from Wikidata and Wikipedia, no account needed)."), defaultValue: DEFAULTS.reviews },
    { key: "tmdbKey", type: "input", label: t("Reviews: TMDB key (optional)"), description: t("Adds audience reviews. Free: sign up at themoviedb.org, then Settings → API, and paste the API key or the read access token. It's only sent to TMDB."), defaultValue: DEFAULTS.tmdbKey },
    { key: "mdblistKey", type: "input", label: t("Reviews: MDBList key (optional)"), description: t("Adds fresher scores, including Rotten Tomatoes audience, Letterboxd and Trakt. Free (1,000 titles a day): sign in at mdblist.com, then Preferences → API key. It's only sent to MDBList."), defaultValue: DEFAULTS.mdblistKey },
    { key: "trailers", type: "toggle", label: t("Trailers in hover cards"), description: t("Rest on a title and its trailer starts playing in the card, muted (tap the speaker for sound)."), defaultValue: DEFAULTS.trailers },
    {
      key: "trailerDelay",
      type: "select",
      label: t("Trailer delay"),
      description: t("How long a hover card waits before its trailer shows. YouTube takes about 4 seconds to start one, so that's the quickest."),
      defaultValue: DEFAULTS.trailerDelay,
      options: [
        { label: t("As soon as it's ready"), value: "0" },
        { label: t("5 seconds"), value: "5" },
        { label: t("8 seconds"), value: "8" },
        { label: t("12 seconds"), value: "12" },
      ],
    },
    {
      key: "upNext",
      type: "select",
      label: t("Up next countdown"),
      description: t("When the credits roll, a card counts down and plays the next episode."),
      defaultValue: DEFAULTS.upNext,
      options: [
        { label: t("5 seconds"), value: "5" },
        { label: t("10 seconds"), value: "10" },
        { label: t("15 seconds"), value: "15" },
        { label: t("20 seconds"), value: "20" },
        { label: t("Off (the standard popup)"), value: "off" },
      ],
    },
    { key: "fillerGuide", type: "toggle", label: t("Anime filler guide"), description: t("Marks filler and mixed episodes in long anime (from animefillerlist.com) and dims filler in the episode list."), defaultValue: DEFAULTS.fillerGuide },
    { key: "skipFiller", type: "toggle", label: t("Skip filler episodes"), description: t("Up next jumps over filler to the next canon episode, picking the same release."), defaultValue: DEFAULTS.skipFiller },
    { key: "newEpisodes", type: "toggle", label: t("New episode badges"), description: t("Marks shows in your library that have an episode you haven't seen since it came out."), defaultValue: DEFAULTS.newEpisodes },
    { key: "debridCloud", type: "toggle", label: t("Your debrid cloud"), description: t("A row on Home with the videos already in your Real-Debrid or TorBox account (added in Debrid accounts). Press one to play it."), defaultValue: DEFAULTS.debridCloud },
    { key: "letterboxdUser", type: "input", label: t("From your Letterboxd"), description: t("A Letterboxd username: a Home row with the films from that profile's public feed. In the desktop and phone apps (Letterboxd doesn't let websites read its feed)."), defaultValue: DEFAULTS.letterboxdUser },
    { key: "airingRow", type: "toggle", label: t("Airing this week"), description: t("A row on Home with upcoming episodes of shows in your library, with countdowns."), defaultValue: DEFAULTS.airingRow },
    { key: "rememberPlayback", type: "toggle", label: t("Remember volume, speed & fit"), description: t("Every stream starts at the volume, speed and Fit / Crop / Stretch you last used."), defaultValue: DEFAULTS.rememberPlayback },
    { key: "playerKeys", type: "toggle", label: t("Extra keyboard shortcuts"), description: t("0–9 jump to 0–90% of the video, and ? shows every shortcut."), defaultValue: DEFAULTS.playerKeys },
    { key: "watchStats", type: "toggle", label: t("Watch stats"), description: t("Counts how long you watch (on this PC only). See them under your profile menu → Your stats."), defaultValue: DEFAULTS.watchStats },
    { key: "whoIsWatching", type: "toggle", label: t("Who's watching?"), description: t("With more than one viewer, choose who's watching at start. Each viewer has their own library, stats, volume, subtitle style and party name."), defaultValue: DEFAULTS.whoIsWatching },
    { key: "sleepTimer", type: "toggle", label: t("Sleep timer"), description: t("Pauses the video after 15, 30, 45 or 60 minutes, or at the end of this episode. On a computer or iPhone it's the moon in the player; on a TV or Android phone, under Speed."), defaultValue: DEFAULTS.sleepTimer },
    { key: "stillWatching", type: "toggle", label: t("Ask \"Are you still watching?\""), description: t("When a new episode or film starts and nobody has touched anything for 90 minutes, it waits for you before playing on."), defaultValue: DEFAULTS.stillWatching },
    { key: "pauseInfo", type: "toggle", label: t("Info when paused"), description: t("Paused for a few seconds, the title, episode, year, runtime, rating, a short synopsis and the cast fade in over the video. Play or any key hides it. Not during a watch party."), defaultValue: DEFAULTS.pauseInfo },
    { key: "pip", type: "toggle", label: t("Picture-in-picture button"), description: t("Keep watching in a small floating window while you use other apps. In the Hank app it also keeps playing while you browse Hank."), defaultValue: DEFAULTS.pip },
    { key: "addonTools", type: "toggle", label: t("Addon order & backup"), description: t("Adds a button to the Addons page to reorder your addons (the order streams and catalogs appear in) and to back them up or restore them."), defaultValue: DEFAULTS.addonTools },
    { key: "externalPlayer", type: "toggle", label: t("Open in mpv / VLC button"), description: t("Adds a button to the player that hands the stream to mpv or VLC (only shown when one is installed). Handy when a file stutters or won't play here: they handle more formats and are lighter on slower PCs."), defaultValue: DEFAULTS.externalPlayer },
    { key: "playerClock", type: "toggle", label: t("Show the time in the player"), description: t("The time now and when this ends, at the top right, while the controls are showing."), defaultValue: DEFAULTS.playerClock },
    { key: "posterAccent", type: "toggle", label: t("Match each title's colours"), description: t("On a title's page and in its player, buttons and the seek bar take a colour from its artwork. Off: your accent colour everywhere."), defaultValue: DEFAULTS.posterAccent },
    { key: "crispPosters", type: "toggle", label: t("Sharper posters"), description: t("Loads bigger posters when your screen can show them. On a TV, only for the title you're on, so browsing stays quick."), defaultValue: DEFAULTS.crispPosters },
    { key: "topTen", type: "toggle", label: t("Top 10 numbers"), description: t("The first row on Home is numbered 1 to 10, as a ranking."), defaultValue: DEFAULTS.topTen },
    {
      key: "myList",
      type: "select",
      label: t("My List on Home"),
      description: t("Your library as a row under Continue Watching."),
      defaultValue: DEFAULTS.myList,
      options: [
        { label: t("One row"), value: "all" },
        { label: t("Films and shows in separate rows"), value: "split" },
        { label: t("Off"), value: "off" },
      ],
    },
    { key: "remainingTime", type: "toggle", label: t("Show time remaining"), description: t("The player clock counts down, like Netflix (click it to switch back)."), defaultValue: DEFAULTS.remainingTime },
    { key: "streamTools", type: "toggle", label: t("Stream sorting & filters"), description: t("Sort streams by quality, seeds or size and filter by quality, language, source, provider, instant and HDR."), defaultValue: DEFAULTS.streamTools },
    { key: "watchParty", type: "toggle", label: t("Watch party"), description: t("Watch in sync with friends: start a party from the people button, send the code, and everyone opens the same title from their own addons and debrid account. Shared play, pause and seeking, waits for anyone buffering, chat and reactions. End-to-end encrypted, no account needed."), defaultValue: DEFAULTS.watchParty },
    { key: "partyFollow", type: "toggle", label: t("Watch party: follow the host"), description: t("Open whatever the host plays (including the next episode), picking the same release from your own addons."), defaultValue: DEFAULTS.partyFollow },
    { key: "partyActivity", type: "toggle", label: t("Watch party: chat & activity in the player"), description: t("Messages, reactions and who paused or skipped, shown briefly over the video."), defaultValue: DEFAULTS.partyActivity },
    { key: "partySounds", type: "toggle", label: t("Watch party: sounds"), description: t("Soft chimes when people join, leave or send a message."), defaultValue: DEFAULTS.partySounds },
    { key: "splash", type: "toggle", label: t("Intro animation"), description: t("Plays once each time the app starts."), defaultValue: DEFAULTS.splash },
    { key: "introSound", type: "toggle", label: t("Intro sound"), description: t("Play the intro's score (a 'ta-dum', a chord and a whoosh)."), defaultValue: DEFAULTS.introSound },
    { key: "profileSync", type: "toggle", label: t("Keep viewers the same on every device"), description: t("Off unless you turn it on. With two or more viewers, your viewers and each one's library, hidden titles and Home follow your Stremio account through Hank's sync server. To know which account is yours, this device sends the server your Stremio login key, and the server asks Stremio's own API whose it is. The key is never saved (the server keeps only your account id and a hash). The parental PIN goes too, as a one-way hash, so every device asks for the same one. The server's code: github.com/Kellogs12/hank/tree/main/tools/profile-sync") + " " + t("That login key is a full sign-in to your Stremio account: whoever runs the sync server could use it, so turn this on only if you trust Hank's server (or run your own)."), defaultValue: DEFAULTS.profileSync },
    { key: "syncServer", type: "input", label: t("Viewer sync: your own server (optional)"), description: t("Leave empty to use Hank's. To run your own, deploy tools/profile-sync to Cloudflare (its README has the steps) and paste its address here, ending in /sync. It must start with https://. Your Stremio login key goes to that server, so only use one you run or trust."), defaultValue: DEFAULTS.syncServer },
    { key: "uiSounds", type: "toggle", label: t("Interface sounds"), description: t("Soft sounds for tabs, opening titles, previews, My List, player controls and keyboard navigation."), defaultValue: DEFAULTS.uiSounds },
    {
      key: "soundVolume",
      type: "select",
      label: t("Sound volume"),
      description: t("For the intro and interface sounds."),
      defaultValue: DEFAULTS.soundVolume,
      options: [
        { label: t("Subtle"), value: "subtle" },
        { label: t("Normal"), value: "normal" },
        { label: t("Loud"), value: "loud" },
      ],
    },
  ];

  // Settings come in groups (the dx.bi app and dx.bi TV show them as sections with a search). Each
  // option carries its group's name, and they're listed group by group.
  const SETTING_GROUPS = [
    [t("Look"), ["liteMode", "accent", "posterAccent", "focusColour", "builtInTheme", "crispPosters", "ratings", "animeTitles", "wideContinue"]],
    [t("Home"), ["topTen", "myList", "forYou", "videoRowsOnly", "billboard", "billboardSource", "billboardInterval", "newEpisodes", "airingRow", "debridCloud", "letterboxdUser", "whoIsWatching"]],
    [t("Hover cards & trailers"), ["previews", "trailers", "trailerDelay"]],
    [t("Browsing & library"), ["watchedTitles", "librarySort", "streamRows", "streamTools", "addonTools", "watchStats", "reviews", "tmdbKey", "mdblistKey", "profileSync", "syncServer"]],
    [t("Player"), ["quickPlay", "quickPlayMemory", "quickPlayQuality", "mobileDataQuality", "fastStart", "quickPlayFallback", "tvTorrents", "playerExtras", "remainingTime", "playerClock", "seekPreviews", "enhance", "pictureSound", "streamStats", "rememberPlayback", "sleepTimer", "stillWatching", "pauseInfo", "playerKeys", "pip", "externalPlayer", "convertVideo"]],
    [t("Subtitles"), ["subtitleStyle", "subtitleFont", "subtitleCustomFont", "subtitlesStart", "hdrSubtitles"]],
    [t("Episodes & skipping"), ["skipButtons", "autoSkip", "upNext", "preloadNext", "fillerGuide", "skipFiller"]],
    [t("Watch party"), ["watchParty", "partyFollow", "partyActivity", "partySounds"]],
    [t("Intro & sounds"), ["splash", "introSound", "uiSounds", "soundVolume"]],
  ];
  {
    const order = SETTING_GROUPS.flatMap(([, keys]) => keys);
    for (const [group, keys] of SETTING_GROUPS) for (const key of keys) {
      const option = SCHEMA.find((o) => o.key === key);
      if (option) option.group = group;
    }
    // anything not given a group yet goes last, under "More"
    for (const option of SCHEMA) option.group = option.group || t("More");
    SCHEMA.sort((a, b) => (order.indexOf(a.key) + 1 || 999) - (order.indexOf(b.key) + 1 || 999));
  }

  const settings = { ...DEFAULTS };
  // Slower TV boxes: 2 GB covers the Mi Box, onn and Chromecast models people report as slow
  const lite = {
    lowMemory: false, // Android said it's short of memory this run (see api.lowMemory)
    get on() {
      if (!IN_TV || settings.liteMode === "off") return false;
      return settings.liteMode === "on" || this.lowMemory || (navigator.deviceMemory || 8) <= 2 || (performance.memory?.jsHeapSizeLimit || Infinity) <= 512e6 || this.smallDevice;
    },
    // Android's own count, for WebViews that don't give navigator.deviceMemory (asked once: it's a call to the app)
    get smallDevice() {
      if (this.small === undefined) {
        try {
          const mem = window.__dxbiTv?.deviceInfo?.().memoryMB;
          this.small = !!mem && (mem.lowRam === true || (mem.total > 0 && mem.total <= 2300)); // a "2 GB" box reports about 1.9 GB
        } catch (_) { this.small = false; }
      }
      return this.small;
    },
  };

  function normalise(raw) {
    const out = { ...DEFAULTS };
    if (!raw || typeof raw !== "object") return out;
    for (const key of Object.keys(DEFAULTS)) {
      if (raw[key] === undefined || raw[key] === null || raw[key] === "") continue;
      if (typeof DEFAULTS[key] === "boolean") out[key] = raw[key] === true || raw[key] === "true";
      else out[key] = String(raw[key]);
    }
    // (1 and 3 seconds are gone: YouTube can't show a trailer that soon, so they meant "as soon as it's ready")
    if (out.trailerDelay === "1" || out.trailerDelay === "3") out.trailerDelay = "0";
    return out;
  }

  async function loadSettings() {
    // Cached copy first so the UI is right on the very first frame
    try { Object.assign(settings, normalise(JSON.parse(localStorage.getItem("dxbi.settings") || "null"))); } catch (_) { /* ignore */ }
    applyAccent();
    applySubtitleStyle();
    if (!API) return;

    // Drop a schema left over from an older version (kept in memory until the app restarts)
    try {
      await window.StremioEnhancedAPI?.clearRegisteredSettings?.(PLUGIN_KEY);
    } catch (_) { /* nothing registered yet */ }
    // dx.bi TV's own options stay out of the app's and Stremio Enhanced's settings
    // …and viewer sync only once there is a sync server to send to
    Promise.resolve(API.registerSettings(SCHEMA.filter((o) => (IN_TV || !o.tvOnly) && (!o.phoneOnly || window.__dxbiTv?.phone) && (o.key !== "profileSync" || SYNC_ENDPOINT)))).catch((err) => log("settings not registered", err));
    const values = await Promise.all(
      Object.keys(DEFAULTS).map((key) => API.getSetting(key).then((v) => [key, v]).catch(() => [key, null]))
    );
    Object.assign(settings, normalise(Object.fromEntries(values)));
    // This came on by default for a few days, and the settings window saves every option it shows,
    // so a saved "on" doesn't mean someone chose it. Once, it goes back to off.
    try {
      if (!localStorage.getItem("dxbi.posterAccentReset")) {
        localStorage.setItem("dxbi.posterAccentReset", "1");
        if (settings.posterAccent) {
          settings.posterAccent = false;
          API.saveSetting("posterAccent", false).catch(() => {});
        }
      }
    } catch (_) { /* storage blocked: stays as saved */ }
    // Syncing viewers was on by default until 2.38.6. It sends the Stremio login key to dx.bi's server,
    // so it's now only on when someone turns it on (and the settings window saved "on" for everyone).
    try {
      if (!localStorage.getItem("dxbi.profileSyncOptIn")) {
        localStorage.setItem("dxbi.profileSyncOptIn", "1");
        if (settings.profileSync) {
          settings.profileSync = false;
          API.saveSetting("profileSync", false).catch(() => {});
        }
      }
    } catch (_) { /* storage blocked: stays as saved */ }
    persistSettings();
    builtInTheme.ensure();
    // the saved values can differ from the cached copy applied at start (a TV has no cached copy)
    applyAccent();
    applySubtitleStyle();
    API.onSettingsSaved(settingsSaved);
  }

  function settingsSaved(all) {
    const subtitlesBefore = settings.subtitlesStart;
    const syncBefore = settings.profileSync;
    Object.assign(settings, normalise(all));
    if (settings.profileSync && !syncBefore) confirmProfileSync();
    persistSettings();
    builtInTheme.ensure();
    subtitlesStart.apply(settings.subtitlesStart !== subtitlesBefore).catch(() => { /* core busy */ });
    applyAccent();
    applySubtitleStyle();
    hero.reset();
    scheduleSync();
  }

  // Turning on viewer sync: say what leaves the device before anything does (where there's a dialog to ask in)
  async function confirmProfileSync() {
    const alert = window.StremioEnhancedAPI?.showAlert;
    if (typeof alert !== "function") return;
    const held = settings.profileSync;
    settings.profileSync = false;
    let choice = 1;
    try {
      choice = await alert("question", t("Keep viewers the same on every device?"),
        t("Hank's sync server keeps your viewers, their libraries, hidden titles and Home layout under your Stremio account.") + "\n\n" +
        t("To know which account is yours, this device sends the server your Stremio login key, and the server asks Stremio's own API whose it is.") + " " +
        t("That login key is a full sign-in to your Stremio account: whoever runs the sync server could use it, so turn this on only if you trust Hank's server (or run your own).") + " " +
        t("The key is never saved: the server keeps only your account id, a hash of the key and the viewer data. Your addons, links and debrid keys are never sent.") + "\n\n" +
        t("Turn it on on each device you want to share viewers. You can turn it off any time."),
        [t("Turn on"), t("Cancel")]);
    } catch (_) { choice = 1; }
    if (choice === 0) {
      settings.profileSync = held;
      // (from dx.bi's own Settings page in Stremio Enhanced, nothing else saves the choice)
      if (API && held) API.saveSetting("profileSync", true).catch(() => {});
    } else {
      API.saveSetting("profileSync", false).catch(() => {});
    }
    persistSettings();
    if (settings.profileSync) scheduleSync();
  }

  function persistSettings() {
    try { localStorage.setItem("dxbi.settings", JSON.stringify(settings)); } catch (_) { /* ignore */ }
  }

  function applyAccent() {
    const colour = ACCENTS[settings.accent] || ACCENTS.red;
    document.documentElement.style.setProperty("--dx-accent", colour);
    document.documentElement.style.setProperty("--dx-focus", { accent: colour, yellow: "#ffd60a" }[settings.focusColour] || "#fff");
    // Lite mode's look (theme "LITE MODE"): set with the settings, never during interaction
    const root = document.documentElement;
    if (root.hasAttribute("data-dx-lite") !== lite.on) root.toggleAttribute("data-dx-lite", lite.on);
  }

