import { useEffect, useState } from 'react'
import { Form } from 'react-router'

import { Loader2 } from 'lucide-react'

import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { cn } from '~/lib/utils'

export function LoginForm({
	onLogin,
	onChangeEmail,
	showOtpInput,
	onVerifyOtp,
	isLoading,
	canSendOtp,
	className,
	...props
}: React.ComponentProps<'div'> & {
	onLogin: (email: string) => Promise<boolean>
	onChangeEmail: () => void
	showOtpInput: boolean
	onVerifyOtp: (email: string, otp: string) => void
	isLoading: boolean
	canSendOtp: boolean
}) {
	const [email, setEmail] = useState('')
	const [otp, setOtp] = useState('')
	const [cooldownEmail, setCooldownEmail] = useState<string | null>(null)
	const address = email.trim().toLowerCase()
	const canRequest = canSendOtp && !isLoading && address !== cooldownEmail

	useEffect(() => {
		if (!cooldownEmail) return
		const timer = setTimeout(() => setCooldownEmail(null), 30_000)
		return () => clearTimeout(timer)
	}, [cooldownEmail])

	async function requestCode() {
		if (!canRequest || !address) return
		if (await onLogin(address)) {
			setCooldownEmail(address)
			setOtp('')
		}
	}

	return (
		<div className={cn('flex flex-col gap-6', className)} {...props}>
			<div className="relative size-32 md:hidden bg-muted mx-auto">
				<img
					src="/logo.png"
					alt="Belly Buddy"
					className="absolute inset-0 h-full w-full object-cover dark:brightness-[0.2] dark:grayscale"
				/>
			</div>
			<Card className="overflow-hidden">
				<CardContent className="grid p-0 md:grid-cols-2">
					{!showOtpInput ? (
						<Form
							key={'login-form'}
							className="px-8 py-12 lg:px-12 lg:py-20"
							onSubmit={e => {
								e.preventDefault()
								void requestCode()
							}}
						>
							<div className="flex flex-col gap-6">
								<div className="flex flex-col items-center text-center">
									<h1 className="text-2xl font-bold">歡迎使用 Belly Buddy</h1>
									<p className="text-balance text-muted-foreground">
										立即輸入你的 Email 以登入或註冊，找到你的 Belly Buddy。
									</p>
								</div>
								<div className="grid gap-2">
									<Label htmlFor="email">Email</Label>
									<Input
										id="email"
										type="email"
										autoComplete="email"
										value={email}
										onChange={e => setEmail(e.target.value)}
										placeholder="m@example.com"
										required
									/>
								</div>
								{!canSendOtp && (
									<p role="status" className="text-sm text-muted-foreground">
										目前無法寄送驗證碼，請稍後再試。
									</p>
								)}
								<Button type="submit" className="w-full" disabled={!canRequest}>
									{isLoading ? (
										<Loader2 className="animate-spin" />
									) : address === cooldownEmail ? (
										'請稍候再寄送'
									) : (
										'使用 Email 繼續'
									)}
								</Button>
							</div>
						</Form>
					) : (
						<Form
							key={'otp-form'}
							className="px-8 py-12 lg:px-12 lg:py-20"
							onSubmit={e => {
								e.preventDefault()
								onVerifyOtp(address, otp.trim())
							}}
						>
							<div className="flex flex-col gap-6">
								<div className="flex flex-col items-center text-center">
									<h1 className="text-2xl font-bold">歡迎使用 Belly Buddy</h1>
									<p className="text-balance text-muted-foreground">
										請輸入寄到 <strong className="break-all">{address}</strong>{' '}
										的驗證碼。
									</p>
								</div>
								<div className="grid gap-2">
									<Label htmlFor="otp">輸入 OTP 一次性驗證碼</Label>
									<Input
										id="otp"
										inputMode="numeric"
										autoComplete="one-time-code"
										pattern="[0-9]{6}"
										maxLength={6}
										type="text"
										value={otp}
										onChange={e => setOtp(e.target.value)}
										placeholder="123456"
										required
									/>
								</div>
								<Button type="submit" className="w-full" disabled={isLoading}>
									{isLoading ? <Loader2 className="animate-spin" /> : '登入'}
								</Button>
								<Button
									type="button"
									variant="outline"
									disabled={!canRequest}
									onClick={() => void requestCode()}
								>
									{address === cooldownEmail ? '請稍候再重寄' : '重寄驗證碼'}
								</Button>
								<Button
									type="button"
									variant="ghost"
									disabled={isLoading}
									onClick={() => {
										setOtp('')
										onChangeEmail()
									}}
								>
									更換 Email
								</Button>
							</div>
						</Form>
					)}
					<div className="relative hidden bg-muted md:block">
						<img
							src="/logo.png"
							alt="Belly Buddy"
							className="absolute inset-0 h-full w-full object-cover dark:brightness-[0.2] dark:grayscale"
						/>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
