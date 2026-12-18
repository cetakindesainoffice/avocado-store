'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoading,
  cn,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import {
  formatDateId,
  formatDateLongId,
  formatDateTimeId,
} from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  PAYMENT_LABELS,
  formatQtyUnit,
  formatRupiah,
} from '@/lib/domain/format';
import type { DashboardBatch, DashboardData } from '@/lib/domain/types';

function expiryBadge(row: DashboardBatch) {
  if (row.days_left < 0) {
    return <Badge tone="red">Lewat {Math.abs(row.days_left)} hari</Badge>;
  }
  if (row.days_left === 0) return <Badge tone="red">Hari ini</Badge>;
  if (row.days_left === 1) return <Badge tone="amber">Besok</Badge>;
  return <Badge tone="amber">{row.days_left} hari lagi</Badge>;
}

export default function AdminDashboardPage() {
  const repo = getRepository();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await repo.reports.getDashboard();
      setData(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Ringkasan Toko
          </h1>
          {data ? (
            <p className="mt-1 text-sm text-slate-500">
              Hari ini, {formatDateLongId(data.today_date)} · Waktu Indonesia Barat
            </p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          Muat Ulang
        </Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading && !data ? (
        <PageLoading label="Memuat ringkasan toko..." />
      ) : data ? (
        <>
          {/* KPI utama */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Omzet Hari Ini
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-lg">
                  💰
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatRupiah(data.today_omzet)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {data.today_transactions} transaksi terkonfirmasi
              </p>
              <p className="mt-2 border-t border-dashed border-slate-100 pt-2 text-xs text-slate-500">
                Bulan ini:{' '}
                <span className="font-semibold text-slate-700">
                  {formatRupiah(data.month_omzet)}
                </span>{' '}
                · {data.month_transactions} transaksi
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Menunggu Konfirmasi
                </p>
                <span
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl text-lg',
                    data.pending_orders > 0 ? 'bg-amber-50' : 'bg-slate-100',
                  )}
                >
                  🧾
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                {data.pending_orders}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  pesanan
                </span>
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Stok belum dipotong sampai dikonfirmasi.
              </p>
              <Link
                href="/admin/pesanan"
                className="mt-2 inline-flex border-t border-dashed border-slate-100 pt-2 text-xs font-bold text-emerald-700 hover:underline"
              >
                Buka antrean pesanan →
              </Link>
            </Card>

            <Card className="p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Stok Segar Tersedia
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-50 text-lg">
                  🥑
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                {data.fresh_stock_kg}{' '}
                <span className="text-sm font-semibold text-slate-500">kg</span>
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Total batch aktif yang belum kedaluwarsa.
              </p>
              <Link
                href="/admin/stok"
                className="mt-2 inline-flex border-t border-dashed border-slate-100 pt-2 text-xs font-bold text-emerald-700 hover:underline"
              >
                Kelola stok segar →
              </Link>
            </Card>

            <Card className="p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Stok Frozen Tersedia
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-lg">
                  🧊
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                {data.frozen_stock_packs}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  pack 500 g
                </span>
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Siap dijual atau dikirim ke pelanggan.
              </p>
              <Link
                href="/admin/stok"
                className="mt-2 inline-flex border-t border-dashed border-slate-100 pt-2 text-xs font-bold text-emerald-700 hover:underline"
              >
                Kelola stok frozen →
              </Link>
            </Card>
          </div>

          {/* Nilai Susut terpisah */}
          <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/60 to-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl">
                  ⚠️
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-amber-950">
                      Nilai Susut
                    </h2>
                    <Badge tone="amber">Terpisah dari omzet</Badge>
                  </div>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-amber-900/75">
                    Estimasi kerugian modal barang busuk/terbuang (qty × harga
                    modal batch). Tidak digabung maupun dikurangkan ke omzet atau
                    laba kotor.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-6">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/60">
                    Hari ini
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-amber-950">
                    {formatRupiah(data.today_waste_loss)}
                  </p>
                </div>
                <div className="border-l border-amber-200 pl-6">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/60">
                    Bulan ini
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-amber-950">
                    {formatRupiah(data.month_waste_loss)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            {/* Peringatan masa simpan */}
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Peringatan Masa Simpan
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Batch aktif yang kedaluwarsa hari ini s.d. H+2, serta batch
                    yang sudah lewat tanggal.
                  </p>
                </div>
                <Link
                  href="/admin/stok"
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  Kelola Stok →
                </Link>
              </div>

              <div className="px-5 py-5 sm:px-6">
                {data.near_expiry.length === 0 && data.expired.length === 0 ? (
                  <EmptyState
                    title="Tidak ada batch mendesak"
                    description="Semua batch aktif masih memiliki sisa masa simpan lebih dari 2 hari."
                  />
                ) : (
                  <div className="space-y-5">
                    {data.near_expiry.length > 0 ? (
                      <div>
                        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                          Mendekati kedaluwarsa
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            {data.near_expiry.length}
                          </span>
                        </h3>
                        <div className="space-y-2">
                          {data.near_expiry.map((row) => (
                            <div
                              key={row.batch.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-amber-50/40 px-4 py-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {row.product_name}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  <span className="font-mono">{row.batch.batch_code}</span>{' '}
                                  · Exp {formatDateId(row.batch.expiry_date)} · Sisa{' '}
                                  <span className="font-semibold text-slate-700">
                                    {formatQtyUnit(row.batch.remaining_qty, row.unit_label)}
                                  </span>
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                {expiryBadge(row)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {data.expired.length > 0 ? (
                      <div>
                        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700">
                          Sudah kedaluwarsa
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                            {data.expired.length}
                          </span>
                        </h3>
                        <div className="space-y-2">
                          {data.expired.map((row) => (
                            <div
                              key={row.batch.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200/70 bg-rose-50/40 px-4 py-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {row.product_name}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  <span className="font-mono">{row.batch.batch_code}</span>{' '}
                                  · Exp {formatDateId(row.batch.expiry_date)} · Sisa{' '}
                                  <span className="font-semibold text-slate-700">
                                    {formatQtyUnit(row.batch.remaining_qty, row.unit_label)}
                                  </span>
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                {expiryBadge(row)}
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                          Batch kedaluwarsa tidak dapat dijual atau dikonversi.
                          Catat sebagai barang busuk (susut) di halaman Stok.
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </Card>

            {/* Antrean pending */}
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Pesanan Menunggu Konfirmasi
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Periksa bukti bayar lalu konfirmasi atau batalkan.
                  </p>
                </div>
                <Link
                  href="/admin/pesanan"
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  Semua Pesanan →
                </Link>
              </div>
              <div className="px-5 py-5 sm:px-6">
                {data.pending_order_preview.length === 0 ? (
                  <EmptyState
                    title="Antrean bersih"
                    description="Tidak ada pesanan yang menunggu konfirmasi saat ini."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.pending_order_preview.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-emerald-800">
                            {order.order_code}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                            {order.customer_name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {formatDateTimeId(order.created_at)} ·{' '}
                            {PAYMENT_LABELS[order.payment_method]}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-slate-900">
                            {formatRupiah(order.total_amount)}
                          </p>
                          <Link
                            href="/admin/pesanan"
                            className="mt-1 inline-block text-xs font-bold text-emerald-700 hover:underline"
                          >
                            Tinjau →
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 text-xs leading-relaxed text-slate-500">
            <span className="font-semibold text-slate-700">Catatan:</span> Omzet
            dan transaksi dihitung dari pesanan berstatus Dikonfirmasi berdasarkan
            tanggal konfirmasi admin. Nilai Susut ditampilkan terpisah dan tidak
            termasuk dalam omzet. Mode data aktif: <span className="font-mono">local</span> (data
            tersimpan di browser perangkat ini).
          </div>
        </>
      ) : null}
    </div>
  );
}
