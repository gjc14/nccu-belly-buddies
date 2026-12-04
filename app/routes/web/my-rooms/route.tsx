import { Link, redirect } from 'react-router'

import {
	and,
	asc,
	desc,
	eq,
	gt,
	inArray,
	isNull,
	lte,
	ne,
	or,
} from 'drizzle-orm'

import { Button } from '~/components/ui/button'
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
	const isPast = new URL(request.url).searchParams.get('view') === 'past'
	const checkedAt = new Date()
	const memberships = db
		.select({ id: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.userId, userId))
	const myGroups = await db.query.group.findMany({
		where: and(
			or(eq(group.creatorId, userId), inArray(group.id, memberships)),
			isPast
				? lte(group.startTime, checkedAt)
				: or(isNull(group.startTime), gt(group.startTime, checkedAt)),
		),
		orderBy: [
			isPast ? desc(group.startTime) : asc(group.startTime),
			asc(group.id),
		],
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

	return { myGroups, userId, transferCandidates, checkedAt, isPast }
}

export default function MyRooms({ loaderData }: Route.ComponentProps) {
	const { myGroups, userId, transferCandidates, checkedAt, isPast } = loaderData

	return (
		<AppShell>
			<div className="container space-y-6 py-6">
				<h1 className="text-3xl font-bold">我的房間</h1>
				<nav aria-label="飯局時間分類" className="flex gap-2">
					<Button variant={!isPast ? 'default' : 'outline'} asChild>
						<Link to="/my-rooms" aria-current={!isPast ? 'page' : undefined}>
							近期飯局
						</Link>
					</Button>
					<Button variant={isPast ? 'default' : 'outline'} asChild>
						<Link
							to="/my-rooms?view=past"
							aria-current={isPast ? 'page' : undefined}
						>
							過去飯局
						</Link>
					</Button>
				</nav>
				<MyRoomsList
					rooms={myGroups}
					userId={userId}
					transferCandidates={transferCandidates}
					checkedAt={checkedAt}
					isPast={isPast}
				/>
			</div>
		</AppShell>
	)
}
