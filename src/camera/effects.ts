/**
 * Composable effect layers. Every layer is weighted by the same field
 * hotspot (|ray · B_cam|^focus × strength × light gate), then applied in
 * LAYER_ORDER. Contours are a data readout, not a perception claim.
 */

export type EffectSettings = {
  /** Master amount for all layers, 0..1. */
  strength: number
  /** Hotspot exponent, 1..16 (HANDOFF's "sharpness"). */
  focus: number
  contrast: { on: boolean; amount: number } // −1 flat … +1 punchy
  saturation: { on: boolean; amount: number } // −1 grey … +1 vivid
  tint: { on: boolean; hue: number; amount: number } // hue 0..360°, amount 0..1
  veil: { on: boolean; amount: number } // −1 darker … +1 lighter
  shimmer: {
    on: boolean
    amount: number // 0..1
    grain: number // cell size in px, 1..8
    speed: number // 0 slow drift … 1 fast flicker
    color: number // 0 mono … 1 per-channel noise
  }
  contours: { on: boolean; opacity: number; spacing: number } // spacing in degrees
}

export type LayerId = Exclude<keyof EffectSettings, 'strength' | 'focus'>

/** Application order in the shader. */
export const LAYER_ORDER: LayerId[] = [
  'saturation',
  'contrast',
  'tint',
  'veil',
  'shimmer',
  'contours',
]

/** Defaults: a little tint, contrast and shimmer. */
export const DEFAULT_EFFECTS: EffectSettings = {
  strength: 0.7,
  focus: 4,
  contrast: { on: true, amount: 0.35 },
  saturation: { on: false, amount: -0.5 },
  tint: { on: true, hue: 265, amount: 0.3 },
  veil: { on: false, amount: -0.4 },
  shimmer: { on: true, amount: 0.3, grain: 2, speed: 0.5, color: 0.2 },
  contours: { on: false, opacity: 0.7, spacing: 10 },
}

/**
 * Effect uniforms, in declaration order. The shader's declarations and the
 * per-frame uniform array are both generated from this list, so they can't
 * drift apart. All are `float`.
 */
export const EFFECT_UNIFORMS = [
  'strength',
  'focus',
  'contrastOn',
  'contrast',
  'saturationOn',
  'saturation',
  'tintOn',
  'tintHue',
  'tintAmount',
  'veilOn',
  'veil',
  'shimmerOn',
  'shimmerAmount',
  'shimmerGrain',
  'shimmerSpeed',
  'shimmerColor',
  'contoursOn',
  'contoursOpacity',
  'contoursSpacing',
] as const

type EffectUniform = (typeof EFFECT_UNIFORMS)[number]

const b = (on: boolean) => (on ? 1 : 0)

/** Flatten settings into uniform values, in EFFECT_UNIFORMS order. */
export function packEffects(s: EffectSettings): number[] {
  const v: Record<EffectUniform, number> = {
    strength: s.strength,
    focus: s.focus,
    contrastOn: b(s.contrast.on),
    contrast: s.contrast.amount,
    saturationOn: b(s.saturation.on),
    saturation: s.saturation.amount,
    tintOn: b(s.tint.on),
    tintHue: s.tint.hue,
    tintAmount: s.tint.amount,
    veilOn: b(s.veil.on),
    veil: s.veil.amount,
    shimmerOn: b(s.shimmer.on),
    shimmerAmount: s.shimmer.amount,
    shimmerGrain: s.shimmer.grain,
    shimmerSpeed: s.shimmer.speed,
    shimmerColor: s.shimmer.color,
    contoursOn: b(s.contours.on),
    contoursOpacity: s.contours.opacity,
    contoursSpacing: s.contours.spacing,
  }
  return EFFECT_UNIFORMS.map((name) => v[name])
}

/** `uniform float x;` lines for the shader source. */
export const EFFECT_UNIFORM_DECLS = EFFECT_UNIFORMS.map(
  (n) => `uniform float ${n};`,
).join('\n')
