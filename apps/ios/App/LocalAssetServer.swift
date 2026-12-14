import Foundation
import Network

/// Lightweight loopback-only static HTTP server (127.0.0.1) for serving the bundled
/// Money Tracker web application inside WKWebView as a W3C Secure Context so WebCrypto
/// (PBKDF2-SHA256 PIN verification and AES-256-GCM vault backups) works natively on iOS.
final class LocalAssetServer: @unchecked Sendable {
    enum ServerError: Error, LocalizedError {
        case rootDirectoryMissing
        case failedToStart(String)

        var errorDescription: String? {
            switch self {
            case .rootDirectoryMissing:
                return "Bundled WebDist directory is missing."
            case .failedToStart(let reason):
                return "Failed to start local asset server: \(reason)"
            }
        }
    }

    private let rootDirectory: URL
    private let preferredPort: UInt16
    private let queue = DispatchQueue(label: "com.moneytracker.app.local-asset-server", qos: .userInitiated)
    private let lock = NSLock()
    private var listener: NWListener?
    private var activePort: UInt16 = 0

    init(rootDirectory: URL, preferredPort: UInt16 = 48731) {
        self.rootDirectory = rootDirectory.standardizedFileURL
        self.preferredPort = preferredPort
    }

    deinit {
        stop()
    }

    func start() async throws -> URL {
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: rootDirectory.path, isDirectory: &isDir), isDir.boolValue else {
            throw ServerError.rootDirectoryMissing
        }

        if let existingPort = currentPort() {
            return URL(string: "http://127.0.0.1:\(existingPort)/index.html")!
        }

        do {
            let port = try await startListener(port: NWEndpoint.Port(rawValue: preferredPort))
            return URL(string: "http://127.0.0.1:\(port)/index.html")!
        } catch {
            // Preferred port busy — fall back to an OS-assigned loopback port
            let port = try await startListener(port: .any)
            return URL(string: "http://127.0.0.1:\(port)/index.html")!
        }
    }

    func stop() {
        lock.lock()
        let current = listener
        listener = nil
        activePort = 0
        lock.unlock()
        current?.cancel()
    }

    private func currentPort() -> UInt16? {
        lock.lock()
        defer { lock.unlock() }
        return activePort > 0 ? activePort : nil
    }

    private func startListener(port: NWEndpoint.Port?) async throws -> UInt16 {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: port ?? .any)

        let newListener = try NWListener(using: params)
        let rootDir = self.rootDirectory
        let serverQueue = self.queue

        return try await withCheckedThrowingContinuation { continuation in
            let gate = ContinuationGate<UInt16>(continuation)

            newListener.stateUpdateHandler = { [weak self] state in
                switch state {
                case .ready:
                    if let assigned = newListener.port?.rawValue, assigned > 0 {
                        self?.setRunning(listener: newListener, port: assigned)
                        gate.resume(returning: assigned)
                    } else {
                        newListener.cancel()
                        gate.resume(throwing: ServerError.failedToStart("No port assigned"))
                    }
                case .failed(let err):
                    newListener.cancel()
                    gate.resume(throwing: ServerError.failedToStart(err.localizedDescription))
                case .cancelled:
                    gate.resume(throwing: ServerError.failedToStart("Listener cancelled"))
                default:
                    break
                }
            }

            newListener.newConnectionHandler = { connection in
                Self.handleConnection(connection, rootDirectory: rootDir, queue: serverQueue)
            }

            newListener.start(queue: serverQueue)
        }
    }

    private func setRunning(listener: NWListener, port: UInt16) {
        lock.lock()
        self.listener = listener
        self.activePort = port
        lock.unlock()
    }

    private static func handleConnection(_ connection: NWConnection, rootDirectory: URL, queue: DispatchQueue) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { data, _, _, error in
            if error != nil {
                connection.cancel()
                return
            }

            let requestText = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            let (method, rawPath) = Self.parseRequestLine(requestText)

            guard method == "GET" || method == "HEAD" else {
                Self.sendResponse(
                    connection: connection,
                    status: "405 Method Not Allowed",
                    contentType: "text/plain; charset=utf-8",
                    body: Data("Method Not Allowed".utf8),
                    headOnly: false
                )
                return
            }

            guard let fileURL = Self.resolveSafeFileURL(root: rootDirectory, requestPath: rawPath),
                  let fileData = try? Data(contentsOf: fileURL) else {
                Self.sendResponse(
                    connection: connection,
                    status: "404 Not Found",
                    contentType: "text/plain; charset=utf-8",
                    body: Data("Not Found".utf8),
                    headOnly: method == "HEAD"
                )
                return
            }

            let mime = Self.mimeType(forPathExtension: fileURL.pathExtension)
            Self.sendResponse(
                connection: connection,
                status: "200 OK",
                contentType: mime,
                body: fileData,
                headOnly: method == "HEAD"
            )
        }
    }

    private static func sendResponse(
        connection: NWConnection,
        status: String,
        contentType: String,
        body: Data,
        headOnly: Bool
    ) {
        let header = "HTTP/1.1 \(status)\r\n"
            + "Content-Type: \(contentType)\r\n"
            + "Content-Length: \(body.count)\r\n"
            + "Cache-Control: no-cache\r\n"
            + "Connection: close\r\n\r\n"
        var payload = Data(header.utf8)
        if !headOnly {
            payload.append(body)
        }
        connection.send(content: payload, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    static func parseRequestLine(_ request: String) -> (method: String, path: String) {
        guard let firstLine = request.split(separator: "\r\n", maxSplits: 1).first else {
            return ("GET", "/index.html")
        }
        let parts = firstLine.split(separator: " ")
        guard parts.count >= 2 else {
            return ("GET", "/index.html")
        }
        return (String(parts[0]), String(parts[1]))
    }

    static func resolveSafeFileURL(root: URL, requestPath: String) -> URL? {
        let stripped = requestPath.split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
        let decoded = stripped.removingPercentEncoding ?? stripped

        // Reject null bytes and explicit traversal segments
        if decoded.contains("\0") {
            return nil
        }

        let trimmed = decoded.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let relative = trimmed.isEmpty ? "index.html" : trimmed

        let standardizedRoot = root.standardizedFileURL
        let candidate = standardizedRoot.appendingPathComponent(relative).standardizedFileURL

        let rootPath = standardizedRoot.path.hasSuffix("/") ? standardizedRoot.path : standardizedRoot.path + "/"
        guard candidate.path.hasPrefix(rootPath) else {
            return nil
        }

        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: candidate.path, isDirectory: &isDir) && !isDir.boolValue {
            return candidate
        }

        // SPA fallback for client-side routes without file extension
        if candidate.pathExtension.isEmpty {
            let fallback = standardizedRoot.appendingPathComponent("index.html").standardizedFileURL
            if FileManager.default.fileExists(atPath: fallback.path) {
                return fallback
            }
        }

        return nil
    }

    static func mimeType(forPathExtension ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        default: return "application/octet-stream"
        }
    }
}

private final class ContinuationGate<T: Sendable>: @unchecked Sendable {
    private let lock = NSLock()
    private var continuation: CheckedContinuation<T, Error>?

    init(_ continuation: CheckedContinuation<T, Error>) {
        self.continuation = continuation
    }

    func resume(returning value: T) {
        lock.lock()
        let cont = continuation
        continuation = nil
        lock.unlock()
        cont?.resume(returning: value)
    }

    func resume(throwing error: Error) {
        lock.lock()
        let cont = continuation
        continuation = nil
        lock.unlock()
        cont?.resume(throwing: error)
    }
}
