import { DomainError } from './errors';
import type { PeriodType } from './types';

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const YEAR_RE = /^\d{4}$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toWibDateString(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

export function todayWib(now: Date = new Date()): string {
  return toWibDateString(now);
}

export function currentMonthWib(now: Date = new Date()): string {
  return todayWib(now).slice(0, 7);
}

export function currentYearWib(now: Date = new Date()): string {
  return todayWib(now).slice(0, 4);
}

export function isValidDateString(value: string): boolean {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export function isValidMonthString(value: string): boolean {
  if (typeof value !== 'string' || !MONTH_RE.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function isValidYearString(value: string): boolean {
  if (typeof value !== 'string' || !YEAR_RE.test(value)) return false;
  const year = Number(value);
  return year >= 2000 && year <= 2100;
}

export function addDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Selisih hari `toDate - fromDate` berdasarkan tanggal kalender. */
export function diffDays(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/** Membuat ISO timestamp UTC dari tanggal & jam WIB. */
export function wibIso(dateStr: string, timeStr: string = '10:00:00'): string {
  return new Date(`${dateStr}T${timeStr}+07:00`).toISOString();
}

export function formatDateId(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateStr}T00:00:00Z`));
}

export function formatDateLongId(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr || '-';
  const [year, month, day] = dateStr.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatMonthLongId(monthValue: string): string {
  if (!isValidMonthString(monthValue)) return monthValue || '-';
  const [year, month] = monthValue.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
  return `${formatted} WIB`;
}

export function formatDateTimeCompactId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export interface PeriodRange {
  period_type: PeriodType;
  period_value: string;
  label: string;
  file_part: string;
  start_iso: string;
  end_iso: string;
  start_ms: number;
  end_ms: number;
}

export const CUSTOM_PERIOD_SEPARATOR = '..';

/** Menyusun nilai periode rentang tanggal, mis. `2026-06-01..2026-06-15`. */
export function customPeriodValue(startDate: string, endDate: string): string {
  return `${startDate}${CUSTOM_PERIOD_SEPARATOR}${endDate}`;
}

export function parseCustomPeriodValue(value: string): {
  start: string;
  end: string;
} {
  if (typeof value !== 'string') {
    throw new DomainError('Rentang tanggal laporan tidak valid.');
  }
  const parts = value.split(CUSTOM_PERIOD_SEPARATOR);
  if (parts.length !== 2) {
    throw new DomainError('Rentang tanggal laporan tidak valid.');
  }
  const [start, end] = parts;
  if (!isValidDateString(start) || !isValidDateString(end)) {
    throw new DomainError('Tanggal mulai dan tanggal akhir laporan harus valid.');
  }
  if (end < start) {
    throw new DomainError(
      'Tanggal akhir laporan tidak boleh lebih awal dari tanggal mulai.',
    );
  }
  return { start, end };
}

export function getPeriodRange(type: PeriodType, value: string): PeriodRange {
  if (type === 'daily') {
    if (!isValidDateString(value)) {
      throw new DomainError('Tanggal laporan tidak valid.');
    }
    const startIso = `${value}T00:00:00.000+07:00`;
    const endIso = `${value}T23:59:59.999+07:00`;
    return {
      period_type: type,
      period_value: value,
      label: `Harian — ${formatDateLongId(value)}`,
      file_part: `harian-${value}`,
      start_iso: startIso,
      end_iso: endIso,
      start_ms: Date.parse(startIso),
      end_ms: Date.parse(endIso),
    };
  }

  if (type === 'monthly') {
    if (!isValidMonthString(value)) {
      throw new DomainError('Bulan laporan tidak valid.');
    }
    const [year, month] = value.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startIso = `${value}-01T00:00:00.000+07:00`;
    const endIso = `${value}-${pad2(lastDay)}T23:59:59.999+07:00`;
    return {
      period_type: type,
      period_value: value,
      label: `Bulanan — ${formatMonthLongId(value)}`,
      file_part: `bulanan-${value}`,
      start_iso: startIso,
      end_iso: endIso,
      start_ms: Date.parse(startIso),
      end_ms: Date.parse(endIso),
    };
  }

  if (type === 'custom') {
    const { start, end } = parseCustomPeriodValue(value);
    const startIso = `${start}T00:00:00.000+07:00`;
    const endIso = `${end}T23:59:59.999+07:00`;
    return {
      period_type: type,
      period_value: customPeriodValue(start, end),
      label: `Rentang Tanggal — ${formatDateLongId(start)} s.d. ${formatDateLongId(end)}`,
      file_part: `rentang-${start}-sd-${end}`,
      start_iso: startIso,
      end_iso: endIso,
      start_ms: Date.parse(startIso),
      end_ms: Date.parse(endIso),
    };
  }

  if (!isValidYearString(value)) {
    throw new DomainError('Tahun laporan tidak valid.');
  }
  const startIso = `${value}-01-01T00:00:00.000+07:00`;
  const endIso = `${value}-12-31T23:59:59.999+07:00`;
  return {
    period_type: type,
    period_value: value,
    label: `Tahunan — ${value}`,
    file_part: `tahunan-${value}`,
    start_iso: startIso,
    end_iso: endIso,
    start_ms: Date.parse(startIso),
    end_ms: Date.parse(endIso),
  };
}

export function isWithinRange(iso: string | null | undefined, range: PeriodRange): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return !Number.isNaN(ms) && ms >= range.start_ms && ms <= range.end_ms;
}
