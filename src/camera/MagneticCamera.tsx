import {
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
} from '@shopify/react-native-skia'
import { StyleSheet, Text, View } from 'react-native'
import { useCameraDevice } from 'react-native-vision-camera'
import { SkiaCamera } from 'react-native-vision-camera-skia'
import { fieldEffect } from './shader'
import type { ShaderParams } from './shaderParams'

const paint = Skia.Paint()

type Props = {
  isActive: boolean
  params: ShaderParams
}

export function MagneticCamera({ isActive, params }: Props) {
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
      // Screen-sized buffers: cheaper per-frame CPU copy and fewer pixels to shade.
      enablePreviewSizedOutputBuffers
      onFrame={(frame, render) => {
        'worklet'
        render(({ canvas, frameTexture }) => {
          // Buffer → upright output transform (row-major 3x3).
          const m = canvas.getTotalMatrix().get()
          const isLandscape =
            frame.orientation === 'left' || frame.orientation === 'right'
          const outW = isLandscape ? frame.height : frame.width
          const outH = isLandscape ? frame.width : frame.height
          if (params.imageWidth.getDirty() !== outW) params.imageWidth.setDirty(outW)
          if (params.imageHeight.getDirty() !== outH) params.imageHeight.setDirty(outH)

          const tanV = Math.tan((params.vFovDeg.getDirty() * Math.PI) / 360)
          const enabled =
            params.fieldValid.getDirty() > 0.5 && params.compare.getDirty() < 0.5
              ? 1
              : 0

          const imageShader = frameTexture.makeShaderOptions(
            TileMode.Clamp,
            TileMode.Clamp,
            FilterMode.Linear,
            MipmapMode.None,
          )
          // Order must match FRAME_UNIFORMS in shaderSource.ts, followed by
          // the effect values in EFFECT_UNIFORMS order.
          const uniforms = [
            m[0], m[1], m[2], // toOutX
            m[3], m[4], m[5], // toOutY
            outW, outH, // outSize
            params.bx.getDirty(), params.by.getDirty(), params.bz.getDirty(), // fieldCam
            (tanV * outW) / outH, tanV, // tanHalfFov
            (Date.now() % 100000) / 1000, // time, s
            enabled,
            params.debugPattern.getDirty(),
          ]
          const fx = params.effects
          for (let i = 0; i < fx.length; i++) uniforms.push(fx[i].getDirty())
          const shader = fieldEffect.makeShaderWithChildren(uniforms, [imageShader])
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
