export function signInPath(request: Request) {
	const { pathname, search } = new URL(request.url)
	const next =
		pathname === '/' || pathname === '/my-rooms' ? pathname + search : pathname
	const query = new URLSearchParams({ next })
	return `/auth?${query}`
}

export function afterSignIn(request: Request) {
	const next = new URL(request.url).searchParams.get('next')
	if (
		next &&
		(next === '/my-rooms' ||
			next === '/account' ||
			next.startsWith('/my-rooms?') ||
			next.startsWith('/?') ||
			/^\/restaurant\/[\da-f-]{36}$/i.test(next))
	) {
		return next
	}
	return '/'
}
