export const AVAILABILITY_SAVE_ERROR = 'Could not update your availability. Please try again.';

export type AvailabilityToggleSettlement = {
	override: boolean | null;
	errorMessage: string | null;
};

/**
 * Holds the optimistic availability until the form result is applied.
 * Clearing the override first lets the control flash the previous server state
 * while the save is still in flight. A failed save changed nothing on the server, so the
 * override is dropped and the control follows server state again (including expiry).
 */
export async function settleAvailabilityToggle(input: {
	resultType: string;
	applyResult: () => Promise<void>;
}): Promise<AvailabilityToggleSettlement> {
	if (input.resultType === 'failure') {
		return { override: null, errorMessage: AVAILABILITY_SAVE_ERROR };
	}

	await input.applyResult();
	return { override: null, errorMessage: null };
}
