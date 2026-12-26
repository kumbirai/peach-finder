import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRODUCTION_REQUIRED_ENV } from './production-config';
import { DEPLOYMENT_DEFAULT_SOURCES } from './modules/platform-configuration';

const CHECKLIST_PATH = join(
	process.cwd(),
	'documentation/09-deployment-operational-documents/production-deploy-checklist.md'
);

describe('production deploy checklist', () => {
	it('documents every PRODUCTION_REQUIRED_ENV key', () => {
		const checklist = readFileSync(CHECKLIST_PATH, 'utf8');
		for (const name of PRODUCTION_REQUIRED_ENV) {
			expect(checklist, `missing ${name} in production deploy checklist`).toContain(name);
		}
	});

	it('documents every deployment-supplied platform default the seed requires', () => {
		const checklist = readFileSync(CHECKLIST_PATH, 'utf8');
		for (const { envName } of Object.values(DEPLOYMENT_DEFAULT_SOURCES)) {
			expect(checklist, `missing ${envName} in production deploy checklist`).toContain(envName);
		}
	});
});
