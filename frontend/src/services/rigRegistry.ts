import * as THREE from 'three';
import type { MotionTensor } from '../types/unimation';

interface RigRegistry {
  sceneRoot: THREE.Object3D | null;
  bones: Map<string, THREE.Bone>;
  orbitControls: { enabled: boolean } | null;
}

export const rigRegistry: RigRegistry = {
  sceneRoot: null,
  bones: new Map(),
  orbitControls: null,
};

export function getBoneWorldPosition(
  boneName: string | null,
  out = new THREE.Vector3()
): THREE.Vector3 | null {
  if (!boneName) return null;
  const bone = rigRegistry.bones.get(boneName);
  if (!bone) return null;
  bone.updateWorldMatrix(true, false);
  return bone.getWorldPosition(out);
}

/**
 * Evaluates a bone's world-space position and quaternion at a specific motion frame
 * without leaving side-effects on the live scene graph.
 */
export function sampleBoneWorldTransformAtFrame(
  boneName: string,
  frameIndex: number,
  motion: MotionTensor | null
): { position: THREE.Vector3; quaternion: THREE.Quaternion } | null {
  const bone = rigRegistry.bones.get(boneName);
  if (!bone) return null;

  if (!motion || motion.frames.length === 0) {
    bone.updateWorldMatrix(true, false);
    return {
      position: bone.getWorldPosition(new THREE.Vector3()),
      quaternion: bone.getWorldQuaternion(new THREE.Quaternion()),
    };
  }

  const clamped = Math.max(0, Math.min(motion.frames.length - 1, Math.round(frameIndex)));
  const frame = motion.frames[clamped];
  const wrapper = rigRegistry.sceneRoot?.parent ?? null;

  // Save current wrapper & bone quaternions
  const savedWrapperPos = wrapper ? wrapper.position.clone() : null;
  const savedQuats = new Map<THREE.Bone, THREE.Quaternion>();
  rigRegistry.bones.forEach((b) => {
    savedQuats.set(b, b.quaternion.clone());
  });

  // Temporarily apply target frame
  if (wrapper) {
    wrapper.position.set(
      frame.root_translation[0],
      frame.root_translation[1],
      frame.root_translation[2]
    );
  }
  rigRegistry.bones.forEach((b, name) => {
    const q = frame.joint_rotations[name];
    if (q) b.quaternion.set(q[0], q[1], q[2], q[3]);
  });

  bone.updateWorldMatrix(true, false);
  const position = bone.getWorldPosition(new THREE.Vector3());
  const quaternion = bone.getWorldQuaternion(new THREE.Quaternion());

  // Restore live state
  if (wrapper && savedWrapperPos) {
    wrapper.position.copy(savedWrapperPos);
  }
  savedQuats.forEach((q, b) => {
    b.quaternion.copy(q);
  });
  bone.updateWorldMatrix(true, false);

  return { position, quaternion };
}
