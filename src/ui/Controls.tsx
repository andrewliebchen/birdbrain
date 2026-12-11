import Slider from '@react-native-community/slider'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import type { EffectSettings, LayerId } from '../camera/effects'
import type { Lens } from '../camera/lensFov'

/** Per-lens FOV calibration and the orientation test pattern (HANDOFF §7). */
export type Calibration = {
  lens: Lens
  vFovDeg: number
  onVFov: (deg: number) => void
  /** Present when this lens's FOV was set by hand and can go back to its default. */
  onResetVFov?: () => void
  patternOn: boolean
  onPattern: (on: boolean) => void
}

type Props = {
  settings: EffectSettings
  onChange: (next: EffectSettings) => void
  calibration: Calibration
}

type Tab = 'field' | 'lens' | LayerId

const isLayer = (t: Tab): t is LayerId => t !== 'field' && t !== 'lens'

const LABELS: Record<Tab, string> = {
  field: 'Field',
  lens: 'Calibrate',
  saturation: 'Saturation',
  contrast: 'Contrast',
  tint: 'Tint',
  violet: 'Violet',
  veil: 'Veil',
  shimmer: 'Shimmer',
  contours: 'Contours',
}

/** Display order of the chips (shader order is LAYER_ORDER). */
const TABS: Tab[] = [
  'field',
  'violet',
  'tint',
  'contrast',
  'shimmer',
  'saturation',
  'veil',
  'contours',
  'lens',
]

/** Slider range for vertical FOV, by lens. */
const FOV_RANGE: Record<Lens, [number, number]> = { wide: [45, 85], ultra: [80, 125] }

