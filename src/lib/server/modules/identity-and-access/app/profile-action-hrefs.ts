import type { AuthContext } from '../../../shared/auth-context';
import type { GatedAction } from '../domain/sign-in-intent';
import { gatedActionHref } from './sign-in-url';

export type ProfileActionHrefs = {
	message: string;
	review: string;
	report: string;
	block: string;
};

function hrefForAction(
	action: GatedAction,
	providerProfileId: string,
	profilePath: string,
	viewer: AuthContext
): string {
	if (!viewer.userId) {
		return gatedActionHref(action, profilePath, providerProfileId);
	}
	if (action === 'message' && viewer.hasRole('seeker')) {
		return `/messages/compose/${providerProfileId}`;
	}
	if (action === 'review' && viewer.hasRole('seeker')) {
		return `/provider/${providerProfileId}/review`;
	}
	if (action === 'block' && viewer.hasRole('seeker')) {
		return `/provider/${providerProfileId}/block`;
	}
	if (action === 'report') {
		return `/provider/${providerProfileId}/report`;
	}
	return gatedActionHref(action, profilePath, providerProfileId);
}

export function resolveProfileActionHrefs(
	providerProfileId: string,
	profilePath: string,
	viewer: AuthContext
): ProfileActionHrefs {
	return {
		message: hrefForAction('message', providerProfileId, profilePath, viewer),
		review: hrefForAction('review', providerProfileId, profilePath, viewer),
		report: hrefForAction('report', providerProfileId, profilePath, viewer),
		block: hrefForAction('block', providerProfileId, profilePath, viewer)
	};
}
