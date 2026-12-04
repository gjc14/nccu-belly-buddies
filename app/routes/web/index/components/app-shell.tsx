import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate, useOutletContext } from 'react-router'

import { LogOut, Menu, Plus, Utensils } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '~/components/ui/button'
import {
	Sheet,
	SheetContent,
	SheetTitle,
	SheetTrigger,
} from '~/components/ui/sheet'
import { authClient } from '~/lib/auth/auth-client'
import { cn } from '~/lib/utils'

import type { BellyBuddyAccount } from '../../bbapp'
import { CreateRoomForm } from './create-room-form'

const navItems = [
	{ url: '/', label: '找飯局' },
	{ url: '/my-rooms', label: '我的房間' },
]

function ShellMenu({
	account,
	isSigningOut,
	onNavigate,
	onCreate,
	onSignOut,
}: {
	account: BellyBuddyAccount
	isSigningOut: boolean
	onNavigate?: () => void
	onCreate: () => void
	onSignOut: () => void
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
			<nav aria-label="飯局導覽" className="space-y-1">
				{navItems.map(item => (
					<NavLink
						key={item.url}
						to={item.url}
						end
						onClick={onNavigate}
						className={({ isActive }) =>
							cn(
								'block rounded-lg px-3 py-2 text-sm font-medium text-orange-950 hover:bg-white/70',
								isActive && 'bg-white shadow-sm',
							)
						}
					>
						{item.label}
					</NavLink>
				))}
			</nav>
			<Button
				onClick={onCreate}
				className="w-full bg-orange-700 text-white hover:bg-orange-800"
			>
				<Plus aria-hidden="true" />
				建立飯局
			</Button>
			<div className="mt-auto space-y-2 border-t border-orange-200 pt-4">
				<div className="min-w-0 px-2 leading-snug">
					<p
						className="truncate text-sm font-medium text-orange-950"
						title={account.name}
					>
						{account.name}
					</p>
					<p className="truncate text-xs text-orange-900" title={account.email}>
						{account.email}
					</p>
				</div>
				<Button
					variant="ghost"
					className="w-full justify-start text-orange-950 hover:bg-white/70"
					disabled={isSigningOut}
					onClick={onSignOut}
				>
					<LogOut aria-hidden="true" /> {isSigningOut ? '登出中…' : '登出'}
				</Button>
			</div>
		</div>
	)
}

export function AppShell({ children }: { children: ReactNode }) {
	const account = useOutletContext<BellyBuddyAccount>()
	const navigate = useNavigate()
	const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false)
	const [isMenuOpen, setIsMenuOpen] = useState(false)
	const [isSigningOut, setIsSigningOut] = useState(false)

	function openCreateRoom() {
		setIsMenuOpen(false)
		setIsCreateRoomOpen(true)
	}

	async function signOut() {
		setIsSigningOut(true)
		try {
			const { error } = await authClient.signOut()
			if (error) {
				toast.error('登出失敗，請稍後再試')
				return
			}
			navigate('/auth', { replace: true })
		} catch {
			toast.error('登出失敗，請稍後再試')
		} finally {
			setIsSigningOut(false)
		}
	}

	const menuProps = {
		account,
		isSigningOut,
		onCreate: openCreateRoom,
		onSignOut: signOut,
	}

	return (
		<div className="flex h-dvh flex-col overflow-hidden bg-gradient-to-br from-orange-50 to-yellow-50 md:flex-row">
			<aside className="hidden w-52 shrink-0 flex-col border-r border-orange-200 bg-orange-100 md:flex">
				<div className="flex items-center gap-2 px-4 pt-5 font-bold text-orange-950">
					<Utensils aria-hidden="true" className="size-5" />
					Belly Buddy
				</div>
				<ShellMenu {...menuProps} />
			</aside>

			<Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
				<header className="flex shrink-0 items-center gap-2 border-b border-orange-200 bg-orange-100 p-3 text-orange-950 md:hidden">
					<SheetTrigger asChild>
						<Button variant="ghost" size="icon" aria-label="開啟選單">
							<Menu aria-hidden="true" />
						</Button>
					</SheetTrigger>
					<span className="font-bold">Belly Buddy</span>
				</header>
				<SheetContent
					side="left"
					className="flex w-64 flex-col gap-0 bg-orange-100 p-0"
				>
					<SheetTitle className="px-4 pt-5 text-orange-950">
						Belly Buddy
					</SheetTitle>
					<ShellMenu {...menuProps} onNavigate={() => setIsMenuOpen(false)} />
				</SheetContent>
			</Sheet>

			<main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 md:px-5">
				{children}
			</main>

			{isCreateRoomOpen && (
				<CreateRoomForm
					isOpen={isCreateRoomOpen}
					onClose={() => setIsCreateRoomOpen(false)}
				/>
			)}
		</div>
	)
}
