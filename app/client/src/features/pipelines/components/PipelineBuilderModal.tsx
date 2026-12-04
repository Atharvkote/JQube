// JQube — Pipeline Builder Modal (TSX)
// 7-Step Enterprise CI/CD Pipeline Configuration Wizard

import React, { useState } from 'react';
import {
  X,
  GitBranch,
  Terminal,
  Layers,
  ShieldAlert,
  Key,
  Radio,
  CheckCircle2,
  AlertCircle,
  Play,
  Loader2,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { pipelineService } from '../services/pipeline.service';
import {
  CreatePipelineFormData,
  PipelineStageConfig,
  PipelineStageType,
  PipelineSecretConfig,
  BuildTool,
  RepositoryProvider,
} from '../types/pipeline.types';

interface PipelineBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  qubeId: string;
  defaultRepoFullName?: string;
  defaultBranch?: string;
  onPipelineCreated: () => void;
}

const DEFAULT_STAGES: { type: PipelineStageType; name: string; mandatory: boolean }[] = [
  { type: 'CHECKOUT', name: 'Source Checkout', mandatory: true },
  { type: 'DEPENDENCY_INSTALL', name: 'Install Dependencies', mandatory: true },
  { type: 'BUILD', name: 'Compile & Build', mandatory: true },
  { type: 'UNIT_TESTS', name: 'Unit & Regression Tests', mandatory: true },
  { type: 'SAST', name: 'Static Application Security Testing', mandatory: true },
  { type: 'SCA', name: 'Software Composition Analysis', mandatory: true },
  { type: 'SECRET_SCAN', name: 'Secrets & Credential Audit', mandatory: false },
  { type: 'POLICY_EVALUATION', name: 'Security Policy Gate', mandatory: true },
  { type: 'EVIDENCE_GATE', name: 'Evidence Gate Cryptographic Seal', mandatory: true },
];

