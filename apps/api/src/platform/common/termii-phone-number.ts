export function toTermiiPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');

  if (digits.startsWith('0')) {
    return `234${digits.substring(1)}`;
  }

  return digits.startsWith('234') ? digits : `234${digits}`;
}
