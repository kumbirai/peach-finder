/**
 * A reason filter chooses which cases appear. Every open report on a matching
 * target stays on the case, so a later "resolve the others" decision matches
 * the rows the admin can see. The group object itself is kept, including sort
 * fields the queue added before filtering.
 */
export function keepReportCasesForReason<TGroup extends { members: readonly { reason: string }[] }>(
	groups: readonly TGroup[],
	reason: string | null
): TGroup[] {
	if (!reason) return [...groups];
	return groups.filter((group) => group.members.some((member) => member.reason === reason));
}
