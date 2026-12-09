import { useEffect, useMemo, useRef } from 'react'
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import FieldMotion from '../../modules/field-motion'
import type { ShaderParams } from '../camera/shaderParams'
import type { FieldModel } from '../field/wmm'
import {
  edgeIndicator,
  fieldInCamera,
  projectToScreen,
  type Viewport,
} from '../math/projection'
import type { Vec3 } from '../math/vec'

const RETICLE = 44
const EDGE_MARGIN = 28

/** 0 hidden, 1 on screen (reticle), 2 off screen (edge arrow). */
type Marker = {
  mode: SharedValue<number>
  x: SharedValue<number>
  y: SharedValue<number>
  angle: SharedValue<number>
}

function useMarker(): Marker {
  const mode = useSharedValue(0)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const angle = useSharedValue(0)
  return useMemo(() => ({ mode, x, y, angle }), [mode, x, y, angle])
}

function updateMarker(m: Marker, vCam: Vec3, vp: Viewport) {
  const p = projectToScreen(vCam, vp)
  if (p.onScreen) {
    m.mode.set(1)
    m.x.set(p.x)
    m.y.set(p.y)
  } else {
    const e = edgeIndicator(vCam, vp, EDGE_MARGIN)
    m.mode.set(2)
    m.x.set(e.x)
    m.y.set(e.y)
    m.angle.set(e.angleDeg)
  }
}

type Props = {
  field: FieldModel | null
  vFovDeg: number
  params: ShaderParams
  enabled: boolean
}

/**
 * Reticles for both ends of the field axis (HANDOFF §7). "Poleward" is the
 * end below the horizon. Positions are computed on the JS thread for every
 * motion sample and pushed to the UI thread as shared values, so React does
 * not re-render per sample.
 */
export function AxisMarkers({ field, vFovDeg, params, enabled }: Props) {
  const { width, height } = useWindowDimensions()
  const pole = useMarker()
  const equator = useMarker()

  // Latest inputs, read from the motion listener without resubscribing.
  const inputs = useRef({ field, vFovDeg, width, height })
  useEffect(() => {
    inputs.current = { field, vFovDeg, width, height }
  }, [field, vFovDeg, width, height])

  useEffect(() => {
    if (!enabled) return
    const sub = FieldMotion.addListener('onMotion', (e) => {
      const { field: f, vFovDeg: fov, width: w, height: h } = inputs.current
      const imgW = params.imageWidth.getDirty()
      const imgH = params.imageHeight.getDirty()
      if (f == null || imgW <= 0 || imgH <= 0) {
        pole.mode.set(0)
        equator.mode.set(0)
        return
      }
      const vp: Viewport = { width: w, height: h, imageWidth: imgW, imageHeight: imgH, vFovDeg: fov }
      // Poleward = the end of the axis below the horizon.
      const sign = f.bRef[2] <= 0 ? 1 : -1
      const poleRef: Vec3 = [sign * f.bRef[0], sign * f.bRef[1], sign * f.bRef[2]]
      const poleCam = fieldInCamera(e.rot, poleRef)
      updateMarker(pole, poleCam, vp)
      updateMarker(equator, [-poleCam[0], -poleCam[1], -poleCam[2]], vp)
    })
    return () => sub.remove()
  }, [enabled, params, pole, equator])

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <MarkerView marker={pole} label="▼ poleward" color="#ff6b6b" />
      <MarkerView marker={equator} label="▲ equatorward" color="#6bc8ff" />
    </View>
  )
}

function MarkerView({
  marker,
  label,
  color,
}: {
  marker: Marker
  label: string
  color: string
}) {
  const reticleStyle = useAnimatedStyle(() => ({
    opacity: marker.mode.get() === 1 ? 1 : 0,
    transform: [
      { translateX: marker.x.get() - RETICLE / 2 },
      { translateY: marker.y.get() - RETICLE / 2 },
    ],
  }))
  const edgeStyle = useAnimatedStyle(() => ({
    opacity: marker.mode.get() === 2 ? 1 : 0,
    transform: [
      { translateX: marker.x.get() - RETICLE / 2 },
      { translateY: marker.y.get() - RETICLE / 2 },
    ],
  }))
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${marker.angle.get()}deg` }],
  }))

  return (
    <>
      <Animated.View style={[styles.anchor, reticleStyle]}>
        <View style={[styles.ring, { borderColor: color }]} />
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.label, { color }]}>{label}</Text>
      </Animated.View>
      <Animated.View style={[styles.anchor, edgeStyle]}>
        <Animated.View style={[styles.edgeArrowWrap, arrowStyle]}>
          <Text style={[styles.edgeArrow, { color }]}>▲</Text>
        </Animated.View>
        <Text style={[styles.edgeLabel, { color }]}>{label.slice(2)}</Text>
      </Animated.View>
    </>
  )
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: RETICLE,
    height: RETICLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: RETICLE,
    height: RETICLE,
    borderRadius: RETICLE / 2,
    borderWidth: 2,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: {
    position: 'absolute',
    top: RETICLE + 2,
    width: 140,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    textShadowColor: '#000',
    textShadowRadius: 3,
  },
  edgeArrowWrap: {
    width: RETICLE,
    height: RETICLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  edgeArrow: { fontSize: 26, textShadowColor: '#000', textShadowRadius: 3 },
  edgeLabel: {
    position: 'absolute',
    width: 120,
    top: -14,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    textShadowColor: '#000',
    textShadowRadius: 3,
  },
})
