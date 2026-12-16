// An e-mail address is personal data: the logs only show a masked form (cahier § 8.3, risk R12).
// "camille.martin@example.org" becomes "c***@example.org": enough to tell two domains apart, not to find the person.
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@');
  return at < 1 ? '***' : `${address.charAt(0)}***${address.slice(at)}`;
}
