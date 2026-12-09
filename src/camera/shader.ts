import { Skia } from '@shopify/react-native-skia'

/**
 * M0 shader: pass-through, plus an orientation test pattern (HANDOFF §8 test 3).
 *
 * Coordinate note: inside <SkiaCamera>'s render(), the canvas already carries a
 * transform that rotates the landscape camera buffer upright. A shader on the
 * paint is evaluated in *local* (buffer) coordinates, so `xy` here is a raw
 * buffer pixel. We pass the canvas' affine transform in as two rows
 * (`toOutX`, `toOutY`) so the shader can map `xy` to upright output pixels and
 * then to portrait NDC (+x right, +y up). This replaces the handoff's
 * empirically chosen `orient` uniform.
 *
 * Note: the output image is shown with fit="cover", so output NDC (±1) can
 * extend slightly past the visible screen edges. FOV calibration (M2) must
 * account for that crop.
 */
export const SKSL = `
uniform shader image;
uniform float3 toOutX;
uniform float3 toOutY;
uniform float2 outSize;
uniform float debugPattern;

float2 outputNdc(float2 xy) {
  float3 p = float3(xy, 1.0);
  float2 o = float2(dot(toOutX, p), dot(toOutY, p));
  return float2(o.x / outSize.x * 2.0 - 1.0, 1.0 - o.y / outSize.y * 2.0);
}

half4 main(float2 xy) {
  half4 c = image.eval(xy);
  if (debugPattern > 0.5) {
    float2 ndc = outputNdc(xy);
    // Expected in portrait: red on the RIGHT half, green on the TOP half.
    half3 tint = half3(ndc.x > 0.0 ? 1.0 : 0.0, ndc.y > 0.0 ? 1.0 : 0.0, 0.0);
    c.rgb = mix(c.rgb, tint, 0.45);
    // Crosshair at output center.
    if (abs(ndc.x) < 0.004 || abs(ndc.y) < 0.004) c.rgb = half3(1.0);
  }
  return c;
}
`

const effect = Skia.RuntimeEffect.Make(SKSL)
if (effect == null) {
  throw new Error('Failed to compile magnetic vision SkSL shader')
}
export const fieldEffect = effect
