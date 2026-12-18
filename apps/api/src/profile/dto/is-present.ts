/**
For `@ValidateIf`: an absent field is left as it is, but null is validated, so refused
(`@IsOptional` would let null through to the database).
*/
export function isPresent(_dto: object, value: unknown): boolean {
  return value !== undefined;
}
