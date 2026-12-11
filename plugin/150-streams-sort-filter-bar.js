  // ---------------------------------------------------------------------------
  // Streams: sort + filter bar above the streams list. Reads what any addon writes
  // (quality, size, seeds, flags, provider, debrid status) — no addon-specific setup.
  // Items are reordered with CSS `order` and hidden with an attribute, never moved,
  // so Stremio can keep adding streams as addons answer.
  // ---------------------------------------------------------------------------

  const FLAG_LANG = {
    GB: "English", US: "English", AU: "English", CA: "English", IE: "English", NZ: "English",
    IT: "Italian", ES: "Spanish", MX: "Spanish (Latino)", AR: "Spanish (Latino)", CO: "Spanish (Latino)", CL: "Spanish (Latino)",
    FR: "French", BE: "French", DE: "German", AT: "German", CH: "German", RU: "Russian", UA: "Ukrainian",
    PT: "Portuguese", BR: "Portuguese (Brazil)", JP: "Japanese", KR: "Korean", CN: "Chinese", TW: "Chinese", HK: "Chinese",
    IN: "Hindi", PL: "Polish", NL: "Dutch", TR: "Turkish", SE: "Swedish", NO: "Norwegian", DK: "Danish", FI: "Finnish",
    CZ: "Czech", SK: "Slovak", HU: "Hungarian", GR: "Greek", RO: "Romanian", BG: "Bulgarian", RS: "Serbian", HR: "Croatian",
    SI: "Slovenian", IL: "Hebrew", SA: "Arabic", AE: "Arabic", EG: "Arabic", TH: "Thai", VN: "Vietnamese", ID: "Indonesian",
    MY: "Malay", PH: "Filipino", IR: "Persian", LT: "Lithuanian", LV: "Latvian", EE: "Estonian",
  };
  const LANG_WORDS = [
    [/\bmulti(?:[ .-]?audio|[ .-]?lang)?\b/i, "Multi audio"],
    [/\bdual[ .-]?audio\b/i, "Dual audio"],
    [/\benglish\b/i, "English"], [/\bitalian[oa]?\b/i, "Italian"], [/\b(?:french|truefrench|vff|vfq)\b/i, "French"],
    [/\b(?:german|deutsch)\b/i, "German"], [/\b(?:spanish|castellano|espa[nñ]ol)\b/i, "Spanish"], [/\blatino\b/i, "Spanish (Latino)"],
    [/\brussian\b/i, "Russian"], [/\bhindi\b/i, "Hindi"], [/\bjapanese\b/i, "Japanese"], [/\bkorean\b/i, "Korean"],
    [/\bportugu[eê]se?\b/i, "Portuguese"], [/\bpolish\b/i, "Polish"], [/\bturkish\b/i, "Turkish"], [/\barabic\b/i, "Arabic"],
  ];
  const QUALITY_LABEL = { 2160: "4K", 1440: "1440p", 1080: "1080p", 720: "720p", 480: "SD", 0: "Unknown" };
  const SOURCE_RANK = { Remux: 4, BluRay: 3, WEB: 2, HDTV: 1, Other: 0, CAM: -10 };
  const SORTS = [
    ["default", "Addon order"],
    ["quality", "Best quality"],
    ["seeds", "Most seeds"],
    ["size-desc", "Largest first"],
    ["size-asc", "Smallest first"],
  ];

  // Reads a stream's name and description, whether they came from the page or from Stremio's core
  function describeStream(name, all) {
    const firstLine = name.split("\n")[0].trim() || "Unknown";
    const bracket = /^\s*\[([^\]]+)\]/.exec(firstLine);
    const provider = firstLine.replace(/^\s*\[[^\]]*\]\s*/, "").trim() || firstLine;
    const instant = (bracket && /\+|⚡|instant|cached/i.test(bracket[1])) || /⚡|\binstant\b|\bcached\b/i.test(firstLine);
    // A debrid service tag without its "cached" mark: playing it starts a download on the account
    const pending = !instant && /\[(?:RD|AD|PM|TB|DL|ED|OC)\b[^\]]*\]/i.test(firstLine);

    let res = 0;
    if (/\b(?:2160p|4k|uhd)\b/i.test(all)) res = 2160;
    else if (/\b1440p\b/i.test(all)) res = 1440;
    else if (/\b(?:1080p|fhd)\b/i.test(all)) res = 1080;
    else if (/\b720p\b/i.test(all)) res = 720;
    else if (/\b(?:576p|480p|360p|sd|dvdrip|xvid)\b/i.test(all)) res = 480;

    const dv = /\b(?:dv|dovi|dolby[ .-]?vision)\b/i.test(all);
    const hdr = dv || /\bhdr(?:10\+?)?\b/i.test(all);

    let size = 0;
    // (Meteor and others write GiB, not GB)
    const sm = /(\d+(?:[.,]\d+)?)\s*(TiB|GiB|MiB|TB|GB|MB)\b/i.exec(all);
    if (sm) size = parseFloat(sm[1].replace(",", ".")) * { TIB: 2 ** 40, GIB: 2 ** 30, MIB: 2 ** 20, TB: 1e12, GB: 1e9, MB: 1e6 }[sm[2].toUpperCase()];

    const seedMatch = /👤\s*(\d+)/u.exec(all) || /🌱\s*(\d+)/u.exec(all) || /\bseed(?:er)?s?\W{0,3}(\d+)/i.exec(all) || /(\d+)\s*seed/i.exec(all);
    const seeds = seedMatch ? parseInt(seedMatch[1], 10) : -1;

    let source = "Other";
    if (/\bremux\b/i.test(all)) source = "Remux";
    else if (/\b(?:blu-?ray|bdrip|brrip|bdremux|bd25|bd50)\b/i.test(all)) source = "BluRay";
    else if (/\bweb[ .-]?(?:dl|rip)?\b/i.test(all)) source = "WEB";
    else if (/\bhdtv\b/i.test(all)) source = "HDTV";
    else if (/\b(?:cam|hdcam|camrip|telesync|hdts|ts|tc)\b/i.test(all)) source = "CAM";

    const langs = new Set();
    for (const m of all.matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)) {
      const code = String.fromCharCode(m[1].codePointAt(0) - 0x1f1e6 + 65, m[2].codePointAt(0) - 0x1f1e6 + 65);
      langs.add(FLAG_LANG[code] || code);
    }
    for (const [re, label] of LANG_WORDS) if (re.test(all)) langs.add(label);
    if (!langs.size) langs.add(NOT_LISTED);

    // Stretched or smoothed copies claim a quality they don't have; 3D needs glasses
    const lesser = /\b(?:ai[ ._-]?upscal\w*|upscal\w*|\d{2,3}fps|hfr|3d|h?sbs)\b/i.test(all);

    const site = (/(?:⚙\uFE0F?|🔎)\s*([^\s\n]+)/u.exec(all) || [])[1] || "";
    const codec = /\b(?:x265|h\.?265|hevc)\b/i.test(all) ? "HEVC" : /\bav1\b/i.test(all) ? "AV1" : /\b(?:x264|h\.?264|avc)\b/i.test(all) ? "H.264" : "";

    return { provider, site, codec, instant, pending, lesser, res, hdr, dv, size, seeds, source, langs: [...langs] };
  }

