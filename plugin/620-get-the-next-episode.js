  // ---------------------------------------------------------------------------
  // Get the next episode ready: near the end, ask your addons for the next episode, find the
  // same release (Stremio's binge group, which it will pick itself) and warm it up
  // ---------------------------------------------------------------------------

  // Does this addon answer `resource` requests (stream, meta…) for this type and id?
  function addonServes(manifest, resource, type, id) {
    if (!manifest || !Array.isArray(manifest.resources)) return false;
    for (const r of manifest.resources) {
      const name = typeof r === "string" ? r : r && r.name;
      if (name !== resource) continue;
      const types = (typeof r === "object" && r.types) || manifest.types || [];
      const prefixes = (typeof r === "object" && r.idPrefixes) || manifest.idPrefixes;
      if (!types.includes(type)) continue;
      if (Array.isArray(prefixes) && !prefixes.some((p) => id.startsWith(p))) continue;
      return true;
    }
    return false;
  }

  const addonBase = (addon) => String(addon.transportUrl).replace(/\/manifest\.json(\?.*)?$/, "");

  // Details from your own addons, for ids Cinemeta doesn't know (tmdb:…, kitsu:…)
  const addonMetaCache = new Map();
  async function addonMeta(type, id, includeDefault = true) {
    await metadataSource.refresh();
    const generation = metadataSource.generation;
    const key = `${generation}:${includeDefault}:${type}:${id}`;
    const cached = addonMetaCache.get(key);
    if (!cached || Date.now() - cached.at > (cached.failed ? 10000 : META_TTL)) {
      const entry = { at: Date.now(), failed: false, promise: null };
      entry.promise = (async () => {
        const addons = metadataSource.addons.filter((a) => (includeDefault || !metadataSource.isDefault(a)) && addonServes(a.manifest, "meta", type, id))
          .sort((a, b) => Number(metadataSource.isDefault(a)) - Number(metadataSource.isDefault(b)));
        for (const a of addons) {
          const url = metadataSource.url(a, "meta", type, id);
          if (!url) continue;
          const j = await fetch(url, { signal: AbortSignal.timeout(6000) })
            .then((r) => (r.ok ? r.json() : null)).catch(() => null);
          if (generation !== metadataSource.generation) return null;
          // Providers may canonicalize tt… requests to tmdb:… (or the reverse). Keep the original
          // navigation ID at the call site; a different returned ID alone is not a lookup failure.
          if (j && j.meta && typeof j.meta === "object" && !Array.isArray(j.meta) && (!j.meta.type || j.meta.type === type)) return j.meta;
        }
        entry.failed = true;
        return null;
      })();
      addonMetaCache.set(key, entry);
      if (addonMetaCache.size > 256) addonMetaCache.delete(addonMetaCache.keys().next().value);
    }
    return addonMetaCache.get(key).promise;
  }

