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
  screenFocal,
  type Viewport,
} from '../math/projection'
import type { Vec3 } from '../math/vec'

const RETICLE = 28
const ARROW = 44
const EDGE_MARGIN = 34
const EDGE_LABEL_OFFSET = 36
const LABEL_W = 120
const LABEL_H = 18
const COLOR = '#fff'

/** 0 hidden, 1 on screen (reticle + falloff ring), 2 off screen (edge arrow). */
type Marker = {
  mode: SharedValue<number>
  x: SharedValue<number>
  y: SharedValue<number>
  angle: SharedValue<number>
  /** Radius where the effect falls to half strength, screen points. */
  ring: SharedValue<number>
}

function useMarker(): Marker {
  const mode = useSharedValue(0)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const angle = useSharedValue(0)
  const ring = useSharedValue(0)
  return useMemo(() => ({ mode, x, y, angle, ring }), [mode, x, y, angle, ring])
}

function updateMarker(m: Marker, vCam: Vec3, vp: Viewport, ringR: number) {
  const p = projectToScreen(vCam, vp)
  if (p.onScreen) {
    m.mode.set(1)
    m.x.set(p.x)
    m.y.set(p.y)
    m.ring.set(ringR)
  } else {
    const e = edgeIndicator(vCam, vp, EDGE_MARGIN)
    m.mode.set(2)
    m.x.set(e.x)
    m.y.set(e.y)
    m.angle.set(e.angleDeg)
  }
}

/**
 * Tangent of the angle off the field axis where the shader's weight
 * |cos θ|^focus drops to 0.5.
 */
function halfStrengthTan(focus: number): number {
  const c = Math.pow(0.5, 1 / Math.max(focus, 1))
  return Math.sqrt(1 - c * c) / c
}

type Props = {
  field: FieldModel | null
  vFovDeg: number
  /** Shader hotspot exponent, so the ring matches the effect's spread. */
  focus: number
  params: ShaderParams
  enabled: boolean
}

/**
 * Guides to both ends of the field axis, where the effect is strongest: a
 * reticle with a ring at the effect's half-strength edge when on screen, an
 * edge arrow pointing the way to turn when not. "Toward pole" is the end below
 * the horizon. Positions are computed on the JS thread for every motion sample
 * and pushed to the UI thread as shared values, so React does not re-render.
 */
export function AxisMarkers({ field, vFovDeg, focus, params, enabled }: Props) {
  const { width, height } = useWindowDimensions()
  const pole = useMarker()
  const equator = useMarker()

  // Latest inputs, read from the motion listener without resubscribing.
  const inputs = useRef({ field, vFovDeg, focus, width, height })
  useEffect(() => {
    inputs.current = { field, vFovDeg, focus, width, height }
  }, [field, vFovDeg, focus, width, height])

  useEffect(() => {
    if (!enabled) return
    const sub = FieldMotion.addListener('onMotion', (e) => {
      const { field: f, vFovDeg: fov, focus: k, width: w, height: h } = inputs.current
      const imgW = params.imageWidth.getDirty()
      const imgH = params.imageHeight.getDirty()
      if (f == null || imgW <= 0 || imgH <= 0) {
        pole.mode.set(0)
        equator.mode.set(0)
        return
      }
      const vp: Viewport = { width: w, height: h, imageWidth: imgW, imageHeight: imgH, vFovDeg: fov }
      // Exact at the screen center; a fine guide elsewhere.
      const ringR = Math.min(screenFocal(vp) * halfStrengthTan(k), 2 * h)
      const sign = f.bRef[2] <= 0 ? 1 : -1
      const poleRef: Vec3 = [sign * f.bRef[0], sign * f.bRef[1], sign * f.bRef[2]]
      const poleCam = fieldInCamera(e.rot, poleRef)
      updateMarker(pole, poleCam, vp, ringR)
      updateMarker(equator, [-poleCam[0], -poleCam[1], -poleCam[2]], vp, ringR)
    })
    return () => sub.remove()
  }, [enabled, params, pole, equator])

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <MarkerView marker={pole} label="Toward pole" />
      <MarkerView marker={equator} label="Toward equator" />
    </View>
  )
}

function MarkerView({ marker, label }: { marker: Marker; label: string }) {
  const ringStyle = useAnimatedStyle(() => {
    const r = marker.ring.get()
    return {
      opacity: marker.mode.get() === 1 ? 1 : 0,
      width: 2 * r,
      height: 2 * r,
      borderRadius: r,
      transform: [
        { translateX: marker.x.get() - r },
        { translateY: marker.y.get() - r },
      ],
    }
  })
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
      { translateX: marker.x.get() - ARROW / 2 },
      { translateY: marker.y.get() - ARROW / 2 },
    ],
  }))
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${marker.angle.get()}deg` }],
  }))
  // Label on the screen-center side of the arrow, so it never runs off the edge.
  const edgeLabelStyle = useAnimatedStyle(() => {
    const a = (marker.angle.get() * Math.PI) / 180
    return {
      transform: [
        { translateX: -Math.sin(a) * EDGE_LABEL_OFFSET },
        { translateY: Math.cos(a) * EDGE_LABEL_OFFSET },
      ],
    }
  })

  return (
    <>
      <Animated.View style={[styles.falloff, ringStyle]} />
      <Animated.View style={[styles.reticle, reticleStyle]}>
        <View style={styles.ring} />
        <View style={styles.dot} />
        <Text style={[styles.label, styles.reticleLabel]}>{label}</Text>
      </Animated.View>
      <Animated.View style={[styles.arrowAnchor, edgeStyle]}>
        <Animated.View style={[styles.arrowWrap, arrowStyle]}>
          <View style={styles.triangle} />
        </Animated.View>
        <Animated.Text style={[styles.label, styles.edgeLabel, edgeLabelStyle]}>
          {label}
        </Animated.Text>
      </Animated.View>
    </>
  )
}

const shadow = {
  textShadowColor: 'rgba(0,0,0,0.8)',
  textShadowRadius: 4,
} as const

const styles = StyleSheet.create({
  falloff: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  reticle: {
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
    borderColor: COLOR,
  },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: COLOR },
  label: {
    position: 'absolute',
    width: LABEL_W,
    height: LABEL_H,
    textAlign: 'center',
    color: COLOR,
    fontSize: 13,
    fontWeight: '600',
    ...shadow,
  },
  reticleLabel: { top: RETICLE + 4 },
  arrowAnchor: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: ARROW,
    height: ARROW,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowWrap: {
    width: ARROW,
    height: ARROW,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Points up; arrowStyle rotates it toward the target.
  triangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 18,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: COLOR,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 0 },
  },
  edgeLabel: { left: (ARROW - LABEL_W) / 2, top: (ARROW - LABEL_H) / 2 },
})
