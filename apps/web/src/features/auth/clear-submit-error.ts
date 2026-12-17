import type { AnyFieldApi } from '@tanstack/react-form';

/*
A submit error (Zod or API) no longer applies once the user changes the field.
*/
export function clearSubmitError({ fieldApi }: { fieldApi: AnyFieldApi }): void {
  fieldApi.setMeta((meta) => ({ ...meta, errorMap: { ...meta.errorMap, onSubmit: undefined } }));
}
