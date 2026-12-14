import Foundation
import UIKit
import WebKit

/// Native iOS JS <-> Swift bridge registered as `window.webkit.messageHandlers.moneyTrackerIOS`.
@MainActor
final class IOSNativeBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "moneyTrackerIOS"

    weak var webView: WKWebView?
    var onThemeChange: ((String) -> Void)?

    /// Script injected at document start so web code immediately detects native iOS host
    /// and receives a clean Promise-based request/response helper.
    static let bootstrapScriptSource = """
    (function() {
      if (window.__MONEY_TRACKER_IOS__) return;
      const pending = new Map();
      let seq = 0;
      window.__MT_IOS_RESOLVE__ = function(id, ok, resultJson, errorMsg) {
        const entry = pending.get(id);
        if (!entry) return;
        pending.delete(id);
        if (ok) {
          try {
            entry.resolve(resultJson ? JSON.parse(resultJson) : null);
          } catch (e) {
            entry.resolve(null);
          }
        } else {
          entry.reject(new Error(errorMsg || 'iOS native call failed'));
        }
      };
      window.__MONEY_TRACKER_IOS__ = {
        platform: 'ios',
        invoke: function(action, payload) {
          return new Promise(function(resolve, reject) {
            const id = 'ios_' + (++seq);
            pending.set(id, { resolve: resolve, reject: reject });
            try {
              window.webkit.messageHandlers.moneyTrackerIOS.postMessage({
                id: id,
                action: action,
                payload: payload || {}
              });
            } catch (err) {
              pending.delete(id);
              reject(err);
            }
          });
        }
      };
    })();
    """

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName,
              let body = message.body as? [String: Any],
              let callId = body["id"] as? String,
              let action = body["action"] as? String else {
            return
        }
        let payload = body["payload"] as? [String: Any] ?? [:]

        switch action {
        case "getInfo":
            Task { @MainActor [weak self] in
                let authorized = await MoneyTrackerIOSNotifications.isAuthorized()
                let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"
                #if DEBUG
                let isDebug = true
                #else
                let isDebug = false
                #endif
                self?.resolveCall(callId, jsonObject: [
                    "platform": "ios",
                    "appVersion": version,
                    "isDebugBuild": isDebug,
                    "notificationsAuthorized": authorized
                ])
            }

        case "saveVaultSnapshot":
            if let json = payload["json"] as? String {
                do {
                    try VaultFileStore.shared.saveVaultSnapshot(json)
                    resolveCall(callId, jsonObject: ["saved": true])
                } catch {
                    rejectCall(callId, message: error.localizedDescription)
                }
            } else {
                rejectCall(callId, message: "Missing vault json payload")
            }

        case "loadVaultSnapshot":
            if let json = VaultFileStore.shared.loadVaultSnapshot() {
                resolveCall(callId, jsonObject: ["json": json])
            } else {
                resolveCall(callId, jsonObject: ["json": NSNull()])
            }

        case "setTheme":
            let mode = payload["mode"] as? String ?? "system"
            onThemeChange?(mode)
            resolveCall(callId, jsonObject: ["ok": true])

        case "haptic":
            let style = payload["style"] as? String ?? "light"
            triggerHaptic(style: style)
            resolveCall(callId, jsonObject: ["ok": true])

        case "shareTextFile":
            let fileName = (payload["fileName"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            let safeName = (fileName?.isEmpty == false) ? fileName! : "money-tracker-export.txt"
            let content = payload["content"] as? String ?? ""
            let shared = presentShareSheet(fileName: safeName, content: content)
            resolveCall(callId, jsonObject: ["shared": shared])

        case "printHtmlDocument":
            let jobName = payload["jobName"] as? String ?? "Money Tracker Report"
            let html = payload["html"] as? String ?? ""
            presentPrintSheet(jobName: jobName, html: html) { [weak self] printed in
                self?.resolveCall(callId, jsonObject: ["printed": printed])
            }

        case "requestNotifications":
            Task { @MainActor [weak self] in
                let granted = await MoneyTrackerIOSNotifications.requestAuthorization()
                self?.resolveCall(callId, jsonObject: ["granted": granted])
            }

        case "drainShortcutDrafts":
            let inbox = VaultFileStore.shared.drainPendingInbox()
            if let data = try? JSONEncoder().encode(inbox),
               let rawJson = String(data: data, encoding: .utf8) {
                resolveCallRawJson(callId, rawJson: rawJson)
            } else {
                resolveCall(callId, jsonObject: ["drafts": [], "actions": []])
            }

        default:
            rejectCall(callId, message: "Unsupported iOS bridge action: \(action)")
        }
    }

    func notifyWebOfPendingDrafts() {
        webView?.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('mt-ios-drafts-updated'));",
            completionHandler: nil
        )
    }

    private func triggerHaptic(style: String) {
        switch style {
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "medium":
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        default:
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    private func presentShareSheet(fileName: String, content: String) -> Bool {
        guard let presenter = topViewController() else { return false }
        let sanitized = fileName.replacingOccurrences(of: "/", with: "_")
        let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(sanitized)
        do {
            try Data(content.utf8).write(to: tempURL, options: [.atomic])
        } catch {
            return false
        }

        let activityVC = UIActivityViewController(activityItems: [tempURL], applicationActivities: nil)
        if let popover = activityVC.popoverPresentationController {
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(
                x: presenter.view.bounds.midX,
                y: presenter.view.bounds.midY,
                width: 1,
                height: 1
            )
            popover.permittedArrowDirections = []
        }
        presenter.present(activityVC, animated: true)
        return true
    }

    private func presentPrintSheet(jobName: String, html: String, completion: @escaping @MainActor (Bool) -> Void) {
        guard UIPrintInteractionController.isPrintingAvailable else {
            completion(false)
            return
        }
        let controller = UIPrintInteractionController.shared
        let printInfo = UIPrintInfo(dictionary: nil)
        printInfo.outputType = .general
        printInfo.jobName = jobName
        controller.printInfo = printInfo
        controller.printFormatter = UIMarkupTextPrintFormatter(markupText: html)
        controller.present(animated: true) { _, completed, _ in
            Task { @MainActor in
                completion(completed)
            }
        }
    }

    private func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.flatMap(\.windows).first
        var root = window?.rootViewController
        while let presented = root?.presentedViewController {
            root = presented
        }
        return root
    }

    private func resolveCall(_ callId: String, jsonObject: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: jsonObject),
              let raw = String(data: data, encoding: .utf8) else {
            resolveCallRawJson(callId, rawJson: "null")
            return
        }
        resolveCallRawJson(callId, rawJson: raw)
    }

    private func resolveCallRawJson(_ callId: String, rawJson: String) {
        let safeId = escapeJSString(callId)
        let safeJson = escapeJSString(rawJson)
        let js = "window.__MT_IOS_RESOLVE__ && window.__MT_IOS_RESOLVE__('\(safeId)', true, '\(safeJson)', null);"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func rejectCall(_ callId: String, message: String) {
        let safeId = escapeJSString(callId)
        let safeErr = escapeJSString(message)
        let js = "window.__MT_IOS_RESOLVE__ && window.__MT_IOS_RESOLVE__('\(safeId)', false, null, '\(safeErr)');"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func escapeJSString(_ str: String) -> String {
        str
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "'", with: "\\'")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\r", with: "\\r")
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }
}
