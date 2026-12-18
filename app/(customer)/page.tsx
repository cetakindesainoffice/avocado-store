'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useCart } from '@/components/customer/CartProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoading,
  cn,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import { diffDays, formatDateId, todayWib } from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import type {
  Product,
  ProductAvailability,
  StoreBanner,
} from '@/lib/domain/types';

function QtyControl({
  qty,
  max,
  onChange,
  onDecrementToZero,
  size = 'md',
}: {
  qty: number;
  max: number;
  onChange: (qty: number) => void;
  onDecrementToZero?: () => void;
  size?: 'sm' | 'md';
}) {
  const btn =
    size === 'sm'
      ? 'h-8 w-8 text-base'
      : 'h-9 w-9 text-lg';
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
      <button
        type="button"
        aria-label="Kurangi jumlah"
        className={cn(
          'inline-flex items-center justify-center rounded-lg bg-white font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40',
          btn,
        )}
        onClick={() => {
          if (qty <= 1) {
            if (onDecrementToZero) onDecrementToZero();
            return;
          }
          onChange(qty - 1);
        }}
        disabled={qty <= 1 && !onDecrementToZero}
      >
        −
      </button>
      <span
        className={cn(
          'min-w-8 text-center font-bold tabular-nums text-slate-800',
          size === 'sm' ? 'text-sm' : 'text-base',
        )}
      >
        {qty}
      </span>
      <button
        type="button"
        aria-label="Tambah jumlah"
        className={cn(
          'inline-flex items-center justify-center rounded-lg bg-white font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40',
          btn,
        )}
        onClick={() => onChange(qty + 1)}
        disabled={qty >= max}
      >
        +
      </button>
    </div>
  );
}

