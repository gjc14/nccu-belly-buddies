import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '~/lib/db/db.server'
import {
	comment,
	group,
	restaurant,
	rating as restaurantRating,
} from '~/lib/db/schema'
import type { ConventionalActionResponse } from '~/lib/utils'
import { validateAdminSession } from '~/routes/papa/auth/utils'

import type { Route } from './+types/restaurant'

const optionalText = z
	.string()
	.trim()
	.optional()
	.transform(value => value || null)
const restaurantId = z.string().uuid()
const restaurantForm = z.object({
	name: z.string().trim().min(1),
	address: z.string().trim().min(1),
	description: optionalText,
	phone: optionalText,
	openingHours: optionalText,
	cuisineType: optionalText,
	priceRange: optionalText,
	rating: optionalText
		.transform(value => (value === null ? null : Number(value)))
		.pipe(z.number().int().min(0).max(5).nullable()),
})

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	await validateAdminSession(request)
	switch (request.method) {
		case 'POST':
		case 'PUT': {
			const fields = restaurantForm.safeParse(
				Object.fromEntries(await request.formData()),
			)
			if (!fields.success) {
				return { err: '請填寫餐廳名稱與地址；評分可留空，或填寫 0 至 5 的整數' }
			}

			if (request.method === 'POST') {
				const [created] = await db
					.insert(restaurant)
					.values(fields.data)
					.returning({ name: restaurant.name })
				return { msg: `已新增餐廳「${created.name}」` }
			}

			const id = restaurantId.safeParse(params.id)
			if (!id.success) return { err: '無效的餐廳 ID' }
			const [updated] = await db
				.update(restaurant)
				.set(fields.data)
				.where(eq(restaurant.id, id.data))
				.returning({ name: restaurant.name })
			return updated
				? { msg: `已更新餐廳「${updated.name}」` }
				: { err: '找不到餐廳' }
		}
		case 'DELETE': {
			const id = restaurantId.safeParse(params.id)
			if (!id.success) return { err: '無效的餐廳 ID' }
			return db.transaction(async tx => {
				const [target] = await tx
					.select()
					.from(restaurant)
					.where(eq(restaurant.id, id.data))
					.for('update')
				if (!target) return { err: '找不到餐廳' }

				const [room, review, note] = await Promise.all([
					tx.query.group.findFirst({
						where: eq(group.restaurantID, id.data),
						columns: { id: true },
					}),
					tx.query.rating.findFirst({
						where: eq(restaurantRating.restaurantId, id.data),
						columns: { id: true },
					}),
					tx.query.comment.findFirst({
						where: eq(comment.restaurantId, id.data),
						columns: { id: true },
					}),
				])
				if (room || review || note)
					return { err: '餐廳已有飯局、評分或留言，無法刪除' }

				await tx.delete(restaurant).where(eq(restaurant.id, id.data))
				return { msg: `餐廳 ${target.name} 已成功刪除` }
			})
		}
		default:
			throw new Response('', {
				status: 405,
				statusText: 'Method Not Allowed',
			})
	}
}

export async function loader({ params }: Route.LoaderArgs) {
	if (params.id === 'all')
		return {
			restaurants: await db.query.restaurant.findMany({
				orderBy: (table, { asc }) => [asc(table.name), asc(table.id)],
			}),
		}
	if (!restaurantId.safeParse(params.id).success)
		throw new Response(null, { status: 404 })

	const target = await db.query.restaurant.findFirst({
		where: eq(restaurant.id, params.id),
	})
	if (!target) throw new Response(null, { status: 404 })
	return { restaurants: [target] }
}
