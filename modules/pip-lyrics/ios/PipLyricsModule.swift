import ExpoModulesCore
import AVKit
import AVFoundation
import CoreMedia
import UIKit

private final class SampleBufferPiPView: UIView {
  override class var layerClass: AnyClass {
    AVSampleBufferDisplayLayer.self
  }

  var sampleLayer: AVSampleBufferDisplayLayer {
    layer as! AVSampleBufferDisplayLayer
  }
}

public class PipLyricsModule: Module, AVPictureInPictureControllerDelegate {
  private var pipView: SampleBufferPiPView?
  private var pipController: AVPictureInPictureController?
  private var isPipActive: Bool = false

  private var currentLine: String = ""
  private var nextLine: String = ""
  private var trackTitle: String = ""

  private var startPromise: Promise?
  private var frameCounter: Int64 = 0

  public func definition() -> ModuleDefinition {
    Name("PipLyrics")

    Function("isSupported") { () -> Bool in
      return AVPictureInPictureController.isPictureInPictureSupported()
    }

    AsyncFunction("startPiP") { (payload: [String: Any], promise: Promise) in
      DispatchQueue.main.async {
        guard AVPictureInPictureController.isPictureInPictureSupported() else {
          promise.resolve(false)
          return
        }

        self.applyPayload(payload)
        self.configureAudioSession()

        do {
          try self.ensurePiPController()
          self.renderLyricsFrame()

          guard let controller = self.pipController else {
            promise.resolve(false)
            return
          }

          if controller.isPictureInPictureActive {
            self.isPipActive = true
            promise.resolve(true)
            return
          }

          self.startPromise = promise
          controller.startPictureInPicture()
        } catch {
          promise.resolve(false)
        }
      }
    }

    Function("updateLyrics") { (payload: [String: Any]) in
      DispatchQueue.main.async {
        self.applyPayload(payload)
        if self.pipController != nil {
          self.renderLyricsFrame()
        }
      }
    }

    Function("stopPiP") {
      DispatchQueue.main.async {
        self.pipController?.stopPictureInPicture()
        self.isPipActive = false
      }
    }
  }

  private func applyPayload(_ payload: [String: Any]) {
    if let line = payload["currentLine"] as? String {
      self.currentLine = line
    }
    if let next = payload["nextLine"] as? String {
      self.nextLine = next
    }
    if let title = payload["title"] as? String {
      self.trackTitle = title
    }
  }

