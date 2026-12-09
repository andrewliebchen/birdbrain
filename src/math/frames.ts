import { angleDeg, type Mat3, mulMat, mulMatT, scale, type Vec3 } from './vec'

/**
 * Coordinate frames (HANDOFF §3):
 * - Reference (CoreMotion .xTrueNorthZVertical), "NWU": +X true north, +Y west, +Z up.
 * - Device: +x right edge, +y top edge (portrait), +z out of the screen.
 *
 * CMAttitude.rotationMatrix is either the reference→device map (R) or its
 * inverse (Rᵀ), and Apple's docs are ambiguous. We don't guess: gravity is
 * reported in the device frame, and "up" in the reference frame is (0,0,1),
 * so whichever convention maps up onto −gravity is the right one.
 */
export type RotConvention = 'R' | 'RT'

/**
 * Validated on device (2026-12-08, HANDOFF §8 test 1): CMAttitude.rotationMatrix
 * maps reference (NWU) → device, i.e. v_device = R · v_ref. Gravity check
 * detected 'R'; flat + top edge to true north gave north ≈ (0, 1, 0) and the
 * north arrow tracked correctly. Use this everywhere; the HUD keeps the live
 * gravity check as a regression guard.
 */
export const CM_CONVENTION: RotConvention = 'R'

export const NORTH_REF: Vec3 = [1, 0, 0]
export const WEST_REF: Vec3 = [0, 1, 0]
export const UP_REF: Vec3 = [0, 0, 1]

/** Rotate a reference-frame (NWU) vector into the device frame. */
export function refToDevice(rot: Mat3, v: Vec3, conv: RotConvention): Vec3 {
  'worklet'
  return conv === 'R' ? mulMat(rot, v) : mulMatT(rot, v)
}

/** WMM-style NED (north, east, down) → NWU (north, west, up). */
export function nedToNwu(v: Vec3): Vec3 {
  'worklet'
  return [v[0], -v[1], -v[2]]
}

/** Angle in degrees between predicted "up" and measured −gravity, per convention. */
export function conventionErrors(
  rot: Mat3,
  gravity: Vec3,
): { R: number; RT: number } {
  const up = scale(gravity, -1)
  return {
    R: angleDeg(refToDevice(rot, UP_REF, 'R'), up),
    RT: angleDeg(refToDevice(rot, UP_REF, 'RT'), up),
  }
}

/**
 * Which convention agrees with gravity, or null when the test can't tell
 * (e.g. phone lying perfectly flat, where R and Rᵀ map "up" identically) or
 * neither matches.
 */
export function detectConvention(
  rot: Mat3,
  gravity: Vec3,
  toleranceDeg = 5,
): RotConvention | null {
  const e = conventionErrors(rot, gravity)
  const rOk = e.R < toleranceDeg
  const rtOk = e.RT < toleranceDeg
  if (rOk && !rtOk) return 'R'
  if (rtOk && !rOk) return 'RT'
  return null
}
