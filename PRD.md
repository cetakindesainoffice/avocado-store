# Product Requirements Document (PRD): Apokat-Apoket

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | **Apokat-Apoket** (Web App Toko, Stok Anti-Busuk, Konversi Frozen & Pelaporan) |
| **Versi Dokumen** | v3.0 (Rebranding Apokat-Apoket + Mobile UI Adaptation + Mode Supabase + Deploy Cloudflare Pages + Cetak Struk Pelanggan) |
| **Status** | Disetujui untuk implementasi Tahap 1 (Mode Local) dan Tahap 2 (Mode Supabase + Cloudflare Pages) |
| **Lingkungan Pengembangan** | Visual Studio Code (VS Code) |
| **Strategi Data** | **Dual-Mode / Local-First**. Mode `local` memakai `localStorage`; mode `supabase` memakai PostgreSQL + Supabase Auth melalui antarmuka *repository* yang sama |
| **Target Pengguna** | Pelanggan Toko Alpukat & Admin / Pengelola Toko |
| **Bahasa UI** | Indonesia |
| **Mata Uang** | Rupiah (IDR), bilangan bulat |
| **Zona Waktu Acuan** | Asia/Jakarta (WIB, UTC+7) |

### Riwayat Revisi

| Versi | Ringkasan Perubahan |
| :--- | :--- |
| v2.0 | Draft awal MVP & presentasi |
| v2.1 | Mengunci keputusan: seed relatif tanggal pertama, FEFO, konversi default 2 pack dapat diubah, Nilai Susut berbasis modal, dasar periode laporan, CRUD produk, pengaturan toko, kriteria penerimaan, ruang lingkup Tahap 1 |
| v2.2 | Penyempurnaan storefront & admin: hapus akses Admin dari halaman pelanggan, banner promo multi-gambar yang dapat diunggah & berganti otomatis, gambar + deskripsi per produk, hapus teks akun demo di login, perbaikan modal detail pesanan yang tidak dapat discroll ke atas, dan periode laporan **rentang tanggal** |
| v2.3 | Implementasi Tahap 2: mode `supabase` (PostgreSQL JSONB state + RPC atomik + RLS + Supabase Auth email/password untuk admin), seed khusus admin, dan deploy static export ke Cloudflare Pages |
| v2.4 | Penambahan **Cetak Struk Pembayaran Pelanggan** dari modal rincian pesanan admin: pratinjau struk berisi identitas toko, data pesanan, item, total, metode & status, serta tombol cetak/simpan PDF dengan tata letak print khusus struk |
| v3.0 | **Rebranding tampilan menjadi Apokat-Apoket** + integrasi **Mobile UI Adaptation** dari `design.md`: palet hijau-putih baru, header ringkas dengan pencarian, bottom navigation publik 3 menu, filter pill, kartu produk dengan stepper & modal detail produk, stepper checkout `Data → Pembayaran → Konfirmasi`, timeline status pesanan, serta modal admin mobile yang dapat discroll. Identifier teknis lama dipertahankan untuk kompatibilitas data |

> **Dokumen ini adalah sumber kebenaran (*source of truth*) proyek.** Setiap implementasi wajib mengacu pada PRD ini. Jika ditemukan kebutuhan perubahan di tengah pengerjaan, perbarui PRD terlebih dahulu, baru ubah kode.

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**Apokat-Apoket** adalah aplikasi web untuk mengelola operasional toko alpukat yang mencakup:

1. **Katalog & Checkout Pelanggan** dengan pilihan metode pembayaran (**Transfer Bank**, **QRIS**, dan **Bayar di Toko**) serta unggah bukti transaksi untuk pembayaran non-tunai.
2. **Manajemen Stok Gudang Perishable (Anti-Busuk)** dengan satuan **kilogram (kg, bilangan bulat / tanpa desimal)** untuk alpukat segar, pemantauan **tanggal masuk & tanggal estimasi busuk**, serta **konversi stok matang berlebih menjadi Alpukat Frozen (per 500 gram / 0,5 kg)** sebelum membusuk.
3. **Alur Konfirmasi Pembayaran & Pengurangan Stok** yang terukur: stok segar/frozen baru berkurang setelah admin memverifikasi pembayaran dan mengklik **Konfirmasi / Terima Pesanan**.
4. **Pencatatan Penjualan & Laporan Periode (Harian, Bulanan, Tahunan)** dengan tampilan terpisah untuk **Nilai Susut** (barang busuk/rusak) serta ekspor laporan yang rapi ke **Excel (`.xlsx`)** dan **PDF (`.pdf`)** maupun *print-friendly*.

### 1.1 Tujuan Tahap 1

- Menghasilkan aplikasi presentasi yang **berjalan penuh secara lokal/offline** tanpa biaya langganan.
- Memastikan aturan bisnis inti (stok integer, pemotongan saat konfirmasi, FEFO, konversi, susut, laporan) berjalan benar dan teruji.
- Menyiapkan struktur data & *repository* yang siap dimigrasikan ke Supabase tanpa menulis ulang logika bisnis.

### 1.2 Ruang Lingkup Tahap 1

**Termasuk (In Scope):**

- Seluruh fitur Panel Pelanggan dan Panel Admin pada Bagian 3.
- Mode data `local` (`localStorage`) lengkap dengan seed data relatif dan tombol reset data demo.
- Ekspor Excel, ekspor PDF, dan tampilan print-friendly.
- Autentikasi admin lokal (statis via konfigurasi env) dengan *session guard*.
- Unit test logika domain dan verifikasi build.

**Tidak Termasuk (Out of Scope Tahap 1):**

- Adapter Supabase aktif (mode `supabase`), SQL migrasi, RLS, RPC atomik, dan Supabase Auth untuk admin.
- *Payment gateway* berbayar, verifikasi pembayaran otomatis, atau integrasi bank/QRIS dinamis.
- Akun/login pelanggan, keranjang lintas perangkat, notifikasi email/WhatsApp.
- Manajemen pengiriman/kurir, ongkos kirim, atau perhitungan pajak.
- Multi-admin, manajemen role/permission, atau audit log terperinci.
- Integrasi akuntansi eksternal.

### 1.3 Prinsip Dasar

- Semua nominal uang dalam **Rupiah bulat** (tanpa sen/desimal).
- Semua kuantitas stok, item pesanan, konversi, dan susut dalam **bilangan bulat positif**.
- Tanggal yang bersifat tanggal kalender (`received_date`, `expiry_date`, `new_expiry_date`) disimpan sebagai `YYYY-MM-DD` dan ditafsirkan pada zona Asia/Jakarta.
- Timestamp kejadian disimpan dalam ISO 8601 (UTC) dan ditampilkan dalam WIB.
- Tidak ada perubahan stok sebelum admin mengonfirmasi pesanan.

---

## 2. Aturan Bisnis Inti (Spesifikasi Final)

### 2.1 Satuan & Konversi Alpukat Segar ke Alpukat Frozen

