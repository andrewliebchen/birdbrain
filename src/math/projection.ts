import { CM_CONVENTION, refToDevice } from './frames'
import { type Mat3, mulMatT, normalize, type Vec3 } from './vec'

/**
 * Camera space = device frame (portrait, back camera): +x right, +y up,
 * camera looks along −z (HANDOFF §3).
 */

/** Unit field direction in camera space: B_cam = R · B_ref. */
export function fieldInCamera(rot: Mat3, bRef: Vec3): Vec3 {
  'worklet'
  return normalize(refToDevice(rot, bRef, CM_CONVENTION))
}

/** Device-frame vector → reference frame (NWU). Inverse of refToDevice for CM_CONVENTION 'R'. */
export function deviceToRef(rot: Mat3, v: Vec3): Vec3 {
  'worklet'
  return mulMatT(rot, v)
}

export type AzEl = {
  /** Degrees clockwise from true north (toward east), 0..360. */
  azimuthDeg: number
  /** Degrees above the horizon (negative = below). */
  elevationDeg: number
}

/** Azimuth/elevation of a reference-frame (NWU) direction. */
export function azEl(vRef: Vec3): AzEl {
  const v = normalize(vRef)
  const az = (Math.atan2(-v[1], v[0]) * 180) / Math.PI
  return {
    azimuthDeg: (az + 360) % 360,
    elevationDeg: (Math.asin(Math.max(-1, Math.min(1, v[2]))) * 180) / Math.PI,
  }
}

/** Where the back camera is pointing. */
export function cameraAzEl(rot: Mat3): AzEl {
  return azEl(deviceToRef(rot, [0, 0, -1]))
}

/**
 * How the camera image lands on screen. The upright camera image
 * (imageWidth × imageHeight px) is drawn with fit="cover" into the
 * screen (width × height pt), centered.
 */
export type Viewport = {
  width: number
  height: number
  imageWidth: number
  imageHeight: number
  /** Vertical field of view of the upright camera image, degrees. */
  vFovDeg: number
}

/** Focal length in screen points. */
export function screenFocal(vp: Viewport): number {
  'worklet'
  const cover = Math.max(vp.width / vp.imageWidth, vp.height / vp.imageHeight)
  const fImagePx =
    vp.imageHeight / 2 / Math.tan(((vp.vFovDeg / 2) * Math.PI) / 180)
  return cover * fImagePx
}

export type ScreenPoint = {
  x: number
  y: number
  /** Direction is in front of the camera. */
  inFront: boolean
  /** Point is inside the screen rectangle (only meaningful when inFront). */
  onScreen: boolean
}

/** Project a camera-space direction to screen points (origin top-left, y down). */
export function projectToScreen(vCam: Vec3, vp: Viewport): ScreenPoint {
  'worklet'
  const f = screenFocal(vp)
  const inFront = vCam[2] < -1e-6
  const depth = inFront ? -vCam[2] : 1e-6
  const x = vp.width / 2 + (f * vCam[0]) / depth
  const y = vp.height / 2 - (f * vCam[1]) / depth
  const onScreen =
    inFront && x >= 0 && x <= vp.width && y >= 0 && y <= vp.height
  return { x, y, inFront, onScreen }
}

/**
 * For an off-screen direction, the point on the screen edge (inset by
 * `margin`) in the direction of the target, and that direction as a
 * rotation in degrees (0 = up, clockwise). Works for targets behind the
 * camera too: it points the way you'd turn to bring them into view.
 */
export function edgeIndicator(
  vCam: Vec3,
  vp: Viewport,
  margin: number,
): { x: number; y: number; angleDeg: number } {
  'worklet'
  // Screen-space direction from center (y down).
  let dx = vCam[0]
  let dy = -vCam[1]
  if (dx === 0 && dy === 0) dy = -1
  const halfW = vp.width / 2 - margin
  const halfH = vp.height / 2 - margin
  const t = Math.min(
    dx !== 0 ? halfW / Math.abs(dx) : Infinity,
    dy !== 0 ? halfH / Math.abs(dy) : Infinity,
  )
  dx *= t
  dy *= t
  return {
    x: vp.width / 2 + dx,
    y: vp.height / 2 + dy,
    angleDeg: (Math.atan2(dx, -dy) * 180) / Math.PI,
  }
}
