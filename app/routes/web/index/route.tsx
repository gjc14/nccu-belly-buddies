import { db } from '~/lib/db/db.server'

import type { Route } from './+types/route'
import { AppShell } from './components/app-shell'
import { RoomList } from './components/room-list'

export async function loader() {
	const activeGroups = await db.query.group.findMany({
		where: (group, { eq }) => eq(group.status, 'active'),
		with: {
			restaurant: true,
			creator: true,
			groupMembers: true,
		},
	})

	return { activeGroups }
}

export default function Index({ loaderData }: Route.ComponentProps) {
	const { activeGroups } = loaderData

	return (
		<AppShell>
			<div className="container py-6">
				<h1 className="text-3xl font-bold mb-2">Belly Buddy｜一起找飯友</h1>
				<p className="text-muted-foreground mb-6">看看目前的揪團房間，找到想一起吃飯的夥伴。</p>
				<RoomList groups={activeGroups} />
			</div>
		</AppShell>
	)
}
