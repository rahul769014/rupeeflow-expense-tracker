const ICONS = {
  home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></>,
  transactions: <><path d="M5 7h14m-4-4 4 4-4 4M19 17H5m4-4-4 4 4 4" /></>,
  reports: <><path d="M4 20h16M7 16v-5m5 5V5m5 11V8" /></>,
  budget: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M7 5V3h10v2M7 10h10M7 14h5" /></>,
  goals: <><path d="M12 3v18M3 12h18" /><circle cx="12" cy="12" r="9" /></>,
  guide: <><path d="M9 18h6m-5 3h4m-2-19a7 7 0 0 0-4 12.75c.7.48 1 1.02 1 1.75h6c0-.73.3-1.27 1-1.75A7 7 0 0 0 12 2z" /><path d="M12 6v4m0 3h.01" /></>,
  account: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  payments: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  premium: <><path d="m12 2 3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 9l6-1z" /></>,
  wallet: <><path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2v-3" /><path d="M3 7a3 3 0 0 0 3 3h14v6h-5a3 3 0 0 1 0-6" /><path d="M16 13h.01" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  logout: <><path d="M10 4H5v16h5M13 8l4 4-4 4M8 12h9" /></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
};

export function NavIcon({ name, className = 'h-5 w-5' }) {
  return <svg className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false">{ICONS[name]}</svg>;
}
