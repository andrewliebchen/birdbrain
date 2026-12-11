import { StyleSheet, View } from 'react-native'

/** Crosshair target: "show me where the field is". */
export function LocateIcon({ color, size = 22 }: { color: string; size?: number }) {
  const tick = size * 0.22
  const ringSize = size - 2 * tick + 4
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          borderWidth: 2,
          borderColor: color,
        }}
      />
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }} />
      {/* Ticks: top, bottom, left, right */}
      <View style={[s.tick, { top: 0, width: 2, height: tick, backgroundColor: color }]} />
      <View style={[s.tick, { bottom: 0, width: 2, height: tick, backgroundColor: color }]} />
      <View style={[s.tick, { left: 0, width: tick, height: 2, backgroundColor: color }]} />
      <View style={[s.tick, { right: 0, width: tick, height: 2, backgroundColor: color }]} />
    </View>
  )
}

/** Three sliders: the effect settings. */
export function SlidersIcon({
  color,
  fill,
  size = 22,
}: {
  color: string
  /** Knob fill: the button's background, so the track doesn't show through. */
  fill: string
  size?: number
}) {
  const knobs = [0.3, 0.7, 0.45]
  return (
    <View style={{ width: size, height: size, justifyContent: 'space-evenly' }}>
      {knobs.map((k, i) => (
        <View key={i} style={{ height: 8, justifyContent: 'center' }}>
          <View style={{ height: 2, borderRadius: 1, backgroundColor: color }} />
          <View
            style={{
              position: 'absolute',
              left: k * size - 4,
              width: 8,
              height: 8,
              borderRadius: 4,
              borderWidth: 2,
              borderColor: color,
              backgroundColor: fill,
            }}
          />
        </View>
      ))}
    </View>
  )
}

const s = StyleSheet.create({
  tick: { position: 'absolute', borderRadius: 1 },
})
