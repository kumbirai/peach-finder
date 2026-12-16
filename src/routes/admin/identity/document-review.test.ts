import { describe, expect, it } from 'vitest';
import { documentReviewClick } from './document-review';

describe('documentReviewClick', () => {
	it('opens a case that is not already on screen', () => {
		expect(documentReviewClick({ openCaseId: null, loadingCaseId: null, caseId: 'case-a' })).toBe(
			'open'
		);
	});

	it('ignores a repeated click on the case that is already open', () => {
		expect(
			documentReviewClick({ openCaseId: 'case-a', loadingCaseId: null, caseId: 'case-a' })
		).toBe('ignore');
	});

	it('ignores a click while that case is still loading documents', () => {
		expect(
			documentReviewClick({ openCaseId: 'case-a', loadingCaseId: 'case-a', caseId: 'case-a' })
		).toBe('ignore');
	});

	it('opens a different case while another case is loading', () => {
		expect(
			documentReviewClick({ openCaseId: 'case-a', loadingCaseId: 'case-a', caseId: 'case-b' })
		).toBe('open');
	});
});
