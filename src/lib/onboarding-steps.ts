export type OnboardingStep = 'photos' | 'intro' | 'services' | 'languages' | 'area' | 'publish';

export const ONBOARDING_STEP_LABELS: Record<OnboardingStep, string> = {
	photos: 'Photos',
	intro: 'Introduction',
	services: 'Services',
	languages: 'Languages',
	area: 'Area',
	publish: 'Publish'
};
