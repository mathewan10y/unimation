import * as THREE from 'three';

interface RigRegistry {
  sceneRoot: THREE.Object3D | null;
  bones: Map<string, THREE.Bone>;
}

export const rigRegistry: RigRegistry = {
  sceneRoot: null,
  bones: new Map(),
};

export function getBoneWorldPosition(boneName: string | null, out = new THREE.Vector3()): THREE.Vector3 | null {
  if (!boneName) return null;
  const bone = rigRegistry.bones.get(boneName);
  if (!bone) return null;
  bone.updateWorldMatrix(true, false);
  return bone.getWorldPosition(out);
}
