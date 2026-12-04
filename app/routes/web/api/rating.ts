import { redirect } from 'react-router'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import { rating, restaurant } from '~/lib/db/schema'
import type { ConventionalActionResponse } from '~/lib/utils'

import type { Route } from './+types/rating'

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	if (request.method !== 'POST') throw new Response(null, { status: 405 })
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	const form = await request.formData()
	const id = z.string().uuid().safeParse(params.id)
	const parsed = z.coerce
		.number()
		.int()
		.min(1)
		.max(5)
		.safeParse(form.get('score'))
	if (!id.success || !parsed.success)
		return { err: '請選擇有效的餐廳及 1 至 5 星' }

	return db.transaction(async tx => {
		const [target] = await tx
			.select({ id: restaurant.id })
			.from(restaurant)
			.where(eq(restaurant.id, id.data))
			.for('update')
		if (!target) return { err: '找不到餐廳' }

		const exists = await tx.query.rating.findFirst({
			where: and(
				eq(rating.restaurantId, id.data),
				eq(rating.userId, session.user.id),
			),
		})
		if (exists) return { err: '你已經評分過了' }

		await tx.insert(rating).values({
			userId: session.user.id,
			restaurantId: id.data,
			score: parsed.data,
		})
		return { msg: '評分成功' }
	})
}

export async function loader({ request, params }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')
	const restaurantId =
		params.id === 'find'
			? new URL(request.url).searchParams.get('restaurantId')
			: params.id
	const id = z.string().uuid().safeParse(restaurantId)
	if (!id.success) throw new Response('無效的餐廳 ID', { status: 400 })

	const result = await db.query.rating.findFirst({
		where: and(
			eq(rating.restaurantId, id.data),
			eq(rating.userId, session.user.id),
		),
		columns: { score: true },
	})
	return { rating: result ?? null }
}
