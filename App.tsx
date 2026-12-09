import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { MagneticCamera } from './src/camera/MagneticCamera'
import { DEFAULT_EFFECTS, packEffects, type EffectSettings } from './src/camera/effects'
import { DEFAULTS, useShaderParams, writeEffects } from './src/camera/shaderParams'
import { useFieldCameraSync } from './src/field/useFieldCameraSync'
import { PermissionGate } from './src/permissions/PermissionGate'
import { useFieldModel } from './src/sensors/useFieldModel'
import { useFieldMotion } from './src/sensors/useFieldMotion'
import { AxisMarkers } from './src/ui/AxisMarkers'
import { Controls } from './src/ui/Controls'
import { DebugHud } from './src/ui/DebugHud'

const FOV_STEP_DEG = 0.5

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <View style={styles.root}>
        <PermissionGate>
          {({ hasLocation }) => <CameraScreen hasLocation={hasLocation} />}
        </PermissionGate>
      </View>
    </SafeAreaProvider>
  )
}

function useIsForeground() {
  const [active, setActive] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) =>
      setActive(s === 'active'),
    )
    return () => sub.remove()
  }, [])
  return active
}

function CameraScreen({ hasLocation }: { hasLocation: boolean }) {
  const insets = useSafeAreaInsets()
  const isForeground = useIsForeground()
  const params = useShaderParams()

  const motion = useFieldMotion(isForeground)
  const field = useFieldModel(hasLocation)
  useFieldCameraSync(field, params, isForeground)

  const [settings, setSettings] = useState<EffectSettings>(DEFAULT_EFFECTS)
  useEffect(() => writeEffects(params, packEffects(settings)), [params, settings])

  const [controlsOn, setControlsOn] = useState(true)
  const [comparing, setComparing] = useState(false)
  const setCompare = (on: boolean) => {
    setComparing(on)
    params.compare.setDirty(on ? 1 : 0)
  }

  // Debug tools (HANDOFF §7): HUD, axis markers, test pattern, FOV calibration.
  const [devOn, setDevOn] = useState(false)
  const [patternOn, setPatternOn] = useState(false)
  const [vFovDeg, setVFovDeg] = useState(DEFAULTS.vFovDeg)
  useEffect(() => params.debugPattern.setDirty(patternOn ? 1 : 0), [params, patternOn])
  useEffect(() => params.vFovDeg.setDirty(vFovDeg), [params, vFovDeg])
  const stepFov = (d: number) =>
    setVFovDeg((v) => Math.min(100, Math.max(30, v + d)))

  return (
    <View style={styles.root}>
      <MagneticCamera isActive={isForeground} params={params} />

      {/* Tap: show/hide controls. Press and hold: compare with the raw camera. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setControlsOn((v) => !v)}
        onLongPress={() => setCompare(true)}
        onPressOut={() => comparing && setCompare(false)}
        delayLongPress={200}
      />

      {devOn && (
        <AxisMarkers
          field={field}
          vFovDeg={vFovDeg}
          params={params}
          enabled={isForeground}
        />
      )}

      <View
        pointerEvents="box-none"
        style={[styles.top, { top: insets.top + 8 }]}
      >
        {/* Top-left: the Expo dev-tools button lives top-right in dev builds. */}
        <Pressable
          onPress={() => setDevOn((v) => !v)}
          hitSlop={8}
          style={[styles.devBtn, devOn && styles.devBtnOn]}
        >
          <Text style={[styles.devText, devOn && styles.devTextOn]}>dev</Text>
        </Pressable>
        <View style={styles.hud}>
          {devOn && (
            <DebugHud motion={motion} field={field} hasLocation={hasLocation} />
          )}
        </View>
      </View>

      {comparing && (
        <View pointerEvents="none" style={[styles.compare, { top: insets.top + 12 }]}>
          <Text style={styles.compareText}>Raw camera</Text>
        </View>
      )}

      <View
        pointerEvents="box-none"
        style={[styles.bottom, { bottom: insets.bottom + 12 }]}
      >
        {devOn && (
          <View style={styles.row}>
            <Pressable style={styles.chip} onPress={() => setPatternOn((v) => !v)}>
              <Text style={styles.chipText}>pattern {patternOn ? 'on' : 'off'}</Text>
            </Pressable>
            <View style={[styles.row, styles.chip, styles.fov]}>
              <Pressable hitSlop={10} onPress={() => stepFov(-FOV_STEP_DEG)}>
                <Text style={styles.fovBtn}>−</Text>
              </Pressable>
              <Text style={styles.chipText}>vFOV {vFovDeg.toFixed(1)}°</Text>
              <Pressable hitSlop={10} onPress={() => stepFov(FOV_STEP_DEG)}>
                <Text style={styles.fovBtn}>+</Text>
              </Pressable>
            </View>
          </View>
        )}
        {!hasLocation && (
          <Text style={styles.warn}>
            Location is off, so the field model isn't available.
          </Text>
        )}
        {controlsOn && !comparing && (
          <Controls settings={settings} onChange={setSettings} />
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  hud: { flex: 1 },
  devBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  devBtnOn: { backgroundColor: 'rgba(255,255,255,0.9)' },
  devText: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
  devTextOn: { color: '#000' },
  compare: { position: 'absolute', alignSelf: 'center' },
  compareText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bottom: { position: 'absolute', left: 12, right: 12, gap: 8 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { color: '#fff', fontSize: 14 },
  fov: { alignItems: 'center', gap: 14 },
  fovBtn: { color: '#fff', fontSize: 20, fontWeight: '600', paddingHorizontal: 6 },
  warn: { color: '#fc6', fontSize: 13, textAlign: 'center' },
})
