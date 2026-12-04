import { Outlet, redirect } from 'react-router'

import { auth } from '~/lib/auth/auth.server'
import { signInPath } from '~/lib/auth/return-to'

import type { Route } from './+types/bbapp'

export type BellyBuddyAccount = { name: string; email: string }

export const loader = async ({ request }: Route.LoaderArgs) => {
	const session = await auth.api.getSession({
		headers: request.headers,
	})

	if (!session) throw redirect(signInPath(request))
	const { name, email } = session.user
	return { account: { name, email } satisfies BellyBuddyAccount }
}

export default function Layout({ loaderData }: Route.ComponentProps) {
	return <Outlet context={loaderData.account} />
}
