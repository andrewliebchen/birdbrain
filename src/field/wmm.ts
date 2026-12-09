import geomagnetism from 'geomagnetism'
import { nedToNwu } from '../math/frames'
import { normalize, type Vec3 } from '../math/vec'

export type GeoFix = {
  latitude: number
  longitude: number
  /** Metres above mean sea level; null if unknown. */
  altitude: number | null
}

export type FieldModel = {
  fix: GeoFix
  date: Date
  modelName: string
  /** Declination, degrees east of true north. */
  declinationDeg: number
  /** Inclination (dip), degrees below horizontal; negative in the southern hemisphere. */
  inclinationDeg: number
  /** Total intensity, nT. */
  totalNt: number
  /** Field vector, NED (north, east, down), nT. */
  bNed: Vec3
  /** Unit field direction in the CoreMotion reference frame (NWU). */
  bRef: Vec3
}

/** World Magnetic Model (WMM2025 via `geomagnetism`) at a location and date. */
export function computeField(fix: GeoFix, date: Date = new Date()): FieldModel {
  const model = geomagnetism.model(date)
  const altKm = (fix.altitude ?? 0) / 1000
  const p = model.point([fix.latitude, fix.longitude, altKm])
  const bNed: Vec3 = [p.x, p.y, p.z]
  return {
    fix,
    date,
    modelName: model.name,
    declinationDeg: p.decl,
    inclinationDeg: p.incl,
    totalNt: p.f,
    bNed,
    bRef: normalize(nedToNwu(bNed)),
  }
}

/** Great-circle distance in km (haversine). */
export function distanceKm(a: GeoFix, b: GeoFix): number {
  const R = 6371
  const toRad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * toRad
  const dLon = (b.longitude - a.longitude) * toRad
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * toRad) *
      Math.cos(b.latitude * toRad) *
      Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}