- **Alpukat Segar (kategori `FRESH_KG`):** Dijual dan dicatat di stok dalam satuan **kg** (bilangan bulat positif: 1, 2, 3, ... — tidak berlaku desimal).
- **Alpukat Frozen (kategori `FROZEN_500G`):** Dijual dan dicatat di stok per **pack 500 gram (0,5 kg)**, juga bilangan bulat positif.
- **Pemantauan Masa Simpan:** Setiap *batch* stok memiliki `received_date` (tanggal masuk) dan `expiry_date` (tanggal estimasi busuk). Batch dengan `expiry_date` paling dekat harus diprioritaskan untuk dijual atau dikonversi menjadi *frozen*.
- **Status Batch & Stok Tersedia:**
  - `ACTIVE`: batch masih berlaku dan dapat dijual/dikonversi.
  - `EXPIRED`: batch yang `expiry_date`-nya sudah lewat hari ini (WIB). Batch `ACTIVE` yang melewati tanggal hari ini otomatis diperlakukan/diperbarui menjadi `EXPIRED` saat data dibaca atau dimutasi. Batch `EXPIRED` **tidak dapat dijual maupun dikonversi**, hanya dapat dicatat sebagai barang busuk (susut).
  - `CONVERTED`: batch segar yang seluruh sisanya sudah dikonversi menjadi frozen (`remaining_qty = 0`).
  - `DEPLETED`: batch non-kedaluwarsa yang sisanya habis terjual atau habis dicatat sebagai susut (`remaining_qty = 0`).
  - **Stok tersedia untuk dijual** = jumlah `remaining_qty` dari batch berstatus `ACTIVE` dan `expiry_date >= hari ini (WIB)`.
- **Konversi ke Frozen:**
  - Sumber konversi adalah **satu batch produk segar** yang `ACTIVE`, belum kedaluwarsa, dan masih memiliki sisa.
  - Input form: batch sumber, `source_qty_kg` (integer, 1 s.d. `remaining_qty` batch), `output_qty_500g` (integer ≥ 1, **default = 2 × `source_qty_kg`**, dapat diubah admin), `new_expiry_date` (**default = hari ini + 90 hari**, dapat diubah, wajib > hari ini dan > `expiry_date` batch sumber), `notes` opsional, serta produk target (hanya produk aktif kategori `FROZEN_500G`).
  - Efek konversi:
    1. `remaining_qty` batch sumber dikurangi `source_qty_kg`; status menjadi `CONVERTED` bila sisa menjadi 0, selain itu tetap `ACTIVE`.
    2. Dibuat **batch baru** untuk produk frozen target: `initial_qty = remaining_qty = output_qty_500g`, `received_date` = tanggal konversi, `expiry_date = new_expiry_date`, `status = ACTIVE`, `batch_code` otomatis unik.
    3. Modal per pack = `round((source_qty_kg × unit_cost batch sumber) / output_qty_500g)` (Rupiah bulat).
    4. Tercatat satu baris di `frozen_conversions` yang merujuk batch sumber dan batch keluaran.
  - Contoh: batch segar sisa 5 kg dengan modal Rp 18.000/kg, dikonversi 3 kg dengan output default 6 pack → batch segar sisa 2 kg; batch frozen baru 6 pack dengan modal `round(3 × 18.000 / 6) = Rp 9.000` per pack.
  - Jika admin perlu mengonversi dari batch lain, lakukan konversi terpisah (satu baris `frozen_conversions` = satu batch sumber).

### 2.2 Siklus Pesanan, Pembayaran & Pengurangan Stok

- **Metode Pembayaran:**
  - `TRANSFER` — Transfer Bank
  - `QRIS` — QRIS
  - `CASH_AT_STORE` — Bayar di Toko
- **Bukti Pembayaran:**
  - Untuk `TRANSFER` atau `QRIS`, pelanggan **wajib mengunggah bukti transaksi** saat checkout (gambar JPG/PNG/WebP, maksimum 2 MB sebelum kompresi).
  - Di kedua mode, gambar dikompresi di browser (sisi terpanjang maksimum 1280 px, JPEG kualitas 0,8, target ≤ 500 KB) lalu disimpan sebagai *data URL* pada `payment_proof_url_or_data` (di mode Supabase tersimpan di dalam state JSONB; belum memakai Supabase Storage).
  - Untuk `CASH_AT_STORE`, bukti pembayaran tidak diperlukan (nilai `null`).
- **Kapan Stok Dipotong:**
  - Saat pelanggan checkout, pesanan dibuat dengan status **`PENDING`**, stok **belum dikurangi**, dan **tidak ada reservasi stok**.
  - Stok baru berkurang saat admin memeriksa pesanan/bukti bayar dan menekan **`Konfirmasi / Terima`**.
  - Jika pesanan ditolak/dibatalkan (`CANCELLED`), stok tidak pernah terpotong.
- **Aturan Konfirmasi Pesanan (`PENDING` → `CONFIRMED`):**
  - Validasi ketersediaan stok untuk **seluruh item** lebih dulu. Jika ada satu item saja yang stok tersedianya kurang, konfirmasi **dibatalkan seluruhnya** dengan pesan kesalahan jelas; tidak ada perubahan data sebagian.
  - Alokasi stok memakai **FEFO** (lihat 2.3) per produk.
  - Untuk setiap item: buat catatan `order_item_allocations`, kurangi `remaining_qty` batch, perbarui status batch (`DEPLETED` bila sisa 0), hitung biaya aktual item, lalu isi `unit_cost_snapshot` dan `total_cost` pesanan.
  - Set status `CONFIRMED` dan isi `confirmed_at`.
- **Penolakan/Pembatalan:**
  - Hanya pesanan `PENDING` yang dapat diubah menjadi `CANCELLED`.
  - Pesanan `CONFIRMED` dan `CANCELLED` bersifat final pada MVP (tidak ada pembatalan/pengembalian stok setelah konfirmasi).
- **Kode Pesanan:** format `AVC-YYMMDD-XXXX` (XXXX alfanumerik acak, unik). Pencarian kode tidak peka huruf besar/kecil.
- **Snapshot Data:**
  - Saat checkout, item menyimpan `product_name_snapshot`, `unit_label_snapshot`, `unit_price_snapshot`, dan `subtotal = qty × unit_price_snapshot`. Perubahan nama/harga produk setelahnya tidak mengubah pesanan lama.
  - `unit_cost_snapshot` item dan `total_cost` pesanan diisi aktual saat konfirmasi (dari alokasi batch FEFO); sebelum konfirmasi nilainya 0.
  - `total_amount = Σ subtotal` dihitung saat checkout.

### 2.3 Urutan Pemotongan Stok (FEFO)

- Pemotongan stok untuk penjualan (saat konfirmasi pesanan) menggunakan **FEFO (*First Expired, First Out*)**: batch dengan `expiry_date` paling awal dipakai lebih dulu.
- Hanya batch `ACTIVE` yang belum kedaluwarsa yang dapat dialokasikan.
- Tie-breaker bila `expiry_date` sama: `received_date` lebih lama, lalu `batch_code` leksikografis.
- Jika satu item membutuhkan qty melebihi sisa satu batch, alokasi berlanjut ke batch berikutnya sesuai urutan FEFO.
- Form konversi memilih batch sumber secara manual, dengan default batch FEFO teratas dari produk segar terpilih.
- Pencatatan susut dilakukan pada batch tertentu yang dipilih admin (batch dengan sisa > 0).

### 2.4 Keamanan Akses Panel Admin

- Halaman/rute admin **tidak boleh langsung terbuka** tanpa melewati **Form Login Admin**.
- Semua rute di bawah `/admin` (kecuali `/admin/login`) dilindungi *auth guard*. Selama status sesi belum terverifikasi, konten admin tidak ditampilkan (tampilkan indikator loading, bukan konten terproteksi).
- Pada **mode presentasi lokal (Tahap 1)**:
  - Autentikasi sederhana dengan username & password statis yang dapat dikonfigurasi lewat env: `NEXT_PUBLIC_ADMIN_USERNAME` (default `admin`) dan `NEXT_PUBLIC_ADMIN_PASSWORD` (default `avocadoid123`).
  - Login yang berhasil membuat sesi yang disimpan di browser (`localStorage` dengan penanda sesi), dan tombol **Logout** menghapus sesi lalu mengarahkan ke `/admin/login`.
  - Jika sudah login dan membuka `/admin/login`, diarahkan ke `/admin`.
  - Catatan keamanan: autentikasi lokal ini hanya untuk presentasi/demo dan **bukan keamanan produksi**.
