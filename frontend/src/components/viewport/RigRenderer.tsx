import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rigRegistry } from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { Quat } from '../../types/unimation';

export function RigRenderer() {
  const { scene: threeScene } = useThree();

  const rigUrl = useWorkspaceStore((s) => s.rigUrl);
  const selectedBone = useWorkspaceStore((s) => s.selectedBone);
  const showSkeletonHelper = useWorkspaceStore((s) => s.showSkeletonHelper);
  const wireframe = useWorkspaceStore((s) => s.wireframe);
  const poseResetToken = useWorkspaceStore((s) => s.poseResetToken);

  const setExtractedBones = useWorkspaceStore((s) => s.setExtractedBones);
  const setStatusMessage = useWorkspaceStore((s) => s.setStatusMessage);

  const rigWrapperRef = useRef<THREE.Group>(null);
  const loadedSceneRef = useRef<THREE.Object3D | null>(null);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const boneMapRef = useRef<Map<string, THREE.Bone>>(new Map());
  const restQuatsRef = useRef<Map<string, THREE.Quaternion>>(new Map());
  const restPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const boneMarkerRef = useRef<THREE.Mesh>(null);

  const playheadRef = useRef<number>(0);
  const wasPlayingRef = useRef<boolean>(false);
  const scratchQuatA = useRef(new THREE.Quaternion());
  const scratchQuatB = useRef(new THREE.Quaternion());
  const scratchVec = useRef(new THREE.Vector3());

  // Load .glb whenever rigUrl changes
  useEffect(() => {
    const wrapper = rigWrapperRef.current;
    if (!wrapper) return;

    // Clean up previous model and skeleton helper
    if (skeletonHelperRef.current) {
      threeScene.remove(skeletonHelperRef.current);
      skeletonHelperRef.current.dispose();
      skeletonHelperRef.current = null;
    }
    if (loadedSceneRef.current) {
      wrapper.remove(loadedSceneRef.current);
      loadedSceneRef.current = null;
    }
    wrapper.position.set(0, 0, 0);
    boneMapRef.current.clear();
    restQuatsRef.current.clear();
    restPositionsRef.current.clear();
    rigRegistry.sceneRoot = null;
    rigRegistry.bones = new Map();

    if (!rigUrl) return;

    let cancelled = false;
    const loader = new GLTFLoader();

    loader.load(
      rigUrl,
      (gltf) => {
        if (cancelled) return;

        const root = gltf.scene;
        const collectedBones: THREE.Bone[] = [];
        const seenNames = new Set<string>();

        const registerBone = (bone: THREE.Bone) => {
          if (!bone.name || seenNames.has(bone.name)) return;
          seenNames.add(bone.name);
          collectedBones.push(bone);
        };

        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
          }
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            const skinned = obj as THREE.SkinnedMesh;
            skinned.skeleton?.bones.forEach(registerBone);
          }
          if ((obj as THREE.Bone).isBone) {
            registerBone(obj as THREE.Bone);
          }
        });

        const restPoseRecord: Record<string, Quat> = {};
        const boneNames: string[] = [];

        for (const bone of collectedBones) {
          boneNames.push(bone.name);
          boneMapRef.current.set(bone.name, bone);
          restQuatsRef.current.set(bone.name, bone.quaternion.clone());
          restPositionsRef.current.set(bone.name, bone.position.clone());
          restPoseRecord[bone.name] = [
            bone.quaternion.x,
            bone.quaternion.y,
            bone.quaternion.z,
            bone.quaternion.w,
          ];
        }

        wrapper.add(root);
        loadedSceneRef.current = root;
        rigRegistry.sceneRoot = root;
        rigRegistry.bones = boneMapRef.current;

        // Attach SkeletonHelper if any bones were extracted
        if (collectedBones.length > 0) {
          const helper = new THREE.SkeletonHelper(root);
          helper.visible = useWorkspaceStore.getState().showSkeletonHelper;
          const helperMat = helper.material;
          if (!Array.isArray(helperMat)) {
            helperMat.depthTest = false;
            helperMat.transparent = true;
            helperMat.opacity = 0.75;
          }
          threeScene.add(helper);
          skeletonHelperRef.current = helper;
        }

        // Apply initial wireframe toggle state
        const isWireframe = useWorkspaceStore.getState().wireframe;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            if (Array.isArray(mat)) {
              mat.forEach((m) => {
                if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = isWireframe;
              });
            } else if (mat && 'wireframe' in mat) {
              (mat as THREE.MeshStandardMaterial).wireframe = isWireframe;
            }
          }
        });

        setExtractedBones(boneNames, restPoseRecord);
        setStatusMessage(
          boneNames.length > 0
            ? `Extracted ${boneNames.length} bones from rig`
            : 'Loaded .glb (no skeleton bones found)'
        );
      },
      undefined,
      (error) => {
        if (cancelled) return;
        console.error('Failed to load GLB:', error);
        setStatusMessage('Error loading .glb file — verify valid binary glTF 2.0');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [rigUrl, threeScene, setExtractedBones, setStatusMessage]);

  // Toggle SkeletonHelper visibility
  useEffect(() => {
    if (skeletonHelperRef.current) {
      skeletonHelperRef.current.visible = showSkeletonHelper;
    }
  }, [showSkeletonHelper]);

  // Toggle wireframe on all loaded meshes
  useEffect(() => {
    const root = loadedSceneRef.current;
    if (!root) return;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
  }, [wireframe]);

  // Restore original rest pose when "Reset Pose" is triggered
  useEffect(() => {
    if (poseResetToken === 0) return;
    if (rigWrapperRef.current) {
      rigWrapperRef.current.position.set(0, 0, 0);
    }
    boneMapRef.current.forEach((bone, name) => {
      const rq = restQuatsRef.current.get(name);
      const rp = restPositionsRef.current.get(name);
      if (rq) bone.quaternion.copy(rq);
      if (rp) bone.position.copy(rp);
    });
  }, [poseResetToken]);

  // Per-frame animation playback & pose application
  useFrame((_, delta) => {
    const state = useWorkspaceStore.getState();
    const activeMotion =
      state.viewMode === 'audited' && state.auditedMotion
        ? state.auditedMotion
        : state.rawMotion;

    const wrapper = rigWrapperRef.current;

    if (activeMotion && activeMotion.frames.length > 0 && state.poseActive && wrapper) {
      const total = activeMotion.frames.length;
      const fps = activeMotion.fps || state.fps || 30;

      if (state.isPlaying) {
        if (!wasPlayingRef.current) {
          playheadRef.current = Math.min(state.currentFrame, total - 1);
          wasPlayingRef.current = true;
        } else {
          playheadRef.current = (playheadRef.current + delta * fps) % total;
        }

        const floored = Math.floor(playheadRef.current) % total;
        const nextIdx = (floored + 1) % total;
        const alpha = playheadRef.current - Math.floor(playheadRef.current);

        if (floored !== state.currentFrame) {
          state.setCurrentFrame(floored);
        }

        const f0 = activeMotion.frames[floored];
        const f1 = activeMotion.frames[nextIdx];

        wrapper.position.set(
          THREE.MathUtils.lerp(f0.root_translation[0], f1.root_translation[0], alpha),
          THREE.MathUtils.lerp(f0.root_translation[1], f1.root_translation[1], alpha),
          THREE.MathUtils.lerp(f0.root_translation[2], f1.root_translation[2], alpha)
        );

        boneMapRef.current.forEach((bone, boneName) => {
          const q0 = f0.joint_rotations[boneName];
          const q1 = f1.joint_rotations[boneName];
          if (q0 && q1) {
            scratchQuatA.current.set(q0[0], q0[1], q0[2], q0[3]);
            scratchQuatB.current.set(q1[0], q1[1], q1[2], q1[3]);
            bone.quaternion.slerpQuaternions(scratchQuatA.current, scratchQuatB.current, alpha);
          } else if (q0) {
            bone.quaternion.set(q0[0], q0[1], q0[2], q0[3]);
          }
        });
      } else {
        wasPlayingRef.current = false;
        const clampedFrame = Math.max(0, Math.min(total - 1, state.currentFrame));
        playheadRef.current = clampedFrame;
        const frame = activeMotion.frames[clampedFrame];

        wrapper.position.set(
          frame.root_translation[0],
          frame.root_translation[1],
          frame.root_translation[2]
        );

        boneMapRef.current.forEach((bone, boneName) => {
          const q = frame.joint_rotations[boneName];
          if (q) {
            bone.quaternion.set(q[0], q[1], q[2], q[3]);
          }
        });
      }
    } else {
      wasPlayingRef.current = false;
    }

    // Update glowing indicator on the selected bone
    if (boneMarkerRef.current) {
      const bone = selectedBone ? boneMapRef.current.get(selectedBone) : undefined;
      if (bone) {
        bone.updateWorldMatrix(true, false);
        bone.getWorldPosition(scratchVec.current);
        boneMarkerRef.current.position.copy(scratchVec.current);
        boneMarkerRef.current.visible = true;
      } else {
        boneMarkerRef.current.visible = false;
      }
    }
  });

  return (
    <>
      <group ref={rigWrapperRef} name="UniMationRigWrapper" />
      <mesh ref={boneMarkerRef} visible={false}>
        <sphereGeometry args={[0.032, 16, 16]} />
        <meshBasicMaterial color="#00E5FF" transparent opacity={0.85} depthTest={false} />
      </mesh>
    </>
  );
}
