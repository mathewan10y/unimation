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
  const statusMessage = useWorkspaceStore((s) => s.statusMessage);

  const setCurrentFrame = useWorkspaceStore((s) => s.setCurrentFrame);
  const togglePlay = useWorkspaceStore((s) => s.togglePlay);
  const setIsPlaying = useWorkspaceStore((s) => s.setIsPlaying);
  const selectTrajectory = useWorkspaceStore((s) => s.selectTrajectory);

  const activeMotion =
    viewMode === 'audited' && auditedMotion ? auditedMotion : rawMotion;
  const activeTotalFrames = activeMotion ? activeMotion.total_frames : 0;
  const sliderMax = Math.max(120, maxTimelineFrame);
  const progressPct = (currentFrame / sliderMax) * 100;
  const activeWindowPct =
    activeTotalFrames > 0 ? (Math.min(activeTotalFrames - 1, sliderMax) / sliderMax) * 100 : 0;

  return (
    <footer className="flex h-20 shrink-0 flex-col justify-center border-t border-[#232936] bg-[#141821] px-4">
      <div className="flex items-center gap-4">
        {/* Playback Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentFrame(0);
            }}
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
        <div className="flex items-baseline gap-1.5 rounded-md border border-[#232936] bg-[#0B0D12] px-2.5 py-1 font-mono">
          <span className="text-[10px] uppercase text-slate-500">Frame</span>
          <span className="w-8 text-right text-xs font-bold text-[#00E5FF]">
            {String(currentFrame).padStart(3, '0')}
          </span>
          <span className="text-[10px] text-slate-600">/ {sliderMax}</span>
          <span className="ml-1 border-l border-[#232936] pl-1.5 text-[10px] text-slate-400">
            {fps} FPS
          </span>
        </div>

        {/* Scrubber Track + Anchored Trajectory Markers */}
        <div className="relative flex flex-1 items-center py-2">
          {/* Base track */}
          <div className="pointer-events-none relative h-1.5 w-full rounded-full bg-[#0B0D12] border border-[#232936]">
            {/* Active generated clip span */}
            {activeTotalFrames > 0 && (
              <div
                className="absolute top-0 bottom-0 left-0 rounded-full bg-slate-700/60"
                style={{ width: `${activeWindowPct}%` }}
              />
            )}
            {/* Current playhead fill */}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-full bg-[#00E5FF]/70"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Visual Markers for Anchored Trajectories */}
          {trajectories.map((traj) => {
            const leftPct = Math.min(100, Math.max(0, (traj.frame_index / sliderMax) * 100));
            return (
              <button
                key={traj.id}
                type="button"
                onClick={() => selectTrajectory(traj.id)}
                title={`${traj.joint_name} @ Frame ${traj.frame_index}`}
                style={{ left: `${leftPct}%` }}
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center group cursor-pointer z-10"
              >
                <span className="h-2.5 w-2.5 rotate-45 rounded-[1px] border border-[#0B0D12] bg-[#F59E0B] shadow-[0_0_8px_#F59E0B] group-hover:scale-125 transition-transform" />
              </button>
            );
          })}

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
            className="hud-slider relative z-20 w-full"
          />
        </div>

        {/* Status / Mode Badge */}
        <div className="hidden lg:flex items-center gap-2 text-xs">
          {statusMessage && (
            <span className="max-w-[260px] truncate text-[11px] text-slate-400">
              {statusMessage}
            </span>
          )}
          <span className="rounded border border-[#232936] bg-[#0B0D12] px-2 py-0.5 font-mono text-[10px] text-slate-400">
            {USE_MOCK_API ? 'MOCK API' : 'LIVE API'}
          </span>
        </div>
      </div>

      {/* Subtle frame tick labels */}
      <div className="mt-0.5 flex justify-between pl-[194px] pr-0 lg:pr-[92px] font-mono text-[9px] text-slate-600 select-none">
        <span>0</span>
        <span>30</span>
        <span>60</span>
        <span>90</span>
        <span>{sliderMax}</span>
      </div>
    </footer>
  );
}
