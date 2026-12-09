import { NativeModule, requireNativeModule } from 'expo'

import type { FieldMotionModuleEvents } from './FieldMotion.types'

declare class FieldMotionModule extends NativeModule<FieldMotionModuleEvents> {
  /** True if device motion with a true-north reference frame is supported. */
  isAvailable(): boolean
  /** Start streaming `onMotion` events at roughly `hz` per second. Needs location permission for true north. */
  start(hz: number): void
  stop(): void
}

export default requireNativeModule<FieldMotionModule>('FieldMotion')
