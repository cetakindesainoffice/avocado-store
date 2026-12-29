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

type CheckoutStep = 1 | 2 | 3;

const CHECKOUT_STEPS: Array<{
  step: CheckoutStep;
  label: string;
  sectionId: string;
}> = [
  { step: 1, label: 'Data', sectionId: 'checkout-data' },
  { step: 2, label: 'Pembayaran', sectionId: 'checkout-payment' },
  { step: 3, label: 'Konfirmasi', sectionId: 'checkout-confirmation' },
];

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
  const [activeStep, setActiveStep] = useState<CheckoutStep>(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    repo.storefront
      .get()
      .then(({ products: activeProducts, availability: availabilityMap, settings: storeSettings }) => {
        if (!active) return;
        setProducts(activeProducts);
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
  const dataStepDone = name.trim().length > 0 && contact.trim().length > 0;
  const paymentStepDone =
    paymentMethod === 'CASH_AT_STORE' || proofDataUrl !== null;

  useEffect(() => {
    if (loading || !cartLoaded || rows.length === 0) return;

    const updateActiveStepFromScroll = () => {
      if (window.innerWidth >= 1024) return;
      const probe = window.innerHeight * 0.38;
      let next: CheckoutStep = 1;
      for (const item of CHECKOUT_STEPS) {
        const section = document.getElementById(item.sectionId);
        if (section && section.getBoundingClientRect().top <= probe) {
          next = item.step;
        }
      }
      setActiveStep(next);
    };

    updateActiveStepFromScroll();
    window.addEventListener('scroll', updateActiveStepFromScroll, {
      passive: true,
    });
    window.addEventListener('resize', updateActiveStepFromScroll);
    return () => {
      window.removeEventListener('scroll', updateActiveStepFromScroll);
      window.removeEventListener('resize', updateActiveStepFromScroll);
    };
  }, [loading, cartLoaded, rows.length]);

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

  const goToStep = (step: CheckoutStep) => {
    setActiveStep(step);
    const target = CHECKOUT_STEPS.find((item) => item.step === step);
    const section = target
      ? document.getElementById(target.sectionId)
      : null;
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!name.trim()) {
      setSubmitError('Nama pemesan wajib diisi.');
      goToStep(1);
      return;
    }
    if (!contact.trim()) {
      setSubmitError('Kontak pemesan (telepon/WhatsApp) wajib diisi.');
      goToStep(1);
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
      goToStep(3);
      return;
    }
    if (needsProof && !proofDataUrl) {
      setSubmitError(
        `Bukti pembayaran wajib diunggah untuk metode ${PAYMENT_LABELS[paymentMethod]}.`,
      );
      goToStep(2);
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
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <PageLoading label="Menyiapkan halaman checkout..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <Alert tone="error">{loadError}</Alert>
        <div className="mt-4">
          <Link href="/" className="text-sm font-semibold text-brand hover:underline">
            ← Kembali ke katalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-10 lg:px-8">
      <div className="relative overflow-hidden rounded-[2rem] bg-forest px-5 py-6 text-white shadow-lg shadow-forest/10 sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-leaf/25 blur-2xl" />
        <div className="relative">
          <Link
            href="/#keranjang"
            className="text-xs font-semibold text-mint/75 transition hover:text-white"
          >
            ← Kembali ke keranjang
          </Link>
          <p className="eyebrow mt-4 text-mint/60">Checkout</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-4xl">
            Checkout Pesanan
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mint/75">
            Lengkapi data pemesan dan pilih metode pembayaran. Stok baru dipotong
            setelah admin mengonfirmasi pesanan.
          </p>
          <ol
            className="mt-5 grid grid-cols-3 gap-2 text-[10px] font-semibold sm:text-[11px]"
            aria-label="Tahapan checkout"
          >
            {CHECKOUT_STEPS.map((item, index) => {
              const active = activeStep === item.step;
              const done =
                item.step === 1
                  ? dataStepDone
                  : item.step === 2
                    ? paymentStepDone
                    : false;
              return (
                <li key={item.step} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => goToStep(item.step)}
                    aria-current={active ? 'step' : undefined}
                    aria-label={`Langkah ${index + 1}: ${item.label}`}
                    className={cn(
                      'flex w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center ring-1 ring-inset transition sm:flex-row sm:justify-start sm:gap-2 sm:px-3 sm:text-left',
                      active
                        ? 'bg-white text-forest shadow-sm ring-white'
                        : done
                          ? 'bg-white/15 text-white ring-white/25 hover:bg-white/20'
                          : 'bg-white/[0.06] text-mint/70 ring-white/10 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                        active
                          ? 'bg-brand text-white'
                          : done
                            ? 'bg-leaf text-white'
                            : 'bg-white/15 text-white',
                      )}
                    >
                      {done && !active ? '✓' : index + 1}
                    </span>
                    <span className="max-w-full leading-tight sm:truncate">
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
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
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest"
              >
                Pilih Produk
              </Link>
            }
          />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_370px]"
          noValidate
        >
          <div className="space-y-6">
            {submitError ? <Alert tone="error">{submitError}</Alert> : null}

            {/* Data pemesan */}
            <Card
              id="checkout-data"
              className="scroll-mt-36 p-5 sm:p-6 lg:scroll-mt-28"
              onFocusCapture={() => setActiveStep(1)}
            >
              <h2 className="text-lg font-bold text-forest">
                1. Data Pemesan
              </h2>
              <p className="mt-1 text-sm text-muted">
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
                            ? 'border-brand bg-mint ring-2 ring-brand/10'
                            : 'border-mint-border/70 bg-white hover:border-brand/35',
                        )}
                      >
                        <input
                          type="radio"
                          name="fulfillment"
                          value={value}
                          checked={active}
                          onChange={() => setFulfillment(value)}
                          className="mt-1 h-4 w-4 accent-[#2d6a4f]"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-ink">
                            {FULFILLMENT_LABELS[value]}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted">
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
            <Card
              id="checkout-payment"
              className="scroll-mt-36 p-5 sm:p-6 lg:scroll-mt-28"
              onFocusCapture={() => setActiveStep(2)}
            >
              <h2 className="text-lg font-bold text-forest">
                2. Metode Pembayaran
              </h2>
              <p className="mt-1 text-sm text-muted">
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
                          ? 'border-brand bg-mint ring-2 ring-brand/10'
                          : 'border-mint-border/70 bg-white hover:border-brand/35',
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
                        className="mt-1 h-4 w-4 accent-[#2d6a4f]"
                      />
                      <span className="flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                          <span aria-hidden="true">{option.icon}</span>
                          {PAYMENT_LABELS[option.value]}
                          {option.value === 'CASH_AT_STORE' ? (
                            <Badge tone="green">Tanpa bukti unggah</Badge>
                          ) : (
                            <Badge tone="amber">Wajib bukti</Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-5 rounded-2xl border border-mint-border/70 bg-mint/40 p-4 sm:p-5">
                {paymentMethod === 'TRANSFER' && settings ? (
                  <div>
                    <h3 className="text-sm font-bold text-forest">
                      Informasi Transfer Bank
                    </h3>
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                      <div className="rounded-xl bg-white p-3 ring-1 ring-mint-border/70">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Bank
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {settings.bank_name || '-'}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-white p-3 ring-1 ring-mint-border/70">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Nomor Rekening
                        </dt>
                        <dd className="mt-0.5 font-mono text-base font-bold tracking-wider text-brand">
                          {settings.bank_account_number || '-'}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-white p-3 ring-1 ring-mint-border/70">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Atas Nama
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {settings.bank_account_holder || '-'}
                        </dd>
                      </div>
                    </dl>
                    {settings.payment_instructions ? (
                      <p className="mt-3 text-xs leading-relaxed text-muted">
                        {settings.payment_instructions}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {paymentMethod === 'QRIS' && settings ? (
                  <div>
                    <h3 className="text-sm font-bold text-forest">
                      Informasi Pembayaran QRIS
                    </h3>
                    <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                      {settings.qris_image_data ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={settings.qris_image_data}
                          alt="Gambar QRIS toko"
                          className="h-auto w-44 rounded-xl border border-mint-border bg-white object-contain shadow-sm"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-mint-border bg-white p-3 text-center text-xs text-muted">
                          Gambar QRIS belum diatur admin.
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-muted">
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
                    <h3 className="text-sm font-bold text-forest">
                      Bayar di Toko
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      Pesanan akan disiapkan dan dibayar tunai saat Anda datang ke
                      toko. Admin tetap akan mengonfirmasi pesanan sebelum stok
                      dipotong.
                    </p>
                    {settings.address || settings.phone ? (
                      <p className="mt-3 text-xs leading-relaxed text-muted">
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
                  <div className="rounded-2xl border border-dashed border-mint-border bg-mint/40 p-4">
                    {proofDataUrl ? (
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={proofDataUrl}
                          alt="Pratinjau bukti pembayaran"
                          className="max-h-56 w-auto max-w-full rounded-xl border border-mint-border bg-white object-contain p-1"
                        />
                        <div className="space-y-2">
                          <Badge tone="green">Bukti siap diunggah</Badge>
                          <p className="text-xs text-muted">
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
                          className="block w-full cursor-pointer text-sm text-muted file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-brand file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-forest disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <p className="mt-2 text-xs text-muted">
                          Format JPG, PNG, atau WebP · maksimum 2 MB · akan
                          dikompresi otomatis.
                        </p>
                      </div>
                    )}
                    {compressing ? (
                      <p className="mt-3 text-xs font-medium text-brand">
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
          <aside
            id="checkout-confirmation"
            className="scroll-mt-36 lg:sticky lg:top-24 lg:self-start lg:scroll-mt-28"
            onFocusCapture={() => setActiveStep(3)}
          >
            <Card className="p-5 sm:p-6">
              <p className="eyebrow text-leaf">Konfirmasi</p>
              <h2 className="mt-1 text-lg font-bold text-forest">
                3. Ringkasan Pesanan
              </h2>
              <div className="mt-4 space-y-3">
                {rows.map((row) => {
                  const product = row.product;
                  const unit = product?.unit_label ?? 'kg';
                  return (
                    <div
                      key={row.product_id}
                      className="rounded-2xl border border-mint-border/60 bg-mint/30 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {product?.name ?? 'Produk tidak tersedia'}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {product
                              ? `${formatRupiah(product.price)} / ${unitDisplayLabel(product.unit_label)}`
                              : '-'}
                          </p>
                        </div>
                        {product ? (
                          <p className="whitespace-nowrap text-sm font-bold tabular-nums text-forest">
                            {formatRupiah(row.subtotal)}
                          </p>
                        ) : null}
                      </div>
                      {product ? (
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-full border border-mint-border bg-white p-0.5">
                            <button
                              type="button"
                              aria-label={`Kurangi ${product.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-forest transition hover:bg-mint disabled:opacity-40"
                              onClick={() => {
                                if (row.qty <= 1) remove(row.product_id);
                                else setQty(row.product_id, row.qty - 1);
                              }}
                            >
                              −
                            </button>
                            <span className="min-w-7 text-center text-sm font-bold tabular-nums text-forest">
                              {row.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tambah ${product.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-forest transition hover:bg-mint disabled:opacity-40"
                              onClick={() => setQty(row.product_id, row.qty + 1)}
                              disabled={row.qty >= row.available}
                            >
                              +
                            </button>
                          </div>
                          <span className="text-xs text-muted">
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

              <div className="mt-4 flex items-center justify-between border-t border-dashed border-mint-border pt-4">
                <span className="text-sm font-semibold text-muted">
                  Total belanja
                </span>
                <span className="text-xl font-extrabold tracking-tight text-forest">
                  {formatRupiah(total)}
                </span>
              </div>

              <Button
                type="submit"
                className="mt-5 min-h-12 w-full rounded-xl"
                size="lg"
                loading={submitting}
                disabled={compressing || hasInvalidRows || rows.length === 0}
              >
                {submitting ? 'Memproses pesanan...' : 'Buat Pesanan'}
              </Button>
              <p className="mt-3 text-center text-xs leading-relaxed text-muted">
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
