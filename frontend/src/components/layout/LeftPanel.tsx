import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Bone,
  Box,
  Circle,
  Coffee,
  Loader2,
  Search,
  Sparkles,
  Spline,
  Upload,
} from 'lucide-react';
import { generateMotion } from '../../services/api';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

export function LeftPanel() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [boneFilter, setBoneFilter] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const rigFileName = useWorkspaceStore((s) => s.rigFileName);
  const boneNames = useWorkspaceStore((s) => s.boneNames);
  const restPose = useWorkspaceStore((s) => s.restPose);
  const selectedBone = useWorkspaceStore((s) => s.selectedBone);
  const prompt = useWorkspaceStore((s) => s.prompt);
  const isGenerating = useWorkspaceStore((s) => s.isGenerating);
  const isDrawingTrajectory = useWorkspaceStore((s) => s.isDrawingTrajectory);
  const currentFrame = useWorkspaceStore((s) => s.currentFrame);

  const setRigFile = useWorkspaceStore((s) => s.setRigFile);
  const setSelectedBone = useWorkspaceStore((s) => s.setSelectedBone);
  const setPrompt = useWorkspaceStore((s) => s.setPrompt);
  const setIsGenerating = useWorkspaceStore((s) => s.setIsGenerating);
  const setGeneratedMotion = useWorkspaceStore((s) => s.setGeneratedMotion);
  const setStatusMessage = useWorkspaceStore((s) => s.setStatusMessage);
  const addObject = useWorkspaceStore((s) => s.addObject);
  const toggleDrawingTrajectory = useWorkspaceStore((s) => s.toggleDrawingTrajectory);

  const filteredBones = useMemo(() => {
    const q = boneFilter.trim().toLowerCase();
    if (!q) return boneNames;
    return boneNames.filter((b) => b.toLowerCase().includes(q));
  }, [boneNames, boneFilter]);

  const loadFile = (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      setStatusMessage('Unsupported file type — upload a .glb or .gltf rig');
      return;
    }
    const url = URL.createObjectURL(file);
    setRigFile(url, file.name);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    loadFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    loadFile(e.dataTransfer.files?.[0]);
  };

  const handleGenerate = async () => {
    if (boneNames.length === 0) {
      setStatusMessage('Upload a .glb rig with a skeleton first');
      return;
    }
    if (!prompt.trim()) {
      setStatusMessage('Enter a motion prompt before generating');
      return;
    }

    setIsGenerating(true);
    setStatusMessage('Generating procedural motion tensor...');
    try {
      const res = await generateMotion(prompt, boneNames, restPose);
      setGeneratedMotion(res.session_id, res.raw_motion);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Motion generation failed';
      setStatusMessage(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-[#232936] bg-[#141821] text-slate-200">
      {/* 1. Rig Uploader */}
      <div className="border-b border-[#232936] p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Arbitrary Rig (.GLB)
          </span>
          {boneNames.length > 0 && (
            <span className="rounded bg-[#00E5FF]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#00E5FF] border border-[#00E5FF]/30">
              {boneNames.length} bones
            </span>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf"
          onChange={handleFileChange}
          className="hidden"
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-3 text-center transition-colors ${
            isDragOver
              ? 'border-[#00E5FF] bg-[#00E5FF]/10 text-[#00E5FF]'
              : 'border-[#2D3548] bg-[#0B0D12]/60 text-slate-300 hover:border-[#00E5FF]/60 hover:bg-[#0B0D12]'
          }`}
        >
          <Upload className="h-4 w-4 text-[#00E5FF]" />
          <span className="w-full truncate text-xs font-medium">
            {rigFileName ? rigFileName : 'Upload or Drop .GLB Rig'}
          </span>
          <span className="text-[10px] text-slate-500">
            Y-up glTF 2.0 • Mixamo / RPM / Custom
          </span>
        </div>
      </div>

      {/* 2. Prompt & Generate Motion */}
      <div className="border-b border-[#232936] p-3.5">
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Motion Prompt
        </label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          placeholder="Describe character motion..."
          className="w-full resize-none rounded-lg border border-[#232936] bg-[#0B0D12] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-[#00E5FF] focus:outline-none"
        />

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating || boneNames.length === 0}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#00E5FF] px-3 py-2 text-xs font-semibold text-[#0B0D12] shadow-[0_0_14px_rgba(0,229,255,0.25)] transition-all hover:bg-[#33ECFF] disabled:cursor-not-allowed disabled:bg-[#232936] disabled:text-slate-500 disabled:shadow-none cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Generating Motion...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Generate Motion
            </>
          )}
        </button>
      </div>

      {/* 3. Add Scene Objects */}
      <div className="border-b border-[#232936] p-3.5">
        <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Add Object
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => addObject('cup')}
            className="flex items-center justify-center gap-1 rounded-md border border-[#232936] bg-[#0B0D12]/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors cursor-pointer"
          >
            <Coffee className="h-3.5 w-3.5" />
            Cup
          </button>
          <button
            type="button"
            onClick={() => addObject('box')}
            className="flex items-center justify-center gap-1 rounded-md border border-[#232936] bg-[#0B0D12]/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors cursor-pointer"
          >
            <Box className="h-3.5 w-3.5" />
            Box
          </button>
          <button
            type="button"
            onClick={() => addObject('sphere')}
            className="flex items-center justify-center gap-1 rounded-md border border-[#232936] bg-[#0B0D12]/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors cursor-pointer"
          >
            <Circle className="h-3.5 w-3.5" />
            Sphere
          </button>
        </div>
      </div>

      {/* 4. Bone Hierarchy & Trajectory Drawer Toggle */}
      <div className="flex min-h-0 flex-1 flex-col p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Bone Hierarchy
          </span>
          <button
            type="button"
            onClick={toggleDrawingTrajectory}
            disabled={!selectedBone}
            title={
              selectedBone
                ? `Draw spline for ${selectedBone} @ Frame ${currentFrame}`
                : 'Select a bone first'
            }
            className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
              isDrawingTrajectory
                ? 'bg-[#00E5FF] text-[#0B0D12] shadow-[0_0_10px_rgba(0,229,255,0.45)]'
                : 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF]/20'
            }`}
          >
            <Spline className="h-3 w-3" />
            {isDrawingTrajectory ? 'Drawing...' : 'Draw Trajectory'}
          </button>
        </div>

        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={boneFilter}
            onChange={(e) => setBoneFilter(e.target.value)}
            placeholder="Filter bones..."
            className="w-full rounded-md border border-[#232936] bg-[#0B0D12] py-1.5 pr-2.5 pl-8 text-xs text-slate-200 placeholder:text-slate-600 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-[#232936] bg-[#0B0D12]/60 p-1">
          {boneNames.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-500">
              No rig loaded. Upload a .glb file to inspect its skeleton hierarchy.
            </div>
          ) : filteredBones.length === 0 ? (
            <div className="p-3 text-center text-xs text-slate-500">No matching bones</div>
          ) : (
            <ul className="space-y-0.5">
              {filteredBones.map((boneName) => {
                const isSelected = boneName === selectedBone;
                return (
                  <li key={boneName}>
                    <button
                      type="button"
                      onClick={() => setSelectedBone(boneName)}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/40'
                          : 'text-slate-300 hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <Bone
                        className={`h-3 w-3 shrink-0 ${
                          isSelected ? 'text-[#00E5FF]' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{boneName}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
