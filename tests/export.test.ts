import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { todayWib } from '@/lib/domain/dates';
import { buildReport } from '@/lib/domain/reports';
import { exportReportExcel } from '@/lib/export/excel';
import { exportReportPdf } from '@/lib/export/pdf';
import { createSeedDatabase } from '@/lib/seed';

describe('Ekspor laporan Excel & PDF', () => {
  const now = new Date('2026-06-15T05:00:00.000Z'); // 12:00 WIB
  const today = todayWib(now);
  const db = createSeedDatabase(now);
  let previousCwd = '';
  let dir = '';

  beforeAll(() => {
    previousCwd = process.cwd();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avocadoid-export-'));
    process.chdir(dir);
  });

  afterAll(() => {
    if (previousCwd) process.chdir(previousCwd);
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('mengekspor laporan rentang tanggal dengan nama berkas sesuai rentang', async () => {
    const report = buildReport(
      db,
      'custom',
      '2026-06-14..2026-06-15',
      now,
    );
    expect(report.file_part).toBe('rentang-2026-06-14-sd-2026-06-15');
    await exportReportExcel(report);
    await exportReportPdf(report);

    const xlsxFile = path.join(
      dir,
      'laporan-rentang-2026-06-14-sd-2026-06-15.xlsx',
    );
    const pdfFile = path.join(
      dir,
      'laporan-rentang-2026-06-14-sd-2026-06-15.pdf',
    );
    expect(fs.existsSync(xlsxFile)).toBe(true);
    expect(fs.existsSync(pdfFile)).toBe(true);
    const workbook = XLSX.readFile(xlsxFile);
    expect(workbook.SheetNames).toHaveLength(5);
    expect(fs.readFileSync(pdfFile).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('Excel berisi 5 sheet dengan ringkasan, Nilai Susut terpisah, dan angka numerik', async () => {
    const report = buildReport(db, 'daily', today, now);
    await exportReportExcel(report);

    const file = path.join(dir, `laporan-harian-${today}.xlsx`);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).size).toBeGreaterThan(2000);

    const workbook = XLSX.readFile(file);
    expect(workbook.SheetNames).toEqual([
      'Ringkasan',
      'Penjualan',
      'Susut',
      'Konversi',
      'Stok',
    ]);

    const summary = XLSX.utils.sheet_to_json<unknown[]>(
      workbook.Sheets.Ringkasan,
      { header: 1 },
    );
    const summaryMap = new Map(
      summary
        .filter((row) => row.length >= 2)
        .map((row) => [String(row[0]), row[1]]),
    );
    expect(summaryMap.get('Omzet')).toBe(104_000);
    expect(summaryMap.get('HPP / Modal Terjual')).toBe(54_000);
    expect(summaryMap.get('NILAI SUSUT (TERPISAH DARI OMZET)')).toBe(34_000);
    expect(report.summary.transaction_count).toBe(1);

    const sales = XLSX.utils.sheet_to_json<unknown[]>(
      workbook.Sheets.Penjualan,
      { header: 1 },
    );
    expect(sales[0]).toEqual([
      'Tanggal Konfirmasi',
      'Kode Pesanan',
      'Pelanggan',
      'Metode Bayar',
      'Rincian Item',
      'Omzet',
      'HPP',
      'Laba Kotor',
    ]);
    expect(sales[1][2]).toBe('Bapak Dimas');
    expect(sales[1][5]).toBe(104_000);
    expect(sales[2]).toEqual(['TOTAL', '', '', '', '', 104_000, 54_000, 50_000]);

    const waste = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets.Susut, {
      header: 1,
    });
    expect(waste[0]).toEqual([
      'Tanggal',
      'Produk',
      'Kode Batch',
      'Qty',
      'Satuan',
      'Alasan',
      'Nilai Susut',
    ]);
    expect(waste[1][6]).toBe(34_000);

    const conversion = XLSX.utils.sheet_to_json<unknown[]>(
      workbook.Sheets.Konversi,
      { header: 1 },
    );
    expect(conversion[0]).toContain('Batch Sumber');
    expect(conversion.length).toBeGreaterThanOrEqual(2);

    const stock = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets.Stok, {
      header: 1,
    });
    expect(stock[0]).toContain('Sisa');
    expect(stock.length).toBe(1 + report.stock.length);
  });

  it('PDF dibuat sebagai berkas PDF valid dengan ukuran wajar', async () => {
    const report = buildReport(db, 'monthly', '2026-06', now);
    await exportReportPdf(report);

    const file = path.join(dir, 'laporan-bulanan-2026-06.pdf');
    expect(fs.existsSync(file)).toBe(true);
    const buffer = fs.readFileSync(file);
    expect(buffer.length).toBeGreaterThan(5000);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(buffer.subarray(-6).toString('latin1')).toContain('%%EOF');
  });
});
