export type AuditCsvRow = {
	occurredAt: string;
	actorDisplayName: string;
	actorRole: string;
	action: string;
	targetType: string;
	targetId: string;
	reason: string | null;
};

/** Spreadsheet apps evaluate cells starting with these as formulas (OWASP CSV injection). */
const FORMULA_LEAD = /^[=+\-@\t\r]/;

function cell(raw: string): string {
	const value = FORMULA_LEAD.test(raw) ? `'${raw}` : raw;
	if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
	return value;
}

export function auditEntriesToCsv(rows: AuditCsvRow[]): string {
	const header = ['Time', 'Actor', 'Role', 'Action', 'Target type', 'Target ID', 'Reason'];
	const lines = [header.join(',')];
	for (const row of rows) {
		lines.push(
			[
				row.occurredAt,
				row.actorDisplayName,
				row.actorRole,
				row.action,
				row.targetType,
				row.targetId,
				row.reason ?? ''
			]
				.map(cell)
				.join(',')
		);
	}
	return `${lines.join('\n')}\n`;
}
