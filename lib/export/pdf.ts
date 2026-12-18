import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Report } from '@/lib/domain/types';
import {
  formatDateTimeCompactId,
  formatDateTimeId,
} from '@/lib/domain/dates';
import {
  BATCH_STATUS_LABELS,
  formatRupiah,
  PAYMENT_LABELS,
  unitDisplayLabel,
} from '@/lib/domain/format';

const MARGIN = 12;
const PAGE_WIDTH = 297;
const PAGE_HEIGHT = 210;

function lastY(doc: jsPDF, fallback: number): number {
  const result = (
    doc as unknown as { lastAutoTable?: { finalY?: number } }
  ).lastAutoTable?.finalY;
  return typeof result === 'number' ? result : fallback;
}

function ensureSpace(doc: jsPDF, y: number, needed = 22): number {
  if (y + needed > PAGE_HEIGHT - 15) {
    doc.addPage();
    return MARGIN + 4;
  }
  return y;
}

function drawSectionTitle(doc: jsPDF, title: string, y: number): number {
  let cursor = ensureSpace(doc, y, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(22, 101, 52);
  doc.text(title, MARGIN, cursor);
  doc.setTextColor(15, 23, 42);
  return cursor + 2.5;
}

function addTable(
  doc: jsPDF,
  startY: number,
  head: string[],
  body: Array<Array<string | number>>,
  columnStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'right' | 'center' }> = {},
  accent: [number, number, number] = [22, 101, 52],
  bodyFill?: [number, number, number],
): number {
  autoTable(doc, {
    startY,
    head: [head],
    body,
    theme: 'grid',
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: 14 },
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: 1.6,
      overflow: 'linebreak',
      valign: 'top',
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: accent,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6,
    },
    alternateRowStyles: bodyFill ? undefined : { fillColor: [247, 250, 245] },
    bodyStyles: bodyFill ? { fillColor: bodyFill } : undefined,
    columnStyles,
  });
  return lastY(doc, startY + 10) + 6;
}

function emptyLine(
  doc: jsPDF,
  y: number,
  text = 'Tidak ada data pada periode ini.',
): number {
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(text, MARGIN + 1, y + 3);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  return y + 10;
}

