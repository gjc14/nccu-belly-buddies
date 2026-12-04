export function signInPath(request: Request) {
	const { pathname } = new URL(request.url)
	const query = new URLSearchParams({ next: pathname })
	return `/auth?${query}`
}

export function afterSignIn(request: Request) {
	const next = new URL(request.url).searchParams.get('next')
	if (
		next &&
		(next === '/my-rooms' || /^\/restaurant\/[\da-f-]{36}$/i.test(next))
	) {
		return next
	}
	return '/'
}
