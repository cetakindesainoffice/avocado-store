# Supabase — Mode Produksi Online

Mode `supabase` menyimpan seluruh data toko di PostgreSQL Supabase dan memakai
Supabase Auth (email + password) untuk admin. Browser hanya memakai URL proyek
dan **anon key**; tidak ada service role key di frontend.

## 1. Buat proyek dan terapkan skema

1. Buat proyek di [Supabase Dashboard](https://supabase.com/dashboard).
2. Buka **SQL Editor**, tempel seluruh isi
   [`migrations/0001_avocadoid.sql`](./migrations/0001_avocadoid.sql), lalu
   jalankan. Skrip aman dijalankan ulang (kecuali `create table` yang memakai
   `if not exists` dan fungsi yang memakai `create or replace`).
3. Skema membuat:
   - `public.avocadoid_state` — satu baris state toko (`id = 'default'`) berisi
     JSONB seluruh data + `version` untuk *optimistic locking*.
   - `public.avocadoid_admins` — daftar akun Supabase Auth yang boleh menjadi admin.
   - RPC `avocadoid_bootstrap`, `avocadoid_public_catalog`,
     `avocadoid_public_order`, `avocadoid_create_order`,
     `avocadoid_admin_state`, `avocadoid_admin_apply`, `avocadoid_is_admin`.
   - RLS aktif dan akses tabel langsung dicabut; semua akses lewat RPC.

## 2. Buat akun admin

1. Buka **Authentication → Users → Add user** (atau Sign up), isi email dan
   password, lalu pastikan user dikonfirmasi (centang *Auto Confirm User*).
2. Salin UUID user, lalu jalankan di SQL Editor:

```sql
insert into public.avocadoid_admins (user_id)
values ('<UUID-USER-ADMIN>')
on conflict (user_id) do nothing;
```

Atau langsung berdasarkan email:

```sql
insert into public.avocadoid_admins (user_id)
select id from auth.users where email = 'admin@tokokamu.com'
on conflict (user_id) do nothing;
```

Hapus baris dari `avocadoid_admins` untuk mencabut akses admin.

## 3. Isi `.env.local`

Buka **Project Settings → API** (atau halaman *Connect*), ambil Project URL dan
publishable key (proyek baru: `sb_publishable_...`) atau anon/public key (proyek
lama), lalu isi `.env.local` di akar proyek:

```env
NEXT_PUBLIC_DATA_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
# atau untuk proyek lama:
# NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-public-key>
```

Jangan pernah memakai secret/service role key di variabel `NEXT_PUBLIC_*`
(secret key cukup disimpan lokal sebagai `SUPABASE_SECRET_KEY` dan tidak dipakai
frontend).

## 4. Inisialisasi data awal

Setelah build/deploy, buka `/admin/login` dan masuk dengan akun admin tadi.
Dashboard admin akan otomatis memanggil `avocadoid_bootstrap` untuk mengisi seed
relatif hari ini bila database masih kosong. Pengunjung publik tidak dapat
memicu seed sebelum admin login.

## 5. Cara kerja keamanan

- **Publik (anon):** hanya bisa membaca katalog aktif + pengaturan toko,
  mencari satu pesanan berdasarkan kode, dan membuat pesanan `PENDING`.
  Pembuatan pesanan menghitung harga, total, dan ketersediaan stok di server
  berdasarkan state terkini; stok tidak dipotong sebelum admin konfirmasi.
- **Admin:** wajib login Supabase Auth dan terdaftar di `avocadoid_admins`.
  Mutasi tetap memakai logika domain di client, lalu disimpan atomik lewat
  `avocadoid_admin_apply` dengan pengecekan `version`; bila bentrok, operasi
  diulang dari state terbaru.
- **Gambar** (bukti bayar, produk, QRIS, banner) disimpan sebagai data URL di
  JSONB state, belum memakai Supabase Storage. Kompresi di browser membatasi
  ukuran tiap gambar.

## 6. Reset data demo

Tombol **Reset Data Demo** di `/admin/pengaturan` (mode Supabase) menimpa state
toko dengan seed baru relatif hari ini melalui RPC admin. Keranjang lokal
pelanggan di browser admin dikosongkan; pelanggan lain perlu memuat ulang.
