/**
 * Tiny 3-vector / 3x3-matrix helpers. Plain arrays and 'worklet' functions so
 * the same code runs on the JS thread, in tests, and in the frame processor.
 * Matrices are row-major arrays of 9 numbers.
 */

export type Vec3 = [number, number, number]
export type Mat3 = number[]

export function dot(a: Vec3, b: Vec3): number {
  'worklet'
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function length(a: Vec3): number {
  'worklet'
  return Math.sqrt(dot(a, a))
}

export function normalize(a: Vec3): Vec3 {
  'worklet'
  const l = length(a)
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]
}

export function scale(a: Vec3, s: number): Vec3 {
  'worklet'
  return [a[0] * s, a[1] * s, a[2] * s]
}

/** M · v */
export function mulMat(m: Mat3, v: Vec3): Vec3 {
  'worklet'
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ]
}

/** Mᵀ · v */
export function mulMatT(m: Mat3, v: Vec3): Vec3 {
  'worklet'
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ]
}

/** Angle between two vectors, degrees. */
export function angleDeg(a: Vec3, b: Vec3): number {
  'worklet'
  const la = length(a)
  const lb = length(b)
  if (la === 0 || lb === 0) return NaN
  const c = Math.max(-1, Math.min(1, dot(a, b) / (la * lb)))
  return (Math.acos(c) * 180) / Math.PI
}
