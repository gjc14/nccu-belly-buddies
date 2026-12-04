import { redirect } from 'react-router'

import { z } from 'zod'

import { auth } from '~/lib/auth/auth.server'
import { db } from '~/lib/db/db.server'
import { lockRoom } from '~/lib/db/room.server'
import { report } from '~/lib/db/schema'
import type { ConventionalActionResponse } from '~/lib/utils'

import type { Route } from './+types/report'

export async function action({
	request,
	params,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	if (request.method !== 'POST') throw new Response(null, { status: 405 })
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect('/auth')

	const form = await request.formData()
	const id = z.string().uuid().safeParse(params.id)
	const reason = z
		.string()
		.trim()
		.min(1)
		.max(1000)
		.safeParse(form.get('reason'))
	if (!id.success || !reason.success)
		return { err: '請填寫 1 至 1,000 字的檢舉原因' }

	return db.transaction(async tx => {
		const room = await lockRoom(tx, id.data)
		if (!room) return { err: '找不到房間' }
		const [saved] = await tx
			.insert(report)
			.values({
				roomId: room.id,
				roomName: room.name,
				reporterId: session.user.id,
				reason: reason.data,
			})
			.onConflictDoNothing({ target: [report.roomId, report.reporterId] })
			.returning({ id: report.id })

		return saved ? { msg: '檢舉已送出' } : { err: '你已經檢舉過這個房間了' }
	})
}
