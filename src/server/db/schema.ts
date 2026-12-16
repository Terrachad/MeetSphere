import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at').notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// The four tables below follow the shape Better Auth expects.

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  isAnonymous: boolean('is_anonymous').default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('session_user_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('account_user_idx').on(table.userId)],
);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Request counts per key and window: Better Auth's sign-in limits and our own call-pass limit share it. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

export type MeetingKind = 'instant' | 'scheduled' | 'personal';

export const meeting = pgTable(
  'meeting',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    kind: text('kind').$type<MeetingKind>().notNull(),
    hostId: text('host_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at'),
    /** Everyone but the host waits until the host lets them in. */
    askToJoin: boolean('ask_to_join').notNull().default(false),
    /** Nobody new gets in, not even by asking. */
    locked: boolean('locked').notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    index('meeting_host_idx').on(table.hostId),
    uniqueIndex('meeting_one_personal_room_idx')
      .on(table.hostId)
      .where(sql`${table.kind} = 'personal'`),
  ],
);

/** Who joined which meeting, and when they last did: the list of earlier meetings on Home. */
export const meetingVisit = pgTable(
  'meeting_visit',
  {
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meeting.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    firstJoinedAt: timestamp('first_joined_at').notNull(),
    lastJoinedAt: timestamp('last_joined_at').notNull(),
    /** When a board from xDocs that stays theirs last opened for them in this meeting's call: Home links to it. */
    boardOpenedAt: timestamp('board_opened_at'),
    /** Until when a board xDocs let them into for the call only still opens for them: Home links to it till then. */
    boardUntil: timestamp('board_until'),
  },
  (table) => [
    primaryKey({ columns: [table.meetingId, table.userId] }),
    index('meeting_visit_user_idx').on(table.userId, table.lastJoinedAt),
  ],
);

export type EntryStatus = 'waiting' | 'admitted' | 'refused';

/** Who asked to come into which meeting, and what the host said. Anyone let in can come back while it is locked. */
export const meetingEntry = pgTable(
  'meeting_entry',
  {
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meeting.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<EntryStatus>().notNull(),
    askedAt: timestamp('asked_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.meetingId, table.userId] }),
    index('meeting_entry_status_idx').on(table.meetingId, table.status),
  ],
);

export type RecordingStatus = 'uploading' | 'ready';

export const recording = pgTable(
  'recording',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    meetingCode: text('meeting_code').notNull(),
    objectKey: text('object_key').notNull().unique(),
    bytes: bigint('bytes', { mode: 'number' }).notNull(),
    mimeType: text('mime_type').notNull(),
    durationMs: integer('duration_ms').notNull(),
    status: text('status').$type<RecordingStatus>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('recording_owner_idx').on(table.ownerId)],
);

export const schema = { user, session, account, verification, rateLimit, meeting, meetingVisit, meetingEntry, recording };
