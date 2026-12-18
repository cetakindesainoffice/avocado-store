import { DomainError } from './errors';

/** Mengubah input menjadi integer, atau null jika bukan bilangan bulat valid. */
export function parseInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

export function requirePositiveInt(value: unknown, label: string): number {
  const parsed = parseInteger(value);
  if (parsed === null || parsed < 1) {
    throw new DomainError(`${label} harus berupa bilangan bulat positif (tanpa desimal).`);
  }
  return parsed;
}

export function requireNonNegativeInt(value: unknown, label: string): number {
  const parsed = parseInteger(value);
  if (parsed === null || parsed < 0) {
    throw new DomainError(`${label} harus berupa bilangan bulat tidak negatif (tanpa desimal).`);
  }
  return parsed;
}

export function requirePositiveMoney(value: unknown, label: string): number {
  const parsed = parseInteger(value);
  if (parsed === null || parsed < 1) {
    throw new DomainError(`${label} harus berupa Rupiah bulat lebih dari 0.`);
  }
  return parsed;
}

export function requireNonEmpty(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${label} wajib diisi.`);
  }
  return value.trim();
}

export function optionalTrimmed(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

export function parseIntegerInput(value: string): number | null {
  return parseInteger(value);
}