  private func configureAudioSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .moviePlayback, options: [.mixWithOthers])
    try? session.setActive(true, options: [])
  }

  private func ensurePiPController() throws {
    if pipController != nil { return }

    guard let window = findKeyWindow() else {
      throw NSError(domain: "PipLyrics", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active UIWindow"])
    }

    let view = SampleBufferPiPView(frame: CGRect(x: 0, y: 0, width: 640, height: 360))
    view.alpha = 0.01
    view.isUserInteractionEnabled = false
    window.addSubview(view)

    let layer = view.sampleLayer
    layer.videoGravity = .resizeAspect
    layer.backgroundColor = UIColor.black.cgColor

    let contentSource = AVPictureInPictureController.ContentSource(
      sampleBufferDisplayLayer: layer,
      playbackDelegate: self
    )

    let controller = AVPictureInPictureController(contentSource: contentSource)
    controller.delegate = self
    controller.canStartPictureInPictureAutomaticallyFromInline = true

    self.pipView = view
    self.pipController = controller
  }

  private func findKeyWindow() -> UIWindow? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    for scene in scenes {
      if let key = scene.windows.first(where: { $0.isKeyWindow }) {
        return key
      }
    }
    return scenes.first?.windows.first
  }

  private func renderLyricsFrame() {
    guard let view = pipView else { return }
    let layer = view.sampleLayer

    let size = CGSize(width: 640, height: 360)
    let renderer = UIGraphicsImageRenderer(size: size)

    let image = renderer.image { ctx in
      UIColor(red: 0.06, green: 0.06, blue: 0.08, alpha: 1.0).setFill()
      ctx.fill(CGRect(origin: .zero, size: size))

      let titleText = trackTitle.isEmpty ? "Metal-Lyrics" : trackTitle
      let titleAttrs: [NSAttributedString.Key: Any] = [
        .font: UIFont.systemFont(ofSize: 22, weight: .semibold),
        .foregroundColor: UIColor(white: 0.72, alpha: 1.0)
      ]
      NSString(string: titleText).draw(
        in: CGRect(x: 32, y: 28, width: size.width - 64, height: 34),
        withAttributes: titleAttrs
      )

      let currentText = currentLine.isEmpty ? "Waiting for synced lyrics..." : currentLine
      let currentAttrs: [NSAttributedString.Key: Any] = [
        .font: UIFont.boldSystemFont(ofSize: 38),
        .foregroundColor: UIColor.white
      ]
      NSString(string: currentText).draw(
        in: CGRect(x: 32, y: 92, width: size.width - 64, height: 150),
        withAttributes: currentAttrs
      )

      if !nextLine.isEmpty {
        let nextAttrs: [NSAttributedString.Key: Any] = [
          .font: UIFont.systemFont(ofSize: 26, weight: .medium),
          .foregroundColor: UIColor(white: 0.65, alpha: 1.0)
        ]
        NSString(string: nextLine).draw(
          in: CGRect(x: 32, y: 262, width: size.width - 64, height: 74),
          withAttributes: nextAttrs
        )
      }
    }

    guard let cgImage = image.cgImage,
          let pixelBuffer = makePixelBuffer(from: cgImage, size: size) else {
      return
    }

    var formatDescription: CMVideoFormatDescription?
    guard CMVideoFormatDescriptionCreateForImageBuffer(
      allocator: kCFAllocatorDefault,
      imageBuffer: pixelBuffer,
      formatDescriptionOut: &formatDescription
    ) == noErr, let desc = formatDescription else {
      return
    }

    frameCounter += 1
    var timing = CMSampleTimingInfo(
      duration: CMTime(value: 1, timescale: 30),
      presentationTimeStamp: CMTime(value: frameCounter, timescale: 30),
      decodeTimeStamp: .invalid
    )

    var sampleBuffer: CMSampleBuffer?
    guard CMSampleBufferCreateReadyWithImageBuffer(
      allocator: kCFAllocatorDefault,
      imageBuffer: pixelBuffer,
      formatDescription: desc,
      sampleTiming: &timing,
      sampleBufferOut: &sampleBuffer
    ) == noErr, let buffer = sampleBuffer else {
      return
    }

    if layer.status == .failed {
      layer.flush()
    }
    layer.enqueue(buffer)
  }

  private func makePixelBuffer(from cgImage: CGImage, size: CGSize) -> CVPixelBuffer? {
    let attrs: [CFString: Any] = [
      kCVPixelBufferCGImageCompatibilityKey: true,
      kCVPixelBufferCGBitnessContextCompatibilityKey: true,
      kCVPixelBufferIOSurfacePropertiesKey: [:]
    ]

    var buffer: CVPixelBuffer?
    let width = Int(size.width)
    let height = Int(size.height)
    let status = CVPixelBufferCreate(
      kCFAllocatorDefault,
      width,
      height,
      kCVPixelFormatType_32BGRA,
      attrs as CFDictionary,
      &buffer
    )

    guard status == kCVPixelReturnSuccess, let pixelBuffer = buffer else {
      return nil
    }

    CVPixelBufferLockBaseAddress(pixelBuffer, [])
    defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, []) }

    guard let baseAddress = CVPixelBufferGetBaseAddress(pixelBuffer) else {
      return nil
    }

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let context = CGContext(
      data: baseAddress,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: CVPixelBufferGetBytesPerRow(pixelBuffer),
      space: colorSpace,
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    ) else {
      return nil
    }

    context.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))
    return pixelBuffer
  }

  // MARK: - AVPictureInPictureControllerDelegate

  public func pictureInPictureControllerDidStartPictureInPicture(
    _ pictureInPictureController: AVPictureInPictureController
  ) {
    isPipActive = true
    startPromise?.resolve(true)
    startPromise = nil
  }

  public func pictureInPictureController(
    _ pictureInPictureController: AVPictureInPictureController,
    failedToStartPictureInPictureWithError error: Error
  ) {
    isPipActive = false
    startPromise?.resolve(false)
    startPromise = nil
  }

  public func pictureInPictureControllerDidStopPictureInPicture(
    _ pictureInPictureController: AVPictureInPictureController
  ) {
    isPipActive = false
  }
}

extension PipLyricsModule: AVPictureInPictureSampleBufferPlaybackDelegate {
  public func pictureInPictureController(
    _ pictureInPictureController: AVPictureInPictureController,
    setPlaying playing: Bool
  ) {}

  public func pictureInPictureControllerTimeRangeForPlayback(
    _ pictureInPictureController: AVPictureInPictureController
  ) -> CMTimeRange {
    CMTimeRange(start: .zero, duration: .positiveInfinity)
  }

  public func pictureInPictureControllerIsPlaybackPaused(
    _ pictureInPictureController: AVPictureInPictureController
  ) -> Bool {
    false
  }

  public func pictureInPictureController(
    _ pictureInPictureController: AVPictureInPictureController,
    didRequestIterativelySeekToTimeOffset skipInterval: CMTime
  ) {}

  public func pictureInPictureController(
    _ pictureInPictureController: AVPictureInPictureController,
    canMovePointersForPlayback progress: CMTime
  ) -> Bool {
    false
  }
}