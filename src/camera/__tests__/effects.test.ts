import { DEFAULT_EFFECTS, EFFECT_UNIFORMS, packEffects } from '../effects'
import { FRAME_UNIFORMS, SKSL } from '../shaderSource'

/** Uniform names in the order the shader declares them. */
const declared = [...SKSL.matchAll(/^uniform\s+(\w+)\s+(\w+);/gm)]
  .map(([, type, name]) => ({ type, name }))
  .filter((u) => u.type !== 'shader')

describe('shader uniform layout', () => {
  it('declares frame uniforms first, then effect uniforms, in order', () => {
    expect(declared.map((u) => u.name)).toEqual([
      ...FRAME_UNIFORMS.map(([n]) => n),
      ...EFFECT_UNIFORMS,
    ])
  })

  it('every effect uniform is a float', () => {
    const effect = declared.slice(FRAME_UNIFORMS.length)
    expect(effect.every((u) => u.type === 'float')).toBe(true)
  })

  it('packEffects yields one value per effect uniform', () => {
    const packed = packEffects(DEFAULT_EFFECTS)
    expect(packed).toHaveLength(EFFECT_UNIFORMS.length)
    expect(packed.every(Number.isFinite)).toBe(true)
  })

  it('packs fields to the right slots', () => {
    const p = packEffects({
      ...DEFAULT_EFFECTS,
      tint: { on: true, hue: 123, amount: 0.25 },
      violet: { on: false, hue: 300, amount: 0.4, darken: 0.2, gate: 0.9 },
      shimmer: { on: false, amount: 0.9, grain: 4, speed: 0.1, color: 1 },
    })
    const at = (n: (typeof EFFECT_UNIFORMS)[number]) => p[EFFECT_UNIFORMS.indexOf(n)]
    expect(at('tintHue')).toBe(123)
    expect(at('tintAmount')).toBe(0.25)
    expect(at('violetOn')).toBe(0)
    expect(at('violetHue')).toBe(300)
    expect(at('violetDarken')).toBe(0.2)
    expect(at('violetGate')).toBe(0.9)
    expect(at('shimmerOn')).toBe(0)
    expect(at('shimmerGrain')).toBe(4)
  })
})
