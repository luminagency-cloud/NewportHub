/** Pure rules for events and deals (no runtime imports), so they are unit-testable. */
import type { PostKind } from '../db/schema';
import { isDay } from './featured-rules';

export const HOME_EVENTS = 4;
export const HOME_DEALS = 3;
export const MAX_POSTS_PER_DAY = 10;
export const POST_LABELS: Record<PostKind, { one: string; many: string }> = {
  event: { one: 'Event', many: 'Events' },
  deal: { one: 'Deal', many: 'Deals' },
};

/** Posting events and deals is a paid-plan feature (Plus and Featured). */
export const canPost = (tier: string) => tier === 'plus' || tier === 'featured';

export interface PostFormValues {
  kind: PostKind;
  title: string;
  details: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
  address: string | null;
  townId: number;
  link: string | null;
  code: string | null;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function parsePostForm(form: FormData, kind: PostKind, today: string): { values: PostFormValues; errors: string[] } {
  const get = (k: string, max: number) => String(form.get(k) ?? '').trim().slice(0, max);
  const errors: string[] = [];
  const title = get('title', 120);
  const details = get('details', 2000);
  if (!title) errors.push('Enter a title.');
  if (!details) errors.push('Enter a description.');

  const event = kind === 'event';
  const startDate = get('startDate', 10) || (event ? '' : today);
  const endDate = event ? startDate : get('endDate', 10);
  if (!isDay(startDate)) errors.push(event ? 'Enter the date.' : 'Enter a valid start date.');
  else if (!isDay(endDate)) errors.push('Enter the last day of the deal.');
  else if (endDate < startDate) errors.push('The last day is before the start date.');
  else if (endDate < today) errors.push('That date has passed.');
  else if (endDate > addDays(today, 366)) errors.push('Dates can be up to a year ahead.');

  const startTime = (event && get('startTime', 5)) || null;
  const endTime = (event && get('endTime', 5)) || null;
  if (event && !startTime) errors.push('Enter the start time.');
  if ([startTime, endTime].some((t) => t && !TIME.test(t))) errors.push('Enter times as hours and minutes.');

  const venue = (event && get('venue', 120)) || null;
  if (event && !venue) errors.push('Enter the venue.');

  const townId = Number(get('townId', 12));
  if (!Number.isInteger(townId) || townId <= 0) errors.push('Choose a town.');

  let link: string | null = get('link', 500) || null;
  if (link) {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
    const url = URL.canParse(link) ? new URL(link) : null;
    if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) errors.push('Enter the link as a web address, e.g. https://example.com/tickets.');
  }

  return {
    values: {
      kind, title, details, startDate, endDate, startTime, endTime, venue,
      address: (event && get('address', 200)) || null,
      townId, link,
      code: (!event && get('code', 60)) || null,
    },
    errors,
  };
}

const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "Sat, Dec 5" */
export const formatPostDay = (day: string) => dayFormat.format(new Date(`${day}T12:00:00Z`));

/** "7 PM", "7:30 PM" */
export function formatTime(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

export const timeRange = (start: string | null, end: string | null) =>
  start ? `${formatTime(start)}${end ? ` to ${formatTime(end)}` : ''}` : '';

/** Path of an event's own page. The id identifies it; the words are for people. */
export const eventPath = (p: { id: number; title: string }, slugify: (s: string) => string) =>
  `/events/${p.id}-${slugify(p.title).slice(0, 60).replace(/-+$/, '') || 'event'}`;

/** Ready-to-paste text for the Facebook group. */
export function facebookText(p: { title: string; startDate: string; startTime: string | null; endTime: string | null; venue: string | null; townName: string; details: string }, url: string) {
  return [p.title, [formatPostDay(p.startDate), timeRange(p.startTime, p.endTime)].filter(Boolean).join(', '), [p.venue, p.townName].filter(Boolean).join(', '), '', p.details, '', url].join('\n');
}

/** The event filters on /events/. */
export const WHEN = ['all', 'today', 'week', 'weekend'] as const;
export type When = (typeof WHEN)[number];

/** First and last day (inclusive) for a filter; `to` null = no limit. A weekend is Friday to Sunday. */
export function dateWindow(when: When, today: string): { from: string; to: string | null } {
  if (when === 'today') return { from: today, to: today };
  if (when === 'week') return { from: today, to: addDays(today, 6) };
  if (when === 'weekend') {
    const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 Sunday … 6 Saturday
    const sunday = addDays(today, dow === 0 ? 0 : 7 - dow);
    const friday = addDays(sunday, -2);
    return { from: friday < today ? today : friday, to: sunday };
  }
  return { from: today, to: null };
}
