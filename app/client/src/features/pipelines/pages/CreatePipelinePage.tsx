// JQube — Create DevSecOps Pipeline (Full-Page Component)
// 7-Step Enterprise CI/CD Pipeline Configuration Wizard styled in JQube Cyber Theme

import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Workflow,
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
  ArrowLeft,
  ArrowRight,
  Shield,
  Box,
  FileCode,
  Check,
  CheckSquare,
  Square,
  Sparkles,
  Server,
  Zap,
} from 'lucide-react';
import { FaGithub, FaDocker, FaJava, FaNodeJs, FaRust, FaPython } from 'react-icons/fa';
import { SiGo, SiGradle, SiDotnet, SiPnpm, SiYarn, SiNpm } from 'react-icons/si';
import { toast } from 'sonner';
import { qubeService } from '@/features/qubes/services/qube.service';
import { pipelineService } from '../services/pipeline.service';
import {
  CreatePipelineFormData,
  PipelineStageConfig,
  PipelineStageType,
  PipelineSecretConfig,
  BuildTool,
  RepositoryProvider,
} from '../types/pipeline.types';
import type { Qube } from '@/types';

const STEPS = [
  { step: 1, label: 'Repository', icon: GitBranch, desc: 'Target & Branches' },
  { step: 2, label: 'Build', icon: Terminal, desc: 'Environment & Commands' },
  { step: 3, label: 'Stages', icon: Layers, desc: 'Execution Steps' },
  { step: 4, label: 'Security', icon: Shield, desc: 'Triple Scanners' },
  { step: 5, label: 'Secrets', icon: Key, desc: 'Credentials & Env' },
  { step: 6, label: 'Triggers', icon: Radio, desc: 'Webhooks & Events' },
  { step: 7, label: 'Review', icon: CheckCircle2, desc: 'Audit & Provision' },
];

const DEFAULT_STAGES: { type: PipelineStageType; name: string; mandatory: boolean; desc: string }[] = [
  { type: 'CHECKOUT', name: 'Source Checkout', mandatory: true, desc: 'Isolated git clone with authenticated SSH token' },
  { type: 'DEPENDENCY_INSTALL', name: 'Install Dependencies', mandatory: true, desc: 'Cached package resolution and SBOM generation' },
  { type: 'BUILD', name: 'Compile & Build', mandatory: true, desc: 'Hermetic Docker compilation with binary artifact capture' },
  { type: 'UNIT_TESTS', name: 'Unit & Regression Tests', mandatory: true, desc: 'Automated test suite execution and coverage telemetry' },
  { type: 'SAST', name: 'Static Application Security Testing', mandatory: true, desc: 'Semgrep multi-rule vulnerability AST pattern scanning' },
  { type: 'SCA', name: 'Software Composition Analysis', mandatory: true, desc: 'Trivy package dependency CVE inspection' },
  { type: 'SECRET_SCAN', name: 'Secrets & Credential Audit', mandatory: false, desc: 'Gitleaks high-entropy private key and API token check' },
  { type: 'POLICY_EVALUATION', name: 'Security Policy Gate', mandatory: true, desc: 'Zero unmitigated critical vulnerability enforcement' },
  { type: 'EVIDENCE_GATE', name: 'Evidence Gate Seal', mandatory: true, desc: 'Cryptographic HMAC-SHA256 verification artifact generation' },
];