export const PipelineBuilderModal: React.FC<PipelineBuilderModalProps> = ({
  isOpen,
  onClose,
  qubeId,
  defaultRepoFullName = '',
  defaultBranch = 'main',
  onPipelineCreated,
}) => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Form State
  const [pipelineName, setPipelineName] = useState<string>('Production-CI-Pipeline');
  const [description, setDescription] = useState<string>('Automated security verification and Evidence Gate pipeline');
  const [provider, setProvider] = useState<RepositoryProvider>('GITHUB');
  const [repoFullName, setRepoFullName] = useState<string>(defaultRepoFullName || 'acme/security-app');
  const [branch, setBranch] = useState<string>(defaultBranch || 'main');
  const [buildTool, setBuildTool] = useState<BuildTool>('MAVEN');
  const [buildCommand, setBuildCommand] = useState<string>('mvn compile -DskipTests -B');
  const [testCommand, setTestCommand] = useState<string>('mvn test -B');
  const [workingDir, setWorkingDir] = useState<string>('.');
  const [timeoutSeconds, setTimeoutSeconds] = useState<number>(600);
  const [registerWebhook, setRegisterWebhook] = useState<boolean>(true);

  // Stages configuration
  const [stages, setStages] = useState<PipelineStageConfig[]>(
    DEFAULT_STAGES.map((s, idx) => ({
      stageType: s.type,
      stageName: s.name,
      stageOrder: idx + 1,
      isEnabled: true,
      isMandatory: s.mandatory,
    }))
  );

  // Secrets configuration
  const [secrets, setSecrets] = useState<PipelineSecretConfig[]>([]);
  const [newSecretKey, setNewSecretKey] = useState<string>('');
  const [newSecretValue, setNewSecretValue] = useState<string>('');

  if (!isOpen) return null;

  const handleBuildToolChange = (tool: BuildTool) => {
    setBuildTool(tool);
    switch (tool) {
      case 'MAVEN':
        setBuildCommand('mvn compile -DskipTests -B');
        setTestCommand('mvn test -B');
        break;
      case 'GRADLE':
        setBuildCommand('./gradlew classes -x test');
        setTestCommand('./gradlew test');
        break;
      case 'NPM':
        setBuildCommand('npm run build');
        setTestCommand('npm test');
        break;
      case 'PNPM':
        setBuildCommand('pnpm build');
        setTestCommand('pnpm test');
        break;
      case 'PYTHON':
        setBuildCommand('python -m compileall .');
        setTestCommand('pytest');
        break;
      case 'DOCKER':
        setBuildCommand('docker build -t app:latest .');
        setTestCommand('docker run --rm app:latest test');
        break;
    }
  };

  const toggleStage = (type: PipelineStageType) => {
    setStages((prev) =>
      prev.map((s) => (s.stageType === type ? { ...s, isEnabled: !s.isEnabled } : s))
    );
  };

  const handleAddSecret = () => {
    if (!newSecretKey.trim() || !newSecretValue.trim()) return;
    setSecrets((prev) => [
      ...prev,
      { secretKey: newSecretKey.trim().toUpperCase(), secretValue: newSecretValue.trim(), isMasked: true },
    ]);
    setNewSecretKey('');
    setNewSecretValue('');
  };

  const handleRemoveSecret = (index: number) => {
    setSecrets((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    if (!pipelineName.trim() || !repoFullName.trim()) {
      toast.error('Pipeline name and repository are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreatePipelineFormData = {
        qubeId,
        name: pipelineName.trim(),
        description: description.trim(),
        repositoryProvider: provider,
        repositoryFullName: repoFullName.trim(),
        branch: branch.trim(),
        buildTool,
        buildCommand,
        testCommand,
        workingDirectory: workingDir,
        timeoutSeconds,
        stages,
        secrets,
        registerWebhook,
      };

      const created = await pipelineService.createPipeline(payload);

      if (registerWebhook && created.id) {
        try {
          await pipelineService.registerWebhook(created.id);
        } catch (whErr) {
          console.warn('Webhook auto-registration notice:', whErr);
        }
      }

      toast.success(`Pipeline '${created.name}' created and activated successfully!`);
      onPipelineCreated();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create pipeline.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400">
              <Play className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Create Qube CI/CD Pipeline</h2>
              <p className="text-xs text-slate-400">Configure automated building, security testing, and Evidence Gate triggers</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Stepper */}
        <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-950/40 text-xs">
          {[
            { num: 1, label: 'Repository' },
            { num: 2, label: 'Build' },
            { num: 3, label: 'Stages' },
            { num: 4, label: 'Security' },
            { num: 5, label: 'Secrets' },
            { num: 6, label: 'Triggers' },
            { num: 7, label: 'Review' },
          ].map((st) => (
            <button
              key={st.num}
              onClick={() => setCurrentStep(st.num)}
              className={`py-3 px-2 text-center border-b-2 font-medium transition ${
                currentStep === st.num
                  ? 'border-blue-500 text-blue-400 bg-blue-500/5'
                  : currentStep > st.num
                  ? 'border-emerald-500 text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              <span className="block font-semibold">Step {st.num}</span>
              <span className="truncate">{st.label}</span>
            </button>
          ))}
        </div>

        {/* Step Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* STEP 1: REPOSITORY */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <GitBranch className="w-4 h-4 text-blue-400" />
                <span>Repository Connection & Target Branch</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Pipeline Name</label>
                  <input
                    type="text"
                    value={pipelineName}
                    onChange={(e) => setPipelineName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                    placeholder="e.g. Master-Security-Gate"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Git Provider</label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as RepositoryProvider)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="GITHUB">GitHub</option>
                    <option value="GITLAB">GitLab</option>
                    <option value="BITBUCKET">Bitbucket</option>
                    <option value="SELF_HOSTED">Self-Hosted Git</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Repository Full Name (owner/repo)</label>
                  <input
                    type="text"
                    value={repoFullName}
                    onChange={(e) => setRepoFullName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                    placeholder="acme/security-app"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Target Branch</label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                    placeholder="main"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          )}

          {/* STEP 2: BUILD CONFIGURATION */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Terminal className="w-4 h-4 text-purple-400" />
                <span>Build System & Test Commands</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Build Tool / Ecosystem</label>
                <div className="grid grid-cols-4 gap-2">
                  {(['MAVEN', 'GRADLE', 'NPM', 'PNPM', 'PYTHON', 'DOCKER'] as BuildTool[]).map((tool) => (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => handleBuildToolChange(tool)}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium transition ${
                        buildTool === tool
                          ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      {tool}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Build Command</label>
                <input
                  type="text"
                  value={buildCommand}
                  onChange={(e) => setBuildCommand(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Test Command</label>
                <input
                  type="text"
                  value={testCommand}
                  onChange={(e) => setTestCommand(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Working Directory</label>
                  <input
                    type="text"
                    value={workingDir}
                    onChange={(e) => setWorkingDir(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Timeout (seconds)</label>
                  <input
                    type="number"
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: PIPELINE STAGES */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>Configure Pipeline Execution Stages</span>
              </div>
              <div className="space-y-2">
                {stages.map((st, idx) => (
                  <div
                    key={st.stageType}
                    className={`flex items-center justify-between p-3 rounded-lg border transition ${
                      st.isEnabled
                        ? 'bg-slate-950 border-slate-800'
                        : 'bg-slate-950/40 border-slate-900 opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-800 text-xs text-slate-300 font-mono">
                        {idx + 1}
                      </span>
                      <div>
                        <span className="text-sm font-medium text-white">{st.stageName}</span>
                        <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400 font-mono">
                          {st.stageType}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {st.isMandatory && (
                        <span className="text-xs text-amber-400 font-medium">Mandatory</span>
                      )}
                      <input
                        type="checkbox"
                        checked={st.isEnabled}
                        onChange={() => toggleStage(st.stageType)}
                        className="w-4 h-4 accent-blue-500 cursor-pointer"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: SECURITY CONFIGURATION */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Security Policies & Evidence Gate Enforcement</span>
              </div>
              <div className="p-4 rounded-lg bg-blue-950/20 border border-blue-900/30 text-xs text-slate-300 space-y-2">
                <div className="flex items-center gap-2 text-blue-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Phase 3 Evidence Gate Integrated</span>
                </div>
                <p>
                  Pipeline executions are bound to the repository&apos;s effective security policy. When enabled,
                  findings discovered during SAST/SCA stages are correlated against the baseline snapshot.
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-400">
                  <li>Critical & High severity findings automatically block the Evidence Gate.</li>
                  <li>Build & test execution evidence is verified before granting resolution.</li>
                  <li>Cryptographic HMAC-SHA256 seal is generated upon completion.</li>
                </ul>
              </div>
            </div>
          )}

          {/* STEP 5: SECRETS & ENVIRONMENT */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Key className="w-4 h-4 text-yellow-400" />
                <span>Encrypted Pipeline Secrets</span>
              </div>
              <p className="text-xs text-slate-400">
                Secrets are AES encrypted at rest and injected into build containers securely. They are never logged or exposed in JSON payloads.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="SECRET_KEY (e.g. SENTRY_AUTH_TOKEN)"
                  value={newSecretKey}
                  onChange={(e) => setNewSecretKey(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
                <input
                  type="password"
                  placeholder="Secret Value"
                  value={newSecretValue}
                  onChange={(e) => setNewSecretValue(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddSecret}
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              {secrets.length > 0 && (
                <div className="space-y-2 mt-3">
                  {secrets.map((sec, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                      <div className="flex items-center gap-2 font-mono text-slate-200">
                        <Lock className="w-3.5 h-3.5 text-yellow-400" />
                        <span>{sec.secretKey}</span>
                        <span className="text-slate-500">••••••••••••••••</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSecret(idx)}
                        className="text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 6: TRIGGER CONFIGURATION */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Radio className="w-4 h-4 text-cyan-400" />
                <span>Trigger Automation & Webhooks</span>
              </div>
              <div className="space-y-3">
                <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={registerWebhook}
                    onChange={(e) => setRegisterWebhook(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-blue-500"
                  />
                  <div>
                    <span className="text-sm font-medium text-white block">Automatic Provider Webhook</span>
                    <span className="text-xs text-slate-400 block">
                      Register a secure HMAC SHA-256 webhook with {provider}. Executions will trigger automatically on pushes to &apos;{branch}&apos; and pull requests.
                    </span>
                  </div>
                </label>
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-1">
                  <div className="text-slate-300 font-medium">Supported Event Types:</div>
                  <div className="flex gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">push</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">pull_request</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">manual_trigger</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: REVIEW AND ACTIVATE */}
          {currentStep === 7 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Review & Activate Pipeline</span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-950 p-4 rounded-lg border border-slate-800">
                <div>
                  <span className="text-slate-500 block">Pipeline Name:</span>
                  <span className="text-white font-medium">{pipelineName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Repository:</span>
                  <span className="text-white font-medium">{repoFullName} ({branch})</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Build System:</span>
                  <span className="text-white font-medium">{buildTool}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Enabled Stages:</span>
                  <span className="text-white font-medium">
                    {stages.filter((s) => s.isEnabled).length} of {stages.length} stages active
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Encrypted Secrets:</span>
                  <span className="text-white font-medium">{secrets.length} secrets configured</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Webhook Automation:</span>
                  <span className="text-emerald-400 font-medium">
                    {registerWebhook ? 'Enabled (HMAC SHA-256)' : 'Disabled (Manual Only)'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/60">
          <button
            type="button"
            disabled={currentStep === 1}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="px-4 py-2 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Back
          </button>
          <div className="flex items-center gap-2">
            {currentStep < 7 ? (
              <button
                type="button"
                onClick={() => setCurrentStep((prev) => Math.min(7, prev + 1))}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Activating Pipeline...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Activate Pipeline</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
