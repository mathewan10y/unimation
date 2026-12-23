import * as THREE from 'three';

export type DemoRigPreset = 'humanoid' | 'quadruped';

interface SkinnedSegment {
  geometry: THREE.BufferGeometry;
  boneIndex: number;
  localOffset?: [number, number, number];
  localEuler?: [number, number, number];
  color: string;
}

function buildSkinnedMeshFromSegments(
  name: string,
  bones: THREE.Bone[],
  rootBone: THREE.Bone,
  segments: SkinnedSegment[]
): THREE.Group {
  const rootGroup = new THREE.Group();
  rootGroup.name = name;

  // Temporarily parent rootBone to compute accurate bind-pose world matrices
  rootGroup.add(rootBone);
  rootGroup.updateMatrixWorld(true);

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  const partMatrix = new THREE.Matrix4();
  const offsetMat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scaleOne = new THREE.Vector3(1, 1, 1);
  const posVec = new THREE.Vector3();
  const col = new THREE.Color();

  for (const seg of segments) {
    const geom = seg.geometry.index ? seg.geometry.toNonIndexed() : seg.geometry.clone();
    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }

    const bone = bones[seg.boneIndex];
    const [ox, oy, oz] = seg.localOffset ?? [0, 0, 0];
    const [rx, ry, rz] = seg.localEuler ?? [0, 0, 0];
    posVec.set(ox, oy, oz);
    euler.set(rx, ry, rz);
    quat.setFromEuler(euler);
    offsetMat.compose(posVec, quat, scaleOne);

    partMatrix.multiplyMatrices(bone.matrixWorld, offsetMat);
    geom.applyMatrix4(partMatrix);

    const posAttr = geom.getAttribute('position');
    const normAttr = geom.getAttribute('normal');
    col.set(seg.color);

    for (let i = 0; i < posAttr.count; i++) {
      positions.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
      normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      colors.push(col.r, col.g, col.b);
      skinIndices.push(seg.boneIndex, 0, 0, 0);
      skinWeights.push(1, 0, 0, 0);
    }

    geom.dispose();
    seg.geometry.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.32,
  });

  const skinnedMesh = new THREE.SkinnedMesh(merged, material);
  skinnedMesh.name = `${name}_Mesh`;
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  // Move rootBone inside skinnedMesh so bindMatrix is identity
  rootGroup.remove(rootBone);
  skinnedMesh.add(rootBone);

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.bind(skeleton);

  rootGroup.add(skinnedMesh);
  return rootGroup;
}

function createBone(
  name: string,
  pos: [number, number, number],
  parent?: THREE.Bone
): THREE.Bone {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(pos[0], pos[1], pos[2]);
  if (parent) parent.add(b);
  return b;
}

/**
 * 15-bone articulated Humanoid Rig (Y-up, standing at y=0, facing +Z)
 */
