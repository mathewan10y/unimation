import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type {
  AuditRequest,
  AuditResponse,
  ExportRequest,
  GenerateResponse,
  MotionFrame,
  MotionTensor,
  Quat,
  TrajectoryAnchor,
} from '../types/unimation';

export const USE_MOCK_API = true;

const API_BASE_URL = '';

// In-memory mock session store so auditMotion / exportGlb mirror the backend session contract
const mockSessionStore = new Map<string, MotionTensor>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toQuatTuple(q: THREE.Quaternion): Quat {
  return [q.x, q.y, q.z, q.w];
}

function computeSemanticDeltaEuler(
  boneName: string,
  boneIndex: number,
  phase: number
): THREE.Euler {
  const lower = boneName.toLowerCase();
  const isLeft =
    lower.includes('left') ||
    lower.includes('_l') ||
    lower.includes('.l') ||
    lower.startsWith('l_');
  const isRight =
    lower.includes('right') ||
    lower.includes('_r') ||
    lower.includes('.r') ||
    lower.startsWith('r_');
  const sideSign = isLeft ? 1 : isRight ? -1 : 0;

  if (lower.includes('hips') || lower.includes('pelvis') || lower === 'root') {
    return new THREE.Euler(
      Math.sin(phase) * 0.04,
      Math.sin(phase) * 0.08,
      Math.cos(phase) * 0.03
    );
  }
  if (lower.includes('spine') || lower.includes('chest') || lower.includes('torso')) {
    return new THREE.Euler(
      Math.sin(phase * 2) * 0.05 + 0.04,
      Math.sin(phase) * 0.09,
      Math.cos(phase) * 0.04
    );
  }
  if (lower.includes('neck') || lower.includes('head')) {
    return new THREE.Euler(
      Math.sin(phase * 2 + 0.5) * 0.06,
      Math.sin(phase + 0.4) * 0.12,
      0
    );
  }
  if (lower.includes('shoulder') || lower.includes('clavicle')) {
    return new THREE.Euler(0, 0, sideSign * Math.sin(phase) * 0.08);
  }
  if (
    lower.includes('upperarm') ||
    lower.includes('upper_arm') ||
    (lower.includes('arm') && !lower.includes('fore'))
  ) {
    return new THREE.Euler(
      Math.sin(phase + (isLeft ? 0 : Math.PI)) * 0.35,
      Math.cos(phase) * 0.1,
      sideSign * 0.14
    );
  }
  if (lower.includes('forearm') || lower.includes('lowerarm') || lower.includes('elbow')) {
    return new THREE.Euler(
      -0.25 + Math.sin(phase + (isLeft ? 0.3 : Math.PI + 0.3)) * 0.25,
      0,
      0
    );
  }
  if (lower.includes('hand') || lower.includes('wrist')) {
    return new THREE.Euler(
      Math.sin(phase * 2) * 0.15,
      Math.cos(phase * 2) * 0.12,
      0
    );
  }
  if (lower.includes('upleg') || lower.includes('thigh') || lower.includes('hip_')) {
    return new THREE.Euler(
      Math.sin(phase + (isLeft ? Math.PI : 0)) * 0.28,
      0,
      sideSign * 0.04
    );
  }
  if (lower.includes('leg') || lower.includes('shin') || lower.includes('calf') || lower.includes('knee')) {
    return new THREE.Euler(
      Math.max(0, Math.sin(phase + (isLeft ? Math.PI : 0) + 0.6)) * 0.42,
      0,
      0
    );
  }
  if (lower.includes('foot') || lower.includes('ankle')) {
    return new THREE.Euler(Math.sin(phase + (isLeft ? Math.PI : 0)) * 0.15, 0, 0);
  }

  // Fallback for arbitrary non-humanoid bones (tails, wings, mechanical joints, etc.)
  const offset = boneIndex * 0.35;
  return new THREE.Euler(
    Math.sin(phase + offset) * 0.09,
    Math.cos(phase + offset) * 0.07,
    Math.sin(phase * 0.5 + offset) * 0.05
  );
}

