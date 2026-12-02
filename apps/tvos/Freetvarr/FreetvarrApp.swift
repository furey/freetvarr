import SwiftUI

@main
@MainActor
struct FreetvarrApp: App {
  @State private var connection = ServerConnection()

  var body: some Scene {
    WindowGroup {
      RootView(launchScreen: LaunchScreen.fromLaunchArguments())
        .environment(connection)
        .preferredColorScheme(.dark)
    }
  }
}

@MainActor
struct RootView: View {
  @Environment(ServerConnection.self) private var connection
  @State private var selectedTab: AppTab
  @State private var libraryPath: [LibraryRoute]
  @State private var playback: PlaybackRequest?
  private let showsSetup: Bool

  init(launchScreen: LaunchScreen) {
    _selectedTab = State(initialValue: launchScreen.tab)
    _libraryPath = State(initialValue: launchScreen.libraryPath)
    _playback = State(initialValue: launchScreen.playback)
    showsSetup = launchScreen == .setup
  }

  var body: some View {
    Group {
      if connection.isConfigured && !showsSetup {
        tabs
      } else {
        SetupView(mode: .firstRun)
      }
    }
    .screenBackground()
  }

  private var tabs: some View {
    TabView(selection: $selectedTab) {
      LiveView(playback: $playback)
        .tabItem { Text("Live") }
        .tag(AppTab.live)
      RecordingsView(path: $libraryPath, playback: $playback)
        .tabItem { Text("Recordings") }
        .tag(AppTab.recordings)
      SetupView(mode: .settings)
        .tabItem { Text("Settings") }
        .tag(AppTab.settings)
    }
    .fullScreenCover(item: $playback) { request in
      PlayerScreen(request: request)
    }
  }
}

enum AppTab: Hashable {
  case live, recordings, settings
}

enum LibraryRoute: Hashable {
  case show(key: String)
}

enum LaunchScreen: Equatable {
  static let focusesContent = UserDefaults.standard.bool(forKey: "focusContent")

  case live
  case recordings
  case settings
  case setup
  case show(key: String)
  case play(recordingId: String)
  case watch(channelId: String)

  static func fromLaunchArguments() -> LaunchScreen {
    let value = UserDefaults.standard.string(forKey: "screen") ?? "live"
    if value.hasPrefix("show:") { return .show(key: String(value.dropFirst(5))) }
    if value.hasPrefix("play:") { return .play(recordingId: String(value.dropFirst(5))) }
    if value.hasPrefix("watch:") { return .watch(channelId: String(value.dropFirst(6))) }
    switch value {
    case "recordings": return .recordings
    case "settings": return .settings
    case "setup": return .setup
    default: return .live
    }
  }

  var tab: AppTab {
    switch self {
    case .live, .setup, .watch: return .live
    case .recordings, .show, .play: return .recordings
    case .settings: return .settings
    }
  }

  var libraryPath: [LibraryRoute] {
    if case .show(let key) = self { return [.show(key: key)] }
    return []
  }

  var playback: PlaybackRequest? {
    switch self {
    case .play(let recordingId):
      return PlaybackRequest(source: .recording(id: recordingId, fromBeginning: false), title: "Recording")
    case .watch(let channelId):
      return PlaybackRequest(source: .live(channelId: channelId), title: "Live TV")
    default:
      return nil
    }
  }
}
