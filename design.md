# Design System & Mobile UI Spec: Apokat-Apoket (`design.md`)

Dokumen ini adalah **spesifikasi target** visual dan tata letak **versi mobile** untuk aplikasi **Apokat-Apoket**. Acuan utama:

- **Referensi UI *FreshBasket*** (16 layar mobile) sebagai inspirasi pola navigasi, kartu, *bottom navigation*, *stepper*, dan *timeline*.
- **`PRD_Avocadoid.md` v3.0** sebagai sumber kebenaran aturan bisnis, fitur, dan batasan ruang lingkup.
- **Implementasi saat ini** sebagai dasar realistis; perbedaan kecil yang belum sepenuhnya mengikuti target dicatat di [Bagian 9](#9-catatan-perbedaan-kecil-implementasi-saat-ini).

> **Prinsip Adaptasi:** Referensi *FreshBasket* adalah aplikasi *grocery* dengan akun pelanggan, katalog kategori, *live tracking*, dan pembayaran online. Apokat-Apoket hanya mengadopsi **pola visual dan alur yang relevan** untuk toko alpukat: pemesanan tamu (*guest checkout*), kuantitas bulat (kg & pack 500 g), pembayaran manual dengan verifikasi admin, serta status pesanan sederhana. Fitur di luar PRD **tidak** diadopsi.

> **Kompatibilitas Identifier:** Rebranding hanya mengubah tampilan, metadata, default pengaturan, dan teks UI. Identifier teknis lama tetap dipertahankan: kode pesanan `AVC-YYMMDD-XXXX`, kunci `localStorage` `avocadoid:v1:*`, tabel/RPC Supabase `avocadoid_*`, file migrasi `supabase/migrations/0001_avocadoid.sql`, nama paket `avocadoid`, proyek Cloudflare `avocado-store`, antarmuka `AvocadoidRepository`, dan default password admin lokal `avocadoid123`.

---

## 1. Ruang Lingkup & Aturan Bisnis yang Mengikat UI

| Aspek | Ketentuan UI sesuai PRD |
| :--- | :--- |
| **Bahasa & mata uang** | Seluruh label berbahasa Indonesia. Rupiah bulat tanpa desimal, format `id-ID`, angka memakai `tabular-nums`. |
| **Satuan & kuantitas** | `FRESH_KG` = **kg bulat** (tanpa desimal); `FROZEN_500G` = **pack 500 g** (bilangan bulat). Semua kontrol `-`/`+` dan input jumlah menolak nol, negatif, dan desimal. |
| **Harga & satuan tampilan** | Harga segar ditampilkan `/ kg`; frozen `/ pack 500 g`. Label satuan produk: `kg` dan `500g`. |
| **Stok** | Stok tersedia = total sisa batch `ACTIVE` yang belum kedaluwarsa (WIB). Checkout membuat pesanan `PENDING` **tanpa memotong atau mereservasi stok**. Stok dipotong dengan **FEFO** hanya saat admin menekan **Konfirmasi / Terima**. |
| **Status pesanan** | Hanya `PENDING` → `CONFIRMED` atau `PENDING` → `CANCELLED`. Tidak ada status *delivered*, pengembalian stok, atau pembatalan setelah konfirmasi. |
| **Pembayaran** | `TRANSFER`, `QRIS`, `CASH_AT_STORE`. Bukti transaksi **wajib** untuk Transfer & QRIS, **tidak perlu** untuk Bayar di Toko. |
| **Bukti transaksi** | Gambar JPG/PNG/WebP, maksimum **2 MB sebelum kompresi**. Kompresi di browser: sisi terpanjang maks. **1280 px**, JPEG kualitas **0,8**, target **≤ 500 KB**; disimpan sebagai *data URL*. |
| **Banner toko** | Maksimal **6 banner** dari Pengaturan Toko. Carousel berganti otomatis ±5 detik; jika kosong tampilkan hero hijau bawaan. |
| **Waktu** | Tanggal/timestamp ditampilkan dalam **WIB (Asia/Jakarta)**. `confirmed_at` ditampilkan dalam WIB. |
| **Pelaporan** | **Nilai Susut** selalu tampil sebagai kartu/bagian terpisah dan tidak digabung atau dikurangkan dari omzet maupun laba kotor. |
| **Keamanan pelanggan** | Header, footer, *drawer*, dan *bottom navigation* pelanggan **tidak boleh** memuat tautan/tombol Admin. Admin hanya diakses lewat `/admin/login` atau URL langsung. |
| **Branding** | Nama tampilan resmi **Apokat-Apoket** (dengan tanda hubung), termasuk fallback struk bila nama toko kosong. |

---

## 2. Pemetaan 16 Layar Referensi *FreshBasket*

| # | Layar Referensi | Keputusan | Pemetaan di Apokat-Apoket |
| :-: | :--- | :--- | :--- |
| 1 | Splash | **Tidak diadopsi** | Aplikasi web tidak memakai splash screen. Saat memuat data, tampilkan indikator loading ringkas. |
| 2 | Onboarding | **Tidak diadopsi** | Tidak ada alur onboarding akun. Edukasi produk ditempatkan di hero, keunggulan, dan bagian "Cara Pesan" pada `/`. |
| 3 | Sign Up | **Tidak diadopsi** | Tidak ada akun pelanggan; pemesanan bersifat tamu. |
| 4 | Sign In | **Diadaptasi untuk admin** | Hanya `/admin/login` (username/password di mode lokal, email/password Supabase Auth di mode online), tanpa teks kredensial demo. |
| 5 | Home | **Diadopsi & disesuaikan** | Beranda `/`: banner/hero, pencarian, filter pill, katalog, keranjang (`#keranjang`), metrik, keunggulan, cara pesan, blok kepercayaan. |
| 6 | Product Detail | **Diadaptasi** | *Modal/sheet* detail produk di `/` (bukan rute terpisah), dengan stepper dan `Tambah ke Keranjang`. |
| 7 | Categories | **Diadaptasi** | Filter pill `Semua`, `Segar (kg)`, `Frozen 500g` di katalog; bukan layar grid kategori terpisah. |
| 8 | Search | **Diadaptasi** | Kolom pencarian di header mengirim `?q=` ke beranda dan menyaring nama/deskripsi produk; hasil tampil di katalog yang sama. |
| 9 | Filters | **Diadaptasi terbatas** | Hanya filter kategori + pencarian. Filter harga, diet, rating, dan diskon tidak ada di PRD. |
| 10 | My Orders | **Diadaptasi** | Pelanggan mengecek pesanan lewat kode di `/status` (tanpa riwayat akun). Daftar semua pesanan ada di admin `/admin/pesanan`. |
| 11 | Live Tracking | **Tidak diadopsi** | Tidak ada peta kurir atau pelacakan real-time. Informasi posisi pesanan disampaikan lewat *timeline* status. |
| 12 | My Cart | **Diadaptasi** | Bagian `#keranjang` pada halaman `/`, dengan kontrol jumlah integer dan subtotal. Ringkasan juga tampil di `/checkout`. |
| 13 | Checkout | **Diadaptasi** | Halaman `/checkout`: data pemesan, `PICKUP`/`DELIVERY`, catatan, metode bayar, bukti, ringkasan, dan `Buat Pesanan`. Tanpa ongkir, pajak, atau jadwal kirim. |
| 14 | Payment | **Diadaptasi** | Pemilihan `TRANSFER`, `QRIS`, atau `CASH_AT_STORE` di `/checkout` beserta instruksi toko dan unggah bukti. Tidak ada *payment gateway*. |
| 15 | Order Status | **Diadaptasi** | `/status` (mendukung `?code=`) dengan kartu status dan *timeline* berbahasa Indonesia. |
| 16 | Order Delivered | **Tidak diadopsi** | Tidak ada status "Delivered", rating, atau *order again*. Status final hanya `CONFIRMED` dan `CANCELLED`. |

---

## 3. Palet Warna, Token CSS & Tipografi

### 3.1 Token Warna (Selaras dengan Implementasi)

Token desain dipetakan 1:1 ke variabel CSS di `app/globals.css`. **Peran warna mengikuti implementasi saat ini**: tombol/CTA utama memakai `brand` (`#2D6A4F`), sedangkan `forest` (`#1B4332`) dipakai untuk hero, judul, dan state hover.

| Token desain | Variabel CSS aktual | Hex | Kegunaan di Mobile UI |
| :--- | :--- | :--- | :--- |
| Canvas | `--color-canvas` | `#F6F9F7` | Latar belakang layar |
| Surface | `--color-surface` | `#FFFFFF` | Kartu, input, bottom bar, modal/sheet |
| Forest | `--color-forest` | `#1B4332` | Hero gelap, judul utama, hover tombol utama, top bar info desktop |
| Brand | `--color-brand` | `#2D6A4F` | **Tombol/CTA utama**, pill filter aktif, ikon/logo, aksen aktif |
| Leaf | `--color-leaf` | `#40916C` | Aksen dekoratif, indikator stok tersedia, link sekunder |
| Mint | `--color-mint` | `#EBF7EF` | Banner info, badge, latar aktif bottom nav, highlight |
| Mint border | `--color-mint-border` | `#D8E6DC` | Garis kartu, divider, border input |
| Ink | `--color-ink` | `#111827` | Teks utama dan harga |
| Muted | `--color-muted` | `#6B7280` | Deskripsi, subtitle, helper text |
| Warn | `--color-warn` | `#B45309` | Status menunggu/peringatan, batch mendekati busuk |
| Danger | `--color-danger` | `#991B1B` | Stok habis, aksi hapus/batal, **Nilai Susut** (tetap terpisah) |

Catatan: badge status di implementasi dapat memakai turunan Tailwind `amber`/`rose`/`sky` untuk kontras; token inti di atas tetap acuan utama.

### 3.2 Tipografi

- **Font stack:** `Plus Jakarta Sans` → `Inter` → `ui-sans-serif`, `system-ui`, `-apple-system`, `Segoe UI`, `Roboto`, `Arial`, sans-serif.
- **Pemuatan font:** `Plus Jakarta Sans` dan `Inter` di-*self-host* lewat `next/font/google` (`display: swap`, subset Latin); tidak ada permintaan runtime ke Google Fonts.
- **Skala mobile (360–430 px):**
  - Judul layar / hero: `24–28px`, `font-bold`/`font-extrabold`, `leading-tight` (heading admin `text-2xl sm:text-3xl`)
  - Judul section/produk: `15–18px`, `font-semibold`/`font-bold`
  - Body & deskripsi: `13–14px`, `leading-snug`/`leading-relaxed`
  - Label kecil/badge: `10–12px`, `font-semibold`
  - Harga, kuantitas, total: `tabular-nums`; subtotal/angka struk rata kanan.

### 3.3 Radius, Ukuran Sentuh & Safe Area

- Kartu produk/form/ringkasan: `rounded-2xl` (`16px`).
- Tombol: radius `rounded-xl` (`12px`); CTA utama penuh lebar minimal **48px** (`min-h-12`); tombol sekunder minimal **44px** (`min-h-11`); tombol kecil admin minimal `32–40px` dengan area klik yang memadai.
- Input/select/textarea: `rounded-xl`, lebar penuh pada mobile.
- Chip/filter/badge: `rounded-full`.
- Modal mobile: *bottom sheet* `rounded-t-3xl`, tinggi maksimum `92dvh`; pada `sm` ke atas menjadi dialog tengah `rounded-3xl` dengan maksimum `calc(100vh - 2rem)`.
- *Bottom navigation* publik: tinggi item minimal `64px`, padding bawah `env(safe-area-inset-bottom)` (`pb-safe`).
- Konten halaman pelanggan di bawah `md` memberi ruang bawah `4.75rem + safe-area` (`customer-bottom-safe`) agar tidak tertutup bottom navigation.

---

## 4. Kerangka Navigasi Pelanggan

- **Rute publik:** `/` (katalog + keranjang), `/checkout`, `/status`.
- **Header sticky (`CustomerHeader`):**
  - Baris utama: logo + nama toko dari Pengaturan Toko (`Apokat-Apoket`), lalu aksi kanan.
  - Mobile: kolom pencarian ringkas di baris kedua dengan placeholder "Cari alpukat segar atau frozen..."; ikon keranjang dengan badge jumlah item menuju `/#keranjang`.
  - Desktop (`md+`): navigasi `Beranda`, `Katalog`, `Cara Pesan`, `Cek Status`, pencarian, dan tombol keranjang.
  - **Tidak ada** tautan Admin dalam bentuk apa pun.
  - Submit pencarian mengarah ke `/?q=<kata kunci>#katalog`.
- **Bottom navigation publik (`BottomNav`):**
  - Tampil hanya di bawah `md` (`md:hidden`), fixed di bawah, 3 menu: `Katalog` (`/`), `Checkout` (`/checkout`), `Status` (`/status`).
  - Status aktif: `aria-current="page"`, ikon dalam kapsul `bg-mint text-brand`, label `text-brand`; nonaktif `text-muted`.
  - Badge angka total kuantitas keranjang tampil di samping label `Checkout` bila keranjang berisi.
  - **Tidak ada** menu Admin.
- **Footer:** tampil setelah konten, tautan publik saja, ditambah ruang aman bottom navigation di mobile.

---

## 5. Spesifikasi Layar Pelanggan

### 5.1 Beranda & Katalog (`/`)

**Urutan bagian pada mobile (target):**
1. Banner promo / hero
2. Katalog (`#katalog`)
3. Keranjang (`#keranjang`)
4. Metrik toko (stok segar, frozen, pesanan diproses, jam operasional/contoh metrik)
5. Keunggulan
6. Cara Pesan (`#cara-pesan`)
7. Blok kepercayaan

Di desktop urutan boleh disusun ulang untuk tata letak dua kolom, tetapi urutan mobile di atas yang menjadi acuan.

**Banner / hero:**
- Jika Pengaturan Toko memiliki banner: carousel gambar selebar layar, otomatis berganti tiap ±5 detik, dengan indikator titik dan tombol sebelumnya/berikutnya (kontrol muncul bila banner > 1).
- Jika `banners` kosong: hero hijau `bg-forest` dengan judul, deskripsi singkat, CTA ke katalog, dan penanda kepercayaan (stok nyata, verifikasi admin).
- Maksimal 6 banner; gambar sudah dikompresi admin.

**Pencarian:**
- Query `?q=` dibaca dari URL dan disaring case-insensitive terhadap **nama dan deskripsi produk**.
- Saat query aktif, tampilkan strip "Hasil pencarian untuk ..." dengan tombol reset filter.
- Jika tidak ada hasil, tampilkan *empty state* dengan tombol reset.
- Filter pill bersifat state lokal di katalog; pencarian dan filter dapat digabung.

**Filter pill:**
- Pilihan: `Semua`, `Segar (kg)`, `Frozen 500g`.
- Pill aktif: `bg-brand text-white`; nonaktif: teks `muted`, hover `bg-mint text-forest`; atribut `aria-pressed` menandai pill aktif.
- Wadah pill `rounded-full` dengan border `mint-border`.
- Filter kategori disimpan di URL (`?category=FRESH_KG` atau `?category=FROZEN_500G`; `Semua` menghapus parameter) sehingga dapat dibagikan dan bertahan setelah reload, serta dapat digabung dengan `?q=`.

**Kartu produk (mobile):**
- Grid 1 kolom di ponsel, 2 kolom ke atas (`sm`), mengikuti lebar layar.
- Area gambar/foto rasio ±4:3; fallback ikon kategori (🥑 segar / 🧊 frozen) dengan latar mint.
- Badge kategori: `Segar · per kg` atau `Frozen · 500 g`; badge peringatan kedaluwarsa (`Hari ini`, `Besok`, `N hari lagi`) bila mendekati busuk.
- Nama produk (buka detail), deskripsi singkat maks. 2 baris (`line-clamp-2`).
- Harga besar `tabular-nums` + satuan `/ kg` atau `/ pack 500 g`.
- Status stok: `Stok tersedia: N kg` / `N pack 500 g`; jika 0 tampil `Stok habis` dengan warna danger.
- Info kesegaran: tanggal batch terdekat (`Batch terdekat segar hingga ...` / `Kedaluwarsa terdekat ...`).
- Kontrol jumlah integer `-` / `+` (min. 1, maks. sisa stok yang belum ada di keranjang) dan tombol `Tambah` (`min-h-12`).
- Jika sisa stok sudah seluruhnya ada di keranjang: tombol menampilkan `Maks. di keranjang` dan nonaktif.
- Jika stok 0: tombol `Stok Habis` nonaktif.
- Tautan `Lihat detail` dan klik gambar/nama membuka modal detail produk; badge "Di keranjang: ..." tampil bila produk sudah ada di keranjang.

**Keranjang (`#keranjang`):**
- Daftar item: gambar/ikon, nama, harga satuan, stepper integer `-`/`+` (min. 1, maks. stok tersedia), subtotal per baris, tombol hapus.
- Jika jumlah di keranjang melebihi stok terkini setelah data dimuat ulang, tampilkan peringatan jelas dan minta sesuaikan jumlah.
- Total keranjang `Σ subtotal` dengan `tabular-nums`.
- Tombol menuju `/checkout` (`min-h-12`, `rounded-xl`) dan tautan lanjut belanja.
- Keranjang kosong: *empty state* + tombol ke katalog; tetap tersimpan di `localStorage`.

### 5.2 Detail Produk (Modal / Sheet Mobile)

- Dipicu dari kartu produk; **tidak ada rute terpisah**.
- Mobile: *bottom sheet* dari bawah (`rounded-t-3xl`, maks. `92dvh`), header modal tetap terlihat, area isi dapat di-*scroll* penuh.
- Isi:
  - Foto produk penuh di bagian atas atau fallback ikon + badge kategori.
  - Nama produk, deskripsi lengkap (maks. 500 karakter), harga per kg/pack 500 g.
  - Stok tersedia dan informasi batch/kedaluwarsa terdekat serta masa simpan.
  - Stepper kuantitas integer dibatasi sisa stok yang dapat ditambahkan; tampilkan jumlah yang sudah ada di keranjang dan sisa maksimum.
  - Tombol utama full-width `Tambah ke Keranjang` (`min-h-12`, `rounded-xl`), nonaktif bila stok habis/sisa 0.
  - Tombol tutup (`aria-label="Tutup"`), klik latar menutup modal, `role="dialog"`, `aria-modal="true"`.

### 5.3 Checkout (`/checkout`)

- Jika keranjang kosong atau belum siap: tampilkan loading singkat lalu *empty state* dengan tautan kembali ke katalog.
- Hero gelap berisi judul dan **stepper visual 3 langkah**: `Data` → `Pembayaran` → `Konfirmasi`.
  - Stepper berfungsi sebagai penanda posisi/alur, bukan wizard terpisah; ketiga bagian formulir tersusun vertikal dalam satu halaman.
  - Stepper interaktif: langkah aktif disorot (`aria-current="step"`), langkah yang sudah terisi menampilkan tanda selesai (`✓`), pengguna dapat mengetuk langkah untuk menggulir ke bagian terkait, dan langkah aktif mengikuti fokus field atau posisi scroll di mobile.
  - Label harus terbaca penuh pada lebar 360 px; pada layar sempit nomor dan label dapat disusun vertikal di dalam tombol stepper.
  - Tiap bagian memiliki anchor `#checkout-data`, `#checkout-payment`, dan `#checkout-confirmation` dengan `scroll-mt` di bawah header sticky.
- **Bagian 1 — Data Pemesan:**
  - Nama pemesan (wajib).
  - Kontak telepon/WhatsApp (wajib).
  - Pilihan pemenuhan `PICKUP` (Ambil di Toko) atau `DELIVERY` (Antar). Untuk `DELIVERY`, label catatan berubah menjadi "Alamat pengiriman & catatan" dengan placeholder alamat lengkap.
  - Catatan opsional (textarea).
  - Input full-width, radius `rounded-xl`, label jelas, pesan error spesifik.
- **Bagian 2 — Metode Pembayaran:**
  - Pilihan kartu radio: `Transfer Bank`, `QRIS`, `Bayar di Toko` (`CASH_AT_STORE`).
  - Untuk `TRANSFER`: tampilkan nama bank, nomor rekening, nama pemilik rekening, dan nominal/instruksi dari Pengaturan Toko.
  - Untuk `QRIS`: tampilkan gambar QRIS toko (atau placeholder bila belum diunggah) dan instruksi.
  - Untuk `CASH_AT_STORE`: tidak ada kolom bukti; tampilkan instruksi pembayaran di toko. Bukti disimpan `null`.
  - Untuk `TRANSFER`/`QRIS`: **unggah bukti wajib**:
    - Terima JPG/PNG/WebP maks. 2 MB sebelum kompresi.
    - Kompres di browser (sisi terpanjang ≤ 1280 px, JPEG 0,8, target ≤ 500 KB) lalu tampilkan pratinjau, tombol ganti, dan hapus.
    - Validasi tipe/ukuran dengan pesan error jelas.
- **Bagian 3 — Ringkasan & Konfirmasi:**
  - Daftar item keranjang dengan kontrol jumlah integer dan validasi ulang stok; subtotal per baris.
  - Ringkasan total `total_amount = Σ subtotal`.
  - Pesan error validasi (nama/kontak kosong, item melebihi stok/produk nonaktif, bukti belum ada) tampil di dekat aksi submit.
  - Tombol **`Buat Pesanan`** full-width `min-h-12 rounded-xl` (varian `brand`), status loading saat memproses.
  - Submit membuat pesanan `PENDING` **tanpa mengubah stok**, mengosongkan keranjang, lalu redirect ke `/status?code=AVC-...`.

### 5.4 Cek Status Pesanan (`/status`)

- Input kode pesanan (case-insensitive; otomatis uppercase dan trim) + tombol `Cek Pesanan`.
- Mendukung deep link `/status?code=AVC-...` dan otomatis mencari saat halaman dibuka.
- Kode tidak ditemukan / kosong: pesan error jelas, tanpa membocorkan data pesanan lain.
- Kartu pesanan:
  - Kode pesanan (`AVC-YYMMDD-XXXX`), waktu dibuat (`formatDateTimeId` WIB), badge status berbahasa Indonesia: `Menunggu Konfirmasi`, `Dikonfirmasi`, atau `Dibatalkan`.
  - **Timeline status** dengan penanda selesai/aktif/akan datang/batal:
    1. `Pesanan dibuat` — `created_at` (WIB).
    2. `Menunggu Konfirmasi` — aktif saat `PENDING`.
    3. `Dikonfirmasi` — selesai dengan `confirmed_at` (WIB) saat `CONFIRMED`; **atau** `Dibatalkan` — state batal saat `CANCELLED`.
  - Rincian item snapshot: nama, qty + satuan, harga satuan, subtotal.
  - Total tagihan, metode pembayaran, pemenuhan (`PICKUP`/`DELIVERY`), catatan, dan pratinjau bukti bila ada.
  - Tidak menampilkan data internal (HPP, laba, alokasi batch, catatan admin).
- Tidak ada riwayat pesanan akun, peta `Live Tracking`, status `Delivered`, rating, atau tombol pesan ulang.

---

## 6. Panel Admin Mobile (`/admin/*` — Terproteksi)

### 6.1 Kerangka & Keamanan

- Semua rute `/admin/*` kecuali `/admin/login` dilindungi *auth guard*. Selama sesi belum terverifikasi, tampilkan indikator loading, **bukan** konten admin.
- **Login (`/admin/login`):**
  - Mobile: kartu putih di atas latar gradien hijau, input full-width.
  - Mode lokal: username & password. Mode Supabase: email & password.
  - Pesan error jelas; **tanpa** teks kredensial demo di layar.
  - Redirect ke `/admin` jika berhasil; jika sudah login dan membuka `/admin/login`, arahkan ke `/admin`.
- **Shell admin (`AdminShell`):**
  - Desktop (`lg+`): sidebar tetap lebar 64, menu Dashboard, Pesanan, Stok, Produk, Laporan, Pengaturan, info admin, tombol Logout.
  - Mobile (`<lg`): header sticky berisi logo/nama **Apokat-Apoket** dan tombol Logout, lalu **navigasi tab horizontal yang dapat di-scroll** (`overflow-x-auto`) untuk keenam menu.
  - Konten utama padding `16px` mobile; tombol aksi boleh wrap.
- **Modal admin (global `Modal`):**
  - Mobile: *bottom sheet* `items-end`, `rounded-t-3xl`, `max-h-[92dvh]`, lebar penuh.
  - `sm+`: dialog tengah `rounded-3xl`, `max-h-[calc(100vh-2rem)]`, lebar sesuai `maxWidth` (detail pesanan lebih lega).
  - Struktur: header `shrink-0` tetap terlihat, body `min-h-0 flex-1 overflow-y-auto overscroll-contain` sehingga **seluruh isi dapat di-scroll sampai ke atas**, termasuk data panjang.
  - Klik latar menutup modal; `role="dialog"`, `aria-modal="true"`, tombol tutup berlabel.
- **Tabel admin:** semua tabel dibungkus `overflow-x-auto rounded-2xl` dengan `min-w-[640px]`, sehingga di ponsel tabel dapat digeser horizontal tanpa merusak tata letak.
- **Form admin:** input full-width; grid 2 kolom hanya pada `sm+`; tombol aksi utama/simpan mudah dijangkau; pesan validasi dan sukses jelas.
- **Pola mobile per halaman:** kartu ringkasan satu kolom di ponsel (2 kolom `sm+`), tab/filter horizontal scroll, aksi utama di atas atau sticky, dan konfirmasi destruktif memakai modal.

### 6.2 Dashboard (`/admin`)

- Kartu metrik ringkas: omzet & jumlah transaksi hari ini/bulan berjalan, pesanan menunggu konfirmasi, total stok segar (kg), total stok frozen (pack), serta **Nilai Susut** sebagai kartu terpisah.
- Kartu peringatan FEFO: batch `ACTIVE` dengan `expiry_date` hari ini s.d. H+2, diurutkan terdekat, menampilkan sisa qty, tanggal, dan tautan ke `/admin/stok`.
- Daftar cepat pesanan `PENDING` menuju `/admin/pesanan`.

### 6.3 Pesanan (`/admin/pesanan`)

- Filter status (default `PENDING`; pilihan `CONFIRMED`, `CANCELLED`, `Semua`) dan pencarian kode/nama pelanggan.
- Daftar pesanan: kode, nama, total, metode bayar, status, waktu; tabel scroll horizontal di mobile.
- Detail pesanan dalam modal responsif:
  - Data pelanggan, pemenuhan, catatan, item & snapshot harga, total, metode, status.
  - Pratinjau bukti transfer/QRIS (dapat diperbesar).
  - Tombol **Konfirmasi / Terima** (khusus `PENDING`) menjalankan validasi & alokasi FEFO; jika stok kurang, tampilkan error dan tidak ada perubahan sebagian.
  - Tombol **Tolak / Batalkan** (khusus `PENDING`) dengan dialog konfirmasi; stok tidak disentuh.
  - Tombol **Cetak Struk** membuka pratinjau struk pelanggan; struk dan hasil cetak/PDF tidak memuat HPP, laba, atau alokasi batch.
- Struk:
  - Identitas toko (nama, alamat, telepon), kode pesanan, tanggal pesanan/konfirmasi (WIB), data pelanggan & pemenuhan, item (qty, harga satuan, subtotal), total, metode bayar, status, catatan, dan keterangan status (menunggu konfirmasi/terkonfirmasi/dibatalkan).
  - Tombol `Cetak / Simpan PDF` memicu dialog cetak browser; CSS print khusus hanya mencetak area struk (80 mm pada halaman A4 portrait).

### 6.4 Stok (`/admin/stok`)

- Kartu ringkasan stok segar, frozen, batch kritis, dan **Nilai Susut** terpisah.
- Tab horizontal scroll: **Daftar Batch**, **Stok Masuk**, **Konversi Frozen**, **Catat Susut**.
- Daftar batch (urut FEFO): filter produk & status, kolom batch code, produk, tanggal masuk, kedaluwarsa, sisa/awal, modal per satuan, status, penanda "segera busuk"/"kedaluwarsa"; tabel scroll horizontal.
- Form mobile full-width:
  - **Stok Masuk:** produk aktif, qty integer ≥ 1, modal integer ≥ 0, `received_date` (default hari ini), `expiry_date` ≥ `received_date`, batch code opsional.
  - **Konversi Frozen:** produk sumber segar, batch sumber manual (default FEFO teratas), qty kg integer, produk target frozen aktif, output pack default `2 × qty` (dapat diubah), expiry default hari ini + 90 hari (> hari ini dan > expiry sumber), catatan; pratinjau modal per pack sebelum simpan.
  - **Catat Susut:** pilih batch bersisa, qty integer 1..sisa, tanggal tidak di masa depan, alasan wajib; pratinjau `estimated_loss = qty × unit_cost` dan penanda bahwa Nilai Susut terpisah dari penjualan.

### 6.5 Produk (`/admin/produk`)

- Kartu ringkasan jumlah produk/aktif/stok.
- Tombol `+ Tambah Produk` dan daftar/tabel produk: gambar/ikon, nama, deskripsi singkat, kategori, satuan, harga, status aktif, stok tersedia, aksi edit/aktif-nonaktif/hapus; tabel scroll horizontal di mobile.
- Modal tambah/edit produk (bottom sheet mobile):
  - Nama (wajib, unik case-insensitive), kategori (`FRESH_KG` / `FROZEN_500G`; terkunci saat edit), harga integer > 0, deskripsi maks. 500 karakter, unggah gambar dengan kompresi & pratinjau, status aktif.
  - Tombol simpan full-width; pesan error validasi jelas.
- Hapus permanen hanya bila produk belum direferensikan batch/pesanan/konversi/susut; jika sudah, arahkan ke penonaktifan.

### 6.6 Laporan (`/admin/laporan`)

- Tab/segmen periode: **Harian**, **Bulanan**, **Tahunan**, **Rentang Tanggal** (default periode berjalan), dengan pemilih tanggal/bulan/tahun atau tanggal mulai–akhir.
- Kartu ringkasan: omzet, jumlah transaksi, unit terjual (kg & pack), jumlah konversi, HPP, estimasi laba kotor, dan **Nilai Susut** pada bagian terpisah.
- Tabel rincian transaksi, susut, konversi, stok saat ini; tiap tabel scroll horizontal di mobile.
- Tombol aksi wrap: **Print**, **Export Excel (.xlsx)**, **Export PDF (.pdf)** dengan status loading dan pesan error.
- Tampilan print menyembunyikan navigasi/tombol/filter (`no-print`) dan mencetak judul toko, periode, ringkasan, tabel, serta Nilai Susut terpisah.

### 6.7 Pengaturan (`/admin/pengaturan`)

- Form pengaturan toko (nama toko, alamat, telepon) dan pembayaran (bank, nomor rekening, nama pemilik, QRIS, instruksi) full-width; grid 2 kolom pada `sm+`.
- Unggah QRIS dengan kompresi + pratinjau.
- **Banner promo:** unggah beberapa gambar, pratinjau grid 1 kolom mobile / 2 kolom `sm+`, hapus per banner, indikator `n/6 banner`, tombol tambah nonaktif saat mencapai 6. Banner baru tampil di pelanggan setelah **Simpan Pengaturan**.
- Bilah simpan sticky di bawah (`sticky bottom-4`) berisi tombol Reset form (opsional) dan `Simpan Pengaturan`.
- Zona bahaya **Reset Data Demo** dengan modal konfirmasi; tersedia di mode `local` dan `supabase`, menghapus data lalu seed ulang relatif tanggal hari ini.

---

## 7. Aksesibilitas & Kualitas Tampilan

- Target sentuh tombol/tautan minimal ±44 px (CTA utama 48 px); jangan mengandalkan warna saja untuk status (sertakan label/ikon).
- Fokus terlihat (`focus-visible:ring-*`), `aria-label` pada tombol ikon, `aria-current="page"` pada navigasi aktif, dan `aria-modal`/`role="dialog"` pada modal.
- Kontras teks utama terhadap putih/latar mint memadai; teks di atas hero hijau memakai putih/mint.
- Semua angka uang/kuantitas memakai `tabular-nums`; format tanggal dan Rupiah konsisten `id-ID`.
- Halaman mobile tidak boleh menimbulkan *horizontal scroll* di luar komponen tabel yang memang dapat digeser.
- Gambar unggahan (produk, QRIS, banner, bukti) selalu dikompresi sebelum disimpan agar kuota `localStorage` aman.

---

## 8. Checklist Implementasi UI

- [x] Token warna baru & `tabular-nums` diterapkan di `app/globals.css`.
- [x] Font web `Plus Jakarta Sans` (utama) dan `Inter` (fallback) di-*self-host* lewat `next/font`, bukan CDN runtime.
- [x] Branding **Apokat-Apoket** pada metadata, header/footer, admin, login, struk fallback, dan default pengaturan.
- [x] Navigasi publik (header, footer, bottom nav) tanpa tautan Admin; navigasi header desktop/tablet aktif mulai `md`, bottom nav khusus mobile.
- [x] Header ringkas dengan pencarian `?q=` dan badge keranjang.
- [x] Bottom navigation publik 3 menu (`Katalog`, `Checkout`, `Status`) dengan safe area.
- [x] Filter pill `Semua`, `Segar (kg)`, `Frozen 500g` tersinkron ke URL (`?category=`) + pencarian di katalog.
- [x] Kartu produk dengan harga per kg/pack 500 g, stok, info kedaluwarsa, stepper integer, `Tambah`, dan kondisi `Stok habis`.
- [x] Modal/sheet detail produk dengan harga, stok, kesegaran batch, estimasi masa simpan, batas jumlah, dan `Tambah ke Keranjang`.
- [x] Keranjang di `#keranjang` dengan validasi stok dan subtotal; checkout di `/checkout`.
- [x] Stepper checkout interaktif `Data → Pembayaran → Konfirmasi` (aktif mengikuti fokus/scroll, dapat diklik); bukti wajib untuk Transfer/QRIS; `Buat Pesanan` full-width minimal 48 px.
- [x] Timeline status di `/status`; kode case-insensitive; `confirmed_at` format WIB.
- [x] Modal admin menjadi bottom sheet mobile yang dapat di-scroll penuh dengan header tetap; tabel admin scroll horizontal.
- [x] Struk pelanggan tanpa data internal (HPP/laba/alokasi batch).

---

## 9. Catatan Perbedaan Kecil Implementasi Saat Ini

Setelah penerapan target ini, **tidak ada perbedaan fungsional yang belum selaras** dengan PRD maupun referensi *FreshBasket* yang diadopsi. Keputusan implementasi berikut tetap dipertahankan karena sesuai ruang lingkup:

| Area | Implementasi saat ini |
| :--- | :--- |
| **Font web** | `Plus Jakarta Sans` dan `Inter` di-*self-host* saat build lewat `next/font` (subset Latin); browser tidak menghubungi Google Fonts saat runtime. |
| **Stepper checkout** | Berupa penanda progres interaktif dalam satu halaman vertikal (bukan wizard berpindah halaman), sesuai Bagian 5.3. |
| **Detail produk** | Modal/sheet di `/`, tanpa rute `/produk/...` terpisah. |
| **Navigasi publik** | Bottom navigation tampil pada `< md`; pada `md+` navigasi memakai header (tautan dan pencarian desktop). |
| **Navigasi admin mobile** | Header sticky dengan tab menu horizontal scroll, bukan drawer/bottom sheet. |
| **Kartu metrik admin** | Grid `sm:grid-cols-2 xl:grid-cols-4`; satu kolom penuh pada layar sangat sempit. |
| **Kontrol carousel banner** | Otomatis berganti tiap 5 detik; titik dan tombol navigasi hanya dirender bila banner lebih dari satu. |
| **Komponen badge status** | Sebagian varian memakai turunan Tailwind `amber`/`rose`/`sky` untuk kontras; token inti tetap dipakai untuk elemen utama. |
