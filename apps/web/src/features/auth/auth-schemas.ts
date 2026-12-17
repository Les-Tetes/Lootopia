import { z } from 'zod';

import { PASSWORD_MAX_LENGTH, unmetCriteria } from './password-criteria';

// No `new Function` probe: the forms keep working under a Content Security Policy without 'unsafe-eval'.
z.config({ jitless: true });

const email = z.email('Saisissez une adresse e-mail valide.');

export const registerSchema = z.object({
  email,
  nickname: z
    .string()
    .trim()
    .min(3, 'Le pseudo doit contenir au moins 3 caractères.')
    .max(30, 'Le pseudo doit contenir au plus 30 caractères.')
    .regex(
      /^[\p{L}\p{N} ._-]+$/u,
      'Le pseudo ne peut contenir que des lettres, des chiffres, des espaces, des points, des tirets et des tirets bas.',
    ),
  password: z
    .string()
    .max(
      PASSWORD_MAX_LENGTH,
      `Le mot de passe doit contenir au plus ${String(PASSWORD_MAX_LENGTH)} caractères.`,
    )
    .superRefine((password, context) => {
      const missing = unmetCriteria(password);
      if (missing.length > 0) {
        context.addIssue({
          code: 'custom',
          message: `Il manque au mot de passe : ${missing.map((criterion) => criterion.label).join(', ')}.`,
        });
      }
    }),
  acceptTerms: z
    .boolean()
    .refine(
      (value) => value,
      'Acceptez les conditions générales d’utilisation pour créer un compte.',
    ),
  confirmMinimumAge: z
    .boolean()
    .refine((value) => value, 'Le compte est réservé aux personnes d’au moins 15 ans.'),
});

export type RegisterValues = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Saisissez votre adresse e-mail.'),
  password: z.string().min(1, 'Saisissez votre mot de passe.'),
});

export type LoginValues = z.infer<typeof loginSchema>;
