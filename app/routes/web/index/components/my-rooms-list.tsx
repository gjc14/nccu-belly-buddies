import { useState } from 'react'
import { Link, useFetcher, useNavigate } from 'react-router'

import { Clock, Edit, MapPin, MessageSquare, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '~/components/ui/alert-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import { Button } from '~/components/ui/button'
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from '~/components/ui/card'
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '~/components/ui/dialog'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { useActionSuccess } from '~/hooks/use-action-success'
import { hasMeetupStarted } from '~/lib/room-time'

import type { action as submitComment } from '../../api/comment'
import type { action as manageRoom } from '../../api/group'
import type { action as leaveRoom } from '../../api/membership'
import { EditRoomForm } from './edit-room-form'
import type { Room } from './room-list'

export function MyRoomsList({
	rooms,
	userId,
	transferCandidates,
	checkedAt,
	isPast,
}: {
	rooms: Room[]
	userId: string
	transferCandidates: { roomId: string; userId: string; name: string }[]
	checkedAt: Date
	isPast: boolean
}) {
	const navigate = useNavigate()
	const membership = useFetcher<typeof leaveRoom>()
	const group = useFetcher<typeof manageRoom>()
	const transfer = useFetcher<typeof manageRoom>()
	const recruitment = useFetcher<typeof manageRoom>()
	const comment = useFetcher<typeof submitComment>()
	const [roomToDelete, setRoomToDelete] = useState<string | null>(null)
	const [transferRoomId, setTransferRoomId] = useState<string | null>(null)
	const [commentRoomId, setCommentRoomId] = useState<string | null>(null)
	const [commentText, setCommentText] = useState<string>('')
	const [editRoomOpen, setEditRoomOpen] = useState<boolean>(false)
	const [roomToEdit, setRoomToEdit] = useState<Room | null>(null)

	useActionSuccess(group.state, group.data, () => setRoomToDelete(null))
	useActionSuccess(transfer.state, transfer.data, () => setTransferRoomId(null))
	useActionSuccess(comment.state, comment.data, () => {
		setCommentText('')
		setCommentRoomId(null)
	})

	const handleLeaveRoom = (roomId: string) => {
		membership.submit(
			{},
			{
				action: `/api/membership/${roomId}`,
				method: 'delete',
			},
		)
	}

	const handleDeleteRoom = () => {
		group.submit(
			{ action: 'delete' },
			{
				action: `/api/group/${roomToDelete}`,
				method: 'delete',
			},
		)
	}

	const handleCardClick = (room: Room) => {
		navigate(`/restaurant/${room.id}`)
	}

	const handleCommentClick = (e: React.MouseEvent, resId: string) => {
		e.stopPropagation() // Prevent card click
		setCommentRoomId(resId)
	}

	const handleCommentSubmit = () => {
		if (!commentRoomId || !commentText.trim()) {
			toast.error('請提供留言內容')
			return
		}

		comment.submit(
			{
				restaurantId: commentRoomId,
				content: commentText,
			},
			{
				action: `/api/comment/${commentRoomId}`,
				method: 'post',
			},
		)
	}

	const handleEditClick = (e: React.MouseEvent, room: Room) => {
		e.stopPropagation() // Prevent card click
		setRoomToEdit(room)
		setEditRoomOpen(true)
	}

	if (rooms.length === 0) {
		return (
			<div className="text-center py-12">
				<p className="mb-4 text-muted-foreground">
					{isPast ? '目前沒有過去的飯局。' : '目前沒有尚未開始的飯局。'}
				</p>
				{!isPast && (
					<Button asChild>
						<Link to="/">找飯局</Link>
					</Button>
				)}
			</div>
		)
	}

	return (
		<>
			<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
				{rooms.map(room => (
					<Card
						key={room.id}
						className="overflow-hidden flex flex-col cursor-pointer hover:shadow-md transition-shadow"
						onClick={() => handleCardClick(room)}
					>
						<CardHeader className="pb-3">
							<div className="flex justify-between items-start">
								<div>
									<CardTitle>
										<Link
											className="underline-offset-4 hover:underline focus-visible:underline"
											to={`/restaurant/${room.id}`}
											onClick={event => event.stopPropagation()}
										>
											{room.name}
										</Link>
										<span className="text-sm ml-2">
											@ {room.restaurant?.name}
										</span>
									</CardTitle>
									<CardDescription className="mt-1">
										{room.description}
									</CardDescription>
								</div>
								<div className="flex flex-col items-center">
									{room.creator ? (
										<Avatar>
											<AvatarImage
												src={room.creator.image || '/placeholders/avatar.png'}
												alt={room.creator.name}
											/>
											<AvatarFallback>
												{room.creator.name?.charAt(0) || 'U'}
											</AvatarFallback>
										</Avatar>
									) : (
										<Avatar>
											<AvatarFallback>U</AvatarFallback>
										</Avatar>
									)}
									<span className="text-xs text-muted-foreground mt-1">
										{room.creatorId === userId ? 'You' : 'Host'}
									</span>
								</div>
							</div>
						</CardHeader>
						<CardContent className="space-y-3 flex-1">
							<div className="flex items-center text-sm">
								<MapPin className="mr-2 h-4 w-4 opacity-70" />
								<span>{room.restaurant?.address}</span>
							</div>
							<div className="flex items-center text-sm">
								<Clock className="mr-2 h-4 w-4 opacity-70" />
								<span>
									{room.startTime?.toLocaleString('zh-TW', {
										timeZone: 'Asia/Taipei',
									}) ?? '時間未定'}
								</span>
								{hasMeetupStarted(room.startTime, checkedAt) && (
									<span className="ml-2 text-muted-foreground">
										已到開始時間
									</span>
								)}
								{room.status === 'closed' && (
									<span className="ml-2 text-muted-foreground">暫停招募</span>
								)}
							</div>
							<div className="flex items-center text-sm">
								<Users className="mr-2 h-4 w-4 opacity-70" />
								<span>
									{new Set(room.groupMembers.map(member => member.userId)).size}{' '}
									/ {room.numofPeople} people
								</span>
							</div>
						</CardContent>
						<CardFooter className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t">
							<Button
								variant="ghost"
								size="sm"
								className="text-muted-foreground hover:text-foreground p-0"
								disabled={!room.restaurantID}
								onClick={e => handleCommentClick(e, room.restaurantID || '')}
							>
								<MessageSquare className="mr-1 h-4 w-4" />
								Comment
							</Button>

							{room.creatorId === userId ? (
								<div
									className="flex flex-wrap gap-2"
									onClick={e => e.stopPropagation()}
								>
									<Button
										variant="outline"
										size="sm"
										onClick={e => handleEditClick(e, room)}
									>
										<Edit className="h-4 w-4 mr-1" />
										Edit
									</Button>
									{!hasMeetupStarted(room.startTime, checkedAt) &&
										['active', 'full', 'closed'].includes(room.status) && (
											<Button
												variant="outline"
												size="sm"
												disabled={recruitment.state !== 'idle'}
												onClick={() =>
													recruitment.submit(
														{
															action:
																room.status === 'closed' ? 'reopen' : 'close',
														},
														{
															method: 'patch',
															action: `/api/group/${room.id}`,
														},
													)
												}
											>
												{room.status === 'closed' ? '恢復招募' : '暫停招募'}
											</Button>
										)}
									{transferCandidates.some(
										candidate => candidate.roomId === room.id,
									) && (
										<Button
											variant="outline"
											size="sm"
											onClick={() => setTransferRoomId(room.id)}
										>
											移交房主
										</Button>
									)}
									<Button
										variant="destructive"
										size="sm"
										onClick={e => {
											e.stopPropagation()
											setRoomToDelete(room.id)
										}}
									>
										<Trash2 className="h-4 w-4 mr-1" />
										Delete
									</Button>
								</div>
							) : (
								<Button
									variant="destructive"
									onClick={e => {
										e.stopPropagation()
										handleLeaveRoom(room.id)
									}}
									disabled={membership.state !== 'idle'}
								>
									Leave Room
								</Button>
							)}
						</CardFooter>
					</Card>
				))}
			</div>

			<AlertDialog
				open={!!roomToDelete}
				onOpenChange={() => setRoomToDelete(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Are you sure?</AlertDialogTitle>
						<AlertDialogDescription>
							This will permanently delete this room and remove all
							participants. This action cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={group.state !== 'idle'}
							onClick={event => {
								event.preventDefault()
								handleDeleteRoom()
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog
				open={transferRoomId !== null}
				onOpenChange={open => {
					if (!open && transfer.state === 'idle') setTransferRoomId(null)
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>移交房主並退出飯局</DialogTitle>
						<DialogDescription>
							接任成員將取得編輯與刪除權限。移交成功後，你會退出這個飯局。
						</DialogDescription>
					</DialogHeader>
					{transferRoomId && (
						<transfer.Form
							key={transferRoomId}
							action={`/api/group/${transferRoomId}`}
							method="delete"
							className="space-y-4"
						>
							<input type="hidden" name="action" value="assign" />
							<div className="space-y-2">
								<Label htmlFor="successor">接任成員</Label>
								<select
									id="successor"
									name="newAdminId"
									defaultValue=""
									required
									disabled={transfer.state !== 'idle'}
									className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
								>
									<option value="" disabled>
										請選擇成員
									</option>
									{transferCandidates
										.filter(candidate => candidate.roomId === transferRoomId)
										.map(candidate => (
											<option key={candidate.userId} value={candidate.userId}>
												{candidate.name}
											</option>
										))}
								</select>
							</div>
							<DialogFooter>
								<DialogClose asChild>
									<Button
										type="button"
										variant="outline"
										disabled={transfer.state !== 'idle'}
									>
										取消
									</Button>
								</DialogClose>
								<Button type="submit" disabled={transfer.state !== 'idle'}>
									{transfer.state === 'idle' ? '確認移交並退出' : '移交中…'}
								</Button>
							</DialogFooter>
						</transfer.Form>
					)}
				</DialogContent>
			</Dialog>

			<Dialog
				open={!!commentRoomId}
				onOpenChange={open => !open && setCommentRoomId(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>留言評論</DialogTitle>
						<DialogDescription>分享您對這家餐廳的看法和體驗</DialogDescription>
					</DialogHeader>
					<div className="py-4">
						<Textarea
							placeholder="請輸入您的留言..."
							value={commentText}
							onChange={e => setCommentText(e.target.value)}
							rows={4}
							maxLength={2000}
						/>
					</div>
					<DialogFooter>
						<DialogClose asChild>
							<Button variant="outline">取消</Button>
						</DialogClose>
						<Button
							disabled={comment.state !== 'idle'}
							onClick={handleCommentSubmit}
						>
							提交留言
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<EditRoomForm
				isOpen={editRoomOpen}
				onClose={() => setEditRoomOpen(false)}
				room={roomToEdit}
			/>
		</>
	)
}
