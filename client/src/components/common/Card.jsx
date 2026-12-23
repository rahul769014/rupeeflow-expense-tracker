export function Card({ className = '', padding = 'md', children, ...rest }) {
  const paddingMap = {
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  return (
    <div
      className={[
        'bg-surface-card rounded-2xl border border-outline-variant shadow-card',
        paddingMap[padding] || paddingMap.md,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}
