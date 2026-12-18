-- Avocadoid Tahap 2 — Supabase schema, keamanan RLS, dan RPC atomik.
-- Jalankan seluruh berkas ini sekali di Supabase SQL Editor (atau lewat CLI).
-- Setelah itu daftarkan akun admin yang dibuat di Authentication > Users:
--   insert into public.avocadoid_admins (user_id)
--   select id from auth.users where email = 'admin@contoh.com'
--   on conflict (user_id) do nothing;

create table if not exists public.avocadoid_state (
  id text primary key check (id = 'default'),
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.avocadoid_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Tidak ada akses tabel langsung untuk anon/authenticated; semua akses lewat RPC.
alter table public.avocadoid_state enable row level security;
alter table public.avocadoid_admins enable row level security;
revoke all on table public.avocadoid_state from public, anon, authenticated;
revoke all on table public.avocadoid_admins from public, anon, authenticated;

create or replace function public.avocadoid_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.avocadoid_admins
    where user_id = auth.uid()
  );
$$;

-- Inisialisasi data awal (seed) hanya admin dan hanya bila baris state belum ada.
create or replace function public.avocadoid_bootstrap(p_seed jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version bigint;
begin
  if not public.avocadoid_is_admin() then
    raise exception 'Hanya admin yang dapat menginisialisasi data toko.' using errcode = '42501';
  end if;
  if p_seed is null
     or jsonb_typeof(p_seed) <> 'object'
     or jsonb_typeof(p_seed->'products') <> 'array'
     or jsonb_typeof(p_seed->'stock_batches') <> 'array'
     or jsonb_typeof(p_seed->'frozen_conversions') <> 'array'
     or jsonb_typeof(p_seed->'orders') <> 'array'
     or jsonb_typeof(p_seed->'order_items') <> 'array'
     or jsonb_typeof(p_seed->'order_item_allocations') <> 'array'
     or jsonb_typeof(p_seed->'waste_logs') <> 'array'
     or jsonb_typeof(p_seed->'settings') <> 'object' then
    raise exception 'Seed data toko tidak valid.';
  end if;

  insert into public.avocadoid_state (id, data)
  values ('default', p_seed)
  on conflict (id) do nothing;

  select version into v_version
  from public.avocadoid_state
  where id = 'default';

  return v_version;
end;
$$;

-- Katalog publik: hanya produk aktif, batch yang mungkin dapat dijual, dan
-- pengaturan toko. Tidak pernah mengembalikan pesanan/data pelanggan lain.
create or replace function public.avocadoid_public_catalog()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.data is null then null
    else jsonb_build_object(
      'products', coalesce((
        select jsonb_agg(p)
        from jsonb_array_elements(coalesce(s.data->'products', '[]'::jsonb)) as t(p)
        where coalesce((p->>'is_active')::boolean, false)
      ), '[]'::jsonb),
      'stock_batches', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', b->>'id',
          'product_id', b->>'product_id',
          'remaining_qty', b->'remaining_qty',
          'expiry_date', b->>'expiry_date',
          'status', b->>'status'
        ))
        from jsonb_array_elements(coalesce(s.data->'stock_batches', '[]'::jsonb)) as t(b)
        where b->>'status' = 'ACTIVE'
          and coalesce((b->>'remaining_qty')::int, 0) > 0
      ), '[]'::jsonb),
      'settings', s.data->'settings'
    )
  end
  from public.avocadoid_state s
  where s.id = 'default';
$$;

-- Pelacakan pesanan publik berdasarkan kode (tanpa membuka daftar pesanan).
create or replace function public.avocadoid_public_order(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select o.ord || jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(i.item)
      from jsonb_array_elements(coalesce(s.data->'order_items', '[]'::jsonb)) as i(item)
      where i.item->>'order_id' = o.ord->>'id'
    ), '[]'::jsonb),
    'allocations', coalesce((
      select jsonb_agg(
        a.alloc || jsonb_build_object(
          'batch_code', coalesce(b.batch->>'batch_code', '-')
        )
      )
      from jsonb_array_elements(coalesce(s.data->'order_item_allocations', '[]'::jsonb)) as a(alloc)
      join jsonb_array_elements(coalesce(s.data->'order_items', '[]'::jsonb)) as i(item)
        on i.item->>'id' = a.alloc->>'order_item_id'
      left join jsonb_array_elements(coalesce(s.data->'stock_batches', '[]'::jsonb)) as b(batch)
        on b.batch->>'id' = a.alloc->>'batch_id'
      where i.item->>'order_id' = o.ord->>'id'
    ), '[]'::jsonb)
  )
  from public.avocadoid_state s
  cross join lateral (
    select t.ord
    from jsonb_array_elements(coalesce(s.data->'orders', '[]'::jsonb)) as t(ord)
    where upper(t.ord->>'order_code') = upper(btrim(coalesce(p_code, '')))
    limit 1
  ) as o
  where s.id = 'default';
