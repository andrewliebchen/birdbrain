import * as Location from 'expo-location'
import type { ReactNode } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { useCameraPermission } from 'react-native-vision-camera'

/**
 * Asks for camera, then location. Location must be granted before CoreMotion's
 * true-north reference frame (M1) will work, so we request it up front.
 * Children render once the camera is allowed; a missing location grant is
 * reported to children so the HUD can warn about it.
 */
export function PermissionGate({
  children,
}: {
  children: (state: { hasLocation: boolean }) => ReactNode
}) {
  const camera = useCameraPermission()
  const [location, requestLocation] = Location.useForegroundPermissions()

  const hasLocation = location?.granted ?? false
  const locationUndetermined =
    location == null || location.status === Location.PermissionStatus.UNDETERMINED

  if (camera.hasPermission && !locationUndetermined) {
    return <>{children({ hasLocation })}</>
  }

  const onContinue = async () => {
    if (camera.canRequestPermission) {
      await camera.requestPermission()
    }
    if (locationUndetermined) {
      await requestLocation()
    }
    if (!camera.hasPermission && !camera.canRequestPermission) {
      await Linking.openSettings()
    }
  }

  const cameraBlocked = !camera.hasPermission && !camera.canRequestPermission

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Magnetic Vision</Text>
      <Text style={styles.body}>
        This app overlays a guess at how migratory birds might sense Earth&apos;s
        magnetic field. It needs the camera to show the view, and your location
        to work out the field where you are and which way is true north.
      </Text>
      <Pressable style={styles.button} onPress={onContinue}>
        <Text style={styles.buttonText}>
          {cameraBlocked ? 'Open Settings' : 'Continue'}
        </Text>
      </Pressable>
      {cameraBlocked && (
        <Text style={styles.note}>
          Camera access was denied. Turn it on in Settings to continue.
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    padding: 32,
    gap: 20,
  },
  title: { color: '#fff', fontSize: 28, fontWeight: '600' },
  body: { color: '#ccc', fontSize: 16, lineHeight: 23 },
  button: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { color: '#000', fontSize: 17, fontWeight: '600' },
  note: { color: '#f99', fontSize: 14 },
})