export function createHumanoidDemoRig(): THREE.Group {
  const Hips = createBone('Hips', [0, 0.94, 0]);
  const Spine = createBone('Spine', [0, 0.14, 0], Hips);
  const Chest = createBone('Chest', [0, 0.22, 0], Spine);
  const Neck = createBone('Neck', [0, 0.2, 0], Chest);
  const Head = createBone('Head', [0, 0.12, 0], Neck);

  const LeftUpperArm = createBone('LeftUpperArm', [0.21, 0.14, 0], Chest);
  const LeftForearm = createBone('LeftForearm', [0.27, 0, 0], LeftUpperArm);
  const LeftHand = createBone('LeftHand', [0.25, 0, 0], LeftForearm);

  const RightUpperArm = createBone('RightUpperArm', [-0.21, 0.14, 0], Chest);
  const RightForearm = createBone('RightForearm', [-0.27, 0, 0], RightUpperArm);
  const RightHand = createBone('RightHand', [-0.25, 0, 0], RightForearm);

  const LeftThigh = createBone('LeftThigh', [0.1, -0.06, 0], Hips);
  const LeftShin = createBone('LeftShin', [0, -0.44, 0], LeftThigh);

  const RightThigh = createBone('RightThigh', [-0.1, -0.06, 0], Hips);
  const RightShin = createBone('RightShin', [0, -0.44, 0], RightThigh);

  const bones: THREE.Bone[] = [
    Hips,
    Spine,
    Chest,
    Neck,
    Head,
    LeftUpperArm,
    LeftForearm,
    LeftHand,
    RightUpperArm,
    RightForearm,
    RightHand,
    LeftThigh,
    LeftShin,
    RightThigh,
    RightShin,
  ];

  const segments: SkinnedSegment[] = [
    // Hips & Spine & Chest
    { geometry: new THREE.BoxGeometry(0.28, 0.14, 0.18), boneIndex: 0, localOffset: [0, 0, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.24, 0.2, 0.16), boneIndex: 1, localOffset: [0, 0.08, 0], color: '#475569' },
    { geometry: new THREE.BoxGeometry(0.34, 0.24, 0.2), boneIndex: 2, localOffset: [0, 0.09, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.1, 0.06, 0.04), boneIndex: 2, localOffset: [0, 0.11, 0.1], color: '#00E5FF' },
    // Neck & Head + visor
    { geometry: new THREE.CylinderGeometry(0.055, 0.065, 0.12, 12), boneIndex: 3, localOffset: [0, 0.06, 0], color: '#1E293B' },
    { geometry: new THREE.BoxGeometry(0.19, 0.22, 0.21), boneIndex: 4, localOffset: [0, 0.1, 0], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.15, 0.05, 0.04), boneIndex: 4, localOffset: [0, 0.12, 0.1], color: '#00E5FF' },
    // Left Arm (along +X)
    { geometry: new THREE.CapsuleGeometry(0.048, 0.18, 6, 12), boneIndex: 5, localOffset: [0.135, 0, 0], localEuler: [0, 0, Math.PI / 2], color: '#475569' },
    { geometry: new THREE.CapsuleGeometry(0.04, 0.17, 6, 12), boneIndex: 6, localOffset: [0.125, 0, 0], localEuler: [0, 0, Math.PI / 2], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.11, 0.055, 0.07), boneIndex: 7, localOffset: [0.055, 0, 0], color: '#00E5FF' },
    // Right Arm (along -X)
    { geometry: new THREE.CapsuleGeometry(0.048, 0.18, 6, 12), boneIndex: 8, localOffset: [-0.135, 0, 0], localEuler: [0, 0, Math.PI / 2], color: '#475569' },
    { geometry: new THREE.CapsuleGeometry(0.04, 0.17, 6, 12), boneIndex: 9, localOffset: [-0.125, 0, 0], localEuler: [0, 0, Math.PI / 2], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.11, 0.055, 0.07), boneIndex: 10, localOffset: [-0.055, 0, 0], color: '#00E5FF' },
    // Left Leg
    { geometry: new THREE.CapsuleGeometry(0.062, 0.3, 6, 12), boneIndex: 11, localOffset: [0, -0.22, 0], color: '#334155' },
    { geometry: new THREE.CapsuleGeometry(0.05, 0.32, 6, 12), boneIndex: 12, localOffset: [0, -0.21, 0], color: '#475569' },
    { geometry: new THREE.BoxGeometry(0.1, 0.07, 0.19), boneIndex: 12, localOffset: [0, -0.405, 0.04], color: '#1E293B' },
    // Right Leg
    { geometry: new THREE.CapsuleGeometry(0.062, 0.3, 6, 12), boneIndex: 13, localOffset: [0, -0.22, 0], color: '#334155' },
    { geometry: new THREE.CapsuleGeometry(0.05, 0.32, 6, 12), boneIndex: 14, localOffset: [0, -0.21, 0], color: '#475569' },
    { geometry: new THREE.BoxGeometry(0.1, 0.07, 0.19), boneIndex: 14, localOffset: [0, -0.405, 0.04], color: '#1E293B' },
  ];

  return buildSkinnedMeshFromSegments('Demo_Humanoid_15B', bones, Hips, segments);
}

/**
 * 14-bone Arbitrary Quadruped / Mech Rig (Y-up, standing at y=0, facing +Z)
 */
