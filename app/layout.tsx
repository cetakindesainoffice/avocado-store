import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plus-jakarta',
});

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Apokat-Apoket — Toko Alpukat Segar & Frozen',
  description:
    'Aplikasi toko alpukat: katalog & checkout, manajemen stok anti-busuk, konversi frozen 500 g, dan laporan penjualan.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${inter.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
