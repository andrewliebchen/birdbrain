import CoreMotion
import ExpoModulesCore

/// Streams CoreMotion device-motion samples to JS.
///
/// Reference frame: `.xTrueNorthZVertical` when available (+X true north,
/// +Z up, so +Y west), else `.xMagneticNorthZVertical`. The frame actually in
/// use is reported in every event as `frame`.
///
/// Every vector except `quat`/`rot` is in the device frame
/// (+x right edge, +y top edge, +z out of the screen).
public class FieldMotionModule: Module {
  private let manager = CMMotionManager()
  private let queue: OperationQueue = {
    let q = OperationQueue()
    q.name = "FieldMotion"
    q.maxConcurrentOperationCount = 1
    q.qualityOfService = .userInteractive
    return q
  }()

  public func definition() -> ModuleDefinition {
    Name("FieldMotion")

    Events("onMotion")

    Function("isAvailable") { () -> Bool in
      self.manager.isDeviceMotionAvailable
        && CMMotionManager.availableAttitudeReferenceFrames().contains(.xTrueNorthZVertical)
    }

    Function("start") { (hz: Double) in
      self.start(hz: hz)
    }

    Function("stop") {
      self.manager.stopDeviceMotionUpdates()
    }

    OnDestroy {
      self.manager.stopDeviceMotionUpdates()
    }
  }

  private func start(hz: Double) {
    let available = CMMotionManager.availableAttitudeReferenceFrames()
    let frame: CMAttitudeReferenceFrame
    let frameName: String
    if available.contains(.xTrueNorthZVertical) {
      frame = .xTrueNorthZVertical
      frameName = "trueNorth"
    } else if available.contains(.xMagneticNorthZVertical) {
      frame = .xMagneticNorthZVertical
      frameName = "magneticNorth"
    } else {
      frame = .xArbitraryZVertical
      frameName = "arbitrary"
    }

    if manager.isDeviceMotionActive {
      manager.stopDeviceMotionUpdates()
    }
    manager.deviceMotionUpdateInterval = 1.0 / max(1.0, min(hz, 100.0))
    manager.showsDeviceMovementDisplay = true

    manager.startDeviceMotionUpdates(using: frame, to: queue) { [weak self] motion, error in
      guard let self = self, let m = motion, error == nil else { return }
      let q = m.attitude.quaternion
      let r = m.attitude.rotationMatrix
      let g = m.gravity
      let f = m.magneticField
      self.sendEvent("onMotion", [
        "t": m.timestamp,
        "frame": frameName,
        "quat": [q.x, q.y, q.z, q.w],
        "rot": [r.m11, r.m12, r.m13, r.m21, r.m22, r.m23, r.m31, r.m32, r.m33],
        "euler": [m.attitude.roll, m.attitude.pitch, m.attitude.yaw],
        "gravity": [g.x, g.y, g.z],
        "mag": [f.field.x, f.field.y, f.field.z],
        "magAccuracy": Int(f.accuracy.rawValue),
        "heading": m.heading,
      ])
    }
  }
}
