/**
After a refused submit, moves focus to the first invalid field, or to the form-level alert (the
focus scrolls it into view): with the phone keyboard open, the submit button may sit far below the errors.
*/
export function focusFirstError(form: HTMLFormElement): void {
  const target = form.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"][tabindex]');
  target?.focus();
}
