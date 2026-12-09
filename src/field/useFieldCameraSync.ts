import { useEffect, useRef } from 'react'
import FieldMotion from '../../modules/field-motion'
import type { ShaderParams } from '../camera/shaderParams'
import { fieldInCamera } from '../math/projection'
import type { FieldModel } from './wmm'

/**
 * On every motion sample, rotates the model field into camera space and hands
 * B_cam to the frame thread (HANDOFF §3: one uniform per frame, no matrices in
 * the shader).
 */
export function useFieldCameraSync(
  field: FieldModel | null,
  params: ShaderParams,
  enabled: boolean,
) {
  const fieldRef = useRef(field)
  useEffect(() => {
    fieldRef.current = field
  }, [field])

  useEffect(() => {
    if (!enabled) return
    const sub = FieldMotion.addListener('onMotion', (e) => {
      const f = fieldRef.current
      if (f == null) {
        params.fieldValid.setDirty(0)
        return
      }
      const b = fieldInCamera(e.rot, f.bRef)
      params.bx.setDirty(b[0])
      params.by.setDirty(b[1])
      params.bz.setDirty(b[2])
      params.fieldValid.setDirty(1)
    })
    return () => sub.remove()
  }, [enabled, params])
}
