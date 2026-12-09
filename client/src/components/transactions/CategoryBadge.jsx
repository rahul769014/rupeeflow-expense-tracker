import { getCategoryStyle } from '../../utils/categoryStyles.js';

export function CategoryBadge({ category, className = '' }) {
  const { badgeClass } = getCategoryStyle(category);
  const label = category?.name || 'Uncategorized';

  return (
    <span
      className={[
        'inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md whitespace-nowrap',
        badgeClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {label}
    </span>
  );
}
