/** Keep Indian mobile numbers to exactly 10 digits (no country code in the field). */
export function digitsOnly(value: string, max = 10): string {
  return value.replace(/\D/g, '').slice(0, max);
}

export function formatPhoneDisplay(value: string): string {
  return digitsOnly(value);
}

export function toE164In(value: string): string {
  const d = digitsOnly(value);
  return d ? `+91${d}` : '';
}

export function isValidIndianMobile(value: string): boolean {
  const d = digitsOnly(value);
  return d.length === 10 && /^[6-9]/.test(d);
}
