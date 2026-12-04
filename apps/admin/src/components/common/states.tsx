import { AlertTriangleIcon, InboxIcon, LockIcon, type LucideIcon } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Toaster as Sonner } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon = InboxIcon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-14 text-center', className)}>
      <span className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="text-base font-semibold">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Error state for a failed query. 403 shows the no-permission state instead. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  if (error instanceof ApiError && error.status === 403) {
    return (
      <EmptyState
        className={className}
        icon={LockIcon}
        title="You don't have access to this"
        description="Ask a super admin to give your role the permission it needs."
      />
    );
  }
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  const offline = /failed to fetch|networkerror|load failed/i.test(message);
  return (
    <EmptyState
      className={className}
      icon={AlertTriangleIcon}
      title={offline ? "Can't reach the server" : "Couldn't load this"}
      description={
        <>
          {offline ? 'Check your connection; an idle server can take a minute to wake up.' : message}
          {error instanceof ApiError && error.requestId ? (
            <span className="mt-1 block text-xs">Request ID: {error.requestId}</span>
          ) : null}
        </>
      }
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : undefined
      }
    />
  );
}

export function NoPermission() {
  return (
    <EmptyState
      icon={LockIcon}
      title="You don't have access to this page"
      description="Ask a super admin to give your role the permission it needs."
    />
  );
}

/**
 * Catches render errors so one broken page doesn't blank the whole console.
 * Give it `key={pathname}` so navigating away resets it.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <EmptyState
        icon={AlertTriangleIcon}
        title="This page hit an error"
        description={this.state.error.message}
        action={
          <Button variant="outline" size="sm" onClick={() => this.setState({ error: null })}>
            Reload page
          </Button>
        }
      />
    );
  }
}

export function Toaster() {
  const theme = useTheme();
  return <Sonner theme={theme} position="bottom-right" richColors closeButton />;
}

/** Wraps a page that still uses the legacy stylesheet (plan D14, removed in P7). */
export function LegacyPage({ children }: { children: ReactNode }) {
  return <div className="legacy rounded-xl">{children}</div>;
}
