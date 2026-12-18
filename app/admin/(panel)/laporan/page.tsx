'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoading,
  Spinner,
  cn,
  inputClass,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import {
  customPeriodValue,
  formatDateId,
  formatDateLongId,
  formatDateTimeId,
  formatMonthLongId,
  isValidDateString,
  todayWib,
} from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  BATCH_STATUS_LABELS,
  PAYMENT_LABELS,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import type { PeriodType, Report } from '@/lib/domain/types';

type ExportKind = 'excel' | 'pdf' | null;

const PERIOD_TABS: Array<{ value: PeriodType; label: string; icon: string }> = [
  { value: 'daily', label: 'Harian', icon: '📅' },
  { value: 'monthly', label: 'Bulanan', icon: '🗓️' },
  { value: 'yearly', label: 'Tahunan', icon: '📆' },
  { value: 'custom', label: 'Rentang Tanggal', icon: '📊' },
];

function periodValueLabel(
  type: PeriodType,
  daily: string,
  monthly: string,
  yearly: string,
  customStart: string,
  customEnd: string,
): string {
  if (type === 'daily') return formatDateLongId(daily);
  if (type === 'monthly') return formatMonthLongId(monthly);
  if (type === 'yearly') return `Tahun ${yearly}`;
  return `${formatDateLongId(customStart)} s.d. ${formatDateLongId(customEnd)}`;
}

