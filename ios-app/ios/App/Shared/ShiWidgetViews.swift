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
                Button(intent: RevealWord(day: entry.day)) { fill(Image(shiArt("WordGold"), bundle: ShiShared.art)) }
                    .buttonStyle(.plain)
            } else {
                fill(Image(shiArt("WordGold"), bundle: ShiShared.art))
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
        let name = shiArt((wide ? "StreakMedium" : "StreakSquare") + (entry.preview ? "" : "Empty"))   // the gallery shows a 123-day streak
        Group {
            if let own { fill(Image(uiImage: own)) } else { fill(Image(name, bundle: ShiShared.art)) }
        }
        .widgetURL(URL(string: "shikanji-widget://streak"))
        .containerBackground(for: .widget) { shiCard }
    }
}

/// the widgets follow the phone's language, in the five the app speaks besides English
private let shiLang = String((Locale.preferredLanguages.first ?? "en").prefix(2))
private let shiWords: [String: [String: String]] = [
    "es": ["Kanji of the day": "Kanji del día", "A new kanji every day. Tap the gold to uncover it.": "Un kanji nuevo cada día. Toca el dorado para descubrirlo.", "Streak": "Racha", "Your day streak, and whether you have practised today.": "Tu racha de días y si ya practicaste hoy."],
    "fr": ["Kanji of the day": "Kanji du jour", "A new kanji every day. Tap the gold to uncover it.": "Un nouveau kanji chaque jour. Touchez l’or pour le découvrir.", "Streak": "Série", "Your day streak, and whether you have practised today.": "Votre série de jours, et si vous avez pratiqué aujourd’hui."],
    "de": ["Kanji of the day": "Kanji des Tages", "A new kanji every day. Tap the gold to uncover it.": "Jeden Tag ein neues Kanji. Tippe auf das Gold, um es aufzudecken.", "Streak": "Serie", "Your day streak, and whether you have practised today.": "Deine Tage-Serie und ob du heute schon geübt hast."],
    "pt": ["Kanji of the day": "Kanji do dia", "A new kanji every day. Tap the gold to uncover it.": "Um kanji novo todo dia. Toque no dourado para descobrir.", "Streak": "Sequência", "Your day streak, and whether you have practised today.": "Sua sequência de dias e se você já praticou hoje."],
    "it": ["Kanji of the day": "Kanji del giorno", "A new kanji every day. Tap the gold to uncover it.": "Un kanji nuovo ogni giorno. Tocca l’oro per scoprirlo.", "Streak": "Serie", "Your day streak, and whether you have practised today.": "La tua serie di giorni e se hai già studiato oggi."],
]
func shiTr(_ english: String) -> String { shiWords[shiLang]?[english] ?? english }
/// a picture with words on it has one copy per language (widget-streak.mjs draws them)
func shiArt(_ name: String) -> String { shiWords[shiLang] == nil ? name : name + "_" + shiLang }
