import { NavIcon } from './NavIcon.jsx';

export function BrandLogo({ size = 'md', darkText = false }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span className={`${size === 'lg' ? 'h-11 w-11' : 'h-10 w-10'} rounded-xl bg-primary text-on-primary flex items-center justify-center shadow-sm shrink-0`}>
        <NavIcon name="wallet" className="h-6 w-6" />
      </span>
      <span className={`font-headline text-title-lg tracking-tight ${darkText ? 'text-on-primary' : 'text-on-surface'}`}>RupeeFlow</span>
    </span>
  );
}
