import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('MIZAN render error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        dir="rtl"
        className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 bg-[#0B0F14] px-6 text-center text-[#F1F5F9]"
      >
        <h1 className="text-lg font-semibold text-[#E5B869]">حدث خلل غير متوقع</h1>
        <p className="max-w-xs text-sm leading-relaxed text-[#94A3B8]">
          بياناتك محفوظة على جهازك ولم تتأثر. أعد تحميل التطبيق للمتابعة.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[44px] rounded-xl bg-[#2DD4BF] px-6 text-sm font-semibold text-[#0B0F14]"
        >
          إعادة التحميل
        </button>
      </div>
    );
  }
}
