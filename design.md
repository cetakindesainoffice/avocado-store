# Design System & Mobile UI Spec: Apokat-Apoket (`design.md`)

Dokumen ini menjadi patokan visual dan tata letak **versi mobile** untuk aplikasi **Apokat-Apoket**, disusun berdasarkan **referensi UI *FreshBasket*** yang dilampirkan dan diselaraskan dengan **PRD v3.0** (`PRD_Avocadoid.md`).

> **Prinsip Adaptasi:** Referensi *FreshBasket* menunjukkan alur belanja *grocery* mobile yang bersih (kartu putih, *bottom navigation bar*, *stepper checkout*, *order status timeline*, dan *live tracking* visual). Untuk **Apokat-Apoket**, seluruh palet warna, istilah, satuan, dan aturan bisnis disesuaikan ke domain toko alpukat (kg bulat & Frozen 500 g), **tanpa** menyertakan fitur di luar cakupan MVP seperti akun pelanggan, *live tracking* peta kurir, atau *payment gateway* otomatis.

> **Kompatibilitas Identifier:** Rebranding hanya mengubah identitas tampilan, judul halaman, default nama toko/pemilik rekening, dan teks UI. Identifier teknis/penyimpanan lama tetap dipertahankan agar data dan integrasi tidak rusak: kode pesanan `AVC-YYMMDD-XXXX`, kunci `localStorage` `avocadoid:v1:*`, tabel/RPC Supabase `avocadoid_*`, nama paket/proyek, dan default password admin lokal `avocadoid123`.

---

## 1. Keselarasan dengan PRD v3.0 (Sinkronisasi Aturan)
- **Bahasa & Mata Uang:** Bahasa Indonesia; Rupiah (IDR) bilangan bulat (`tabular-nums`, format `id-ID`).
- **Satuan Kuantitas:** Alpukat segar (`FRESH_KG`) = **kg bulat** (tanpa desimal); Alpukat Frozen (`FROZEN_500G`) = **pack 500 g** (bilangan bulat).
- **Keamanan Navigasi Pelanggan:** Header, *drawer*, dan *bottom navigation* halaman pelanggan **tidak boleh** menampilkan tombol/tautan Admin. Admin masuk melalui `/admin/login`.
- **Metode Pembayaran & Bukti:** `TRANSFER`, `QRIS`, dan `CASH_AT_STORE`. Unggah bukti transaksi (kompresi ≤ 500 KB) wajib untuk Transfer & QRIS; stok baru terpotong saat admin mengonfirmasi (`CONFIRMED`).
- **Pelaporan & Nilai Susut:** Batas waktu **Asia/Jakarta (WIB)**; **Nilai Susut** selalu tampil terpisah dari omzet dan estimasi laba kotor.

---

## 2. Arah Visual & Palet Warna (Adaptasi Apokat-Apoket)
Referensi *FreshBasket* menggunakan latar terang dengan dua aksen utama (biru tua + oranye/koral). Untuk **Apokat-Apoket**, arah ini diterjemahkan ke identitas alpukat hijau-putih agar selaras dengan PRD v3.0:

| Token | Hex | Kegunaan di Mobile UI |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F6F9F7` | Latar belakang layar mobile |
| `--bg-surface` | `#FFFFFF` | Kartu produk, form input, *bottom bar*, *modal sheet* |
| `--brand-primary` | `#1B4332` | Tombol utama (*Add to Cart*, *Continue*), judul utama, header aktif |
| `--brand-accent` | `#2D6A4F` | *Pill* kategori aktif, ikon stok, *stepper* aktif |
| `--brand-leaf` | `#40916C` | Aksen promo, *link* sekunder, indikator sukses |
| `--surface-mint` | `#EBF7EF` | *Banner* info kesegaran, *badge* satuan/batch |
| `--border-soft` | `#D8E6DC` | Garis batas kartu & *divider* |
| `--text-primary` | `#111827` | Teks utama & harga |
| `--text-muted` | `#6B7280` | Deskripsi, *subtitle*, *helper text* |
| `--status-warn` | `#B45309` | *Badge* `PENDING` / mendekati busuk |
| `--status-danger` | `#991B1B` | *Badge* `CANCELLED` / stok habis / **Nilai Susut** (terpisah) |

---

## 3. Tipografi & Komponen Dasar Mobile
- **Font:** Sans-serif modern (`Plus Jakarta Sans` / `Inter` / `SF Pro` fallback).
- **Skala Layar Mobile (360px–430px):**
  - Judul layar / H1: `24px–28px`, `font-bold`, `leading-tight`
  - Judul section / produk: `15px–18px`, `font-semibold`
  - Body & deskripsi: `13px–14px`, `leading-snug`
  - Harga & kuantitas: `tabular-nums` (rata kanan untuk subtotal di daftar/struk)
- **Radius & Sentuhan:**
  - Kartu produk/form: `rounded-2xl` (`16px`)
  - Tombol CTA penuh (*full-width*): `rounded-xl` (`12px`), tinggi minimal `48px`
  - *Chip* kategori/filter: `rounded-full`
  - *Safe area* bawah untuk *gesture bar* iOS/Android (`pb-safe`).

