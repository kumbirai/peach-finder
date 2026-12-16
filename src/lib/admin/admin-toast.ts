export type AdminToastLink = { href: string; label: string };

export type AdminToastAction = { label: string; run: () => void };

export type AdminToast = {
	message: string;
	link: AdminToastLink | null;
	action: AdminToastAction | null;
};

type Listener = (toast: AdminToast | null) => void;

let current: AdminToast | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

function publish(next: AdminToast | null) {
	current = next;
	for (const listener of listeners) listener(current);
}

export function subscribeAdminToast(listener: Listener): () => void {
	listeners.add(listener);
	listener(current);
	return () => listeners.delete(listener);
}

export function dismissAdminToast() {
	if (timer) clearTimeout(timer);
	timer = null;
	publish(null);
}

/** One status message. An optional action (for example Undo) stays available until it dismisses. */
export function showAdminToast(
	message: string,
	link?: AdminToastLink | null,
	action?: AdminToastAction | null
) {
	if (timer) clearTimeout(timer);
	publish({ message, link: link ?? null, action: action ?? null });
	timer = setTimeout(() => {
		timer = null;
		publish(null);
	}, 10_000);
}
