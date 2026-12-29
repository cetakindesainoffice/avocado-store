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
  Modal,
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

type CategoryFilter = 'ALL' | 'FRESH_KG' | 'FROZEN_500G';

const CATEGORY_FILTERS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'FRESH_KG', label: 'Segar (kg)' },
  { value: 'FROZEN_500G', label: 'Frozen 500g' },
];

const FEATURES = [
  {
    icon: '🌿',
    title: 'Dipilih per batch',
    text: 'Setiap stok punya tanggal kesegaran sendiri. Batch terdekat ditampilkan jujur di katalog.',
  },
  {
    icon: '❄️',
    title: 'Frozen siap olah',
    text: 'Alpukat matang dibekukan dalam pack 500 g agar lebih awet dan praktis untuk stok dapur.',
  },
  {
    icon: '🧾',
    title: 'Bukti bayar terverifikasi',
    text: 'Transfer bank atau QRIS dengan unggah bukti. Admin memverifikasi sebelum stok dipotong.',
  },
  {
    icon: '⚖️',
    title: 'Jumlah bulat & transparan',
    text: 'Segar dihitung per kg, frozen per pack 500 g. Tidak ada jumlah desimal atau biaya tersembunyi.',
  },
];

const STEPS = [
  {
    number: '01',
    icon: '🛒',
    title: 'Pilih produk',
    text: 'Tentukan alpukat segar atau frozen dan masukkan jumlah bulat sesuai stok.',
  },
  {
    number: '02',
    icon: '📝',
    title: 'Checkout & bukti',
    text: 'Isi data pemesan, pilih Transfer, QRIS, atau Bayar di Toko, lalu unggah bukti bila perlu.',
  },
  {
    number: '03',
    icon: '✅',
    title: 'Verifikasi admin',
    text: 'Admin memeriksa pesanan dan bukti bayar. Stok baru dipotong setelah dikonfirmasi.',
  },
  {
    number: '04',
    icon: '🥑',
    title: 'Terima / ambil',
    text: 'Ambil pesanan di toko atau tunggu diantar sesuai metode pemenuhan yang dipilih.',
  },
];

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
  const btn = size === 'sm' ? 'h-8 w-8 text-base' : 'h-9 w-9 text-lg';
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-mint-border bg-mint/70 p-1">
      <button
        type="button"
        aria-label="Kurangi jumlah"
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-white font-bold text-forest shadow-sm ring-1 ring-mint-border transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-40',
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
          'min-w-8 text-center font-bold tabular-nums text-forest',
          size === 'sm' ? 'text-sm' : 'text-base',
        )}
      >
        {qty}
      </span>
      <button
        type="button"
        aria-label="Tambah jumlah"
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-white font-bold text-forest shadow-sm ring-1 ring-mint-border transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-40',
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
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cardQty, setCardQty] = useState<Record<string, number>>({});
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = params.get('q') ?? '';
    const trimmed = query.trim();
    const categoryParam = params.get('category');
    if (categoryParam === 'FRESH_KG' || categoryParam === 'FROZEN_500G') {
      setCategoryFilter(categoryParam);
    }
    setSearchQuery(trimmed);
    if (!trimmed && !categoryParam) return;
    const timer = window.setTimeout(() => {
      document
        .getElementById('katalog')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    repo.storefront
      .get()
      .then(
        ({
          products: activeProducts,
          availability: availabilityMap,
          settings: storeSettings,
        }) => {
          if (!active) return;
          setProducts(activeProducts);
          setAvailability(availabilityMap);
          setBanners(
            Array.isArray(storeSettings.banners)
              ? storeSettings.banners.slice(0, 6)
              : [],
          );
        },
      )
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProducts = useMemo(
    () =>
      products.filter((product) => {
        const matchesCategory =
          categoryFilter === 'ALL' || product.category === categoryFilter;
        if (!matchesCategory) return false;
        if (!normalizedQuery) return true;
        return `${product.name} ${product.description}`
          .toLowerCase()
          .includes(normalizedQuery);
      }),
    [products, categoryFilter, normalizedQuery],
  );

  const qtyInCart = (productId: string) =>
    items.find((line) => line.product_id === productId)?.qty ?? 0;

  const syncCategoryToUrl = (nextCategory: CategoryFilter) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextCategory === 'ALL') {
      url.searchParams.delete('category');
    } else {
      url.searchParams.set('category', nextCategory);
    }
    window.history.replaceState(
      null,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  };

  const handleCategoryChange = (nextCategory: CategoryFilter) => {
    setCategoryFilter(nextCategory);
    syncCategoryToUrl(nextCategory);
  };

  const clearFilters = () => {
    setCategoryFilter('ALL');
    setSearchQuery('');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const getCardQty = (productId: string, max: number) =>
    Math.min(Math.max(1, cardQty[productId] ?? 1), Math.max(1, max));

  const setCardQuantity = (productId: string, next: number, max: number) => {
    setCardQty((previous) => ({
      ...previous,
      [productId]: Math.min(Math.max(1, next), Math.max(1, max)),
    }));
  };

  const openDetail = (product: Product) => {
    setDetailProduct(product);
    setDetailQty(1);
  };

  const detailStock = detailProduct
    ? (availability[detailProduct.id]?.sellable_qty ?? 0)
    : 0;
  const detailInCart = detailProduct ? qtyInCart(detailProduct.id) : 0;
  const detailRemaining = Math.max(0, detailStock - detailInCart);
  const detailNearest = detailProduct
    ? (availability[detailProduct.id]?.nearest_expiry ?? null)
    : null;
  const detailIsFresh = detailProduct?.category === 'FRESH_KG';
  const detailDaysLeft =
    detailNearest !== null ? diffDays(today, detailNearest) : null;

  const addFromDetail = () => {
    if (!detailProduct || detailRemaining <= 0) return;
    const qty = Math.min(detailQty, detailRemaining);
    add(detailProduct.id, qty);
    setDetailProduct(null);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-4 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-col">
      {/* Hero split bento */}
      <section className="order-1 grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-stretch">
        <div className="relative isolate order-2 overflow-hidden rounded-[2rem] bg-forest px-5 py-7 text-white shadow-[0_28px_70px_-34px_rgba(27,67,50,0.65)] sm:px-9 sm:py-11 lg:order-1 lg:px-10 lg:py-12">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-leaf/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 right-16 h-56 w-56 rounded-full bg-lime-300/10 blur-2xl" />
          <div className="pointer-events-none absolute bottom-6 right-8 hidden select-none text-[9rem] opacity-[0.06] sm:block">
            🥑
          </div>

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-mint ring-1 ring-inset ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
              Alpukat segar &amp; frozen 500 g
            </span>
            <h1 className="mt-4 max-w-2xl text-3xl font-extrabold leading-[1.08] tracking-tight text-balance sm:text-5xl lg:text-[3.4rem]">
              Alpukat segar pilihan, dari kebun ke dapur Anda.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-mint/80 sm:mt-4 sm:text-base">
              Pesan alpukat segar per kilogram atau frozen 500 g yang praktis.
              Setiap batch dipantau tanggal kesegarannya, dan pesanan
              dikonfirmasi admin sebelum stok dipotong.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-7">
              <a
                href="#katalog"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-forest shadow-sm transition hover:bg-mint"
              >
                Belanja Sekarang
                <span aria-hidden="true">→</span>
              </a>
              <Link
                href="/status"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Cek Pesanan
              </Link>
            </div>

            <div className="mt-8 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-inset ring-white/10">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mint/55">
                  Stok segar
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
                  {loading ? '—' : `${totalFresh} kg`}
                </p>
              </div>
              <div className="rounded-2xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-inset ring-white/10">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mint/55">
                  Stok frozen
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
                  {loading ? '—' : `${totalFrozen} pack`}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-inset ring-white/10 sm:col-span-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mint/55">
                  Konfirmasi
                </p>
                <p className="mt-1 text-lg font-extrabold text-white">Admin</p>
              </div>
            </div>
          </div>
        </div>

        {/* Media showcase / carousel */}
        <div className="relative order-1 min-h-[260px] overflow-hidden rounded-[2rem] border border-mint-border/80 bg-mint shadow-sm sm:min-h-[340px] lg:order-2 lg:min-h-full">
          {activeBanner ? (
            <section
              aria-label="Banner promo toko"
              className="absolute inset-0 bg-forest"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={activeBanner.id}
                src={activeBanner.image_data}
                alt={`Banner promo ${bannerIndex + 1} dari ${banners.length}`}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest/55 via-transparent to-transparent" />
              <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-forest shadow-sm backdrop-blur">
                Promo toko
              </span>
              {banners.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-label="Banner sebelumnya"
                    onClick={() =>
                      setBannerIndex(
                        (current) =>
                          (current - 1 + banners.length) % banners.length,
                      )
                    }
                    className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-xl font-bold text-forest shadow-sm backdrop-blur transition hover:bg-white"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    aria-label="Banner berikutnya"
                    onClick={() =>
                      setBannerIndex((current) => (current + 1) % banners.length)
                    }
                    className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-xl font-bold text-forest shadow-sm backdrop-blur transition hover:bg-white"
                  >
                    ›
                  </button>
                  <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
                    {banners.map((banner, index) => (
                      <button
                        key={banner.id}
                        type="button"
                        aria-label={`Tampilkan banner ${index + 1}`}
                        aria-current={
                          index === bannerIndex % banners.length
                            ? 'true'
                            : undefined
                        }
                        onClick={() => setBannerIndex(index)}
                        className={cn(
                          'h-2 rounded-full transition-all',
                          index === bannerIndex % banners.length
                            ? 'w-7 bg-white'
                            : 'w-2 bg-white/60 hover:bg-white/85',
                        )}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </section>
          ) : (
            <div className="flex h-full min-h-[260px] flex-col justify-between bg-[radial-gradient(circle_at_20%_10%,#ffffff_0%,#ebf7ef_42%,#d8e6dc_100%)] p-5 sm:min-h-[340px] sm:p-6">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-brand ring-1 ring-inset ring-mint-border backdrop-blur">
                  Fresh harvest
                </span>
                <span className="rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-brand ring-1 ring-inset ring-mint-border backdrop-blur">
                  Frozen 500 g
                </span>
              </div>
              <div className="relative flex flex-1 items-center justify-center py-5">
                <div className="absolute h-48 w-48 rounded-full bg-brand/10" />
                <div className="absolute h-36 w-36 rotate-6 rounded-[2.5rem] border border-brand/15 bg-white/50" />
                <span className="relative select-none text-[7.5rem] leading-none drop-shadow-sm">
                  🥑
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/85 p-3.5 ring-1 ring-inset ring-mint-border/80 backdrop-blur">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
                    Segar
                  </p>
                  <p className="mt-1 text-xl font-extrabold tabular-nums text-forest">
                    {loading ? '—' : `${totalFresh} kg`}
                  </p>
                  <p className="text-[11px] text-muted">siap dipesan</p>
                </div>
                <div className="rounded-2xl bg-white/85 p-3.5 ring-1 ring-inset ring-mint-border/80 backdrop-blur">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
                    Frozen
                  </p>
                  <p className="mt-1 text-xl font-extrabold tabular-nums text-forest">
                    {loading ? '—' : `${totalFrozen} pack`}
                  </p>
                  <p className="text-[11px] text-muted">pack 500 g</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Strip metrik */}
      <section className="order-4 mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:order-2 lg:mt-4">
        {[
          {
            label: 'Varian aktif',
            value: loading ? '—' : String(products.length),
            hint: 'segar & frozen',
          },
          {
            label: 'Satuan segar',
            value: 'kg',
            hint: 'bilangan bulat',
          },
          {
            label: 'Satuan frozen',
            value: '500 g',
            hint: 'per pack',
          },
          {
            label: 'Kontrol stok',
            value: 'FEFO',
            hint: 'batch terdekat dulu',
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-2xl border border-mint-border/70 bg-white px-4 py-3.5 shadow-sm shadow-forest/[0.03]"
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
              {metric.label}
            </p>
            <p className="mt-1 text-xl font-extrabold tracking-tight text-forest tabular-nums">
              {metric.value}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{metric.hint}</p>
          </div>
        ))}
      </section>

      {/* Keunggulan */}
      <section className="order-5 mt-10 grid gap-6 lg:order-3 lg:mt-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-stretch">
        <div className="relative min-h-[320px] overflow-hidden rounded-[2rem] border border-mint-border/70 bg-gradient-to-br from-mint via-white to-[#e8f7ed] p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-brand/10 blur-xl" />
          <div className="relative flex h-full flex-col justify-between">
            <div>
              <p className="eyebrow text-leaf">Dari kebun ke meja</p>
              <h2 className="mt-2 max-w-sm text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">
                Kesegaran yang bisa dilacak, bukan sekadar janji.
              </h2>
            </div>

            <div className="relative my-6 flex items-center justify-center">
              <div className="absolute h-40 w-40 rounded-full bg-white/70 ring-1 ring-mint-border/80" />
              <span className="relative select-none text-[6.5rem] leading-none">
                🥑
              </span>
              <span className="absolute left-0 top-2 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-forest shadow-sm ring-1 ring-mint-border">
                Batch tracking
              </span>
              <span className="absolute bottom-2 right-0 rounded-full bg-forest px-3 py-1.5 text-[10px] font-bold text-white shadow-sm">
                FEFO
              </span>
              <span className="absolute right-2 top-8 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-forest shadow-sm ring-1 ring-mint-border">
                Frozen 500 g
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/80 p-3.5 ring-1 ring-inset ring-mint-border/70">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Batch terdekat
                </p>
                <p className="mt-1 text-sm font-semibold text-forest">
                  Ditampilkan di setiap kartu
                </p>
              </div>
              <div className="rounded-2xl bg-white/80 p-3.5 ring-1 ring-inset ring-mint-border/70">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Stok dipotong
                </p>
                <p className="mt-1 text-sm font-semibold text-forest">
                  Setelah admin konfirmasi
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[2rem] border border-mint-border/70 bg-white p-6 shadow-sm shadow-forest/[0.03] sm:p-8">
          <p className="eyebrow text-leaf">Kenapa Apokat-Apoket</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">
            Dibuat untuk alpukat yang tidak terbuang sia-sia.
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-mint-border/60 bg-mint/35 p-4"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg shadow-sm ring-1 ring-mint-border/70">
                  {feature.icon}
                </span>
                <h3 className="mt-3 text-sm font-bold text-forest">
                  {feature.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {feature.text}
                </p>
              </div>
            ))}
          </div>
          <a
            href="#katalog"
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-brand transition hover:text-forest"
          >
            Lihat katalog produk
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>

      {/* Cara pesan */}
      <section id="cara-pesan" className="order-6 mt-10 scroll-mt-36 lg:order-4 lg:mt-14 lg:scroll-mt-28">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow text-leaf">Cara pesan</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">
              Empat langkah, pesanan siap.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted">
            Tanpa langganan dan tanpa aplikasi tambahan. Semua diproses langsung
            oleh admin toko.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <div
              key={step.number}
              className="group relative overflow-hidden rounded-2xl border border-mint-border/70 bg-white p-5 shadow-sm shadow-forest/[0.03] transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-mint text-xl ring-1 ring-mint-border/70">
                  {step.icon}
                </span>
                <span className="text-2xl font-extrabold tracking-tight text-mint-border transition group-hover:text-brand/30">
                  {step.number}
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-forest">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {step.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Katalog */}
      <section id="katalog" className="order-2 mt-6 scroll-mt-36 lg:order-5 lg:mt-14 lg:scroll-mt-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-leaf">Katalog</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">
              Pilih alpukat favoritmu.
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              Stok tersedia dihitung dari batch aktif yang belum kedaluwarsa.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-full border border-mint-border/70 bg-white p-1.5">
            {CATEGORY_FILTERS.map((filter) => {
              const active = categoryFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => handleCategoryChange(filter.value)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-xs font-bold transition',
                    active
                      ? 'bg-brand text-white shadow-sm shadow-brand/20'
                      : 'text-muted hover:bg-mint hover:text-forest',
                  )}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {searchQuery ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-mint-border bg-mint/60 px-4 py-2.5 text-xs text-muted">
            <span>
              Hasil pencarian untuk{' '}
              <span className="font-semibold text-ink">
                &ldquo;{searchQuery}&rdquo;
              </span>
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-brand hover:underline"
            >
              Hapus pencarian
            </button>
          </div>
        ) : null}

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
        ) : filteredProducts.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title={
                searchQuery
                  ? 'Produk tidak ditemukan'
                  : 'Belum ada produk pada kategori ini'
              }
              description={
                searchQuery
                  ? `Tidak ada produk yang cocok dengan pencarian "${searchQuery}".`
                  : 'Coba pilih kategori lain atau lihat semua produk.'
              }
              action={
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm font-semibold text-brand hover:underline"
                >
                  Lihat semua produk
                </button>
              }
            />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {filteredProducts.map((product) => {
              const stock = availability[product.id]?.sellable_qty ?? 0;
              const nearest = availability[product.id]?.nearest_expiry ?? null;
              const inCart = qtyInCart(product.id);
              const isFresh = product.category === 'FRESH_KG';
              const daysLeft = nearest ? diffDays(today, nearest) : null;
              const nearExpiry =
                isFresh &&
                nearest !== null &&
                nearest >= today &&
                daysLeft !== null &&
                daysLeft <= 2;
              const remaining = Math.max(0, stock - inCart);
              const selectedQty = getCardQty(product.id, remaining);
              const description =
                product.description ||
                (isFresh
                  ? 'Alpukat segar pilihan untuk konsumsi harian. Dijual per kilogram.'
                  : 'Alpukat matang yang dibekukan per 500 gram agar lebih tahan lama.');
              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-mint-border bg-white shadow-sm shadow-forest/[0.03] transition duration-300 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lg hover:shadow-forest/10"
                >
                  <button
                    type="button"
                    onClick={() => openDetail(product)}
                    aria-label={`Lihat detail ${product.name}`}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-mint via-white to-[#ebf7ef] text-left sm:aspect-[16/10]"
                  >
                    {product.image_data ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_data}
                        alt={`Gambar ${product.name}`}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <span className="select-none text-6xl">
                          {isFresh ? '🥑' : '🧊'}
                        </span>
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <Badge tone={isFresh ? 'green' : 'blue'}>
                        {isFresh ? 'Segar · per kg' : 'Frozen · 500 g'}
                      </Badge>
                      {nearExpiry ? (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                          {daysLeft === 0
                            ? 'Hari ini'
                            : daysLeft === 1
                              ? 'Besok'
                              : `${daysLeft} hari lagi`}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <button
                      type="button"
                      onClick={() => openDetail(product)}
                      className="text-left"
                    >
                      <h3 className="text-base font-extrabold tracking-tight text-forest sm:text-lg">
                        {product.name}
                      </h3>
                    </button>
                    <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted sm:text-sm">
                      {description}
                    </p>

                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="text-xl font-extrabold tracking-tight text-forest tabular-nums sm:text-2xl">
                        {formatRupiah(product.price)}
                      </span>
                      <span className="text-xs font-medium text-muted">
                        / {isFresh ? 'kg' : 'pack 500 g'}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs">
                      <p
                        className={cn(
                          'flex items-center gap-1.5 font-semibold',
                          stock > 0 ? 'text-muted' : 'text-danger',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-block h-2 w-2 rounded-full',
                            stock > 0 ? 'bg-leaf' : 'bg-rose-400',
                          )}
                        />
                        {stock > 0
                          ? `Stok tersedia: ${formatQtyUnit(stock, product.unit_label)}`
                          : 'Stok habis'}
                      </p>
                      {stock > 0 && nearest ? (
                        <p className="flex flex-wrap items-center gap-1.5 text-muted">
                          <span aria-hidden="true">📅</span>
                          {isFresh
                            ? 'Batch terdekat segar hingga '
                            : 'Kedaluwarsa terdekat '}
                          <span className="font-medium text-ink">
                            {formatDateId(nearest)}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-auto pt-4">
                      {stock <= 0 ? (
                        <Button
                          variant="outline"
                          className="min-h-12 w-full rounded-xl"
                          disabled
                        >
                          Stok Habis
                        </Button>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <QtyControl
                              qty={selectedQty}
                              max={Math.max(1, remaining)}
                              onChange={(next) =>
                                setCardQuantity(product.id, next, remaining)
                              }
                              size="sm"
                            />
                            <Button
                              className="min-h-12 flex-1 rounded-xl"
                              disabled={remaining <= 0}
                              onClick={() => {
                                if (remaining <= 0) return;
                                add(product.id, Math.min(selectedQty, remaining));
                              }}
                            >
                              {remaining <= 0 ? 'Maks. di keranjang' : 'Tambah'}
                            </Button>
                          </div>
                          <div className="flex min-h-5 items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => openDetail(product)}
                              className="font-semibold text-brand transition hover:text-forest hover:underline"
                            >
                              Lihat detail
                            </button>
                            {inCart > 0 ? (
                              <span className="font-semibold text-muted">
                                Di keranjang:{' '}
                                {formatQtyUnit(inCart, product.unit_label)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Keranjang */}
      <section id="keranjang" className="order-3 mt-8 scroll-mt-36 lg:order-6 lg:mt-16 lg:scroll-mt-28">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mint-border/60 bg-mint/35 px-5 py-5 sm:px-6">
            <div>
              <p className="eyebrow text-leaf">Keranjang</p>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight text-forest sm:text-2xl">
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
                    className="text-sm font-semibold text-brand hover:underline"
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
                    className="flex flex-col gap-3 rounded-2xl border border-mint-border/60 bg-mint/25 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white text-2xl ring-1 ring-mint-border/70">
                        {row.product?.image_data ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={row.product.image_data}
                            alt={`Gambar ${row.product.name}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span>
                            {row.product?.category === 'FROZEN_500G'
                              ? '🧊'
                              : '🥑'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-forest">
                            {row.product?.name ?? 'Produk tidak tersedia'}
                          </p>
                          {row.product ? (
                            <Badge
                              tone={
                                row.product.category === 'FRESH_KG'
                                  ? 'green'
                                  : 'blue'
                              }
                            >
                              {row.product.category === 'FRESH_KG'
                                ? 'Segar'
                                : 'Frozen'}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {row.product
                            ? `${formatRupiah(row.product.price)} / ${unitDisplayLabel(row.product.unit_label)} · Stok tersedia ${row.maxQty}`
                            : 'Produk sudah tidak tersedia.'}
                        </p>
                        {!row.valid && row.product ? (
                          <p className="mt-1 text-xs font-semibold text-rose-600">
                            Jumlah di keranjang melebihi stok tersedia (
                            {row.available}).
                          </p>
                        ) : null}
                      </div>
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
                        <p className="text-sm font-bold tabular-nums text-forest">
                          {formatRupiah(row.subtotal)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {row.product
                            ? `${row.qty} × ${formatRupiah(row.product.price)}`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(row.product_id)}
                        className="rounded-full px-2.5 py-1 text-xs font-semibold text-muted transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}

                <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-forest p-5 text-white sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mint/60">
                      Total belanja
                    </p>
                    <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
                      {formatRupiah(cartTotal)}
                    </p>
                    <p className="mt-1.5 text-xs text-mint/70">
                      Stok belum dipotong sampai admin mengonfirmasi pesanan.
                    </p>
                  </div>
                  <div className="flex items-center">
                    {canCheckout ? (
                      <Link
                        href="/checkout"
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-forest shadow-sm transition hover:bg-mint"
                      >
                        Lanjut ke Checkout
                        <span aria-hidden="true">→</span>
                      </Link>
                    ) : (
                      <Button disabled className="rounded-full">
                        Lanjut ke Checkout →
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      </section>

      {/* Kepercayaan + CTA */}
      <section className="order-7 mt-12 overflow-hidden rounded-[2rem] bg-forest text-white shadow-lg shadow-forest/10 lg:mt-16">
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:p-10">
          <div>
            <p className="eyebrow text-mint/60">Belanja dengan tenang</p>
            <h2 className="mt-2 max-w-lg text-2xl font-extrabold leading-tight tracking-tight text-balance sm:text-3xl">
              Stok jelas, pembayaran fleksibel, pesanan dikonfirmasi admin.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-mint/75">
              Semua pesanan tercatat dengan kode unik. Anda bisa mengecek status
              kapan saja tanpa perlu menghubungi admin terlebih dahulu.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#katalog"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-forest transition hover:bg-mint"
              >
                Mulai belanja
                <span aria-hidden="true">→</span>
              </a>
              <Link
                href="/status"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Cek status pesanan
              </Link>
            </div>
          </div>

          <div className="grid gap-3">
            {[
              {
                icon: '🌿',
                title: 'Batch terpantau',
                text: 'Kedaluwarsa terdekat ditampilkan sebelum Anda membeli.',
              },
              {
                icon: '🔒',
                title: 'Bukti bayar aman',
                text: 'Transfer dan QRIS diverifikasi admin sebelum stok dipotong.',
              },
              {
                icon: '💬',
                title: 'Status transparan',
                text: 'Lacak pesanan dengan kode AVC tanpa perlu login.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lg ring-1 ring-inset ring-white/10">
                  {item.icon}
                </span>
                <div>
                  <p className="text-sm font-bold text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-mint/65">
                    {item.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

        <Modal
          open={detailProduct !== null}
          onClose={() => setDetailProduct(null)}
          title={detailProduct?.name ?? 'Detail Produk'}
          maxWidth="max-w-lg"
        >
          {detailProduct ? (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-mint via-white to-[#ebf7ef]">
                {detailProduct.image_data ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={detailProduct.image_data}
                    alt={`Gambar ${detailProduct.name}`}
                    className="aspect-[16/10] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center">
                    <span className="select-none text-7xl">
                      {detailIsFresh ? '🥑' : '🧊'}
                    </span>
                  </div>
                )}
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  <Badge tone={detailIsFresh ? 'green' : 'blue'}>
                    {detailIsFresh ? 'Segar · per kg' : 'Frozen · 500 g'}
                  </Badge>
                  {detailIsFresh &&
                  detailNearest !== null &&
                  detailDaysLeft !== null &&
                  detailDaysLeft >= 0 &&
                  detailDaysLeft <= 2 ? (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                      {detailDaysLeft === 0
                        ? 'Hari ini'
                        : detailDaysLeft === 1
                          ? 'Besok'
                          : `${detailDaysLeft} hari lagi`}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <p
                  className={cn(
                    'flex items-center gap-1.5 font-semibold',
                    detailStock > 0 ? 'text-muted' : 'text-danger',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-2 w-2 rounded-full',
                      detailStock > 0 ? 'bg-leaf' : 'bg-rose-400',
                    )}
                  />
                  {detailStock > 0
                    ? `Stok tersedia: ${formatQtyUnit(detailStock, detailProduct.unit_label)}`
                    : 'Stok habis'}
                </p>
                {detailStock > 0 && detailNearest ? (
                  <span className="text-muted">
                    ·{' '}
                    {detailIsFresh
                      ? 'Batch terdekat segar hingga '
                      : 'Kedaluwarsa terdekat '}
                    <span className="font-semibold text-ink">
                      {formatDateId(detailNearest)}
                    </span>
                  </span>
                ) : null}
              </div>

              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
                {detailProduct.description ||
                  (detailIsFresh
                    ? 'Alpukat segar pilihan untuk konsumsi harian. Dijual per kilogram.'
                    : 'Alpukat matang yang dibekukan per 500 gram agar lebih tahan lama.')}
              </p>

              {detailStock > 0 && detailNearest ? (
                <div className="grid gap-2 rounded-2xl border border-mint-border/70 bg-mint/40 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-bold uppercase tracking-wider text-leaf">
                      Kesegaran batch
                    </p>
                    <p className="mt-1 leading-relaxed text-ink">
                      Batch terdekat s.d.{' '}
                      <span className="font-semibold">
                        {formatDateId(detailNearest)}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="font-bold uppercase tracking-wider text-leaf">
                      Estimasi masa simpan
                    </p>
                    <p className="mt-1 font-semibold leading-relaxed text-ink">
                      {detailDaysLeft === null
                        ? '-'
                        : detailDaysLeft <= 0
                          ? 'Hari ini'
                          : detailDaysLeft === 1
                            ? '1 hari lagi'
                            : `${detailDaysLeft} hari lagi`}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold tracking-tight text-forest tabular-nums">
                  {formatRupiah(detailProduct.price)}
                </span>
                <span className="text-xs font-medium text-muted">
                  / {detailIsFresh ? 'kg' : 'pack 500 g'}
                </span>
              </div>

              {detailRemaining > 0 ? (
                <div className="space-y-3 border-t border-mint-border/70 pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-ink">
                      Jumlah
                    </span>
                    <QtyControl
                      qty={Math.min(Math.max(1, detailQty), detailRemaining)}
                      max={detailRemaining}
                      onChange={setDetailQty}
                    />
                  </div>
                  {detailInCart > 0 ? (
                    <p className="text-xs text-muted">
                      Di keranjang:{' '}
                      {formatQtyUnit(detailInCart, detailProduct.unit_label)} ·
                      Sisa yang bisa ditambah{' '}
                      {formatQtyUnit(detailRemaining, detailProduct.unit_label)}
                    </p>
                  ) : null}
                  <Button
                    className="min-h-12 w-full rounded-xl"
                    onClick={addFromDetail}
                  >
                    Tambah ke Keranjang
                  </Button>
                </div>
              ) : (
                <div className="space-y-3 border-t border-mint-border/70 pt-4">
                  {detailInCart > 0 ? (
                    <p className="text-xs text-muted">
                      Di keranjang:{' '}
                      {formatQtyUnit(detailInCart, detailProduct.unit_label)}
                    </p>
                  ) : null}
                  <Button
                    variant="outline"
                    className="min-h-12 w-full rounded-xl"
                    disabled
                  >
                    {detailStock <= 0
                      ? 'Stok Habis'
                      : 'Jumlah di keranjang sudah maksimal'}
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </Modal>
      </div>
    </div>
  );
}
