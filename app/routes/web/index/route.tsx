import { Form, Link, redirect } from 'react-router'

import { and, asc, eq, exists, ilike, inArray, lte, or } from 'drizzle-orm'

import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'
import { db } from '~/lib/db/db.server'
import { isDiscoverableRoom, roomRelations } from '~/lib/db/room.server'
import { rating, restaurant } from '~/lib/db/schema'

import type { Route } from './+types/route'
import { AppShell } from './components/app-shell'
import { RoomList } from './components/room-list'

const pageSize = 12
const maxPage = 1000
const maxBudgetValue = 2_147_483_647

function readWholeNumber(value: string | null, max: number) {
	if (!value || !/^\d+$/.test(value)) return null
	const parsed = Number(value)
	return parsed <= max ? parsed : null
}

export async function loader({ request }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect(signInPath(request))

	const params = new URL(request.url).searchParams
	const query = (params.get('q') ?? '').trim().slice(0, 80)
	const budget = readWholeNumber(params.get('budget'), maxBudgetValue)
	const page = Math.max(readWholeNumber(params.get('page'), maxPage) ?? 1, 1)
	// Escape LIKE wildcard characters so a typed '%' or '_' is searched literally.
	const keyword = query ? `%${query.replace(/[\\%_]/g, '\\$&')}%` : null
	const rooms = await db.query.group.findMany({
		where: room =>
			and(
				isDiscoverableRoom(room),
				budget === null ? undefined : lte(room.proposedBudget, budget),
				keyword
					? or(
							ilike(room.name, keyword),
							ilike(room.description, keyword),
							ilike(room.foodPreference, keyword),
							exists(
								db
									.select({ id: restaurant.id })
									.from(restaurant)
									.where(
										and(
											eq(restaurant.id, room.restaurantID),
											or(
												ilike(restaurant.name, keyword),
												ilike(restaurant.cuisineType, keyword),
											),
										),
									),
							),
						)
					: undefined,
			),
		orderBy: room => [asc(room.startTime), asc(room.id)],
		with: roomRelations,
		limit: pageSize + 1,
		offset: (page - 1) * pageSize,
	})
	const activeGroups = rooms.slice(0, pageSize)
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
		filters: { query, budget },
		page,
		hasNext: page < maxPage && rooms.length > pageSize,
	}
}

export default function Index({ loaderData }: Route.ComponentProps) {
	const { activeGroups, userId, restaurantRatings, filters, page, hasNext } =
		loaderData
	const isFiltered = Boolean(filters.query) || filters.budget !== null

	const pagePath = (nextPage: number) => {
		const params = new URLSearchParams()
		if (filters.query) params.set('q', filters.query)
		if (filters.budget !== null) params.set('budget', String(filters.budget))
		if (nextPage > 1) params.set('page', String(nextPage))
		return params.size ? `/?${params}` : '/'
	}

	return (
		<AppShell>
			<div className="container space-y-6 py-6">
				<h1 className="text-3xl font-bold">Belly Buddy｜一起找飯友</h1>
				<Form
					key={`${filters.query}:${filters.budget}`}
					method="get"
					action="/"
					role="search"
					className="flex flex-wrap items-end gap-3"
				>
					<div className="min-w-44 flex-1 space-y-1">
						<Label htmlFor="room-query">關鍵字</Label>
						<Input
							id="room-query"
							name="q"
							type="search"
							maxLength={80}
							defaultValue={filters.query}
							placeholder="飯局、餐廳或料理"
						/>
					</div>
					<div className="w-44 space-y-1">
						<Label htmlFor="room-budget">每人預算上限（元）</Label>
						<Input
							id="room-budget"
							name="budget"
							type="number"
							inputMode="numeric"
							min={0}
							max={maxBudgetValue}
							step={1}
							defaultValue={filters.budget ?? ''}
						/>
					</div>
					<Button type="submit">搜尋</Button>
					{isFiltered && (
						<Button variant="outline" asChild>
							<Link to="/">清除條件</Link>
						</Button>
					)}
				</Form>
				{activeGroups.length ? (
					<RoomList
						groups={activeGroups}
						userId={userId}
						restaurantRatings={restaurantRatings}
					/>
				) : (
					<p role="status" className="text-muted-foreground">
						{isFiltered
							? '沒有符合條件的可加入飯局。'
							: '目前沒有可加入的飯局。'}
					</p>
				)}
				{(page > 1 || hasNext) && (
					<nav aria-label="飯局分頁" className="flex items-center gap-3">
						{page > 1 && (
							<Link className="underline" to={pagePath(page - 1)} rel="prev">
								上一頁
							</Link>
						)}
						<span className="text-sm">第 {page} 頁</span>
						{hasNext && (
							<Link className="underline" to={pagePath(page + 1)} rel="next">
								下一頁
							</Link>
						)}
					</nav>
				)}
			</div>
		</AppShell>
	)
}
