import Foundation
import Observation
import Security

@MainActor
@Observable
final class ServerConnection {
  private(set) var address: String
  private(set) var apiKey: String
  private(set) var clockOffset: TimeInterval = 0

  var isConfigured: Bool { baseURL != nil }
  var serverNowMs: Double { launchNowMs ?? (Date().timeIntervalSince1970 + clockOffset) * 1000 }

  init() {
    let defaults = UserDefaults.standard
    address = defaults.string(forKey: StoredKey.address) ?? ""
    apiKey = defaults.string(forKey: StoredKey.launchApiKey) ?? Keychain.read(StoredKey.apiKey) ?? ""
  }

  func save(address: String, apiKey: String) {
    self.address = ServerConnection.tidied(address)
    self.apiKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
    UserDefaults.standard.set(self.address, forKey: StoredKey.address)
    Keychain.write(self.apiKey, for: StoredKey.apiKey)
    csrfToken = nil
  }

  func forget() {
    save(address: "", apiKey: "")
  }

  func url(for path: String) -> URL? {
    guard let baseURL else { return nil }
    return URL(string: path, relativeTo: baseURL)?.absoluteURL
  }

  func get<Response: Decodable>(_ path: String) async throws -> Response {
    try decoded(from: try await data(for: try request(method: "GET", path: path)))
  }

  func send<Response: Decodable>(_ method: String, _ path: String, body: [String: Any] = [:]) async throws -> Response {
    var request = try request(method: method, path: path)
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    if apiKey.isEmpty { request.setValue(try await currentCsrfToken(), forHTTPHeaderField: "x-csrf-token") }
    return try decoded(from: try await data(for: request))
  }

  func isReachable(_ path: String) async -> Bool {
    guard let request = try? request(method: "GET", path: path) else { return false }
    return (try? await data(for: request)) != nil
  }

  func imageData(for path: String) async throws -> Data {
    var request = try request(method: "GET", path: path)
    request.setValue("image/*", forHTTPHeaderField: "Accept")
    return try await data(for: request)
  }

  static func check(address: String, apiKey: String) async -> ConnectionCheck {
    let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
    let candidate = ServerConnection(address: tidied(address), apiKey: key)
    guard candidate.isConfigured else { return .failed("Enter the server address, for example https://tv.example.com") }
    do {
      let summary: SignInSummary = try await candidate.get("/api/sign-in")
      if !summary.on { return .connected("Connected. Sign-in is off on this server, so it needs no API key.") }
      return .connected("Connected with the API key.")
    } catch ServerError.signInRequired {
      return .failed(key.isEmpty ? "This server asks for sign-in. Enter an API key." : "The server refused this API key.")
    } catch {
      return .failed(error.localizedDescription)
    }
  }

  private var csrfToken: String?
  private let launchNowMs = Double(UserDefaults.standard.string(forKey: StoredKey.launchNowMs) ?? "")

  private init(address: String, apiKey: String) {
    self.address = address
    self.apiKey = apiKey
  }

  private var baseURL: URL? {
    guard let url = URL(string: address), let scheme = url.scheme, ["http", "https"].contains(scheme), url.host != nil else { return nil }
    return url
  }

  private func request(method: String, path: String) throws -> URLRequest {
    guard let url = url(for: path) else { throw ServerError.notConfigured }
    var request = URLRequest(url: url, timeoutInterval: 30)
    request.httpMethod = method
    request.setValue("Freetvarr tvOS", forHTTPHeaderField: "User-Agent")
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    if !apiKey.isEmpty, url.host == baseURL?.host { request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization") }
    return request
  }

  private func data(for request: URLRequest) async throws -> Data {
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse else { throw ServerError.refused("The server sent no HTTP response.") }
    noteServerClock(http)
    if http.statusCode == 401 { throw ServerError.signInRequired }
    guard (200..<300).contains(http.statusCode) else {
      let failure = try? JSONDecoder().decode(ServerFailure.self, from: data)
      throw ServerError.refused(failure?.error ?? "The server answered \(http.statusCode).")
    }
    return data
  }

  private func decoded<Response: Decodable>(from data: Data) throws -> Response {
    try JSONDecoder().decode(Response.self, from: data)
  }

  private func currentCsrfToken() async throws -> String {
    if let csrfToken { return csrfToken }
    let fresh: CsrfToken = try await get("/api/csrf-token")
    csrfToken = fresh.token
    return fresh.token
  }

  private func noteServerClock(_ response: HTTPURLResponse) {
    guard let header = response.value(forHTTPHeaderField: "Date"), let serverDate = ServerConnection.httpDates.date(from: header) else { return }
    let offset = serverDate.timeIntervalSinceNow
    let settled = abs(offset) < 5 ? 0 : offset
    if abs(settled - clockOffset) > 2 { clockOffset = settled }
  }

  private static func tidied(_ address: String) -> String {
    var tidy = address.trimmingCharacters(in: .whitespacesAndNewlines)
    while tidy.hasSuffix("/") { tidy.removeLast() }
    return tidy
  }

  private static let httpDates: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.timeZone = TimeZone(identifier: "GMT")
    formatter.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
    return formatter
  }()
}

enum ConnectionCheck: Equatable {
  case connected(String)
  case failed(String)
}

enum ServerError: LocalizedError {
  case notConfigured
  case signInRequired
  case refused(String)

  var errorDescription: String? {
    switch self {
    case .notConfigured: return "Enter the server address in Settings."
    case .signInRequired: return "The server asks for sign-in. Check the API key in Settings."
    case .refused(let message): return message
    }
  }
}

private enum StoredKey {
  static let address = "server"
  static let launchApiKey = "apiKey"
  static let launchNowMs = "nowMs"
  static let apiKey = "api-key"
}

private enum Keychain {
  static func read(_ account: String) -> String? {
    var query = base(account)
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  static func write(_ value: String, for account: String) {
    SecItemDelete(base(account) as CFDictionary)
    guard !value.isEmpty else { return }
    var query = base(account)
    query[kSecValueData as String] = Data(value.utf8)
    SecItemAdd(query as CFDictionary, nil)
  }

  private static func base(_ account: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "Freetvarr", kSecAttrAccount as String: account]
  }
}
