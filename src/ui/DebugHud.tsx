import { StyleSheet, Text, View } from 'react-native'
import type { MagAccuracy } from '../../modules/field-motion'
import type { FieldModel } from '../field/wmm'
import { CM_CONVENTION, conventionErrors } from '../math/frames'
import { angleDeg, length, type Vec3 } from '../math/vec'
import { azEl, cameraAzEl, fieldInCamera } from '../math/projection'
import type { MotionState } from '../sensors/useFieldMotion'

type Props = {
  motion: MotionState
  field: FieldModel | null
  hasLocation: boolean
}

const DEG = 180 / Math.PI

const ACCURACY_LABEL: Record<MagAccuracy, string> = {
  [-1]: 'uncalibrated',
  0: 'low',
  1: 'medium',
  2: 'high',
}

const f1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '–')
const f2 = (n: number) => (n >= 0 ? ' ' : '') + n.toFixed(2)
const vec = (v: Vec3) => `(${f2(v[0])}, ${f2(v[1])}, ${f2(v[2])})`

export function DebugHud({ motion, field, hasLocation }: Props) {
  const s = motion.sample

  if (!motion.available) {
    return (
      <View style={styles.panel}>
        <Text style={styles.warn}>
          True-north device motion is not available on this device.
        </Text>
      </View>
    )
  }
  if (s == null) {
    return (
      <View style={styles.panel}>
        <Text style={styles.line}>Waiting for motion…</Text>
      </View>
    )
  }

  const errs = conventionErrors(s.rot, s.gravity)
  // Regression guard for the validated convention: the other one should be the worse fit whenever the phone is tilted.
  const otherWins = CM_CONVENTION === 'R' ? errs.RT + 5 < errs.R : errs.R + 5 < errs.RT
  const [roll, pitch] = s.euler
  const cam = cameraAzEl(s.rot)

  return (
    <View style={styles.panel} pointerEvents="none">
      <Text style={styles.line}>
        heading {f1(s.heading)}°  pitch {f1(pitch * DEG)}°  roll {f1(roll * DEG)}°
        {s.frame !== 'trueNorth' && <Text style={styles.warn}>  ({s.frame})</Text>}
      </Text>
      <Text style={styles.line}>
        mag {f1(length(s.mag))} µT  accuracy{' '}
        <Text style={s.magAccuracy < 1 ? styles.warn : undefined}>
          {ACCURACY_LABEL[s.magAccuracy]}
        </Text>
        {otherWins && <Text style={styles.warn}>  rotation check FAILED</Text>}
      </Text>
      <FieldLines field={field} hasLocation={hasLocation} rot={s.rot} />
      <Text style={styles.line}>
        camera  az {f1(cam.azimuthDeg)}°  el {f1(cam.elevationDeg)}°
      </Text>
    </View>
  )
}

function FieldLines({
  field,
  hasLocation,
  rot,
}: {
  field: FieldModel | null
  hasLocation: boolean
  rot: number[]
}) {
  if (field == null) {
    return (
      <Text style={styles.warn}>
        {hasLocation ? 'field: waiting for location…' : 'field: location is off'}
      </Text>
    )
  }
  const poleRef: Vec3 =
    field.bRef[2] <= 0 ? field.bRef : [-field.bRef[0], -field.bRef[1], -field.bRef[2]]
  const pole = azEl(poleRef)
  const bCam = fieldInCamera(rot, field.bRef)
  const poleCam = fieldInCamera(rot, poleRef)
  const offAxis = angleDeg(poleCam, [0, 0, -1])
  const dir = field.declinationDeg >= 0 ? 'E' : 'W'

  return (
    <>
      <Text style={styles.line}>
        {field.modelName}  D {f1(Math.abs(field.declinationDeg))}°{dir}  I{' '}
        {f1(field.inclinationDeg)}°  F {f1(field.totalNt / 1000)} µT
      </Text>
      <Text style={styles.line}>B_cam {vec(bCam)}</Text>
      <Text style={styles.line}>
        poleward  az {f1(pole.azimuthDeg)}°  el {f1(pole.elevationDeg)}°  ·  {f1(offAxis)}° from center
      </Text>
    </>
  )
}

const mono = 'Menlo'

const styles = StyleSheet.create({
  panel: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  line: { color: '#fff', fontFamily: mono, fontSize: 12 },
  warn: { color: '#fc6', fontFamily: mono, fontSize: 12 },
})
