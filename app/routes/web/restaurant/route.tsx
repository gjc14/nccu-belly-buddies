import { useState } from 'react'
import { Link, redirect, useFetcher } from 'react-router'

import { and, avg, between, count, desc, eq } from 'drizzle-orm'
import { ArrowLeft, Clock, MapPin, Star, Users } from 'lucide-react'
import { z } from 'zod'

import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import { Button } from '~/components/ui/button'
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '~/components/ui/card'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '~/components/ui/dialog'
import { Textarea } from '~/components/ui/textarea'
import { useActionSuccess } from '~/hooks/use-action-success'
import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'
import { db } from '~/lib/db/db.server'
import { roomRelations } from '~/lib/db/room.server'
import { comment, group, rating } from '~/lib/db/schema'
import { hasMeetupStarted } from '~/lib/room-time'

import type { action } from '../api/membership'
import type { action as reportRoom } from '../api/report'
import { AppShell } from '../index/components/app-shell'
import type { Route } from './+types/route'

async function getRestaurantFeedback(restaurantId: string | null) {
	if (!restaurantId) return { average: null, ratingCount: 0, comments: [] }

	const [ratings, comments] = await Promise.all([
		db
			.select({ average: avg(rating.score), ratingCount: count() })
			.from(rating)
			.where(
				and(eq(rating.restaurantId, restaurantId), between(rating.score, 1, 5)),
			),
		db.query.comment.findMany({
			where: eq(comment.restaurantId, restaurantId),
			columns: { id: true, content: true, createdAt: true },
			orderBy: [desc(comment.createdAt), desc(comment.id)],
			limit: 5,
		}),
	])
	const [{ average, ratingCount }] = ratings
	return {
		average: average === null ? null : Number(average),
		ratingCount,
		comments,
	}
}

export async function loader({ request, params }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	if (!session) throw redirect(signInPath(request))
	if (!z.string().uuid().safeParse(params.id).success)
		throw new Response(null, { status: 404 })

	const room = await db.query.group.findFirst({
		where: eq(group.id, params.id),
		with: roomRelations,
	})
	if (!room) throw new Response(null, { status: 404 })
	return {
		room,
		userId: session.user.id,
		hasStarted: hasMeetupStarted(room.startTime, new Date()),
		feedback: await getRestaurantFeedback(room.restaurantID),
	}
}

