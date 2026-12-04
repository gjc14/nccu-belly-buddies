export function hasMeetupStarted(startTime: Date | null, now: Date) {
	// Older rooms can have no scheduled time.
	return startTime !== null && startTime.getTime() <= now.getTime()
}
