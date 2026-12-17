import React from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع في الاتصال بقاعدة البيانات.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendlyMsg = 'حدث خطأ تقني غير متوقع أثناء تحميل البيانات.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) {
          friendlyMsg = `تنبيه قاعدة البيانات: ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-[#0B111A] p-6 text-slate-100"
        >
          <div className="max-w-md w-full rounded-xl border border-red-700/60 bg-[#131C29] p-6 text-center space-y-4">
            <AlertOctagon className="mx-auto h-10 w-10 text-red-400" />
            <h2 className="font-display text-lg font-bold text-white">تعذر إتمام العملية</h2>
            <p className="text-xs leading-relaxed text-slate-300">{friendlyMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#007229] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008b3d] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة تحميل المنصة</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
