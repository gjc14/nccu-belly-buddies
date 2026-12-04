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

// action 負責處理 POST、PUT、DELETE request
export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	await validateAdminSession(request)
	const restaurantId = params.id

	switch (request.method) {
		case 'POST':
			// 處理 POST 請求，通常是用來創建新的資源

			const formData = await request.formData()
			const name = formData.get('name')?.toString()
			const description = formData.get('description')?.toString()
			const address = formData.get('address')?.toString()
			const phone = formData.get('phone')?.toString()
			const openingHours = formData.get('openingHours')?.toString()
			const cuisineType = formData.get('cuisineType')?.toString()
			const priceRange = formData.get('priceRange')?.toString()
			const rawRating = formData.get('rating')
			const rating = Number(rawRating)

			if (
				!name ||
				!description ||
				!address ||
				!phone ||
				!openingHours ||
				!cuisineType ||
				!priceRange ||
				typeof rawRating !== 'string' ||
				!rawRating.trim() ||
				!Number.isInteger(rating) ||
				rating < 0 ||
				rating > 5
			) {
				return {
					err: '請提供完整的餐廳資訊',
				} satisfies ConventionalActionResponse
			}

			const newRestaurant = await db
				.insert(restaurant)
				.values({
					name,
					description,
					address,
					phone,
					openingHours,
					cuisineType,
					priceRange,
					rating,
				})
				.returning()

			return {
				msg: `餐廳 ${newRestaurant[0].name} 已成功創建`,
			} satisfies ConventionalActionResponse
		case 'DELETE': {
			const id = z.string().uuid().safeParse(restaurantId)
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

// Loader 負責處理 GET request
export async function loader({ params }: Route.LoaderArgs) {
	if (params.id === 'all')
		return { restaurants: await db.query.restaurant.findMany() }
	if (!z.string().uuid().safeParse(params.id).success)
		throw new Response(null, { status: 404 })

	const target = await db.query.restaurant.findFirst({
		where: eq(restaurant.id, params.id),
	})
	if (!target) throw new Response(null, { status: 404 })
	return { restaurants: [target] }
}
