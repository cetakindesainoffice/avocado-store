# Apokat-Apoket 🥑

Aplikasi web toko alpukat untuk mengelola **katalog & checkout pelanggan**, **stok *perishable* anti-busuk**, **konversi alpukat segar menjadi frozen 500 g**, **antrean konfirmasi pembayaran**, serta **laporan penjualan, susut, konversi, dan stok** dengan ekspor Excel/PDF dan tampilan siap cetak.

Implementasi **Tahap 1 (MVP — mode `local`)**, **Tahap 2 (mode `supabase` + deploy Cloudflare Pages)**, dan **v3.0 (rebranding Apokat-Apoket + Mobile UI Adaptation)** sesuai `PRD_Avocadoid.md` v3.0 dan `design.md`. Mode `local` menyimpan seluruh data di `localStorage` browser tanpa internet; mode `supabase` menyimpan data di PostgreSQL Supabase, memakai Supabase Auth untuk admin, dan siap di-deploy sebagai situs statis Cloudflare Pages.

> **Catatan rebranding:** seluruh tampilan, metadata, default nama toko/pemilik rekening, dan dokumentasi memakai nama **Apokat-Apoket**. Identifier teknis lama tetap dipertahankan agar data dan integrasi tidak rusak: prefix kode pesanan `AVC-`, kunci `localStorage` `avocadoid:v1:*`, tabel/RPC Supabase `avocadoid_*`, nama paket `avocadoid`, proyek Cloudflare `avocado-store`, dan default password admin lokal `avocadoid123`. Data lokal lama dengan nama toko default `Avocadoid` dimigrasikan otomatis ke `Apokat-Apoket` saat dibaca.

---

## 1. Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| Framework | Next.js 16.5.3 (App Router) + React 19.3.1 |
| Bahasa | TypeScript 7.0.2 |
| Styling | Tailwind CSS v4.3.5 |
| Ekspor Excel | `xlsx` (SheetJS) |
| Ekspor PDF | `jspdf` + `jspdf-autotable` |
| Unit test | `vitest` |
| Data (Tahap 1) | `localStorage` (mode `local`) melalui *repository pattern* |
| Data (Tahap 2) | Supabase PostgreSQL + Auth via `@supabase/supabase-js` (mode `supabase`) |
| Hosting | Cloudflare Pages (static export Next.js) + Wrangler |

---

## 2. Prasyarat & Menjalankan Aplikasi

- **Node.js** 20.9 atau lebih baru (proyek diuji pada Node 26) dan **npm**.
- Mode `local` tidak memerlukan akun/koneksi database.
- Mode `supabase` memerlukan proyek Supabase (lihat [`supabase/README.md`](supabase/README.md)); deploy memerlukan akun Cloudflare dan Wrangler yang sudah login.

```bash
# 1. Pasang dependensi
npm install

# 2. (Opsional) salin konfigurasi env & sesuaikan kredensial admin
#    Windows PowerShell: Copy-Item .env.example .env.local
cp .env.example .env.local

# 3. Jalankan mode pengembangan (default: local)
npm run dev
# buka http://localhost:3000

# Atau jalankan versi produksi hasil build
npm run build
npm run start
```

> Aplikasi memerlukan browser dengan JavaScript aktif (data & ekspor berjalan di sisi klien). Untuk mode `supabase`, ikuti langkah skema, akun admin, dan `.env.local` di [`supabase/README.md`](supabase/README.md).

### Kredensial Admin Default (Mode Local)

| Field | Nilai default | Sumber |
| :--- | :--- | :--- |
| Username | `admin` | `NEXT_PUBLIC_ADMIN_USERNAME` |
| Password | `avocadoid123` | `NEXT_PUBLIC_ADMIN_PASSWORD` |

Login admin: buka **`/admin/login`** (atau `/admin` yang akan otomatis diarahkan ke form login). Form login tidak menampilkan teks akun demo. Halaman pelanggan tidak menampilkan tombol/tautan Admin. Setelah login, sesi disimpan dan tombol **Logout** tersedia di sidebar/header admin.

Pada **mode `supabase`**, form login meminta **email dan password akun Supabase Auth** yang terdaftar di tabel `avocadoid_admins`. Tidak ada password admin di kode frontend.

> ⚠️ **Catatan keamanan:** kredensial statis lewat env `NEXT_PUBLIC_*` hanya untuk demo/presentasi lokal dan **bukan keamanan produksi**. Gunakan mode `supabase` untuk produksi.

