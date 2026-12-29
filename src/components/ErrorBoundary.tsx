import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
  message: string;
  stack?: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || '未知界面错误',
      stack: error?.stack,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LifeRPG ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-6 text-center"
        style={{ background: 'var(--bg)', color: 'var(--text)' }}
      >
        <div className="card-surface p-6 max-w-sm w-full space-y-4">
          <div className="text-3xl">🛠️</div>
          <h1 className="text-lg font-bold">界面遇到了一个小故障</h1>
          <p className="text-xs break-all" style={{ color: 'var(--text-muted)' }}>
            {this.state.message}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(`${this.state.message}\n${this.state.stack || ''}`).catch(() => {});
              }}
              className="btn-subtle flex-1 py-2.5 text-sm font-medium"
            >
              复制错误日志
            </button>
            <button
              onClick={() => window.location.reload()}
              className="btn-accent flex-1 py-2.5 text-sm font-semibold"
            >
              重新加载
            </button>
          </div>
        </div>
      </div>
    );
  }
}
