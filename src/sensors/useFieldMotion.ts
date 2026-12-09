import { useEffect, useRef, useState } from 'react'
import FieldMotion, { type MotionEvent } from '../../modules/field-motion'

const SAMPLE_HZ = 60
const UI_HZ = 10

export type MotionState = {
  available: boolean
  /** Latest sample, refreshed at UI_HZ for display. */
  sample: MotionEvent | null
}

/**
 * Subscribes to the FieldMotion native module. Samples arrive at ~60 Hz on the
 * JS thread; React state is only refreshed at ~10 Hz to keep the HUD cheap.
 * Components that need every sample (axis markers) subscribe to FieldMotion
 * directly.
 */
export function useFieldMotion(enabled: boolean): MotionState {
  const [available] = useState(() => FieldMotion.isAvailable())
  const [sample, setSample] = useState<MotionEvent | null>(null)

  const latest = useRef<MotionEvent | null>(null)

  useEffect(() => {
    if (!enabled) return

    const sub = FieldMotion.addListener('onMotion', (e) => {
      latest.current = e
    })
    FieldMotion.start(SAMPLE_HZ)

    const timer = setInterval(() => {
      if (latest.current != null) setSample(latest.current)
    }, 1000 / UI_HZ)

    return () => {
      clearInterval(timer)
      sub.remove()
      FieldMotion.stop()
    }
  }, [enabled])

  return { available, sample }
}
