export function BrandLogo({ size = 'md', darkText = false }) {
  const boxSize = size === 'lg' ? 'w-10 h-10' : 'w-9 h-9';

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`${boxSize} rounded bg-primary text-on-primary flex items-center justify-center shadow-sm shrink-0`}
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          account_balance_wallet
        </span>
      </span>
      <span
        className={`font-headline text-title-lg ${
          darkText ? 'text-on-primary' : 'text-on-surface'
        }`}
      >
        RupeeFlow
      </span>
    </span>
  );
}