export async function exportReportPdf(report: Report): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const s = report.summary;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(report.store_name, MARGIN, 15);

  doc.setFontSize(11);
  doc.setTextColor(22, 101, 52);
  doc.text(`Laporan ${report.label}`, MARGIN, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dibuat: ${formatDateTimeId(report.generated_at)}`, MARGIN, 27.5);
  doc.setDrawColor(187, 247, 208);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, 30, PAGE_WIDTH - MARGIN, 30);
  doc.setTextColor(15, 23, 42);

  let y = 36;

  /* Ringkasan */
  y = drawSectionTitle(doc, 'Ringkasan Penjualan & Stok', y);
  y = addTable(
    doc,
    y,
    ['Metrik', 'Nilai'],
    [
      ['Omzet', formatRupiah(s.omzet)],
      ['Jumlah Transaksi Terkonfirmasi', String(s.transaction_count)],
      ['Unit Terjual - Alpukat Segar (kg)', String(s.fresh_kg_sold)],
      ['Unit Terjual - Alpukat Frozen (pack 500 g)', String(s.frozen_packs_sold)],
      ['Total Konversi Masuk (kg)', String(s.conversion_kg)],
      ['Total Hasil Konversi (pack 500 g)', String(s.conversion_packs)],
      ['HPP / Modal Terjual', formatRupiah(s.hpp)],
      ['Estimasi Laba Kotor (Omzet - HPP)', formatRupiah(s.gross_profit)],
    ],
    { 0: { cellWidth: 95 }, 1: { cellWidth: 55, halign: 'right' } },
  );

  /* Nilai Susut - bagian terpisah */
  y = drawSectionTitle(doc, 'Nilai Susut (Terpisah dari Omzet)', y);
  y = addTable(
    doc,
    y,
    ['Nilai Susut', 'Keterangan'],
    [
      [
        formatRupiah(s.waste_loss),
        'Estimasi kerugian modal barang busuk/terbuang. Tidak termasuk dalam omzet maupun laba kotor.',
      ],
    ],
    { 0: { cellWidth: 55, halign: 'right' }, 1: { cellWidth: 150 } },
    [180, 83, 9],
    [255, 247, 237],
  );

  /* Rincian Penjualan */
  y = drawSectionTitle(doc, 'Rincian Penjualan', y);
  if (report.transactions.length === 0) {
    y = emptyLine(doc, y);
  } else {
    const rows = report.transactions.map((trx) => {
      const itemText = trx.items
        .map(
          (item) =>
            `${item.product_name}: ${item.qty} ${item.unit_label === 'kg' ? 'kg' : 'pack 500 g'} @ ${formatRupiah(item.unit_price)}`,
        )
        .join('\n');
      return [
        formatDateTimeCompactId(trx.order.confirmed_at),
        trx.order.order_code,
        trx.order.customer_name,
        PAYMENT_LABELS[trx.order.payment_method],
        itemText,
        formatRupiah(trx.order.total_amount),
        formatRupiah(trx.hpp),
        formatRupiah(trx.gross_profit),
      ];
    });
    rows.push([
      'TOTAL',
      '',
      '',
      '',
      '',
      formatRupiah(s.omzet),
      formatRupiah(s.hpp),
      formatRupiah(s.gross_profit),
    ]);
    y = addTable(
      doc,
      y,
      ['Tanggal', 'Kode', 'Pelanggan', 'Metode', 'Rincian Item', 'Omzet', 'HPP', 'Laba Kotor'],
      rows,
      {
        0: { cellWidth: 25 },
        1: { cellWidth: 27 },
        2: { cellWidth: 31 },
        3: { cellWidth: 22 },
        4: { cellWidth: 76 },
        5: { cellWidth: 25, halign: 'right' },
        6: { cellWidth: 23, halign: 'right' },
        7: { cellWidth: 24, halign: 'right' },
      },
    );
  }

  /* Rincian Susut */
  y = drawSectionTitle(doc, 'Rincian Susut (Barang Busuk / Terbuang)', y);
  if (report.wastes.length === 0) {
    y = emptyLine(doc, y);
  } else {
    const rows = report.wastes.map((waste) => [
      formatDateTimeCompactId(waste.logged_at),
      waste.product_name,
      waste.batch_code,
      `${waste.qty} ${waste.unit_label === 'kg' ? 'kg' : 'pack'}`,
      waste.reason,
      formatRupiah(waste.estimated_loss),
    ]);
    rows.push(['TOTAL NILAI SUSUT', '', '', '', '', formatRupiah(s.waste_loss)]);
    y = addTable(
      doc,
      y,
      ['Tanggal', 'Produk', 'Kode Batch', 'Qty', 'Alasan', 'Nilai Susut'],
      rows,
      {
        0: { cellWidth: 30 },
        1: { cellWidth: 42 },
        2: { cellWidth: 30 },
        3: { cellWidth: 22 },
        4: { cellWidth: 100 },
        5: { cellWidth: 35, halign: 'right' },
      },
      [180, 83, 9],
    );
  }

  /* Rincian Konversi */
  y = drawSectionTitle(doc, 'Rincian Konversi Frozen', y);
  if (report.conversions.length === 0) {
    y = emptyLine(doc, y);
  } else {
    const rows = report.conversions.map((conversion) => [
      formatDateTimeCompactId(conversion.converted_at),
      conversion.source_product_name,
      conversion.source_batch_code,
      `${conversion.source_qty_kg} kg`,
      conversion.target_product_name,
      `${conversion.output_qty_500g} pack`,
      conversion.new_expiry_date,
      conversion.notes ?? '-',
    ]);
    rows.push([
      'TOTAL',
      '',
      '',
      `${s.conversion_kg} kg`,
      '',
      `${s.conversion_packs} pack`,
      '',
      '',
    ]);
    y = addTable(
      doc,
      y,
      ['Tanggal', 'Produk Sumber', 'Batch Sumber', 'Qty Sumber', 'Produk Target', 'Hasil', 'Kedaluwarsa Baru', 'Catatan'],
      rows,
      {
        0: { cellWidth: 26 },
        1: { cellWidth: 33 },
        2: { cellWidth: 28 },
        3: { cellWidth: 20 },
        4: { cellWidth: 37 },
        5: { cellWidth: 20 },
        6: { cellWidth: 26 },
        7: { cellWidth: 60 },
      },
    );
  }

  /* Stok Saat Ini */
  y = drawSectionTitle(doc, 'Stok Saat Ini', y);
  if (report.stock.length === 0) {
    y = emptyLine(doc, y, 'Tidak ada stok tersisa.');
  } else {
    const rows = report.stock.map((row) => [
      row.product_name,
      row.batch.batch_code,
      row.batch.received_date,
      row.batch.expiry_date,
      `${row.batch.remaining_qty} ${row.unit_label === 'kg' ? 'kg' : 'pack'}`,
      formatRupiah(row.batch.unit_cost),
      BATCH_STATUS_LABELS[row.batch.status],
    ]);
    y = addTable(
      doc,
      y,
      ['Produk', 'Kode Batch', 'Tanggal Masuk', 'Kedaluwarsa', 'Sisa', 'Modal per Satuan', 'Status'],
      rows,
      {
        0: { cellWidth: 48 },
        1: { cellWidth: 38 },
        2: { cellWidth: 30 },
        3: { cellWidth: 30 },
        4: { cellWidth: 26 },
        5: { cellWidth: 36, halign: 'right' },
        6: { cellWidth: 28 },
      },
    );
  }

  /* Footer nomor halaman */
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${report.store_name} - Laporan ${report.label}`,
      MARGIN,
      PAGE_HEIGHT - 6,
    );
    doc.text(
      `Halaman ${page} dari ${totalPages}`,
      PAGE_WIDTH - MARGIN,
      PAGE_HEIGHT - 6,
      { align: 'right' },
    );
  }

  doc.save(`laporan-${report.file_part}.pdf`);
}
