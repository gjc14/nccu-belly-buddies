import {
	index,
	pgTable,
	text,
	timestamp,
	unique,
	uuid,
} from 'drizzle-orm/pg-core'

import { user } from './auth'

export const report = pgTable(
	'room_report',
	{
		id: uuid('report_id').defaultRandom().primaryKey(),
		// Keep the moderation record even if the room is later removed.
		roomId: uuid('room_id').notNull(),
		roomName: text('room_name').notNull(),
		reporterId: text('reporter_id').references(() => user.id, {
			onDelete: 'set null',
		}),
		reason: text('reason').notNull(),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		resolvedAt: timestamp('resolved_at'),
	},
	table => [
		unique('room_report_room_reporter_key').on(table.roomId, table.reporterId),
		index('room_report_status_idx').on(table.resolvedAt, table.createdAt),
	],
)
