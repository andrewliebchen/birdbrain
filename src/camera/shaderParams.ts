import { useMemo } from 'react'
import { createSynchronizable, type FixedSynchronizable } from 'react-native-worklets'
import { DEFAULT_EFFECTS, EFFECT_UNIFORMS, packEffects } from './effects'

type Num = FixedSynchronizable<number>

/**
 * Values shared between the JS thread and VisionCamera's frame-processor
 * runtime. Synchronizables, not Reanimated shared values: onFrame runs on
 * VisionCamera's own worklet runtime. Read with getDirty(), write with
 * setDirty(); a torn read across fields for one frame is harmless here.
 */
export type ShaderParams = {
  /** Unit field vector in camera space (B_cam). */
  bx: Num
  by: Num
  bz: Num
  /** 1 once a field model and motion sample exist. */
  fieldValid: Num
  /** Vertical FOV of the upright camera image, degrees. */
  vFovDeg: Num
  /** Effect layer values, one per EFFECT_UNIFORMS entry, in that order. */
  effects: Num[]
  /** 1 while press-and-hold compare shows the raw camera. */
  compare: Num
  /** 1 = orientation test pattern (HANDOFF §8 test 3). */
  debugPattern: Num
  /** Written by the frame thread: upright image size in px. */
  imageWidth: Num
  imageHeight: Num
}

export const DEFAULTS = {
  vFovDeg: 65,
}

const num = (v: number): Num => createSynchronizable(v, { fixedType: true })

export function createShaderParams(): ShaderParams {
  return {
    bx: num(0),
    by: num(0),
    bz: num(-1),
    fieldValid: num(0),
    vFovDeg: num(DEFAULTS.vFovDeg),
    effects: packEffects(DEFAULT_EFFECTS).map(num),
    compare: num(0),
    debugPattern: num(0),
    imageWidth: num(0),
    imageHeight: num(0),
  }
}

/** Push effect settings to the frame thread (only values that changed). */
export function writeEffects(params: ShaderParams, values: number[]) {
  for (let i = 0; i < EFFECT_UNIFORMS.length; i++) {
    const slot = params.effects[i]
    if (slot.getDirty() !== values[i]) slot.setDirty(values[i])
  }
}

export function useShaderParams(): ShaderParams {
  return useMemo(() => createShaderParams(), [])
}
