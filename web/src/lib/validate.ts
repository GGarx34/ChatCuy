/**
 * Validasi input sisi klien. Kembalikan pesan galat Indonesia atau null.
 * Dipakai bersama aria-invalid + <p className="error"> di form.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value: string): string | null {
  if (!value) return "Email wajib diisi";
  if (!EMAIL_RE.test(value)) return "Format email tidak sesuai, contoh: nama@toko.com";
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return "Password wajib diisi";
  if (value.length < 8) return "Password minimal 8 karakter";
  return null;
}

export function validateMatch(a: string, b: string): string | null {
  if (a !== b) return "Ulangi password tidak sama";
  return null;
}