- Pada **mode produksi online (Tahap 2)**, mekanisme login diarahkan ke **Supabase Auth** dengan alur UI yang sama.
- Logout wajib tersedia di header/sidebar admin.

### 2.5 Produk & Pengaturan Toko

- **CRUD Produk (Admin):**
  - Field: `name` (wajib, unik tanpa membedakan huruf besar/kecil), `category` (`FRESH_KG` | `FROZEN_500G`), `price` (integer Rupiah > 0), `is_active`, `description` (opsional, maks. 500 karakter), dan `image_data` (opsional, data URL gambar).
  - `unit_label` diturunkan otomatis dari kategori: `FRESH_KG` → `kg`, `FROZEN_500G` → `500g`.
  - Kategori **tidak dapat diubah** setelah produk dibuat (agar konsisten dengan batch dan riwayat transaksi).
  - Produk dapat **dinonaktifkan** (`is_active = false`); produk nonaktif tidak tampil di katalog pelanggan dan tidak dapat dipilih untuk konversi, tetapi riwayat tetap utuh.
  - Produk hanya boleh **dihapus permanen** jika belum pernah direferensikan oleh batch, pesanan, konversi, atau susut. Jika sudah direferensikan, aksi hapus diganti dengan penonaktifan.
  - Perubahan harga hanya berlaku untuk pesanan baru (pesanan lama memakai snapshot). Perubahan gambar/deskripsi hanya memengaruhi tampilan katalog, bukan snapshot pesanan.
- **Pengaturan Toko (Admin):**
  - `store_name` (default "Apokat-Apoket"), `address`, `phone`, nama bank, nomor rekening, nama pemilik rekening, gambar QRIS (data URL), teks instruksi pembayaran, dan **daftar banner toko** (`banners`).
  - **Banner toko:** admin dapat mengunggah **lebih dari satu** gambar banner (JPG/PNG/WebP, dikompresi otomatis menjadi JPEG). Banner tampil di bagian atas halaman pelanggan, ukurannya menyesuaikan layar, dan berganti otomatis (slide) setiap ±5 detik. Maksimal **6 banner** agar kuota `localStorage` tetap aman. Jika daftar banner kosong, halaman pelanggan memakai hero hijau bawaan.
  - Nilai default: data rekening contoh (mis. Bank Contoh Nusantara / 1234567890 / Apokat-Apoket Demo) dan gambar QRIS placeholder statis yang dibuat offline; admin dapat menggantinya. Seed tidak mengisi banner sehingga hero bawaan tetap tampil sampai admin mengunggah banner.
  - **Migrasi branding data lama:** saat data dibaca/dinormalisasi, `store_name` lama `"Avocadoid"` dan `bank_account_holder` lama `"Avocadoid Demo"` diperbarui otomatis menjadi `"Apokat-Apoket"` dan `"Apokat-Apoket Demo"`. Nilai pengaturan kustom admin tidak diubah.
  - Info ini dipakai di halaman checkout (instruksi Transfer/QRIS), header laporan, dan storefront (banner).
- **Reset Data Demo (Mode Local):**
  - Tersedia di halaman Pengaturan Admin dengan dialog konfirmasi.
  - Menghapus seluruh data lokal lalu menjalankan seed ulang dengan tanggal relatif terhadap hari ini.

### 2.6 Pelaporan & Nilai Susut

- **Periode Laporan:** **Harian**, **Bulanan**, **Tahunan**, dan **Rentang Tanggal**, dihitung dengan batas waktu zona **Asia/Jakarta (WIB)**:
  - Harian: pilih tanggal; rentang 00:00:00–23:59:59.999 WIB pada tanggal tersebut.
  - Bulanan: pilih bulan & tahun; tanggal 1 00:00:00 WIB s.d. akhir bulan 23:59:59.999 WIB.
  - Tahunan: pilih tahun; 1 Januari 00:00:00 WIB s.d. 31 Desember 23:59:59.999 WIB.
  - Rentang Tanggal: pilih tanggal mulai dan tanggal akhir; mulai 00:00:00 WIB pada tanggal mulai s.d. 23:59:59.999 WIB pada tanggal akhir. Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
- **Dasar Pengakuan:**
  - Penjualan (omzet, jumlah transaksi, unit terjual, HPP, laba kotor) memakai pesanan `CONFIRMED` berdasarkan **`confirmed_at`**.
  - Susut memakai `waste_logs` berdasarkan **`logged_at`**.
  - Konversi memakai `frozen_conversions` berdasarkan **`converted_at`**.
  - Pesanan `PENDING`/`CANCELLED` tidak dihitung sebagai penjualan.
- **Metrik Ringkasan:**
  - Omzet = Σ `orders.total_amount` pesanan `CONFIRMED` pada periode.
  - Jumlah transaksi = banyak pesanan `CONFIRMED` pada periode.
  - Unit terjual = total qty item segar (kg) dan total qty item frozen (pack 500 g) dari pesanan `CONFIRMED`.
  - Jumlah konversi = total kg sumber yang dikonversi dan total pack 500 g yang dihasilkan.
  - HPP = Σ `orders.total_cost` pesanan `CONFIRMED` pada periode.
  - Estimasi Laba Kotor = Omzet − HPP (informasi tambahan, tidak menggantikan metrik lain).
  - **Nilai Susut** = Σ `waste_logs.estimated_loss` pada periode; `estimated_loss = qty × unit_cost batch` saat pencatatan.
- **Pemisahan Nilai Susut:**
  - **Nilai Susut wajib ditampilkan terpisah** (kartu/bagian tersendiri) dan **tidak digabung atau dikurangkan** ke dalam angka omzet/penjualan maupun laba kotor.
  - Berlaku di dashboard admin, laporan, ekspor Excel, ekspor PDF, dan tampilan print.
- **Rincian Laporan:**
  - Rincian transaksi: tanggal konfirmasi, kode pesanan, pelanggan, metode bayar, item & qty, omzet, HPP, laba kotor.
  - Rincian susut: tanggal, produk, batch, qty & satuan, alasan, Nilai Susut.
  - Rincian konversi: tanggal, produk & batch sumber, kg dikonversi, produk target, jumlah pack, tanggal kedaluwarsa baru.
  - Rincian stok saat ini: produk, batch, tanggal masuk, tanggal kedaluwarsa, sisa, status (kondisi saat laporan dibuat).
- **Cetak & Ekspor:**
  - Tombol **Print** memakai CSS `@media print` (menyembunyikan navigasi/tombol/filter, menampilkan judul toko, periode, ringkasan, dan tabel).
  - **Export Excel (`.xlsx`)** memakai SheetJS (`xlsx`) dengan sheet: `Ringkasan`, `Penjualan`, `Susut`, `Konversi`, `Stok`; header tebal, lebar kolom disesuaikan, angka Rupiah memakai format `#,##0`.
  - **Export PDF (`.pdf`)** memakai `jspdf` + `jspdf-autotable`; memuat nama toko, periode, ringkasan, tabel rincian, nomor halaman, dan Nilai Susut sebagai bagian terpisah.
  - Nama file ekspor memuat jenis laporan dan periode, mis. `laporan-harian-2026-12-17.xlsx` atau `laporan-rentang-2026-12-01-sd-2026-12-17.xlsx`.

### 2.7 Data Awal (Seed) Mode Local