export function createQuadrupedDemoRig(): THREE.Group {
  const Main_Chassis = createBone('Main_Chassis', [0, 0.68, 0]);
  const Spine_Front = createBone('Spine_Front', [0, 0.04, 0.32], Main_Chassis);
  const Head_Sensor = createBone('Head_Sensor', [0, 0.1, 0.28], Spine_Front);

  const Tail_Base = createBone('Tail_Base', [0, 0.04, -0.34], Main_Chassis);
  const Tail_Tip = createBone('Tail_Tip', [0, 0.08, -0.28], Tail_Base);

  const Front_Left_Leg = createBone('Front_Left_Leg', [0.22, -0.06, 0.04], Spine_Front);
  const Front_Left_Paw = createBone('Front_Left_Paw', [0, -0.34, 0], Front_Left_Leg);

  const Front_Right_Leg = createBone('Front_Right_Leg', [-0.22, -0.06, 0.04], Spine_Front);
  const Front_Right_Paw = createBone('Front_Right_Paw', [0, -0.34, 0], Front_Right_Leg);

  const Rear_Left_Leg = createBone('Rear_Left_Leg', [0.22, -0.04, -0.26], Main_Chassis);
  const Rear_Left_Paw = createBone('Rear_Left_Paw', [0, -0.32, 0], Rear_Left_Leg);

  const Rear_Right_Leg = createBone('Rear_Right_Leg', [-0.22, -0.04, -0.26], Main_Chassis);
  const Rear_Right_Paw = createBone('Rear_Right_Paw', [0, -0.32, 0], Rear_Right_Leg);

  const Top_Turret = createBone('Top_Turret', [0, 0.16, 0], Main_Chassis);

  const bones: THREE.Bone[] = [
    Main_Chassis,
    Spine_Front,
    Head_Sensor,
    Tail_Base,
    Tail_Tip,
    Front_Left_Leg,
    Front_Left_Paw,
    Front_Right_Leg,
    Front_Right_Paw,
    Rear_Left_Leg,
    Rear_Left_Paw,
    Rear_Right_Leg,
    Rear_Right_Paw,
    Top_Turret,
  ];

  const segments: SkinnedSegment[] = [
    // Chassis & Spine
    { geometry: new THREE.BoxGeometry(0.38, 0.2, 0.56), boneIndex: 0, localOffset: [0, 0, -0.06], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.34, 0.18, 0.3), boneIndex: 1, localOffset: [0, 0, 0.02], color: '#475569' },
    // Head Sensor + Optic
    { geometry: new THREE.BoxGeometry(0.22, 0.15, 0.22), boneIndex: 2, localOffset: [0, 0.02, 0.08], color: '#64748B' },
    { geometry: new THREE.CylinderGeometry(0.045, 0.045, 0.05, 16), boneIndex: 2, localOffset: [0, 0.03, 0.19], localEuler: [Math.PI / 2, 0, 0], color: '#00E5FF' },
    // Tail
    { geometry: new THREE.CylinderGeometry(0.045, 0.06, 0.3, 10), boneIndex: 3, localOffset: [0, 0.03, -0.14], localEuler: [Math.PI / 2.2, 0, 0], color: '#475569' },
    { geometry: new THREE.CylinderGeometry(0.02, 0.04, 0.28, 10), boneIndex: 4, localOffset: [0, 0.04, -0.12], localEuler: [Math.PI / 2.4, 0, 0], color: '#F59E0B' },
    // Front Left Leg + Paw
    { geometry: new THREE.BoxGeometry(0.09, 0.34, 0.11), boneIndex: 5, localOffset: [0, -0.17, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.075, 0.28, 0.09), boneIndex: 6, localOffset: [0, -0.14, 0], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.12, 0.06, 0.16), boneIndex: 6, localOffset: [0, -0.29, 0.03], color: '#1E293B' },
    // Front Right Leg + Paw
    { geometry: new THREE.BoxGeometry(0.09, 0.34, 0.11), boneIndex: 7, localOffset: [0, -0.17, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.075, 0.28, 0.09), boneIndex: 8, localOffset: [0, -0.14, 0], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.12, 0.06, 0.16), boneIndex: 8, localOffset: [0, -0.29, 0.03], color: '#1E293B' },
    // Rear Left Leg + Paw
    { geometry: new THREE.BoxGeometry(0.1, 0.32, 0.13), boneIndex: 9, localOffset: [0, -0.16, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.075, 0.28, 0.09), boneIndex: 10, localOffset: [0, -0.14, 0], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.12, 0.06, 0.16), boneIndex: 10, localOffset: [0, -0.29, 0.03], color: '#1E293B' },
    // Rear Right Leg + Paw
    { geometry: new THREE.BoxGeometry(0.1, 0.32, 0.13), boneIndex: 11, localOffset: [0, -0.16, 0], color: '#334155' },
    { geometry: new THREE.BoxGeometry(0.075, 0.28, 0.09), boneIndex: 12, localOffset: [0, -0.14, 0], color: '#64748B' },
    { geometry: new THREE.BoxGeometry(0.12, 0.06, 0.16), boneIndex: 12, localOffset: [0, -0.29, 0.03], color: '#1E293B' },
    // Top Turret + Barrel
    { geometry: new THREE.CylinderGeometry(0.12, 0.15, 0.11, 14), boneIndex: 13, localOffset: [0, 0.05, 0], color: '#475569' },
    { geometry: new THREE.CylinderGeometry(0.025, 0.025, 0.34, 10), boneIndex: 13, localOffset: [0, 0.07, 0.2], localEuler: [Math.PI / 2, 0, 0], color: '#00E5FF' },
  ];

  return buildSkinnedMeshFromSegments('Demo_Quadruped_Mech_14B', bones, Main_Chassis, segments);
}
