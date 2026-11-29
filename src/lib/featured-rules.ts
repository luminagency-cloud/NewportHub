/**
 * Pure rules for the free Featured plan (no runtime imports, so they are unit-testable).
 *
 * Owners whose story is approved get the Featured plan free for FREE_FEATURED_MONTHS (David,
 * 2026-11-27, Linear LA-325). The admin sets the plan by hand; `listings.featured_until` holds the
 * last day it shows (YYYY-MM-DD, America/New_York, inclusive, like banner ad end dates). The daily
 * cron (src/worker.ts) puts the listing back on free the morning after. A listing with a Stripe
 * subscription is paid: Stripe owns its plan and it has no end date.
 */
import type { Listing } from '../db/schema';

export const FREE_FEATURED_MONTHS = 6;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written YYYY-MM-DD. */
export function isDay(s: string): boolean {
  const m = DAY.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === s;
}

/** `day` plus `months`, clamped to the end of a shorter month (Aug 31 + 6 → Feb 28 or 29). */
export function addMonths(day: string, months: number): string {
  const m = DAY.exec(day);
  if (!m) throw new Error(`Not a date: ${day}`);
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1 + months;
  const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, mo, Math.min(Number(m[3]), lastDay))).toISOString().slice(0, 10);
}

/** Default end date for a free Featured plan granted on `today`. */
export const freeFeaturedUntil = (today: string) => addMonths(today, FREE_FEATURED_MONTHS);

/**
 * The featured_until value an admin save writes. `input` is the form field (YYYY-MM-DD or empty).
 * Not featured, or paid through Stripe → null. Featured with no live subscription → the date given,
 * or six months from today when the field is empty.
 */
export function featuredUntilOnSave(o: { tier: Listing['tier']; liveSubscription: boolean; input: string; today: string }): string | null {
  if (o.tier !== 'featured' || o.liveSubscription) return null;
  return o.input || freeFeaturedUntil(o.today);
}

/** True when the daily job should put this listing back on free. */
export function freeFeaturedEnded(l: { tier: Listing['tier']; featuredUntil: string | null; liveSubscription: boolean }, today: string): boolean {
  return l.tier === 'featured' && !!l.featuredUntil && l.featuredUntil < today && !l.liveSubscription;
}
