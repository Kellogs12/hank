import SwiftUI

/** About Hank: its version, what it is and isn't, and the full texts (the same words as the plugin's about) */
struct AboutView: View {
    private static let repo = "https://github.com/Kellogs12/hank"

    var body: some View {
        List {
            Section {
                Text("Hank is a way to browse and play in Stremio. It hosts and links to no films, shows or streams: they come from the addons you install, and you're responsible for those.")
                Text("Hank isn't affiliated with Stremio, Netflix, dx.bi or any service it works with.")
                Text(verbatim: "This product uses the TMDB API but is not endorsed or certified by TMDB.") // (TMDB's own wording)
                Text("Free software under the GNU General Public License, version 3 or later, with no warranty. You can share and change it under the same licence.")
                Text("Based on \("dx.bi, Copyright (C) 2026 dx.bi").")
            } header: {
                Text("Version \(Page.version)")
            }
            Section {
                link("Terms of Use", "/blob/main/TERMS.md")
                link("Privacy", "/blob/main/PRIVACY.md")
                link("Licence", "/blob/main/LICENSE")
                link("Parts by Others", "/blob/main/NOTICE.md")
                link("Source Code", "")
            }
        }
        .navigationTitle("About Hank")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func link(_ name: LocalizedStringKey, _ path: String) -> some View {
        Link(name, destination: URL(string: Self.repo + path)!)
    }
}
