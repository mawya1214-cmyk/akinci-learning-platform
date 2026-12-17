export const ADMIN_EMAIL =
  (import.meta.env?.VITE_ADMIN_EMAIL as string | undefined)?.trim() || 'mawya1214@gmail.com';

export const SUDAN_STATES: string[] = [
  'الخرطوم',
  'الجزيرة',
  'البحر الأحمر',
  'كسلا',
  'القضارف',
  'سنار',
  'النيل الأبيض',
  'النيل الأزرق',
  'نهر النيل',
  'الشمالية',
  'شمال كردفان',
  'جنوب كردفان',
  'غرب كردفان',
  'شمال دارفور',
  'جنوب دارفور',
  'شرق دارفور',
  'وسط دارفور',
  'غرب دارفور',
];

export const CERT_ID_REGEX = /^SYEA-2026-[A-Z0-9]{6}$/;

/**
 * Generates a deterministic 16-char certificate ID (SYEA-2026-XXXXXX) per UID
 * to guarantee idempotent single-certificate issuance per learner.
 */
export function generateCertIdForUid(uid: string): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < uid.length; i++) {
    const ch = uid.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b) >>> 0;
  }
  let suffix = '';
  let combined = BigInt(h1) * BigInt(0x100000000) + BigInt(h2);
  const base = BigInt(alphabet.length);
  for (let i = 0; i < 6; i++) {
    const idx = Number(combined % base);
    suffix += alphabet[idx];
    combined = combined / base;
  }
  return `SYEA-2026-${suffix}`;
}
