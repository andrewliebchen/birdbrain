import * as Location from 'expo-location'
import { useEffect, useRef, useState } from 'react'
import { computeField, distanceKm, type FieldModel, type GeoFix } from '../field/wmm'

/** Recompute the model after moving this far (HANDOFF §5). */
const RECOMPUTE_KM = 1

/**
 * Watches location (coarse is plenty) and keeps a WMM field model for it.
 * Returns null until the first fix arrives or if location isn't allowed.
 */
export function useFieldModel(hasLocation: boolean): FieldModel | null {
  const [model, setModel] = useState<FieldModel | null>(null)
  const lastFix = useRef<GeoFix | null>(null)

  useEffect(() => {
    if (!hasLocation) return
    let cancelled = false
    let sub: Location.LocationSubscription | null = null

    const accept = (loc: Location.LocationObject) => {
      if (cancelled) return
      const fix: GeoFix = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        altitude: loc.coords.altitude,
      }
      const prev = lastFix.current
      if (prev != null && distanceKm(prev, fix) < RECOMPUTE_KM) return
      lastFix.current = fix
      setModel(computeField(fix))
    }

    ;(async () => {
      const last = await Location.getLastKnownPositionAsync()
      if (last != null) accept(last)
      sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: 200,
        },
        accept,
      )
      if (cancelled) sub.remove()
    })().catch((e) => console.warn('Location watch failed', e))

    return () => {
      cancelled = true
      sub?.remove()
    }
  }, [hasLocation])

  return model
}
