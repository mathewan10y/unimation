import { useState } from 'react';
import {
  Activity,
  Download,
  Link2,
  Loader2,
  Maximize2,
  Move,
  Spline,
  Trash2,
  Unlink,
} from 'lucide-react';
import { auditMotion, exportGlb } from '../../services/api';
import { rigRegistry } from '../../services/rigRegistry';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { Vec3 } from '../../types/unimation';

export function RightPanel() {
  const sessionId = useWorkspaceStore((s) => s.sessionId);
  const rigFileName = useWorkspaceStore((s) => s.rigFileName);
  const boneNames = useWorkspaceStore((s) => s.boneNames);
  const rawMotion = useWorkspaceStore((s) => s.rawMotion);
  const auditedMotion = useWorkspaceStore((s) => s.auditedMotion);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const auditLatencyMs = useWorkspaceStore((s) => s.auditLatencyMs);
  const isAuditing = useWorkspaceStore((s) => s.isAuditing);
  const isExporting = useWorkspaceStore((s) => s.isExporting);

  const objects = useWorkspaceStore((s) => s.objects);
  const selectedObjectId = useWorkspaceStore((s) => s.selectedObjectId);
  const transformMode = useWorkspaceStore((s) => s.transformMode);
  const trajectories = useWorkspaceStore((s) => s.trajectories);
  const activeTrajectoryId = useWorkspaceStore((s) => s.activeTrajectoryId);
  const childOfBindings = useWorkspaceStore((s) => s.childOfBindings);
  const selectedBoneName = useWorkspaceStore((s) => s.selectedBoneName);

  const setViewMode = useWorkspaceStore((s) => s.setViewMode);
  const setIsAuditing = useWorkspaceStore((s) => s.setIsAuditing);
  const setAuditedMotion = useWorkspaceStore((s) => s.setAuditedMotion);
  const setIsExporting = useWorkspaceStore((s) => s.setIsExporting);
  const setStatusMessage = useWorkspaceStore((s) => s.setStatusMessage);
  const selectObject = useWorkspaceStore((s) => s.selectObject);
  const updateObject = useWorkspaceStore((s) => s.updateObject);
  const removeObject = useWorkspaceStore((s) => s.removeObject);
  const setTransformMode = useWorkspaceStore((s) => s.setTransformMode);
  const selectTrajectory = useWorkspaceStore((s) => s.selectTrajectory);
  const removeTrajectory = useWorkspaceStore((s) => s.removeTrajectory);
  const addChildOfBinding = useWorkspaceStore((s) => s.addChildOfBinding);
  const removeChildOfBinding = useWorkspaceStore((s) => s.removeChildOfBinding);

  const [bindObjectId, setBindObjectId] = useState<string>('');
  const [bindJoint, setBindJoint] = useState<string>('');
  const [bindStartFrame, setBindStartFrame] = useState<number>(30);
  const [bindEndFrame, setBindEndFrame] = useState<number>(75);

  const effectiveBindObjectId =
    objects.some((o) => o.id === bindObjectId)
      ? bindObjectId
      : selectedObjectId && objects.some((o) => o.id === selectedObjectId)
        ? selectedObjectId
        : objects[0]?.id ?? '';

  const effectiveBindJoint =
    boneNames.includes(bindJoint)
      ? bindJoint
      : selectedBoneName && boneNames.includes(selectedBoneName)
        ? selectedBoneName
        : boneNames[0] ?? '';

  const selectedObject = objects.find((o) => o.id === selectedObjectId) ?? null;

  const handleAudit = async () => {
    if (!sessionId || !rawMotion) {
      setStatusMessage('Generate motion first before running IK audit');
      return;
    }

    setIsAuditing(true);
    try {
      const res = await auditMotion({
        session_id: sessionId,
        objects,
        trajectories,
      });
      setAuditedMotion(res.audited_motion, res.audit_latency_ms);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'IK Audit failed');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleBindChildOf = () => {
    if (!effectiveBindObjectId || !effectiveBindJoint) {
      setStatusMessage('Select both an object and a parent joint to bind');
      return;
    }
    const start = Math.max(0, Math.min(bindStartFrame, bindEndFrame));
    const end = Math.max(start, bindEndFrame);
    addChildOfBinding({
      object_id: effectiveBindObjectId,
      parent_joint: effectiveBindJoint,
      start_frame: start,
      end_frame: end,
    });
  };

  const handleExport = async () => {
    if (!rigRegistry.sceneRoot) {
      setStatusMessage('Load a .glb rig or demo rig first to export');
      return;
    }
    setIsExporting(true);
    try {
      const activeMotion =
        viewMode === 'audited' && auditedMotion ? auditedMotion : rawMotion;
      const blob = await exportGlb(
        {
          session_id: sessionId ?? 'local_session',
          child_of_bindings: childOfBindings,
        },
        {
          sceneRoot: rigRegistry.sceneRoot,
          motion: activeMotion,
        }
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName = rigFileName ? rigFileName.replace(/\.(glb|gltf)$/i, '') : 'rig';
      a.href = url;
      a.download = `${baseName}_unimation_${viewMode}.glb`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMessage(`Exported ${a.download}`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const updateVectorField = (
    field: 'position' | 'dimensions',
    axis: 0 | 1 | 2,
    rawVal: string
  ) => {
    if (!selectedObject) return;
    const parsed = parseFloat(rawVal);
    if (Number.isNaN(parsed)) return;
    const next: Vec3 = [...selectedObject[field]];
    next[axis] = field === 'dimensions' ? Math.max(0.03, parsed) : parsed;
    updateObject(selectedObject.id, { [field]: next });
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[#232936] bg-[#141821] text-slate-200">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* 1. Raw vs. Audited & Re-Audit (IK) */}
        <div className="border-b border-[#232936] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              IK Audit & View
            </span>
            {auditLatencyMs !== null && (
              <span className="rounded border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#F59E0B]">
                IK {auditLatencyMs}ms
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#232936] bg-[#0B0D12] p-1">
            <button
              type="button"
              onClick={() => setViewMode('raw')}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'raw'
                  ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Raw
            </button>
            <button
              type="button"
              disabled={!auditedMotion}
              onClick={() => setViewMode('audited')}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                viewMode === 'audited'
                  ? 'border border-[#F59E0B]/50 bg-[#F59E0B]/20 text-[#F59E0B]'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Audited
            </button>
          </div>

          <button
            type="button"
            onClick={handleAudit}
            disabled={isAuditing || !rawMotion}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-3 py-2 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/25 disabled:cursor-not-allowed disabled:border-[#232936] disabled:bg-[#0B0D12] disabled:text-slate-600 cursor-pointer"
          >
            {isAuditing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Auditing Constraints...
              </>
            ) : (
              <>
                <Activity className="h-3.5 w-3.5" />
                Re-Audit (IK)
              </>
            )}
          </button>
        </div>

        {/* 2. Scene Objects & Inspector */}
        <div className="border-b border-[#232936] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Scene Objects ({objects.length})
            </span>
            {selectedObject && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTransformMode('translate')}
                  title="Translate Gizmo"
                  className={`rounded p-1 transition-colors cursor-pointer ${
                    transformMode === 'translate'
                      ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTransformMode('scale')}
                  title="Scale Gizmo"
                  className={`rounded p-1 transition-colors cursor-pointer ${
                    transformMode === 'scale'
                      ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {objects.length === 0 ? (
            <p className="text-xs text-slate-500">
              Spawn a Cup, Box, or Sphere from the Left Panel to place IK targets.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {objects.map((obj) => {
                  const isBound = childOfBindings.some((b) => b.object_id === obj.id);
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() => selectObject(obj.id)}
                      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        obj.id === selectedObjectId
                          ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                          : 'border-[#232936] bg-[#0B0D12] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span>{obj.name}</span>
                      {isBound && (
                        <span className="rounded bg-[#F59E0B]/20 px-1 py-0.2 font-mono text-[9px] font-bold text-[#F59E0B] border border-[#F59E0B]/40">
                          BOUND
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedObject && (
                <div className="space-y-2.5 rounded-lg border border-[#232936] bg-[#0B0D12]/80 p-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-[#00E5FF]">
                        {selectedObject.name}
                      </span>
                      {childOfBindings.some((b) => b.object_id === selectedObject.id) && (
                        <span className="rounded border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#F59E0B]">
                          BOUND
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeObject(selectedObject.id)}
                      title="Delete Object"
                      className="text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Position (X / Y / Z)
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['X', 'Y', 'Z'] as const).map((label, idx) => (
                        <label key={label} className="block">
                          <span className="text-[10px] font-mono text-slate-500">{label}</span>
                          <input
                            type="number"
                            step="0.05"
                            value={selectedObject.position[idx as 0 | 1 | 2]}
                            onChange={(e) =>
                              updateVectorField('position', idx as 0 | 1 | 2, e.target.value)
                            }
                            className="w-full rounded border border-[#232936] bg-[#141821] px-1.5 py-1 font-mono text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Dimensions (W / H / D)
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['W', 'H', 'D'] as const).map((label, idx) => (
                        <label key={label} className="block">
                          <span className="text-[10px] font-mono text-slate-500">{label}</span>
                          <input
                            type="number"
                            step="0.02"
                            min="0.03"
                            value={selectedObject.dimensions[idx as 0 | 1 | 2]}
                            onChange={(e) =>
                              updateVectorField('dimensions', idx as 0 | 1 | 2, e.target.value)
                            }
                            className="w-full rounded border border-[#232936] bg-[#141821] px-1.5 py-1 font-mono text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Trajectory Anchors */}
        <div className="border-b border-[#232936] p-3.5">
          <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Trajectory Anchors ({trajectories.length})
          </span>

          {trajectories.length === 0 ? (
            <p className="text-xs text-slate-500">
              Select a bone, scrub to a frame, and toggle Draw Trajectory to anchor 3D splines.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {trajectories.map((traj) => {
                const active = traj.id === activeTrajectoryId;
                return (
                  <li
                    key={traj.id}
                    className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs ${
                      active
                        ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                        : 'border-[#232936] bg-[#0B0D12]/70 text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectTrajectory(traj.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <Spline className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
                      <div className="min-w-0">
                        <div className="truncate font-mono text-[11px] font-medium">
                          {traj.joint_name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Frame {traj.frame_index} • {traj.spline_points.length} pts • [
                          {traj.target_xyz.map((n) => n.toFixed(2)).join(', ')}]
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTrajectory(traj.id)}
                      title="Delete Trajectory"
                      className="ml-2 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 4. Bind Child-Of Controls */}
        <div className="p-3.5">
          <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Bind Child-Of
          </span>

          <div className="space-y-2 rounded-lg border border-[#232936] bg-[#0B0D12]/60 p-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-0.5 block text-[10px] text-slate-400">Object</span>
                <select
                  value={effectiveBindObjectId}
                  onChange={(e) => setBindObjectId(e.target.value)}
                  className="w-full rounded border border-[#232936] bg-[#141821] px-2 py-1 text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                >
                  {objects.length === 0 && <option value="">No objects</option>}
                  {objects.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-0.5 block text-[10px] text-slate-400">Parent Joint</span>
                <select
                  value={effectiveBindJoint}
                  onChange={(e) => setBindJoint(e.target.value)}
                  className="w-full rounded border border-[#232936] bg-[#141821] px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                >
                  {boneNames.length === 0 && <option value="">No rig</option>}
                  {boneNames.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-0.5 block text-[10px] text-slate-400">Start Frame</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={bindStartFrame}
                  onChange={(e) => setBindStartFrame(Number(e.target.value))}
                  className="w-full rounded border border-[#232936] bg-[#141821] px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-0.5 block text-[10px] text-slate-400">End Frame</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={bindEndFrame}
                  onChange={(e) => setBindEndFrame(Number(e.target.value))}
                  className="w-full rounded border border-[#232936] bg-[#141821] px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleBindChildOf}
              disabled={!effectiveBindObjectId || !effectiveBindJoint}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#232936] bg-[#141821] py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:cursor-not-allowed disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" />
              Bind Child-Of
            </button>
          </div>

          {childOfBindings.length > 0 && (
            <ul className="mt-2 space-y-1">
              {childOfBindings.map((b, i) => {
                const objName = objects.find((o) => o.id === b.object_id)?.name ?? b.object_id;
                return (
                  <li
                    key={`${b.object_id}-${b.parent_joint}-${i}`}
                    className="flex items-center justify-between rounded border border-[#F59E0B]/30 bg-[#0B0D12] px-2 py-1 text-[11px]"
                  >
                    <span className="truncate font-mono text-slate-300">
                      {objName} → {b.parent_joint} [{b.start_frame}–{b.end_frame}]
                    </span>
                    <button
                      type="button"
                      onClick={() => removeChildOfBinding(i)}
                      title="Delete Binding"
                      className="ml-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Unlink className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Footer Export .GLB Button */}
      <div className="border-t border-[#232936] p-3.5">
        <button
          type="button"
          onClick={handleExport}
          disabled={isExporting || boneNames.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3 py-2 text-xs font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/25 disabled:cursor-not-allowed disabled:border-[#232936] disabled:bg-[#0B0D12] disabled:text-slate-600 cursor-pointer"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Exporting .GLB...
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5" />
              Export .GLB
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
