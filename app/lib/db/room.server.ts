import {
	and,
	countDistinct,
	eq,
	gt,
	inArray,
	isNull,
	or,
	sql,
} from 'drizzle-orm'

import type { TransactionType } from './db.server'
import { group, groupMember } from './schema/group'

export const roomRelations = {
	restaurant: true,
	creator: { columns: { name: true, image: true } },
	groupMembers: { columns: { userId: true } },
} as const

export async function lockRoom(tx: TransactionType, id: string) {
	// All changes to ownership, capacity, and membership serialize on this row.
	const [room] = await tx
		.select()
		.from(group)
		.where(eq(group.id, id))
		.for('update')
	return room
}

export async function countRoomMembers(tx: TransactionType, id: string) {
	// Existing databases may contain duplicate memberships from older code.
	const [result] = await tx
		.select({ total: countDistinct(groupMember.userId) })
		.from(groupMember)
		.where(eq(groupMember.groupId, id))
	return result.total
}

export function isDiscoverableRoom(
	room: Pick<typeof group, 'id' | 'status' | 'numofPeople' | 'startTime'>,
) {
	// Interpret stale legacy "full" flags using actual membership.
	return and(
		inArray(room.status, ['active', 'full']),
		or(isNull(room.startTime), gt(room.startTime, new Date())),
		sql`(select count(distinct ${sql.identifier(groupMember.userId.name)}) from ${groupMember}
			where ${sql.identifier(groupMember.groupId.name)} = ${room.id}) < ${room.numofPeople}`,
	)
}
