import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Bone, Box as BoxIcon, Camera, Check, RotateCcw, Spline, Upload } from 'lucide-react';
import { rigRegistry } from '../../services/rigRegistry';
import { useWorkspaceStore, type CameraPresetView } from '../../store/useWorkspaceStore';
import { RigRenderer } from './RigRenderer';
import { SceneObjects } from './SceneObjects';
import { TrajectoryOverlay } from './TrajectoryOverlay';

const CAMERA_PRESETS: Record<
  CameraPresetView,
  { position: [number, number, number]; target: [number, number, number]; label: string }
> = {
  front: { position: [0, 1.05, 3.3], target: [0, 0.85, 0], label: 'Front' },
  side: { position: [3.3, 1.05, 0], target: [0, 0.85, 0], label: 'Side' },
  top: { position: [0, 4.4, 0.01], target: [0, 0.85, 0], label: 'Top' },
  iso: { position: [2.1, 1.65, 3.0], target: [0, 0.9, 0], label: 'Iso' },
};

function CameraController({
  controlsRef,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const cameraPreset = useWorkspaceStore((s) => s.cameraPreset);

  useEffect(() => {
    rigRegistry.orbitControls = controlsRef.current;
    return () => {
      rigRegistry.orbitControls = null;
    };
  });

  useEffect(() => {
    if (!cameraPreset) return;
    const cfg = CAMERA_PRESETS[cameraPreset.view];
    camera.position.set(...cfg.position);
    if (controlsRef.current) {
      controlsRef.current.target.set(...cfg.target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...cfg.target);
    }
  }, [cameraPreset, camera, controlsRef]);

  return null;
}

export function SceneCanvas() {
  const [isDragOver, setIsDragOver] = useState(false);
  const orbitControlsRef = useRef<OrbitControlsImpl | null>(null);

  const rigUrl = useWorkspaceStore((s) => s.rigUrl);
  const rigFileName = useWorkspaceStore((s) => s.rigFileName);
  const isDraggingGizmo = useWorkspaceStore((s) => s.isDraggingGizmo);
  const isDrawingTrajectory = useWorkspaceStore((s) => s.isDrawingTrajectory);
  const selectedBoneName = useWorkspaceStore((s) => s.selectedBoneName);
  const currentFrame = useWorkspaceStore((s) => s.currentFrame);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const auditLatencyMs = useWorkspaceStore((s) => s.auditLatencyMs);
  const showSkeletonHelper = useWorkspaceStore((s) => s.showSkeletonHelper);
  const wireframe = useWorkspaceStore((s) => s.wireframe);

  const setRigFile = useWorkspaceStore((s) => s.setRigFile);
  const selectObject = useWorkspaceStore((s) => s.selectObject);
  const toggleSkeletonHelper = useWorkspaceStore((s) => s.toggleSkeletonHelper);
  const toggleWireframe = useWorkspaceStore((s) => s.toggleWireframe);
  const resetPose = useWorkspaceStore((s) => s.resetPose);
  const finishActiveTrajectory = useWorkspaceStore((s) => s.finishActiveTrajectory);
  const triggerCameraPreset = useWorkspaceStore((s) => s.triggerCameraPreset);

  // Escape / Enter closes Draw Trajectory mode cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === 'Escape' || e.key === 'Enter') &&
        useWorkspaceStore.getState().isDrawingTrajectory
      ) {
        useWorkspaceStore.getState().finishActiveTrajectory();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.glb') && !file.name.toLowerCase().endsWith('.gltf')) {
        useWorkspaceStore.getState().setStatusMessage('Please drop a .glb or .gltf rig file');
        return;
      }
      const url = URL.createObjectURL(file);
      setRigFile(url, file.name);
    },
    [setRigFile]
  );

  return (
    <div
      className="relative flex-1 h-full bg-[#0B0D12] overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [2.1, 1.65, 3.0], fov: 45, near: 0.05, far: 100 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onPointerMissed={() => {
          if (!isDrawingTrajectory) {
            selectObject(null);
          }
        }}
      >
        <color attach="background" args={['#0B0D12']} />
        <fog attach="fog" args={['#0B0D12', 12, 32]} />

        {/* HUD studio lighting */}
        <ambientLight intensity={0.45} />
        <hemisphereLight args={['#a5f3fc', '#111827', 0.55]} />
        <directionalLight
          position={[3.5, 6, 4]}
          intensity={1.55}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-3, 2.5, -3.5]} intensity={0.5} color="#00E5FF" />

        {/* Ground plane + sci-fi grid */}
        <Grid
          position={[0, 0.001, 0]}
          args={[24, 24]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor="#1A2232"
          sectionSize={2}
          sectionThickness={1.1}
          sectionColor="#283548"
          fadeDistance={16}
          fadeStrength={1.2}
          infiniteGrid
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <shadowMaterial opacity={0.35} />
        </mesh>

        {/* Core 3D Scene Modules */}
        <RigRenderer />
        <SceneObjects />
        <TrajectoryOverlay />
        <CameraController controlsRef={orbitControlsRef} />

        <OrbitControls
          ref={orbitControlsRef}
          makeDefault
          enabled={!isDraggingGizmo}
          enableDamping
          dampingFactor={0.08}
          target={[0, 0.9, 0]}
          minDistance={0.6}
          maxDistance={18}
        />
      </Canvas>

      {/* Top-Left HUD Status & Draw Mode Banner */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#232936] bg-[#141821]/85 px-3 py-1.5 backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${
              viewMode === 'audited'
                ? 'bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]'
                : 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]'
            }`}
          />
          <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-200">
            {viewMode === 'audited' ? 'Audited (IK)' : 'Raw Motion'}
          </span>
          {viewMode === 'audited' && auditLatencyMs !== null && (
            <span className="rounded border border-[#F59E0B]/30 bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#F59E0B]">
              {auditLatencyMs}ms
            </span>
          )}
          {rigFileName && (
            <span className="ml-1 border-l border-[#232936] pl-2 font-mono text-[11px] text-slate-400">
              {rigFileName}
            </span>
          )}
        </div>

        {isDrawingTrajectory && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-[#00E5FF]/50 bg-[#0B0D12]/90 px-3 py-1.5 text-xs text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.2)] backdrop-blur-md">
            <Spline className="h-3.5 w-3.5 shrink-0" />
            <span>
              Drawing spline from <strong className="font-mono">{selectedBoneName}</strong> @ Frame{' '}
              <strong className="font-mono">{currentFrame}</strong> — Click to add waypoints, double-click to finish
            </span>
            <button
              type="button"
              onClick={finishActiveTrajectory}
              className="ml-1 flex items-center gap-1 rounded bg-[#00E5FF] px-2 py-0.5 text-[11px] font-semibold text-[#0B0D12] hover:bg-[#33ECFF] transition-colors cursor-pointer shrink-0"
            >
              <Check className="h-3 w-3" />
              Finish Spline
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Viewport Quick Toggles & Camera Presets */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1.5">
        {/* Camera Presets */}
        <div className="flex items-center gap-0.5 rounded-lg border border-[#232936] bg-[#141821]/85 p-1 backdrop-blur-md">
          <Camera className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
          {(['front', 'side', 'top', 'iso'] as CameraPresetView[]).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => triggerCameraPreset(view)}
              className="rounded px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-[#00E5FF]/15 hover:text-[#00E5FF] transition-colors cursor-pointer"
            >
              {CAMERA_PRESETS[view].label}
            </button>
          ))}
        </div>

        {/* Display Toggles & Reset Pose */}
        <div className="flex items-center gap-1 rounded-lg border border-[#232936] bg-[#141821]/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={toggleSkeletonHelper}
            title="Toggle Skeleton Helper"
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              showSkeletonHelper
                ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <Bone className="h-3.5 w-3.5" />
            Skeleton
          </button>

          <button
            type="button"
            onClick={toggleWireframe}
            title="Toggle Wireframe"
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              wireframe
                ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <BoxIcon className="h-3.5 w-3.5" />
            Wireframe
          </button>

          <button
            type="button"
            onClick={resetPose}
            title="Restore Rest T/A-Pose"
            className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Pose
          </button>
        </div>
      </div>

      {/* Empty State / Drop Overlay */}
      {(!rigUrl || isDragOver) && (
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-colors ${
            isDragOver ? 'bg-[#00E5FF]/10 backdrop-blur-[2px]' : ''
          }`}
        >
          <div
            className={`flex flex-col items-center gap-2 rounded-xl border px-6 py-5 text-center backdrop-blur-md ${
              isDragOver
                ? 'border-[#00E5FF] bg-[#141821]/95 text-[#00E5FF]'
                : 'border-[#232936] bg-[#141821]/75 text-slate-300'
            }`}
          >
            <Upload className="h-6 w-6 text-[#00E5FF]" />
            <div className="text-sm font-medium">
              {isDragOver
                ? 'Drop .glb Rig to Load'
                : 'Drop a .glb Character Rig or Load a Demo Rig'}
            </div>
            <div className="text-xs text-slate-400">
              Supports arbitrary Mixamo, Ready Player Me, custom glTF skeletons, or built-in demo rigs
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
