import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';

/** Opening hours, keyed by English day name. An empty array means closed that day. */
export type Hours = Partial<Record<Weekday, { open: string; close: string }[]>>;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/**
 * Plan keys. Renamed from free / featured / premium (see drizzle/migrations/0017_plan_tiers.sql):
 * free → basic, featured (the old middle plan) → plus, premium → featured (the new top plan).
 */
export const TIERS = ['basic', 'plus', 'featured'] as const;
export type Tier = (typeof TIERS)[number];
/** hidden: taken off the site by the admin (the normal alternative to deleting). */
export const STATUSES = ['pending', 'published', 'rejected', 'hidden'] as const;
export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const CLAIM_METHODS = ['email_domain', 'manual'] as const;

/** Google business attributes from the import: group → attribute → yes/no (src/lib/attributes.ts). */
export type ListingAttributes = Record<string, Record<string, boolean>>;

/** Social profiles a listing can link to. Keys and allowed hosts live in src/lib/social.ts. */
export type SocialLinks = Partial<Record<'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'linkedin' | 'x', string>>;

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
};

/**
 * Parents (parent_id null) always have a page. Subcategories get their own page only while
 * `broken_out` is set; see src/lib/category-rules.ts and refreshBreakouts().
 */
export const categories = sqliteTable(
  'categories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    parentId: integer('parent_id').references((): AnySQLiteColumn => categories.id),
    brokenOut: integer('broken_out', { mode: 'boolean' }).notNull().default(false),
    /** Icon key from src/lib/category-icons.ts; null shows the parent's icon (or the default). */
    icon: text('icon'),
  },
  (t) => [index('categories_parent_idx').on(t.parentId)],
);

/** Import mapping: a source category name (lower-cased, e.g. "sushi restaurant") → our category. */
export const categoryAliases = sqliteTable('category_aliases', {
  alias: text('alias').primaryKey(),
  categoryId: integer('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
});

/** Source categories the importer could not map, for admin review. Rows with them were not imported. */
export const importUnmapped = sqliteTable('import_unmapped', {
  sourceCategory: text('source_category').primaryKey(),
  rows: integer('rows').notNull().default(0),
  example: text('example'),
  lastSeen: integer('last_seen', { mode: 'timestamp' }),
});

export const towns = sqliteTable('towns', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  state: text('state').notNull(),
});

