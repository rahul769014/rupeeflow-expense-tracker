import { useEffect, useState } from 'react';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
export const PRO_SUBSCRIPTION_DAYS = 30;

/**
 * Formats remaining subscription time from proExpiresAt into days, hours, minutes, and flags.
 * @param {string | Date | null | undefined} proExpiresAt
 * @param {number} [nowMs]
 */
export function getSubscriptionRemaining(proExpiresAt, nowMs = Date.now()) {
  if (!proExpiresAt) {
    return {
      hasExpiry: false,
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      daysRemaining: 0,
      isExpired: false,
      shortLabel: '',
      countdownText: '',
    };
  }

  const expiresMs = new Date(proExpiresAt).getTime();
  if (Number.isNaN(expiresMs)) {
    return {
      hasExpiry: false,
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      daysRemaining: 0,
      isExpired: false,
      shortLabel: '',
      countdownText: '',
    };
  }

  const remainingMs = Math.max(0, expiresMs - nowMs);
  const isExpired = remainingMs <= 0;
  const daysRemaining = isExpired ? 0 : Math.max(1, Math.ceil(remainingMs / MS_PER_DAY));
  const days = Math.floor(remainingMs / MS_PER_DAY);
  const hours = Math.floor((remainingMs % MS_PER_DAY) / MS_PER_HOUR);
  const minutes = Math.floor((remainingMs % MS_PER_HOUR) / MS_PER_MINUTE);

  const shortLabel = isExpired ? 'Expired' : `${daysRemaining}d left`;
  const countdownText = isExpired
    ? 'Expired'
    : `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m left`;

  return {
    hasExpiry: true,
    remainingMs,
    days,
    hours,
    minutes,
    daysRemaining,
    isExpired,
    shortLabel,
    countdownText,
  };
}

/**
 * Live 1-minute ticking countdown hook for RupeeFlow Pro subscription expiry.
 * @param {string | Date | null | undefined} proExpiresAt
 * @param {boolean} [enabled=true]
 */
export function useSubscriptionTimer(proExpiresAt, enabled = true) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    if (!enabled || !proExpiresAt) return undefined;

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, MS_PER_MINUTE);

    return () => window.clearInterval(timer);
  }, [proExpiresAt, enabled]);

  return getSubscriptionRemaining(proExpiresAt, nowMs);
}
