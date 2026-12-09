import { computeField, distanceKm } from '../wmm'

const SF = { latitude: 37.7749, longitude: -122.4194, altitude: 16 }
const DATE = new Date('2026-12-08T00:00:00Z')

describe('computeField (WMM2025)', () => {
  const f = computeField(SF, DATE)

  it('uses the WMM2025 coefficients', () => {
    expect(f.modelName).toBe('WMM-2025')
  })

  // NOAA calculator, WMM2025, San Francisco, Dec 2026: D ≈ 12.8° E, I ≈ 61.0°, F ≈ 47.3 µT.
  it('matches the reference values for San Francisco', () => {
    expect(f.declinationDeg).toBeGreaterThan(12.3)
    expect(f.declinationDeg).toBeLessThan(13.3)
    expect(f.inclinationDeg).toBeGreaterThan(60.5)
    expect(f.inclinationDeg).toBeLessThan(61.5)
    expect(f.totalNt).toBeGreaterThan(46800)
    expect(f.totalNt).toBeLessThan(47800)
  })

  it('bRef is a unit NWU vector pointing down and ~13° east of north', () => {
    const [n, w, u] = f.bRef
    expect(Math.hypot(n, w, u)).toBeCloseTo(1, 9)
    expect(u).toBeLessThan(0) // dips below the horizon
    const azimuthEast = (Math.atan2(-w, n) * 180) / Math.PI
    expect(azimuthEast).toBeCloseTo(f.declinationDeg, 6)
    const dip = (-Math.asin(u) * 180) / Math.PI
    expect(dip).toBeCloseTo(f.inclinationDeg, 6)
  })

  it('points up in the southern hemisphere', () => {
    const sydney = computeField(
      { latitude: -33.87, longitude: 151.21, altitude: 0 },
      DATE,
    )
    expect(sydney.inclinationDeg).toBeLessThan(0)
    expect(sydney.bRef[2]).toBeGreaterThan(0)
  })
})

describe('distanceKm', () => {
  it('SF to Oakland is ~13 km', () => {
    const oakland = { latitude: 37.8044, longitude: -122.2712, altitude: 0 }
    const d = distanceKm(SF, oakland)
    expect(d).toBeGreaterThan(12)
    expect(d).toBeLessThan(15)
  })
})
