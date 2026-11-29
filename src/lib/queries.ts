import { and, asc, count, desc, eq, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { categories, listings, retiredSlugs, stories, towns, type Category, type Tier } from '../db/schema';
import { categoryLink } from './category-rules';
import { db } from './db';
import { liveDeals, liveEvents } from './posts';
import { eventPath } from './post-rules';
import { slugify } from './slug';

export const PAGE_SIZE = 24;

/** Featured, then Plus, then Basic. The one place paid plans sort ahead of Basic. */
const tierRank = sql<number>`CASE ${listings.tier} WHEN 'featured' THEN 0 WHEN 'plus' THEN 1 ELSE 2 END`;
/** Category pages: Plus and Featured together, then Basic at the bottom. */
const categoryPageRank = sql<number>`CASE WHEN ${listings.tier} = 'basic' THEN 1 ELSE 0 END`;

/** A listing's category's parent (null for listings filed directly under a parent). */
const parentCat = alias(categories, 'parent_cat');

const cardFields = {
  slug: listings.slug,
  name: listings.name,
  address: listings.address,
  phone: listings.phone,
  website: listings.website,
  description: listings.description,
  logoR2Key: listings.logoR2Key,
  tier: listings.tier,
  categoryName: categories.name,
  categorySlug: categories.slug,
  categoryBrokenOut: categories.brokenOut,
  categoryIcon: categories.icon,
  parentName: parentCat.name,
  parentIcon: parentCat.icon,
  parentSlug: parentCat.slug,
  townName: towns.name,
  townSlug: towns.slug,
};

export type ListingCard = {
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  description: string | null;
  logoR2Key: string | null;
  tier: Tier;
  /** The listing's own category (a subcategory, or a parent for "general" listings). */
  categoryName: string;
  categorySlug: string;
  categoryBrokenOut: boolean;
  categoryIcon: string | null;
  parentName: string | null;
  parentIcon: string | null;
  parentSlug: string | null;
  townName: string;
  townSlug: string;
};

/** Label shown on a card ("Pizza") and the page it links to (the parent until the sub breaks out). */
export function cardCategory(l: ListingCard) {
  return {
    label: l.categoryName,
    link: categoryLink({ slug: l.categorySlug, name: l.categoryName, brokenOut: l.categoryBrokenOut, parentSlug: l.parentSlug, parentName: l.parentName }),
  };
}

/** A category filter. A parent includes its subcategories. */
export type CategoryFilter = { id: number; isParent: boolean };
export const filterFor = (c: Pick<Category, 'id' | 'parentId'>): CategoryFilter => ({ id: c.id, isParent: c.parentId === null });

const categoryCondition = (f: CategoryFilter) =>
  f.isParent ? or(eq(listings.categoryId, f.id), eq(categories.parentId, f.id)) : eq(listings.categoryId, f.id);

export interface SearchParams {
  q?: string;
  category?: CategoryFilter;
  townId?: number;
  page?: number;
}

/** Published listings matching the filters. Paid tiers sort first, then by name. */
export async function searchListings({ q, category, townId, page = 1 }: SearchParams) {
  const filters: (SQL | undefined)[] = [eq(listings.status, 'published')];
  if (category) filters.push(categoryCondition(category));
  if (townId) filters.push(eq(listings.townId, townId));
  const term = q?.trim();
  if (term) {
    // Escape LIKE wildcards so user input matches literally.
    const pattern = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(
      or(
        sql`${listings.name} LIKE ${pattern} ESCAPE '\\'`,
        sql`${listings.description} LIKE ${pattern} ESCAPE '\\'`,
        sql`${categories.name} LIKE ${pattern} ESCAPE '\\'`,
        sql`${parentCat.name} LIKE ${pattern} ESCAPE '\\'`,
      ),
    );
  }
  const where = and(...filters);
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;

  const [rows, totals] = await Promise.all([
    db()
      .select(cardFields)
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .innerJoin(towns, eq(listings.townId, towns.id))
      .where(where)
      .orderBy(tierRank, asc(listings.name))
      .limit(PAGE_SIZE)
      .offset(offset),
    db()
      .select({ n: count() })
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .where(where),
  ]);
  return { rows: rows as ListingCard[], total: totals[0]?.n ?? 0 };
}

/**
 * One category page (and category + town). Featured businesses are returned in full for the
 * row at the top; the paged rows are Plus and Featured first, then Basic, by name.
 * Featured businesses are in both places.
 */
export async function categoryPageListings(category: CategoryFilter, townId: number | undefined, page = 1) {
  const filters: (SQL | undefined)[] = [eq(listings.status, 'published'), categoryCondition(category)];
  if (townId) filters.push(eq(listings.townId, townId));
  const where = and(...filters);
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
  const featuredWhere = and(where, eq(listings.tier, 'featured'));

  const [featured, rows, totals] = await Promise.all([
    db()
      .select(cardFields)
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .innerJoin(towns, eq(listings.townId, towns.id))
      .where(featuredWhere)
      .orderBy(asc(listings.name)),
    db()
      .select(cardFields)
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .innerJoin(towns, eq(listings.townId, towns.id))
      .where(where)
      .orderBy(categoryPageRank, asc(listings.name))
      .limit(PAGE_SIZE)
      .offset(offset),
    db()
      .select({ n: count() })
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .where(where),
  ]);
  return { featured: featured as ListingCard[], rows: rows as ListingCard[], total: totals[0]?.n ?? 0 };
}

export interface TreeNode {
  id: number;
  slug: string;
  name: string;
  /** Published listings filed directly in this category. */
  own: number;
  /** Icon key; a subcategory without one shows its parent's (see iconFor). */
  icon: string | null;
}
export interface TreeParent extends TreeNode {
  /** Published listings in the parent and all its subcategories. */
  total: number;
  subs: (TreeNode & { brokenOut: boolean })[];
}

/** All categories as parent → subcategories, with published counts. Parents sorted by name. */
export async function categoryTree(): Promise<TreeParent[]> {
  const rows = await db()
    .select({ id: categories.id, slug: categories.slug, name: categories.name, parentId: categories.parentId, brokenOut: categories.brokenOut, icon: categories.icon, own: count(listings.id) })
    .from(categories)
    .leftJoin(listings, and(eq(listings.categoryId, categories.id), eq(listings.status, 'published')))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));
  const parents = new Map<number, TreeParent>();
  for (const r of rows) if (r.parentId === null) parents.set(r.id, { id: r.id, slug: r.slug, name: r.name, icon: r.icon, own: r.own, total: r.own, subs: [] });
  for (const r of rows) {
    const p = r.parentId === null ? undefined : parents.get(r.parentId);
    if (!p) continue;
    p.subs.push({ id: r.id, slug: r.slug, name: r.name, icon: r.icon, own: r.own, brokenOut: r.brokenOut });
    p.total += r.own;
  }
  return [...parents.values()];
}

