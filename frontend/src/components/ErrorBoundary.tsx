import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unknown runtime error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[UniMation ErrorBoundary]', error, info.componentStack);
  }

  handleReset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 h-full w-full items-center justify-center bg-[#0B0D12] p-6">
          <div className="max-w-md rounded-xl border border-[#F59E0B]/50 bg-[#141821] p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-semibold text-white">
              {this.props.fallbackTitle ?? '3D Viewport Runtime Error'}
            </h2>
            <p className="mt-2 rounded border border-[#232936] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-amber-200 break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#0B0D12] hover:bg-[#33ECFF] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Viewport
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