export const listings = sqliteTable(
  'listings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    // Null only on a pending owner submission that suggests a new category or town.
    // Approval sets both; public queries inner-join, so null rows never show.
    categoryId: integer('category_id').references(() => categories.id),
    townId: integer('town_id').references(() => towns.id),
    suggestedCategory: text('suggested_category'),
    suggestedTown: text('suggested_town'),
    address: text('address'),
    phone: text('phone'),
    website: text('website'),
    email: text('email'),
    description: text('description'),
    hours: text('hours', { mode: 'json' }).$type<Hours>(),
    /** Paid plans only on the public site. Kept when a listing drops to Basic. */
    /** Unused since 0021 moved it into `social`. Kept so a link on no known network is not lost. */
    socialUrl: text('social_url'),
    menuUrl: text('menu_url'),
    bookingUrl: text('booking_url'),
    lat: real('lat'),
    lng: real('lng'),
    /** Cover image. Also the logo on cards. Basic listings have this one image. */
    logoR2Key: text('logo_r2_key'),
    /** Up to 3 more photos (Plus and Featured). Hidden on Basic; not deleted on downgrade. */
    photos: text('photos', { mode: 'json' }).$type<string[]>(),
    tier: text('tier', { enum: TIERS }).notNull().default('basic'),
    status: text('status', { enum: STATUSES }).notNull().default('pending'),
    ownerUserId: text('owner_user_id'),
    claimedAt: integer('claimed_at', { mode: 'timestamp' }),
    stripeCustomerId: text('stripe_customer_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    /** Stripe subscription status as of the last webhook (active, past_due, canceled, …). */
    subscriptionStatus: text('subscription_status'),
    currentPeriodEnd: integer('current_period_end', { mode: 'timestamp' }),
    cancelAtPeriodEnd: integer('cancel_at_period_end', { mode: 'boolean' }).notNull().default(false),
    /** The last Checkout session started for this listing. Reused while open, so two tabs can't pay twice. */
    checkoutSessionId: text('checkout_session_id'),
    /** Free Featured plan: last day it shows (YYYY-MM-DD, America/New_York, inclusive). Null = no end. See src/lib/featured-rules.ts. */
    featuredUntil: text('featured_until'),
    /** A paid plan given free by the admin (community groups, LA-366). Stripe syncs never drop below it. */
    compTier: text('comp_tier', { enum: ['plus'] }),
    /** Set when an owner asks for the free community plan; cleared when the admin decides. */
    compRequestedAt: integer('comp_requested_at', { mode: 'timestamp' }),
    compRequestNote: text('comp_request_note'),
    /** Google place id from the import source. Lets the seed script re-run without duplicates. */
    sourcePlaceId: text('source_place_id').unique(),
    /** Social profile links, one per network (see src/lib/social.ts). Paid plans only on the public site. Null = none. */
    social: text('social', { mode: 'json' }).$type<SocialLinks>(),
    /** Google attributes (accessibility, ownership, …) from Outscraper's `about`. Import-only. */
    attributes: text('attributes', { mode: 'json' }).$type<ListingAttributes>(),
    ...timestamps,
  },
  (t) => [
    index('listings_status_tier_idx').on(t.status, t.tier),
    index('listings_category_idx').on(t.categoryId),
    index('listings_town_idx').on(t.townId),
    index('listings_stripe_subscription_idx').on(t.stripeSubscriptionId),
    index('listings_stripe_customer_idx').on(t.stripeCustomerId),
  ],
);

export const AD_PLACEMENTS = ['home_top', 'category_sidebar'] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export const bannerAds = sqliteTable(
  'banner_ads',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Admin-facing label, e.g. advertiser + campaign. */
    name: text('name').notNull().default(''),
    /** Image alt text, read out by screen readers. */
    altText: text('alt_text').notNull().default(''),
    imageR2Key: text('image_r2_key').notNull(),
    linkUrl: text('link_url').notNull(),
    placement: text('placement', { enum: AD_PLACEMENTS }).notNull(),
    startDate: text('start_date').notNull(), // ISO date, YYYY-MM-DD, inclusive, America/New_York
    endDate: text('end_date').notNull(), // inclusive
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [index('banner_ads_placement_idx').on(t.placement, t.active)],
);

/** Daily impression and click counts per ad: one row per ad per day, incremented in place. */
export const adStats = sqliteTable(
  'ad_stats',
  {
    adId: integer('ad_id').notNull().references(() => bannerAds.id, { onDelete: 'cascade' }),
    day: text('day').notNull(), // YYYY-MM-DD, America/New_York
    impressions: integer('impressions').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.adId, t.day] })],
);

/** Ownership claims on existing listings. An email-domain match is approved on creation. */
export const claims = sqliteTable(
  'claims',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    listingId: integer('listing_id').notNull().references(() => listings.id),
    userId: text('user_id').notNull(),
    userEmail: text('user_email').notNull(),
    method: text('method', { enum: CLAIM_METHODS }).notNull(),
    status: text('status', { enum: REVIEW_STATUSES }).notNull().default('pending'),
    message: text('message'),
    reviewedBy: text('reviewed_by'),
    reviewedAt: integer('reviewed_at', { mode: 'timestamp' }),
    ...timestamps,
  },
  (t) => [
    index('claims_status_idx').on(t.status),
    uniqueIndex('claims_one_pending_per_user').on(t.listingId, t.userId).where(sql`status = 'pending'`),
  ],
);

