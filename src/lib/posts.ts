/** Events and deals: public reads, owner writes, admin writes. */
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { listings, posts, towns, type Post } from '../db/schema';
import { adDay } from './ad-form';
import { userEmails } from './auth';
import { db } from './db';
import { notifyAdmin, notifyOwner } from './email';
import { deleteMedia, uploadImage } from './media';
import { canPost, dateWindow, HOME_DEALS, HOME_EVENTS, MAX_POSTS_PER_DAY, type PostFormValues, type When } from './post-rules';

export const EVENTS_PER_PAGE = 50;
export const MAX_POST_IMAGE_BYTES = 2 * 1024 * 1024;

const fields = {
  post: posts,
  townName: towns.name,
  townSlug: towns.slug,
  listingName: listings.name,
  listingSlug: listings.slug,
};

const query = () =>
  db().select(fields).from(posts).innerJoin(towns, eq(posts.townId, towns.id)).leftJoin(listings, eq(posts.listingId, listings.id));

export type PostRow = Awaited<ReturnType<typeof query>>[number];

/**
 * On the site: approved, not over, and not tied to an unpublished business. An owner's post also
 * needs the business to still be theirs and on a paid plan: a downgrade hides it, upgrading again
 * brings it back. Admin posts (no owner) need neither.
 */
const livePost = (today: string) =>
  and(
    eq(posts.status, 'approved'),
    gte(posts.endDate, today),
    or(isNull(posts.listingId), eq(listings.status, 'published')),
    or(isNull(posts.ownerUserId), and(eq(listings.ownerUserId, posts.ownerUserId), inArray(listings.tier, ['plus', 'featured']))),
  );

const byDate = [asc(posts.startDate), asc(posts.startTime), asc(posts.title)] as const;

export async function liveEvents({ when = 'all', townId, page }: { when?: When; townId?: number; page?: number } = {}): Promise<{ rows: PostRow[]; more: boolean }> {
  const today = adDay();
  const { from, to } = dateWindow(when, today);
  const filters: (SQL | undefined)[] = [livePost(today), eq(posts.kind, 'event'), gte(posts.startDate, from)];
  if (to) filters.push(lte(posts.startDate, to));
  if (townId) filters.push(eq(posts.townId, townId));
  const q = query().where(and(...filters)).orderBy(...byDate, asc(posts.id));
  if (!page) return { rows: await q, more: false };
  // One extra row says whether there is a next page.
  const rows = await q.limit(EVENTS_PER_PAGE + 1).offset((page - 1) * EVENTS_PER_PAGE);
  return { rows: rows.slice(0, EVENTS_PER_PAGE), more: rows.length > EVENTS_PER_PAGE };
}

/** Deals running today, ending soonest first. */
export async function liveDeals(townId?: number, limit = -1): Promise<PostRow[]> {
  const today = adDay();
  return query()
    .where(and(livePost(today), eq(posts.kind, 'deal'), lte(posts.startDate, today), townId ? eq(posts.townId, townId) : undefined))
    .orderBy(asc(posts.endDate), asc(posts.title))
    .limit(limit);
}

/** The home page teaser: this week's events, the admin's picks first, shown in date order. */
export async function homePosts() {
  const today = adDay();
  const { to } = dateWindow('week', today);
  const [events, deals] = await Promise.all([
    query()
      .where(and(livePost(today), eq(posts.kind, 'event'), lte(posts.startDate, to!)))
      .orderBy(desc(posts.homePick), ...byDate)
      .limit(HOME_EVENTS),
    liveDeals(undefined, HOME_DEALS),
  ]);
  events.sort((a, b) => `${a.post.startDate}${a.post.startTime}`.localeCompare(`${b.post.startDate}${b.post.startTime}`));
  return { events, deals };
}

export async function liveEvent(id: number): Promise<PostRow | undefined> {
  return (await query().where(and(livePost(adDay()), eq(posts.kind, 'event'), eq(posts.id, id))).limit(1))[0];
}

/** A listing's current events and deals, for its page. */
export async function listingPosts(listingId: number): Promise<PostRow[]> {
  return query().where(and(livePost(adDay()), eq(posts.listingId, listingId))).orderBy(...byDate).limit(20);
}

/** Businesses this account may post for: its own, live, on a paid plan. */
export async function postableListings(userId: string) {
  return db()
    .select({ id: listings.id, name: listings.name, townId: listings.townId, address: listings.address, tier: listings.tier })
    .from(listings)
    .where(and(eq(listings.ownerUserId, userId), eq(listings.status, 'published'), inArray(listings.tier, ['plus', 'featured'])))
    .orderBy(asc(listings.name));
}

export async function ownerPosts(userId: string): Promise<PostRow[]> {
  return query().where(eq(posts.ownerUserId, userId)).orderBy(desc(posts.startDate), desc(posts.id)).limit(200);
}

export async function getPost(id: number): Promise<PostRow | undefined> {
  if (!Number.isInteger(id)) return undefined;
  return (await query().where(eq(posts.id, id)).limit(1))[0];
}

export type SaveActor = { admin: true } | { admin: false; userId: string };

export interface SaveInput {
  values: PostFormValues;
  listingId: number | null;
  image: FormDataEntryValue | null;
  removeImage: boolean;
  /** Admin only. */
  status?: Post['status'];
  homePick?: boolean;
}

