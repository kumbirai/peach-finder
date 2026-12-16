export type AdminLoginField = 'email' | 'password' | 'totpCode' | 'backupCode';

export type AdminLoginForm = {
	message?: string;
	fieldErrors?: Partial<Record<AdminLoginField, string>>;
	step?: 'enroll' | 'totp';
	returnTo?: string;
	maskedEmail?: string;
	/** The submitted form included the backup-code field, so a failure must paint that field again. */
	useBackup?: boolean;
	otpauthUrl?: string;
	qrImageUrl?: string;
	secretBase32?: string;
	backupCodes?: string[];
};

export type AdminLoginView = {
	step: 'password' | 'enroll' | 'totp';
	returnTo: string;
	maskedEmail: string | null;
	fieldErrors: Partial<Record<AdminLoginField, string>>;
	useBackup: boolean;
	otpauthUrl?: string;
	qrImageUrl?: string;
	secretBase32?: string;
	backupCodes: string[];
};

/** Failure payload for the authenticator step. Field errors land on the field that was actually submitted. */
export function adminTotpRetry(input: {
	usingBackup: boolean;
	returnTo: string;
	maskedEmail: string;
	message: string;
	invalidField: boolean;
	/** Present while first-time setup is pending, so the QR code and backup codes stay on screen. */
	enrollment?: {
		otpauthUrl: string;
		qrImageUrl?: string;
		secretBase32: string;
		backupCodes: string[];
	};
}): AdminLoginForm {
	const payload: AdminLoginForm = {
		step: input.enrollment ? 'enroll' : 'totp',
		returnTo: input.returnTo,
		maskedEmail: input.maskedEmail,
		message: input.message,
		useBackup: input.enrollment ? false : input.usingBackup
	};
	if (input.enrollment) {
		payload.otpauthUrl = input.enrollment.otpauthUrl;
		payload.secretBase32 = input.enrollment.secretBase32;
		payload.backupCodes = input.enrollment.backupCodes;
		if (input.enrollment.qrImageUrl) payload.qrImageUrl = input.enrollment.qrImageUrl;
	}
	if (input.invalidField) {
		payload.fieldErrors = payload.useBackup
			? { backupCode: input.message }
			: { totpCode: input.message };
	}
	return payload;
}

/** Password, enrollment, and TOTP screens are determined by the action result so the first HTML paint matches the server, not a client effect. */
export function adminLoginView(
	form: AdminLoginForm | null | undefined,
	fallbackReturnTo: string
): AdminLoginView {
	if (form?.step === 'enroll') {
		const view: AdminLoginView = {
			step: 'enroll',
			returnTo: form.returnTo ?? fallbackReturnTo,
			maskedEmail: form.maskedEmail ?? null,
			fieldErrors: form.fieldErrors ?? {},
			useBackup: false,
			backupCodes: form.backupCodes ?? []
		};
		if (form.otpauthUrl) view.otpauthUrl = form.otpauthUrl;
		if (form.qrImageUrl) view.qrImageUrl = form.qrImageUrl;
		if (form.secretBase32) view.secretBase32 = form.secretBase32;
		return view;
	}
	if (form?.step === 'totp') {
		return {
			step: 'totp',
			returnTo: form.returnTo ?? fallbackReturnTo,
			maskedEmail: form.maskedEmail ?? null,
			fieldErrors: form.fieldErrors ?? {},
			useBackup: form.useBackup === true,
			backupCodes: []
		};
	}
	return {
		step: 'password',
		returnTo: fallbackReturnTo,
		maskedEmail: null,
		fieldErrors: form?.fieldErrors ?? {},
		useBackup: false,
		backupCodes: []
	};
}
