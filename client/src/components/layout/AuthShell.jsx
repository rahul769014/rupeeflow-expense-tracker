import workspaceImg from '../../assets/screen.jpeg';
import { Card } from '../common/Card.jsx';
import { BrandLogo } from './BrandLogo.jsx';

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <main className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Left Visual Panel (Desktop) */}
      <section
        aria-label="RupeeFlow overview"
        className="relative hidden lg:flex lg:w-1/2 min-h-screen bg-on-surface overflow-hidden flex-col justify-end p-10"
      >
        <img
          src={workspaceImg}
          alt="Sunlit minimalist wooden workspace with a laptop, teal notebook, and ceramic coffee mug"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-on-surface via-on-surface/60 to-transparent" />

        <div className="relative z-10 max-w-md flex flex-col gap-3">
          <BrandLogo size="lg" darkText />
          <h2 className="font-headline text-headline-lg text-on-primary text-balance">
            Every rupee accounted for, effortlessly.
          </h2>
          <p className="font-body text-body-md text-surface-subtle text-pretty">
            Track daily expenses, monitor monthly cash flow, and understand where your money goes
            in one crisp workspace.
          </p>
        </div>
      </section>

      {/* Right Auth Card Panel */}
      <section className="flex-1 flex items-center justify-center p-3 sm:p-8 bg-surface min-h-screen">
        <Card padding="lg" className="w-full max-w-md flex flex-col gap-5 sm:gap-6 p-5 sm:p-8">
          <header className="flex flex-col items-center text-center gap-4">
            <BrandLogo size="lg" />
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
                {title}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">{subtitle}</p>
            </div>
          </header>

          {children}

          {footer && <footer className="text-center pt-3 border-t border-outline-variant">{footer}</footer>}
        </Card>
      </section>
    </main>
  );
}
