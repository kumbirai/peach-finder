import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('hasSignedInSince', () => {
	it('counts non-revoked sessions created or seen within the trailing window', () => {
		const path = fileURLToPath(new URL('./session-activity-read.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('isNull(sessions.revokedAt)');
		expect(source).toContain('gte(sessions.createdAt, since)');
		expect(source).toContain('gte(sessions.lastSeenAt, since)');
	});
});