export default function CreatePipelinePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedQubeId = searchParams.get('qubeId') || '';

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [qubes, setQubes] = useState<Qube[]>([]);
  const [loadingQubes, setLoadingQubes] = useState<boolean>(true);

  // Form State
  const [selectedQubeId, setSelectedQubeId] = useState<string>(preselectedQubeId);
  const [pipelineName, setPipelineName] = useState<string>('Production-CI-Pipeline');
  const [description, setDescription] = useState<string>('Automated security verification and Evidence Gate pipeline');
  const [provider, setProvider] = useState<RepositoryProvider>('GITHUB');
  const [repoFullName, setRepoFullName] = useState<string>('');
  const [branch, setBranch] = useState<string>('main');
  const [buildTool, setBuildTool] = useState<BuildTool>('MAVEN');
  const [buildCommand, setBuildCommand] = useState<string>('mvn compile -DskipTests -B');
  const [testCommand, setTestCommand] = useState<string>('mvn test -B');
  const [workingDir, setWorkingDir] = useState<string>('.');
  const [timeoutSeconds, setTimeoutSeconds] = useState<number>(600);
  const [registerWebhook, setRegisterWebhook] = useState<boolean>(true);

  // Repository Intelligence & Auto-Detection State
  const [repoIntelligence, setRepoIntelligence] = useState<any>(null);
  const [isLoadingIntelligence, setIsLoadingIntelligence] = useState<boolean>(false);
  const [nodePackageManager, setNodePackageManager] = useState<'npm' | 'pnpm' | 'yarn'>('npm');

  // Trigger Options
  const [triggerOnPush, setTriggerOnPush] = useState<boolean>(true);
  const [triggerOnPR, setTriggerOnPR] = useState<boolean>(true);
  const [triggerManual, setTriggerManual] = useState<boolean>(true);

  // Stages
  const [stages, setStages] = useState<PipelineStageConfig[]>(
    DEFAULT_STAGES.map((s, idx) => ({
      stageType: s.type,
      stageName: s.name,
      stageOrder: idx + 1,
      isEnabled: true,
      isMandatory: s.mandatory,
    }))
  );

  // Secrets
  const [secrets, setSecrets] = useState<PipelineSecretConfig[]>([]);
  const [newSecretKey, setNewSecretKey] = useState<string>('');
  const [newSecretValue, setNewSecretValue] = useState<string>('');

  const fetchIntelligence = async (qubeId: string) => {
    if (!qubeId) return;
    setIsLoadingIntelligence(true);
    try {
      const intel = await pipelineService.getRepositoryIntelligence({ qubeId });
      if (intel) {
        setRepoIntelligence(intel);
        if (intel.primaryBuildTool) {
          const tool = intel.primaryBuildTool as BuildTool;
          setBuildTool(tool);
          if (tool === 'PNPM') setNodePackageManager('pnpm');
          else if (tool === 'YARN') setNodePackageManager('yarn');
          else if (tool === 'NPM') setNodePackageManager('npm');
        }
        if (intel.primaryBuildCommand) setBuildCommand(intel.primaryBuildCommand);
        if (intel.primaryTestCommand) setTestCommand(intel.primaryTestCommand);
        if (intel.primaryWorkingDirectory) setWorkingDir(intel.primaryWorkingDirectory);
      }
    } catch (err) {
      console.warn('Repository intelligence auto-detection notice:', err);
    } finally {
      setIsLoadingIntelligence(false);
    }
  };

  // Load user Qubes to facilitate auto-configuration
  useEffect(() => {
    async function fetchQubes() {
      try {
        setLoadingQubes(true);
        const data = await qubeService.getQubes();
        const list = Array.isArray(data) ? data : [];
        setQubes(list);

        if (preselectedQubeId) {
          const match = list.find((q) => q.id === preselectedQubeId);
          if (match) {
            handleSelectQube(match);
          }
        } else if (list.length > 0 && !selectedQubeId) {
          handleSelectQube(list[0]);
        }
      } catch (err) {
        console.warn('Failed to load qubes for pipeline builder:', err);
      } finally {
        setLoadingQubes(false);
      }
    }
    fetchQubes();
  }, [preselectedQubeId]);

  const handleSelectQube = (qube: Qube) => {
    setSelectedQubeId(qube.id);
    const fullName = qube.fullName || qube.repoName || qube.name || '';
    const cleanName = qube.name || qube.qubeName || qube.repoName || 'my-app';
    setRepoFullName(fullName);
    setBranch(qube.targetBranch || qube.defaultBranch || 'main');
    setPipelineName(`${cleanName}-pipeline`);
    fetchIntelligence(qube.id);
  };

  const handleBuildToolChange = (tool: BuildTool) => {
    setBuildTool(tool);
    switch (tool) {
      case 'MAVEN':
        setBuildCommand('mvn compile -DskipTests -B');
        setTestCommand('mvn test -B');
        break;
      case 'GRADLE':
        setBuildCommand('./gradlew build -x test');
        setTestCommand('./gradlew test');
        break;
      case 'NPM':
        setBuildCommand('npm run build');
        setTestCommand('npm test');
        setNodePackageManager('npm');
        break;
      case 'PNPM':
        setBuildCommand('pnpm build');
        setTestCommand('pnpm test');
        setNodePackageManager('pnpm');
        break;
      case 'YARN':
        setBuildCommand('yarn build');
        setTestCommand('yarn test');
        setNodePackageManager('yarn');
        break;
      case 'PYTHON':
        setBuildCommand('python -m compileall .');
        setTestCommand('pytest');
        break;
      case 'GO':
        setBuildCommand('go build ./...');
        setTestCommand('go test ./...');
        break;
      case 'CARGO':
        setBuildCommand('cargo build --release');
        setTestCommand('cargo test');
        break;
      case 'DOTNET':
        setBuildCommand('dotnet build');
        setTestCommand('dotnet test');
        break;
      case 'DOCKER':
        setBuildCommand('docker build -t app:latest .');
        setTestCommand('docker run --rm app:latest test');
        break;
      default:
        break;
    }
  };

  const handleSelectTarget = (target: any) => {
    if (!target) return;
    setWorkingDir(target.path || '.');
    if (target.buildTool) {
      setBuildTool(target.buildTool);
      if (target.buildTool === 'PNPM') setNodePackageManager('pnpm');
      else if (target.buildTool === 'YARN') setNodePackageManager('yarn');
      else if (target.buildTool === 'NPM') setNodePackageManager('npm');
    }
    if (target.suggestedBuildCommand) setBuildCommand(target.suggestedBuildCommand);
    if (target.suggestedTestCommand) setTestCommand(target.suggestedTestCommand);
  };

  const toggleStage = (type: PipelineStageType) => {
    setStages((prev) =>
      prev.map((s) => {
        if (s.stageType === type) {
          if (s.isMandatory) {
            toast.info(`${s.stageName} is mandatory for Evidence Gate compliance.`);
            return s;
          }
          return { ...s, isEnabled: !s.isEnabled };
        }
        return s;
      })
    );
  };

  const handleAddSecret = () => {
    if (!newSecretKey.trim() || !newSecretValue.trim()) {
      toast.error('Both secret key and value are required');
      return;
    }
    setSecrets((prev) => [
      ...prev,
      { secretKey: newSecretKey.trim().toUpperCase(), secretValue: newSecretValue.trim(), isMasked: true },
    ]);
    setNewSecretKey('');
    setNewSecretValue('');
    toast.success('Secret added to pipeline environment');
  };

  const handleRemoveSecret = (index: number) => {
    setSecrets((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validateCurrentStep = (): boolean => {
    if (currentStep === 1) {
      if (!pipelineName.trim()) {
        toast.error('Pipeline name is required.');
        return false;
      }
      if (!repoFullName.trim()) {
        toast.error('Repository identifier (owner/repo) is required.');
        return false;
      }
      if (!branch.trim()) {
        toast.error('Target branch is required.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setCurrentStep((prev) => Math.min(prev + 1, 7));
    }
  };

  const handlePrev = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    if (!pipelineName.trim() || !repoFullName.trim()) {
      toast.error('Pipeline name and repository are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreatePipelineFormData = {
        qubeId: selectedQubeId || '00000000-0000-0000-0000-000000000000',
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

      if (registerWebhook && created?.id) {
        try {
          await pipelineService.registerWebhook(created.id);
        } catch (whErr) {
          console.warn('Webhook auto-registration notice:', whErr);
        }
      }

      toast.success(`Pipeline '${created?.name || pipelineName}' provisioned and activated!`);
      navigate('/pipelines');
    } catch (err: any) {
      console.error('Error creating pipeline:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to create pipeline.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full pt-2 sm:pt-4 pb-16 text-white relative font-sans selection:bg-[#FF3B3B] selection:text-white">
      {/* Background Cyber Ambient Glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-[#FF3B3B]/[0.03] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.025] pointer-events-none -z-10" />

      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/pipelines"
              className="text-xs font-mono text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Recent Runs</span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 text-[#FF3B3B]">
              <Workflow className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5 font-sans">
                Create DevSecOps Pipeline
              </h1>
              <p className="text-xs text-zinc-400 font-mono mt-0.5">
                Automated multi-stage building, triple-engine security scanners, and Evidence Gate certification.
              </p>
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0E121A] border border-white/[0.08] text-xs font-mono text-zinc-400">
          <span className="w-2 h-2 rounded-full bg-[#FF3B3B] animate-pulse" />
          <span>CI/CD Automation Engine</span>
        </div>
      </div>

      {/* 7-Step Progress Stepper Navigation */}
      <div className="mb-6 p-2 rounded-xl bg-[#090C12] border border-white/[0.08] overflow-x-auto scrollbar-none shadow-xl">
        <div className="flex items-center justify-between min-w-[700px]">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const isActive = currentStep === s.step;
            const isCompleted = currentStep > s.step;
            return (
              <button
                key={s.step}
                onClick={() => {
                  if (isCompleted || validateCurrentStep()) {
                    setCurrentStep(s.step);
                  }
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all font-mono text-xs cursor-pointer ${
                  isActive
                    ? 'bg-[#FF3B3B]/15 text-white border border-[#FF3B3B]/40 shadow-[0_0_15px_rgba(255,59,59,0.2)]'
                    : isCompleted
                    ? 'text-emerald-400 hover:bg-white/5'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs ${
                    isActive
                      ? 'bg-[#FF3B3B] text-white shadow-md'
                      : isCompleted
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : s.step}
                </div>
                <div className="text-left">
                  <div className="font-bold leading-none">{s.label}</div>
                  <div className="text-[10px] text-zinc-500 hidden md:block">{s.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Configuration Card */}
      <div className="bg-[#090C12] border border-white/[0.08] rounded-xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Corner Cyber Brackets */}
        <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#FF3B3B] pointer-events-none" />

        <AnimatePresence mode="wait">
          {/* STEP 1: Repository Connection */}
          {currentStep === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <GitBranch className="w-4 h-4" />
                  <span>Step 1: Repository Target & Workspace Binding</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Select Target Security Qube or Repository
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Link this automated CI/CD pipeline to a provisioned Qube workspace or GitHub target.
                </p>
              </div>

              {/* Connected Qubes Quick Select */}
              {qubes.length > 0 && (
                <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-2.5">
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-[#FF3B3B]" />
                    <span>Select From Connected Security Qubes</span>
                  </label>
                  <select
                    value={selectedQubeId}
                    onChange={(e) => {
                      const selected = qubes.find((q) => q.id === e.target.value);
                      if (selected) handleSelectQube(selected);
                    }}
                    className="w-full px-3.5 py-2.5 bg-[#090C12] border border-white/[0.12] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  >
                    <option value="">— Select an existing Qube —</option>
                    {qubes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name || q.qubeName || q.repoName} ({q.fullName || q.repoName}) [{q.targetBranch || q.defaultBranch || 'main'}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Pipeline Meta Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Pipeline Identifier
                  </label>
                  <input
                    type="text"
                    value={pipelineName}
                    onChange={(e) => setPipelineName(e.target.value)}
                    placeholder="e.g. Production-CI-Pipeline"
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Git Provider
                  </label>
                  <div className="px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-zinc-300 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FaGithub className="w-4 h-4 text-[#FF3B3B]" />
                      <span>GitHub (OAuth Connected)</span>
                    </div>
                    <span className="text-[10px] text-emerald-400 uppercase font-bold">Active</span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Repository Full Name (owner/repo)
                  </label>
                  <input
                    type="text"
                    value={repoFullName}
                    onChange={(e) => setRepoFullName(e.target.value)}
                    placeholder="e.g. Atharvkote/distributed-microservices-with-kafka"
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Target Branch
                  </label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="e.g. main or master"
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                  Pipeline Purpose & Governance Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                />
              </div>
            </motion.div>
          )}

          {/* STEP 2: Build & Runtime Configuration */}
          {currentStep === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <Terminal className="w-4 h-4" />
                  <span>Step 2: Build Environment & Verification Commands</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Choose Build Tooling Preset
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Select your repository's primary runtime. JQube auto-populates hermetic verification commands.
                </p>

                {/* Auto-Detection Intelligence Banner */}
                {repoIntelligence && (
                  <div className="mt-3 p-3 rounded-lg bg-[#0C101A] border border-white/[0.08] flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-white font-bold">Auto-Detected Ecosystem:</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold">
                          {repoIntelligence.primaryEcosystem} ({repoIntelligence.primaryBuildTool})
                        </span>
                        {repoIntelligence.primaryManifestPath && (
                          <span className="text-zinc-500 text-[11px]">
                            • Manifest: {repoIntelligence.primaryManifestPath}
                          </span>
                        )}
                      </div>
                      {isLoadingIntelligence && (
                        <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin" />
                      )}
                    </div>

                    {/* Conflicting Lockfile Warning Banner */}
                    {repoIntelligence.status === 'CONFLICT' && (
                      <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-300 font-mono">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-rose-400">Lockfile Ambiguity / Conflict Detected</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {repoIntelligence.ambiguityReason || 'Multiple conflicting lockfiles found. Please select your authoritative package manager preset below.'}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Monorepo Targets Selector */}
                    {repoIntelligence.isMonorepo && repoIntelligence.targets && repoIntelligence.targets.length > 1 && (
                      <div className="mt-1">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold mb-1.5 flex items-center gap-1.5">
                          <Box className="w-3 h-3 text-[#FF3B3B]" />
                          <span>Monorepo Detected: Choose Active Build Target</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {repoIntelligence.targets.map((tgt: any, idx: number) => {
                            const isCurrent = workingDir === tgt.path && buildTool === tgt.buildTool;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleSelectTarget(tgt)}
                                className={`px-2.5 py-1 rounded text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                                  isCurrent
                                    ? 'bg-[#FF3B3B]/20 border border-[#FF3B3B] text-white font-bold'
                                    : 'bg-[#10141E] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20'
                                }`}
                              >
                                <span>{tgt.name}</span>
                                <span className="text-[10px] text-zinc-500 font-normal">({tgt.path})</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Build Tool Presets Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {[
                  { tool: 'MAVEN' as BuildTool, name: 'Maven', icon: FaJava, desc: 'Java' },
                  { tool: 'GRADLE' as BuildTool, name: 'Gradle', icon: SiGradle, desc: 'Kotlin' },
                  { tool: (nodePackageManager === 'pnpm' ? 'PNPM' : nodePackageManager === 'yarn' ? 'YARN' : 'NPM') as BuildTool, name: 'Node.js', icon: FaNodeJs, desc: nodePackageManager.toUpperCase() },
                  { tool: 'PYTHON' as BuildTool, name: 'Python', icon: FaPython, desc: 'Pytest' },
                  { tool: 'GO' as BuildTool, name: 'Go', icon: SiGo, desc: 'Golang' },
                  { tool: 'CARGO' as BuildTool, name: 'Cargo', icon: FaRust, desc: 'Rust' },
                  { tool: 'DOTNET' as BuildTool, name: '.NET', icon: SiDotnet, desc: 'C#' },
                  { tool: 'DOCKER' as BuildTool, name: 'Docker', icon: FaDocker, desc: 'Container' },
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = buildTool === item.tool ||
                    (item.name === 'Node.js' && (buildTool === 'NPM' || buildTool === 'PNPM' || buildTool === 'YARN'));
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleBuildToolChange(item.tool)}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#FF3B3B]/15 border-[#FF3B3B] text-white shadow-[0_0_20px_rgba(255,59,59,0.25)]'
                          : 'bg-[#04060A] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${isSelected ? 'text-[#FF3B3B]' : 'text-zinc-500'}`} />
                      <div className="font-mono text-xs font-bold leading-tight">{item.name}</div>
                      <div className="text-[10px] text-zinc-500 font-mono">{item.desc}</div>
                    </button>
                  );
                })}
              </div>

              {/* Node.js Specific Package Manager Selector */}
              {(buildTool === 'NPM' || buildTool === 'PNPM' || buildTool === 'YARN') && (
                <div className="p-3 rounded-xl bg-[#080C14] border border-white/[0.08] flex items-center justify-between">
                  <div className="text-xs font-mono text-zinc-300 flex items-center gap-2">
                    <FaNodeJs className="w-4 h-4 text-emerald-400" />
                    <span>Package Manager:</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[
                      { pm: 'npm' as const, tool: 'NPM' as BuildTool, icon: SiNpm, label: 'npm' },
                      { pm: 'pnpm' as const, tool: 'PNPM' as BuildTool, icon: SiPnpm, label: 'pnpm' },
                      { pm: 'yarn' as const, tool: 'YARN' as BuildTool, icon: SiYarn, label: 'yarn' },
                    ].map((m) => {
                      const Icon = m.icon;
                      const isActive = buildTool === m.tool;
                      return (
                        <button
                          key={m.pm}
                          type="button"
                          onClick={() => {
                            setNodePackageManager(m.pm);
                            handleBuildToolChange(m.tool);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#FF3B3B] text-white shadow-md'
                              : 'bg-[#121620] text-zinc-400 hover:text-white border border-white/[0.08]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Command Overrides */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Build & Compilation Command
                  </label>
                  <input
                    type="text"
                    value={buildCommand}
                    onChange={(e) => setBuildCommand(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                  <p className="text-[10px] text-zinc-500 font-mono mt-1">Runs inside isolated worker sandbox</p>
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Test & Verification Command
                  </label>
                  <input
                    type="text"
                    value={testCommand}
                    onChange={(e) => setTestCommand(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                  <p className="text-[10px] text-zinc-500 font-mono mt-1">Must exit with code 0 to pass Evidence Gate</p>
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Working Directory
                  </label>
                  <input
                    type="text"
                    value={workingDir}
                    onChange={(e) => setWorkingDir(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Stage Timeout (Seconds)
                  </label>
                  <input
                    type="number"
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(Number(e.target.value) || 600)}
                    className="w-full px-3.5 py-2.5 bg-[#04060A] border border-white/[0.12] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: Pipeline Stages Selection */}
          {currentStep === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <Layers className="w-4 h-4" />
                  <span>Step 3: Pipeline Stage Sequencing & Gates</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Configure Active Pipeline Stages
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Stages marked MANDATORY are required to generate a tamper-evident cryptographic seal.
                </p>
              </div>

              <div className="space-y-2.5">
                {stages.map((stage, idx) => (
                  <div
                    key={stage.stageType}
                    onClick={() => toggleStage(stage.stageType)}
                    className={`p-3.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                      stage.isEnabled
                        ? 'bg-[#04060A] border-white/[0.12] hover:border-[#FF3B3B]/40'
                        : 'bg-[#020306]/60 border-white/[0.04] opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs font-bold ${
                          stage.isEnabled
                            ? 'bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/30'
                            : 'bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white font-mono">{stage.stageName}</span>
                          {stage.isMandatory && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-red-950/60 border border-red-500/30 text-[#FF4D4D]">
                              Mandatory
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                          {DEFAULT_STAGES.find((s) => s.type === stage.stageType)?.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-mono font-bold uppercase ${stage.isEnabled ? 'text-emerald-400' : 'text-zinc-600'}`}>
                        {stage.isEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                      <div
                        className={`w-5 h-5 rounded flex items-center justify-center border ${
                          stage.isEnabled
                            ? 'bg-[#FF3B3B] border-[#FF3B3B] text-white'
                            : 'bg-zinc-900 border-zinc-700 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* STEP 4: Security Scanners & Rules */}
          {currentStep === 4 && (
            <motion.div
              key="step-4"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Step 4: Triple-Engine Security Scanners</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Automated Security Verification Rules
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  JQube executes SAST, Secrets detection, and SCA in parallel inside isolated Docker sandboxes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white font-mono">Semgrep SAST</span>
                    <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                      Active
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono leading-relaxed">
                    Scans code AST patterns for OWASP Top 10 vulnerabilities, SQL injection, and path traversals.
                  </p>
                  <div className="pt-2 text-[10px] text-zinc-500 font-mono">
                    ✓ OWASP Security Audit <br />
                    ✓ Zero False-Positive Filter
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white font-mono">Gitleaks Secrets</span>
                    <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                      Active
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono leading-relaxed">
                    Deep git commit entropy analysis to block leaked API tokens, private keys, and passwords.
                  </p>
                  <div className="pt-2 text-[10px] text-zinc-500 font-mono">
                    ✓ High-Entropy Detection <br />
                    ✓ 140+ Cloud Credential Rules
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white font-mono">Trivy SCA</span>
                    <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                      Active
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono leading-relaxed">
                    Scans direct and transitive dependencies against NVD and GitHub Security Advisory databases.
                  </p>
                  <div className="pt-2 text-[10px] text-zinc-500 font-mono">
                    ✓ CycloneDX SBOM Generation <br />
                    ✓ Real-time CVSS Severity Scoring
                  </div>
                </div>
              </div>

              {/* R-Agent AI Remediation Preview */}
              <div className="p-4 rounded-xl bg-[#FF3B3B]/[0.04] border border-[#FF3B3B]/20 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-[#FF3B3B] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                    R-Agent AI Remediation Integration
                  </h4>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">
                    Any vulnerability detected during pipeline execution will automatically produce candidate patches,
                    with automated regression testing before opening a GitHub pull request.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 5: Secrets & Environment */}
          {currentStep === 5 && (
            <motion.div
              key="step-5"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <Key className="w-4 h-4" />
                  <span>Step 5: Pipeline Environment Variables & Secrets</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Encrypted Execution Secrets
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Injected securely into worker containers at runtime. Secrets are masked in console telemetry.
                </p>
              </div>

              {/* Add Secret Form */}
              <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                      Secret Key
                    </label>
                    <input
                      type="text"
                      value={newSecretKey}
                      onChange={(e) => setNewSecretKey(e.target.value)}
                      placeholder="e.g. DOCKER_AUTH_TOKEN"
                      className="w-full px-3 py-2 bg-[#090C12] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                      Secret Value (Encrypted with AES-256)
                    </label>
                    <input
                      type="password"
                      value={newSecretValue}
                      onChange={(e) => setNewSecretValue(e.target.value)}
                      placeholder="••••••••••••••••"
                      className="w-full px-3 py-2 bg-[#090C12] border border-white/[0.12] rounded-lg text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FF3B3B]/60 transition-colors"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddSecret}
                    className="px-4 py-1.5 rounded-lg bg-[#FF3B3B]/10 hover:bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30 hover:border-[#FF3B3B]/60 text-xs font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Secret</span>
                  </button>
                </div>
              </div>

              {/* Secrets Table */}
              {secrets.length > 0 ? (
                <div className="space-y-2">
                  {secrets.map((sec, idx) => (
                    <div
                      key={idx}
                      className="px-4 py-2.5 rounded-lg bg-[#04060A] border border-white/[0.08] flex items-center justify-between text-xs font-mono"
                    >
                      <div className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-[#FF3B3B]" />
                        <span className="font-bold text-white">{sec.secretKey}</span>
                        <span className="text-zinc-600">••••••••••••</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSecret(idx)}
                        className="p-1 text-zinc-500 hover:text-[#FF4D4D] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-zinc-500 font-mono text-xs border border-dashed border-white/[0.08] rounded-xl">
                  No custom environment secrets added. Defaults will use standard workspace credentials.
                </div>
              )}
            </motion.div>
          )}

          {/* STEP 6: Triggers & Webhooks */}
          {currentStep === 6 && (
            <motion.div
              key="step-6"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <Radio className="w-4 h-4" />
                  <span>Step 6: Real-time Triggers & Webhook Dispatch</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Automated Event Subscriptions
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Configure repository events that automatically initiate builds, security scans, and Evidence Gate seals.
                </p>
              </div>

              {/* Webhook Auto-Registration */}
              <div
                onClick={() => setRegisterWebhook(!registerWebhook)}
                className={`p-4 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                  registerWebhook
                    ? 'bg-[#FF3B3B]/[0.05] border-[#FF3B3B]/40'
                    : 'bg-[#04060A] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-[#FF3B3B]">
                    <FaGithub className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                      Auto-Register GitHub Webhook
                    </h4>
                    <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                      Automatically creates an authenticated webhook on repository <span className="text-white font-bold">{repoFullName || 'target'}</span>.
                    </p>
                  </div>
                </div>

                <div
                  className={`w-5 h-5 rounded flex items-center justify-center border ${
                    registerWebhook
                      ? 'bg-[#FF3B3B] border-[#FF3B3B] text-white'
                      : 'bg-zinc-900 border-zinc-700 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </div>
              </div>

              {/* Trigger Events */}
              <div className="space-y-2.5">
                {[
                  {
                    id: 'push',
                    title: 'On Git Push to Target Branch',
                    desc: `Executes full security pipeline whenever code is committed or merged to '${branch}'.`,
                    checked: triggerOnPush,
                    toggle: () => setTriggerOnPush(!triggerOnPush),
                  },
                  {
                    id: 'pr',
                    title: 'On Pull Request Opened or Synchronized',
                    desc: 'Runs isolated security preflight checks on candidate branches before merging.',
                    checked: triggerOnPR,
                    toggle: () => setTriggerOnPR(!triggerOnPR),
                  },
                  {
                    id: 'manual',
                    title: 'Manual Dispatch / API Webhook Trigger',
                    desc: 'Enables developer dispatch via UI button, CLI token, or external CI/CD runner.',
                    checked: triggerManual,
                    toggle: () => setTriggerManual(!triggerManual),
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={item.toggle}
                    className="p-3.5 rounded-xl bg-[#04060A] border border-white/[0.08] hover:border-white/20 flex items-center justify-between transition-all cursor-pointer"
                  >
                    <div>
                      <span className="text-xs font-bold text-white font-mono">{item.title}</span>
                      <p className="text-[11px] text-zinc-400 font-mono mt-0.5">{item.desc}</p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ml-4 ${
                        item.checked
                          ? 'bg-[#FF3B3B] border-[#FF3B3B] text-white'
                          : 'bg-zinc-900 border-zinc-700 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* STEP 7: Review & Provision */}
          {currentStep === 7 && (
            <motion.div
              key="step-7"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-5"
            >
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#FF3B3B] tracking-wider mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Step 7: Final Architecture Audit & Provisioning</span>
                </div>
                <h3 className="text-lg font-bold text-white font-sans">
                  Review Pipeline Configuration
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  Confirm pipeline parameters before activating isolated worker containers and Webhooks.
                </p>
              </div>

              {/* Summary Telemetry HUD */}
              <div className="p-4 rounded-xl bg-[#04060A] border border-white/[0.08] space-y-3 font-mono text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-white/[0.06]">
                  <div>
                    <span className="text-[10px] uppercase text-zinc-500 font-bold block">Pipeline Identifier</span>
                    <span className="text-white font-bold">{pipelineName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-zinc-500 font-bold block">Target Repository</span>
                    <span className="text-[#FF3B3B] font-bold">{repoFullName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-zinc-500 font-bold block">Branch & Environment</span>
                    <span className="text-zinc-200">{branch} ({buildTool})</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-zinc-500 font-bold block">Evidence Gate Policy</span>
                    <span className="text-emerald-400 font-bold">Zero Critical Findings Required</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2 rounded bg-[#090C12] border border-white/[0.06]">
                    <span className="text-zinc-500 block text-[10px] uppercase">Active Stages</span>
                    <span className="text-white font-bold">{stages.filter((s) => s.isEnabled).length} / {stages.length}</span>
                  </div>
                  <div className="p-2 rounded bg-[#090C12] border border-white/[0.06]">
                    <span className="text-zinc-500 block text-[10px] uppercase">Secrets Configured</span>
                    <span className="text-white font-bold">{secrets.length} Variables</span>
                  </div>
                  <div className="p-2 rounded bg-[#090C12] border border-white/[0.06]">
                    <span className="text-zinc-500 block text-[10px] uppercase">GitHub Webhook</span>
                    <span className={registerWebhook ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                      {registerWebhook ? 'Auto-Register' : 'Manual'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Terminal Blueprint Preview */}
              <div className="rounded-lg bg-[#020408] border border-white/[0.08] p-3 font-mono text-[11px] text-zinc-300 space-y-1 select-none">
                <div className="text-zinc-500">// Generated Pipeline Execution Matrix</div>
                <div className="text-[#FF3B3B]">&gt; pipeline.init: {pipelineName} on git://github.com/{repoFullName}@{branch}</div>
                <div className="text-zinc-400">&gt; build.command: {buildCommand}</div>
                <div className="text-zinc-400">&gt; test.command: {testCommand}</div>
                <div className="text-emerald-400">&gt; scanners: Semgrep (SAST) + Trivy (SCA) + Gitleaks (Secrets)</div>
                <div className="text-blue-400">&gt; evidence_gate: Cryptographic SHA-256 seal verification on completion</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Navigation Buttons */}
        <div className="flex items-center justify-between pt-6 mt-6 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStep === 1 || isSubmitting}
            className="px-5 py-2.5 rounded-lg bg-[#121620] border border-white/[0.08] hover:bg-white/5 disabled:opacity-40 text-zinc-300 text-xs font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {currentStep < 7 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#FF3B3B] to-[#C40000] hover:brightness-110 text-white text-xs font-mono font-bold uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(255,59,59,0.3)] flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white text-xs font-mono font-bold uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(255,59,59,0.35)] flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Provisioning Pipeline...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 fill-white" />
                  <span>Provision & Activate Pipeline</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
