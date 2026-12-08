import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(_error: Error): State {
    return { hasError: true, message: 'حصلت مشكلة غير متوقعة في VYBE. حاول تاني.' };
  }

  componentDidCatch(error: Error) {
    console.error('VYBE ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      const readable = (() => { try { return localStorage.getItem('vybe_lang') === 'ar' ? 'حصلت مشكلة غير متوقعة في VYBE. حاول تاني.' : 'Something went wrong in VYBE. Please try again.'; } catch { return 'حصلت مشكلة غير متوقعة في VYBE. حاول تاني.'; } })();
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#070B19] p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Something interrupted VYBE
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 break-words">
              {readable}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
