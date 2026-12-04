import * as React from 'react'
import { DayPicker } from 'react-day-picker'

import { buttonVariants } from '~/components/ui/button'
import { cn } from '~/lib/utils'

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
	className,
	classNames,
	showOutsideDays = true,
	...props
}: CalendarProps) {
	return (
		<DayPicker
			showOutsideDays={showOutsideDays}
			className={cn('p-3', className)}
			classNames={{
				months: 'relative flex flex-col gap-4 sm:flex-row',
				month: 'space-y-4',
				month_caption: 'flex h-8 items-center justify-center',
				caption_label: 'text-sm font-medium',
				nav: 'absolute inset-x-0 top-0 flex justify-between',
				button_previous: cn(
					buttonVariants({ variant: 'outline' }),
					'size-8 p-0',
				),
				button_next: cn(buttonVariants({ variant: 'outline' }), 'size-8 p-0'),
				chevron: 'size-4 fill-current',
				month_grid: 'w-full border-collapse',
				weekdays: 'flex',
				weekday: 'w-8 text-xs font-normal text-muted-foreground',
				week: 'mt-2 flex',
				day: 'relative rounded-md p-0 text-center text-sm focus-within:z-20',
				day_button: cn(
					buttonVariants({ variant: 'ghost' }),
					'size-8 p-0 font-normal',
				),
				selected: '[&>button]:bg-primary [&>button]:text-primary-foreground',
				today: 'bg-accent text-accent-foreground',
				outside: 'text-muted-foreground opacity-50',
				disabled: 'text-muted-foreground opacity-50',
				range_start: 'rounded-r-none bg-accent',
				range_middle:
					'rounded-none bg-accent [&>button]:bg-transparent [&>button]:text-accent-foreground',
				range_end: 'rounded-l-none bg-accent',
				hidden: 'invisible',
				...classNames,
			}}
			{...props}
		/>
	)
}
Calendar.displayName = 'Calendar'

export { Calendar }
