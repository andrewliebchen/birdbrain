import { Skia } from '@shopify/react-native-skia'
import { SKSL } from './shaderSource'

const effect = Skia.RuntimeEffect.Make(SKSL)
if (effect == null) {
  throw new Error('Failed to compile magnetic vision SkSL shader')
}
export const fieldEffect = effect
