import { z } from 'zod';

/**
Input rules of the reference form; real screens declare their own schema the same way.
*/
export const referenceFormSchema = z.object({
  email: z.email('Saisissez une adresse e-mail valide.'),
  nickname: z
    .string()
    .trim()
    .min(3, 'Le pseudo doit contenir au moins 3 caractères.')
    .max(30, 'Le pseudo doit contenir au plus 30 caractères.'),
});

export type ReferenceFormValues = z.infer<typeof referenceFormSchema>;
