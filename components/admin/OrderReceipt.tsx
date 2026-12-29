'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatDateTimeId } from '@/lib/domain/dates';
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import type { OrderDetail, OrderStatus, StoreSettings } from '@/lib/domain/types';

const STATUS_NOTES: Record<OrderStatus, string> = {
  PENDING:
    'Pesanan masih menunggu konfirmasi toko. Pembayaran belum dikonfirmasi.',
  CONFIRMED:
    'Pembayaran telah dikonfirmasi dan pesanan diterima toko.',
  CANCELLED: 'Pesanan ini telah dibatalkan dan tidak berlaku sebagai tagihan.',
};

function ReceiptRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd
        className={
          strong
            ? 'text-right font-bold text-slate-900'
            : 'text-right font-medium text-slate-800'
        }
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * Struk pembayaran untuk pelanggan. Sengaja hanya memuat data publik pesanan
 * (tanpa HPP, laba kotor, maupun alokasi batch internal).
 */
export function OrderReceipt({
  order,
  settings,
}: {
  order: OrderDetail;
  settings: StoreSettings;
}) {
  const storeName = settings.store_name.trim() || 'Apokat-Apoket';
  const address = settings.address.trim();
  const phone = settings.phone.trim();
  const notes = order.notes?.trim();

  return (
    <article className="receipt-sheet mx-auto w-full max-w-[360px] rounded-2xl border border-slate-200 bg-white px-5 py-6 text-[12px] leading-relaxed text-slate-900 shadow-sm">
      <header className="text-center">
        <p className="text-base font-extrabold uppercase tracking-[0.12em]">
          {storeName}
        </p>
        {address ? (
          <p className="mt-1 whitespace-pre-line text-[11px] text-slate-600">
            {address}
          </p>
        ) : null}
        {phone ? (
          <p className="mt-0.5 text-[11px] text-slate-600">Telp: {phone}</p>
        ) : null}
      </header>

      <div className="my-3 border-t border-dashed border-slate-300" />

      <p className="text-center text-[11px] font-bold uppercase tracking-[0.2em] text-slate-700">
        Struk Pesanan
      </p>
      <p className="mt-1 text-center font-mono text-sm font-bold tracking-wide">
        {order.order_code}
      </p>

      <div className="my-3 border-t border-dashed border-slate-300" />

      <dl className="space-y-1">
        <ReceiptRow
          label="Tanggal pesanan"
          value={formatDateTimeId(order.created_at)}
        />
        {order.confirmed_at ? (
          <ReceiptRow
            label="Tanggal konfirmasi"
            value={formatDateTimeId(order.confirmed_at)}
          />
        ) : null}
        <ReceiptRow label="Pelanggan" value={order.customer_name} />
        <ReceiptRow label="Kontak" value={order.customer_contact} />
        <ReceiptRow
          label="Pemenuhan"
          value={FULFILLMENT_LABELS[order.fulfillment_type]}
        />
        {notes ? <ReceiptRow label="Catatan" value={notes} /> : null}
      </dl>

      <div className="my-3 border-t border-dashed border-slate-300" />

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-b border-slate-300">
            <th className="pb-1 text-left font-semibold text-slate-600">
              Item
            </th>
            <th className="pb-1 pl-2 text-right font-semibold text-slate-600">
              Qty
            </th>
            <th className="pb-1 pl-2 text-right font-semibold text-slate-600">
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id} className="align-top">
              <td className="py-1.5 pr-2">
                <p className="font-semibold text-slate-900">
                  {item.product_name_snapshot}
                </p>
                <p className="text-[10px] text-slate-500">
                  {formatRupiah(item.unit_price_snapshot)} /{' '}
                  {unitDisplayLabel(item.unit_label_snapshot)}
                </p>
              </td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">
                {formatQtyUnit(item.qty, item.unit_label_snapshot)}
              </td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right font-medium tabular-nums">
                {formatRupiah(item.subtotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-slate-300 pt-2 text-sm font-extrabold">
        <span>Total Tagihan</span>
        <span className="tabular-nums">{formatRupiah(order.total_amount)}</span>
      </div>

      <dl className="mt-2 space-y-1">
        <ReceiptRow
          label="Metode pembayaran"
          value={PAYMENT_LABELS[order.payment_method]}
        />
        <ReceiptRow
          label="Status pesanan"
          value={ORDER_STATUS_LABELS[order.status]}
          strong
        />
      </dl>

      <div className="my-3 border-t border-dashed border-slate-300" />

      <p className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] text-slate-700">
        {STATUS_NOTES[order.status]}
      </p>

      <footer className="mt-4 text-center text-[10px] text-slate-500">
        <p>Terima kasih telah berbelanja di {storeName}.</p>
        <p className="mt-0.5">Struk ini dibuat otomatis oleh sistem.</p>
      </footer>
    </article>
  );
}

/** Menempatkan salinan struk langsung di body agar print hanya mencetak struk. */
export function ReceiptPrintPortal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div className="receipt-print-portal">{children}</div>,
    document.body,
  );
}
