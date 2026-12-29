'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getRepository } from '@/lib/data';
import type { StoreSettings } from '@/lib/domain/types';
import { useCart } from './CartProvider';

const NAV_LINKS = [
  { href: '/', label: 'Beranda' },
  { href: '/#katalog', label: 'Katalog' },
  { href: '/#cara-pesan', label: 'Cara Pesan' },
  { href: '/status', label: 'Cek Status' },
];

function PinIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function CustomerHeader() {
  const { totalCount, loaded } = useCart();
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  useEffect(() => {
    let active = true;
    getRepository()
      .storefront.get()
      .then(({ settings: storeSettings }) => {
        if (active) setSettings(storeSettings);
      })
      .catch(() => {
        // Header tetap tampil walau toko belum diinisialisasi.
      });
    return () => {
      active = false;
    };
  }, []);

  const address = settings?.address?.trim();
  const phone = settings?.phone?.trim();

  return (
    <header className="sticky top-0 z-40 border-b border-mint-border/80 bg-white/95 backdrop-blur-xl">
      {/* Top utility bar (desktop) */}
      <div className="hidden bg-forest text-mint md:block">
        <div className="mx-auto flex min-h-8 max-w-7xl items-center justify-between gap-5 px-6 py-1.5 text-[11px] font-medium lg:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-mint/85">
              <PinIcon />
              <span className="max-w-[46ch] truncate">
                {address || 'Alpukat segar & frozen 500 g langsung dari toko'}
              </span>
            </span>
            {phone ? (
              <a
                href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                className="inline-flex items-center gap-1.5 text-mint/85 transition hover:text-white"
              >
                <PhoneIcon />
                {phone}
              </a>
            ) : null}
          </div>
          <div className="flex items-center gap-4">
            <span className="text-mint/65">
              Pesanan online · dikonfirmasi admin
            </span>
            <Link
              href="/status"
              className="font-semibold text-white transition hover:text-mint"
            >
              Lacak pesanan →
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-16 items-center justify-between gap-3 py-2.5 lg:min-h-[72px]">
          <Link href="/" className="group flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand text-xl shadow-sm shadow-brand/25 ring-1 ring-inset ring-white/15 transition group-hover:bg-forest">
              🥑
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-forest sm:text-lg">
                Apokat-Apoket
              </span>
              <span className="mt-0.5 flex max-w-[46vw] items-center gap-1 truncate text-[11px] font-medium text-leaf sm:max-w-[34ch]">
                <PinIcon />
                <span className="truncate">
                  {address || 'Toko alpukat segar & frozen'}
                </span>
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap rounded-full px-2 py-1.5 text-[11px] font-semibold text-muted transition hover:bg-mint hover:text-forest lg:px-3.5 lg:py-2 lg:text-sm"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <form
              action="/"
              method="get"
              role="search"
              className="hidden w-32 md:block lg:w-48 xl:w-56"
            >
              <label htmlFor="header-search-desktop" className="sr-only">
                Cari produk
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted">
                  <SearchIcon />
                </span>
                <input
                  id="header-search-desktop"
                  name="q"
                  type="search"
                  placeholder="Cari alpukat..."
                  className="h-10 w-full rounded-full border border-mint-border bg-canvas pl-9 pr-3.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
                />
              </div>
            </form>

            <Link
              href="/#keranjang"
              aria-label="Keranjang belanja"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-3 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-forest"
            >
              <CartIcon />
              <span className="hidden lg:inline">Keranjang</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-[11px] font-bold tabular-nums text-white">
                {loaded ? totalCount : 0}
              </span>
            </Link>
          </div>
        </div>

        {/* Pencarian ringkas mobile */}
        <form action="/" method="get" role="search" className="pb-3 md:hidden">
          <label htmlFor="header-search-mobile" className="sr-only">
            Cari produk
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted">
              <SearchIcon />
            </span>
            <input
              id="header-search-mobile"
              name="q"
              type="search"
              placeholder="Cari alpukat segar atau frozen..."
              className="h-11 w-full rounded-2xl border border-mint-border bg-canvas pl-10 pr-4 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
            />
          </div>
        </form>
      </div>
    </header>
  );
}
