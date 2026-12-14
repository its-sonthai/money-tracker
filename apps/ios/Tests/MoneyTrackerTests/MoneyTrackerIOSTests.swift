import Foundation
import XCTest
@testable import MoneyTracker

final class MoneyTrackerIOSTests: XCTestCase {
    func testMimeTypeResolution() {
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "html"), "text/html; charset=utf-8")
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "js"), "application/javascript; charset=utf-8")
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "css"), "text/css; charset=utf-8")
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "svg"), "image/svg+xml")
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "png"), "image/png")
        XCTAssertEqual(LocalAssetServer.mimeType(forPathExtension: "json"), "application/json; charset=utf-8")
    }

    func testResolveSafeFileURLBlocksPathTraversal() throws {
        let tempRoot = FileManager.default.temporaryDirectory
            .appendingPathComponent("mt-test-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempRoot, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempRoot) }

        let indexURL = tempRoot.appendingPathComponent("index.html")
        try Data("<html>ok</html>".utf8).write(to: indexURL)

        XCTAssertEqual(
            LocalAssetServer.resolveSafeFileURL(root: tempRoot, requestPath: "/")?.standardizedFileURL,
            indexURL.standardizedFileURL
        )
        XCTAssertEqual(
            LocalAssetServer.resolveSafeFileURL(root: tempRoot, requestPath: "/transactions?tab=all")?.standardizedFileURL,
            indexURL.standardizedFileURL
        )
        XCTAssertNil(LocalAssetServer.resolveSafeFileURL(root: tempRoot, requestPath: "/../../etc/passwd"))
        XCTAssertNil(LocalAssetServer.resolveSafeFileURL(root: tempRoot, requestPath: "/%2e%2e/%2e%2e/secret.txt"))
    }

    func testLocalAssetServerServesBundledIndexOverLoopback() async throws {
        let tempRoot = FileManager.default.temporaryDirectory
            .appendingPathComponent("mt-server-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempRoot, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempRoot) }

        let expectedHtml = "<!doctype html><html><body>Money Tracker iOS OK</body></html>"
        try Data(expectedHtml.utf8).write(to: tempRoot.appendingPathComponent("index.html"))

        let server = LocalAssetServer(rootDirectory: tempRoot, preferredPort: 0)
        defer { server.stop() }

        let url = try await server.start()
        XCTAssertEqual(url.host, "127.0.0.1")

        let (data, response) = try await URLSession.shared.data(from: url)
        let http = try XCTUnwrap(response as? HTTPURLResponse)
        XCTAssertEqual(http.statusCode, 200)
        XCTAssertEqual(String(data: data, encoding: .utf8), expectedHtml)
    }

    func testVaultFileStorePersistsSnapshotAndDrainsShortcutInbox() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("mt-vault-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let store = VaultFileStore(directoryURL: tempDir)
        let sampleJson = #"{"version":2,"language":"vi","accounts":[],"transactions":[]}"#
        try store.saveVaultSnapshot(sampleJson)
        XCTAssertEqual(store.loadVaultSnapshot(), sampleJson)

        let draft = IOSShortcutDraft(
            draftId: "ios_shortcut_1",
            amountVND: 45_000,
            merchant: "Phở Thìn",
            cardName: "Vietcombank Visa",
            receivedAtMs: 1_765_000_000_000,
            source: "ios_shortcuts"
        )
        store.appendDraft(draft)
        // Duplicate draftId must not be appended twice
        store.appendDraft(draft)

        let action = IOSQuickAction(
            draftId: "ios_shortcut_1",
            categoryId: "exp_food",
            note: "Ăn sáng",
            actedAtMs: 1_765_000_005_000
        )
        store.appendAction(action)

        let drained = store.drainPendingInbox()
        XCTAssertEqual(drained.drafts, [draft])
        XCTAssertEqual(drained.actions, [action])

        // Second drain must be empty
        let empty = store.drainPendingInbox()
        XCTAssertTrue(empty.drafts.isEmpty)
        XCTAssertTrue(empty.actions.isEmpty)
    }

    func testVNDFormattingForIOSNotifications() {
        XCTAssertEqual(MoneyTrackerIOSNotifications.formatVND(45_000), "45,000 ₫")
        XCTAssertEqual(MoneyTrackerIOSNotifications.formatVND(20_000_000), "20,000,000 ₫")
    }
}
