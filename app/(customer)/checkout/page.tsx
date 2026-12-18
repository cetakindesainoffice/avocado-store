'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useCart } from '@/components/customer/CartProvider';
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
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import type {
  FulfillmentType,
  PaymentMethod,
  Product,
  ProductAvailability,
  StoreSettings,
} from '@/lib/domain/types';
import { compressImageFile } from '@/lib/image';

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  icon: string;
  description: string;
}> = [
  {
    value: 'TRANSFER',
    icon: '🏦',
    description: 'Transfer ke rekening toko, lalu unggah bukti transfer.',
  },
  {
    value: 'QRIS',
    icon: '📱',
    description: 'Scan QRIS dari aplikasi pembayaran, lalu unggah buktinya.',
  },
  {
    value: 'CASH_AT_STORE',
    icon: '💵',
    description: 'Bayar tunai saat mengambil atau menerima pesanan di toko.',
  },
];

export default function CheckoutPage() {
  const repo = getRepository();
  const router = useRouter();
  const { items, loaded: cartLoaded, setQty, remove, clear } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [availability, setAvailability] = useState<
    Record<string, ProductAvailability>
  >({});
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [fulfillment, setFulfillment] = useState<FulfillmentType>('PICKUP');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('TRANSFER');
  const [proofDataUrl, setProofDataUrl] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      repo.products.list(),
      repo.stock.availability(),
      repo.settings.get(),
    ])
      .then(([productList, availabilityMap, storeSettings]) => {
        if (!active) return;
        setProducts(productList);
        setAvailability(availabilityMap);
        setSettings(storeSettings);
      })
      .catch((err) => {
        if (active) setLoadError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) map.set(product.id, product);
    return map;
  }, [products]);

  const rows = useMemo(() => {
    return items.map((line) => {
      const product = productById.get(line.product_id);
      const available = availability[line.product_id]?.sellable_qty ?? 0;
      const valid =
        !!product &&
        product.is_active &&
        line.qty > 0 &&
        line.qty <= available;
      return {
        ...line,
        product,
        available,
        valid,
        subtotal: product ? product.price * line.qty : 0,
      };
    });
  }, [items, productById, availability]);

  const total = rows.reduce((sum, row) => sum + row.subtotal, 0);
  const hasInvalidRows = rows.some((row) => !row.valid);
  const needsProof = paymentMethod === 'TRANSFER' || paymentMethod === 'QRIS';

  const handleProofChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setProofError(null);
    setCompressing(true);
    try {
      const dataUrl = await compressImageFile(file);
      setProofDataUrl(dataUrl);
    } catch (err) {
      setProofError(getErrorMessage(err));
      setProofDataUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setCompressing(false);
    }
  };

  const removeProof = () => {
    setProofDataUrl(null);
    setProofError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!name.trim()) {
      setSubmitError('Nama pemesan wajib diisi.');
      return;
    }
    if (!contact.trim()) {
      setSubmitError('Kontak pemesan (telepon/WhatsApp) wajib diisi.');
      return;
    }
    if (rows.length === 0) {
      setSubmitError('Keranjang masih kosong.');
      return;
    }
    if (hasInvalidRows) {
      setSubmitError(
        'Ada item yang jumlahnya melebihi stok tersedia atau produknya tidak aktif. Sesuaikan keranjang terlebih dahulu.',
      );
      return;
    }
    if (needsProof && !proofDataUrl) {
      setSubmitError(
        `Bukti pembayaran wajib diunggah untuk metode ${PAYMENT_LABELS[paymentMethod]}.`,
      );
      return;
    }
    setSubmitting(true);
    try {
      const order = await repo.orders.create({
        customer_name: name,
        customer_contact: contact,
        fulfillment_type: fulfillment,
        notes: notes || null,
        payment_method: paymentMethod,
        payment_proof_url_or_data:
          paymentMethod === 'CASH_AT_STORE' ? null : proofDataUrl,
        items: rows.map((row) => ({ product_id: row.product_id, qty: row.qty })),
      });
      clear();
      router.push(`/status?code=${encodeURIComponent(order.order_code)}`);
    } catch (err) {
      setSubmitError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  if (loading || !cartLoaded) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <PageLoading label="Menyiapkan halaman checkout..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Alert tone="error">{loadError}</Alert>
        <div className="mt-4">
          <Link href="/" className="text-sm font-semibold text-emerald-700 hover:underline">
            ← Kembali ke katalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/#keranjang"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            ← Kembali ke keranjang
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Checkout Pesanan
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Lengkapi data pemesan dan pilih metode pembayaran. Stok baru dipotong
            setelah admin mengonfirmasi pesanan.
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Keranjang masih kosong"
            description="Tambahkan alpukat segar atau frozen terlebih dahulu sebelum melakukan checkout."
            action={
              <Link
                href="/#katalog"
                className="inline-flex items-center justify-center rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Pilih Produk
              </Link>
            }
          />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]"
          noValidate
        >
          <div className="space-y-6">
            {submitError ? <Alert tone="error">{submitError}</Alert> : null}

            {/* Data pemesan */}
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-slate-900">
                1. Data Pemesan
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Kami hanya memakai data ini untuk memproses pesanan Anda.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-name" className={labelClass}>
                    Nama pemesan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    className={inputClass}
                    placeholder="Contoh: Siti Rahma"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div>
                  <label htmlFor="customer-contact" className={labelClass}>
                    Kontak (telepon/WhatsApp) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="customer-contact"
                    type="text"
                    className={inputClass}
                    placeholder="Contoh: 0812-3456-7890"
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                    autoComplete="tel"
                  />
                </div>
              </div>

              <fieldset className="mt-5">
                <legend className={labelClass}>Metode pemenuhan</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['PICKUP', 'DELIVERY'] as FulfillmentType[]).map((value) => {
                    const active = fulfillment === value;
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition',
                          active
                            ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/10'
                            : 'border-slate-200 bg-white hover:border-emerald-300',
                        )}
                      >
                        <input
                          type="radio"
                          name="fulfillment"
                          value={value}
                          checked={active}
                          onChange={() => setFulfillment(value)}
                          className="mt-1 h-4 w-4 accent-emerald-700"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">
                            {FULFILLMENT_LABELS[value]}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                            {value === 'PICKUP'
                              ? 'Ambil sendiri pesanan di toko setelah dikonfirmasi.'
                              : 'Pesanan diantar; tulis alamat lengkap di catatan.'}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mt-5">
                <label htmlFor="order-notes" className={labelClass}>
                  {fulfillment === 'DELIVERY'
                    ? 'Alamat pengiriman & catatan'
                    : 'Catatan (opsional)'}
                </label>
                <textarea
                  id="order-notes"
                  rows={3}
                  className={inputClass}
                  placeholder={
                    fulfillment === 'DELIVERY'
                      ? 'Contoh: Jl. Melati No. 8, Yogyakarta. Minta diantar sore hari.'
                      : 'Contoh: Pilih yang sudah matang siap makan.'
                  }
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </Card>

            {/* Metode pembayaran */}
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-slate-900">
                2. Metode Pembayaran
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Pilih salah satu metode di bawah ini.
              </p>
              <div className="mt-5 grid gap-3">
                {PAYMENT_OPTIONS.map((option) => {
                  const active = paymentMethod === option.value;
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition',
                        active
                          ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/10'
                          : 'border-slate-200 bg-white hover:border-emerald-300',
                      )}
                    >
                      <input
                        type="radio"
                        name="payment_method"
                        value={option.value}
                        checked={active}
                        onChange={() => {
                          setPaymentMethod(option.value);
                          setSubmitError(null);
                          if (option.value === 'CASH_AT_STORE') removeProof();
                        }}
                        className="mt-1 h-4 w-4 accent-emerald-700"
                      />
                      <span className="flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span aria-hidden="true">{option.icon}</span>
                          {PAYMENT_LABELS[option.value]}
                          {option.value === 'CASH_AT_STORE' ? (
                            <Badge tone="green">Tanpa bukti unggah</Badge>
                          ) : (
                            <Badge tone="amber">Wajib bukti</Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 sm:p-5">
                {paymentMethod === 'TRANSFER' && settings ? (
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Informasi Transfer Bank
                    </h3>
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-100">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Bank
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-800">
                          {settings.bank_name || '-'}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-100">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Nomor Rekening
                        </dt>
                        <dd className="mt-0.5 font-mono text-base font-bold tracking-wider text-emerald-800">
                          {settings.bank_account_number || '-'}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-100">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Atas Nama
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-800">
                          {settings.bank_account_holder || '-'}
                        </dd>
                      </div>
                    </dl>
                    {settings.payment_instructions ? (
                      <p className="mt-3 text-xs leading-relaxed text-emerald-900/70">
                        {settings.payment_instructions}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {paymentMethod === 'QRIS' && settings ? (
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Informasi Pembayaran QRIS
                    </h3>
                    <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                      {settings.qris_image_data ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={settings.qris_image_data}
                          alt="Gambar QRIS toko"
                          className="h-auto w-44 rounded-xl border border-emerald-100 bg-white object-contain shadow-sm"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-white p-3 text-center text-xs text-slate-400">
                          Gambar QRIS belum diatur admin.
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-emerald-900/70">
                        Scan QRIS di atas menggunakan aplikasi pembayaran Anda,
                        lalu simpan bukti pembayaran dan unggah di bawah.
                        {settings.payment_instructions
                          ? ` ${settings.payment_instructions}`
                          : ''}
                      </p>
                    </div>
                  </div>
                ) : null}

                {paymentMethod === 'CASH_AT_STORE' && settings ? (
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Bayar di Toko
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-emerald-900/70">
                      Pesanan akan disiapkan dan dibayar tunai saat Anda datang ke
                      toko. Admin tetap akan mengonfirmasi pesanan sebelum stok
                      dipotong.
                    </p>
                    {settings.address || settings.phone ? (
                      <p className="mt-3 text-xs leading-relaxed text-slate-600">
                        {settings.address ? (
                          <>
                            <span className="font-semibold">Alamat:</span>{' '}
                            {settings.address}
                          </>
                        ) : null}
                        {settings.address && settings.phone ? <br /> : null}
                        {settings.phone ? (
                          <>
                            <span className="font-semibold">Telepon:</span>{' '}
                            {settings.phone}
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {needsProof ? (
                <div className="mt-5">
                  <label htmlFor="payment-proof" className={labelClass}>
                    Bukti pembayaran <span className="text-rose-500">*</span>
                  </label>
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
                    {proofDataUrl ? (
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={proofDataUrl}
                          alt="Pratinjau bukti pembayaran"
                          className="max-h-56 w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain p-1"
                        />
                        <div className="space-y-2">
                          <Badge tone="green">Bukti siap diunggah</Badge>
                          <p className="text-xs text-slate-500">
                            Gambar sudah dikompresi otomatis agar hemat penyimpanan.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={compressing}
                            >
                              Ganti gambar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={removeProof}
                              disabled={compressing}
                            >
                              Hapus
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <input
                          ref={fileInputRef}
                          id="payment-proof"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleProofChange}
                          disabled={compressing}
                          className="block w-full cursor-pointer text-sm text-slate-600 file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-emerald-700 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <p className="mt-2 text-xs text-slate-500">
                          Format JPG, PNG, atau WebP · maksimum 2 MB · akan
                          dikompresi otomatis.
                        </p>
                      </div>
                    )}
                    {compressing ? (
                      <p className="mt-3 text-xs font-medium text-emerald-700">
                        Memproses gambar...
                      </p>
                    ) : null}
                    {proofError ? (
                      <p className="mt-3 text-xs font-semibold text-rose-600">
                        {proofError}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </Card>
          </div>

          {/* Ringkasan pesanan */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-slate-900">
                Ringkasan Pesanan
              </h2>
              <div className="mt-4 space-y-3">
                {rows.map((row) => {
                  const product = row.product;
                  const unit = product?.unit_label ?? 'kg';
                  return (
                    <div
                      key={row.product_id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {product?.name ?? 'Produk tidak tersedia'}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {product
                              ? `${formatRupiah(product.price)} / ${unitDisplayLabel(product.unit_label)}`
                              : '-'}
                          </p>
                        </div>
                        {product ? (
                          <p className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">
                            {formatRupiah(row.subtotal)}
                          </p>
                        ) : null}
                      </div>
                      {product ? (
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                            <button
                              type="button"
                              aria-label={`Kurangi ${product.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                              onClick={() => {
                                if (row.qty <= 1) remove(row.product_id);
                                else setQty(row.product_id, row.qty - 1);
                              }}
                            >
                              −
                            </button>
                            <span className="min-w-7 text-center text-sm font-bold tabular-nums text-slate-800">
                              {row.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tambah ${product.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                              onClick={() => setQty(row.product_id, row.qty + 1)}
                              disabled={row.qty >= row.available}
                            >
                              +
                            </button>
                          </div>
                          <span className="text-xs text-slate-500">
                            {formatQtyUnit(row.qty, unit)}
                          </span>
                        </div>
                      ) : null}
                      {!row.valid && product ? (
                        <p className="mt-2 text-[11px] font-semibold text-rose-600">
                          Stok tersedia tinggal {row.available}. Kurangi jumlahnya.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {hasInvalidRows ? (
                <Alert tone="warning" className="mt-4">
                  Sesuaikan jumlah item yang melebihi stok tersedia sebelum
                  melanjutkan.
                </Alert>
              ) : null}

              <div className="mt-4 flex items-center justify-between border-t border-dashed border-slate-200 pt-4">
                <span className="text-sm font-semibold text-slate-600">
                  Total belanja
                </span>
                <span className="text-xl font-extrabold tracking-tight text-emerald-900">
                  {formatRupiah(total)}
                </span>
              </div>

              <Button
                type="submit"
                className="mt-5 w-full"
                size="lg"
                loading={submitting}
                disabled={compressing || hasInvalidRows || rows.length === 0}
              >
                {submitting ? 'Memproses pesanan...' : 'Buat Pesanan'}
              </Button>
              <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
                Dengan membuat pesanan, Anda akan mendapatkan kode untuk memantau
                status. Stok baru dipotong setelah admin mengonfirmasi pembayaran.
              </p>
            </Card>
          </aside>
        </form>
      )}
    </div>
  );
}