- Seed dijalankan **sekali** saat penyimpanan lokal kosong. Tanggal `seeded_at` disimpan di metadata.
- **Semua tanggal seed dihitung relatif terhadap tanggal pertama app dijalankan (D = hari ini WIB)**, sehingga demo selalu relevan kapan pun dibuka.
- Seed minimal memuat:
  - **Produk:**
    - `Alpukat Segar` (`FRESH_KG`, satuan `kg`, harga contoh Rp 30.000/kg) dengan deskripsi contoh; `image_data` kosong sehingga katalog memakai ikon bawaan sampai admin mengunggah gambar.
    - `Alpukat Frozen 500 g` (`FROZEN_500G`, satuan `500g`, harga contoh Rp 22.000/pack) dengan deskripsi contoh; `image_data` kosong.
  - **Banner toko:** daftar banner seed kosong (`banners: []`) agar hero hijau bawaan tetap tampil; admin dapat menambahkan banner promo melalui Pengaturan.
  - **Batch segar** dengan variasi: minimal 1 batch sudah kedaluwarsa (mis. `expiry_date = D-1`) yang masih bersisa, 1 batch mendekati busuk (`expiry_date = D+1` atau `D+2`), 1 batch aman (`D+5`), dan 1 batch baru (`D+10`), dengan tanggal masuk dan modal bervariasi.
  - **Batch frozen** minimal 2 batch aktif dengan tanggal kedaluwarsa jauh di depan (mis. `D+45`, `D+85`) dan modal per pack realistis.
  - **Contoh pesanan:** minimal 2 pesanan `PENDING` (mis. Transfer dengan bukti gambar placeholder dan QRIS dengan bukti placeholder, serta opsional 1 Bayar di Toko) agar antrean konfirmasi dapat langsung didemokan; minimal 1 pesanan `CANCELLED`; dan beberapa pesanan `CONFIRMED` yang tersebar pada **hari ini**, hari-hari sebelumnya di bulan berjalan, serta bulan-bulan sebelumnya di tahun berjalan (agar laporan harian, bulanan, dan tahunan menampilkan data).
  - **Histori konversi** (minimal 1 pada bulan berjalan) dan **histori susut** (minimal 1 pada bulan berjalan, termasuk dari batch kedaluwarsa), dengan **Nilai Susut** yang dapat dilihat di laporan.
- **Konsistensi Seed:** `remaining_qty` setiap batch, daftar pesanan terkonfirmasi, alokasi batch, konversi, dan susut pada seed harus saling konsisten dan memenuhi seluruh invariant Bagian 5. Seed tidak boleh membuat stok minus atau `remaining_qty > initial_qty`.

### 2.8 Branding, Mobile UI & Kompatibilitas Identifier

- **Nama tampilan resmi:** **Apokat-Apoket** (dengan tanda hubung). Nama ini dipakai pada judul metadata halaman, header/footer pelanggan, panel admin, halaman login admin, struk (fallback bila nama toko kosong), README, dan dokumentasi desain.
- **Acuan visual mobile:** `design.md` — palet hijau-putih (`#F6F9F7`, `#FFFFFF`, `#1B4332`, `#2D6A4F`, `#40916C`, `#EBF7EF`, `#D8E6DC`, `#111827`, `#6B7280`, `#B45309`, `#991B1B`), tipografi Plus Jakarta Sans/Inter, kartu `rounded-2xl`, CTA minimal 48px, dan *safe area* bawah.
- **Identifier teknis yang dipertahankan (tidak di-rebranding):**
  - Prefix kode pesanan `AVC-YYMMDD-XXXX` (tetap `AVC-` agar kode lama dan format di `design.md` tetap valid).
  - Kunci penyimpanan lokal `avocadoid:v1:db`, `avocadoid:v1:session`, `avocadoid:v1:cart`.
  - Nama tabel/fungsi Supabase `avocadoid_state`, `avocadoid_admins`, dan RPC `avocadoid_*`, serta file migrasi `supabase/migrations/0001_avocadoid.sql`.
  - Nama paket `avocadoid`, proyek Cloudflare `avocado-store`, default env admin lokal `NEXT_PUBLIC_ADMIN_PASSWORD=avocadoid123`, serta antarmuka `AvocadoidRepository`.
- **Tujuan kompatibilitas:** rebranding tidak boleh menghilangkan data lokal/Supabase yang sudah ada, mengubah skema, atau memutus alur bisnis. Data lama dengan default nama toko lama dimigrasikan otomatis sesuai Bagian 2.5.

---

## 3. Fitur Utama per Panel

### 3.1 Panel Pelanggan

- **Mobile UI (mengacu `design.md`):**
  - **Header ringkas mobile:** lokasi/nama toko, kolom pencarian produk, dan ikon keranjang dengan *badge* jumlah item; **tanpa** ikon/menu Admin. Pencarian mengirim query `?q=` ke katalog dan menyaring produk berdasarkan nama/deskripsi.
  - **Navigasi bawah publik (3 menu):** `Katalog` (`/`), `Checkout` (`/checkout`), `Status` (`/status`), aktif sesuai rute, dengan *safe area* bawah dan tanpa tautan Admin.
  - **Filter pill:** `Semua`, `Segar (kg)`, `Frozen 500g`.
  - **Kartu produk mobile:** gambar/ikon, badge kategori, estimasi kedaluwarsa terdekat, nama, deskripsi singkat, harga per kg/pack, stok tersedia, kontrol jumlah integer `-`/`+`, dan tombol `Tambah`. Produk stok 0 menampilkan `Stok habis` (nonaktif).
  - **Modal/sheet detail produk:** foto penuh di atas, badge kategori, informasi kesegaran/masa simpan, deskripsi (maks. 500 karakter), stepper kuantitas integer dibatasi stok, dan tombol `Tambah ke Keranjang`.
- **Katalog Produk (`/`):**
  - **Banner toko di bagian atas:** bila admin mengunggah banner, tampilkan carousel gambar banner yang berganti otomatis (±5 detik), dengan indikator titik dan tombol navigasi. Ukuran gambar menyesuaikan lebar layar. Bila belum ada banner, tampilkan hero hijau bawaan.
  - Menampilkan produk aktif (segar per kg dan frozen per 500 g) lengkap dengan **gambar produk** (bila diunggah; jika tidak, ikon kategori), nama, **deskripsi produk**, harga, ketersediaan stok tersedia (kg/pack), serta info kesegaran (tanggal estimasi busuk terdekat dari batch tersedia).
  - Produk dengan stok tersedia 0 tetap tampil dengan label "Stok habis" dan tidak dapat ditambahkan ke keranjang.
  - Pada layar mobile, katalog ditampilkan lebih awal setelah banner/promo; bagian metrik, keunggulan, cara pesan, dan blok kepercayaan tetap tersedia setelahnya.
- **Navigasi pelanggan:** header, footer, *drawer*, dan bottom navigation halaman pelanggan **tidak menampilkan tombol/tautan Admin**. Admin mengakses panel melalui URL `/admin` secara langsung.
- **Keranjang:**
  - Menambah/mengurangi jumlah item dengan bilangan bulat (minimal 1 bila ada di keranjang), menghitung subtotal & total otomatis.
  - Jumlah tidak boleh melebihi stok tersedia saat ini; pelanggan diberi umpan balik jelas.
  - Keranjang disimpan di memori/`localStorage` browser dan divalidasi ulang saat checkout.
