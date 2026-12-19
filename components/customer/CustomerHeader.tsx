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
      width="17"
      height="17"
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
    <header className="sticky top-0 z-40">
      {/* Top utility bar */}
      <div className="bg-forest text-mint">
        <div className="mx-auto flex min-h-8 max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-1.5 text-[11px] font-medium sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-mint/85">
              <PinIcon />
              <span className="max-w-[38ch] truncate">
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
          <div className="hidden items-center gap-4 sm:flex">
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

      {/* Navbar utama */}
      <div className="border-b border-mint-border/70 bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[76px] lg:px-8">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand text-xl shadow-sm shadow-brand/25 ring-1 ring-inset ring-white/15 transition group-hover:bg-forest">
              🥑
            </span>
            <span className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-forest">
                Avocadoid
              </span>
              <span className="block text-[11px] font-medium text-leaf">
                Toko Alpukat Segar &amp; Frozen
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:bg-mint hover:text-forest"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/status"
              aria-label="Cek status pesanan"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-mint-border bg-white text-brand transition hover:bg-mint md:hidden"
            >
              <svg
                width="17"
                height="17"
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
            </Link>
            <Link
              href="/#keranjang"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-forest sm:px-4"
            >
              <CartIcon />
              <span>Keranjang</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-[11px] font-bold text-white">
                {loaded ? totalCount : 0}
              </span>
            </Link>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-4 pb-2.5 md:hidden">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-muted ring-1 ring-inset ring-mint-border/70 transition hover:bg-mint hover:text-forest"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
