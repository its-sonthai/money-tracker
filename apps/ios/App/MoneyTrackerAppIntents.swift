import Foundation
import AppIntents
import UserNotifications

/// Money Tracker — iOS Apple Pay & Shortcuts Automation + Interactive One-Tap Notifications.
///
/// iOS sandboxing prohibits third-party apps from reading other apps' banking notifications.
/// Instead, Money Tracker provides first-class Apple Pay NFC Tap Automation via AppIntents
/// (Shortcuts -> Automation -> Transaction -> Run Immediately) and interactive local notifications
/// for instant one-tap categorization.

@available(iOS 17.0, *)
struct LogApplePayTransactionIntent: AppIntent {
    static let title: LocalizedStringResource = "Ghi giao dịch Money Tracker"
    static let description = IntentDescription(
        "Tự động ghi nhận giao dịch từ Apple Pay hoặc Phím tắt vào Money Tracker và gợi ý phân loại 1 chạm."
    )
    static let openAppWhenRun: Bool = false

    @Parameter(title: "Số tiền (VND)")
    var amount: Double

    @Parameter(title: "Nơi chi / Người nhận")
    var merchant: String

    @Parameter(title: "Tên thẻ / Ví")
    var cardName: String?

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let roundedAmount = max(0, Int(amount.rounded()))
        let cleanMerchant = merchant.trimmingCharacters(in: .whitespacesAndNewlines)
        let displayMerchant = cleanMerchant.isEmpty ? "Apple Pay" : cleanMerchant
        let cleanCard = cardName?.trimmingCharacters(in: .whitespacesAndNewlines)
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
        let draftId = "ios_shortcut_\(nowMs)_\(Int.random(in: 100...999))"

        let draft = IOSShortcutDraft(
            draftId: draftId,
            amountVND: roundedAmount,
            merchant: displayMerchant,
            cardName: (cleanCard?.isEmpty == false) ? cleanCard : nil,
            receivedAtMs: nowMs,
            source: "ios_shortcuts"
        )
        VaultFileStore.shared.appendDraft(draft)

        await MainActor.run {
            NotificationCenter.default.post(name: .moneyTrackerDraftsUpdated, object: nil)
        }

        await MoneyTrackerIOSNotifications.scheduleOneTapCategorizePrompt(
            draftId: draftId,
            amountVND: roundedAmount,
            merchant: displayMerchant
        )

        let formatted = MoneyTrackerIOSNotifications.formatVND(roundedAmount)
        return .result(dialog: "Đã lưu \(formatted) tại \(displayMerchant) vào Money Tracker.")
    }
}

@available(iOS 17.0, *)
struct MoneyTrackerShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: LogApplePayTransactionIntent(),
            phrases: [
                "Ghi chi tiêu vào \(.applicationName)",
                "Log transaction in \(.applicationName)"
            ],
            shortTitle: "Ghi chi tiêu",
            systemImageName: "wallet.pass.fill"
        )
    }
}

enum MoneyTrackerIOSNotifications {
    static let categoryIdentifier = "MONEY_TRACKER_ONE_TAP_CATEGORIZE"

    static func registerInteractiveCategories() {
        let foodAction = UNNotificationAction(
            identifier: "CAT_exp_food",
            title: "Ăn uống",
            options: []
        )
        let shoppingAction = UNNotificationAction(
            identifier: "CAT_exp_shopping",
            title: "Mua sắm",
            options: []
        )
        let transportAction = UNNotificationAction(
            identifier: "CAT_exp_transport",
            title: "Di chuyển",
            options: []
        )
        let noteAction = UNTextInputNotificationAction(
            identifier: "ACTION_ADD_NOTE",
            title: "Thêm ghi chú",
            options: [],
            textInputButtonTitle: "Lưu",
            textInputPlaceholder: "VD: Cà phê sáng..."
        )

        let category = UNNotificationCategory(
            identifier: categoryIdentifier,
            actions: [foodAction, shoppingAction, transportAction, noteAction],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )

        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    static func requestAuthorization() async -> Bool {
        registerInteractiveCategories()
        do {
            return try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    static func isAuthorized() async -> Bool {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
    }

    static func formatVND(_ amount: Int) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.groupingSeparator = ","
        let num = formatter.string(from: NSNumber(value: amount)) ?? "\(amount)"
        return "\(num) ₫"
    }

    static func scheduleOneTapCategorizePrompt(
        draftId: String,
        amountVND: Int,
        merchant: String
    ) async {
        let content = UNMutableNotificationContent()
        content.title = "Đã ghi chi tiêu \(formatVND(amountVND))"
        content.body = "\(merchant) — Nhấn giữ để chọn danh mục nhanh."
        content.categoryIdentifier = categoryIdentifier
        content.sound = .default
        content.userInfo = [
            "draftId": draftId,
            "merchant": merchant,
            "amount": amountVND
        ]

        let request = UNNotificationRequest(
            identifier: draftId,
            content: content,
            trigger: nil
        )
        try? await UNUserNotificationCenter.current().add(request)
    }
}

final class MoneyTrackerNotificationDelegate: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    static let shared = MoneyTrackerNotificationDelegate()

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        return [.banner, .sound]
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let userInfo = response.notification.request.content.userInfo
        guard let draftId = userInfo["draftId"] as? String else { return }

        let actionId = response.actionIdentifier
        var categoryId: String?
        var note: String?

        if actionId.hasPrefix("CAT_") {
            categoryId = String(actionId.dropFirst(4))
        } else if actionId == "ACTION_ADD_NOTE",
                  let textResponse = response as? UNTextInputNotificationResponse {
            note = textResponse.userText.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        if categoryId != nil || (note?.isEmpty == false) {
            let quickAction = IOSQuickAction(
                draftId: draftId,
                categoryId: categoryId,
                note: note,
                actedAtMs: Int64(Date().timeIntervalSince1970 * 1000)
            )
            VaultFileStore.shared.appendAction(quickAction)
            await MainActor.run {
                NotificationCenter.default.post(name: .moneyTrackerDraftsUpdated, object: nil)
            }
        }
    }
}
