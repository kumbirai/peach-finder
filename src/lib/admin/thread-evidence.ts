/** Last 10 messages, plus the reported one when it sits further back in the thread. */
export function visibleThreadMessages<T extends { body: string }>(
	messages: T[],
	reportedBodies: readonly string[],
	expanded: boolean
): T[] {
	if (expanded || messages.length <= 10) return messages;
	const tail = messages.slice(-10);
	const matchIndex = messages.findIndex((message) => reportedBodies.includes(message.body));
	if (matchIndex >= 0 && matchIndex < messages.length - 10) {
		const reported = messages[matchIndex];
		return reported ? [reported, ...tail] : tail;
	}
	return tail;
}
