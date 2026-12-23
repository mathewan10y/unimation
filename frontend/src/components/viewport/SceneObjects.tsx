import { useCallback, useEffect, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  rigRegistry,
  sampleBoneWorldTransformAtFrame,
} from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { SceneObject, Vec3 } from '../../types/unimation';

interface GrabOffsetCacheEntry {
  key: string;
  localPos: THREE.Vector3;
  localQuat: THREE.Quaternion;
  releaseKey?: string;
  releasePos?: THREE.Vector3;
  releaseQuat?: THREE.Quaternion;
}

function safeVec3(v: Vec3 | undefined | null, fallback: Vec3, minVal?: number): Vec3 {
  if (!Array.isArray(v) || v.length !== 3) return fallback;
  const clamp = (n: number, fb: number) => {
    if (!Number.isFinite(n)) return fb;
    return minVal !== undefined ? Math.max(minVal, n) : n;
  };
  return [clamp(v[0], fallback[0]), clamp(v[1], fallback[1]), clamp(v[2], fallback[2])];
}

interface SceneObjectMeshProps {
  obj: SceneObject;
  isSelected: boolean;
  isBound: boolean;
  onSelect: (id: string) => void;
  registerGroup: (id: string, group: THREE.Group | null) => void;
  onSelectedMeshChange: (id: string, mesh: THREE.Group | null) => void;
}

function SceneObjectMesh({
  obj,
  isSelected,
  isBound,
  onSelect,
  registerGroup,
  onSelectedMeshChange,
}: SceneObjectMeshProps) {
  const attachRef = useCallback(
    (node: THREE.Group | null) => {
      registerGroup(obj.id, node);
      if (isSelected) {
        onSelectedMeshChange(obj.id, node);
      }
    },
    [obj.id, isSelected, registerGroup, onSelectedMeshChange]
  );

  const safePos = safeVec3(obj.position, [0.5, 0.5, 0.5]);
  const safeScale = safeVec3(obj.dimensions, [0.2, 0.2, 0.2], 0.03);
  const accentColor = isSelected ? '#00E5FF' : isBound ? '#F59E0B' : '#94A3B8';
  const baseColor =
    obj.type === 'cup' ? '#1E293B' : obj.type === 'box' ? '#243044' : '#1F2937';

  return (
    <group
      ref={attachRef}
      position={safePos}
      scale={safeScale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(obj.id);
      }}
    >
      {obj.type === 'cup' && (
        <group>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.5, 0.38, 1, 28]} />
            <meshStandardMaterial
              color={baseColor}
              metalness={0.35}
              roughness={0.3}
              emissive={isSelected ? '#00E5FF' : isBound ? '#F59E0B' : '#000000'}
              emissiveIntensity={isSelected ? 0.18 : isBound ? 0.12 : 0}
            />
          </mesh>
          <mesh position={[0, 0.49, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.48, 0.035, 10, 28]} />
            <meshStandardMaterial
              color={accentColor}
              emissive={accentColor}
              emissiveIntensity={isSelected || isBound ? 0.65 : 0.25}
            />
          </mesh>
        </group>
      )}

      {obj.type === 'box' && (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={baseColor}
            metalness={0.25}
            roughness={0.45}
            emissive={isSelected ? '#00E5FF' : isBound ? '#F59E0B' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : isBound ? 0.12 : 0}
          />
        </mesh>
      )}

      {obj.type === 'sphere' && (
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[0.5, 28, 20]} />
          <meshStandardMaterial
            color={baseColor}
            metalness={0.3}
            roughness={0.35}
            emissive={isSelected ? '#00E5FF' : isBound ? '#F59E0B' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : isBound ? 0.12 : 0}
          />
        </mesh>
      )}
    </group>
  );
}