/**
 * Create (existing undefined) or update a post. An owner's save always goes (back) to review.
 * The caller has already checked that the actor may edit `existing`.
 */
export async function savePost(existing: Post | undefined, input: SaveInput, actor: SaveActor): Promise<{ id: number } | { error: string }> {
  const { values, listingId } = input;
  if (!(await db().select({ id: towns.id }).from(towns).where(eq(towns.id, values.townId)).limit(1)).length) return { error: 'Choose a town.' };

  if (!actor.admin) {
    const mine = await postableListings(actor.userId);
    if (!mine.some((l) => l.id === listingId && canPost(l.tier))) return { error: 'Posting events and deals needs a live business on the Plus or Featured plan.' };
  } else if (listingId && !(await db().select({ id: listings.id }).from(listings).where(eq(listings.id, listingId)).limit(1)).length) {
    return { error: 'No business has that id.' };
  }

  // Counted only once the post is about to be made, so a refused form does not use up the day.
  const claimSlot = async () =>
    (
      await db().all(sql`INSERT INTO post_submissions (user_id)
        SELECT ${(actor as { userId: string }).userId}
        WHERE (SELECT count(*) FROM post_submissions WHERE user_id = ${(actor as { userId: string }).userId} AND created_at > unixepoch() - 86400) < ${MAX_POSTS_PER_DAY}
        RETURNING id`)
    ).length > 0;

  const upload = await uploadImage(input.image, 'posts', { maxBytes: MAX_POST_IMAGE_BYTES, label: 'Picture' });
  if (upload.error) return { error: upload.error };
  const imageR2Key = upload.key ?? (input.removeImage ? null : (existing?.imageR2Key ?? null));
  if (!actor.admin && !existing && !(await claimSlot())) {
    await deleteMedia(upload.key);
    return { error: `You can add ${MAX_POSTS_PER_DAY} events and deals a day. Please try again tomorrow.` };
  }

  const row = {
    ...values,
    listingId,
    imageR2Key,
    ...(actor.admin
      ? { status: input.status ?? 'approved', homePick: input.homePick ?? false, reviewNote: null }
      : { status: 'pending' as const, homePick: false, reviewNote: null }),
    updatedAt: new Date(Math.max(Date.now(), existing ? existing.updatedAt.getTime() + 1000 : 0)),
  };

  let id = existing?.id;
  if (existing) await db().update(posts).set(row).where(eq(posts.id, existing.id));
  else {
    const [made] = await db().insert(posts).values({ ...row, ownerUserId: actor.admin ? null : actor.userId }).returning({ id: posts.id });
    id = made!.id;
  }
  if (existing?.imageR2Key && existing.imageR2Key !== imageR2Key) await deleteMedia(existing.imageR2Key);
  // Still waiting: the admin already heard about it.
  if (!actor.admin && existing?.status !== 'pending') {
    notifyAdmin({ subject: `${values.kind === 'event' ? 'Event' : 'Deal'} to review: ${values.title}`, lines: [`An owner sent “${values.title}” for review.`], link: ['Review it', '/admin/posts/'] });
  }
  return { id: id! };
}

export async function deletePost(post: Post) {
  await db().delete(posts).where(eq(posts.id, post.id));
  await deleteMedia(post.imageR2Key);
}

/** Admin queue and upcoming calendar. */
export async function adminPosts() {
  const today = adDay();
  const [pending, upcoming] = await Promise.all([
    query().where(and(eq(posts.status, 'pending'), gte(posts.endDate, today))).orderBy(asc(posts.createdAt)),
    query().where(and(eq(posts.status, 'approved'), gte(posts.endDate, today))).orderBy(...byDate).limit(500),
  ]);
  return { pending, upcoming };
}

export async function pendingPostCount() {
  const [row] = await db().select({ n: count() }).from(posts).where(and(eq(posts.status, 'pending'), gte(posts.endDate, adDay())));
  return row?.n ?? 0;
}

/** Whole seconds of the last change: what the review form says it showed. */
export const postVersion = (p: Pick<Post, 'updatedAt'>) => Math.floor(p.updatedAt.getTime() / 1000);

/**
 * Only a post still waiting, and unchanged since the admin loaded it, is decided: an owner's later
 * edit cannot be approved unseen, and a stale tab cannot undo a newer decision.
 */
export async function reviewPost(id: number, version: number, status: 'approved' | 'rejected', note: string | null) {
  const done = await db()
    .update(posts)
    .set({ status, reviewNote: note, updatedAt: new Date() })
    .where(and(eq(posts.id, id), eq(posts.status, 'pending'), eq(posts.updatedAt, new Date(version * 1000))))
    .returning({ title: posts.title, ownerUserId: posts.ownerUserId });
  const post = done[0];
  if (post?.ownerUserId) {
    notifyOwner((await userEmails([post.ownerUserId])).get(post.ownerUserId), {
      subject: status === 'approved' ? `“${post.title}” is approved` : `About “${post.title}”`,
      lines: [status === 'approved' ? `We approved “${post.title}” for NewportHub.` : `We did not approve “${post.title}”. You can change it and send it again.`, note && `Our note: ${note}`],
      link: ['Open your events and deals', '/account/posts/'],
    });
  }
  return !!post;
}

export async function setHomePick(id: number, homePick: boolean) {
  await db().update(posts).set({ homePick, updatedAt: new Date() }).where(eq(posts.id, id));
}
