import { useEffect, useState } from 'react'
import FieldMotion from '../../modules/field-motion'

const SAMPLE_HZ = 60

/**
 * Runs the FieldMotion native module while `enabled`. Consumers that need
 * samples (field sync, axis markers) subscribe to its 'onMotion' events
 * directly, so this hook never re-renders per sample.
 *
 * @returns whether true-north device motion is available on this device.
 */
export function useFieldMotion(enabled: boolean): boolean {
  const [available] = useState(() => FieldMotion.isAvailable())

  useEffect(() => {
    if (!enabled) return
    FieldMotion.start(SAMPLE_HZ)
    return () => FieldMotion.stop()
  }, [enabled])

  return available
}