/** Fields an owner may change. Slug, tier, status, and ownership are not editable. */
export type ListingChanges = Partial<
  Pick<
    typeof listings.$inferInsert,
    | 'name'
    | 'categoryId'
    | 'townId'
    | 'address'
    | 'phone'
    | 'website'
    | 'email'
    | 'description'
    | 'hours'
    | 'social'
    | 'menuUrl'
    | 'bookingUrl'
    | 'logoR2Key'
    | 'photos'
  >
>;

/** Owner edits to published listings, held for moderation. One open edit per listing. */
export const pendingEdits = sqliteTable(
  'pending_edits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    listingId: integer('listing_id').notNull().references(() => listings.id),
    userId: text('user_id').notNull(),
    userEmail: text('user_email').notNull(),
    changes: text('changes', { mode: 'json' }).$type<ListingChanges>().notNull(),
    status: text('status', { enum: REVIEW_STATUSES }).notNull().default('pending'),
    reviewNote: text('review_note'),
    reviewedBy: text('reviewed_by'),
    reviewedAt: integer('reviewed_at', { mode: 'timestamp' }),
    ...timestamps,
  },
  (t) => [
    index('pending_edits_status_idx').on(t.status),
    uniqueIndex('pending_edits_one_open_per_listing').on(t.listingId).where(sql`status = 'pending'`),
  ],
);

/** Old listing slugs, so a renamed listing's old URL 301-redirects to the current one. */
export const slugRedirects = sqliteTable('slug_redirects', {
  oldSlug: text('old_slug').primaryKey(),
  listingId: integer('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  createdAt: timestamps.createdAt,
});

/**
 * Category and town slugs no longer in use (renamed, merged, or deleted in admin). A row with a
 * target 301-redirects there; one without (a deleted parent or town) is a 404. The seed and import
 * scripts never re-create a retired slug, so admin changes survive a re-run.
 */
export const retiredSlugs = sqliteTable('retired_slugs', {
  slug: text('slug').primaryKey(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  townId: integer('town_id').references(() => towns.id, { onDelete: 'set null' }),
  createdAt: timestamps.createdAt,
});

/**
 * Who changed a listing, what, and when: admin edits and approved owner edits. No foreign key, so
 * the history survives a deleted listing.
 */
export const listingChanges = sqliteTable(
  'listing_changes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    listingId: integer('listing_id').notNull(),
    userId: text('user_id').notNull(),
    userEmail: text('user_email'),
    /** e.g. "admin edit", "owner edit approved", "created by admin", "deleted". */
    action: text('action').notNull(),
    /** field → [before, after] */
    changes: text('changes', { mode: 'json' }).$type<Record<string, [unknown, unknown]>>().notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [index('listing_changes_listing_idx').on(t.listingId, t.createdAt)],
);

/** What a listing's traffic counts: page views and clicks out to the business. */
export const TRAFFIC_KINDS = ['view', 'website', 'phone', 'email', 'directions', 'social'] as const;
export type TrafficKind = (typeof TRAFFIC_KINDS)[number];

/** Daily traffic per listing: one row per listing, day, and kind, incremented in place. */
export const listingStats = sqliteTable(
  'listing_stats',
  {
    listingId: integer('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    day: text('day').notNull(), // YYYY-MM-DD, America/New_York
    kind: text('kind', { enum: TRAFFIC_KINDS }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.day, t.kind] }), index('listing_stats_day_idx').on(t.day)],
);

export const STORY_STATUSES = ['draft', 'published'] as const;

/**
 * An owner story: an editorial piece about one business, written from an interview with the owner
 * (the AI Interviewer's approved draft, pasted in by the admin). Shown at /stories/<slug> and linked
 * from the listing. Published only with the owner's approval date set (src/lib/story-form.ts).
 */
export const stories = sqliteTable(
  'stories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    listingId: integer('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    /** One or two sentences under the title; also the meta description. */
    summary: text('summary').notNull(),
    /** Plain text. Blank lines separate paragraphs. */
    body: text('body').notNull(),
    pullQuote: text('pull_quote'),
    /** Approved About blurb. When the story goes live it becomes an unclaimed listing's description (LA-361). */
    about: text('about'),
    /** Who was interviewed, as shown on the page, e.g. "Jane Smith, owner". */
    interviewee: text('interviewee'),
    /** Editorial series name (free text until the series is named). */
    series: text('series'),
    status: text('status', { enum: STORY_STATUSES }).notNull().default('draft'),
    /** Day the owner approved this text. Required to publish. */
    ownerApprovedAt: integer('owner_approved_at', { mode: 'timestamp' }),
    /** Set the first time the story is published; kept when it is unpublished and published again. */
    publishedAt: integer('published_at', { mode: 'timestamp' }),
    /** Interview id in the AI Interviewer, for tracing a story back to its transcript. */
    sourceInterviewId: text('source_interview_id'),
    ...timestamps,
  },
  (t) => [index('stories_listing_idx').on(t.listingId), index('stories_status_published_idx').on(t.status, t.publishedAt)],
);

