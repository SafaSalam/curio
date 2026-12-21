'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';

export function Switch({
  checked,
  onChange,
  label,
  id,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <span className="c-switch">
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span />
    </span>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="c-empty">
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
      {action ? <div style={{ marginTop: 20 }}>{action}</div> : null}
    </div>
  );
}

export function Skeleton({
  height = 16,
  width = '100%',
  style,
}: {
  height?: number | string;
  width?: number | string;
  style?: React.CSSProperties;
}) {
  return <div className="c-skeleton" aria-hidden style={{ height, width, ...style }} />;
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" style={{ display: 'grid', gap: 16, padding: '48px 0' }}>
      <span className="c-sr-only">{label}</span>
      <Skeleton height={14} width="30%" />
      <Skeleton height={44} width="80%" />
      <Skeleton height={18} width="60%" />
      <Skeleton height={220} />
    </div>
  );
}

interface EBState {
  error: Error | null;
}
/** Catches render errors so one broken view never blanks the whole app. */
export class ErrorBoundary extends Component<
  {
    children: ReactNode;
    onError?: (e: Error, info: ErrorInfo) => void;
    fallback?: (e: Error, reset: () => void) => ReactNode;
  },
  EBState
> {
  override state: EBState = { error: null };
  static getDerivedStateFromError(error: Error): EBState {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }
  reset = () => this.setState({ error: null });
  override render() {
    if (this.state.error) {
      return this.props.fallback ? (
        this.props.fallback(this.state.error, this.reset)
      ) : (
        <EmptyState
          title="Something went wrong"
          action={
            <button className="c-btn c-btn--secondary" onClick={this.reset}>
              Try again
            </button>
          }
        >
          This page hit an unexpected error. Your reading progress is saved on this device.
        </EmptyState>
      );
    }
    return this.props.children;
  }
}

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span
      style={{
        fontFamily: 'var(--font-serif)',
        fontWeight: 600,
        fontSize: size,
        letterSpacing: '-0.02em',
        color: 'var(--c-text)',
      }}
    >
      Curio<span style={{ color: 'var(--c-accent)' }}>.</span>
    </span>
  );
}
