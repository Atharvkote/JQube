// JQube — Application Master Component (TSX)

import { AppToaster } from '@/shared/components/feedback/AppToaster';
import ErrorBoundary from '@/core/errors/error-boundary';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router/router';

export default function App() {
  return (
    <ErrorBoundary>
      <AppProviders>
        <AppToaster />
        <AppRouter />
      </AppProviders>
    </ErrorBoundary>
  );
}
