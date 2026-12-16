import AppIntents
import SwiftUI
import WidgetKit

/// How the iPhone's home-screen widgets look, in both the widget extension and the app (whose self-test draws them).
/// Every widget is one picture filling it edge to edge: the iPhone rounds the corners itself.

let shiCard = Color(red: 0xFF / 255, green: 0xFF / 255, blue: 0xFF / 255)   // the flashcard's paper (widget-art.js CARD)
let shiGold = Color(red: 0xE2 / 255, green: 0xAE / 255, blue: 0x3E / 255)   // the foil's edge (widget-art.js widgetBefore)

/// Word of the day at a moment: the day, whether its word is uncovered (then the widget shows the word's picture), and
/// whether the app handed over a word for the day at all (if so, a tap on the gold uncovers it right there)
struct WordEntry: TimelineEntry {
    let date: Date
    let day: String
    let open: Bool
    let have: Bool

    static func at(_ date: Date, preview: Bool = false) -> WordEntry {
        let day = ShiShared.dayKey(date)
        if preview { return WordEntry(date: date, day: day, open: false, have: false) }
        guard let w = ShiShared.word(day), ShiShared.has("word-" + day) else { return WordEntry(date: date, day: day, open: false, have: false) }
        return WordEntry(date: date, day: day, open: ShiShared.uncovered(day, w), have: true)
    }
}

/// The streak at a moment: the day, so the picture the app drew for it is found (none: the empty picture)
struct StreakEntry: TimelineEntry {
    let date: Date
    let day: String
    let preview: Bool

    static func at(_ date: Date, preview: Bool = false) -> StreakEntry { StreakEntry(date: date, day: ShiShared.dayKey(date), preview: preview) }
}

/// A tap on the gold: today's word is uncovered on the widget (as scratching it does on Android). WidgetKit draws the
/// widget again after it, and the app hears of it when it next comes to the front (WidgetPlugin.seen)
@available(iOS 17.0, *)
struct RevealWord: AppIntent {
    static var title: LocalizedStringResource = "Uncover today's word"
    static var isDiscoverable = false

    @Parameter(title: "Day") var day: String

    init() {}
    init(day: String) { self.day = day }

    func perform() async throws -> some IntentResult {
        if day == ShiShared.dayKey(Date()) { ShiShared.markSeen(day) }   // a widget left from yesterday only redraws
        return .result()
    }
}

/// a picture filling the widget, in full colour also on a tinted or clear home screen (iOS 18 and later): the pictures
/// are the app's own colours
@ViewBuilder private func fill(_ image: Image) -> some View {
    if #available(iOS 18.0, *) {
        image.resizable().widgetAccentedRenderingMode(.fullColor).scaledToFill().frame(maxWidth: .infinity, maxHeight: .infinity).clipped()
    } else {
        image.resizable().scaledToFill().frame(maxWidth: .infinity, maxHeight: .infinity).clipped()
    }
}

@available(iOS 17.0, *)
struct WordView: View {
    let entry: WordEntry

    var body: some View {
        Group {
            if entry.open, let pic = ShiShared.wordPicture(entry.day) {
                fill(Image(uiImage: pic))
                    .transition(.asymmetric(insertion: .scale(scale: 1.07).combined(with: .opacity), removal: .opacity))
                    .widgetURL(URL(string: "shikanji-widget://word"))
            } else if entry.have {
                Button(intent: RevealWord(day: entry.day)) { fill(Image("WordGold", bundle: ShiShared.art)) }
                    .buttonStyle(.plain)
            } else {
                fill(Image("WordGold", bundle: ShiShared.art))
                    .widgetURL(URL(string: "shikanji-widget://word"))
            }
        }
        .containerBackground(for: .widget) { entry.open ? shiCard : shiGold }
    }
}

@available(iOS 17.0, *)
struct StreakView: View {
    let entry: StreakEntry
    let wide: Bool

    var body: some View {
        let own = entry.preview ? nil : ShiShared.streakPicture(entry.day, wide: wide)
        let name = (wide ? "StreakMedium" : "StreakSquare") + (entry.preview ? "" : "Empty")   // the gallery shows a 123-day streak
        Group {
            if let own { fill(Image(uiImage: own)) } else { fill(Image(name, bundle: ShiShared.art)) }
        }
        .widgetURL(URL(string: "shikanji-widget://streak"))
        .containerBackground(for: .widget) { shiCard }
    }
}
