import type { Database } from '../../../db';
import type { PhotoId, ProviderProfileId, UserId, VerificationCaseId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type { VerificationOwnerView } from '../domain/verification-status';

export type VerificationCaseDto = {
	caseId: VerificationCaseId;
	providerProfileId: ProviderProfileId;
	status: 'pending';
	submittedAt: string;
	docPhotoIds: string[];
};

type ClaimInput = {
	ownerId: UserId;
	providerProfileId: ProviderProfileId;
	docPhotoIds: string[];
	now: Date;
};

type Dependencies = {
	validatePhotos: (
		db: Database,
		ownerId: UserId,
		photoIds: PhotoId[]
	) => Promise<Result<unknown, UseCaseError>>;
	getStatus: (db: Database, providerProfileId: ProviderProfileId) => Promise<VerificationOwnerView>;
	findOpenCase: (db: Database, providerProfileId: ProviderProfileId) => Promise<boolean>;
	insertPendingCase: (
		db: Database,
		input: { providerProfileId: ProviderProfileId; docPhotoIds: PhotoId[]; now: Date }
	) => Promise<VerificationCaseDto>;
};

function validationIssue(path: string, message: string): UseCaseError {
	return { kind: 'validation_failed', issues: [{ path, message }] };
}

function isUniqueViolation(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		'code' in error &&
		(error as { code: string }).code === '23505'
	);
}

function guardSubmission(
	status: VerificationOwnerView['status'],
	mode: 'submit' | 'resubmit'
): Result<never, UseCaseError> | null {
	if (status === 'approved') {
		return Err({ kind: 'conflict', reason: 'Your identity is already verified.' });
	}
	if (mode === 'resubmit' && status === 'never_submitted') {
		return Err({
			kind: 'precondition_failed',
			reason: 'You need a rejected submission before you can resubmit.'
		});
	}
	return null;
}

export function createVerificationClaimUseCases(dependencies: Dependencies) {
	async function submit(
		db: Database,
		input: ClaimInput,
		mode: 'submit' | 'resubmit'
	): Promise<Result<VerificationCaseDto, UseCaseError>> {
		// The checklist is a government ID photo and a selfie: two distinct documents (US-VERIF-01).
		if (new Set(input.docPhotoIds).size !== 2) {
			return Err(
				validationIssue('docPhotoIds', 'Upload both your government ID photo and a selfie.')
			);
		}

		const photoIds = input.docPhotoIds as PhotoId[];
		const validated = await dependencies.validatePhotos(db, input.ownerId, photoIds);
		if (!validated.ok) return validated;

		const ownerStatus = await dependencies.getStatus(db, input.providerProfileId);
		const blocked = guardSubmission(ownerStatus.status, mode);
		if (blocked) return blocked;

		if (await dependencies.findOpenCase(db, input.providerProfileId)) {
			return Err({ kind: 'conflict', reason: 'VERIFICATION_ALREADY_PENDING' });
		}

		try {
			const created = await dependencies.insertPendingCase(db, {
				providerProfileId: input.providerProfileId,
				docPhotoIds: photoIds,
				now: input.now
			});
			return Ok(created);
		} catch (error) {
			if (isUniqueViolation(error)) {
				return Err({ kind: 'conflict', reason: 'VERIFICATION_ALREADY_PENDING' });
			}
			throw error;
		}
	}

	return {
		submitVerificationClaim: (db: Database, input: ClaimInput) => submit(db, input, 'submit'),
		resubmitVerificationClaim: (db: Database, input: ClaimInput) => submit(db, input, 'resubmit')
	};
}