/** Ids of parents that have published listings in a town (for the town page's category links). */
export async function parentIdsInTown(townId: number): Promise<Set<number>> {
  const rows = await db()
    .select({ pid: sql<number>`coalesce(${categories.parentId}, ${categories.id})` })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .where(and(eq(listings.status, 'published'), eq(listings.townId, townId)))
    .groupBy(sql`1`);
  return new Set(rows.map((r) => r.pid));
}

export async function allTowns() {
  return db().select().from(towns).orderBy(asc(towns.name));
}

/** A category with its parent (null for a parent). */
export async function getCategory(slug: string) {
  return (
    await db()
      .select({ category: categories, parent: parentCat })
      .from(categories)
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .where(eq(categories.slug, slug))
      .limit(1)
  )[0];
}

/**
 * Where an old category or town slug (renamed, merged, or deleted in admin) points now: the
 * current slug of its target category or town. Both null: retired with nowhere to go (404).
 */
export async function retiredTarget(slug: string) {
  return (
    await db()
      .select({ category: categories.slug, town: towns.slug })
      .from(retiredSlugs)
      .leftJoin(categories, eq(retiredSlugs.categoryId, categories.id))
      .leftJoin(towns, eq(retiredSlugs.townId, towns.id))
      .where(eq(retiredSlugs.slug, slug))
      .limit(1)
  )[0];
}

export async function getTown(slug: string) {
  return (await db().select().from(towns).where(eq(towns.slug, slug)).limit(1))[0];
}

export async function getPublishedListing(slug: string) {
  return (
    await db()
      .select({ listing: listings, category: categories, parent: parentCat, town: towns })
      .from(listings)
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
      .innerJoin(towns, eq(listings.townId, towns.id))
      .where(and(eq(listings.slug, slug), eq(listings.status, 'published')))
      .limit(1)
  )[0];
}