export function SceneObjects() {
  const objects = useWorkspaceStore((s) => s.objects);
  const selectedObjectId = useWorkspaceStore((s) => s.selectedObjectId);
  const transformMode = useWorkspaceStore((s) => s.transformMode);
  const isDrawingTrajectory = useWorkspaceStore((s) => s.isDrawingTrajectory);
  const isPlaying = useWorkspaceStore((s) => s.isPlaying);
  const childOfBindings = useWorkspaceStore((s) => s.childOfBindings);

  const selectObject = useWorkspaceStore((s) => s.selectObject);
  const updateObject = useWorkspaceStore((s) => s.updateObject);
  const setIsDraggingGizmo = useWorkspaceStore((s) => s.setIsDraggingGizmo);

  const [selectedTarget, setSelectedTarget] = useState<{
    id: string;
    node: THREE.Group;
  } | null>(null);
  const meshMapRef = useRef<Record<string, THREE.Group | null>>({});
  const grabOffsetCacheRef = useRef<Map<string, GrabOffsetCacheEntry>>(new Map());
  const scratchPos = useRef(new THREE.Vector3());
  const scratchQuat = useRef(new THREE.Quaternion());
  const scratchObjPos = useRef(new THREE.Vector3());

  const handleSelectedMeshChange = useCallback(
    (id: string, node: THREE.Group | null) => {
      setSelectedTarget((prev) => {
        if (node) return { id, node };
        return prev?.id === id ? null : prev;
      });
    },
    []
  );

  const registerGroup = useCallback((id: string, group: THREE.Group | null) => {
    if (group) {
      meshMapRef.current[id] = group;
    } else {
      delete meshMapRef.current[id];
    }
  }, []);

  // Safety reset if pointer is released outside canvas while dragging gizmo
  useEffect(() => {
    const handleGlobalUp = () => {
      if (useWorkspaceStore.getState().isDraggingGizmo) {
        useWorkspaceStore.getState().setIsDraggingGizmo(false);
        if (rigRegistry.orbitControls) {
          rigRegistry.orbitControls.enabled = true;
        }
      }
    };
    window.addEventListener('pointerup', handleGlobalUp);
    return () => window.removeEventListener('pointerup', handleGlobalUp);
  }, []);

  // Live Child-Of Constraint Preview in useFrame
  useFrame(() => {
    const state = useWorkspaceStore.getState();
    const activeMotion =
      state.viewMode === 'audited' && state.auditedMotion
        ? state.auditedMotion
        : state.rawMotion;

    for (const obj of state.objects) {
      const group = meshMapRef.current[obj.id];
      if (!group) continue;

      if (state.isDraggingGizmo && state.selectedObjectId === obj.id) {
        continue;
      }

      const safePos = safeVec3(obj.position, [0.5, 0.5, 0.5]);

      const matchingBindings = state.childOfBindings.filter(
        (b) => b.object_id === obj.id && state.currentFrame >= b.start_frame
      );
      const binding =
        matchingBindings.length > 0
          ? matchingBindings[matchingBindings.length - 1]
          : null;

      if (!binding) {
        group.position.set(safePos[0], safePos[1], safePos[2]);
        group.quaternion.identity();
        continue;
      }

      const bone = rigRegistry.bones.get(binding.parent_joint);
      if (!bone) {
        group.position.set(safePos[0], safePos[1], safePos[2]);
        group.quaternion.identity();
        continue;
      }

      const cacheId = `${obj.id}:${binding.parent_joint}`;
      const cacheKey = `${binding.start_frame}:${safePos.join(',')}:${state.motionVersion}:${state.poseActive}`;
      let cached = grabOffsetCacheRef.current.get(cacheId);

      if (!cached || cached.key !== cacheKey) {
        const startTransform = sampleBoneWorldTransformAtFrame(
          binding.parent_joint,
          binding.start_frame,
          state.poseActive ? activeMotion : null
        );
        if (startTransform) {
          scratchObjPos.current.set(safePos[0], safePos[1], safePos[2]);
          const invBoneQuat = startTransform.quaternion.clone().invert();
          const localPos = scratchObjPos.current
            .clone()
            .sub(startTransform.position)
            .applyQuaternion(invBoneQuat);
          const localQuat = invBoneQuat;
          cached = { key: cacheKey, localPos, localQuat };
          grabOffsetCacheRef.current.set(cacheId, cached);
        }
      }

      if (!cached) continue;

      if (state.currentFrame <= binding.end_frame) {
        bone.updateWorldMatrix(true, false);
        bone.getWorldPosition(scratchPos.current);
        bone.getWorldQuaternion(scratchQuat.current);

        group.position
          .copy(cached.localPos)
          .applyQuaternion(scratchQuat.current)
          .add(scratchPos.current);
        group.quaternion.copy(scratchQuat.current).multiply(cached.localQuat);
      } else {
        const releaseKey = `${cacheKey}:${binding.end_frame}`;
        if (cached.releaseKey !== releaseKey || !cached.releasePos || !cached.releaseQuat) {
          const endTransform = sampleBoneWorldTransformAtFrame(
            binding.parent_joint,
            binding.end_frame,
            state.poseActive ? activeMotion : null
          );
          if (endTransform) {
            cached.releaseKey = releaseKey;
            cached.releasePos = cached.localPos
              .clone()
              .applyQuaternion(endTransform.quaternion)
              .add(endTransform.position);
            cached.releaseQuat = endTransform.quaternion
              .clone()
              .multiply(cached.localQuat);
          }
        }
        if (cached.releasePos && cached.releaseQuat) {
          group.position.copy(cached.releasePos);
          group.quaternion.copy(cached.releaseQuat);
        }
      }
    }
  });

  const selectedMesh =
    selectedTarget && selectedTarget.id === selectedObjectId ? selectedTarget.node : null;

  const syncSelectedTransform = useCallback(() => {
    if (!selectedObjectId || !selectedMesh) return;
    const round = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);
    const minDim = (n: number) =>
      Number.isFinite(n) ? Math.max(0.03, round(n)) : 0.2;
    updateObject(selectedObjectId, {
      position: [
        round(selectedMesh.position.x),
        round(selectedMesh.position.y),
        round(selectedMesh.position.z),
      ],
      dimensions: [
        minDim(selectedMesh.scale.x),
        minDim(selectedMesh.scale.y),
        minDim(selectedMesh.scale.z),
      ],
    });
  }, [selectedObjectId, selectedMesh, updateObject]);

  const gizmoTarget =
    selectedMesh && !isDrawingTrajectory && !isPlaying ? selectedMesh : null;

  return (
    <group name="UniMationSceneObjects">
      {objects.map((obj) => (
        <SceneObjectMesh
          key={obj.id}
          obj={obj}
          isSelected={obj.id === selectedObjectId}
          isBound={childOfBindings.some((b) => b.object_id === obj.id)}
          onSelect={(id) => {
            if (!isDrawingTrajectory) selectObject(id);
          }}
          registerGroup={registerGroup}
          onSelectedMeshChange={handleSelectedMeshChange}
        />
      ))}

      {gizmoTarget && (
        <TransformControls
          object={gizmoTarget}
          mode={transformMode}
          size={0.75}
          onMouseDown={() => {
            setIsDraggingGizmo(true);
            if (rigRegistry.orbitControls) {
              rigRegistry.orbitControls.enabled = false;
            }
          }}
          onMouseUp={() => {
            setIsDraggingGizmo(false);
            if (rigRegistry.orbitControls) {
              rigRegistry.orbitControls.enabled = true;
            }
            syncSelectedTransform();
          }}
          onObjectChange={syncSelectedTransform}
        />
      )}
    </group>
  );
}
