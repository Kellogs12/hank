import Foundation

/**
 * Real-Debrid and TorBox send no CORS headers, so Stremio's page can't read their answers: the app
 * makes those calls for it (the plugin's debridFetch), as DebridFetch.kt does on Android. Only to
 * those two APIs, over https, with the page's Authorization and Content-Type headers, so it's no
 * open door to anywhere else. Letterboxd's profile feeds have no CORS headers either (From your
 * Letterboxd): those are fetched too, GET only, with no headers at all.
 */
enum DebridFetch {
    static let hosts: Set<String> = ["api.real-debrid.com", "api.torbox.app"]
    static let maxAnswer = 4 * 1024 * 1024

    static func allowed(_ url: URL, method: String = "GET") -> Bool {
        guard url.scheme == "https", url.port == nil || url.port == 443, url.user == nil, url.password == nil else { return false }
        if hosts.contains(url.host?.lowercased() ?? "") { return method == "GET" || method == "POST" }
        return method == "GET" && letterboxdFeed(url)
    }

    /** https://letterboxd.com/<username>/rss/ and nothing else on that site (usernames: letters, digits, _) */
    static func letterboxdFeed(_ url: URL) -> Bool {
        guard url.scheme == "https", url.host?.lowercased() == "letterboxd.com", url.port == nil || url.port == 443, url.user == nil, url.password == nil,
              let parts = URLComponents(url: url, resolvingAgainstBaseURL: false), parts.percentEncodedQuery == nil, parts.percentEncodedFragment == nil
        else { return false }
        return parts.percentEncodedPath.range(of: "^/[A-Za-z0-9_]+/rss/$", options: .regularExpression) != nil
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
        guard let o = Json.decode(json) as? JSON, let url = URL(string: o.string("url")) else { return (0, "") }
        let method = (o.text("method") ?? "GET").uppercased()
        guard allowed(url, method: method) else { return (0, "") }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = method
        // (the page's headers only go to the debrid APIs: a Letterboxd feed is asked for bare)
        let headers: JSON = letterboxdFeed(url) ? [:] : (o.object("headers") ?? [:])
        if let auth = headers.text("Authorization") { request.setValue(auth, forHTTPHeaderField: "Authorization") }
        if method == "POST" {
            if let type = headers.text("Content-Type") { request.setValue(type, forHTTPHeaderField: "Content-Type") }
            request.httpBody = Data(o.string("body").utf8)
        }
        guard let (data, response) = try? await session.data(for: request), let http = response as? HTTPURLResponse else { return (0, "") }
        return (http.statusCode, data.count > maxAnswer ? "" : String(decoding: data, as: UTF8.self))
    }
}
