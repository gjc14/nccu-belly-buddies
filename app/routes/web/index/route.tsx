import { redirect } from 'react-router'

import { and, eq, inArray } from 'drizzle-orm'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import { isDiscoverableRoom, roomRelations } from '~/lib/db/room.server'
import { rating } from '~/lib/db/schema'

import type { Route } from './+types/route'
import { AppShell } from './components/app-shell'
import { RoomList } from './components/room-list'

export async function loader({ request }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	const activeGroups = await db.query.group.findMany({
		where: isDiscoverableRoom,
		with: roomRelations,
	})
	const restaurantIds = [
		...new Set(
			activeGroups.flatMap(room =>
				room.restaurantID ? [room.restaurantID] : [],
			),
		),
	]
	const ratings = restaurantIds.length
		? await db.query.rating.findMany({
				where: and(
					eq(rating.userId, session.user.id),
					inArray(rating.restaurantId, restaurantIds),
				),
				columns: { restaurantId: true, score: true },
			})
		: []

	return {
		activeGroups,
		userId: session.user.id,
		restaurantRatings: Object.fromEntries(
			ratings.map(item => [item.restaurantId, item.score]),
		),
	}
}

export default function Index({ loaderData }: Route.ComponentProps) {
	const { activeGroups, userId, restaurantRatings } = loaderData

	return (
		<AppShell>
			<div className="container py-6">
				<h1 className="text-3xl font-bold mb-2">Belly Buddy｜一起找飯友</h1>
				<p className="text-muted-foreground mb-6">
					看看目前的揪團房間，找到想一起吃飯的夥伴。
				</p>
				<RoomList
					groups={activeGroups}
					userId={userId}
					restaurantRatings={restaurantRatings}
				/>
			</div>
		</AppShell>
	)
}
