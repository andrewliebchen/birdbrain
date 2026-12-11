import { scaleVFov } from '../lensFov'

const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360)

describe('scaleVFov', () => {
  it('keeps the FOV for the same focal length', () => {
    expect(scaleVFov(65, 24, 24)).toBeCloseTo(65, 6)
  })

  it('scales tan(fov/2) by the focal ratio', () => {
    const v = scaleVFov(65, 24, 13)
    expect(tanHalf(v)).toBeCloseTo((tanHalf(65) * 24) / 13, 6)
    expect(v).toBeGreaterThan(95)
    expect(v).toBeLessThan(110)
  })

  it('falls back to a 0.5× ratio without focal lengths', () => {
    expect(tanHalf(scaleVFov(65, undefined, 13))).toBeCloseTo(tanHalf(65) * 2, 6)
  })
})
