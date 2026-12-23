export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]

export interface MotionFrame {
  root_translation: Vec3;
  joint_rotations: Record<string, Quat>; // keyed by exact bone.name
}

export interface MotionTensor {
  fps: number;
  total_frames: number;
  frames: MotionFrame[];
}

export interface SceneObject {
  id: string;
  name: string;
  type: 'cup' | 'box' | 'sphere';
  position: Vec3;
  dimensions: Vec3; // [width, height, depth]
}

export interface TrajectoryAnchor {
  id: string;
  joint_name: string;
  frame_index: number;
  target_xyz: Vec3;
  spline_points: Vec3[];
}

export interface ChildOfBinding {
  object_id: string;
  parent_joint: string;
  start_frame: number;
  end_frame: number;
}

export interface GenerateResponse {
  session_id: string;
  raw_motion: MotionTensor;
}

export interface AuditRequest {
  session_id: string;
  objects: SceneObject[];
  trajectories: TrajectoryAnchor[];
}

export interface AuditResponse {
  session_id: string;
  audited_motion: MotionTensor;
  audit_latency_ms: number;
}

export interface ExportRequest {
  session_id: string;
  child_of_bindings: ChildOfBinding[];
}

export type ViewMode = 'raw' | 'audited';
export type TransformMode = 'translate' | 'scale';
