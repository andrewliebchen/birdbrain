This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## This project

- Spec and milestones: `HANDOFF.md`. iOS-only, portrait-only, needs a physical iPhone (no camera or true-north attitude in the simulator).
- Single full-screen camera view with overlays and sheets. No Expo Router; navigation is not needed.
- Camera stack is **VisionCamera v5** (Nitro): `<SkiaCamera>` from `react-native-vision-camera-skia`, with `react-native-worklets` + Reanimated 4 for worklets and shared values. Not v4's `useSkiaFrameProcessor` / `react-native-worklets-core`.
- Inside `SkiaCamera`'s `render()`, the paint shader sees raw buffer coordinates; `src/camera/shader.ts` maps them to portrait output via the canvas transform.
- Draw the frame with `canvas.drawRect(..., paint)`, never `drawImage(frameTexture, 0, 0, paint)`: Skia ignores the paint's shader in `drawImage` (VisionCamera's own example is wrong here).
- Pass JS → frame-worklet values with `createSynchronizable` from `react-native-worklets`, not Reanimated shared values: `onFrame` runs on VisionCamera's own runtime. They all live in `src/camera/shaderParams.ts`.
- Shader uniforms: the SkSL source is in `src/camera/shaderSource.ts` (no Skia import, so Jest can check it). Its declarations are generated from `FRAME_UNIFORMS` there and `EFFECT_UNIFORMS` in `src/camera/effects.ts`; the per-frame array in `MagneticCamera.tsx` sends frame uniforms in that order, then the effect slots. To add an effect control: add it to `EffectSettings`, `EFFECT_UNIFORMS` and `packEffects`, use it in the SkSL, and add a slider in `src/ui/Controls.tsx`. `effects.test.ts` checks the order.
- SkSL runtime effects have no derivatives (`fwidth`, `dFdx`); keep line widths in fixed units.
- Node 24 (`.nvmrc`). `npm test` (Jest, `jest-expo/ios`) and `npm run typecheck`.
- Orientation: local Expo module `modules/field-motion` (Swift, CoreMotion `.xTrueNorthZVertical`). Frame math lives in `src/math/` as pure `'worklet'` functions with unit tests. Whether `CMAttitude.rotationMatrix` is ref→device (`R`) or its transpose (`RT`) is detected at runtime by matching reference "up" to measured gravity; don't hard-code it from docs.
- Native changes (Swift, new native deps) need `npx expo run:ios --device`; JS changes hot-reload.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
