import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/layout/BrandLogo.jsx';

export function LandingPage() {
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-20 bg-surface-card border-b border-outline-variant px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <Link
            to="/"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            <BrandLogo />
          </Link>

          <nav aria-label="Site navigation" className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change shadow-sm font-label text-label-lg"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded bg-surface-card text-on-surface border border-outline-variant hover:bg-surface-subtle transition-colors duration-state-change font-label text-label-lg"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change shadow-sm font-label text-label-lg"
                >
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main Hero & Product Showcase */}
      <main className="flex-1 flex flex-col">
        <section className="px-4 sm:px-8 pt-14 pb-12 sm:pt-20 sm:pb-16 max-w-6xl mx-auto w-full flex flex-col items-center gap-12">
          {/* Hero Copy */}
          <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-5">
            <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">
              Manage Your Expenses, <span className="text-primary">Control Your Money</span>
            </h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty max-w-xl">
              Record income and daily expenses in rupees, organize your transaction history, and
              monitor monthly cash flow in one crisp personal finance workspace.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change shadow-sm font-label text-label-lg"
              >
                <span>{isAuthenticated ? 'Go to Dashboard' : 'Get Started'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-6 py-3 rounded bg-surface-card text-on-surface border border-outline-variant hover:bg-surface-subtle transition-colors duration-state-change font-label text-label-lg"
                >
                  Log In
                </Link>
              )}
            </div>
          </div>

          {/* Framed Dashboard Preview Showcase */}
          <div className="w-full max-w-5xl rounded-md border border-outline-variant bg-surface-card shadow-xl overflow-hidden">
            {/* Mock Browser Chrome */}
            <div className="px-4 py-3 bg-surface border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-outline" />
                <span className="w-2.5 h-2.5 rounded-full bg-outline" />
                <span className="w-2.5 h-2.5 rounded-full bg-outline" />
              </div>
              <span className="font-body text-body-sm text-on-surface-variant">
                app.rupeeflow.in/dashboard
              </span>
              <span className="w-10" />
            </div>

            {/* Embedded App Preview */}
            <div className="flex flex-col md:flex-row bg-surface">
              {/* Mini Sidebar */}
              <div className="hidden md:flex w-48 bg-surface-card border-r border-outline-variant p-4 flex-col justify-between shrink-0">
                <div className="flex flex-col gap-5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded bg-primary text-on-primary flex items-center justify-center">
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        account_balance_wallet
                      </span>
                    </span>
                    <span className="font-headline text-title-md text-on-surface">RupeeFlow</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded bg-primary-container text-on-primary-container">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        dashboard
                      </span>
                      <span className="font-label text-label-md">Dashboard</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded text-on-surface-variant">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        receipt_long
                      </span>
                      <span className="font-label text-label-md">Transactions</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded text-on-surface-variant">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        settings
                      </span>
                      <span className="font-label text-label-md">Settings</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 text-on-surface-variant border-t border-outline-variant pt-3">
                  <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm">
                    AM
                  </span>
                  <span className="font-label text-label-md">Arjun M.</span>
                </div>
              </div>

              {/* Preview Main Area */}
              <div className="flex-1 p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-headline text-title-lg text-on-surface">Hi, Arjun</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      October 2026 financial snapshot
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-md shrink-0">
                    + Add Expense
                  </span>
                </div>

                {/* Preview KPI Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-surface-card rounded-md border border-outline-variant p-4 flex items-center justify-between">
                    <div>
                      <p className="font-body text-body-sm text-on-surface-variant">Total Balance</p>
                      <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                        ₹45,200
                      </p>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        account_balance
                      </span>
                    </span>
                  </div>
                  <div className="bg-surface-card rounded-md border border-outline-variant p-4 flex items-center justify-between">
                    <div>
                      <p className="font-body text-body-sm text-on-surface-variant">Total Income</p>
                      <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                        ₹65,000
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-income-container text-on-income-container font-label text-label-md tabular-nums">
                      +12.4%
                    </span>
                  </div>
                  <div className="bg-surface-card rounded-md border border-outline-variant p-4 flex items-center justify-between">
                    <div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Total Expenses
                      </p>
                      <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                        ₹19,800
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-expense-container text-on-expense-container font-label text-label-md tabular-nums">
                      -4.2%
                    </span>
                  </div>
                </div>

                {/* Preview Charts Split */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 bg-surface-card rounded-md border border-outline-variant p-4 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-headline text-title-md text-on-surface">
                        Monthly Cash Flow
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant">
                          <span className="w-2.5 h-2.5 rounded-sm bg-income inline-block" />
                          Income
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant">
                          <span className="w-2.5 h-2.5 rounded-sm bg-expense inline-block" />
                          Expenses
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-6 gap-3 items-end h-28 pt-2 border-b border-outline-variant">
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '68%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '35%' }} />
                      </div>
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '72%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '30%' }} />
                      </div>
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '75%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '41%' }} />
                      </div>
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '70%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '29%' }} />
                      </div>
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '72%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '26%' }} />
                      </div>
                      <div className="flex items-end justify-center gap-1 h-full">
                        <div className="w-3 bg-income rounded-t-sm" style={{ height: '81%' }} />
                        <div className="w-3 bg-expense rounded-t-sm" style={{ height: '25%' }} />
                      </div>
                    </div>
                  </div>

                  <div className="bg-surface-card rounded-md border border-outline-variant p-4 flex flex-col justify-between gap-3">
                    <span className="font-headline text-title-md text-on-surface">
                      Category Breakdown
                    </span>
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="text-on-surface-variant">Housing/Rent</span>
                        <span className="font-label text-on-surface tabular-nums">73%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: '73%' }} />
                      </div>
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="text-on-surface-variant">Food &amp; Dining</span>
                        <span className="font-label text-on-surface tabular-nums">18%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                        <div className="h-full bg-income rounded-full" style={{ width: '18%' }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Value Props Strip */}
        <section
          aria-label="Key capabilities"
          className="border-t border-outline-variant bg-surface-card px-4 sm:px-8 py-14"
        >
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col gap-2">
              <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  bolt
                </span>
              </span>
              <h2 className="font-headline text-title-lg text-on-surface mt-1">
                Instant Expense Logging
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Record income or expenses in rupees in seconds with organized default categories.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="w-10 h-10 rounded-full bg-income-container text-on-income-container flex items-center justify-center">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  donut_large
                </span>
              </span>
              <h2 className="font-headline text-title-lg text-on-surface mt-1">Visual Cash Flow</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Compare monthly income against spending at a glance to spot trends early.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="w-10 h-10 rounded-full bg-cat-shopping-bg text-cat-shopping-text flex items-center justify-center">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  search
                </span>
              </span>
              <h2 className="font-headline text-title-lg text-on-surface mt-1">
                Searchable Ledger
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Filter transactions by category, payment method, and date range in one unified view.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-outline-variant bg-surface px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-body text-body-sm text-on-surface-variant">
            © 2026 RupeeFlow. Built for personal financial clarity.
          </span>
          <div className="flex items-center gap-6">
            <Link
              to="/register"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
            >
              Register
            </Link>
            <Link
              to="/login"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
            >
              Log In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
