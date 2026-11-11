import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Accessible render error boundary (FEAT-005). Wraps the main content region so a render
 * crash in any screen surfaces a friendly, recoverable message instead of a white screen.
 * Recovery clears the captured error, letting React attempt to re-render the subtree.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Surface to the console for diagnosis; no PII is logged.
    console.error('Render error captured by ErrorBoundary:', error, info.componentStack);
  }

  handleReset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <section aria-label="error-boundary" role="alert" className="error-boundary">
          <h2>
            <AlertTriangle size={22} />
            Something went wrong
          </h2>
          <p>
            This screen hit an unexpected error and couldn&apos;t be displayed. Your work is
            safe — try again, or switch to another view from the navigation.
          </p>
          <button type="button" onClick={this.handleReset}>
            <RotateCcw size={16} /> Try again
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}
