/**
 * Bank-statement CSV import for manual-EFT reconciliation (FR-ADM-10, billing LLD §13.4).
 * Accepts the common export shapes of South African banks: a date column, one or more
 * narrative columns, and either a signed amount column or separate credit/debit columns.
 * Only credits are imported; debits and zero rows are skipped, not errors.
 */
export const MAX_STATEMENT_BYTES = 1_000_000;
export const MAX_STATEMENT_ROWS = 5_000;

export type ParsedStatementLine = {
	row: number;
	postedOn: string;
	amountCents: number;
	description: string;
	/** Natural key before hashing: the bank's transaction id, or the line's full content. */
	identity: string;
};

export type StatementRowError = { row: number; message: string };

export type ParsedStatement = {
	lines: ParsedStatementLine[];
	errors: StatementRowError[];
	skippedDebits: number;
};

export type StatementParseFailure = { kind: 'invalid_file'; message: string };

const HEADER_ALIASES = {
	date: ['date', 'transaction date', 'posting date', 'posted', 'value date', 'trans date'],
	description: [
		'description',
		'narrative',
		'details',
		'transaction description',
		'reference',
		'beneficiary reference',
		'their reference',
		'statement reference'
	],
	amount: ['amount', 'transaction amount', 'value'],
	credit: ['credit', 'credit amount', 'deposit', 'money in'],
	debit: ['debit', 'debit amount', 'withdrawal', 'money out'],
	balance: ['balance', 'running balance', 'available balance'],
	transactionId: ['transaction id', 'transaction number', 'txn id', 'unique id', 'id']
} as const;

type Column = keyof typeof HEADER_ALIASES;

