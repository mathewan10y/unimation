import { create } from 'zustand';
import type { DemoRigPreset } from '../services/proceduralRigs';
import type {
  ChildOfBinding,
  MotionTensor,
  Quat,
  SceneObject,
  TrajectoryAnchor,
  TransformMode,
  Vec3,
  ViewMode,
} from '../types/unimation';

export type RigStatus = 'empty' | 'rigged' | 'unrigged';
export type CameraPresetView = 'front' | 'side' | 'top' | 'iso';

export interface WorkspaceState {
  // Rig state
  rigUrl: string | null;
  rigFileName: string | null;
  rigStatus: RigStatus;
  boneNames: string[];
  restPose: Record<string, Quat>;
  selectedBoneName: string | null;
  showSkeletonHelper: boolean;
  wireframe: boolean;
  poseResetToken: number;
  poseActive: boolean;

  // Timeline state
  currentFrame: number;
  isPlaying: boolean;
  fps: number;
  maxTimelineFrame: number;

  // Motion & API state
  sessionId: string | null;
  prompt: string;
  rawMotion: MotionTensor | null;
  auditedMotion: MotionTensor | null;
  viewMode: ViewMode;
  auditLatencyMs: number | null;
  motionVersion: number;
  isGenerating: boolean;
  isAuditing: boolean;
  isExporting: boolean;
  statusMessage: string | null;

  // Scene objects & gizmo state
  objects: SceneObject[];
  selectedObjectId: string | null;
  transformMode: TransformMode;
  isDraggingGizmo: boolean;

  // Trajectories & Child-Of bindings
  trajectories: TrajectoryAnchor[];
  isDrawingTrajectory: boolean;
  activeTrajectoryId: string | null;
  childOfBindings: ChildOfBinding[];

  // Camera presets
  cameraPreset: { view: CameraPresetView; token: number } | null;

  // Actions — Rig
  setRigFile: (url: string, fileName: string) => void;
  loadDemoRig: (preset: DemoRigPreset) => void;
  setExtractedBones: (boneNames: string[], restPose: Record<string, Quat>) => void;
  setRigStatus: (status: RigStatus) => void;
  setSelectedBoneName: (boneName: string | null) => void;
  toggleSkeletonHelper: () => void;
  toggleWireframe: () => void;
  resetPose: () => void;

  // Actions — Timeline
  setCurrentFrame: (frame: number) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;

  // Actions — Motion & API
  setPrompt: (prompt: string) => void;
  setViewMode: (mode: ViewMode) => void;
  setIsGenerating: (loading: boolean) => void;
  setIsAuditing: (loading: boolean) => void;
  setIsExporting: (loading: boolean) => void;
  setStatusMessage: (msg: string | null) => void;
  setGeneratedMotion: (sessionId: string, rawMotion: MotionTensor) => void;
  setAuditedMotion: (auditedMotion: MotionTensor, latencyMs: number) => void;

  // Actions — Objects
  addObject: (type: SceneObject['type']) => void;
  selectObject: (id: string | null) => void;
  updateObject: (
    id: string,
    patch: Partial<Pick<SceneObject, 'name' | 'position' | 'dimensions'>>
  ) => void;
  removeObject: (id: string) => void;
  setTransformMode: (mode: TransformMode) => void;
  setIsDraggingGizmo: (dragging: boolean) => void;

  // Actions — Trajectories
  toggleDrawingTrajectory: (initialBoneWorldPos?: Vec3 | null) => void;
  addTrajectoryPoint: (point: Vec3) => void;
  finishActiveTrajectory: () => void;
  selectTrajectory: (id: string | null) => void;
  updateTrajectoryTarget: (id: string, target: Vec3) => void;
  removeTrajectory: (id: string) => void;

  // Actions — Child-Of Bindings
  addChildOfBinding: (binding: ChildOfBinding) => void;
  removeChildOfBinding: (index: number) => void;

