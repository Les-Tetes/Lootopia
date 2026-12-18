import { ValidateBy } from 'class-validator';

/*
Look-alike nicknames (unicode confusables). NFKC folds the compatibility forms into their usual letter
(fullwidth 'Ａｄｍｉｎ', mathematical bold '𝐀𝐝𝐦𝐢𝐧', ligatures...), so that the unique index on lower(pseudo)
sees 'Admin'. A nickname that mixes Latin, Greek and Cyrillic letters ('Explоrer' with a Cyrillic 'о') is
refused: those three scripts share most of their shapes. A whole-script look-alike (all Cyrillic) stays possible.
*/
export function normaliseNickname({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().normalize('NFKC') : value;
}

const LOOK_ALIKE_SCRIPTS = [/\p{Script=Latin}/u, /\p{Script=Greek}/u, /\p{Script=Cyrillic}/u];

export function isMixingLookAlikeScripts(value: string): boolean {
  return LOOK_ALIKE_SCRIPTS.filter((script) => script.test(value)).length > 1;
}

export function IsSingleScript(): PropertyDecorator {
  return ValidateBy({
    name: 'isSingleScript',
    validator: {
      validate: (value: unknown): boolean =>
        typeof value !== 'string' || !isMixingLookAlikeScripts(value),
      defaultMessage: (): string => 'nickname may not mix Latin, Greek and Cyrillic letters',
    },
  });
}
