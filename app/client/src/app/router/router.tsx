// JQube — Centralized Application Router & Route Mapping (TSX)

import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import AppLayout from '@/shared/components/layout/app-layout';
import MainLoader from '@/shared/components/feedback/main-loader';

// Lazy loaded page components from feature modules
const AuthPage = lazy(() => import('@/features/auth/pages/AuthPage'));
const VerifyEmail = lazy(() => import('@/features/auth/pages/VerifyEmailPage'));
const ConnectToGitHub = lazy(() => import('@/features/auth/pages/ConnectGithubPage'));
const Dashboard = lazy(() => import('@/features/dashboard/pages/DashboardPage'));
const Pipelines = lazy(() => import('@/features/pipelines/pages/PipelinesPage'));
const PipelineRunsPage = lazy(() => import('@/features/pipelines/pages/PipelineRunsPage'));
const CreatePipeline = lazy(() => import('@/features/pipelines/pages/CreatePipelinePage'));
const EvidenceGate = lazy(() => import('@/features/evidence-gate/pages/EvidenceGatePage'));
const RemediationCampaigns = lazy(() => import('@/features/remediation/pages/RemediationCampaignsPage'));
const Scanners = lazy(() => import('@/features/scanners/pages/ScannersPage'));
const AIWorkflows = lazy(() => import('@/features/ai-workflows/pages/AIWorkflowsPage'));
const AIModels = lazy(() => import('@/features/ai-models/pages/AIModelsPage'));
const Repositories = lazy(() => import('@/features/repositories/pages/RepositoriesPage'));
const Vulnerabilities = lazy(() => import('@/features/vulnerabilities/pages/VulnerabilitiesPage'));
const VulnerabilityDetails = lazy(() => import('@/features/vulnerabilities/pages/VulnerabilityDetailsPage'));
const AIRemediation = lazy(() => import('@/features/remediation/pages/AIRemediationPage'));
const RemediationHistory = lazy(() => import('@/features/remediation/pages/RemediationHistoryPage'));
const PullRequests = lazy(() => import('@/features/pull-requests/pages/PullRequestsPage'));
const WebhookLogs = lazy(() => import('@/features/webhooks/pages/WebhookLogsPage'));
const ScanHistory = lazy(() => import('@/features/scans/pages/ScanHistoryPage'));
const Reports = lazy(() => import('@/features/reports/pages/ReportsPage'));
const Notifications = lazy(() => import('@/features/notifications/pages/NotificationsPage'));
const Settings = lazy(() => import('@/features/settings/pages/SettingsPage'));
const CreateQube = lazy(() => import('@/features/qubes/pages/CreateQubePage'));
const ScanQube = lazy(() => import('@/features/qubes/pages/ScanQubePage'));
const UserProfile = lazy(() => import('@/features/github/pages/UserProfilePage'));
const ErrorPage = lazy(() => import('@/core/errors/error-page'));

export function AppRouter() {
  return (
    <Suspense fallback={<MainLoader />}>
      <Routes>
        {/* public auth routes */}
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/connect-github" element={<ConnectToGitHub />} />
        <Route path="/verify-email" element={<VerifyEmail />} />

        {/* Loader testing route */}
        <Route path="/loader" element={<MainLoader />} />

        {/* protected main platform routes wrapped in AppLayout */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/remediation" element={<AIRemediation />} />
          <Route path="/ai-remediation" element={<AIRemediation />} />
          <Route path="/ai-remediation/:vulnId" element={<AIRemediation />} />
          <Route path="/pipelines" element={<Pipelines />} />
          <Route path="/pipelines/create" element={<CreatePipeline />} />
          <Route path="/create-pipeline" element={<CreatePipeline />} />
          <Route path="/pipelines/:pipelineId/runs" element={<PipelineRunsPage />} />
          <Route path="/pipelines/:pipelineId/runs/:runId" element={<PipelineRunsPage />} />
          <Route path="/pipelines/:pipelineId" element={<PipelineRunsPage />} />
          <Route path="/pipeline-runs/:pipelineId" element={<PipelineRunsPage />} />
          <Route path="/pipeline-runs/:pipelineId/runs" element={<PipelineRunsPage />} />
          <Route path="/pipeline-runs/:pipelineId/runs/:runId" element={<PipelineRunsPage />} />
          <Route path="/evidence-gate" element={<EvidenceGate />} />
          <Route path="/evidence-gate/:id" element={<EvidenceGate />} />
          <Route path="/verification/history" element={<EvidenceGate />} />
          <Route path="/verification/regressions" element={<EvidenceGate />} />
          <Route path="/remediation/campaigns" element={<RemediationCampaigns />} />
          <Route path="/remediation/campaigns/:id" element={<RemediationCampaigns />} />
          <Route path="/remediation/candidates" element={<RemediationCampaigns />} />
          <Route path="/remediation/candidates/:id" element={<RemediationCampaigns />} />
          <Route path="/ai-workflows" element={<AIWorkflows />} />
          <Route path="/ai-workflows/:id" element={<AIWorkflows />} />
          <Route path="/ai-models" element={<AIModels />} />
          <Route path="/ai-quota" element={<Navigate to="/ai-models" replace />} />
          <Route path="/scanners" element={<Scanners />} />
          <Route path="/scans" element={<Scanners />} />
          <Route path="/scans/:scanId" element={<Scanners />} />
          <Route path="/scanner-operations" element={<Scanners />} />
          <Route path="/repositories" element={<Repositories />} />
          <Route path="/repositories/pipelines" element={<Pipelines />} />
          <Route path="/vulnerabilities" element={<Vulnerabilities />} />
          <Route path="/findings-explorer" element={<Navigate to="/vulnerabilities" replace />} />
          <Route path="/vulnerabilities/:id" element={<VulnerabilityDetails />} />
          <Route path="/remediation-history" element={<RemediationHistory />} />
          <Route path="/pull-requests" element={<PullRequests />} />
          <Route path="/pull-requests/:id" element={<PullRequests />} />
          <Route path="/delivery/history" element={<PullRequests />} />
          <Route path="/observability/logs" element={<ScanHistory />} />
          <Route path="/observability/health" element={<Dashboard />} />
          <Route path="/observability/audit" element={<EvidenceGate />} />
          <Route path="/webhook-logs" element={<WebhookLogs />} />
          <Route path="/scan-history" element={<ScanHistory />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/integrations" element={<Settings />} />
          <Route path="/create-qube" element={<CreateQube />} />
          <Route path="/repositories/import" element={<CreateQube />} />
          <Route path="/manage-qube" element={<Navigate to="/repositories" replace />} />
          <Route path="/manage-qube/:qubeId/scan" element={<ScanQube />} />
          <Route path="/scan-qube" element={<ScanQube />} />
          <Route path="/scan-qube/:qubeId" element={<ScanQube />} />
        </Route>

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <UserProfile />
            </ProtectedRoute>
          }
        />

        {/* fallback 404 route */}
        <Route path="*" element={<ErrorPage />} />
      </Routes>
    </Suspense>
  );
}

export default AppRouter;
