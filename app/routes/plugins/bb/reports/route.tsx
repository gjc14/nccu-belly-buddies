import { Link, useFetcher } from 'react-router'

import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'

import { Button } from '~/components/ui/button'
import { db } from '~/lib/db/db.server'
import { report } from '~/lib/db/schema'
import type { ConventionalActionResponse } from '~/lib/utils'
import { validateAdminSession } from '~/routes/papa/auth/utils'

import type { Route } from './+types/route'

const pageSize = 25

export async function loader({ request }: Route.LoaderArgs) {
	await validateAdminSession(request)
	const query = new URL(request.url).searchParams
	const page = z.coerce
		.number()
		.int()
		.min(1)
		.max(10000)
		.catch(1)
		.parse(query.get('page') ?? 1)
	const reports = await db.query.report.findMany({
		orderBy: [
			sql`(${report.resolvedAt} IS NOT NULL)`,
			desc(report.createdAt),
			asc(report.id),
		],
		offset: (page - 1) * pageSize,
		limit: pageSize + 1,
	})
	return {
		reports: reports.slice(0, pageSize),
		page,
		hasNext: reports.length > pageSize,
	}
}

export async function action({
	request,
}: Route.ActionArgs): Promise<ConventionalActionResponse> {
	await validateAdminSession(request)
	if (request.method !== 'POST') throw new Response(null, { status: 405 })
	const form = await request.formData()
	const id = z.string().uuid().safeParse(form.get('reportId'))
	if (!id.success) return { err: '無效的檢舉 ID' }

	const [updated] = await db
		.update(report)
		.set({ resolvedAt: new Date() })
		.where(and(eq(report.id, id.data), isNull(report.resolvedAt)))
		.returning({ id: report.id })
	return updated ? { msg: '已標記為處理完成' } : { err: '檢舉不存在或已處理' }
}

export default function RoomReports({ loaderData }: Route.ComponentProps) {
	const { reports, page, hasNext } = loaderData
	const fetcher = useFetcher<typeof action>()

	return (
		<section className="space-y-4 p-6">
			<h1 className="text-2xl font-bold">飯局檢舉</h1>
			{reports.length === 0 && <p>沒有檢舉紀錄。</p>}
			{reports.map(item => (
				<article className="space-y-2 rounded-md border p-4" key={item.id}>
					<Link
						to={`/restaurant/${item.roomId}`}
						className="font-medium underline"
					>
						{item.roomName}
					</Link>
					<p className="whitespace-pre-wrap break-words">{item.reason}</p>
					<p className="text-sm text-muted-foreground">
						{item.createdAt.toLocaleString('zh-TW', {
							timeZone: 'Asia/Taipei',
						})}
					</p>
					{item.resolvedAt ? (
						<p>已處理</p>
					) : (
						<fetcher.Form method="post">
							<input type="hidden" name="reportId" value={item.id} />
							<Button size="sm" disabled={fetcher.state !== 'idle'}>
								標記為已處理
							</Button>
						</fetcher.Form>
					)}
				</article>
			))}
			<nav aria-label="檢舉列表分頁" className="flex items-center gap-3">
				{page > 1 && <Link to={`?page=${page - 1}`}>上一頁</Link>}
				<span>第 {page} 頁</span>
				{hasNext && <Link to={`?page=${page + 1}`}>下一頁</Link>}
			</nav>
		</section>
	)
}
