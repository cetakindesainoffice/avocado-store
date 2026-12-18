'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  PageLoading,
  inputClass,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import { formatDateTimeId } from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import type { OrderDetail, OrderStatus } from '@/lib/domain/types';

function statusTone(status: OrderStatus): 'amber' | 'green' | 'red' {
  if (status === 'CONFIRMED') return 'green';
  if (status === 'CANCELLED') return 'red';
  return 'amber';
}

function StatusContent() {
  const repo = getRepository();
  const searchParams = useSearchParams();
  const initialCode = (searchParams.get('code') ?? '').trim().toUpperCase();

  const [codeInput, setCodeInput] = useState(initialCode);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [searchedCode, setSearchedCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      setError(null);
      setNotFound(false);
      if (!code) {
        setOrder(null);
        setSearchedCode('');
        setError('Masukkan kode pesanan terlebih dahulu.');
        return;
      }
      setLoading(true);
      try {
        const found = await repo.orders.findByCode(code);
        setSearchedCode(code);
        if (!found) {
          setOrder(null);
          setNotFound(true);
        } else {
          setOrder(found);
        }
      } catch (err) {
        setError(getErrorMessage(err));
        setOrder(null);
      } finally {
        setLoading(false);
      }
    },
    [repo],
  );

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      void lookup(initialCode);
    }
  }, [initialCode, lookup]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void lookup(codeInput);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="rounded-3xl bg-gradient-to-br from-emerald-900 to-emerald-700 px-6 py-8 text-white shadow-lg shadow-emerald-900/10 sm:px-9">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-lime-200">
          Status Pesanan
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Cek perkembangan pesanan Anda
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-emerald-50/90">
          Masukkan kode pesanan yang Anda terima setelah checkout (contoh:
          AVC-261217-AB12). Kode tidak peka huruf besar/kecil.
        </p>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="order-code" className="sr-only">
              Kode pesanan
            </label>
            <input
              id="order-code"
              type="text"
              className={`${inputClass} font-mono uppercase tracking-wider`}
              placeholder="AVC-YYMMDD-XXXX"
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" loading={loading} className="sm:w-40">
            {loading ? 'Mencari...' : 'Cek Pesanan'}
          </Button>
        </form>
      </Card>

      {error ? (
        <Alert tone="error" className="mt-5">
          {error}
        </Alert>
      ) : null}

      {notFound ? (
        <Alert tone="warning" className="mt-5">
          Pesanan dengan kode{' '}
          <span className="font-mono font-bold">{searchedCode}</span> tidak
          ditemukan. Periksa kembali kode pesanan Anda.
        </Alert>
      ) : null}

      {order ? (
        <Card className="mt-6 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/60 px-5 py-5 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Kode Pesanan
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tracking-wider text-emerald-900">
                {order.order_code}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dibuat {formatDateTimeId(order.created_at)}
              </p>
            </div>
            <div className="text-right">
              <Badge tone={statusTone(order.status)} className="px-3 py-1 text-xs">
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
              {order.confirmed_at ? (
                <p className="mt-2 text-xs text-slate-500">
                  Dikonfirmasi {formatDateTimeId(order.confirmed_at)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-6 px-5 py-6 sm:px-6">
            {order.status === 'PENDING' ? (
              <Alert tone="info">
                Pesanan sedang <strong>menunggu verifikasi admin</strong>. Stok
                belum dipotong sampai pesanan dikonfirmasi. Simpan kode pesanan
                ini untuk mengecek status kembali nanti.
              </Alert>
            ) : null}
            {order.status === 'CONFIRMED' ? (
              <Alert tone="success">
                Pesanan sudah <strong>dikonfirmasi admin</strong>. Stok sudah
                dipotong dan pesanan siap diproses sesuai metode pemenuhan.
              </Alert>
            ) : null}
            {order.status === 'CANCELLED' ? (
              <Alert tone="warning">
                Pesanan ini <strong>dibatalkan</strong>. Stok tidak dipotong.
                Silakan buat pesanan baru bila masih membutuhkan produk.
              </Alert>
            ) : null}

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Pemesan
                </dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {order.customer_name}
                </dd>
                <dd className="text-slate-500">{order.customer_contact}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Pemenuhan
                </dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {FULFILLMENT_LABELS[order.fulfillment_type]}
                </dd>
                {order.notes ? (
                  <dd className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-500">
                    {order.notes}
                  </dd>
                ) : null}
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Metode Pembayaran
                </dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {PAYMENT_LABELS[order.payment_method]}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Total Tagihan
                </dt>
                <dd className="mt-1 text-lg font-extrabold text-emerald-900">
                  {formatRupiah(order.total_amount)}
                </dd>
              </div>
            </dl>

            <div>
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                Rincian Item
              </h2>
              <div className={tableWrapClass}>
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={thClass}>Produk</th>
                      <th className={thClass}>Harga Satuan</th>
                      <th className={thClass}>Jumlah</th>
                      <th className={`${thClass} text-right`}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td className={`${tdClass} font-medium text-slate-800`}>
                          {item.product_name_snapshot}
                        </td>
                        <td className={tdClass}>
                          {formatRupiah(item.unit_price_snapshot)} /{' '}
                          {unitDisplayLabel(item.unit_label_snapshot)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap`}>
                          {formatQtyUnit(item.qty, item.unit_label_snapshot)}
                        </td>
                        <td
                          className={`${tdClass} whitespace-nowrap text-right font-semibold tabular-nums text-slate-900`}
                        >
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td
                        colSpan={3}
                        className={`${tdClass} text-right font-semibold text-slate-700`}
                      >
                        Total
                      </td>
                      <td
                        className={`${tdClass} whitespace-nowrap text-right text-base font-extrabold tabular-nums text-emerald-900`}
                      >
                        {formatRupiah(order.total_amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {order.payment_proof_url_or_data &&
            order.payment_method !== 'CASH_AT_STORE' ? (
              <div>
                <h2 className="mb-3 text-sm font-bold text-slate-900">
                  Bukti Pembayaran
                </h2>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={order.payment_proof_url_or_data}
                  alt="Bukti pembayaran pesanan"
                  className="max-h-64 w-auto max-w-full rounded-xl border border-slate-200 bg-slate-50 object-contain p-1"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-slate-200 pt-5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void lookup(order.order_code)}
                loading={loading}
              >
                Cek Ulang Status
              </Button>
              <Link
                href="/#katalog"
                className="text-sm font-semibold text-emerald-700 hover:underline"
              >
                Pesan lagi di katalog →
              </Link>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

export default function StatusPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <PageLoading label="Memuat halaman status..." />
        </div>
      }
    >
      <StatusContent />
    </Suspense>
  );
}
