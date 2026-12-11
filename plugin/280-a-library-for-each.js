  // ---------------------------------------------------------------------------
  // A library for each viewer. The Stremio account has one library, so dx.bi remembers who added
  // or played each title ("libraryOwners": id → viewer ids) and filters what Stremio's core hands
  // its UI (Library, Continue Watching, title pages, Calendar, notifications, "in library" marks).
  // Titles nobody claimed (everything from before, or added on another device) belong to the
  // first viewer, so a new viewer starts with an empty library. Progress on a title two viewers
  // share is still the account's.
  // ---------------------------------------------------------------------------

