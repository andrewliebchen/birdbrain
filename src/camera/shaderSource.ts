import { EFFECT_UNIFORM_DECLS } from './effects'

/**
 * Fixed (per-frame) uniforms, in declaration order. The worklet sends these
 * first, then packEffects() in EFFECT_UNIFORMS order.
 */
export const FRAME_UNIFORMS = [
  ['toOutX', 3],
  ['toOutY', 3],
  ['outSize', 2],
  ['fieldCam', 3],
  ['tanHalfFov', 2],
  ['time', 1],
  ['enabled', 1],
  ['debugPattern', 1],
] as const

const TYPE: Record<number, string> = { 1: 'float', 2: 'float2', 3: 'float3' }

/**
 * Magnetic vision shader: composable layers weighted by the field hotspot.
 *
 * Coordinates: inside <SkiaCamera>'s render(), the canvas carries a transform
 * that rotates the landscape camera buffer upright, and a paint shader is
 * evaluated in *local* (buffer) coordinates. `toOutX`/`toOutY` are the rows of
 * that affine transform, mapping `xy` to upright output pixels, then to
 * portrait NDC (+x right, +y up). Validated on device (HANDOFF §8 test 3).
 *
 * Camera space = device frame: +x right, +y up, looking along −z. Each pixel's
 * ray comes from NDC and the image's half-FOV tangents. The hotspot weight is
 * |ray · B_cam|^focus: axial, so both ends of the field line light up.
 *
 * No derivatives (fwidth/dFdx) in SkSL runtime effects: widths are fixed.
 */
export const SKSL = `
uniform shader image;
${FRAME_UNIFORMS.map(([n, k]) => `uniform ${TYPE[k]} ${n};`).join('\n')}
${EFFECT_UNIFORM_DECLS}

const float3 LUMA = float3(0.2126, 0.7152, 0.0722);

float hash(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453);
}

float3 hueColor(float h) {
  float3 k = fract(h / 360.0 + float3(0.0, 2.0 / 3.0, 1.0 / 3.0));
  return clamp(abs(k * 6.0 - 3.0) - 1.0, 0.0, 1.0);
}

float2 toOutput(float2 xy) {
  float3 p = float3(xy, 1.0);
  return float2(dot(toOutX, p), dot(toOutY, p));
}

half4 main(float2 xy) {
  half4 c = image.eval(xy);
  float2 o = toOutput(xy);
  float2 ndc = float2(o.x / outSize.x * 2.0 - 1.0, 1.0 - o.y / outSize.y * 2.0);

  if (debugPattern > 0.5) {
    // Expected in portrait: red on the RIGHT half, green on the TOP half.
    half3 t = half3(ndc.x > 0.0 ? 1.0 : 0.0, ndc.y > 0.0 ? 1.0 : 0.0, 0.0);
    c.rgb = mix(c.rgb, t, 0.45);
    if (abs(ndc.x) < 0.004 || abs(ndc.y) < 0.004) c.rgb = half3(1.0);
    return c;
  }
  if (enabled < 0.5) return c;

  float3 ray = normalize(float3(ndc.x * tanHalfFov.x, ndc.y * tanHalfFov.y, -1.0));
  float d = abs(dot(ray, fieldCam));
  float w = pow(d, focus);

  float3 rgb = float3(c.rgb);
  float lum0 = dot(rgb, LUMA);
  float a = strength * w * smoothstep(0.03, 0.25, lum0);  // needs light

  if (saturationOn > 0.5) {                 // −1 grey … +1 vivid
    float l = dot(rgb, LUMA);
    rgb = mix(float3(l), rgb, 1.0 + saturation * a);
  }
  if (contrastOn > 0.5) {                   // −1 flat … +1 punchy
    float k = contrast > 0.0 ? 1.5 * contrast : 0.9 * contrast;
    rgb = (rgb - 0.5) * (1.0 + k * a) + 0.5;
  }
  if (tintOn > 0.5) {                       // recolor, keeping luminance
    float3 h = hueColor(tintHue);
    float l = dot(rgb, LUMA);
    float3 target = h * (l / max(dot(h, LUMA), 0.05));
    rgb = mix(rgb, target, tintAmount * a);
  }
  if (violetOn > 0.5) {                     // violet-cone guess: purple push + darken
    // Needs blue-green light: short minus long wavelengths, so sky and white
    // pass while yellow and red light don't.
    float sw = rgb.b + 0.5 * (rgb.g - rgb.r);
    float k = a * mix(1.0, smoothstep(0.05, 0.4, sw), violetGate);
    float l = dot(rgb, LUMA);
    // Scales with luminance; clamped so a bright blue sky shows the added red.
    rgb = min(rgb + hueColor(violetHue) * (0.6 * violetAmount * k * (0.2 + l)), 1.0);
    rgb *= 1.0 - 0.6 * violetDarken * k;
  }
  if (veilOn > 0.5) {                       // −1 darker … +1 lighter
    rgb = veil < 0.0
      ? rgb * (1.0 + 0.7 * veil * a)
      : rgb + (1.0 - rgb) * (0.6 * veil * a);
  }
  if (shimmerOn > 0.5) {                    // noise, stronger in dim light
    float rate = mix(2.0, 30.0, shimmerSpeed);
    float frame = mod(floor(time * rate), 997.0);
    float2 cell = floor(o / max(shimmerGrain, 1.0)) + frame * float2(17.0, 31.0);
    float n = hash(cell) - 0.5;
    float3 nc = float3(n, hash(cell + 5.3) - 0.5, hash(cell + 11.7) - 0.5);
    float3 noise = mix(float3(n), nc, shimmerColor);
    rgb += noise * shimmerAmount * a * (0.4 / max(lum0, 0.1));
  }
  if (contoursOn > 0.5) {                   // data readout: equal-angle lines
    float deg = degrees(acos(clamp(d, 0.0, 1.0)));
    float sp = max(contoursSpacing, 1.0);
    float k = abs(fract(deg / sp + 0.5) - 0.5) * sp;  // degrees from nearest line
    float line = 1.0 - smoothstep(0.0, 0.4, k);
    rgb = mix(rgb, float3(1.0), line * contoursOpacity);
  }

  return half4(half3(clamp(rgb, 0.0, 1.0)), c.a);
}
`
