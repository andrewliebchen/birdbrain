export type Lens = 'wide' | 'ultra'

/** Nominal ultra-wide : wide focal ratio, used when a lens reports no focal length. */
const FALLBACK_RATIO = 0.5

/**
 * Vertical FOV of a second lens from a calibrated one, by the ratio of their
 * 35mm-equivalent focal lengths. For a pinhole camera tan(fov/2) scales with
 * 1/focal. The result is only a starting point: distortion correction crops
 * the ultra-wide a little, so it can still be calibrated on its own.
 */
export function scaleVFov(
  vFovDeg: number,
  fromFocal: number | undefined,
  toFocal: number | undefined,
): number {
  const ratio =
    fromFocal != null && toFocal != null && fromFocal > 0 && toFocal > 0
      ? toFocal / fromFocal
      : FALLBACK_RATIO
  const t = Math.tan((vFovDeg * Math.PI) / 360) / ratio
  return (Math.atan(t) * 360) / Math.PI
}
