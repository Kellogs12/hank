import SwiftUI

/** Anime tracking: AniList and MyAnimeList move on when an episode is watched past 80% (dx.bi's animeSync) */
struct AnimeTrackingView: View {
    @Environment(Stremio.self) private var stremio
    @Environment(\.openURL) private var openURL
    @State private var state: JSON?

    var body: some View {
        List {
            if let s = state {
                Section {
                    row("anilist", "AniList", s)
                    row("mal", "MyAnimeList", s)
                } footer: {
                    Text("For \(s.string("viewer")), on this phone. Series from IMDb-based catalogs update for season 1 only, for now.")
                }
                if !s.string("last").isEmpty {
                    Section { Text(s.string("last")).foregroundStyle(.green) }
                }
            } else {
                ProgressView()
            }
        }
        .screenBackground()
        .navigationTitle("Anime Tracking")
        // while a sign-in is on its way (it's picked up by the page, back from the browser)
        .task {
            while !Task.isCancelled {
                state = await stremio.anime("state") as? JSON
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }

    @ViewBuilder
    private func row(_ site: String, _ name: String, _ s: JSON) -> some View {
        let a = s.object(site) ?? [:]
        HStack {
            VStack(alignment: .leading) {
                Text(name).font(.headline)
                Text(a.bool("waiting") ? "Waiting for the sign-in…" : a.bool("connected") ? "Connected\(a.string("name").isEmpty ? "" : " as \(a.string("name"))")" : a.bool("signedOut") ? "Signed out: connect again" : "Not connected")
                    .font(.footnote).foregroundStyle(Dx.muted)
            }
            Spacer()
            if a.bool("waiting") {
                Button("Cancel") { Task { state = await stremio.anime("cancel") as? JSON } }
            } else if a.bool("connected") {
                Button("Disconnect", role: .destructive) { Task { state = await stremio.anime("disconnect", site) as? JSON } }
            } else {
                Button("Connect") {
                    Task {
                        if let link = await stremio.anime("connect", site) as? String, let url = URL(string: link) { openURL(url) }
                        state = await stremio.anime("state") as? JSON
                    }
                }
                .buttonStyle(.borderedProminent)
            }
        }
    }
}
