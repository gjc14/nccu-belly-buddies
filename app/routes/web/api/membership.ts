import { redirect } from 'react-router'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import { countRoomMembers, lockRoom } from '~/lib/db/room.server'
import { group, groupMember } from '~/lib/db/schema'
import { hasMeetupStarted } from '~/lib/room-time'
import type { ConventionalActionResponse } from '~/lib/utils'

import type { Route } from './+types/membership'

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')
	const { method } = request
	if (method !== 'POST' && method !== 'DELETE') {
		throw new Response(null, {
			status: 405,
			headers: { Allow: 'GET, POST, DELETE' },
		})
	}

	const groupId = params.id
	if (!z.string().uuid().safeParse(groupId).success)
		return { err: '無效的房間 ID' }
	const userId = session.user.id
	const membership = and(
		eq(groupMember.groupId, groupId),
		eq(groupMember.userId, userId),
	)

	return db.transaction(async tx => {
		const room = await lockRoom(tx, groupId)
		if (!room) return { err: '找不到房間' }

		if (method === 'POST') {
			if (hasMeetupStarted(room.startTime, new Date())) {
				return { err: '已到飯局開始時間，不能再加入' }
			}
			const existing = await tx.query.groupMember.findFirst({
				where: membership,
			})
			if (existing) return { err: '你已經加入這個房間了' }
			if (room.status !== 'active' && room.status !== 'full') {
				return { err: '這個房間不開放加入' }
			}

			const memberCount = await countRoomMembers(tx, groupId)
			if (memberCount >= room.numofPeople) {
				if (room.status !== 'full') {
					await tx
						.update(group)
						.set({ status: 'full' })
						.where(eq(group.id, groupId))
				}
				return { err: '房間已滿' }
			}
			await tx.insert(groupMember).values({ groupId, userId })
			await tx
				.update(group)
				.set({
					status: memberCount + 1 >= room.numofPeople ? 'full' : 'active',
				})
				.where(eq(group.id, groupId))
			return { msg: '已加入房間' }
		}

		if (room.creatorId === userId) return { err: '房主須先移交或刪除房間' }
		const removed = await tx
			.delete(groupMember)
			.where(membership)
			.returning({ userId: groupMember.userId })
		if (!removed.length) return { err: '你尚未加入這個房間' }

		if (
			room.status === 'full' &&
			(await countRoomMembers(tx, groupId)) < room.numofPeople
		) {
			await tx
				.update(group)
				.set({ status: 'active' })
				.where(eq(group.id, groupId))
		}
		return { msg: '已退出房間' }
	})
}

export async function loader({ request, params }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')
	if (!z.string().uuid().safeParse(params.id).success)
		throw new Response(null, { status: 404 })

	const [members, userGroups] = await Promise.all([
		db.query.groupMember.findMany({
			where: eq(groupMember.groupId, params.id),
			columns: { userId: true },
			with: { user: { columns: { name: true, image: true } } },
		}),
		db.query.groupMember.findMany({
			where: eq(groupMember.userId, session.user.id),
			with: { group: true },
		}),
	])
	return { api: '成員', id: params.id, members, userGroups }
}