export default function CatalogPage() {
  const repo = getRepository();
  const { items, loaded: cartLoaded, add, setQty, remove, clear } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [availability, setAvailability] = useState<
    Record<string, ProductAvailability>
  >({});
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      repo.products.list(),
      repo.stock.availability(),
      repo.settings.get(),
    ])
      .then(([productList, availabilityMap, storeSettings]) => {
        if (!active) return;
        setProducts(productList.filter((product) => product.is_active));
        setAvailability(availabilityMap);
        setBanners(
          Array.isArray(storeSettings.banners) ? storeSettings.banners : [],
        );
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    setBannerIndex((current) =>
      banners.length === 0 ? 0 : Math.min(current, banners.length - 1),
    );
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIndex((current) => (current + 1) % banners.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const activeBanner =
    banners.length > 0 ? banners[bannerIndex % banners.length] : null;

  const today = todayWib();

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) map.set(product.id, product);
    return map;
  }, [products]);

  const cartRows = useMemo(() => {
    return items.map((line) => {
      const product = productById.get(line.product_id);
      const available = availability[line.product_id]?.sellable_qty ?? 0;
      const maxQty = Math.max(0, available);
      const valid =
        !!product && product.is_active && line.qty > 0 && line.qty <= available;
      return {
        ...line,
        product,
        available,
        maxQty,
        valid,
        subtotal: product ? product.price * line.qty : 0,
      };
    });
  }, [items, productById, availability]);

  const cartTotal = cartRows.reduce((sum, row) => sum + row.subtotal, 0);
  const hasInvalidCart = cartRows.some((row) => !row.valid);
  const canCheckout = cartLoaded && cartRows.length > 0 && !hasInvalidCart;

  const totalFresh = products
    .filter((p) => p.category === 'FRESH_KG')
    .reduce((sum, p) => sum + (availability[p.id]?.sellable_qty ?? 0), 0);
  const totalFrozen = products
    .filter((p) => p.category === 'FROZEN_500G')
    .reduce((sum, p) => sum + (availability[p.id]?.sellable_qty ?? 0), 0);

  const qtyInCart = (productId: string) =>
    items.find((line) => line.product_id === productId)?.qty ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Banner promo (carousel) atau hero bawaan */}
      {activeBanner ? (
        <section
          className="relative overflow-hidden rounded-3xl bg-emerald-950 shadow-xl shadow-emerald-900/10"
          aria-label="Banner promo toko"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={activeBanner.id}
            src={activeBanner.image_data}
            alt={`Banner promo ${bannerIndex + 1} dari ${banners.length}`}
            className="block h-auto max-h-[220px] w-full object-cover sm:max-h-[340px] lg:max-h-[420px]"
          />
          {banners.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Banner sebelumnya"
                onClick={() =>
                  setBannerIndex(
                    (current) => (current - 1 + banners.length) % banners.length,
                  )
                }
                className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/45 text-lg font-bold text-white backdrop-blur transition hover:bg-slate-900/65"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Banner berikutnya"
                onClick={() =>
                  setBannerIndex((current) => (current + 1) % banners.length)
                }
                className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/45 text-lg font-bold text-white backdrop-blur transition hover:bg-slate-900/65"
              >
                ›
              </button>
              <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
                {banners.map((banner, index) => (
                  <button
                    key={banner.id}
                    type="button"
                    aria-label={`Tampilkan banner ${index + 1}`}
                    aria-current={
                      index === bannerIndex % banners.length ? 'true' : undefined
                    }
                    onClick={() => setBannerIndex(index)}
                    className={cn(
                      'h-2 rounded-full transition-all',
                      index === bannerIndex % banners.length
                        ? 'w-6 bg-white'
                        : 'w-2 bg-white/55 hover:bg-white/80',
                    )}
                  />
                ))}
              </div>
            </>
          ) : null}
        </section>
      ) : (
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-lime-800 px-6 py-10 text-white shadow-xl shadow-emerald-900/10 sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-lime-300/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-52 w-52 rounded-full bg-emerald-300/10 blur-2xl" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-lime-100 ring-1 ring-inset ring-white/15">
            🥑 Stok Anti-Busuk · Konversi Frozen · Laporan Rapi
          </span>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Alpukat segar terkurasi, stok selalu terkendali.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-emerald-50/90 sm:text-base">
            Pesan alpukat segar per kilogram atau alpukat frozen 500 g praktis.
            Setiap batch dipantau tanggal kesegarannya agar tidak terbuang sia-sia.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="#katalog"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-emerald-900 shadow-sm transition hover:bg-lime-50"
            >
              Lihat Katalog
              <span aria-hidden="true">↓</span>
            </a>
            <Link
              href="/status"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-950/30 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-emerald-950/50"
            >
              Cek Status Pesanan
            </Link>
          </div>
          {!loading && !error ? (
            <div className="mt-7 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <span className="font-bold text-white">{totalFresh} kg</span>
                <span className="ml-1.5 text-emerald-100/80">
                  alpukat segar tersedia
                </span>
              </div>
              <div>
                <span className="font-bold text-white">{totalFrozen} pack</span>
                <span className="ml-1.5 text-emerald-100/80">
                  alpukat frozen tersedia
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </section>
      )}

      {/* Cara pesan */}
      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: '🛒',
            title: 'Pilih & Pesan',
            text: 'Masukkan jumlah bulat (tanpa desimal) sesuai stok tersedia.',
          },
          {
            icon: '💳',
            title: 'Bayar Fleksibel',
            text: 'Transfer Bank, QRIS, atau Bayar di Toko. Unggah bukti untuk non-tunai.',
          },
          {
            icon: '✅',
            title: 'Dikonfirmasi Admin',
            text: 'Stok baru dipotong setelah admin memverifikasi pesanan Anda.',
          },
        ].map((step, index) => (
          <div
            key={step.title}
            className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-lg">
              {step.icon}
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">
                <span className="mr-1.5 text-emerald-700">{index + 1}.</span>
                {step.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                {step.text}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* Katalog */}
      <section id="katalog" className="scroll-mt-24 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
              Katalog
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
              Pilih alpukat favoritmu
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Jumlah selalu bilangan bulat · harga dalam Rupiah
          </p>
        </div>

        {error ? (
          <Alert tone="error" className="mt-5">
            {error}
          </Alert>
        ) : null}

        {loading ? (
          <PageLoading label="Memuat katalog..." />
        ) : products.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="Belum ada produk aktif"
              description="Admin belum menambahkan produk untuk ditampilkan di katalog."
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const stock = availability[product.id]?.sellable_qty ?? 0;
              const nearest = availability[product.id]?.nearest_expiry ?? null;
              const inCart = qtyInCart(product.id);
              const isFresh = product.category === 'FRESH_KG';
              const daysLeft = nearest ? diffDays(today, nearest) : null;
              const nearExpiry =
                isFresh && nearest !== null && nearest >= today && daysLeft !== null && daysLeft <= 2;
              return (
                <article
                  key={product.id}
                  className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  {product.image_data ? (
                    <div className="mb-4 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.image_data}
                        alt={`Gambar ${product.name}`}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={cn(
                        'flex h-14 w-14 items-center justify-center rounded-2xl text-3xl',
                        isFresh ? 'bg-lime-50' : 'bg-sky-50',
                      )}
                    >
                      {isFresh ? '🥑' : '🧊'}
                    </div>
                    <Badge tone={isFresh ? 'green' : 'blue'}>
                      {isFresh ? 'Segar · per kg' : 'Frozen · 500 g'}
                    </Badge>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                    {product.name}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-500">
                    {product.description ||
                      (isFresh
                        ? 'Alpukat segar pilihan untuk konsumsi harian. Dijual per kilogram.'
                        : 'Alpukat matang yang dibekukan per 500 gram agar lebih tahan lama.')}
                  </p>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold tracking-tight text-emerald-900">
                      {formatRupiah(product.price)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      / {isFresh ? 'kg' : 'pack 500 g'}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs">
                    <p
                      className={cn(
                        'flex items-center gap-1.5 font-semibold',
                        stock > 0 ? 'text-slate-600' : 'text-rose-600',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block h-2 w-2 rounded-full',
                          stock > 0 ? 'bg-emerald-500' : 'bg-rose-400',
                        )}
                      />
                      {stock > 0
                        ? `Stok tersedia: ${formatQtyUnit(stock, product.unit_label)}`
                        : 'Stok habis'}
                    </p>
                    {stock > 0 && nearest ? (
                      <p className="flex items-center gap-1.5 text-slate-500">
                        <span aria-hidden="true">📅</span>
                        {isFresh ? 'Batch terdekat segar hingga ' : 'Kedaluwarsa terdekat '}
                        <span className="font-medium text-slate-700">
                          {formatDateId(nearest)}
                        </span>
                        {nearExpiry ? (
                          <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                            {daysLeft === 0 ? 'Hari ini' : daysLeft === 1 ? 'Besok' : `${daysLeft} hari lagi`}
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-auto pt-5">
                    {stock <= 0 ? (
                      <Button variant="outline" className="w-full" disabled>
                        Stok Habis
                      </Button>
                    ) : inCart <= 0 ? (
                      <Button
                        className="w-full"
                        onClick={() => add(product.id)}
                      >
                        + Tambah ke Keranjang
                      </Button>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          Di keranjang
                        </span>
                        <QtyControl
                          qty={inCart}
                          max={stock}
                          onChange={(next) => setQty(product.id, next)}
                          onDecrementToZero={() => remove(product.id)}
                        />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Keranjang */}
      <section id="keranjang" className="scroll-mt-24 pt-12">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                Keranjang
              </p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">
                Ringkasan Pesanan
              </h2>
            </div>
            {cartRows.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={clear}>
                Kosongkan keranjang
              </Button>
            ) : null}
          </div>

          <div className="px-5 py-5 sm:px-6">
            {!cartLoaded || loading ? (
              <PageLoading label="Menyiapkan keranjang..." />
            ) : cartRows.length === 0 ? (
              <EmptyState
                title="Keranjang masih kosong"
                description="Pilih alpukat segar atau frozen dari katalog di atas untuk mulai memesan."
                action={
                  <a
                    href="#katalog"
                    className="text-sm font-semibold text-emerald-700 hover:underline"
                  >
                    Lihat katalog ↑
                  </a>
                }
              />
            ) : (
              <div className="space-y-3">
                {hasInvalidCart ? (
                  <Alert tone="warning">
                    Ada item yang jumlahnya melebihi stok tersedia atau produknya
                    sudah tidak aktif. Sesuaikan jumlahnya sebelum checkout.
                  </Alert>
                ) : null}

                {cartRows.map((row) => (
                  <div
                    key={row.product_id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">
                          {row.product?.name ?? 'Produk tidak tersedia'}
                        </p>
                        {row.product ? (
                          <Badge tone={row.product.category === 'FRESH_KG' ? 'green' : 'blue'}>
                            {row.product.category === 'FRESH_KG' ? 'Segar' : 'Frozen'}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {row.product
                          ? `${formatRupiah(row.product.price)} / ${unitDisplayLabel(row.product.unit_label)} · Stok tersedia ${row.maxQty}`
                          : 'Produk sudah tidak tersedia.'}
                      </p>
                      {!row.valid && row.product ? (
                        <p className="mt-1 text-xs font-semibold text-rose-600">
                          Jumlah di keranjang melebihi stok tersedia ({row.available}).
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                      {row.product ? (
                        <QtyControl
                          qty={Math.min(row.qty, Math.max(1, row.maxQty))}
                          max={Math.max(1, row.maxQty)}
                          onChange={(next) => setQty(row.product_id, next)}
                          onDecrementToZero={() => remove(row.product_id)}
                          size="sm"
                        />
                      ) : null}
                      <div className="min-w-24 text-right">
                        <p className="text-sm font-bold tabular-nums text-slate-900">
                          {formatRupiah(row.subtotal)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.product
                            ? `${row.qty} × ${formatRupiah(row.product.price)}`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(row.product_id)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}

                <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-emerald-50/70 p-4 ring-1 ring-inset ring-emerald-100 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800/70">
                      Total belanja
                    </p>
                    <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-emerald-900">
                      {formatRupiah(cartTotal)}
                    </p>
                    <p className="mt-1 text-xs text-emerald-900/60">
                      Stok belum dipotong sampai admin mengonfirmasi pesanan.
                    </p>
                  </div>
                  <div className="flex items-center">
                    {canCheckout ? (
                      <Link
                        href="/checkout"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                      >
                        Lanjut ke Checkout →
                      </Link>
                    ) : (
                      <Button disabled>Lanjut ke Checkout →</Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
