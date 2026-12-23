import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Line, TransformControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getBoneWorldPosition, rigRegistry } from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { TrajectoryAnchor, Vec3 } from '../../types/unimation';

function isValidVec3(p: Vec3 | undefined | null): p is Vec3 {
  return (
    Array.isArray(p) &&
    p.length === 3 &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    Number.isFinite(p[2])
  );
}

interface TrajectorySplineVisualProps {
  anchor: TrajectoryAnchor;
  isActiveFrame: boolean;
  isSelected: boolean;
  isDrawing: boolean;
  onSelect: (id: string) => void;
  onSelectedTargetChange: (id: string, group: THREE.Group | null) => void;
}

function TrajectorySplineVisual({
  anchor,
  isActiveFrame,
  isSelected,
  isDrawing,
  onSelect,
  onSelectedTargetChange,
}: TrajectorySplineVisualProps) {
  const attachTargetRef = useCallback(
    (node: THREE.Group | null) => {
      if (isSelected && !isDrawing) {
        onSelectedTargetChange(anchor.id, node);
      }
    },
    [anchor.id, isSelected, isDrawing, onSelectedTargetChange]
  );

  const sampledPoints = useMemo(() => {
    if (!Array.isArray(anchor.spline_points) || anchor.spline_points.length < 2) {
      return null;
    }

    // Filter finite points and deduplicate consecutive overlapping points so CatmullRomCurve3 never returns NaN
    const distinctVectors: THREE.Vector3[] = [];
    for (const pt of anchor.spline_points) {
      if (!isValidVec3(pt)) continue;
      const v = new THREE.Vector3(pt[0], pt[1], pt[2]);
      if (
        distinctVectors.length === 0 ||
        distinctVectors[distinctVectors.length - 1].distanceToSquared(v) > 1e-6
      ) {
        distinctVectors.push(v);
      }
    }

    if (distinctVectors.length < 2) return null;

    const curve = new THREE.CatmullRomCurve3(distinctVectors, false, 'catmullrom', 0.5);
    const rawSampled = curve.getPoints(48);
    const cleanTuples: Vec3[] = [];
    for (const v of rawSampled) {
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        cleanTuples.push([v.x, v.y, v.z]);
      }
    }
    return cleanTuples.length >= 2 ? cleanTuples : null;
  }, [anchor.spline_points]);

  const color = isSelected || isActiveFrame ? '#00E5FF' : '#0891B2';
  const safeTarget: Vec3 = isValidVec3(anchor.target_xyz) ? anchor.target_xyz : [0, 1, 0];
  const validWaypoints = Array.isArray(anchor.spline_points)
    ? anchor.spline_points.filter(isValidVec3)
    : [];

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
      {validWaypoints.slice(0, -1).map((pt, idx) => (
        <mesh key={idx} position={pt}>
          <sphereGeometry args={[idx === 0 ? 0.022 : 0.016, 12, 12]} />
          <meshBasicMaterial
            color={idx === 0 ? '#F59E0B' : color}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}

      {/* Glowing Sphere at Final target_xyz (only 1 point -> renders solely as anchor marker sphere) */}
      <group
        ref={attachTargetRef}
        position={safeTarget}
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

  const [selectedTarget, setSelectedTarget] = useState<{
    id: string;
    node: THREE.Group;
  } | null>(null);

  const handleSelectedTargetChange = useCallback(
    (id: string, node: THREE.Group | null) => {
      setSelectedTarget((prev) => {
        if (node) return { id, node };
        return prev?.id === id ? null : prev;
      });
    },
    []
  );

  // Anchor Point 0 to selectedBoneName's world position (or fallback [0, 1, 0]) when Draw Mode opens
  useEffect(() => {
    if (!isDrawingTrajectory || activeTrajectoryId || !selectedBoneName) return;
    const pos = getBoneWorldPosition(selectedBoneName, boneWorldPos.current);
    const round = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
      addTrajectoryPoint([round(pos.x), round(pos.y), round(pos.z)]);
    } else {
      addTrajectoryPoint([0, 1, 0]);
    }
  }, [isDrawingTrajectory, activeTrajectoryId, selectedBoneName, addTrajectoryPoint]);

  useFrame(() => {
    const plane = raycastPlaneRef.current;
    if (!plane || !isDrawingTrajectory) return;

    const pos = getBoneWorldPosition(selectedBoneName, boneWorldPos.current);
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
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
    if (
      !Number.isFinite(e.point.x) ||
      !Number.isFinite(e.point.y) ||
      !Number.isFinite(e.point.z)
    ) {
      return;
    }

    e.stopPropagation();

    const now = performance.now();
    const round = (n: number) => Math.round(n * 1000) / 1000;
    const pt: Vec3 = [round(e.point.x), round(e.point.y), round(e.point.z)];

    // Skip second click of a double-click if it lands on the same spot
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
    selectedTarget && selectedTarget.id === activeTrajectoryId ? selectedTarget.node : null;

  const syncTargetPosition = useCallback(() => {
    if (!activeTrajectoryId || !selectedTargetGroup) return;
    const round = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);
    updateTrajectoryTarget(activeTrajectoryId, [
      round(selectedTargetGroup.position.x),
      round(selectedTargetGroup.position.y),
      round(selectedTargetGroup.position.z),
    ]);
  }, [activeTrajectoryId, selectedTargetGroup, updateTrajectoryTarget]);

  const gizmoTarget = !isDrawingTrajectory && selectedTargetGroup ? selectedTargetGroup : null;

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
          onSelectedTargetChange={handleSelectedTargetChange}
        />
      ))}

      {gizmoTarget && (
        <TransformControls
          object={gizmoTarget}
          mode="translate"
          size={0.55}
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