/** Published story fields shown on cards and the story page. Stories show only while their listing is published. */
const storyCardFields = {
  slug: stories.slug,
  title: stories.title,
  summary: stories.summary,
  series: stories.series,
  publishedAt: stories.publishedAt,
  listingName: listings.name,
  listingSlug: listings.slug,
  logoR2Key: listings.logoR2Key,
  townName: towns.name,
};
const storyLive = and(eq(stories.status, 'published'), eq(listings.status, 'published'));

/** Published stories, newest first. */
export async function publishedStories(limit = 100) {
  return db()
    .select(storyCardFields)
    .from(stories)
    .innerJoin(listings, eq(stories.listingId, listings.id))
    .innerJoin(towns, eq(listings.townId, towns.id))
    .where(storyLive)
    .orderBy(desc(stories.publishedAt), desc(stories.id))
    .limit(limit);
}

export async function getPublishedStory(slug: string) {
  return (
    await db()
      .select({ story: stories, listing: listings, town: towns, category: categories })
      .from(stories)
      .innerJoin(listings, eq(stories.listingId, listings.id))
      .innerJoin(towns, eq(listings.townId, towns.id))
      .innerJoin(categories, eq(listings.categoryId, categories.id))
      .where(and(eq(stories.slug, slug), storyLive))
      .limit(1)
  )[0];
}

/** The newest published story about a listing, for the "Read their story" card. */
export async function storyForListing(listingId: number) {
  return (
    await db()
      .select({ slug: stories.slug, title: stories.title, summary: stories.summary })
      .from(stories)
      .where(and(eq(stories.listingId, listingId), eq(stories.status, 'published')))
      .orderBy(desc(stories.publishedAt))
      .limit(1)
  )[0];
}

/**
 * Every indexable URL path with its last-modified time: home, parents, broken-out subcategories,
 * towns, those category × town pairs, and listings. Only pages that have published listings.
 */
export async function sitemapEntries(): Promise<{ path: string; lastmod: Date | null }[]> {
  const rows = await db()
    .select({
      slug: listings.slug,
      lastmod: listings.updatedAt,
      catSlug: categories.slug,
      catBrokenOut: categories.brokenOut,
      parentSlug: parentCat.slug,
      townSlug: towns.slug,
    })
    .from(listings)
    .innerJoin(categories, eq(listings.categoryId, categories.id))
    .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
    .innerJoin(towns, eq(listings.townId, towns.id))
    .where(eq(listings.status, 'published'));

  const pages = new Map<string, Date>();
  const touch = (path: string, d: Date) => {
    const cur = pages.get(path);
    if (!cur || cur < d) pages.set(path, d);
  };
  for (const r of rows) {
    const parent = r.parentSlug ?? r.catSlug;
    touch('/', r.lastmod);
    touch(`/${parent}/`, r.lastmod);
    touch(`/${r.townSlug}/`, r.lastmod);
    touch(`/${parent}/${r.townSlug}/`, r.lastmod);
    if (r.parentSlug && r.catBrokenOut) {
      touch(`/${r.catSlug}/`, r.lastmod);
      touch(`/${r.catSlug}/${r.townSlug}/`, r.lastmod);
    }
    touch(`/listing/${r.slug}`, r.lastmod);
  }
  const storyRows = await db()
    .select({ slug: stories.slug, lastmod: stories.updatedAt })
    .from(stories)
    .innerJoin(listings, eq(stories.listingId, listings.id))
    .where(storyLive);
  for (const s of storyRows) {
    touch('/stories/', s.lastmod);
    touch(`/stories/${s.slug}`, s.lastmod);
  }
  for (const { post } of (await liveEvents()).rows) {
    touch('/events/', post.updatedAt);
    touch(eventPath(post, slugify), post.updatedAt);
  }
  for (const { post } of await liveDeals()) touch('/deals/', post.updatedAt);
  if (!pages.size) return [{ path: '/', lastmod: null }];
  // Home first, then category/town pages, then listings: sitemap order does not matter to crawlers,
  // but it keeps the file readable.
  return [...pages]
    .sort(([a], [b]) => (a === '/' ? -1 : b === '/' ? 1 : Number(a.startsWith('/listing/')) - Number(b.startsWith('/listing/')) || a.localeCompare(b)))
    .map(([path, lastmod]) => ({ path, lastmod }));
}
