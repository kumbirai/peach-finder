import type { UseCaseError, ValidationIssue } from './result';
import { ERROR_CODES, type ErrorCode } from './event-catalog';
import { rateLimitMessage } from './rate-limit-message';

export type SuccessEnvelope<T> = {
	data: T;
	meta?: { nextCursor: string | null } & Record<string, string | number | null>;
};

export type ErrorEnvelope = {
	error: {
		code: ErrorCode;
		message: string;
		fields: ValidationIssue[] | null;
	};
};

export function success<T>(data: T, meta?: SuccessEnvelope<T>['meta']): SuccessEnvelope<T> {
	return meta ? { data, meta } : { data };
}

type CodedReason = { code: ErrorCode; message: string };

/** Machine reasons a use case can return, mapped to their stable API code and user copy. */
const CONFLICT_CODES: Record<string, CodedReason> = {
	VERIFICATION_ALREADY_PENDING: {
		code: ERROR_CODES.VERIFICATION_ALREADY_PENDING,
		message: 'You already have a verification submission under review.'
	},
	REVIEW_ALREADY_EXISTS: {
		code: ERROR_CODES.REVIEW_ALREADY_EXISTS,
		message: 'You already reviewed this provider.'
	},
	REPLY_ALREADY_EXISTS: {
		code: ERROR_CODES.REPLY_ALREADY_EXISTS,
		message: 'You already replied to this review.'
	},
	EFT_LINE_ALREADY_APPLIED: {
		code: ERROR_CODES.EFT_LINE_ALREADY_APPLIED,
		message: 'That statement line has already been resolved.'
	}
};

const PRECONDITION_CODES: Record<string, CodedReason> = {
	PAYMENT_METHOD_REQUIRED: {
		code: ERROR_CODES.PAYMENT_METHOD_REQUIRED,
		message: 'Add a card, or choose another way to pay.'
	},
	REVIEW_INELIGIBLE: {
		code: ERROR_CODES.REVIEW_INELIGIBLE,
		message: 'You can review after your conversation is 24 hours old.'
	},
	RAIL_DISABLED: {
		code: ERROR_CODES.RAIL_DISABLED,
		message: 'That way to pay is not available right now. Choose another.'
	},
	VOUCHER_REJECTED: {
		code: ERROR_CODES.VOUCHER_REJECTED,
		message: 'That voucher could not be used. Check the PIN and the voucher type, then try again.'
	}
};

/** Dependencies whose outage is a payment-provider outage (PSP_UNAVAILABLE). */
const PAYMENT_DEPENDENCIES = new Set(['paystack', 'open_banking', 'voucher_issuer']);

export function useCaseErrorToHttp(error: UseCaseError): { status: number; body: ErrorEnvelope } {
	switch (error.kind) {
		case 'forbidden':
			return {
				status: 403,
				body: {
					error: {
						code: error.reason === 'blocked' ? ERROR_CODES.BLOCKED : ERROR_CODES.FORBIDDEN,
						message:
							error.reason === 'blocked'
								? 'You cannot message this person.'
								: 'You cannot do that.',
						fields: null
					}
				}
			};
		case 'not_found':
			return {
				status: 404,
				body: {
					error: {
						code:
							error.resource === 'thread' ? ERROR_CODES.THREAD_NOT_FOUND : ERROR_CODES.NOT_FOUND,
						message: 'We could not find that.',
						fields: null
					}
				}
			};
		case 'conflict': {
			const coded = CONFLICT_CODES[error.reason];
			return {
				status: 409,
				body: {
					error: {
						code: coded?.code ?? ERROR_CODES.CONFLICT,
						message: friendlyOr(error.reason, coded?.message ?? 'That change could not be saved.'),
						fields: null
					}
				}
			};
		}
		case 'validation_failed':
			return {
				status: 422,
				body: {
					error: {
						code: ERROR_CODES.VALIDATION_FAILED,
						message: 'Please fix the highlighted fields.',
						fields: error.issues
					}
				}
			};
		case 'rate_limited':
			return {
				status: 429,
				body: {
					error: {
						code:
							error.reason === ERROR_CODES.VOUCHER_ATTEMPTS_EXCEEDED
								? ERROR_CODES.VOUCHER_ATTEMPTS_EXCEEDED
								: ERROR_CODES.RATE_LIMITED,
						message: rateLimitMessage(error),
						fields: null
					}
				}
			};
		case 'unavailable':
			return {
				status: 503,
				body: {
					error: {
						code: PAYMENT_DEPENDENCIES.has(error.dependency)
							? ERROR_CODES.PSP_UNAVAILABLE
							: ERROR_CODES.UNAVAILABLE,
						message: 'A service we need is temporarily unavailable. Try again shortly.',
						fields: null
					}
				}
			};
		case 'precondition_failed': {
			const coded = PRECONDITION_CODES[error.reason];
			return {
				status: 412,
				body: {
					error: {
						code: coded?.code ?? ERROR_CODES.PRECONDITION_FAILED,
						message: friendlyOr(error.reason, coded?.message ?? 'That is not available yet.'),
						fields: null
					}
				}
			};
		}
	}
}

export function unauthenticatedHttp(): { status: number; body: ErrorEnvelope } {
	return {
		status: 401,
		body: {
			error: {
				code: ERROR_CODES.UNAUTHENTICATED,
				message: 'Please sign in to continue.',
				fields: null
			}
		}
	};
}

export function internalHttp(): { status: number; body: ErrorEnvelope } {
	return {
		status: 500,
		body: {
			error: {
				code: ERROR_CODES.INTERNAL,
				message: 'Something went wrong. Please try again.',
				fields: null
			}
		}
	};
}

export function encodeCursor(payload: Record<string, string | number>): string {
	return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): Record<string, string | number> | null {
	try {
		const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
		return parsed as Record<string, string | number>;
	} catch {
		return null;
	}
}

function friendlyOr(reason: string, fallback: string): string {
	if (reason.includes(' ') && !reason.includes('_')) return reason;
	return fallback;
}
