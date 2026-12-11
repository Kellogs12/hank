import SwiftUI

/** Debrid accounts (dx.bi's own, through phone.debrid): keys stay on this phone and only go to their own service */
struct DebridView: View {
    @Environment(Stremio.self) private var stremio
    @Environment(\.openURL) private var openURL
    @State private var services: [JSON]?
    @State private var checking: String?
    @State private var typed: [String: String] = [:]

    var body: some View {
        List {
            if let list = services {
                Section {
                    ForEach(Array(list.enumerated()), id: \.offset) { row($0.element) }
                } footer: {
                    Text("Optional. Keys stay on this phone: they aren't synced, and each goes only to its own service. Your addons keep their own debrid settings.")
                }
            } else {
                ProgressView()
            }
        }
        .screenBackground()
        .navigationTitle("Debrid Accounts")
        .task {
            services = await stremio.debrid("state") as? [JSON]
            if let fresh = await stremio.debrid("refresh") as? [JSON] { services = fresh }
        }
    }

    private func act(_ id: String, _ op: String, _ args: Any...) {
        Task {
            checking = id
            if let list = await stremio.debrid(op, [id] + args) as? [JSON] { services = list }
            checking = nil
            typed[id] = nil
        }
    }

    @ViewBuilder
    private func row(_ a: JSON) -> some View {
        let id = a.string("id")
        let busy = checking == id
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading) {
                    Text(a.string("name")).font(.headline)
                    Text(busy ? String(localized: "Checking with \(a.string("name"))…") : a.string("status")).font(.footnote).foregroundStyle(Dx.muted)
                }
                Spacer()
                if a.bool("usable") && a.bool("added") && !busy {
                    Button("Remove", role: .destructive) { act(id, "remove") }
                }
            }
            if a.bool("usable") && !a.bool("added") && !busy {
                HStack {
                    SecureField("API key", text: Binding(get: { typed[id] ?? "" }, set: { typed[id] = $0.trimmingCharacters(in: .whitespacesAndNewlines) }))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .onSubmit { if !(typed[id] ?? "").isEmpty { act(id, "add", typed[id] ?? "") } }
                    Button("Add") { act(id, "add", typed[id] ?? "") }
                        .buttonStyle(.borderedProminent)
                        .disabled((typed[id] ?? "").isEmpty)
                }
                if let page = URL(string: a.string("page")), page.scheme == "https" {
                    Button("Get your key") { openURL(page) }.font(.footnote)
                }
            }
            if !a.string("note").isEmpty { Text(a.string("note")).font(.footnote).foregroundStyle(Dx.accent) }
        }
        .buttonStyle(.borderless)
    }
}
