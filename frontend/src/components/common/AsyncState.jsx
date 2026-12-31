export default function AsyncState({
  loading = false,
  error = null,
  empty = false,
  loadingText = 'Loading...',
  emptyTitle = 'Nothing here yet',
  emptyDescription = '',
  onRetry = null,
  children = null,
}) {
  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center py-12 px-4 text-center"
      >
        <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-gray-500 dark:text-gray-400">{loadingText}</p>
      </div>
    );
  }

  if (error) {
    const message = typeof error === 'string' ? error : error?.detail || 'Something went wrong.';
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-500/20 bg-red-500/5 p-6 text-center max-w-md mx-auto my-6"
      >
        <p className="text-sm font-medium text-red-600 dark:text-red-400 mb-3">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 transition-colors cursor-pointer"
          >
            Try Again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="py-12 px-4 text-center">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{emptyTitle}</p>
        {emptyDescription && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{emptyDescription}</p>
        )}
      </div>
    );
  }

  return children;
}
