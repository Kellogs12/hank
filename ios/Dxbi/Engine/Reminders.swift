import Foundation
import UserNotifications

/**
 * Remind me with Hank closed: the plugin's phone.reminders.upcoming, handed to iOS as local
 * notifications at each episode's air time (iOS keeps them through restarts; at most 64 an app).
 */
enum Reminders {
    static let prefix = "hank-remind-"

    /** iOS asks once, on the first Remind Me */
    static func ask() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
    }

    /** [list]: [{ id, t, title, body }], replacing whatever Hank set before */
    static func schedule(_ list: [JSON]) async {
        let center = UNUserNotificationCenter.current()
        let mine = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefix) }
        center.removePendingNotificationRequests(withIdentifiers: mine)
        let now = Date().timeIntervalSince1970 * 1000
        for o in list.prefix(50) {
            let t = o.double("t")
            guard t > now else { continue }
            let content = UNMutableNotificationContent()
            content.title = o.string("title")
            content.body = o.string("body")
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (t - now) / 1000), repeats: false)
            try? await center.add(UNNotificationRequest(identifier: "\(prefix)\(o.string("id"))-\(Int(t))", content: content, trigger: trigger))
        }
    }
}
