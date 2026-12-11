import { pickBackLenses, scaleVFov } from '../lensFov'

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

describe('pickBackLenses', () => {
  const dev = (id: string, position: string, type: string) => ({ id, position, type })

  it('picks physical back lenses by type, skipping virtual and front ones', () => {
    const devices = [
      dev('triple', 'back', 'triple'),
      dev('front', 'front', 'wide-angle'),
      dev('wide', 'back', 'wide-angle'),
      dev('tele', 'back', 'telephoto'),
      dev('ultra', 'back', 'ultra-wide-angle'),
    ]
    const { wide, ultra } = pickBackLenses(devices)
    expect(wide?.id).toBe('wide')
    expect(ultra?.id).toBe('ultra')
  })

  it('has no ultra-wide on phones without one', () => {
    expect(pickBackLenses([dev('wide', 'back', 'wide-angle')]).ultra).toBeUndefined()
  })
})
