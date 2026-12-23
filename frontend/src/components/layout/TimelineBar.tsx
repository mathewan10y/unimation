import { Pause, Play, SkipBack } from 'lucide-react';
import { USE_MOCK_API } from '../../services/api';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

export function TimelineBar() {
  const currentFrame = useWorkspaceStore((s) => s.currentFrame);
  const isPlaying = useWorkspaceStore((s) => s.isPlaying);
  const fps = useWorkspaceStore((s) => s.fps);
  const maxTimelineFrame = useWorkspaceStore((s) => s.maxTimelineFrame);
  const rawMotion = useWorkspaceStore((s) => s.rawMotion);
  const auditedMotion = useWorkspaceStore((s) => s.auditedMotion);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const trajectories = useWorkspaceStore((s) => s.trajectories);
  const childOfBindings = useWorkspaceStore((s) => s.childOfBindings);
  const objects = useWorkspaceStore((s) => s.objects);
  const statusMessage = useWorkspaceStore((s) => s.statusMessage);

  const setCurrentFrame = useWorkspaceStore((s) => s.setCurrentFrame);
  const togglePlay = useWorkspaceStore((s) => s.togglePlay);
  const setIsPlaying = useWorkspaceStore((s) => s.setIsPlaying);
  const selectTrajectory = useWorkspaceStore((s) => s.selectTrajectory);

  const activeMotion =
    viewMode === 'audited' && auditedMotion ? auditedMotion : rawMotion;
  const activeTotalFrames = activeMotion ? activeMotion.total_frames : 0;

  const sliderMax = Math.max(120, maxTimelineFrame);
  const totalFrames = sliderMax + 1;
  const toPct = (frame: number) =>
    Math.min(100, Math.max(0, (frame / (totalFrames - 1)) * 100));

  const progressPct = toPct(currentFrame);
  const activeWindowPct =
    activeTotalFrames > 0 ? toPct(Math.min(activeTotalFrames - 1, sliderMax)) : 0;

  const jumpToFrame = (frame: number) => {
    setIsPlaying(false);
    setCurrentFrame(frame);
  };

  const tickMarks = [0, 30, 60, 90, sliderMax];

  return (
    <footer className="flex h-20 shrink-0 items-center gap-4 border-t border-[#232936] bg-[#141821] px-4">
      {/* Playback Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => jumpToFrame(0)}
          title="Jump to Frame 0"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#232936] bg-[#0B0D12] text-slate-300 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors cursor-pointer"
        >
          <SkipBack className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={togglePlay}
          disabled={!activeMotion || activeTotalFrames === 0}
          title={isPlaying ? 'Pause' : 'Play (30 FPS)'}
          className="flex h-8 w-9 items-center justify-center rounded-md bg-[#00E5FF] text-[#0B0D12] shadow-[0_0_12px_rgba(0,229,255,0.3)] hover:bg-[#33ECFF] disabled:cursor-not-allowed disabled:bg-[#232936] disabled:text-slate-500 disabled:shadow-none transition-colors cursor-pointer"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>
      </div>

      {/* Current Frame Readout */}
      <div className="flex shrink-0 items-baseline gap-1.5 rounded-md border border-[#232936] bg-[#0B0D12] px-2.5 py-1 font-mono">
        <span className="text-[10px] uppercase text-slate-500">Frame</span>
        <span className="w-8 text-right text-xs font-bold text-[#00E5FF]">
          {String(currentFrame).padStart(3, '0')}
        </span>
        <span className="text-[10px] text-slate-600">/ {sliderMax}</span>
        <span className="ml-1 border-l border-[#232936] pl-1.5 text-[10px] text-slate-400">
          {fps} FPS
        </span>
      </div>

      {/* Scrubber Column (Track + Markers + Exact-Aligned Ticks) */}
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <div className="relative flex h-7 w-full items-center">
          {/* Absolute Track (100% aligned with range input) */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full border border-[#232936] bg-[#0B0D12]">
            {/* Active generated clip span */}
            {activeTotalFrames > 0 && (
              <div
                className="absolute top-0 bottom-0 left-0 rounded-full bg-slate-700/60"
                style={{ width: `${activeWindowPct}%` }}
              />
            )}

            {/* Child-Of Binding Frame Ranges */}
            {childOfBindings.map((b, idx) => {
              const left = toPct(b.start_frame);
              const right = toPct(b.end_frame);
              const width = Math.max(0.8, right - left);
              return (
                <div
                  key={`range-${b.object_id}-${idx}`}
                  className="absolute top-0 bottom-0 rounded-full bg-[#F59E0B]/45"
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              );
            })}

            {/* Current playhead fill */}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-full bg-[#00E5FF]/85"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Interactive Range Input (transparent overlay for pixel-exact thumb alignment) */}
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={1}
            value={currentFrame}
            onChange={(e) => {
              setIsPlaying(false);
              setCurrentFrame(Number(e.target.value));
            }}
            aria-label="Timeline Frame Scrubber"
            className="relative z-20 m-0 h-6 w-full cursor-pointer opacity-0"
          />

          {/* Pixel-exact Cyan Scrubber Thumb */}
          <div
            className="pointer-events-none absolute top-1/2 z-25 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0B0D12] bg-[#00E5FF] shadow-[0_0_10px_rgba(0,229,255,0.8)]"
            style={{ left: `${progressPct}%` }}
          />

          {/* Clickable Diamond Markers for Trajectory Anchors */}
          {trajectories.map((traj) => {
            const leftPct = toPct(traj.frame_index);
            return (
              <button
                key={traj.id}
                type="button"
                onClick={() => selectTrajectory(traj.id)}
                title={`Trajectory: ${traj.joint_name} @ Frame ${traj.frame_index}`}
                style={{ left: `${leftPct}%` }}
                className="group absolute -top-0.5 z-30 -translate-x-1/2 cursor-pointer p-0.5"
              >
                <span className="block h-2.5 w-2.5 rotate-45 rounded-[1px] border border-[#0B0D12] bg-[#00E5FF] shadow-[0_0_8px_#00E5FF] transition-transform group-hover:scale-125" />
              </button>
            );
          })}

          {/* Clickable Amber Diamond Markers for Child-Of Binding Start/End */}
          {childOfBindings.map((b, idx) => {
            const objName = objects.find((o) => o.id === b.object_id)?.name ?? b.object_id;
            return (
              <div key={`markers-${b.object_id}-${idx}`}>
                <button
                  type="button"
                  onClick={() => jumpToFrame(b.start_frame)}
                  title={`Bind Start: ${objName} -> ${b.parent_joint} @ Frame ${b.start_frame}`}
                  style={{ left: `${toPct(b.start_frame)}%` }}
                  className="group absolute -bottom-0.5 z-30 -translate-x-1/2 cursor-pointer p-0.5"
                >
                  <span className="block h-2.5 w-2.5 rotate-45 rounded-[1px] border border-[#0B0D12] bg-[#F59E0B] shadow-[0_0_8px_#F59E0B] transition-transform group-hover:scale-125" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToFrame(b.end_frame)}
                  title={`Bind Release: ${objName} -> ${b.parent_joint} @ Frame ${b.end_frame}`}
                  style={{ left: `${toPct(b.end_frame)}%` }}
                  className="group absolute -bottom-0.5 z-30 -translate-x-1/2 cursor-pointer p-0.5"
                >
                  <span className="block h-2.5 w-2.5 rotate-45 rounded-[1px] border border-[#0B0D12] bg-[#F59E0B]/80 shadow-[0_0_6px_#F59E0B] transition-transform group-hover:scale-125" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Exact Percentage-Aligned Tick Labels */}
        <div className="relative h-3.5 w-full font-mono text-[9px] text-slate-500 select-none">
          {tickMarks.map((tick) => {
            const pct = toPct(tick);
            const translateClass =
              pct <= 1 ? 'translate-x-0' : pct >= 99 ? '-translate-x-full' : '-translate-x-1/2';
            return (
              <span
                key={tick}
                style={{ left: `${pct}%` }}
                className={`absolute top-0 ${translateClass}`}
              >
                {tick}
              </span>
            );
          })}
        </div>
      </div>

      {/* Status / Mode Badge */}
      <div className="hidden lg:flex shrink-0 items-center gap-2 text-xs">
        {statusMessage && (
          <span className="max-w-[260px] truncate text-[11px] text-slate-400">
            {statusMessage}
          </span>
        )}
        <span className="rounded border border-[#232936] bg-[#0B0D12] px-2 py-0.5 font-mono text-[10px] text-slate-400">
          {USE_MOCK_API ? 'MOCK API' : 'LIVE API'}
        </span>
      </div>
    </footer>
  );
}
