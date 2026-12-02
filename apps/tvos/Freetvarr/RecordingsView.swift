import SwiftUI

@MainActor
struct RecordingsView: View {
  @Binding var path: [LibraryRoute]
  @Binding var playback: PlaybackRequest?

  @Environment(ServerConnection.self) private var connection
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var shows: [ShowSummary] = []
  @State private var failure: String?
  @State private var hasLoaded = false

  var body: some View {
    NavigationStack(path: $path) {
      content
        .screenBackground()
        .animation(reduceMotion ? nil : Motion.contentFade, value: hasLoaded)
        .navigationDestination(for: LibraryRoute.self) { route in
          switch route {
          case .show(let key): ShowView(showKey: key, playback: $playback)
          }
        }
    }
    .task(id: connection.address) { await load() }
  }

  @ViewBuilder
  private var content: some View {
    if let failure, shows.isEmpty {
      LoadFailure(message: failure, retry: load)
    } else if !hasLoaded {
      ShelvesSkeleton()
    } else if shows.isEmpty {
      ScreenMessage(
        symbol: "film.stack",
        title: "No recordings yet",
        message: "Set a programme to record in Freetvarr. Finished recordings show here."
      )
    } else {
      shelves
    }
  }

  private var shelves: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Spacing.medium) {
        PosterShelf(title: "Series", shows: shows.filter { !$0.isFilm }, markWatched: markWatched)
        PosterShelf(title: "Films", shows: shows.filter(\.isFilm), markWatched: markWatched)
      }
      .padding(.top, Spacing.medium)
    }
    .scrollClipDisabled()
    .transition(.opacity)
  }

  private func markWatched(_ show: ShowSummary, _ watched: Bool) async {
    let _: Acknowledgement? = try? await connection.send("POST", "/api/library/shows/\(show.encodedKey)/watched", body: ["watched": watched])
    await load()
  }

  private func load() async {
    do {
      let library: LibraryShows = try await connection.get("/api/library/shows")
      shows = library.shows.filter { $0.counts.total > 0 }
      failure = nil
    } catch is CancellationError {
      return
    } catch {
      failure = error.localizedDescription
    }
    hasLoaded = true
  }
}

@MainActor
private struct PosterShelf: View {
  let title: String
  let shows: [ShowSummary]
  let markWatched: (ShowSummary, Bool) async -> Void

  @FocusState private var focusedShow: String?

  var body: some View {
    if !shows.isEmpty {
      VStack(alignment: .leading, spacing: 0) {
        Text(title)
          .font(.headline)
          .accessibilityAddTraits(.isHeader)
        ScrollView(.horizontal) {
          LazyHStack(alignment: .top, spacing: Spacing.gridColumn) {
            ForEach(shows) { show in
              NavigationLink(value: LibraryRoute.show(key: show.key)) {
                PosterCard(show: show)
              }
              .buttonStyle(.borderless)
              .focused($focusedShow, equals: show.id)
              .contextMenu { watchedActions(for: show) }
            }
          }
          .padding(.vertical, Spacing.large)
        }
        .scrollClipDisabled()
      }
      .focusSection()
      .onAppear(perform: focusFirstShowWhenAsked)
    }
  }

  @ViewBuilder
  private func watchedActions(for show: ShowSummary) -> some View {
    if show.counts.unwatched > 0 {
      Button("Mark as watched", systemImage: "checkmark.circle") { Task { await markWatched(show, true) } }
    }
    if show.counts.unwatched < show.counts.total {
      Button("Mark as unwatched", systemImage: "circle") { Task { await markWatched(show, false) } }
    }
  }

  private func focusFirstShowWhenAsked() {
    guard LaunchScreen.focusesContent, title == "Series" else { return }
    focusedShow = shows.first?.id
  }
}

@MainActor
private struct PosterCard: View {
  let show: ShowSummary

  var body: some View {
    RemoteImage(path: posterPath(show.poster)) { PosterPlaceholder(title: show.title) }
      .overlay(alignment: .topTrailing) {
        if show.counts.unwatched > 0 {
          CountBadge(count: show.counts.unwatched).padding(Spacing.small)
        }
      }
      .frame(CardSize.poster)
      .cardShape()
      .hoverEffect(.highlight)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(show.spokenSummary)
  }
}

@MainActor
private struct PosterPlaceholder: View {
  let title: String

  var body: some View {
    ZStack {
      Palette.surfaceRaised
      Text(title)
        .font(.callout.weight(.semibold))
        .multilineTextAlignment(.center)
        .padding(Spacing.medium)
    }
  }
}

@MainActor
struct ShowView: View {
  let showKey: String
  @Binding var playback: PlaybackRequest?

  @Environment(ServerConnection.self) private var connection
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var show: ShowDetail?
  @State private var failure: String?

  var body: some View {
    ZStack {
      if let show {
        ShowDetailLayout(show: show, playback: $playback).transition(.opacity)
      } else if let failure {
        LoadFailure(message: failure, retry: load)
      } else {
        ShowSkeleton()
      }
    }
    .background { ShowBackdrop(path: show?.image) }
    .animation(reduceMotion ? nil : Motion.contentFade, value: show?.key)
    .task(id: playback == nil) { await load() }
  }

