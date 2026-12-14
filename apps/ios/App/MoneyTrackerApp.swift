import SwiftUI
import UserNotifications

@main
struct MoneyTrackerApp: App {
    init() {
        UNUserNotificationCenter.current().delegate = MoneyTrackerNotificationDelegate.shared
        MoneyTrackerIOSNotifications.registerInteractiveCategories()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
