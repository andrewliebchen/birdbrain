// Re-export the native module. On web, it will be resolved to FieldMotionModule.web.ts
// and on native platforms to FieldMotionModule.ts
export { default } from './src/FieldMotionModule';
export * from './src/FieldMotion.types';
