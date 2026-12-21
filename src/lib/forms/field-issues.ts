export type FieldIssue = { path: string; message: string };

export function issueMessageFor(issues: FieldIssue[] | undefined, path: string): string {
	return issues?.find((issue) => issue.path === path)?.message ?? '';
}

export async function focusFirstFieldIssue(
	issues: FieldIssue[] | undefined,
	focus: (id: string) => void
): Promise<void> {
	const first = issues?.[0];
	if (!first) return;
	focus(first.path);
}