export default function RestaurantDetails({
	loaderData,
}: Route.ComponentProps) {
	const { room, userId, hasStarted, feedback } = loaderData
	const fetcher = useFetcher<typeof action>()
	const report = useFetcher<typeof reportRoom>()
	const [reportOpen, setReportOpen] = useState(false)
	useActionSuccess(report.state, report.data, () => setReportOpen(false))
	const members = new Set(room.groupMembers.map(member => member.userId))
	const isSubmitting = fetcher.state !== 'idle'
	const isHost = room.creatorId === userId
	const isMember = members.has(userId)
	const isFull = members.size >= room.numofPeople
	const isClosed = room.status !== 'active' && room.status !== 'full'
	const canJoin = !hasStarted && !isHost && !isMember && !isFull && !isClosed
	const joinLabel = isHost
		? '你是房主'
		: isMember
			? '已加入'
			: hasStarted
				? '已到開始時間，停止加入'
				: isClosed
					? '此飯局暫不開放加入'
					: isFull
						? '名額已滿'
						: '加入飯局'

	return (
		<AppShell>
			<div className="container py-6">
				<Button variant="ghost" className="mb-4 pl-0" asChild>
					<Link to="/">
						<ArrowLeft className="mr-2 h-4 w-4" />
						回飯局列表
					</Link>
				</Button>

				<div className="grid gap-6 md:grid-cols-3">
					{/* Restaurant Details */}
					<div className="md:col-span-2">
						<Card>
							<CardHeader>
								<div className="flex justify-between items-start">
									<div>
										<CardTitle className="text-2xl">{room.name}</CardTitle>
										<CardDescription className="text-base mt-1">
											{room.foodPreference} • {room.proposedBudget}
										</CardDescription>
									</div>
								</div>
							</CardHeader>
							<CardContent className="space-y-6">
								<div>
									<h3 className="mb-2 font-medium">
										{room.restaurant?.name ?? '餐廳未指定'}
									</h3>
									{room.restaurant?.description && (
										<p className="whitespace-pre-line text-muted-foreground">
											{room.restaurant.description}
										</p>
									)}
								</div>

								<div className="grid gap-3">
									<div className="flex items-center text-sm">
										<MapPin className="mr-2 h-4 w-4 opacity-70" />
										<span>{room.restaurant?.address || 'no address'}</span>
									</div>
									<div className="flex items-center text-sm">
										<Clock className="mr-2 h-4 w-4 opacity-70" />
										<span>Open: {room.restaurant?.openingHours}</span>
									</div>
									<div className="flex items-center text-sm">
										<span className="mr-2 opacity-70">📞</span>
										<span>{room.restaurant?.phone || 'no phone'}</span>
									</div>
								</div>
								{room.restaurant && (
									<section
										aria-labelledby="restaurant-feedback"
										className="space-y-3 border-t pt-4"
									>
										<h3 id="restaurant-feedback" className="font-medium">
											飯友評價
										</h3>
										{feedback.average === null ? (
											<p className="text-sm text-muted-foreground">
												尚未有評分。
											</p>
										) : (
											<p className="flex items-center gap-2 text-sm">
												<Star
													aria-hidden="true"
													className="size-4 fill-amber-400 text-amber-500"
												/>
												<span>
													{feedback.average.toFixed(1)} / 5（
													{feedback.ratingCount} 筆評分）
												</span>
											</p>
										)}
										{feedback.comments.length ? (
											<ul aria-label="近期餐廳留言" className="divide-y">
												{feedback.comments.map(note => {
													const date = note.createdAt
														? new Date(note.createdAt)
														: null
													return (
														<li key={note.id} className="space-y-1 py-2">
															<p className="whitespace-pre-wrap break-words text-sm">
																{note.content}
															</p>
															{date && Number.isFinite(date.getTime()) && (
																<time
																	dateTime={date.toISOString()}
																	className="text-xs text-muted-foreground"
																>
																	{date.toLocaleDateString('zh-TW', {
																		timeZone: 'Asia/Taipei',
																	})}
																</time>
															)}
														</li>
													)
												})}
											</ul>
										) : (
											<p className="text-sm text-muted-foreground">
												尚未有餐廳留言。
											</p>
										)}
									</section>
								)}
							</CardContent>
						</Card>
					</div>

					{/* Meetup Details */}
					<div>
						<Card>
							<CardHeader>
								<CardTitle>Meetup Details</CardTitle>
								<CardDescription>
									Organized by {room.creator.name}
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-4">
								<div className="flex items-center">
									<Avatar className="h-10 w-10 mr-3">
										<AvatarImage
											src={room.creator.image || '/placeholders/avatar.png'}
											alt={room.creator.name}
										/>
										<AvatarFallback>
											{room.creator.name.charAt(0)}
										</AvatarFallback>
									</Avatar>
									<div>
										<p className="font-medium">{room.creator.name}</p>
										<p className="text-sm text-muted-foreground">Host</p>
									</div>
								</div>
								<div>
									<h3 className="font-medium mb-1">Description</h3>
									<p className="text-sm text-muted-foreground">
										{room.description}
									</p>
								</div>
								<div className="space-y-2">
									<div className="flex items-center text-sm">
										<Clock className="mr-2 h-4 w-4 opacity-70" />
										<span>
											{room.startTime?.toLocaleString('zh-TW', {
												timeZone: 'Asia/Taipei',
											}) ?? '時間未定'}
										</span>
										{hasStarted && (
											<span className="ml-2 text-muted-foreground">
												已到開始時間
											</span>
										)}
									</div>
									<div className="flex items-center text-sm">
										<Users className="mr-2 h-4 w-4 opacity-70" />
										<span>
											{members.size} / {room.numofPeople} people
										</span>
									</div>
								</div>
								<div className="pt-2">
									<Button
										className="w-full"
										onClick={() =>
											fetcher.submit(
												{},
												{
													method: 'post',
													action: `/api/membership/${room.id}`,
												},
											)
										}
										disabled={isSubmitting || !canJoin}
									>
										{isSubmitting ? '加入中…' : joinLabel}
									</Button>
									{fetcher.state === 'idle' && fetcher.data && (
										<p role="status">{fetcher.data.err || fetcher.data.msg}</p>
									)}
								</div>{' '}
								<Dialog open={reportOpen} onOpenChange={setReportOpen}>
									<DialogTrigger asChild>
										<Button variant="ghost" className="w-full">
											檢舉飯局
										</Button>
									</DialogTrigger>
									<DialogContent>
										<DialogHeader>
											<DialogTitle>檢舉飯局</DialogTitle>
											<DialogDescription>
												請說明原因，內容只會提供給管理員。
											</DialogDescription>
										</DialogHeader>
										<report.Form
											method="post"
											action={`/api/report/${room.id}`}
											className="space-y-4"
										>
											<Textarea
												name="reason"
												aria-label="檢舉原因"
												required
												maxLength={1000}
											/>
											<DialogFooter>
												<Button disabled={report.state !== 'idle'}>
													送出檢舉
												</Button>
											</DialogFooter>
										</report.Form>
									</DialogContent>
								</Dialog>
							</CardContent>
						</Card>
					</div>
				</div>
			</div>
		</AppShell>
	)
}
