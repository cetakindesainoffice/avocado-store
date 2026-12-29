import Link from 'next/link';

export function CustomerFooter() {
  return (
    <footer className="customer-bottom-safe mt-20 border-t border-mint-border/70 bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.35fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand text-xl shadow-sm shadow-brand/20">
              🥑
            </span>
            <div>
              <p className="text-base font-extrabold tracking-tight text-forest">
                Apokat-Apoket
              </p>
              <p className="text-[11px] font-medium text-leaf">
                Toko Alpukat Segar &amp; Frozen
              </p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            Alpukat segar per kilogram dan frozen 500 g yang praktis. Setiap
            batch dipantau agar stok tetap terkendali dan pesanan sampai dalam
            kondisi terbaik.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="rounded-full bg-mint px-3 py-1 text-[11px] font-semibold text-brand ring-1 ring-inset ring-mint-border">
              Batch terpantau
            </span>
            <span className="rounded-full bg-mint px-3 py-1 text-[11px] font-semibold text-brand ring-1 ring-inset ring-mint-border">
              Konfirmasi admin
            </span>
          </div>
        </div>

        <div>
          <p className="eyebrow text-leaf">Navigasi</p>
          <ul className="mt-4 space-y-2.5 text-sm font-medium text-muted">
            <li>
              <Link href="/" className="transition hover:text-brand">
                Beranda
              </Link>
            </li>
            <li>
              <Link href="/#katalog" className="transition hover:text-brand">
                Katalog produk
              </Link>
            </li>
            <li>
              <Link href="/#cara-pesan" className="transition hover:text-brand">
                Cara pesan
              </Link>
            </li>
            <li>
              <Link href="/status" className="transition hover:text-brand">
                Cek status pesanan
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="eyebrow text-leaf">Pembayaran &amp; pemenuhan</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted">
            <li>Transfer bank</li>
            <li>QRIS</li>
            <li>Bayar di toko</li>
            <li>Ambil di toko atau diantar</li>
          </ul>
          <Link
            href="/#katalog"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest"
          >
            Belanja sekarang
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

      <div className="border-t border-mint-border/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© 2026 Apokat-Apoket. Stok terkendali, alpukat lebih awet.</p>
          <p>Harga dalam Rupiah · jumlah selalu bilangan bulat</p>
        </div>
      </div>
    </footer>
  );
}