export async function generateMotion(
  prompt: string,
  boneNames: string[],
  restPose: Record<string, Quat> = {}
): Promise<GenerateResponse> {
  if (!USE_MOCK_API) {
    const res = await fetch(`${API_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, bone_names: boneNames }),
    });
    if (!res.ok) {
      throw new Error(`Generate API error: ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as GenerateResponse;
  }

  await sleep(600);

  const totalFrames = 90;
  const fps = 30;
  const sessionId = `sess_${Math.random().toString(36).slice(2, 10)}`;
  const promptEnergy = Math.min(1.4, Math.max(0.7, prompt.trim().length / 40));

  const baseQuat = new THREE.Quaternion();
  const deltaQuat = new THREE.Quaternion();
  const finalQuat = new THREE.Quaternion();

  const frames: MotionFrame[] = [];

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    const t = (frameIdx / totalFrames) * Math.PI * 2;
    const jointRotations: Record<string, Quat> = {};

    boneNames.forEach((boneName, idx) => {
      const rest = restPose[boneName];
      if (rest) {
        baseQuat.set(rest[0], rest[1], rest[2], rest[3]);
      } else {
        baseQuat.identity();
      }

      const euler = computeSemanticDeltaEuler(boneName, idx, t);
      euler.x *= promptEnergy;
      euler.y *= promptEnergy;
      euler.z *= promptEnergy;

      deltaQuat.setFromEuler(euler);
      finalQuat.copy(baseQuat).multiply(deltaQuat).normalize();
      jointRotations[boneName] = toQuatTuple(finalQuat);
    });

    frames.push({
      root_translation: [
        Math.sin(t) * 0.03,
        Math.abs(Math.sin(t * 2)) * 0.045,
        Math.sin(t) * 0.08,
      ],
      joint_rotations: jointRotations,
    });
  }

  const rawMotion: MotionTensor = {
    fps,
    total_frames: totalFrames,
    frames,
  };

  mockSessionStore.set(sessionId, rawMotion);

  return {
    session_id: sessionId,
    raw_motion: rawMotion,
  };
}

function findAffectedLimbBones(jointName: string, allBoneNames: string[]): string[] {
  const lower = jointName.toLowerCase();
  const isLeft = lower.includes('left') || lower.includes('_l') || lower.includes('.l');
  const isRight = lower.includes('right') || lower.includes('_r') || lower.includes('.r');

  return allBoneNames.filter((name) => {
    if (name === jointName) return true;
    const n = name.toLowerCase();
    const matchesSide =
      (isLeft && (n.includes('left') || n.includes('_l') || n.includes('.l'))) ||
      (isRight && (n.includes('right') || n.includes('_r') || n.includes('.r')));
    if (!matchesSide) return false;
    return n.includes('arm') || n.includes('shoulder') || n.includes('hand') || n.includes('leg');
  });
}

function computeTrajectoryInfluence(
  frameIdx: number,
  anchor: TrajectoryAnchor
): number {
  const sigma = 14;
  const dist = frameIdx - anchor.frame_index;
  return Math.exp(-(dist * dist) / (2 * sigma * sigma));
}

