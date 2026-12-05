import Foundation

/**
 * Real-Debrid and TorBox send no CORS headers, so Stremio's page can't read their answers: the app
 * makes those calls for it (the plugin's debridFetch), as DebridFetch.kt does on Android. Only to
 * those two APIs, over https, with the page's Authorization and Content-Type headers, so it's no
 * open door to anywhere else.
 */
enum DebridFetch {
    static let hosts: Set<String> = ["api.real-debrid.com", "api.torbox.app"]
    static let maxAnswer = 4 * 1024 * 1024

    static func allowed(_ url: URL) -> Bool {
        url.scheme == "https" && hosts.contains(url.host?.lowercased() ?? "") && (url.port == nil || url.port == 443) && url.user == nil
    }

    /** (a redirect is answered as it is, never followed: it could lead anywhere) */
    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 15
        config.httpCookieStorage = nil
        config.urlCache = nil
        return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
    }()

    /** [json]: { url, method, headers, body }. Answers (status, body); status 0 when it didn't answer */
    static func run(_ json: String) async -> (Int, String) {
        guard let o = Json.decode(json) as? JSON, let url = URL(string: o.string("url")), allowed(url) else { return (0, "") }
        let method = (o.text("method") ?? "GET").uppercased()
        guard method == "GET" || method == "POST" else { return (0, "") }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = method
        let headers = o.object("headers") ?? [:]
        if let auth = headers.text("Authorization") { request.setValue(auth, forHTTPHeaderField: "Authorization") }
        if method == "POST" {
            if let type = headers.text("Content-Type") { request.setValue(type, forHTTPHeaderField: "Content-Type") }
            request.httpBody = Data(o.string("body").utf8)
        }
        guard let (data, response) = try? await session.data(for: request), let http = response as? HTTPURLResponse else { return (0, "") }
        return (http.statusCode, data.count > maxAnswer ? "" : String(decoding: data, as: UTF8.self))
    }
}