  private func load() async {
    do {
      let encodedKey = showKey.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? showKey
      show = try await connection.get("/api/library/shows/\(encodedKey)")
      failure = nil
    } catch is CancellationError {
      return
    } catch {
      failure = error.localizedDescription
    }
  }
}

@MainActor
private struct ShowBackdrop: View {
  let path: String?

  var body: some View {
    ZStack {
      Palette.background
      RemoteImage(path: path) { Color.clear }
        .blur(radius: 90)
        .opacity(0.32)
      LinearGradient(colors: [.clear, Palette.background], startPoint: .top, endPoint: .bottom)
    }
    .ignoresSafeArea()
    .accessibilityHidden(true)
  }
}

@MainActor
private struct ShowDetailLayout: View {
  let show: ShowDetail
  @Binding var playback: PlaybackRequest?

  @FocusState private var focusedEpisode: String?

  var body: some View {
    HStack(alignment: .top, spacing: Spacing.section) {
      summary
      episodes
    }
    .padding(.top, Spacing.medium)
  }

  private var summary: some View {
    VStack(alignment: .leading, spacing: Spacing.tight) {
      RemoteImage(path: posterPath(show.poster)) { PosterPlaceholder(title: show.title) }
        .frame(CardSize.showPoster)
        .cardShape(Corner.card * 1.5)
        .padding(.bottom, Spacing.medium)
      Text(show.title)
        .font(.title3)
        .lineLimit(2)
        .accessibilityAddTraits(.isHeader)
      Text(countsLabel)
        .font(.body)
        .foregroundStyle(.secondary)
    }
    .frame(width: CardSize.showPoster.width, alignment: .leading)
  }

  private var episodes: some View {
    List {
      ForEach(playableSeasons) { season in
        Section {
          ForEach(season.playableEpisodes) { episode in
            Button {
              playback = .recording(episode, in: show)
            } label: {
              EpisodeRow(episode: episode)
            }
            .focused($focusedEpisode, equals: episode.id)
            .contextMenu {
              Button("Play from the beginning", systemImage: "arrow.counterclockwise") {
                playback = .recording(episode, in: show, fromBeginning: true)
              }
            }
          }
        } header: {
          Text(season.heading).font(.headline)
        }
      }
    }
    .focusSection()
    .onAppear(perform: focusFirstEpisodeWhenAsked)
  }

  private func focusFirstEpisodeWhenAsked() {
    guard LaunchScreen.focusesContent else { return }
    focusedEpisode = playableSeasons.first?.playableEpisodes.first?.id
  }

  private var playableSeasons: [Season] { show.seasons.filter { !$0.playableEpisodes.isEmpty } }

  private var countsLabel: String {
    let episodes = playableSeasons.flatMap(\.playableEpisodes)
    let unwatched = episodes.filter { $0.watched != true }.count
    let total = episodes.count == 1 ? "1 recording" : "\(episodes.count) recordings"
    return unwatched > 0 ? "\(total) · \(unwatched) unwatched" : total
  }
}

@MainActor
private struct EpisodeRow: View {
  let episode: Episode

  var body: some View {
    HStack(alignment: .center, spacing: Spacing.large) {
      thumbnail
      VStack(alignment: .leading, spacing: Spacing.hairline) {
        Text(episode.heading)
          .font(.callout.weight(.semibold))
          .lineLimit(1)
        Text(detailLine)
          .font(.caption)
          .foregroundStyle(.secondary)
          .lineLimit(1)
        if let synopsis = episode.synopsis, !synopsis.isEmpty {
          Text(synopsis)
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(2)
            .padding(.top, Spacing.hairline)
        }
      }
      Spacer(minLength: 0)
    }
    .padding(.vertical, Spacing.small)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spokenSummary)
  }

  private var thumbnail: some View {
    RemoteImage(path: episode.image) { Palette.surfaceRaised }
      .overlay { if unfinishedFraction != nil { BottomScrim() } }
      .overlay(alignment: .bottom) {
        if let unfinishedFraction {
          ProgressLine(fraction: unfinishedFraction).padding(Spacing.small)
        }
      }
      .overlay(alignment: .topTrailing) {
        if episode.watched == true {
          Image(systemName: "checkmark.circle.fill")
            .font(.caption)
            .symbolRenderingMode(.palette)
            .foregroundStyle(Palette.onAccent, Palette.accent)
            .padding(Spacing.tight)
        }
      }
      .frame(CardSize.thumbnail)
      .cardShape(Corner.thumbnail)
  }

  private var unfinishedFraction: Double? {
    episode.watched == true ? nil : episode.watchedFraction
  }

  private var detailLine: String {
    [episode.numberLabel, episode.minutesLabel, stateLabel].compactMap { $0 }.joined(separator: " · ")
  }

  private var stateLabel: String? {
    if episode.watched == true { return "Watched" }
    guard let remaining = episode.minutesLeftLabel else { return nil }
    return remaining
  }

  private var spokenSummary: String {
    [episode.heading, detailLine, episode.synopsis].compactMap { $0 }.joined(separator: ". ")
  }
}

func posterPath(_ path: String?) -> String? {
  guard let path else { return nil }
  return path.contains("w=") ? path : "\(path)&w=768"
}
