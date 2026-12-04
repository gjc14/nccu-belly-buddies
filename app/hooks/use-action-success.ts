import { useEffect, useRef } from 'react'

import type { ConventionalActionResponse } from '~/lib/utils'

// The root handles notifications; this hook only commits local UI changes.
export function useActionSuccess(
	state: 'idle' | 'submitting' | 'loading',
	result: ConventionalActionResponse | undefined,
	onSuccess: () => void,
) {
	const handled = useRef<ConventionalActionResponse | undefined>(undefined)

	useEffect(() => {
		if (state !== 'idle' || !result || handled.current === result) return
		handled.current = result
		if (result.msg && !result.err) onSuccess()
	}, [state, result, onSuccess])
}
