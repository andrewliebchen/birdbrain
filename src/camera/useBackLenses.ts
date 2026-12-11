import { useMemo } from 'react'
import { type CameraDevice, useCameraDevices } from 'react-native-vision-camera'
import { pickBackLenses } from './lensFov'

/**
 * The back camera's physical 1× (wide) and 0.5× (ultra-wide) lenses. Each is
 * pinned on its own: a virtual multi-lens device would switch lenses by
 * itself and change the FOV under the shader.
 */
export function useBackLenses(): {
  wide: CameraDevice | undefined
  ultra: CameraDevice | undefined
} {
  const devices = useCameraDevices()
  return useMemo(() => pickBackLenses(devices), [devices])
}