---

## 4. Pemetaan Layar Mobile (Dari Referensi ke Apokat-Apoket)

### 4.1 Beranda & Katalog (`/`)
- **Adaptasi dari layar *Home* & *Categories*:**
  - *Header* ringkas: lokasi/nama toko (dari Pengaturan Toko), pencarian produk, ikon keranjang dengan *badge* jumlah item (**tanpa** ikon/menu Admin).
  - *Promo Carousel* di bagian atas (maks. 6 banner dari Pengaturan Toko, otomatis berganti ±5 detik; *fallback* ke *hero* hijau bawaan jika kosong).
  - *Filter Pill*: `Semua`, `Segar (kg)`, `Frozen 500g`.
  - *Grid/List Produk*: foto/ikon, nama, deskripsi singkat, harga per `kg` atau `500g`, sisa stok tersedia, *badge* estimasi kedaluwarsa terdekat, kontrol jumlah integer (`-` / `+`), dan tombol `Tambah`. Produk stok 0 menampilkan label `Stok habis` (nonaktif).
- **Bottom Navigation Bar (3 menu publik):** `Katalog` (`/`), `Checkout` (`/checkout`), `Status` (`/status`).

### 4.2 Detail Produk (Modal / Sheet Mobile)
- **Adaptasi dari layar *Product Detail*:**
  - Foto produk penuh di atas, *badge* kategori (`FRESH_KG` / `FROZEN_500G`), informasi kesegaran/masa simpan, deskripsi (maks. 500 karakter), stepper kuantitas bulat (dibatasi stok tersedia), dan tombol `Tambah ke Keranjang`.

### 4.3 Keranjang & Checkout (`/checkout`)
- **Adaptasi dari layar *My Cart*, *Checkout*, & *Payment*:**
  - *Stepper* ringkas: `Data` → `Pembayaran` → `Konfirmasi`.
  - Daftar item keranjang dengan kontrol kuantitas integer & hitung `subtotal` otomatis (`total_amount = Σ subtotal`).
  - Form pemesan: nama (wajib), kontak (wajib), pilihan `PICKUP` / `DELIVERY`, catatan.
  - Pemilih metode bayar: `TRANSFER`, `QRIS`, atau `CASH_AT_STORE`.
  - Jika `TRANSFER` / `QRIS`: tampilkan info rekening/QRIS toko + *uploader* bukti transaksi (kompresi ≤ 500 KB, pratinjau, ganti/hapus).
  - Tombol `Buat Pesanan` membuat pesanan `PENDING` **tanpa memotong stok**, lalu mengarahkan ke `/status?code=AVC-...`.

### 4.4 Cek Status Pesanan (`/status`)
- **Adaptasi dari layar *Order Status* & *My Orders*:**
  - Input pencarian kode `AVC-YYMMDD-XXXX` (mendukung `?code=`).
  - *Timeline* status berbahasa Indonesia: `Menunggu Konfirmasi` (`PENDING`) → `Dikonfirmasi` (`CONFIRMED` + `confirmed_at` WIB) atau `Dibatalkan` (`CANCELLED`).
  - Rincian item (snapshot saat checkout), metode bayar, dan total tagihan.
  - *Catatan:* Layar *Live Tracking* peta kurir pada referensi **tidak** diimplementasikan di MVP.

### 4.5 Panel Admin Mobile (`/admin/*` — Terproteksi)
- **Login (`/admin/login`):** Form username/password (mode lokal) atau Supabase Auth (mode online), **tanpa** teks kredensial demo di layar.
- **Dashboard & Antrean (`/admin`, `/admin/pesanan`):** Kartu metrik ringkas, **Nilai Susut** terpisah, peringatan *batch* FEFO (H-0 s.d. H+2), *bottom sheet*/modal detail pesanan yang dapat di-*scroll* ke atas dengan *header* tetap, pratinjau bukti bayar, aksi Konfirmasi/Tolak, dan **Cetak Struk Pelanggan** (tanpa HPP/laba/alokasi batch).

---

## 5. Checklist Implementasi UI di VS Code
- [x] Terapkan *tokens* warna & `tabular-nums` pada konfigurasi Tailwind/CSS.
- [x] Pastikan navigasi publik tidak memuat tautan Admin.
- [x] Terapkan validasi kuantitas integer (menolak desimal) di kontrol `-`/`+` dan input checkout.
- [x] Pastikan form bukti bayar muncul wajib saat memilih `TRANSFER` atau `QRIS`.
- [x] Pastikan *sheet*/modal admin dapat di-*scroll* penuh dan struk cetak menyembunyikan data internal.
- [x] Terapkan *bottom navigation* publik 3 menu (`Katalog`, `Checkout`, `Status`) dan *modal/sheet* detail produk.
- [x] Terapkan *stepper* checkout `Data → Pembayaran → Konfirmasi` dan *timeline* status pesanan.
