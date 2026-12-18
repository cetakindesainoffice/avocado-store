'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { OrderReceipt, ReceiptPrintPortal } from '@/components/admin/OrderReceipt';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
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
import type { OrderDetail, OrderStatus, StoreSettings } from '@/lib/domain/types';

type ModalView = 'detail' | 'receipt';

type FilterValue = OrderStatus | 'ALL';

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: 'PENDING', label: 'Menunggu' },
  { value: 'CONFIRMED', label: 'Dikonfirmasi' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
  { value: 'ALL', label: 'Semua' },
];

function statusTone(status: OrderStatus): 'amber' | 'green' | 'red' {
  if (status === 'CONFIRMED') return 'green';
  if (status === 'CANCELLED') return 'red';
  return 'amber';
}

function itemSummary(order: OrderDetail): string {
  return order.items
    .map(
      (item) =>
        `${item.product_name_snapshot} (${formatQtyUnit(item.qty, item.unit_label_snapshot)})`,
    )
    .join(', ');
}

export default function AdminOrdersPage() {
  const repo = getRepository();
  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterValue>('PENDING');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalView, setModalView] = useState<ModalView>('detail');
  const [busyAction, setBusyAction] = useState<'confirm' | 'cancel' | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await repo.orders.list();
      setOrders(result);
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      setSettings(await repo.settings.get());
    } catch (err) {
      setSettingsError(getErrorMessage(err));
    } finally {
      setSettingsLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedId) ?? null,
    [orders, selectedId],
  );

  const receiptActive =
    modalView === 'receipt' && selectedOrder !== null && settings !== null;

  useEffect(() => {
    if (!receiptActive) return;
    document.body.classList.add('receipt-printing');
    return () => {
      document.body.classList.remove('receipt-printing');
    };
  }, [receiptActive]);

  const counts = useMemo(() => {
    const base: Record<FilterValue, number> = {
      PENDING: 0,
      CONFIRMED: 0,
      CANCELLED: 0,
      ALL: orders.length,
    };
    for (const order of orders) base[order.status] += 1;
    return base;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter !== 'ALL' && order.status !== filter) return false;
      if (!keyword) return true;
      return (
        order.order_code.toLowerCase().includes(keyword) ||
        order.customer_name.toLowerCase().includes(keyword) ||
        order.customer_contact.toLowerCase().includes(keyword)
      );
    });
  }, [orders, filter, search]);

  const openOrder = (orderId: string) => {
    setSelectedId(orderId);
    setModalView('detail');
    setModalError(null);
    setConfirmCancel(false);
  };

  const closeModal = () => {
    if (busyAction) return;
    setSelectedId(null);
    setModalView('detail');
    setModalError(null);
    setConfirmCancel(false);
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const replaceOrder = (updated: OrderDetail) => {
    setOrders((previous) =>
      previous.map((order) => (order.id === updated.id ? updated : order)),
    );
  };

  const handleConfirm = async (order: OrderDetail) => {
    setModalError(null);
    setBusyAction('confirm');
    try {
      const updated = await repo.orders.confirm(order.id);
      replaceOrder(updated);
      setFeedback(
        `Pesanan ${updated.order_code} berhasil dikonfirmasi. Stok sudah dipotong dengan FEFO.`,
      );
      setConfirmCancel(false);
    } catch (err) {
      setModalError(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancel = async (order: OrderDetail) => {
    setModalError(null);
    setBusyAction('cancel');
    try {
      const updated = await repo.orders.cancel(order.id);
      replaceOrder(updated);
      setFeedback(
        `Pesanan ${updated.order_code} telah dibatalkan. Stok tidak dipotong.`,
      );
      setConfirmCancel(false);
    } catch (err) {
      setModalError(getErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const allocationByItem = (order: OrderDetail, orderItemId: string) =>
    order.allocations.filter((allocation) => allocation.order_item_id === orderItemId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Pesanan
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Antrean &amp; Konfirmasi Pembayaran
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Periksa bukti bayar, lalu konfirmasi untuk memotong stok secara FEFO
            atau batalkan tanpa memotong stok.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          Muat Ulang
        </Button>
      </div>

      {feedback ? (
        <Alert tone="success">
          <div className="flex items-start justify-between gap-3">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="shrink-0 text-xs font-bold underline-offset-2 hover:underline"
            >
              Tutup
            </button>
          </div>
        </Alert>
      ) : null}

      {loadError ? <Alert tone="error">{loadError}</Alert> : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => {
              const active = filter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition',
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100',
                  )}
                >
                  {item.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200',
                    )}
                  >
                    {counts[item.value]}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="w-full lg:w-72">
            <input
              type="search"
              className={inputClass}
              placeholder="Cari kode, nama, atau kontak..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari pesanan"
            />
          </div>
        </div>

        <div className="px-5 py-5 sm:px-6">
          {loading && orders.length === 0 ? (
            <PageLoading label="Memuat daftar pesanan..." />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              title="Belum ada pesanan pada filter ini"
              description={
                filter === 'PENDING'
                  ? 'Semua pesanan sudah ditindaklanjuti. Cek tab lain untuk melihat riwayat.'
                  : 'Coba ubah filter status atau kata kunci pencarian.'
              }
            />
          ) : (
            <div className={tableWrapClass}>
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Kode &amp; Waktu</th>
                    <th className={thClass}>Pelanggan</th>
                    <th className={thClass}>Item</th>
                    <th className={thClass}>Metode</th>
                    <th className={thClass}>Total</th>
                    <th className={thClass}>Status</th>
                    <th className={thClass} />
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="cursor-pointer transition hover:bg-emerald-50/30"
                      onClick={() => openOrder(order.id)}
                    >
                      <td className={tdClass}>
                        <p className="font-mono text-xs font-bold text-emerald-800">
                          {order.order_code}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatDateTimeId(order.created_at)}
                        </p>
                      </td>
                      <td className={tdClass}>
                        <p className="font-semibold text-slate-900">
                          {order.customer_name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {order.customer_contact}
                        </p>
                      </td>
                      <td className={`${tdClass} max-w-56 text-xs leading-relaxed`}>
                        {itemSummary(order)}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-xs`}>
                        {PAYMENT_LABELS[order.payment_method]}
                      </td>
                      <td
                        className={`${tdClass} whitespace-nowrap font-semibold tabular-nums text-slate-900`}
                      >
                        {formatRupiah(order.total_amount)}
                      </td>
                      <td className={tdClass}>
                        <Badge tone={statusTone(order.status)}>
                          {ORDER_STATUS_LABELS[order.status]}
                        </Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openOrder(order.id);
                          }}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={selectedOrder !== null}
        onClose={closeModal}
        title={
          selectedOrder
            ? modalView === 'receipt'
              ? `Struk Pembayaran ${selectedOrder.order_code}`
              : `Detail Pesanan ${selectedOrder.order_code}`
            : 'Detail Pesanan'
        }
        maxWidth={modalView === 'receipt' ? 'max-w-lg' : 'max-w-4xl'}
      >
        {selectedOrder && modalView === 'receipt' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setModalView('detail')}
              >
                ← Kembali ke Detail
              </Button>
              <Button
                size="sm"
                type="button"
                onClick={handlePrintReceipt}
                disabled={!settings}
              >
                🖨️ Cetak / Simpan PDF
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Pratinjau struk untuk pelanggan. Data internal (HPP, laba kotor,
              dan alokasi batch) tidak ikut dicetak.
            </p>
            {settingsLoading && !settings ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Spinner className="h-5 w-5 text-emerald-700" />
                Memuat identitas toko...
              </div>
            ) : settingsError && !settings ? (
              <div className="space-y-3">
                <Alert tone="error">
                  Gagal memuat identitas toko: {settingsError}
                </Alert>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => void loadSettings()}
                >
                  Coba Lagi
                </Button>
              </div>
            ) : settings ? (
              <div className="rounded-2xl bg-slate-100/80 p-4 sm:p-6">
                <OrderReceipt order={selectedOrder} settings={settings} />
              </div>
            ) : null}
          </div>
        ) : selectedOrder ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(selectedOrder.status)} className="px-3 py-1 text-xs">
                  {ORDER_STATUS_LABELS[selectedOrder.status]}
                </Badge>
                <Badge tone="slate">
                  {PAYMENT_LABELS[selectedOrder.payment_method]}
                </Badge>
                <Badge tone="slate">
                  {FULFILLMENT_LABELS[selectedOrder.fulfillment_type]}
                </Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setConfirmCancel(false);
                    setModalView('receipt');
                  }}
                >
                  🧾 Cetak Struk
                </Button>
              </div>
              <div className="text-right text-xs text-slate-500">
                <p>Dibuat: {formatDateTimeId(selectedOrder.created_at)}</p>
                {selectedOrder.confirmed_at ? (
                  <p>Dikonfirmasi: {formatDateTimeId(selectedOrder.confirmed_at)}</p>
                ) : null}
              </div>
            </div>

            {modalError ? <Alert tone="error">{modalError}</Alert> : null}

            <div className="grid gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Pemesan
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {selectedOrder.customer_name}
                </p>
                <p className="text-slate-500">{selectedOrder.customer_contact}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Pemenuhan
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {FULFILLMENT_LABELS[selectedOrder.fulfillment_type]}
                </p>
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-500">
                  {selectedOrder.notes || 'Tidak ada catatan.'}
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">
                Item Pesanan
              </h3>
              <div className={tableWrapClass}>
                <table className={`${tableClass} min-w-[520px]`}>
                  <thead>
                    <tr>
                      <th className={thClass}>Produk</th>
                      <th className={thClass}>Harga Satuan</th>
                      <th className={thClass}>Qty</th>
                      <th className={`${thClass} text-right`}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.items.map((item) => {
                      const allocations = allocationByItem(selectedOrder, item.id);
                      return (
                        <tr key={item.id}>
                          <td className={tdClass}>
                            <p className="font-medium text-slate-800">
                              {item.product_name_snapshot}
                            </p>
                            {allocations.length > 0 ? (
                              <ul className="mt-1.5 space-y-1 text-[11px] text-slate-500">
                                {allocations.map((allocation) => (
                                  <li key={allocation.id}>
                                    Batch{' '}
                                    <span className="font-mono font-semibold text-slate-700">
                                      {allocation.batch_code}
                                    </span>
                                    : {allocation.qty}{' '}
                                    {item.unit_label_snapshot === 'kg' ? 'kg' : 'pack'} @{' '}
                                    {formatRupiah(allocation.unit_cost)}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap`}>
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
                      );
                    })}
                    <tr>
                      <td
                        colSpan={3}
                        className={`${tdClass} text-right font-semibold text-slate-600`}
                      >
                        Total Tagihan
                      </td>
                      <td
                        className={`${tdClass} whitespace-nowrap text-right text-base font-extrabold tabular-nums text-emerald-900`}
                      >
                        {formatRupiah(selectedOrder.total_amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {selectedOrder.status === 'CONFIRMED' ? (
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-emerald-50/60 px-4 py-3 text-xs text-emerald-900 ring-1 ring-inset ring-emerald-100">
                  <span>
                    HPP aktual:{' '}
                    <strong className="font-bold">
                      {formatRupiah(selectedOrder.total_cost)}
                    </strong>
                  </span>
                  <span>
                    Estimasi laba kotor:{' '}
                    <strong className="font-bold">
                      {formatRupiah(
                        selectedOrder.total_amount - selectedOrder.total_cost,
                      )}
                    </strong>
                  </span>
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">
                Bukti Pembayaran
              </h3>
              {selectedOrder.payment_method === 'CASH_AT_STORE' ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  Metode <strong>Bayar di Toko</strong> — tidak memerlukan bukti
                  unggah. Konfirmasi setelah pelanggan membayar/mengambil pesanan.
                </p>
              ) : selectedOrder.payment_proof_url_or_data ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedOrder.payment_proof_url_or_data}
                    alt={`Bukti pembayaran ${selectedOrder.order_code}`}
                    className="max-h-72 w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain p-1"
                  />
                  <a
                    href={selectedOrder.payment_proof_url_or_data}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Buka gambar di tab baru ↗
                  </a>
                </div>
              ) : (
                <Alert tone="warning">
                  Bukti pembayaran tidak tersedia untuk pesanan ini.
                </Alert>
              )}
            </div>

            {selectedOrder.status === 'PENDING' ? (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-xs leading-relaxed text-emerald-900/80">
                  <strong>Konfirmasi / Terima</strong> akan memotong stok dengan
                  FEFO dan mencatat penjualan. Jika stok tidak mencukupi, seluruh
                  konfirmasi dibatalkan tanpa mengubah data. <strong>Tolak /
                  Batalkan</strong> tidak memotong stok.
                </p>
                {confirmCancel ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                    <p className="text-sm font-semibold text-rose-900">
                      Batalkan pesanan {selectedOrder.order_code}?
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-rose-800/80">
                      Pesanan berstatus Dibatalkan dan tidak dapat diubah lagi.
                      Stok tidak terpotong.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busyAction === 'cancel'}
                        disabled={busyAction !== null}
                        onClick={() => void handleCancel(selectedOrder)}
                      >
                        Ya, Batalkan Pesanan
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmCancel(false)}
                      >
                        Kembali
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      loading={busyAction === 'confirm'}
                      disabled={busyAction !== null}
                      onClick={() => void handleConfirm(selectedOrder)}
                    >
                      ✓ Konfirmasi / Terima
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmCancel(true)}
                    >
                      Tolak / Batalkan
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                Pesanan berstatus{' '}
                <strong>{ORDER_STATUS_LABELS[selectedOrder.status]}</strong> dan
                bersifat final.
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {receiptActive && selectedOrder && settings ? (
        <ReceiptPrintPortal>
          <OrderReceipt order={selectedOrder} settings={settings} />
        </ReceiptPrintPortal>
      ) : null}
    </div>
  );
}
