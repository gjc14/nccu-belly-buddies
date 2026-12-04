import { redirect } from 'react-router'

import { and, asc, eq, ne } from 'drizzle-orm'
import { z } from 'zod'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import {
	countRoomMembers,
	isDiscoverableRoom,
	lockRoom,
} from '~/lib/db/room.server'
import { group, groupMember, restaurant } from '~/lib/db/schema'
import { hasMeetupStarted } from '~/lib/room-time'
import type { ConventionalActionResponse } from '~/lib/utils'

import type { Route } from './+types/group'

const roomForm = z.object({
	groupName: z.string().trim().min(1),
	groupDescription: z.string().trim(),
	restaurantID: z.string().uuid(),
	proposedBudget: z
		.string()
		.trim()
		.transform(value => (value === '' ? null : Number(value)))
		.pipe(z.number().int().min(0).max(2147483647).nullable()),
	foodPreference: z.string().trim(),
	numofPeople: z.coerce.number().int().min(2).max(20),
	startTime: z
		.string()
		.transform(value =>
			/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
				? `${value}:00+08:00`
				: value,
		)
		.pipe(z.string().datetime({ offset: true }))
		.pipe(z.coerce.date()),
	spokenLanguage: z.string().trim(),
})

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	const { method } = request
	const groupId = params.id
	const userId = session.user.id
	if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
		throw new Response(null, {
			status: 405,
			headers: { Allow: 'GET, POST, PUT, PATCH, DELETE' },
		})
	}
	if (method !== 'POST' && !z.string().uuid().safeParse(groupId).success) {
		return { err: '無效的房間 ID' }
	}

	const form = await request.formData()
	if (method === 'DELETE' || method === 'PATCH') {
		return db.transaction(async tx => {
			const room = await lockRoom(tx, groupId)
			if (!room) return { err: '找不到房間' }
			// Ownership is canonical: legacy membership roles could be self-assigned.
			if (room.creatorId !== userId) return { err: '只有房主可以管理此房間' }

			const intent = form.get('action')
			if (method === 'PATCH') {
				if (intent !== 'close' && intent !== 'reopen')
					return { err: '不支援的招募操作' }
				if (hasMeetupStarted(room.startTime, new Date())) {
					return { err: '已到飯局開始時間，不能再變更招募狀態' }
				}
				if (!['active', 'full', 'closed'].includes(room.status)) {
					return { err: '這個飯局不能變更招募狀態' }
				}

				let status = 'closed'
				if (intent === 'reopen') {
					const memberCount = await countRoomMembers(tx, groupId)
					status = memberCount >= room.numofPeople ? 'full' : 'active'
				}
				if (status !== room.status) {
					await tx.update(group).set({ status }).where(eq(group.id, groupId))
				}
				return {
					msg:
						intent === 'close' ? '已暫停招募，現有成員不受影響' : '已恢復招募',
				}
			}

			if (intent === 'delete') {
				await tx.delete(group).where(eq(group.id, groupId))
				return { msg: '群組已刪除' }
			}
			if (intent !== 'assign') return { err: '不支援的房間操作' }

			const requestedOwner = form.get('newAdminId')
			if (requestedOwner !== null && typeof requestedOwner !== 'string') {
				return { err: '無效的房主人選' }
			}
			const successor = await tx.query.groupMember.findFirst({
				where: and(
					eq(groupMember.groupId, groupId),
					ne(groupMember.userId, userId),
					requestedOwner ? eq(groupMember.userId, requestedOwner) : undefined,
				),
				orderBy: [asc(groupMember.createdAt), asc(groupMember.userId)],
			})
			if (!successor) return { err: '找不到可接任的成員' }

			await tx
				.update(groupMember)
				.set({ role: 'Admin' })
				.where(
					and(
						eq(groupMember.groupId, groupId),
						eq(groupMember.userId, successor.userId),
					),
				)
			await tx
				.delete(groupMember)
				.where(
					and(eq(groupMember.groupId, groupId), eq(groupMember.userId, userId)),
				)
			const memberCount = await countRoomMembers(tx, groupId)
			await tx
				.update(group)
				.set({
					creatorId: successor.userId,
					status:
						room.status === 'full' && memberCount < room.numofPeople
							? 'active'
							: room.status,
				})
				.where(eq(group.id, groupId))
			return { msg: '房主已轉移', data: { newAdminAssigned: successor.userId } }
		})
	}

	const parsed = roomForm.safeParse(Object.fromEntries(form))
	if (!parsed.success) return { err: '請檢查餐廳、日期、預算與人數是否正確' }

	const fields = parsed.data
	const values = {
		name: fields.groupName,
		description: fields.groupDescription,
		restaurantID: fields.restaurantID,
		proposedBudget: fields.proposedBudget,
		foodPreference: fields.foodPreference,
		numofPeople: fields.numofPeople,
		startTime: fields.startTime,
		spokenLanguage: fields.spokenLanguage,
	}

	return db.transaction(async tx => {
		// Lock the selected restaurant before the room, matching restaurant removal.
		const [selectedRestaurant] = await tx
			.select({ id: restaurant.id })
			.from(restaurant)
			.where(eq(restaurant.id, values.restaurantID))
			.for('key share')
		if (!selectedRestaurant) return { err: '找不到所選的餐廳' }

		if (method === 'POST') {
			if (hasMeetupStarted(values.startTime, new Date())) {
				return { err: '新飯局的開始時間必須晚於現在' }
			}
			const [room] = await tx
				.insert(group)
				.values({ ...values, creatorId: userId })
				.returning()
			const [admin] = await tx
				.insert(groupMember)
				.values({ groupId: room.id, userId, role: 'Admin' })
				.returning()
			return { msg: '群組已建立', data: { group: room, admin } }
		}

		const room = await lockRoom(tx, groupId)
		if (!room) return { err: '找不到房間' }
		if (room.creatorId !== userId) return { err: '只有房主可以編輯此房間' }

		// The edit form returns minute precision. Preserve the original time when unchanged.
		const originalTime = room.startTime
		const unchangedTime =
			originalTime !== null &&
			Math.floor(originalTime.getTime() / 60_000) ===
				Math.floor(values.startTime.getTime() / 60_000)
		if (!unchangedTime && hasMeetupStarted(values.startTime, new Date())) {
			return { err: '新的開始時間必須晚於現在' }
		}
		const memberCount = await countRoomMembers(tx, groupId)
		if (values.numofPeople < memberCount)
			return { err: '人數上限不能低於目前成員數' }
		const status =
			room.status === 'active' || room.status === 'full'
				? memberCount >= values.numofPeople
					? 'full'
					: 'active'
				: room.status
		const [updated] = await tx
			.update(group)
			.set({
				...values,
				startTime: unchangedTime ? originalTime : values.startTime,
				status,
			})
			.where(eq(group.id, groupId))
			.returning()
		return { msg: '群組已更新', data: updated }
	})
}

export async function loader({ request, params }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	if (params.id === 'all') {
		const activeGroups = await db.query.group.findMany({
			where: isDiscoverableRoom,
		})
		return { activeGroups }
	}
	if (!z.string().uuid().safeParse(params.id).success)
		throw new Response(null, { status: 404 })

	const room = await db.query.group.findFirst({
		where: eq(group.id, params.id),
	})
	if (!room) throw new Response(null, { status: 404 })
	return { group: room }
}
