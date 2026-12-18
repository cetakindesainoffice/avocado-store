import * as XLSX from 'xlsx';
import type { Report } from '@/lib/domain/types';
import { formatDateTimeCompactId, formatDateTimeId } from '@/lib/domain/dates';
import {
  BATCH_STATUS_LABELS,
  formatRupiah,
  PAYMENT_LABELS,
  unitDisplayLabel,
} from '@/lib/domain/format';

type CellValue = string | number | null | undefined;

function makeSheet(
  rows: CellValue[][],
  widths: number[],
  moneyCols: number[] = [],
): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(
    rows.map((row) => row.map((value) => (value === null || value === undefined ? '' : value))),
  );
  ws['!cols'] = widths.map((wch) => ({ wch }));
  for (let r = 0; r < rows.length; r += 1) {
    for (const c of moneyCols) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref] as (XLSX.CellObject & { s?: unknown }) | undefined;
      if (cell) {
        if (cell.t === 'n') cell.z = '#,##0';
        if (r === 0) {
          // Best-effort style (didukung penuh pada SheetJS versi berbayar).
          cell.s = { font: { bold: true } };
        }
      }
    }
  }
  return ws;
}

export async function exportReportExcel(report: Report): Promise<void> {
  const s = report.summary;

  /* Ringkasan */
  const summaryRows: CellValue[][] = [
    [report.store_name],
    [`Laporan ${report.label}`],
    [`Dibuat: ${formatDateTimeId(report.generated_at)}`],
    [],
    ['Metrik', 'Nilai'],
    ['Omzet', s.omzet],
    ['Jumlah Transaksi', s.transaction_count],
    ['Unit Terjual Alpukat Segar (kg)', s.fresh_kg_sold],
    ['Unit Terjual Alpukat Frozen (pack 500 g)', s.frozen_packs_sold],
    ['Total Konversi Masuk (kg)', s.conversion_kg],
    ['Total Hasil Konversi (pack 500 g)', s.conversion_packs],
    ['HPP / Modal Terjual', s.hpp],
    ['Estimasi Laba Kotor (Omzet - HPP)', s.gross_profit],
    [],
    ['NILAI SUSUT (TERPISAH DARI OMZET)', s.waste_loss],
    [],
    ['Catatan: Nilai Susut adalah estimasi kerugian modal barang busuk/terbuang dan tidak termasuk dalam omzet maupun laba kotor.'],
  ];
  const summarySheet = makeSheet(summaryRows, [52, 22], [1]);

  /* Penjualan */
  const salesRows: CellValue[][] = [
    ['Tanggal Konfirmasi', 'Kode Pesanan', 'Pelanggan', 'Metode Bayar', 'Rincian Item', 'Omzet', 'HPP', 'Laba Kotor'],
  ];
  if (report.transactions.length === 0) {
    salesRows.push(['Tidak ada transaksi terkonfirmasi pada periode ini.', '', '', '', '', '', '', '']);
  } else {
    for (const trx of report.transactions) {
      const itemText = trx.items
        .map(
          (item) =>
            `${item.product_name}: ${item.qty} ${item.unit_label === 'kg' ? 'kg' : 'pack 500 g'} @ ${formatRupiah(item.unit_price)}`,
        )
        .join('; ');
      salesRows.push([
        formatDateTimeCompactId(trx.order.confirmed_at),
        trx.order.order_code,
        trx.order.customer_name,
        PAYMENT_LABELS[trx.order.payment_method],
        itemText,
        trx.order.total_amount,
        trx.hpp,
        trx.gross_profit,
      ]);
    }
    salesRows.push(['TOTAL', '', '', '', '', s.omzet, s.hpp, s.gross_profit]);
  }
  const salesSheet = makeSheet(
    salesRows,
    [20, 20, 20, 16, 64, 14, 14, 14],
    [5, 6, 7],
  );

  /* Susut */
  const wasteRows: CellValue[][] = [
    ['Tanggal', 'Produk', 'Kode Batch', 'Qty', 'Satuan', 'Alasan', 'Nilai Susut'],
  ];
  if (report.wastes.length === 0) {
    wasteRows.push(['Tidak ada data susut pada periode ini.', '', '', '', '', '', '']);
  } else {
    for (const waste of report.wastes) {
      wasteRows.push([
        formatDateTimeCompactId(waste.logged_at),
        waste.product_name,
        waste.batch_code,
        waste.qty,
        unitDisplayLabel(waste.unit_label),
        waste.reason,
        waste.estimated_loss,
      ]);
    }
    wasteRows.push(['TOTAL NILAI SUSUT', '', '', '', '', '', s.waste_loss]);
  }
  const wasteSheet = makeSheet(wasteRows, [20, 24, 16, 8, 14, 44, 16], [6]);

  /* Konversi */
  const conversionRows: CellValue[][] = [
    ['Tanggal Konversi', 'Produk Sumber', 'Batch Sumber', 'Qty Sumber (kg)', 'Produk Target', 'Hasil (pack 500 g)', 'Kedaluwarsa Baru', 'Catatan'],
  ];
  if (report.conversions.length === 0) {
    conversionRows.push(['Tidak ada data konversi pada periode ini.', '', '', '', '', '', '', '']);
  } else {
    for (const conversion of report.conversions) {
      conversionRows.push([
        formatDateTimeCompactId(conversion.converted_at),
        conversion.source_product_name,
        conversion.source_batch_code,
        conversion.source_qty_kg,
        conversion.target_product_name,
        conversion.output_qty_500g,
        conversion.new_expiry_date,
        conversion.notes ?? '',
      ]);
    }
    conversionRows.push(['TOTAL', '', '', s.conversion_kg, '', s.conversion_packs, '', '']);
  }
  const conversionSheet = makeSheet(
    conversionRows,
    [20, 24, 18, 16, 24, 18, 16, 44],
  );

  /* Stok */
  const stockRows: CellValue[][] = [
    ['Produk', 'Kode Batch', 'Tanggal Masuk', 'Kedaluwarsa', 'Sisa', 'Satuan', 'Modal per Satuan', 'Status'],
  ];
  if (report.stock.length === 0) {
    stockRows.push(['Tidak ada stok tersisa.', '', '', '', '', '', '', '']);
  } else {
    for (const row of report.stock) {
      stockRows.push([
        row.product_name,
        row.batch.batch_code,
        row.batch.received_date,
        row.batch.expiry_date,
        row.batch.remaining_qty,
        unitDisplayLabel(row.unit_label),
        row.batch.unit_cost,
        BATCH_STATUS_LABELS[row.batch.status],
      ]);
    }
  }
  const stockSheet = makeSheet(stockRows, [28, 20, 16, 16, 10, 14, 18, 16], [6]);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');
  XLSX.utils.book_append_sheet(workbook, salesSheet, 'Penjualan');
  XLSX.utils.book_append_sheet(workbook, wasteSheet, 'Susut');
  XLSX.utils.book_append_sheet(workbook, conversionSheet, 'Konversi');
  XLSX.utils.book_append_sheet(workbook, stockSheet, 'Stok');

  XLSX.writeFile(workbook, `laporan-${report.file_part}.xlsx`);
}
