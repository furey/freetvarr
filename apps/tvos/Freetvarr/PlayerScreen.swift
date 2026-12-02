import AVKit
import SwiftUI

struct PlaybackRequest: Identifiable, Hashable {
  enum Source: Hashable {
    case live(channelId: String)
    case recording(id: String, fromBeginning: Bool)
  }

  let source: Source
  let title: String
  var subtitle: String?
  var summary: String?
  var artworkPath: String?

  var id: String {
    switch source {
    case .live(let channelId): return "live-\(channelId)"
    case .recording(let id, _): return "recording-\(id)"
    }
  }

  static func live(_ entry: ChannelOnAir) -> PlaybackRequest {
    PlaybackRequest(
      source: .live(channelId: entry.channel.id),
      title: entry.now?.title ?? entry.channel.name,
      subtitle: entry.channelLabel,
      summary: entry.now?.synopsis,
      artworkPath: entry.now?.imagePath
    )
  }

  static func recording(_ episode: Episode, in show: ShowDetail, fromBeginning: Bool = false) -> PlaybackRequest {
    let parts = [episode.numberLabel, episode.episodeTitle].compactMap { $0 }
    return PlaybackRequest(
      source: .recording(id: episode.recordingId, fromBeginning: fromBeginning),
      title: show.title,
      subtitle: parts.isEmpty ? nil : parts.joined(separator: " · "),
      summary: episode.synopsis,
      artworkPath: episode.image ?? posterPath(show.poster)
    )
  }
}

@MainActor
struct PlayerScreen: View {
  let request: PlaybackRequest

  @Environment(ServerConnection.self) private var connection
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var stream: ActiveStream?
  @State private var failure: String?

  var body: some View {
    ZStack {
      Color.black.ignoresSafeArea()
      if let stream {
        PlayerController(player: stream.player).ignoresSafeArea().transition(.opacity)
      } else if let failure {
        ScreenMessage(
          symbol: "play.slash",
          title: "\(request.title) did not play",
          message: failure,
          actionTitle: "Close",
          action: { dismiss() }
        )
      } else {
        StartingPlayback(request: request).transition(.opacity)
      }
    }
    .animation(reduceMotion ? nil : Motion.contentFade, value: stream != nil)
    .task { await start() }
    .onDisappear { stop() }
  }

  private func start() async {
    do {
      let started = try await ActiveStream.start(request, on: connection)
      if Task.isCancelled {
        started.stopOutsideTask(on: connection)
        return
      }
      stream = started
      started.player.play()
      Task { await started.attachArtwork(on: connection) }
      guard let playbackFailure = await started.failureAfterReportingProgress(on: connection) else { return }
      stream = nil
      failure = playbackFailure
      await started.stop(on: connection)
    } catch is CancellationError {
      return
    } catch {
      failure = error.localizedDescription
    }
  }

  private func stop() {
    guard let stream else { return }
    stream.player.pause()
    stream.stopOutsideTask(on: connection)
  }
}

@MainActor
private struct StartingPlayback: View {
  let request: PlaybackRequest

  var body: some View {
    ZStack {
      RemoteImage(path: request.artworkPath) { Color.black }
        .blur(radius: 60)
        .opacity(0.35)
        .ignoresSafeArea()
      VStack(spacing: Spacing.medium) {
        ProgressView().padding(.bottom, Spacing.medium)
        Text(request.title)
          .font(.title3)
          .multilineTextAlignment(.center)
        if let subtitle = request.subtitle {
          Text(subtitle)
            .font(.body)
            .foregroundStyle(.secondary)
        }
      }
      .frame(maxWidth: 1200)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Starting \(request.title)")
    }
  }
}

@MainActor
struct ActiveStream {
  let request: PlaybackRequest
  let session: StreamSession
  let player: AVPlayer

  static func start(_ request: PlaybackRequest, on connection: ServerConnection) async throws -> ActiveStream {
    let started: StreamStart = try await startSession(for: request, on: connection)
    guard let url = connection.url(for: started.session.playlist) else { throw ServerError.notConfigured }
    do {
      try await waitForPlaylist(started.session, on: connection)
    } catch {
      ActiveStream(request: request, session: started.session, player: AVPlayer()).stopOutsideTask(on: connection)
      throw error
    }
    let item = AVPlayerItem(url: url)
    item.externalMetadata = metadata(for: request)
    return ActiveStream(request: request, session: started.session, player: AVPlayer(playerItem: item))
  }