$$;

-- Pembuatan pesanan publik yang atomik: harga, stok, dan total dihitung di
-- server dari state terkini; pesanan selalu PENDING tanpa memotong stok.
create or replace function public.avocadoid_create_order(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state public.avocadoid_state%rowtype;
  v_now timestamptz := now();
  v_wib timestamp := now() at time zone 'Asia/Jakarta';
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_order_id text := 'ord_' || gen_random_uuid()::text;
  v_order_code text;
  v_name text := btrim(coalesce(p_input->>'customer_name', ''));
  v_contact text := btrim(coalesce(p_input->>'customer_contact', ''));
  v_fulfillment text := coalesce(p_input->>'fulfillment_type', '');
  v_method text := coalesce(p_input->>'payment_method', '');
  v_notes text := nullif(btrim(coalesce(p_input->>'notes', '')), '');
  v_proof text := null;
  v_items jsonb := '[]'::jsonb;
  v_allocations jsonb := '[]'::jsonb;
  v_order jsonb;
  v_new_data jsonb;
  v_total bigint := 0;
  v_raw_item jsonb;
  v_product jsonb;
  v_product_id text;
  v_qty_num numeric;
  v_qty int;
  v_available bigint;
  v_price bigint;
  v_subtotal bigint;
  v_seen text[] := array[]::text[];
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_suffix text;
  v_attempt int;
  v_i int;
  v_found boolean := false;
begin
  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    raise exception 'Data pesanan tidak valid.';
  end if;
  if v_name = '' then
    raise exception 'Nama pemesan wajib diisi.';
  end if;
  if v_contact = '' then
    raise exception 'Kontak pemesan wajib diisi.';
  end if;
  if v_fulfillment not in ('PICKUP', 'DELIVERY') then
    raise exception 'Metode pengambilan/pengiriman tidak valid.';
  end if;
  if v_method not in ('TRANSFER', 'QRIS', 'CASH_AT_STORE') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  if v_method in ('TRANSFER', 'QRIS') then
    v_proof := btrim(coalesce(p_input->>'payment_proof_url_or_data', ''));
    if v_proof = '' then
      raise exception 'Bukti pembayaran wajib diunggah untuk metode %.',
        case when v_method = 'TRANSFER' then 'Transfer Bank' else 'QRIS' end;
    end if;
    if v_proof not like 'data:image/%' then
      raise exception 'Bukti pembayaran harus berupa data URL gambar yang valid.';
    end if;
  end if;

  if p_input->'items' is null
     or jsonb_typeof(p_input->'items') <> 'array'
     or jsonb_array_length(p_input->'items') = 0 then
    raise exception 'Keranjang masih kosong.';
  end if;

  select * into v_state
  from public.avocadoid_state
  where id = 'default'
  for update;
  if not found then
    raise exception 'Data toko belum diinisialisasi. Buka halaman toko terlebih dahulu.';
  end if;

  for v_attempt in 1..100 loop
    v_suffix := '';
    for v_i in 1..4 loop
      v_suffix := v_suffix || substr(
        v_alphabet,
        1 + floor(random() * length(v_alphabet))::int,
        1
      );
    end loop;
    v_order_code := 'AVC-' || to_char(v_wib, 'YYMMDD') || '-' || v_suffix;
    if not exists (
      select 1
      from jsonb_array_elements(coalesce(v_state.data->'orders', '[]'::jsonb)) as t(ord)
      where upper(t.ord->>'order_code') = v_order_code
    ) then
      v_found := true;
      exit;
    end if;
  end loop;
  if not v_found then
    raise exception 'Gagal membuat kode pesanan unik.';
  end if;

  for v_raw_item in
    select value
    from jsonb_array_elements(p_input->'items')
  loop
    if v_raw_item is null or jsonb_typeof(v_raw_item) <> 'object' then
      raise exception 'Produk pada keranjang tidak valid.';
    end if;
    v_product_id := nullif(btrim(coalesce(v_raw_item->>'product_id', '')), '');
    if v_product_id is null then
      raise exception 'Produk pada keranjang tidak valid.';
    end if;

    begin
      v_qty_num := (v_raw_item->>'qty')::numeric;
    exception when others then
      raise exception 'Jumlah item harus berupa bilangan bulat positif.';
    end;
    if v_qty_num is null or v_qty_num <= 0 or v_qty_num <> trunc(v_qty_num) then
      raise exception 'Jumlah item harus berupa bilangan bulat positif.';
    end if;
    v_qty := v_qty_num::int;

    if v_product_id = any(v_seen) then
      raise exception 'Produk yang sama tidak boleh muncul lebih dari sekali dalam satu pesanan.';
    end if;
    v_seen := array_append(v_seen, v_product_id);

    select p into v_product
    from jsonb_array_elements(coalesce(v_state.data->'products', '[]'::jsonb)) as t(p)
    where p->>'id' = v_product_id
    limit 1;
    if v_product is null then
      raise exception 'Produk pada keranjang tidak ditemukan.';
    end if;
    if not coalesce((v_product->>'is_active')::boolean, false) then
      raise exception 'Produk % sedang tidak aktif.', v_product->>'name';
    end if;

    select coalesce(sum((b->>'remaining_qty')::bigint), 0)
    into v_available
    from jsonb_array_elements(coalesce(v_state.data->'stock_batches', '[]'::jsonb)) as t(b)
    where b->>'product_id' = v_product_id
      and b->>'status' = 'ACTIVE'
      and coalesce((b->>'remaining_qty')::int, 0) > 0
      and (b->>'expiry_date')::date >= v_today;
    if v_qty > v_available then
      raise exception 'Stok % tidak mencukupi (tersedia % %).',
        v_product->>'name', v_available, v_product->>'unit_label';
    end if;

    v_price := (v_product->>'price')::bigint;
    v_subtotal := v_qty * v_price;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', 'itm_' || gen_random_uuid()::text,
      'order_id', v_order_id,
      'product_id', v_product_id,
      'product_name_snapshot', v_product->>'name',
      'unit_label_snapshot', v_product->>'unit_label',
      'qty', v_qty,
      'unit_price_snapshot', v_price,
      'unit_cost_snapshot', 0,
      'subtotal', v_subtotal
    ));
    v_total := v_total + v_subtotal;
  end loop;

  v_order := jsonb_build_object(
    'id', v_order_id,
    'order_code', v_order_code,
    'customer_name', v_name,
    'customer_contact', v_contact,
    'fulfillment_type', v_fulfillment,
    'notes', v_notes,
    'payment_method', v_method,
    'payment_proof_url_or_data', v_proof,
    'status', 'PENDING',
    'total_amount', v_total,
    'total_cost', 0,
    'created_at', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'confirmed_at', null
  );

  v_new_data := jsonb_set(
    v_state.data,
    '{orders}',
    coalesce(v_state.data->'orders', '[]'::jsonb) || jsonb_build_array(v_order),
    true
  );
  v_new_data := jsonb_set(
    v_new_data,
    '{order_items}',
    coalesce(v_state.data->'order_items', '[]'::jsonb) || v_items,
    true
  );

  update public.avocadoid_state
  set data = v_new_data,
      version = version + 1,
      updated_at = now()
  where id = 'default';

  return v_order || jsonb_build_object(
    'items', v_items,
    'allocations', v_allocations
  );