export const POST_KINDS = ['event', 'deal'] as const;
export type PostKind = (typeof POST_KINDS)[number];

/**
 * Events and deals (LA-194, LA-364). Owners on a paid plan submit them for review; the admin can
 * post anything. Visibility rules: livePost() in src/lib/posts.ts.
 */
export const posts = sqliteTable(
  'posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind', { enum: POST_KINDS }).notNull(),
    title: text('title').notNull(),
    details: text('details').notNull(),
    /** YYYY-MM-DD, America/New_York. An event is one day: endDate = startDate. */
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    /** HH:MM, events only. */
    startTime: text('start_time'),
    endTime: text('end_time'),
    venue: text('venue'),
    address: text('address'),
    townId: integer('town_id').notNull().references(() => towns.id),
    listingId: integer('listing_id').references(() => listings.id, { onDelete: 'cascade' }),
    /** Tickets or more information. */
    link: text('link'),
    /** Coupon code or "show this" text, deals only. */
    code: text('code'),
    imageR2Key: text('image_r2_key'),
    status: text('status', { enum: REVIEW_STATUSES }).notNull().default('pending'),
    reviewNote: text('review_note'),
    /** Null: entered by the admin. */
    ownerUserId: text('owner_user_id'),
    /** Admin's pick for the home page. */
    homePick: integer('home_pick', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index('posts_live_idx').on(t.kind, t.status, t.endDate), index('posts_listing_idx').on(t.listingId), index('posts_owner_idx').on(t.ownerUserId, t.createdAt)],
);

/** One row per new event or deal an owner submits. Kept when the post is deleted: the daily limit counts it. */
export const postSubmissions = sqliteTable(
  'post_submissions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: text('user_id').notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [index('post_submissions_user_idx').on(t.userId, t.createdAt)],
);

/** Business owners. An account is made the first time someone enters a code sent to the address (src/lib/signin.ts). */
export const users = sqliteTable('users', {
  id: text('id').primaryKey(), // user_…
  email: text('email').notNull().unique(), // lower-case, verified by the code
  createdAt: timestamps.createdAt,
  lastSignInAt: integer('last_sign_in_at', { mode: 'timestamp' }),
});

/** Sign-in codes sent in the last day. `id` and `code_hash` are hashes, so neither can be used from a copy of this table. */
export const loginCodes = sqliteTable(
  'login_codes',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    ipHash: text('ip_hash').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    createdAt: timestamps.createdAt,
  },
  (t) => [index('login_codes_email_idx').on(t.email, t.createdAt), index('login_codes_ip_idx').on(t.ipHash, t.createdAt)],
);

/** Signed-in browsers. `id` is the hash of the cookie. */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamps.createdAt,
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export type Category = typeof categories.$inferSelect;
export type Town = typeof towns.$inferSelect;
export type Listing = typeof listings.$inferSelect;
export type Claim = typeof claims.$inferSelect;
export type PendingEdit = typeof pendingEdits.$inferSelect;
export type BannerAd = typeof bannerAds.$inferSelect;
export type Story = typeof stories.$inferSelect;
export type Post = typeof posts.$inferSelect;
