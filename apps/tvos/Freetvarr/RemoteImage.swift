import SwiftUI
import UIKit
import libwebp

@MainActor
struct RemoteImage<Placeholder: View>: View {
  let path: String?
  var contentMode: ContentMode = .fill
  @ViewBuilder let placeholder: () -> Placeholder

  @Environment(ServerConnection.self) private var connection
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var arrived: ArrivedImage?

  var body: some View {
    Color.clear
      .overlay { placeholder().opacity(shownImage == nil ? 1 : 0) }
      .overlay {
        if let shownImage {
          Image(uiImage: shownImage)
            .resizable()
            .aspectRatio(contentMode: contentMode)
            .transition(.opacity)
        }
      }
      .clipped()
      .accessibilityHidden(true)
      .task(id: path) { await load() }
  }

  private var shownImage: UIImage? {
    guard let path else { return nil }
    if let arrived, arrived.path == path { return arrived.image }
    return ImageMemory.shared.image(for: cacheKey(path))
  }

  private func load() async {
    guard let path, ImageMemory.shared.image(for: cacheKey(path)) == nil else { return }
    guard let data = try? await connection.imageData(for: path) else { return }
    let decoding = Task.detached { UIImage(data: data) ?? WebPImage.decoded(from: data) }
    guard let image = await decoding.value, !Task.isCancelled else { return }
    withAnimation(reduceMotion ? nil : Motion.imageFade) {
      arrived = ArrivedImage(path: path, image: image)
    }
    ImageMemory.shared.store(image, for: cacheKey(path))
  }

  private func cacheKey(_ path: String) -> String { "\(connection.address)\(path)" }
}

private struct ArrivedImage {
  let path: String
  let image: UIImage
}

enum WebPImage {
  static func decoded(from data: Data) -> UIImage? {
    var width: Int32 = 0
    var height: Int32 = 0
    let pixels = data.withUnsafeBytes { bytes in
      WebPDecodeRGBA(bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count, &width, &height)
    }
    guard let pixels, width > 0, height > 0 else { return nil }
    let provider = CGDataProvider(dataInfo: nil, data: pixels, size: Int(width) * Int(height) * 4) { _, pointer, _ in
      WebPFree(UnsafeMutableRawPointer(mutating: pointer))
    }
    guard let provider, let image = CGImage(
      width: Int(width),
      height: Int(height),
      bitsPerComponent: 8,
      bitsPerPixel: 32,
      bytesPerRow: Int(width) * 4,
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue),
      provider: provider,
      decode: nil,
      shouldInterpolate: true,
      intent: .defaultIntent
    ) else { return nil }
    return UIImage(cgImage: image)
  }
}

final class ImageMemory {
  static let shared = ImageMemory()

  private let cache: NSCache<NSString, UIImage> = {
    let cache = NSCache<NSString, UIImage>()
    cache.totalCostLimit = 150 * 1024 * 1024
    return cache
  }()

  func image(for key: String) -> UIImage? { cache.object(forKey: key as NSString) }

  func store(_ image: UIImage, for key: String) {
    cache.setObject(image, forKey: key as NSString, cost: ImageMemory.decodedBytes(of: image))
  }

  private static func decodedBytes(of image: UIImage) -> Int {
    guard let cgImage = image.cgImage else { return 1 }
    return cgImage.bytesPerRow * cgImage.height
  }
}