end;
$$;

-- Baca state lengkap untuk admin yang sudah login (Supabase Auth).
create or replace function public.avocadoid_admin_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row public.avocadoid_state%rowtype;
begin
  if not public.avocadoid_is_admin() then
    raise exception 'Akses admin diperlukan.' using errcode = '42501';
  end if;
  select * into v_row from public.avocadoid_state where id = 'default';
  if not found then
    return null;
  end if;
  return jsonb_build_object('version', v_row.version, 'data', v_row.data);
end;
$$;

-- Simpan state baru secara atomik dengan optimistic locking versi.
create or replace function public.avocadoid_admin_apply(
  p_expected_version bigint,
  p_data jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version bigint;
begin
  if not public.avocadoid_is_admin() then
    raise exception 'Akses admin diperlukan.' using errcode = '42501';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Data toko tidak valid.';
  end if;

  update public.avocadoid_state
  set data = p_data,
      version = version + 1,
      updated_at = now()
  where id = 'default'
    and version = p_expected_version
  returning version into v_version;

  if not found then
    raise exception 'Data toko telah berubah karena diperbarui pengguna lain. Muat ulang lalu coba lagi.'
      using errcode = '40001';
  end if;

  return v_version;
end;
$$;

-- Hak eksekusi fungsi: publik hanya RPC yang memang untuk pelanggan;
-- RPC admin tetap memeriksa avocadoid_is_admin() di dalam fungsi.
revoke all on function public.avocadoid_is_admin() from public;
grant execute on function public.avocadoid_is_admin() to anon, authenticated;

revoke all on function public.avocadoid_bootstrap(jsonb) from public, anon;
grant execute on function public.avocadoid_bootstrap(jsonb) to authenticated;

revoke all on function public.avocadoid_public_catalog() from public;
grant execute on function public.avocadoid_public_catalog() to anon, authenticated;

revoke all on function public.avocadoid_public_order(text) from public;
grant execute on function public.avocadoid_public_order(text) to anon, authenticated;

revoke all on function public.avocadoid_create_order(jsonb) from public;
grant execute on function public.avocadoid_create_order(jsonb) to anon, authenticated;

revoke all on function public.avocadoid_admin_state() from public;
grant execute on function public.avocadoid_admin_state() to authenticated;

revoke all on function public.avocadoid_admin_apply(bigint, jsonb) from public;
grant execute on function public.avocadoid_admin_apply(bigint, jsonb) to authenticated;