  // Actions — Camera
  triggerCameraPreset: (view: CameraPresetView) => void;
}

const DEFAULT_DIMENSIONS: Record<SceneObject['type'], Vec3> = {
  cup: [0.14, 0.18, 0.14],
  box: [0.24, 0.24, 0.24],
  sphere: [0.2, 0.2, 0.2],
};

function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  // Rig defaults
  rigUrl: null,
  rigFileName: null,
  rigStatus: 'empty',
  boneNames: [],
  restPose: {},
  selectedBoneName: null,
  showSkeletonHelper: true,
  wireframe: false,
  poseResetToken: 0,
  poseActive: false,

  // Timeline defaults
  currentFrame: 0,
  isPlaying: false,
  fps: 30,
  maxTimelineFrame: 120,

  // Motion defaults
  sessionId: null,
  prompt: 'Walk forward smoothly, reach right hand toward the target cup, and stabilize posture',
  rawMotion: null,
  auditedMotion: null,
  viewMode: 'raw',
  auditLatencyMs: null,
  motionVersion: 0,
  isGenerating: false,
  isAuditing: false,
  isExporting: false,
  statusMessage: null,

  // Objects defaults
  objects: [],
  selectedObjectId: null,
  transformMode: 'translate',
  isDraggingGizmo: false,

  // Trajectories defaults
  trajectories: [],
  isDrawingTrajectory: false,
  activeTrajectoryId: null,
  childOfBindings: [],

  // Camera defaults
  cameraPreset: null,

  setRigFile: (url, fileName) => {
    const prevUrl = get().rigUrl;
    if (prevUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    set({
      rigUrl: url,
      rigFileName: fileName,
      rigStatus: 'empty',
      boneNames: [],
      restPose: {},
      selectedBoneName: null,
      rawMotion: null,
      auditedMotion: null,
      sessionId: null,
      auditLatencyMs: null,
      viewMode: 'raw',
      isPlaying: false,
      currentFrame: 0,
      poseActive: false,
      trajectories: [],
      activeTrajectoryId: null,
      isDrawingTrajectory: false,
      childOfBindings: [],
      statusMessage: `Loading ${fileName}...`,
    });
  },

  loadDemoRig: (preset) => {
    const prevUrl = get().rigUrl;
    if (prevUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    const label = preset === 'humanoid' ? 'Demo_Humanoid_15B' : 'Demo_Quadruped_Mech_14B';
    set({
      rigUrl: `preset://${preset}`,
      rigFileName: label,
      rigStatus: 'empty',
      boneNames: [],
      restPose: {},
      selectedBoneName: null,
      rawMotion: null,
      auditedMotion: null,
      sessionId: null,
      auditLatencyMs: null,
      viewMode: 'raw',
      isPlaying: false,
      currentFrame: 0,
      poseActive: false,
      trajectories: [],
      activeTrajectoryId: null,
      isDrawingTrajectory: false,
      childOfBindings: [],
      statusMessage: `Loaded built-in ${label}`,
    });
  },

  setExtractedBones: (boneNames, restPose) =>
    set((state) => ({
      boneNames,
      restPose,
      rigStatus: boneNames.length > 0 ? 'rigged' : 'unrigged',
      selectedBoneName:
        state.selectedBoneName && boneNames.includes(state.selectedBoneName)
          ? state.selectedBoneName
          : boneNames[0] ?? null,
    })),

  setRigStatus: (rigStatus) => set({ rigStatus }),

  setSelectedBoneName: (boneName) =>
    set({
      selectedBoneName: boneName,
      activeTrajectoryId: null,
      isDrawingTrajectory: false,
    }),

  toggleSkeletonHelper: () =>
    set((state) => ({ showSkeletonHelper: !state.showSkeletonHelper })),

  toggleWireframe: () =>
    set((state) => ({ wireframe: !state.wireframe })),

  resetPose: () =>
    set((state) => ({
      isPlaying: false,
      poseActive: false,
      poseResetToken: state.poseResetToken + 1,
      statusMessage: 'Restored original T/A rest pose',
    })),

  setCurrentFrame: (frame) => {
    const clamped = Math.max(0, Math.min(get().maxTimelineFrame, Math.round(frame)));
    set({ currentFrame: clamped, poseActive: true });
  },

  setIsPlaying: (playing) =>
    set((state) => ({
      isPlaying: playing,
      poseActive: playing ? true : state.poseActive,
    })),

  togglePlay: () =>
    set((state) => ({
      isPlaying: !state.isPlaying,
      poseActive: !state.isPlaying ? true : state.poseActive,
    })),

  setPrompt: (prompt) => set({ prompt }),

  setViewMode: (viewMode) =>
    set((state) => ({
      viewMode,
      motionVersion: state.motionVersion + 1,
      poseActive: Boolean(viewMode === 'audited' ? state.auditedMotion : state.rawMotion),
    })),

  setIsGenerating: (isGenerating) => set({ isGenerating }),
  setIsAuditing: (isAuditing) => set({ isAuditing }),
  setIsExporting: (isExporting) => set({ isExporting }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),

  setGeneratedMotion: (sessionId, rawMotion) =>
    set((state) => ({
      sessionId,
      rawMotion,
      auditedMotion: null,
      auditLatencyMs: null,
      viewMode: 'raw',
      motionVersion: state.motionVersion + 1,
      fps: rawMotion.fps || 30,
      maxTimelineFrame: Math.max(120, rawMotion.total_frames - 1),
      currentFrame: 0,
      poseActive: true,
      statusMessage: `Generated ${rawMotion.total_frames} frames @ ${rawMotion.fps} FPS`,
    })),

  setAuditedMotion: (auditedMotion, latencyMs) =>
    set((state) => ({
      auditedMotion,
      auditLatencyMs: latencyMs,
      viewMode: 'audited',
      motionVersion: state.motionVersion + 1,
      poseActive: true,
      statusMessage: `IK Audit complete (${latencyMs}ms)`,
    })),

  addObject: (type) => {
    const existingCount = get().objects.filter((o) => o.type === type).length;
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    const newObj: SceneObject = {
      id: createId(type),
      name: `${label}_${existingCount + 1}`,
      type,
      position: [0.5, 0.5, 0.5],
      dimensions: [...DEFAULT_DIMENSIONS[type]],
    };
    set((state) => ({
      objects: [...state.objects, newObj],
      selectedObjectId: newObj.id,
      isDrawingTrajectory: false,
      activeTrajectoryId: null,
      statusMessage: `Spawned ${newObj.name} at [0.5, 0.5, 0.5]`,
    }));
  },

  selectObject: (id) =>
    set((state) => ({
      selectedObjectId: id,
      activeTrajectoryId: id ? null : state.activeTrajectoryId,
    })),

  updateObject: (id, patch) =>
    set((state) => ({
      objects: state.objects.map((obj) => (obj.id === id ? { ...obj, ...patch } : obj)),
    })),

  removeObject: (id) =>
    set((state) => ({
      objects: state.objects.filter((o) => o.id !== id),
      selectedObjectId: state.selectedObjectId === id ? null : state.selectedObjectId,
      childOfBindings: state.childOfBindings.filter((b) => b.object_id !== id),
    })),

  setTransformMode: (transformMode) => set({ transformMode }),
  setIsDraggingGizmo: (isDraggingGizmo) => set({ isDraggingGizmo }),

  toggleDrawingTrajectory: (initialBoneWorldPos) => {
    const state = get();
    if (!state.isDrawingTrajectory) {
      if (!state.selectedBoneName) {
        set({ statusMessage: 'Select a bone from the hierarchy first to anchor a trajectory' });
        return;
      }

      if (initialBoneWorldPos) {
        const newAnchor: TrajectoryAnchor = {
          id: createId('traj'),
          joint_name: state.selectedBoneName,
          frame_index: state.currentFrame,
          target_xyz: initialBoneWorldPos,
          spline_points: [initialBoneWorldPos],
        };
        set({
          isDrawingTrajectory: true,
          trajectories: [...state.trajectories, newAnchor],
          activeTrajectoryId: newAnchor.id,
          selectedObjectId: null,
          isPlaying: false,
          statusMessage: `Point 0 anchored to ${state.selectedBoneName} @ Frame ${state.currentFrame} — Click viewport to add waypoints`,
        });
      } else {
        set({
          isDrawingTrajectory: true,
          activeTrajectoryId: null,
          selectedObjectId: null,
          isPlaying: false,
          statusMessage: `Click viewport to place spline points for ${state.selectedBoneName} @ Frame ${state.currentFrame}`,
        });
      }
    } else {
      set({
        isDrawingTrajectory: false,
        activeTrajectoryId: null,
      });
    }
  },

  addTrajectoryPoint: (point) => {
    const state = get();
    const jointName = state.selectedBoneName;
    if (!jointName) return;

    const frameIndex = state.currentFrame;
    const activeId = state.activeTrajectoryId;

    if (activeId) {
      const existing = state.trajectories.find((t) => t.id === activeId);
      if (existing && existing.joint_name === jointName && existing.frame_index === frameIndex) {
        const updatedPoints = [...existing.spline_points, point];
        set({
          trajectories: state.trajectories.map((t) =>
            t.id === activeId
              ? { ...t, spline_points: updatedPoints, target_xyz: point }
              : t
          ),
        });
        return;
      }
    }

    const newAnchor: TrajectoryAnchor = {
      id: createId('traj'),
      joint_name: jointName,
      frame_index: frameIndex,
      target_xyz: point,
      spline_points: [point],
    };
    set({
      trajectories: [...state.trajectories, newAnchor],
      activeTrajectoryId: newAnchor.id,
    });
  },

  finishActiveTrajectory: () =>
    set((state) => ({
      isDrawingTrajectory: false,
      statusMessage: state.activeTrajectoryId
        ? 'Committed trajectory anchor'
        : state.statusMessage,
    })),

  selectTrajectory: (id) => {
    const anchor = get().trajectories.find((t) => t.id === id);
    if (!anchor) {
      set({ activeTrajectoryId: null });
      return;
    }
    set({
      activeTrajectoryId: anchor.id,
      selectedObjectId: null,
      selectedBoneName: anchor.joint_name,
      currentFrame: anchor.frame_index,
      poseActive: true,
      isPlaying: false,
      isDrawingTrajectory: false,
    });
  },

  updateTrajectoryTarget: (id, target) =>
    set((state) => ({
      trajectories: state.trajectories.map((t) => {
        if (t.id !== id) return t;
        const pts = t.spline_points.length > 0 ? [...t.spline_points] : [target];
        pts[pts.length - 1] = target;
        return {
          ...t,
          target_xyz: target,
          spline_points: pts,
        };
      }),
    })),

  removeTrajectory: (id) =>
    set((state) => ({
      trajectories: state.trajectories.filter((t) => t.id !== id),
      activeTrajectoryId: state.activeTrajectoryId === id ? null : state.activeTrajectoryId,
    })),

  addChildOfBinding: (binding) =>
    set((state) => ({
      childOfBindings: [...state.childOfBindings, binding],
      statusMessage: `Bound object to ${binding.parent_joint} (frames ${binding.start_frame}–${binding.end_frame})`,
    })),

  removeChildOfBinding: (index) =>
    set((state) => ({
      childOfBindings: state.childOfBindings.filter((_, i) => i !== index),
    })),

  triggerCameraPreset: (view) =>
    set((state) => ({
      cameraPreset: { view, token: (state.cameraPreset?.token ?? 0) + 1 },
    })),
}));
