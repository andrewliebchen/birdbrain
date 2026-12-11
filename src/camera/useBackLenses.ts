import { type CameraDevice, useCameraDevice } from 'react-native-vision-camera'

/**
 * The back camera's physical 1× (wide) and 0.5× (ultra-wide) lenses. Each is
 * pinned on its own: a virtual multi-lens device would switch lenses by
 * itself and change the FOV under the shader.
 */
export function useBackLenses(): {
  wide: CameraDevice | undefined
  ultra: CameraDevice | undefined
} {
  const wide = useCameraDevice('back', { physicalDevices: ['wide-angle'] })
  // The filter ranks devices, so it falls back to another lens on phones
  // without an ultra-wide: check the type.
  const u = useCameraDevice('back', { physicalDevices: ['ultra-wide-angle'] })
  return { wide, ultra: u?.type === 'ultra-wide-angle' ? u : undefined }
}