- **Checkout (`/checkout`):**
  - **Stepper ringkas** tiga langkah: `Data` → `Pembayaran` → `Konfirmasi`. Tombol CTA `Buat Pesanan` penuh (*full-width*) dengan tinggi minimal 48px dan radius `rounded-xl`.
  - Input data pemesan: nama (wajib), kontak (wajib), opsi pemenuhan `PICKUP` (ambil di toko) / `DELIVERY` (antar), dan catatan (alamat/catatan tambahan).
  - Pilih metode bayar: **Transfer**, **QRIS**, atau **Bayar di Toko**.
  - Jika memilih **Transfer** atau **QRIS**, tampilkan instruksi/tujuan bayar dari Pengaturan Toko (rekening atau gambar QRIS) dan kolom **unggah bukti transaksi** yang wajib; tampilkan pratinjau gambar, izinkan ganti/hapus, validasi tipe & ukuran.
  - Jika memilih **Bayar di Toko**, tidak ada kolom bukti wajib; tampilkan instruksi pembayaran di toko.
  - Validasi akhir: setiap qty integer ≥ 1, tidak melebihi stok tersedia, data wajib terisi, bukti ada untuk Transfer/QRIS.
  - Submit membuat pesanan `PENDING` (stok tidak berubah), lalu mengarahkan ke halaman status dengan kode pesanan.
- **Cek Status Pesanan (`/status`):**
  - Form input kode pesanan; dapat juga dibuka via `/status?code=AVC-...`.
  - **Timeline status visual** berbahasa Indonesia: `Menunggu Konfirmasi` (`PENDING`) → `Dikonfirmasi` (`CONFIRMED` + `confirmed_at` WIB) atau `Dibatalkan` (`CANCELLED`), dengan penanda langkah selesai/aktif/batal.
  - Menampilkan kode pesanan, tanggal dibuat, ringkasan item (nama, qty, satuan, harga, subtotal), total, metode bayar, status (`PENDING` / `CONFIRMED` / `CANCELLED`), dan waktu konfirmasi bila sudah dikonfirmasi.
  - Label status berbahasa Indonesia: Menunggu Konfirmasi / Dikonfirmasi / Dibatalkan.

### 3.2 Panel Admin

Semua halaman di bawah `/admin` kecuali login berada dalam layout terproteksi dengan navigasi (Dashboard, Pesanan, Stok, Produk, Laporan, Pengaturan) dan tombol Logout.

- **Halaman Login Admin (`/admin/login`):**
  - Form username & password; validasi kredensial lokal; pesan error jelas bila salah; redirect ke `/admin` bila berhasil.
  - **Tidak menampilkan teks akun demo/kredensial default** di bawah form. Kredensial default tetap terdokumentasi di README/env.
  - Branding halaman login dan seluruh panel admin memakai **Apokat-Apoket**.
- **Mobile Admin (ringkasan `design.md`):**
  - Login mobile tetap bersih tanpa teks kredensial demo.
  - Dashboard & antrean memakai kartu metrik ringkas, **Nilai Susut** tetap terpisah, peringatan batch FEFO H-0 s.d. H+2.
  - Modal detail pesanan tampil sebagai *bottom sheet* di layar kecil dengan tinggi maksimum ±92% viewport, area isi dapat di-*scroll* penuh termasuk ke atas, dan header modal tetap terlihat.
  - Tombol **Cetak Struk** tetap menyembunyikan data internal (HPP, laba, alokasi batch).
- **Dashboard Ringkas (`/admin`):**
  - Kartu ringkasan: omzet & jumlah transaksi (hari ini dan bulan berjalan), jumlah pesanan menunggu konfirmasi, total stok segar tersedia (kg), total stok frozen tersedia (pack 500 g), serta **Nilai Susut** (hari ini/bulan berjalan) sebagai kartu terpisah.
  - Daftar peringatan batch mendekati busuk: batch `ACTIVE` dengan `expiry_date` hari ini s.d. H+2, diurutkan dari yang paling dekat, menampilkan sisa qty, tanggal, dan tautan ke halaman Stok.
  - Tautan cepat ke antrean pesanan pending.
- **Antrean Pesanan & Konfirmasi Pembayaran (`/admin/pesanan`):**
  - Filter status (default `PENDING`; tersedia `CONFIRMED`, `CANCELLED`, dan Semua) serta pencarian kode/nama pelanggan.
  - Detail pesanan: data pelanggan, pemenuhan, catatan, item & snapshot harga, total, metode bayar, status, dan pratinjau **bukti transaksi** (gambar dapat diperbesar) untuk Transfer/QRIS.
  - **Modal detail pesanan responsif:** dialog dibatasi tinggi viewport dengan area isi yang dapat discroll sendiri dan header tetap terlihat, sehingga bagian atas detail selalu dapat dicapai baik pada layar besar maupun kecil, bahkan saat data pesanan banyak. Modal detail memakai lebar yang lebih lega di layar besar.
  - **Cetak Struk Pembayaran Pelanggan:** tombol **Cetak Struk** pada modal detail pesanan membuka pratinjau struk berformat kertas struk/A4 portrait berisi identitas toko (nama, alamat, telepon dari Pengaturan Toko), kode pesanan, tanggal pesanan/konfirmasi, data pelanggan & pemenuhan, daftar item (qty, harga satuan, subtotal), total tagihan, metode pembayaran, status pesanan, catatan, dan keterangan status (belum lunas/menunggu konfirmasi, terkonfirmasi, atau dibatalkan). Struk **tidak menampilkan data internal** (HPP, laba kotor, alokasi batch). Tombol **Cetak / Simpan PDF** memanggil dialog cetak browser dengan CSS print khusus yang hanya mencetak area struk; tersedia di kedua mode data (`local` dan `supabase`) dan untuk semua status pesanan.
  - Tombol **Konfirmasi / Terima** (hanya untuk `PENDING`): menjalankan alokasi FEFO & validasi stok; bila gagal tampilkan alasan tanpa mengubah data; bila sukses perbarui status, `confirmed_at`, alokasi, dan stok.
  - Tombol **Tolak / Batalkan** (hanya untuk `PENDING`): ubah ke `CANCELLED` tanpa menyentuh stok, dengan konfirmasi dialog.
- **Manajemen Stok & Konversi Frozen (`/admin/stok`):**
  - Daftar batch (urut FEFO/kedaluwarsa terdekat) dengan filter produk & status; tampilkan batch code, produk, tanggal masuk, tanggal kedaluwarsa, sisa/awal, modal per satuan, status, dan penanda "segera busuk"/"kedaluwarsa".
  - **Form Stok Masuk:** pilih produk aktif, qty awal (integer ≥ 1; kg untuk fresh, pack untuk frozen), modal per satuan (integer ≥ 0), `received_date` (default hari ini), `expiry_date` (wajib ≥ `received_date`), batch code (opsional; otomatis bila kosong, unik). Menambah batch `ACTIVE` (atau `EXPIRED` bila tanggal kedaluwarsa sudah lewat).
  - **Form Konversi ke Alpukat Frozen:** sesuai aturan 2.1 (produk sumber segar, batch sumber, qty kg, produk target frozen aktif, output pack default 2× qty, expiry default hari ini + 90 hari, catatan). Tampilkan pratinjau hasil hitung modal per pack sebelum simpan.
  - **Form Catat Barang Busuk (Susut):** pilih produk & batch dengan sisa > 0, qty integer (1 s.d. sisa batch), tanggal kejadian (default hari ini, tidak boleh di masa depan), alasan (wajib). Efek: kurangi `remaining_qty`, tambah `waste_logs` dengan `estimated_loss = qty × unit_cost batch`, perbarui status batch sesuai 2.1/2.3 (menjadi `EXPIRED` untuk batch kedaluwarsa atau `DEPLETED` bila sisa 0 pada batch non-kedaluwarsa).
- **Manajemen Produk (`/admin/produk`):**
  - Tabel produk (nama, gambar/ikon, kategori, satuan, harga, status aktif, stok tersedia); form tambah/edit produk dengan **unggah gambar** (dikompresi otomatis) dan **deskripsi produk**; aksi aktif/nonaktif; hapus permanen hanya jika belum direferensikan.
