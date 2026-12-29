export function toTermiiPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');

  return `234${digits.replace(/^(?:234)?0?/, '')}`;
}
