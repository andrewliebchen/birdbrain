import { StatusBar } from 'expo-status-bar'
import { type ReactNode, useEffect, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { MagneticCamera } from './src/camera/MagneticCamera'
import { DEFAULT_EFFECTS, packEffects, type EffectSettings } from './src/camera/effects'
import { type Lens, scaleVFov } from './src/camera/lensFov'
import { DEFAULTS, useShaderParams, writeEffects } from './src/camera/shaderParams'
import { useBackLenses } from './src/camera/useBackLenses'
import { useFieldCameraSync } from './src/field/useFieldCameraSync'
import { PermissionGate } from './src/permissions/PermissionGate'
import { useFieldModel } from './src/sensors/useFieldModel'
import { useFieldMotion } from './src/sensors/useFieldMotion'
import { AxisMarkers } from './src/ui/AxisMarkers'
import { Controls } from './src/ui/Controls'
import { LocateIcon, SlidersIcon } from './src/ui/Icons'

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

  const motionAvailable = useFieldMotion(isForeground)
  const field = useFieldModel(hasLocation)
  useFieldCameraSync(field, params, isForeground)

  const [settings, setSettings] = useState<EffectSettings>(DEFAULT_EFFECTS)
  useEffect(() => writeEffects(params, packEffects(settings)), [params, settings])

  // Informative mode: guides to where the effect is. On at launch, a tap hides it.
  const [infoOn, setInfoOn] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [comparing, setComparing] = useState(false)
  const setCompare = (on: boolean) => {
    setComparing(on)
    params.compare.setDirty(on ? 1 : 0)
  }
  // A tap on the camera closes whatever is open: settings first, then the guides.
  const onTapScreen = () => {
    if (settingsOpen) setSettingsOpen(false)
    else if (infoOn) setInfoOn(false)
  }

  // Lenses. The 0.5× FOV follows from the calibrated 1× one by focal length,
  // until it's calibrated on its own.
  const lenses = useBackLenses()
  const [lensPick, setLens] = useState<Lens>('wide')
  const lens: Lens = lensPick === 'ultra' && lenses.ultra != null ? 'ultra' : 'wide'
  const device = lens === 'ultra' ? lenses.ultra : lenses.wide
  const [fov, setFov] = useState<{ wide: number; ultra: number | null }>({
    wide: DEFAULTS.vFovDeg,
    ultra: null,
  })
  const ultraDefault = scaleVFov(
    fov.wide,
    lenses.wide?.focalLength,
    lenses.ultra?.focalLength,
  )
  const vFovDeg = lens === 'wide' ? fov.wide : (fov.ultra ?? ultraDefault)
  useEffect(() => params.vFovDeg.setDirty(vFovDeg), [params, vFovDeg])

  const [patternOn, setPatternOn] = useState(false)
  useEffect(() => params.debugPattern.setDirty(patternOn ? 1 : 0), [params, patternOn])

  if (device == null) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.message}>No back camera found.</Text>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <MagneticCamera device={device} isActive={isForeground} params={params} />

      {/* Tap: close settings or the guides. Press and hold: compare with the raw camera. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onTapScreen}
        onLongPress={() => setCompare(true)}
        onPressOut={() => comparing && setCompare(false)}
        delayLongPress={200}
      />

      {infoOn && (
        <AxisMarkers
          field={field}
          vFovDeg={vFovDeg}
          focus={settings.focus}
          params={params}
          enabled={isForeground}
        />
      )}

      <View
        pointerEvents="none"
        style={[styles.top, { top: insets.top + 12 }]}
      >
        {comparing ? (
          <Text style={styles.pill}>Raw camera</Text>
        ) : !motionAvailable ? (
          <Text style={[styles.pill, styles.warn]}>
            This iPhone can’t sense true-north orientation.
          </Text>
        ) : !hasLocation ? (
          <Text style={[styles.pill, styles.warn]}>
            Location is off, so the field can’t be shown.
          </Text>
        ) : field == null ? (
          <Text style={styles.pill}>Finding the field…</Text>
        ) : infoOn ? (
          <Text style={styles.hint}>
            The effect is strongest along Earth’s magnetic field lines. Follow
            the arrows to find it. Tap to hide.
          </Text>
        ) : null}
      </View>

      <View
        pointerEvents="box-none"
        style={[styles.bottom, { bottom: insets.bottom + 12 }]}
      >
        {settingsOpen && !comparing && (
          <Controls
            settings={settings}
            onChange={setSettings}
            calibration={{
              lens,
              vFovDeg,
              onVFov: (deg) => setFov((f) => ({ ...f, [lens]: deg })),
              onResetVFov:
                lens === 'ultra' && fov.ultra != null
                  ? () => setFov((f) => ({ ...f, ultra: null }))
                  : lens === 'wide' && fov.wide !== DEFAULTS.vFovDeg
                    ? () => setFov((f) => ({ ...f, wide: DEFAULTS.vFovDeg }))
                    : undefined,
              patternOn,
              onPattern: setPatternOn,
            }}
          />
        )}

        <View style={styles.bar} pointerEvents="box-none">
          <IconButton
            label={infoOn ? 'Hide field guides' : 'Show field guides'}
            active={infoOn}
            onPress={() => setInfoOn((v) => !v)}
          >
            <LocateIcon color={infoOn ? '#000' : '#fff'} />
          </IconButton>

          {lenses.ultra != null ? (
            <View style={styles.lenses}>
              {(['ultra', 'wide'] as const).map((l) => {
                const active = l === lens
                return (
                  <Pressable
                    key={l}
                    accessibilityRole="button"
                    accessibilityLabel={l === 'ultra' ? 'Ultra-wide lens' : 'Wide lens'}
                    accessibilityState={{ selected: active }}
                    onPress={() => setLens(l)}
                    hitSlop={6}
                    style={[styles.lens, active && styles.lensActive]}
                  >
                    <Text style={[styles.lensText, active && styles.lensTextActive]}>
                      {l === 'ultra' ? (active ? '0.5×' : '.5') : active ? '1×' : '1'}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ) : (
            <View />
          )}

          <IconButton
            label={settingsOpen ? 'Close settings' : 'Open settings'}
            active={settingsOpen}
            onPress={() => setSettingsOpen((v) => !v)}
          >
            <SlidersIcon
              color={settingsOpen ? '#000' : '#fff'}
              fill={settingsOpen ? '#fff' : '#333'}
            />
          </IconButton>
        </View>
      </View>
    </View>
  )
}

function IconButton({
  label,
  active,
  onPress,
  children,
}: {
  label: string
  active: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={8}
      style={[styles.iconBtn, active && styles.iconBtnActive]}
    >
      {children}
    </Pressable>
  )
}

const BTN = 44

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  message: { color: '#fff', fontSize: 15 },
  top: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  pill: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  warn: { color: '#fc6' },
  hint: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    overflow: 'hidden',
  },
  bottom: { position: 'absolute', left: 12, right: 12, gap: 12 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  iconBtn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  iconBtnActive: { backgroundColor: 'rgba(255,255,255,0.92)' },
  lenses: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  lens: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  lensActive: { backgroundColor: 'rgba(0,0,0,0.6)' },
  lensText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  lensTextActive: { color: '#7cf', fontSize: 13 },
})
