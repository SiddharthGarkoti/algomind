import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught render error:', error, info);
    }
  }

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EDEDEF] dark:bg-[#0A0A0B] px-4">
          <div className="max-w-sm w-full rounded-2xl p-6 text-center border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] shadow-xl">
            <h2 className="text-base font-semibold text-gray-900 dark:text-zinc-100 mb-1.5">
              Something went wrong
            </h2>
            <p className="text-xs text-gray-500 dark:text-zinc-400 mb-5">
              This page hit an unexpected error. You can reload or return home.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 h-9 rounded-lg font-medium text-xs text-gray-900 dark:text-zinc-100 border border-black/10 dark:border-white/10 hover:opacity-85 transition-opacity cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 h-9 rounded-lg font-semibold text-xs text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90 transition-opacity cursor-pointer"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
