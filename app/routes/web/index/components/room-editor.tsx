import { useEffect, useId, useState, type FormEvent } from 'react'
import { useFetcher } from 'react-router'

import { Button } from '~/components/ui/button'
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { useActionSuccess } from '~/hooks/use-action-success'
import { taipeiDateTimeFields } from '~/lib/room-time'

import type { action } from '../../api/group'
import type { loader } from '../../api/restaurant'
import type { Room } from './room-list'

export function RoomEditor({
	room,
	onClose,
}: {
	room?: Room
	onClose: () => void
}) {
	const formId = useId()
	const save = useFetcher<typeof action>()
	const restaurantList = useFetcher<typeof loader>()
	const loadRestaurants = restaurantList.load
	const [restaurantId, setRestaurantId] = useState(room?.restaurantID ?? '')
	const [search, setSearch] = useState('')
	const isSaving = save.state !== 'idle'

	useEffect(() => {
		loadRestaurants('/api/restaurant/all')
	}, [loadRestaurants])
	useActionSuccess(save.state, save.data, onClose)

	const restaurants = restaurantList.data?.restaurants ?? []
	const keyword = search.trim().toLowerCase()
	const matching = restaurants.filter(item =>
		`${item.name} ${item.address}`.toLowerCase().includes(keyword),
	)
	const selected =
		restaurants.find(item => item.id === restaurantId) ?? room?.restaurant
	const retainSelected =
		selected?.id === restaurantId &&
		!matching.some(item => item.id === restaurantId)
	const initialTime = room?.startTime
		? taipeiDateTimeFields(room.startTime)
		: undefined

	const id = (name: string) => `${formId}-${name}`

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const form = new FormData(event.currentTarget)
		form.set('startTime', `${form.get('date')}T${form.get('time')}`)
		save.submit(form, {
			method: room ? 'put' : 'post',
			action: room ? `/api/group/${room.id}` : '/api/group/create',
		})
	}

	return (
		<Dialog
			open
			onOpenChange={open => {
				if (!open && !isSaving) onClose()
			}}
		>
			<DialogContent className="max-h-[85dvh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>{room ? '編輯飯局' : '建立飯局'}</DialogTitle>
					<DialogDescription>飯局日期與時間以台灣時間為準。</DialogDescription>
				</DialogHeader>
				<form className="space-y-4" onSubmit={handleSubmit}>
					<div className="space-y-1">
						<Label htmlFor={id('title')}>飯局名稱</Label>
						<Input
							id={id('title')}
							name="groupName"
							defaultValue={room?.name ?? ''}
							required
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor={id('description')}>飯局說明</Label>
						<Textarea
							id={id('description')}
							name="groupDescription"
							defaultValue={room?.description ?? ''}
							required
						/>
					</div>
					<div className="space-y-2">
						{restaurants.length > 0 && (
							<div className="space-y-1">
								<Label htmlFor={id('filter')}>搜尋餐廳</Label>
								<Input
									id={id('filter')}
									type="search"
									placeholder="餐廳名稱或地址"
									value={search}
									onChange={event => setSearch(event.target.value)}
								/>
							</div>
						)}
						<Label htmlFor={id('restaurant')}>餐廳</Label>
						<select
							id={id('restaurant')}
							name="restaurantID"
							required
							value={restaurantId}
							onChange={event => setRestaurantId(event.target.value)}
							className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
						>
							<option value="" disabled>
								請選擇餐廳
							</option>
							{retainSelected && selected && (
								<option value={selected.id}>
									{selected.name} — {selected.address}
								</option>
							)}
							{matching.map(item => (
								<option key={item.id} value={item.id}>
									{item.name} — {item.address}
								</option>
							))}
						</select>
						{!restaurantList.data ? (
							<p role="status" className="text-sm text-muted-foreground">
								正在載入餐廳資料…
							</p>
						) : restaurants.length === 0 ? (
							<p role="status" className="text-sm text-muted-foreground">
								尚無餐廳資料，請先請管理員新增。
							</p>
						) : matching.length === 0 ? (
							<p role="status" className="text-sm text-muted-foreground">
								沒有符合關鍵字的餐廳。
							</p>
						) : null}
					</div>
					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1">
							<Label htmlFor={id('date')}>日期</Label>
							<Input
								id={id('date')}
								name="date"
								type="date"
								defaultValue={initialTime?.date}
								required
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={id('time')}>開始時間</Label>
							<Input
								id={id('time')}
								name="time"
								type="time"
								defaultValue={initialTime?.time}
								required
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={id('people')}>人數上限（含房主）</Label>
							<Input
								id={id('people')}
								name="numofPeople"
								type="number"
								min={2}
								max={20}
								defaultValue={room?.numofPeople ?? 4}
								required
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={id('budget')}>每人預算（元）</Label>
							<Input
								id={id('budget')}
								name="proposedBudget"
								type="number"
								min={0}
								max={2_147_483_647}
								defaultValue={room?.proposedBudget ?? ''}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={id('food')}>飲食偏好</Label>
							<Input
								id={id('food')}
								name="foodPreference"
								defaultValue={room?.foodPreference ?? ''}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={id('language')}>使用語言</Label>
							<Input
								id={id('language')}
								name="spokenLanguage"
								defaultValue={room?.spokenLanguage ?? ''}
							/>
						</div>
					</div>
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="outline" disabled={isSaving}>
								取消
							</Button>
						</DialogClose>
						<Button type="submit" disabled={isSaving || !restaurantId}>
							{isSaving ? '儲存中…' : room ? '儲存變更' : '建立飯局'}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