const pct = (v: number) => `${Math.round(v * 100)}`
const signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`

/**
 * Compact layer controls: one chip per layer (dot = on), and the selected
 * layer's switch and sliders below.
 */
export function Controls({ settings, onChange, calibration }: Props) {
  const [tab, setTab] = useState<Tab>('violet')

  const setLayer = <K extends LayerId>(id: K, patch: Partial<EffectSettings[K]>) =>
    onChange({ ...settings, [id]: { ...settings[id], ...patch } })

  return (
    <View style={styles.card}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {TABS.map((t) => {
          const active = t === tab
          const on = !isLayer(t) || settings[t].on
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.pill, active && styles.pillActive]}
              hitSlop={4}
            >
              {isLayer(t) && (
                <View
                  style={[
                    styles.dot,
                    on && styles.dotOn,
                    active && styles.dotActive,
                    active && on && styles.dotActiveOn,
                  ]}
                />
              )}
              <Text
                style={[
                  styles.pillText,
                  on && styles.pillTextOn,
                  active && styles.pillTextActive,
                ]}
              >
                {LABELS[t]}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>

      {tab === 'lens' ? (
        <LensCalibration {...calibration} />
      ) : tab === 'field' ? (
        <>
          <Row
            label="Strength"
            value={settings.strength}
            min={0}
            max={1}
            display={pct(settings.strength)}
            onChange={(strength) => onChange({ ...settings, strength })}
          />
          <Row
            label="Focus"
            value={settings.focus}
            min={1}
            max={16}
            display={settings.focus.toFixed(1)}
            onChange={(focus) => onChange({ ...settings, focus })}
          />
        </>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.headerText}>
              {LABELS[tab]} {settings[tab].on ? 'on' : 'off'}
            </Text>
            <Switch
              value={settings[tab].on}
              onValueChange={(on) => setLayer(tab, { on })}
              trackColor={{ true: '#08c', false: undefined }}
              thumbColor="#fff"
              style={styles.switch}
            />
          </View>
          <LayerSliders key={tab} tab={tab} settings={settings} setLayer={setLayer} />
        </>
      )}
    </View>
  )
}

function LensCalibration({
  lens,
  vFovDeg,
  onVFov,
  onResetVFov,
  patternOn,
  onPattern,
}: Calibration) {
  const [min, max] = FOV_RANGE[lens]
  return (
    <>
      <Text style={styles.note}>
        This doesn’t zoom. It tells the effect how wide the current lens sees.
        Pan slowly: if the markers slide against distant scenery, adjust it.
      </Text>
      <Row
        label={lens === 'wide' ? 'FOV 1×' : 'FOV 0.5×'}
        value={vFovDeg}
        min={min}
        max={max}
        step={0.5}
        display={`${vFovDeg.toFixed(1)}°`}
        onChange={onVFov}
      />
      <View style={styles.header}>
        <Text style={styles.headerText}>Test pattern</Text>
        {onResetVFov != null && (
          <Pressable onPress={onResetVFov} hitSlop={8}>
            <Text style={styles.reset}>Reset FOV</Text>
          </Pressable>
        )}
        <Switch
          value={patternOn}
          onValueChange={onPattern}
          trackColor={{ true: '#08c', false: undefined }}
          thumbColor="#fff"
          style={styles.switch}
        />
      </View>
    </>
  )
}

function LayerSliders({
  tab,
  settings: s,
  setLayer,
}: {
  tab: LayerId
  settings: EffectSettings
  setLayer: <K extends LayerId>(id: K, patch: Partial<EffectSettings[K]>) => void
}) {
  switch (tab) {
    case 'contrast':
      return (
        <Row
          label="Low ↔ High"
          value={s.contrast.amount}
          min={-1}
          max={1}
          display={signed(s.contrast.amount)}
          onChange={(amount) => setLayer('contrast', { amount })}
        />
      )
    case 'saturation':
      return (
        <Row
          label="Grey ↔ Vivid"
          value={s.saturation.amount}
          min={-1}
          max={1}
          display={signed(s.saturation.amount)}
          onChange={(amount) => setLayer('saturation', { amount })}
        />
      )
    case 'tint':
      return (
        <>
          <Row
            label="Hue"
            value={s.tint.hue}
            min={0}
            max={360}
            step={1}
            display={`${Math.round(s.tint.hue)}°`}
            color={`hsl(${Math.round(s.tint.hue)}, 90%, 60%)`}
            onChange={(hue) => setLayer('tint', { hue })}
          />
          <Row
            label="Amount"
            value={s.tint.amount}
            min={0}
            max={1}
            display={pct(s.tint.amount)}
            onChange={(amount) => setLayer('tint', { amount })}
          />
        </>
      )
    case 'violet':
      return (
        <>
          <Row
            label="Hue"
            value={s.violet.hue}
            min={240}
            max={330}
            step={1}
            display={`${Math.round(s.violet.hue)}°`}
            color={`hsl(${Math.round(s.violet.hue)}, 90%, 65%)`}
            onChange={(hue) => setLayer('violet', { hue })}
          />
          <Row
            label="Amount"
            value={s.violet.amount}
            min={0}
            max={1}
            display={pct(s.violet.amount)}
            onChange={(amount) => setLayer('violet', { amount })}
          />
          <Row
            label="Darken"
            value={s.violet.darken}
            min={0}
            max={1}
            display={pct(s.violet.darken)}
            onChange={(darken) => setLayer('violet', { darken })}
          />
          <Row
            label="Blue light"
            value={s.violet.gate}
            min={0}
            max={1}
            display={pct(s.violet.gate)}
            onChange={(gate) => setLayer('violet', { gate })}
          />
        </>
      )
    case 'veil':
      return (
        <Row
          label="Dark ↔ Light"
          value={s.veil.amount}
          min={-1}
          max={1}
          display={signed(s.veil.amount)}
          onChange={(amount) => setLayer('veil', { amount })}
        />
      )
    case 'shimmer':
      return (
        <>
          <Row
            label="Amount"
            value={s.shimmer.amount}
            min={0}
            max={1}
            display={pct(s.shimmer.amount)}
            onChange={(amount) => setLayer('shimmer', { amount })}
          />
          <Row
            label="Grain"
            value={s.shimmer.grain}
            min={1}
            max={8}
            step={1}
            display={`${s.shimmer.grain}px`}
            onChange={(grain) => setLayer('shimmer', { grain })}
          />
          <Row
            label="Speed"
            value={s.shimmer.speed}
            min={0}
            max={1}
            display={pct(s.shimmer.speed)}
            onChange={(speed) => setLayer('shimmer', { speed })}
          />
          <Row
            label="Color"
            value={s.shimmer.color}
            min={0}
            max={1}
            display={pct(s.shimmer.color)}
            onChange={(color) => setLayer('shimmer', { color })}
          />
        </>
      )
    case 'contours':
      return (
        <>
          <Text style={styles.note}>A data readout, not a guess at perception.</Text>
          <Row
            label="Opacity"
            value={s.contours.opacity}
            min={0}
            max={1}
            display={pct(s.contours.opacity)}
            onChange={(opacity) => setLayer('contours', { opacity })}
          />
          <Row
            label="Spacing"
            value={s.contours.spacing}
            min={5}
            max={30}
            step={5}
            display={`${s.contours.spacing}°`}
            onChange={(spacing) => setLayer('contours', { spacing })}
          />
        </>
      )
  }
}

function Row({
  label,
  value,
  min,
  max,
  step = 0,
  display,
  color = '#fff',
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  display: string
  color?: string
  onChange: (v: number) => void
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Slider
        style={styles.slider}
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        onValueChange={onChange}
        minimumTrackTintColor={color}
        maximumTrackTintColor="rgba(255,255,255,0.25)"
        thumbTintColor={color}
      />
      <Text style={styles.value}>{display}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  tabs: { gap: 4, paddingBottom: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillActive: { backgroundColor: 'rgba(255,255,255,0.9)' },
  pillText: { color: 'rgba(255,255,255,0.45)', fontSize: 14 },
  pillTextOn: { color: 'rgba(255,255,255,0.9)' },
  pillTextActive: { color: '#000', fontWeight: '600' },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  dotOn: { backgroundColor: '#7cf', borderColor: '#7cf' },
  dotActive: { borderColor: 'rgba(0,0,0,0.45)' },
  dotActiveOn: { backgroundColor: '#08c', borderColor: '#08c' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  headerText: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  switch: { transform: [{ scale: 0.75 }] },
  note: { color: 'rgba(255,255,255,0.6)', fontSize: 12, paddingHorizontal: 4 },
  reset: { color: '#7cf', fontSize: 13, marginLeft: 'auto', marginRight: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: 'rgba(255,255,255,0.75)', fontSize: 13, width: 84 },
  slider: { flex: 1, height: 30 },
  value: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    width: 36,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
})
