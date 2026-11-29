import { and, eq, isNotNull, lt } from 'drizzle-orm';
import { listingChanges, listings } from '../db/schema';
import { adDay } from './ad-form';
import { hasLiveSubscription } from './billing';
import { db } from './db';
import { freeFeaturedEnded } from './featured-rules';
import { withGrant } from './plans';

/**
 * Put free Featured listings whose last day has passed back on the Basic plan. Runs from the daily
 * Cron Trigger (src/worker.ts). Paid listings are never touched: Stripe owns their plan. Each change
 * is logged in listing_changes as "free featured ended". Returns how many listings changed.
 */
export async function endFreeFeatured(today = adDay()): Promise<number> {
  const due = await db()
    .select({ id: listings.id, tier: listings.tier, featuredUntil: listings.featuredUntil, compTier: listings.compTier, stripeSubscriptionId: listings.stripeSubscriptionId, subscriptionStatus: listings.subscriptionStatus })
    .from(listings)
    .where(and(eq(listings.tier, 'featured'), isNotNull(listings.featuredUntil), lt(listings.featuredUntil, today)));
  let changed = 0;
  for (const l of due) {
    if (!freeFeaturedEnded({ ...l, liveSubscription: hasLiveSubscription(l) }, today)) continue;
    const next = withGrant('basic', l.compTier);
    // Conditional on the row being unchanged since the select, so an admin edit or Stripe event in between wins.
    const done = await db()
      .update(listings)
      .set({ tier: next, featuredUntil: null, updatedAt: new Date() })
      .where(and(eq(listings.id, l.id), eq(listings.tier, 'featured'), eq(listings.featuredUntil, l.featuredUntil!)))
      .returning({ id: listings.id });
    if (!done.length) continue;
    await db().insert(listingChanges).values({
      listingId: l.id, userId: 'system', action: 'free featured ended',
      changes: { tier: ['featured', next], featuredUntil: [l.featuredUntil, null] },
    });
    changed++;
  }
  return changed;
}
