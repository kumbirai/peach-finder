import { describe, expect, it } from 'vitest';
import { adminDocumentTitle } from './admin-document-title';

describe('adminDocumentTitle', () => {
	it('names the section for the browser tab', () => {
		expect(adminDocumentTitle('Audit log')).toBe('Audit log — Peach Finder Admin');
	});

	it('prefixes a queue count', () => {
		expect(adminDocumentTitle('Reports queue', 89)).toBe('(89) Reports queue — Peach Finder Admin');
	});
});
