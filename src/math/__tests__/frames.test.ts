import {
  conventionErrors,
  detectConvention,
  nedToNwu,
  NORTH_REF,
  refToDevice,
  UP_REF,
  WEST_REF,
} from '../frames'
import { type Mat3, mulMat, type Vec3 } from '../vec'

const close = (a: Vec3, b: Vec3) =>
  a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 9))

/** Row-major matrix with the given columns (= images of ref X, Y, Z). */
function fromColumns(c0: Vec3, c1: Vec3, c2: Vec3): Mat3 {
  return [c0[0], c1[0], c2[0], c0[1], c1[1], c2[1], c0[2], c1[2], c2[2]]
}

function transpose(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
}

// Reference→device map for: phone flat, screen up, top edge pointing true north.
// North → device +y, West → device −x, Up → device +z.
const FLAT_NORTH: Mat3 = fromColumns([0, 1, 0], [-1, 0, 0], [0, 0, 1])

// Reference→device map for: portrait, upright, camera (−z) facing true north.
// North → device −z, West → device −x, Up → device +y.
const UPRIGHT_FACING_NORTH: Mat3 = fromColumns([0, 0, -1], [-1, 0, 0], [0, 1, 0])

describe('refToDevice', () => {
  it('flat, top edge north: north is device +y (HANDOFF validation 1)', () => {
    close(refToDevice(FLAT_NORTH, NORTH_REF, 'R'), [0, 1, 0])
    close(refToDevice(FLAT_NORTH, WEST_REF, 'R'), [-1, 0, 0])
    close(refToDevice(FLAT_NORTH, UP_REF, 'R'), [0, 0, 1])
  })

  it('RT applied to the inverse matrix gives the same result', () => {
    const inv = transpose(UPRIGHT_FACING_NORTH)
    close(refToDevice(inv, NORTH_REF, 'RT'), [0, 0, -1])
    close(refToDevice(inv, UP_REF, 'RT'), [0, 1, 0])
  })
})

describe('nedToNwu', () => {
  it('flips east and down', () => {
    expect(nedToNwu([1, 2, 3])).toEqual([1, -2, -3])
  })
})

describe('detectConvention', () => {
  const gravityFor = (refToDev: Mat3): Vec3 => mulMat(refToDev, [0, 0, -1])

  it('picks R when CoreMotion hands us the ref→device matrix', () => {
    const g = gravityFor(UPRIGHT_FACING_NORTH)
    expect(detectConvention(UPRIGHT_FACING_NORTH, g)).toBe('R')
  })

  it('picks RT when CoreMotion hands us the device→ref matrix', () => {
    const g = gravityFor(UPRIGHT_FACING_NORTH)
    expect(detectConvention(transpose(UPRIGHT_FACING_NORTH), g)).toBe('RT')
  })

  it('cannot tell when the phone is flat (rotation only about vertical)', () => {
    const g = gravityFor(FLAT_NORTH)
    const e = conventionErrors(FLAT_NORTH, g)
    expect(e.R).toBeCloseTo(0)
    expect(e.RT).toBeCloseTo(0)
    expect(detectConvention(FLAT_NORTH, g)).toBeNull()
  })
})
