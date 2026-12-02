import SwiftUI

enum Palette {
  static let background = Color(hex: 0x0b1117)
  static let surface = Color(hex: 0x141c24)
  static let surfaceRaised = Color(hex: 0x1c2630)
  static let accent = Color(hex: 0x5ce1c6)
  static let onAccent = Color(hex: 0x04201a)
  static let live = Color(hex: 0xff4d4f)
  static let success = Color(hex: 0x3dd68c)
  static let warning = Color(hex: 0xffb547)
  static let brandChips = [Color(hex: 0x3ba4ff), Color(hex: 0xf28c28), Color(hex: 0xf5c542)]
}

enum Spacing {
  static let hairline: CGFloat = 4
  static let tight: CGFloat = 8
  static let small: CGFloat = 12
  static let medium: CGFloat = 20
  static let large: CGFloat = 40
  static let section: CGFloat = 60
  static let gridColumn: CGFloat = 40
  static let gridRow: CGFloat = 60
}

enum CardSize {
  static let landscape = CGSize(width: 410, height: 231)
  static let poster = CGSize(width: 260, height: 390)
  static let showPoster = CGSize(width: 400, height: 600)
  static let thumbnail = CGSize(width: 284, height: 160)
  static let channelLogo = CGSize(width: 84, height: 48)
}

enum Corner {
  static let card: CGFloat = 12
  static let thumbnail: CGFloat = 10
}

enum Motion {
  static let imageFade = Animation.easeOut(duration: 0.3)
  static let contentFade = Animation.easeInOut(duration: 0.35)
  static let minimumBusy = Duration.milliseconds(800)
}

extension Color {
  init(hex: UInt32) {
    self.init(
      red: Double((hex >> 16) & 0xff) / 255,
      green: Double((hex >> 8) & 0xff) / 255,
      blue: Double(hex & 0xff) / 255
    )
  }
}

extension View {
  func frame(_ size: CGSize) -> some View {
    frame(width: size.width, height: size.height)
  }

  func cardShape(_ radius: CGFloat = Corner.card) -> some View {
    clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
  }

  func screenBackground() -> some View {
    background(Palette.background.ignoresSafeArea())
  }
}

@MainActor
struct BottomScrim: View {
  var body: some View {
    LinearGradient(
      stops: [
        .init(color: .clear, location: 0.35),
        .init(color: .black.opacity(0.55), location: 0.75),
        .init(color: .black.opacity(0.85), location: 1)
      ],
      startPoint: .top,
      endPoint: .bottom
    )
    .accessibilityHidden(true)
  }
}

@MainActor
struct ProgressLine: View {
  let fraction: Double
  var tint: Color = Palette.accent

  var body: some View {
    GeometryReader { proxy in
      ZStack(alignment: .leading) {
        Capsule().fill(.white.opacity(0.28))
        Capsule().fill(tint).frame(width: max(proxy.size.width * fraction, 6))
      }
    }
    .frame(height: 6)
    .accessibilityHidden(true)
  }
}

@MainActor
struct CountBadge: View {
  let count: Int

  var body: some View {
    Text("\(count)")
      .font(.caption2.weight(.bold))
      .monospacedDigit()
      .foregroundStyle(Palette.onAccent)
      .padding(.horizontal, 14)
      .padding(.vertical, 6)
      .background(Palette.accent, in: Capsule())
      .accessibilityHidden(true)
  }
}

@MainActor
struct BrandChips: View {
  var chipWidth: CGFloat = 64

  var body: some View {
    HStack(spacing: chipWidth * 0.375) {
      ForEach(Palette.brandChips.indices, id: \.self) { index in
        RoundedRectangle(cornerRadius: chipWidth * 0.125, style: .continuous)
          .fill(Palette.brandChips[index])
          .frame(width: chipWidth, height: chipWidth * 0.75)
      }
    }
    .accessibilityHidden(true)
  }
}

@MainActor
struct ScreenMessage: View {
  let symbol: String
  let title: String
  let message: String
  var actionTitle: String?
  var action: (() async -> Void)?

  var body: some View {
    VStack(spacing: Spacing.medium) {
      Image(systemName: symbol)
        .font(.system(size: 96, weight: .regular))
        .foregroundStyle(.tertiary)
        .padding(.bottom, Spacing.small)
        .accessibilityHidden(true)
      Text(title)
        .font(.title3)
        .multilineTextAlignment(.center)
      Text(message)
        .font(.body)
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
        .frame(maxWidth: 1000)
      if let actionTitle, let action {
        Button(actionTitle) { Task { await action() } }
          .padding(.top, Spacing.medium)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .transition(.opacity)
  }
}

@MainActor
struct LoadFailure: View {
  let message: String
  let retry: () async -> Void

  var body: some View {
    ScreenMessage(
      symbol: "wifi.exclamationmark",
      title: "Freetvarr did not answer",
      message: message,
      actionTitle: "Try again",
      action: retry
    )
  }
}
