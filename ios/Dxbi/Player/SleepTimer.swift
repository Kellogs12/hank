import Foundation

/**
 * The sleep timer and "Are you still watching?", the same as the web player's: each press of the moon
 * goes Off → 15 → 30 → 45 → 60 min → the end of this one → Off. It outlives one episode (each gets its
 * own player), and closing the player ends it.
 */
@MainActor
@Observable
final class SleepTimer {
    static let shared = SleepTimer()
    static let steps = [0, 15, 30, 45, 60, -1]   // -1: the end of this episode or film
    static let stillAfter: TimeInterval = 90 * 60

    private(set) var mode = 0
    private(set) var until = Date.distantFuture
    @ObservationIgnored private var setOn: UUID?
    @ObservationIgnored var lastInput = Date()
    @ObservationIgnored private var carriedAt: Date?

    func cycle(on playback: UUID) {
        mode = Self.steps[((Self.steps.firstIndex(of: mode) ?? 0) + 1) % Self.steps.count]
        until = mode > 0 ? Date().addingTimeInterval(Double(mode) * 60) : .distantFuture
        setOn = playback
    }

    func cancel() {
        mode = 0
        until = .distantFuture
    }

    /** Closing for the next episode: it carries on, if that episode opens soon */
    func carry() { carriedAt = Date() }

    /**
     * A player opened: a timer carried from a next episode that never came (no stream found, left while
     * loading) ends. Opened by hand (not the next episode carrying on) counts as someone being there.
     */
    func opened() {
        let carried = carriedAt.map { Date().timeIntervalSince($0) <= 60 } ?? false
        if carriedAt != nil && !carried { cancel() }
        if !carried { lastInput = Date() }
        carriedAt = nil
    }

    /** What the moon shows: minutes left, "End", or nothing */
    func label(_ now: Date) -> String? {
        mode == -1 ? String(localized: "End") : mode > 0 ? "\(max(1, Int((until.timeIntervalSince(now) / 60).rounded(.up))))m" : nil
    }

    /** Due on this player: the time ran out, or it was set to the end of an earlier episode */
    func due(on playback: UUID, now: Date) -> Bool {
        mode == -1 ? setOn != playback : mode > 0 && now >= until
    }
}