export async function auditMotion(request: AuditRequest): Promise<AuditResponse> {
  if (!USE_MOCK_API) {
    const res = await fetch(`${API_BASE_URL}/api/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      throw new Error(`Audit API error: ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as AuditResponse;
  }

  const start = performance.now();
  await sleep(42);
  const simulatedLatency = Math.max(42, Math.round(performance.now() - start));

  const baseMotion = mockSessionStore.get(request.session_id);
  if (!baseMotion) {
    return {
      session_id: request.session_id,
      audited_motion: { fps: 30, total_frames: 0, frames: [] },
      audit_latency_ms: 42,
    };
  }

  const allBoneNames =
    baseMotion.frames[0] ? Object.keys(baseMotion.frames[0].joint_rotations) : [];

  const q = new THREE.Quaternion();
  const ikOffset = new THREE.Quaternion();
  const euler = new THREE.Euler();

  const auditedFrames: MotionFrame[] = baseMotion.frames.map((frame, frameIdx) => {
    const t = (frameIdx / baseMotion.total_frames) * Math.PI * 2;
    const nextJoints: Record<string, Quat> = {};

    for (const [boneName, rawQuat] of Object.entries(frame.joint_rotations)) {
      q.set(rawQuat[0], rawQuat[1], rawQuat[2], rawQuat[3]);

      // Apply baseline IK posture stabilization so Raw vs. Audited toggle is visibly distinct
      const lower = boneName.toLowerCase();
      let pitchBias = 0;
      let yawBias = 0;
      let rollBias = 0;

      if (lower.includes('spine') || lower.includes('chest')) {
        pitchBias += 0.14;
        yawBias += Math.sin(t) * 0.08;
      } else if (lower.includes('arm') || lower.includes('forearm') || lower.includes('hand')) {
        pitchBias -= 0.22;
        rollBias += lower.includes('left') ? -0.14 : 0.14;
      }

      // Apply trajectory-anchored IK pulls around each anchored frame_index
      for (const anchor of request.trajectories) {
        const affected = findAffectedLimbBones(anchor.joint_name, allBoneNames);
        if (affected.includes(boneName)) {
          const weight = computeTrajectoryInfluence(frameIdx, anchor);
          const targetBiasX = Math.max(-0.85, Math.min(0.85, (anchor.target_xyz[1] - 0.8) * 0.65));
          const targetBiasY = Math.max(-0.85, Math.min(0.85, anchor.target_xyz[0] * 0.55));
          const targetBiasZ = Math.max(-0.6, Math.min(0.6, (anchor.target_xyz[2] - 0.2) * 0.45));
          const boneScale = boneName === anchor.joint_name ? 1.0 : 0.6;
          pitchBias += targetBiasX * weight * boneScale;
          yawBias += targetBiasY * weight * boneScale;
          rollBias += targetBiasZ * weight * boneScale;
        }
      }

      // Subtle object-aware clearance bias if scene objects exist
      if (request.objects.length > 0 && (lower.includes('hand') || lower.includes('wrist'))) {
        const firstObj = request.objects[0];
        pitchBias += (firstObj.position[1] - 0.5) * 0.12;
      }

      if (pitchBias !== 0 || yawBias !== 0 || rollBias !== 0) {
        euler.set(pitchBias, yawBias, rollBias);
        ikOffset.setFromEuler(euler);
        q.multiply(ikOffset).normalize();
      }

      nextJoints[boneName] = toQuatTuple(q);
    }

    // Ground-locked root translation stabilization
    const [rx, ry, rz] = frame.root_translation;
    return {
      root_translation: [rx * 0.75, Math.max(0, ry * 0.65), rz * 1.15],
      joint_rotations: nextJoints,
    };
  });

  return {
    session_id: request.session_id,
    audited_motion: {
      fps: baseMotion.fps,
      total_frames: baseMotion.total_frames,
      frames: auditedFrames,
    },
    audit_latency_ms: simulatedLatency > 80 ? 42 : simulatedLatency,
  };
}

export async function exportGlb(
  request: ExportRequest,
  options?: {
    sceneRoot?: THREE.Object3D | null;
    motion?: MotionTensor | null;
  }
): Promise<Blob> {
  if (!USE_MOCK_API) {
    const res = await fetch(`${API_BASE_URL}/api/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      throw new Error(`Export API error: ${res.status} ${res.statusText}`);
    }
    return await res.blob();
  }

  const sceneRoot = options?.sceneRoot;
  const motion = options?.motion ?? mockSessionStore.get(request.session_id) ?? null;

  if (!sceneRoot) {
    throw new Error('Upload a .glb rig first to export');
  }

  const animations: THREE.AnimationClip[] = [];
  if (motion && motion.frames.length > 0) {
    const fps = motion.fps || 30;
    const times = motion.frames.map((_, i) => i / fps);
    const tracks: THREE.KeyframeTrack[] = [];

    const firstJoints = motion.frames[0].joint_rotations;
    for (const boneName of Object.keys(firstJoints)) {
      const values: number[] = [];
      for (const frame of motion.frames) {
        const q = frame.joint_rotations[boneName] ?? [0, 0, 0, 1];
        values.push(q[0], q[1], q[2], q[3]);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values));
    }

    animations.push(
      new THREE.AnimationClip('UniMation_Take', (motion.total_frames - 1) / fps, tracks)
    );
  }

  const exporter = new GLTFExporter();
  return new Promise<Blob>((resolve, reject) => {
    exporter.parse(
      sceneRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          const json = JSON.stringify(result);
          resolve(new Blob([json], { type: 'application/json' }));
        }
      },
      (error) => {
        reject(error instanceof Error ? error : new Error('GLTFExporter failed'));
      },
      {
        binary: true,
        animations,
      }
    );
  });
}
