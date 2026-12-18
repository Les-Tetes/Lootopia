// An e-mail address is personal data: when a log line must refer to one, it only shows a masked form (cahier § 8.3,
// risk R12). "camille.martin@marie-durand.fr" becomes "c***@***.fr": the domain is masked too, since a personal
// domain would point to the person. Prefer an identifier (user id, job id) when there is one.
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@');
  if (at < 1) {
    return '***';
  }
  const domain = address.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const topLevelDomain = dot === -1 ? '' : domain.slice(dot);
  return `${address.charAt(0)}***@***${topLevelDomain}`;
}