- **Laporan Penjualan & Stok (`/admin/laporan`):**
  - Tab/segmen periode **Harian / Bulanan / Tahunan / Rentang Tanggal** dengan pemilih tanggal/bulan/tahun atau tanggal mulai–akhir (default periode berjalan).
  - Ringkasan omzet, jumlah transaksi, unit terjual (kg & pack), jumlah konversi frozen, HPP, estimasi laba kotor, dan **Nilai Susut** yang terpisah.
  - Tabel rincian transaksi, susut, konversi, dan stok saat ini.
  - Tombol **Print**, **Export Excel (`.xlsx`)**, dan **Export PDF (`.pdf`)**.
- **Pengaturan (`/admin/pengaturan`):**
  - Form pengaturan toko & pembayaran (bagian 2.5) dengan validasi dan pratinjau QRIS.
  - **Kelola banner toko:** unggah beberapa gambar sekaligus, pratinjau, hapus, dan simpan; banner langsung tampil di carousel halaman pelanggan.
  - Tombol **Reset Data Demo** dengan dialog konfirmasi (berlaku di mode `local` dan `supabase`).

### 3.3 Daftar Rute

| Rute | Akses | Keterangan |
| :--- | :--- | :--- |
| `/` | Publik | Katalog & keranjang |
| `/checkout` | Publik | Form pemesanan & pembayaran |
| `/status` | Publik | Cek status pesanan (mendukung `?code=`) |
| `/admin/login` | Publik (redirect bila sudah login) | Login admin |
| `/admin` | Admin | Dashboard |
| `/admin/pesanan` | Admin | Antrean & detail pesanan |
| `/admin/stok` | Admin | Batch, stok masuk, konversi, susut |
| `/admin/produk` | Admin | CRUD produk |
| `/admin/laporan` | Admin | Laporan & ekspor |
| `/admin/pengaturan` | Admin | Pengaturan toko & reset data demo |

---

## 4. Arsitektur Teknis & Strategi Dual-Mode

- **Stack Utama:** **Next.js (App Router) + TypeScript + Tailwind CSS**, dikembangkan di **VS Code** tanpa biaya langganan.
- **Pustaka Wajib:** `xlsx` (SheetJS) untuk Excel, `jspdf` + `jspdf-autotable` untuk PDF, dan `vitest` untuk unit test domain.
- **Pustaka Tahap 2:** `@supabase/supabase-js` (mode `supabase`) dan `wrangler` (deploy Cloudflare Pages).
- **Ekspor Excel & PDF di Frontend/App:**
  - Excel (`.xlsx`): disusun client-side dengan header, kolom angka/rupiah, dan ringkasan rapi (lihat 2.6).
  - PDF (`.pdf`) & Print: `jspdf` + `jspdf-autotable` dan CSS `@media print`.
- **Pemisahan Lapisan Data (*Repository Pattern*):**
  - **Mode Presentasi (`NEXT_PUBLIC_DATA_MODE=local`, default):** data disimpan di `localStorage` browser dengan kunci berversi `avocadoid:v1:db` (dipertahankan untuk kompatibilitas data) dan seed data awal. Berjalan penuh tanpa internet/database online. Kuota/error penyimpanan ditangani dengan pesan yang jelas.
  - **Mode Produksi Online (`NEXT_PUBLIC_DATA_MODE=supabase`):** memakai Supabase PostgreSQL dan Supabase Auth. Antarmuka repository yang sama diimplementasikan ulang tanpa mengubah komponen UI maupun logika domain. Tabel `avocadoid_state` (JSONB + `version`) menyimpan state toko; akses tabel langsung ditutup RLS dan seluruh akses melalui RPC. RPC publik hanya membuka katalog aktif, pencarian satu pesanan berdasarkan kode, dan pembuatan pesanan `PENDING` dengan validasi harga/stok di server. RPC admin mensyaratkan Supabase Auth + keanggotaan `avocadoid_admins`, dan mutasi disimpan atomik dengan *optimistic locking*.
  - **Hosting:** build static export (`NEXT_STATIC_EXPORT=1`) ke `out/` lalu deploy ke Cloudflare Pages (`avocado-store`). Env `NEXT_PUBLIC_*` di-*inline* saat build.
- **Struktur Folder yang Disarankan:**
  - `app/` — rute pelanggan & admin (route group).
  - `components/` — komponen UI bersama (layout admin, form, tabel, dialog, dll.).
  - `lib/domain/` — tipe data, validasi integer, uang/tanggal, FEFO, pesanan, konversi, susut, laporan (fungsi murni, tanpa akses browser).
  - `lib/data/` — antarmuka repository (`repository.ts`), implementasi `local/`, pemilih mode (`index.ts`).
  - `lib/export/` — pembuat Excel & PDF.
  - `lib/seed.ts` — data awal relatif.
  - `tests/` — unit test domain.
- **Manajemen State UI:**
  - Semua operasi data melalui repository (async) agar kompatibel dengan Supabase.
  - Setelah mutasi, tampilan memuat ulang data terkait (bisa via context/hook ringan) tanpa perlu pustaka state eksternal.
  - Keranjang pelanggan dikelola di client context + `localStorage`.

---

## 5. Rancangan Skema Data Utama

Semua kuantitas stok/transaksi bertipe integer; semua nominal Rupiah bertipe integer; tanggal kalender `YYYY-MM-DD`; timestamp ISO 8601 UTC.

### 5.1 `products`
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `name` | string | Wajib, unik (case-insensitive), trim |
| `category` | `'FRESH_KG' \| 'FROZEN_500G'` | Wajib; tidak dapat diubah setelah dibuat |
| `unit_label` | `'kg' \| '500g'` | Diturunkan dari kategori |
| `price` | integer | Rupiah, > 0 |
| `description` | string | Opsional, trim, maks. 500 karakter |
| `image_data` | string | Opsional; data URL gambar (JPG/PNG/WebP terkompresi) atau string kosong |
| `is_active` | boolean | Default `true` |
| `created_at`, `updated_at` | string (ISO) | Otomatis |

### 5.2 `stock_batches`
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `product_id` | string | Referensi `products.id` |
| `batch_code` | string | Unik |
| `received_date` | string `YYYY-MM-DD` | Wajib |
| `expiry_date` | string `YYYY-MM-DD` | Wajib, ≥ `received_date` |
| `initial_qty` | integer | ≥ 1 |
| `remaining_qty` | integer | 0 s.d. `initial_qty` |
| `unit_cost` | integer | Rupiah per satuan (kg untuk fresh, pack untuk frozen), ≥ 0 |
| `status` | `'ACTIVE' \| 'CONVERTED' \| 'DEPLETED' \| 'EXPIRED'` | Lihat aturan status 2.1 |
| `created_at` | string (ISO) | Otomatis |

**Invariant:** `0 ≤ remaining_qty ≤ initial_qty`; batch `CONVERTED`/`DEPLETED` memiliki `remaining_qty = 0`; batch `EXPIRED` tidak dialokasikan untuk penjualan/konversi.

### 5.3 `frozen_conversions`
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `source_batch_id` | string | Referensi batch segar sumber |
| `source_product_id` | string | Referensi produk segar |
| `source_qty_kg` | integer | ≥ 1, ≤ sisa batch sumber saat konversi |
| `target_product_id` | string | Produk aktif `FROZEN_500G` |
| `output_qty_500g` | integer | ≥ 1 (default 2 × `source_qty_kg`) |
| `output_batch_id` | string | Referensi batch frozen yang dihasilkan |
| `new_expiry_date` | string `YYYY-MM-DD` | > tanggal konversi dan > `expiry_date` batch sumber |
| `converted_at` | string (ISO) | Waktu konversi |
| `notes` | string \| null | Opsional |