### Variabel Environment

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_DATA_MODE` | `local` | `local` (localStorage) atau `supabase` (online). |
| `NEXT_PUBLIC_ADMIN_USERNAME` | `admin` | Username admin mode lokal. |
| `NEXT_PUBLIC_ADMIN_PASSWORD` | `avocadoid123` | Password admin mode lokal. |
| `NEXT_PUBLIC_SUPABASE_URL` | — | Wajib mode `supabase`: Project URL Supabase. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | — | Mode `supabase` (proyek lama): anon/public key Supabase. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | — | Mode `supabase` (proyek baru): publishable key (`sb_publishable_...`); pengganti nama `ANON_KEY`. Cukup isi salah satu. |

Variabel `NEXT_PUBLIC_*` disisipkan saat build/start, jadi **jalankan ulang `npm run dev` / `npm run build`** setelah mengubahnya. Jangan pernah menaruh `service_role` key di env `NEXT_PUBLIC_*`.

### Skrip npm

| Skrip | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan Next.js. |
| `npm run build` | Build produksi Next.js (server/standar). |
| `npm run build:cloudflare` | Build static export ke folder `out/` untuk Cloudflare Pages. |
| `npm run deploy:cloudflare` | Build static export lalu deploy ke Cloudflare Pages (`avocado-store`). |
| `npm run start` | Menjalankan hasil build produksi Next.js. |
| `npm run typecheck` | Pemeriksaan tipe (`tsc --noEmit`). |
| `npm run test` | Menjalankan seluruh unit test Vitest sekali jalan. |
| `npm run test:watch` | Menjalankan Vitest dalam mode watch. |

---

## 3. Daftar Rute

| Rute | Akses | Keterangan |
| :--- | :--- | :--- |
| `/` | Publik | Banner promo (bila diunggah) atau hero hijau, pencarian produk (`?q=`), filter pill (`?category=FRESH_KG` / `FROZEN_500G`), katalog produk aktif bergambar + deskripsi dengan stepper & modal detail, serta keranjang (`#katalog`, `#keranjang`). Tanpa tombol Admin. |
| `/checkout` | Publik | Stepper interaktif `Data → Pembayaran → Konfirmasi` (aktif mengikuti fokus/scroll dan dapat diklik), ringkasan item, form pemesanan, metode pemenuhan, metode pembayaran, unggah bukti. |
| `/status` | Publik | Cek status pesanan dengan timeline status (mendukung `/status?code=AVC-...`). |
| `/admin/login` | Publik (redirect ke `/admin` bila sudah login) | Form login admin (tanpa teks akun demo). |
| `/admin` | Admin | Dashboard ringkasan + peringatan masa simpan + antrean *pending*. |
| `/admin/pesanan` | Admin | Antrean pesanan, detail dalam modal responsif (dapat discroll sampai atas), pratinjau bukti, **Cetak Struk** pelanggan (pratinjau + cetak/simpan PDF), Konfirmasi / Batalkan. |
| `/admin/stok` | Admin | Daftar batch (FEFO), stok masuk, konversi frozen, catat susut. |
| `/admin/produk` | Admin | CRUD produk (gambar & deskripsi) + kolom Stok Tersedia. |
| `/admin/laporan` | Admin | Laporan Harian/Bulanan/Tahunan/Rentang Tanggal, Print, Export Excel & PDF. |
| `/admin/pengaturan` | Admin | Pengaturan toko/pembayaran/QRIS, kelola banyak banner promo, Reset Data Demo. |

Seluruh rute di bawah `/admin` selain `/admin/login` dilindungi *auth guard*: selama sesi belum terverifikasi, yang tampil hanya indikator loading ("Memeriksa akses admin..."), bukan konten terproteksi.

### Navigasi Mobile Pelanggan