  func failureAfterReportingProgress(on connection: ServerConnection) async -> String? {
    var secondsWatched = 0
    while !Task.isCancelled {
      if player.currentItem?.status == .failed {
        return player.currentItem?.error?.localizedDescription ?? "The stream stopped."
      }
      try? await Task.sleep(for: .seconds(1))
      secondsWatched += 1
      if secondsWatched.isMultiple(of: ActiveStream.reportEverySeconds), !Task.isCancelled { await reportProgress(on: connection) }
    }
    return nil
  }

  func attachArtwork(on connection: ServerConnection) async {
    guard let path = request.artworkPath, let item = player.currentItem else { return }
    guard let data = try? await connection.imageData(for: path) else { return }
    let encoding = Task.detached { (UIImage(data: data) ?? WebPImage.decoded(from: data))?.jpegData(compressionQuality: 0.85) }
    guard let jpeg = await encoding.value else { return }
    let artwork = ActiveStream.metadataItem(.commonIdentifierArtwork, value: jpeg as NSData)
    artwork.dataType = kCMMetadataBaseDataType_JPEG as String
    item.externalMetadata += [artwork]
  }

  private func reportProgress(on connection: ServerConnection) async {
    guard case .recording = request.source else { return }
    await savePosition(on: connection)
    let _: Acknowledgement? = try? await connection.send("POST", "/api/play/\(session.id)/heartbeat")
  }

  private static let reportEverySeconds = 10

  func stopOutsideTask(on connection: ServerConnection) {
    Task { await stop(on: connection) }
  }

  func stop(on connection: ServerConnection) async {
    switch request.source {
    case .live:
      let _: Acknowledgement? = try? await connection.send("DELETE", "/api/live/\(session.id)")
    case .recording:
      await savePosition(on: connection)
      let _: Acknowledgement? = try? await connection.send("DELETE", "/api/play/\(session.id)")
    }
  }

  private func savePosition(on connection: ServerConnection) async {
    guard case .recording(let id, _) = request.source else { return }
    let played = player.currentTime().seconds
    guard played.isFinite, played > 1 else { return }
    let seconds = (session.offset ?? 0) + played
    let _: Acknowledgement? = try? await connection.send("POST", "/api/recordings/\(id)/position", body: ["seconds": seconds])
  }

  private static func startSession(for request: PlaybackRequest, on connection: ServerConnection) async throws -> StreamStart {
    switch request.source {
    case .live(let channelId):
      return try await connection.send("POST", "/api/live", body: ["channel_id": channelId, "client_token": clientToken])
    case .recording(let id, let fromBeginning):
      var body: [String: Any] = ["player": "tvos", "client_token": clientToken]
      if fromBeginning { body["offset"] = 0 }
      return try await connection.send("POST", "/api/recordings/\(id)/play", body: body)
    }
  }

  private static func waitForPlaylist(_ session: StreamSession, on connection: ServerConnection) async throws {
    for _ in 0..<playlistAttempts {
      if await connection.isReachable(session.playlist) { return }
      try Task.checkCancellation()
    }
    throw ServerError.refused("The stream did not start. Try again.")
  }

  private static let playlistAttempts = 4

  private static func metadata(for request: PlaybackRequest) -> [AVMetadataItem] {
    let texts: [(AVMetadataIdentifier, String?)] = [
      (.commonIdentifierTitle, request.title),
      (.iTunesMetadataTrackSubTitle, request.subtitle),
      (.commonIdentifierDescription, request.summary)
    ]
    return texts.compactMap { identifier, text in
      text.map { metadataItem(identifier, value: $0 as NSString) }
    }
  }

  private static func metadataItem(_ identifier: AVMetadataIdentifier, value: NSCopying & NSObjectProtocol) -> AVMutableMetadataItem {
    let item = AVMutableMetadataItem()
    item.identifier = identifier
    item.value = value
    item.extendedLanguageTag = "und"
    return item
  }

  private static let clientToken: String = {
    let stored = UserDefaults.standard.string(forKey: "client-token") ?? UUID().uuidString
    UserDefaults.standard.set(stored, forKey: "client-token")
    return stored
  }()
}

private struct PlayerController: UIViewControllerRepresentable {
  let player: AVPlayer

  func makeUIViewController(context: Context) -> AVPlayerViewController {
    let controller = AVPlayerViewController()
    controller.player = player
    return controller
  }

  func updateUIViewController(_ controller: AVPlayerViewController, context: Context) {
    if controller.player !== player { controller.player = player }
  }
}
