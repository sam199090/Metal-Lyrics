import ExpoModulesCore
import AVKit
import UIKit

public class PipLyricsModule: Module {
  private var currentLine: String = ""
  private var nextLine: String = ""
  private var trackTitle: String = ""
  private var isActive: Bool = false

  public func definition() -> ModuleDefinition {
    Name("PipLyrics")

    Function("isSupported") { () -> Bool in
      return AVPictureInPictureController.isPictureInPictureSupported()
    }

    AsyncFunction("startPiP") { (payload: [String: Any]) -> Bool in
      self.currentLine = payload["currentLine"] as? String ?? ""
      self.nextLine = payload["nextLine"] as? String ?? ""
      self.trackTitle = payload["title"] as? String ?? ""
      self.isActive = AVPictureInPictureController.isPictureInPictureSupported()
      return self.isActive
    }

    Function("updateLyrics") { (payload: [String: Any]) in
      self.currentLine = payload["currentLine"] as? String ?? self.currentLine
      self.nextLine = payload["nextLine"] as? String ?? self.nextLine
      if let title = payload["title"] as? String {
        self.trackTitle = title
      }
    }

    Function("stopPiP") {
      self.isActive = false
    }
  }
}