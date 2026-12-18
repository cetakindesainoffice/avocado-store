'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Spinner, cn } from '@/components/ui';
import { getRepository } from '@/lib/data';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

function icon(paths: ReactNode) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths}
    </svg>
  );
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/admin',
    label: 'Dashboard',
    icon: icon(
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>,
    ),
  },
  {
    href: '/admin/pesanan',
    label: 'Pesanan',
    icon: icon(
      <>
        <path d="M9 5h11M9 12h11M9 19h11" />
        <path d="M4 5h.01M4 12h.01M4 19h.01" />
      </>,
    ),
  },
  {
    href: '/admin/stok',
    label: 'Stok & Konversi',
    icon: icon(
      <>
        <path d="M21 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" />
        <path d="M3 10h11a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2H3" />
      </>,
    ),
  },
  {
    href: '/admin/produk',
    label: 'Produk',
    icon: icon(
      <>
        <path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
        <circle cx="7" cy="7" r="1.2" />
      </>,
    ),
  },
  {
    href: '/admin/laporan',
    label: 'Laporan',
    icon: icon(
      <>
        <path d="M3 3v18h18" />
        <path d="M8 17v-5M13 17V8M18 17v-8" />
      </>,
    ),
  },
  {
    href: '/admin/pengaturan',
    label: 'Pengaturan',
    icon: icon(
      <>
        <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h7M15 18h5" />
        <circle cx="16" cy="6" r="2" />
        <circle cx="8" cy="12" r="2" />
        <circle cx="13" cy="18" r="2" />
      </>,
    ),
  },
];

export function AdminShell({
  username,
  children,
}: {
  username: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await getRepository().auth.logout();
      router.replace('/admin/login');
    } catch {
      setLoggingOut(false);
    }
  };

  const navLinks = (mobile = false) =>
    NAV_ITEMS.map((item) => {
      const active = isActive(item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            mobile
              ? 'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition'
              : 'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition',
            active
              ? 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/20'
              : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800',
          )}
        >
          {item.icon}
          {item.label}
        </Link>
      );
    });

  return (
    <div className="min-h-screen bg-[#f5f7f1] lg:flex">
      {/* Sidebar desktop */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="px-5 pb-5 pt-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-xl shadow-sm shadow-emerald-700/30">
              🥑
            </span>
            <span className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-emerald-950">
                Avocadoid
              </span>
              <span className="block text-[11px] font-medium text-slate-400">
                Panel Admin
              </span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Menu Utama
          </p>
          {navLinks()}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold uppercase text-white">
              {username.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">
                {username}
              </p>
              <p className="text-[11px] text-slate-400">Administrator</p>
            </div>
          </div>
          <Link
            href="/"
            target="_blank"
            className="mb-2 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            Lihat Toko ↗
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-inset ring-rose-200 transition hover:bg-rose-50 disabled:opacity-60"
          >
            {loggingOut ? <Spinner className="h-4 w-4" /> : null}
            {loggingOut ? 'Keluar...' : 'Logout'}
          </button>
        </div>
      </aside>

      {/* Konten */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header mobile */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-lg">
              🥑
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-extrabold text-emerald-950">
                Avocadoid
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                Panel Admin · {username}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-inset ring-rose-200 transition hover:bg-rose-50 disabled:opacity-60"
          >
            Logout
          </button>
        </header>

        <nav className="no-print flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden">
          {navLinks(true)}
        </nav>

        <main className="print-reset flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-6xl print:max-w-none">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
