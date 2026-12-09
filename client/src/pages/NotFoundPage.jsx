import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Card } from '../components/common/Card.jsx';

export function NotFoundPage() {
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  return (
    <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <Card padding="lg" className="max-w-md w-full text-center flex flex-col items-center gap-4">
        <span className="w-12 h-12 rounded-full bg-surface-subtle text-on-surface-variant flex items-center justify-center">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            search_off
          </span>
        </span>
        <h1 className="font-headline text-headline-lg text-on-surface">Page Not Found</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          to={isAuthenticated ? '/dashboard' : '/'}
          className="inline-flex items-center justify-center px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change"
        >
          {isAuthenticated ? 'Back to Dashboard' : 'Back to Home'}
        </Link>
      </Card>
    </main>
  );
}
