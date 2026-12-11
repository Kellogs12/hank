import SwiftUI

/** Tracking: AniList, MyAnimeList, Trakt and Simkl (dx.bi's animeSync and tracking, through phone.tracking) */
struct TrackingView: View {
    @Environment(Stremio.self) private var stremio
    @Environment(\.openURL) private var openURL
    @State private var state: JSON?

    var body: some View {
        List {
            if let s = state {
                Section {
                    ForEach(Array(s.objects("services").enumerated()), id: \.offset) { row($0.element) }
                } footer: {
                    Text("For \(s.string("viewer")), on this phone. What you watch past 80% is marked watched there, and what's watched on Trakt or Simkl shows here when you open a title.")
                }
                if !s.string("last").isEmpty {
                    Section { Text(s.string("last")).foregroundStyle(.green) }
                }
            } else {
                ProgressView()
            }
        }
        .screenBackground()
        .navigationTitle("Tracking")
        // while a sign-in is on its way (it's picked up by the page, back from the browser)
        .task {
            while !Task.isCancelled {
                state = await stremio.tracking("state") as? JSON
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }

    @ViewBuilder
    private func row(_ a: JSON) -> some View {
        let site = a.string("id")
        HStack {
            VStack(alignment: .leading) {
                Text(a.string("name")).font(.headline)
                Text(!a.bool("ready") ? "Not set up in this version of Hank yet" : a.bool("waiting") ? "Waiting for the sign-in…" : a.bool("connected") ? (a.string("account").isEmpty ? "Connected" : "Connected as \(a.string("account"))") : a.bool("signedOut") ? "Signed out: connect again" : "Not connected")
                    .font(.footnote).foregroundStyle(Dx.muted)
                if a.bool("waiting") && !a.string("code").isEmpty {
                    // Trakt and Simkl: a code to type on the page that opened
                    Text("Enter this code there: \(a.string("code"))").font(.subheadline.monospaced().bold()).textSelection(.enabled)
                }
            }
            Spacer()
            if !a.bool("ready") {
                EmptyView()
            } else if a.bool("waiting") {
                Button("Cancel") { Task { state = await stremio.tracking("cancel") as? JSON } }
            } else if a.bool("connected") {
                Button("Disconnect", role: .destructive) { Task { state = await stremio.tracking("disconnect", site) as? JSON } }
            } else {
                Button("Connect") {
                    Task {
                        if let link = await stremio.tracking("connect", site) as? String, let url = URL(string: link) { openURL(url) }
                        state = await stremio.tracking("state") as? JSON
                    }
                }
                .buttonStyle(.borderedProminent)
            }
        }
    }
}
