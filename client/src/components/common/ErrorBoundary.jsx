import { Component } from 'react';
import { Button } from './Button.jsx';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-card border border-outline-variant rounded-md p-8 shadow-sm text-center flex flex-col items-center gap-4">
            <span
              className="w-11 h-11 rounded-full bg-expense-container text-on-expense-container flex items-center justify-center"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-title-lg">warning</span>
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              Something went wrong
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              An unexpected display error occurred. Please reload the page to continue.
            </p>
            <Button onClick={() => window.location.reload()}>Reload Page</Button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
