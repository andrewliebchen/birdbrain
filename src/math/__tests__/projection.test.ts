import {
  azEl,
  cameraAzEl,
  edgeIndicator,
  fieldInCamera,
  projectToScreen,
  screenFocal,
  type Viewport,
} from '../projection'
import type { Mat3, Vec3 } from '../vec'

const D = Math.PI / 180

/** Row-major matrix with the given columns (images of ref X, Y, Z). */
const fromColumns = (c0: Vec3, c1: Vec3, c2: Vec3): Mat3 => [
  c0[0], c1[0], c2[0],
  c0[1], c1[1], c2[1],
  c0[2], c1[2], c2[2],
]

/**
 * Ref→device matrix for a portrait phone whose camera points at
 * (azimuth, elevation), with no roll.
 */
function portraitPointing(azDeg: number, elDeg: number): Mat3 {
  const az = azDeg * D
  const el = elDeg * D
  // Camera forward (= device −z) in NWU.
  const fwd: Vec3 = [Math.cos(el) * Math.cos(az), -Math.cos(el) * Math.sin(az), Math.sin(el)]
  // Device +x (right) is horizontal, 90° clockwise of forward.
  const right: Vec3 = [Math.cos(az + Math.PI / 2), -Math.sin(az + Math.PI / 2), 0]
  // Device +z = −forward; device +y = z × x (right-handed).
  const z: Vec3 = [-fwd[0], -fwd[1], -fwd[2]]
  const up: Vec3 = [
    z[1] * right[2] - z[2] * right[1],
    z[2] * right[0] - z[0] * right[2],
    z[0] * right[1] - z[1] * right[0],
  ]
  // Rows of ref→device are the device axes expressed in ref.
  return [...right, ...up, ...z]
}

const VP: Viewport = {
  width: 400,
  height: 870,
  imageWidth: 1080,
  imageHeight: 1920,
  vFovDeg: 65,
}

describe('portraitPointing helper', () => {
  it('produces the pose it was asked for', () => {
    const p = cameraAzEl(portraitPointing(13, -20))
    expect(p.azimuthDeg).toBeCloseTo(13, 6)
    expect(p.elevationDeg).toBeCloseTo(-20, 6)
  })

  it('matches the hand-built upright-facing-north pose', () => {
    const m = portraitPointing(0, 0)
    const expected = fromColumns([0, 0, -1], [-1, 0, 0], [0, 1, 0])
    m.forEach((x, i) => expect(x).toBeCloseTo(expected[i], 9))
  })
})

describe('projection', () => {
  it('cover fit with a 9:16 image in a taller screen fills the height', () => {
    // Vertical FOV maps exactly onto the screen height.
    const f = screenFocal(VP)
    expect(f * Math.tan(32.5 * D)).toBeCloseTo(VP.height / 2, 6)
  })

  it('a direction on the camera axis lands at screen center', () => {
    const p = projectToScreen([0, 0, -1], VP)
    expect(p.inFront).toBe(true)
    expect(p.x).toBeCloseTo(200)
    expect(p.y).toBeCloseTo(435)
  })

  it('up in camera space is up on screen; right is right', () => {
    const up = projectToScreen([0, Math.sin(10 * D), -Math.cos(10 * D)], VP)
    expect(up.y).toBeLessThan(435)
    const right = projectToScreen([Math.sin(10 * D), 0, -Math.cos(10 * D)], VP)
    expect(right.x).toBeGreaterThan(200)
  })

  it('half the vertical FOV above the axis is the top edge', () => {
    const p = projectToScreen([0, Math.sin(32.5 * D), -Math.cos(32.5 * D)], VP)
    expect(p.y).toBeCloseTo(0, 6)
  })
})

describe('HANDOFF validation 2 (San Francisco: D 12.8°, I 61.0°)', () => {
  const decl = 12.8
  const incl = 61.0
  // Poleward field direction in NWU.
  const bRef: Vec3 = [
    Math.cos(incl * D) * Math.cos(decl * D),
    -Math.cos(incl * D) * Math.sin(decl * D),
    -Math.sin(incl * D),
  ]

  it('azEl of the field is (declination, −inclination)', () => {
    const a = azEl(bRef)
    expect(a.azimuthDeg).toBeCloseTo(decl, 6)
    expect(a.elevationDeg).toBeCloseTo(-incl, 6)
  })

  it('facing 12.8° and level: poleward is straight below center, 61° down (off-screen)', () => {
    const b = fieldInCamera(portraitPointing(decl, 0), bRef)
    expect(b[0]).toBeCloseTo(0, 6)
    expect((Math.atan2(-b[1], -b[2]) * 180) / Math.PI).toBeCloseTo(61, 6)
    const p = projectToScreen(b, VP)
    expect(p.onScreen).toBe(false)
    expect(p.y).toBeGreaterThan(VP.height)
  })

  it('tilting down 61°: poleward is at screen center', () => {
    const b = fieldInCamera(portraitPointing(decl, -incl), bRef)
    const p = projectToScreen(b, VP)
    expect(p.x).toBeCloseTo(200, 4)
    expect(p.y).toBeCloseTo(435, 4)
  })

  it('facing 192.8° tilted up 61°: equatorward (−B) is at screen center', () => {
    const neg: Vec3 = [-bRef[0], -bRef[1], -bRef[2]]
    const b = fieldInCamera(portraitPointing(decl + 180, incl), neg)
    const p = projectToScreen(b, VP)
    expect(p.x).toBeCloseTo(200, 4)
    expect(p.y).toBeCloseTo(435, 4)
  })
})

describe('edgeIndicator', () => {
  it('points down for a target below the screen', () => {
    const e = edgeIndicator([0, -0.9, -0.4], VP, 24)
    expect(e.x).toBeCloseTo(200)
    expect(e.y).toBeCloseTo(870 - 24)
    expect(Math.abs(e.angleDeg)).toBeCloseTo(180)
  })

  it('points right for a target behind and to the right', () => {
    const e = edgeIndicator([0.8, 0, 0.6], VP, 24)
    expect(e.x).toBeCloseTo(400 - 24)
    expect(e.angleDeg).toBeCloseTo(90)
  })
})
