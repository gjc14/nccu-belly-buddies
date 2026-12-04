import { redirect } from 'react-router'

import { and, eq, inArray, ne, or } from 'drizzle-orm'

import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'
import { db } from '~/lib/db/db.server'
import { roomRelations } from '~/lib/db/room.server'
import { group, groupMember, user } from '~/lib/db/schema'

import { AppShell } from '../index/components/app-shell'
import { MyRoomsList } from '../index/components/my-rooms-list'
import type { Route } from './+types/route'

export async function loader({ request }: Route.LoaderArgs) {
	const session = await auth.api.getSession({
		headers: request.headers,
	})

	if (!session || !session.user) {
		throw redirect(signInPath(request))
	}

	const userId = session.user.id
	const memberships = db
		.select({ id: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.userId, userId))
	const myGroups = await db.query.group.findMany({
		where: or(eq(group.creatorId, userId), inArray(group.id, memberships)),
		with: roomRelations,
	})

	const ownedRoomIds = myGroups
		.filter(room => room.creatorId === userId)
		.map(room => room.id)
	const transferCandidates = ownedRoomIds.length
		? await db
				.selectDistinct({
					roomId: groupMember.groupId,
					userId: user.id,
					name: user.name,
				})
				.from(groupMember)
				.innerJoin(group, eq(group.id, groupMember.groupId))
				.innerJoin(user, eq(user.id, groupMember.userId))
				.where(
					and(
						inArray(group.id, ownedRoomIds),
						eq(group.creatorId, userId),
						ne(user.id, userId),
					),
				)
				.orderBy(user.name, user.id)
		: []

	return { myGroups, userId, transferCandidates, checkedAt: new Date() }
}

export default function MyRooms({ loaderData }: Route.ComponentProps) {
	const { myGroups, userId, transferCandidates, checkedAt } = loaderData

	return (
		<AppShell>
			<div className="container py-6">
				<h1 className="text-3xl font-bold mb-6">My Rooms</h1>
				<MyRoomsList
					rooms={myGroups}
					userId={userId}
					transferCandidates={transferCandidates}
					checkedAt={checkedAt}
				/>
			</div>
		</AppShell>
	)
}