### 5.4 `orders` & `order_items`
**`orders`:**
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `order_code` | string | Unik, format `AVC-YYMMDD-XXXX` |
| `customer_name` | string | Wajib |
| `customer_contact` | string | Wajib |
| `fulfillment_type` | `'PICKUP' \| 'DELIVERY'` | Wajib |
| `notes` | string \| null | Alamat/catatan tambahan |
| `payment_method` | `'TRANSFER' \| 'QRIS' \| 'CASH_AT_STORE'` | Wajib |
| `payment_proof_url_or_data` | string \| null | Wajib untuk TRANSFER/QRIS; data URL (lokal) atau URL Storage (Supabase) |
| `status` | `'PENDING' \| 'CONFIRMED' \| 'CANCELLED'` | Default `PENDING` |
| `total_amount` | integer | Rupiah, Σ subtotal item |
| `total_cost` | integer | Rupiah, 0 saat `PENDING`; HPP aktual saat `CONFIRMED` |
| `created_at` | string (ISO) | Otomatis |
| `confirmed_at` | string (ISO) \| null | Diisi saat `CONFIRMED` |

**`order_items`:**
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `order_id` | string | Referensi `orders.id` |
| `product_id` | string | Referensi `products.id` |
| `product_name_snapshot` | string | Nama saat checkout |
| `unit_label_snapshot` | `'kg' \| '500g'` | Satuan saat checkout |
| `qty` | integer | ≥ 1 |
| `unit_price_snapshot` | integer | Rupiah saat checkout |
| `unit_cost_snapshot` | integer | 0 saat `PENDING`; modal rata-rata tertimbang aktual saat `CONFIRMED` |
| `subtotal` | integer | `qty × unit_price_snapshot` |

**`order_item_allocations` (tambahan untuk audit FEFO):**
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `order_item_id` | string | Referensi `order_items.id` |
| `batch_id` | string | Referensi batch yang dipotong |
| `qty` | integer | ≥ 1; Σ qty per item = `order_items.qty` |
| `unit_cost` | integer | Modal per satuan batch saat dipotong |

**Invariant:** `Σ(qty × unit_cost)` alokasi per item = biaya aktual item; `orders.total_cost = Σ` biaya aktual seluruh item; `unit_cost_snapshot` item = `round(Σ(qty × unit_cost) / qty item)`.

### 5.5 `waste_logs`
| Field | Tipe | Aturan |
| :--- | :--- | :--- |
| `id` | string | Unik |
| `product_id` | string | Referensi `products.id` |
| `batch_id` | string | Referensi batch dengan sisa > 0 saat dicatat |
| `qty` | integer | ≥ 1, ≤ sisa batch saat dicatat |
| `unit_label` | `'kg' \| '500g'` | Mengikuti produk |
| `reason` | string | Wajib |
| `estimated_loss` | integer | Rupiah = `qty × unit_cost batch` saat dicatat |
| `logged_at` | string (ISO) | Tanggal kejadian (tidak boleh di masa depan) + waktu pencatatan |

### 5.6 `settings` & Metadata Lokal
- **`settings` (satu baris):** `id` (`'store'`), `store_name`, `address`, `phone`, `bank_name`, `bank_account_number`, `bank_account_holder`, `qris_image_data` (string data URL), `payment_instructions`, `banners` (array `{ id, image_data }`, maks. 6, data URL gambar), `updated_at`.
- **Metadata penyimpanan lokal:** `schema_version`, `seeded_at`, serta penanda sesi admin (kunci terpisah). Data lama yang belum memiliki `description`, `image_data`, atau `banners` dinormalisasi otomatis dengan nilai aman (`''`/array kosong) saat dibaca.

---

## 6. Panduan Kerja untuk AI / Coding Assistant di VS Code

1. **Berpatokan pada PRD:** Implementasikan sesuai dokumen ini. Jangan menambah/mengubah aturan bisnis sepihak; bila perlu perubahan, usulkan dan perbarui PRD lebih dulu.
2. **Hormati Aturan Satuan:** Kuantitas produk segar (`kg`) dan *frozen* (`500 g`) selalu bilangan bulat. Validasi di form dan di lapisan domain; tolak input desimal.
3. **Jangan Potong Stok Saat Checkout:** Pesanan baru selalu `PENDING` tanpa mengurangi stok dan tanpa reservasi. Kurangi stok hanya saat admin mengonfirmasi pesanan, dengan validasi seluruh item dan alokasi FEFO; batalkan seluruh konfirmasi bila stok kurang.
4. **Wajib Login Admin:** Lindungi semua rute `/admin` (kecuali login) dengan auth guard; jangan tampilkan konten terproteksi sebelum sesi terverifikasi.
5. **Pisahkan Nilai Susut:** `estimated_loss` dihitung dari modal (`qty × unit_cost`) dan ditampilkan sebagai **Nilai Susut** terpisah di dashboard, laporan, ekspor, dan print. Jangan mencampurnya ke omzet/laba kotor.
6. **Jaga Dual-Mode Tetap Jalan:** Semua akses data melalui antarmuka repository. Tahap 1 hanya mengimplementasikan adapter `local`; jangan menaruh akses `localStorage` langsung di komponen UI atau logika domain.
7. **Gunakan FEFO:** Alokasi penjualan dan default batch sumber konversi mengikuti urutan `expiry_date` terdekat.
8. **Waktu & Muka Uang:** Gunakan Asia/Jakarta untuk batas periode dan tanggal kalender; tampilkan Rupiah dengan format `id-ID`; simpan nominal sebagai integer.
9. **Snapshot vs Data Hidup:** Jangan membaca harga/nama produk terkini untuk pesanan lama; gunakan snapshot di `order_items`.
10. **Kualitas:** Setiap logika domain baru wajib memiliki unit test; jalankan typecheck, test, dan build sebelum menyatakan tugas selesai.

---

## 7. Alur Pembuatan di VS Code (Langkah demi Langkah)

**Tahap 1 — MVP Mode Local (wajib selesai):**

1. **Setup Proyek di VS Code:** Inisialisasi proyek Next.js (App Router) + TypeScript + Tailwind, pasang `xlsx`, `jspdf`, `jspdf-autotable`, dan `vitest`; siapkan struktur folder Bagian 4.
2. **Domain & Logika Bisnis:** Buat tipe data, validasi integer, format uang/tanggal WIB, FEFO, siklus pesanan, konversi, susut, agregator laporan harian/bulanan/tahunan dengan pemisahan Nilai Susut, serta unit test-nya.
3. **Repository Lokal, Seed & Auth:** Implementasikan antarmuka repository + adapter `local` (`localStorage` berversi), seed relatif [Bagian 2.7], reset demo, serta session guard admin [Bagian 2.4].
4. **Panel Pelanggan:** Banner promo, katalog bergambar + deskripsi, keranjang, checkout (Transfer/QRIS/Bayar di Toko + unggah/kompresi bukti), dan halaman cek status pesanan.
5. **Panel Admin:** Dashboard, antrean pesanan + pratinjau bukti + konfirmasi/tolak (modal responsif) + cetak struk pelanggan, manajemen stok (stok masuk, konversi frozen, catat barang busuk), CRUD produk bergambar + deskripsi, pengaturan toko + banner + reset demo.
6. **Modul Laporan & Ekspor:** Laporan harian/bulanan/tahunan/rentang tanggal, pemisahan Nilai Susut, tombol Print, Export Excel, Export PDF.
7. **Verifikasi & Dokumentasi:** Jalankan unit test, `tsc --noEmit`, `npm run build`, smoke test alur utama; tulis README (cara jalan, kredensial default, env, aturan bisnis, batasan mode local).

