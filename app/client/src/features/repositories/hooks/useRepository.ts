import { useContext } from 'react';
import { RepositoryContext, type RepositoryContextValue } from '@/features/repositories/context/repository-context';

const defaultRepositoryContext: RepositoryContextValue = {
  repositories: [],
  gitRepositories: [],
  pullRequests: [],
  webhookLogs: [],
  loading: false,
  triggerScan: async () => {},
  connectGitRepo: () => {},
  disconnectGitRepo: () => {},
  refreshRepositories: async () => {},
};

// hook to consume repository context
export function useRepository(): RepositoryContextValue {
  const context = useContext(RepositoryContext);
  return context || defaultRepositoryContext;
}
export default useRepository;
