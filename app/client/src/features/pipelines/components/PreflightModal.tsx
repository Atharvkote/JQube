import React from 'react';
import { Lock, X, FolderGit2, Play } from 'lucide-react';

interface PreflightModalProps {
  isOpen: boolean;
  onClose: () => void;
  preflightQube: { id: string; name: string; branch: string } | null;
  installCommand: string;
  setInstallCommand: (cmd: string) => void;
  buildCommand: string;
  setBuildCommand: (cmd: string) => void;
  runCommand: string;
  setRunCommand: (cmd: string) => void;
  testCommand: string;
  setTestCommand: (cmd: string) => void;
  onConfirmLaunch: () => void;
}

export const PreflightModal: React.FC<PreflightModalProps> = ({
  isOpen,
  onClose,
  preflightQube,
  installCommand,
  setInstallCommand,
  buildCommand,
  setBuildCommand,
  runCommand,
  setRunCommand,
  testCommand,
  setTestCommand,
  onConfirmLaunch,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#090C15] border border-[#FF3B3B]/40 rounded-2xl w-full max-w-xl p-6 space-y-5 shadow-2xl shadow-[#FF3B3B]/10 relative">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF3B3B]/15 border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B]">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white font-sans">
                Configure Pipeline &amp; Evidence Gate
              </h3>
              <p className="text-xs text-zinc-400 font-sans">
                Accepting install, build, run, and test commands before launching the pipeline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Repo Context */}
        <div className="bg-[#05070D] border border-white/5 rounded-xl p-3 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2 text-zinc-300">
            <FolderGit2 className="w-4 h-4 text-[#FF3B3B]" />
            <span className="font-semibold text-white">{preflightQube?.name}</span>
          </div>
          <span className="text-zinc-500">
            branch: <strong className="text-zinc-300">{preflightQube?.branch}</strong>
          </span>
        </div>

        {/* Inputs for Pipeline & Evidence Gate Commands */}
        <div className="space-y-3.5 font-sans">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Install Command
            </label>
            <input
              type="text"
              value={installCommand}
              onChange={(e) => setInstallCommand(e.target.value)}
              placeholder="e.g. npm install, mvn clean install -DskipTests, pip install -r requirements.txt"
              className="w-full bg-[#05070D] border border-white/15 focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 outline-none transition-all"
            />
            <p className="text-[10px] text-zinc-500 mt-1">Pre-flight dependency installation in container sandbox.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Build Command
            </label>
            <input
              type="text"
              value={buildCommand}
              onChange={(e) => setBuildCommand(e.target.value)}
              placeholder="e.g. npm run build, mvn compile, cargo build"
              className="w-full bg-[#05070D] border border-white/15 focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 outline-none transition-all"
            />
            <p className="text-[10px] text-zinc-500 mt-1">Hermetic container build command executed by Evidence Gate Stage 2.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Run / Start Command
            </label>
            <input
              type="text"
              value={runCommand}
              onChange={(e) => setRunCommand(e.target.value)}
              placeholder="e.g. npm start, mvn spring-boot:run, python main.py"
              className="w-full bg-[#05070D] border border-white/15 focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 outline-none transition-all"
            />
            <p className="text-[10px] text-zinc-500 mt-1">Runtime command used to spin up services and test input before running pipeline.</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-zinc-300">
                Test Command (Pre-Flight Input &amp; Regression Gate)
              </label>
              <span className="text-[10px] font-mono text-[#FF3B3B] bg-[#FF3B3B]/10 px-1.5 py-0.5 rounded border border-[#FF3B3B]/30">Required for Gate</span>
            </div>
            <input
              type="text"
              value={testCommand}
              onChange={(e) => setTestCommand(e.target.value)}
              placeholder="e.g. npm test, mvn test, pytest"
              className="w-full bg-[#05070D] border border-white/15 focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 outline-none transition-all"
            />
            <p className="text-[10px] text-zinc-500 mt-1">Executed to test input before running pipeline and during Evidence Gate Stage 3.</p>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-300 border border-zinc-700/80 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmLaunch}
            className="px-5 py-2 bg-gradient-to-r from-[#FF3333] to-[#FF4D4D] hover:brightness-110 active:scale-95 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-[0_0_16px_rgba(255,59,59,0.35)] flex items-center gap-2"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Launch Pipeline &amp; Gate</span>
          </button>
        </div>
      </div>
    </div>
  );
};
