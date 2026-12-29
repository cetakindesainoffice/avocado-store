'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from './CartProvider';
import { cn } from '@/components/ui';

function CatalogIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      width="20"
      height="20"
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

function StatusIcon() {
  return (
    <svg
      width="20"
      height="20"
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

const ITEMS = [
  { href: '/', label: 'Katalog', match: '/' as const },
  { href: '/checkout', label: 'Checkout', match: '/checkout' as const },
  { href: '/status', label: 'Status', match: '/status' as const },
];

export function BottomNav() {
  const pathname = usePathname();
  const { totalCount, loaded } = useCart();

  return (
    <nav
      aria-label="Navigasi pelanggan"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-mint-border bg-white/95 shadow-[0_-8px_30px_-18px_rgba(27,67,50,0.35)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 px-2">
        {ITEMS.map((item) => {
          const active = pathname === item.match;
          const Icon =
            item.match === '/'
              ? CatalogIcon
              : item.match === '/checkout'
                ? CartIcon
                : StatusIcon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-semibold transition',
                active
                  ? 'text-brand'
                  : 'text-muted hover:bg-mint/60 hover:text-forest',
              )}
            >
              <span
                className={cn(
                  'inline-flex h-8 w-12 items-center justify-center rounded-full transition',
                  active ? 'bg-mint text-brand' : 'text-muted',
                )}
              >
                <Icon />
              </span>
              <span className="flex items-center gap-1">
                {item.label}
                {item.match === '/checkout' && loaded && totalCount > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold tabular-nums text-white">
                    {totalCount}
                  </span>
                ) : null}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
