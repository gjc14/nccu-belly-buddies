import { data, redirect, useFetcher, useOutletContext } from 'react-router'

import { z } from 'zod'

import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'

import type { BellyBuddyAccount } from '../bbapp'
import { AppShell } from '../index/components/app-shell'
import type { Route } from './+types/route'

const displayName = z.string().trim().min(1).max(40)
const inlineOnly = { preventAlert: true }

export async function action({ request }: Route.ActionArgs) {
	if (request.method !== 'POST') throw new Response(null, { status: 405 })

	const origin = request.headers.get('Origin')
	if (origin && origin !== new URL(request.url).origin) {
		throw new Response(null, { status: 403 })
	}

	const form = await request.formData()
	const name = displayName.safeParse(form.get('name'))
	if (!name.success)
		return { err: '請輸入 1 至 40 字的暱稱', options: inlineOnly }

	const response = await auth.api.updateUser({
		body: { name: name.data },
		headers: request.headers,
		asResponse: true,
	})
	if (response.status === 401) throw redirect(signInPath(request))
	if (!response.ok)
		return { err: '暱稱更新失敗，請稍後再試', options: inlineOnly }

	const headers = new Headers()
	for (const cookie of response.headers.getSetCookie())
		headers.append('Set-Cookie', cookie)

	return data({ msg: '暱稱已更新', options: inlineOnly }, { headers })
}

export default function MyAccount() {
	const account = useOutletContext<BellyBuddyAccount>()
	const form = useFetcher<typeof action>()
	const saving = form.state !== 'idle'
	const feedback = saving ? undefined : form.data

	return (
		<AppShell>
			<section className="mx-auto max-w-lg space-y-6 py-6">
				<h1 className="text-3xl font-bold">我的帳號</h1>
				<div className="space-y-1">
					<p className="text-sm font-medium">登入 Email</p>
					<p className="break-all text-sm text-muted-foreground">
						{account.email}
					</p>
				</div>
				<form.Form method="post" className="space-y-3">
					<div className="space-y-1">
						<Label htmlFor="display-name">暱稱</Label>
						<Input
							id="display-name"
							key={account.name}
							name="name"
							autoComplete="nickname"
							defaultValue={account.name}
							required
							maxLength={40}
							aria-describedby="nickname-help"
						/>
						<p id="nickname-help" className="text-sm text-muted-foreground">
							暱稱會顯示在飯局上，不會更改你的登入 Email。
						</p>
					</div>
					<Button type="submit" disabled={saving}>
						{saving ? '儲存中…' : '儲存暱稱'}
					</Button>
					{feedback && 'err' in feedback && (
						<p role="alert" className="text-sm text-destructive">
							{feedback.err}
						</p>
					)}
					{feedback && 'msg' in feedback && (
						<p role="status" className="text-sm">
							{feedback.msg}
						</p>
					)}
				</form.Form>
			</section>
		</AppShell>
	)
}
