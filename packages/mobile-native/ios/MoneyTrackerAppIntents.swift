import Foundation
import AppIntents
import UserNotifications

/**
 * Money Tracker — iOS Supported Automation Mechanisms
 *
 * IMPORTANT PLATFORM CONSTRAINT:
 * iOS sandboxing strictly prohibits third-party apps from reading notifications posted by
 * banking apps. Money Tracker NEVER promises Android Notification Listener behavior on iOS.
 *
 * Supported iOS Ingestion & One-Tap Mechanisms:
 * 1. iOS Shortcuts + Apple Pay Transaction Automation via AppIntents (`LogApplePayTransactionIntent`).
 *    Users enable: Shortcuts -> Automation -> Transaction (NFC Tap) -> Run Immediately.
 * 2. Interactive Local/Push Notifications via `UNNotificationCategory` + `UNTextInputNotificationAction`
 *    allowing one-tap categorization and inline note replies from the iOS lock screen.
 */

@available(iOS 16.0, *)
struct LogApplePayTransactionIntent: AppIntent {
    static var title: LocalizedStringResource = "Log Transaction to Money Tracker"
    static var description = IntentDescription(
        "Captures an Apple Pay NFC tap transaction locally and prompts for one-tap categorization."
    )
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Amount (VND)")
    var amount: Double

    @Parameter(title: "Merchant")
    var merchant: String

    @Parameter(title: "Card or Account Name")
    var cardName: String?

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let draftId = "ios_shortcut_\(Int(Date().timeIntervalSince1970))"
        let roundedAmount = Int(amount.rounded())

        // Schedule interactive one-tap categorization notification locally
        await MoneyTrackerIOSNotifications.scheduleOneTapCategorizePrompt(
            draftId: draftId,
            amountVND: roundedAmount,
            merchant: merchant
        )

        return .result(dialog: "Saved \(roundedAmount) VND at \(merchant) to Money Tracker.")
    }
}

enum MoneyTrackerIOSNotifications {
    static let categoryIdentifier = "MONEY_TRACKER_ONE_TAP_CATEGORIZE"

    static func registerInteractiveCategories() {
        let foodAction = UNNotificationAction(
            identifier: "CAT_exp_food",
            title: "Food & Drinks",
            options: []
        )
        let shoppingAction = UNNotificationAction(
            identifier: "CAT_exp_shopping",
            title: "Shopping",
            options: []
        )
        let transportAction = UNNotificationAction(
            identifier: "CAT_exp_transport",
            title: "Transportation",
            options: []
        )
        let noteAction = UNTextInputNotificationAction(
            identifier: "ACTION_ADD_NOTE",
            title: "Add Note",
            options: [],
            textInputButtonTitle: "Save",
            textInputPlaceholder: "e.g., Lunch with colleagues"
        )

        let category = UNNotificationCategory(
            identifier: categoryIdentifier,
            actions: [foodAction, shoppingAction, transportAction, noteAction],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )

        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    static func scheduleOneTapCategorizePrompt(
        draftId: String,
        amountVND: Int,
        merchant: String
    ) async {
        let content = UNMutableNotificationContent()
        content.title = "You spent \(amountVND) VND"
        content.body = "\(merchant) — Long-press to categorize in one tap."
        content.categoryIdentifier = categoryIdentifier
        content.sound = .default
        content.userInfo = ["draftId": draftId, "merchant": merchant, "amount": amountVND]

        let request = UNNotificationRequest(
            identifier: draftId,
            content: content,
            trigger: nil
        )
        try? await UNUserNotificationCenter.current().add(request)
    }
}
