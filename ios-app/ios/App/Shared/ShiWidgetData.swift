import Foundation
import Security
import UIKit

/// What the app and its home-screen widgets (ShiWidgets) share, in both: today's word and the streak, as pictures the app
/// drew with its own fonts (../../widget-art.js, through native.js and WidgetPlugin.swift), kept by day.
///
/// Kept in the keychain, in an access group both carry (keychain-access-groups in App.entitlements and
/// ShiWidgets.entitlements, its name in each Info.plist as ShiKeychainGroup). The usual way, an App Group, has to be made
/// by hand on Apple's website (the App Store Connect API can't), while a keychain group under the team's own prefix needs
/// nothing there: every profile allows TEAMID.*. Items stay on this device (ThisDeviceOnly: not in backups or iCloud)
/// and can be read after the first unlock, so a widget drawn while the phone is locked still finds them.
///
/// Items (account names): "days" JSON { day: { h, p, e, lv, rev } }; "word-<day>" that day's word as a picture;
/// "seen" JSON { day, h, p, e, lv }: the word last uncovered on the widget itself; "streak-s-<day>" and "streak-w-<day>"
/// the streak pictures, square and medium. A day is named as the page names it (index.html, dayKey): year-month-day,
/// months counted from 0, no leading zeros.
enum ShiShared {
    static let wordKind = "ShiWord", streakKind = "ShiStreak"
    static let service = "app.shikanji.widgets"

    static var group: String? {
        guard let g = Bundle.main.object(forInfoDictionaryKey: "ShiKeychainGroup") as? String, !g.isEmpty, !g.hasPrefix("$(") else { return nil }
        return g
    }

    private static func query(_ key: String?) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        if let key { q[kSecAttrAccount as String] = key }
        if let g = group { q[kSecAttrAccessGroup as String] = g }
        return q
    }

    /// stores data under key; the keychain's status (errSecSuccess, 0, when it worked)
    @discardableResult
    static func put(_ key: String, _ data: Data) -> OSStatus {
        let q = query(key)
        let s = SecItemUpdate(q as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if s != errSecItemNotFound { return s }
        var add = q
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(add as CFDictionary, nil)
    }

    static func get(_ key: String) -> Data? {
        var q = query(key)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        return SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? out as? Data : nil
    }

    static func has(_ key: String) -> Bool {
        var q = query(key)
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        return SecItemCopyMatching(q as CFDictionary, nil) == errSecSuccess
    }

    static func remove(_ key: String) { SecItemDelete(query(key) as CFDictionary) }

    /// every key kept
    static func keys() -> [String] {
        var q = query(nil)
        q[kSecReturnAttributes as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitAll
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let list = out as? [[String: Any]] else { return [] }
        return list.compactMap { $0[kSecAttrAccount as String] as? String }
    }

    static func json(_ key: String) -> [String: Any]? {
        get(key).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
    }

    @discardableResult
    static func putJSON(_ key: String, _ value: [String: Any]) -> OSStatus {
        guard let d = try? JSONSerialization.data(withJSONObject: value) else { return errSecParam }
        return put(key, d)
    }

    static func dayKey(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return "\(c.year ?? 0)-\((c.month ?? 1) - 1)-\(c.day ?? 0)"
    }

    /// now, then each of the next `days` midnights: the moments a widget's picture may change
    static func midnights(from now: Date, days: Int = 7) -> [Date] {
        let cal = Calendar.current, today = cal.startOfDay(for: now)
        return [now] + (1...days).compactMap { cal.date(byAdding: .day, value: $0, to: today) }
    }

    // ---------- Word of the day

    /// the word the app handed over for a day: { h, p, e, lv, rev (uncovered in the app) }, or nil
    static func word(_ day: String) -> [String: Any]? { json("days")?[day] as? [String: Any] }

    /// the word last uncovered on the widget: { day, h, p, e, lv }, or nil
    static func seen() -> [String: Any]? { json("seen") }

    /// uncovered: in the app, or on the widget
    static func uncovered(_ day: String, _ w: [String: Any]) -> Bool {
        if w["rev"] as? Bool == true { return true }
        guard let s = seen() else { return false }
        return s["day"] as? String == day && s["h"] as? String == w["h"] as? String
    }

    static func markSeen(_ day: String) {
        guard var w = word(day) else { return }
        w["day"] = day
        w.removeValue(forKey: "rev")
        putJSON("seen", w)
    }

    static func wordPicture(_ day: String) -> UIImage? { get("word-" + day).flatMap { UIImage(data: $0) } }

    // ---------- the streak

    static func streakPicture(_ day: String, wide: Bool) -> UIImage? {
        get("streak-\(wide ? "w" : "s")-" + day).flatMap { UIImage(data: $0) }
    }

    /// where the widgets' own pictures are (the gold, the empty streak): the widget extension itself, also when the app
    /// draws a widget (the self-test), as it is inside the app at PlugIns/ShiWidgets.appex
    static var art: Bundle {
        if Bundle.main.bundleURL.pathExtension == "appex" { return .main }
        return Bundle.main.builtInPlugInsURL.flatMap { Bundle(url: $0.appendingPathComponent("ShiWidgets.appex")) } ?? .main
    }
}
