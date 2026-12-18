'use client';

import Link from 'next/link';
import { useCart } from './CartProvider';

export function CustomerHeader() {
  const { totalCount, loaded } = useCart();

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-900/10 bg-[#f5f7f1]/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-xl shadow-sm shadow-emerald-700/30">
            🥑
          </span>
          <span className="leading-tight">
            <span className="block text-base font-extrabold tracking-tight text-emerald-950">
              Avocadoid
            </span>
            <span className="block text-[11px] font-medium text-emerald-800/70">
              Toko Alpukat Segar &amp; Frozen
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm font-semibold text-slate-600 sm:gap-2">
          <Link
            href="/#katalog"
            className="hidden rounded-lg px-3 py-2 transition hover:bg-emerald-50 hover:text-emerald-800 sm:inline-flex"
          >
            Katalog
          </Link>
          <Link
            href="/#keranjang"
            className="relative inline-flex items-center gap-1.5 rounded-lg px-3 py-2 transition hover:bg-emerald-50 hover:text-emerald-800"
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
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
            </svg>
            <span className="hidden sm:inline">Keranjang</span>
            {loaded && totalCount > 0 ? (
              <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1.5 text-[11px] font-bold text-white">
                {totalCount}
              </span>
            ) : null}
          </Link>
          <Link
            href="/status"
            className="rounded-lg px-3 py-2 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Cek Status
          </Link>
        </nav>
      </div>
    </header>
  );
}
