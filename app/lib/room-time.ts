export function hasMeetupStarted(startTime: Date | null, now: Date) {
	// Older rooms can have no scheduled time.
	return startTime !== null && startTime.getTime() <= now.getTime()
}

const taipeiDateTime = new Intl.DateTimeFormat('en-GB', {
	timeZone: 'Asia/Taipei',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23',
})

export function taipeiDateTimeFields(value: Date) {
	const parts = Object.fromEntries(
		taipeiDateTime.formatToParts(value).map(part => [part.type, part.value]),
	)
	return {
		date: `${parts.year}-${parts.month}-${parts.day}`,
		time: `${parts.hour}:${parts.minute}`,
	}
}