- **Tipografi:** `Plus Jakarta Sans` (utama) dan `Inter` (fallback) di-*self-host* lewat `next/font`; tidak ada permintaan runtime ke Google Fonts.
- **Header ringkas mobile:** lokasi/nama toko, pencarian produk (query `?q=` ke katalog), dan ikon keranjang dengan badge jumlah item; tanpa ikon/menu Admin. Pada `md+` navigasi dan pencarian tampil di header.
- **Bottom navigation publik (3 menu):** `Katalog` (`/`), `Checkout` (`/checkout`), `Status` (`/status`), dengan *safe area* bawah dan tanpa tautan Admin.
- **Detail produk:** modal/*sheet* berisi gambar, badge kategori, kesegaran batch, estimasi masa simpan, deskripsi, stepper jumlah integer, dan tombol `Tambah ke Keranjang`.
- **Status pesanan:** timeline `Pesanan dibuat` → `Menunggu Konfirmasi` → `Dikonfirmasi` / `Dibatalkan` sesuai status pesanan.

---

## 4. Aturan Bisnis Utama

### 4.1 Satuan & Bilangan Bulat
- **Alpukat Segar (`FRESH_KG`)** dihitung dalam **kg** bilangan bulat; **Alpukat Frozen (`FROZEN_500G`)** dihitung per **pack 500 g** bilangan bulat. Semua input kuantitas menolak desimal, nol, dan negatif.
- Semua nominal uang adalah **Rupiah bulat** (integer). Tampilan uang memakai format `id-ID` (`Rp 30.000`), tanggal/waktu memakai zona **Asia/Jakarta (WIB)**.
- `unit_label` diturunkan otomatis dari kategori: `FRESH_KG → kg`, `FROZEN_500G → 500g`.

### 4.2 Status Batch & Stok Tersedia
- Status batch: `ACTIVE`, `CONVERTED`, `DEPLETED`, `EXPIRED` (label UI: Aktif, Dikonversi, Habis, Kedaluwarsa).
- **Stok tersedia untuk dijual** = Σ `remaining_qty` batch `ACTIVE` dengan `expiry_date >= hari ini (WIB)`.
- Batch `ACTIVE` yang `expiry_date`-nya sudah lewat otomatis dinormalisasi menjadi `EXPIRED` saat data dibaca/dimutasi. Batch `EXPIRED` **tidak dapat dijual maupun dikonversi**, hanya dapat dicatat sebagai barang busuk (susut).
- Batch `CONVERTED`/`DEPLETED` selalu bersisa 0.

### 4.3 Produk
- Nama wajib & unik tanpa membedakan huruf besar/kecil; harga harus integer > 0.
- Produk dapat memiliki **deskripsi** (opsional, maks. 500 karakter) dan **gambar** (opsional; JPG/PNG/WebP maks. 2 MB, dikompresi otomatis menjadi JPEG/data URL). Gambar dan deskripsi tampil di kartu katalog pelanggan; bila gambar kosong katalog memakai ikon kategori.
- **Kategori tidak dapat diubah** setelah produk dibuat.
- Produk dapat dinonaktifkan (`is_active = false`): tidak tampil di katalog, tidak dapat dipilih untuk stok masuk/konversi, riwayat tetap utuh.
- **Hapus permanen** hanya diizinkan jika produk belum pernah direferensikan oleh batch stok, item pesanan, konversi, atau catatan susut. Jika sudah direferensikan, gunakan penonaktifan.
- **Data lokal lama** yang belum memiliki `description`, `image_data`, atau `banners` dinormalisasi otomatis dengan nilai aman (`''`/array kosong) saat dibaca.

### 4.4 Checkout & Siklus Pesanan
- Checkout membuat pesanan **`PENDING`** dan **tidak mengurangi/menghasilkan reservasi stok**.
- Item pesanan menyimpan *snapshot* nama produk, satuan, harga satuan, dan subtotal; perubahan produk di kemudian hari tidak mengubah pesanan lama.
- Metode pembayaran: **Transfer Bank (`TRANSFER`)**, **QRIS (`QRIS`)**, dan **Bayar di Toko (`CASH_AT_STORE`)**.
  - `TRANSFER`/`QRIS`: **wajib unggah bukti** (JPG/PNG/WebP, maks. 2 MB sebelum kompresi). Gambar dikompresi di browser menjadi JPEG (sisi terpanjang maks. 1280 px, kualitas 0,8, target ≤ 500 KB) dan disimpan sebagai data URL.
  - `CASH_AT_STORE`: tanpa bukti (`null`).
- Kode pesanan berformat `AVC-YYMMDD-XXXX` (tanggal WIB + 4 karakter alfanumerik acak, unik); pencarian kode tidak peka huruf besar/kecil.
- **Konfirmasi / Terima** (hanya `PENDING`): validasi ketersediaan **seluruh item** terlebih dahulu; jika satu item saja kurang, seluruh konfirmasi dibatalkan tanpa perubahan data. Jika cukup, stok dipotong dengan **FEFO** per produk (alokasi dicatat di `order_item_allocations`), batch yang sisanya 0 menjadi `DEPLETED`, `confirmed_at` diisi, `total_cost` = HPP aktual, dan `unit_cost_snapshot` item = modal rata-rata tertimbang aktual.
- **Tolak / Batalkan** (hanya `PENDING`): status menjadi `CANCELLED` tanpa menyentuh stok.
- Pesanan `CONFIRMED` dan `CANCELLED` bersifat **final**.

### 4.5 FEFO
- Urutan prioritas: `expiry_date` paling awal → `received_date` lebih lama → `batch_code` leksikografis.
- Satu item dapat dialokasikan lintas beberapa batch bila perlu.

### 4.6 Konversi ke Frozen
- Sumber: **satu batch** produk segar aktif, berstatus `ACTIVE`, belum kedaluwarsa, dan bersisa > 0.
- `source_qty_kg` integer 1 s.d. sisa batch.
- `output_qty_500g` integer ≥ 1, **default 2 × `source_qty_kg`** dan dapat diubah admin sebelum simpan (form menampilkan pratinjau modal per pack).
- `new_expiry_date` **default hari ini + 90 hari**, dapat diubah, wajib **> hari ini** dan **> `expiry_date` batch sumber**.
- Target: produk aktif berkategori `FROZEN_500G`.
- Efek: sisa batch sumber dikurangi; status menjadi `CONVERTED` bila sisa 0; dibuat batch frozen baru (`initial_qty = remaining_qty = output_qty_500g`, `received_date` = hari konversi, status `ACTIVE`, kode batch otomatis unik); modal per pack = `round(source_qty_kg × unit_cost batch sumber / output_qty_500g)`; satu baris `frozen_conversions` mencatat batch sumber dan `output_batch_id`.

### 4.7 Catat Barang Busuk (Susut)
- Dipilih batch dengan sisa > 0; `qty` integer 1 s.d. sisa batch; alasan wajib; tanggal kejadian ≤ hari ini (default hari ini).
- **Nilai Susut** (`estimated_loss`) = `qty × unit_cost batch` saat pencatatan.
- Efek status: batch kedaluwarsa tetap/berstatus `EXPIRED`; batch non-kedaluwarsa menjadi `DEPLETED` bila sisa 0, selain itu tetap `ACTIVE`.
- **Nilai Susut selalu ditampilkan terpisah** dari omzet, HPP, dan laba kotor — tidak digabung maupun dikurangkan.

### 4.8 Laporan (Harian / Bulanan / Tahunan / Rentang Tanggal)
- Periode dihitung dengan batas **WIB (UTC+7)**: harian 00:00:00–23:59:59.999 pada tanggal terpilih; bulanan tanggal 1 s.d. akhir bulan; tahunan 1 Jan–31 Des; **rentang tanggal** mulai 00:00:00 WIB pada tanggal mulai s.d. 23:59:59.999 WIB pada tanggal akhir (tanggal akhir tidak boleh lebih awal dari tanggal mulai). Nilai periode rentang disimpan sebagai `YYYY-MM-DD..YYYY-MM-DD`.
- Dasar pengakuan:
  - Penjualan (omzet, jumlah transaksi, unit terjual, HPP, laba kotor) → pesanan `CONFIRMED` berdasarkan **`confirmed_at`**.
  - Susut → `waste_logs` berdasarkan **`logged_at`**.
  - Konversi → `frozen_conversions` berdasarkan **`converted_at`**.
  - Pesanan `PENDING`/`CANCELLED` tidak dihitung sebagai penjualan.
- Metrik: Omzet, jumlah transaksi, unit terjual segar (kg) & frozen (pack), jumlah konversi (kg masuk & pack hasil), HPP (`total_cost`), Estimasi Laba Kotor = omzet − HPP (informasional), dan **Nilai Susut** terpisah.
- Rincian: transaksi (termasuk alokasi batch FEFO), susut, konversi, dan stok saat laporan dibuat (batch dengan sisa > 0).
- **Print** memakai `@media print` (menyembunyikan navigasi/tombol/filter). **Export Excel** berisi sheet `Ringkasan`, `Penjualan`, `Susut`, `Konversi`, `Stok` dengan lebar kolom & format angka `#,##0`. **Export PDF** memuat nama toko, periode, ringkasan, bagian Nilai Susut terpisah, tabel rincian, dan nomor halaman. Nama berkas: `laporan-<jenis>-<periode>.xlsx/.pdf` (mis. `laporan-harian-2026-12-17.pdf`, atau `laporan-rentang-2026-12-01-sd-2026-12-17.xlsx` untuk rentang tanggal).

### 4.9 Pengaturan Toko, Banner & Reset Data Demo
- Pengaturan mencakup nama toko (wajib), alamat, telepon, nama bank, nomor rekening, nama pemilik rekening, gambar QRIS (data URL), teks instruksi pembayaran, dan **daftar banner toko** (`banners`, maks. 6 gambar data URL). Info ini tampil di halaman checkout, kop laporan, dan banner halaman pelanggan.
- **Banner toko:** admin dapat mengunggah beberapa gambar sekaligus (JPG/PNG/WebP, dikompresi menjadi JPEG), melihat pratinjau, dan menghapusnya. Di halaman pelanggan banner tampil responsif (ukuran menyesuaikan layar) dan berganti otomatis (slide) setiap ±5 detik dengan indikator titik serta tombol sebelumnya/berikutnya. Jika belum ada banner, halaman pelanggan memakai hero hijau bawaan.
- **Reset Data Demo** (halaman `/admin/pengaturan`, dengan dialog konfirmasi): menghapus seluruh data lokal lalu menjalankan seed ulang relatif terhadap hari ini, mengosongkan keranjang pelanggan, dan **mempertahankan sesi login admin**.

---

## 5. Data Awal (Seed) & Reset Demo

- Seed dibuat **sekali** saat penyimpanan lokal kosong dan disimpan bersama metadata `schema_version` dan `seeded_at`.
- **Semua tanggal dihitung relatif terhadap hari pertama aplikasi dijalankan (D = hari ini WIB)**, sehingga demo selalu relevan.
- Isi seed (D = tanggal pertama dibuka):
  - **2 produk:** `Alpukat Segar` (`FRESH_KG`, Rp 30.000/kg) dan `Alpukat Frozen 500 g` (`FROZEN_500G`, Rp 22.000/pack), masing-masing dengan deskripsi contoh dan `image_data` kosong; `settings.banners` kosong sehingga hero bawaan tampil sampai admin mengunggah banner.
  - **Batch segar** bervariasi: kedaluwarsa kemarin (`D-1`, masih bersisa sehingga berstatus `EXPIRED`), mendekati busuk (`D+1` sisa 8 kg dan `D+2` sisa 1 kg), aman (`D+6`), baru (`D+10`), ditambah batch historis yang sudah habis terjual/dikonversi.
  - **Batch frozen** historis (`FZ-HIST-1`, kedaluwarsa `D+40`, masih bersisa) dan hasil konversi historis (`FZ-CONV-HIST`, kedaluwarsa `D+72`), plus hasil konversi hari ini (`FZ-CONV-TODAY`, kedaluwarsa `D+90`).
  - **Pesanan:** 3 `PENDING` (Transfer dengan bukti placeholder, QRIS dengan bukti placeholder, dan Bayar di Toko) agar antrean konfirmasi langsung bisa didemokan; 1 `CANCELLED`; serta beberapa `CONFIRMED` pada hari ini, hari-hari sebelumnya di bulan berjalan, dan bulan-bulan sebelumnya di tahun berjalan (dengan alokasi batch FEFO).
  - **Riwayat konversi** (2 baris) dan **riwayat susut** (1 baris dari batch kedaluwarsa, Nilai Susut Rp 34.000) pada bulan berjalan.
- Untuk D = 15 Juni 2026, kondisi awal: stok segar tersedia **41 kg**, stok frozen tersedia **17 pack**, omzet hari ini **Rp 104.000**, HPP hari ini **Rp 54.000**, Nilai Susut hari ini **Rp 34.000**.
- Bila data lokal rusak atau kuota penyimpanan penuh, aplikasi menampilkan pesan kesalahan yang jelas dan menyarankan **Reset Data Demo** di halaman Pengaturan Admin.
- Seed bersifat deterministik secara struktur untuk `now` yang sama; waktu kejadian hari ini diskalakan ke fraksi waktu sejak 00:00 WIB.

Kunci penyimpanan lokal:

| Kunci | Isi |
| :--- | :--- |
| `avocadoid:v1:db` | Seluruh basis data lokal (produk, batch, pesanan, item, alokasi, konversi, susut, pengaturan, metadata). |
| `avocadoid:v1:session` | Sesi login admin. |
| `avocadoid:v1:cart` | Keranjang pelanggan. |

---

## 6. Arsitektur & Struktur Folder

```text
app/
  layout.tsx, globals.css            # Root layout & Tailwind v4 + CSS @media print
  (customer)/                        # Layout pelanggan (header + footer)
    page.tsx                         # Katalog & keranjang
    checkout/page.tsx                # Checkout & unggah bukti
    status/page.tsx                  # Cek status pesanan (?code=)
  admin/
    login/page.tsx                   # Login admin (di luar guard)
    (panel)/
      layout.tsx                     # Auth guard + AdminShell (navigasi + Logout)
      page.tsx                       # Dashboard
      pesanan/page.tsx               # Antrean & detail pesanan
      stok/page.tsx                  # Batch, stok masuk, konversi, susut
      produk/page.tsx                # CRUD produk
      laporan/page.tsx               # Laporan + Print + Export
      pengaturan/page.tsx            # Pengaturan toko + Reset Data Demo
components/
  ui.tsx                             # Komponen UI bersama (Button, Card, Modal, dll.)
  admin/AdminShell.tsx               # Kerangka panel admin
  customer/                          # CartProvider, CustomerHeader, CustomerFooter
lib/
  domain/                            # Logika bisnis murni (tanpa akses browser)
    types.ts, errors.ts, dates.ts, format.ts, validation.ts
    operations.ts                    # Produk, stok, FEFO, pesanan, konversi, susut, pengaturan
    reports.ts                       # buildReport, buildDashboard
  data/
    repository.ts                    # Antarmuka repository (kontrak dual-mode)
    local-repository.ts              # Adapter localStorage + seed + resetDemo
    supabase-repository.ts           # Adapter Supabase (Auth + RPC + optimistic lock)
    index.ts                         # Pemilih mode (local | supabase)
  export/excel.ts, export/pdf.ts     # Pembuat berkas .xlsx & .pdf (dynamic import di UI)
  seed.ts                            # Data awal relatif terhadap hari ini
  image.ts                           # Validasi & kompresi gambar unggahan
supabase/
  migrations/0001_avocadoid.sql      # Tabel state/admin, RLS, fungsi RPC, hak akses
  README.md                          # Langkah setup proyek, admin, env
scripts/build-cloudflare.mjs         # Build static export ke out/
wrangler.jsonc                       # Konfigurasi Cloudflare Pages (avocado-store)
tests/                               # Unit test Vitest (domain, laporan, seed, repository, gambar)
PRD_Avocadoid.md                     # Sumber kebenaran spesifikasi (v3.0)
design.md                            # Panduan desain mobile (adaptasi FreshBasket)
```

### Dual-Mode Repository
- Semua komponen UI mengakses data melalui `getRepository(): AvocadoidRepository` (`auth`, `storefront`, `products`, `stock`, `orders`, `reports`, `settings`, `resetDemo`) — **tidak ada akses `localStorage` langsung di komponen UI atau logika domain** (kecuali `CartProvider` untuk keranjang, sesuai PRD).
- **Mode `local` (default):** `LocalRepository` membaca/menulis JSON di `localStorage`, menormalkan status batch kedaluwarsa, dan menjalankan operasi domain murni pada salinan basis data sebelum menyimpan (gagal validasi = tidak ada perubahan data).
- **Mode `supabase`:** `SupabaseRepository` memakai Supabase Auth untuk login admin dan RPC PostgreSQL untuk data:
  - `avocadoid_public_catalog`, `avocadoid_public_order`, `avocadoid_create_order` melayani pelanggan tanpa membuka seluruh basis data. Pembuatan pesanan menghitung harga/ketersediaan di server dan selalu `PENDING` tanpa memotong stok.
  - `avocadoid_admin_state` dan `avocadoid_admin_apply` hanya untuk admin terautentikasi yang terdaftar di `avocadoid_admins`. Operasi domain tetap dijalankan di client lalu disimpan atomik dengan *optimistic locking* (`version`); bila bentrok, mutasi diulang dari state terbaru.
  - `avocadoid_bootstrap` hanya dapat dipanggil admin untuk mengisi seed saat state masih kosong. Tabel memakai RLS dan akses langsung dicabut.
  - Data disimpan sebagai satu baris JSONB (`avocadoid_state`) berisi model data lengkap; gambar tetap berupa data URL di dalam JSON. Detail setup ada di [`supabase/README.md`](supabase/README.md).

### Model Data (ringkas)
- `products`, `stock_batches`, `frozen_conversions` (termasuk `output_batch_id`), `orders`, `order_items`, `order_item_allocations` (audit FEFO per item: `batch_id`, `qty`, `unit_cost`), `waste_logs`, `settings`, serta metadata lokal (`schema_version`, `seeded_at`).
- Seluruh kuantitas & nominal bertipe integer; tanggal kalender `YYYY-MM-DD`; timestamp ISO 8601 UTC dan ditampilkan dalam WIB.

---

## 7. Pengujian & Verifikasi

```bash
npm run test        # 6 berkas, 82 unit test
npm run typecheck   # tsc --noEmit
npm run build       # build produksi Next.js
```

Cakupan unit test:
- `tests/core.test.ts` — validasi integer/uang, format Rupiah & label, batas periode WIB (termasuk tahun kabisat & rentang tanggal custom), CRUD produk (termasuk deskripsi/gambar), batch stok & status, normalisasi kedaluwarsa & migrasi field data lama, ketersediaan, FEFO, pengaturan termasuk multi-banner.
- `tests/orders.test.ts` — checkout `PENDING` tanpa potong stok, aturan bukti bayar, snapshot harga, FEFO multi-batch, HPP & pembulatan, tie-breaker FEFO, kegagalan konfirmasi atomik, finalitas status, pembatalan tanpa potong stok, konversi (modal/status/kedaluwarsa), susut (nilai/status/validasi).
- `tests/reports.test.ts` — batas harian/bulanan/tahunan/rentang tanggal WIB, dasar `confirmed_at`/`logged_at`/`converted_at`, pemisahan Nilai Susut, rincian transaksi & stok, dashboard (peringatan mendekati busuk/kedaluwarsa, pratinjau *pending*).
- `tests/seed.test.ts` — struktur seed relatif untuk berbagai tanggal D (termasuk 1 Jan dan 31 Des), invariant stok/pesanan/konversi/susut, deskripsi produk & banner kosong, determinisme.
- `tests/repository.test.ts` — seed otomatis, sesi login/logout & env kredensial, reset demo, data rusak, kuota penuh, `localStorage` tidak tersedia, alur pesanan/laporan/produk/stok/pengaturan lewat repository, validasi gambar bukti, persistensi gambar/deskripsi produk & multi-banner, migrasi data lokal lama.
- `tests/export.test.ts` — berkas Excel yang dihasilkan dapat dibaca ulang: 5 sheet (`Ringkasan`, `Penjualan`, `Susut`, `Konversi`, `Stok`), angka omzet/HPP/Nilai Susut terpisah, total penjualan; berkas PDF valid (`%PDF-`, `%%EOF`, ukuran wajar) untuk laporan bulanan dan nama berkas laporan rentang tanggal (`laporan-rentang-...-sd-....xlsx/.pdf`).

Smoke test tingkat HTTP pada build produksi (`npm run start`): seluruh rute (`/`, `/checkout`, `/status`, `/admin/login`, `/admin`, `/admin/pesanan`, `/admin/stok`, `/admin/produk`, `/admin/laporan`, `/admin/pengaturan`) merespons HTTP 200; HTML awal `/admin` tanpa sesi hanya berisi indikator "Memeriksa akses admin" tanpa konten terproteksi.

Verifikasi tambahan **end-to-end di Chrome headless** terhadap build produksi yang sama (94 pemeriksaan lulus, 0 gagal, 0 *console error*) mencakup alur nyata: katalog → keranjang (persistensi reload) → checkout `CASH_AT_STORE` & `TRANSFER` dengan unggah bukti (kompresi JPEG) → halaman status; guard `/admin` & login/logout; konfirmasi pesanan dengan alokasi FEFO (FR-NEAR, FZ-HIST-1) dan pembatalan tanpa potong stok; CRUD produk lengkap (duplikat case-insensitive, kategori terkunci, nonaktif/aktif, hapus permanen ditolak bila direferensikan); stok masuk, konversi frozen (default 2 pack/kg dapat diubah, modal per pack, expiry D+90), susut batch kedaluwarsa & parsial; laporan harian/bulanan/tahunan (omzet, HPP, laba kotor, Nilai Susut terpisah), Cetak, unduhan `.xlsx` dan `.pdf`; unggah QRIS, pengaturan toko yang tampil di checkout; serta Reset Data Demo (data ter-seed ulang, sesi admin bertahan, keranjang kosong).

---

## 8. Deploy ke Cloudflare Pages + Supabase

1. Siapkan proyek Supabase, jalankan migrasi SQL, buat akun admin di Supabase Auth, dan daftarkan ke `avocadoid_admins` (lihat [`supabase/README.md`](supabase/README.md)).
2. Isi `.env.local` dengan `NEXT_PUBLIC_DATA_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (atau `NEXT_PUBLIC_SUPABASE_ANON_KEY` untuk proyek lama).
3. Login Wrangler sekali di mesin build: `npx wrangler login`.
4. Deploy: `npm run deploy:cloudflare` (menjalankan `next build` dengan `NEXT_STATIC_EXPORT=1` ke `out/`, lalu `wrangler pages deploy out --project-name avocado-store --branch main`).

Konfigurasi proyek Cloudflare Pages ada di `wrangler.jsonc` (`pages_build_output_dir: ./out`). Build static export menulis rute sebagai berkas statis (`/admin/login` → `admin/login.html`, dst.) dan seluruh env `NEXT_PUBLIC_*` di-*inline* saat build, jadi setiap perubahan env harus diikuti build + deploy ulang. Setelah deploy pertama, buka `/admin/login` dengan akun admin untuk memicu inisialisasi seed.

---

## 9. Batasan & Catatan Implementasi

- **Mode `local` — penyimpanan per browser/perangkat:** data hanya tersimpan di `localStorage` browser yang dipakai, tidak tersinkron antar perangkat atau pengguna. Kuota `localStorage` umumnya ±5 MB; bukti bayar, gambar produk, dan banner sudah dikompresi (target ≤ 500 KB per gambar), jumlah banner dibatasi maks. 6, dan error kuota ditangani dengan pesan yang jelas.
- **Mode `local` — keamanan:** login admin memakai kredensial statis dari env `NEXT_PUBLIC_*`; siapa pun yang memiliki akses ke browser/DevTools dapat membaca data. Hanya untuk demo/presentasi, bukan untuk produksi.
- **Mode `supabase` — penyimpanan JSONB:** seluruh state toko berada pada satu baris `avocadoid_state.data` (JSONB), termasuk gambar sebagai data URL. Cocok untuk satu toko dan volume MVP, tetapi setiap operasi admin membaca/menulis seluruh state; untuk data besar di masa depan pertimbangkan normalisasi tabel/Storage.
- **Mode `supabase` — konkurensi:** mutasi admin memakai *optimistic locking* (`version`) dan mengulang hingga 6 kali saat bentrok. Checkout publik divalidasi dan disimpan atomik di server; konfirmasi/pembatalan tetap melalui admin.
- **Mode `supabase` — bootstrap:** seed hanya dapat dipicu admin yang sudah login. Sebelum admin pertama login, halaman publik menampilkan pesan bahwa toko belum diinisialisasi.
- **Bukan sistem pembayaran:** tidak ada *payment gateway*, verifikasi transaksi bank/QRIS otomatis, atau integrasi pengiriman. Bukti bayar hanya diperiksa manual oleh admin. Gambar QRIS awal adalah placeholder offline.
- **Fitur di luar lingkup:** akun pelanggan, keranjang lintas perangkat, notifikasi email/WhatsApp, manajemen kurir/ongkos kirim, pajak, multi-admin/role terperinci, audit log terperinci, integrasi akuntansi.
- **Ekspor & pembuatan berkas berjalan di browser (client-side):** Excel/PDF dibuat saat tombol ekspor ditekan melalui *dynamic import* agar halaman tetap ringan. Penebalan header Excel ditulis sebagai *best-effort* karena edisi komunitas SheetJS tidak menulis *style* sel; konten, lebar kolom, dan format angka `#,##0` tetap dihasilkan. Tampilan cetak mengikuti pengaturan cetak browser.
- **Tanggal "hari ini" mengikuti jam perangkat:** batas periode dan status kedaluwarsa dihitung dengan konversi WIB (UTC+7) dari jam sistem; pastikan jam perangkat akurat.
- **Data lokal bersifat per-browser:** membersihkan data situs/`localStorage` akan menghapus semua data dan memicu seed baru saat aplikasi dibuka kembali.

---

## 10. Pemecahan Masalah Singkat

| Gejala | Tindakan |
| :--- | :--- |
| Ingin memulai ulang data demo (mode local) | Login admin → **Pengaturan** → **Reset Data Demo** (seluruh data lokal dihapus dan diisi seed relatif hari ini; sesi login admin dipertahankan, keranjang pelanggan dikosongkan). |
| Pesan "Data lokal tidak dapat dibaca karena rusak" / "Format data lokal tidak dikenali" | Buka `/admin/pengaturan` lalu jalankan **Reset Data Demo** melalui konfirmasi. |
| Pesan gagal menyimpan karena kuota penuh | Kurangi ukuran bukti bayar, atau gunakan **Reset Data Demo** untuk membersihkan data. |
| Perubahan `.env.local` tidak terbaca | Hentikan lalu jalankan ulang `npm run dev` (atau `npm run build && npm run start` / deploy ulang Cloudflare). |
| Mode data salah | Pastikan `NEXT_PUBLIC_DATA_MODE=local` atau `supabase` di `.env.local` sesuai kebutuhan. |
| Mode Supabase: "Toko belum diinisialisasi" | Login admin ke `/admin/login` terlebih dahulu agar seed awal dibuat. |
| Mode Supabase: gagal memuat / fungsi RPC tidak ditemukan | Pastikan seluruh isi `supabase/migrations/0001_avocadoid.sql` sudah dijalankan di SQL Editor. |
| Mode Supabase: login ditolak "Akun ini bukan admin toko" | Daftarkan UUID user Supabase Auth ke tabel `public.avocadoid_admins` (lihat `supabase/README.md`). |
| Bantuan aturan bisnis | Lihat `PRD_Avocadoid.md` (sumber kebenaran), `design.md` (UI mobile), dan Bagian 4 README ini. |
