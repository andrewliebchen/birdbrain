# Magnetic Vision — Cursor Handoff

*Working title. An iOS AR app that overlays a speculative visualization of avian magnetoreception (the "radical-pair" compass in migratory songbirds' eyes) on the live camera feed.*

---

## 1. Concept

Some migratory songbirds (European robins are the best studied) appear to sense the Earth's magnetic field through a light-dependent chemical reaction in **cryptochrome (Cry4)** proteins in their cone cells. In the radical-pair model (Ritz, Adem & Schulten, 2000), each photoreceptor's signal is modulated by the **angle between that receptor and the field axis**. Because the retina is curved, this would produce a soft pattern laid over normal vision:

- The pattern is **axially symmetric**. It depends on the angle to the field *line*, not which end is north, so there are **two matching hotspots in opposite directions**.
- In the Northern Hemisphere the field dips toward magnetic north. In San Francisco that's about 13° east of true north and about 61° below the horizon. So one hotspot sits **low in the north (on the ground)** and the other **high in the south sky**.
- The pattern is **fixed to the world, not to the scene**. As you turn, the landscape moves through it.
- Birds get "poleward" by combining the pattern with gravity: the hotspot below the horizon is always the poleward one.
- The effect needs light and is noisy. Weak radio-frequency noise disrupts it (Engels et al., 2014).

**The app:** point your phone anywhere and see the camera feed subtly changed (contrast, saturation, tint, shimmer) according to each pixel's angle to the local field axis.

**Honesty principle:** whether and how a bird consciously *sees* this is unknown. The visual treatment is speculative, so the UI exposes it as adjustable (strength and sharpness sliders, several effect modes) and an About screen says so plainly.

---

## 2. Platform & stack

- **iOS first.** iPhone only for v1. Android is out of scope.
- **Expo** (current SDK) with a **development build** (`expo-dev-client`). This does **not** run in Expo Go, because it needs native modules.
- **TypeScript.**
- **Camera + per-frame shader:** `react-native-vision-camera` with a **Skia frame processor** (`useSkiaFrameProcessor`), plus `@shopify/react-native-skia` and the worklets runtime VisionCamera requires (`react-native-worklets-core` in v4).
  - ⚠️ VisionCamera's frame processor and worklets APIs have changed between major versions. **Check the current VisionCamera docs for the exact Skia frame processor setup** before writing code, and follow them over the sketches here.
- **Device orientation + magnetometer:** a small **custom Expo Module in Swift** wrapping `CMMotionManager` (see §4). Don't build on `expo-sensors` DeviceMotion and `expo-location` heading. Fusing them yourself is fiddly and drifts, while CoreMotion gives a true-north-referenced attitude directly.
- **Geomagnetic model:** a JS implementation of the **World Magnetic Model**. It must use **WMM2025 coefficients** (valid 2025–2030). If the npm library you pick ships older coefficients, embed `WMM.COF` (WMM2025) from NOAA/NCEI yourself.
- **Location:** `expo-location`, for the latitude, longitude and altitude the WMM needs.
- **UI:** `@react-native-community/slider` or similar, plus plain RN components.

### Info.plist / permissions
- `NSCameraUsageDescription`: "Shows the camera view with the magnetic field overlay."
- `NSLocationWhenInUseUsageDescription`: "Used to compute the magnetic field at your location and to reference true north."
- `NSMotionUsageDescription`: "Used to know which way the phone is pointing."
- Lock the app to **portrait** for v1. That removes a lot of orientation bugs.

---

## 3. Architecture

```
┌──────────────────────┐   events ~60Hz     ┌───────────────────────────┐
│ FieldMotion (Swift)  │ ─────────────────▶ │ JS: orientation store     │
│ CMMotionManager      │  attitude quat,     │  - R_ref→device           │
│ .xTrueNorthZVertical │  calibrated mag µT, │  - B_world (WMM) or       │
└──────────────────────┘  heading, accuracy  │    B_device (live mag)    │
                                             │  - compute B_cam (unit)   │
┌──────────────────────┐   lat/lon/alt       │                           │
│ expo-location        │ ─────────────────▶ │                           │
└──────────────────────┘                     └─────────────┬─────────────┘
                                                           │ shared values
                                                           ▼
                                   ┌──────────────────────────────────────┐
                                   │ VisionCamera Skia frame processor    │
                                   │  RuntimeShader (SkSL) per frame:     │
                                   │  ray per pixel · dot with B_cam      │
                                   │  → effect weight → modify pixel      │
                                   └──────────────────────────────────────┘
```

**Key efficiency idea:** do all orientation math on the CPU **once per frame** to produce a single uniform, **`B_cam`**: the unit field vector in **camera space**. The shader only builds a ray per pixel from screen coordinates and FOV, then takes `abs(dot(ray, B_cam))`. It never needs a rotation matrix.

### Coordinate frames (be strict about these)
- **Reference frame (CoreMotion `.xTrueNorthZVertical`):** +X = true north, +Z = up, so +Y = **west** (right-handed). Call it NWU.
- **WMM output:** usually NED components (X north, Y east, Z down) in nT. Convert to NWU: `B_ref = (X, -Y, -Z)`.
- **Device frame (iOS):** +x = right edge of screen, +y = top edge (portrait), +z = out of the screen toward the user.
- **Camera space (back camera, portrait):** take it as equal to the device frame. +x right, +y up, and the camera looks along **−z**.
- **B_cam** = rotate `B_ref` into the device frame using the attitude, then normalize.
  - ⚠️ `CMAttitude.rotationMatrix` / `quaternion` direction conventions are easy to invert. **Check empirically** with the tests in §8, and don't trust any one reading of Apple's docs, including this one.

---

## 4. Native module: `FieldMotion` (Swift, Expo Modules API)

Create it with `npx create-expo-module --local field-motion`.

Responsibilities:
- `isAvailable(): boolean`: `CMMotionManager.availableAttitudeReferenceFrames().contains(.xTrueNorthZVertical)`.
- `start(hz: number)` / `stop()`.
- Emit `onMotion` events with:
  - `quat: [x, y, z, w]`: attitude relative to the reference frame
  - `rot: [m11…m33]`: same, as a matrix (handy for debugging)
  - `mag: [x, y, z]`: `deviceMotion.magneticField.field` in **µT, device frame**, calibrated
  - `magAccuracy`: `CMMagneticFieldCalibrationAccuracy` raw value (-1 uncalibrated, 0 low, 1 medium, 2 high)
  - `heading`: `deviceMotion.heading` (degrees from true north)
- Set `showsDeviceMovementDisplay = true` so iOS prompts the figure-8 calibration when needed.

Sketch (adapt to the current Expo Modules API):

```swift
import ExpoModulesCore
import CoreMotion

public class FieldMotionModule: Module {
  private let manager = CMMotionManager()

  public func definition() -> ModuleDefinition {
    Name("FieldMotion")
    Events("onMotion")

    Function("isAvailable") { () -> Bool in
      CMMotionManager.availableAttitudeReferenceFrames().contains(.xTrueNorthZVertical)
    }

    Function("start") { (hz: Double) in
      self.manager.deviceMotionUpdateInterval = 1.0 / hz
      self.manager.showsDeviceMovementDisplay = true
      self.manager.startDeviceMotionUpdates(using: .xTrueNorthZVertical, to: .main) { [weak self] motion, _ in
        guard let self = self, let m = motion else { return }
        let q = m.attitude.quaternion
        let r = m.attitude.rotationMatrix
        let f = m.magneticField
        self.sendEvent("onMotion", [
          "quat": [q.x, q.y, q.z, q.w],
          "rot": [r.m11, r.m12, r.m13, r.m21, r.m22, r.m23, r.m31, r.m32, r.m33],
          "mag": [f.field.x, f.field.y, f.field.z],
          "magAccuracy": f.accuracy.rawValue,
          "heading": m.heading
        ])
      }
    }

    Function("stop") { self.manager.stopDeviceMotionUpdates() }
  }
}
```

Notes:
- True-north referencing needs location authorization. Request it before calling `start`.
- 60 Hz events over the bridge is fine. If it stutters, drop to 30 Hz and smooth on the JS side by slerping quaternions.

---

## 5. Field sources (user-toggleable)

1. **Model (WMM):** the clean, textbook geomagnetic field at the user's location. Compute `B_ref` once per location fix and re-compute if the user moves more than ~1 km. Each frame: `B_cam = rotate(B_ref by attitude)`.
2. **Live (magnetometer):** the actual local field, including distortion from cars, rebar, speakers and power lines. `mag` is already in the device frame, so `B_cam = normalize(mag)` with **no attitude math at all**. Show `magAccuracy` in the HUD, and warn when it's below medium.

The contrast between the two is part of the experience: walk near a parked car in Live mode and watch the pattern warp.

---

## 6. Shader (SkSL RuntimeShader as a Skia ImageFilter)

Wiring pattern (verify against current VisionCamera + Skia docs):
- `Skia.RuntimeEffect.Make(SKSL)` → `Skia.RuntimeShaderBuilder(effect)` → `Skia.ImageFilter.MakeRuntimeShader(builder, null, null)` → `paint.setImageFilter(filter)`.
- Inside `useSkiaFrameProcessor`: update uniforms on the builder from shared values, then `frame.render(paint)`.

### Uniforms
| name | type | meaning |
|---|---|---|
| `resolution` | float2 | frame buffer size in px |
| `fieldCam` | float3 | unit B in camera space |
| `tanHalfFov` | float2 | tan(hFOV/2), tan(vFOV/2) in **portrait camera space** |
| `strength` | float | 0–1 overall effect amount |
| `sharpness` | float | exponent, 1–16 (how tight the hotspots are) |
| `mode` | float | 0 contrast, 1 desaturate, 2 violet tint, 3 veil, 4 shimmer, 5 contours |
| `noiseAmt` | float | 0–1 shimmer amount |
| `time` | float | seconds, for animated noise |
| `rfNoise` | float | 0–1 "radio interference" scramble |
| `orient` | float | buffer→portrait mapping selector (see gotcha below) |

### Starting sketch (expect to fix compile details)

```glsl
uniform shader image;
uniform float2 resolution;
uniform float3 fieldCam;
uniform float2 tanHalfFov;
uniform float strength;
uniform float sharpness;
uniform float mode;
uniform float noiseAmt;
uniform float time;
uniform float rfNoise;
uniform float orient;

float hash(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453);
}

// Map buffer UV (0..1) to portrait camera NDC (-1..1, +x right, +y up).
// iOS camera buffers are natively landscape; which rotation applies depends on
// VisionCamera's frame orientation. Pick the right case empirically (§8, test 3).
float2 bufferToNdc(float2 uv) {
  float2 n = uv * 2.0 - 1.0;
  if (orient < 0.5)      return float2( n.x, -n.y);  // buffer already portrait
  else if (orient < 1.5) return float2( n.y,  n.x);  // rotated 90°
  else if (orient < 2.5) return float2(-n.y, -n.x);  // rotated -90°
  else                   return float2(-n.x,  n.y);  // rotated 180°
}

half4 main(float2 pos) {
  half4 c = image.eval(pos);
  float2 uv = pos / resolution;
  float2 ndc = bufferToNdc(uv);
  float3 ray = normalize(float3(ndc.x * tanHalfFov.x, ndc.y * tanHalfFov.y, -1.0));

  // RF interference: jitter the field direction spatially and temporally
  float3 f = fieldCam;
  if (rfNoise > 0.0) {
    float j1 = hash(floor(pos / 24.0) + floor(time * 12.0)) - 0.5;
    float j2 = hash(floor(pos / 24.0) + floor(time * 12.0) + 17.0) - 0.5;
    f = normalize(f + rfNoise * 2.0 * float3(j1, j2, j1 * j2));
  }

  float d = abs(dot(ray, f));              // axial: both ends of the field line
  float w = pow(d, sharpness);             // hotspot weight 0..1

  float lum = dot(float3(c.rgb), float3(0.2126, 0.7152, 0.0722));
  float lightGate = smoothstep(0.03, 0.25, lum);   // needs light to work
  float a = strength * w * lightGate;

  float3 rgb = float3(c.rgb);

  if (mode < 0.5) {                        // contrast boost
    rgb = (rgb - 0.5) * (1.0 + 1.5 * a) + 0.5;
  } else if (mode < 1.5) {                 // desaturate
    rgb = mix(rgb, float3(lum), a);
  } else if (mode < 2.5) {                 // violet / blue-green shift
    rgb = mix(rgb, rgb * float3(0.85, 0.85, 1.3), a);
  } else if (mode < 3.5) {                 // veil (darken)
    rgb = rgb * (1.0 - 0.6 * a);
  } else if (mode < 4.5) {                 // shimmer: noise rises in dim light
    float n = hash(pos + fract(time) * 100.0) - 0.5;
    rgb += n * noiseAmt * a * (0.4 / max(lum, 0.1));
  } else {                                 // contours: equal-angle lines every 10°
    float deg = degrees(acos(clamp(d, 0.0, 1.0)));
    float k = abs(fract(deg / 10.0 + 0.5) - 0.5) * 10.0;   // 0 at a line
    float line = 1.0 - smoothstep(0.0, 0.4, k);
    rgb = mix(rgb, float3(1.0, 1.0, 1.0), line * strength);
  }

  return half4(half3(clamp(rgb, 0.0, 1.0)), c.a);
}
```

Design note on modes: **contrast and desaturate** are the most convincing as "perception." **Violet tint** nods to birds' extra cone type and the blue-light dependence. **Shimmer** reflects how noisy the radical-pair signal is assumed to be. **Contours** are a data readout, not a perception claim; label them that way in the UI.

---

## 7. UI

**Main screen:** full-bleed camera with the effect applied.

**Bottom sheet / controls:**
- Mode picker: Contrast · Desaturate · Tint · Veil · Shimmer · Contours
- Strength slider (0–1, default 0.5)
- Sharpness slider (1–16, default 4)
- Shimmer amount (visible in Shimmer mode)
- Field source toggle: **Model** / **Live**
- "Radio noise" toggle → animates `rfNoise` to 1
- Compare: press-and-hold to show the raw camera

**Debug HUD (toggle, on by default during development):**
- Heading (true), pitch, roll
- Declination, inclination and total intensity (nT) from WMM at the current location
- `B_cam` xyz
- Mag accuracy
- **Axis markers:** project both ends of the field axis into screen space and draw small labeled reticles: "▼ poleward" for the end below the horizon, "▲ equatorward" for the one above. Draw them in a regular Skia/RN overlay, not in the shader. They're the main validation tool.

**FOV calibration:** a slider, in a settings screen, for vertical FOV. Default it from VisionCamera's reported format FOV if available, otherwise about 63° vertical in portrait for the main wide camera. Calibrate by checking that an axis marker stays pinned to a real-world point while panning.

**About screen** (draft copy):
> Some migratory birds seem to sense Earth's magnetic field through a light-sensitive reaction in their eyes. Scientists think this might show up as a faint pattern over their vision, centered on the direction of the field. Nobody knows what it's actually like for a bird. This app is one guess, and the sliders let you change it.

---

## 8. Validation checklist (do these in order; don't build effects until 1–3 pass)

1. **Attitude sanity.** Lay the phone flat, screen up, top edge pointing true north (check against a known landmark or map). The HUD heading should read about 0°. The transformed reference +X (north) should come out as device ≈ (0, 1, 0).
2. **Field direction sanity (Model mode, SF).** Stand in portrait, camera level, facing about 13° east of true north. The "▼ poleward" marker should be **about 61° below screen center**, usually off-screen. Tilt the camera down about 61° and it should reach the center. Turn to face about 193° and tilt up about 61°: the "▲ equatorward" marker should be centered.
3. **Buffer orientation.** Draw a test pattern in the shader, e.g. tint `ndc.x > 0` red and `ndc.y > 0` green. Cycle the `orient` cases until red is on the **right** and green on the **top** in portrait. Hard-code that case.
4. **Pinning.** Pan slowly. The shader hotspot and the reticle should coincide and stay fixed against distant scenery. If they slide, adjust FOV. If they rotate the wrong way, check the attitude convention.
5. **Live vs. Model.** Outdoors, away from metal, Live and Model `B_cam` should roughly agree (within ~5–10°). Next to a car they should diverge visibly.
6. **Performance.** Hold 30 fps minimum, 60 target, on a recent iPhone. Profile the frame processor if not.

---

## 9. Milestones

- **M0 — Scaffold:** Expo dev build, VisionCamera preview, Skia frame processor with a pass-through shader, portrait lock, permission flow.
- **M1 — Orientation:** `FieldMotion` native module, JS store, debug HUD. Pass validation 1.
- **M2 — Field + markers:** WMM integration, `B_cam`, projected axis reticles, FOV slider. Pass validation 2 and 4 (reticles only).
- **M3 — Shader:** uniforms wired, `orient` resolved (validation 3), all six modes, strength and sharpness sliders, compare-hold.
- **M4 — Live mode & extras:** magnetometer source, accuracy warnings, radio-noise toggle, light gating tuned.
- **M5 — Polish:** About screen, settings, icon. For capture, rely on iOS screen recording: VisionCamera's video recording likely won't include Skia frame processor output (verify).

---

## 10. Known risks / gotchas

- **Compass accuracy:** iPhone heading error of 5–15° is normal and worse near metal. It's fine for soft hotspots, so don't over-engineer it.
- **Attitude convention bugs:** the most likely source of "the pattern is in the wrong place." Validation 1–2 catch this.
- **Camera buffer orientation:** the second most likely source. Validation 3.
- **VisionCamera / worklets API churn:** follow current docs. Shared values between the JS thread and the frame-processor runtime must use whatever mechanism the installed VisionCamera version specifies.
- **Lens switching:** newer iPhones may auto-switch lenses, which changes FOV. Pin the device to the main wide camera.
- **Magnetic equator:** near it the field is horizontal and the two hotspots sit on the horizon, so poleward is ambiguous. That's correct behavior, not a bug.

---

## 11. References (for About screen / curiosity)
- Ritz, Adem & Schulten (2000), *A model for photoreceptor-based magnetoreception in birds*, Biophysical Journal.
- Xu et al. (2021), *Magnetic sensitivity of cryptochrome 4 from a migratory songbird*, Nature.
- Engels et al. (2014), *Anthropogenic electromagnetic noise disrupts magnetic compass orientation in a migratory bird*, Nature.
- NOAA/NCEI World Magnetic Model (WMM2025).