function normalizeHeader(value: string): string {
	return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF line endings. */
export function parseCsvRows(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (quoted) {
			if (char === '"' && text[i + 1] === '"') {
				field += '"';
				i++;
			} else if (char === '"') {
				quoted = false;
			} else {
				field += char;
			}
			continue;
		}
		if (char === '"' && field.length === 0) {
			quoted = true;
		} else if (char === ',') {
			row.push(field);
			field = '';
		} else if (char === '\n' || char === '\r') {
			if (char === '\r' && text[i + 1] === '\n') i++;
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else {
			field += char;
		}
	}
	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

/**
 * "1 234,56", "R1,234.56", "-99.00", "(99.00)", "99.00 DR" → signed cents. String arithmetic only,
 * so no float rounding can move a cent. Returns null for anything that is not an amount.
 */
export function parseAmountToCents(raw: string): number | null {
	let text = raw.trim().replace(/[\s\u00a0]/g, '');
	if (!text) return null;
	let negative = false;
	if (/^\(.*\)$/.test(text)) {
		negative = true;
		text = text.slice(1, -1);
	}
	if (/DR$/i.test(text)) {
		negative = true;
		text = text.slice(0, -2);
	} else if (/CR$/i.test(text)) {
		text = text.slice(0, -2);
	}
	if (text.startsWith('-')) {
		negative = !negative;
		text = text.slice(1);
	} else if (text.startsWith('+')) {
		text = text.slice(1);
	}
	text = text.replace(/^R/i, '');
	const lastComma = text.lastIndexOf(',');
	const lastDot = text.lastIndexOf('.');
	if (lastComma >= 0 && lastDot >= 0) {
		const decimal = lastComma > lastDot ? ',' : '.';
		const thousands = decimal === ',' ? '.' : ',';
		text = text.split(thousands).join('').replace(decimal, '.');
	} else if (lastComma >= 0) {
		text =
			/,\d{1,2}$/.test(text) && text.split(',').length === 2
				? text.replace(',', '.')
				: text.split(',').join('');
	}
	const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
	if (!match) return null;
	const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
	if (!Number.isSafeInteger(cents)) return null;
	return negative ? -cents : cents;
}

/** YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD, DD/MM/YYYY, DD-MM-YYYY → ISO date; null if not a real date. */
export function parseStatementDate(raw: string): string | null {
	const text = raw.trim();
	let year: number;
	let month: number;
	let day: number;
	let match =
		/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
	if (match) {
		[year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
	} else {
		match = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
		if (!match) return null;
		[day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
	}
	const date = new Date(Date.UTC(year, month - 1, day));
	if (
		date.getUTCFullYear() !== year ||
		date.getUTCMonth() !== month - 1 ||
		date.getUTCDate() !== day
	) {
		return null;
	}
	return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function locateColumns(header: string[]): Map<Column, number[]> {
	const located = new Map<Column, number[]>();
	header.forEach((cell, index) => {
		const name = normalizeHeader(cell);
		for (const [column, aliases] of Object.entries(HEADER_ALIASES) as [
			Column,
			readonly string[]
		][]) {
			if (aliases.includes(name)) {
				located.set(column, [...(located.get(column) ?? []), index]);
				return;
			}
		}
	});
	return located;
}

function cellAt(cells: string[], index: number | undefined): string {
	return index === undefined ? '' : (cells[index] ?? '').trim();
}

export function parseBankStatementCsv(text: string): ParsedStatement | StatementParseFailure {
	if (new TextEncoder().encode(text).length > MAX_STATEMENT_BYTES) {
		return {
			kind: 'invalid_file',
			message: 'The statement is larger than 1 MB. Split it and import each part.'
		};
	}
	const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
	const headerIndex = rows.findIndex((cells) => {
		const columns = locateColumns(cells);
		return (
			columns.has('date') &&
			columns.has('description') &&
			(columns.has('amount') || columns.has('credit'))
		);
	});
	if (headerIndex < 0) {
		return {
			kind: 'invalid_file',
			message:
				'Could not find a header row with a date, a description and an amount (or credit) column.'
		};
	}
	const dataRows = rows.slice(headerIndex + 1);
	if (dataRows.length > MAX_STATEMENT_ROWS) {
		return {
			kind: 'invalid_file',
			message: `The statement has more than ${MAX_STATEMENT_ROWS} rows. Split it and import each part.`
		};
	}
	const columns = locateColumns(rows[headerIndex]!);
	const result: ParsedStatement = { lines: [], errors: [], skippedDebits: 0 };

	dataRows.forEach((cells, offset) => {
		const row = headerIndex + offset + 2;
		const postedOn = parseStatementDate(cellAt(cells, columns.get('date')?.[0]));
		if (!postedOn) {
			result.errors.push({ row, message: 'Date is missing or not a valid date.' });
			return;
		}
		const amountCents = signedAmount(cells, columns);
		if (amountCents === null) {
			result.errors.push({ row, message: 'Amount is missing or not a number.' });
			return;
		}
		if (amountCents <= 0) {
			result.skippedDebits += 1;
			return;
		}
		const description = (columns.get('description') ?? [])
			.map((index) => cellAt(cells, index))
			.filter((part) => part.length > 0)
			.join(' | ');
		if (!description) {
			result.errors.push({
				row,
				message: 'Description is empty, so the payment reference cannot be read.'
			});
			return;
		}
		const transactionId = cellAt(cells, columns.get('transactionId')?.[0]);
		const balance = cellAt(cells, columns.get('balance')?.[0]);
		result.lines.push({
			row,
			postedOn,
			amountCents,
			description,
			identity: transactionId
				? `txn:${transactionId}`
				: `line:${postedOn}|${amountCents}|${description.toUpperCase()}|${balance}`
		});
	});
	return result;
}

function signedAmount(cells: string[], columns: Map<Column, number[]>): number | null {
	const amountRaw = cellAt(cells, columns.get('amount')?.[0]);
	if (amountRaw) return parseAmountToCents(amountRaw);
	const creditRaw = cellAt(cells, columns.get('credit')?.[0]);
	const debitRaw = cellAt(cells, columns.get('debit')?.[0]);
	if (creditRaw) {
		const credit = parseAmountToCents(creditRaw);
		return credit === null ? null : Math.abs(credit);
	}
	if (debitRaw) {
		const debit = parseAmountToCents(debitRaw);
		return debit === null ? null : -Math.abs(debit);
	}
	return null;
}
