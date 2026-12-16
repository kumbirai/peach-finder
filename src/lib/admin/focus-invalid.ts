/** Move focus to the first invalid control inside a form after a failed action. */
export function focusFirstInvalid(root: ParentNode = document): void {
	const field = root.querySelector<HTMLElement>('[aria-invalid="true"]');
	field?.focus();
}
