import { Cpu } from 'lucide-react';
import { LeftPanel } from './components/layout/LeftPanel';
import { RightPanel } from './components/layout/RightPanel';
import { TimelineBar } from './components/layout/TimelineBar';
import { SceneCanvas } from './components/viewport/SceneCanvas';

export function App() {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D12] text-slate-100">
      {/* Top Minimal HUD Header */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#232936] bg-[#141821] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]">
            <Cpu className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-bold tracking-wide text-white">UniMation</span>
          <span className="rounded border border-[#232936] bg-[#0B0D12] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Tier 1 // WebGL2 Temporal Workspace
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
          <span>Y-UP • RIGHT-HANDED</span>
          <span className="text-[#232936]">|</span>
          <span className="text-[#00E5FF]">30 FPS TENSOR</span>
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <LeftPanel />
        <SceneCanvas />
        <RightPanel />
      </main>

      {/* Bottom Temporal Scrubber */}
      <TimelineBar />
    </div>
  );
}

export default App;
