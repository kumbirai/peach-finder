import { describe, expect, it } from 'vitest';
import { adminLoginView, adminTotpRetry } from './login-step';

describe('adminLoginView', () => {
	it('stays on the password step when the action has not advanced', () => {
		expect(adminLoginView(undefined, '/admin/reports')).toEqual({
			step: 'password',
			returnTo: '/admin/reports',
			maskedEmail: null,
			fieldErrors: {},
			useBackup: false,
			backupCodes: []
		});
	});

	it('renders the authenticator step from the password action result', () => {
		expect(
			adminLoginView(
				{ step: 'totp', returnTo: '/admin/identity', maskedEmail: 'a•••@example.com' },
				'/admin'
			)
		).toEqual({
			step: 'totp',
			returnTo: '/admin/identity',
			maskedEmail: 'a•••@example.com',
			fieldErrors: {},
			useBackup: false,
			backupCodes: []
		});
	});

	it('keeps enrollment details on the first paint', () => {
		expect(
			adminLoginView(
				{
					step: 'enroll',
					secretBase32: 'SECRET',
					backupCodes: ['code-1']
				},
				'/admin'
			)
		).toEqual({
			step: 'enroll',
			returnTo: '/admin',
			maskedEmail: null,
			fieldErrors: {},
			useBackup: false,
			secretBase32: 'SECRET',
			backupCodes: ['code-1']
		});
	});

	it('keeps a wrong authenticator code on the authenticator step', () => {
		expect(
			adminLoginView(
				{
					step: 'totp',
					message: 'Invalid authenticator or backup code.',
					maskedEmail: 'a•••@example.com',
					fieldErrors: { totpCode: 'Invalid authenticator or backup code.' }
				},
				'/admin'
			).step
		).toBe('totp');
	});

	it('keeps the backup field after a rejected backup code', () => {
		const form = adminTotpRetry({
			usingBackup: true,
			returnTo: '/admin',
			maskedEmail: 'a•••@example.com',
			message: 'Invalid authenticator or backup code.',
			invalidField: true
		});
		expect(adminLoginView(form, '/admin')).toMatchObject({
			step: 'totp',
			useBackup: true,
			fieldErrors: { backupCode: 'Invalid authenticator or backup code.' }
		});
	});

	it('puts an empty authenticator submission back on the authenticator field', () => {
		const form = adminTotpRetry({
			usingBackup: false,
			returnTo: '/admin/reports',
			maskedEmail: 'a•••@example.com',
			message: 'Enter your authenticator code or a backup code.',
			invalidField: true
		});
		expect(form.fieldErrors).toEqual({
			totpCode: 'Enter your authenticator code or a backup code.'
		});
		expect(adminLoginView(form, '/admin').useBackup).toBe(false);
	});

	it('keeps a rate-limited backup attempt on the backup field without a field error', () => {
		const form = adminTotpRetry({
			usingBackup: true,
			returnTo: '/admin',
			maskedEmail: 'a•••@example.com',
			message: 'Too many attempts. Try again later.',
			invalidField: false
		});
		expect(form.fieldErrors).toBeUndefined();
		expect(adminLoginView(form, '/admin').useBackup).toBe(true);
	});

	it('keeps the setup QR code and backup codes after a wrong first code during enrollment', () => {
		const form = adminTotpRetry({
			usingBackup: false,
			returnTo: '/admin',
			maskedEmail: 'a•••@example.com',
			message: 'Invalid authenticator or backup code.',
			invalidField: true,
			enrollment: {
				otpauthUrl: 'otpauth://totp/x?secret=SECRET',
				qrImageUrl: 'data:image/svg+xml;base64,AAAA',
				secretBase32: 'SECRET',
				backupCodes: ['code-1', 'code-2']
			}
		});
		expect(adminLoginView(form, '/admin')).toEqual({
			step: 'enroll',
			returnTo: '/admin',
			maskedEmail: 'a•••@example.com',
			fieldErrors: { totpCode: 'Invalid authenticator or backup code.' },
			useBackup: false,
			otpauthUrl: 'otpauth://totp/x?secret=SECRET',
			qrImageUrl: 'data:image/svg+xml;base64,AAAA',
			secretBase32: 'SECRET',
			backupCodes: ['code-1', 'code-2']
		});
	});
});
