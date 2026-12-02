import SwiftUI

@MainActor
struct LiveGridSkeleton: View {
  let columns: [GridItem]

  var body: some View {
    LazyVGrid(columns: columns, alignment: .leading, spacing: Spacing.gridRow) {
      ForEach(0..<8, id: \.self) { _ in
        VStack(alignment: .leading, spacing: Spacing.medium) {
          SkeletonBlock(size: CardSize.landscape)
          VStack(alignment: .leading, spacing: Spacing.hairline) {
            SkeletonText(font: .callout.weight(.semibold), width: 300)
            SkeletonText(font: .caption, width: 220)
            SkeletonText(font: .caption, width: 180)
          }
          .frame(width: CardSize.landscape.width, alignment: .leading)
        }
      }
    }
    .skeletonScreen(label: "Loading channels")
  }
}

@MainActor
struct ShelvesSkeleton: View {
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Spacing.medium) {
        ForEach(0..<2, id: \.self) { _ in shelf }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, Spacing.medium)
      .skeletonScreen(label: "Loading recordings")
    }
    .scrollDisabled(true)
    .scrollClipDisabled()
  }

  private var shelf: some View {
    VStack(alignment: .leading, spacing: 0) {
      SkeletonText(font: .headline, width: 180)
      HStack(alignment: .top, spacing: Spacing.gridColumn) {
        ForEach(0..<6, id: \.self) { _ in SkeletonBlock(size: CardSize.poster) }
      }
      .padding(.vertical, Spacing.large)
    }
  }
}

@MainActor
struct ShowSkeleton: View {
  var body: some View {
    HStack(alignment: .top, spacing: Spacing.section) {
      summary
      episodes
    }
    .padding(.top, Spacing.medium)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Loading episodes")
    .transition(.opacity)
  }

  private var summary: some View {
    VStack(alignment: .leading, spacing: Spacing.tight) {
      SkeletonBlock(size: CardSize.showPoster, radius: Corner.card * 1.5)
        .padding(.bottom, Spacing.medium)
      SkeletonText(font: .title3, width: 320)
      SkeletonText(font: .body, width: 240)
    }
    .frame(width: CardSize.showPoster.width, alignment: .leading)
    .modifier(Shimmer())
  }

  private var episodes: some View {
    List {
      Section {
        ForEach(0..<4, id: \.self) { _ in
          Button {} label: { row }.disabled(true)
        }
      } header: {
        SkeletonText(font: .headline, width: 220)
      }
    }
  }

  private var row: some View {
    HStack(alignment: .center, spacing: Spacing.large) {
      SkeletonBlock(size: CardSize.thumbnail, radius: Corner.thumbnail)
      VStack(alignment: .leading, spacing: Spacing.hairline) {
        SkeletonText(font: .callout.weight(.semibold), width: 420)
        SkeletonText(font: .caption, width: 260)
        SkeletonText(font: .caption, width: 700).padding(.top, Spacing.hairline)
      }
      Spacer(minLength: 0)
    }
    .padding(.vertical, Spacing.small)
    .modifier(Shimmer())
  }
}

@MainActor
struct SkeletonBlock: View {
  let size: CGSize
  var radius: CGFloat = Corner.card

  var body: some View {
    RoundedRectangle(cornerRadius: radius, style: .continuous)
      .fill(Palette.surface)
      .frame(size)
  }
}

@MainActor
private struct SkeletonText: View {
  let font: Font
  let width: CGFloat

  var body: some View {
    Text(verbatim: "Xg")
      .font(font)
      .lineLimit(1)
      .hidden()
      .frame(width: width, alignment: .leading)
      .background {
        RoundedRectangle(cornerRadius: 8, style: .continuous)
          .fill(Palette.surface)
          .padding(.vertical, 6)
      }
  }
}

@MainActor
private struct Shimmer: ViewModifier {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var hasSwept = false

  func body(content: Content) -> some View {
    if reduceMotion {
      content
    } else {
      content
        .overlay { sweep.mask(content) }
        .onAppear { hasSwept = true }
    }
  }

  private var sweep: some View {
    GeometryReader { proxy in
      LinearGradient(
        colors: [.clear, .white.opacity(0.09), .clear],
        startPoint: .leading,
        endPoint: .trailing
      )
      .frame(width: proxy.size.width * 0.6)
      .offset(x: hasSwept ? proxy.size.width : -proxy.size.width * 0.6)
      .animation(.linear(duration: 1.6).repeatForever(autoreverses: false), value: hasSwept)
    }
    .allowsHitTesting(false)
  }
}

private extension View {
  @MainActor
  func skeletonScreen(label: String) -> some View {
    modifier(Shimmer())
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
      .transition(.opacity)
  }
}
