import { useMemo, useRef } from 'react';
import { Line } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getBoneWorldPosition } from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { TrajectoryAnchor } from '../../types/unimation';

function TrajectorySplineVisual({
  anchor,
  isActiveFrame,
  isSelected,
}: {
  anchor: TrajectoryAnchor;
  isActiveFrame: boolean;
  isSelected: boolean;
}) {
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

      {/* Intermediate control points */}
      {anchor.spline_points.slice(0, -1).map((pt, idx) => (
        <mesh key={idx} position={pt}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshBasicMaterial color={color} transparent opacity={0.85} />
        </mesh>
      ))}

      {/* Glowing sphere at final target_xyz */}
      <group position={anchor.target_xyz}>
        <mesh>
          <sphereGeometry args={[0.032, 18, 18]} />
          <meshBasicMaterial color="#00E5FF" />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.056, 18, 18]} />
          <meshBasicMaterial color="#00E5FF" transparent opacity={0.28} depthWrite={false} />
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
  const selectedBone = useWorkspaceStore((s) => s.selectedBone);
  const addTrajectoryPoint = useWorkspaceStore((s) => s.addTrajectoryPoint);

  const raycastPlaneRef = useRef<THREE.Mesh>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const boneWorldPos = useRef(new THREE.Vector3(0, 1.0, 0));

  useFrame(() => {
    const plane = raycastPlaneRef.current;
    if (!plane || !isDrawingTrajectory) return;

    const pos = getBoneWorldPosition(selectedBone, boneWorldPos.current);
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

    // Only place a point on click (not camera orbit drags)
    if (Math.hypot(dx, dy) > 6) return;

    e.stopPropagation();
    const round = (n: number) => Math.round(n * 1000) / 1000;
    addTrajectoryPoint([round(e.point.x), round(e.point.y), round(e.point.z)]);
  };

  return (
    <group name="UniMationTrajectoryOverlay">
      {trajectories.map((anchor) => (
        <TrajectorySplineVisual
          key={anchor.id}
          anchor={anchor}
          isActiveFrame={anchor.frame_index === currentFrame}
          isSelected={anchor.id === activeTrajectoryId}
        />
      ))}

      {isDrawingTrajectory && (
        <mesh
          ref={raycastPlaneRef}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        >
          <planeGeometry args={[40, 40]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
