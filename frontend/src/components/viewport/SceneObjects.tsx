import { useEffect, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { SceneObject } from '../../types/unimation';

interface SceneObjectMeshProps {
  obj: SceneObject;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onRefMount: (id: string, group: THREE.Group | null) => void;
}

function SceneObjectMesh({ obj, isSelected, onSelect, onRefMount }: SceneObjectMeshProps) {
  const accentColor = isSelected ? '#00E5FF' : '#94A3B8';
  const baseColor =
    obj.type === 'cup' ? '#1E293B' : obj.type === 'box' ? '#243044' : '#1F2937';

  return (
    <group
      ref={(node) => onRefMount(obj.id, node)}
      position={obj.position}
      scale={obj.dimensions}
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
              emissive={isSelected ? '#00E5FF' : '#000000'}
              emissiveIntensity={isSelected ? 0.18 : 0}
            />
          </mesh>
          {/* Subtle glowing rim */}
          <mesh position={[0, 0.49, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.48, 0.035, 10, 28]} />
            <meshStandardMaterial
              color={accentColor}
              emissive={accentColor}
              emissiveIntensity={isSelected ? 0.65 : 0.25}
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
            emissive={isSelected ? '#00E5FF' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : 0}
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
            emissive={isSelected ? '#00E5FF' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : 0}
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

  const selectObject = useWorkspaceStore((s) => s.selectObject);
  const updateObject = useWorkspaceStore((s) => s.updateObject);
  const setIsDraggingGizmo = useWorkspaceStore((s) => s.setIsDraggingGizmo);

  const [meshMap, setMeshMap] = useState<Record<string, THREE.Group | null>>({});

  const handleRefMount = (id: string, group: THREE.Group | null) => {
    setMeshMap((prev) => {
      if (prev[id] === group) return prev;
      return { ...prev, [id]: group };
    });
  };

  const selectedGroup = selectedObjectId ? meshMap[selectedObjectId] ?? null : null;

  // Safety reset if pointer is released outside canvas while dragging gizmo
  useEffect(() => {
    const handleGlobalUp = () => {
      if (useWorkspaceStore.getState().isDraggingGizmo) {
        useWorkspaceStore.getState().setIsDraggingGizmo(false);
      }
    };
    window.addEventListener('pointerup', handleGlobalUp);
    return () => window.removeEventListener('pointerup', handleGlobalUp);
  }, []);

  const syncSelectedTransform = () => {
    if (!selectedObjectId || !selectedGroup) return;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const minDim = (n: number) => Math.max(0.03, round(n));
    updateObject(selectedObjectId, {
      position: [
        round(selectedGroup.position.x),
        round(selectedGroup.position.y),
        round(selectedGroup.position.z),
      ],
      dimensions: [
        minDim(selectedGroup.scale.x),
        minDim(selectedGroup.scale.y),
        minDim(selectedGroup.scale.z),
      ],
    });
  };

  return (
    <group name="UniMationSceneObjects">
      {objects.map((obj) => (
        <SceneObjectMesh
          key={obj.id}
          obj={obj}
          isSelected={obj.id === selectedObjectId}
          onSelect={(id) => {
            if (!isDrawingTrajectory) selectObject(id);
          }}
          onRefMount={handleRefMount}
        />
      ))}

      {selectedGroup && !isDrawingTrajectory && (
        <TransformControls
          object={selectedGroup}
          mode={transformMode}
          size={0.75}
          onMouseDown={() => setIsDraggingGizmo(true)}
          onMouseUp={() => {
            setIsDraggingGizmo(false);
            syncSelectedTransform();
          }}
          onObjectChange={syncSelectedTransform}
        />
      )}
    </group>
  );
}
