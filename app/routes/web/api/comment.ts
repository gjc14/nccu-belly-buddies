import { redirect } from 'react-router'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import { comment, restaurant } from '~/lib/db/schema'
import type { ConventionalActionResponse } from '~/lib/utils'

import type { Route } from './+types/comment'

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	if (request.method !== 'POST') throw new Response(null, { status: 405 })
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	const form = await request.formData()
	const id = z.string().uuid().safeParse(params.id)
	const content = z
		.string()
		.trim()
		.min(1)
		.max(2000)
		.safeParse(form.get('content'))
	if (!id.success || !content.success)
		return { err: '請提供有效餐廳及 1 至 2,000 字的留言' }

	return db.transaction(async tx => {
		const [target] = await tx
			.select({ id: restaurant.id })
			.from(restaurant)
			.where(eq(restaurant.id, id.data))
			.for('update')
		if (!target) return { err: '找不到餐廳' }

		const exists = await tx.query.comment.findFirst({
			where: and(
				eq(comment.restaurantId, id.data),
				eq(comment.userId, session.user.id),
			),
		})
		if (exists) return { err: '你已經留言過了' }

		await tx.insert(comment).values({
			userId: session.user.id,
			restaurantId: id.data,
			content: content.data,
			createdAt: new Date().toISOString(),
		})
		return { msg: '留言成功' }
	})
}
