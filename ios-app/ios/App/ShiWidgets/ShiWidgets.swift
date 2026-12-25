import SwiftUI
import WidgetKit

/// ShiKanji's home-screen widgets on iPhone and iPad (the same two Android has, ../../android/…/WordWidget.java and
/// StreakWidget.java): Word of the day, small; the streak, small or medium. They show pictures the app drew and handed over
/// (ShiWidgetData.swift); the looks are in ShiWidgetViews.swift, shared with the app.
///
/// A widget can't run code at midnight, so each timeline holds now and the next seven midnights, and the iPhone puts up
/// each one on time by itself: yesterday's word turns back to gold, and the streak shows the picture the app drew for that
/// day (the app hands over a week ahead, as on Android). The app asks for new timelines whenever it hands over new pictures.
@main
struct ShiWidgets: WidgetBundle {
    var body: some Widget {
        WordWidget()
        StreakWidget()
    }
}

struct WordProvider: TimelineProvider {
    func placeholder(in context: Context) -> WordEntry { .at(Date(), preview: true) }
    func getSnapshot(in context: Context, completion: @escaping (WordEntry) -> Void) { completion(.at(Date(), preview: context.isPreview)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<WordEntry>) -> Void) {
        completion(Timeline(entries: ShiShared.midnights(from: Date()).map { WordEntry.at($0) }, policy: .atEnd))
    }
}

struct StreakProvider: TimelineProvider {
    func placeholder(in context: Context) -> StreakEntry { .at(Date(), preview: true) }
    func getSnapshot(in context: Context, completion: @escaping (StreakEntry) -> Void) { completion(.at(Date(), preview: context.isPreview)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<StreakEntry>) -> Void) {
        completion(Timeline(entries: ShiShared.midnights(from: Date()).map { StreakEntry.at($0) }, policy: .atEnd))
    }
}

struct WordWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: ShiShared.wordKind, provider: WordProvider()) { WordView(entry: $0) }
            .configurationDisplayName(shiTr("Kanji of the day"))
            .description(shiTr("A new kanji every day. Tap the gold to uncover it."))
            .supportedFamilies([.systemSmall])
            .contentMarginsDisabled()
    }
}

struct StreakWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: ShiShared.streakKind, provider: StreakProvider()) { StreakFamilyView(entry: $0) }
            .configurationDisplayName(shiTr("Streak"))
            .description(shiTr("Your day streak, and whether you have practised today."))
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}

private struct StreakFamilyView: View {
    @Environment(\.widgetFamily) private var family
    let entry: StreakEntry
    var body: some View { StreakView(entry: entry, wide: family == .systemMedium) }
}
