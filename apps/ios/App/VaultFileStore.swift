import Foundation

struct IOSShortcutDraft: Codable, Sendable, Equatable {
    let draftId: String
    let amountVND: Int
    let merchant: String
    let cardName: String?
    let receivedAtMs: Int64
    let source: String
}

struct IOSQuickAction: Codable, Sendable, Equatable {
    let draftId: String
    let categoryId: String?
    let note: String?
    let actedAtMs: Int64
}

struct IOSPendingInboxPayload: Codable, Sendable, Equatable {
    var drafts: [IOSShortcutDraft]
    var actions: [IOSQuickAction]
}

extension Notification.Name {
    static let moneyTrackerDraftsUpdated = Notification.Name("com.moneytracker.app.draftsUpdated")
}

/// Durable native iOS file storage in Application Support (encrypted at rest via iOS file protection).
/// Prevents WKWebView cache eviction or port changes from ever losing user ledger state or Apple Pay Shortcut drafts.
final class VaultFileStore: @unchecked Sendable {
    static let shared = VaultFileStore()

    private let lock = NSLock()
    private let directoryURL: URL

    private var vaultFileURL: URL { directoryURL.appendingPathComponent("vault_state.json") }
    private var inboxFileURL: URL { directoryURL.appendingPathComponent("pending_shortcut_inbox.json") }

    init(directoryURL: URL? = nil) {
        if let custom = directoryURL {
            self.directoryURL = custom
        } else {
            let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? FileManager.default.temporaryDirectory
            self.directoryURL = appSupport.appendingPathComponent("MoneyTracker", isDirectory: true)
        }
        try? FileManager.default.createDirectory(at: self.directoryURL, withIntermediateDirectories: true)
    }

    func saveVaultSnapshot(_ json: String) throws {
        lock.lock()
        defer { lock.unlock() }
        try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
        let data = Data(json.utf8)
        try data.write(to: vaultFileURL, options: [.atomic, .completeFileProtection])
    }

    func loadVaultSnapshot() -> String? {
        lock.lock()
        defer { lock.unlock() }
        guard let data = try? Data(contentsOf: vaultFileURL) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func clearVaultSnapshot() {
        lock.lock()
        defer { lock.unlock() }
        try? FileManager.default.removeItem(at: vaultFileURL)
    }

    func appendDraft(_ draft: IOSShortcutDraft) {
        lock.lock()
        defer { lock.unlock() }
        var inbox = loadInboxUnlocked()
        if !inbox.drafts.contains(where: { $0.draftId == draft.draftId }) {
            inbox.drafts.append(draft)
            if inbox.drafts.count > 100 {
                inbox.drafts.removeFirst(inbox.drafts.count - 100)
            }
            saveInboxUnlocked(inbox)
        }
    }

    func appendAction(_ action: IOSQuickAction) {
        lock.lock()
        defer { lock.unlock() }
        var inbox = loadInboxUnlocked()
        inbox.actions.append(action)
        if inbox.actions.count > 100 {
            inbox.actions.removeFirst(inbox.actions.count - 100)
        }
        saveInboxUnlocked(inbox)
    }

    func drainPendingInbox() -> IOSPendingInboxPayload {
        lock.lock()
        defer { lock.unlock() }
        let inbox = loadInboxUnlocked()
        if !inbox.drafts.isEmpty || !inbox.actions.isEmpty {
            saveInboxUnlocked(IOSPendingInboxPayload(drafts: [], actions: []))
        }
        return inbox
    }

    private func loadInboxUnlocked() -> IOSPendingInboxPayload {
        guard let data = try? Data(contentsOf: inboxFileURL),
              let decoded = try? JSONDecoder().decode(IOSPendingInboxPayload.self, from: data) else {
            return IOSPendingInboxPayload(drafts: [], actions: [])
        }
        return decoded
    }

    private func saveInboxUnlocked(_ payload: IOSPendingInboxPayload) {
        try? FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
        if let data = try? JSONEncoder().encode(payload) {
            try? data.write(to: inboxFileURL, options: [.atomic, .completeFileProtection])
        }
    }
}
