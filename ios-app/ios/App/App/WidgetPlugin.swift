import Capacitor
import SwiftUI
import WidgetKit

/// A tap on a home-screen widget opens the app at shikanji-widget://word or ://streak (ShiWidgetViews.swift). App.swift
/// hears it, keeps it here and posts `note`; WidgetPlugin passes it on to the page, also when that tap started the app.
enum WidgetTaps {
    static var pending: String?
    static let note = Notification.Name("ShiWidgetTap")
    static let scheme = "shikanji-widget"

    static func heard(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == scheme else { return false }
        pending = url.host == "streak" ? "streak" : "word"
        NotificationCenter.default.post(name: note, object: nil)
        return true
    }
}

/// The page's side of the home-screen widgets on iPhone (the same calls as Android's WidgetPlugin.java; JavaScript side:
/// ios-app/native.js). The pictures go into the keychain group the widgets share (ShiWidgetData.swift).
/// - set: { days: [{ day, h, p, e, lv, rev, png }] } today's word and the days ahead, each with its picture (base64). They
///   replace every word kept so far; none at all puts the widget back to plain gold. Gives { widgets }: how many Word of
///   the day widgets are on the home screen.
/// - seen: the word last uncovered on the widget itself: { day, h, p, e, lv }, or nothing.
/// - setStreak: { days: [{ day, small, wide }] } a week of streak pictures (base64), square and medium. Gives { widgets }.
/// - event "open": { what: "word" | "streak" } when a widget was tapped.
class WidgetPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "WidgetPlugin"
    let jsName = "Widget"
    #if DEBUG
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStreak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "render", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reveal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnPromise)
    ]
    #else
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStreak", returnType: CAPPluginReturnPromise)
    ]
    #endif

    override func load() {
        NotificationCenter.default.addObserver(forName: WidgetTaps.note, object: nil, queue: .main) { [weak self] _ in self?.tapped() }
        DispatchQueue.main.async { self.tapped() }
    }

    private func tapped() {
        guard let what = WidgetTaps.pending else { return }
        WidgetTaps.pending = nil   // once: the same tap must not open it again
        notifyListeners("open", data: ["what": what], retainUntilConsumed: true)   // kept until the page listens
    }

    private static func isDay(_ s: String) -> Bool { s.range(of: #"^\d{4}-\d{1,2}-\d{1,2}$"#, options: .regularExpression) != nil }

    /// how many widgets of a kind are on the home screen
    private func count(_ kind: String, _ done: @escaping (Int) -> Void) {
        WidgetCenter.shared.getCurrentConfigurations { r in
            let n = (try? r.get())?.filter { $0.kind == kind }.count ?? 0
            DispatchQueue.main.async { done(n) }
        }
    }

    /// stores each day's picture under prefix + day, then removes every other key with that prefix (days gone by)
    private func keep(_ pics: [(String, String)], prefix: String) -> String? {
        var kept = Set<String>()
        for (key, b64) in pics {
            guard let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters) else { return "a picture is not base64" }
            let s = ShiShared.put(key, data)
            if s != errSecSuccess { return "the keychain said \(s)" }
            kept.insert(key)
        }
        for k in ShiShared.keys() where prefix.split(separator: "|").contains(where: { k.hasPrefix($0) }) && !kept.contains(k) { ShiShared.remove(k) }
        return nil
    }

    @objc func set(_ call: CAPPluginCall) {
        let days = call.getArray("days", JSObject.self) ?? []
        var words: [String: Any] = [:], pics: [(String, String)] = []
        for d in days {
            guard let day = d["day"] as? String, WidgetPlugin.isDay(day), let png = d["png"] as? String else { call.reject("not a day, or no picture"); return }
            pics.append(("word-" + day, png))
            words[day] = ["h": d["h"] as? String ?? "", "p": d["p"] as? String ?? "", "e": d["e"] as? String ?? "",
                          "lv": (d["lv"] as? NSNumber)?.intValue ?? 0, "rev": d["rev"] as? Bool ?? false]
        }
        if let why = keep(pics, prefix: "word-") { call.reject("the widget's pictures were not saved: " + why); return }
        let s = ShiShared.putJSON("days", words)
        if s != errSecSuccess { call.reject("the widget's words were not saved: the keychain said \(s)"); return }
        WidgetCenter.shared.reloadTimelines(ofKind: ShiShared.wordKind)
        count(ShiShared.wordKind) { call.resolve(["widgets": $0]) }
    }

    @objc func seen(_ call: CAPPluginCall) {
        var r: [String: Any] = [:]
        if let s = ShiShared.seen() {
            for k in ["day", "h", "p", "e"] { r[k] = s[k] as? String ?? "" }
            r["lv"] = (s["lv"] as? NSNumber)?.intValue ?? 0
        }
        call.resolve(r)
    }

    @objc func setStreak(_ call: CAPPluginCall) {
        let days = call.getArray("days", JSObject.self) ?? []
        var pics: [(String, String)] = []
        for d in days {
            guard let day = d["day"] as? String, WidgetPlugin.isDay(day), let small = d["small"] as? String, let wide = d["wide"] as? String else {
                call.reject("not a day, or a picture missing"); return
            }
            pics.append(("streak-s-" + day, small))
            pics.append(("streak-w-" + day, wide))
        }
        if let why = keep(pics, prefix: "streak-s-|streak-w-") { call.reject("the streak widgets' pictures were not saved: " + why); return }
        WidgetCenter.shared.reloadTimelines(ofKind: ShiShared.streakKind)
        count(ShiShared.streakKind) { call.resolve(["widgets": $0]) }
    }

    #if DEBUG
    /// Self-test only (Debug builds): draws a widget as the home screen would at a moment, from what is kept, with the
    /// widgets' own views. { which: "word" | "streakSmall" | "streakMedium", at: ms } gives { png (base64, 3x), day, have,
    /// open, own }
    @objc func render(_ call: CAPPluginCall) {
        let which = call.getString("which") ?? "word"
        let at = Date(timeIntervalSince1970: (call.getDouble("at") ?? Date().timeIntervalSince1970 * 1000) / 1000)
        DispatchQueue.main.async {
            guard #available(iOS 17.0, *) else { call.reject("needs iOS 17"); return }
            let size = which == "streakMedium" ? CGSize(width: 338, height: 158) : CGSize(width: 158, height: 158)
            let word = WordEntry.at(at), wide = which == "streakMedium"
            let view: AnyView = which == "word" ? AnyView(WordView(entry: word)) : AnyView(StreakView(entry: .at(at), wide: wide))
            let r = ImageRenderer(content: view.frame(width: size.width, height: size.height)
                .background(which == "word" ? shiGold : shiCard).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous)))
            r.scale = 3
            guard let png = r.uiImage?.pngData() else { call.reject("nothing drawn"); return }
            // have: a word was handed over for that day; open: it is uncovered; own: the app's streak picture for that day
            call.resolve(["png": png.base64EncodedString(), "day": word.day, "have": word.have, "open": word.open,
                          "own": ShiShared.streakPicture(word.day, wide: wide) != nil])
        }
    }

    /// Self-test only: what a tap on a widget does, given the widget's own link ({ url }). The simulator can't tap a
    /// widget, and opening the link from outside (simctl openurl) stops at the system's "Open in …?" question, which a
    /// tap on a widget never shows. Gives { heard }
    @objc func tap(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url") ?? "") else { call.reject("no link"); return }
        DispatchQueue.main.async { call.resolve(["heard": WidgetTaps.heard(url)]) }
    }

    /// Self-test only: what a tap on the gold does (RevealWord), for today
    @objc func reveal(_ call: CAPPluginCall) {
        guard #available(iOS 17.0, *) else { call.reject("needs iOS 17"); return }
        Task {
            _ = try? await RevealWord(day: ShiShared.dayKey(Date())).perform()
            call.resolve()
        }
    }
    #endif
}
