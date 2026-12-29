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
  cn,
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

type TimelineState = 'done' | 'current' | 'upcoming' | 'cancelled';

function TimelineStep({
  state,
  title,
  description,
  last = false,
}: {
  state: TimelineState;
  title: string;
  description: string;
  last?: boolean;
}) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last ? (
        <span
          aria-hidden="true"
          className={cn(
            'absolute left-[11px] top-6 h-[calc(100%-0.75rem)] w-0.5',
            state === 'done' ? 'bg-leaf/50' : 'bg-mint-border',
          )}
        />
      ) : null}
      <span
        className={cn(
          'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
          state === 'done' && 'bg-brand text-white',
          state === 'current' && 'bg-white text-brand ring-2 ring-brand',
          state === 'upcoming' &&
            'bg-white text-muted ring-1 ring-mint-border',
          state === 'cancelled' && 'bg-danger text-white',
        )}
        aria-hidden="true"
      >
        {state === 'done' ? '✓' : state === 'cancelled' ? '×' : '•'}
      </span>
      <div className="min-w-0 pt-0.5">
        <p
          className={cn(
            'text-sm font-semibold',
            state === 'upcoming' ? 'text-muted' : 'text-ink',
            state === 'cancelled' && 'text-danger',
          )}
        >
          {title}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          {description}
        </p>
      </div>
    </li>
  );
}

function StatusTimeline({ order }: { order: OrderDetail }) {
  if (order.status === 'CANCELLED') {
    return (
      <ol className="space-y-0">
        <TimelineStep
          state="done"
          title="Pesanan dibuat"
          description={formatDateTimeId(order.created_at)}
        />
        <TimelineStep
          state="done"
          title="Menunggu Konfirmasi"
          description="Pesanan sempat menunggu verifikasi admin."
        />
        <TimelineStep
          state="cancelled"
          title="Dibatalkan"
          description="Pesanan dibatalkan dan stok tidak dipotong."
          last
        />
      </ol>
    );
  }
  if (order.status === 'CONFIRMED') {
    return (
      <ol className="space-y-0">
        <TimelineStep
          state="done"
          title="Pesanan dibuat"
          description={formatDateTimeId(order.created_at)}
        />
        <TimelineStep
          state="done"
          title="Menunggu Konfirmasi"
          description="Pembayaran dan pesanan telah diperiksa admin."
        />
        <TimelineStep
          state="done"
          title="Dikonfirmasi"
          description={
            order.confirmed_at
              ? formatDateTimeId(order.confirmed_at)
              : 'Pesanan telah dikonfirmasi admin.'
          }
          last
        />
      </ol>
    );
  }
  return (
    <ol className="space-y-0">
      <TimelineStep
        state="done"
        title="Pesanan dibuat"
        description={formatDateTimeId(order.created_at)}
      />
      <TimelineStep
        state="current"
        title="Menunggu Konfirmasi"
        description="Admin sedang memeriksa pembayaran dan pesanan Anda."
      />
      <TimelineStep
        state="upcoming"
        title="Dikonfirmasi"
        description="Stok dipotong setelah pesanan dikonfirmasi admin."
        last
      />
    </ol>
  );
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
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-10">
      <div className="relative overflow-hidden rounded-[2rem] bg-forest px-5 py-6 text-white shadow-lg shadow-forest/10 sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-leaf/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-lime-300/10 blur-2xl" />
        <div className="relative">
          <p className="eyebrow text-mint/60">Status Pesanan</p>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight sm:text-3xl">
            Cek perkembangan pesanan Anda
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-mint/75">
            Masukkan kode pesanan yang Anda terima setelah checkout (contoh:
            AVC-261217-AB12). Kode tidak peka huruf besar/kecil.
          </p>
        </div>
      </div>

      <Card className="mt-5 p-5 sm:p-6">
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
          <Button type="submit" loading={loading} className="sm:w-44">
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
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-mint-border/60 bg-mint/40 px-5 py-5 sm:px-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">
                Kode Pesanan
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tracking-wider text-forest">
                {order.order_code}
              </p>
              <p className="mt-1 text-xs text-muted">
                Dibuat {formatDateTimeId(order.created_at)}
              </p>
            </div>
            <div className="text-right">
              <Badge tone={statusTone(order.status)} className="px-3 py-1 text-xs">
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
              {order.confirmed_at ? (
                <p className="mt-2 text-xs text-muted">
                  Dikonfirmasi {formatDateTimeId(order.confirmed_at)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="border-b border-mint-border/60 px-5 py-5 sm:px-6">
            <h2 className="mb-4 text-sm font-bold text-forest">
              Timeline Status
            </h2>
            <StatusTimeline order={order} />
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
              <div className="rounded-2xl border border-mint-border/60 bg-mint/25 p-4">
                <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Pemesan
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {order.customer_name}
                </dd>
                <dd className="text-muted">{order.customer_contact}</dd>
              </div>
              <div className="rounded-2xl border border-mint-border/60 bg-mint/25 p-4">
                <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Pemenuhan
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {FULFILLMENT_LABELS[order.fulfillment_type]}
                </dd>
                {order.notes ? (
                  <dd className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted">
                    {order.notes}
                  </dd>
                ) : null}
              </div>
              <div className="rounded-2xl border border-mint-border/60 bg-mint/25 p-4">
                <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Metode Pembayaran
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {PAYMENT_LABELS[order.payment_method]}
                </dd>
              </div>
              <div className="rounded-2xl border border-mint-border/60 bg-mint/25 p-4">
                <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Total Tagihan
                </dt>
                <dd className="mt-1 text-lg font-extrabold tabular-nums text-forest">
                  {formatRupiah(order.total_amount)}
                </dd>
              </div>
            </dl>

            <div>
              <h2 className="mb-3 text-sm font-bold text-forest">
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
                        <td className={`${tdClass} font-medium text-ink`}>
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
                          className={`${tdClass} whitespace-nowrap text-right font-semibold tabular-nums text-ink`}
                        >
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td
                        colSpan={3}
                        className={`${tdClass} text-right font-semibold text-muted`}
                      >
                        Total
                      </td>
                      <td
                        className={`${tdClass} whitespace-nowrap text-right text-base font-extrabold tabular-nums text-forest`}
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
                <h2 className="mb-3 text-sm font-bold text-forest">
                  Bukti Pembayaran
                </h2>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={order.payment_proof_url_or_data}
                  alt="Bukti pembayaran pesanan"
                  className="max-h-64 w-auto max-w-full rounded-xl border border-mint-border bg-mint/40 object-contain p-1"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-mint-border pt-5">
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
                className="text-sm font-semibold text-brand hover:underline"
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
