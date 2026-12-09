import {
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
} from '@shopify/react-native-skia'
import { StyleSheet, Text, View } from 'react-native'
import { useCameraDevice } from 'react-native-vision-camera'
import { SkiaCamera } from 'react-native-vision-camera-skia'
import type { FixedSynchronizable } from 'react-native-worklets'
import { fieldEffect } from './shader'

const paint = Skia.Paint()

type Props = {
  isActive: boolean
  /**
   * 1 = draw the orientation test pattern, 0 = pass-through.
   * A Synchronizable (not a Reanimated SharedValue) because onFrame runs on
   * VisionCamera's own worklet runtime, not the UI runtime.
   */
  debugPattern: FixedSynchronizable<number>
  /** Written from the frame thread: upright camera image size in px (for projecting markers). */
  imageSize: ImageSizeSync
}

export type ImageSizeSync = {
  width: FixedSynchronizable<number>
  height: FixedSynchronizable<number>
}

export function MagneticCamera({ isActive, debugPattern, imageSize }: Props) {
  // Pin to the main wide lens: auto lens switching would change the FOV.
  const device = useCameraDevice('back', { physicalDevices: ['wide-angle'] })

  if (device == null) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>No back wide-angle camera found.</Text>
      </View>
    )
  }

  return (
    <SkiaCamera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive={isActive}
      constraints={[{ fps: 30 }]}
      onFrame={(frame, render) => {
        'worklet'
        render(({ canvas, frameTexture }) => {
          // Buffer → upright output transform (row-major 3x3).
          const m = canvas.getTotalMatrix().get()
          const isLandscape =
            frame.orientation === 'left' || frame.orientation === 'right'
          const outW = isLandscape ? frame.height : frame.width
          const outH = isLandscape ? frame.width : frame.height
          if (imageSize.width.getDirty() !== outW) imageSize.width.setDirty(outW)
          if (imageSize.height.getDirty() !== outH) imageSize.height.setDirty(outH)

          const imageShader = frameTexture.makeShaderOptions(
            TileMode.Clamp,
            TileMode.Clamp,
            FilterMode.Linear,
            MipmapMode.None,
          )
          const shader = fieldEffect.makeShaderWithChildren(
            [
              m[0], m[1], m[2], // toOutX
              m[3], m[4], m[5], // toOutY
              outW, outH, // outSize
              debugPattern.getDirty(), // debugPattern
            ],
            [imageShader],
          )
          paint.setShader(shader)
          // Not drawImage(): Skia ignores a paint's shader there unless the
          // image is alpha-only. Fill the frame's rect (in buffer coords; the
          // canvas transform rotates it upright) with the shader instead.
          canvas.drawRect(
            Skia.XYWHRect(0, 0, frameTexture.width(), frameTexture.height()),
            paint,
          )
        })
        frame.dispose()
      }}
    />
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { color: '#fff' },
})
