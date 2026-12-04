import { redirect } from 'react-router'

import { eq, inArray, or } from 'drizzle-orm'

import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'
import { db } from '~/lib/db/db.server'
import { roomRelations } from '~/lib/db/room.server'
import { group, groupMember } from '~/lib/db/schema'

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

	const memberships = db
		.select({ id: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.userId, session.user.id))
	const myGroups = await db.query.group.findMany({
		where: or(
			eq(group.creatorId, session.user.id),
			inArray(group.id, memberships),
		),
		with: roomRelations,
	})

	return { myGroups, userId: session.user.id }
}

export default function MyRooms({ loaderData }: Route.ComponentProps) {
	const { myGroups, userId } = loaderData

	return (
		<AppShell>
			<div className="container py-6">
				<h1 className="text-3xl font-bold mb-6">My Rooms</h1>
				<MyRoomsList rooms={myGroups} userId={userId} />
			</div>
		</AppShell>
	)
}
