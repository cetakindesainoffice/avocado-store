import Link from 'next/link';

export function CustomerFooter() {
  return (
    <footer className="mt-16 border-t border-emerald-900/10 bg-white/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-base">
            🥑
          </span>
          <div>
            <p className="font-semibold text-slate-800">Avocadoid</p>
            <p className="text-xs">
              Stok terkendali, alpukat lebih awet, laporan rapi.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <Link href="/" className="hover:text-emerald-700">
            Katalog
          </Link>
          <Link href="/status" className="hover:text-emerald-700">
            Cek Status Pesanan
          </Link>
        </div>
      </div>
    </footer>
  );
}
