'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoading,
  cn,
  inputClass,
  labelClass,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import {
  addDays,
  diffDays,
  formatDateId,
  todayWib,
} from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  BATCH_STATUS_LABELS,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import { sortFefo } from '@/lib/domain/operations';
import type {
  BatchStatus,
  Product,
  ProductAvailability,
  StockBatch,
} from '@/lib/domain/types';
import { parseIntegerInput } from '@/lib/domain/validation';

type TabKey = 'batches' | 'inbound' | 'convert' | 'waste';

const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'batches', label: 'Daftar Batch', icon: '📦' },
  { key: 'inbound', label: 'Stok Masuk', icon: '➕' },
  { key: 'convert', label: 'Konversi Frozen', icon: '🧊' },
  { key: 'waste', label: 'Catat Barang Busuk', icon: '⚠️' },
];

function batchStatusTone(status: BatchStatus): 'green' | 'blue' | 'slate' | 'red' {
  if (status === 'ACTIVE') return 'green';
  if (status === 'CONVERTED') return 'blue';
  if (status === 'EXPIRED') return 'red';
  return 'slate';
}

export default function AdminStockPage() {
  const repo = getRepository();
  const today = todayWib();

  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<StockBatch[]>([]);
  const [availability, setAvailability] = useState<
    Record<string, ProductAvailability>
  >({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>('batches');
  const [filterProduct, setFilterProduct] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | BatchStatus>('ALL');

  /* Stok masuk */
  const [inProductId, setInProductId] = useState('');
  const [inQty, setInQty] = useState('');
  const [inUnitCost, setInUnitCost] = useState('');
  const [inReceived, setInReceived] = useState(today);
  const [inExpiry, setInExpiry] = useState(addDays(today, 7));
  const [inBatchCode, setInBatchCode] = useState('');
  const [inError, setInError] = useState<string | null>(null);
  const [inBusy, setInBusy] = useState(false);

  /* Konversi */
  const [convSourceProductId, setConvSourceProductId] = useState('');
  const [convSourceBatchId, setConvSourceBatchId] = useState('');
  const [convQtyKg, setConvQtyKg] = useState('');
  const [convTargetProductId, setConvTargetProductId] = useState('');
  const [convOutputPacks, setConvOutputPacks] = useState('');
  const [convNewExpiry, setConvNewExpiry] = useState(addDays(today, 90));
  const [convNotes, setConvNotes] = useState('');
  const [convError, setConvError] = useState<string | null>(null);
  const [convBusy, setConvBusy] = useState(false);

  /* Susut */
  const [wasteBatchId, setWasteBatchId] = useState('');
  const [wasteQty, setWasteQty] = useState('');
  const [wasteIncidentDate, setWasteIncidentDate] = useState(today);
  const [wasteReason, setWasteReason] = useState('');
  const [wasteError, setWasteError] = useState<string | null>(null);
  const [wasteBusy, setWasteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [productList, batchList, availabilityMap] = await Promise.all([
        repo.products.list(),
        repo.stock.listBatches(),
        repo.stock.availability(),
      ]);
      setProducts(productList);
      setBatches(batchList);
      setAvailability(availabilityMap);
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) map.set(product.id, product);
    return map;
  }, [products]);

  const activeProducts = useMemo(
    () => products.filter((product) => product.is_active),
    [products],
  );
  const activeFresh = useMemo(
    () => activeProducts.filter((product) => product.category === 'FRESH_KG'),
    [activeProducts],
  );
  const activeFrozen = useMemo(
    () => activeProducts.filter((product) => product.category === 'FROZEN_500G'),
    [activeProducts],
  );

  /* Inisialisasi pilihan default form */
  useEffect(() => {
    if (loading) return;
    setInProductId((previous) =>
      previous && activeProducts.some((p) => p.id === previous)
        ? previous
        : activeProducts[0]?.id ?? '',
    );
    setConvTargetProductId((previous) =>
      previous && activeFrozen.some((p) => p.id === previous)
        ? previous
        : activeFrozen[0]?.id ?? '',
    );
    setConvSourceProductId((previous) =>
      previous && activeFresh.some((p) => p.id === previous)
        ? previous
        : activeFresh[0]?.id ?? '',
    );
  }, [loading, activeProducts, activeFresh, activeFrozen]);

  const sellableSourceBatches = useMemo(() => {
    return batches
      .filter(
        (batch) =>
          batch.product_id === convSourceProductId &&
          batch.status === 'ACTIVE' &&
          batch.remaining_qty > 0 &&
          batch.expiry_date >= today,
      )
      .sort(sortFefo);
  }, [batches, convSourceProductId, today]);

  useEffect(() => {
    setConvSourceBatchId((previous) =>
      sellableSourceBatches.some((batch) => batch.id === previous)
        ? previous
        : sellableSourceBatches[0]?.id ?? '',
    );
  }, [sellableSourceBatches]);

  const batchesWithStock = useMemo(() => {
    return batches
      .filter((batch) => batch.remaining_qty > 0)
      .sort((a, b) => {
        const pa = productById.get(a.product_id)?.name ?? '';
        const pb = productById.get(b.product_id)?.name ?? '';
        return pa.localeCompare(pb) || sortFefo(a, b);
      });
  }, [batches, productById]);

  useEffect(() => {
    setWasteBatchId((previous) =>
      batchesWithStock.some((batch) => batch.id === previous)
        ? previous
        : batchesWithStock[0]?.id ?? '',
    );
  }, [batchesWithStock]);

  const freshStock = useMemo(
    () =>
      activeProducts
        .filter((product) => product.category === 'FRESH_KG')
        .reduce((sum, product) => sum + (availability[product.id]?.sellable_qty ?? 0), 0),
    [activeProducts, availability],
  );
  const frozenStock = useMemo(
    () =>
      activeProducts
        .filter((product) => product.category === 'FROZEN_500G')
        .reduce((sum, product) => sum + (availability[product.id]?.sellable_qty ?? 0), 0),
    [activeProducts, availability],
  );
  const nearExpiryCount = useMemo(
    () =>
      batches.filter(
        (batch) =>
          batch.status === 'ACTIVE' &&
          batch.remaining_qty > 0 &&
          batch.expiry_date >= today &&
          diffDays(today, batch.expiry_date) <= 2,
      ).length,
    [batches, today],
  );
  const expiredCount = useMemo(
    () =>
      batches.filter(
        (batch) =>
          batch.status === 'EXPIRED' &&
          batch.remaining_qty > 0,
      ).length,
    [batches],
  );

  const filteredBatches = useMemo(() => {
    return batches
      .filter((batch) => {
        if (filterProduct !== 'ALL' && batch.product_id !== filterProduct) return false;
        if (filterStatus !== 'ALL' && batch.status !== filterStatus) return false;
        return true;
      })
      .sort(sortFefo);
  }, [batches, filterProduct, filterStatus]);

  /* ------------------------------- Handlers -------------------------------- */

  const handleInbound = async (event: FormEvent) => {
    event.preventDefault();
    setInError(null);
    setFeedback(null);
    const qty = parseIntegerInput(inQty);
    if (!inProductId) {
      setInError('Pilih produk terlebih dahulu.');
      return;
    }
    if (qty === null || qty < 1) {
      setInError('Jumlah stok harus berupa bilangan bulat positif (tanpa desimal).');
      return;
    }
    const unitCost = parseIntegerInput(inUnitCost);
    if (unitCost === null || unitCost < 0) {
      setInError('Harga modal harus berupa bilangan bulat Rupiah (tanpa desimal).');
      return;
    }
    if (!inReceived || !inExpiry) {
      setInError('Tanggal masuk dan tanggal kedaluwarsa wajib diisi.');
      return;
    }
    setInBusy(true);
    try {
      const batch = await repo.stock.addBatch({
        product_id: inProductId,
        qty,
        unit_cost: unitCost,
        received_date: inReceived,
        expiry_date: inExpiry,
        batch_code: inBatchCode.trim() || null,
      });
      const product = productById.get(batch.product_id);
      setFeedback(
        `Stok masuk batch ${batch.batch_code} berhasil ditambahkan: ${formatQtyUnit(batch.initial_qty, product?.unit_label ?? 'kg')}.`,
      );
      setInQty('');
      setInUnitCost('');
      setInBatchCode('');
      await load();
    } catch (err) {
      setInError(getErrorMessage(err));
    } finally {
      setInBusy(false);
    }
  };

  const selectedSourceBatch = useMemo(
    () => sellableSourceBatches.find((batch) => batch.id === convSourceBatchId) ?? null,
    [sellableSourceBatches, convSourceBatchId],
  );

  const convPreview = useMemo(() => {
    const qtyKg = parseIntegerInput(convQtyKg);
    const packs = parseIntegerInput(convOutputPacks);
    if (
      !selectedSourceBatch ||
      qtyKg === null ||
      qtyKg < 1 ||
      packs === null ||
      packs < 1
    ) {
      return null;
    }
    const costPerPack = Math.round((qtyKg * selectedSourceBatch.unit_cost) / packs);
    const remaining = selectedSourceBatch.remaining_qty - qtyKg;
    return { costPerPack, remaining, qtyKg, packs };
  }, [selectedSourceBatch, convQtyKg, convOutputPacks]);

  const handleConvert = async (event: FormEvent) => {
    event.preventDefault();
    setConvError(null);
    setFeedback(null);
    if (!convSourceBatchId) {
      setConvError('Pilih batch segar sumber yang akan dikonversi.');
      return;
    }
    const qtyKg = parseIntegerInput(convQtyKg);
    if (qtyKg === null || qtyKg < 1) {
      setConvError('Jumlah alpukat segar harus berupa bilangan bulat positif (kg).');
      return;
    }
    const packs = parseIntegerInput(convOutputPacks);
    if (packs === null || packs < 1) {
      setConvError('Hasil pack frozen harus berupa bilangan bulat positif.');
      return;
    }
    if (!convTargetProductId) {
      setConvError('Pilih produk frozen target.');
      return;
    }
    if (!convNewExpiry) {
      setConvError('Tanggal kedaluwarsa baru wajib diisi.');
      return;
    }
    setConvBusy(true);
    try {
      const result = await repo.stock.convertToFrozen({
        source_batch_id: convSourceBatchId,
        target_product_id: convTargetProductId,
        source_qty_kg: qtyKg,
        output_qty_500g: packs,
        new_expiry_date: convNewExpiry,
        notes: convNotes.trim() || null,
      });
      setFeedback(
        `Konversi berhasil: ${result.conversion.source_qty_kg} kg segar menjadi ${result.conversion.output_qty_500g} pack frozen (batch ${result.batch.batch_code}, modal ${formatRupiah(result.batch.unit_cost)}/pack).`,
      );
      setConvQtyKg('');
      setConvOutputPacks('');
      setConvNotes('');
      setConvNewExpiry(addDays(today, 90));
      await load();
    } catch (err) {
      setConvError(getErrorMessage(err));
    } finally {
      setConvBusy(false);
    }
  };

  const wasteSelectedBatch = useMemo(
    () => batches.find((batch) => batch.id === wasteBatchId) ?? null,
    [batches, wasteBatchId],
  );
  const wasteSelectedProduct = wasteSelectedBatch
    ? productById.get(wasteSelectedBatch.product_id)
    : undefined;
  const wastePreviewLoss = useMemo(() => {
    const qty = parseIntegerInput(wasteQty);
    if (!wasteSelectedBatch || qty === null || qty < 1) return null;
    return qty * wasteSelectedBatch.unit_cost;
  }, [wasteSelectedBatch, wasteQty]);

  const handleWaste = async (event: FormEvent) => {
    event.preventDefault();
    setWasteError(null);
    setFeedback(null);
    if (!wasteBatchId) {
      setWasteError('Pilih batch yang barangnya busuk/terbuang.');
      return;
    }
    const qty = parseIntegerInput(wasteQty);
    if (qty === null || qty < 1) {
      setWasteError('Jumlah barang busuk harus berupa bilangan bulat positif (tanpa desimal).');
      return;
    }
    if (!wasteIncidentDate) {
      setWasteError('Tanggal kejadian wajib diisi.');
      return;
    }
    if (!wasteReason.trim()) {
      setWasteError('Alasan wajib diisi.');
      return;
    }
    setWasteBusy(true);
    try {
      const waste = await repo.stock.logWaste({
        batch_id: wasteBatchId,
        qty,
        reason: wasteReason,
        incident_date: wasteIncidentDate,
      });
      setFeedback(
        `Barang busuk dicatat: ${formatQtyUnit(waste.qty, waste.unit_label)}. Nilai Susut ${formatRupiah(waste.estimated_loss)} (terpisah dari omzet).`,
      );
      setWasteQty('');
      setWasteReason('');
      await load();
    } catch (err) {
      setWasteError(getErrorMessage(err));
    } finally {
      setWasteBusy(false);
    }
  };

  const selectedInProduct = productById.get(inProductId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Stok
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Manajemen Stok &amp; Konversi Frozen
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Catat stok masuk, konversi alpukat segar menjadi frozen 500 g
            sebelum membusuk, dan catat barang busuk sebagai Nilai Susut.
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Stok segar tersedia
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {freshStock} <span className="text-xs font-semibold text-slate-500">kg</span>
          </p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Stok frozen tersedia
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {frozenStock}{' '}
            <span className="text-xs font-semibold text-slate-500">pack 500 g</span>
          </p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Mendekati busuk (≤ 2 hari)
          </p>
          <p className="mt-1 text-xl font-extrabold text-amber-700">
            {nearExpiryCount}{' '}
            <span className="text-xs font-semibold text-slate-500">batch</span>
          </p>
        </Card>
        <Card className="border-rose-200/80 bg-rose-50/30 px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-500">
            Kedaluwarsa (masih bersisa)
          </p>
          <p className="mt-1 text-xl font-extrabold text-rose-700">
            {expiredCount}{' '}
            <span className="text-xs font-semibold text-slate-500">batch</span>
          </p>
        </Card>
      </div>

      {loading && products.length === 0 && batches.length === 0 ? (
        <PageLoading label="Memuat data stok..." />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4 pt-3 sm:px-6">
            {TABS.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-t-xl border-b-2 px-3.5 py-3 text-xs font-bold transition sm:text-sm',
                    active
                      ? 'border-emerald-700 text-emerald-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800',
                  )}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="px-5 py-5 sm:px-6">
            {/* Tab daftar batch */}
            {tab === 'batches' ? (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">
                    Diurutkan FEFO (tanggal kedaluwarsa terdekat lebih dulu).
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      className={`${inputClass} w-auto min-w-40 py-2 text-xs`}
                      value={filterProduct}
                      onChange={(event) => setFilterProduct(event.target.value)}
                      aria-label="Filter produk"
                    >
                      <option value="ALL">Semua Produk</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                    <select
                      className={`${inputClass} w-auto min-w-36 py-2 text-xs`}
                      value={filterStatus}
                      onChange={(event) =>
                        setFilterStatus(event.target.value as 'ALL' | BatchStatus)
                      }
                      aria-label="Filter status batch"
                    >
                      <option value="ALL">Semua Status</option>
                      {(Object.keys(BATCH_STATUS_LABELS) as BatchStatus[]).map((status) => (
                        <option key={status} value={status}>
                          {BATCH_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {filteredBatches.length === 0 ? (
                  <EmptyState
                    title="Belum ada batch sesuai filter"
                    description="Tambahkan stok masuk melalui tab Stok Masuk atau ubah filter."
                  />
                ) : (
                  <div className={tableWrapClass}>
                    <table className={tableClass}>
                      <thead>
                        <tr>
                          <th className={thClass}>Produk</th>
                          <th className={thClass}>Kode Batch</th>
                          <th className={thClass}>Masuk</th>
                          <th className={thClass}>Kedaluwarsa</th>
                          <th className={thClass}>Sisa / Awal</th>
                          <th className={thClass}>Modal</th>
                          <th className={thClass}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBatches.map((batch) => {
                          const product = productById.get(batch.product_id);
                          const unit = product?.unit_label ?? 'kg';
                          const daysLeft = diffDays(today, batch.expiry_date);
                          return (
                            <tr key={batch.id} className={batch.status === 'EXPIRED' && batch.remaining_qty > 0 ? 'bg-rose-50/30' : undefined}>
                              <td className={`${tdClass} font-medium text-slate-800`}>
                                {product?.name ?? 'Produk'}
                              </td>
                              <td className={`${tdClass} whitespace-nowrap font-mono text-xs font-semibold text-slate-700`}>
                                {batch.batch_code}
                              </td>
                              <td className={`${tdClass} whitespace-nowrap text-xs`}>
                                {formatDateId(batch.received_date)}
                              </td>
                              <td className={`${tdClass} whitespace-nowrap text-xs`}>
                                <span className={batch.status === 'EXPIRED' && batch.remaining_qty > 0 ? 'font-semibold text-rose-700' : ''}>
                                  {formatDateId(batch.expiry_date)}
                                </span>
                                {batch.remaining_qty > 0 && batch.status !== 'EXPIRED' && daysLeft <= 2 ? (
                                  <div className="mt-1">
                                    <Badge tone="amber">
                                      {daysLeft <= 0 ? 'Hari ini' : daysLeft === 1 ? 'Besok' : `${daysLeft} hari lagi`}
                                    </Badge>
                                  </div>
                                ) : null}
                                {batch.status === 'EXPIRED' && batch.remaining_qty > 0 ? (
                                  <div className="mt-1">
                                    <Badge tone="red">
                                      {daysLeft < 0 ? `Lewat ${Math.abs(daysLeft)} hari` : 'Kedaluwarsa'}
                                    </Badge>
                                  </div>
                                ) : null}
                              </td>
                              <td className={`${tdClass} whitespace-nowrap text-xs`}>
                                <span className="font-bold text-slate-800">
                                  {formatQtyUnit(batch.remaining_qty, unit)}
                                </span>
                                <span className="text-slate-400">
                                  {' '}
                                  / {formatQtyUnit(batch.initial_qty, unit)}
                                </span>
                              </td>
                              <td className={`${tdClass} whitespace-nowrap text-xs`}>
                                {formatRupiah(batch.unit_cost)} / {unit === 'kg' ? 'kg' : 'pack'}
                              </td>
                              <td className={tdClass}>
                                <Badge tone={batchStatusTone(batch.status)}>
                                  {BATCH_STATUS_LABELS[batch.status]}
                                </Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}

            {/* Tab stok masuk */}
            {tab === 'inbound' ? (
              activeProducts.length === 0 ? (
                <EmptyState
                  title="Tidak ada produk aktif"
                  description="Aktifkan atau tambahkan produk terlebih dahulu di halaman Produk."
                  action={
                    <Link href="/admin/produk" className="text-sm font-bold text-emerald-700 hover:underline">
                      Kelola Produk →
                    </Link>
                  }
                />
              ) : (
                <form onSubmit={handleInbound} noValidate className="max-w-3xl space-y-4">
                  {inError ? <Alert tone="error">{inError}</Alert> : null}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="in-product" className={labelClass}>
                        Produk <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="in-product"
                        className={inputClass}
                        value={inProductId}
                        onChange={(event) => setInProductId(event.target.value)}
                      >
                        {activeProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} ({unitDisplayLabel(product.unit_label)})
                          </option>
                        ))}
                      </select>
                      {selectedInProduct ? (
                        <p className="mt-1.5 text-xs text-slate-500">
                          Satuan stok: {unitDisplayLabel(selectedInProduct.unit_label)} · bilangan bulat.
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor="in-batch-code" className={labelClass}>
                        Kode batch (opsional)
                      </label>
                      <input
                        id="in-batch-code"
                        type="text"
                        className={inputClass}
                        placeholder="Otomatis bila dikosongkan"
                        value={inBatchCode}
                        onChange={(event) => setInBatchCode(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="in-qty" className={labelClass}>
                        Jumlah <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="in-qty"
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={1}
                        className={inputClass}
                        placeholder="Contoh: 10"
                        value={inQty}
                        onChange={(event) => setInQty(event.target.value)}
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Bilangan bulat positif dalam {selectedInProduct ? unitDisplayLabel(selectedInProduct.unit_label) : 'satuan produk'}.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="in-cost" className={labelClass}>
                        Harga modal per satuan (Rupiah) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="in-cost"
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={0}
                        className={inputClass}
                        placeholder="Contoh: 18000"
                        value={inUnitCost}
                        onChange={(event) => setInUnitCost(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="in-received" className={labelClass}>
                        Tanggal stok masuk <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="in-received"
                        type="date"
                        className={inputClass}
                        max={today}
                        value={inReceived}
                        onChange={(event) => setInReceived(event.target.value)}
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Tanggal masuk tidak boleh di masa depan.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="in-expiry" className={labelClass}>
                        Estimasi tanggal busuk <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="in-expiry"
                        type="date"
                        className={inputClass}
                        value={inExpiry}
                        onChange={(event) => setInExpiry(event.target.value)}
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Wajib sama dengan atau setelah tanggal masuk.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button type="submit" loading={inBusy}>
                      + Tambah Stok Masuk
                    </Button>
                    <p className="text-xs text-slate-500">
                      Batch baru langsung masuk stok aktif (kecuali tanggal busuk sudah lewat).
                    </p>
                  </div>
                </form>
              )
            ) : null}

            {/* Tab konversi */}
            {tab === 'convert' ? (
              activeFresh.length === 0 || activeFrozen.length === 0 ? (
                <EmptyState
                  title="Konversi membutuhkan produk segar & frozen aktif"
                  description="Pastikan ada minimal satu produk kategori Alpukat Segar (kg) dan satu produk Alpukat Frozen (500 g) yang aktif di halaman Produk."
                  action={
                    <Link href="/admin/produk" className="text-sm font-bold text-emerald-700 hover:underline">
                      Kelola Produk →
                    </Link>
                  }
                />
              ) : (
                <form
                  onSubmit={handleConvert}
                  noValidate
                  className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
                >
                  <div className="space-y-4">
                    {convError ? <Alert tone="error">{convError}</Alert> : null}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="conv-source-product" className={labelClass}>
                          Produk segar sumber <span className="text-rose-500">*</span>
                        </label>
                        <select
                          id="conv-source-product"
                          className={inputClass}
                          value={convSourceProductId}
                          onChange={(event) => setConvSourceProductId(event.target.value)}
                        >
                          {activeFresh.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="conv-target-product" className={labelClass}>
                          Produk frozen target <span className="text-rose-500">*</span>
                        </label>
                        <select
                          id="conv-target-product"
                          className={inputClass}
                          value={convTargetProductId}
                          onChange={(event) => setConvTargetProductId(event.target.value)}
                        >
                          {activeFrozen.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} (pack 500 g)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="conv-source-batch" className={labelClass}>
                        Batch sumber (FEFO) <span className="text-rose-500">*</span>
                      </label>
                      {sellableSourceBatches.length === 0 ? (
                        <Alert tone="warning">
                          Tidak ada batch segar aktif yang dapat dikonversi untuk produk ini. Batch kedaluwarsa tidak bisa dikonversi.
                        </Alert>
                      ) : (
                        <select
                          id="conv-source-batch"
                          className={inputClass}
                          value={convSourceBatchId}
                          onChange={(event) => setConvSourceBatchId(event.target.value)}
                        >
                          {sellableSourceBatches.map((batch) => (
                            <option key={batch.id} value={batch.id}>
                              {batch.batch_code} · Exp {formatDateId(batch.expiry_date)} · sisa {batch.remaining_qty} kg · modal {formatRupiah(batch.unit_cost)}/kg
                            </option>
                          ))}
                        </select>
                      )}
                      <p className="mt-1.5 text-xs text-slate-500">
                        Default memilih batch dengan tanggal kedaluwarsa terdekat.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="conv-qty" className={labelClass}>
                          Jumlah dikonversi (kg) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="conv-qty"
                          type="number"
                          inputMode="numeric"
                          step={1}
                          min={1}
                          max={selectedSourceBatch?.remaining_qty}
                          className={inputClass}
                          placeholder="Contoh: 2"
                          value={convQtyKg}
                          onChange={(event) => {
                            const value = event.target.value;
                            setConvQtyKg(value);
                            const parsed = parseIntegerInput(value);
                            setConvOutputPacks(
                              parsed !== null && parsed > 0 ? String(parsed * 2) : '',
                            );
                          }}
                        />
                        {selectedSourceBatch ? (
                          <p className="mt-1.5 text-xs text-slate-500">
                            Sisa batch sumber: {selectedSourceBatch.remaining_qty} kg.
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <label htmlFor="conv-output" className={labelClass}>
                          Hasil pack frozen 500 g <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="conv-output"
                          type="number"
                          inputMode="numeric"
                          step={1}
                          min={1}
                          className={inputClass}
                          placeholder="Default 2 × jumlah kg"
                          value={convOutputPacks}
                          onChange={(event) => setConvOutputPacks(event.target.value)}
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          Default 2 pack per kg, dapat diubah (bilangan bulat).
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="conv-expiry" className={labelClass}>
                          Kedaluwarsa baru frozen <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="conv-expiry"
                          type="date"
                          className={inputClass}
                          min={addDays(today, 1)}
                          value={convNewExpiry}
                          onChange={(event) => setConvNewExpiry(event.target.value)}
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          Default hari ini + 90 hari; wajib setelah hari ini dan lebih panjang dari kedaluwarsa batch sumber.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="conv-notes" className={labelClass}>
                          Catatan (opsional)
                        </label>
                        <textarea
                          id="conv-notes"
                          rows={2}
                          className={inputClass}
                          placeholder="Contoh: Stok matang mendekati busuk"
                          value={convNotes}
                          onChange={(event) => setConvNotes(event.target.value)}
                        />
                      </div>
                    </div>

                    <div className="pt-1">
                      <Button
                        type="submit"
                        loading={convBusy}
                        disabled={sellableSourceBatches.length === 0}
                      >
                        🧊 Konversi ke Frozen
                      </Button>
                    </div>
                  </div>

                  {/* Pratinjau konversi */}
                  <aside className="h-fit rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                    <h3 className="text-sm font-bold text-sky-950">
                      Pratinjau Konversi
                    </h3>
                    {selectedSourceBatch ? (
                      <dl className="mt-3 space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Batch sumber</dt>
                          <dd className="font-mono font-semibold text-slate-800">
                            {selectedSourceBatch.batch_code}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Expiry sumber</dt>
                          <dd className="font-medium text-slate-700">
                            {formatDateId(selectedSourceBatch.expiry_date)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Sisa saat ini</dt>
                          <dd className="font-medium text-slate-700">
                            {selectedSourceBatch.remaining_qty} kg
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Modal segar</dt>
                          <dd className="font-medium text-slate-700">
                            {formatRupiah(selectedSourceBatch.unit_cost)} / kg
                          </dd>
                        </div>
                        <div className="border-t border-dashed border-sky-200 pt-2">
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Perkiraan modal/pack</dt>
                            <dd className="font-bold text-sky-900">
                              {convPreview ? formatRupiah(convPreview.costPerPack) : '—'}
                            </dd>
                          </div>
                          <div className="mt-1.5 flex justify-between gap-2">
                            <dt className="text-slate-500">Sisa batch sumber</dt>
                            <dd className={cn('font-semibold', convPreview && convPreview.remaining < 0 ? 'text-rose-600' : 'text-slate-700')}>
                              {convPreview ? `${convPreview.remaining} kg` : '—'}
                            </dd>
                          </div>
                        </div>
                        {convPreview && convPreview.remaining < 0 ? (
                          <p className="rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-700">
                            Jumlah konversi melebihi sisa batch sumber.
                          </p>
                        ) : null}
                        <p className="text-[11px] leading-relaxed text-slate-500">
                          Rumus modal per pack = round(qty kg × modal/kg ÷ jumlah pack).
                        </p>
                      </dl>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        Pilih produk segar yang memiliki batch aktif untuk melihat pratinjau.
                      </p>
                    )}
                  </aside>
                </form>
              )
            ) : null}

            {/* Tab susut */}
            {tab === 'waste' ? (
              batchesWithStock.length === 0 ? (
                <EmptyState
                  title="Tidak ada stok yang bisa dicatat susutnya"
                  description="Semua batch sudah habis atau belum ada stok masuk."
                />
              ) : (
                <form
                  onSubmit={handleWaste}
                  noValidate
                  className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
                >
                  <div className="space-y-4">
                    {wasteError ? <Alert tone="error">{wasteError}</Alert> : null}
                    <div>
                      <label htmlFor="waste-batch" className={labelClass}>
                        Batch barang busuk <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="waste-batch"
                        className={inputClass}
                        value={wasteBatchId}
                        onChange={(event) => setWasteBatchId(event.target.value)}
                      >
                        {batchesWithStock.map((batch) => {
                          const product = productById.get(batch.product_id);
                          const unit = product?.unit_label ?? 'kg';
                          return (
                            <option key={batch.id} value={batch.id}>
                              {product?.name ?? 'Produk'} · {batch.batch_code} · sisa{' '}
                              {formatQtyUnit(batch.remaining_qty, unit)} · Exp{' '}
                              {formatDateId(batch.expiry_date)}
                              {batch.status === 'EXPIRED' ? ' (KEDALUWARSA)' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {wasteSelectedBatch && wasteSelectedProduct ? (
                        <p className="mt-1.5 text-xs text-slate-500">
                          Sisa batch: {formatQtyUnit(wasteSelectedBatch.remaining_qty, wasteSelectedProduct.unit_label)} · Modal {formatRupiah(wasteSelectedBatch.unit_cost)} / {unitDisplayLabel(wasteSelectedProduct.unit_label)} · Status {BATCH_STATUS_LABELS[wasteSelectedBatch.status]}
                        </p>
                      ) : null}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="waste-qty" className={labelClass}>
                          Jumlah busuk/terbuang <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="waste-qty"
                          type="number"
                          inputMode="numeric"
                          step={1}
                          min={1}
                          max={wasteSelectedBatch?.remaining_qty}
                          className={inputClass}
                          placeholder="Contoh: 1"
                          value={wasteQty}
                          onChange={(event) => setWasteQty(event.target.value)}
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          Bilangan bulat, maksimal sisa batch
                          {wasteSelectedBatch && wasteSelectedProduct
                            ? ` (${wasteSelectedBatch.remaining_qty} ${wasteSelectedProduct.unit_label === 'kg' ? 'kg' : 'pack'})`
                            : ''}
                          .
                        </p>
                      </div>
                      <div>
                        <label htmlFor="waste-date" className={labelClass}>
                          Tanggal kejadian <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="waste-date"
                          type="date"
                          className={inputClass}
                          max={today}
                          value={wasteIncidentDate}
                          onChange={(event) => setWasteIncidentDate(event.target.value)}
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          Default hari ini; tidak boleh di masa depan.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="waste-reason" className={labelClass}>
                        Alasan <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        id="waste-reason"
                        rows={2}
                        className={inputClass}
                        placeholder="Contoh: Busuk dan tidak layak jual"
                        value={wasteReason}
                        onChange={(event) => setWasteReason(event.target.value)}
                      />
                    </div>

                    <div className="pt-1">
                      <Button type="submit" variant="danger" loading={wasteBusy}>
                        Catat Barang Busuk
                      </Button>
                    </div>
                  </div>

                  <aside className="h-fit rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                    <h3 className="text-sm font-bold text-amber-950">
                      Estimasi Nilai Susut
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-900/75">
                      Dihitung dari qty × modal batch, dicatat terpisah dari omzet.
                    </p>
                    <p className="mt-3 text-2xl font-extrabold tracking-tight text-amber-950">
                      {wastePreviewLoss !== null ? formatRupiah(wastePreviewLoss) : '—'}
                    </p>
                    {wasteSelectedBatch && wasteSelectedProduct ? (
                      <p className="mt-2 text-xs leading-relaxed text-amber-900/70">
                        {formatRupiah(wasteSelectedBatch.unit_cost)} × qty ({unitDisplayLabel(wasteSelectedProduct.unit_label)})
                      </p>
                    ) : null}
                  </aside>
                </form>
              )
            ) : null}
          </div>
        </Card>
      )}
    </div>
  );
}
