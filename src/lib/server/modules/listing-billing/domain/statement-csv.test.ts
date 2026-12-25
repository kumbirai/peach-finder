import { describe, expect, it } from 'vitest';
import {
	parseAmountToCents,
	parseBankStatementCsv,
	parseCsvRows,
	parseStatementDate,
	type ParsedStatement
} from './statement-csv';

function parsed(text: string): ParsedStatement {
	const result = parseBankStatementCsv(text);
	if ('kind' in result) throw new Error(result.message);
	return result;
}

describe('parseCsvRows', () => {
	it('handles quoted fields, doubled quotes and CRLF', () => {
		expect(parseCsvRows('a,"b, c","say ""hi"""\r\n1,2,3\n')).toEqual([
			['a', 'b, c', 'say "hi"'],
			['1', '2', '3']
		]);
	});

	it('drops blank lines', () => {
		expect(parseCsvRows('a,b\n\n , \n1,2')).toEqual([
			['a', 'b'],
			['1', '2']
		]);
	});
});

describe('parseAmountToCents', () => {
	it.each([
		['99', 9900],
		['99.5', 9950],
		['R1,234.56', 123456],
		['1 234,56', 123456],
		['1.234,56', 123456],
		['1,234', 123400],
		['99,50', 9950],
		['-99.00', -9900],
		['(99.00)', -9900],
		['99.00 DR', -9900],
		['99.00CR', 9900],
		['+10', 1000]
	])('%s → %i', (raw, cents) => {
		expect(parseAmountToCents(raw)).toBe(cents);
	});

	it.each(['', 'abc', '1.234.5x', '99.999'])('rejects %s', (raw) => {
		expect(parseAmountToCents(raw)).toBeNull();
	});
});

describe('parseStatementDate', () => {
	it.each([
		['2026-12-01', '2026-12-01'],
		['2026/12/1', '2026-12-01'],
		['20261201', '2026-12-01'],
		['01/12/2026', '2026-12-01'],
		['1-12-2026', '2026-12-01']
	])('%s → %s', (raw, iso) => {
		expect(parseStatementDate(raw)).toBe(iso);
	});

	it.each(['2026-02-30', '31/04/2026', '12/2026', 'yesterday'])('rejects %s', (raw) => {
		expect(parseStatementDate(raw)).toBeNull();
	});
});

describe('parseBankStatementCsv', () => {
	it('reads a signed-amount export, skipping debits', () => {
		const result = parsed(
			[
				'Date,Description,Amount,Balance',
				'2026-12-01,ACB CREDIT PF7K3QZ9M4,99.00,1099.00',
				'2026-12-01,DEBIT ORDER,-50.00,1049.00'
			].join('\n')
		);
		expect(result.skippedDebits).toBe(1);
		expect(result.errors).toEqual([]);
		expect(result.lines).toEqual([
			{
				row: 2,
				postedOn: '2026-12-01',
				amountCents: 9900,
				description: 'ACB CREDIT PF7K3QZ9M4',
				identity: 'line:2026-12-01|9900|ACB CREDIT PF7K3QZ9M4|1099.00'
			}
		]);
	});

	it('reads separate credit/debit columns and joins narrative columns', () => {
		const result = parsed(
			[
				'Posting Date,Description,Reference,Debit,Credit,Transaction ID',
				'01/12/2026,PAYMENT RECEIVED,PF7K3QZ9M4,,199.00,TX-1',
				'02/12/2026,BANK FEE,,5.00,,TX-2'
			].join('\n')
		);
		expect(result.lines).toHaveLength(1);
		expect(result.lines[0]).toMatchObject({
			postedOn: '2026-12-01',
			amountCents: 19900,
			description: 'PAYMENT RECEIVED | PF7K3QZ9M4',
			identity: 'txn:TX-1'
		});
		expect(result.skippedDebits).toBe(1);
	});

	it('finds the header below bank preamble rows', () => {
		const result = parsed(
			[
				'Account statement',
				'Account,123456789',
				'Date,Narrative,Amount',
				'2026-12-03,PF X,10'
			].join('\n')
		);
		expect(result.lines[0]?.row).toBe(4);
	});

	it('reports bad rows by line number without stopping the import', () => {
		const result = parsed(
			[
				'Date,Description,Amount',
				'not a date,X,10',
				'2026-12-01,X,abc',
				'2026-12-01,,10',
				'2026-12-01,OK,10'
			].join('\n')
		);
		expect(result.errors).toEqual([
			{ row: 2, message: 'Date is missing or not a valid date.' },
			{ row: 3, message: 'Amount is missing or not a number.' },
			{ row: 4, message: 'Description is empty, so the payment reference cannot be read.' }
		]);
		expect(result.lines).toHaveLength(1);
	});

	it('rejects a file without a recognisable header', () => {
		expect(parseBankStatementCsv('foo,bar\n1,2')).toMatchObject({ kind: 'invalid_file' });
	});

	it('rejects a file over the size limit', () => {
		expect(parseBankStatementCsv('x'.repeat(1_000_001))).toMatchObject({ kind: 'invalid_file' });
	});

	it('strips a UTF-8 byte-order mark', () => {
		expect(parsed('\uFEFFDate,Description,Amount\n2026-12-01,X,1').lines).toHaveLength(1);
	});
});
