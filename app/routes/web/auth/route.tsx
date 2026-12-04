import { useState } from 'react'
import { redirect, useNavigate } from 'react-router'

import { toast } from 'sonner'

import { authClient } from '~/lib/auth/auth-client'
import { auth } from '~/lib/auth/auth.server'
import { afterSignIn } from '~/lib/auth/return-to'
import { emailInstance } from '~/lib/utils/email'

import type { Route } from './+types/route'
import { LoginForm } from './components/form'

export async function loader({ request }: Route.LoaderArgs) {
	const session = await auth.api.getSession({ headers: request.headers })
	const next = afterSignIn(request)
	if (session) return redirect(next)
	return { next, canSendOtp: Boolean(emailInstance) }
}

export default function Auth({ loaderData }: Route.ComponentProps) {
	const [otpSent, setOtpSent] = useState(false)
	const [isLoading, setIsLoading] = useState(false)
	const navigate = useNavigate()

	const onLogin = async (email: string) => {
		setIsLoading(true)
		try {
			const result = await authClient.emailOtp.sendVerificationOtp({
				email,
				type: 'sign-in',
			})
			if (result.error) {
				toast.error('發送驗證碼失敗，請稍後再試')
				return false
			}
			toast.success('驗證碼已寄出')
			setOtpSent(true)
			return true
		} catch {
			toast.error('發送驗證碼失敗，請稍後再試')
			return false
		} finally {
			setIsLoading(false)
		}
	}

	const onVerifyOtp = async (email: string, otp: string) => {
		setIsLoading(true)
		try {
			const result = await authClient.signIn.emailOtp({ email, otp })
			if (result.error || !result.data) {
				toast.error('驗證碼無效或已過期')
				return
			}
			toast.success('登入成功')
			navigate(loaderData.next, { replace: true })
		} catch {
			toast.error('登入失敗，請稍後再試')
		} finally {
			setIsLoading(false)
		}
	}

	return (
		<div className="flex min-h-screen items-center justify-center">
			<div className="mx-auto max-w-2xl">
				<LoginForm
					onLogin={onLogin}
					onChangeEmail={() => setOtpSent(false)}
					showOtpInput={otpSent}
					onVerifyOtp={onVerifyOtp}
					isLoading={isLoading}
					canSendOtp={loaderData.canSendOtp}
				/>
			</div>
		</div>
	)
}
