import SwiftUI
import UIKit
import WebKit

struct ContentView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var model = WebAppHostModel()

    var body: some View {
        ZStack {
            Color("LaunchBackground")
                .ignoresSafeArea()

            if let appURL = model.appURL {
                MoneyTrackerWebView(url: appURL, bridge: model.bridge)
                    .ignoresSafeArea()
            } else if let errorMessage = model.startupError {
                VStack(spacing: 14) {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .font(.system(size: 36))
                        .foregroundStyle(Color("AccentColor"))
                    Text("Money Tracker")
                        .font(.headline)
                    Text(errorMessage)
                        .font(.footnote)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 24)
                    Button("Thử lại") {
                        Task { await model.boot() }
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color("AccentColor"))
                }
            } else {
                ProgressView()
                    .tint(Color("AccentColor"))
            }
        }
        .preferredColorScheme(model.preferredColorScheme)
        .task {
            await model.boot()
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                model.bridge.notifyWebOfPendingDrafts()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .moneyTrackerDraftsUpdated)) { _ in
            model.bridge.notifyWebOfPendingDrafts()
        }
    }
}

@MainActor
final class WebAppHostModel: ObservableObject {
    @Published var appURL: URL?
    @Published var startupError: String?
    @Published var preferredColorScheme: ColorScheme?

    let bridge = IOSNativeBridge()
    private var server: LocalAssetServer?

    init() {
        bridge.onThemeChange = { [weak self] mode in
            switch mode {
            case "dark":
                self?.preferredColorScheme = .dark
            case "light":
                self?.preferredColorScheme = .light
            default:
                self?.preferredColorScheme = nil
            }
        }
    }

    func boot() async {
        if appURL != nil { return }
        startupError = nil

        guard let webDistURL = Bundle.main.url(forResource: "WebDist", withExtension: nil) else {
            startupError = "Không tìm thấy gói giao diện WebDist trong ứng dụng."
            return
        }

        let localServer = LocalAssetServer(rootDirectory: webDistURL)
        do {
            let url = try await localServer.start()
            self.server = localServer
            self.appURL = url
        } catch {
            self.startupError = error.localizedDescription
        }
    }
}

struct MoneyTrackerWebView: UIViewRepresentable {
    let url: URL
    let bridge: IOSNativeBridge

    func makeCoordinator() -> Coordinator {
        Coordinator(bridge: bridge)
    }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        let bootstrap = WKUserScript(
            source: IOSNativeBridge.bootstrapScriptSource,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(bootstrap)
        contentController.add(bridge, name: IOSNativeBridge.handlerName)

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        #if DEBUG
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        #endif

        bridge.webView = webView
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if uiView.url == nil {
            uiView.load(URLRequest(url: url))
        }
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        private let bridge: IOSNativeBridge

        init(bridge: IOSNativeBridge) {
            self.bridge = bridge
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction
        ) async -> WKNavigationActionPolicy {
            guard let targetURL = navigationAction.request.url else {
                return .allow
            }
            let host = targetURL.host?.lowercased() ?? ""
            if host == "127.0.0.1" || host == "localhost" || targetURL.scheme == "about" || targetURL.scheme == "blob" || targetURL.scheme == "data" {
                return .allow
            }
            if navigationAction.navigationType == .linkActivated {
                await UIApplication.shared.open(targetURL)
                return .cancel
            }
            return .allow
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            bridge.notifyWebOfPendingDrafts()
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url {
                UIApplication.shared.open(url)
            }
            return nil
        }
    }
}
