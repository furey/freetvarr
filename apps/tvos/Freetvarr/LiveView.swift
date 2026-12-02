import SwiftUI

@MainActor
struct LiveView: View {
  @Binding var playback: PlaybackRequest?

  @Environment(ServerConnection.self) private var connection
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var channels: [ChannelOnAir] = []
  @State private var failure: String?
  @State private var hasLoaded = false
  @FocusState private var focusedChannel: String?

  private let columns = Array(
    repeating: GridItem(.fixed(CardSize.landscape.width), spacing: Spacing.gridColumn),
    count: 4
  )

  var body: some View {
    ScrollView {
      content
        .padding(.top, Spacing.medium)
        .padding(.bottom, Spacing.section)
    }
    .scrollClipDisabled()
    .screenBackground()
    .animation(reduceMotion ? nil : Motion.contentFade, value: hasLoaded)
    .task(id: connection.address) { await refreshEveryMinute() }
  }

  @ViewBuilder
  private var content: some View {
    if let failure, channels.isEmpty {
      LoadFailure(message: failure, retry: load).containerRelativeFrame(.vertical)
    } else if !hasLoaded {
      LiveGridSkeleton(columns: columns)
    } else if channels.isEmpty {
      ScreenMessage(
        symbol: "tv",
        title: "No channels yet",
        message: "Finish the TVHeadend setup in Freetvarr, then come back here."
      )
      .containerRelativeFrame(.vertical)
    } else {
      grid
    }
  }

  private var grid: some View {
    LazyVGrid(columns: columns, alignment: .leading, spacing: Spacing.gridRow) {
      ForEach(channels) { entry in
        Button {
          playback = .live(entry)
        } label: {
          ChannelCard(entry: entry, nowMs: connection.serverNowMs)
        }
        .buttonStyle(.borderless)
        .focused($focusedChannel, equals: entry.id)
      }
    }
    .focusSection()
    .defaultFocus($focusedChannel, channels.first?.id)
    .transition(.opacity)
    .onAppear(perform: focusFirstChannelWhenAsked)
  }

  private func focusFirstChannelWhenAsked() {
    guard LaunchScreen.focusesContent else { return }
    focusedChannel = channels.first?.id
  }

  private func refreshEveryMinute() async {
    while !Task.isCancelled {
      await load()
      try? await Task.sleep(for: .seconds(60))
    }
  }

  private func load() async {
    do {
      let guide: GuideDay = try await connection.get("/api/epg/guide?day=0")
      channels = onAir(in: guide, nowMs: connection.serverNowMs)
      failure = nil
    } catch is CancellationError {
      return
    } catch {
      failure = error.localizedDescription
    }
    hasLoaded = true
  }

  private func onAir(in guide: GuideDay, nowMs: Double) -> [ChannelOnAir] {
    let hiddenIds = Set(guide.hiddenIds)
    return guide.channels
      .filter { $0.hidden != true && $0.radio != true && !hiddenIds.contains($0.id) }
      .map { channel in
        let programmes = (guide.programs[channel.id] ?? []).sorted { $0.start < $1.start }
        return ChannelOnAir(
          channel: channel,
          now: programmes.first { $0.isOnAir(atMs: nowMs) },
          next: programmes.first { $0.start > nowMs }
        )
      }
  }
}

@MainActor
private struct ChannelCard: View {
  let entry: ChannelOnAir
  let nowMs: Double

  var body: some View {
    VStack(alignment: .leading, spacing: Spacing.medium) {
      ChannelArtwork(entry: entry, fraction: fraction)
        .hoverEffect(.highlight)
      VStack(alignment: .leading, spacing: Spacing.hairline) {
        Text(entry.now?.title ?? "No guide information")
          .font(.callout.weight(.semibold))
          .foregroundStyle(.primary)
        Text(timesLabel)
          .font(.caption)
          .foregroundStyle(.secondary)
        Text(entry.next.map { "Next: \($0.title)" } ?? " ")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
      .lineLimit(1)
      .frame(width: CardSize.landscape.width, alignment: .leading)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spokenSummary)
  }

  private var fraction: Double? { entry.now?.progress(atMs: nowMs) }

  private var timesLabel: String {
    guard let now = entry.now else { return " " }
    return "\(clockTime(now.start)) – \(clockTime(now.end))"
  }

  private var spokenSummary: String {
    let playing = entry.now.map { "\($0.title), \(clockTime($0.start)) to \(clockTime($0.end))" } ?? "No guide information"
    let progress = fraction.map { "\(Int(($0 * 100).rounded())) percent through" }
    let next = entry.next.map { "Next: \($0.title)" }
    return ["Channel \(entry.channelLabel)", playing, progress, next].compactMap { $0 }.joined(separator: ". ")
  }

  private func clockTime(_ ms: Double) -> String {
    Date(timeIntervalSince1970: ms / 1000).formatted(date: .omitted, time: .shortened)
  }
}

@MainActor
private struct ChannelArtwork: View {
  let entry: ChannelOnAir
  let fraction: Double?

  var body: some View {
    RemoteImage(path: entry.now?.imagePath) { Palette.surfaceRaised }
      .overlay { BottomScrim() }
      .overlay(alignment: .bottomLeading) { caption }
      .frame(CardSize.landscape)
      .cardShape()
  }

  private var caption: some View {
    VStack(alignment: .leading, spacing: Spacing.small) {
      HStack(spacing: Spacing.small) {
        RemoteImage(path: entry.channel.logoPath, contentMode: .fit) { Color.clear }
          .frame(CardSize.channelLogo)
        Text(entry.channelLabel)
          .font(.caption.weight(.semibold))
          .foregroundStyle(.white)
          .lineLimit(1)
      }
      if let fraction {
        ProgressLine(fraction: fraction, tint: Palette.live)
      }
    }
    .padding(Spacing.medium)
  }
}
