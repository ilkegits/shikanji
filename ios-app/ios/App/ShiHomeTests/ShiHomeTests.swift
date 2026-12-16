import XCTest

/// Runs after the self-test (simulator.sh, iPhone only), which left today's word uncovered (朋友) and a 3-day streak in
/// what the app shares with its widgets. Puts Word of the day and both streak sizes on the simulator's real home screen,
/// the way a person does (hold the home screen, Edit, Add Widget, ShiKanji), so the widgets draw themselves in their own
/// process from the keychain group; simulator.sh then takes the screenshot. Each step prints what the home screen offers,
/// so a changed iOS shows what to tap next.
final class ShiHomeTests: XCTestCase {
    let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() { continueAfterFailure = false }

    private func say(_ s: String) { print("HOMETEST " + s) }

    private func tapFirst(_ labels: [String], in q: XCUIElementQuery, wait: TimeInterval = 6) -> Bool {
        let end = Date().addingTimeInterval(wait)
        repeat {
            for l in labels {
                let e = q[l]
                if e.exists && e.isHittable { e.tap(); say("tapped \(l)"); return true }
            }
            usleep(400_000)
        } while Date() < end
        return false
    }

    private func dump(_ why: String) -> Never {
        say("buttons: " + home.buttons.allElementsBoundByIndex.prefix(60).map { $0.label }.joined(separator: " | "))
        say("cells: " + home.cells.allElementsBoundByIndex.prefix(40).map { $0.label }.joined(separator: " | "))
        say("other: " + home.otherElements.allElementsBoundByIndex.prefix(60).map { $0.label }.filter { !$0.isEmpty }.joined(separator: " | "))
        XCTFail(why)
        fatalError(why)
    }

    /// edit mode, then the widget gallery, then ShiKanji's widgets; `page` swipes that many widgets along
    private func add(page: Int) {
        XCUIDevice.shared.press(.home)
        sleep(2)
        if !home.buttons["Done"].exists {
            home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 2)
            sleep(2)
        }
        _ = tapFirst(["Edit"], in: home.buttons, wait: 4)
        if !tapFirst(["Add Widget", "Add widget", "Add"], in: home.buttons, wait: 6) { dump("no Add Widget") }
        sleep(2)
        let search = home.searchFields.firstMatch
        if search.waitForExistence(timeout: 6) {
            search.tap(); search.typeText("ShiKanji"); sleep(2)
        }
        let app = home.cells.matching(NSPredicate(format: "label CONTAINS[c] 'ShiKanji'")).firstMatch
        let appButton = home.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'ShiKanji'")).firstMatch
        if app.waitForExistence(timeout: 6) { app.tap() } else if appButton.exists { appButton.tap() } else { dump("ShiKanji is not in the widget gallery") }
        say("opened ShiKanji's widgets")
        sleep(3)
        for _ in 0..<page { home.swipeLeft(); sleep(2) }
        if !tapFirst(["Add Widget", "Add widget"], in: home.buttons, wait: 8) { dump("no Add Widget button for page \(page)") }
        sleep(3)
    }

    func testPutWidgetsOnHomeScreen() {
        add(page: 0)   // Word of the day
        add(page: 1)   // the streak, small
        add(page: 2)   // the streak, medium
        _ = tapFirst(["Done"], in: home.buttons, wait: 4)
        XCUIDevice.shared.press(.home)
        sleep(8)   // the widgets draw themselves
        say("done")
    }
}
