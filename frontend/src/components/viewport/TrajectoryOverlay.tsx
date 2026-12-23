import { useEffect, useMemo, useRef, useState } from 'react';
import { Line, TransformControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getBoneWorldPosition } from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { TrajectoryAnchor } from '../../types/unimation';

interface TrajectorySplineVisualProps {
  anchor: TrajectoryAnchor;
  isActiveFrame: boolean;
  isSelected: boolean;
  isDrawing: boolean;
  onSelect: (id: string) => void;
  onTargetRefMount: (id: string, group: THREE.Group | null) => void;
}

function TrajectorySplineVisual({
  anchor,
  isActiveFrame,
  isSelected,
  isDrawing,
  onSelect,
  onTargetRefMount,
}: TrajectorySplineVisualProps) {
  const sampledPoints = useMemo(() => {
    if (anchor.spline_points.length < 2) return null;
    const vectors = anchor.spline_points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.5);
    return curve.getPoints(48).map((v) => [v.x, v.y, v.z] as [number, number, number]);
  }, [anchor.spline_points]);

  const color = isSelected || isActiveFrame ? '#00E5FF' : '#0891B2';

  return (
    <group>
      {sampledPoints && (
        <Line
          points={sampledPoints}
          color={color}
          lineWidth={isSelected || isActiveFrame ? 3 : 1.75}
          transparent
          opacity={isSelected || isActiveFrame ? 0.98 : 0.55}
        />
      )}

      {/* Point 0 anchor & intermediate control points */}
      {anchor.spline_points.slice(0, -1).map((pt, idx) => (
        <mesh key={idx} position={pt}>
          <sphereGeometry args={[idx === 0 ? 0.022 : 0.016, 12, 12]} />
          <meshBasicMaterial
            color={idx === 0 ? '#F59E0B' : color}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}

      {/* Selectable / Draggable Glowing Sphere at Final target_xyz */}
      <group
        ref={(node) => onTargetRefMount(anchor.id, node)}
        position={anchor.target_xyz}
        onClick={(e) => {
          if (isDrawing) return;
          e.stopPropagation();
          onSelect(anchor.id);
        }}
      >
        <mesh>
          <sphereGeometry args={[0.034, 18, 18]} />
          <meshBasicMaterial color={isSelected ? '#FFFFFF' : '#00E5FF'} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.06, 18, 18]} />
          <meshBasicMaterial
            color="#00E5FF"
            transparent
            opacity={isSelected ? 0.42 : 0.25}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

export function TrajectoryOverlay() {
  const { camera } = useThree();
  const trajectories = useWorkspaceStore((s) => s.trajectories);
  const currentFrame = useWorkspaceStore((s) => s.currentFrame);
  const activeTrajectoryId = useWorkspaceStore((s) => s.activeTrajectoryId);
  const isDrawingTrajectory = useWorkspaceStore((s) => s.isDrawingTrajectory);
  const selectedBoneName = useWorkspaceStore((s) => s.selectedBoneName);

  const addTrajectoryPoint = useWorkspaceStore((s) => s.addTrajectoryPoint);
  const finishActiveTrajectory = useWorkspaceStore((s) => s.finishActiveTrajectory);
  const selectTrajectory = useWorkspaceStore((s) => s.selectTrajectory);
  const updateTrajectoryTarget = useWorkspaceStore((s) => s.updateTrajectoryTarget);
  const setIsDraggingGizmo = useWorkspaceStore((s) => s.setIsDraggingGizmo);

  const raycastPlaneRef = useRef<THREE.Mesh>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastAddTimestampRef = useRef<number>(0);
  const boneWorldPos = useRef(new THREE.Vector3(0, 1.0, 0));

  const [targetRefs, setTargetRefs] = useState<Record<string, THREE.Group | null>>({});

  const handleTargetRefMount = (id: string, group: THREE.Group | null) => {
    setTargetRefs((prev) => {
      if (prev[id] === group) return prev;
      return { ...prev, [id]: group };
    });
  };

  // Ensure Point 0 is anchored if draw mode is entered without an initial point
  useEffect(() => {
    if (!isDrawingTrajectory || activeTrajectoryId || !selectedBoneName) return;
    const pos = getBoneWorldPosition(selectedBoneName, boneWorldPos.current);
    if (pos) {
      const round = (n: number) => Math.round(n * 1000) / 1000;
      addTrajectoryPoint([round(pos.x), round(pos.y), round(pos.z)]);
    }
  }, [isDrawingTrajectory, activeTrajectoryId, selectedBoneName, addTrajectoryPoint]);

  useFrame(() => {
    const plane = raycastPlaneRef.current;
    if (!plane || !isDrawingTrajectory) return;

    const pos = getBoneWorldPosition(selectedBoneName, boneWorldPos.current);
    if (pos) {
      plane.position.copy(pos);
    } else {
      plane.position.set(0, 1.0, 0);
    }
    plane.quaternion.copy(camera.quaternion);
  });

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!isDrawingTrajectory) return;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!isDrawingTrajectory || !pointerDownPosRef.current) return;
    const dx = e.clientX - pointerDownPosRef.current.x;
    const dy = e.clientY - pointerDownPosRef.current.y;
    pointerDownPosRef.current = null;

    if (Math.hypot(dx, dy) > 6) return;

    e.stopPropagation();

    const now = performance.now();
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const pt: [number, number, number] = [
      round(e.point.x),
      round(e.point.y),
      round(e.point.z),
    ];

    // Skip second click of a double-click if it's essentially identical
    const activeAnchor = trajectories.find((t) => t.id === activeTrajectoryId);
    const lastPt = activeAnchor?.spline_points[activeAnchor.spline_points.length - 1];
    if (
      lastPt &&
      now - lastAddTimestampRef.current < 320 &&
      Math.hypot(pt[0] - lastPt[0], pt[1] - lastPt[1], pt[2] - lastPt[2]) < 0.03
    ) {
      return;
    }

    lastAddTimestampRef.current = now;
    addTrajectoryPoint(pt);
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isDrawingTrajectory) return;
    e.stopPropagation();
    finishActiveTrajectory();
  };

  const selectedTargetGroup =
    !isDrawingTrajectory && activeTrajectoryId
      ? targetRefs[activeTrajectoryId] ?? null
      : null;

  const syncTargetPosition = () => {
    if (!activeTrajectoryId || !selectedTargetGroup) return;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    updateTrajectoryTarget(activeTrajectoryId, [
      round(selectedTargetGroup.position.x),
      round(selectedTargetGroup.position.y),
      round(selectedTargetGroup.position.z),
    ]);
  };

  return (
    <group name="UniMationTrajectoryOverlay">
      {trajectories.map((anchor) => (
        <TrajectorySplineVisual
          key={anchor.id}
          anchor={anchor}
          isActiveFrame={anchor.frame_index === currentFrame}
          isSelected={anchor.id === activeTrajectoryId}
          isDrawing={isDrawingTrajectory}
          onSelect={selectTrajectory}
          onTargetRefMount={handleTargetRefMount}
        />
      ))}

      {selectedTargetGroup && (
        <TransformControls
          object={selectedTargetGroup}
          mode="translate"
          size={0.55}
          onMouseDown={() => setIsDraggingGizmo(true)}
          onMouseUp={() => {
            setIsDraggingGizmo(false);
            syncTargetPosition();
          }}
          onObjectChange={syncTargetPosition}
        />
      )}

      {isDrawingTrajectory && (
        <mesh
          ref={raycastPlaneRef}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onDoubleClick={handleDoubleClick}
        >
          <planeGeometry args={[40, 40]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
