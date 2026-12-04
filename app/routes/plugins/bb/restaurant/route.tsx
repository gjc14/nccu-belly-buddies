import { useState } from 'react'
import { useFetcher } from 'react-router'

import type { ColumnDef } from '@tanstack/react-table'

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
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { useActionSuccess } from '~/hooks/use-action-success'
import { db } from '~/lib/db/db.server'
import {
	AdminActions,
	AdminContent,
	AdminHeader,
	AdminSectionWrapper,
	AdminTitle,
} from '~/routes/papa/admin/components/admin-wrapper'
import {
	AdminDataTableMoreMenu,
	DataTable,
} from '~/routes/papa/admin/components/data-table'
import { validateAdminSession } from '~/routes/papa/auth/utils'
import { action } from '~/routes/web/api/restaurant'

import type { Route } from './+types/route'

export { action }

export const loader = async ({ request }: Route.LoaderArgs) => {
	await validateAdminSession(request)
	const restaurants = await db.query.restaurant.findMany({
		orderBy: (table, { asc }) => [asc(table.name), asc(table.id)],
	})
	return { restaurants }
}

type Restaurant = Awaited<ReturnType<typeof loader>>['restaurants'][number]

const textFields = [
	{ name: 'name', label: '餐廳名稱', required: true },
	{ name: 'address', label: '地址', required: true },
	{ name: 'phone', label: '電話' },
	{ name: 'openingHours', label: '營業時間' },
	{ name: 'cuisineType', label: '料理類型' },
	{ name: 'priceRange', label: '價位' },
] as const

function RestaurantEditor({
	open,
	onClose,
	restaurant,
}: {
	open: boolean
	onClose: () => void
	restaurant?: Restaurant
}) {
	const fetcher = useFetcher<typeof action>()
	const isSubmitting = fetcher.state !== 'idle'
	useActionSuccess(fetcher.state, fetcher.data, onClose)

	return (
		<Dialog
			open={open}
			onOpenChange={open => {
				if (!open && !isSubmitting) onClose()
			}}
		>
			<DialogContent className="max-h-[85vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>{restaurant ? '編輯餐廳' : '新增餐廳'}</DialogTitle>
					<DialogDescription>
						餐廳名稱與地址必填，其他欄位可以留空。
					</DialogDescription>
				</DialogHeader>
				<fetcher.Form
					key={restaurant?.id ?? 'new'}
					method={restaurant ? 'put' : 'post'}
					action={`/api/restaurant/${restaurant?.id ?? 'new'}`}
					className="space-y-4"
				>
					<div className="grid gap-3 sm:grid-cols-2">
						{textFields.map(field => (
							<div key={field.name} className="space-y-1">
								<Label htmlFor={`restaurant-${field.name}`}>
									{field.label}
								</Label>
								<Input
									id={`restaurant-${field.name}`}
									name={field.name}
									defaultValue={restaurant?.[field.name] ?? ''}
									required={'required' in field}
								/>
							</div>
						))}
					</div>
					<div className="space-y-1">
						<Label htmlFor="restaurant-description">餐廳簡介</Label>
						<Textarea
							id="restaurant-description"
							name="description"
							defaultValue={restaurant?.description ?? ''}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="restaurant-rating">餐廳資料評分（0–5）</Label>
						<Input
							id="restaurant-rating"
							name="rating"
							type="number"
							min={0}
							max={5}
							step={1}
							defaultValue={restaurant?.rating ?? ''}
						/>
					</div>
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="outline" disabled={isSubmitting}>
								取消
							</Button>
						</DialogClose>
						<Button type="submit" disabled={isSubmitting}>
							{isSubmitting ? '儲存中…' : '儲存'}
						</Button>
					</DialogFooter>
				</fetcher.Form>
			</DialogContent>
		</Dialog>
	)
}

function RestaurantRowActions({ restaurant }: { restaurant: Restaurant }) {
	const fetcher = useFetcher<typeof action>()
	const [editing, setEditing] = useState(false)
	return (
		<>
			<AdminDataTableMoreMenu
				id={restaurant.id}
				deleteTarget={restaurant.name}
				onDelete={() =>
					fetcher.submit(
						{},
						{
							action: `/api/restaurant/${restaurant.id}`,
							method: 'delete',
						},
					)
				}
			>
				<DropdownMenuItem onSelect={() => setEditing(true)}>
					編輯餐廳
				</DropdownMenuItem>
			</AdminDataTableMoreMenu>
			{editing && (
				<RestaurantEditor
					open={editing}
					onClose={() => setEditing(false)}
					restaurant={restaurant}
				/>
			)}
		</>
	)
}

const columns: ColumnDef<Restaurant>[] = [
	{
		id: 'actions',
		header: '操作',
		cell: ({ row }) => <RestaurantRowActions restaurant={row.original} />,
	},
	{ accessorKey: 'name', header: '餐廳名稱' },
	{ accessorKey: 'address', header: '地址' },
	{ accessorKey: 'description', header: '簡介' },
	{ accessorKey: 'phone', header: '電話' },
	{ accessorKey: 'openingHours', header: '營業時間' },
	{ accessorKey: 'cuisineType', header: '料理類型' },
	{ accessorKey: 'priceRange', header: '價位' },
	{ accessorKey: 'rating', header: '餐廳資料評分' },
]

export default function AdminRestaurants({ loaderData }: Route.ComponentProps) {
	const [creating, setCreating] = useState(false)
	return (
		<AdminSectionWrapper>
			<AdminHeader>
				<AdminTitle title="餐廳管理" />
				<AdminActions>
					<Button onClick={() => setCreating(true)}>新增餐廳</Button>
				</AdminActions>
			</AdminHeader>
			<AdminContent>
				<DataTable columns={columns} data={loaderData.restaurants} />
			</AdminContent>
			{creating && (
				<RestaurantEditor open={creating} onClose={() => setCreating(false)} />
			)}
		</AdminSectionWrapper>
	)
}
