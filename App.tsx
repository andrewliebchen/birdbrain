import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { createSynchronizable } from 'react-native-worklets'
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { MagneticCamera } from './src/camera/MagneticCamera'
import { PermissionGate } from './src/permissions/PermissionGate'
import { useFieldModel } from './src/sensors/useFieldModel'
import { useFieldMotion } from './src/sensors/useFieldMotion'
import { AxisMarkers } from './src/ui/AxisMarkers'
import { DebugHud } from './src/ui/DebugHud'

/** Starting guess for the main wide camera's vertical FOV in portrait; calibrate in-app (HANDOFF §7). */
const DEFAULT_VFOV_DEG = 65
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
  const debugPattern = useMemo(
    () => createSynchronizable(0, { fixedType: true }),
    [],
  )
  const [patternOn, setPatternOn] = useState(false)

  const togglePattern = () => {
    const next = !patternOn
    setPatternOn(next)
    debugPattern.setDirty(next ? 1 : 0)
  }

  const imageSize = useMemo(
    () => ({
      width: createSynchronizable(0, { fixedType: true }),
      height: createSynchronizable(0, { fixedType: true }),
    }),
    [],
  )

  const motion = useFieldMotion(isForeground)
  const field = useFieldModel(hasLocation)
  const [hudOn, setHudOn] = useState(true)
  const [vFovDeg, setVFovDeg] = useState(DEFAULT_VFOV_DEG)
  const stepFov = (d: number) =>
    setVFovDeg((v) => Math.min(100, Math.max(30, v + d)))

  return (
    <View style={styles.root}>
      <MagneticCamera
        isActive={isForeground}
        debugPattern={debugPattern}
        imageSize={imageSize}
      />
      <AxisMarkers
        field={field}
        vFovDeg={vFovDeg}
        imageSize={imageSize}
        enabled={isForeground}
      />
      {hudOn && (
        <View style={[styles.hud, { top: insets.top + 8 }]}>
          <DebugHud motion={motion} field={field} hasLocation={hasLocation} />
        </View>
      )}
      <View style={[styles.toolbar, { bottom: insets.bottom + 16 }]}>
        <View style={styles.row}>
          <Pressable style={styles.chip} onPress={togglePattern}>
            <Text style={styles.chipText}>
              Test pattern: {patternOn ? 'on' : 'off'}
            </Text>
          </Pressable>
          <Pressable style={styles.chip} onPress={() => setHudOn((v) => !v)}>
            <Text style={styles.chipText}>HUD: {hudOn ? 'on' : 'off'}</Text>
          </Pressable>
        </View>
        <View style={[styles.row, styles.chip, styles.fov]}>
          <Pressable hitSlop={10} onPress={() => stepFov(-FOV_STEP_DEG)}>
            <Text style={styles.fovBtn}>−</Text>
          </Pressable>
          <Text style={styles.chipText}>vFOV {vFovDeg.toFixed(1)}°</Text>
          <Pressable hitSlop={10} onPress={() => stepFov(FOV_STEP_DEG)}>
            <Text style={styles.fovBtn}>+</Text>
          </Pressable>
        </View>
        {!hasLocation && (
          <Text style={styles.warn}>
            Location is off. True north and the field model won't be
            available.
          </Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  hud: { position: 'absolute', left: 12, right: 12 },
  row: { flexDirection: 'row', gap: 8 },
  toolbar: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chipText: { color: '#fff', fontSize: 15 },
  fov: { alignItems: 'center', gap: 16 },
  fovBtn: { color: '#fff', fontSize: 22, fontWeight: '600', paddingHorizontal: 6 },
  warn: { color: '#fc6', fontSize: 13, textAlign: 'center' },
})
