import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { qubeService } from '@/features/qubes/services/qube.service';
import {
  useQubesQuery,
  useRawFindingsQuery,
  useRawScansQuery,
  useUpdateQubeMutation,
  useDeleteQubeMutation,
} from '@/hooks/queries';

export function useRepositories() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [triggeringQubeId, setTriggeringQubeId] = useState<string | null>(null);

  const {
    data: qubes = [],
    isLoading: qubesLoading,
    refetch: refetchQubes,
  } = useQubesQuery();

  const {
    data: findings = [],
    isLoading: findingsLoading,
    refetch: refetchFindings,
  } = useRawFindingsQuery();

  const {
    data: scans = [],
    isLoading: scansLoading,
    refetch: refetchScans,
  } = useRawScansQuery();

  const updateMutation = useUpdateQubeMutation();
  const deleteMutation = useDeleteQubeMutation();

  const isLoading = qubesLoading || findingsLoading || scansLoading;

  const loadData = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([refetchQubes(), refetchFindings(), refetchScans()]);
    setIsRefreshing(false);
  };

  const [qubeToDelete, setQubeToDelete] = useState<any | null>(null);
  const isDeleting = deleteMutation.isPending;
  const [qubeToEdit, setQubeToEdit] = useState<any | null>(null);
  const [editForm, setEditForm] = useState<{ qubeName: string; description: string }>({
    qubeName: '',
    description: '',
  });
  const isUpdating = updateMutation.isPending;

  const handleUpdateQube = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qubeToEdit) return;
    if (!editForm.qubeName.trim()) {
      toast.error('Qube name cannot be empty');
      return;
    }
    updateMutation.mutate(
      {
        id: qubeToEdit.id,
        data: {
          qubeName: editForm.qubeName.trim(),
          description: editForm.description.trim(),
        },
      },
      {
        onSuccess: () => {
          setQubeToEdit(null);
        },
      }
    );
  };

  const handleDeleteQube = async () => {
    if (!qubeToDelete) return;
    deleteMutation.mutate(qubeToDelete.id, {
      onSuccess: () => {
        setQubeToDelete(null);
      },
      onError: () => {
        setQubeToDelete(null);
      },
    });
  };

  const handleTriggerPipeline = async (qube: any) => {
    setTriggeringQubeId(qube.id);
    try {
      const res = await qubeService.triggerScan(qube.id, {
        branch: qube.targetBranch || qube.defaultBranch || 'main',
      });
      const targetName = qube.qubeName || qube.repoName || qube.fullName || qube.name || 'Repository';
      toast.success(`Pipeline triggered for ${targetName}! Run ID: #${res.jobId || 'NEW'}`);
      navigate(`/pipelines/${res.jobId || ''}`);
    } catch (err: any) {
      console.error('Failed to trigger pipeline scan:', err);
      toast.error(err.response?.data?.message || 'Failed to trigger DevSecOps pipeline');
    } finally {
      setTriggeringQubeId(null);
    }
  };

  const filteredQubes = useMemo(() => {
    return qubes.filter((q) => {
      const query = search.toLowerCase();
      const name = (q.qubeName || q.repoName || q.fullName || q.name || '').toLowerCase();
      const url = (q.githubUrl || q.repositoryUrl || q.cloneUrl || '').toLowerCase();
      const lang = (q.language || '').toLowerCase();
      return !search || name.includes(query) || url.includes(query) || lang.includes(query);
    });
  }, [qubes, search]);

  const totalFindingsCount = findings.length;
  const criticalFindingsCount = findings.filter(
    (f) => (f.severity || '').toUpperCase() === 'CRITICAL'
  ).length;
  const completedScansCount = scans.filter((s) => (s.status || '').toUpperCase() === 'COMPLETED').length;

  return {
    qubes,
    findings,
    search,
    setSearch,
    viewMode,
    setViewMode,
    isRefreshing,
    triggeringQubeId,
    isLoading,
    qubeToDelete,
    setQubeToDelete,
    isDeleting,
    qubeToEdit,
    setQubeToEdit,
    editForm,
    setEditForm,
    isUpdating,
    filteredQubes,
    totalFindingsCount,
    criticalFindingsCount,
    completedScansCount,
    loadData,
    handleUpdateQube,
    handleDeleteQube,
    handleTriggerPipeline,
  };
}
