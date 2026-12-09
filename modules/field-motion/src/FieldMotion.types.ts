export type Vec3 = [number, number, number]

/** CoreMotion reference frame actually in use. */
export type MotionFrame = 'trueNorth' | 'magneticNorth' | 'arbitrary'

/**
 * -1 uncalibrated, 0 low, 1 medium, 2 high
 * (CMMagneticFieldCalibrationAccuracy raw values).
 */
export type MagAccuracy = -1 | 0 | 1 | 2

export type MotionEvent = {
  /** Seconds since boot (CMLogItem.timestamp). */
  t: number
  frame: MotionFrame
  /** Attitude quaternion [x, y, z, w] relative to the reference frame. */
  quat: [number, number, number, number]
  /** CMAttitude.rotationMatrix, row-major [m11, m12, m13, m21, ..., m33]. */
  rot: number[]
  /** [roll, pitch, yaw] in radians. */
  euler: Vec3
  /** Gravity in the device frame, in g. Used to check the rotation convention. */
  gravity: Vec3
  /** Calibrated magnetic field in the device frame, µT. */
  mag: Vec3
  magAccuracy: MagAccuracy
  /** Degrees from the reference frame's north (true north in 'trueNorth'). */
  heading: number
}

export type FieldMotionModuleEvents = {
  onMotion: (event: MotionEvent) => void
}
