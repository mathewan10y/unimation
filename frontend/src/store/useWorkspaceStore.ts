import { create } from 'zustand';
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

export interface WorkspaceState {
  // Rig state
  rigUrl: string | null;
  rigFileName: string | null;
  boneNames: string[];
  restPose: Record<string, Quat>;
  selectedBone: string | null;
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

  // Actions — Rig
  setRigFile: (url: string, fileName: string) => void;
  setExtractedBones: (boneNames: string[], restPose: Record<string, Quat>) => void;
  setSelectedBone: (boneName: string | null) => void;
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
  updateObject: (id: string, patch: Partial<Pick<SceneObject, 'name' | 'position' | 'dimensions'>>) => void;
  removeObject: (id: string) => void;
  setTransformMode: (mode: TransformMode) => void;
  setIsDraggingGizmo: (dragging: boolean) => void;

  // Actions — Trajectories
  setDrawingTrajectory: (drawing: boolean) => void;
  toggleDrawingTrajectory: () => void;
  addTrajectoryPoint: (point: Vec3) => void;
  finishActiveTrajectory: () => void;
  selectTrajectory: (id: string | null) => void;
  removeTrajectory: (id: string) => void;

  // Actions — Child-Of Bindings
  addChildOfBinding: (binding: ChildOfBinding) => void;
  removeChildOfBinding: (index: number) => void;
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
  boneNames: [],
  restPose: {},
  selectedBone: null,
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

  setRigFile: (url, fileName) => {
    const prevUrl = get().rigUrl;
    if (prevUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    set({
      rigUrl: url,
      rigFileName: fileName,
      boneNames: [],
      restPose: {},
      selectedBone: null,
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
      statusMessage: `Loaded ${fileName}`,
    });
  },

  setExtractedBones: (boneNames, restPose) =>
    set((state) => ({
      boneNames,
      restPose,
      selectedBone:
        state.selectedBone && boneNames.includes(state.selectedBone)
          ? state.selectedBone
          : boneNames[0] ?? null,
    })),

  setSelectedBone: (boneName) =>
    set({
      selectedBone: boneName,
      activeTrajectoryId: null,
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
      poseActive: Boolean(viewMode === 'audited' ? state.auditedMotion : state.rawMotion),
    })),

  setIsGenerating: (isGenerating) => set({ isGenerating }),
  setIsAuditing: (isAuditing) => set({ isAuditing }),
  setIsExporting: (isExporting) => set({ isExporting }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),

  setGeneratedMotion: (sessionId, rawMotion) =>
    set({
      sessionId,
      rawMotion,
      auditedMotion: null,
      auditLatencyMs: null,
      viewMode: 'raw',
      fps: rawMotion.fps || 30,
      maxTimelineFrame: Math.max(120, rawMotion.total_frames - 1),
      currentFrame: 0,
      poseActive: true,
      statusMessage: `Generated ${rawMotion.total_frames} frames @ ${rawMotion.fps} FPS`,
    }),

  setAuditedMotion: (auditedMotion, latencyMs) =>
    set({
      auditedMotion,
      auditLatencyMs: latencyMs,
      viewMode: 'audited',
      poseActive: true,
      statusMessage: `IK Audit complete (${latencyMs}ms)`,
    }),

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
    set({
      selectedObjectId: id,
    }),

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

  setDrawingTrajectory: (drawing) =>
    set({
      isDrawingTrajectory: drawing,
      activeTrajectoryId: drawing ? get().activeTrajectoryId : null,
      selectedObjectId: drawing ? null : get().selectedObjectId,
    }),

  toggleDrawingTrajectory: () => {
    const state = get();
    if (!state.isDrawingTrajectory) {
      if (!state.selectedBone) {
        set({ statusMessage: 'Select a bone from the hierarchy first to anchor a trajectory' });
        return;
      }
      set({
        isDrawingTrajectory: true,
        activeTrajectoryId: null,
        selectedObjectId: null,
        isPlaying: false,
        statusMessage: `Click viewport to place spline points for ${state.selectedBone} @ Frame ${state.currentFrame}`,
      });
    } else {
      set({
        isDrawingTrajectory: false,
        activeTrajectoryId: null,
      });
    }
  },

  addTrajectoryPoint: (point) => {
    const state = get();
    const jointName = state.selectedBone;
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
    set({
      isDrawingTrajectory: false,
      activeTrajectoryId: null,
    }),

  selectTrajectory: (id) => {
    const anchor = get().trajectories.find((t) => t.id === id);
    if (!anchor) {
      set({ activeTrajectoryId: null });
      return;
    }
    set({
      activeTrajectoryId: anchor.id,
      selectedBone: anchor.joint_name,
      currentFrame: anchor.frame_index,
      poseActive: true,
      isPlaying: false,
    });
  },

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
}));