export default function AdminReportsPage() {
  const repo = getRepository();
  const today = todayWib();

  const [periodType, setPeriodType] = useState<PeriodType>('daily');
  const [dailyDate, setDailyDate] = useState(today);
  const [monthValue, setMonthValue] = useState(today.slice(0, 7));
  const [yearValue, setYearValue] = useState(today.slice(0, 4));
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);

  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const requestIdRef = useRef(0);

  const customRangeError =
    periodType !== 'custom'
      ? null
      : !customStart || !customEnd
        ? 'Tanggal mulai dan tanggal akhir wajib diisi.'
        : !isValidDateString(customStart) || !isValidDateString(customEnd)
          ? 'Tanggal rentang laporan tidak valid.'
          : customEnd < customStart
            ? 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.'
            : null;

  const activeValue =
    periodType === 'daily'
      ? dailyDate
      : periodType === 'monthly'
        ? monthValue
        : periodType === 'yearly'
          ? yearValue
          : customPeriodValue(customStart, customEnd);

  const validValue =
    periodType === 'custom'
      ? customRangeError === null
      : periodType === 'daily'
        ? Boolean(dailyDate)
        : periodType === 'monthly'
          ? Boolean(monthValue)
          : Boolean(yearValue);

  useEffect(() => {
    if (!validValue) {
      setReport(null);
      setLoading(false);
      setError(customRangeError ?? 'Pilih periode laporan terlebih dahulu.');
      return;
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError(null);
    setExportError(null);
    repo.reports
      .get(periodType, activeValue)
      .then((result) => {
        if (requestIdRef.current !== requestId) return;
        setReport(result);
      })
      .catch((err) => {
        if (requestIdRef.current !== requestId) return;
        setReport(null);
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (requestIdRef.current !== requestId) return;
        setLoading(false);
      });
  }, [repo, periodType, activeValue, validValue, customRangeError, refreshTick]);

  const load = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const handleExport = async (kind: Exclude<ExportKind, null>) => {
    if (!report || exporting) return;
    setExporting(kind);
    setExportError(null);
    try {
      if (kind === 'excel') {
        const { exportReportExcel } = await import('@/lib/export/excel');
        await exportReportExcel(report);
      } else {
        const { exportReportPdf } = await import('@/lib/export/pdf');
        await exportReportPdf(report);
      }
    } catch (err) {
      setExportError(
        `Gagal mengekspor ${kind === 'excel' ? 'Excel' : 'PDF'}: ${getErrorMessage(err)}`,
      );
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & kontrol (tidak ikut tercetak) */}
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Laporan
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Laporan Penjualan, Susut &amp; Stok
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Rekap omzet, HPP, laba kotor, konversi, dan Nilai Susut berdasarkan
            waktu Indonesia Barat (WIB). Nilai Susut selalu ditampilkan terpisah.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={load}
            loading={loading}
            disabled={exporting !== null}
          >
            Muat Ulang
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={!report || loading}
          >
            🖨️ Cetak
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleExport('excel')}
            disabled={!report || loading || exporting !== null}
          >
            {exporting === 'excel' ? <Spinner className="h-4 w-4" /> : null}
            {exporting === 'excel' ? 'Menyiapkan...' : '⬇️ Export Excel'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleExport('pdf')}
            disabled={!report || loading || exporting !== null}
          >
            {exporting === 'pdf' ? <Spinner className="h-4 w-4" /> : null}
            {exporting === 'pdf' ? 'Menyiapkan...' : '⬇️ Export PDF'}
          </Button>
        </div>
      </div>

      <Card className="no-print p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Jenis periode
            </p>
            <div className="mt-2 inline-flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
              {PERIOD_TABS.map((item) => {
                const active = periodType === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setPeriodType(item.value)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition',
                      active
                        ? 'bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full lg:w-80">
            {periodType === 'daily' ? (
              <div>
                <label
                  htmlFor="report-date"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Tanggal laporan (WIB)
                </label>
                <input
                  id="report-date"
                  type="date"
                  className={inputClass}
                  value={dailyDate}
                  onChange={(event) => setDailyDate(event.target.value)}
                />
              </div>
            ) : null}
            {periodType === 'monthly' ? (
              <div>
                <label
                  htmlFor="report-month"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Bulan laporan (WIB)
                </label>
                <input
                  id="report-month"
                  type="month"
                  className={inputClass}
                  value={monthValue}
                  onChange={(event) => setMonthValue(event.target.value)}
                />
              </div>
            ) : null}
            {periodType === 'yearly' ? (
              <div>
                <label
                  htmlFor="report-year"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Tahun laporan (WIB)
                </label>
                <input
                  id="report-year"
                  type="number"
                  inputMode="numeric"
                  min={2000}
                  max={2100}
                  step={1}
                  className={inputClass}
                  value={yearValue}
                  onChange={(event) => setYearValue(event.target.value)}
                />
              </div>
            ) : null}
            {periodType === 'custom' ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Rentang tanggal laporan (WIB)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="report-start-date"
                      className="mb-1 block text-[11px] font-medium text-slate-500"
                    >
                      Tanggal mulai
                    </label>
                    <input
                      id="report-start-date"
                      type="date"
                      className={inputClass}
                      value={customStart}
                      onChange={(event) => setCustomStart(event.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="report-end-date"
                      className="mb-1 block text-[11px] font-medium text-slate-500"
                    >
                      Tanggal akhir
                    </label>
                    <input
                      id="report-end-date"
                      type="date"
                      className={inputClass}
                      value={customEnd}
                      onChange={(event) => setCustomEnd(event.target.value)}
                    />
                  </div>
                </div>
                {customRangeError ? (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600">
                    {customRangeError}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <p className="mt-4 rounded-xl bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900/80 ring-1 ring-inset ring-emerald-100">
          <strong>Dasar perhitungan:</strong> penjualan dihitung dari{' '}
          <span className="font-mono">confirmed_at</span> pesanan berstatus
          Dikonfirmasi; susut dari <span className="font-mono">logged_at</span>;
          konversi dari <span className="font-mono">converted_at</span> — semuanya
          menurut batas hari/bulan/tahun/rentang tanggal WIB. Estimasi laba kotor
          = omzet − HPP (informasional, belum termasuk biaya operasional).
        </p>
      </Card>

      {exportError ? <Alert tone="error" className="no-print">{exportError}</Alert> : null}
      {error && !loading ? <Alert tone="error">{error}</Alert> : null}

      {loading && !report ? (
        <PageLoading label="Menyusun laporan..." />
      ) : null}

      {report ? (
        <div
          className={cn(
            'print-area space-y-6 rounded-2xl',
            loading && 'opacity-60 transition-opacity',
          )}
          aria-busy={loading}
        >
          {/* Kop laporan */}
          <div className="print-card flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-5 shadow-sm sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                {report.store_name}
              </p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                Laporan {report.label}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Periode:{' '}
                {periodValueLabel(
                  periodType,
                  dailyDate,
                  monthValue,
                  yearValue,
                  customStart,
                  customEnd,
                )}
              </p>
            </div>
            <div className="text-left text-xs text-slate-500 sm:text-right">
              <p>
                Dibuat: <span className="font-medium text-slate-700">{formatDateTimeId(report.generated_at)}</span>
              </p>
              <p className="mt-0.5">
                Zona waktu: <span className="font-medium text-slate-700">WIB (UTC+7)</span>
              </p>
              <p className="mt-0.5">
                Berkas: <span className="font-mono text-[11px]">laporan-{report.file_part}</span>
              </p>
            </div>
          </div>

          {/* Ringkasan utama */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="print-card p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Omzet
              </p>
              <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatRupiah(report.summary.omzet)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.summary.transaction_count} transaksi terkonfirmasi
              </p>
            </Card>
            <Card className="print-card p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                HPP / Modal Terjual
              </p>
              <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatRupiah(report.summary.hpp)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Total unit terjual: {report.summary.fresh_kg_sold} kg segar ·{' '}
                {report.summary.frozen_packs_sold} pack frozen
              </p>
            </Card>
            <Card className="print-card border-emerald-200/80 bg-emerald-50/40 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700/70">
                Estimasi Laba Kotor
              </p>
              <p className="mt-2 text-2xl font-extrabold tracking-tight text-emerald-900">
                {formatRupiah(report.summary.gross_profit)}
              </p>
              <p className="mt-1 text-xs text-emerald-900/60">
                Omzet − HPP (belum termasuk biaya operasional)
              </p>
            </Card>
            <Card className="print-card border-amber-200/80 bg-amber-50/50 p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/70">
                  Nilai Susut
                </p>
                <Badge tone="amber">Terpisah</Badge>
              </div>
              <p className="mt-2 text-2xl font-extrabold tracking-tight text-amber-950">
                {formatRupiah(report.summary.waste_loss)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/70">
                Estimasi kerugian modal barang busuk/terbuang. Tidak termasuk
                dalam omzet maupun laba kotor.
              </p>
            </Card>
          </div>

          {/* Metrik pendukung */}
          <div className="print-card flex flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-xs text-slate-600 shadow-sm sm:px-6">
            <span>
              Konversi masuk:{' '}
              <strong className="text-slate-900">
                {report.summary.conversion_kg} kg
              </strong>
            </span>
            <span>
              Hasil konversi:{' '}
              <strong className="text-slate-900">
                {report.summary.conversion_packs} pack frozen
              </strong>
            </span>
            <span>
              Unit segar terjual:{' '}
              <strong className="text-slate-900">
                {report.summary.fresh_kg_sold} kg
              </strong>
            </span>
            <span>
              Unit frozen terjual:{' '}
              <strong className="text-slate-900">
                {report.summary.frozen_packs_sold} pack
              </strong>
            </span>
          </div>

          {/* Rincian penjualan */}
          <Card className="print-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Rincian Penjualan
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {report.transactions.length} transaksi terkonfirmasi berdasarkan
                  tanggal konfirmasi admin (WIB).
                </p>
              </div>
            </div>
            <div className="px-5 py-5 sm:px-6">
              {report.transactions.length === 0 ? (
                <EmptyState
                  title="Belum ada penjualan pada periode ini"
                  description="Transaksi muncul di sini setelah admin mengonfirmasi pesanan pelanggan."
                />
              ) : (
                <div className={tableWrapClass}>
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={thClass}>Konfirmasi</th>
                        <th className={thClass}>Kode</th>
                        <th className={thClass}>Pelanggan</th>
                        <th className={thClass}>Metode</th>
                        <th className={thClass}>Rincian Item &amp; Batch</th>
                        <th className={`${thClass} text-right`}>Omzet</th>
                        <th className={`${thClass} text-right`}>HPP</th>
                        <th className={`${thClass} text-right`}>Laba Kotor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.transactions.map((trx) => (
                        <tr key={trx.order.id}>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateTimeId(trx.order.confirmed_at)}
                          </td>
                          <td className={tdClass}>
                            <span className="font-mono text-xs font-bold text-emerald-800">
                              {trx.order.order_code}
                            </span>
                          </td>
                          <td className={tdClass}>
                            <p className="font-semibold text-slate-900">
                              {trx.order.customer_name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {trx.order.customer_contact}
                            </p>
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {PAYMENT_LABELS[trx.order.payment_method]}
                          </td>
                          <td className={`${tdClass} min-w-64 text-xs leading-relaxed`}>
                            <ul className="space-y-1.5">
                              {trx.items.map((item, index) => (
                                <li key={`${trx.order.id}-${index}`}>
                                  <span className="font-semibold text-slate-800">
                                    {item.product_name}
                                  </span>{' '}
                                  — {formatQtyUnit(item.qty, item.unit_label)} @{' '}
                                  {formatRupiah(item.unit_price)}{' '}
                                  <span className="text-slate-500">
                                    = {formatRupiah(item.subtotal)}
                                  </span>
                                  {item.allocations.length > 0 ? (
                                    <span className="mt-0.5 block text-[11px] text-slate-500">
                                      FEFO:{' '}
                                      {item.allocations
                                        .map(
                                          (allocation) =>
                                            `${allocation.batch_code} (${allocation.qty} @ ${formatRupiah(allocation.unit_cost)})`,
                                        )
                                        .join(', ')}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right font-semibold tabular-nums text-slate-900`}>
                            {formatRupiah(trx.order.total_amount)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right tabular-nums text-slate-700`}>
                            {formatRupiah(trx.hpp)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right font-semibold tabular-nums text-emerald-800`}>
                            {formatRupiah(trx.gross_profit)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/80 font-bold">
                        <td colSpan={5} className={`${tdClass} text-right font-bold text-slate-800`}>
                          TOTAL
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-extrabold tabular-nums text-slate-900`}>
                          {formatRupiah(report.summary.omzet)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-bold tabular-nums text-slate-800`}>
                          {formatRupiah(report.summary.hpp)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-extrabold tabular-nums text-emerald-900`}>
                          {formatRupiah(report.summary.gross_profit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          {/* Rincian susut */}
          <Card className="print-card overflow-hidden border-amber-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50/50 px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-base font-extrabold text-amber-950">
                  Rincian Susut (Barang Busuk / Terbuang)
                </h3>
                <p className="mt-0.5 text-xs text-amber-900/70">
                  {report.wastes.length} catatan susut berdasarkan tanggal pencatatan
                  (WIB). Nilai susut = qty × modal batch, terpisah dari omzet.
                </p>
              </div>
              <Badge tone="amber">Tidak masuk laba kotor</Badge>
            </div>
            <div className="px-5 py-5 sm:px-6">
              {report.wastes.length === 0 ? (
                <EmptyState
                  title="Tidak ada barang busuk tercatat"
                  description="Catat barang busuk/terbuang dari halaman Stok agar masuk ke laporan ini."
                />
              ) : (
                <div className={tableWrapClass}>
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={thClass}>Tanggal Catat</th>
                        <th className={thClass}>Produk</th>
                        <th className={thClass}>Kode Batch</th>
                        <th className={thClass}>Qty</th>
                        <th className={thClass}>Alasan</th>
                        <th className={`${thClass} text-right`}>Nilai Susut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.wastes.map((waste) => (
                        <tr key={waste.id}>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateTimeId(waste.logged_at)}
                          </td>
                          <td className={`${tdClass} font-medium text-slate-800`}>
                            {waste.product_name}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap font-mono text-xs text-slate-700`}>
                            {waste.batch_code}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatQtyUnit(waste.qty, waste.unit_label)}
                          </td>
                          <td className={`${tdClass} text-xs leading-relaxed`}>
                            {waste.reason}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right font-semibold tabular-nums text-amber-950`}>
                            {formatRupiah(waste.estimated_loss)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-amber-50/60 font-bold">
                        <td colSpan={5} className={`${tdClass} text-right font-bold text-amber-950`}>
                          TOTAL NILAI SUSUT (TERPISAH)
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-extrabold tabular-nums text-amber-950`}>
                          {formatRupiah(report.summary.waste_loss)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          {/* Rincian konversi */}
          <Card className="print-card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h3 className="text-base font-extrabold text-slate-900">
                Rincian Konversi Segar → Frozen 500 g
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {report.conversions.length} konversi berdasarkan waktu konversi
                (WIB). Modal per pack = round(qty kg × modal/kg ÷ jumlah pack).
              </p>
            </div>
            <div className="px-5 py-5 sm:px-6">
              {report.conversions.length === 0 ? (
                <EmptyState
                  title="Belum ada konversi pada periode ini"
                  description="Konversi alpukat segar menjadi frozen 500 g dicatat dari halaman Stok."
                />
              ) : (
                <div className={tableWrapClass}>
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={thClass}>Tanggal Konversi</th>
                        <th className={thClass}>Batch Sumber</th>
                        <th className={thClass}>Qty Sumber</th>
                        <th className={thClass}>Produk Target</th>
                        <th className={thClass}>Hasil</th>
                        <th className={thClass}>Batch Hasil</th>
                        <th className={thClass}>Kedaluwarsa Baru</th>
                        <th className={thClass}>Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.conversions.map((conversion) => (
                        <tr key={conversion.id}>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateTimeId(conversion.converted_at)}
                          </td>
                          <td className={`${tdClass} text-xs`}>
                            <p className="font-medium text-slate-800">
                              {conversion.source_product_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {conversion.source_batch_code}
                            </p>
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {conversion.source_qty_kg} kg
                          </td>
                          <td className={`${tdClass} text-xs font-medium text-slate-800`}>
                            {conversion.target_product_name}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs font-semibold text-sky-900`}>
                            {conversion.output_qty_500g} pack
                          </td>
                          <td className={`${tdClass} whitespace-nowrap font-mono text-xs text-slate-700`}>
                            {conversion.output_batch_code}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateId(conversion.new_expiry_date)}
                          </td>
                          <td className={`${tdClass} text-xs text-slate-500`}>
                            {conversion.notes || '—'}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/80 font-bold">
                        <td colSpan={2} className={`${tdClass} text-right font-bold text-slate-800`}>
                          TOTAL
                        </td>
                        <td className={`${tdClass} whitespace-nowrap font-extrabold text-slate-900`}>
                          {report.summary.conversion_kg} kg
                        </td>
                        <td className={tdClass} />
                        <td className={`${tdClass} whitespace-nowrap font-extrabold text-sky-900`}>
                          {report.summary.conversion_packs} pack
                        </td>
                        <td colSpan={3} className={tdClass} />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          {/* Stok saat ini */}
          <Card className="print-card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h3 className="text-base font-extrabold text-slate-900">
                Stok Saat Ini (Posisi Ketika Laporan Dibuat)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Semua batch dengan sisa stok &gt; 0, termasuk batch yang sudah
                kedaluwarsa dan menunggu dicatat sebagai susut.
              </p>
            </div>
            <div className="px-5 py-5 sm:px-6">
              {report.stock.length === 0 ? (
                <EmptyState
                  title="Tidak ada stok tersisa"
                  description="Semua batch sudah habis, dikonversi, atau belum ada stok masuk."
                />
              ) : (
                <div className={tableWrapClass}>
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={thClass}>Produk</th>
                        <th className={thClass}>Kode Batch</th>
                        <th className={thClass}>Tanggal Masuk</th>
                        <th className={thClass}>Kedaluwarsa</th>
                        <th className={`${thClass} text-right`}>Sisa</th>
                        <th className={`${thClass} text-right`}>Modal per Satuan</th>
                        <th className={thClass}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.stock.map((row) => (
                        <tr
                          key={row.batch.id}
                          className={
                            row.batch.status === 'EXPIRED'
                              ? 'bg-rose-50/40'
                              : undefined
                          }
                        >
                          <td className={`${tdClass} font-medium text-slate-800`}>
                            {row.product_name}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap font-mono text-xs text-slate-700`}>
                            {row.batch.batch_code}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateId(row.batch.received_date)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-xs`}>
                            {formatDateId(row.batch.expiry_date)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right text-xs font-semibold text-slate-900`}>
                            {formatQtyUnit(row.batch.remaining_qty, row.unit_label)}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right text-xs tabular-nums`}>
                            {formatRupiah(row.batch.unit_cost)} /{' '}
                            {row.unit_label === 'kg' ? 'kg' : 'pack'}
                          </td>
                          <td className={tdClass}>
                            <Badge
                              tone={
                                row.batch.status === 'ACTIVE'
                                  ? 'green'
                                  : row.batch.status === 'EXPIRED'
                                    ? 'red'
                                    : row.batch.status === 'CONVERTED'
                                      ? 'blue'
                                      : 'slate'
                              }
                            >
                              {BATCH_STATUS_LABELS[row.batch.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 text-[11px] leading-relaxed text-slate-500">
            <strong className="text-slate-700">Catatan laporan:</strong> Omzet dan
            laba kotor hanya berasal dari pesanan berstatus Dikonfirmasi. Pesanan
            Menunggu Konfirmasi dan Dibatalkan tidak dihitung. Nilai Susut
            merupakan estimasi kerugian modal (qty × modal batch) dan disajikan
            terpisah, tidak mengurangi omzet maupun laba kotor. Satuan: alpukat
            segar dalam kg (bilangan bulat), alpukat frozen dalam pack 500 g
            (bilangan bulat). Semua nominal dalam Rupiah bulat.
          </div>
        </div>
      ) : (
        !loading && !error ? (
          <EmptyState
            title="Laporan belum tersedia"
            description="Pilih periode laporan untuk menampilkan data."
          />
        ) : null
      )}
    </div>
  );
}
