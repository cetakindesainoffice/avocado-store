import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Apokat-Apoket — Toko Alpukat Segar & Frozen',
  description:
    'Aplikasi toko alpukat: katalog & checkout, manajemen stok anti-busuk, konversi frozen 500 g, dan laporan penjualan.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