**Tahap 2 — Mode Supabase & Deploy Cloudflare Pages (selesai):**

8. Buat proyek Supabase, jalankan `supabase/migrations/0001_avocadoid.sql` (tabel `avocadoid_state` JSONB, `avocadoid_admins`, RLS, RPC publik/admin), dan buat akun admin di Supabase Auth yang didaftarkan ke `avocadoid_admins`.
9. Implementasikan `SupabaseRepository` untuk antarmuka repository yang sama (`auth`, `storefront`, produk, stok, pesanan, laporan, pengaturan, reset demo), dengan RPC publik terbatas, RPC admin *optimistic locking*, dan seed hanya oleh admin.
10. Aktifkan `NEXT_PUBLIC_DATA_MODE=supabase` melalui `.env.local`, build static export (`npm run build:cloudflare`), deploy ke Cloudflare Pages (`npm run deploy:cloudflare`), lalu verifikasi login admin, katalog, checkout, status, panel admin, laporan, dan ekspor.

---

## 8. Kriteria Penerimaan (Definition of Done Tahap 1)

- [ ] Aplikasi berjalan penuh dengan `NEXT_PUBLIC_DATA_MODE=local` tanpa koneksi internet/database.
- [ ] Semua input kuantitas menolak angka desimal/nol/negatif; semua harga & modal berupa integer Rupiah.
- [ ] Checkout membuat pesanan `PENDING` tanpa mengubah stok; bukti wajib untuk Transfer/QRIS dan tidak wajib untuk Bayar di Toko.
- [ ] Konfirmasi admin mengurangi stok dengan FEFO, mengisi `confirmed_at`, alokasi batch, dan HPP aktual; stok kurang memblokir seluruh konfirmasi tanpa perubahan sebagian.
- [ ] Pembatalan pesanan `PENDING` tidak menyentuh stok; pesanan `CONFIRMED`/`CANCELLED` tidak dapat diubah lagi.
- [ ] Semua rute `/admin/*` (kecuali login) tidak dapat diakses tanpa sesi; logout menghapus sesi; kredensial default terdokumentasi.
- [ ] Stok masuk, konversi frozen (default 2 pack/kg, dapat diubah; modal per pack terhitung; batch frozen baru terbentuk), dan catat susut (Nilai Susut = qty × modal) berjalan sesuai aturan.
- [ ] Batch kedaluwarsa otomatis berstatus `EXPIRED`, tidak dapat dijual/dikonversi, dan muncul di peringatan.
- [ ] CRUD produk lengkap dengan aturan kategori tidak dapat diubah, penonaktifan, dan larangan hapus permanen bila sudah direferensikan; produk mendukung gambar & deskripsi yang tampil di katalog.
- [ ] Halaman pelanggan tidak menampilkan tombol/tautan Admin; banner promo multi-gambar dapat diunggah admin dan berganti otomatis; login admin tidak menampilkan teks akun demo.
- [ ] Modal detail pesanan dapat discroll sampai bagian atas pada layar besar maupun kecil, termasuk saat data banyak.
- [ ] Modal detail pesanan menyediakan **Cetak Struk** pelanggan dengan pratinjau dan hasil cetak/PDF bersih (hanya struk, tanpa data internal HPP/laba/alokasi batch) yang memuat identitas toko, data pesanan, item, total, metode, dan status.
- [ ] Laporan harian/bulanan/tahunan/rentang tanggal memakai batas WIB dan dasar tanggal yang ditetapkan; Nilai Susut tampil terpisah di dashboard, laporan, Excel, PDF, dan print.
- [ ] Tombol Print, Export Excel (`.xlsx`), dan Export PDF (`.pdf`) menghasilkan keluaran rapi yang dapat dibuka.
- [ ] Seed relatif tanggal pertama memuat produk, batch (kedaluwarsa/mendekati busuk/aman), pesanan pending/terkonfirmasi/batal, konversi, dan susut yang konsisten; Reset Data Demo berfungsi.
- [ ] Unit test domain lulus, `tsc --noEmit` bersih, dan `npm run build` berhasil.
- [ ] UI berbahasa Indonesia, responsif, dan format Rupiah/tanggal sesuai `id-ID`.
- [ ] Branding tampilan konsisten memakai **Apokat-Apoket** (metadata, header/footer, login/admin, struk fallback, default pengaturan toko) tanpa mengubah identifier teknis lama dan tanpa merusak data tersimpan.
- [ ] UI mobile mengikuti `design.md`: palet hijau-putih baru, header ringkas + pencarian + badge keranjang, bottom navigation publik 3 menu tanpa Admin, filter pill, kartu produk dengan stepper integer, modal/sheet detail produk, stepper checkout `Data → Pembayaran → Konfirmasi`, timeline status, dan modal admin mobile yang dapat discroll.

**Tambahan Kriteria Penerimaan Tahap 2 (Mode Supabase + Cloudflare Pages):**

- [ ] Migrasi `supabase/migrations/0001_avocadoid.sql` berjalan bersih; akses langsung tabel ditutup RLS; hanya RPC yang dapat diakses.
- [ ] Pelanggan anonim hanya dapat membaca katalog aktif/pengaturan, mencari pesanan berdasarkan kode, dan membuat pesanan `PENDING` (harga/stok divalidasi di server) tanpa akses ke data admin.
- [ ] Login admin memakai Supabase Auth email/password dan hanya akun di `avocadoid_admins` yang diterima; tidak ada password admin di bundle frontend.
- [ ] Mutasi admin tersimpan atomik dengan *optimistic locking*; bentrok versi ditangani dengan mengulang dari state terbaru.
- [ ] Seed awal hanya dapat dipicu admin saat state kosong; pengunjung publik tidak dapat melakukan bootstrap.
- [ ] Static export Cloudflare Pages (`out/`) memuat seluruh rute, login admin, katalog, checkout, status, panel admin, laporan, dan ekspor dengan data dari Supabase.

---

## 9. Risiko & Catatan Implementasi

- **Kuota `localStorage` (±5 MB):** terutama dari bukti bayar, gambar produk, dan banner. Mitigasi: kompresi gambar (target ≤ 500 KB per gambar), validasi ukuran, batas maks. 6 banner, dan penanganan error kuota dengan pesan yang meminta admin menghapus banner/gambar atau menggunakan Reset Data Demo. Data hanya tersimpan di browser perangkat yang dipakai.
- **Keamanan lokal:** kredensial admin statis di env client hanya untuk demo; mode produksi wajib memakai Supabase Auth.
- **Konsistensi tanggal:** gunakan helper terpusat untuk "hari ini WIB" (`YYYY-MM-DD`) dan batas periode; hindari `new Date()` langsung di komponen.
- **Pustaka ekspor:** `xlsx`, `jspdf`, dan `jspdf-autotable` dijalankan di client; muat secara dinamis saat tombol ekspor ditekan agar halaman tetap ringan.
- **Seed relatif:** jangan menyimpan tanggal absolut di kode seed; selalu hitung dari D. Gunakan Reset Data Demo bila ingin menyegarkan data presentasi.
- **Supabase — batasan implementasi:** mode `supabase` menyimpan seluruh state pada satu baris JSONB (termasuk gambar sebagai data URL) dan membaca/menulis state penuh untuk operasi admin; sesuai skala MVP satu toko. Untuk data besar di masa depan, normalisasi tabel/Storage dapat ditambahkan di belakang antarmuka repository.
