import { redirect, type LoaderFunctionArgs } from 'react-router'

export const loader = async ({ params }: LoaderFunctionArgs) => {
	return redirect('/admin/blog/' + params.postSlug)
}
